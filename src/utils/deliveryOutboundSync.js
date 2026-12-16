import { deliveryOrderState, updateDeliveryOrder } from '@/store/deliveryOrderStore'
import { salesOrderState } from '@/store/salesOrderStore'
import { listLinkedSalesOutbounds, sumLinkedSalesOutboundQty } from '@/utils/deliveryOutbound'
import {
  calcApplyShipQty,
  calcDeliveryAmountExTax,
  calcDeliveryAmountInTax,
  calcShipWeight,
} from '@/utils/deliveryOrder'
import { recalcDeliveryLine } from '@/utils/deliveryLine'
import { sumSelectedShipQty } from '@/utils/shipEbom'
import { getBatchById } from '@/store/stockBatchStore'
import {
  emptySettlementLot,
  isContentPricing,
  isManualPricing,
  toContentPercent,
} from '@/utils/salesContentPricing'

function outboundQtyByItemCode(outbound) {
  const map = new Map()
  for (const ol of outbound?.lineItems || []) {
    const code = String(ol.itemCode || ol.productCode || '')
    if (!code) continue
    map.set(code, (map.get(code) || 0) + (Number(ol.shipQty) || 0))
  }
  return map
}

function contentFromBatchOrLine(batch, lineContent) {
  const raw = batch?.attrs?.content ?? batch?.content ?? lineContent
  return toContentPercent(raw)
}

/** 出库明细 → 发货结算批（含量计价 / 一口价返写批次用） */
function buildSettlementLotsFromOutboundLine(ol) {
  const allocs = Array.isArray(ol?.batchAllocations)
    ? ol.batchAllocations.filter((a) => a?.batchId)
    : []
  if (allocs.length) {
    return allocs.map((a) => {
      const lot = emptySettlementLot()
      const batch = getBatchById(a.batchId)
      lot.batchId = a.batchId
      lot.batchNo = a.batchNo || batch?.batchNo || ''
      lot.content = contentFromBatchOrLine(batch, ol.content)
      lot.weighQty = Number(a.qty) > 0 ? Number(a.qty) : null
      return lot
    })
  }
  const lot = emptySettlementLot()
  lot.batchId = ol.pickedBatchId || undefined
  lot.batchNo = ol.issuedBatchNo || ol.pickedBatchNo || ''
  const batch = ol.pickedBatchId ? getBatchById(ol.pickedBatchId) : null
  lot.content = contentFromBatchOrLine(batch, ol.content)
  const weigh = Number(ol.weight)
  lot.weighQty = weigh > 0 ? weigh : Number(ol.shipQty) > 0 ? Number(ol.shipQty) : null
  return [lot]
}

function matchDeliveryLine(delivery, ol) {
  const lines = delivery.lineItems || []
  const byId = lines.find(
    (li) =>
      (ol.deliveryLineId && li.id === ol.deliveryLineId) ||
      (ol.salesLineId && (li.salesLineId === ol.salesLineId || li.id === ol.salesLineId)),
  )
  if (byId) return byId
  const code = String(ol.itemCode || ol.productCode || '')
  if (!code) return null
  return lines.find((li) => String(li.productCode || li.itemCode || '') === code) || null
}

/** 将出库实发数量回写到发货申请/发货单明细（支持部分出库后释放差额） */
function writeActualQtyToDeliveryLines(delivery, outbound) {
  if (!delivery || !outbound) return
  const qtyMap = outboundQtyByItemCode(outbound)
  const used = new Map()

  const takeQty = (code, applyQty) => {
    const key = String(code || '')
    if (!key || !qtyMap.has(key)) return Number(applyQty) || 0
    const remain = Math.max(0, (qtyMap.get(key) || 0) - (used.get(key) || 0))
    const actual = Math.min(Number(applyQty) || 0, remain)
    used.set(key, (used.get(key) || 0) + actual)
    return actual
  }

  for (const li of delivery.lineItems || []) {
    ensureApplyShipQtySnapshot(li)
    const code = li.productCode || li.itemCode || ''
    // 先按物料汇总占位；含量拆批后的精确实发由 writeSettlementFromOutbound 覆盖
    const applyQty = Number(li.applyShipQty ?? li.shipQty) || 0
    li.actualShipQty = takeQty(code, applyQty)
  }

  for (const ship of delivery.scatterShipments || []) {
    let shipActual = 0
    for (const pick of ship.materialPicks || []) {
      if (pick.selected === false) continue
      const code = pick.code || pick.materialCode || pick.itemCode || ''
      const applyQty = Number(pick.shipQty) || 0
      if (applyQty <= 0) continue
      pick.actualShipQty = takeQty(code, applyQty)
      shipActual += pick.actualShipQty
    }
    ship.actualShipQty =
      shipActual || takeQty(ship.productCode || ship.itemCode, sumSelectedShipQty(ship))
  }

  for (const att of delivery.shipAttachments || []) {
    if (att.selected === false) continue
    const code = att.materialCode || ''
    const applyQty = Number(att.shipQty) || 0
    if (applyQty <= 0) continue
    att.actualShipQty = takeQty(code, applyQty)
  }
}

