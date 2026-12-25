import { PAYMENT_LINK_TYPE } from '@/constants/salesContract'
import {
  addSalesInvoice,
  addSalesPayment,
  deleteSalesInvoice,
  deleteSalesPayment,
  salesPaymentState,
} from '@/store/salesPaymentStore'
import { positiveAllocations, sumAllocAmounts } from '@/utils/paymentOrderAlloc'
import {
  orderSplitsFromDeliveryRows,
  sumDeliveryAllocAmounts,
  toPaymentDeliveryAllocs,
  validateContractDeliveryMode,
} from '@/utils/paymentDeliveryAlloc'

function round2(n) {
  return Math.round((Number(n) || 0) * 100) / 100
}

function findPlan({ linkType, contractNo, salesOrderNo, nodeName }) {
  if (!nodeName) return null
  if (linkType === PAYMENT_LINK_TYPE.CONTRACT && contractNo) {
    return (
      salesPaymentState.plans.find((p) => p.contractNo === contractNo && p.name === nodeName) ||
      null
    )
  }
  if (salesOrderNo) {
    return (
      salesPaymentState.plans.find(
        (p) => !p.contractNo && p.salesOrderNo === salesOrderNo && p.name === nodeName,
      ) || null
    )
  }
  return null
}

function snapshotPlanPayMethod(plan) {
  if (!plan) return null
  return {
    id: plan.id,
    paymentMethod: plan.paymentMethod,
    startDate: plan.startDate,
    dueDate: plan.dueDate,
    updatedAt: plan.updatedAt,
  }
}

function restorePlanPayMethod(snap) {
  if (!snap?.id) return
  const plan = salesPaymentState.plans.find((p) => p.id === snap.id)
  if (!plan) return
  plan.paymentMethod = snap.paymentMethod
  plan.startDate = snap.startDate
  plan.dueDate = snap.dueDate
  plan.updatedAt = snap.updatedAt
}

function rollbackCreated({ paymentIds = [], invoiceIds = [], invoiceId = '', planSnap = null }) {
  paymentIds.forEach((id) => {
    if (id) deleteSalesPayment(id)
  })
  ;[...(invoiceIds || []), invoiceId].forEach((id) => {
    if (id) deleteSalesInvoice(id)
  })
  restorePlanPayMethod(planSnap)
}

function savePayments(payload) {
  const hangMode = payload.contractAllocMode || 'contract'
  const hangDelivery = hangMode === 'delivery'
  const hangOrder = payload.linkType === PAYMENT_LINK_TYPE.CONTRACT && hangMode === 'order'
  const amount = hangDelivery
    ? sumDeliveryAllocAmounts(payload.deliveryAllocs)
    : hangOrder
      ? sumAllocAmounts(payload.orderAllocs)
      : round2(payload.amount)
  if (!(amount > 0)) {
    return {
      ok: false,
      message: hangDelivery
        ? '请按发货单填写本次回款'
        : hangOrder
          ? '请按销售订单填写本次回款'
          : '请填写回款金额',
    }
  }
  if (payload.linkType === PAYMENT_LINK_TYPE.CONTRACT && !payload.nodeName) {
    return { ok: false, message: '请选择回款节点' }
  }

  const receivedAt = payload.receivedAt || ''
  const base = {
    linkType: payload.linkType,
    nodeName: payload.nodeName || '',
    paymentMethod: payload.paymentMethod || '',
    receivedAt,
    remark: payload.remark || '',
  }

  const createdIds = []
  if (payload.linkType === PAYMENT_LINK_TYPE.CONTRACT) {
    if (!payload.contractNo) return { ok: false, message: '请选择合同' }
    if (hangDelivery) {
      const deliveryCheck = validateContractDeliveryMode(
        payload.orderAllocs,
        payload.deliveryAllocs,
        amount,
      )
      if (!deliveryCheck.ok) return deliveryCheck
    }
    const splits = hangDelivery
      ? orderSplitsFromDeliveryRows(payload.deliveryAllocs)
      : hangOrder
        ? positiveAllocations(payload.orderAllocs)
        : []
    if (hangOrder && !splits.length) {
      return { ok: false, message: '请按销售订单填写本次回款' }
    }
    if (splits.length) {
      const allocSum = hangDelivery
        ? splits.reduce((s, row) => round2(s + row.amount), 0)
        : sumAllocAmounts(payload.orderAllocs)
      if (Math.abs(allocSum - amount) > 0.009) {
        return {
          ok: false,
          message: hangDelivery
            ? `各发货单「本次回款」合计 ¥${allocSum.toFixed(2)} 须等于回款金额 ¥${amount.toFixed(2)}`
            : `各订单「本次回款」合计 ¥${allocSum.toFixed(2)} 须等于回款金额 ¥${amount.toFixed(2)}`,
        }
      }
      for (const split of splits) {
        const res = addSalesPayment({
          ...base,
          contractNo: payload.contractNo,
          salesOrderNos: [split.salesOrderNo],
          salesOrderNo: split.salesOrderNo,
          amount: split.amount,
          deliveryAllocs: hangDelivery
            ? toPaymentDeliveryAllocs(
                (payload.deliveryAllocs || []).filter((r) => r.salesOrderNo === split.salesOrderNo),
              )
            : [],
          remark: payload.remark
            ? `${payload.remark}（订单 ${split.salesOrderNo}）`
            : `合同回款拆分 · ${split.salesOrderNo}`,
        })
        if (!res.ok) {
          createdIds.forEach((id) => deleteSalesPayment(id))
          return res
        }
        if (res.data?.id) createdIds.push(res.data.id)
      }
      return { ok: true, ids: createdIds, splitCount: splits.length }
    }
    const res = addSalesPayment({
      ...base,
      contractNo: payload.contractNo,
      salesOrderNos: [],
      salesOrderNo: '',
      amount,
    })
    if (!res.ok) return res
    if (res.data?.id) createdIds.push(res.data.id)
    return { ok: true, ids: createdIds, splitCount: 0 }
  }

  if (!payload.salesOrderNo) return { ok: false, message: '请选择销售订单' }
  const res = addSalesPayment({
    ...base,
    contractNo: '',
    salesOrderNos: [payload.salesOrderNo],
    salesOrderNo: payload.salesOrderNo,
    amount,
    deliveryAllocs: hangDelivery ? toPaymentDeliveryAllocs(payload.deliveryAllocs) : [],
  })
  if (!res.ok) return res
  if (res.data?.id) createdIds.push(res.data.id)
  return { ok: true, ids: createdIds, splitCount: 0 }
}

