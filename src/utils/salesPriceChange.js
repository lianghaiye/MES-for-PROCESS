import { formatDiscountRatePercent, normalizeDiscountRate, round2 } from '@/utils/salesOrderPricing'
import { formatNumber } from '@/utils/numberFormat'
import { calcSalesLineAppliedShipQty } from '@/utils/salesLineShipped'

export const PRICE_CHANGE_STATUS = {
  DRAFT: '草稿',
  PENDING: '待审核',
  APPROVED: '已通过',
  REJECTED: '已驳回',
  CANCELLED: '已作废',
}

export const priceChangeStatusOptions = [
  { label: PRICE_CHANGE_STATUS.DRAFT, value: PRICE_CHANGE_STATUS.DRAFT },
  { label: PRICE_CHANGE_STATUS.PENDING, value: PRICE_CHANGE_STATUS.PENDING },
  { label: PRICE_CHANGE_STATUS.APPROVED, value: PRICE_CHANGE_STATUS.APPROVED },
  { label: PRICE_CHANGE_STATUS.REJECTED, value: PRICE_CHANGE_STATUS.REJECTED },
  { label: PRICE_CHANGE_STATUS.CANCELLED, value: PRICE_CHANGE_STATUS.CANCELLED },
]

/** 流程行业口径：加量/减量、交期、规格含量、配方、原料、包装、价格 */
export const PRICE_CHANGE_REASON_OPTIONS = [
  { value: '客户加量', label: '客户加量' },
  { value: '客户减量/取消', label: '客户减量/取消' },
  { value: '交期调整', label: '交期调整' },
  { value: '规格/含量调整', label: '规格/含量调整' },
  { value: '配方变更', label: '配方变更' },
  { value: '原料涨价', label: '原料涨价' },
  { value: '包装调整', label: '包装调整' },
  { value: '价格调整', label: '价格调整' },
  { value: '其他', label: '其他' },
]

/**
 * 订单变更可改的基本信息（不含销售单号）
 * 与销售订单基本信息对齐：已去掉结算币种、技术规范、结算类型、付款比例、首付/定金
 */
export const ORDER_CHANGE_HEADER_KEYS = [
  'urgency',
  'contractType',
  'contractNo',
  'orderType',
  'customerName',
  'contactPerson',
  'contactPhone',
  'deliveryMethod',
  'deliveryAddress',
  'consignee',
  'consigneePhone',
  'reminderDate',
  'salesperson',
  'remark',
]

export const ORDER_CHANGE_HEADER_LABELS = {
  urgency: '紧急度',
  contractType: '合同类型',
  contractNo: '合同编号',
  orderType: '订单类型',
  customerName: '客户名称',
  contactPerson: '联系人',
  contactPhone: '联系人电话',
  deliveryMethod: '交货方式',
  deliveryAddress: '交货地址',
  consignee: '收货人',
  consigneePhone: '收货人电话',
  reminderDate: '交货日期',
  salesperson: '业务员',
  remark: '备注',
}

function headerScalar(key, value) {
  if (key === 'downPaymentAmount') {
    if (value == null || value === '') return null
    const n = Number(value)
    return Number.isFinite(n) ? n : null
  }
  if (key === 'reminderDate') {
    if (!value) return ''
    if (typeof value?.format === 'function') return value.format('YYYY-MM-DD')
    return String(value).slice(0, 10)
  }
  if (value == null || value === undefined) return ''
  return value
}

export function snapshotOrderChangeHeader(order = {}) {
  const snap = {}
  ORDER_CHANGE_HEADER_KEYS.forEach((key) => {
    snap[key] = headerScalar(key, order[key])
  })
  return snap
}

export function isOrderChangeHeaderChanged(oldHeader = {}, newHeader = {}) {
  return ORDER_CHANGE_HEADER_KEYS.some(
    (key) =>
      String(headerScalar(key, oldHeader[key]) ?? '') !==
      String(headerScalar(key, newHeader[key]) ?? ''),
  )
}

function formatHeaderDiffValue(key, value) {
  const v = headerScalar(key, value)
  if (key === 'downPaymentAmount') {
    if (v == null || v === '') return '—'
    return `￥${Number(v).toFixed(2)}`
  }
  if (v == null || v === '') return '—'
  return String(v)
}

