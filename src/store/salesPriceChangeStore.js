import { reactive, watch } from 'vue'
import { persistJson } from '@/utils/safeStorage'
import dayjs from 'dayjs'
import { syncIndustrialLabelsAfterOrderQtyChange } from '@/store/industrialLabelStore'
import { AUTO_APPROVE_TYPES, isAutoApproveEnabled } from '@/store/functionParamStore'
import { recalcSalesLinePricing } from '@/utils/salesOrderPricing'
import { createLineItem } from '@/mock/salesOrders'
import {
  STOCK_FULFILLMENT_MODE,
  buildLineStockFulfillmentPlan,
} from '@/utils/salesStockFulfillment'
import {
  ORDER_CHANGE_HEADER_KEYS,
  PRICE_CHANGE_STATUS,
  isCustomerChanged,
  isNewPriceChangeLine,
  isOrderChangeHeaderChanged,
  isPriceChangeLineChanged,
  normalizePriceChangeRecord,
  normalizeReasonTypes,
  recalcPriceChangeLine,
  snapshotOrderChangeHeader,
  summarizePriceChangeLines,
} from '@/utils/salesPriceChange'
import { SALES_ORDER_STATUS, normalizeSalesOrderProgressStatus } from '@/utils/salesOrderStatus'
import { ensureProcessSalesOrderChangeDemos } from '@/mock/salesOrderChangeDemoSeed'

/** 运行时再取，避免与 salesOrderStore / deliveryLine 循环依赖 TDZ */
function salesOrderApi() {
  return require('@/store/salesOrderStore')
}

function demandPoolApi() {
  return require('@/store/salesDemandPoolStore')
}

function stockAllocApi() {
  return require('@/store/salesStockAllocationStore')
}

const STORAGE_KEY = 'i_doms_sales_price_changes'
/** v6：流程 MES 变更演示挂 SO-PROC-*，去掉离散泵业/配件种子 */
const DATA_VERSION = 6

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

function loadInitialPriceChanges() {
  // 演示种子自包含，勿在此 require salesOrderStore（会与 deliveryLine 形成循环依赖 TDZ）
  return ensureProcessSalesOrderChangeDemos(loadFromStorage() || [])
}

