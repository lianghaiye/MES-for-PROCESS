/**
 * 外协订单变更：状态、重算、汇总、审批展示
 * 支持调价、取消行、改数量/交期、整单换供应商、改工序+计价方式+加工单价（Mock）
 */
import { formatNumber, roundNumber } from '@/utils/numberFormat'
import {
  calcWxLineInboundSettleQty,
  calcWxLineReceivedQty,
  wxLineHasReceiptOrInboundDoc,
} from '@/utils/outsourcingInbound'

export const OUTSOURCING_PRICE_CHANGE_STATUS = {
  DRAFT: '草稿',
  PENDING: '待审核',
  APPROVED: '已通过',
  REJECTED: '已驳回',
  CANCELLED: '已作废',
}

/** 列表筛选项（对齐采购订单变更） */
export const outsourcingPriceChangeStatusOptions = [
  { label: OUTSOURCING_PRICE_CHANGE_STATUS.DRAFT, value: OUTSOURCING_PRICE_CHANGE_STATUS.DRAFT },
  {
    label: OUTSOURCING_PRICE_CHANGE_STATUS.PENDING,
    value: OUTSOURCING_PRICE_CHANGE_STATUS.PENDING,
  },
  {
    label: OUTSOURCING_PRICE_CHANGE_STATUS.APPROVED,
    value: OUTSOURCING_PRICE_CHANGE_STATUS.APPROVED,
  },
  {
    label: OUTSOURCING_PRICE_CHANGE_STATUS.REJECTED,
    value: OUTSOURCING_PRICE_CHANGE_STATUS.REJECTED,
  },
  {
    label: OUTSOURCING_PRICE_CHANGE_STATUS.CANCELLED,
    value: OUTSOURCING_PRICE_CHANGE_STATUS.CANCELLED,
  },
]

export const OUTSOURCING_PRICE_CHANGE_REASON_OPTIONS = [
  { value: '供应商调价', label: '供应商调价' },
  { value: '材质变更', label: '材质变更' },
  { value: '汇率调整', label: '汇率调整' },
  { value: '合同议价', label: '合同议价' },
  { value: '其他', label: '其他' },
]

/** 变更单号前缀：外协价格变更（历史兼容） */
export const OUTSOURCING_PRICE_CHANGE_NO_PREFIX = 'WXJGBG'

/** 变更原因展示 */
export function formatOutsourcingPriceChangeReason(reasonType) {
  const text = String(reasonType || '').trim()
  return text || '—'
}

export function outsourcingPriceChangeStatusColor(status) {
  if (status === OUTSOURCING_PRICE_CHANGE_STATUS.APPROVED) return 'success'
  if (status === OUTSOURCING_PRICE_CHANGE_STATUS.REJECTED) return 'error'
  if (status === OUTSOURCING_PRICE_CHANGE_STATUS.PENDING) return 'warning'
  if (status === OUTSOURCING_PRICE_CHANGE_STATUS.DRAFT) return 'default'
  if (status === OUTSOURCING_PRICE_CHANGE_STATUS.CANCELLED) return 'default'
  return 'default'
}

/** 外协订单列表「变更状态」展示文案 */
export function outsourcingOrderChangeStatusLabel(status) {
  if (status === OUTSOURCING_PRICE_CHANGE_STATUS.PENDING) return '变更审核中'
  if (status === OUTSOURCING_PRICE_CHANGE_STATUS.DRAFT) return '变更草稿'
  if (status === OUTSOURCING_PRICE_CHANGE_STATUS.APPROVED) return '已通过'
  if (status === OUTSOURCING_PRICE_CHANGE_STATUS.REJECTED) return '已拒绝'
  return '-'
}

