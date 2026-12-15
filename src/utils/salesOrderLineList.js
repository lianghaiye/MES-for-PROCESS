import dayjs from 'dayjs'
import { formatQty } from '@/utils/numberFormat'
import { calcSalesLineAppliedShipQty, calcSalesLineShippedQty } from '@/utils/salesLineShipped'
import { resolveSalesOrderDisplayStatus } from '@/store/salesPriceChangeStore'
import { normalizeSalesOrderProgressStatus, SALES_ORDER_STATUS } from '@/utils/salesOrderStatus'
import { stockFulfillmentModeLabel } from '@/utils/salesStockFulfillment'

/** 行发货状态（与订单头发货状态口径一致） */
export const SALES_LINE_DELIVERY_STATUS = {
  NOT_SHIPPED: '未发货',
  PARTIAL: '部分发货',
  SHIPPED: '已发货',
}

export const SALES_LINE_DELIVERY_STATUS_OPTIONS = [
  SALES_LINE_DELIVERY_STATUS.NOT_SHIPPED,
  SALES_LINE_DELIVERY_STATUS.PARTIAL,
  SALES_LINE_DELIVERY_STATUS.SHIPPED,
]

/** 行/单出库状态（相对已发占用与销售数量） */
export const SALES_OUTBOUND_STATUS = {
  NONE: '未出库',
  PENDING: '待出库',
  PARTIAL: '部分出库',
  DONE: '已出库',
}

/** 列表「发货数量」：已出/已发 */
export const SALES_SHIP_QTY_TOOLTIP =
  '已出 = 已确认出库数量；已发 = 已申请发货数量（含待出库申请占用）'

/**
 * @param {object} order
 * @param {object} line
 * @returns {{ outboundQty: number, appliedQty: number, salesQty: number }}
 */
export function resolveSalesLineShipQtys(order, line) {
  const salesQty = Number(line?.salesQty ?? line?.qty) || 0
  const outboundQty = calcSalesLineShippedQty(order, line)
  const appliedQty = calcSalesLineAppliedShipQty(order, line)
  return { outboundQty, appliedQty, salesQty }
}

/**
 * 发货状态：已出满→已发货；有已出或已发占用→部分发货；否则未发货
 * @returns {'未发货'|'部分发货'|'已发货'}
 */
export function resolveSalesLineDeliveryStatus(order, line) {
  const { outboundQty, appliedQty, salesQty } = resolveSalesLineShipQtys(order, line)
  if (salesQty > 0 && outboundQty + 1e-9 >= salesQty) return SALES_LINE_DELIVERY_STATUS.SHIPPED
  if (outboundQty > 1e-9 || appliedQty > 1e-9) return SALES_LINE_DELIVERY_STATUS.PARTIAL
  return SALES_LINE_DELIVERY_STATUS.NOT_SHIPPED
}

/**
 * 出库状态：无已发→未出库；已发未出→待出库；已出未满→部分出库；出满→已出库
 * @returns {'未出库'|'待出库'|'部分出库'|'已出库'}
 */
export function resolveSalesLineOutboundStatus(order, line) {
  const { outboundQty, appliedQty, salesQty } = resolveSalesLineShipQtys(order, line)
  if (outboundQty <= 1e-9) {
    return appliedQty > 1e-9 ? SALES_OUTBOUND_STATUS.PENDING : SALES_OUTBOUND_STATUS.NONE
  }
  if (salesQty > 0 && outboundQty + 1e-9 >= salesQty) return SALES_OUTBOUND_STATUS.DONE
  return SALES_OUTBOUND_STATUS.PARTIAL
}

/** 出库状态：暖色系（橙/金/紫），与发货状态冷色区分；空态也用浅色，避免看起来像无颜色 */
export function salesOutboundStatusColor(status) {
  const map = {
    未出库: 'orange',
    待出库: 'gold',
    部分出库: 'volcano',
    已出库: 'purple',
  }
  return map[status] || 'orange'
}

/** 展示格式：已出/已发 */
export function formatSalesShipQtyPair(outboundQty, appliedQty) {
  return `${formatQty(outboundQty)}/${formatQty(appliedQty)}`
}

/**
 * 整单汇总已出/已发
 * @param {object} order
 */
export function resolveSalesOrderShipQtys(order) {
  let outboundQty = 0
  let appliedQty = 0
  let salesQty = 0
  for (const line of order?.lineItems || []) {
    if (line?.cancelled) continue
    const q = resolveSalesLineShipQtys(order, line)
    outboundQty += q.outboundQty
    appliedQty += q.appliedQty
    salesQty += q.salesQty
  }
  return {
    outboundQty: Math.round(outboundQty * 10000) / 10000,
    appliedQty: Math.round(appliedQty * 10000) / 10000,
    salesQty: Math.round(salesQty * 10000) / 10000,
  }
}