export function listOrderChangeHeaderDiffs(oldHeader = {}, newHeader = {}) {
  return ORDER_CHANGE_HEADER_KEYS.filter(
    (key) =>
      String(headerScalar(key, oldHeader[key]) ?? '') !==
      String(headerScalar(key, newHeader[key]) ?? ''),
  ).map((key) => ({
    key,
    label: ORDER_CHANGE_HEADER_LABELS[key] || key,
    oldValue: formatHeaderDiffValue(key, oldHeader[key]),
    newValue: formatHeaderDiffValue(key, newHeader[key]),
  }))
}

function formatDiffMoney(val) {
  if (val == null || val === '') return '—'
  const n = Number(val)
  if (!Number.isFinite(n)) return '—'
  return `￥${n.toFixed(2)}`
}

function formatDiffQty(val, unit = '') {
  if (val == null || val === '') return '—'
  const n = Number(val)
  if (!Number.isFinite(n)) return '—'
  const text = formatNumber(n)
  return unit ? `${text} ${unit}` : text
}

function formatDiffDiscount(val) {
  if (val == null || val === '') return '—'
  return formatDiscountRatePercent(normalizeDiscountRate(val, 1))
}

function lineDiffProductLabel(row = {}, index = 0) {
  const name = String(row.productName || row.productCode || '').trim()
  if (name) return name
  return `明细${index + 1}`
}

function pushLineFieldDiff(rows, row, index, field, label, beforeText, afterText) {
  if (String(beforeText ?? '') === String(afterText ?? '')) return
  const product = lineDiffProductLabel(row, index)
  rows.push({
    field: `line:${row.salesLineId || index}:${field}`,
    label: `明细 · ${product} · ${label}`,
    beforeText: beforeText || '—',
    afterText: afterText || '—',
  })
}

/**
 * 订单变更单 → 变更对比行（对齐合同变更：字段 / 变更前 / 变更后）
 * 含基本信息头字段 + 有差异的明细字段。
 */
export function buildSalesOrderChangeDiffRows(change = {}) {
  const rows = []
  const headerDiffs = listOrderChangeHeaderDiffs(change.headerOld || {}, change.headerNew || {})
  headerDiffs.forEach((d) => {
    rows.push({
      field: `header:${d.key}`,
      label: d.label,
      beforeText: d.oldValue,
      afterText: d.newValue,
    })
  })

  const lines = change.lines || []
  lines.forEach((raw, index) => {
    const row = normalizePriceChangeLine(raw, change.taxModeExcluding !== false)
    if (!isPriceChangeLineChanged(row)) return

    const unit = row.unit || row.oldUnit || ''

    if (isNewPriceChangeLine(row)) {
      rows.push({
        field: `line:${row.salesLineId || index}:new`,
        label: `明细 · ${lineDiffProductLabel(row, index)}`,
        beforeText: '—',
        afterText: row.cancelled ? '新增后取消' : `新增（数量 ${formatDiffQty(row.newQty, unit)}）`,
      })
      return
    }

    if (Boolean(row.cancelled) !== Boolean(row.oldCancelled)) {
      pushLineFieldDiff(
        rows,
        row,
        index,
        'cancelled',
        '行状态',
        row.oldCancelled ? '已取消' : '正常',
        row.cancelled ? '已取消' : '正常',
      )
    }

    pushLineFieldDiff(
      rows,
      row,
      index,
      'qty',
      '数量',
      formatDiffQty(row.oldQty, unit),
      formatDiffQty(row.newQty, unit),
    )
    pushLineFieldDiff(
      rows,
      row,
      index,
      'deliveryDate',
      '交期',
      row.oldDeliveryDate || '—',
      row.newDeliveryDate || '—',
    )
    pushLineFieldDiff(
      rows,
      row,
      index,
      'taxRate',
      '税率(%)',
      row.oldTaxRate == null || row.oldTaxRate === '' ? '—' : String(Number(row.oldTaxRate)),
      row.newTaxRate == null || row.newTaxRate === '' ? '—' : String(Number(row.newTaxRate)),
    )
    pushLineFieldDiff(
      rows,
      row,
      index,
      'unitPriceExTax',
      '单价(不含税)',
      formatDiffMoney(row.oldUnitPriceExTax),
      formatDiffMoney(row.newUnitPriceExTax),
    )
    pushLineFieldDiff(
      rows,
      row,
      index,
      'unitPriceInTax',
      '单价(含税)',
      formatDiffMoney(row.oldUnitPriceInTax),
      formatDiffMoney(row.newUnitPriceInTax),
    )
    pushLineFieldDiff(
      rows,
      row,
      index,
      'lineDiscountRate',
      '行折扣',
      formatDiffDiscount(row.oldLineDiscountRate),
      formatDiffDiscount(row.newLineDiscountRate),
    )
    pushLineFieldDiff(
      rows,
      row,
      index,
      'packSpec',
      '包装规格',
      row.oldPackSpecText || row.oldPackSpecName || '—',
      row.newPackSpecText || row.newPackSpecName || '—',
    )
    pushLineFieldDiff(rows, row, index, 'unit', '单位', row.oldUnit || '—', row.unit || '—')
  })

  return rows
}

