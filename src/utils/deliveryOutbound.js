import dayjs from 'dayjs'
import { outboundState, generateOutboundNo } from '@/store/outboundStore'
import { createOutboundLine } from '@/mock/outboundOrders'
import { enrichOutboundLine } from '@/utils/outboundLineHelpers'
import { getSelectedMaterialPicks } from '@/utils/shipEbom'
import { OUTBOUND_SOURCE } from '@/mock/outboundOptions'

function warehouseKey(raw, fallback = '') {
  return String(raw || fallback || '未指定仓库').trim() || '未指定仓库'
}

/** 与发货单关联的全部销售出库单（按仓可多张） */
export function listLinkedSalesOutbounds(deliveryRow) {
  if (!deliveryRow) return []
  const id = deliveryRow.id
  const code = deliveryRow.deliveryCode
  return (outboundState.orders || []).filter(
    (o) =>
      o.outboundType === '销售出库' &&
      (o.linkedDeliveryId === id ||
        (code && o.sourceOrderNo === code) ||
        (code && o.linkedDeliveryCode === code)),
  )
}

/** 兼容旧调用：取关联出库单中的第一张 */
export function findLinkedSalesOutbound(deliveryRow) {
  return listLinkedSalesOutbounds(deliveryRow)[0] || null
}

export function hasLinkedSalesOutbound(deliveryRow) {
  return listLinkedSalesOutbounds(deliveryRow).length > 0
}

/** 发货单 → 出库明细（整机行 + 散件 EBOM 勾选行） */
export function buildOutboundLinesFromDelivery(delivery) {
  const headerWarehouse = delivery.outboundWarehouse || delivery.warehouse || ''
  const lines = []
  for (const li of delivery.lineItems || []) {
    if (li.selected === false) continue
    const qty = Number(li.applyShipQty ?? li.shipQty) || 0
    if (qty <= 0) continue
    const allocations = Array.isArray(li.batchAllocations) ? li.batchAllocations : []
    const hasAlloc = allocations.length > 0
    const shipWarehouse = warehouseKey(li.shipWarehouse, headerWarehouse)
    lines.push(
      enrichOutboundLine(
        createOutboundLine({
          itemName: li.productName || li.itemName || '',
          itemCode: li.productCode || li.itemCode || '',
          itemType: li.itemType || '产品',
          specModel: li.specModel || '',
          shipQty: qty,
          /** 发货申请量：含量拆批后仍按此合并展示「申请出库数量」 */
          applyQty: qty,
          weight: li.shipWeight ?? null,
          shipWarehouse,
          unit: li.unit || '件',
          packagingForm: li.packagingForm || '',
          deliveryRemark: li.lineRemark || '',
          salesLineId: li.salesLineId || li.id || '',
          salesOrderId: delivery.salesOrderId || '',
          salesOrderNo: delivery.salesOrderNo || delivery.sourceOrderNo || '',
          deliveryLineId: li.id || '',
          pricingMode: li.pricingMode || 'flat',
          baseContent: li.baseContent ?? null,
          contentStep: li.contentStep ?? null,
          priceStepUp: li.priceStepUp ?? null,
          priceStepDown: li.priceStepDown ?? null,
          baseUnitPriceExTax: li.baseUnitPriceExTax ?? li.unitPriceExTax ?? null,
          taxRate: li.taxRate ?? 0,
          batchAllocations: hasAlloc ? allocations.map((a) => ({ ...a })) : [],
          manualBatchPick: hasAlloc,
          barcodeBatchNo: li.barcodeBatchNo || '',
          issuedBatchNo: hasAlloc
            ? [...new Set(allocations.map((a) => a.batchNo).filter(Boolean))].join('、')
            : '',
        }),
      ),
    )
  }
  for (const ship of delivery.scatterShipments || []) {
    if (ship.selected === false) continue
    for (const pick of getSelectedMaterialPicks(ship)) {
      const qty = Number(pick.shipQty) || 0
      if (qty <= 0) continue
      const shipWarehouse = warehouseKey(ship.shipWarehouse, headerWarehouse)
      lines.push(
        enrichOutboundLine(
          createOutboundLine({
            itemName: pick.itemName || pick.materialName || pick.name || '',
            itemCode: pick.itemCode || pick.materialCode || pick.code || '',
            itemType: pick.itemType || '物料',
            specModel: pick.specModel || pick.spec || '',
            shipQty: qty,
            applyQty: qty,
            shipWarehouse,
            unit: pick.unit || '件',
            deliveryRemark: ship.lineRemark || '',
          }),
        ),
      )
    }
  }
  for (const att of delivery.shipAttachments || []) {
    if (att.selected === false) continue
    const qty = Number(att.shipQty) || 0
    if (qty <= 0) continue
    const shipWarehouse = warehouseKey(headerWarehouse, '成品仓')
    lines.push(
      enrichOutboundLine(
        createOutboundLine({
          itemName: att.materialName || '',
          itemCode: att.materialCode || '',
          itemType: '物料',
          specModel: att.specModel || '',
          shipQty: qty,
          applyQty: qty,
          shipWarehouse,
          unit: att.unit || '件',
          deliveryRemark: att.remark || `发运附件（${att.source || 'BOM'}）`,
        }),
      ),
    )
  }
  return lines
}

