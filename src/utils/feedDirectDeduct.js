/**
 * 线边新料投料来源仓：
 * - 储罐始终可选
 * - 关闭「仓库直扣」：仓库侧仅本工作中心（含上级工厂）绑定的线边仓，以及未挂仓库主数据的流程料仓
 * - 打开后：全部启用仓库可选
 */

import { isWarehouseDirectDeductEnabled } from '@/store/functionParamStore'
import { warehouseState } from '@/store/warehouseStore'
import { getWorkCenterById, getWorkCenterByName } from '@/store/workCenterStore'

const LINE_SIDE_CATEGORY = '线边仓'

function stockTanks() {
  try {
    const { listTanks } = require('@/store/materialBatchStore')
    return listTanks() || []
  } catch {
    return []
  }
}

export function isLineSideWarehouse(warehouse) {
  if (!warehouse || warehouse.enabled === false) return false
  return warehouse.categoryName === LINE_SIDE_CATEGORY || warehouse.categoryId === 'wcat-002'
}

/** 工作中心及其上级的 id / 名称 / 编码，用于匹配仓库「所属工作中心」 */
export function workCenterBindKeys(workCenterIdOrName) {
  const keys = new Set()
  const raw = String(workCenterIdOrName || '').trim()
  if (!raw) return keys
  keys.add(raw)
  let current = getWorkCenterById(raw) || getWorkCenterByName(raw)
  let guard = 0
  while (current && guard < 12) {
    guard += 1
    if (current.id) keys.add(String(current.id))
    if (current.name) keys.add(String(current.name))
    if (current.code) keys.add(String(current.code))
    current = current.parentId ? getWorkCenterById(current.parentId) : null
  }
  return keys
}

export function warehouseBoundToWorkCenter(warehouse, workCenterIdOrName) {
  const bound = String(warehouse?.workCenter || '').trim()
  if (!bound) return false
  return workCenterBindKeys(workCenterIdOrName).has(bound)
}

export function listEnabledWarehouses() {
  return (warehouseState.warehouses || []).filter((row) => row && row.enabled !== false)
}

export function findWarehouseForLocation(locationId, locationName = '') {
  const id = String(locationId || '').trim()
  const name = String(locationName || '').trim()
  const warehouses = warehouseState.warehouses || []
  return (
    warehouses.find((row) => id && row.id === id) ||
    warehouses.find((row) => name && row.name === name) ||
    warehouses.find((row) => id && row.name === id) ||
    warehouses.find((row) => id && row.code && row.code === id) ||
    null
  )
}

function findTank(locationId) {
  const id = String(locationId || '').trim()
  if (!id) return null
  return stockTanks().find((row) => row.id === id) || null
}

export function resolveOrderWorkCenterKey(order) {
  return (
    String(order?.workCenterId || '').trim() ||
    String(order?.workCenter || '').trim() ||
    String(order?.workshop || '').trim()
  )
}

/**
 * 线边新料是否允许从该位置扣。
 * 回流 / 上游产出不走本规则。
 */
export function isFreshFeedLocationAllowed(locationId, order, locationName = '') {
  const id = String(locationId || '').trim()
  const tank = findTank(id)
  if (tank?.kind === 'tank') return true

  const warehouse = findWarehouseForLocation(id, locationName || tank?.name || '')
  const direct = isWarehouseDirectDeductEnabled()

  if (direct) {
    if (warehouse) return warehouse.enabled !== false
    return Boolean(tank)
  }

  if (warehouse) {
    return (
      isLineSideWarehouse(warehouse) &&
      warehouseBoundToWorkCenter(warehouse, resolveOrderWorkCenterKey(order))
    )
  }

  // 未挂仓库主数据的流程料仓：视为现场线边位置，关闭直扣时仍可选
  return Boolean(tank && tank.kind !== 'tank')
}

export function isFreshFeedBatchAllowed(batch, order) {
  if (!batch) return false
  return isFreshFeedLocationAllowed(batch.locationId, order, batch.locationName || batch.warehouse)
}

/** 投料下拉应出现的仓库主数据（不含储罐） */
export function listFreshFeedWarehouses(order) {
  const workCenterKey = resolveOrderWorkCenterKey(order)
  if (isWarehouseDirectDeductEnabled()) return listEnabledWarehouses()
  return listEnabledWarehouses().filter(
    (row) => isLineSideWarehouse(row) && warehouseBoundToWorkCenter(row, workCenterKey),
  )
}
