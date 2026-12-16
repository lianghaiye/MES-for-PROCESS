import { formatNumber } from '@/utils/numberFormat'
import dayjs from 'dayjs'
import {
  findLinkedSalesOutbound,
  listLinkedSalesOutbounds,
  sumLinkedSalesOutboundQty,
} from '@/utils/deliveryOutbound'
import { sumSelectedShipQty } from '@/utils/shipEbom'

export const DELIVERY_STATUS_OPTIONS = ['待发货', '待出库', '已发货', '已收货']

export function hasReturnReceipts(row) {
  return Array.isArray(row?.returnReceipts) && row.returnReceipts.length > 0
}
/** 申请发货数量 */
export function calcApplyShipQty(application) {
  if (!application) return 0
  const whole = (application.lineItems || []).reduce((s, l) => {
    const qty = Number(l.applyShipQty ?? l.shipQty) || 0
    return s + qty
  }, 0)
  const scatter = (application.scatterShipments || []).reduce(
    (s, ship) => s + sumSelectedShipQty(ship),
    0,
  )
  return whole + scatter
}

/** 明细行锁定申请发货数量快照（本次发货数量口径） */
export function stampApplyShipQtyOnLines(lines = []) {
  return (lines || []).map((li) => {
    if (!li || typeof li !== 'object') return li
    const apply =
      li.applyShipQty != null && li.applyShipQty !== ''
        ? Number(li.applyShipQty) || 0
        : Number(li.shipQty) || 0
    return {
      ...li,
      applyShipQty: apply,
      shipQty: apply,
    }
  })
}

/** 发货总金额（不含税） */
export function calcDeliveryAmountExTax(application) {
  if (!application) return 0
  const sumRows = (rows = []) => rows.reduce((s, l) => s + (Number(l.deliveryAmountExTax) || 0), 0)
  const whole = sumRows(application.lineItems)
  const scatter = sumRows(application.scatterShipments)
  return Math.round((whole + scatter) * 100) / 100
}

/** 发货总额（含税） */
export function calcDeliveryAmountInTax(application) {
  if (!application) return 0
  const sumRows = (rows = []) =>
    rows.reduce((s, l) => {
      const explicit = Number(l.deliveryAmountInTax)
      if (Number.isFinite(explicit)) return s + explicit
      const qty = Number(l.shipQty) || 0
      const price = Number(l.unitPriceInTax) || 0
      if (qty > 0 && price > 0) return s + Math.round(qty * price * 100) / 100
      return s
    }, 0)
  return (
    Math.round((sumRows(application.lineItems) + sumRows(application.scatterShipments)) * 100) / 100
  )
}

/** 发货重量：明细行 shipWeight 优先，否则按件重 × 数量 */
export function calcShipWeight(application) {
  if (!application) return 0
  const whole = (application.lineItems || []).reduce((s, l) => {
    const explicit = Number(l.shipWeight)
    if (Number.isFinite(explicit) && explicit > 0) {
      return s + explicit
    }
    const w = Number(l.itemWeightKg) || 0
    const q = Number(l.shipQty) || 0
    return s + w * q
  }, 0)
  return Math.round(whole * 10000) / 10000
}

/** 实际出库数量（关联销售出库单按仓可多张，已出库明细汇总） */
export function calcActualOutboundQty(deliveryRow) {
  if (!deliveryRow) return 0
  const linked = listLinkedSalesOutbounds(deliveryRow)
  if (!linked.length) return Number(deliveryRow.actualOutboundQty) || 0
  const completedQty = sumLinkedSalesOutboundQty(deliveryRow, { onlyCompleted: true })
  if (completedQty > 0) return completedQty
  const anyDone = linked.some((o) => o.status === '已出库')
  if (!anyDone) return Number(deliveryRow.actualOutboundQty) || 0
  return completedQty
}

export function resolveDeliveryOrderStatus(row) {
  if (row.deliveryStatus === '已收货' || hasReturnReceipts(row)) return '已收货'
  if (row.deliveryStatus === '已发货') return '已发货'
  const linked = listLinkedSalesOutbounds(row)
  if (linked.length && linked.every((o) => o.status === '已出库')) return '已发货'
  if (row.applyOutbound && linked.length) return '待出库'
  // 兼容旧单：仅一张且已出库
  const ob = findLinkedSalesOutbound(row)
  if (ob?.status === '已出库') return '已发货'
  return '待发货'
}

export function deliveryStatusColor(status) {
  const map = {
    待发货: 'default',
    待出库: 'processing',
    已发货: 'success',
    已收货: 'cyan',
    已出库: 'success',
    已提交: 'processing',
    部分发货: 'warning',
    已发完: 'success',
  }
  return map[status] || 'default'
}

/** 实际出库数量展示为整数 */
export function formatOutboundQtyInt(val) {
  const n = Number(val)
  if (Number.isNaN(n)) return '0'
  return String(Math.round(n))
}

/** 发货单/申请行明细的统一库存单位（多单位混发时取首个非空） */
export function resolveDeliveryQtyUnit(application) {
  if (!application) return ''
  const rows = [...(application.lineItems || []), ...(application.scatterShipments || [])]
  for (const line of rows) {
    const unit = String(line?.inventoryUnit || line?.unit || '').trim()
    if (unit) return unit
  }
  return String(application.unit || application.inventoryUnit || '').trim()
}

