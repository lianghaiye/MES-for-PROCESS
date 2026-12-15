import dayjs from 'dayjs'
import {
  batchInstructionState,
  cancelBatchOrder,
  deletePendingOrder,
  getBatchOrder,
  postFeed,
  postOutput,
  releaseOrder,
  completeOrder,
} from '@/store/batchInstructionStore'
import { getWorkCenterById } from '@/store/workCenterStore'
import { appendOperationLog, currentOperator } from '@/utils/operationLog'
import { round3 } from '@/utils/processBatchMath'
import {
  INSTRUCTION_MODE,
  LIGHT_TYPE,
  catalogItemUnit,
  findCatalogItem,
  isLightOrder,
  normalizePlanQty,
  planQtyBasisOption,
  resolveSalesLineProductId,
} from '@/utils/lightInstruction'

let seq = 1

function nextLightNo() {
  seq += 1
  let candidate = `QZ${dayjs().format('YYYYMMDD')}${String(seq).padStart(3, '0')}`
  while (batchInstructionState.orders.some((row) => row.batchNo === candidate)) {
    seq += 1
    candidate = `QZ${dayjs().format('YYYYMMDD')}${String(seq).padStart(3, '0')}`
  }
  return candidate
}

function assertLight(order) {
  if (!isLightOrder(order)) throw new Error('不是轻量指令')
  return order
}

export function listLightOrders() {
  return (batchInstructionState.orders || []).filter((row) => isLightOrder(row))
}

export function plannedQtyOfSalesLine(salesOrderLineId, exceptId = '') {
  const lineId = String(salesOrderLineId || '').trim()
  if (!lineId) return 0
  return round3(
    listLightOrders()
      .filter(
        (row) =>
          row.id !== exceptId &&
          row.status !== 'cancelled' &&
          row.lightType === LIGHT_TYPE.TOLL &&
          row.salesOrderLineId === lineId,
      )
      .reduce((sum, row) => {
        if (row.planQtyBasis !== 'output') return sum
        return sum + (Number(row.plannedOutputQty) || 0)
      }, 0),
  )
}

function validateHeader({
  lightType,
  itemId,
  planQtyBasis,
  plannedFeedQty,
  plannedOutputQty,
  batchQty,
  workCenterId,
  customerName,
  salesOrderId,
  salesOrderLineId,
}) {
  if (lightType !== LIGHT_TYPE.TOLL && lightType !== LIGHT_TYPE.SELF) {
    throw new Error('请选择类型')
  }
  if (!findCatalogItem(itemId)) throw new Error('请选择成品')
  const basis = planQtyBasisOption(planQtyBasis)
  if (!basis) throw new Error('请选择计划数量按投料、按产出或按批次')
  const plan = normalizePlanQty({ planQtyBasis, plannedFeedQty, plannedOutputQty, batchQty })
  if (!(Number(plan.qty) > 0)) throw new Error(`请填写${basis.field}`)
  if (!getWorkCenterById(workCenterId)) throw new Error('请选择工作中心')
  if (lightType === LIGHT_TYPE.TOLL) {
    if (!String(customerName || '').trim()) throw new Error('代工指令需要客户')
    if (!String(salesOrderId || '').trim() || !String(salesOrderLineId || '').trim()) {
      throw new Error('代工指令需要销售订单行')
    }
  }
}

export function createLightOrder(payload = {}) {
  const lightType = payload.lightType
  const itemId = String(payload.itemId || '').trim()
  const plan = normalizePlanQty(payload)
  const workCenterId = String(payload.workCenterId || '').trim()
  validateHeader({
    lightType,
    itemId,
    ...plan,
    workCenterId,
    customerName: payload.customerName,
    salesOrderId: payload.salesOrderId,
    salesOrderLineId: payload.salesOrderLineId,
  })
  const toll = lightType === LIGHT_TYPE.TOLL
  const manualNo = String(payload.batchNo || '').trim()
  if (manualNo && batchInstructionState.orders.some((row) => row.batchNo === manualNo)) {
    throw new Error(`指令号「${manualNo}」已存在`)
  }
  const now = dayjs().format('YYYY-MM-DD HH:mm')
  const order = {
    id: `qz-${Date.now()}`,
    batchNo: manualNo || nextLightNo(),
    instructionMode: INSTRUCTION_MODE.LIGHT,
    lightType,
    status: 'pending_release',
    itemId,
    planQtyBasis: plan.planQtyBasis,
    qty: round3(plan.qty),
    plannedFeedQty: plan.plannedFeedQty == null ? null : round3(plan.plannedFeedQty),
    plannedOutputQty: plan.plannedOutputQty == null ? null : round3(plan.plannedOutputQty),
    batchQty: plan.batchQty == null ? null : round3(plan.batchQty),
    unit: catalogItemUnit(itemId),
    qtyConfirmed: true,
    workCenterId,
    customerId: toll ? String(payload.customerId || '').trim() : '',
    customerName: toll ? String(payload.customerName || '').trim() : '',
    salesOrderId: toll ? String(payload.salesOrderId || '').trim() : '',
    salesOrderNo: toll ? String(payload.salesOrderNo || '').trim() : '',
    salesOrderLineId: toll ? String(payload.salesOrderLineId || '').trim() : '',
    remark: String(payload.remark || '').trim(),
    formulaId: '',
    formulaName: '',
    productionRouteId: '',
    routeSnapshot: [],
    confirmedSteps: [],
    theoreticalFeeds: [],
    expectedOutputs: [],
    feeds: [],
    outputs: [],
    theoreticalOutput: null,
    yieldGap: null,
    actualOutput: null,
    createdAt: now,
    createdBy: currentOperator(),
    operationLogs: [],
  }
  appendOperationLog(order, '创建', toll ? '代工' : '自制')
  batchInstructionState.orders.unshift(order)
  return order
}