function ensureApplyShipQtySnapshot(li) {
  if (!li) return 0
  if (li.applyShipQty == null || li.applyShipQty === '') {
    li.applyShipQty = Number(li.shipQty) || 0
  }
  // 本次发货数量始终等于申请量，不被实发覆盖
  li.shipQty = Number(li.applyShipQty) || 0
  return li.shipQty
}

function sumOutboundShipQty(ols = []) {
  return ols.reduce((s, ol) => s + (Number(ol.shipQty) || 0), 0)
}

/**
 * 出库确认后：批次/含量/过磅返写发货明细；
 * 含量计价可带建议结算价（已手改价不覆盖）；一口价只返写实物不改价；手工定价不因含量改价。
 * 同一发货行对应多条出库行（按含量拆批）时合并结算批；shipQty 保持申请量。
 */
function writeSettlementFromOutbound(delivery, outbound) {
  if (!delivery || !outbound) return
  const groups = new Map()
  for (const ol of outbound.lineItems || []) {
    const li = matchDeliveryLine(delivery, ol)
    if (!li) continue
    const key = li.id
    if (!groups.has(key)) groups.set(key, { li, ols: [] })
    groups.get(key).ols.push(ol)
  }

  for (const { li, ols } of groups.values()) {
    ensureApplyShipQtySnapshot(li)
    const allocs = ols.flatMap((ol) =>
      Array.isArray(ol.batchAllocations) ? ol.batchAllocations.map((a) => ({ ...a })) : [],
    )
    li.batchAllocations = allocs
    const lots = ols.flatMap((ol) => buildSettlementLotsFromOutboundLine(ol))
    li.settlementLots = lots
    const weighSum = lots.reduce((s, lot) => s + (Number(lot.weighQty) || 0), 0)
    const outboundSum = sumOutboundShipQty(ols)
    const actual = weighSum > 0 ? weighSum : outboundSum

    if (isManualPricing(li) || ols.some((ol) => isManualPricing(ol))) {
      if (actual > 0) {
        li.shipWeight = actual
        li.actualShipQty = actual
      }
      li.settlementText = lots
        .map((lot) => {
          const no = lot.batchNo ? `${lot.batchNo} ` : ''
          return `${no}${lot.weighQty ?? '—'}`
        })
        .join('；')
      recalcDeliveryLine(li)
      continue
    }

    if (isContentPricing(li) || ols.some((ol) => isContentPricing(ol))) {
      const ruleSrc = ols.find((ol) => isContentPricing(ol)) || ols[0]
      if (ruleSrc?.baseContent != null && li.baseContent == null)
        li.baseContent = ruleSrc.baseContent
      if (ruleSrc?.contentStep != null && li.contentStep == null)
        li.contentStep = ruleSrc.contentStep
      if (ruleSrc?.priceStepUp != null && li.priceStepUp == null)
        li.priceStepUp = ruleSrc.priceStepUp
      if (ruleSrc?.priceStepDown != null && li.priceStepDown == null) {
        li.priceStepDown = ruleSrc.priceStepDown
      }
      if (ruleSrc?.baseUnitPriceExTax != null && li.baseUnitPriceExTax == null) {
        li.baseUnitPriceExTax = ruleSrc.baseUnitPriceExTax
      }
      if (actual > 0) li.actualShipQty = actual
      recalcDeliveryLine(li)
      continue
    }

    // 一口价：返写批次与实发数量，不按含量改价/改档，不改申请量
    if (actual > 0) {
      li.shipWeight = actual
      li.actualShipQty = actual
    }
    li.settlementText = lots
      .map((lot) => {
        const no = lot.batchNo ? `${lot.batchNo} ` : ''
        const c = lot.content != null ? `${lot.content}% ` : ''
        return `${no}${c}${lot.weighQty ?? '—'}`
      })
      .join('；')
    recalcDeliveryLine(li)
  }
}

function completedLinkedOutbounds(delivery) {
  return listLinkedSalesOutbounds(delivery).filter((o) => o.status === '已出库')
}

/** 合并多张已出库销售出库单，回写发货明细实发与结算批 */
function syncDeliveryLinesFromLinkedOutbounds(delivery) {
  const completed = completedLinkedOutbounds(delivery)
  if (!completed.length) return
  const merged = {
    lineItems: completed.flatMap((o) => o.lineItems || []),
  }
  writeActualQtyToDeliveryLines(delivery, merged)
  writeSettlementFromOutbound(delivery, merged)
  for (const ol of merged.lineItems) {
    const li = matchDeliveryLine(delivery, ol)
    if (!li) continue
    const apply = Number(li.applyShipQty ?? li.shipQty) || 0
    if (apply > 0) ol.applyQty = apply
  }
}