function invoiceOrderNos(payload = {}) {
  if (Array.isArray(payload.salesOrderNos) && payload.salesOrderNos.length) {
    return payload.salesOrderNos.map((n) => String(n || '').trim()).filter(Boolean)
  }
  const one = String(payload.salesOrderNo || '').trim()
  return one ? [one] : []
}

function saveInvoice(payload) {
  const invoiceNo = String(payload.invoiceNo || '').trim()
  if (!(Number(payload.amount) > 0) && !invoiceNo) {
    return { ok: false, message: '请填写开票金额或发票号码' }
  }
  const isOrder = payload.linkType === PAYMENT_LINK_TYPE.SALES_ORDER
  const salesOrderNos = invoiceOrderNos(payload)
  if (!isOrder && !payload.nodeName) return { ok: false, message: '请选择回款节点' }
  if (isOrder && !salesOrderNos.length) return { ok: false, message: '请选择销售订单' }
  if (!isOrder && !payload.contractNo) return { ok: false, message: '请选择合同' }
  if (payload.requireOrders && !salesOrderNos.length) {
    return { ok: false, message: '请选择本张发票覆盖的销售订单' }
  }
  if (payload.requireDeliveries && !(payload.deliveryCodes || []).length) {
    return { ok: false, message: '请选择本张发票覆盖的发货单' }
  }

  return addSalesInvoice({
    planId: payload.planId || '',
    node: payload.node || null,
    linkType: isOrder ? PAYMENT_LINK_TYPE.SALES_ORDER : PAYMENT_LINK_TYPE.CONTRACT,
    contractNo: isOrder ? '' : payload.contractNo || '',
    salesOrderNo: salesOrderNos[0] || '',
    salesOrderNos,
    deliveryCodes: payload.deliveryCodes || [],
    customerName: payload.customerName || '',
    nodeName: payload.nodeName || '',
    amount: payload.amount,
    taxRate: payload.taxRate,
    taxAmount: payload.taxAmount,
    invoiceNo,
    invoiceDate: payload.invoiceDate || '',
    remark: payload.remark || '',
  })
}

/**
 * 回款 / 开票可单独登记，也可一次提交。
 * 两笔都成功才算完成；后一笔失败时撤回已写入的前一笔。
 */
export function savePaymentAndInvoice({
  includePayment,
  includeInvoice,
  payment,
  invoice,
  invoices,
}) {
  if (!includePayment && !includeInvoice) {
    return { ok: false, message: '请至少登记回款或开票中的一项' }
  }

  const invoiceRows =
    Array.isArray(invoices) && invoices.length ? invoices : invoice ? [invoice] : []
  const firstInvoice = invoiceRows[0] || invoice || {}
  const planSnap = snapshotPlanPayMethod(
    findPlan({
      linkType: payment?.linkType || firstInvoice.linkType,
      contractNo: payment?.contractNo || firstInvoice.contractNo,
      salesOrderNo: payment?.salesOrderNo || firstInvoice.salesOrderNo,
      nodeName: payment?.nodeName || firstInvoice.nodeName,
    }),
  )

  const createdPaymentIds = []
  let splitCount = 0
  if (includePayment) {
    const payRes = savePayments(payment || {})
    if (!payRes.ok) {
      restorePlanPayMethod(planSnap)
      return payRes
    }
    createdPaymentIds.push(...(payRes.ids || []))
    splitCount = payRes.splitCount || 0
  }

  const invoiceIds = []
  if (includeInvoice) {
    if (!invoiceRows.length) {
      rollbackCreated({ paymentIds: createdPaymentIds, planSnap })
      return { ok: false, message: '请填写开票信息' }
    }
    for (let i = 0; i < invoiceRows.length; i += 1) {
      const invRes = saveInvoice(invoiceRows[i] || {})
      if (!invRes.ok) {
        rollbackCreated({ paymentIds: createdPaymentIds, invoiceIds, planSnap })
        return {
          ok: false,
          message:
            invoiceRows.length > 1 ? `第 ${i + 1} 张发票：${invRes.message}` : invRes.message,
        }
      }
      if (invRes.data?.id) invoiceIds.push(invRes.data.id)
    }
  }

  return {
    ok: true,
    paymentIds: createdPaymentIds,
    invoiceId: invoiceIds[0] || '',
    invoiceIds,
    splitCount,
    includePayment: Boolean(includePayment),
    includeInvoice: Boolean(includeInvoice),
  }
}
