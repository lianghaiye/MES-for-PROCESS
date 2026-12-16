import { reactive, watch } from 'vue'
import dayjs from 'dayjs'
import {
  salesOrderState,
  updateDeliveryApplication,
  findDeliveryApplicationById,
} from '@/store/salesOrderStore'
import {
  calcApplyShipQty,
  calcDeliveryAmountExTax,
  calcDeliveryAmountInTax,
  calcShipWeight,
  mapApplicationToDeliveryOrder,
  stampApplyShipQtyOnLines,
} from '@/utils/deliveryOrder'
import { buildDeliveryOrderSeed } from '@/mock/deliveryOrderSeed'
import {
  deleteLinkedSalesOutbound,
  hasLinkedSalesOutbound,
  listLinkedSalesOutbounds,
  upsertSalesOutboundFromDelivery,
} from '@/utils/deliveryOutbound'
import { refreshDeliveryMetrics } from '@/utils/deliveryOutboundSync'
import { sumSelectedShipQty } from '@/utils/shipEbom'

import { persistJson } from '@/utils/safeStorage'

const STORAGE_KEY = 'i_doms_delivery_orders'
/** v13：去掉占满订单的 SH-PROC-CONTENT-001，仅保留部分出库 DONE 以便再发 */
const DATA_VERSION = 13

function migrateOrders(orders) {
  return (orders || []).map((o) => {
    const row = { ...o }
    if (row.deliveryStatus === '已出库' || row.deliveryStatus === '部分出库') {
      row.deliveryStatus = '已发货'
    }
    if (!row.creator) row.creator = row.salesperson || 'admin1'
    if (!row.operator) row.operator = row.updater || row.creator || 'admin1'
    if (!row.operatedAt) row.operatedAt = row.updatedAt || row.createdAt || ''
    if (row.freightAmount == null || row.freightAmount === '') row.freightAmount = 0
    if (!Array.isArray(row.returnReceipts)) row.returnReceipts = []
    if (!Array.isArray(row.operationLogs)) row.operationLogs = []
    if (row.returnReceipts.length && row.deliveryStatus === '已发货') {
      row.deliveryStatus = '已收货'
    }
    // 锁定申请量：已有 applyShipQty 则恢复 shipQty；否则用当前 shipQty 快照
    row.lineItems = (row.lineItems || []).map((li) => {
      if (!li || typeof li !== 'object') return li
      const apply =
        li.applyShipQty != null && li.applyShipQty !== ''
          ? Number(li.applyShipQty) || 0
          : Number(li.shipQty) || 0
      return { ...li, applyShipQty: apply, shipQty: apply }
    })
    refreshDeliveryMetrics(row)
    row.applyShipQty = calcApplyShipQty(row)
    row.actualOutboundQty = row.actualOutboundQty ?? 0
    row.totalAmountExTax = calcDeliveryAmountExTax(row)
    row.totalAmountInTax = calcDeliveryAmountInTax(row)
    const linkedList = listLinkedSalesOutbounds(row)
    if (linkedList.length) {
      row.outboundOrderId = linkedList[0].id
      row.outboundOrderNos = linkedList.map((o) => o.docNo).filter(Boolean)
    }
    return row
  })
}

function loadFromStorage() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw)
      // 版本不一致时重建 seed，避免旧结构散件行继续展示简化表
      if (parsed.version === DATA_VERSION && Array.isArray(parsed.orders)) {
        return migrateOrders(parsed.orders)
      }
    }
  } catch {
    /* ignore */
  }
  return null
}

function persist() {
  persistJson(STORAGE_KEY, { version: DATA_VERSION, orders: deliveryOrderState.orders })
}

export const deliveryOrderState = reactive({
  orders: loadFromStorage() || migrateOrders(buildDeliveryOrderSeed()),
})

function refreshRowMetrics(row) {
  refreshDeliveryMetrics(row)
  const linkedList = listLinkedSalesOutbounds(row)
  row.outboundOrderId = linkedList[0]?.id || ''
  row.outboundOrderNos = linkedList.map((o) => o.docNo).filter(Boolean)
}

export function refreshOutboundQtyAll() {
  deliveryOrderState.orders.forEach(refreshRowMetrics)
}

