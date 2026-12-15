/**
 * 采购订单变更：状态、重算、汇总、审批展示
 * 支持调价、取消行、改数量/交期、整单换供应商（Mock）
 */
import { formatNumber, roundNumber } from '@/utils/numberFormat'
import { hasSettleUnit, resolvePricingQty } from '@/utils/settleUnit'
import {
  calcPoLineInboundSettleQty,
  calcPoLineReceivedQty,
  poLineHasReceiptOrInboundDoc,
} from '@/utils/purchaseLineInbound'

export const PURCHASE_PRICE_CHANGE_STATUS = {
  DRAFT: '草稿',
  PENDING: '待审核',
  APPROVED: '已通过',
  REJECTED: '已驳回',
  CANCELLED: '已作废',
}

/** 列表筛选项（对标销售订单变更） */
export const purchasePriceChangeStatusOptions = [
  { label: PURCHASE_PRICE_CHANGE_STATUS.DRAFT, value: PURCHASE_PRICE_CHANGE_STATUS.DRAFT },
  { label: PURCHASE_PRICE_CHANGE_STATUS.PENDING, value: PURCHASE_PRICE_CHANGE_STATUS.PENDING },
  { label: PURCHASE_PRICE_CHANGE_STATUS.APPROVED, value: PURCHASE_PRICE_CHANGE_STATUS.APPROVED },
  { label: PURCHASE_PRICE_CHANGE_STATUS.REJECTED, value: PURCHASE_PRICE_CHANGE_STATUS.REJECTED },
  { label: PURCHASE_PRICE_CHANGE_STATUS.CANCELLED, value: PURCHASE_PRICE_CHANGE_STATUS.CANCELLED },
]

export const PURCHASE_PRICE_CHANGE_REASON_OPTIONS = [
  { value: '供应商调价', label: '供应商调价' },
  { value: '材质变更', label: '材质变更' },
  { value: '汇率调整', label: '汇率调整' },
  { value: '合同议价', label: '合同议价' },
  { value: '其他', label: '其他' },
]

/** 变更单号前缀：采购价格变更 */
export const PURCHASE_PRICE_CHANGE_NO_PREFIX = 'CGJGBG'

export function purchasePriceChangeStatusColor(status) {
  if (status === PURCHASE_PRICE_CHANGE_STATUS.APPROVED) return 'success'
  if (status === PURCHASE_PRICE_CHANGE_STATUS.REJECTED) return 'error'
  if (status === PURCHASE_PRICE_CHANGE_STATUS.PENDING) return 'warning'
  if (status === PURCHASE_PRICE_CHANGE_STATUS.DRAFT) return 'default'
  if (status === PURCHASE_PRICE_CHANGE_STATUS.CANCELLED) return 'default'
  return 'default'
}

/** 变更原因展示（采购为单选字符串） */
export function formatPurchasePriceChangeReason(reasonType) {
  const text = String(reasonType || '').trim()
  return text || '—'
}

/** 采购订单列表「变更状态」展示文案 */
export function purchaseOrderChangeStatusLabel(status) {
  if (status === PURCHASE_PRICE_CHANGE_STATUS.PENDING) return '变更审核中'
  if (status === PURCHASE_PRICE_CHANGE_STATUS.APPROVED) return '已通过'
  if (status === PURCHASE_PRICE_CHANGE_STATUS.REJECTED) return '已拒绝'
  return '-'
}

export function purchaseOrderChangeStatusColor(label) {
  if (label === '已通过') return 'success'
  if (label === '已拒绝') return 'error'
  if (label === '变更审核中') return 'warning'
  return 'default'
}

export function round2(n) {
  const r = roundNumber(Number(n) || 0, 4)
  return Number.isFinite(r) ? r : 0
}

export function lineChangeAmount(qty, unitPrice) {
  return round2((Number(qty) || 0) * (Number(unitPrice) || 0))
}

function deriveInTax(ex, taxRate) {
  return round2((Number(ex) || 0) * (1 + (Number(taxRate) || 0) / 100))
}

function deriveExTax(inc, taxRate) {
  const rate = Number(taxRate) || 0
  const inTax = Number(inc) || 0
  return rate >= 0 ? round2(inTax / (1 + rate / 100)) : round2(inTax)
}