export function formatOrderChangeHeaderValue(key, value) {
  return formatHeaderDiffValue(key, value)
}

export function normalizeReasonTypes(reasonType) {
  if (Array.isArray(reasonType))
    return reasonType.map((item) => String(item || '').trim()).filter(Boolean)
  const text = String(reasonType || '').trim()
  return text ? [text] : []
}

export function formatReasonTypes(reasonType) {
  const list = normalizeReasonTypes(reasonType)
  return list.length ? list.join('、') : '—'
}

/** 未发部分仍有余量时才可「取消行」（已全部占用发货则不可） */
export function canCancelPriceChangeLine(row) {
  if (!row || row.cancelled || row.oldCancelled) return false
  const oldQty = Number(row.oldQty ?? row.qty) || 0
  const applied = Number(row.appliedShipQty) || 0
  return oldQty > applied + 1e-9
}

export function priceChangeStatusColor(status) {
  if (status === PRICE_CHANGE_STATUS.APPROVED) return 'success'
  if (status === PRICE_CHANGE_STATUS.REJECTED) return 'error'
  if (status === PRICE_CHANGE_STATUS.PENDING) return 'warning'
  if (status === PRICE_CHANGE_STATUS.DRAFT) return 'default'
  if (status === PRICE_CHANGE_STATUS.CANCELLED) return 'default'
  return 'default'
}

/** 销售订单列表「变更状态」展示文案（兼容旧文案） */
export function salesOrderChangeStatusLabel(status) {
  if (status === PRICE_CHANGE_STATUS.DRAFT) return '变更草稿'
  if (status === PRICE_CHANGE_STATUS.PENDING) return '变更中'
  if (status === PRICE_CHANGE_STATUS.APPROVED) return '已通过'
  if (status === PRICE_CHANGE_STATUS.REJECTED) return '变更已拒绝'
  return '-'
}

export function salesOrderChangeStatusColor(label) {
  if (label === '已通过') return 'success'
  if (label === '变更已拒绝' || label === '已拒绝') return 'error'
  if (label === '变更中' || label === '变更审核中') return 'warning'
  if (label === '变更草稿') return 'default'
  return 'default'
}

export function lineChangeAmount(qty, unitPrice) {
  return round2((Number(qty) || 0) * (Number(unitPrice) || 0))
}

/** 取该销售行最近一次已通过价格变更的新单价；无变更则返回 null */
export function pickLatestApprovedLinePrices(changes = [], salesLineId) {
  if (!salesLineId) return null
  const approved = (changes || [])
    .filter((c) => c.status === PRICE_CHANGE_STATUS.APPROVED)
    .slice()
    .sort((a, b) =>
      String(b.approvedAt || b.createdAt || '').localeCompare(
        String(a.approvedAt || a.createdAt || ''),
      ),
    )
  for (const change of approved) {
    const row = (change.lines || []).find((r) => r.salesLineId === salesLineId)
    if (!row) continue
    const ex = Number(row.newUnitPriceExTax)
    const inc = Number(row.newUnitPriceInTax)
    if (!Number.isFinite(ex) && !Number.isFinite(inc)) continue
    return {
      unitPriceExTax: Number.isFinite(ex) ? ex : 0,
      unitPriceInTax: Number.isFinite(inc) ? inc : 0,
    }
  }
  return null
}