/** 销售出库确认后：按仓多张出库单全部已出库 → 发货单已发货；回写实发与结算批 */
export function syncDeliveryAfterOutboundConfirm(outbound) {
  if (!outbound || outbound.outboundType !== '销售出库') return

  const delivery =
    deliveryOrderState.orders.find((o) => o.id === outbound.linkedDeliveryId) ||
    deliveryOrderState.orders.find((o) => o.deliveryCode === outbound.sourceOrderNo) ||
    deliveryOrderState.orders.find((o) => o.deliveryCode === outbound.linkedDeliveryCode)

  if (!delivery) return

  const linked = listLinkedSalesOutbounds(delivery)
  const allDone = linked.length > 0 && linked.every((o) => o.status === '已出库')
  syncDeliveryLinesFromLinkedOutbounds(delivery)

  const actualQty = sumLinkedSalesOutboundQty(delivery, { onlyCompleted: true })
  // 明细 actualShipQty 已原地写回；此处只更新状态，避免「已出库不可改数量」拦截
  // 已上传回货单则为已收货，出库确认不再回退
  let nextStatus = delivery.deliveryStatus
  if (delivery.deliveryStatus === '已收货') {
    nextStatus = '已收货'
  } else if (allDone) {
    nextStatus = '已发货'
  } else if (linked.length) {
    nextStatus = '待出库'
  }
  // 明细 settlementLots / 单价等已原地写回 delivery.lineItems（与 state 同引用）
  // 不可把 lineItems 再塞进 updateDeliveryOrder：出库确认后会拦截「改数量」
  delivery.deliveryStatus = nextStatus
  delivery.actualOutboundQty = actualQty
  delivery.totalAmountExTax = calcDeliveryAmountExTax(delivery)
  delivery.totalAmountInTax = calcDeliveryAmountInTax(delivery)
  delivery.shipWeight = calcShipWeight(delivery)
  updateDeliveryOrder(delivery.id, {
    deliveryStatus: nextStatus,
    actualOutboundQty: actualQty,
    totalAmountExTax: delivery.totalAmountExTax,
    totalAmountInTax: delivery.totalAmountInTax,
    shipWeight: delivery.shipWeight,
  })

  const so = salesOrderState.orders.find(
    (o) => o.id === delivery.salesOrderId || o.orderNo === delivery.salesOrderNo,
  )
  if (!so) return

  const app = (so.deliveryApplications || []).find(
    (a) => a.deliveryCode === delivery.deliveryCode || a.id === delivery.id,
  )
  if (app) {
    if (allDone && app.status !== '已收货') app.status = '已发货'
    app.actualShipQty = actualQty
    app.totalShipQty = calcApplyShipQty(app)
    app.lineItems = JSON.parse(JSON.stringify(delivery.lineItems || []))
    app.scatterShipments = JSON.parse(JSON.stringify(delivery.scatterShipments || []))
    app.shipAttachments = JSON.parse(JSON.stringify(delivery.shipAttachments || []))
  }

  const issued = actualQty
  if (issued > 0) {
    const totalOrderQty = (so.lineItems || []).reduce(
      (s, l) => s + (Number(l.qty ?? l.salesQty) || 0),
      0,
    )
    so.totalIssuedQty = Math.min(
      totalOrderQty,
      (so.deliveryApplications || []).reduce((s, a) => s + (Number(a.actualShipQty) || 0), 0),
    )
    if (so.totalIssuedQty >= totalOrderQty && totalOrderQty > 0) {
      so.deliveryStatus = '已发货'
    } else if (so.totalIssuedQty > 0) {
      so.deliveryStatus = '部分发货'
    }
  }
}

export function refreshDeliveryMetrics(row) {
  const linked = listLinkedSalesOutbounds(row)
  const received =
    row.deliveryStatus === '已收货' ||
    (Array.isArray(row.returnReceipts) && row.returnReceipts.length > 0)
  const allDone = linked.length > 0 && linked.every((o) => o.status === '已出库')
  if (allDone) {
    row.actualOutboundQty = sumLinkedSalesOutboundQty(row, { onlyCompleted: true })
    row.deliveryStatus = received ? '已收货' : '已发货'
    // 演示 seed / 刷新：已出库时补齐含量拆批结算批，便于发货详情展示
    syncDeliveryLinesFromLinkedOutbounds(row)
  } else if (row.applyOutbound && linked.length) {
    row.actualOutboundQty = sumLinkedSalesOutboundQty(row, { onlyCompleted: true })
    if (!received) row.deliveryStatus = '待出库'
    if (completedLinkedOutbounds(row).length) syncDeliveryLinesFromLinkedOutbounds(row)
  } else if (received) {
    row.deliveryStatus = '已收货'
  } else {
    row.deliveryStatus = row.deliveryStatus === '已发货' ? '已发货' : '待发货'
  }
}
