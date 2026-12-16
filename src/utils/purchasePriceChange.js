/**
 * 采购订单变更：状态、重算、汇总、审批展示
 * 支持调价、取消行、改数量/交期、整单换供应商（Mock）
 */
import { formatNumber, roundNumber } from '@/utils/numberFormat'
import { hasSettleUnit, resolvePricingQty } from '@/utils/settleUnit'
import { inboundLocationTypeLabel } from '@/utils/inboundBatchDisplay'
import { normalizePurchaseOrderType } from '@/mock/purchaseOrderOptions'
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

/** 采购订单列表「变更状态」展示文案（兼容旧文案；列表已并入单据状态） */
export function purchaseOrderChangeStatusLabel(status) {
  if (status === PURCHASE_PRICE_CHANGE_STATUS.PENDING) return '变更中'
  if (status === PURCHASE_PRICE_CHANGE_STATUS.DRAFT) return '变更草稿'
  if (status === PURCHASE_PRICE_CHANGE_STATUS.APPROVED) return '已通过'
  if (status === PURCHASE_PRICE_CHANGE_STATUS.REJECTED) return '变更已拒绝'
  return '-'
}

export function purchaseOrderChangeStatusColor(label) {
  if (label === '已通过') return 'success'
  if (label === '变更已拒绝' || label === '已拒绝') return 'error'
  if (label === '变更中' || label === '变更审核中') return 'warning'
  if (label === '变更草稿') return 'default'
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

/**
 * 采购订单变更可改的基本信息（不含采购单号）
 * 与采购订单表头对齐：采购类型、紧急度、销售订单、合同、采购员、供应商与结算、交付与备注
 */
export const PURCHASE_ORDER_CHANGE_HEADER_KEYS = [
  'applyType',
  'urgency',
  'salesOrderNo',
  'contractNo',
  'purchaser',
  'supplier',
  'contactPerson',
  'contactPhone',
  'settlementType',
  'settlementMethod',
  'settlementCycle',
  'deliveryMethod',
  'leadTimeDays',
  'deliveryDate',
  'receivingLocationType',
  'receivingWarehouse',
  'shippingAddress',
  'remark',
]

export const PURCHASE_ORDER_CHANGE_HEADER_LABELS = {
  applyType: '采购类型',
  urgency: '紧急度',
  salesOrderNo: '销售订单',
  contractNo: '合同编号',
  purchaser: '采购员',
  supplier: '供应商',
  contactPerson: '联系人',
  contactPhone: '联系方式',
  settlementType: '结算类型',
  settlementMethod: '结算方式',
  settlementCycle: '结算周期',
  deliveryMethod: '交货方式',
  leadTimeDays: '供货期/天',
  deliveryDate: '交货日期',
  receivingLocationType: '收货位置',
  receivingWarehouse: '收货仓库',
  shippingAddress: '交货地址',
  remark: '备注',
}

function headerScalar(key, value) {
  if (key === 'applyType') return normalizePurchaseOrderType(value)
  if (key === 'urgency') {
    const text = String(value || '').trim()
    if (text === '特急' || text === '加急') return '特急'
    if (text === '紧急') return '紧急'
    return '正常'
  }
  if (key === 'leadTimeDays') {
    if (value == null || value === '') return ''
    const n = Number(value)
    return Number.isFinite(n) ? n : ''
  }
  if (key === 'deliveryDate') {
    if (!value) return ''
    if (typeof value?.format === 'function') return value.format('YYYY-MM-DD')
    return String(value).slice(0, 10)
  }
  if (value == null || value === undefined) return ''
  return value
}

export function snapshotPurchaseOrderChangeHeader(order = {}) {
  const snap = {}
  PURCHASE_ORDER_CHANGE_HEADER_KEYS.forEach((key) => {
    snap[key] = headerScalar(key, order[key])
  })
  return snap
}

export function isPurchaseOrderChangeHeaderChanged(oldHeader = {}, newHeader = {}) {
  return PURCHASE_ORDER_CHANGE_HEADER_KEYS.some(
    (key) =>
      String(headerScalar(key, oldHeader[key]) ?? '') !==
      String(headerScalar(key, newHeader[key]) ?? ''),
  )
}

function formatPurchaseHeaderDiffValue(key, value) {
  const v = headerScalar(key, value)
  if (v == null || v === '') return '—'
  if (key === 'receivingLocationType') return inboundLocationTypeLabel(v)
  return String(v)
}

export function listPurchaseOrderChangeHeaderDiffs(oldHeader = {}, newHeader = {}) {
  return PURCHASE_ORDER_CHANGE_HEADER_KEYS.filter(
    (key) =>
      String(headerScalar(key, oldHeader[key]) ?? '') !==
      String(headerScalar(key, newHeader[key]) ?? ''),
  ).map((key) => ({
    key,
    label: PURCHASE_ORDER_CHANGE_HEADER_LABELS[key] || key,
    oldValue: formatPurchaseHeaderDiffValue(key, oldHeader[key]),
    newValue: formatPurchaseHeaderDiffValue(key, newHeader[key]),
  }))
}

/** 旧变更单没有头快照时，用供应商字段补一份，避免对比丢供应商变更 */
function resolveStoredPurchaseChangeHeaders(record = {}) {
  if (record.headerOld && record.headerNew) {
    return {
      headerOld: snapshotPurchaseOrderChangeHeader(record.headerOld),
      headerNew: snapshotPurchaseOrderChangeHeader(record.headerNew),
    }
  }
  const oldSupplier = String(record.oldSupplierName || record.supplierName || '').trim()
  const headerOld = record.headerOld
    ? snapshotPurchaseOrderChangeHeader(record.headerOld)
    : snapshotPurchaseOrderChangeHeader({ supplier: oldSupplier })
  const headerNew = record.headerNew
    ? snapshotPurchaseOrderChangeHeader(record.headerNew)
    : snapshotPurchaseOrderChangeHeader({
        ...headerOld,
        supplier: String(record.newSupplierName || record.newSupplierId || oldSupplier).trim(),
      })
  return { headerOld, headerNew }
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

function nextPurchaseChangeLineId() {
  return `po-line-chg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
}

/** 本次变更新增的明细（原单没有这一行） */
export function isNewPurchasePriceChangeLine(row) {
  return Boolean(row?.isNewLine)
}

/** 未生成收货/入库单时才可「取消行」 */
export function canCancelPurchasePriceChangeLine(row) {
  if (!row || row.isNewLine || row.cancelled || row.oldCancelled) return false
  return !row.hasReceiptOrInbound
}

export function isPurchasePriceChangeLineChanged(row) {
  if (!row) return false
  if (isNewPurchasePriceChangeLine(row)) return !row.cancelled
  if (Boolean(row.cancelled) !== Boolean(row.oldCancelled)) return true
  const numericChecks = [
    [row.newUnitPriceExTax, row.oldUnitPriceExTax],
    [row.newUnitPriceInTax, row.oldUnitPriceInTax],
    [row.newQty, row.oldQty],
    [row.newPurchaseQty, row.oldPurchaseQty],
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
        productId: line.productId || '',
        productCode: line.productCode || line.itemCode || '',
        productName: line.productName || line.itemName || '',
        specModel: line.specModel || '',
        material: line.material || '',
        unit: line.settleUnit || line.unit || '',
        purchaseUnit: line.unit || '',
        standardUnitWeight: line.standardUnitWeight,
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
        receivingLocationType: line.receivingLocationType || order?.receivingLocationType || '',
        receivingWarehouse: line.receivingWarehouse || order?.receivingWarehouse || '',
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
  // 没有结算单位时，采购数量就是计价数量。有结算单位时两者分开改，互不覆盖。
  if (!row.cancelled && !hasSettleUnit(row)) {
    newPurchaseQty = newQty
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
  if (next.isNewLine) {
    next.oldQty = 0
    next.oldPurchaseQty = 0
    next.oldUnitPriceExTax = 0
    next.oldUnitPriceInTax = 0
    next.oldDeliveryDate = ''
    next.oldCancelled = false
    next.receivedOrInboundQty = 0
    next.hasReceiptOrInbound = false
  }
  return recalcPurchasePriceChangeLine(next, { taxModeExcluding })
}

/** 新增一行变更明细：原数量、原单价为 0，差额记全额新增 */
export function buildPurchasePriceChangeNewLine(partial = {}) {
  const qty = Number(partial.newQty) > 0 ? Number(partial.newQty) : 1
  const taxRate = Number(partial.taxRate) || 13
  const unitPriceExTax = round2(Number(partial.newUnitPriceExTax) || 0)
  const row = {
    poLineId: partial.poLineId || nextPurchaseChangeLineId(),
    isNewLine: true,
    copiedFromLineId: partial.copiedFromLineId || '',
    productId: partial.productId || '',
    productCode: partial.productCode || '',
    productName: partial.productName || '',
    specModel: partial.specModel || '',
    material: partial.material || '',
    itemType: partial.itemType || '物料',
    category: partial.category || '',
    variantSummary: partial.variantSummary || '',
    unit: partial.unit || '个',
    purchaseUnit: partial.purchaseUnit || partial.unit || '个',
    settleUnit: partial.settleUnit || '',
    standardUnitWeight: partial.standardUnitWeight,
    qty,
    oldQty: 0,
    newQty: qty,
    purchaseQty: Number(partial.newPurchaseQty) > 0 ? Number(partial.newPurchaseQty) : qty,
    oldPurchaseQty: 0,
    newPurchaseQty: Number(partial.newPurchaseQty) > 0 ? Number(partial.newPurchaseQty) : qty,
    receivedOrInboundQty: 0,
    oldDeliveryDate: '',
    newDeliveryDate: String(partial.newDeliveryDate || '').slice(0, 10),
    taxRate,
    oldCancelled: false,
    cancelled: false,
    hasReceiptOrInbound: false,
    oldUnitPriceExTax: 0,
    oldUnitPriceInTax: 0,
    newUnitPriceExTax: unitPriceExTax,
    newUnitPriceInTax: round2(
      Number(partial.newUnitPriceInTax) || deriveInTax(unitPriceExTax, taxRate),
    ),
    receivingLocationType: partial.receivingLocationType || '',
    receivingWarehouse: partial.receivingWarehouse || '',
  }
  return recalcPurchasePriceChangeLine(row, { taxModeExcluding: true })
}

/** 复制已有变更行 → 新增行 */
export function copyPurchasePriceChangeDraftLine(row) {
  if (!row || row.cancelled) return null
  return buildPurchasePriceChangeNewLine({
    copiedFromLineId: row.poLineId || '',
    productId: row.productId || '',
    productCode: row.productCode || '',
    productName: row.productName || '',
    specModel: row.specModel || '',
    material: row.material || '',
    itemType: row.itemType || '物料',
    category: row.category || '',
    variantSummary: row.variantSummary || '',
    unit: row.unit || '个',
    purchaseUnit: row.purchaseUnit || row.unit || '个',
    settleUnit: row.settleUnit || '',
    standardUnitWeight: row.standardUnitWeight,
    newPurchaseQty: Math.max(Number(row.newPurchaseQty) || 0, 1),
    taxRate: row.taxRate,
    newUnitPriceExTax: row.newUnitPriceExTax,
    newUnitPriceInTax: row.newUnitPriceInTax,
    newQty: Math.max(Number(row.newQty) || 0, 1),
    newDeliveryDate: row.newDeliveryDate || '',
    receivingLocationType: row.receivingLocationType || '',
    receivingWarehouse: row.receivingWarehouse || '',
  })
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

function purchaseLineDiffLabel(row, index) {
  return row?.productName || row?.productCode || `明细${index + 1}`
}

function pushPurchaseLineDiff(rows, row, index, field, label, beforeText, afterText) {
  if (String(beforeText ?? '') === String(afterText ?? '')) return
  rows.push({
    field: `line:${row.poLineId || index}:${field}`,
    label: `明细 · ${purchaseLineDiffLabel(row, index)} · ${label}`,
    beforeText: beforeText || '—',
    afterText: afterText || '—',
  })
}

function formatPurchaseDiffQty(qty, unit) {
  const text = formatNumber(qty, 4, { empty: '—' })
  if (!text || text === '—') return '—'
  return unit ? `${text} ${unit}` : text
}

/** 采购变更单 → 变更对比（订单头 + 有差异的明细） */
export function buildPurchaseOrderChangeDiffRows(change = {}) {
  const rows = []
  const headers = resolveStoredPurchaseChangeHeaders(change)
  listPurchaseOrderChangeHeaderDiffs(headers.headerOld, headers.headerNew).forEach((d) => {
    rows.push({
      field: `header:${d.key}`,
      label: d.label,
      beforeText: d.oldValue,
      afterText: d.newValue,
    })
  })
  ;(change.lines || []).forEach((raw, index) => {
    const row = normalizePurchasePriceChangeLine(raw, change.taxModeExcluding !== false)
    if (!isPurchasePriceChangeLineChanged(row)) return
    const unit = row.unit || ''
    if (isNewPurchasePriceChangeLine(row)) {
      rows.push({
        field: `line:${row.poLineId || index}:new`,
        label: `明细 · ${purchaseLineDiffLabel(row, index)}`,
        beforeText: '—',
        afterText: row.cancelled
          ? '新增后取消'
          : hasSettleUnit(row)
            ? `新增（采购 ${formatPurchaseDiffQty(row.newPurchaseQty, row.purchaseUnit || '')}，结算 ${formatPurchaseDiffQty(row.newQty, row.settleUnit || unit)}）`
            : `新增（数量 ${formatPurchaseDiffQty(row.newQty, row.purchaseUnit || unit)}）`,
      })
      return
    }
    if (Boolean(row.cancelled) !== Boolean(row.oldCancelled)) {
      pushPurchaseLineDiff(
        rows,
        row,
        index,
        'cancelled',
        '行状态',
        row.oldCancelled ? '已取消' : '正常',
        row.cancelled ? '已取消' : '正常',
      )
    }
    if (hasSettleUnit(row)) {
      pushPurchaseLineDiff(
        rows,
        row,
        index,
        'purchaseQty',
        '采购数量',
        formatPurchaseDiffQty(row.oldPurchaseQty, row.purchaseUnit || ''),
        formatPurchaseDiffQty(row.newPurchaseQty, row.purchaseUnit || ''),
      )
      pushPurchaseLineDiff(
        rows,
        row,
        index,
        'settleQty',
        '结算数量',
        formatPurchaseDiffQty(row.oldQty, row.settleUnit || unit),
        formatPurchaseDiffQty(row.newQty, row.settleUnit || unit),
      )
    } else {
      pushPurchaseLineDiff(
        rows,
        row,
        index,
        'qty',
        '采购数量',
        formatPurchaseDiffQty(row.oldQty, row.purchaseUnit || unit),
        formatPurchaseDiffQty(row.newQty, row.purchaseUnit || unit),
      )
    }
    pushPurchaseLineDiff(
      rows,
      row,
      index,
      'deliveryDate',
      '交期',
      row.oldDeliveryDate || '—',
      row.newDeliveryDate || '—',
    )
    pushPurchaseLineDiff(
      rows,
      row,
      index,
      'unitPriceExTax',
      '单价(不含税)',
      formatPurchasePriceChangeAbsMoney(row.oldUnitPriceExTax),
      formatPurchasePriceChangeAbsMoney(row.newUnitPriceExTax),
    )
    pushPurchaseLineDiff(
      rows,
      row,
      index,
      'unitPriceInTax',
      '单价(含税)',
      formatPurchasePriceChangeAbsMoney(row.oldUnitPriceInTax),
      formatPurchasePriceChangeAbsMoney(row.newUnitPriceInTax),
    )
  })
  return rows
}

export function buildPurchasePriceChangeApprovalGroups(changes = []) {
  return (changes || []).map((change) => {
    const items = [
      {
        name: change.submitter || change.creator || '—',
        role: '订单变更申请',
        step: '提交',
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
        step: '审核',
        result: change.status === PURCHASE_PRICE_CHANGE_STATUS.APPROVED ? '已通过' : '已驳回',
        time: change.approvedAt || '—',
        opinion: change.opinion || '',
      })
    } else if (change.status === PURCHASE_PRICE_CHANGE_STATUS.PENDING) {
      items.push({
        name: '',
        role: '订单变更审核',
        step: '审核',
        result: '待审核',
        pending: true,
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
