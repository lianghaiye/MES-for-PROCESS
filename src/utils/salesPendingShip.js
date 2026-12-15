/**
 * 销售「待发货列表」：订单待发 + 发货待出，四卡统计 + Tab 明细。
 * 无新接口；只读聚合销售订单 / 发货单 / 销售出库单。
 */
import dayjs from 'dayjs'
import { normalizeOutboundStatus } from '@/mock/outboundOptions'
import { outboundState } from '@/store/outboundStore'
import { buildOrderInventoryStatus } from '@/store/salesStockAllocationStore'
import {
  calcDeliveryAmountExTax,
  calcDeliveryAmountInTax,
  formatAmountExTax,
  formatShipWeight,
  resolveDeliveryOrderStatus,
} from '@/utils/deliveryOrder'
import { calcSalesLineAvailableQty } from '@/utils/salesLineShipped'
import { normalizeDeliveryMode } from '@/utils/salesDeliveryMode'
import { isSalesOrderShipOverdue, resolveSalesOrderOverdueStatus } from '@/utils/salesOrderLineList'
import { normalizeSalesOrderProgressStatus, SALES_ORDER_STATUS } from '@/utils/salesOrderStatus'
import { PENDING_OUTBOUND_STATUSES } from '@/utils/pendingOutboundLines'
import { sumSelectedShipQty } from '@/utils/shipEbom'

export const PENDING_SHIP_TYPE = {
  ORDER: '订单待发',
  DELIVERY: '发货待出',
}

export const PENDING_SHIP_TYPE_OPTIONS = [PENDING_SHIP_TYPE.ORDER, PENDING_SHIP_TYPE.DELIVERY]

/** 文本包含（忽略大小写） */
function includesText(haystack, needle) {
  if (!needle) return true
  return String(haystack || '')
    .toLowerCase()
    .includes(String(needle).trim().toLowerCase())
}

/** 交货日期是否落在区间内；无日期在有区间时不命中 */
function inDeliveryDateRange(value, range) {
  if (!range || range.length !== 2) return true
  if (!value) return false
  const d = dayjs(value)
  if (!d.isValid()) return false
  const start = dayjs(range[0]).startOf('day')
  const end = dayjs(range[1]).endOf('day')
  return !d.isBefore(start) && !d.isAfter(end)
}

/** 四舍五入到 4 位小数 */
function round4(n) {
  return Math.round((Number(n) || 0) * 10000) / 10000
}

/**
 * 按待出数量占比估算待出重量（优先用行 shipWeight，否则件重 × 待出）
 */
function pendingWeightFromLine(lineLike, pendingQty) {
  const applied = Number(lineLike?.shipQty ?? lineLike?.salesQty ?? lineLike?.qty) || 0
  const explicit = Number(lineLike?.shipWeight)
  if (Number.isFinite(explicit) && explicit > 0 && applied > 0) {
    return round4(explicit * (pendingQty / applied))
  }
  const unitW = Number(lineLike?.itemWeightKg) || 0
  return round4(unitW * (Number(pendingQty) || 0))
}

/**
 * 发货单是否挂着「待出库 / 部分出库」的销售出库单
 * @returns {{ status: string, outbounds: object[], outboundNos: string } | null}
 */
function findPendingOutboundsForDelivery(delivery) {
  const code = String(delivery?.deliveryCode || '').trim()
  const id = String(delivery?.id || '').trim()
  const list = []
  for (const ob of outboundState.orders || []) {
    if (ob?.outboundType !== '销售出库') continue
    const status = normalizeOutboundStatus(ob.status)
    // 待申领人确认按待出库计入（与发货列合并展示一致）
    const displayStatus = status === '待申领人确认' ? '待出库' : status
    if (!PENDING_OUTBOUND_STATUSES.includes(displayStatus)) continue
    const hit =
      (id && String(ob.linkedDeliveryId || '') === id) ||
      (code && String(ob.linkedDeliveryCode || '') === code) ||
      (code && String(ob.sourceOrderNo || '') === code)
    if (hit) list.push({ ...ob, _displayStatus: displayStatus })
  }
  if (!list.length) return null
  const hasPartial = list.some((o) => o._displayStatus === '部分出库')
  // 去重后的出库单链接（供列表蓝链跳转）
  const outboundLinks = []
  const seenDoc = new Set()
  for (const o of list) {
    const docNo = String(o.docNo || '').trim()
    if (!docNo || seenDoc.has(docNo)) continue
    seenDoc.add(docNo)
    outboundLinks.push({ id: o.id, docNo })
  }
  return {
    status: hasPartial ? '部分出库' : '待出库',
    outbounds: list,
    outboundNos: outboundLinks.map((l) => l.docNo).join('、'),
    outboundLinks,
  }
}