export const salesPriceChangeState = reactive({
  orders: loadInitialPriceChanges(),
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

export function getDraftPriceChange(salesOrderId) {
  return (
    (salesPriceChangeState.orders || []).find(
      (o) => o.salesOrderId === salesOrderId && o.status === PRICE_CHANGE_STATUS.DRAFT,
    ) || null
  )
}

/** 草稿或待审占用：不可再发起新变更 */
export function getBlockingPriceChange(salesOrderId) {
  return getPendingPriceChange(salesOrderId) || getDraftPriceChange(salesOrderId) || null
}

/**
 * 订单变更状态（变更单相关页用）：
 * 未发起 → `-`；草稿 → `变更草稿`；待审核 → `变更中`；最近一次已审结 → `已通过` / `变更已拒绝`
 */
export function resolveSalesOrderChangeStatus(salesOrderId) {
  if (!salesOrderId) return '-'
  if (getPendingPriceChange(salesOrderId)) return '变更中'
  if (getDraftPriceChange(salesOrderId)) return '变更草稿'
  const latest = listPriceChangesByOrderId(salesOrderId)[0]
  if (!latest) return '-'
  if (latest.status === PRICE_CHANGE_STATUS.APPROVED) return '已通过'
  if (latest.status === PRICE_CHANGE_STATUS.REJECTED) return '变更已拒绝'
  return '-'
}

/**
 * 单据状态展示（列表/详情）：变更草稿 / 变更中 / 变更已拒绝 叠加在进度状态上；
 * 变更通过后恢复为「进行中」或「已完成」等原进度状态。
 * @param {object|string} orderOrId 销售订单或订单 id
 */
export function resolveSalesOrderDisplayStatus(orderOrId) {
  const { getSalesOrderById } = salesOrderApi()
  const order =
    orderOrId && typeof orderOrId === 'object' ? orderOrId : getSalesOrderById(orderOrId) || null
  const base = normalizeSalesOrderProgressStatus(order?.progressStatus)
  const salesOrderId = order?.id || (typeof orderOrId === 'string' ? orderOrId : '')
  if (!salesOrderId) return base
  if (getPendingPriceChange(salesOrderId)) return '变更中'
  if (getDraftPriceChange(salesOrderId)) return '变更草稿'
  const latest = listPriceChangesByOrderId(salesOrderId)[0]
  if (latest?.status === PRICE_CHANGE_STATUS.REJECTED) return '变更已拒绝'
  return base
}

/** 与离散 MES 命名对齐（同 resolveSalesOrderDisplayStatus） */
export function resolveSalesOrderDisplayProgressStatus(orderOrId) {
  return resolveSalesOrderDisplayStatus(orderOrId)
}

export function getPendingPriceChangeDeliveryBlock(salesOrderId) {
  const pending = getPendingPriceChange(salesOrderId)
  if (!pending) return ''
  return `存在待审核的订单变更「${pending.changeNo}」，请先完成审核后再申请发货`
}

export function canApplySalesPriceChange(order) {
  return normalizeSalesOrderProgressStatus(order?.progressStatus) === SALES_ORDER_STATUS.IN_PROGRESS
}

function buildSalesPriceChangePayload({
  salesOrder,
  lines,
  reasonType,
  reason,
  taxModeExcluding = true,
  oldCustomerName = '',
  newCustomerName = '',
  headerOld = null,
  headerNew = null,
}) {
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
  return {
    ok: true,
    prepared,
    summary,
    originCustomer,
    nextCustomer,
    originHeader,
    nextHeader,
    reasons,
    reasonText: String(reason || '').trim(),
    taxModeExcluding: taxModeExcluding !== false,
  }
}

/**
 * 新建销售订单变更；asDraft=true 暂存草稿，否则直接进待审核
 */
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
  asDraft = false,
}) {
  if (!canApplySalesPriceChange(salesOrder)) {
    return { ok: false, message: '仅「进行中」的销售订单可申请订单变更' }
  }
  if (getBlockingPriceChange(salesOrder.id)) {
    return { ok: false, message: '已有草稿或待审核的订单变更，请先处理后再发起' }
  }
  const built = buildSalesPriceChangePayload({
    salesOrder,
    lines,
    reasonType,
    reason,
    taxModeExcluding,
    oldCustomerName,
    newCustomerName,
    headerOld,
    headerNew,
  })
  if (!built.ok) return built

  const now = dayjs().format('YYYY-MM-DD HH:mm')
  const record = {
    id: `spc-${Date.now()}`,
    changeNo: nextChangeNo(),
    salesOrderId: salesOrder.id,
    salesOrderNo: salesOrder.orderNo,
    status: asDraft ? PRICE_CHANGE_STATUS.DRAFT : PRICE_CHANGE_STATUS.PENDING,
    reasonType: built.reasons,
    reason: built.reasonText,
    taxModeExcluding: built.taxModeExcluding,
    oldCustomerName: built.originCustomer,
    newCustomerName: built.nextCustomer,
    headerOld: built.originHeader,
    headerNew: built.nextHeader,
    lines: built.prepared,
    oldAmountExTax: built.summary.oldAmountExTax,
    newAmountExTax: built.summary.newAmountExTax,
    deltaAmountExTax: built.summary.deltaAmountExTax,
    oldAmountInTax: built.summary.oldAmountInTax,
    newAmountInTax: built.summary.newAmountInTax,
    deltaAmountInTax: built.summary.deltaAmountInTax,
    creator: operator,
    createdAt: now,
    submitter: asDraft ? '' : operator,
    submittedAt: asDraft ? '' : now,
    approver: '',
    approvedAt: '',
    opinion: '',
    autoApproved: false,
  }
  salesPriceChangeState.orders.unshift(record)
  persist()

  if (asDraft) {
    return { ok: true, record, message: '已暂存为草稿' }
  }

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

/** 更新草稿/已驳回销售变更内容 */
export function updateSalesPriceChange(
  id,
  {
    salesOrder,
    lines,
    reasonType,
    reason,
    taxModeExcluding = true,
    oldCustomerName = '',
    newCustomerName = '',
    headerOld = null,
    headerNew = null,
  },
) {
  const change = salesPriceChangeState.orders.find((o) => o.id === id)
  if (!change) return { ok: false, message: '订单变更单不存在' }
  if (
    change.status !== PRICE_CHANGE_STATUS.DRAFT &&
    change.status !== PRICE_CHANGE_STATUS.REJECTED
  ) {
    return { ok: false, message: '仅草稿或已驳回可编辑' }
  }
  const { getSalesOrderById } = salesOrderApi()
  const order = salesOrder || getSalesOrderById(change.salesOrderId)
  if (!order) return { ok: false, message: '销售订单不存在' }
  const built = buildSalesPriceChangePayload({
    salesOrder: order,
    lines,
    reasonType,
    reason,
    taxModeExcluding,
    oldCustomerName,
    newCustomerName,
    headerOld,
    headerNew,
  })
  if (!built.ok) return built
  change.reasonType = built.reasons
  change.reason = built.reasonText
  change.taxModeExcluding = built.taxModeExcluding
  change.oldCustomerName = built.originCustomer
  change.newCustomerName = built.nextCustomer
  change.headerOld = built.originHeader
  change.headerNew = built.nextHeader
  change.lines = built.prepared
  change.oldAmountExTax = built.summary.oldAmountExTax
  change.newAmountExTax = built.summary.newAmountExTax
  change.deltaAmountExTax = built.summary.deltaAmountExTax
  change.oldAmountInTax = built.summary.oldAmountInTax
  change.newAmountInTax = built.summary.newAmountInTax
  change.deltaAmountInTax = built.summary.deltaAmountInTax
  persist()
  return { ok: true, change, message: '已保存' }
}

/** 草稿/已驳回 → 待审核 */
export function submitExistingSalesPriceChange(id, operator = 'admin1') {
  const change = salesPriceChangeState.orders.find((o) => o.id === id)
  if (!change) return { ok: false, message: '订单变更单不存在' }
  if (
    change.status !== PRICE_CHANGE_STATUS.DRAFT &&
    change.status !== PRICE_CHANGE_STATUS.REJECTED
  ) {
    return { ok: false, message: '仅草稿或已驳回可提交审核' }
  }
  const { getSalesOrderById } = salesOrderApi()
  const order = getSalesOrderById(change.salesOrderId)
  if (!order) return { ok: false, message: '销售订单不存在' }
  const built = buildSalesPriceChangePayload({
    salesOrder: order,
    lines: change.lines,
    reasonType: change.reasonType,
    reason: change.reason,
    taxModeExcluding: change.taxModeExcluding,
    oldCustomerName: change.oldCustomerName,
    newCustomerName: change.newCustomerName,
    headerOld: change.headerOld,
    headerNew: change.headerNew,
  })
  if (!built.ok) return built

  const now = dayjs().format('YYYY-MM-DD HH:mm')
  change.status = PRICE_CHANGE_STATUS.PENDING
  change.submitter = operator
  change.submittedAt = now
  change.approver = ''
  change.approvedAt = ''
  change.opinion = ''
  change.autoApproved = false
  change.lines = built.prepared
  change.reasonType = built.reasons
  change.reason = built.reasonText
  change.oldCustomerName = built.originCustomer
  change.newCustomerName = built.nextCustomer
  change.headerOld = built.originHeader
  change.headerNew = built.nextHeader
  change.oldAmountExTax = built.summary.oldAmountExTax
  change.newAmountExTax = built.summary.newAmountExTax
  change.deltaAmountExTax = built.summary.deltaAmountExTax
  change.oldAmountInTax = built.summary.oldAmountInTax
  change.newAmountInTax = built.summary.newAmountInTax
  change.deltaAmountInTax = built.summary.deltaAmountInTax
  persist()

  if (isAutoApproveEnabled(AUTO_APPROVE_TYPES.SALES_ORDER_PRICE_CHANGE)) {
    const approved = approveSalesPriceChange(change.id, operator, '系统自动审批通过', {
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
  return { ok: true, record: change, message: '订单变更已提交审核' }
}

/** 待审核 → 草稿（撤消审核） */
export function withdrawSalesPriceChange(id) {
  const change = salesPriceChangeState.orders.find((o) => o.id === id)
  if (!change) return { ok: false, message: '订单变更单不存在' }
  if (change.status !== PRICE_CHANGE_STATUS.PENDING) {
    return { ok: false, message: '仅待审核单据可撤消审核' }
  }
  change.status = PRICE_CHANGE_STATUS.DRAFT
  change.submitter = ''
  change.submittedAt = ''
  change.approver = ''
  change.approvedAt = ''
  change.opinion = ''
  change.autoApproved = false
  persist()
  return { ok: true, change, message: '已撤消为草稿' }
}

/** 仅草稿/已驳回可作废；待审须先撤消审核 */
export function cancelSalesPriceChange(id) {
  const change = salesPriceChangeState.orders.find((o) => o.id === id)
  if (!change) return { ok: false, message: '订单变更单不存在' }
  if (
    change.status !== PRICE_CHANGE_STATUS.DRAFT &&
    change.status !== PRICE_CHANGE_STATUS.REJECTED
  ) {
    return { ok: false, message: '待审变更单请先撤消审核后再作废' }
  }
  change.status = PRICE_CHANGE_STATUS.CANCELLED
  persist()
  return { ok: true, change, message: '已作废' }
}

function applyApprovedPrices(change) {
  const { getSalesOrderById, recalcOrderAmounts } = salesOrderApi()
  const { isProcessManufacturedLine, upsertDemandsFromSalesOrder } = demandPoolApi()
  const { getLineAllocatedQty } = stockAllocApi()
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
  const addedProcessLines = []
  for (const row of change.lines || []) {
    if (!isPriceChangeLineChanged(row)) continue

    if (isNewPriceChangeLine(row)) {
      if (row.cancelled) continue
      const nextQty = Number(row.newQty) || 0
      const line = createLineItem({
        id: row.salesLineId,
        businessType: row.businessType || '自产销售',
        isManualLine: Boolean(row.isManualLine),
        productAttr: row.productAttr || '',
        productId: row.productId || '',
        productCode: row.productCode || '',
        productName: row.productName || '',
        specModel: row.specModel || '',
        material: row.material || '',
        drawingNo: row.drawingNo || '',
        category: row.category || '',
        spuId: row.spuId || '',
        spuName: row.spuName || '',
        isSpuLine: Boolean(row.isSpuLine),
        variantValues: row.variantValues ? { ...row.variantValues } : {},
        variantSummary: row.variantSummary || '',
        packSpecId: row.newPackSpecId || '',
        packSpecName: row.newPackSpecName || '',
        packSpecText: row.newPackSpecText || row.newPackSpecName || '散装',
        packConvertText: row.packConvertText || '',
        packContentQty: row.packContentQty ?? null,
        inventoryQty: row.inventoryQty ?? null,
        inventoryUnit: row.inventoryUnit || '',
        unit: row.unit || 'kg',
        salesQty: nextQty,
        qty: nextQty,
        deliveryDate: String(row.newDeliveryDate || '').slice(0, 10),
        taxRate: Number(row.newTaxRate) || 0,
        pricingMode: row.newPricingMode || 'flat',
        listUnitPriceExTax: Number(row.listUnitPriceExTax) || 0,
        lineDiscountRate: Number(row.newLineDiscountRate) || 1,
        cancelled: false,
      })
      if (row.newPricingMode === 'content') {
        line.baseContent = row.baseContent ?? null
        line.contentStep = row.contentStep ?? null
        line.priceStepUp = row.priceStepUp ?? null
        line.priceStepDown = row.priceStepDown ?? null
      } else if (row.newPricingMode === 'flat') {
        line.priceTierId = row.newPriceTierId || ''
        line.priceTierName = row.newPriceTierName || ''
        if (Array.isArray(row.salesFlatPriceTiers) && row.salesFlatPriceTiers.length) {
          line.salesFlatPriceTiers = row.salesFlatPriceTiers.map((tier) => ({ ...tier }))
        }
      }
      if (taxModeExcluding) {
        line.unitPriceExTax = Number(row.newUnitPriceExTax) || 0
        recalcSalesLinePricing(line, { taxModeExcluding: true, editMode: 'unitPrice' })
      } else {
        line.unitPriceInTax = Number(row.newUnitPriceInTax) || 0
        recalcSalesLinePricing(line, { taxModeExcluding: false, editMode: 'unitPrice' })
      }
      if (!Array.isArray(order.lineItems)) order.lineItems = []
      order.lineItems.push(line)
      lineMap.set(line.id, line)
      if (isProcessManufacturedLine(line)) addedProcessLines.push(line)
      continue
    }

    const line = lineMap.get(row.salesLineId)
    if (!line) continue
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

  if (addedProcessLines.length) {
    const fulfillment = buildLineStockFulfillmentPlan(
      addedProcessLines.map((line) => ({
        ...line,
        stockFulfillmentMode: STOCK_FULFILLMENT_MODE.PREFER_STOCK,
      })),
      {
        forceFullPlanLineIds: new Set(),
        getAllocatedQty: (line) => getLineAllocatedQty(order.id, line.id),
      },
    )
    const byId = new Map(fulfillment.map((r) => [r.lineId, r]))
    for (const line of addedProcessLines) {
      const row = byId.get(line.id)
      line.stockTakeQty = row?.stockTake ?? 0
      line.planProduceQty = row?.planQty ?? 0
    }
    upsertDemandsFromSalesOrder(
      order,
      addedProcessLines.filter((l) => (Number(l.planProduceQty) || 0) > 0),
    )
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
