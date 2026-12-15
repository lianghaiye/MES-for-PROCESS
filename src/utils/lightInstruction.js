import dayjs from 'dayjs'
import { materialInfoState } from '@/store/materialInfoStore'
import { productInfoState } from '@/store/productInfoStore'
import { findProcessItem, listProcessItems } from '@/store/materialBatchStore'
import { getInboundOrderById } from '@/store/inboundOrderStore'
import { normalizeInboundStatus } from '@/mock/inboundOptions'
import { listActiveFormulas } from '@/store/processFormulaStore'
import { isIssueAllowedBatch } from '@/utils/processBatchMath'

export const INSTRUCTION_MODE = {
  FORMULA: 'formula',
  LIGHT: 'light',
}

export const LIGHT_TYPE = {
  TOLL: 'toll',
  SELF: 'self',
}

export const LIGHT_TYPE_LABEL = {
  [LIGHT_TYPE.TOLL]: '代工',
  [LIGHT_TYPE.SELF]: '自制',
}

/** 计划数量只选一种口径，再填对应的量。 */
export const PLAN_QTY_BASIS = {
  FEED: 'feed',
  OUTPUT: 'output',
  BATCH: 'batch',
}

export const PLAN_QTY_BASIS_OPTIONS = [
  { value: PLAN_QTY_BASIS.FEED, label: '按投料', field: '计划投料量' },
  { value: PLAN_QTY_BASIS.OUTPUT, label: '按产出', field: '计划产出量' },
  { value: PLAN_QTY_BASIS.BATCH, label: '按批次', field: '批次数量' },
]

export function planQtyBasisOption(basis) {
  return PLAN_QTY_BASIS_OPTIONS.find((row) => row.value === basis) || null
}

/** 按所选口径取出计划数量。未选口径时数量为空。 */
export function lightPlanQty(order = {}) {
  const option = planQtyBasisOption(order.planQtyBasis)
  if (!option) return { basis: '', label: '', field: '', qty: null }
  const raw =
    order.planQtyBasis === PLAN_QTY_BASIS.FEED
      ? order.plannedFeedQty
      : order.planQtyBasis === PLAN_QTY_BASIS.OUTPUT
        ? order.plannedOutputQty
        : (order.batchQty ?? order.qty)
  const qty = Number(raw)
  return {
    basis: order.planQtyBasis,
    label: option.label,
    field: option.field,
    qty: qty > 0 ? qty : null,
  }
}

/** 只保留所选口径的数量，其余清空。 */
export function normalizePlanQty(payload = {}) {
  const basis = payload.planQtyBasis
  const option = planQtyBasisOption(basis)
  const raw =
    basis === PLAN_QTY_BASIS.FEED
      ? payload.plannedFeedQty
      : basis === PLAN_QTY_BASIS.OUTPUT
        ? payload.plannedOutputQty
        : payload.batchQty
  const qty = option && Number(raw) > 0 ? Number(raw) : null
  return {
    planQtyBasis: option ? basis : '',
    plannedFeedQty: basis === PLAN_QTY_BASIS.FEED ? qty : null,
    plannedOutputQty: basis === PLAN_QTY_BASIS.OUTPUT ? qty : null,
    batchQty: basis === PLAN_QTY_BASIS.BATCH ? qty : null,
    qty,
  }
}

export function isLightOrder(order) {
  return order?.instructionMode === INSTRUCTION_MODE.LIGHT
}

export function lightTypeLabel(orderOrType) {
  const type = typeof orderOrType === 'string' ? orderOrType : orderOrType?.lightType
  return LIGHT_TYPE_LABEL[type] || '—'
}

export function isCustomerSupplyItem(itemId) {
  return itemSupplyForm(itemId) === '客供'
}

export function itemSupplyForm(itemId) {
  const id = String(itemId || '').trim()
  if (!id) return ''
  const material = (materialInfoState.materials || []).find((row) => row.id === id)
  if (material?.supplyForm) return material.supplyForm
  const process = findProcessItem(id)
  if (process?.code) {
    const byCode = (materialInfoState.materials || []).find((row) => row.code === process.code)
    if (byCode?.supplyForm) return byCode.supplyForm
  }
  return ''
}

export function productHasActiveFormula(itemId) {
  const id = String(itemId || '').trim()
  if (!id) return false
  return listActiveFormulas().some((row) => row.itemId === id)
}