export function outsourcingOrderChangeStatusColor(label) {
  if (label === '已通过') return 'success'
  if (label === '已拒绝') return 'error'
  if (label === '变更审核中') return 'warning'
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

/** 行上已回货 / 已入库数量（发起时快照，用于数量下限校验） */
export function calcWxLineReceivedOrInboundQty(order, line) {
  const received = calcWxLineReceivedQty(order, line)
  const inbound = calcWxLineInboundSettleQty(order, line)
  return Math.max(received, inbound)
}

/** 订单任一明细已有收货/入库则禁止整单换供应商 */
export function outsourcingOrderHasAnyReceiptOrInbound(order) {
  for (const line of order?.lineItems || []) {
    if (wxLineHasReceiptOrInboundDoc(order, line)) return true
    if (calcWxLineReceivedOrInboundQty(order, line) > 1e-9) return true
  }
  return false
}

/** 头供应商是否变更：newSupplierId 有值且不等于 oldSupplierId */
export function isOutsourcingPriceChangeSupplierChanged(record = {}) {
  const oldId = String(record.oldSupplierId || record.supplierName || '').trim()
  const newId = String(record.newSupplierId || '').trim()
  return Boolean(newId) && newId !== oldId
}

/** 从外协订单解析供应商快照（Mock 用供应商名称作 id） */
export function resolveOutsourcingPriceChangeSupplierFields(order) {
  const name = String(order?.supplier || '').trim()
  return {
    supplierName: name,
    oldSupplierId: name,
    oldSupplierName: name,
    newSupplierId: '',
    newSupplierName: '',
  }
}

/** 未生成收货/入库单时才可「取消行」 */
export function canCancelOutsourcingPriceChangeLine(row) {
  if (!row || row.isNewLine || row.cancelled || row.oldCancelled) return false
  return !row.hasReceiptOrInbound
}

function resolveLineSourceProcess(order, line) {
  return {
    id:
      String(line?.sourceProcessId || line?.processId || order?.sourceProcessId || '').trim() || '',
    code:
      String(
        line?.sourceProcessCode || line?.processCode || order?.sourceProcessCode || '',
      ).trim() || '',
    name:
      String(
        line?.sourceProcessName || line?.processName || order?.sourceProcessName || '',
      ).trim() || '',
  }
}

function resolveLinePlanEndDate(order, line) {
  return String(line?.planEndDate || order?.planEndDate || order?.planDate || '').trim() || ''
}

function nextOutsourcingChangeLineId() {
  return `wx-line-chg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
}

/** 本次变更新增的明细（原单没有这一行） */
export function isNewOutsourcingPriceChangeLine(row) {
  return Boolean(row?.isNewLine)
}

export function isOutsourcingPriceChangeLineChanged(row) {
  if (!row) return false
  if (isNewOutsourcingPriceChangeLine(row)) return !row.cancelled
  if (Boolean(row.cancelled) !== Boolean(row.oldCancelled)) return true
  const numericChecks = [
    [row.newUnitPriceExTax, row.oldUnitPriceExTax],
    [row.newUnitPriceInTax, row.oldUnitPriceInTax],
    [row.newQty, row.oldQty],
  ]
  if (numericChecks.some(([a, b]) => Math.abs((Number(a) || 0) - (Number(b) || 0)) > 1e-9)) {
    return true
  }
  const oldEnd = String(row.oldPlanEndDate || '').trim()
  const newEnd = String(row.newPlanEndDate || '').trim()
  if (oldEnd !== newEnd) return true
  const oldBilling = String(row.oldBillingMethod || '').trim()
  const newBilling = String(row.billingMethod || '').trim()
  if (Boolean(newBilling) && newBilling !== oldBilling) return true
  if (
    String(row.newSourceProcessId || '').trim() !== String(row.oldSourceProcessId || '').trim() ||
    String(row.newSourceProcessName || '').trim() !== String(row.oldSourceProcessName || '').trim()
  ) {
    return true
  }
  return false
}

/** 从外协订单组装可编辑变更行草稿 */
export function buildOutsourcingPriceChangeDraftLines(order) {
  return (order?.lineItems || [])
    .filter((line) => line.productName || line.itemName || line.productCode || line.itemCode)
    .map((line) => {
      const qty = Number(line.planQty) || 0
      const taxRate = Number(line.taxRate) || 13
      const oldUnitPriceExTax = round2(Number(line.unitPriceExTax) || 0)
      const oldUnitPriceInTax = round2(
        Number(line.unitPriceInTax) || deriveInTax(oldUnitPriceExTax, taxRate),
      )
      const billingMethod = String(line.billingMethod || '').trim() || '按件数'
      const alreadyCancelled = Boolean(line.cancelled)
      const receivedOrInboundQty = calcWxLineReceivedOrInboundQty(order, line)
      const planEnd = resolveLinePlanEndDate(order, line)
      const proc = resolveLineSourceProcess(order, line)
      const row = {
        ooLineId: line.id,
        productId: line.productId || '',
        productCode: line.productCode || line.itemCode || '',
        productName: line.productName || line.itemName || '',
        specModel: line.specModel || '',
        material: line.material || '',
        unit: line.unit || '',
        purchaseUnit: line.purchaseUnit || '',
        inventoryUnit: line.inventoryUnit || '',
        unitOptions: Array.isArray(line.unitOptions) ? [...line.unitOptions] : [],
        shipWarehouse: line.shipWarehouse || order?.shipWarehouse || '',
        qty,
        oldQty: qty,
        newQty: qty,
        planQty: qty,
        oldPlanQty: qty,
        newPlanQty: qty,
        receivedOrInboundQty,
        oldPlanEndDate: planEnd,
        newPlanEndDate: planEnd,
        taxRate,
        oldBillingMethod: billingMethod,
        billingMethod,
        oldSourceProcessId: proc.id,
        oldSourceProcessCode: proc.code,
        oldSourceProcessName: proc.name,
        newSourceProcessId: proc.id,
        newSourceProcessCode: proc.code,
        newSourceProcessName: proc.name,
        oldCancelled: alreadyCancelled,
        cancelled: alreadyCancelled,
        hasReceiptOrInbound: wxLineHasReceiptOrInboundDoc(order, line),
        oldUnitPriceExTax,
        oldUnitPriceInTax,
        newUnitPriceExTax: oldUnitPriceExTax,
        newUnitPriceInTax: oldUnitPriceInTax,
      }
      return recalcOutsourcingPriceChangeLine(row, { taxModeExcluding: true })
    })
}

export function recalcOutsourcingPriceChangeLine(row, options = {}) {
  const taxModeExcluding = options.taxModeExcluding !== false
  const oldQty = Number(row.oldQty ?? row.qty) || 0
  let newQty = Number(row.newQty ?? row.qty) || 0
  if (row.cancelled) newQty = 0
  const oldPlanQty = Number(row.oldPlanQty ?? row.planQty) || 0
  let newPlanQty = Number(row.newPlanQty ?? row.planQty) || 0
  if (row.cancelled) newPlanQty = 0
  if (!row.cancelled && Number.isFinite(Number(row.newQty))) {
    newPlanQty = newQty
  }
  const taxRate = Number(row.taxRate) || 0
  row.taxRate = taxRate
  row.oldQty = oldQty
  row.newQty = newQty
  row.qty = newQty
  row.oldPlanQty = oldPlanQty
  row.newPlanQty = newPlanQty
  row.planQty = newPlanQty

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

export function summarizeOutsourcingPriceChangeLines(lines = []) {
  const changed = (lines || []).filter(isOutsourcingPriceChangeLineChanged)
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

export function normalizeOutsourcingPriceChangeLine(row, taxModeExcluding = true) {
  const next = { ...row }
  if (next.taxRate == null || next.taxRate === '') next.taxRate = 13
  const billing = String(next.billingMethod || next.oldBillingMethod || '').trim() || '按件数'
  if (!String(next.oldBillingMethod || '').trim()) next.oldBillingMethod = billing
  if (!String(next.billingMethod || '').trim()) next.billingMethod = billing
  if (next.oldQty == null) next.oldQty = Number(next.qty) || 0
  if (next.newQty == null) next.newQty = Number(next.qty) || 0
  if (next.oldPlanQty == null) next.oldPlanQty = Number(next.planQty ?? next.qty) || 0
  if (next.newPlanQty == null) next.newPlanQty = Number(next.planQty ?? next.qty) || 0
  if (next.receivedOrInboundQty == null) next.receivedOrInboundQty = 0
  if (next.oldPlanEndDate == null) next.oldPlanEndDate = ''
  if (next.newPlanEndDate == null) next.newPlanEndDate = next.oldPlanEndDate || ''
  if (next.oldSourceProcessId == null) next.oldSourceProcessId = ''
  if (next.oldSourceProcessCode == null) next.oldSourceProcessCode = ''
  if (next.oldSourceProcessName == null) next.oldSourceProcessName = ''
  if (next.newSourceProcessId == null) next.newSourceProcessId = next.oldSourceProcessId || ''
  if (next.newSourceProcessCode == null) next.newSourceProcessCode = next.oldSourceProcessCode || ''
  if (next.newSourceProcessName == null) next.newSourceProcessName = next.oldSourceProcessName || ''
  if (next.oldCancelled == null) next.oldCancelled = false
  if (next.cancelled == null) next.cancelled = Boolean(next.oldCancelled)
  if (next.hasReceiptOrInbound == null) next.hasReceiptOrInbound = false
  if (next.isNewLine) {
    next.oldQty = 0
    next.oldPlanQty = 0
    next.oldUnitPriceExTax = 0
    next.oldUnitPriceInTax = 0
    next.oldPlanEndDate = ''
    next.oldBillingMethod = ''
    next.oldSourceProcessId = ''
    next.oldSourceProcessCode = ''
    next.oldSourceProcessName = ''
    next.oldCancelled = false
    next.receivedOrInboundQty = 0
    next.hasReceiptOrInbound = false
  }
  return recalcOutsourcingPriceChangeLine(next, { taxModeExcluding })
}

/** 新增一行外协变更明细：原数量、原单价为 0 */
export function buildOutsourcingPriceChangeNewLine(partial = {}) {
  const qty = Number(partial.newQty) > 0 ? Number(partial.newQty) : 1
  const taxRate = Number(partial.taxRate) || 13
  const unitPriceExTax = round2(Number(partial.newUnitPriceExTax) || 0)
  const billingMethod = String(partial.billingMethod || '').trim() || '按件数'
  const row = {
    ooLineId: partial.ooLineId || nextOutsourcingChangeLineId(),
    isNewLine: true,
    copiedFromLineId: partial.copiedFromLineId || '',
    productId: partial.productId || '',
    productCode: partial.productCode || '',
    productName: partial.productName || '',
    specModel: partial.specModel || '',
    material: partial.material || '',
    unit: partial.unit || '个',
    purchaseUnit: partial.purchaseUnit || '',
    inventoryUnit: partial.inventoryUnit || '',
    unitOptions: Array.isArray(partial.unitOptions) ? [...partial.unitOptions] : [],
    shipWarehouse: partial.shipWarehouse || '',
    qty,
    oldQty: 0,
    newQty: qty,
    planQty: qty,
    oldPlanQty: 0,
    newPlanQty: qty,
    receivedOrInboundQty: 0,
    oldPlanEndDate: '',
    newPlanEndDate: String(partial.newPlanEndDate || '').slice(0, 10),
    taxRate,
    oldBillingMethod: '',
    billingMethod,
    oldSourceProcessId: '',
    oldSourceProcessCode: '',
    oldSourceProcessName: '',
    newSourceProcessId: partial.newSourceProcessId || '',
    newSourceProcessCode: partial.newSourceProcessCode || '',
    newSourceProcessName: partial.newSourceProcessName || '',
    oldCancelled: false,
    cancelled: false,
    hasReceiptOrInbound: false,
    oldUnitPriceExTax: 0,
    oldUnitPriceInTax: 0,
    newUnitPriceExTax: unitPriceExTax,
    newUnitPriceInTax: round2(
      Number(partial.newUnitPriceInTax) || deriveInTax(unitPriceExTax, taxRate),
    ),
  }
  return recalcOutsourcingPriceChangeLine(row, { taxModeExcluding: true })
}

/** 复制已有外协变更行 → 新增行 */
export function copyOutsourcingPriceChangeDraftLine(row) {
  if (!row || row.cancelled) return null
  return buildOutsourcingPriceChangeNewLine({
    copiedFromLineId: row.ooLineId || '',
    productId: row.productId || '',
    productCode: row.productCode || '',
    productName: row.productName || '',
    specModel: row.specModel || '',
    material: row.material || '',
    unit: row.unit || '个',
    purchaseUnit: row.purchaseUnit || '',
    inventoryUnit: row.inventoryUnit || '',
    unitOptions: row.unitOptions,
    shipWarehouse: row.shipWarehouse || '',
    taxRate: row.taxRate,
    billingMethod: row.billingMethod || '按件数',
    newUnitPriceExTax: row.newUnitPriceExTax,
    newUnitPriceInTax: row.newUnitPriceInTax,
    newQty: Math.max(Number(row.newQty) || 0, 1),
    newPlanEndDate: row.newPlanEndDate || '',
    newSourceProcessId: row.newSourceProcessId || '',
    newSourceProcessCode: row.newSourceProcessCode || '',
    newSourceProcessName: row.newSourceProcessName || '',
  })
}

export function normalizeOutsourcingPriceChangeRecord(record) {
  if (!record) return record
  const taxModeExcluding = record.taxModeExcluding !== false
  const lines = (record.lines || []).map((row) =>
    normalizeOutsourcingPriceChangeLine(row, taxModeExcluding),
  )
  const summary = summarizeOutsourcingPriceChangeLines(lines)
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

/** 未取消行计划完成日期的最晚值，用于回写订单头 */
export function resolveLatestPlanEndDateFromLines(lines = []) {
  const dates = (lines || [])
    .filter((row) => !row.cancelled)
    .map((row) => String(row.newPlanEndDate || row.planEndDate || '').trim())
    .filter(Boolean)
  if (!dates.length) return ''
  return [...dates].sort().pop()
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

export function formatOutsourcingPriceChangeMoney(val) {
  const n = Number(val)
  if (!Number.isFinite(n)) return '—'
  const prefix = n > 0 ? '+' : n < 0 ? '-' : ''
  return `${prefix}￥${formatGroupedSmartMoney(Math.abs(n))}`
}

export function formatOutsourcingPriceChangeAbsMoney(val) {
  const n = Number(val)
  if (!Number.isFinite(n)) return '—'
  const sign = n < 0 ? '-' : ''
  return `${sign}￥${formatGroupedSmartMoney(Math.abs(n))}`
}

function outsourcingLineDiffLabel(row, index) {
  return row?.productName || row?.productCode || `明细${index + 1}`
}

function pushOutsourcingLineDiff(rows, row, index, field, label, beforeText, afterText) {
  if (String(beforeText ?? '') === String(afterText ?? '')) return
  rows.push({
    field: `line:${row.ooLineId || index}:${field}`,
    label: `明细 · ${outsourcingLineDiffLabel(row, index)} · ${label}`,
    beforeText: beforeText || '—',
    afterText: afterText || '—',
  })
}

function formatOutsourcingDiffQty(qty, unit) {
  const text = formatNumber(qty, 4, { empty: '—' })
  if (!text || text === '—') return '—'
  return unit ? `${text} ${unit}` : text
}

/** 外协变更单 → 变更对比（供应商 + 有差异的明细） */
export function buildOutsourcingOrderChangeDiffRows(change = {}) {
  const rows = []
  if (isOutsourcingPriceChangeSupplierChanged(change)) {
    rows.push({
      field: 'header:supplier',
      label: '供应商',
      beforeText: change.oldSupplierName || change.supplierName || '—',
      afterText: change.newSupplierName || change.newSupplierId || '—',
    })
  }
  ;(change.lines || []).forEach((raw, index) => {
    const row = normalizeOutsourcingPriceChangeLine(raw, change.taxModeExcluding !== false)
    if (!isOutsourcingPriceChangeLineChanged(row)) return
    const unit = row.unit || ''
    if (isNewOutsourcingPriceChangeLine(row)) {
      rows.push({
        field: `line:${row.ooLineId || index}:new`,
        label: `明细 · ${outsourcingLineDiffLabel(row, index)}`,
        beforeText: '—',
        afterText: row.cancelled
          ? '新增后取消'
          : `新增（数量 ${formatOutsourcingDiffQty(row.newQty, unit)}）`,
      })
      return
    }
    if (Boolean(row.cancelled) !== Boolean(row.oldCancelled)) {
      pushOutsourcingLineDiff(
        rows,
        row,
        index,
        'cancelled',
        '行状态',
        row.oldCancelled ? '已取消' : '正常',
        row.cancelled ? '已取消' : '正常',
      )
    }
    pushOutsourcingLineDiff(
      rows,
      row,
      index,
      'qty',
      '数量',
      formatOutsourcingDiffQty(row.oldQty, unit),
      formatOutsourcingDiffQty(row.newQty, unit),
    )
    pushOutsourcingLineDiff(
      rows,
      row,
      index,
      'planEndDate',
      '计划完成',
      row.oldPlanEndDate || '—',
      row.newPlanEndDate || '—',
    )
    pushOutsourcingLineDiff(
      rows,
      row,
      index,
      'process',
      '工序',
      row.oldSourceProcessName || row.oldSourceProcessCode || '—',
      row.newSourceProcessName || row.newSourceProcessCode || '—',
    )
    pushOutsourcingLineDiff(
      rows,
      row,
      index,
      'billingMethod',
      '计价方式',
      row.oldBillingMethod || '—',
      row.billingMethod || '—',
    )
    pushOutsourcingLineDiff(
      rows,
      row,
      index,
      'unitPriceExTax',
      '单价(不含税)',
      formatOutsourcingPriceChangeAbsMoney(row.oldUnitPriceExTax),
      formatOutsourcingPriceChangeAbsMoney(row.newUnitPriceExTax),
    )
    pushOutsourcingLineDiff(
      rows,
      row,
      index,
      'unitPriceInTax',
      '单价(含税)',
      formatOutsourcingPriceChangeAbsMoney(row.oldUnitPriceInTax),
      formatOutsourcingPriceChangeAbsMoney(row.newUnitPriceInTax),
    )
  })
  return rows
}

export function buildOutsourcingPriceChangeApprovalGroups(changes = []) {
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
      change.status === OUTSOURCING_PRICE_CHANGE_STATUS.APPROVED ||
      change.status === OUTSOURCING_PRICE_CHANGE_STATUS.REJECTED
    ) {
      items.push({
        name: change.approver || '—',
        role: change.autoApproved ? '系统自动审批' : '订单变更审核',
        step: '审核',
        result: change.status === OUTSOURCING_PRICE_CHANGE_STATUS.APPROVED ? '已通过' : '已驳回',
        time: change.approvedAt || '—',
        opinion: change.opinion || '',
      })
    } else if (change.status === OUTSOURCING_PRICE_CHANGE_STATUS.PENDING) {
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