/** 行上已收货 / 已入库数量（发起时快照，用于数量下限校验） */
export function calcPoLineReceivedOrInboundQty(order, line) {
  const received = calcPoLineReceivedQty(order, line)
  const inbound = calcPoLineInboundSettleQty(order, line)
  return Math.max(received, inbound)
}

/** 订单任一明细已有收货/入库则禁止整单换供应商 */
export function purchaseOrderHasAnyReceiptOrInbound(order) {
  for (const line of order?.lineItems || []) {
    if (poLineHasReceiptOrInboundDoc(order, line)) return true
    if (calcPoLineReceivedOrInboundQty(order, line) > 1e-9) return true
  }
  return false
}

/** 头供应商是否变更：newSupplierId 有值且不等于 oldSupplierId */
export function isPurchasePriceChangeSupplierChanged(record = {}) {
  const oldId = String(record.oldSupplierId || record.supplierName || '').trim()
  const newId = String(record.newSupplierId || '').trim()
  return Boolean(newId) && newId !== oldId
}

/** 从采购订单解析供应商快照（Mock 用供应商名称作 id） */
export function resolvePurchasePriceChangeSupplierFields(order) {
  const name = String(order?.supplier || '').trim()
  return {
    supplierName: name,
    oldSupplierId: name,
    oldSupplierName: name,
    newSupplierId: '',
    newSupplierName: '',
  }
}

/** 行交期：行无则取头 deliveryDate */
function resolveLineDeliveryDate(order, line) {
  return String(line?.deliveryDate || order?.deliveryDate || '').trim() || ''
}

/** 未取消行行交期的最晚值，用于回写订单头 deliveryDate */
export function resolveLatestDeliveryDateFromLines(lines = []) {
  const dates = (lines || [])
    .filter((row) => !row.cancelled)
    .map((row) => String(row.newDeliveryDate || row.deliveryDate || '').trim())
    .filter(Boolean)
  if (!dates.length) return ''
  return [...dates].sort().pop()
}

/** 未生成收货/入库单时才可「取消行」 */
export function canCancelPurchasePriceChangeLine(row) {
  if (!row || row.cancelled || row.oldCancelled) return false
  return !row.hasReceiptOrInbound
}

export function isPurchasePriceChangeLineChanged(row) {
  if (!row) return false
  if (Boolean(row.cancelled) !== Boolean(row.oldCancelled)) return true
  const numericChecks = [
    [row.newUnitPriceExTax, row.oldUnitPriceExTax],
    [row.newUnitPriceInTax, row.oldUnitPriceInTax],
    [row.newQty, row.oldQty],
  ]
  if (numericChecks.some(([a, b]) => Math.abs((Number(a) || 0) - (Number(b) || 0)) > 1e-9)) {
    return true
  }
  const oldDate = String(row.oldDeliveryDate || '').trim()
  const newDate = String(row.newDeliveryDate || '').trim()
  if (oldDate !== newDate) return true
  return false
}

export function buildPurchasePriceChangeDraftLines(order) {
  return (order?.lineItems || [])
    .filter((line) => line.productName || line.itemName || line.productCode || line.itemCode)
    .map((line) => {
      const qty = resolvePricingQty(line)
      const taxRate = Number(line.taxRate) || 0
      const oldUnitPriceExTax = round2(Number(line.unitPriceExTax) || 0)
      const oldUnitPriceInTax = round2(
        Number(line.unitPriceInTax) || deriveInTax(oldUnitPriceExTax, taxRate),
      )
      const alreadyCancelled = Boolean(line.cancelled)
      const receivedOrInboundQty = calcPoLineReceivedOrInboundQty(order, line)
      const deliveryDate = resolveLineDeliveryDate(order, line)
      const row = {
        poLineId: line.id,
        productCode: line.productCode || line.itemCode || '',
        productName: line.productName || line.itemName || '',
        specModel: line.specModel || '',
        material: line.material || '',
        unit: line.settleUnit || line.unit || '',
        qty,
        oldQty: qty,
        newQty: qty,
        purchaseQty: Number(line.purchaseQty) || 0,
        oldPurchaseQty: Number(line.purchaseQty) || 0,
        newPurchaseQty: Number(line.purchaseQty) || 0,
        receivedOrInboundQty,
        oldDeliveryDate: deliveryDate,
        newDeliveryDate: deliveryDate,
        settleUnit: line.settleUnit || '',
        taxRate,
        oldCancelled: alreadyCancelled,
        cancelled: alreadyCancelled,
        hasReceiptOrInbound: poLineHasReceiptOrInboundDoc(order, line),
        oldUnitPriceExTax,
        oldUnitPriceInTax,
        newUnitPriceExTax: oldUnitPriceExTax,
        newUnitPriceInTax: oldUnitPriceInTax,
      }
      return recalcPurchasePriceChangeLine(row, { taxModeExcluding: true })
    })
}

