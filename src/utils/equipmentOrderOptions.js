/**
 * 备件申领「关联工单」：维修 + 保养统一选项
 * key 格式：repair:{id} / maintain:{id}
 */
import {
  equipmentState,
  getMaintainOrderById,
  getRepairOrderById,
  listMaintainOrders,
  listRepairOrders,
} from '@/store/equipmentStore'

export function makeEquipmentOrderKey(orderType, id) {
  return `${orderType}:${id}`
}

export function parseEquipmentOrderKey(key) {
  const raw = String(key || '')
  const idx = raw.indexOf(':')
  if (idx <= 0) return { orderType: '', id: '' }
  return { orderType: raw.slice(0, idx), id: raw.slice(idx + 1) }
}

function deviceTextFromMaintain(order) {
  const lines = order?.lines || []
  if (!lines.length) return ''
  const names = [...new Set(lines.map((l) => l.deviceName || l.deviceCode).filter(Boolean))]
  return names.slice(0, 2).join('、') + (names.length > 2 ? '…' : '')
}

export function buildEquipmentOrderOption(order, orderType) {
  if (!order?.id) return null
  const isRepair = orderType === 'repair'
  const orderNo = order.orderNo || ''
  const deviceText = isRepair
    ? `${order.deviceCode || ''} ${order.deviceName || ''}`.trim()
    : deviceTextFromMaintain(order)
  const orderTypeLabel = isRepair ? '维修' : '保养'
  const label = `${orderTypeLabel} ${orderNo}${deviceText ? ` · ${deviceText}` : ''}`.trim()
  return {
    key: makeEquipmentOrderKey(orderType, order.id),
    value: makeEquipmentOrderKey(orderType, order.id),
    orderType,
    orderTypeLabel,
    id: order.id,
    orderNo,
    status: order.status || '',
    deviceText: deviceText || '—',
    label,
  }
}

export function listEquipmentOrderOptions() {
  void equipmentState.repairOrders.length
  void equipmentState.maintainOrders.length
  const repairs = listRepairOrders().map((o) => buildEquipmentOrderOption(o, 'repair'))
  const maintains = listMaintainOrders().map((o) => buildEquipmentOrderOption(o, 'maintain'))
  return [...repairs, ...maintains].filter(Boolean)
}

export function getEquipmentOrderOptionByKey(key) {
  const { orderType, id } = parseEquipmentOrderKey(key)
  if (!orderType || !id) return null
  if (orderType === 'repair') {
    const order = getRepairOrderById(id)
    return order ? buildEquipmentOrderOption(order, 'repair') : null
  }
  if (orderType === 'maintain') {
    const order = getMaintainOrderById(id)
    return order ? buildEquipmentOrderOption(order, 'maintain') : null
  }
  return null
}

export function resolveRelatedOrdersFromKeys(keys = []) {
  return (keys || [])
    .map((key) => getEquipmentOrderOptionByKey(key))
    .filter(Boolean)
    .map((opt) => ({
      key: opt.key,
      orderType: opt.orderType,
      id: opt.id,
      orderNo: opt.orderNo,
      label: opt.label,
    }))
}