export function resolveSalesOrderOutboundStatus(order) {
  const { outboundQty, appliedQty, salesQty } = resolveSalesOrderShipQtys(order)
  if (outboundQty <= 1e-9) {
    return appliedQty > 1e-9 ? SALES_OUTBOUND_STATUS.PENDING : SALES_OUTBOUND_STATUS.NONE
  }
  if (salesQty > 0 && outboundQty + 1e-9 >= salesQty) return SALES_OUTBOUND_STATUS.DONE
  return SALES_OUTBOUND_STATUS.PARTIAL
}

/** 逾期状态：超过交货日期且未出库完成 → 已逾期 */
export const SALES_OVERDUE_STATUS = {
  NONE: '未逾期',
  OVERDUE: '已逾期',
}

export const SALES_OVERDUE_STATUS_OPTIONS = [
  SALES_OVERDUE_STATUS.NONE,
  SALES_OVERDUE_STATUS.OVERDUE,
]

export function salesOverdueStatusColor(status) {
  return status === SALES_OVERDUE_STATUS.OVERDUE || status === '逾期' ? 'error' : 'default'
}

/** 与离散 MES 命名对齐：交付日已过且未出库完成 */
export function isSalesOrderShipOverdue(order, now = dayjs()) {
  return resolveSalesOrderOverdueStatus(order, now) === SALES_OVERDUE_STATUS.OVERDUE
}

/** 与离散 MES 命名对齐（同 salesOverdueStatusColor） */
export function salesOrderOverdueStatusColor(status) {
  return salesOverdueStatusColor(status)
}

function resolveSalesLineDueDate(order, line) {
  return String(line?.deliveryDate || order?.reminderDate || '').slice(0, 10)
}

/**
 * 行逾期：进行中 + 有交货日期 + 已过交期 + 未出库完成
 */
export function resolveSalesLineOverdueStatus(order, line, now = dayjs()) {
  if (!line || line.cancelled) return SALES_OVERDUE_STATUS.NONE
  const progress = normalizeSalesOrderProgressStatus(order?.progressStatus)
  if (progress !== SALES_ORDER_STATUS.IN_PROGRESS) return SALES_OVERDUE_STATUS.NONE
  if (resolveSalesLineOutboundStatus(order, line) === SALES_OUTBOUND_STATUS.DONE) {
    return SALES_OVERDUE_STATUS.NONE
  }
  const due = resolveSalesLineDueDate(order, line)
  if (!due) return SALES_OVERDUE_STATUS.NONE
  const plan = dayjs(due)
  if (!plan.isValid()) return SALES_OVERDUE_STATUS.NONE
  return now.isAfter(plan, 'day') ? SALES_OVERDUE_STATUS.OVERDUE : SALES_OVERDUE_STATUS.NONE
}

/**
 * 整单逾期：任一行逾期即为已逾期；无明细时按表头交货日期判断
 */
export function resolveSalesOrderOverdueStatus(order, now = dayjs()) {
  if (!order) return SALES_OVERDUE_STATUS.NONE
  const progress = normalizeSalesOrderProgressStatus(order.progressStatus)
  if (progress !== SALES_ORDER_STATUS.IN_PROGRESS) return SALES_OVERDUE_STATUS.NONE
  if (resolveSalesOrderOutboundStatus(order) === SALES_OUTBOUND_STATUS.DONE) {
    return SALES_OVERDUE_STATUS.NONE
  }
  const lines = (order.lineItems || []).filter((l) => !l.cancelled)
  if (lines.length) {
    const anyOverdue = lines.some(
      (line) => resolveSalesLineOverdueStatus(order, line, now) === SALES_OVERDUE_STATUS.OVERDUE,
    )
    return anyOverdue ? SALES_OVERDUE_STATUS.OVERDUE : SALES_OVERDUE_STATUS.NONE
  }
  const due = String(order.reminderDate || '').slice(0, 10)
  if (!due) return SALES_OVERDUE_STATUS.NONE
  const plan = dayjs(due)
  if (!plan.isValid()) return SALES_OVERDUE_STATUS.NONE
  return now.isAfter(plan, 'day') ? SALES_OVERDUE_STATUS.OVERDUE : SALES_OVERDUE_STATUS.NONE
}