export function recalcPurchasePriceChangeLine(row, options = {}) {
  const taxModeExcluding = options.taxModeExcluding !== false
  const oldQty = Number(row.oldQty ?? row.qty) || 0
  let newQty = Number(row.newQty ?? row.qty) || 0
  if (row.cancelled) newQty = 0
  const oldPurchaseQty = Number(row.oldPurchaseQty ?? row.purchaseQty) || 0
  let newPurchaseQty = Number(row.newPurchaseQty ?? row.purchaseQty) || 0
  if (row.cancelled) newPurchaseQty = 0
  // 改计价数量时按比例同步采购数量（有结算单位时采购量与结算量可能不同）
  if (!row.cancelled && Number.isFinite(Number(row.newQty))) {
    if (hasSettleUnit(row)) {
      newPurchaseQty =
        oldPurchaseQty > 0 && oldQty > 0
          ? round2(oldPurchaseQty * (newQty / oldQty))
          : newPurchaseQty
    } else {
      newPurchaseQty = newQty
    }
  }
  const taxRate = Number(row.taxRate) || 0
  row.taxRate = taxRate
  row.oldQty = oldQty
  row.newQty = newQty
  row.qty = newQty
  row.oldPurchaseQty = oldPurchaseQty
  row.newPurchaseQty = newPurchaseQty
  row.purchaseQty = newPurchaseQty

  row.oldUnitPriceExTax = round2(Number(row.oldUnitPriceExTax) || 0)
  row.oldUnitPriceInTax = round2(
    Number(row.oldUnitPriceInTax) || deriveInTax(row.oldUnitPriceExTax, taxRate),
  )
  row.oldAmountExTax = lineChangeAmount(oldQty, row.oldUnitPriceExTax)
  row.oldAmountInTax = lineChangeAmount(oldQty, row.oldUnitPriceInTax)

  if (taxModeExcluding) {
    row.newUnitPriceExTax = round2(Number(row.newUnitPriceExTax) || 0)
    row.newUnitPriceInTax = deriveInTax(row.newUnitPriceExTax, taxRate)
  } else {
    row.newUnitPriceInTax = round2(Number(row.newUnitPriceInTax) || 0)
    row.newUnitPriceExTax = deriveExTax(row.newUnitPriceInTax, taxRate)
  }

  row.newAmountExTax = lineChangeAmount(newQty, row.newUnitPriceExTax)
  row.newAmountInTax = lineChangeAmount(newQty, row.newUnitPriceInTax)
  row.deltaAmountExTax = round2(row.newAmountExTax - row.oldAmountExTax)
  row.deltaAmountInTax = round2(row.newAmountInTax - row.oldAmountInTax)
  return row
}

export function summarizePurchasePriceChangeLines(lines = []) {
  const changed = (lines || []).filter(isPurchasePriceChangeLineChanged)
  const oldAmountExTax = round2(
    (lines || []).reduce((s, row) => s + (Number(row.oldAmountExTax) || 0), 0),
  )
  const newAmountExTax = round2(
    (lines || []).reduce((s, row) => s + (Number(row.newAmountExTax) || 0), 0),
  )
  const oldAmountInTax = round2(
    (lines || []).reduce((s, row) => s + (Number(row.oldAmountInTax) || 0), 0),
  )
  const newAmountInTax = round2(
    (lines || []).reduce((s, row) => s + (Number(row.newAmountInTax) || 0), 0),
  )
  return {
    changedCount: changed.length,
    oldAmountExTax,
    newAmountExTax,
    deltaAmountExTax: round2(newAmountExTax - oldAmountExTax),
    oldAmountInTax,
    newAmountInTax,
    deltaAmountInTax: round2(newAmountInTax - oldAmountInTax),
    changedLines: changed,
  }
}

