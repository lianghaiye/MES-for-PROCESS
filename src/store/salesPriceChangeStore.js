import { reactive, watch } from 'vue'
import { persistJson } from '@/utils/safeStorage'
import dayjs from 'dayjs'
import { getSalesOrderById, recalcOrderAmounts } from '@/store/salesOrderStore'
import { syncIndustrialLabelsAfterOrderQtyChange } from '@/store/industrialLabelStore'
import { AUTO_APPROVE_TYPES, isAutoApproveEnabled } from '@/store/functionParamStore'
import { recalcSalesLinePricing } from '@/utils/salesOrderPricing'
import {
  ORDER_CHANGE_HEADER_KEYS,
  PRICE_CHANGE_STATUS,
  isCustomerChanged,
  isOrderChangeHeaderChanged,
  isPriceChangeLineChanged,
  normalizePriceChangeRecord,
  normalizeReasonTypes,
  recalcPriceChangeLine,
  snapshotOrderChangeHeader,
  summarizePriceChangeLines,
} from '@/utils/salesPriceChange'
import { SALES_ORDER_STATUS, normalizeSalesOrderProgressStatus } from '@/utils/salesOrderStatus'
import { ensureSalesApprovalDemoPriceChanges } from '@/mock/salesApprovalDemoSeed'

const STORAGE_KEY = 'i_doms_sales_price_changes'
/** v5：变更原因改为流程口径；演示种子对齐工碳订单 */
const DATA_VERSION = 5

function loadFromStorage() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    if (!parsed || !Array.isArray(parsed.orders)) return null
    const version = Number(parsed.version)
    if (!Number.isFinite(version) || version < 1 || version > DATA_VERSION) return null
    return parsed.orders.map((record) => normalizePriceChangeRecord(record))
  } catch {
    /* ignore */
  }
  return null
}

function persist() {
  persistJson(STORAGE_KEY, {
    version: DATA_VERSION,
    orders: salesPriceChangeState.orders,
  })
}

function buildSeed() {
  return [
    normalizePriceChangeRecord({
      id: 'spc-seed-1',
      changeNo: 'JGBG20261201001',
      salesOrderId: 'so-proc-pool-3',
      salesOrderNo: 'SO-PROC-POOL-003',
      status: PRICE_CHANGE_STATUS.APPROVED,
      reasonType: '原料涨价',
      reason: '碳酸锂原料上涨，未发货部分按新基准单价执行。',
      oldCustomerName: '锂电材料贸易',
      newCustomerName: '锂电材料贸易',
      taxModeExcluding: true,
      lines: [
        {
          salesLineId: 'line-proc-pool-3b',
          productCode: 'FG-LIC-IND',
          productName: '工业级碳酸锂',
          specModel: '工碳 Li2CO3≥98.5%',
          unit: 'kg',
          qty: 16000,
          taxRate: 13,
          listUnitPriceExTax: 90000,
          oldUnitPriceExTax: 90000,
          oldUnitPriceInTax: 101700,
          newUnitPriceExTax: 92000,
          newUnitPriceInTax: 103960,
          oldLineDiscountRate: 1,
          newLineDiscountRate: 1,
          pricingMode: 'content',
        },
      ],
      creator: '王芳',
      createdAt: dayjs().subtract(8, 'day').format('YYYY-MM-DD 11:20'),
      submitter: '王芳',
      submittedAt: dayjs().subtract(8, 'day').format('YYYY-MM-DD 11:20'),
      approver: 'admin1',
      approvedAt: dayjs().subtract(8, 'day').format('YYYY-MM-DD 14:05'),
      opinion: '同意按原料涨价调基准价',
    }),
  ]
}

const stored = loadFromStorage()

export const salesPriceChangeState = reactive({
  orders: ensureSalesApprovalDemoPriceChanges(stored || buildSeed()),
})

watch(() => salesPriceChangeState.orders, persist, { deep: true })

function nextChangeNo() {
  const prefix = `JGBG${dayjs().format('YYYYMMDD')}`
  const seq =
    salesPriceChangeState.orders.filter((o) => String(o.changeNo || '').startsWith(prefix)).length +
    1
  return `${prefix}${String(seq).padStart(3, '0')}`
}

export function listPriceChangesByOrderId(salesOrderId) {
  return (salesPriceChangeState.orders || [])
    .filter((o) => o.salesOrderId === salesOrderId)
    .slice()
    .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')))
}

export function getPriceChangeById(id) {
  return (salesPriceChangeState.orders || []).find((o) => o.id === id) || null
}

