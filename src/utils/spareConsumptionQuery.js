/**
 * 备件消耗情况：库存来自库存账；申领出库来自备件出库单；维修消耗只登记、不扣库存。
 */
import { equipmentState } from '@/store/equipmentStore'
import { equipmentSparePartState } from '@/store/equipmentSparePartStore'
import { outboundState } from '@/store/outboundStore'
import { stockState } from '@/store/stockStore'
import { SPARE_DEFAULT_WAREHOUSE } from '@/mock/spareRequisitionSeed'

function qtyOf(n) {
  const x = Number(n)
  return Number.isFinite(x) ? x : 0
}

function addQty(map, code, qty) {
  if (!code) return
  map.set(code, (map.get(code) || 0) + qtyOf(qty))
}

function outboundBuckets() {
  const confirmed = new Map()
  const pending = new Map()
  ;(outboundState.orders || []).forEach((order) => {
    const isSpare = order.outboundType === '备件出库' || order.spareReqNo || order.spareReqId
    if (!isSpare) return
    ;(order.lineItems || []).forEach((line) => {
      const code = String(line.itemCode || '').trim()
      const qty = qtyOf(line.shipQty)
      const lineStatus = line.lineStatus || ''
      if (lineStatus === '已拒绝' || order.status === '已拒绝') return
      if (lineStatus === '已出库' || (!lineStatus && order.status === '已出库')) {
        addQty(confirmed, code, qty)
        return
      }
      if (order.status === '已出库' && !lineStatus) {
        addQty(confirmed, code, qty)
        return
      }
      addQty(pending, code, qty)
    })
  })
  return { confirmed, pending }
}

function stockByCode() {
  const byWarehouse = new Map()
  const total = new Map()
  ;(stockState.records || []).forEach((row) => {
    const code = String(row.itemCode || '').trim()
    const wh = String(row.warehouse || '').trim()
    const qty = qtyOf(row.qty)
    if (!byWarehouse.has(code)) byWarehouse.set(code, new Map())
    const whMap = byWarehouse.get(code)
    whMap.set(wh, (whMap.get(wh) || 0) + qty)
    addQty(total, code, qty)
  })
  return { byWarehouse, total }
}

export function listSpareConsumptionSummary() {
  void equipmentSparePartState.parts.length
  void stockState.records.length
  void outboundState.orders.length
  void equipmentState.repairOrders.length
  const { confirmed, pending } = outboundBuckets()
  const stock = stockByCode()
  const repairQty = new Map()
  ;(equipmentState.repairOrders || []).forEach((order) => {
    ;(order.spareUsages || []).forEach((usage) => {
      const part = equipmentSparePartState.parts.find((p) => p.id === usage.sparePartId)
      const code = part?.code || ''
      addQty(repairQty, code, usage.qty)
    })
  })
  return equipmentSparePartState.parts
    .filter((part) => !part.archived)
    .map((part) => {
      const warehouse = part.defaultWarehouseName || SPARE_DEFAULT_WAREHOUSE
      const whMap = stock.byWarehouse.get(part.code)
      const onHand = whMap?.get(warehouse) || 0
      return {
        id: part.id,
        code: part.code,
        name: part.name,
        spec: part.spec || '',
        unit: part.unit || '',
        warehouse,
        onHand,
        spareTotal: stock.total.get(part.code) || 0,
        issuedQty: confirmed.get(part.code) || 0,
        pendingQty: pending.get(part.code) || 0,
        repairQty: repairQty.get(part.code) || 0,
      }
    })
    .sort((a, b) => String(a.code).localeCompare(String(b.code)))
}

export function listRepairSpareUsageLines() {
  void equipmentState.repairOrders.length
  void equipmentSparePartState.parts.length
  const rows = []
  ;(equipmentState.repairOrders || []).forEach((order) => {
    ;(order.spareUsages || []).forEach((usage, index) => {
      const part = equipmentSparePartState.parts.find((p) => p.id === usage.sparePartId)
      rows.push({
        id: `${order.id}-${usage.sparePartId || index}`,
        orderId: order.id,
        orderNo: order.orderNo || '',
        deviceCode: order.deviceCode || '',
        deviceName: order.deviceName || '',
        status: order.status || '',
        handler: order.handler || '',
        sparePartId: usage.sparePartId || part?.id || '',
        code: part?.code || '',
        name: usage.name || part?.name || '',
        spec: usage.spec || part?.spec || '',
        material: usage.material || part?.material || '',
        qty: usage.qty,
        unit: usage.unit || part?.unit || '',
        finishedAt: order.finishedAt || order.closedAt || '',
        source: order.source || '',
      })
    })
  })
  return rows.sort((a, b) => String(b.finishedAt).localeCompare(String(a.finishedAt)))
}

export function matchSpareConsumptionKeyword(row, keyword, fields) {
  const kw = String(keyword || '')
    .trim()
    .toLowerCase()
  if (!kw) return true
  const blob = fields
    .map((key) => row[key])
    .filter((v) => v != null && String(v).trim() !== '')
    .join(' ')
    .toLowerCase()
  return blob.includes(kw)
}
