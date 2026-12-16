import {
  calcDeliveryLineOutboundStatus,
  calcLineShipStatus,
  resolveDeliveryPackSpecText,
} from '@/utils/deliveryLine'
import { formatOutboundQtyInt } from '@/utils/deliveryOrder'
import { listLinkedSalesOutbounds } from '@/utils/deliveryOutbound'

function resolveLinkedOutboundMeta(order) {
  const obs = listLinkedSalesOutbounds(order)
  if (!obs.length) return { outboundOrderId: '', outboundOrderNo: '' }
  return {
    outboundOrderId: obs[0].id || '',
    outboundOrderNo: obs
      .map((o) => o.docNo || o.outboundNo || '')
      .filter(Boolean)
      .join('、'),
  }
}

/**
 * 将发货单展平为明细行（头字段冗余到行）
 * @param {object[]} orders
 * @returns {object[]}
 */
function collectDeliveryLines(order) {
  const lines = [...(order.lineItems || [])]
  ;(order.scatterShipments || []).forEach((ship) => {
    const id = ship.salesLineId || ship.id
    if (id && lines.some((line) => (line.salesLineId || line.id) === id)) return
    const migrated = { ...ship }
    if (!(Number(migrated.shipQty) > 0) && Number(migrated.shipSets) > 0) {
      migrated.shipQty = Number(migrated.shipSets)
    }
    lines.push(migrated)
  })
  return lines
}

export function flattenDeliveryOrderLines(orders = []) {
  const rows = []
  for (const order of orders || []) {
    const lines = collectDeliveryLines(order)
    if (!lines.length) {
      rows.push(buildHeaderOnlyRow(order, 0))
      continue
    }
    lines.forEach((line, lineIndex) => {
      rows.push(buildLineRow(order, line, lineIndex))
    })
  }
  return rows
}

function buildHeaderOnlyRow(order, lineIndex) {
  const outbound = resolveLinkedOutboundMeta(order)
  return {
    id: `${order.id}__empty`,
    lineId: '',
    lineIndex,
    deliveryId: order.id,
    deliveryCode: order.deliveryCode || '',
    deliveryStatus: order.deliveryStatus || '待发货',
    sourceOrderNo: order.sourceOrderNo || order.salesOrderNo || '',
    outboundOrderId: outbound.outboundOrderId,
    outboundOrderNo: outbound.outboundOrderNo,
    salesOrderId: order.salesOrderId || '',
    customerName: order.customerName || '',
    salesperson: order.salesperson || '',
    documentDate: order.documentDate || '',
    shipmentMethod: order.shipmentMethod || '',
    logisticsNo: order.logisticsNo || '',
    freightAmount: order.freightAmount,
    contactPerson: order.contactPerson || '',
    contactPhone: order.contactPhone || '',
    deliveryAddress: order.deliveryAddress || '',
    driverName: order.driverName || '',
    driverPhone: order.driverPhone || '',
    plateNo: order.plateNo || '',
    creator: order.creator || '',
    createdAt: order.createdAt || '',
    operator: order.operator || '',
    operatedAt: order.operatedAt || '',
    totalAmountInTax: order.totalAmountInTax,
    totalAmountExTax: order.totalAmountExTax,
    applyShipQty: order.applyShipQty,
    actualOutboundQty: order.actualOutboundQty,
    shipWeight: order.shipWeight,
    productName: '—',
    productCode: '',
    specModel: '',
    material: '',
    variantAttr: '',
    pricingMode: 'flat',
    priceTierId: '',
    priceTierName: '',
    packSpecText: '—',
    packSpecName: '',
    unit: '',
    orderQty: null,
    shipQty: null,
    unitPriceExTax: null,
    unitPriceInTax: null,
    deliveryAmountExTax: null,
    deliveryAmountInTax: null,
    shipWarehouse: order.outboundWarehouse || '',
    lineShipStatus: order.deliveryStatus || '待发货',
    lineOutboundStatus:
      order.deliveryStatus === '已发货' || order.deliveryStatus === '已收货'
        ? '已出库'
        : order.deliveryStatus === '待出库'
          ? '待出库'
          : '未出库',
    lineRemark: '',
    emptyLine: true,
  }
}