function groupOutboundLinesByWarehouse(lines) {
  const groups = new Map()
  for (const line of lines || []) {
    const wh = warehouseKey(line.shipWarehouse)
    line.shipWarehouse = wh
    if (!groups.has(wh)) groups.set(wh, [])
    groups.get(wh).push(line)
  }
  return groups
}

function buildSalesOutboundShell(delivery, warehouse, lineItems, remarkBase) {
  const multi = Boolean(remarkBase)
  return {
    id: `ob-del-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    docNo: generateOutboundNo(),
    outboundType: '销售出库',
    status: '待出库',
    warehouse,
    handler: 'admin1',
    creator: 'admin1',
    createdAt: dayjs().format('YYYY-MM-DD'),
    sourceOrderNo: delivery.deliveryCode,
    salesOrderNo: delivery.salesOrderNo || delivery.sourceOrderNo || '',
    salesOrderId: delivery.salesOrderId || '',
    customerName: delivery.customerName || '',
    linkedDeliveryId: delivery.id,
    linkedDeliveryCode: delivery.deliveryCode,
    lineItems,
    factoryQcId: '',
    remark: multi ? `${remarkBase}（仓库：${warehouse}）` : delivery.remark || '',
    workshop: '默认工厂',
    warehouseKeeper: 'admin1',
    sourceChannel: OUTBOUND_SOURCE.BUSINESS,
  }
}

function removeOutboundById(id) {
  const idx = outboundState.orders.findIndex((o) => o.id === id)
  if (idx === -1) return false
  outboundState.orders.splice(idx, 1)
  return true
}

/**
 * 由发货单按出库仓库拆分创建/覆盖关联销售出库单（一仓一张；仅覆盖「待出库」）
 * @returns {{ ok: boolean, message?: string, outbound?: object, orders?: object[], updated?: boolean }}
 */
export function upsertSalesOutboundFromDelivery(delivery, { forceNew = false } = {}) {
  if (!delivery?.deliveryCode) {
    return { ok: false, message: '发货单号不能为空' }
  }
  const existingList = listLinkedSalesOutbounds(delivery)
  if (forceNew && existingList.length) {
    return { ok: false, message: '已存在关联出库单，禁止重复创建' }
  }

  const allLines = buildOutboundLinesFromDelivery(delivery)
  if (!allLines.length) {
    return { ok: false, message: '无有效出库明细，无法生成出库单' }
  }
  const groups = groupOutboundLinesByWarehouse(allLines)
  const lockedByWh = new Map()
  existingList.forEach((ob) => {
    if (ob.status === '待出库') return
    const wh = warehouseKey(ob.warehouse)
    if (!lockedByWh.has(wh)) lockedByWh.set(wh, ob)
  })

  // 已出库仓若明细仍指向该仓，保留原单；不允许用待出库单覆盖
  for (const wh of groups.keys()) {
    if (!lockedByWh.has(wh)) continue
    // 明细仍归属已出库仓：保留，不改行
  }

  // 清掉可覆盖的待出库关联单，再按当前仓组重建
  existingList.filter((ob) => ob.status === '待出库').forEach((ob) => removeOutboundById(ob.id))

  const remarkBase = delivery.remark || `发货单 ${delivery.deliveryCode}`
  const multi = groups.size > 1
  const orders = []
  let created = 0

  for (const [warehouse, lineItems] of groups) {
    const locked = lockedByWh.get(warehouse)
    if (locked) {
      orders.push(locked)
      continue
    }
    const outbound = buildSalesOutboundShell(
      delivery,
      warehouse,
      lineItems,
      multi ? remarkBase : '',
    )
    if (!multi) outbound.remark = delivery.remark || ''
    outboundState.orders.unshift(outbound)
    orders.push(outbound)
    created += 1
  }

  if (!orders.length) {
    return { ok: false, message: '无有效出库明细，无法生成出库单' }
  }

  return {
    ok: true,
    orders,
    outbound: orders[0],
    updated: existingList.some((o) => o.status === '待出库') && created >= 0,
    createdCount: created,
  }
}

export function sumOutboundLineQty(outbound) {
  return Math.round((outbound?.lineItems || []).reduce((s, l) => s + (Number(l.shipQty) || 0), 0))
}

/** 多张关联出库单的已出库数量合计 */
export function sumLinkedSalesOutboundQty(deliveryRow, { onlyCompleted = true } = {}) {
  const list = listLinkedSalesOutbounds(deliveryRow)
  return list.reduce((sum, ob) => {
    if (onlyCompleted && ob.status !== '已出库') return sum
    return sum + sumOutboundLineQty(ob)
  }, 0)
}

/** 删除发货单关联的销售出库单（待出库全删；已出库保留） */
export function deleteLinkedSalesOutbound(deliveryRow) {
  const list = listLinkedSalesOutbounds(deliveryRow)
  let removed = 0
  list.forEach((ob) => {
    if (ob.status !== '待出库') return
    if (removeOutboundById(ob.id)) removed += 1
  })
  return removed > 0
}