/** 发货明细行待出数量 = 申请量 − 已确认出库量 */
function pendingQtyFromDeliveryLine(li) {
  const applied = Number(li?.shipQty ?? li?.salesQty ?? li?.qty) || 0
  const confirmed =
    li?.actualShipQty != null && li.actualShipQty !== '' ? Number(li.actualShipQty) || 0 : 0
  return Math.max(0, round4(applied - confirmed))
}

/** 散件块待出数量 */
function pendingQtyFromScatterShip(ship) {
  const applied = sumSelectedShipQty(ship)
  const confirmed =
    ship?.actualShipQty != null && ship.actualShipQty !== '' ? Number(ship.actualShipQty) || 0 : 0
  return Math.max(0, round4(applied - confirmed))
}

/**
 * 订单待发行：进行中 + 可发数量 > 0
 * @param {object[]} salesOrders
 */
export function flattenOrderPendingShipRows(salesOrders = []) {
  const rows = []
  for (const order of salesOrders || []) {
    if (
      normalizeSalesOrderProgressStatus(order?.progressStatus) !== SALES_ORDER_STATUS.IN_PROGRESS
    ) {
      continue
    }
    const inventoryStatus = buildOrderInventoryStatus(order)
    // 逾期口径与销售订单列表一致：isSalesOrderShipOverdue（交付日已过且行未发齐）
    const orderOverdue = isSalesOrderShipOverdue(order)
    const overdueStatus = resolveSalesOrderOverdueStatus(order)
    const lines = Array.isArray(order.lineItems) ? order.lineItems : []
    const pendingLines = []
    lines.forEach((line, idx) => {
      if (line?.cancelled) return
      const pendingQty = calcSalesLineAvailableQty(order, line)
      if (pendingQty <= 1e-9) return
      pendingLines.push({ line, idx, pendingQty })
    })
    if (!pendingLines.length) continue
    pendingLines.forEach(({ line, idx, pendingQty }) => {
      const salesQty = Number(line.salesQty ?? line.qty) || 0
      const lineId = line.id || `idx-${idx}`
      rows.push({
        id: `order-pending__${order.id}__${lineId}`,
        rowType: 'order_pending',
        typeLabel: PENDING_SHIP_TYPE.ORDER,
        orderId: order.id,
        orderNo: order.orderNo || '',
        customerName: order.customerName || '',
        salesperson: order.salesperson || '',
        // 单据级：逾期状态 / 库存状态（同单多行合并；逾期与销售订单同一套）
        overdue: orderOverdue,
        overdueStatus,
        inventoryStatus,
        productName: line.productName || line.itemName || '',
        productCode: line.productCode || line.itemCode || '',
        specModel: line.specModel || '',
        material: line.material || '',
        deliveryMethod: order.deliveryMethod || '',
        salesQty,
        pendingQty,
        unit: line.unit || '',
        deliveryMode: normalizeDeliveryMode(line, order),
        deliveryDate: line.deliveryDate || '',
        lineId,
        lineIndex: idx,
      })
    })
  }
  return rows
}

/**
 * 发货待出行：发货单已关联待出库/部分出库的销售出库，且行待出数量 > 0
 * @param {object[]} deliveryOrders deliveryOrderState.orders
 * @param {object[]} salesOrders 用于回填销售行字段
 */