export function getDeliveryOrderById(id) {
  return deliveryOrderState.orders.find((o) => o.id === id) || null
}

export function getDeliveryOrderByCode(code) {
  if (!code) return null
  return deliveryOrderState.orders.find((o) => o.deliveryCode === code) || null
}

/** 从销售订单同步尚未登记的发货申请 */
export function syncFromSalesOrders() {
  const ids = new Set(deliveryOrderState.orders.map((o) => o.id))
  const added = []
  for (const so of salesOrderState.orders) {
    for (const app of so.deliveryApplications || []) {
      const id = app.id || `da-${so.id}-${app.deliveryCode}`
      if (ids.has(id)) continue
      added.push(mapApplicationToDeliveryOrder({ ...app, id, salesOrderId: so.id }, so))
      ids.add(id)
    }
  }
  if (added.length) {
    deliveryOrderState.orders.unshift(...added)
  }
  refreshOutboundQtyAll()
}

// 销售订单上的演示发货申请同步进发货单台账，供回款登记「关联发货」自动带出
syncFromSalesOrders()

watch(
  () => deliveryOrderState.orders,
  () => persist(),
  { deep: true },
)

export function registerDeliveryFromApplication(orderId, application) {
  const so = salesOrderState.orders.find((o) => o.id === orderId)
  const row = mapApplicationToDeliveryOrder(
    {
      ...application,
      id: application.id || `da-${Date.now()}`,
      salesOrderId: orderId,
      salesOrderNo: so?.orderNo || application.salesOrderNo,
    },
    so,
  )
  const idx = deliveryOrderState.orders.findIndex((o) => o.id === row.id)
  if (idx === -1) {
    deliveryOrderState.orders.unshift(row)
    refreshRowMetrics(deliveryOrderState.orders[0])
  } else {
    Object.assign(deliveryOrderState.orders[idx], row)
    refreshRowMetrics(deliveryOrderState.orders[idx])
  }
  const target = deliveryOrderState.orders.find((o) => o.id === row.id)
  if (application.applyOutbound && target) {
    tryCreateOutboundForDelivery(target)
  }
  return target
}

export function tryCreateOutboundForDelivery(delivery) {
  if (!delivery?.applyOutbound) return { ok: false, message: '未勾选申请出库' }
  if (hasLinkedSalesOutbound(delivery)) {
    return { ok: false, message: '已存在关联出库单' }
  }
  const res = upsertSalesOutboundFromDelivery(delivery)
  if (res.ok && (res.orders?.length || res.outbound)) {
    delivery.deliveryStatus = '待出库'
    const orders = res.orders?.length ? res.orders : [res.outbound]
    delivery.outboundOrderId = orders[0]?.id || ''
    delivery.outboundOrderNos = orders.map((o) => o.docNo).filter(Boolean)
  }
  return res
}

export function generateOutboundForDelivery(id) {
  const row = getDeliveryOrderById(id)
  if (!row) return { ok: false, message: '发货单不存在' }
  if (row.deliveryStatus !== '待发货') {
    return { ok: false, message: '仅待发货状态可生成出库单' }
  }
  if (hasLinkedSalesOutbound(row)) {
    return { ok: false, message: '已关联出库单' }
  }
  row.applyOutbound = true
  const res = upsertSalesOutboundFromDelivery(row)
  if (res.ok) {
    row.deliveryStatus = '待出库'
    const orders = res.orders?.length ? res.orders : res.outbound ? [res.outbound] : []
    row.outboundOrderId = orders[0]?.id || ''
    row.outboundOrderNos = orders.map((o) => o.docNo).filter(Boolean)
    row.operator = row.operator || row.creator || 'admin1'
    row.operatedAt = dayjs().format('YYYY-MM-DD HH:mm')
  }
  return res
}

function nextDeliveryCode() {
  const n = deliveryOrderState.orders.length + 1
  return `SH${dayjs().format('YYYYMMDD')}${String(n).padStart(3, '0')}`
}