function lineDiscountAmount(listPrice, qty, discountRate) {
  const rate = normalizeDiscountRate(discountRate, 1)
  return round2(
    Math.max(0, (Number(listPrice) || 0) * (Number(qty) || 0) * (1 - Math.min(rate, 1))),
  )
}

function deriveInTax(ex, taxRate) {
  return round2((Number(ex) || 0) * (1 + (Number(taxRate) || 0) / 100))
}

function deriveExTax(inc, taxRate) {
  const rate = Number(taxRate) || 0
  const inTax = Number(inc) || 0
  return rate >= 0 ? round2(inTax / (1 + rate / 100)) : round2(inTax)
}

export function isNewPriceChangeLine(row) {
  return Boolean(row?.isNewLine)
}

export function isPriceChangeLineChanged(row) {
  if (!row) return false
  if (isNewPriceChangeLine(row)) return !row.cancelled
  if (Boolean(row.cancelled) !== Boolean(row.oldCancelled)) return true
  if (String(row.newDeliveryDate || '') !== String(row.oldDeliveryDate || '')) return true
  if (String(row.newPriceTierId || '') !== String(row.oldPriceTierId || '')) return true
  if (String(row.newPricingMode || '') !== String(row.oldPricingMode || '')) return true
  if (String(row.newPackSpecId || '') !== String(row.oldPackSpecId || '')) return true
  const checks = [
    [row.newUnitPriceExTax, row.oldUnitPriceExTax],
    [row.newUnitPriceInTax, row.oldUnitPriceInTax],
    [row.newLineDiscountRate, row.oldLineDiscountRate],
    [row.newQty, row.oldQty],
    [row.newTaxRate, row.oldTaxRate],
  ]
  return checks.some(([a, b]) => Math.abs((Number(a) || 0) - (Number(b) || 0)) > 1e-9)
}

