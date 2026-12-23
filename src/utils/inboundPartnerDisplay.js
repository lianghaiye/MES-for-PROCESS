/**
 * 入库单往来方展示：采购入库看供应商，生产入库看关联工作中心。
 */
function batchInstructionApi() {
  return require('@/store/batchInstructionStore')
}

function workCenterApi() {
  return require('@/store/workCenterStore')
}

export const PRODUCTION_INBOUND_TYPES = new Set(['生产入库', '成品入库', '半成品入库'])

function dash(value) {
  return String(value || '').trim()
}

export function isProductionInbound(orderOrType) {
  const type =
    typeof orderOrType === 'string' ? orderOrType : String(orderOrType?.inboundType || '')
  const sourceType = typeof orderOrType === 'string' ? '' : String(orderOrType?.sourceType || '')
  return (
    PRODUCTION_INBOUND_TYPES.has(type) || sourceType === '批次指令' || sourceType === '合并入库'
  )
}

function findBatchOrder(idOrNo) {
  const key = dash(idOrNo)
  if (!key) return null
  const { getBatchOrder, batchInstructionState } = batchInstructionApi()
  return (
    getBatchOrder(key) || batchInstructionState.orders.find((row) => row.batchNo === key) || null
  )
}

/** 生产入库单关联的工作中心名称。优先来源车间，其次批次指令工作中心。 */
export function inboundWorkCenterName(order) {
  const { getWorkCenterById, getWorkCenterByName } = workCenterApi()
  const workshop = dash(order?.sourceWorkshop)
  if (workshop) {
    return getWorkCenterByName(workshop)?.name || workshop
  }
  const names = []
  const seen = new Set()
  const pushCenter = (centerId) => {
    const name = getWorkCenterById(centerId)?.name || ''
    if (!name || seen.has(name)) return
    seen.add(name)
    names.push(name)
  }
  ;(order?.workOrders || []).forEach((row) => {
    const hit = findBatchOrder(row.workOrderId) || findBatchOrder(row.workOrderNo)
    if (hit?.workCenterId) pushCenter(hit.workCenterId)
  })
  if (!names.length) {
    String(order?.sourceOrderNo || '')
      .split('、')
      .map((part) => part.trim())
      .filter(Boolean)
      .forEach((no) => {
        const hit = findBatchOrder(no)
        if (hit?.workCenterId) pushCenter(hit.workCenterId)
      })
  }
  return names.join('、')
}

/** 列表「工作中心/供应商」：采购入库显示供应商，生产入库显示工作中心。 */
export function inboundPartnerName(order) {
  if (!order) return ''
  const type = String(order.inboundType || '')
  const supplier = dash(order.supplier)
  if (type === '采购入库') return supplier
  if (isProductionInbound(order)) return inboundWorkCenterName(order)
  return supplier || inboundWorkCenterName(order)
}

/** 表单 / 详情字段名。 */
export function inboundPartyLabel(orderOrType) {
  const type =
    typeof orderOrType === 'string' ? orderOrType : String(orderOrType?.inboundType || '')
  if (type === '客供料入库') return '客户'
  if (isProductionInbound(orderOrType)) return '工作中心'
  return '供应商'
}