export function flattenDeliveryPendingOutboundRows(deliveryOrders = [], salesOrders = []) {
  const soById = new Map((salesOrders || []).map((o) => [o.id, o]))
  const soByNo = new Map((salesOrders || []).map((o) => [o.orderNo, o]))
  const rows = []

  for (const delivery of deliveryOrders || []) {
    const pendingOb = findPendingOutboundsForDelivery(delivery)
    if (!pendingOb) continue

    const salesOrder =
      soById.get(delivery.salesOrderId) || soByNo.get(delivery.salesOrderNo) || null
    const salesLines = salesOrder?.lineItems || []
    // 整单金额 / 物流等挂在发货单头，列表合并单元格展示
    const amountInTax = Number(delivery.totalAmountInTax) || calcDeliveryAmountInTax(delivery) || 0
    const amountExTax = Number(delivery.totalAmountExTax) || calcDeliveryAmountExTax(delivery) || 0

    const pushRow = (lineLike, pendingQty, lineKey, lineIndex) => {
      if (pendingQty <= 1e-9) return
      const salesLineId = lineLike.salesLineId || lineLike.id || ''
      const salesLine =
        salesLines.find((l) => l.id === salesLineId) ||
        salesLines.find(
          (l) =>
            (l.productCode || l.itemCode) &&
            (l.productCode || l.itemCode) === (lineLike.productCode || lineLike.itemCode),
        ) ||
        null
      const salesQty =
        Number(
          salesLine?.salesQty ??
            salesLine?.qty ??
            lineLike.orderQty ??
            lineLike.salesQty ??
            lineLike.qty,
        ) || 0
      const pendingWeight = pendingWeightFromLine(lineLike, pendingQty)
      rows.push({
        id: `delivery-pending__${delivery.id}__${lineKey}`,
        rowType: 'delivery_pending_outbound',
        typeLabel: PENDING_SHIP_TYPE.DELIVERY,
        orderId: salesOrder?.id || delivery.salesOrderId || '',
        orderNo: salesOrder?.orderNo || delivery.salesOrderNo || '',
        customerName: salesOrder?.customerName || delivery.customerName || '',
        salesperson: salesOrder?.salesperson || delivery.salesperson || '',
        productName: salesLine?.productName || lineLike.productName || lineLike.itemName || '',
        productCode: salesLine?.productCode || lineLike.productCode || lineLike.itemCode || '',
        specModel: salesLine?.specModel || lineLike.specModel || '',
        material: salesLine?.material || lineLike.material || '',
        salesQty,
        pendingQty,
        pendingWeight,
        unit: salesLine?.unit || lineLike.unit || '',
        deliveryMode: salesLine
          ? normalizeDeliveryMode(salesLine, salesOrder)
          : lineLike.deliveryMode || '',
        deliveryDate: salesLine?.deliveryDate || lineLike.deliveryDate || '',
        deliveryId: delivery.id,
        deliveryCode: delivery.deliveryCode || '',
        // 发货单状态（待发货/待出库/已发货…），列表挂在发货单号前
        deliveryStatus: resolveDeliveryOrderStatus(delivery),
        outboundOrderNo: pendingOb.outboundNos || '',
        outboundLinks: pendingOb.outboundLinks || [],
        outboundStatus: pendingOb.status,
        amountInTax,
        amountExTax,
        logisticsNo: delivery.logisticsNo || '',
        freightAmount: Number(delivery.freightAmount) || 0,
        // 交货方式：发货单 shipmentMethod（送货/物流…）
        shipmentMethod: delivery.shipmentMethod || '',
        contactPerson: delivery.contactPerson || salesOrder?.contactPerson || '',
        contactPhone: delivery.contactPhone || salesOrder?.contactPhone || '',
        driverName: delivery.driverName || '',
        driverPhone: delivery.driverPhone || '',
        plateNo: delivery.plateNo || '',
        creator: delivery.creator || '',
        createdAt: delivery.createdAt || '',
        lineId: salesLineId,
        lineIndex,
      })
    }

    const lineItems = Array.isArray(delivery.lineItems) ? delivery.lineItems : []
    lineItems.forEach((li, idx) => {
      pushRow(li, pendingQtyFromDeliveryLine(li), li.id || `line-${idx}`, idx)
    })

    // 散件：按销售行汇总一条，避免物料级碎片
    const scatter = Array.isArray(delivery.scatterShipments) ? delivery.scatterShipments : []
    const scatterByLine = new Map()
    scatter.forEach((ship, idx) => {
      const key = ship.salesLineId || ship.id || `scatter-${idx}`
      const prev = scatterByLine.get(key) || {
        base: ship,
        pending: 0,
        index: idx,
      }
      prev.pending += pendingQtyFromScatterShip(ship)
      scatterByLine.set(key, prev)
    })
    scatterByLine.forEach((bundle, key) => {
      pushRow(bundle.base, bundle.pending, `scatter-${key}`, 1000 + (bundle.index || 0))
    })
  }
  return rows
}