export function listAllPriceChanges() {
  return (salesPriceChangeState.orders || [])
    .slice()
    .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')))
}

export function getPendingPriceChange(salesOrderId) {
  return (
    (salesPriceChangeState.orders || []).find(
      (o) => o.salesOrderId === salesOrderId && o.status === PRICE_CHANGE_STATUS.PENDING,
    ) || null
  )
}

/**
 * 订单变更状态（变更单相关页用）：
 * 未发起 → `-`；待审核 → `变更中`；最近一次已审结 → `已通过` / `变更已拒绝`
 */
export function resolveSalesOrderChangeStatus(salesOrderId) {
  if (!salesOrderId) return '-'
  if (getPendingPriceChange(salesOrderId)) return '变更中'
  const latest = listPriceChangesByOrderId(salesOrderId)[0]
  if (!latest) return '-'
  if (latest.status === PRICE_CHANGE_STATUS.APPROVED) return '已通过'
  if (latest.status === PRICE_CHANGE_STATUS.REJECTED) return '变更已拒绝'
  return '-'
}

/**
 * 单据状态展示（列表/详情）：变更中 / 变更已拒绝 叠加在进度状态上；
 * 变更通过后恢复为「进行中」或「已完成」等原进度状态。
 * @param {object|string} orderOrId 销售订单或订单 id
 */
export function resolveSalesOrderDisplayStatus(orderOrId) {
  const order =
    orderOrId && typeof orderOrId === 'object' ? orderOrId : getSalesOrderById(orderOrId) || null
  const base = normalizeSalesOrderProgressStatus(order?.progressStatus)
  const salesOrderId = order?.id || (typeof orderOrId === 'string' ? orderOrId : '')
  if (!salesOrderId) return base
  if (getPendingPriceChange(salesOrderId)) return '变更中'
  const latest = listPriceChangesByOrderId(salesOrderId)[0]
  if (latest?.status === PRICE_CHANGE_STATUS.REJECTED) return '变更已拒绝'
  return base
}

export function getPendingPriceChangeDeliveryBlock(salesOrderId) {
  const pending = getPendingPriceChange(salesOrderId)
  if (!pending) return ''
  return `存在待审核的订单变更「${pending.changeNo}」，请先完成审核后再申请发货`
}

export function canApplySalesPriceChange(order) {
  return normalizeSalesOrderProgressStatus(order?.progressStatus) === SALES_ORDER_STATUS.IN_PROGRESS
}