export function normalizePurchasePriceChangeLine(row, taxModeExcluding = true) {
  const next = { ...row }
  if (next.taxRate == null || next.taxRate === '') next.taxRate = 13
  if (next.oldQty == null) next.oldQty = Number(next.qty) || 0
  if (next.newQty == null) next.newQty = Number(next.qty) || 0
  if (next.oldPurchaseQty == null) next.oldPurchaseQty = Number(next.purchaseQty) || 0
  if (next.newPurchaseQty == null) next.newPurchaseQty = Number(next.purchaseQty) || 0
  if (next.receivedOrInboundQty == null) next.receivedOrInboundQty = 0
  if (next.oldDeliveryDate == null) next.oldDeliveryDate = ''
  if (next.newDeliveryDate == null) next.newDeliveryDate = next.oldDeliveryDate || ''
  if (next.oldCancelled == null) next.oldCancelled = false
  if (next.cancelled == null) next.cancelled = Boolean(next.oldCancelled)
  if (next.hasReceiptOrInbound == null) next.hasReceiptOrInbound = false
  return recalcPurchasePriceChangeLine(next, { taxModeExcluding })
}

export function normalizePurchasePriceChangeRecord(record) {
  if (!record) return record
  const taxModeExcluding = record.taxModeExcluding !== false
  const lines = (record.lines || []).map((row) =>
    normalizePurchasePriceChangeLine(row, taxModeExcluding),
  )
  const summary = summarizePurchasePriceChangeLines(lines)
  const supplierName = String(record.supplierName || record.oldSupplierName || '').trim()
  const oldSupplierId = String(record.oldSupplierId || supplierName).trim()
  const oldSupplierName = String(record.oldSupplierName || supplierName).trim()
  return {
    ...record,
    taxModeExcluding,
    supplierName: supplierName || oldSupplierName,
    oldSupplierId,
    oldSupplierName,
    newSupplierId: String(record.newSupplierId || '').trim(),
    newSupplierName: String(record.newSupplierName || record.newSupplierId || '').trim(),
    lines,
    oldAmountExTax: summary.oldAmountExTax,
    newAmountExTax: summary.newAmountExTax,
    deltaAmountExTax: summary.deltaAmountExTax,
    oldAmountInTax: summary.oldAmountInTax,
    newAmountInTax: summary.newAmountInTax,
    deltaAmountInTax: summary.deltaAmountInTax,
  }
}

function formatGroupedSmartMoney(absVal, maxDecimals = 4) {
  const text = formatNumber(absVal, maxDecimals, { empty: '' })
  if (!text) return '—'
  const neg = text.startsWith('-')
  const raw = neg ? text.slice(1) : text
  const [intPart, dec] = raw.split('.')
  const withSep = Number(intPart).toLocaleString('zh-CN')
  return `${neg ? '-' : ''}${withSep}${dec != null ? `.${dec}` : ''}`
}

export function formatPurchasePriceChangeMoney(val) {
  const n = Number(val)
  if (!Number.isFinite(n)) return '—'
  const prefix = n > 0 ? '+' : n < 0 ? '-' : ''
  return `${prefix}￥${formatGroupedSmartMoney(Math.abs(n))}`
}

export function formatPurchasePriceChangeAbsMoney(val) {
  const n = Number(val)
  if (!Number.isFinite(n)) return '—'
  const sign = n < 0 ? '-' : ''
  return `${sign}￥${formatGroupedSmartMoney(Math.abs(n))}`
}

export function buildPurchasePriceChangeApprovalGroups(changes = []) {
  return (changes || []).map((change) => {
    const items = [
      {
        name: change.submitter || change.creator || '—',
        role: '订单变更申请',
        result: '已提交',
        time: change.submittedAt || change.createdAt || '—',
        opinion: [change.reasonType, change.reason].filter(Boolean).join('：'),
      },
    ]
    if (
      change.status === PURCHASE_PRICE_CHANGE_STATUS.APPROVED ||
      change.status === PURCHASE_PRICE_CHANGE_STATUS.REJECTED
    ) {
      items.push({
        name: change.approver || '—',
        role: change.autoApproved ? '系统自动审批' : '订单变更审核',
        result: change.status === PURCHASE_PRICE_CHANGE_STATUS.APPROVED ? '已通过' : '已驳回',
        time: change.approvedAt || '—',
        opinion: change.opinion || '',
      })
    } else {
      items.push({
        name: '—',
        role: '订单变更审核',
        result: '待审核',
        time: '',
        opinion: '',
      })
    }
    return {
      id: change.id,
      changeNo: change.changeNo,
      status: change.status,
      reasonType: change.reasonType,
      items,
    }
  })
}
