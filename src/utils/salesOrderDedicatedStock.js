/**
 * 销售库存相关：入库切开（历史）、发货预分配
 * 流程型已取消「按单批」扣减口径：发货/出库预分配按仓内在库批统一 FEFO。
 */
import { listBatches, sumDedicatedQty, BATCH_STATUS } from '@/store/stockBatchStore'
import {
  STOCK_FULFILLMENT_MODE,
  normalizeStockFulfillmentMode,
} from '@/utils/salesStockFulfillment'
import { salesOrderState } from '@/store/salesOrderStore'
import { compareStockBatchFefo, isStockBatchNotExpired } from '@/utils/outboundBatchAllocate'

function roundQty(n) {
  return Math.round((Number(n) || 0) * 10000) / 10000
}

export function findSalesOrderByNoOrId({ salesOrderId, salesOrderNo } = {}) {
  const list = salesOrderState.orders || []
  if (salesOrderId) {
    const byId = list.find((o) => o.id === salesOrderId)
    if (byId) return byId
  }
  const no = String(salesOrderNo || '').trim()
  if (!no) return null
  return list.find((o) => o.orderNo === no) || null
}

/** 本行已按单入库累计（在库挂本行 + 已出库挂本行的历史量用「订货−在库」近似：用 dedicated 在库 + 发货已扣） */
export function getLineDedicatedFulfilledQty(salesOrder, salesLine) {
  if (!salesOrder || !salesLine) return 0
  const lineId = salesLine.id
  const code = String(salesLine.productCode || '').trim()
  const inStock = sumDedicatedQty({
    salesOrderId: salesOrder.id,
    salesLineId: lineId,
    itemCode: code || undefined,
    inStockOnly: true,
  })
  // 已发给本单：从发货申请累计（与软占用释放口径接近）
  let shipped = 0
  ;(salesOrder.deliveryApplications || []).forEach((app) => {
    ;(app.lineItems || []).forEach((li) => {
      if (li.salesLineId === lineId || (li.productCode === code && !li.salesLineId)) {
        shipped += Number(li.shipQty || li.actualShipQty || 0) || 0
      }
    })
  })
  // 避免重复：在库部分不应再加进 shipped；fulfilled = 在库 + 已发出
  return roundQty(inStock + shipped)
}

export function getLineUnmetDedicatedQty(salesOrder, salesLine) {
  const need = Math.max(0, Number(salesLine?.salesQty ?? salesLine?.qty) || 0)
  const done = getLineDedicatedFulfilledQty(salesOrder, salesLine)
  return Math.max(0, roundQty(need - done))
}

/**
 * 按物料编码匹配销售行，同编码多行按顺序占未满足数量，切开本次入库 pieceValues
 * @returns {{ segments: Array<{ salesLineId, salesOrderId, salesOrderNo, pieceValues, dedicatedQty }>, freePieceValues: number[], dedicatedTotal: number, freeTotal: number }}
 */
/** 从件数队列前部取出不超过 qty 的数量，余数留在队列里 */
export function takePieceValuesUpTo(queue, qty) {
  let left = roundQty(qty)
  const taken = []
  if (!(left > 0)) return taken
  while (queue.length && left > 1e-9) {
    const next = Number(queue[0]) || 0
    if (!(next > 0)) {
      queue.shift()
      continue
    }
    if (next <= left + 1e-9) {
      taken.push(queue.shift())
      left = roundQty(left - next)
    } else {
      taken.push(left)
      queue[0] = roundQty(next - left)
      left = 0
    }
  }
  return taken
}

export function splitInboundPieceValuesForSalesOrder({
  salesOrder,
  itemCode,
  pieceValues = [],
  preferredSalesLineId = '',
} = {}) {
  const values = (pieceValues || []).map(Number).filter((v) => v > 0)
  const empty = {
    segments: [],
    freePieceValues: values,
    dedicatedTotal: 0,
    freeTotal: roundQty(values.reduce((s, v) => s + v, 0)),
  }
  if (!salesOrder || !values.length) return empty

  const code = String(itemCode || '').trim()
  let lines = (salesOrder.lineItems || []).filter(
    (l) => String(l.productCode || '').trim() === code,
  )
  if (!lines.length) {
    lines = (salesOrder.lineItems || []).slice()
  }
  if (preferredSalesLineId) {
    const pref = lines.find((l) => l.id === preferredSalesLineId)
    if (pref) lines = [pref, ...lines.filter((l) => l.id !== preferredSalesLineId)]
  }

  const queue = values.slice()
  const segments = []
  let dedicatedTotal = 0

  for (const line of lines) {
    if (!queue.length) break
    let unmet = getLineUnmetDedicatedQty(salesOrder, line)
    if (!(unmet > 0)) continue
    const takeValues = []
    while (queue.length && unmet > 1e-9) {
      const next = queue[0]
      if (next <= unmet + 1e-9) {
        takeValues.push(queue.shift())
        unmet = roundQty(unmet - next)
      } else {
        // 拆开单件数量：一部分打单、一部分自由
        takeValues.push(unmet)
        queue[0] = roundQty(next - unmet)
        unmet = 0
      }
    }
    if (!takeValues.length) continue
    const dedicatedQty = roundQty(takeValues.reduce((s, v) => s + v, 0))
    dedicatedTotal = roundQty(dedicatedTotal + dedicatedQty)
    segments.push({
      salesLineId: line.id,
      salesOrderId: salesOrder.id,
      salesOrderNo: salesOrder.orderNo,
      pieceValues: takeValues,
      dedicatedQty,
    })
  }

  const freePieceValues = queue
  const freeTotal = roundQty(freePieceValues.reduce((s, v) => s + v, 0))
  return { segments, freePieceValues, dedicatedTotal, freeTotal }
}