export function submitSalesPriceChange({
  salesOrder,
  lines,
  reasonType,
  reason,
  taxModeExcluding = true,
  oldCustomerName = '',
  newCustomerName = '',
  headerOld = null,
  headerNew = null,
  operator = 'admin1',
}) {
  if (!canApplySalesPriceChange(salesOrder)) {
    return { ok: false, message: '仅「进行中」的销售订单可申请订单变更' }
  }
  if (getPendingPriceChange(salesOrder.id)) {
    return { ok: false, message: '已有待审核的订单变更，请先完成审核' }
  }
  const prepared = (lines || []).map((row) => {
    const next = { ...row }
    delete next._newDiscountPercent
    return recalcPriceChangeLine(next, {
      taxModeExcluding: taxModeExcluding !== false,
      editMode: 'unitPrice',
    })
  })
  const overOccupied = prepared.find(
    (row) => Number(row.newQty) + 1e-9 < (Number(row.appliedShipQty) || 0),
  )
  if (overOccupied) {
    return {
      ok: false,
      message: `「${overOccupied.productName || overOccupied.productCode}」销售数量不能小于已占用发货数量 ${overOccupied.appliedShipQty}`,
    }
  }
  const summary = summarizePriceChangeLines(prepared)
  const originHeader = snapshotOrderChangeHeader(headerOld || salesOrder)
  const nextHeader = snapshotOrderChangeHeader({
    ...(headerNew || salesOrder),
    customerName: newCustomerName || headerNew?.customerName || salesOrder?.customerName,
  })
  const originCustomer = String(
    oldCustomerName || originHeader.customerName || salesOrder?.customerName || '',
  ).trim()
  const nextCustomer = String(newCustomerName || nextHeader.customerName || originCustomer).trim()
  nextHeader.customerName = nextCustomer
  const customerChanged = isCustomerChanged({
    oldCustomerName: originCustomer,
    newCustomerName: nextCustomer,
  })
  const headerChanged = isOrderChangeHeaderChanged(originHeader, nextHeader)
  if (!summary.changedCount && !customerChanged && !headerChanged) {
    return { ok: false, message: '请至少修改一项基本信息或一行明细' }
  }
  const reasons = normalizeReasonTypes(reasonType)
  if (!reasons.length) {
    return { ok: false, message: '请选择变更原因' }
  }
  if (!nextCustomer) {
    return { ok: false, message: '请选择客户名称' }
  }

  const now = dayjs().format('YYYY-MM-DD HH:mm')
  const record = {
    id: `spc-${Date.now()}`,
    changeNo: nextChangeNo(),
    salesOrderId: salesOrder.id,
    salesOrderNo: salesOrder.orderNo,
    status: PRICE_CHANGE_STATUS.PENDING,
    reasonType: reasons,
    reason: String(reason || '').trim(),
    taxModeExcluding: taxModeExcluding !== false,
    oldCustomerName: originCustomer,
    newCustomerName: nextCustomer,
    headerOld: originHeader,
    headerNew: nextHeader,
    lines: prepared,
    oldAmountExTax: summary.oldAmountExTax,
    newAmountExTax: summary.newAmountExTax,
    deltaAmountExTax: summary.deltaAmountExTax,
    oldAmountInTax: summary.oldAmountInTax,
    newAmountInTax: summary.newAmountInTax,
    deltaAmountInTax: summary.deltaAmountInTax,
    creator: operator,
    createdAt: now,
    submitter: operator,
    submittedAt: now,
    approver: '',
    approvedAt: '',
    opinion: '',
    autoApproved: false,
  }
  salesPriceChangeState.orders.unshift(record)
  persist()

  if (isAutoApproveEnabled(AUTO_APPROVE_TYPES.SALES_ORDER_PRICE_CHANGE)) {
    const approved = approveSalesPriceChange(record.id, operator, '系统自动审批通过', {
      autoApproved: true,
    })
    if (!approved.ok) return approved
    return {
      ok: true,
      record: approved.change,
      autoApproved: true,
      message: approved.message
        ? approved.message.replace('订单变更已通过', '订单变更已自动审批通过')
        : '订单变更已自动审批通过，订单信息已更新',
    }
  }

  return { ok: true, record, message: '订单变更已提交审核' }
}

function applyApprovedPrices(change) {
  const order = getSalesOrderById(change.salesOrderId)
  if (!order) return { ok: false, message: '销售订单不存在' }
  const lineMap = new Map((order.lineItems || []).map((l) => [l.id, l]))
  const taxModeExcluding = change.taxModeExcluding !== false
  const headerNew = change.headerNew
  if (headerNew) {
    ORDER_CHANGE_HEADER_KEYS.forEach((key) => {
      if (headerNew[key] === undefined) return
      order[key] = headerNew[key]
    })
  } else if (isCustomerChanged(change)) {
    order.customerName = String(change.newCustomerName || '').trim()
  }
  for (const row of change.lines || []) {
    const line = lineMap.get(row.salesLineId)
    if (!line || !isPriceChangeLineChanged(row)) continue
    const nextQty = Number(row.newQty)
    if (Number.isFinite(nextQty)) {
      line.salesQty = nextQty
      line.qty = nextQty
    }
    if (row.newDeliveryDate != null) {
      line.deliveryDate = String(row.newDeliveryDate || '').slice(0, 10)
    }
    if (row.newTaxRate != null && row.newTaxRate !== '') {
      line.taxRate = Number(row.newTaxRate) || 0
    }
    if (row.newPackSpecId !== undefined || row.newPackSpecText !== undefined) {
      line.packSpecId = row.newPackSpecId || ''
      line.packSpecName = row.newPackSpecName || ''
      line.packSpecText = row.newPackSpecText || row.newPackSpecName || '散装'
      if (row.packConvertText !== undefined) line.packConvertText = row.packConvertText
      if (row.packContentQty !== undefined) line.packContentQty = row.packContentQty
      if (row.inventoryQty !== undefined) line.inventoryQty = row.inventoryQty
      if (row.inventoryUnit) line.inventoryUnit = row.inventoryUnit
      if (row.unit) line.unit = row.unit
    }
    line.cancelled = Boolean(row.cancelled)
    if (row.newPricingMode != null && row.newPricingMode !== '') {
      line.pricingMode = row.newPricingMode
    }
    if (row.newPricingMode === 'content') {
      line.baseContent = row.baseContent ?? null
      line.contentStep = row.contentStep ?? null
      line.priceStepUp = row.priceStepUp ?? null
      line.priceStepDown = row.priceStepDown ?? null
      line.priceTierId = ''
      line.priceTierName = ''
      line.salesFlatPriceTiers = []
    } else if (row.newPricingMode === 'manual') {
      line.baseContent = null
      line.contentStep = null
      line.priceStepUp = null
      line.priceStepDown = null
      line.priceTierId = ''
      line.priceTierName = ''
      line.salesFlatPriceTiers = []
    } else {
      line.baseContent = null
      line.contentStep = null
      line.priceStepUp = null
      line.priceStepDown = null
      if (row.newPriceTierId !== undefined) {
        line.priceTierId = row.newPriceTierId || ''
        line.priceTierName = row.newPriceTierName || ''
      }
      if (Array.isArray(row.salesFlatPriceTiers) && row.salesFlatPriceTiers.length) {
        line.salesFlatPriceTiers = row.salesFlatPriceTiers.map((tier) => ({ ...tier }))
      }
    }
    if (Number.isFinite(Number(row.listUnitPriceExTax))) {
      line.listUnitPriceExTax = Number(row.listUnitPriceExTax)
    }
    if (taxModeExcluding) {
      const newEx = Number(row.newUnitPriceExTax)
      if (Number.isFinite(newEx)) line.unitPriceExTax = newEx
      recalcSalesLinePricing(line, { taxModeExcluding: true, editMode: 'unitPrice' })
    } else {
      const newIn = Number(row.newUnitPriceInTax)
      line.unitPriceInTax = Number.isFinite(newIn) ? newIn : Number(line.unitPriceInTax) || 0
      recalcSalesLinePricing(line, { taxModeExcluding: false, editMode: 'unitPrice' })
    }
  }
  recalcOrderAmounts(order)
  return { ok: true, order }
}