/** 订单待发排序：同销售单连续，便于合并单元格 */
export function sortOrderPendingRows(rows = []) {
  return [...(rows || [])].sort((a, b) => {
    const no = String(b.orderNo || '').localeCompare(String(a.orderNo || ''), 'zh-CN')
    if (no !== 0) return no
    const id = String(a.orderId || '').localeCompare(String(b.orderId || ''))
    if (id !== 0) return id
    return (a.lineIndex || 0) - (b.lineIndex || 0)
  })
}

/** 发货待出排序：同发货单连续，便于合并单元格 */
export function sortDeliveryPendingRows(rows = []) {
  return [...(rows || [])].sort((a, b) => {
    const code = String(b.deliveryCode || '').localeCompare(String(a.deliveryCode || ''), 'zh-CN')
    if (code !== 0) return code
    const id = String(a.deliveryId || '').localeCompare(String(b.deliveryId || ''))
    if (id !== 0) return id
    return (a.lineIndex || 0) - (b.lineIndex || 0)
  })
}

/**
 * 合并两类行（统计用）；展示侧请按 Tab 再 sortOrder/DeliveryPendingRows
 */
export function buildPendingShipRows(salesOrders = [], deliveryOrders = []) {
  // 触发出库 store 依赖，便于列表响应出库确认后刷新
  void outboundState.orders
  const orderRows = flattenOrderPendingShipRows(salesOrders)
  const deliveryRows = flattenDeliveryPendingOutboundRows(deliveryOrders, salesOrders)
  return [...orderRows, ...deliveryRows]
}

/**
 * 列表筛选
 * @param {object[]} rows
 * @param {object} filters
 */
export function filterPendingShipRows(rows = [], filters = {}) {
  const f = filters || {}
  return (rows || []).filter((row) => {
    if (f.typeLabel && row.typeLabel !== f.typeLabel) return false
    if (f.orderNo && !includesText(row.orderNo, f.orderNo)) return false
    if (f.customerName && row.customerName !== f.customerName) return false
    if (f.productName && !includesText(row.productName, f.productName)) return false
    if (f.productCode && !includesText(row.productCode, f.productCode)) return false
    if (f.salesperson && row.salesperson !== f.salesperson) return false
    if (!inDeliveryDateRange(row.deliveryDate, f.deliveryDateRange)) return false
    return true
  })
}

/**
 * 四卡统计（随筛选结果）
 * @param {object[]} filteredRows
 */
export function summarizePendingShipRows(filteredRows = []) {
  const orderRows = filteredRows.filter((r) => r.typeLabel === PENDING_SHIP_TYPE.ORDER)
  const deliveryRows = filteredRows.filter((r) => r.typeLabel === PENDING_SHIP_TYPE.DELIVERY)
  const sumQty = (list) =>
    list.reduce((s, r) => {
      const n = Number(r.pendingQty)
      return Number.isFinite(n) ? s + n : s
    }, 0)
  return {
    orderItemCount: orderRows.length,
    orderQtyTotal: sumQty(orderRows),
    deliveryItemCount: deliveryRows.length,
    deliveryQtyTotal: sumQty(deliveryRows),
  }
}

/** 类型 Tag 色 */
export function pendingShipTypeColor(typeLabel) {
  if (typeLabel === PENDING_SHIP_TYPE.ORDER) return 'processing'
  if (typeLabel === PENDING_SHIP_TYPE.DELIVERY) return 'warning'
  return 'default'
}

/** 出库状态色（发货待出行） */
export function pendingShipOutboundStatusColor(status) {
  if (status === '部分出库') return 'warning'
  if (status === '待出库') return 'default'
  return 'default'
}

/** 金额展示（列表单元格） */
export function formatPendingShipMoney(val) {
  if (val == null || val === '') return '—'
  return `￥${formatAmountExTax(val)}`
}

/** 待出重量展示 */
export function formatPendingShipWeight(val) {
  if (val == null || val === '' || !(Number(val) > 0)) return '—'
  return formatShipWeight(val)
}