/**
 * 将销售订单展平为销售明细行（头字段冗余到行）
 * @param {object[]} orders
 * @returns {object[]}
 */
export function flattenSalesOrderLines(orders = []) {
  const rows = []
  for (const order of orders || []) {
    const lines = order.lineItems || []
    lines.forEach((line, lineIndex) => {
      const { outboundQty, appliedQty, salesQty } = resolveSalesLineShipQtys(order, line)
      const lineDeliveryStatus = resolveSalesLineDeliveryStatus(order, line)
      const lineOutboundStatus = resolveSalesLineOutboundStatus(order, line)
      const overdueStatus = resolveSalesLineOverdueStatus(order, line)
      rows.push({
        id: `${order.id}__${line.id || lineIndex}`,
        lineId: line.id || '',
        lineIndex,
        orderId: order.id,
        orderNo: order.orderNo || '',
        progressStatus: normalizeSalesOrderProgressStatus(order.progressStatus),
        displayProgressStatus: resolveSalesOrderDisplayStatus(order),
        overdueStatus,
        customerName: order.customerName || '',
        salesperson: order.salesperson || '',
        region: order.region || '',
        contractNo: order.contractNo || '',
        orderSource: order.orderSource || '',
        urgency: order.urgency || '',
        createdAt: order.createdAt || '',
        creator: order.creator || '',
        approvedAt: order.approvedAt || '',
        approver: order.approver || '',
        updatedAt: order.updatedAt || '',
        updater: order.updater || '',
        documentDate: order.documentDate || '',
        deliveryMethod: order.deliveryMethod || '',
        discountStrategy: order.discountStrategy || '',
        totalDiscountAmount: order.totalDiscountAmount,
        lineAmountInTax: order.lineAmountInTax,
        lineAmountExTax: order.lineAmountExTax,
        amountInTax: order.amountInTax ?? order.orderAmount,
        amountExTax: order.amountExTax,
        inventoryStatus: order.inventoryStatus || '',
        productName: line.productName || '',
        productCode: line.productCode || '',
        businessType: line.businessType || order.businessType || '',
        productAttr: line.productAttr || '',
        externalJobNo: line.externalJobNo || '',
        specModel: line.specModel || '',
        material: line.material || '',
        variantSummary: line.variantSummary || '',
        drawingNo: line.drawingNo || '',
        techParams: line.techParams || '',
        matchingRequirements: line.matchingRequirements || '',
        salesQty,
        packSpecId: line.packSpecId || '',
        packSpecName: line.packSpecName || '',
        packSpecText: line.packSpecText || line.packSpecName || '散装',
        inventoryQty: line.inventoryQty,
        inventoryUnit: line.inventoryUnit || '',
        shippedQty: outboundQty,
        outboundQty,
        appliedQty,
        unshippedQty: Math.max(0, salesQty - appliedQty),
        lineDeliveryStatus,
        lineOutboundStatus,
        deliveryMode: line.deliveryMode || '',
        stockFulfillmentMode: line.stockFulfillmentMode || '',
        stockFulfillmentModeLabel: stockFulfillmentModeLabel(line.stockFulfillmentMode),
        preferStockTakeQty: line.preferStockTakeQty,
        stockTakeQty: line.stockTakeQty,
        planProduceQty: line.planProduceQty,
        deliveryDate: line.deliveryDate || '',
        unit: line.unit || '',
        bomName: line.bomName || '',
        bomVersion: line.bomVersion || '',
        unitPriceExTax: line.unitPriceExTax,
        unitPriceInTax: line.unitPriceInTax,
        taxRate: line.taxRate,
        totalPriceExTax: line.totalPriceExTax,
        totalPriceInTax: line.totalPriceInTax,
        lineDiscountRate: line.lineDiscountRate,
        lineDiscountAmount: line.lineDiscountAmount,
        packagingForm: line.packagingForm || '',
        supplementDesc: line.supplementDesc || '',
        lineRemark: line.lineRemark || '',
        pricingMode: line.pricingMode || 'flat',
        priceTierId: line.priceTierId || '',
        priceTierName: line.priceTierName || '',
        declaredContent: line.declaredContent ?? null,
        baseContent: line.baseContent ?? null,
        contentStep: line.contentStep ?? null,
        priceStepUp: line.priceStepUp ?? null,
        priceStepDown: line.priceStepDown ?? null,
        cancelled: Boolean(line.cancelled),
      })
    })
  }
  return rows
}

function includesText(haystack, needle) {
  if (!needle) return true
  return String(haystack || '')
    .toLowerCase()
    .includes(String(needle).trim().toLowerCase())
}