export function approveSalesPriceChange(id, operator = 'admin1', opinion = '', extra = {}) {
  const change = salesPriceChangeState.orders.find((o) => o.id === id)
  if (!change) return { ok: false, message: '订单变更单不存在' }
  if (change.status !== PRICE_CHANGE_STATUS.PENDING) {
    return { ok: false, message: '仅待审核单据可通过' }
  }
  const applied = applyApprovedPrices(change)
  if (!applied.ok) return applied

  let industrialHint = ''
  try {
    const qtyTouchedLineIds = (change.lines || [])
      .filter((row) => {
        if (!isPriceChangeLineChanged(row)) return false
        if (row.cancelled) return true
        const oldQty = Number(row.oldQty)
        const newQty = Number(row.newQty)
        return Number.isFinite(newQty) && (!Number.isFinite(oldQty) || oldQty !== newQty)
      })
      .map((row) => row.salesLineId)
      .filter(Boolean)
    if (qtyTouchedLineIds.length) {
      const syncRes = syncIndustrialLabelsAfterOrderQtyChange(applied.order, {
        operator,
        lineIds: qtyTouchedLineIds,
        remark: `订单变更 ${change.changeNo || ''} 数量调整补申请 SN`.trim(),
        voidReason: `订单变更 ${change.changeNo || ''} 数量减少作废多余 SN`.trim(),
      })
      if (syncRes?.message && syncRes.message !== '工业标识数量无需调整') {
        industrialHint = syncRes.message
      }
    }
  } catch {
    industrialHint = '工业标识同步异常，请在订单详情核对 SN'
  }

  change.status = PRICE_CHANGE_STATUS.APPROVED
  change.approver = operator
  change.approvedAt = dayjs().format('YYYY-MM-DD HH:mm')
  change.opinion = opinion || '同意'
  change.autoApproved = Boolean(extra.autoApproved)
  persist()
  const message = industrialHint
    ? `订单变更已通过，订单信息已更新；${industrialHint}`
    : '订单变更已通过，订单信息已更新'
  return { ok: true, change, message, industrialHint }
}

export function rejectSalesPriceChange(id, operator = 'admin1', opinion = '') {
  const change = salesPriceChangeState.orders.find((o) => o.id === id)
  if (!change) return { ok: false, message: '订单变更单不存在' }
  if (change.status !== PRICE_CHANGE_STATUS.PENDING) {
    return { ok: false, message: '仅待审核单据可驳回' }
  }
  change.status = PRICE_CHANGE_STATUS.REJECTED
  change.approver = operator
  change.approvedAt = dayjs().format('YYYY-MM-DD HH:mm')
  change.opinion = opinion || '驳回'
  persist()
  return { ok: true, change, message: '订单变更已驳回' }
}