export function previewInboundDedicatedSplit({
  salesOrderId,
  salesOrderNo,
  itemCode,
  pieceValues,
  preferredSalesLineId,
} = {}) {
  const salesOrder = findSalesOrderByNoOrId({ salesOrderId, salesOrderNo })
  return splitInboundPieceValuesForSalesOrder({
    salesOrder,
    itemCode,
    pieceValues,
    preferredSalesLineId,
  })
}

function sortBatchesFefo(batches) {
  return (batches || []).slice().sort(compareStockBatchFefo)
}

/** 从候选批次按 FEFO 凑数量 */
export function allocateFromBatches(batches, demandQty) {
  const need = roundQty(demandQty)
  if (!(need > 0)) return { ok: false, message: '数量须大于 0', allocations: [], available: 0 }
  const list = sortBatchesFefo(batches).filter(
    (b) => b.status === BATCH_STATUS.IN_STOCK && Number(b.currentLength) > 0,
  )
  const available = roundQty(list.reduce((s, b) => s + (Number(b.currentLength) || 0), 0))
  if (available < need) {
    return {
      ok: false,
      message: `可用库存不足（需 ${need}，可用 ${available}）`,
      allocations: [],
      available,
    }
  }
  let left = need
  const allocations = []
  for (const b of list) {
    if (!(left > 0)) break
    const avail = roundQty(Number(b.currentLength) || 0)
    const take = roundQty(Math.min(avail, left))
    if (!(take > 0)) continue
    allocations.push({
      batchId: b.id,
      batchNo: b.batchNo,
      qty: take,
      unit: b.unit || '',
      salesOrderId: b.salesOrderId || '',
      salesOrderNo: b.salesOrderNo || '',
      salesLineId: b.salesLineId || '',
    })
    left = roundQty(left - take)
  }
  return { ok: true, allocations, available }
}

/**
 * 销售发货/出库预分配（流程型）
 * 不再区分按单批 / 自由备货：指定仓内在库批统一 FEFO 扣减。
 * stockFulfillmentMode 仅保留兼容入参，不影响扣批池。
 */
export function preallocateDeliveryBatches({
  salesOrder,
  salesLine,
  itemCode,
  warehouse,
  shipQty,
  stockFulfillmentMode,
} = {}) {
  void salesOrder
  const need = roundQty(shipQty)
  if (!(need > 0)) return { ok: false, message: '发货数量须大于 0', allocations: [] }
  const mode = normalizeStockFulfillmentMode(
    stockFulfillmentMode || salesLine?.stockFulfillmentMode,
  )
  const code = String(itemCode || salesLine?.productCode || '').trim()
  if (!warehouse || !code) {
    return { ok: false, message: '缺少仓库或物料编码', allocations: [], available: 0 }
  }
  const now = new Date()
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate(),
  ).padStart(2, '0')}`
  const pool = listBatches({ warehouse, itemCode: code, inStockOnly: true }).filter((b) =>
    isStockBatchNotExpired(b, today),
  )
  const res = allocateFromBatches(pool, need)
  if (!res.ok) {
    const modeLabel =
      mode === STOCK_FULFILLMENT_MODE.STOCK_ONLY
        ? '仅现货'
        : mode === STOCK_FULFILLMENT_MODE.FORCE_MTO
          ? '强制按单生产/采购'
          : '优先现货'
    return {
      ok: false,
      message: `${modeLabel}：库存不足（需 ${need}，可用 ${res.available}）`,
      allocations: [],
      available: res.available,
      mode,
    }
  }
  return { ...res, mode }
}

export function formatAllocationsBarcode(allocations = []) {
  return [...new Set((allocations || []).map((a) => a.batchNo).filter(Boolean))].join('、')
}

export function resolveWorkOrderNoFromInbound(order) {
  const wos = order?.workOrders || []
  const first = wos[0]
  return String(first?.code || first?.orderNo || first?.workOrderNo || '').trim()
}
