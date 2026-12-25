import { deliveryOrderState } from '@/store/deliveryOrderStore'
import { findSalesOrderByOrderNo } from '@/store/salesOrderStore'
import { sumPaymentsByDeliveryCode } from '@/store/salesPaymentStore'
import {
  calcApplyShipQty,
  calcDeliveryAmountInTax,
  mapApplicationToDeliveryOrder,
  resolveDeliveryOrderStatus,
} from '@/utils/deliveryOrder'

function round2(n) {
  return Math.round((Number(n) || 0) * 100) / 100
}

export function normalizePaymentDeliveryRow(
  row,
  order,
  { manual = false, allocAmount = null } = {},
) {
  const mapped = row?.deliveryCode ? row : mapApplicationToDeliveryOrder(row, order)
  const qty =
    Number(mapped.applyShipQty) ||
    Number(row?.qty) ||
    calcApplyShipQty(mapped) ||
    Number(mapped.totalShipQty) ||
    0
  const amount =
    Number(mapped.totalAmountInTax) || Number(row?.amount) || calcDeliveryAmountInTax(mapped) || 0
  const status =
    mapped.deliveryStatus ||
    resolveDeliveryOrderStatus(mapped) ||
    mapped.status ||
    row?.status ||
    '—'
  const deliveryDate = String(
    mapped.deliveryDate || mapped.documentDate || mapped.createdAt || row?.deliveryDate || '',
  ).slice(0, 10)
  const deliveryCode = mapped.deliveryCode || row?.deliveryCode || '—'
  const id = mapped.id || row?.id || mapped.deliveryCode || `d-${deliveryDate}-${qty}`
  return {
    id,
    deliveryCode,
    status,
    deliveryDate,
    qty,
    amount: round2(amount),
    paidAmount: sumPaymentsByDeliveryCode(deliveryCode === '—' ? '' : deliveryCode),
    allocAmount: allocAmount != null && allocAmount !== '' ? round2(allocAmount) : null,
    manual: Boolean(manual),
  }
}

/** 销售订单自动带出的发货行 */
export function buildDeliveryAllocRowsForSalesOrder(salesOrderNo) {
  const no = String(salesOrderNo || '').trim()
  if (!no) return []
  const order = findSalesOrderByOrderNo(no)
  const fromStore = (deliveryOrderState.orders || []).filter((d) => d.salesOrderNo === no)
  if (fromStore.length) {
    return fromStore.map((d) => normalizePaymentDeliveryRow(d, order, { manual: false }))
  }
  return (order?.deliveryApplications || []).map((app) =>
    normalizePaymentDeliveryRow(app, order, { manual: false }),
  )
}

export function refreshDeliveryAllocMetrics(list) {
  return (list || []).map((r) =>
    normalizePaymentDeliveryRow(r, null, {
      manual: Boolean(r.manual),
      allocAmount: r.allocAmount,
    }),
  )
}

export function sumDeliveryAllocAmounts(rows = []) {
  return round2(
    (rows || []).reduce((s, r) => s + (Number(r.allocAmount) > 0 ? Number(r.allocAmount) : 0), 0),
  )
}

/** 挂发货单时，按订单汇总发货单本次回款 */
export function orderSplitsFromDeliveryRows(deliveryRows = []) {
  const sums = new Map()
  for (const row of deliveryRows || []) {
    const amount = Number(row?.allocAmount)
    if (!(amount > 0)) continue
    const orderNo = String(row?.salesOrderNo || '').trim()
    if (!orderNo) continue
    sums.set(orderNo, round2((sums.get(orderNo) || 0) + amount))
  }
  return [...sums.entries()].map(([salesOrderNo, amount]) => ({ salesOrderNo, amount }))
}

/**
 * 合同回款挂发货单：发货单须属于已关联订单，且发货合计等于回款金额。
 */
export function validateContractDeliveryMode(
  orderAllocs = [],
  deliveryRows = [],
  paymentAmount = 0,
) {
  const linked = new Set(
    (orderAllocs || []).map((row) => String(row?.orderNo || '').trim()).filter(Boolean),
  )
  for (const row of deliveryRows || []) {
    const amount = Number(row?.allocAmount)
    if (!(amount > 0)) continue
    const orderNo = String(row?.salesOrderNo || '').trim()
    const code = String(row?.deliveryCode || '').trim() || '—'
    if (!orderNo || !linked.has(orderNo)) {
      return { ok: false, message: `发货单 ${code} 未对应到已关联的销售订单` }
    }
  }
  const sum = sumDeliveryAllocAmounts(deliveryRows)
  const amount = round2(paymentAmount)
  if (!(sum > 0)) return { ok: false, message: '请按发货单填写本次回款' }
  if (Math.abs(sum - amount) > 0.009) {
    return {
      ok: false,
      message: `各发货单「本次回款」合计 ¥${sum.toFixed(2)} 须等于回款金额 ¥${amount.toFixed(2)}`,
    }
  }
  return { ok: true }
}

/**
 * 合同回款：发货单本次回款选填。
 * 填了金额时，须先填对应订单的本次回款，且同一订单下发货合计不能超过该订单金额。
 */
export function validateContractDeliveryAllocs(orderAllocs = [], deliveryRows = []) {
  const orderCap = new Map()
  ;(orderAllocs || []).forEach((row) => {
    const no = String(row?.orderNo || '').trim()
    if (!no) return
    orderCap.set(no, Number(row.allocAmount) > 0 ? round2(row.allocAmount) : 0)
  })
  const sums = new Map()
  for (const row of deliveryRows || []) {
    const amount = Number(row?.allocAmount)
    if (!(amount > 0)) continue
    const orderNo = String(row?.salesOrderNo || '').trim()
    const code = String(row?.deliveryCode || '').trim() || '—'
    if (!orderNo || !orderCap.has(orderNo)) {
      return { ok: false, message: `发货单 ${code} 未对应到已关联的销售订单` }
    }
    sums.set(orderNo, round2((sums.get(orderNo) || 0) + amount))
  }
  for (const [orderNo, sum] of sums) {
    const cap = orderCap.get(orderNo) || 0
    if (!(cap > 0)) {
      return { ok: false, message: `发货单已填写本次回款，请先填写订单 ${orderNo} 的本次回款` }
    }
    if (sum - cap > 0.009) {
      return {
        ok: false,
        message: `订单 ${orderNo} 的发货单本次回款合计 ¥${sum.toFixed(2)} 不能超过该订单本次回款 ¥${cap.toFixed(2)}`,
      }
    }
  }
  return { ok: true }
}

/** 提交用：保留已关联发货单；本次回款可空 */
export function toPaymentDeliveryAllocs(rows = []) {
  return (rows || [])
    .filter((r) => r?.deliveryCode && r.deliveryCode !== '—')
    .map((r) => ({
      deliveryId: r.id || '',
      deliveryCode: r.deliveryCode,
      amount: Number(r.allocAmount) > 0 ? round2(r.allocAmount) : null,
    }))
}