function buildLineRow(order, line, lineIndex) {
  const shipQty = Number(line.shipQty) || 0
  const orderQty = Number(line.orderQty ?? line.salesQty ?? line.qty) || 0
  const confirmed = Number(line.confirmedOutboundQty ?? line.actualShipQty) || 0
  // 本发货行占用：优先已占用字段，否则用本次发货数量（申请即占用）
  const applied = Math.max(Number(line.appliedShipQty) || 0, shipQty, Number(line.shipQty) || 0)
  // 列表展示一律按数量重算，避免申请时写入的「未发货」快照挡住
  const lineShipStatus = calcLineShipStatus(confirmed, orderQty, applied)
  const lineOutboundStatus = calcDeliveryLineOutboundStatus(confirmed, shipQty)
  const outbound = resolveLinkedOutboundMeta(order)
  return {
    id: `${order.id}__${line.id || lineIndex}`,
    lineId: line.id || '',
    lineIndex,
    deliveryId: order.id,
    deliveryCode: order.deliveryCode || '',
    deliveryStatus: order.deliveryStatus || '待发货',
    sourceOrderNo: order.sourceOrderNo || order.salesOrderNo || '',
    outboundOrderId: outbound.outboundOrderId,
    outboundOrderNo: outbound.outboundOrderNo,
    salesOrderId: order.salesOrderId || '',
    customerName: order.customerName || '',
    salesperson: order.salesperson || '',
    documentDate: order.documentDate || '',
    shipmentMethod: order.shipmentMethod || '',
    logisticsNo: order.logisticsNo || '',
    freightAmount: order.freightAmount,
    contactPerson: order.contactPerson || '',
    contactPhone: order.contactPhone || '',
    deliveryAddress: order.deliveryAddress || '',
    driverName: order.driverName || '',
    driverPhone: order.driverPhone || '',
    plateNo: order.plateNo || '',
    creator: order.creator || '',
    createdAt: order.createdAt || '',
    operator: order.operator || '',
    operatedAt: order.operatedAt || '',
    totalAmountInTax: order.totalAmountInTax,
    totalAmountExTax: order.totalAmountExTax,
    applyShipQty: order.applyShipQty,
    actualOutboundQty: order.actualOutboundQty,
    shipWeight: order.shipWeight,
    productName: line.productName || '',
    productCode: line.productCode || '',
    specModel: line.specModel || '',
    material: line.material || '',
    variantAttr: line.variantAttr || line.variantSummary || '',
    pricingMode: line.pricingMode || 'flat',
    priceTierId: line.priceTierId || '',
    priceTierName: line.priceTierName || '',
    packSpecText: resolveDeliveryPackSpecText(line),
    packSpecName: line.packSpecName || '',
    unit: line.unit || '',
    orderQty,
    shipQty,
    unitPriceExTax: line.unitPriceExTax ?? line.deliveryUnitPriceExTax,
    unitPriceInTax: line.unitPriceInTax ?? line.deliveryUnitPriceInTax,
    deliveryAmountExTax: line.deliveryAmountExTax,
    deliveryAmountInTax: line.deliveryAmountInTax,
    shipWarehouse: line.shipWarehouse || order.outboundWarehouse || '',
    lineShipStatus,
    lineOutboundStatus,
    lineRemark: line.lineRemark || line.remark || '',
    emptyLine: false,
  }
}

function includesText(haystack, needle) {
  if (!needle) return true
  return String(haystack || '')
    .toLowerCase()
    .includes(String(needle).trim().toLowerCase())
}

/**
 * @param {object[]} rows flattenDeliveryOrderLines 结果
 * @param {object} filters
 */
export function filterDeliveryOrderLines(rows = [], filters = {}) {
  const f = filters || {}
  return rows.filter((row) => {
    if (f.deliveryCode && !includesText(row.deliveryCode, f.deliveryCode)) return false
    if (f.sourceOrderNo && !includesText(row.sourceOrderNo, f.sourceOrderNo)) return false
    if (f.customerName && row.customerName !== f.customerName) return false
    if (f.salesperson && row.salesperson !== f.salesperson) return false
    if (f.deliveryStatus && row.deliveryStatus !== f.deliveryStatus) return false
    if (f.productName && !includesText(row.productName, f.productName)) return false
    if (f.productCode && !includesText(row.productCode, f.productCode)) return false
    if (f.documentDateRange?.length === 2) {
      const d = row.documentDate || ''
      if (d < f.documentDateRange[0] || d > f.documentDateRange[1]) return false
    }
    return true
  })
}

/** 默认排序：发货单号聚拢，同单内按行序 */
export function compareDeliveryOrderLinesDefault(a, b) {
  const noCmp = String(b.deliveryCode || '').localeCompare(String(a.deliveryCode || ''), 'zh-CN')
  if (noCmp) return noCmp
  const idA = String(a.deliveryId || '')
  const idB = String(b.deliveryId || '')
  if (idA !== idB) return idA.localeCompare(idB)
  return (a.lineIndex || 0) - (b.lineIndex || 0)
}

/** 当前页内按发货单计算 rowspan */
export function buildDeliveryOrderLineRowSpans(rows = []) {
  const spans = new Array(rows.length).fill(1)
  let i = 0
  while (i < rows.length) {
    const key = String(rows[i]?.deliveryId || rows[i]?.deliveryCode || '')
    let j = i + 1
    while (j < rows.length) {
      const next = String(rows[j]?.deliveryId || rows[j]?.deliveryCode || '')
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

/** 发货单级可合并列 */
export const DELIVERY_LINE_ORDER_MERGE_KEYS = [
  'deliveryStatus',
  'deliveryCode',
  'sourceOrderNo',
  'outboundOrderNo',
  'customerName',
  'salesperson',
  'shipmentMethod',
  'logisticsNo',
  'freightAmount',
  'contactPerson',
  'contactPhone',
  'deliveryAddress',
  'driverName',
  'driverPhone',
  'plateNo',
  'creator',
  'createdAt',
  'operator',
  'operatedAt',
  'totalAmountInTax',
  'totalAmountExTax',
  'applyShipQty',
  'actualOutboundQty',
  'shipWeight',
  'action',
]

export function formatDeliveryShipQtyWithUnit(qty, unit) {
  if (qty == null || qty === '') return '—'
  const q = formatOutboundQtyInt(qty)
  const u = String(unit || '').trim()
  return u ? `${q} ${u}` : q
}

export function formatDeliveryLineMoney(val) {
  if (val == null || val === '') return '—'
  const n = Number(val)
  if (!Number.isFinite(n)) return '—'
  return n.toFixed(2)
}