/** 出库/申请数量 + 单位 */
export function formatOutboundQtyWithUnit(val, unit) {
  const qty = formatOutboundQtyInt(val)
  const u = String(unit || '').trim()
  return u ? `${qty} ${u}` : qty
}

/** 发货重量：有小数显示有效小数位（最多4位），无小数只显示整数 */
export function formatShipWeight(val) {
  return formatNumber(val, 4, { empty: '0' })
}

export function formatAmountExTax(val) {
  const n = Number(val) || 0
  return n.toFixed(2)
}

/** 将销售订单上的发货申请转为发货单列表行 */
export function mapApplicationToDeliveryOrder(application, salesOrder) {
  const applyShipQty = calcApplyShipQty(application)
  const totalAmountExTax = calcDeliveryAmountExTax(application)
  const totalAmountInTax = calcDeliveryAmountInTax(application)
  const shipWeight = application.shipWeight ?? calcShipWeight(application)
  const deliveryCode = application.deliveryCode || ''
  const salesOrderNo = salesOrder?.orderNo || application.salesOrderNo || ''

  const row = {
    id: application.id || `do-${Date.now()}`,
    deliveryCode,
    salesOrderId: salesOrder?.id || application.salesOrderId || '',
    sourceOrderNo: salesOrderNo,
    salesOrderNo,
    customerName: application.customerName || salesOrder?.customerName || '',
    salesperson: salesOrder?.salesperson || application.salesperson || '',
    documentDate: (
      application.deliveryDate ||
      application.createdAt ||
      dayjs().format('YYYY-MM-DD')
    ).slice(0, 10),
    applyShipQty,
    outboundOrderId: '',
    shipWeight,
    totalAmountInTax,
    totalAmountExTax,
    shipmentMethod: application.shipmentMethod || '',
    logisticsNo: application.logisticsNo || '',
    freightAmount: Number(application.freightAmount) || 0,
    returnReceipts: Array.isArray(application.returnReceipts) ? application.returnReceipts : [],
    operationLogs: Array.isArray(application.operationLogs) ? [...application.operationLogs] : [],
    receivedAt: application.receivedAt || '',
    contactPerson: application.contactPerson || salesOrder?.contactPerson || '',
    contactPhone: application.contactPhone || salesOrder?.contactPhone || '',
    deliveryAddress: application.deliveryAddress || '',
    driverName: application.driverName || '',
    driverPhone: application.driverPhone || '',
    plateNo: application.plateNo || '',
    applyOutbound: Boolean(application.applyOutbound),
    outboundWarehouse: application.outboundWarehouse || '',
    deliveryStatus: application.status || '待发货',
    remark: application.remark || '',
    creator: application.creator || salesOrder?.creator || salesOrder?.salesperson || 'admin1',
    createdAt: application.createdAt || dayjs().format('YYYY-MM-DD HH:mm'),
    operator:
      application.operator ||
      application.updater ||
      application.creator ||
      salesOrder?.salesperson ||
      'admin1',
    operatedAt:
      application.operatedAt ||
      application.updatedAt ||
      application.createdAt ||
      dayjs().format('YYYY-MM-DD HH:mm'),
    lineItems: stampApplyShipQtyOnLines(application.lineItems || []),
    scatterShipments: application.scatterShipments || [],
    shipAttachments: application.shipAttachments || [],
    deliveryType: application.deliveryType || '',
    deliveryKind: application.deliveryKind || 'normal',
    accessoryReshipReason: application.accessoryReshipReason || '',
    rawApplication: application,
  }
  row.actualOutboundQty = calcActualOutboundQty(row)
  const linked = findLinkedSalesOutbound(row)
  if (linked) row.outboundOrderId = linked.id
  row.deliveryStatus = resolveDeliveryOrderStatus(row)
  return row
}

export function filterDeliveryOrders(list, filters = {}) {
  return (list || []).filter((row) => {
    if (filters.deliveryCode && !row.deliveryCode?.includes(filters.deliveryCode)) return false
    if (filters.sourceOrderNo && !row.sourceOrderNo?.includes(filters.sourceOrderNo)) return false
    if (filters.customerName && row.customerName !== filters.customerName) return false
    if (filters.salesperson && row.salesperson !== filters.salesperson) return false
    if (filters.deliveryStatus && row.deliveryStatus !== filters.deliveryStatus) return false
    if (filters.documentDateRange?.length === 2) {
      const d = row.documentDate || ''
      if (d < filters.documentDateRange[0] || d > filters.documentDateRange[1]) return false
    }
    const productName = String(filters.productName || '')
      .trim()
      .toLowerCase()
    const productCode = String(filters.productCode || '')
      .trim()
      .toLowerCase()
    if (productName || productCode) {
      const lines = [...(row.lineItems || []), ...(row.scatterShipments || [])]
      const hit = lines.some((line) => {
        if (
          productName &&
          !String(line.productName || '')
            .toLowerCase()
            .includes(productName)
        ) {
          return false
        }
        if (
          productCode &&
          !String(line.productCode || '')
            .toLowerCase()
            .includes(productCode)
        ) {
          return false
        }
        return true
      })
      if (!hit) return false
    }
    return true
  })
}