export function createTollOrderFromSalesLine(order, line, extra = {}) {
  const itemId = resolveSalesLineProductId(line)
  if (!itemId) throw new Error('该订单行的产品未在产品信息中建档，不能生成代工指令')
  return createLightOrder({
    lightType: LIGHT_TYPE.TOLL,
    itemId,
    planQtyBasis: extra.planQtyBasis,
    plannedFeedQty: extra.plannedFeedQty,
    plannedOutputQty: extra.plannedOutputQty,
    batchQty: extra.batchQty,
    workCenterId: extra.workCenterId,
    remark: extra.remark,
    customerId: order?.customerId || '',
    customerName: order?.customerName || '',
    salesOrderId: order?.id || '',
    salesOrderNo: order?.orderNo || '',
    salesOrderLineId: line?.id || '',
  })
}

export function updateLightOrder(id, payload = {}) {
  const order = assertLight(getBatchOrder(id))
  if (order.status !== 'pending_release') throw new Error('只有待下发指令可以编辑')
  const nextNo = String(payload.batchNo ?? order.batchNo).trim()
  if (!nextNo) throw new Error('请填写指令号')
  if (batchInstructionState.orders.some((row) => row.id !== id && row.batchNo === nextNo)) {
    throw new Error('指令号已存在')
  }
  const plan = normalizePlanQty({
    planQtyBasis: payload.planQtyBasis ?? order.planQtyBasis,
    plannedFeedQty: payload.plannedFeedQty,
    plannedOutputQty: payload.plannedOutputQty,
    batchQty: payload.batchQty,
  })
  const workCenterId = String(
    payload.workCenterId === undefined ? order.workCenterId : payload.workCenterId,
  ).trim()
  validateHeader({
    lightType: order.lightType,
    itemId: order.itemId,
    ...plan,
    workCenterId,
    customerName: order.customerName,
    salesOrderId: order.salesOrderId,
    salesOrderLineId: order.salesOrderLineId,
  })
  order.batchNo = nextNo
  order.planQtyBasis = plan.planQtyBasis
  order.qty = round3(plan.qty)
  order.plannedFeedQty = plan.plannedFeedQty == null ? null : round3(plan.plannedFeedQty)
  order.plannedOutputQty = plan.plannedOutputQty == null ? null : round3(plan.plannedOutputQty)
  order.batchQty = plan.batchQty == null ? null : round3(plan.batchQty)
  order.workCenterId = workCenterId
  order.remark = String(payload.remark ?? order.remark ?? '').trim()
  appendOperationLog(order, '编辑')
  return order
}

export function issueLightOrder(id) {
  const order = assertLight(getBatchOrder(id))
  validateHeader({
    lightType: order.lightType,
    itemId: order.itemId,
    planQtyBasis: order.planQtyBasis,
    plannedFeedQty: order.plannedFeedQty,
    plannedOutputQty: order.plannedOutputQty,
    batchQty: order.batchQty,
    workCenterId: order.workCenterId,
    customerName: order.customerName,
    salesOrderId: order.salesOrderId,
    salesOrderLineId: order.salesOrderLineId,
  })
  return releaseOrder(id)
}

export function removeLightOrder(id) {
  assertLight(getBatchOrder(id))
  return deletePendingOrder(id)
}

export function voidLightOrder(id) {
  assertLight(getBatchOrder(id))
  return cancelBatchOrder(id)
}

export function feedLightOrder(id, payload) {
  assertLight(getBatchOrder(id))
  return postFeed(id, payload)
}

export function outputLightOrder(id, payload) {
  assertLight(getBatchOrder(id))
  return postOutput(id, payload)
}

export function finishLightOrder(id) {
  assertLight(getBatchOrder(id))
  return completeOrder(id)
}