function nextChangeLineId() {
  return `line-chg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
}

/**
 * 单条订单明细 → 变更草稿行。
 * @param {object} order
 * @param {object} line
 * @param {{ resolveMaster?: Function, asNewLine?: boolean }} options
 */
export function buildPriceChangeDraftLineFromOrderLine(order, line, options = {}) {
  const resolveMaster =
    typeof options.resolveMaster === 'function' ? options.resolveMaster : () => null
  const asNewLine = Boolean(options.asNewLine)
  const qty = Number(line.salesQty ?? line.qty) || 0
  const taxRate = Number(line.taxRate) || 0
  const deliveryDate = line.deliveryDate ? String(line.deliveryDate).slice(0, 10) : ''
  const appliedShipQty = asNewLine ? 0 : calcSalesLineAppliedShipQty(order, line)
  const unitPriceExTax = round2(Number(line.unitPriceExTax) || 0)
  const unitPriceInTax = round2(Number(line.unitPriceInTax) || deriveInTax(unitPriceExTax, taxRate))
  const listUnitPriceExTax = round2(Number(line.listUnitPriceExTax) || unitPriceExTax)
  const lineDiscountRate = normalizeDiscountRate(line.lineDiscountRate, 1)
  const alreadyCancelled = asNewLine ? false : Boolean(line.cancelled)
  const priceTierId = line.priceTierId || ''
  const priceTierName = line.priceTierName || ''
  const pricingMode = line.pricingMode || 'flat'
  const master = resolveMaster(line)
  const tierSource =
    Array.isArray(line.salesFlatPriceTiers) && line.salesFlatPriceTiers.length
      ? line.salesFlatPriceTiers
      : master?.salesFlatPriceTiers
  const row = {
    salesLineId: line.id || nextChangeLineId(),
    isNewLine: asNewLine,
    copiedFromLineId: options.copiedFromLineId || '',
    businessType: line.businessType || '自产销售',
    isManualLine: Boolean(line.isManualLine),
    productAttr: line.productAttr || '',
    productId: line.productId || '',
    productCode: line.productCode || '',
    productName: line.productName || '',
    specModel: line.specModel || '',
    variantSummary: line.variantSummary || '',
    material: line.material || '',
    drawingNo: line.drawingNo || '',
    category: line.category || '',
    spuId: line.spuId || '',
    spuName: line.spuName || '',
    isSpuLine: Boolean(line.isSpuLine),
    variantValues: line.variantValues ? { ...line.variantValues } : {},
    oldPackSpecId: asNewLine ? '' : line.packSpecId || '',
    oldPackSpecName: asNewLine ? '' : line.packSpecName || '',
    oldPackSpecText: asNewLine ? '散装' : line.packSpecText || line.packSpecName || '散装',
    newPackSpecId: line.packSpecId || '',
    newPackSpecName: line.packSpecName || '',
    newPackSpecText: line.packSpecText || line.packSpecName || '散装',
    packConvertText: line.packConvertText || '',
    packContentQty: line.packContentQty ?? null,
    inventoryQty: line.inventoryQty ?? null,
    inventoryUnit: line.inventoryUnit || '',
    oldUnit: asNewLine ? '' : line.unit || '',
    unit: line.unit || '',
    oldPricingMode: asNewLine ? '' : pricingMode,
    newPricingMode: pricingMode,
    pricingMode,
    salesFlatPriceTiers: Array.isArray(tierSource) ? tierSource.map((tier) => ({ ...tier })) : [],
    oldPriceTierId: asNewLine ? '' : priceTierId,
    oldPriceTierName: asNewLine ? '' : priceTierName,
    newPriceTierId: priceTierId,
    newPriceTierName: priceTierName,
    baseContent: line.baseContent ?? null,
    contentStep: line.contentStep ?? null,
    priceStepUp: line.priceStepUp ?? null,
    priceStepDown: line.priceStepDown ?? null,
    qty: asNewLine ? qty || 1 : qty,
    oldQty: asNewLine ? 0 : qty,
    newQty: asNewLine ? qty || 1 : qty,
    appliedShipQty,
    oldDeliveryDate: asNewLine ? '' : deliveryDate,
    newDeliveryDate: deliveryDate,
    oldTaxRate: asNewLine ? 0 : taxRate,
    newTaxRate: taxRate || 13,
    taxRate: taxRate || 13,
    oldCancelled: alreadyCancelled,
    cancelled: alreadyCancelled,
    listUnitPriceExTax,
    oldUnitPriceExTax: asNewLine ? 0 : unitPriceExTax,
    oldUnitPriceInTax: asNewLine ? 0 : unitPriceInTax,
    newUnitPriceExTax: unitPriceExTax,
    newUnitPriceInTax: unitPriceInTax,
    oldLineDiscountRate: asNewLine ? 1 : lineDiscountRate,
    newLineDiscountRate: lineDiscountRate,
    oldLineDiscountAmount: asNewLine ? 0 : round2(Number(line.lineDiscountAmount) || 0),
    newLineDiscountAmount: round2(Number(line.lineDiscountAmount) || 0),
  }
  return recalcPriceChangeLine(row, { taxModeExcluding: true, editMode: 'unitPrice' })
}

export function buildPriceChangeDraftLines(order, options = {}) {
  return (order?.lineItems || [])
    .filter((line) => line.productName || line.productCode)
    .map((line) => buildPriceChangeDraftLineFromOrderLine(order, line, options))
}

/** 复制已有变更行 → 新增行（原数量/金额为 0，差额记全额新增） */
export function copyPriceChangeDraftLine(row) {
  if (!row) return null
  const qty = Math.max(Number(row.newQty) || 0, 1)
  const taxRate = Number(row.newTaxRate ?? row.taxRate) || 13
  const unitPriceExTax = round2(Number(row.newUnitPriceExTax) || 0)
  const unitPriceInTax = round2(
    Number(row.newUnitPriceInTax) || deriveInTax(unitPriceExTax, taxRate),
  )
  const next = {
    ...row,
    salesLineId: nextChangeLineId(),
    isNewLine: true,
    copiedFromLineId: row.salesLineId || '',
    oldQty: 0,
    newQty: qty,
    qty,
    appliedShipQty: 0,
    oldCancelled: false,
    cancelled: false,
    oldDeliveryDate: '',
    newDeliveryDate: row.newDeliveryDate || '',
    oldTaxRate: 0,
    newTaxRate: taxRate,
    taxRate,
    oldPackSpecId: '',
    oldPackSpecName: '',
    oldPackSpecText: '散装',
    newPackSpecId: row.newPackSpecId || '',
    newPackSpecName: row.newPackSpecName || '',
    newPackSpecText: row.newPackSpecText || row.newPackSpecName || '散装',
    oldUnit: '',
    unit: row.unit || row.oldUnit || '',
    oldPricingMode: '',
    newPricingMode: row.newPricingMode || row.pricingMode || 'flat',
    pricingMode: row.newPricingMode || row.pricingMode || 'flat',
    oldPriceTierId: '',
    oldPriceTierName: '',
    newPriceTierId: row.newPriceTierId || '',
    newPriceTierName: row.newPriceTierName || '',
    salesFlatPriceTiers: Array.isArray(row.salesFlatPriceTiers)
      ? row.salesFlatPriceTiers.map((tier) => ({ ...tier }))
      : [],
    variantValues: row.variantValues ? { ...row.variantValues } : {},
    listUnitPriceExTax: round2(Number(row.listUnitPriceExTax) || unitPriceExTax),
    oldUnitPriceExTax: 0,
    oldUnitPriceInTax: 0,
    newUnitPriceExTax: unitPriceExTax,
    newUnitPriceInTax: unitPriceInTax,
    oldLineDiscountRate: 1,
    newLineDiscountRate: normalizeDiscountRate(row.newLineDiscountRate, 1),
    oldLineDiscountAmount: 0,
    newLineDiscountAmount: round2(Number(row.newLineDiscountAmount) || 0),
  }
  return recalcPriceChangeLine(next, { taxModeExcluding: true, editMode: 'unitPrice' })
}

export function recalcPriceChangeLine(row, options = {}) {
  const taxModeExcluding = options.taxModeExcluding !== false
  const editMode = options.editMode || 'unitPrice'
  const oldQty = Number(row.oldQty ?? row.qty) || 0
  const minQty = Number(row.appliedShipQty) || 0
  let newQty = Number(row.newQty ?? row.qty) || 0
  if (row.cancelled) newQty = minQty
  if (newQty < minQty) newQty = minQty
  const oldTaxRate = Number(row.oldTaxRate ?? row.taxRate) || 0
  const newTaxRate = Number(row.newTaxRate ?? row.taxRate) || 0
  const listPrice = Number(row.listUnitPriceExTax) || Number(row.oldUnitPriceExTax) || 0
  row.oldQty = oldQty
  row.newQty = newQty
  row.qty = newQty
  row.oldTaxRate = oldTaxRate
  row.newTaxRate = newTaxRate
  row.taxRate = newTaxRate
  row.listUnitPriceExTax = round2(listPrice)

  row.oldUnitPriceExTax = round2(Number(row.oldUnitPriceExTax) || 0)
  row.oldUnitPriceInTax = round2(
    Number(row.oldUnitPriceInTax) || deriveInTax(row.oldUnitPriceExTax, oldTaxRate),
  )
  row.oldAmountExTax = lineChangeAmount(oldQty, row.oldUnitPriceExTax)
  row.oldAmountInTax = lineChangeAmount(oldQty, row.oldUnitPriceInTax)
  row.oldLineDiscountRate = normalizeDiscountRate(row.oldLineDiscountRate, 1)
  row.oldLineDiscountAmount = lineDiscountAmount(listPrice, oldQty, row.oldLineDiscountRate)

  if (editMode === 'discount') {
    const rate = normalizeDiscountRate(row.newLineDiscountRate, 1)
    row.newLineDiscountRate = rate
    row.newUnitPriceExTax = round2(listPrice * rate)
    row.newUnitPriceInTax = deriveInTax(row.newUnitPriceExTax, newTaxRate)
  } else if (taxModeExcluding) {
    row.newUnitPriceExTax = round2(Number(row.newUnitPriceExTax) || 0)
    row.newUnitPriceInTax = deriveInTax(row.newUnitPriceExTax, newTaxRate)
    row.newLineDiscountRate = normalizeDiscountRate(row.newLineDiscountRate, 1)
  } else {
    row.newUnitPriceInTax = round2(Number(row.newUnitPriceInTax) || 0)
    row.newUnitPriceExTax = deriveExTax(row.newUnitPriceInTax, newTaxRate)
    row.newLineDiscountRate = normalizeDiscountRate(row.newLineDiscountRate, 1)
  }

  row.newAmountExTax = lineChangeAmount(newQty, row.newUnitPriceExTax)
  row.newAmountInTax = lineChangeAmount(newQty, row.newUnitPriceInTax)
  row.newLineDiscountAmount = lineDiscountAmount(listPrice, newQty, row.newLineDiscountRate)
  row.deltaAmountExTax = round2(row.newAmountExTax - row.oldAmountExTax)
  row.deltaAmountInTax = round2(row.newAmountInTax - row.oldAmountInTax)
  return row
}

export function summarizePriceChangeLines(lines = []) {
  const changed = (lines || []).filter(isPriceChangeLineChanged)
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

export function normalizePriceChangeLine(row, taxModeExcluding = true) {
  const next = { ...row }
  if (next.oldQty == null) next.oldQty = next.qty
  if (next.newQty == null) next.newQty = next.qty
  if (next.oldTaxRate == null || next.oldTaxRate === '') next.oldTaxRate = next.taxRate ?? 13
  if (next.newTaxRate == null || next.newTaxRate === '') next.newTaxRate = next.taxRate ?? 13
  if (next.taxRate == null || next.taxRate === '') next.taxRate = next.newTaxRate
  if (next.oldDeliveryDate == null) next.oldDeliveryDate = next.deliveryDate || ''
  if (next.newDeliveryDate == null) next.newDeliveryDate = next.deliveryDate || next.oldDeliveryDate
  if (next.oldCancelled == null) next.oldCancelled = false
  if (next.cancelled == null) next.cancelled = false
  if (next.appliedShipQty == null) next.appliedShipQty = 0
  if (next.oldPricingMode == null) next.oldPricingMode = next.pricingMode || 'flat'
  if (next.newPricingMode == null) next.newPricingMode = next.oldPricingMode || 'flat'
  next.pricingMode = next.newPricingMode || next.oldPricingMode || 'flat'
  if (next.oldPriceTierId == null) next.oldPriceTierId = ''
  if (next.newPriceTierId == null) next.newPriceTierId = next.oldPriceTierId || ''
  if (next.oldPriceTierName == null) next.oldPriceTierName = ''
  if (next.newPriceTierName == null) next.newPriceTierName = next.oldPriceTierName || ''
  if (next.oldPackSpecId == null) next.oldPackSpecId = next.packSpecId || ''
  if (next.newPackSpecId == null) next.newPackSpecId = next.oldPackSpecId || ''
  if (next.oldPackSpecName == null) next.oldPackSpecName = next.packSpecName || ''
  if (next.newPackSpecName == null) next.newPackSpecName = next.oldPackSpecName || ''
  if (next.oldPackSpecText == null) {
    next.oldPackSpecText = next.packSpecText || next.oldPackSpecName || '散装'
  }
  if (next.newPackSpecText == null) {
    next.newPackSpecText =
      next.packSpecText || next.newPackSpecName || next.oldPackSpecText || '散装'
  }
  if (next.oldUnit == null) next.oldUnit = next.unit || ''
  if (next.unit == null) next.unit = next.oldUnit || ''
  if (next.variantSummary == null) next.variantSummary = ''
  if (!Array.isArray(next.salesFlatPriceTiers)) next.salesFlatPriceTiers = []
  if (next.baseContent === undefined) next.baseContent = null
  if (next.contentStep === undefined) next.contentStep = null
  if (next.priceStepUp === undefined) next.priceStepUp = null
  if (next.priceStepDown === undefined) next.priceStepDown = null
  if (next.listUnitPriceExTax == null || next.listUnitPriceExTax === '') {
    next.listUnitPriceExTax = next.oldUnitPriceExTax
  }
  if (next.oldLineDiscountRate == null || next.oldLineDiscountRate === '') {
    next.oldLineDiscountRate = 1
  }
  if (next.newLineDiscountRate == null || next.newLineDiscountRate === '') {
    next.newLineDiscountRate = next.oldLineDiscountRate
  }
  return recalcPriceChangeLine(next, { taxModeExcluding, editMode: 'unitPrice' })
}

export function normalizePriceChangeRecord(record) {
  if (!record) return record
  const taxModeExcluding = record.taxModeExcluding !== false
  const lines = (record.lines || []).map((row) => normalizePriceChangeLine(row, taxModeExcluding))
  const summary = summarizePriceChangeLines(lines)
  return {
    ...record,
    taxModeExcluding,
    reasonType: normalizeReasonTypes(record.reasonType),
    oldCustomerName: record.oldCustomerName || record.headerOld?.customerName || '',
    newCustomerName:
      record.newCustomerName || record.headerNew?.customerName || record.oldCustomerName || '',
    headerOld:
      record.headerOld ||
      snapshotOrderChangeHeader({
        customerName: record.oldCustomerName,
      }),
    headerNew:
      record.headerNew ||
      snapshotOrderChangeHeader({
        customerName: record.newCustomerName || record.oldCustomerName,
      }),
    lines,
    oldAmountExTax: summary.oldAmountExTax,
    newAmountExTax: summary.newAmountExTax,
    deltaAmountExTax: summary.deltaAmountExTax,
    oldAmountInTax: summary.oldAmountInTax,
    newAmountInTax: summary.newAmountInTax,
    deltaAmountInTax: summary.deltaAmountInTax,
  }
}

export function formatPriceChangeDiscount(rate) {
  return formatDiscountRatePercent(rate)
}

/** 金额展示：有小数显示有效小数，无小数显示整数；带千分位 */
function formatGroupedSmartMoney(absVal, maxDecimals = 2) {
  const text = formatNumber(absVal, maxDecimals, { empty: '' })
  if (!text) return '—'
  const neg = text.startsWith('-')
  const raw = neg ? text.slice(1) : text
  const [intPart, dec] = raw.split('.')
  const withSep = Number(intPart).toLocaleString('zh-CN')
  return `${neg ? '-' : ''}${withSep}${dec != null ? `.${dec}` : ''}`
}

export function formatPriceChangeMoney(val) {
  const n = Number(val)
  if (!Number.isFinite(n)) return '—'
  const prefix = n > 0 ? '+' : n < 0 ? '-' : ''
  return `${prefix}￥${formatGroupedSmartMoney(Math.abs(n))}`
}

export function formatPriceChangeAbsMoney(val) {
  const n = Number(val)
  if (!Number.isFinite(n)) return '—'
  const sign = n < 0 ? '-' : ''
  return `${sign}￥${formatGroupedSmartMoney(Math.abs(n))}`
}

export function isCustomerChanged(change = {}) {
  const oldName = String(change.oldCustomerName || '').trim()
  const newName = String(change.newCustomerName || '').trim()
  return Boolean(oldName && newName && oldName !== newName)
}

export function formatCustomerChangeHint(oldName, newName) {
  return `原客户：${oldName || '—'} → 新客户：${newName || '—'}`
}

export function buildPriceChangeApprovalGroups(changes = []) {
  return (changes || []).map((change) => {
    const oldCustomerName = String(change.oldCustomerName || '').trim()
    const newCustomerName = String(change.newCustomerName || oldCustomerName).trim()
    const customerChanged = isCustomerChanged({ oldCustomerName, newCustomerName })
    const items = [
      {
        name: change.submitter || change.creator || '—',
        role: '订单变更申请',
        step: '提交',
        result: '已提交',
        time: change.submittedAt || change.createdAt || '—',
        opinion: [
          formatReasonTypes(change.reasonType) === '—' ? '' : formatReasonTypes(change.reasonType),
          change.reason,
        ]
          .filter(Boolean)
          .join('：'),
      },
    ]
    if (
      change.status === PRICE_CHANGE_STATUS.APPROVED ||
      change.status === PRICE_CHANGE_STATUS.REJECTED
    ) {
      items.push({
        name: change.approver || '—',
        role: change.autoApproved ? '系统自动审批' : '订单变更审核',
        step: '审核',
        result: change.status === PRICE_CHANGE_STATUS.APPROVED ? '已通过' : '已驳回',
        time: change.approvedAt || '—',
        opinion: change.opinion || '',
      })
    } else {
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
      reasonType: formatReasonTypes(change.reasonType),
      oldCustomerName,
      newCustomerName,
      customerName: newCustomerName || oldCustomerName,
      customerHint: customerChanged
        ? formatCustomerChangeHint(oldCustomerName, newCustomerName)
        : newCustomerName
          ? `客户名称：${newCustomerName}`
          : '',
      items,
    }
  })
}