function inDateRange(value, range) {
  if (!range || range.length !== 2) return true
  if (!value) return false
  const d = dayjs(value)
  if (!d.isValid()) return false
  const start = dayjs(range[0]).startOf('day')
  const end = dayjs(range[1]).endOf('day')
  return (d.isAfter(start) || d.isSame(start)) && (d.isBefore(end) || d.isSame(end))
}

/**
 * @param {object[]} rows flattenSalesOrderLines 结果
 * @param {object} filters
 */
export function filterSalesOrderLines(rows = [], filters = {}) {
  const f = filters || {}
  return rows.filter((row) => {
    if (f.orderNo && !includesText(row.orderNo, f.orderNo)) return false
    if (f.contractNo && !includesText(row.contractNo, f.contractNo)) return false
    if (f.customerName && row.customerName !== f.customerName) return false
    if (f.productName && !includesText(row.productName, f.productName)) return false
    if (f.productCode && !includesText(row.productCode, f.productCode)) return false
    if (f.specModel && !includesText(row.specModel, f.specModel)) return false
    if (f.material && !includesText(row.material, f.material)) return false
    if (f.orderSource && row.orderSource !== f.orderSource) return false
    if (f.salesperson && row.salesperson !== f.salesperson) return false
    if (f.progressStatus) {
      const display = row.displayProgressStatus || row.progressStatus
      if (display !== f.progressStatus) return false
    }
    if (f.lineDeliveryStatus && row.lineDeliveryStatus !== f.lineDeliveryStatus) return false
    if (f.deliveryStatus && row.lineDeliveryStatus !== f.deliveryStatus) return false
    if (f.overdueStatus && row.overdueStatus !== f.overdueStatus) return false
    if (f.businessType && row.businessType !== f.businessType) return false
    if (f.deliveryMode && row.deliveryMode !== f.deliveryMode) return false
    if (!inDateRange(row.deliveryDate, f.deliveryDateRange)) return false
    if (!inDateRange(row.documentDate, f.documentDateRange)) return false
    if (f.snMatchedLineIds instanceof Set) {
      if (!f.snMatchedLineIds.has(row.lineId)) return false
    } else if (f.snCode) {
      // 兜底：若调用方未预计算 Set，则拒绝（由 View 负责 lookup）
      return false
    }
    return true
  })
}

/**
 * 默认排序：先按销售单号聚拢（便于列表订单级字段 rowspan），
 * 同单内交货日期升序（空值靠后），再按行序
 */
export function compareSalesOrderLinesDefault(a, b) {
  const idA = String(a.orderId || a.orderNo || '')
  const idB = String(b.orderId || b.orderNo || '')
  const noCmp = String(b.orderNo || '').localeCompare(String(a.orderNo || ''), 'zh-CN')
  if (noCmp) return noCmp
  if (idA !== idB) return idA.localeCompare(idB)
  const da = a.deliveryDate ? dayjs(a.deliveryDate).valueOf() : Number.POSITIVE_INFINITY
  const db = b.deliveryDate ? dayjs(b.deliveryDate).valueOf() : Number.POSITIVE_INFINITY
  if (da !== db) return da - db
  return (a.lineIndex || 0) - (b.lineIndex || 0)
}

/** 当前页内按订单计算 rowspan：首行 = 连续行数，后续行 = 0 */
export function buildSalesOrderLineRowSpans(rows = []) {
  const spans = new Array(rows.length).fill(1)
  let i = 0
  while (i < rows.length) {
    const key = String(rows[i]?.orderId || rows[i]?.orderNo || '')
    let j = i + 1
    while (j < rows.length) {
      const next = String(rows[j]?.orderId || rows[j]?.orderNo || '')
      if (next !== key) break
      j += 1
    }
    const span = j - i
    spans[i] = span
    for (let k = i + 1; k < j; k += 1) spans[k] = 0
    i = j
  }
  return spans
}

/** 订单级可合并列（产品明细列不合并） */
export const SALES_LINE_ORDER_MERGE_KEYS = [
  'orderNo',
  'progressStatus',
  'customerName',
  'salesperson',
  'region',
  'createdAt',
  'creator',
  'approvedAt',
  'approver',
  'updatedAt',
  'updater',
  'contractNo',
  'deliveryMethod',
  'discountStrategy',
  'totalDiscountAmount',
  'lineAmountInTax',
  'lineAmountExTax',
  'amountInTax',
  'amountExTax',
  'urgency',
  'inventoryStatus',
  'action',
]