export function findCatalogItem(itemId) {
  const id = String(itemId || '').trim()
  if (!id) return null
  return (
    (productInfoState.products || []).find((row) => row.id === id) ||
    (materialInfoState.materials || []).find((row) => row.id === id) ||
    findProcessItem(id) ||
    null
  )
}

export function catalogItemUnit(itemId) {
  const row = findCatalogItem(itemId)
  return row?.inventoryUnit || row?.unit || findProcessItem(itemId)?.unit || 'kg'
}

export function catalogItemLabel(itemId) {
  const row = findCatalogItem(itemId)
  if (!row) return itemId || '—'
  const text = `${row.code || ''} ${row.name || ''}`.trim()
  return text || row.name || itemId
}

/** 销售订单行上的成品。优先行上的产品 id，否则按编码、名称对到产品或物料。 */
export function resolveSalesLineProductId(line) {
  const direct = String(line?.productId || line?.itemId || '').trim()
  if (direct && findCatalogItem(direct)) return direct
  const code = String(line?.productCode || '').trim()
  const name = String(line?.productName || '').trim()
  const pools = [
    ...(productInfoState.products || []),
    ...(materialInfoState.materials || []),
    ...listProcessItems(),
  ]
  const hit =
    pools.find((row) => code && row.code === code) ||
    pools.find((row) => name && row.name === name) ||
    null
  return hit?.id || ''
}

export function salesLineQty(line) {
  const qty = Number(line?.salesQty ?? line?.qty)
  return Number.isFinite(qty) ? qty : 0
}

function todayText() {
  return dayjs().format('YYYY-MM-DD')
}

export function isLightFeedableBatch(batch) {
  if (!batch || !(Number(batch.qty) > 0)) return false
  if (batch.expiryDate && String(batch.expiryDate) < todayText()) return false
  const status = String(batch.status || '')
  if (status === 'released' || status === 'concession' || status === '让步接收') return true
  if (batch.qcResult === '让步接收' && (!status || status === 'released')) return true
  return isIssueAllowedBatch(batch, todayText())
}

/**
 * 代工默认客供；传 allowPlantAux 才包含本厂料。
 * 自制不包含客供。批次写了客户名时，代工只留本单客户的客供。
 */
export function assertLightFeedBatch(order, batch, { allowPlantAux = false } = {}) {
  if (!batch) throw new Error('原料批次不存在')
  if (!isLightFeedableBatch(batch)) throw new Error('只能投合格或让步接收、且未过期的批次')
  const customerSupply = isCustomerSupplyItem(batch.itemId) || Boolean(batch.customerSupply)
  if (order?.lightType === LIGHT_TYPE.SELF) {
    if (customerSupply) throw new Error('自制指令不能投客供批次')
    return
  }
  if (customerSupply) {
    const batchCustomer = String(batch.customerName || '').trim()
    const orderCustomer = String(order?.customerName || '').trim()
    if (batchCustomer && orderCustomer && batchCustomer !== orderCustomer) {
      throw new Error('该客供批次不属于本单客户')
    }
    const batchOrderId = String(batch.salesOrderId || '').trim()
    const orderId = String(order?.salesOrderId || '').trim()
    if (batchOrderId && orderId && batchOrderId !== orderId) {
      throw new Error('该客供批次不属于本单销售订单')
    }
    return
  }
  if (!allowPlantAux) throw new Error('代工请选择客供批次；本厂辅料需单独选择')
}

export function lightFeedScope(order, batch) {
  const customerSupply = isCustomerSupplyItem(batch?.itemId) || Boolean(batch?.customerSupply)
  if (order?.lightType === LIGHT_TYPE.SELF) return customerSupply ? '' : 'plant'
  return customerSupply ? 'customer' : 'plant'
}

export function lightOutputInboundConfirmed(output) {
  const inboundId = String(output?.inboundOrderId || '').trim()
  if (!inboundId) return false
  const inbound = getInboundOrderById(inboundId)
  if (!inbound) return false
  return normalizeInboundStatus(inbound.status) === '已入库'
}

/** 轻量指令完成条件。产出须已过账且仓管已确认入库。 */
export function lightCompletionErrors(order) {
  if (!order) return ['指令不存在']
  const errors = []
  if (!(order.feeds || []).length) errors.push('实际投料尚未记账')
  const outputs = (order.outputs || []).filter(
    (row) => row.itemId === order.itemId && Number(row.qty) > 0,
  )
  if (!outputs.length) errors.push('产出尚未过账')
  else if (!outputs.some((row) => lightOutputInboundConfirmed(row))) {
    errors.push('产出尚未入库')
  }
  return errors
}