/** 手工新增发货单 */
export function createDeliveryOrder(payload) {
  const so = salesOrderState.orders.find(
    (o) => o.id === payload.salesOrderId || o.orderNo === payload.salesOrderNo,
  )
  const id = `do-${Date.now()}`
  const wholeQty = (payload.lineItems || []).reduce((s, l) => s + (Number(l.shipQty) || 0), 0)
  const scatterQty = (payload.scatterShipments || []).reduce(
    (s, ship) => s + sumSelectedShipQty(ship),
    0,
  )
  const accessoryQty = (payload.shipAttachments || [])
    .filter((a) => a.selected !== false)
    .reduce((s, a) => s + (Number(a.shipQty) || 0), 0)
  const isAccessoryReship = payload.deliveryKind === 'accessory_reship'
  const now = dayjs().format('YYYY-MM-DD HH:mm')
  const operator = payload.operator || payload.creator || 'admin1'
  const appPayload = {
    id,
    deliveryCode: payload.deliveryCode || nextDeliveryCode(),
    deliveryDate: payload.documentDate || dayjs().format('YYYY-MM-DD'),
    createdAt: now,
    creator: payload.creator || operator,
    operator,
    operatedAt: now,
    customerName: payload.customerName || so?.customerName,
    shipmentMethod: payload.shipmentMethod || '送货',
    logisticsNo: payload.logisticsNo || '',
    freightAmount: Number(payload.freightAmount) || 0,
    returnReceipts: Array.isArray(payload.returnReceipts) ? payload.returnReceipts : [],
    operationLogs: Array.isArray(payload.operationLogs) ? payload.operationLogs : [],
    contactPerson: payload.contactPerson || so?.contactPerson || '',
    contactPhone: payload.contactPhone || so?.contactPhone || '',
    deliveryAddress: payload.deliveryAddress || so?.deliveryAddress || '',
    driverName: payload.driverName || '',
    driverPhone: payload.driverPhone || '',
    plateNo: payload.plateNo || '',
    applyOutbound: Boolean(payload.applyOutbound),
    outboundWarehouse: payload.outboundWarehouse || '成品仓',
    remark: payload.remark || '',
    deliveryType: payload.deliveryType || '',
    deliveryKind: payload.deliveryKind || 'normal',
    accessoryReshipReason: payload.accessoryReshipReason || '',
    lineItems: stampApplyShipQtyOnLines(payload.lineItems || []),
    scatterShipments: payload.scatterShipments || [],
    shipAttachments: payload.shipAttachments || [],
    salesOrderId: so?.id || payload.salesOrderId,
    salesOrderNo: so?.orderNo || payload.salesOrderNo,
    totalShipQty: isAccessoryReship ? wholeQty + scatterQty + accessoryQty : wholeQty + scatterQty,
    status: '已提交',
  }

  // 先写入销售订单发货申请，保证多次发货数量校验有据可依；发货单由 register 同步
  if (so?.id) {
    const existing = findDeliveryApplicationById(so.id, id)
    if (!existing) {
      // 直接写入，避免 addDeliveryApplication 再次异步 register 导致重复
      if (!Array.isArray(so.deliveryApplications)) so.deliveryApplications = []
      so.deliveryApplications.unshift({ ...appPayload })
      if (appPayload.totalShipQty > 0) {
        so.totalIssuedQty = (Number(so.totalIssuedQty) || 0) + appPayload.totalShipQty
        if (so.deliveryStatus === '未发货') so.deliveryStatus = '部分发货'
      }
    }
  }

  const row = mapApplicationToDeliveryOrder(appPayload, so)
  deliveryOrderState.orders.unshift(row)
  if (payload.applyOutbound) {
    tryCreateOutboundForDelivery(row)
  }
  return row
}

export function updateDeliveryOrder(id, patch) {
  const idx = deliveryOrderState.orders.findIndex((o) => o.id === id)
  if (idx === -1) return { ok: false, message: '发货单不存在' }
  const prev = deliveryOrderState.orders[idx]
  const linkedList = listLinkedSalesOutbounds(prev)
  const touchingQty =
    patch.lineItems != null ||
    patch.scatterShipments != null ||
    patch.shipAttachments != null ||
    patch.applyShipQty != null

  if (linkedList.some((o) => o.status !== '待出库') && touchingQty) {
    return {
      ok: false,
      message: '关联出库单已出库，不允许再修改发货数量；请先冲销或新建发货单',
    }
  }

  Object.assign(deliveryOrderState.orders[idx], patch)
  const row = deliveryOrderState.orders[idx]
  if (patch.lineItems != null) {
    row.lineItems = stampApplyShipQtyOnLines(row.lineItems)
  }
  row.operator = patch.operator || patch.updater || row.operator || row.creator || 'admin1'
  row.operatedAt = patch.operatedAt || patch.updatedAt || dayjs().format('YYYY-MM-DD HH:mm')
  row.applyShipQty = calcApplyShipQty(row)
  row.totalAmountExTax = calcDeliveryAmountExTax(row)
  row.totalAmountInTax = calcDeliveryAmountInTax(row)
  row.shipWeight = patch.shipWeight ?? calcShipWeight(row)
  refreshRowMetrics(row)

  // 同步销售订单上的发货申请，保证可发数量校验准确
  if (row.salesOrderId && touchingQty) {
    const appPatch = {
      ...patch,
      id: row.id,
      deliveryCode: row.deliveryCode,
      lineItems: row.lineItems,
      scatterShipments: row.scatterShipments,
      shipAttachments: row.shipAttachments,
      totalShipQty: row.applyShipQty,
    }
    const updated = updateDeliveryApplication(row.salesOrderId, row.id, appPatch)
    if (!updated) {
      const so = salesOrderState.orders.find((o) => o.id === row.salesOrderId)
      if (so) {
        if (!Array.isArray(so.deliveryApplications)) so.deliveryApplications = []
        so.deliveryApplications.unshift({
          id: row.id,
          createdAt: row.createdAt || dayjs().format('YYYY-MM-DD HH:mm'),
          status: '已提交',
          ...appPatch,
        })
      }
    }
  } else if (row.salesOrderId) {
    const logisticsTouched =
      patch.shipmentMethod != null ||
      patch.freightAmount != null ||
      patch.driverName != null ||
      patch.driverPhone != null ||
      patch.plateNo != null ||
      patch.logisticsNo != null
    if (patch.deliveryStatus || logisticsTouched) {
      updateDeliveryApplication(row.salesOrderId, row.id, {
        status:
          patch.deliveryStatus === '已发货' || patch.deliveryStatus === '已收货'
            ? patch.deliveryStatus
            : undefined,
        actualShipQty: patch.actualOutboundQty,
        ...(logisticsTouched
          ? {
              shipmentMethod: row.shipmentMethod,
              freightAmount: row.freightAmount,
              driverName: row.driverName,
              driverPhone: row.driverPhone,
              plateNo: row.plateNo,
              logisticsNo: row.logisticsNo,
            }
          : {}),
      })
    }
  }

  const editable = prev.deliveryStatus === '待发货' || prev.deliveryStatus === '待出库'
  if (touchingQty && editable && hasLinkedSalesOutbound(row)) {
    const res = upsertSalesOutboundFromDelivery(row)
    if (!res.ok) {
      return { ok: false, message: res.message || '同步出库单失败', delivery: row }
    }
    row.deliveryStatus = '待出库'
    return { ok: true, delivery: row, outboundSynced: true }
  }
  if (touchingQty && row.applyOutbound && !hasLinkedSalesOutbound(row)) {
    tryCreateOutboundForDelivery(row)
  }
  return { ok: true, delivery: row }
}

export function deleteDeliveryOrder(id) {
  const idx = deliveryOrderState.orders.findIndex((o) => o.id === id)
  if (idx === -1) return false
  const row = deliveryOrderState.orders[idx]
  deleteLinkedSalesOutbound(row)
  deliveryOrderState.orders.splice(idx, 1)
  return true
}

export function canEditDeliveryOrder(row) {
  return row?.deliveryStatus === '待发货' || row?.deliveryStatus === '待出库'
}

export function canUploadReturnReceipt(row) {
  return row?.deliveryStatus === '已发货' || row?.deliveryStatus === '已收货'
}

export function canDeleteDeliveryOrder(row) {
  return row?.deliveryStatus === '待发货'
}

refreshOutboundQtyAll()
