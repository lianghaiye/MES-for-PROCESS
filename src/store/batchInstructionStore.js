import { reactive, watch } from 'vue'
import dayjs from 'dayjs'
import {
  calcTheoreticalFeed,
  planBatchCount,
  round3,
  theoreticalOutput,
  yieldGap,
} from '@/utils/processBatchMath'
import { BASIS_CALC_MODES, getBasisCalcMode } from '@/store/businessRuleStore'
import {
  applyQcAttrsToBatch,
  contentBasisLabel,
  parseQcTaskBatchWriteback,
} from '@/utils/qcBatchWriteback'
import {
  formulaState,
  getFormula,
  itemLabel,
  itemMasterCard,
  itemUnit,
  stepParamRows,
  OUTPUT_ROLE_LABEL,
  OUTPUT_DISPOSITION_LABEL,
  batchStatusForDisposition,
  createsOutputBatchDisposition,
  isPendingDecideDisposition,
  isStockOutputDisposition,
  locationKindForDisposition,
  normalizeOutputAssayScopes,
  normalizeOutputDisposition,
} from '@/store/processFormulaStore'
import { getProcessById } from '@/store/processConfigStore'
import { normalizeProcessGate, PROCESS_GATE_HARD } from '@/mock/processConfigSeed'
import { getProcessRouteById } from '@/store/processRouteStore'
import { deviceLabelById } from '@/store/equipmentStore'
import {
  getWorkCenterById,
  normalizeOwnerNames,
  resolveWorkCenterOwners,
} from '@/store/workCenterStore'
import { QC_TASK_RESULT } from '@/constants/qcTaskResult'
import { flattenGridToSteps } from '@/utils/processRouteGrid'
import {
  snapshotFormTemplateForProcess,
  resolveStepFormTemplate,
} from '@/utils/processFormTemplateSnapshot'
import {
  deriveProcessGateFromAssaySchemes,
  isAssaySchemeHardGate,
  resolveAssaySchemesForStep,
} from '@/utils/qcProcessConfig'
import {
  isProcessFormSystemField,
  resolveProcessFormSystemValue,
} from '@/utils/processFormSystemField'
import {
  filterTemplateFieldsBeyondFixed,
  stepConfirmFixedFieldDefs,
} from '@/utils/stepConfirmFixedFields'
import {
  addOutputBatch,
  consumeBatchQty,
  ensureDemoPendingDispositionBatches,
  ensureDemoPlanBranchBatches,
  getMaterialBatch,
  getMaterialBatchByNo,
  listProcessItems,
  listTanks,
  planFeedFifoAllocations,
  restoreBatchQty,
  voidOutputBatch,
} from '@/store/materialBatchStore'
import { addInboundOrder, getInboundOrderById, inboundOrderState } from '@/store/inboundOrderStore'
import { normalizeInboundStatus } from '@/mock/inboundOptions'
import { createInboundLine } from '@/mock/inboundOrders'
import { appendOperationLog, currentOperator } from '@/utils/operationLog'
import { getDeviceById, updateDevice } from '@/store/equipmentStore'
import { getProductionLineById } from '@/store/productionLineStore'
import { positionOptions } from '@/store/employeeGroupStore'
import { EQUIPMENT_OCCUPY_STATUS, EQUIPMENT_STATUS } from '@/mock/equipmentSeed'
import { generateCodeByBusiness, peekCodesByBusiness } from '@/store/codingRuleStore'
import { isSequentialBatchStepEnabled } from '@/store/functionParamStore'
import {
  allEnabledStepsConfirmed,
  annotateStepsWithRoutePathKind,
  applyStepEnabledOnOrder,
  enabledStepSequenceErrors,
} from '@/utils/batchStageEnable'
import {
  canSpawnBranchFromOutput,
  listDownstreamFormulaIds,
  normalizeDownstreamSpawn,
  spawnBlockedReason,
  withDownstreamSpawnFromPlan,
} from '@/utils/outputDownstreamSpawn'

const STORAGE_KEY = 'i-doms-batch-instruction-v1'

export const ORDER_STATUS_LABEL = {
  pending_release: '待下发',
  running: '执行中',
  done: '完成',
  cancelled: '已作废',
}

function hydrateFeedSteps(orders) {
  return (orders || []).map((order) => {
    const formula = getFormula(order.formulaId)
    const outputQcRecords = (order.outputQcRecords || []).filter((row) => {
      const scope = String(row?.bizScope || '成品检').trim() || '成品检'
      return scope === '成品检'
    })
    return {
      ...order,
      formActuals: Array.isArray(order.formActuals) ? order.formActuals : [],
      ebrEntries: Array.isArray(order.ebrEntries) ? order.ebrEntries : [],
      // 确认本步流水：重新确认会覆盖「当前」实绩，历史仍保留在此
      stepConfirmLogs: Array.isArray(order.stepConfirmLogs) ? order.stepConfirmLogs : [],
      stepQcMap: order.stepQcMap && typeof order.stepQcMap === 'object' ? order.stepQcMap : {},
      outputQcRecords,
      theoreticalFeeds: (order.theoreticalFeeds || []).map((line) => {
        if (Number(line.stepNo) > 0) return line
        const source = (formula?.lines || []).find((item) => item.itemId === line.itemId)
        const step = (formula?.steps || []).find((item) => item.stepNo === Number(source?.stepNo))
        if (!step) return { ...line, stepNo: null, stepName: line.stepName || '' }
        return { ...line, stepNo: step.stepNo, stepName: step.name || '' }
      }),
      expectedOutputs: (order.expectedOutputs || []).map((line) => {
        if (Number(line.stepNo) > 0) {
          return {
            ...line,
            stepName:
              line.stepName ||
              (formula?.steps || []).find((s) => Number(s.stepNo) === Number(line.stepNo))?.name ||
              '',
          }
        }
        const source = (formula?.outputs || []).find(
          (item) => item.itemId === line.itemId && item.role === line.role,
        )
        let stepNo = Number(source?.stepNo)
        if (!(stepNo > 0) && formula?.steps?.length) {
          stepNo = Number(formula.steps[formula.steps.length - 1].stepNo) || formula.steps.length
        }
        const step = (formula?.steps || []).find((item) => Number(item.stepNo) === stepNo)
        return {
          ...line,
          stepNo: stepNo > 0 ? stepNo : null,
          stepName: source?.stepName || step?.name || '',
        }
      }),
    }
  })
}

function normalizeBatchOwners(row) {
  if (!row || typeof row !== 'object') return row
  row.owners = normalizeOwnerNames(row.owners != null ? row.owners : row.ownerNames)
  delete row.ownerNames
  return row
}

function load() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return null
    return hydrateFeedSteps(parsed).map(normalizeBatchOwners)
  } catch {
    return null
  }
}

export const batchInstructionState = reactive({
  orders: load() || [],
})

watch(
  () => batchInstructionState.orders,
  () => localStorage.setItem(STORAGE_KEY, JSON.stringify(batchInstructionState.orders)),
  { deep: true },
)

/** 演示批次：对应已生效配方，下发后可在保温步发起中控取样、在灌装步发起产出化验。 */
const DEMO_BATCH_ORDERS = [
  {
    id: 'bo-demo-paint',
    batchNo: 'BO-DEMO-PAINT',
    formulaId: 'formula-paint',
    sourceLabel: '演示：醇酸面漆',
  },
  {
    id: 'bo-demo-alkyd',
    batchNo: 'BO-DEMO-ALKYD',
    formulaId: 'formula-alkyd',
    sourceLabel: '演示：醇酸树脂液',
  },
  {
    id: 'bo-demo-custom',
    batchNo: 'BO-DEMO-CUS',
    formulaId: 'formula-custom',
    sourceLabel: '演示：客户指定色漆',
  },
]

function buildDemoBatchOrder(demo) {
  const formula = getFormula(demo.formulaId)
  if (!formula || formula.status !== 'active') return null
  const order = {
    id: demo.id,
    batchNo: demo.batchNo,
    status: 'running',
    seq: 1,
    batchCount: 1,
    qty: formula.baseBatchQty,
    qtyConfirmed: true,
    unit: 'kg',
    formulaId: formula.id,
    formulaVersion: formula.version,
    formulaName: formula.name,
    itemId: formula.itemId,
    theoreticalOutput: theoreticalOutput(formula.baseBatchQty, formula.theoreticalYield),
    theoreticalFeeds: snapshotFeeds(formula),
    expectedOutputs: snapshotOutputs(formula),
    routeSnapshot: snapshotSteps(formula),
    equipmentRoute: snapshotEquipmentRoute(formula),
    feeds: [],
    paramActuals: [],
    formActuals: [],
    ebrEntries: [],
    stepQcMap: {},
    confirmedSteps: [],
    outputs: [],
    actualOutput: null,
    yieldGap: null,
    deviation: '',
    remark: '演示批次，可直接发起中控取样和产出化验',
    reworkOfBatchId: '',
    feedPlanId: '',
    productionLineId: '',
    workCenterId: '',
    executeBy: 'formula',
    sourceLabel: demo.sourceLabel,
    demandQty: formula.baseBatchQty,
    createdAt: '2026-11-18 09:30',
    createdBy: '系统管理员',
  }
  appendOperationLog(order, '生成批次指令', demo.sourceLabel, '系统管理员')
  appendOperationLog(order, '下发', '演示链路', '系统管理员')
  return order
}

function ensureDemoBatchOrders() {
  DEMO_BATCH_ORDERS.forEach((demo) => {
    if (
      batchInstructionState.orders.some((row) => row.id === demo.id || row.batchNo === demo.batchNo)
    ) {
      return
    }
    const order = buildDemoBatchOrder(demo)
    if (order) batchInstructionState.orders.push(order)
  })
}

/**
 * 待处置产出演示：一张批令挂齐待判定 / 硬门禁待判定 / 待合并入库(可合+不可合) / 待回用 / 待再提。
 * 刷新页面会按固定批次 id 拉回数量与状态，便于反复点合并入库与确认去向。
 */
function ensureDemoPendingDispositionOutputs() {
  const batches = ensureDemoPendingDispositionBatches()
  const byId = Object.fromEntries(batches.map((b) => [b.id, b]))
  let order = batchInstructionState.orders.find((row) => row.id === 'bo-demo-dispose')
  if (!order) {
    const formula = getFormula('formula-paint') || getFormula(DEMO_BATCH_ORDERS[0]?.formulaId)
    order = {
      id: 'bo-demo-dispose',
      batchNo: 'BO-DEMO-DISPOSE',
      status: 'running',
      seq: 1,
      batchCount: 1,
      qty: formula?.baseBatchQty || 1000,
      qtyConfirmed: true,
      unit: 'kg',
      formulaId: formula?.id || 'formula-paint',
      formulaVersion: formula?.version || 1,
      formulaName: formula?.name || '待处置演示',
      itemId: formula?.itemId || 'pi-paint',
      theoreticalOutput: formula
        ? theoreticalOutput(formula.baseBatchQty, formula.theoreticalYield)
        : 1000,
      theoreticalFeeds: formula ? snapshotFeeds(formula) : [],
      expectedOutputs: formula ? snapshotOutputs(formula) : [],
      routeSnapshot: formula ? snapshotSteps(formula) : [],
      equipmentRoute: formula ? snapshotEquipmentRoute(formula) : [],
      feeds: [],
      paramActuals: [],
      formActuals: [],
      ebrEntries: [],
      stepQcMap: {},
      confirmedSteps: [],
      outputs: [],
      actualOutput: null,
      yieldGap: null,
      deviation: '',
      remark: '演示：待处置产出全场景（待判定/硬门禁/待合并入库/回用/再提）',
      reworkOfBatchId: '',
      feedPlanId: '',
      productionLineId: '',
      workCenterId: '',
      executeBy: 'formula',
      sourceLabel: '演示：待处置产出',
      demandQty: formula?.baseBatchQty || 1000,
      createdAt: '2026-11-25 10:00',
      createdBy: '系统管理员',
      outputQcRecords: [],
    }
    appendOperationLog(order, '生成批次指令', '待处置演示', '系统管理员')
    appendOperationLog(order, '下发', '待处置演示链路', '系统管理员')
    batchInstructionState.orders.push(order)
  }

  const outputDefs = [
    {
      id: 'out-demo-decide-1',
      batchId: 'mb-demo-decide-1',
      role: 'by',
      disposition: 'pending_decide',
      assayHardGate: false,
      at: '2026-11-25 10:10',
    },
    {
      id: 'out-demo-decide-gate',
      batchId: 'mb-demo-decide-gate',
      role: 'co',
      disposition: 'pending_decide',
      assayHardGate: true,
      assayScopes: ['成品检'],
      at: '2026-11-25 10:15',
    },
    {
      id: 'out-demo-staging-a',
      batchId: 'mb-demo-staging-a',
      role: 'main',
      disposition: 'staging',
      assayHardGate: false,
      at: '2026-11-25 10:20',
    },
    {
      id: 'out-demo-staging-b',
      batchId: 'mb-demo-staging-b',
      role: 'main',
      disposition: 'staging',
      assayHardGate: false,
      at: '2026-11-25 10:25',
    },
    {
      id: 'out-demo-staging-c',
      batchId: 'mb-demo-staging-c',
      role: 'main',
      disposition: 'staging',
      assayHardGate: false,
      at: '2026-11-25 10:30',
    },
    {
      id: 'out-demo-reuse-1',
      batchId: 'mb-demo-reuse-1',
      role: 'recycle',
      disposition: 'reuse',
      assayHardGate: false,
      at: '2026-11-25 10:35',
    },
    {
      id: 'out-demo-reextract-1',
      batchId: 'mb-demo-reextract-1',
      role: 'by',
      disposition: 'reextract',
      assayHardGate: false,
      at: '2026-11-25 10:40',
    },
  ]

  const outputs = outputDefs.map((def) => {
    const batch = byId[def.batchId]
    return {
      id: def.id,
      role: def.role,
      itemId: batch.itemId,
      qty: batch.qty,
      disposition: def.disposition,
      batchId: batch.id,
      batchNo: batch.batchNo,
      locationId: batch.locationId,
      stepNo: null,
      assayScopes: def.assayScopes || [],
      assayHardGate: Boolean(def.assayHardGate),
      contentUsed: batch.content,
      contentPending: false,
      at: def.at,
    }
  })

  // 保留用户在本演示单上已写入的其它产出，演示行按 id 覆盖
  const keep = (order.outputs || []).filter((row) => !String(row.id || '').startsWith('out-demo-'))
  order.outputs = [...keep, ...outputs]
  order.remark = '演示：待处置产出全场景（待判定/硬门禁/待合并入库可合与不可合/回用/再提）'
}

ensureDemoBatchOrders()
ensureDemoPendingDispositionOutputs()
// 延后执行：等生产计划 store 就绪，并按计划号解析真实 planId（本地库可能同号不同 id）
queueMicrotask(() => {
  try {
    ensureDemoPlanBranchOrders()
  } catch (error) {
    console.warn('[MOCK] ensureDemoPlanBranchOrders failed', error)
  }
})

/**
 * 解析碳酸锂演示计划 id。
 * 打开计划详情时应传入当前计划真实 id（本地可能同号不同 id）。
 */
function resolveDemoLicarbonPlanId(preferredId = '') {
  const prefer = String(preferredId || '').trim()
  return prefer || 'fp-seed-licarbon-dec'
}

/** 本地可能改过配方主键，按 id 或编号兜底。 */
function resolveDemoFormula(id, formulaNo) {
  return getFormula(id) || formulaState.formulas.find((row) => row.formulaNo === formulaNo) || null
}

function findOrderByIdOrBatchNo(id, batchNo) {
  return (
    batchInstructionState.orders.find((row) => row.id === id) ||
    batchInstructionState.orders.find((row) => row.batchNo === batchNo) ||
    null
  )
}

/**
 * MOCK：碳酸锂月计划挂主令，并已开氟渣洗涤下游子令（计划详情可看主令+子令）。
 * 幂等：固定批令 id；feedPlanId 跟本地真实计划 id。
 * 配方缺失或非 active 时仍写入精简主/子令，保证计划详情可见。
 * @param {string} [preferredPlanId] 打开计划详情时可传入当前计划 id
 */
export function ensureDemoPlanBranchOrders(preferredPlanId = '') {
  const planId = resolveDemoLicarbonPlanId(preferredPlanId)
  const parentId = 'bo-demo-plan-lic'
  const childId = 'bo-demo-plan-fsw'
  const outputId = 'out-demo-plan-fslag'
  const parentBatchNo = 'BO-PLAN-LIC-001'
  const childBatchNo = 'BO-PLAN-FSW-001'

  const parentFormula = resolveDemoFormula('formula-licarbon', 'PF-LIC-001')
  const childFormula = resolveDemoFormula('formula-f-slag-wash', 'PF-FSW-001')

  let slagBatch = null
  try {
    ;[slagBatch] = ensureDemoPlanBranchBatches()
  } catch (error) {
    console.warn('[MOCK] ensureDemoPlanBranchBatches', error)
  }

  const parentQty = Number(parentFormula?.baseBatchQty) || 100000
  const childQty = round3(slagBatch?.qty || 2800)

  let parentScaled = {
    theoreticalOutput: parentQty * 0.064,
    theoreticalFeeds: [],
    expectedOutputs: [],
  }
  let parentRoute = []
  let parentEquip = []
  if (parentFormula) {
    try {
      parentScaled = scaleFeedSnapshots(parentFormula, parentQty)
      parentRoute = snapshotSteps(parentFormula)
      parentEquip = snapshotEquipmentRoute(parentFormula)
    } catch (error) {
      console.warn('[MOCK] parent formula snapshot', error)
    }
  }

  let mutated = false
  let parent = findOrderByIdOrBatchNo(parentId, parentBatchNo)
  if (!parent) {
    parent = {
      id: parentId,
      batchNo: parentBatchNo,
      status: 'running',
      seq: 1,
      batchCount: 1,
      qty: parentQty,
      qtyConfirmed: true,
      unit: 'kg',
      formulaId: parentFormula?.id || 'formula-licarbon',
      formulaVersion: parentFormula?.version || 'V1.0',
      formulaName: parentFormula?.name || '工业级碳酸锂（酸浸沉锂）',
      itemId: parentFormula?.itemId || 'pi-licarbon',
      theoreticalOutput: parentScaled.theoreticalOutput,
      theoreticalFeeds: parentScaled.theoreticalFeeds || [],
      expectedOutputs: parentScaled.expectedOutputs || [],
      routeSnapshot: parentRoute,
      equipmentRoute: parentEquip,
      feeds: [],
      paramActuals: [],
      formActuals: [],
      ebrEntries: [],
      stepQcMap: {},
      confirmedSteps: [],
      outputs: [],
      actualOutput: null,
      yieldGap: null,
      deviation: '',
      remark: 'MOCK：挂 PP20261201004，已登氟渣并开下游洗涤子令',
      reworkOfBatchId: '',
      reextractOfBatchId: '',
      feedPlanId: planId,
      productionLineId: '',
      workCenterId: 'wc-acid-1',
      executeBy: 'formula',
      sourceLabel: 'PP20261201004',
      demandQty: parentQty,
      createdAt: '2026-12-03 09:00',
      createdBy: '系统管理员',
      outputQcRecords: [],
    }
    appendOperationLog(parent, '生成批次指令', '生产计划 PP20261201004', '系统管理员')
    appendOperationLog(parent, '下发', 'MOCK 主令', '系统管理员')
    batchInstructionState.orders.unshift(parent)
    mutated = true
  } else {
    if (parent.id !== parentId) {
      parent.id = parentId
      mutated = true
    }
    if (parent.batchNo !== parentBatchNo) {
      parent.batchNo = parentBatchNo
      mutated = true
    }
    if (parent.feedPlanId !== planId) {
      parent.feedPlanId = planId
      mutated = true
    }
    if (!parent.workCenterId) {
      parent.workCenterId = 'wc-acid-1'
      mutated = true
    }
    if (!parent.sourceLabel) {
      parent.sourceLabel = 'PP20261201004'
      mutated = true
    }
    if (parent.status === 'cancelled' || !parent.status) {
      parent.status = 'running'
      mutated = true
    }
  }

  const spawnCfg = {
    downstreamSpawnEnabled: true,
    downstreamFormulaIds: [childFormula?.id || 'formula-f-slag-wash'],
    downstreamFormulaId: childFormula?.id || 'formula-f-slag-wash',
    downstreamSpawnMode: 'manual',
  }
  const outputRow = {
    id: outputId,
    batchId: slagBatch?.id || 'mb-demo-plan-fslag',
    batchNo: slagBatch?.batchNo || 'BO-PLAN-FSLAG-001',
    role: 'waste',
    itemId: 'pi-f-slag',
    qty: childQty,
    stepNo: 6,
    disposition: 'hold_feed',
    locationId: slagBatch?.locationId || 'wh-licarbon',
    assayHardGate: false,
    assayScopes: [],
    at: '2026-12-05 14:20',
    branchOrderId: childId,
    branchBatchNo: childBatchNo,
    ...spawnCfg,
  }
  const otherOutputs = (parent.outputs || []).filter((row) => row.id !== outputId)
  const hasOutput = (parent.outputs || []).some((row) => row.id === outputId)
  if (
    !hasOutput ||
    (parent.outputs || []).find((row) => row.id === outputId)?.branchOrderId !== childId
  ) {
    parent.outputs = [...otherOutputs, outputRow]
    mutated = true
  }

  let childScaled = {
    theoreticalOutput: childQty * 0.95,
    theoreticalFeeds: [],
    expectedOutputs: [],
  }
  let childRoute = []
  let childEquip = []
  if (childFormula) {
    try {
      childScaled = scaleFeedSnapshots(childFormula, childQty)
      childRoute = snapshotSteps(childFormula)
      childEquip = snapshotEquipmentRoute(childFormula)
    } catch (error) {
      console.warn('[MOCK] child formula snapshot', error)
    }
  }
  const preferredBatches = [
    {
      batchId: slagBatch?.id || 'mb-demo-plan-fslag',
      batchNo: slagBatch?.batchNo || 'BO-PLAN-FSLAG-001',
      qty: childQty,
    },
  ]
  const attachPreferred = (line) => {
    if (line.itemId !== 'pi-f-slag') return line
    return {
      ...line,
      preferredBatchId: preferredBatches[0].batchId,
      preferredBatchNo: preferredBatches[0].batchNo,
      preferredBatches: preferredBatches.map((b) => ({ ...b })),
    }
  }
  const theoreticalFeeds = (childScaled.theoreticalFeeds || []).map(attachPreferred)
  if (!theoreticalFeeds.some((line) => line.itemId === 'pi-f-slag')) {
    theoreticalFeeds.unshift({
      itemId: 'pi-f-slag',
      qty: childQty,
      feedSequence: 0,
      convertByContent: false,
      preferredBatchId: preferredBatches[0].batchId,
      preferredBatchNo: preferredBatches[0].batchNo,
      preferredBatches: preferredBatches.map((b) => ({ ...b })),
      stepNo: 1,
    })
  }

  let child = findOrderByIdOrBatchNo(childId, childBatchNo)
  if (!child) {
    child = {
      id: childId,
      batchNo: childBatchNo,
      status: 'pending_release',
      seq: 1,
      batchCount: 1,
      qty: childQty,
      qtyConfirmed: true,
      unit: 'kg',
      formulaId: childFormula?.id || 'formula-f-slag-wash',
      formulaVersion: childFormula?.version || 'V1.0',
      formulaName: childFormula?.name || '氟渣洗涤（支线MOCK）',
      itemId: childFormula?.itemId || 'pi-f-slag',
      theoreticalOutput: childScaled.theoreticalOutput,
      theoreticalFeeds,
      expectedOutputs: childScaled.expectedOutputs || [],
      routeSnapshot: childRoute,
      equipmentRoute: childEquip,
      feeds: [],
      paramActuals: [],
      formActuals: [],
      ebrEntries: [],
      stepQcMap: {},
      confirmedSteps: [],
      outputs: [],
      actualOutput: null,
      yieldGap: null,
      deviation: '',
      remark: 'MOCK：主令 BO-PLAN-LIC-001 开下游氟渣洗涤',
      reworkOfBatchId: '',
      reextractOfBatchId: '',
      parentOrderId: parentId,
      parentOutputId: outputId,
      parentOutputIds: [outputId],
      branchSourceBatchId: preferredBatches[0].batchId,
      branchSourceBatchIds: [preferredBatches[0].batchId],
      feedPlanId: planId,
      productionLineId: '',
      workCenterId: 'wc-acid-1',
      executeBy: 'formula',
      sourceLabel: '下游 ← BO-PLAN-LIC-001',
      demandQty: childQty,
      createdAt: '2026-12-05 15:00',
      createdBy: '系统管理员',
      outputQcRecords: [],
    }
    appendOperationLog(
      child,
      '生成批次指令',
      `下游合批来自 BO-PLAN-LIC-001 / ${preferredBatches[0].batchNo}（1 笔）`,
      '系统管理员',
    )
    batchInstructionState.orders.unshift(child)
    mutated = true
  } else {
    if (child.id !== childId) {
      child.id = childId
      mutated = true
    }
    if (child.batchNo !== childBatchNo) {
      child.batchNo = childBatchNo
      mutated = true
    }
    if (child.parentOrderId !== parentId) {
      child.parentOrderId = parentId
      mutated = true
    }
    if (child.feedPlanId !== planId) {
      child.feedPlanId = planId
      mutated = true
    }
    if (child.sourceLabel !== '下游 ← BO-PLAN-LIC-001') {
      child.sourceLabel = '下游 ← BO-PLAN-LIC-001'
      mutated = true
    }
    child.theoreticalFeeds = theoreticalFeeds
    child.parentOutputIds = [outputId]
    child.branchSourceBatchIds = [preferredBatches[0].batchId]
    if (child.status === 'cancelled') {
      child.status = 'pending_release'
      mutated = true
    }
  }

  // 仅在确有变更时换新数组，避免 computed 内兜底时死循环
  if (mutated) {
    batchInstructionState.orders = [...batchInstructionState.orders]
  }
  return { planId, parentId, childId, mutated }
}

let seq = 1

/** 系统默认批次号：BO + 日期 + 流水。 */
function nextSystemBatchNo() {
  seq += 1
  return `BO${dayjs().format('YYYYMMDD')}${String(seq).padStart(3, '0')}`
}

/**
 * 批次号：优先用户自定义；否则走「生产管理-批次指令」编码规则；再没有规则则用系统默认。
 */
export function nextBatchNo(custom) {
  const manual = String(custom || '').trim()
  if (manual) {
    assertBatchNoAvailable(manual)
    return manual
  }
  for (let i = 0; i < 20; i += 1) {
    const coded = generateCodeByBusiness('batch_instruction')
    if (!coded) break
    if (!batchInstructionState.orders.some((row) => row.batchNo === coded)) return coded
  }
  let candidate = nextSystemBatchNo()
  while (batchInstructionState.orders.some((row) => row.batchNo === candidate)) {
    candidate = nextSystemBatchNo()
  }
  return candidate
}

/**
 * 预览后续 N 个批次号（按编码规则；无规则则按系统 BO+日期+流水），不占用正式流水。
 * @param {number} count
 * @param {{ exclude?: string[] }} [options]
 */
export function previewNextBatchNos(count, options = {}) {
  const n = Math.max(0, Math.min(200, Number(count) || 0))
  if (!n) return []
  const taken = new Set([
    ...(batchInstructionState.orders || []).map((row) => row.batchNo),
    ...(options.exclude || []).map((v) => String(v || '').trim()).filter(Boolean),
  ])
  const result = []
  const peeked = peekCodesByBusiness('batch_instruction', n + 40)
  for (const code of peeked) {
    if (result.length >= n) break
    if (!code || taken.has(code)) continue
    result.push(code)
    taken.add(code)
  }
  let localSeq = seq
  while (result.length < n) {
    localSeq += 1
    const candidate = `BO${dayjs().format('YYYYMMDD')}${String(localSeq).padStart(3, '0')}`
    if (taken.has(candidate)) continue
    result.push(candidate)
    taken.add(candidate)
  }
  return result
}

function assertBatchNoAvailable(batchNo) {
  if (batchInstructionState.orders.some((row) => row.batchNo === batchNo)) {
    throw new Error(`批次号「${batchNo}」已存在`)
  }
}

function snapshotFeeds(formula) {
  const steps = formula.steps || []
  return (formula.lines || []).map((line) => {
    const calc = calcTheoreticalFeed({ ...line, content: line.content }, formula.baseBatchQty)
    const step = steps.find((item) => item.stepNo === Number(line.stepNo))
    const rawContent = Number(line.content)
    // 假定值随理论量快照。含量、水分存 0~1；浓度存原值，供投料弹窗反算建议实投。
    const assumedContent =
      line.convertByContent && Number.isFinite(rawContent) && rawContent > 0
        ? getBasisCalcMode() === BASIS_CALC_MODES.CONCENTRATION
          ? rawContent
          : Math.abs(rawContent) <= 1
            ? rawContent
            : rawContent / 100
        : null
    return {
      itemId: line.itemId,
      qty: line.theoreticalQty ?? (calc.ok ? calc.qty : 0),
      feedSequence: line.feedSequence,
      stepNo: step ? step.stepNo : null,
      stepName: step?.name || '',
      convertByContent: line.convertByContent,
      assumedContent,
      tolerance: line.tolerance ?? null,
      isKeyMaterial: Boolean(line.isKeyMaterial),
      isAuxiliary: Boolean(line.isAuxiliary),
    }
  })
}

function snapshotOutputs(formula) {
  const steps = formula.steps || []
  return (formula.outputs || []).map((o) => {
    const stepNo = Number(o.stepNo) > 0 ? Number(o.stepNo) : null
    const step = steps.find((item) => Number(item.stepNo) === stepNo)
    const spawn = normalizeDownstreamSpawn(o)
    const assayScopes = normalizeOutputAssayScopes(o.assayScopes)
    const finished = (step?.assaySchemes || []).filter((s) => s?.bizScope === '成品检')
    const schemeHard = finished.some(
      (s) => Boolean(s?.hardGate) || String(s?.gateMode || '').includes('hard'),
    )
    // 行上显式 assayHardGate；否则有成品检方案时看方案门禁；仅有 scopes 默认硬门禁
    let assayHardGate = false
    if (assayScopes.length) {
      if (o.assayHardGate === false) assayHardGate = false
      else if (o.assayHardGate === true || schemeHard || !finished.length) assayHardGate = true
    }
    return {
      role: o.role,
      itemId: o.itemId,
      qty: o.expectedQty,
      stepNo,
      stepName: o.stepName || step?.name || '',
      assayScopes,
      assayHardGate,
      ...spawn,
    }
  })
}

/**
 * 配方阶段 → 批令快照；挂路线时打 pathKind，供支线「本次启用」。
 * @param {object[]|object} stepsOrFormula 阶段数组，或带 steps/routeId 的配方
 */
function snapshotSteps(stepsOrFormula) {
  const isFormula =
    stepsOrFormula && !Array.isArray(stepsOrFormula) && Array.isArray(stepsOrFormula.steps)
  const rawSteps = isFormula ? stepsOrFormula.steps : stepsOrFormula
  const routeId = isFormula ? String(stepsOrFormula.routeId || '').trim() : ''
  const route = routeId ? getProcessRouteById(routeId) : null
  const base = (rawSteps || []).map((step) => {
    const proc = step.processId ? getProcessById(step.processId) : null
    // 配方阶段若已改过化验/门禁，用配方快照；否则回落到工序默认
    const assaySchemes = resolveAssaySchemesForStep(step, proc)
    const equipmentIds = Array.isArray(step.equipmentIds)
      ? step.equipmentIds.map((id) => String(id || '').trim()).filter(Boolean)
      : []
    const equipmentId = String(step.equipmentId || equipmentIds[0] || '').trim()
    // 不再把配方并行组带进快照
    const stepRest = JSON.parse(JSON.stringify(step))
    delete stepRest.parallelGroupId
    delete stepRest.joinMode
    return {
      ...stepRest,
      processCode: step.processCode || proc?.code || '',
      processName: step.name || proc?.name || '',
      gateMode: normalizeProcessGate(
        step.gateMode || deriveProcessGateFromAssaySchemes(assaySchemes) || proc?.gateMode,
      ),
      transferCondition: step.transferCondition || proc?.transferCondition || '',
      equipmentIds,
      equipmentId,
      equipmentName: deviceLabelById(equipmentId) || '',
      formTemplate: snapshotFormTemplateForProcess(step.processId),
      assaySchemes,
    }
  })
  return annotateStepsWithRoutePathKind(base, route)
}

function ensureStepQcBucket(order, stepNo) {
  if (!order.stepQcMap || typeof order.stepQcMap !== 'object') order.stepQcMap = {}
  const key = String(stepNo)
  const prev = order.stepQcMap[key]
  if (!prev || typeof prev !== 'object') {
    order.stepQcMap[key] = { records: [] }
    return order.stepQcMap[key]
  }
  if (!Array.isArray(prev.records)) {
    const legacy = prev.taskId
      ? [
          {
            schemeId: prev.schemeId || '',
            schemeName: prev.schemeName || '',
            bizScope: prev.bizScope || '生产过程检',
            templateCode: prev.templateCode || '',
            taskId: prev.taskId,
            qcNo: prev.qcNo || '',
            qcStatus: prev.qcStatus || '',
            qcResult: prev.qcResult || '',
            inspectedAt: prev.inspectedAt || '',
            updatedAt: prev.updatedAt || '',
          },
        ]
      : []
    order.stepQcMap[key] = { ...prev, records: legacy }
  }
  return order.stepQcMap[key]
}

export function getStepQcLink(order, stepNo) {
  if (!order?.stepQcMap) return null
  const bucket = order.stepQcMap[String(stepNo)] || order.stepQcMap[stepNo]
  if (!bucket) return null
  return bucket
}

export function getStepQcRecords(order, stepNo) {
  const bucket = getStepQcLink(order, stepNo)
  if (!bucket) return []
  if (Array.isArray(bucket.records)) return bucket.records
  if (bucket.taskId) {
    return [
      {
        schemeId: bucket.schemeId || '',
        schemeName: bucket.schemeName || '',
        bizScope: bucket.bizScope || '生产过程检',
        taskId: bucket.taskId,
        qcNo: bucket.qcNo || '',
        qcStatus: bucket.qcStatus || '',
        qcResult: bucket.qcResult || '',
      },
    ]
  }
  return []
}

/** 批次步骤挂上化验单（可同一步多方案、同方案多次） */
export function attachStepQc(orderId, stepNo, task, scheme = {}) {
  const order = getBatchOrder(orderId)
  if (!order) throw new Error('批次指令不存在')
  const bucket = ensureStepQcBucket(order, stepNo)
  const record = {
    schemeId: scheme.id || scheme.schemeId || task?.assaySchemeId || '',
    schemeName: scheme.name || scheme.schemeName || task?.assaySchemeName || '',
    assayType: scheme.assayType || task?.assayType || '',
    bizScope: scheme.bizScope || task?.bizScope || '生产过程检',
    templateCode: scheme.templateCode || task?.templateCode || '',
    hardGate: Boolean(scheme.hardGate),
    taskId: task?.id || '',
    qcNo: task?.qcNo || '',
    qcStatus: task?.qcStatus || '待质检',
    qcResult: task?.qcResult || '',
    inspectedAt: task?.inspectedAt || '',
    processName: task?.processName || '',
    sampleLocation: task?.sampleLocation || '',
    createdAt: task?.createdAt || dayjs().format('YYYY-MM-DD HH:mm:ss'),
    updatedAt: dayjs().format('YYYY-MM-DD HH:mm:ss'),
  }
  bucket.records.push(record)
  bucket.taskId = record.taskId
  bucket.qcNo = record.qcNo
  bucket.qcStatus = record.qcStatus
  bucket.qcResult = record.qcResult
  bucket.inspectedAt = record.inspectedAt
  bucket.processName = record.processName
  bucket.schemeId = record.schemeId
  bucket.schemeName = record.schemeName
  bucket.bizScope = record.bizScope
  bucket.updatedAt = record.updatedAt
  appendOperationLog(order, '发起化验', record.schemeName || record.qcNo || '')
  return bucket
}

/** 主产品、副产品的产出化验单挂在批次上，按角色、物料和阶段区分（仅成品检/产出化验）。 */
export function attachOutputInboundQc(orderId, record = {}) {
  const order = getBatchOrder(orderId)
  if (!order) throw new Error('批次指令不存在')
  if (!Array.isArray(order.outputQcRecords)) order.outputQcRecords = []
  const bizScope = String(record.bizScope || '成品检').trim() || '成品检'
  if (bizScope !== '成品检') {
    throw new Error('产出关联化验仅支持产出化验（成品检），过程检请在工序化验清单发起')
  }
  // 清洗历史误写入的过程检记录
  order.outputQcRecords = order.outputQcRecords.filter((row) => {
    const scope = String(row?.bizScope || '成品检').trim() || '成品检'
    return scope === '成品检'
  })
  const row = {
    role: record.role || '',
    itemId: record.itemId || '',
    stepNo: Number(record.stepNo) || null,
    bizScope: '成品检',
    assayType: record.assayType || 'finished',
    schemeName: record.schemeName || record.templateName || '',
    templateName: record.templateName || '',
    templateCode: record.templateCode || '',
    hardGate: record.hardGate !== false,
    taskId: record.taskId || '',
    qcNo: record.qcNo || '',
    qcStatus: record.qcStatus || '待质检',
    updatedAt: dayjs().format('YYYY-MM-DD HH:mm:ss'),
  }
  order.outputQcRecords.push(row)
  appendOperationLog(order, '发起入库化验', row.qcNo || '')
  return row
}

/**
 * 产出化验（成品检）完成后：更新 outputQcRecords，并尝试回填产出批含量。
 * 检单 sourceType = batch_output。
 */
export function syncBatchOutputQcFromTask(task) {
  if (!task || task.sourceType !== 'batch_output' || !task.sourceDocId) return false
  const order = getBatchOrder(task.sourceDocId)
  if (!order) return false
  const stepNo = Number(task.processIndex)
  ;(order.outputQcRecords || []).forEach((row) => {
    if (String(row.taskId || '') !== String(task.id || '')) return
    row.qcStatus = task.qcStatus || row.qcStatus
    row.qcResult = task.qcResult || row.qcResult || ''
    row.updatedAt = dayjs().format('YYYY-MM-DD HH:mm:ss')
  })
  appendOperationLog(
    order,
    '检验回写',
    `产出化验 ${task.qcNo || ''} ${task.qcResult || task.qcStatus || ''}`.trim(),
    task.inspector || undefined,
  )
  // 化验完成且能解析出含量时，回写产出行 + 原料批次 content
  if (String(task.qcStatus || '') === '已完成') {
    const frac = extractContentFractionFromQcTask(task)
    if (frac != null) {
      const code = String(task.itemCode || '').trim()
      const byCode = code
        ? listProcessItems().find((item) => String(item.code || '') === code)
        : null
      const matchedQc = (order.outputQcRecords || []).find(
        (row) => String(row.taskId || '') === String(task.id || ''),
      )
      backfillOutputContentFromAssay(order.id, {
        stepNo: stepNo > 0 ? stepNo : matchedQc?.stepNo,
        itemId: byCode?.id || matchedQc?.itemId || '',
        role: matchedQc?.role || '',
        content: frac,
        overwrite: true,
      })
    }
    applyOutputQcAttrs(order, task, {
      stepNo: stepNo > 0 ? stepNo : undefined,
    })
  }
  return true
}

/** 质检提交后回写到批次步骤，并记一条 EBR；产出检走 syncBatchOutputQcFromTask */
export function syncBatchStepQcFromTask(task) {
  if (!task || !task.sourceDocId) return false
  if (task.sourceType === 'batch_output') return syncBatchOutputQcFromTask(task)
  if (task.sourceType !== 'batch_instruction') return false
  const order = getBatchOrder(task.sourceDocId)
  if (!order) return false
  const stepNo = Number(task.processIndex)
  if (!(stepNo > 0)) return false
  const bucket = ensureStepQcBucket(order, stepNo)
  const idx = bucket.records.findIndex((row) => row.taskId === task.id)
  const patch = {
    taskId: task.id,
    qcNo: task.qcNo || '',
    qcStatus: task.qcStatus || '',
    qcResult: task.qcResult || '',
    inspector: task.inspector || '',
    inspectedAt: task.inspectedAt || '',
    processName: task.processName || '',
    schemeId: task.assaySchemeId || (idx >= 0 ? bucket.records[idx].schemeId : ''),
    schemeName: task.assaySchemeName || (idx >= 0 ? bucket.records[idx].schemeName : ''),
    bizScope: task.bizScope || (idx >= 0 ? bucket.records[idx].bizScope : '生产过程检'),
    templateCode: task.templateCode || (idx >= 0 ? bucket.records[idx].templateCode : ''),
    updatedAt: dayjs().format('YYYY-MM-DD HH:mm:ss'),
  }
  if (idx >= 0) bucket.records[idx] = { ...bucket.records[idx], ...patch }
  else bucket.records.push(patch)
  bucket.taskId = patch.taskId
  bucket.qcNo = patch.qcNo
  bucket.qcStatus = patch.qcStatus
  bucket.qcResult = patch.qcResult
  bucket.inspectedAt = patch.inspectedAt
  bucket.processName = patch.processName
  bucket.schemeId = patch.schemeId
  bucket.schemeName = patch.schemeName
  bucket.bizScope = patch.bizScope
  bucket.updatedAt = patch.updatedAt

  const stepName =
    (order.routeSnapshot || []).find((s) => Number(s.stepNo) === stepNo)?.name ||
    task.processName ||
    ''
  const label = patch.schemeName || task.bizScope || '化验'
  order.ebrEntries = (order.ebrEntries || []).filter(
    (row) => !(Number(row.stepNo) === stepNo && row.source === 'qc' && row.taskId === task.id),
  )
  order.ebrEntries.push({
    stepNo,
    stepName,
    source: 'qc',
    taskId: task.id,
    templateId: task.templateId || '',
    templateName: task.templateName || '',
    equipmentText: '',
    params: [],
    fields: [
      { code: 'QC_SCHEME', name: '化验方案', value: label, valueSource: 'system' },
      { code: 'QC_NO', name: '检单号', value: task.qcNo || '—', valueSource: 'system' },
      {
        code: 'QC_RESULT',
        name: '化验结果',
        value: task.qcResult || task.qcStatus || '—',
        valueSource: 'system',
      },
    ],
    operator: task.inspector || '',
    at: task.inspectedAt || dayjs().format('YYYY-MM-DD HH:mm:ss'),
  })
  appendOperationLog(
    order,
    '检验回写',
    `${label} ${task.qcResult || task.qcStatus || ''}`.trim(),
    task.inspector || undefined,
  )
  // 只有投料前核对回写批次。中控取样、转序放行不写批次。
  if (
    String(task.bizScope || '') === '生产过程检' &&
    task.assayType === 'feed_check' &&
    task.qcStatus === '已完成'
  ) {
    const frac = extractContentFractionFromQcTask(task)
    if (frac != null) {
      const code = String(task.itemCode || '').trim()
      const byCode = code
        ? listProcessItems().find((item) => String(item.code || '') === code)
        : null
      const itemId =
        byCode?.id ||
        (order.feeds || []).find((feed) => Number(feed.stepNo) === stepNo && feed.contentPending)
          ?.itemId ||
        ''
      backfillFeedContentFromAssay(order.id, { stepNo, itemId, content: frac, overwrite: true })
      const feed = (order.feeds || []).find(
        (row) => Number(row.stepNo) === stepNo && (!itemId || row.itemId === itemId),
      )
      const batch = feed?.materialBatchId ? getMaterialBatch(feed.materialBatchId) : null
      if (batch && !(Number(batch.content) > 0)) batch.content = frac
    }
    applyFeedQcAttrs(order, task, stepNo)
  }
  return true
}

function resolveStepGateMode(step) {
  if (step?.gateMode) return normalizeProcessGate(step.gateMode)
  const proc = step?.processId ? getProcessById(step.processId) : null
  return normalizeProcessGate(proc?.gateMode)
}

function latestRecordForScheme(records, scheme) {
  const list = (records || []).filter(
    (row) =>
      (scheme.id && row.schemeId === scheme.id) ||
      (!scheme.id &&
        row.bizScope === scheme.bizScope &&
        String(row.templateCode || '') === String(scheme.templateCode || '')),
  )
  return list.length ? list[list.length - 1] : null
}

function assertHardGateAllowsConfirm(order, step) {
  const gate = resolveStepGateMode(step)
  if (gate !== PROCESS_GATE_HARD) return
  const proc = step?.processId ? getProcessById(step.processId) : null
  // 确认本步只卡「过程检」硬门禁；成品检/产出化验挂在「产出」过账，不在此拦截
  const schemes = resolveAssaySchemesForStep(step, proc).filter(
    (s) => (s.bizScope || '生产过程检') === '生产过程检',
  )
  const hardSchemes = schemes.filter((s) => isAssaySchemeHardGate(s))
  if (!hardSchemes.length && !schemes.length) return
  const records = getStepQcRecords(order, step.stepNo)
  const getTask = (id) => {
    try {
      return require('@/store/qcTaskStore').getQcTaskById(id)
    } catch {
      return null
    }
  }

  const targets = hardSchemes.length
    ? hardSchemes
    : schemes.length
      ? schemes
      : [{ id: '', name: '化验', bizScope: '生产过程检', templateCode: '' }]

  targets.forEach((scheme) => {
    const link =
      latestRecordForScheme(records, scheme) ||
      (hardSchemes.length ? null : records[records.length - 1])
    if (!link?.taskId) {
      throw new Error(
        `${step.name || '本步'} 为硬门禁，请先完成化验「${scheme.name || scheme.bizScope}」`,
      )
    }
    const task = getTask(link.taskId)
    const status = task?.qcStatus || link.qcStatus
    const result = task?.qcResult || link.qcResult
    if (status !== '已完成' || result !== QC_TASK_RESULT.PASS) {
      throw new Error(
        `${step.name || '本步'} 硬门禁「${scheme.name || scheme.bizScope}」未通过（当前：${
          result || status || '未完成'
        }）`,
      )
    }
  })
}

function snapshotEquipmentRoute(formula) {
  const route = formula?.routeId ? getProcessRouteById(formula.routeId) : null
  if (!route) return { routeId: '', routeCode: '', routeName: '', units: [] }
  const flat = flattenGridToSteps(route.grid || [], route.stepPolicies)
  return {
    routeId: route.id,
    routeCode: route.code || '',
    routeName: route.name || '',
    routeMode: route.routeMode || '',
    units: (route.units || []).map((unit) => ({
      equipmentId: unit.equipmentId,
      equipmentName: deviceLabelById(unit.equipmentId) || '',
    })),
    steps: flat.map((step) => ({
      stepNo: step.stepNo,
      rowNo: step.rowNo,
      name: step.name || '',
      equipmentId: step.equipmentId || '',
      equipmentName: deviceLabelById(step.equipmentId) || '',
      returnText: step.returnText || '',
    })),
  }
}

export function listBatchOrders() {
  return batchInstructionState.orders
}

/** 旧快照补 pathKind / enabledOnOrder，便于支线开关 */
function ensureSnapshotPathKind(order) {
  if (!order?.routeSnapshot?.length) return order
  const needs = order.routeSnapshot.some((s) => !s.pathKind)
  if (!needs) {
    order.routeSnapshot.forEach((s) => {
      if (s.enabledOnOrder === undefined) s.enabledOnOrder = true
    })
    return order
  }
  const formula = order.formulaId ? getFormula(order.formulaId) : null
  const route = formula?.routeId ? getProcessRouteById(formula.routeId) : null
  order.routeSnapshot = annotateStepsWithRoutePathKind(order.routeSnapshot, route)
  return order
}

export function getBatchOrder(id) {
  const order = batchInstructionState.orders.find((o) => o.id === id) || null
  return order ? ensureSnapshotPathKind(order) : null
}

export function createOrdersFromDemand({
  formulaId,
  demandQty,
  sourceLabel,
  batchNos,
  productionLineId,
  workCenterId,
  remark,
} = {}) {
  const formula = getFormula(formulaId)
  if (!formula || formula.status !== 'active') throw new Error('请选择一张生效配方')
  const count = planBatchCount(demandQty, formula.baseBatchQty)
  if (!count) throw new Error('需求量和基准批量都必须大于 0')
  const lineId = productionLineId || ''
  const centerId = String(workCenterId || '').trim()
  const remarkText = String(remark || '').trim()
  const created = []
  for (let i = 1; i <= count; i += 1) {
    const batchNo = nextBatchNo(Array.isArray(batchNos) ? batchNos[i - 1] : '')
    const order = {
      id: `bo-${Date.now()}-${i}`,
      batchNo,
      status: 'pending_release',
      seq: i,
      batchCount: count,
      qty: formula.baseBatchQty,
      qtyConfirmed: true,
      unit: 'kg',
      formulaId: formula.id,
      formulaVersion: formula.version,
      formulaName: formula.name,
      itemId: formula.itemId,
      theoreticalOutput: theoreticalOutput(formula.baseBatchQty, formula.theoreticalYield),
      theoreticalFeeds: snapshotFeeds(formula),
      expectedOutputs: snapshotOutputs(formula),
      routeSnapshot: snapshotSteps(formula),
      equipmentRoute: snapshotEquipmentRoute(formula),
      feeds: [],
      paramActuals: [],
      formActuals: [],
      ebrEntries: [],
      stepQcMap: {},
      confirmedSteps: [],
      outputs: [],
      actualOutput: null,
      yieldGap: null,
      deviation: '',
      remark: remarkText,
      reworkOfBatchId: '',
      feedPlanId: '',
      productionLineId: lineId,
      workCenterId: centerId,
      executeBy: lineId ? 'line' : 'formula',
      sourceLabel: sourceLabel || '',
      demandQty: Number(demandQty),
      createdAt: dayjs().format('YYYY-MM-DD HH:mm'),
      createdBy: currentOperator(),
    }
    appendOperationLog(order, '生成批次指令', sourceLabel || '')
    created.push(order)
  }
  batchInstructionState.orders.splice(0, 0, ...created)
  return created
}

function scaleFeedSnapshots(formula, plannedQty) {
  const base = Number(formula.baseBatchQty)
  const scale = base > 0 ? Number(plannedQty) / base : 1
  return {
    theoreticalFeeds: snapshotFeeds(formula).map((line) => ({
      ...line,
      qty: round3(Number(line.qty) * scale),
      pendingConfirm: false,
    })),
    expectedOutputs: snapshotOutputs(formula).map((row) => ({
      ...row,
      qty: row.qty == null || row.qty === '' ? null : round3(Number(row.qty) * scale),
    })),
    theoreticalOutput: theoreticalOutput(plannedQty, formula.theoreticalYield),
  }
}

/** 从计划生成一张批次指令。计划投料量按该数量展开理论投料和理论产出。 */
export function createTankChargeFromPlan({
  formulaId,
  feedPlanId,
  productionLineId,
  workCenterId,
  owners,
  sourceLabel,
  planStart,
  planEnd,
  plannedQty,
  seq = 1,
  batchCount = 1,
  createdBy,
  batchNo: customBatchNo,
  remark,
}) {
  const formula = getFormula(formulaId)
  if (!formula || formula.status !== 'active') throw new Error('请选择一张生效配方')
  const qty = round3(plannedQty)
  if (!(qty > 0)) throw new Error('计划投料量须大于 0')
  const scaled = scaleFeedSnapshots(formula, qty)
  const batchNo = nextBatchNo(customBatchNo)
  const who = createdBy || currentOperator()
  const centerId = String(workCenterId || '').trim()
  const ownerNames = normalizeOwnerNames(
    owners != null ? owners : resolveWorkCenterOwners(centerId),
  )
  const order = {
    id: `bo-${Date.now()}-${seq}-${Math.random().toString(36).slice(2, 7)}`,
    batchNo,
    status: 'pending_release',
    seq,
    batchCount,
    qty,
    qtyConfirmed: true,
    unit: 'kg',
    formulaId: formula.id,
    formulaVersion: formula.version,
    formulaName: formula.name,
    itemId: formula.itemId,
    theoreticalOutput: scaled.theoreticalOutput,
    theoreticalFeeds: scaled.theoreticalFeeds,
    expectedOutputs: scaled.expectedOutputs,
    routeSnapshot: snapshotSteps(formula),
    equipmentRoute: snapshotEquipmentRoute(formula),
    feeds: [],
    paramActuals: [],
    formActuals: [],
    ebrEntries: [],
    stepQcMap: {},
    confirmedSteps: [],
    outputs: [],
    actualOutput: null,
    yieldGap: null,
    deviation: '',
    remark: String(remark || '').trim(),
    reworkOfBatchId: '',
    feedPlanId: feedPlanId || '',
    productionLineId: productionLineId || '',
    workCenterId: centerId,
    owners: ownerNames,
    executeBy: productionLineId ? 'line' : 'formula',
    planStart: planStart || '',
    planEnd: planEnd || '',
    sourceLabel: sourceLabel || '',
    demandQty: qty,
    createdAt: dayjs().format('YYYY-MM-DD HH:mm'),
    createdBy: who,
  }
  appendOperationLog(order, '生成批次指令', sourceLabel || '', who)
  batchInstructionState.orders.unshift(order)
  return order
}

function stampOpenStepEntered(order, at) {
  if (!order) return
  const confirmed = new Set(
    (order.confirmedSteps || []).map((step) =>
      Number(typeof step === 'object' ? step.stepNo : step),
    ),
  )
  const step = [...(order.routeSnapshot || [])]
    .filter((row) => row && row.enabledOnOrder !== false)
    .sort((a, b) => Number(a.stepNo) - Number(b.stepNo))
    .find((row) => !confirmed.has(Number(row.stepNo)))
  if (!step || step.enteredAt) return
  step.enteredAt = at || dayjs().format('YYYY-MM-DD HH:mm:ss')
}

export function releaseOrder(id) {
  const order = getBatchOrder(id)
  if (!order) throw new Error('批次指令不存在')
  if (order.status !== 'pending_release') throw new Error('只有待下发指令可以下发')
  order.status = 'running'
  appendOperationLog(order, '下发')
  stampOpenStepEntered(order)
  return order
}

/** 数量还没确认的指令按槽次处理，指定下发时必须占用本产线上的一台反应设备。 */
export function isTankChargeOrder(order) {
  if (!order) return false
  return order.qtyConfirmed === false || order.qty == null || order.qty === ''
}

function sameMeasureUnit(left, right) {
  return (
    String(left || '')
      .trim()
      .toLowerCase() ===
    String(right || '')
      .trim()
      .toLowerCase()
  )
}

function reactorHeldBy(tankId, exceptOrderId) {
  return (
    batchInstructionState.orders.find(
      (row) => row.id !== exceptOrderId && row.status === 'running' && row.reactorTankId === tankId,
    ) || null
  )
}

function releaseReactorHold(order) {
  const tankId = order?.reactorTankId
  if (!tankId) return
  const device = getDeviceById(tankId)
  if (!device) return
  if (device.occupiedBatchNo && device.occupiedBatchNo !== order.batchNo) return
  updateDevice(tankId, {
    occupyStatus: EQUIPMENT_OCCUPY_STATUS.CLEAN,
    occupiedBatchNo: '',
  })
}

/** 指定下发前看这台反应设备能不能占。ok 为 false 时不能下发。 */
export function inspectReactorForRelease(order, tankId) {
  if (!tankId) {
    if (isTankChargeOrder(order)) {
      return { ok: false, level: 'error', message: '槽次请选择本产线上的反应设备' }
    }
    return { ok: true, level: 'info', message: '' }
  }
  const device = getDeviceById(tankId)
  if (!device || device.category !== '反应设备') {
    return { ok: false, level: 'error', message: '请选择类别为反应设备的设备' }
  }
  if (device.status === EQUIPMENT_STATUS.REPAIRING || device.status === EQUIPMENT_STATUS.SCRAPPED) {
    return { ok: false, level: 'error', message: `${device.name} 当前${device.status}，不能占用` }
  }
  const holder = reactorHeldBy(tankId, order?.id)
  if (holder) {
    return {
      ok: false,
      level: 'error',
      message: `${device.name} 已被执行中批次 ${holder.batchNo} 占用。该批次完成或作废后才能再占用，某一道工序点确认不会释放这台设备。`,
    }
  }
  const occupy = device.occupyStatus || EQUIPMENT_OCCUPY_STATUS.CLEAN
  const markedBusy =
    occupy === EQUIPMENT_OCCUPY_STATUS.OCCUPIED || occupy === EQUIPMENT_OCCUPY_STATUS.WAIT_DISCHARGE
  if (markedBusy && device.occupiedBatchNo && device.occupiedBatchNo !== order?.batchNo) {
    const named = batchInstructionState.orders.find((row) => row.batchNo === device.occupiedBatchNo)
    if (named && named.status === 'running' && named.id !== order?.id) {
      return {
        ok: false,
        level: 'error',
        message: `${device.name} 已被执行中批次 ${named.batchNo} 占用。该批次完成或作废后才能再占用，某一道工序点确认不会释放这台设备。`,
      }
    }
  }
  const nominal = Number(device.nominalCapacity)
  const working =
    device.workingCapacity == null || device.workingCapacity === ''
      ? null
      : Number(device.workingCapacity)
  const unit = device.capacityUnit || ''
  const summary = `${device.name} · 公称 ${nominal > 0 ? nominal : '—'} ${unit} · 工作 ${
    working > 0 ? working : '—'
  } ${unit} · 占釜 ${occupy}`
  const staleLedger =
    markedBusy &&
    !batchInstructionState.orders.some(
      (row) =>
        row.id !== order?.id &&
        row.status === 'running' &&
        (row.reactorTankId === tankId || row.batchNo === device.occupiedBatchNo),
    )
  const holdNote = staleLedger
    ? `台账占釜是${occupy}，但没有执行中批次占用，可以指定。`
    : '当前没有执行中批次占用。'
  const releaseNote = '设备要等占用它的批次完成或作废后才释放，不是某一道工序点确认就释放。'
  const qty = Number(order?.qty)
  const qtyKnown = !isTankChargeOrder(order) && qty > 0
  if (!qtyKnown) {
    return {
      ok: true,
      level: 'info',
      message: `${summary}。${holdNote}数量未确认，下发后按实投累加，转出或完结时再卡罐容。${releaseNote}`,
    }
  }
  if (!sameMeasureUnit(order.unit, unit)) {
    return {
      ok: true,
      level: 'info',
      message: `${summary}。${holdNote}下达数量 ${qty} ${order.unit || ''}，与容积单位不同，不按数量拦截。${releaseNote}`,
    }
  }
  if (nominal > 0 && qty - nominal > 1e-9) {
    return {
      ok: false,
      level: 'error',
      message: `${summary}。下达数量 ${qty} 超过公称容积，不能下发。`,
    }
  }
  if (working > 0 && qty - working > 1e-9) {
    return {
      ok: true,
      level: 'warning',
      message: `${summary}。${holdNote}下达数量 ${qty} 超过工作容积，仍可下发。${releaseNote}`,
    }
  }
  return { ok: true, level: 'info', message: `${summary}。${holdNote}${releaseNote}` }
}

function cleanNameList(values) {
  const names = (Array.isArray(values) ? values : [])
    .map((name) => String(name || '').trim())
    .filter(Boolean)
  return [...new Set(names)]
}

function cleanIdList(values) {
  const ids = (Array.isArray(values) ? values : [])
    .map((id) => String(id || '').trim())
    .filter(Boolean)
  return [...new Set(ids)]
}

/** 下发前把每步选定的设备和岗位写进配方快照。设备须在工序允许范围内。 */
function applyReleaseStepAssignments(order, steps) {
  if (!Array.isArray(steps)) return
  const allowedPositions = new Set(positionOptions)
  const byNo = new Map(steps.map((row) => [Number(row.stepNo), row]))
  for (const step of order.routeSnapshot || []) {
    const patch = byNo.get(Number(step.stepNo))
    if (!patch) continue
    const equipmentIds = cleanIdList(patch.equipmentIds)
    const proc = step.processId ? getProcessById(step.processId) : null
    const allow = Array.isArray(proc?.equipmentIds) ? proc.equipmentIds.filter(Boolean) : []
    const stepLabel = step.name || step.processName || `步骤${step.stepNo}`
    if (allow.length) {
      const outside = equipmentIds.find((id) => !allow.includes(id))
      if (outside) {
        throw new Error(`${stepLabel} 的设备不在该工序允许的设备里`)
      }
    }
    for (const id of equipmentIds) {
      const device = getDeviceById(id)
      if (
        !device ||
        device.status === EQUIPMENT_STATUS.SCRAPPED ||
        device.status === EQUIPMENT_STATUS.REPAIRING
      ) {
        throw new Error(`${stepLabel} 的设备不可用`)
      }
    }
    const positionNames = cleanNameList(patch.positionNames)
    const unknown = positionNames.find((name) => !allowedPositions.has(name))
    if (unknown) throw new Error(`${stepLabel} 的岗位「${unknown}」不在岗位主数据中`)
    step.equipmentIds = equipmentIds
    step.equipmentId = equipmentIds[0] || ''
    step.equipmentName = equipmentIds
      .map((id) => deviceLabelById(id))
      .filter(Boolean)
      .join('、')
    if (patch.equipmentCategory !== undefined) {
      step.equipmentCategory = String(patch.equipmentCategory || '').trim()
    }
    step.positionNames = positionNames
  }
}

/** 下发前按新的下达数量重算理论投料 / 预期产出（相对配方基准批量缩放）。 */
function applyReleaseOrderQty(order, qty) {
  if (qty === undefined) return
  const next = round3(qty)
  if (!(next > 0)) throw new Error('下达数量须大于 0')
  const formula = getFormula(order.formulaId)
  if (!formula || formula.status !== 'active') throw new Error('配方不存在或未生效，不能改下达数量')
  const scaled = scaleFeedSnapshots(formula, next)
  order.qty = next
  order.qtyConfirmed = true
  order.demandQty = next
  order.unit = order.unit || 'kg'
  order.theoreticalFeeds = scaled.theoreticalFeeds
  order.expectedOutputs = scaled.expectedOutputs
  order.theoreticalOutput = scaled.theoreticalOutput
}

/** 记下每步设备和岗位后下发。产线/反应设备/工作中心/数量未传入时不改原值。 */
export function confirmReleaseOrder(
  id,
  { productionLineId, reactorTankId, workCenterId, qty, remark, steps } = {},
) {
  const order = getBatchOrder(id)
  if (!order) throw new Error('批次指令不存在')
  if (order.status !== 'pending_release') throw new Error('只有待下发指令可以下发')
  const lineId =
    productionLineId === undefined
      ? String(order.productionLineId || '').trim()
      : String(productionLineId || '').trim()
  const line = lineId ? getProductionLineById(lineId) : null
  if (lineId && !line) throw new Error('产线不存在')
  const tankId =
    reactorTankId === undefined
      ? String(order.reactorTankId || '').trim()
      : String(reactorTankId || '').trim()
  if (tankId && line && !(line.equipmentIds || []).includes(tankId)) {
    throw new Error('请选择这条产线上的反应设备')
  }
  const centerId =
    workCenterId !== undefined
      ? String(workCenterId || '').trim()
      : String(order.workCenterId || '').trim()
  if (!centerId) throw new Error('请选择工作中心')
  if (!getWorkCenterById(centerId)) throw new Error('工作中心不存在')
  order.workCenterId = centerId
  if (remark !== undefined) {
    order.remark = String(remark || '').trim()
  }
  applyReleaseOrderQty(order, qty)
  if (tankId) {
    const inspection = inspectReactorForRelease(order, tankId)
    if (!inspection.ok) throw new Error(inspection.message)
  }
  applyReleaseStepAssignments(order, steps)
  if (line) {
    order.productionLineId = lineId
    order.executeBy = 'line'
  } else if (!order.productionLineId) {
    order.executeBy = 'formula'
  }
  if (tankId) {
    const saved = updateDevice(tankId, {
      occupyStatus: EQUIPMENT_OCCUPY_STATUS.OCCUPIED,
      occupiedBatchNo: order.batchNo,
    })
    if (!saved.ok) throw new Error(saved.message || '占用反应设备失败')
    order.reactorTankId = tankId
  }
  order.status = 'running'
  appendOperationLog(
    order,
    '指定下发',
    tankId ? getDeviceById(tankId)?.name || '' : line?.name || '',
  )
  stampOpenStepEntered(order)
  return order
}

/** 待下发可改批次号、工作中心、负责人、产线和备注。配方仍用生成时的快照；数量请在指定下发时调整。 */
export function updatePendingOrder(
  id,
  { batchNo, productionLineId, workCenterId, owners, remark } = {},
) {
  const order = getBatchOrder(id)
  if (!order) throw new Error('批次指令不存在')
  if (order.status !== 'pending_release') throw new Error('只有待下发指令可以编辑')
  const nextNo = String(batchNo || '').trim()
  if (!nextNo) throw new Error('请填写批次号')
  if (batchInstructionState.orders.some((row) => row.id !== id && row.batchNo === nextNo)) {
    throw new Error('批次号已存在')
  }
  const lineId =
    productionLineId === undefined
      ? String(order.productionLineId || '').trim()
      : String(productionLineId || '').trim()
  if (lineId && !getProductionLineById(lineId)) throw new Error('产线不存在')
  const centerId =
    workCenterId === undefined
      ? String(order.workCenterId || '').trim()
      : String(workCenterId || '').trim()
  if (centerId && !getWorkCenterById(centerId)) throw new Error('工作中心不存在')
  order.batchNo = nextNo
  order.productionLineId = lineId
  order.workCenterId = centerId
  if (owners !== undefined) order.owners = normalizeOwnerNames(owners)
  order.executeBy = lineId ? 'line' : order.executeBy || 'formula'
  order.remark = String(remark || '').trim()
  appendOperationLog(order, '编辑')
  return order
}

/** 待下发且尚未投料、产出时可以删除。下游子令删除时同步解开主线产出上的 branch 关联（软合批多笔一并解开）。 */
export function deletePendingOrder(id) {
  const order = getBatchOrder(id)
  if (!order) throw new Error('批次指令不存在')
  if (order.status !== 'pending_release') throw new Error('只有待下发指令可以删除')
  if ((order.feeds || []).length || (order.outputs || []).length) {
    throw new Error('已有投料或产出，不能删除')
  }
  if (order.parentOrderId) {
    const parent = getBatchOrder(order.parentOrderId)
    const cleared = []
    ;(parent?.outputs || []).forEach((output) => {
      if (output.branchOrderId === id || output.branchBatchNo === order.batchNo) {
        output.branchOrderId = ''
        output.branchBatchNo = ''
        cleared.push(output.batchNo || output.id)
      }
    })
    if (cleared.length) {
      appendOperationLog(
        parent,
        '删除下游指令',
        `${order.batchNo} ← 解开产出 ${cleared.join('、')}`,
      )
    }
  }
  const index = batchInstructionState.orders.findIndex((row) => row.id === id)
  if (index >= 0) batchInstructionState.orders.splice(index, 1)
  return true
}

/** 停产 / 作废：待下发与执行中均可作废；已完成不可。 */
export function cancelBatchOrder(id) {
  const order = getBatchOrder(id)
  if (!order) throw new Error('批次指令不存在')
  if (order.status === 'done') throw new Error('已完成的指令不能作废')
  if (order.status === 'cancelled') return order
  releaseReactorHold(order)
  order.status = 'cancelled'
  order.cancelledAt = dayjs().format('YYYY-MM-DD HH:mm')
  appendOperationLog(order, '终止')
  return order
}

/**
 * 本计划挂靠的批次指令：直接挂 feedPlanId 的主令，以及其下游子令（含旧数据未回写 feedPlanId）。
 */
export function listOrdersByFeedPlan(feedPlanId) {
  if (!feedPlanId) return []
  const all = batchInstructionState.orders || []
  const direct = all.filter((row) => row.feedPlanId === feedPlanId)
  const ids = new Set(direct.map((row) => row.id))
  let grew = true
  while (grew) {
    grew = false
    all.forEach((row) => {
      if (ids.has(row.id)) return
      if (row.parentOrderId && ids.has(row.parentOrderId)) {
        ids.add(row.id)
        grew = true
      }
    })
  }
  return all.filter((row) => ids.has(row.id))
}

function formatFormDisplayValue(value) {
  if (Array.isArray(value)) return value.join('、') || '—'
  if (value === '' || value == null || value === undefined) return '—'
  return value
}

/** 本步可执行设备候选：配方/下发快照 → 已落执行台 → 工序允许设备。 */
export function resolveStepEquipmentCandidates(step) {
  if (!step) return []
  const fromStep = cleanIdList(step.equipmentIds)
  if (fromStep.length) return fromStep
  const single = String(step.equipmentId || '').trim()
  if (single) return [single]
  const proc = step.processId ? getProcessById(step.processId) : null
  return cleanIdList(proc?.equipmentIds)
}

function applyStepExecutionEquipment(order, step, equipmentId) {
  const candidates = resolveStepEquipmentCandidates(step)
  const selectedId = String(equipmentId || '').trim()
  const stepLabel = step.name || step.processName || `步骤${step.stepNo}`
  if (!candidates.length) {
    throw new Error(`${stepLabel} 未配置候选设备，请先在配方阶段或指定下发时维护`)
  }
  if (!selectedId) {
    throw new Error(`请选择「${stepLabel}」的执行设备`)
  }
  if (!candidates.includes(selectedId)) {
    throw new Error('执行设备须在本步候选设备内')
  }
  const device = getDeviceById(selectedId)
  if (!device) throw new Error('所选设备不存在')
  if (device.status === EQUIPMENT_STATUS.SCRAPPED || device.status === EQUIPMENT_STATUS.REPAIRING) {
    throw new Error(`${device.name || '所选设备'} 当前${device.status}，不能作为执行设备`)
  }
  if (!Array.isArray(step.equipmentIds) || !step.equipmentIds.length) {
    step.equipmentIds = [...candidates]
  }
  step.equipmentId = selectedId
  step.equipmentName = deviceLabelById(selectedId) || device.name || ''
  const routeSteps = order?.equipmentRoute?.steps
  if (Array.isArray(routeSteps)) {
    const routeStep = routeSteps.find((row) => Number(row.stepNo) === Number(step.stepNo))
    if (routeStep) {
      routeStep.equipmentId = selectedId
      routeStep.equipmentName = step.equipmentName
    }
  }
  return selectedId
}

/** 开启「批次阶段时序确认」时：只卡仍启用的主线/汇合点先后（无 any/all）。 */
export function stepSequenceConfirmErrors(order, step) {
  if (!order || !step || !isSequentialBatchStepEnabled()) return []
  return enabledStepSequenceErrors(order, step)
}

/** 批令上开关支线阶段「本次启用」 */
export function setBatchStepEnabled(orderId, stepNo, enabled) {
  const order = getBatchOrder(orderId)
  if (!order) throw new Error('指令不存在')
  const result = applyStepEnabledOnOrder(order, stepNo, enabled)
  if (!result.ok) throw new Error(result.message || '无法切换')
  return order
}

/** 本步计划投料是否已过账（按步骤号 + 物料）。 */
export function stepFeedConfirmErrors(order, step) {
  const errors = []
  if (!order || !step) return errors
  const stepNo = Number(step.stepNo)
  const stepLabel = step.name || step.processName || `步骤${stepNo}`
  const plans = (order.theoreticalFeeds || []).filter((line) => Number(line.stepNo) === stepNo)
  plans.forEach((line) => {
    const actual = round3(
      (order.feeds || [])
        .filter((feed) => feed.itemId === line.itemId && Number(feed.stepNo) === stepNo)
        .reduce((sum, feed) => sum + Number(feed.qty || 0), 0),
    )
    if (!(actual > 0)) {
      errors.push(`${stepLabel} 的${itemLabel(line.itemId)}尚未投料，请先投料再确认`)
    }
  })
  return errors
}

/** 工艺参数：已配置的须填写，且落在上下限内。 */
export function stepParamConfirmErrors(step, actuals = []) {
  const errors = []
  if (!step) return errors
  const stepLabel = step.name || step.processName || '本步'
  const params = stepParamRows(step)
  params.forEach((param, index) => {
    const value = actuals?.[index]
    const empty = value === '' || value == null || value === undefined
    if (empty) {
      errors.push(`请填写「${param.name || `参数${index + 1}`}」`)
      return
    }
    const n = Number(value)
    if (!Number.isFinite(n)) {
      errors.push(`${stepLabel} 的${param.name}须为数字`)
      return
    }
    if (param.min != null && param.min !== '' && n < Number(param.min)) {
      errors.push(`${stepLabel} 的${param.name}低于下限 ${param.min}`)
    }
    if (param.max != null && param.max !== '' && n > Number(param.max)) {
      errors.push(`${stepLabel} 的${param.name}高于上限 ${param.max}`)
    }
  })
  return errors
}

/** 参数展示键（与历史 Web 写入一致）；稳定业务键见 param.key / paramKey。 */
export function paramRowDisplayKey(param) {
  if (!param) return ''
  return param.unit ? `${param.name}（${param.unit}）` : String(param.name || '')
}

export function effectiveParamRound(row) {
  const n = Number(row?.round)
  return Number.isFinite(n) && n > 0 ? n : 1
}

export function stepParamActualsForStep(order, stepNo) {
  return (order?.paramActuals || []).filter((row) => Number(row.stepNo) === Number(stepNo))
}

export function maxStepParamRound(order, stepNo) {
  return stepParamActualsForStep(order, stepNo).reduce(
    (max, row) => Math.max(max, effectiveParamRound(row)),
    0,
  )
}

export function matchParamActual(row, param) {
  if (!row || !param) return false
  if (row.paramKey && param.key && String(row.paramKey) === String(param.key)) return true
  if (row.key && param.key && String(row.key) === String(param.key)) return true
  const display = paramRowDisplayKey(param)
  return String(row.key || '') === display || String(row.name || '') === String(param.name || '')
}

export function lastRoundParamActuals(order, stepNo) {
  const rows = stepParamActualsForStep(order, stepNo)
  if (!rows.length) return []
  const max = maxStepParamRound(order, stepNo)
  return rows.filter((row) => effectiveParamRound(row) === max)
}

function buildParamActualRow(step, param, value, round, operator, at) {
  const n = Number(value)
  const over =
    (param.min != null && param.min !== '' && n < Number(param.min)) ||
    (param.max != null && param.max !== '' && n > Number(param.max))
  return {
    stepNo: step.stepNo,
    key: paramRowDisplayKey(param) || param.key,
    paramKey: param.key,
    name: param.name,
    unit: param.unit || '',
    value: n,
    min: param.min ?? null,
    max: param.max ?? null,
    over: Boolean(over),
    round,
    operator: operator || '',
    at,
  }
}

/** 追加一轮过程参数（不删历史）。allowOutOfRange=true 时仅校验必填与数字。 */
function appendParamRound(order, step, actuals, { operator, at, allowOutOfRange = true } = {}) {
  const params = stepParamRows(step)
  if (!params.length) return []
  params.forEach((param, index) => {
    const value = actuals?.[index]
    if (value === '' || value == null || value === undefined) {
      throw new Error(`请填写「${param.name || `参数${index + 1}`}」`)
    }
    if (!Number.isFinite(Number(value))) {
      throw new Error(`${step.name || '本步'} 的${param.name}须为数字`)
    }
  })
  if (!allowOutOfRange) {
    const errors = stepParamConfirmErrors(step, actuals)
    if (errors.length) throw new Error(errors[0])
  }
  if (!Array.isArray(order.paramActuals)) order.paramActuals = []
  const round = maxStepParamRound(order, step.stepNo) + 1
  const rows = []
  params.forEach((param, index) => {
    const row = buildParamActualRow(step, param, actuals[index], round, operator, at)
    order.paramActuals.push(row)
    rows.push(row)
  })
  return rows
}

function actualsMatchLastRound(order, step, actuals) {
  const params = stepParamRows(step)
  if (!params.length) return true
  const last = lastRoundParamActuals(order, step.stepNo)
  if (!last.length) return false
  return params.every((param, index) => {
    const value = actuals?.[index]
    if (value === '' || value == null || value === undefined) return false
    const found = last.find((row) => matchParamActual(row, param))
    return found && Number(found.value) === Number(value)
  })
}

/**
 * 执行中单独记录一轮过程参数（可超限，仅作痕迹）。
 * 已确认本步不可再录。确认本步门禁仍只卡末轮上下限。
 */
export function saveStepParams(id, stepNo, actuals, options = {}) {
  const order = getBatchOrder(id)
  if (!order || order.status !== 'running') throw new Error('请先下发批次指令')
  const step = (order.routeSnapshot || []).find((s) => s.stepNo === Number(stepNo))
  if (!step) throw new Error('步骤不存在')
  if ((order.confirmedSteps || []).includes(step.stepNo)) {
    throw new Error('本步已确认，不能再记过程参数')
  }
  const params = stepParamRows(step)
  if (!params.length) throw new Error('本步没有工艺参数')
  const at = options.at || dayjs().format('YYYY-MM-DD HH:mm:ss')
  const operator = options.operator || currentOperator() || ''
  const rows = appendParamRound(order, step, actuals, {
    operator,
    at,
    allowOutOfRange: true,
  })
  appendOperationLog(
    order,
    '记录过程参数',
    `${step.name || step.stepNo}（第 ${rows[0]?.round || 1} 轮）`,
  )
  return order
}

export function confirmStep(id, stepNo, actuals, formValues = {}, options = {}) {
  const order = getBatchOrder(id)
  if (!order || order.status !== 'running') throw new Error('请先下发批次指令')
  const step = (order.routeSnapshot || []).find((s) => s.stepNo === Number(stepNo))
  if (!step) throw new Error('步骤不存在')
  assertHardGateAllowsConfirm(order, step)
  const sequenceErrors = stepSequenceConfirmErrors(order, step)
  if (sequenceErrors.length) throw new Error(sequenceErrors[0])
  const feedErrors = stepFeedConfirmErrors(order, step)
  if (feedErrors.length) throw new Error(feedErrors[0])
  applyStepExecutionEquipment(order, step, options.equipmentId)
  const paramErrors = stepParamConfirmErrors(step, actuals)
  if (paramErrors.length) throw new Error(paramErrors[0])

  const formTemplate = resolveStepFormTemplate(step)
  // 固定项（出料量/备注/系统项）始终采集；模板只追加其余字段。实投量仍走投料过账。
  const fields = [
    ...stepConfirmFixedFieldDefs(),
    ...filterTemplateFieldsBeyondFixed(formTemplate?.fields || []),
  ]
  const operatedAt = dayjs().format('YYYY-MM-DD HH:mm:ss')
  const systemCtx = {
    operatedAt,
    equipmentId: step.equipmentId || '',
    equipmentLabel: step.equipmentName || '',
    batchNo: order.batchNo,
  }
  const resolvedFormRows = []
  fields.forEach((field) => {
    let value = formValues?.[field.code]
    if (isProcessFormSystemField(field)) {
      value = resolveProcessFormSystemValue(field.systemKey, systemCtx)
    }
    const empty =
      value === '' ||
      value == null ||
      value === undefined ||
      (Array.isArray(value) && !value.length)
    if (field.required && empty) {
      throw new Error(`请填写「${field.name || field.code}」`)
    }
    if (empty && !isProcessFormSystemField(field)) return
    const code = String(field.code || '').toUpperCase()
    // 批记录时间戳：优先用补录的操作时间
    const rowAt =
      code === 'OP_OPERATED_AT' && String(value || '').trim()
        ? String(value).trim()
        : String(formValues?.OP_OPERATED_AT || '').trim() || operatedAt
    resolvedFormRows.push({
      stepNo: step.stepNo,
      stepName: step.name || '',
      fieldCode: field.code,
      fieldName: field.name || field.code,
      unit: field.unit || '',
      value,
      displayValue: formatFormDisplayValue(value),
      valueSource: isProcessFormSystemField(field) ? 'system' : 'manual',
      at: rowAt,
    })
  })
  const recordAt = String(formValues?.OP_OPERATED_AT || '').trim() || operatedAt
  const recordOperator =
    String(formValues?.OP_OPERATOR || '').trim() ||
    resolveProcessFormSystemValue('operator', systemCtx)

  // 多轮过程参数：不删历史；值相对末轮有变（或尚无轮次）则追加一轮，确认快照取末轮
  const params = stepParamRows(step)
  let paramRows = []
  if (params.length) {
    if (!actualsMatchLastRound(order, step, actuals)) {
      paramRows = appendParamRound(order, step, actuals, {
        operator: recordOperator,
        at: recordAt,
        allowOutOfRange: false,
      })
    } else {
      paramRows = lastRoundParamActuals(order, step.stepNo)
    }
  }
  const paramRound = paramRows.length ? effectiveParamRound(paramRows[0]) : null

  order.formActuals = (order.formActuals || []).filter((row) => row.stepNo !== step.stepNo)
  order.formActuals.push(...resolvedFormRows)

  // 只替换本步「确认」写入的过程记录，保留投料/化验 EBR
  order.ebrEntries = (order.ebrEntries || []).filter(
    (row) => !(Number(row.stepNo) === Number(step.stepNo) && !row.source),
  )
  const confirmSnapshot = {
    stepNo: step.stepNo,
    stepName: step.name || '',
    templateId: formTemplate?.templateId || '',
    templateName: formTemplate?.templateName || '',
    equipmentText: step.equipmentName || '',
    equipmentId: step.equipmentId || '',
    paramRound,
    params: paramRows.map((row) => ({
      key: row.key || row.name,
      value: row.value,
      round: effectiveParamRound(row),
    })),
    fields: resolvedFormRows.map((row) => ({
      code: row.fieldCode,
      name: row.fieldName,
      value: row.displayValue,
      valueSource: row.valueSource,
    })),
    operator: recordOperator,
    at: recordAt,
  }
  order.ebrEntries.push({
    ...confirmSnapshot,
  })

  // 确认流水：本步旧「最新」改为历史，再追加本次为最新（重新确认可追溯）
  if (!Array.isArray(order.stepConfirmLogs)) order.stepConfirmLogs = []
  const prevLatest = order.stepConfirmLogs.filter(
    (row) => Number(row.stepNo) === Number(step.stepNo) && !row.superseded,
  )
  prevLatest.forEach((row) => {
    row.superseded = true
  })
  const round =
    order.stepConfirmLogs.filter((row) => Number(row.stepNo) === Number(step.stepNo)).length + 1
  order.stepConfirmLogs.push({
    id: `scl-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    ...confirmSnapshot,
    round,
    superseded: false,
    reconfirm: round > 1,
  })

  if (!order.confirmedSteps.includes(step.stepNo)) order.confirmedSteps.push(step.stepNo)
  stampOpenStepEntered(order, recordAt)
  // 旧批次无快照时，确认后补上，便于详情回看
  if (!step.formTemplate && formTemplate) step.formTemplate = formTemplate
  appendOperationLog(
    order,
    round > 1 ? '重新确认工序' : '确认工序',
    `${step.name || step.stepNo}（第 ${round} 次）`,
  )
  tryAutoCompleteOrder(order.id, { log: true })
  return order
}

/** 投料扣减方式：自主选批 / 库位近效先出 FEFO（写入 feeds.deductMode；存档键仍为 location_fifo） */
export const FEED_DEDUCT_MODES = {
  BATCH_PICK: 'batch_pick',
  LOCATION_FIFO: 'location_fifo',
}

export function postFeed(
  id,
  { batchId, qty, stepNo, contentUsed, feedSource, allowEmptyContent, deductMode, locationId },
) {
  const order = getBatchOrder(id)
  if (!order || order.status !== 'running') throw new Error('执行中的指令才能投料')
  const batch = getMaterialBatch(batchId)
  if (!batch) throw new Error('原料批次不存在')
  const line = (order.theoreticalFeeds || []).find((f) => f.itemId === batch.itemId)
  if (!line && !order.reworkOfBatchId && !order.reextractOfBatchId) {
    throw new Error('该原料不在本配方投料明细里')
  }
  const take = round3(qty)
  if (!(take > 0)) throw new Error('实投量须大于 0')
  const hasUserContent = contentUsed != null && contentUsed !== ''
  let content = null
  if (hasUserContent) content = Number(contentUsed)
  else if (!allowEmptyContent && batch.content != null && batch.content !== '') {
    content = Number(batch.content)
  }
  if (line?.convertByContent && !(content > 0) && !allowEmptyContent) {
    throw new Error(
      `${itemLabel(batch.itemId)} 按${contentBasisLabel()}折算，请填写${contentBasisLabel()}`,
    )
  }
  const source =
    feedSource ||
    (order.reextractOfBatchId ? 'reextract' : batch.status === 'await_reuse' ? 'recycle' : 'fresh')
  if (source === 'recycle') {
    const donor = batchInstructionState.orders.find((o) =>
      (o.outputs || []).some((x) => x.batchId === batch.id),
    )
    const donorOutput = donor?.outputs?.find((x) => x.batchId === batch.id)
    if (donor && donorOutput) {
      assertSideOutputAssayAllowsUse(donor, donorOutput, { action: '回流投料' })
    }
  }
  consumeBatchQty(batchId, take, { orderId: order.id, orderNo: order.batchNo }, order, source)
  const isRecycle = source === 'recycle' || batch.status === 'await_reuse'
  const isReextract = source === 'reextract' || Boolean(order.reextractOfBatchId)
  const contentPending = Boolean(allowEmptyContent) && !(Number(content) > 0)
  const mode =
    deductMode === FEED_DEDUCT_MODES.LOCATION_FIFO
      ? FEED_DEDUCT_MODES.LOCATION_FIFO
      : FEED_DEDUCT_MODES.BATCH_PICK
  order.feeds.push({
    id: `feed-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    materialBatchId: batch.id,
    batchNo: batch.batchNo,
    itemId: batch.itemId,
    qty: take,
    stepNo: Number(stepNo) || 1,
    contentUsed: content,
    contentPending,
    locationId: String(locationId || batch.locationId || '').trim(),
    isRecycle,
    isReextract,
    feedSource: source,
    /** batch_pick=自主选批；location_fifo=按库位/储罐近效先出 FEFO（系统拆批） */
    deductMode: mode,
    operator: currentOperator(),
    at: dayjs().format('YYYY-MM-DD HH:mm'),
  })
  appendOperationLog(
    order,
    isReextract ? '再提投料' : isRecycle ? '回流投料' : '投料',
    `${itemLabel(batch.itemId)} ${take}${contentPending ? `（${contentBasisLabel()}待化验回填）` : ''}${
      mode === FEED_DEDUCT_MODES.LOCATION_FIFO ? '（库位近效先出）' : ''
    }`,
  )
  return order
}

/** 按投料明细一次过账多行（实投 + 含量），扣库存；fifo 行按指定库位近效先出（FEFO）拆批 */
export function postFeeds(id, lines = []) {
  const order = getBatchOrder(id)
  if (!order) throw new Error('批次指令不存在')
  const expanded = []
  ;(lines || []).forEach((row) => {
    if (!row || !(Number(row.qty) > 0)) return
    if (row.fifo && row.itemId) {
      const locationId = String(row.locationId || '').trim()
      if (!locationId) throw new Error(`${itemLabel(row.itemId)} 请选择来源库位（储罐/仓库）`)
      const allocs = planFeedFifoAllocations(row.itemId, row.qty, order, {
        source: row.feedSource || 'fresh',
        locationId,
      })
      const allowEmpty = Boolean(row.allowEmptyContent)
      const hasUserContent = row.contentUsed != null && row.contentUsed !== ''
      allocs.forEach((alloc) => {
        expanded.push({
          batchId: alloc.batchId,
          qty: alloc.qty,
          stepNo: row.stepNo,
          // FIFO 盲投：不把批次含量塞回去，留给化验回填
          contentUsed: hasUserContent ? row.contentUsed : null,
          allowEmptyContent: allowEmpty || !hasUserContent,
          feedSource: row.feedSource || 'fresh',
          deductMode: FEED_DEDUCT_MODES.LOCATION_FIFO,
          locationId,
        })
      })
      return
    }
    if (row.batchId) {
      expanded.push({
        batchId: row.batchId,
        qty: row.qty,
        stepNo: row.stepNo,
        contentUsed: row.contentUsed,
        allowEmptyContent: false,
        feedSource: row.feedSource,
        deductMode: FEED_DEDUCT_MODES.BATCH_PICK,
        locationId: row.locationId || '',
      })
    }
  })
  if (!expanded.length) throw new Error('请至少填写一行实投量')
  expanded.forEach((row) => {
    postFeed(id, {
      batchId: row.batchId,
      qty: row.qty,
      stepNo: row.stepNo,
      contentUsed: row.contentUsed,
      feedSource: row.feedSource,
      allowEmptyContent: row.allowEmptyContent,
      deductMode: row.deductMode,
      locationId: row.locationId,
    })
  })
  tryAutoCompleteOrder(id)
  return getBatchOrder(id)
}

/**
 * 回填/补录投料含量。content 按 0~1 小数存储（与 contentUsed 一致）。
 * 可按 feedId 精确补录，或按步骤/物料批量回填待补行。
 */
export function backfillFeedContentFromAssay(
  orderId,
  { stepNo, itemId, content, feedId, overwrite = false } = {},
) {
  const order = getBatchOrder(orderId)
  if (!order) return { ok: false, updated: 0, message: '批次指令不存在' }
  const frac = Number(content)
  if (!Number.isFinite(frac) || !(frac > 0)) {
    return { ok: false, updated: 0, message: `请填写${contentBasisLabel()}` }
  }
  const step = Number(stepNo)
  const targetId = String(feedId || '').trim()
  let updated = 0
  ;(order.feeds || []).forEach((feed) => {
    if (targetId) {
      if (String(feed.id || '') !== targetId) return
    } else {
      if (step > 0 && Number(feed.stepNo) !== step) return
      if (itemId && feed.itemId !== itemId) return
      if (!overwrite && !feed.contentPending && feed.contentUsed != null && feed.contentUsed !== '')
        return
    }
    feed.contentUsed = frac
    feed.contentPending = false
    updated += 1
  })
  if (updated) {
    appendOperationLog(
      order,
      `${contentBasisLabel()}回填`,
      targetId
        ? `补录投料${contentBasisLabel()} ${updated} 行`
        : `步骤 ${step || '—'} 回填 ${updated} 行投料${contentBasisLabel()}`,
    )
  }
  return { ok: true, updated }
}

/**
 * 回填/补录产出含量。content 按 0~1 小数；同步写产出行与 materialBatch.content。
 * 可按 outputId / batchId 精确补录，或按步骤/物料/角色批量回填待补行。
 */
export function backfillOutputContentFromAssay(
  orderId,
  { stepNo, itemId, role, content, outputId, batchId, overwrite = false } = {},
) {
  const order = getBatchOrder(orderId)
  if (!order) return { ok: false, updated: 0, message: '批次指令不存在' }
  const frac = Number(content)
  if (!Number.isFinite(frac) || !(frac > 0)) {
    return { ok: false, updated: 0, message: `请填写${contentBasisLabel()}` }
  }
  const step = Number(stepNo)
  const targetOutId = String(outputId || '').trim()
  const targetBatchId = String(batchId || '').trim()
  let updated = 0
  ;(order.outputs || []).forEach((out) => {
    if (targetOutId) {
      if (String(out.id || '') !== targetOutId) return
    } else if (targetBatchId) {
      if (String(out.batchId || '') !== targetBatchId) return
    } else {
      if (step > 0 && Number(out.stepNo) !== step) return
      if (itemId && out.itemId !== itemId) return
      if (role && out.role !== role) return
      if (!overwrite && !out.contentPending && out.contentUsed != null && out.contentUsed !== '')
        return
    }
    out.contentUsed = frac
    out.contentPending = false
    if (out.batchId) {
      const batch = getMaterialBatch(out.batchId)
      if (batch) batch.content = frac
    }
    updated += 1
  })
  if (updated) {
    appendOperationLog(
      order,
      '产出含量回填',
      targetOutId || targetBatchId
        ? `补录产出${contentBasisLabel()} ${updated} 行`
        : `步骤 ${step || '—'} 回填 ${updated} 行产出${contentBasisLabel()}`,
    )
  }
  return { ok: true, updated }
}

/** 从质检单解析有效含量（0~1）。只认指标库「作为含量依据」，不再按字段名猜测。 */
export function extractContentFractionFromQcTask(task) {
  return parseQcTaskBatchWriteback(task).contentFraction
}

function applyOutputQcAttrs(order, task, { stepNo } = {}) {
  const { attrs } = parseQcTaskBatchWriteback(task)
  if (!attrs.length) return
  const step = Number(stepNo)
  const code = String(task.itemCode || '').trim()
  const byCode = code ? listProcessItems().find((item) => String(item.code || '') === code) : null
  ;(order.outputs || []).forEach((out) => {
    if (step > 0 && Number(out.stepNo) !== step) return
    if (byCode?.id && out.itemId !== byCode.id) return
    const batch = out.batchId ? getMaterialBatch(out.batchId) : null
    applyQcAttrsToBatch(batch, attrs)
  })
}

function applyFeedQcAttrs(order, task, stepNo) {
  const { attrs } = parseQcTaskBatchWriteback(task)
  if (!attrs.length) return
  ;(order.feeds || []).forEach((feed) => {
    if (Number(feed.stepNo) !== Number(stepNo)) return
    const batch = feed.materialBatchId ? getMaterialBatch(feed.materialBatchId) : null
    applyQcAttrsToBatch(batch, attrs)
  })
}

export function postOutput(id, { rows, locationId, deviation, stepNo }) {
  const order = getBatchOrder(id)
  if (!order || order.status !== 'running') throw new Error('执行中的指令才能产出入库')
  const step = Number(stepNo)
  const expected = order.expectedOutputs || []
  const created = []
  ;(rows || []).forEach((row) => {
    const qty = round3(row.qty)
    if (!(qty > 0)) return
    const plan = expected.find(
      (line) => line.itemId === row.itemId && (!row.role || line.role === row.role),
    )
    if (expected.length && !plan && !order.reworkOfBatchId && !order.reextractOfBatchId) {
      throw new Error(`${itemLabel(row.itemId)} 不在本配方产出明细里`)
    }
    if (step > 0 && plan?.stepNo && Number(plan.stepNo) !== step) {
      throw new Error(
        `${itemLabel(row.itemId)} 计划在「${plan.stepName || plan.stepNo}」产出，请切换阶段`,
      )
    }
    const role = row.role || plan?.role || 'by'
    const disposition = normalizeOutputDisposition(row.disposition)
    if (!disposition) throw new Error(`${itemLabel(row.itemId)} 请选择处理方式`)
    const assayScopes = normalizeOutputAssayScopes(row.assayScopes)
    // 有检单时：显式 assayHardGate=false 为记录门禁；未传则有 scopes 仍按硬门禁（兼容旧调用）
    const hardGate =
      assayScopes.length > 0
        ? row.assayHardGate === false
          ? false
          : true
        : Boolean(row.assayHardGate)
    // 硬门禁不挡登记选型（方案 A）；回用/下游待投/入库等使用时再卡化验
    const makeBatch = createsOutputBatchDisposition(disposition)
    const rowLocation = makeBatch ? row.locationId || locationId : ''
    // 待合并入库：物料须勾选「允许待合并入库」
    if (disposition === 'staging') {
      const { isProcessItemAllowWorkshopStaging } = require('@/store/materialBatchStore')
      if (!isProcessItemAllowWorkshopStaging(row.itemId)) {
        throw new Error(`${itemLabel(row.itemId)} 未开启「允许待合并入库」，不能待合并入库`)
      }
    }
    if (makeBatch && !rowLocation) {
      const tip =
        disposition === 'tank'
          ? '储罐'
          : disposition === 'warehouse'
            ? '仓库'
            : disposition === 'staging'
              ? '仓/罐'
              : disposition === 'hold_feed'
                ? '下游待投位置'
                : disposition === 'hold_decide' || disposition === 'pending_decide'
                  ? '留位待判位置'
                  : '位置'
      throw new Error(`${itemLabel(row.itemId)} 请选择${tip}`)
    }
    if (makeBatch) {
      const tank = listTanks().find((item) => item.id === rowLocation)
      if (!tank) throw new Error(`${itemLabel(row.itemId)} 去向位置不存在`)
      const needKind = locationKindForDisposition(disposition)
      const actualKind = tank.kind === 'tank' ? 'tank' : 'silo'
      if (needKind && actualKind !== needKind) {
        throw new Error(
          disposition === 'tank'
            ? `${itemLabel(row.itemId)} 入储罐请选择储罐`
            : `${itemLabel(row.itemId)} 入仓库请选择仓库或料仓`,
        )
      }
    }
    const roleCode = { main: 'FG', co: 'CO', by: 'BY', recycle: 'RC', waste: 'WS' }[role] || 'BY'
    const seq =
      (order.outputs || []).filter((o) => o.role === role).length +
      created.filter((o) => o.role === role).length +
      1
    const batchNo = `${order.batchNo}-${roleCode}${seq > 1 ? `-${seq}` : ''}`
    const batchStatus = batchStatusForDisposition(disposition)
    const movementType =
      disposition === 'reuse'
        ? '产出回用'
        : disposition === 'hold_feed'
          ? '产出下游待投'
          : disposition === 'hold_decide'
            ? '产出留位待判'
            : disposition === 'reextract'
              ? '产出再提'
              : disposition === 'pending_decide'
                ? '产出暂存待判'
                : disposition === 'staging'
                  ? '待合并入库'
                  : disposition === 'scrap'
                    ? '产出废弃'
                    : '产出入库'
    // 有效含量：登记可空；空则待化验/补录回填（与投料 contentPending 同套路）
    const contentRaw = row.contentUsed
    const hasUserContent =
      contentRaw != null &&
      contentRaw !== '' &&
      Number.isFinite(Number(contentRaw)) &&
      Number(contentRaw) > 0
    const contentUsed = hasUserContent ? Number(contentRaw) : null
    const contentPending = Boolean(makeBatch) && !hasUserContent
    const batch = makeBatch
      ? addOutputBatch({
          itemId: row.itemId,
          qty,
          locationId: rowLocation,
          batchNo,
          status: batchStatus,
          disposition,
          content: contentUsed,
          sourceType:
            disposition === 'reuse' ||
            disposition === 'hold_feed' ||
            disposition === 'hold_decide' ||
            disposition === 'reextract' ||
            disposition === 'pending_decide' ||
            disposition === 'staging' ||
            disposition === 'scrap'
              ? disposition
              : 'output',
          movementType,
          sourceId: order.id,
          previousBatchId: order.reworkOfBatchId || order.reextractOfBatchId || '',
        })
      : null
    const spawn = normalizeDownstreamSpawn(plan || row)
    created.push({
      id: `out-${Date.now()}-${created.length}`,
      role,
      itemId: row.itemId,
      qty,
      disposition,
      batchId: batch?.id || '',
      batchNo: batch?.batchNo || '',
      locationId: rowLocation,
      stepNo: step > 0 ? step : plan?.stepNo || null,
      assayScopes,
      assayHardGate: hardGate,
      contentUsed,
      contentPending,
      ...spawn,
      branchOrderId: '',
      branchBatchNo: '',
      at: dayjs().format('YYYY-MM-DD HH:mm'),
    })
  })
  if (!created.length) throw new Error('请至少填写一行实际产出')
  const inboundRows = created.filter((row) => isStockOutputDisposition(row.disposition))
  const inbound = inboundRows.length ? createOutputInboundOrder(order, inboundRows) : null
  if (inbound) {
    inboundRows.forEach((row) => {
      row.inboundOrderId = inbound.id
      row.inboundOrderNo = inbound.docNo
    })
  }
  order.outputs = [...(order.outputs || []), ...created]
  // 软合批后不再按笔自动开下游（避免打散合批）；请到已登记明细 / 下游总览合并开
  const mainQty = round3(
    order.outputs.filter((r) => r.role === 'main').reduce((sum, r) => sum + Number(r.qty || 0), 0),
  )
  order.actualOutput = mainQty > 0 ? mainQty : order.actualOutput || 0
  order.yieldGap = yieldGap(order.actualOutput, order.theoreticalOutput)
  // 异常偏差是整单说明：本次有填写则追加一条记录并刷新「最新」文案；留空不改历史
  const deviationText = String(deviation ?? '').trim()
  if (deviationText) {
    if (!Array.isArray(order.deviationLogs)) order.deviationLogs = []
    // 兼容旧数据：原先只有 deviation、无流水时，先把旧值迁入流水
    if (order.deviation && !order.deviationLogs.length) {
      order.deviationLogs.push({
        at: order.updatedAt || dayjs().format('YYYY-MM-DD HH:mm:ss'),
        text: String(order.deviation),
        operator: '',
      })
    }
    order.deviationLogs.push({
      at: dayjs().format('YYYY-MM-DD HH:mm:ss'),
      text: deviationText,
      operator: currentOperator() || '',
    })
    order.deviation = deviationText
  }
  const dispositionText = [
    'hold_decide',
    'pending_decide',
    'warehouse',
    'tank',
    'staging',
    'hold_feed',
    'reuse',
    'reextract',
    'scrap',
  ]
    .map((key) => {
      const count = created.filter((row) => row.disposition === key).length
      return count ? `${OUTPUT_DISPOSITION_LABEL[key]} ${count} 行` : ''
    })
    .filter(Boolean)
    .join('，')
  appendOperationLog(
    order,
    inbound ? '产出入库' : '产出登记',
    inbound ? `${dispositionText}，入库单 ${inbound.docNo}` : dispositionText,
  )
  tryAutoCompleteOrder(order.id)
  return order
}

/** 撤销产出时拆掉关联的待入库生产入库明细；已确认入库则拒绝。 */
function detachOutputInboundLine(output) {
  const inboundId = String(output?.inboundOrderId || '').trim()
  if (!inboundId) return
  const inbound = getInboundOrderById(inboundId)
  if (!inbound) {
    output.inboundOrderId = ''
    output.inboundOrderNo = ''
    return
  }
  const status = normalizeInboundStatus(inbound.status)
  if (status === '已入库') {
    throw new Error(`关联入库单 ${inbound.docNo || ''} 已确认入库，不能删除产出`)
  }
  if (status !== '待入库' && status !== '部分入库') {
    throw new Error(`关联入库单 ${inbound.docNo || ''} 状态为${status || '—'}，不能删除产出`)
  }
  const batchNo = String(output.batchNo || '').trim()
  const lines = Array.isArray(inbound.lineItems) ? inbound.lineItems : []
  const next = batchNo
    ? lines.filter((line) => String(line.barcodeBatchNo || '').trim() !== batchNo)
    : lines
  if (!next.length) {
    const idx = inboundOrderState.orders.findIndex((row) => row.id === inbound.id)
    if (idx >= 0) inboundOrderState.orders.splice(idx, 1)
  } else if (next.length !== lines.length) {
    inbound.lineItems = next
  }
  output.inboundOrderId = ''
  output.inboundOrderNo = ''
}

/**
 * 删除一笔已过账投料：回补原料批次数量，并移除 feeds 行。
 * 本阶段已确认则不允许删。
 */
export function deleteFeedPosting(orderId, feedId) {
  const order = getBatchOrder(orderId)
  if (!order) throw new Error('批次指令不存在')
  if (order.status !== 'running') throw new Error('仅执行中的指令可删除投料记录')
  const id = String(feedId || '').trim()
  if (!id) throw new Error('投料记录不存在')
  const idx = (order.feeds || []).findIndex((row) => String(row.id || '') === id)
  if (idx < 0) throw new Error('投料记录不存在')
  const feed = order.feeds[idx]
  const stepNo = Number(feed.stepNo)
  if (stepNo > 0 && (order.confirmedSteps || []).includes(stepNo)) {
    throw new Error('本阶段已确认，不能删除投料记录')
  }
  if (feed.materialBatchId && Number(feed.qty) > 0) {
    restoreBatchQty(feed.materialBatchId, feed.qty, {
      orderId: order.id,
      orderNo: order.batchNo,
    })
  }
  order.feeds.splice(idx, 1)
  appendOperationLog(
    order,
    '删除投料',
    `${itemLabel(feed.itemId)} ${feed.qty}${feed.batchNo ? ` / ${feed.batchNo}` : ''}`,
  )
  return order
}

/**
 * 删除一笔已过账产出：未开下游、入库单未确认；回退产出批次与入库明细。
 */
export function deleteOutputPosting(orderId, outputId) {
  const order = getBatchOrder(orderId)
  if (!order) throw new Error('批次指令不存在')
  if (order.status !== 'running') throw new Error('仅执行中的指令可删除产出记录')
  const id = String(outputId || '').trim()
  if (!id) throw new Error('产出记录不存在')
  const idx = (order.outputs || []).findIndex((row) => String(row.id || '') === id)
  if (idx < 0) throw new Error('产出记录不存在')
  const output = order.outputs[idx]
  if (output.branchOrderId || output.branchBatchNo) {
    throw new Error(
      `已开下游指令 ${output.branchBatchNo || ''}，不能删除产出；请先处理下游单`.trim(),
    )
  }
  const stepNo = Number(output.stepNo)
  if (stepNo > 0 && (order.confirmedSteps || []).includes(stepNo)) {
    throw new Error('本阶段已确认，不能删除产出记录')
  }
  detachOutputInboundLine(output)
  if (output.batchId) {
    voidOutputBatch(output.batchId, output.qty)
  }
  order.outputs.splice(idx, 1)
  // 顺带摘掉仅挂在本产出上的化验关联（任务本身保留，避免误删检验数据）
  if (Array.isArray(order.outputQcRecords) && order.outputQcRecords.length) {
    order.outputQcRecords = order.outputQcRecords.filter((qc) => {
      if (qc.outputId && String(qc.outputId) === id) return false
      if (output.batchId && qc.batchId && String(qc.batchId) === String(output.batchId))
        return false
      return true
    })
  }
  const mainQty = round3(
    (order.outputs || [])
      .filter((r) => r.role === 'main')
      .reduce((sum, r) => sum + Number(r.qty || 0), 0),
  )
  order.actualOutput = mainQty > 0 ? mainQty : 0
  order.yieldGap = yieldGap(order.actualOutput, order.theoreticalOutput)
  appendOperationLog(
    order,
    '删除产出',
    `${itemLabel(output.itemId)} ${output.qty}${output.batchNo ? ` / ${output.batchNo}` : ''}`,
  )
  return order
}

/** 产出过账生成待确认的生产入库单（仓/罐都是入库，待仓管确认后再可用）。 */
function createOutputInboundOrder(order, created) {
  const locationName = (id) => listTanks().find((row) => row.id === id)?.name || ''
  const names = [...new Set(created.map((row) => locationName(row.locationId)).filter(Boolean))]
  const warehouse = names.length === 1 ? names[0] : names.join('、')
  const who = currentOperator()
  return addInboundOrder({
    inboundType: '生产入库',
    status: '待入库',
    warehouse,
    itemType: '产品',
    sourceOrderNo: order.batchNo,
    sourceType: '批次指令',
    creator: who,
    handler: who,
    confirmer: '',
    confirmedAt: '',
    remark: `批次指令 ${order.batchNo} 产出入库（待仓管确认）`,
    inboundDate: dayjs().format('YYYY-MM-DD'),
    workOrders: [
      {
        workOrderNo: order.batchNo,
        workOrderId: order.id,
        qty: created.reduce((sum, row) => sum + Number(row.qty || 0), 0),
      },
    ],
    lineItems: created.map((row) => {
      const card = itemMasterCard(row.itemId)
      return createInboundLine({
        itemCode: card.code || '',
        itemName: card.name || itemLabel(row.itemId),
        specModel: card.specModel || '',
        qty: row.qty,
        unit: itemUnit(row.itemId) || order.unit || 'kg',
        warehouse: locationName(row.locationId) || warehouse,
        lineSource: '生产',
        lineStatus: '待入库',
        barcodeBatchNo: row.batchNo,
        sourceDocNo: order.batchNo,
        productionDate: dayjs().format('YYYY-MM-DD'),
      })
    }),
  })
}

/**
 * 仓管确认生产入库后：对应产出批次变为可用（内部 status=released，界面展示为已入库）。
 * 流程批存在 materialBatchStore，不再走离散条码建批。
 */
export function markProcessOutputBatchesAvailableByInbound(inboundOrder, lines = []) {
  if (!inboundOrder) return
  const isProcess =
    inboundOrder.sourceType === '批次指令' || inboundOrder.inboundType === '生产入库'
  if (!isProcess) return
  const { getMaterialBatchByNo, setBatchStatus } = require('@/store/materialBatchStore')
  const targets = (lines.length ? lines : inboundOrder.lineItems || []).filter(Boolean)
  targets.forEach((line) => {
    if ((line.lineStatus || '') === '已拒绝') return
    const batch = getMaterialBatchByNo(line.barcodeBatchNo)
    if (!batch) return
    // 入库行可补/改生产日期、失效日期，确认时回写流程批次
    if (line.productionDate) batch.productionDate = line.productionDate
    if (line.expiryDate) batch.expiryDate = line.expiryDate
    if (batch.status === 'await_inbound' || batch.status === 'pending') {
      try {
        setBatchStatus(batch.id, 'released')
      } catch {
        batch.status = 'released'
      }
    }
  })
  const order = batchInstructionState.orders.find(
    (row) => row.batchNo === inboundOrder.sourceOrderNo,
  )
  if (order) {
    appendOperationLog(order, '产出入库确认', inboundOrder.docNo || '')
  }
}

export function completionErrors(order) {
  if (!order) return ['指令不存在']
  const errors = []
  const steps = order.routeSnapshot || []
  // 已对本单关闭的支线不挡完工
  if (steps.some((s) => s.enabledOnOrder !== false && !order.confirmedSteps.includes(s.stepNo))) {
    errors.push('还有步骤未确认')
  }
  if (!order.feeds.length) errors.push('实际投料尚未记账')
  ;(order.theoreticalFeeds || []).forEach((line) => {
    if (line.tolerance == null || line.tolerance === '') return
    const tol = Number(line.tolerance)
    if (!(tol >= 0) || !(Number(line.qty) > 0)) return
    const actual = round3(
      (order.feeds || [])
        .filter((feed) => feed.itemId === line.itemId)
        .reduce((sum, feed) => sum + Number(feed.qty), 0),
    )
    const low = round3(Number(line.qty) * (1 - tol))
    const high = round3(Number(line.qty) * (1 + tol))
    if (actual < low || actual > high) {
      errors.push(`${itemLabel(line.itemId)} 实际投料 ${actual} kg 超出允差 ${low}~${high} kg`)
    }
  })
  const expected = order.expectedOutputs || []
  if (!expected.length) {
    if (!order.outputs?.length) errors.push('产出尚未入库')
  } else {
    expected.forEach((line) => {
      if (!(Number(line.qty) > 0)) return
      const posted = round3(
        (order.outputs || [])
          .filter((o) => o.itemId === line.itemId && o.role === line.role)
          .reduce((sum, o) => sum + Number(o.qty || 0), 0),
      )
      if (!(posted > 0)) {
        errors.push(
          `${OUTPUT_ROLE_LABEL?.[line.role] || line.role || '产出'} ${itemLabel(line.itemId)} 尚未产出入库`,
        )
      }
    })
  }
  return errors
}

export function allRouteStepsConfirmed(order) {
  return allEnabledStepsConfirmed(order)
}

function clearCompletionBlockers(order) {
  if (!order) return
  order.completionBlockers = []
  order.autoCompletePending = false
  order.completionBlockersAt = ''
}

/**
 * 全部步骤已确认时尝试自动关单。
 * 条件不齐则把原因写入 completionBlockers，供详情页展示。
 */
export function tryAutoCompleteOrder(id, { log = false } = {}) {
  const order = getBatchOrder(id)
  if (!order) return { ok: false, attempted: false, completed: false, errors: [] }
  if (order.status === 'done') {
    clearCompletionBlockers(order)
    return { ok: true, attempted: false, completed: true, errors: [] }
  }
  if (order.status !== 'running') {
    clearCompletionBlockers(order)
    return { ok: false, attempted: false, completed: false, errors: [] }
  }
  if (!allRouteStepsConfirmed(order)) {
    clearCompletionBlockers(order)
    return { ok: false, attempted: false, completed: false, errors: [] }
  }
  const errors = completionErrors(order)
  if (!errors.length) {
    releaseReactorHold(order)
    order.status = 'done'
    order.completedAt = dayjs().format('YYYY-MM-DD HH:mm')
    clearCompletionBlockers(order)
    appendOperationLog(order, '自动完成')
    return { ok: true, attempted: true, completed: true, errors: [] }
  }
  const prev = (order.completionBlockers || []).join('|')
  const next = errors.join('|')
  order.completionBlockers = errors.slice()
  order.autoCompletePending = true
  order.completionBlockersAt = dayjs().format('YYYY-MM-DD HH:mm')
  if (log && prev !== next) {
    appendOperationLog(order, '自动完成未通过', errors.join('；'))
  }
  return { ok: false, attempted: true, completed: false, errors }
}

export function completeOrder(id) {
  const order = getBatchOrder(id)
  const errors = completionErrors(order)
  if (errors.length) {
    if (order?.status === 'running' && allRouteStepsConfirmed(order)) {
      order.completionBlockers = errors.slice()
      order.autoCompletePending = true
      order.completionBlockersAt = dayjs().format('YYYY-MM-DD HH:mm')
    }
    throw new Error(errors.join('；'))
  }
  releaseReactorHold(order)
  order.status = 'done'
  order.completedAt = dayjs().format('YYYY-MM-DD HH:mm')
  clearCompletionBlockers(order)
  appendOperationLog(order, '完成')
  return order
}

/**
 * 硬门禁下「使用」须化验合格的去向（登记可选；投料/开下游/确认等再卡）。
 * 废弃与留位待判本身不卡；确认待判最终去向时再按目标去向卡；回用、下游待投、再提、入库、待合并入库须合格。
 */
export function dispositionRequiresOutputAssayPass(value) {
  const text = normalizeOutputDisposition(value)
  if (!text || text === 'scrap' || isPendingDecideDisposition(text)) return false
  return (
    text === 'hold_feed' ||
    text === 'reuse' ||
    text === 'reextract' ||
    text === 'staging' ||
    isStockOutputDisposition(text)
  )
}

/**
 * 下游待投默认位置：优先本步执行设备库存点（仅默认，不强制）。
 */
export function resolveHoldFeedLocationId(order, stepNo) {
  const { getStockLocationByEquipmentId } = require('@/store/materialBatchStore')
  const step = (order?.routeSnapshot || []).find((row) => Number(row.stepNo) === Number(stepNo))
  const equipmentId = String(step?.equipmentId || '').trim()
  if (!equipmentId) return ''
  return getStockLocationByEquipmentId(equipmentId)?.id || ''
}

/**
 * 产出行是否挂产出化验硬门禁。
 * 显式 assayHardGate=false 为记录门禁；true 为硬；旧数据仅有 scopes 时仍按硬。
 */
export function isOutputAssayHardGate(order, outputRow) {
  if (!outputRow) return false
  if (outputRow.assayHardGate === false) return false
  if (outputRow.assayHardGate === true) return true
  if (Array.isArray(outputRow.assayScopes) && outputRow.assayScopes.length > 0) return true
  if (!order) return false
  return (order.outputQcRecords || []).some(
    (row) =>
      row.itemId === outputRow.itemId &&
      row.role === outputRow.role &&
      Number(row.stepNo) === Number(outputRow.stepNo),
  )
}

/**
 * 产出化验硬门禁：未完成或不合格时，拦截需合格才能走的动作
 * （确认最终去向、回流投料、开再提、发货选批等）。
 * @param {{ action?: string }} [options] action 用于文案，如「确认该去向」「回用或再提」
 */
export function assertSideOutputAssayAllowsUse(order, outputRow, options = {}) {
  if (!order || !outputRow) return
  if (!isOutputAssayHardGate(order, outputRow)) return
  const action = String(options.action || '继续').trim() || '继续'
  const records = (order.outputQcRecords || []).filter(
    (row) =>
      row.itemId === outputRow.itemId &&
      (!outputRow.role || row.role === outputRow.role) &&
      (!outputRow.stepNo || Number(row.stepNo) === Number(outputRow.stepNo)),
  )
  if (!records.length) {
    throw new Error(`${itemLabel(outputRow.itemId)} 已挂产出化验硬门禁，请先完成化验再${action}`)
  }
  const { resolveQcTask: loadQc } = require('@/store/qcTaskStore')
  const { displayInspectConclusion, isInspectConclusionPass } = require('@/utils/inspectConclusion')
  for (const row of records) {
    const task = loadQc(row.taskId, row.qcNo)
    const status = task?.qcStatus || row.qcStatus || ''
    const result = task?.qcResult || row.qcResult || ''
    const conclusion = displayInspectConclusion(result)
    const pending =
      !status ||
      status === '待质检' ||
      status === '检验中' ||
      /待|draft|pending|inspecting/i.test(String(status))
    if (pending && !result && conclusion === '—') {
      throw new Error(`${itemLabel(outputRow.itemId)} 产出化验未完成，不能${action}`)
    }
    if (conclusion === '不合格' || /不通过|不合格|FAIL/i.test(String(result))) {
      throw new Error(`${itemLabel(outputRow.itemId)} 产出化验不合格，不能${action}`)
    }
    // 已完成：有通过/让步结论，或结论字段暂空但状态已完成（孤儿回写兜底）
    if (status === '已完成' || /完成|completed/i.test(String(status))) {
      if (isInspectConclusionPass(conclusion) || (!result && conclusion === '—')) {
        continue
      }
      throw new Error(`${itemLabel(outputRow.itemId)} 产出化验未通过，不能${action}`)
    }
    // 非完成态但已有通过类结论也可
    if (!isInspectConclusionPass(conclusion)) {
      throw new Error(`${itemLabel(outputRow.itemId)} 产出化验未完成，不能${action}`)
    }
  }
}

/**
 * 留位待判（含旧待判定）确认最终去向。
 * 硬门禁：未出结果或不合格时，不能确认下游待投/回用/再提/入库（废弃仍可）。
 */
/** 解析产出行对应物料批次：id → 批号；待判行若库存丢失则按产出行重建。 */
function resolveOrRecreateOutputBatch(order, output, batchId) {
  let batch = getMaterialBatch(output.batchId || batchId)
  if (!batch && (output.batchNo || batchId)) {
    batch = getMaterialBatchByNo(output.batchNo) || getMaterialBatchByNo(batchId)
    if (batch && output.batchId !== batch.id) output.batchId = batch.id
  }
  if (batch) return batch
  // 指令上有待判产出行，但 materialBatch 被清掉/不同步时，按行重建后再确认去向
  const outDisp = normalizeOutputDisposition(output.disposition)
  if (!isPendingDecideDisposition(outDisp) && !String(output.batchNo || '').trim()) {
    return null
  }
  const loc = output.locationId
  if (!loc) throw new Error('产出位置缺失，无法恢复批次，请重新登记产出')
  const qty = Number(output.qty)
  if (!(qty > 0)) throw new Error('产出数量无效，无法恢复批次')
  const batchNo =
    String(output.batchNo || '').trim() ||
    `${order.batchNo}-FIX-${Date.now().toString(36).slice(-4)}`
  const restoreDisp = isPendingDecideDisposition(outDisp) ? outDisp : 'pending_decide'
  batch = addOutputBatch({
    itemId: output.itemId,
    qty,
    locationId: loc,
    batchNo,
    status: 'await_decide',
    disposition: restoreDisp,
    sourceType: restoreDisp,
    movementType: restoreDisp === 'hold_decide' ? '产出留位待判' : '产出暂存待判',
    sourceId: order.id,
  })
  output.batchId = batch.id
  output.batchNo = batch.batchNo
  return batch
}

export function confirmOutputDisposition(orderId, { outputId, batchId, disposition, locationId }) {
  const order = getBatchOrder(orderId)
  if (!order) throw new Error('指令不存在')
  const output =
    (order.outputs || []).find((row) => row.id === outputId) ||
    (order.outputs || []).find((row) => row.batchId === batchId) ||
    (order.outputs || []).find((row) => row.batchNo && row.batchNo === batchId)
  if (!output) throw new Error('产出行不存在')
  const batch = resolveOrRecreateOutputBatch(order, output, batchId)
  if (!batch) throw new Error('产出批次不存在')
  const currentDisp = normalizeOutputDisposition(output.disposition)
  if (batch.status !== 'await_decide' && !isPendingDecideDisposition(currentDisp)) {
    throw new Error('只有留位待判产出才能确认去向')
  }
  const next = normalizeOutputDisposition(disposition)
  if (!next || isPendingDecideDisposition(next)) throw new Error('请选择最终处理方式')
  if (!createsOutputBatchDisposition(next) || isPendingDecideDisposition(next)) {
    throw new Error('处理方式不正确')
  }
  if (dispositionRequiresOutputAssayPass(next)) {
    const label = OUTPUT_DISPOSITION_LABEL[next] || '该去向'
    assertSideOutputAssayAllowsUse(order, output, { action: `确认「${label}」` })
  }
  if (next === 'staging') {
    const { isProcessItemAllowWorkshopStaging } = require('@/store/materialBatchStore')
    if (!isProcessItemAllowWorkshopStaging(output.itemId || batch.itemId)) {
      throw new Error(`${itemLabel(output.itemId)} 未开启「允许待合并入库」，不能待合并入库`)
    }
  }
  const loc = locationId || output.locationId || batch.locationId
  if (!loc) throw new Error('请选择最终位置')
  const tank = listTanks().find((item) => item.id === loc)
  if (!tank) throw new Error('位置不存在')
  const needKind = locationKindForDisposition(next)
  const actualKind = tank.kind === 'tank' ? 'tank' : 'silo'
  if (needKind && actualKind !== needKind) {
    throw new Error(next === 'tank' ? '入库--储罐请选择储罐' : '入库--仓库请选择仓库或料仓')
  }
  output.disposition = next
  output.locationId = loc
  batch.disposition = next
  batch.locationId = loc
  batch.status = batchStatusForDisposition(next)
  batch.sourceType =
    next === 'warehouse' || next === 'tank' ? 'output' : next === 'scrap' ? 'scrap' : next
  let inbound = null
  // 待合并入库不生成入库单；入仓库/入储罐仍立刻生成
  if (isStockOutputDisposition(next)) {
    inbound = createOutputInboundOrder(order, [output])
    output.inboundOrderId = inbound.id
    output.inboundOrderNo = inbound.docNo
  }
  appendOperationLog(
    order,
    '确认产出去向',
    `${itemLabel(output.itemId)} → ${OUTPUT_DISPOSITION_LABEL[next]}${
      inbound ? `，入库单 ${inbound.docNo}` : ''
    }`,
  )
  tryAutoCompleteOrder(order.id)
  return { order, batch, inbound }
}

/** 留位待判 / 待合并入库 / 下游待投 / 待回用 / 待再提产出汇总，供待处置菜单。 */
export function listPendingDispositionOutputs() {
  const statuses = new Set([
    'await_decide',
    'await_staging',
    'await_hold_feed',
    'await_reuse',
    'await_reextract',
  ])
  const rows = []
  batchInstructionState.orders.forEach((order) => {
    ;(order.outputs || []).forEach((output) => {
      const batch = getMaterialBatch(output.batchId)
      if (!batch || !statuses.has(batch.status)) return
      if (!(Number(batch.qty) > 0)) return
      rows.push({
        key: `${order.id}-${output.id || output.batchId}`,
        orderId: order.id,
        orderNo: order.batchNo,
        outputId: output.id,
        batchId: batch.id,
        batchNo: batch.batchNo,
        itemId: output.itemId || batch.itemId,
        role: output.role,
        disposition: output.disposition || batch.disposition,
        locationId: batch.locationId || output.locationId,
        qty: batch.qty,
        unit: batch.unit,
        content: batch.content,
        status: batch.status,
        stepNo: output.stepNo,
        at: output.at,
        assayHardGate: Boolean(output.assayHardGate),
      })
    })
  })
  return rows.sort((a, b) => String(b.at || '').localeCompare(String(a.at || '')))
}

/** 含量键：两边都空视为相同；有值则按数值字符串比对（避免 0.55 vs 0.550） */
function stagingContentKey(content) {
  if (content == null || content === '') return ''
  const n = Number(content)
  if (!Number.isFinite(n)) return String(content)
  return String(Math.round(n * 1e6) / 1e6)
}

/**
 * 待合并入库批次合并入库：同物料、含量相同；跨批令/跨当前位置；写入统一正式位置并生成生产入库单。
 * @param {{ batchIds: string[], locationId: string, operator?: string }} payload
 */
export function mergeStagingBatchesToInbound({ batchIds = [], locationId, operator } = {}) {
  const ids = [...new Set((batchIds || []).map((id) => String(id || '').trim()).filter(Boolean))]
  if (ids.length < 1) throw new Error('请勾选至少一条待合并入库产出')
  const loc = String(locationId || '').trim()
  if (!loc) throw new Error('请选择正式入库位置')
  const tank = listTanks().find((row) => row.id === loc)
  if (!tank) throw new Error('入库位置不存在')

  const rows = []
  for (const id of ids) {
    const batch = getMaterialBatch(id)
    if (!batch || batch.status !== 'await_staging') {
      throw new Error(`批次 ${batch?.batchNo || id} 不是待合并入库状态，不能合并入库`)
    }
    if (!(Number(batch.qty) > 0)) throw new Error(`批次 ${batch.batchNo} 数量无效`)
    const order =
      batchInstructionState.orders.find((o) => o.id === batch.sourceId) ||
      batchInstructionState.orders.find((o) => o.outputs?.some((x) => x.batchId === batch.id))
    const output = order?.outputs?.find((x) => x.batchId === batch.id)
    rows.push({ batch, order, output })
  }

  const itemId = rows[0].batch.itemId
  if (rows.some((row) => row.batch.itemId !== itemId)) {
    throw new Error('只能合并同一物料的待合并入库批次')
  }
  const contentKey = stagingContentKey(rows[0].batch.content)
  if (rows.some((row) => stagingContentKey(row.batch.content) !== contentKey)) {
    throw new Error(`${contentBasisLabel()}不一致，不能合并（可在功能参数中调整合并策略）`)
  }

  const locationName = tank.name || ''
  const who = operator || currentOperator()
  const orderNos = [...new Set(rows.map((row) => row.order?.batchNo).filter(Boolean))]
  const createdLines = rows.map(({ batch, order, output }) => ({
    id: output?.id || `stg-${batch.id}`,
    role: output?.role || 'by',
    itemId: batch.itemId,
    qty: batch.qty,
    disposition: tank.kind === 'tank' ? 'tank' : 'warehouse',
    batchId: batch.id,
    batchNo: batch.batchNo,
    locationId: loc,
    content: batch.content,
    stepNo: output?.stepNo || null,
    orderId: order?.id || '',
    orderNo: order?.batchNo || '',
  }))

  // 待合并入库批次先改为待入库并迁到正式位置，再挂生产入库单
  rows.forEach(({ batch }) => {
    batch.status = 'await_inbound'
    batch.disposition = tank.kind === 'tank' ? 'tank' : 'warehouse'
    batch.locationId = loc
    batch.sourceType = 'output'
  })

  const primaryOrder = rows.find((row) => row.order)?.order
  const inbound = addInboundOrder({
    inboundType: '生产入库',
    status: '待入库',
    warehouse: locationName,
    itemType: '产品',
    sourceOrderNo: orderNos.join('、'),
    sourceType: '合并入库',
    creator: who,
    handler: who,
    confirmer: '',
    confirmedAt: '',
    remark: `待合并入库（批令 ${orderNos.join('、') || '—'}）`,
    inboundDate: dayjs().format('YYYY-MM-DD'),
    workOrders: orderNos.map((no) => {
      const hit = rows.find((row) => row.order?.batchNo === no)?.order
      return {
        workOrderNo: no,
        workOrderId: hit?.id || '',
        qty: rows
          .filter((row) => row.order?.batchNo === no)
          .reduce((sum, row) => sum + Number(row.batch.qty || 0), 0),
      }
    }),
    lineItems: createdLines.map((row) => {
      const card = itemMasterCard(row.itemId)
      return createInboundLine({
        itemCode: card.code || '',
        itemName: card.name || itemLabel(row.itemId),
        specModel: card.specModel || '',
        qty: row.qty,
        unit: itemUnit(row.itemId) || 'kg',
        warehouse: locationName,
        content: row.content,
        barcodeBatchNo: row.batchNo,
        sourceDocNo: row.orderNo,
        lineSource: '生产',
        workOrderNo: row.orderNo,
      })
    }),
  })

  createdLines.forEach((row) => {
    const order = row.orderId ? getBatchOrder(row.orderId) : primaryOrder
    const output = order?.outputs?.find((x) => x.batchId === row.batchId)
    if (output) {
      output.disposition = row.disposition
      output.locationId = loc
      output.inboundOrderId = inbound.id
      output.inboundOrderNo = inbound.docNo
    }
    if (order) {
      appendOperationLog(
        order,
        '合并入库',
        `${itemLabel(row.itemId)} ${row.batchNo} → 入库单 ${inbound.docNo}`,
      )
    }
  })

  return { inbound, lines: createdLines }
}

/**
 * 方案 A 软合批：由主线多笔产出合并生成一张下游子指令（默认待下发）。
 * 投料行挂 preferredBatches（多源批），现场投料可分批扣；兼容 preferredBatchId=首批。
 */
/**
 * 软合批开下游。待判产出可传 decideDisposition + decideLocationId，先确认去向再开子令。
 */
export function createBranchOrderFromOutputs({
  parentOrderId,
  outputIds,
  qty,
  formulaId,
  decideDisposition,
  decideLocationId,
} = {}) {
  const parent = getBatchOrder(parentOrderId)
  if (!parent) throw new Error('主线批次指令不存在')
  const ids = [...new Set((Array.isArray(outputIds) ? outputIds : []).map(String).filter(Boolean))]
  if (!ids.length) throw new Error('请选择至少一笔产出')
  const decideNext = normalizeOutputDisposition(decideDisposition)
  const formulaPlans = getFormula(parent.formulaId)?.outputs || []
  const planRows = [...(parent.expectedOutputs || []), ...formulaPlans]
  const outputs = ids.map((oid) => {
    const raw = (parent.outputs || []).find((row) => row.id === oid)
    if (!raw) throw new Error('产出行不存在')
    // 旧过账行可能缺下游配置：从配方/预期产出回补并写回
    const enriched = withDownstreamSpawnFromPlan(raw, planRows)
    const spawnPatch = normalizeDownstreamSpawn(enriched)
    if (spawnPatch.downstreamSpawnEnabled) {
      Object.assign(raw, spawnPatch)
    }
    const output = raw
    const disposition = normalizeOutputDisposition(output.disposition)
    if (disposition === 'scrap') {
      throw new Error(`产出 ${output.batchNo || oid}：废弃产出不能开下游`)
    }
    // 硬门禁：须产出化验合格/让步后再确认去向 / 开下游
    assertSideOutputAssayAllowsUse(parent, output, { action: '开下游指令' })
    if (isPendingDecideDisposition(disposition)) {
      // 开下游口径：最终去向只能下游待投；回用/入库/再提走「确认去向」
      if (decideNext !== 'hold_feed') {
        throw new Error('开下游时最终去向只能为「下游待投」；回用/入库/再提请走确认去向')
      }
      const loc = String(decideLocationId || '').trim() || String(output.locationId || '').trim()
      confirmOutputDisposition(parentOrderId, {
        outputId: output.id,
        batchId: output.batchId,
        disposition: 'hold_feed',
        locationId: loc,
      })
    }
    if (!canSpawnBranchFromOutput(output)) {
      const why = spawnBlockedReason(output) || '不能开下游指令'
      throw new Error(`产出 ${output.batchNo || oid}：${why}`)
    }
    return output
  })
  const itemId = String(outputs[0].itemId || '')
  if (!itemId || outputs.some((row) => String(row.itemId || '') !== itemId)) {
    throw new Error('只能合并同一物料的产出开下游')
  }
  let formulaIds = listDownstreamFormulaIds(outputs[0])
  for (let i = 1; i < outputs.length; i += 1) {
    const set = new Set(listDownstreamFormulaIds(outputs[i]))
    formulaIds = formulaIds.filter((fid) => set.has(fid))
  }
  if (!formulaIds.length) throw new Error('所选产出没有共同的下游配方')
  const pickId = String(formulaId || '').trim() || (formulaIds.length === 1 ? formulaIds[0] : '')
  if (!pickId) throw new Error('配置了多个下游配方，请选择要用哪一张')
  if (!formulaIds.includes(pickId)) throw new Error('所选配方不在产出的下游配置交集中')
  const formula = getFormula(pickId)
  if (!formula || formula.status !== 'active') throw new Error('下游配方不存在或未生效')

  const sumQty = round3(outputs.reduce((sum, row) => sum + Number(row.qty || 0), 0))
  const take = round3(qty != null && qty !== '' ? qty : sumQty)
  if (!(take > 0)) throw new Error('下游批量须大于 0')
  if (take > sumQty + 1e-9) throw new Error('下游批量不能超过所选产出合计')

  const preferredBatches = outputs
    .filter((row) => row.batchId)
    .map((row) => ({
      batchId: row.batchId,
      batchNo: row.batchNo || '',
      qty: round3(row.qty),
    }))
  const firstBatch = preferredBatches[0] || {}

  const scaled = scaleFeedSnapshots(formula, take)
  const attachPreferred = (line) => {
    if (line.itemId !== itemId) return line
    return {
      ...line,
      preferredBatchId: firstBatch.batchId || '',
      preferredBatchNo: firstBatch.batchNo || '',
      preferredBatches: preferredBatches.map((b) => ({ ...b })),
    }
  }
  scaled.theoreticalFeeds = (scaled.theoreticalFeeds || []).map(attachPreferred)
  if (!scaled.theoreticalFeeds.some((line) => line.itemId === itemId)) {
    scaled.theoreticalFeeds.unshift({
      itemId,
      qty: take,
      feedSequence: 0,
      convertByContent: false,
      preferredBatchId: firstBatch.batchId || '',
      preferredBatchNo: firstBatch.batchNo || '',
      preferredBatches: preferredBatches.map((b) => ({ ...b })),
      stepNo: 1,
    })
  }

  const batchNo = nextBatchNo()
  const parentOutputIds = outputs.map((row) => row.id)
  const branchSourceBatchIds = preferredBatches.map((b) => b.batchId).filter(Boolean)
  const sourceBatchNos = preferredBatches.map((b) => b.batchNo).filter(Boolean)
  const child = {
    id: `bo-br-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    batchNo,
    status: 'pending_release',
    seq: 1,
    batchCount: 1,
    qty: take,
    qtyConfirmed: true,
    unit: parent.unit || 'kg',
    formulaId: formula.id,
    formulaVersion: formula.version,
    formulaName: formula.name,
    itemId: formula.itemId,
    theoreticalOutput: scaled.theoreticalOutput,
    theoreticalFeeds: scaled.theoreticalFeeds,
    expectedOutputs: scaled.expectedOutputs,
    routeSnapshot: snapshotSteps(formula),
    equipmentRoute: snapshotEquipmentRoute(formula),
    feeds: [],
    paramActuals: [],
    formActuals: [],
    ebrEntries: [],
    stepQcMap: {},
    confirmedSteps: [],
    outputs: [],
    actualOutput: null,
    yieldGap: null,
    deviation: '',
    remark: '',
    reworkOfBatchId: '',
    reextractOfBatchId: '',
    parentOrderId: parent.id,
    parentOutputId: parentOutputIds[0] || '',
    parentOutputIds,
    branchSourceBatchId: branchSourceBatchIds[0] || '',
    branchSourceBatchIds,
    // 挂靠主令同一生产计划，便于计划详情汇总展示下游子令
    feedPlanId: parent.feedPlanId || '',
    productionLineId: parent.productionLineId || '',
    workCenterId: parent.workCenterId || '',
    executeBy: parent.productionLineId ? 'line' : 'formula',
    sourceLabel: `下游 ← ${parent.batchNo}`,
    demandQty: take,
    createdAt: dayjs().format('YYYY-MM-DD HH:mm'),
    createdBy: currentOperator(),
  }
  appendOperationLog(
    child,
    '生成批次指令',
    `下游合批来自 ${parent.batchNo} / ${sourceBatchNos.join('、') || '—'}（${outputs.length} 笔）`,
  )
  batchInstructionState.orders.unshift(child)

  outputs.forEach((output) => {
    output.branchOrderId = child.id
    output.branchBatchNo = child.batchNo
  })
  appendOperationLog(
    parent,
    '开下游指令',
    `${itemLabel(itemId)} ${outputs.length} 笔合批 → ${child.batchNo}（${formula.name}）`,
  )
  return child
}

/** 单笔开下游：走软合批多笔接口 */
export function createBranchOrderFromOutput({ parentOrderId, outputId, qty, formulaId } = {}) {
  return createBranchOrderFromOutputs({
    parentOrderId,
    outputIds: outputId ? [outputId] : [],
    qty,
    formulaId,
  })
}

/** 待开下游：已产出、配了下游、尚未开子令 */
export function listPendingBranchSpawns() {
  const rows = []
  batchInstructionState.orders.forEach((order) => {
    ;(order.outputs || []).forEach((out) => {
      if (!canSpawnBranchFromOutput(out)) return
      rows.push({
        parentOrderId: order.id,
        parentBatchNo: order.batchNo,
        outputId: out.id,
        itemId: out.itemId,
        itemName: itemLabel(out.itemId),
        qty: out.qty,
        batchId: out.batchId,
        batchNo: out.batchNo,
        downstreamFormulaId: out.downstreamFormulaId,
        formulaName: getFormula(out.downstreamFormulaId)?.name || out.downstreamFormulaId,
        at: out.at,
      })
    })
  })
  return rows
}

export function createRework({ sourceBatchId, qty }) {
  const src = getMaterialBatch(sourceBatchId)
  if (!src) throw new Error('原批次不存在')
  // 须仓管已确认入库（可用库存）；不再依赖批令上的「成品放行」
  if (src.status !== 'released') {
    throw new Error('只能对已入库确认的产出批次返工，请先完成生产入库确认')
  }
  const take = round3(qty)
  if (!(take > 0) || take > Number(src.qty) + 1e-9)
    throw new Error('返工批量不能超过原批次剩余重量')
  const origin = batchInstructionState.orders.find((o) =>
    o.outputs?.some((x) => x.batchId === src.id),
  )
  const formula = origin ? getFormula(origin.formulaId) : null
  const batchNo = nextBatchNo()
  const order = {
    id: `bo-rw-${Date.now()}`,
    batchNo,
    status: 'running',
    seq: 1,
    batchCount: 1,
    qty: take,
    unit: src.unit || 'kg',
    formulaId: formula?.id || '',
    formulaVersion: formula?.version || '',
    formulaName: formula ? `${formula.name} 返工` : '返工',
    itemId: src.itemId,
    theoreticalOutput: formula ? round3(take * Number(formula.theoreticalYield)) : take,
    theoreticalFeeds: [{ itemId: src.itemId, qty: take, feedSequence: 1, convertByContent: false }],
    expectedOutputs: [{ role: 'main', itemId: src.itemId, qty: take }],
    routeSnapshot: snapshotSteps(
      formula || { steps: [{ stepNo: 1, name: '再加工', setpoints: {} }], routeId: '' },
    ),
    equipmentRoute: snapshotEquipmentRoute(formula),
    feeds: [],
    paramActuals: [],
    formActuals: [],
    ebrEntries: [],
    stepQcMap: {},
    confirmedSteps: [],
    outputs: [],
    actualOutput: null,
    yieldGap: null,
    deviation: '',
    remark: '',
    reworkOfBatchId: src.id,
    reextractOfBatchId: '',
    sourceLabel: `返工 ${src.batchNo}`,
    demandQty: take,
    createdAt: dayjs().format('YYYY-MM-DD HH:mm'),
    createdBy: currentOperator(),
  }
  appendOperationLog(order, '生成返工指令', src.batchNo || '')
  stampOpenStepEntered(order)
  batchInstructionState.orders.unshift(order)
  return order
}

/** 对待再提批次开再提指令：投料扣这批，产出记前后批次。 */
export function createReextract({ sourceBatchId, qty }) {
  const src = getMaterialBatch(sourceBatchId)
  if (!src) throw new Error('原批次不存在')
  if (src.status !== 'await_reextract') throw new Error('只能对待再提批次开再提指令')
  if (!(Number(src.qty) > 0)) throw new Error('待再提批次已无剩余量')
  const take = round3(qty != null && qty !== '' ? qty : src.qty)
  if (!(take > 0) || take > Number(src.qty) + 1e-9) {
    throw new Error('再提批量不能超过待再提批次剩余量')
  }
  const origin = batchInstructionState.orders.find((o) =>
    o.outputs?.some((x) => x.batchId === src.id),
  )
  const originOutput = origin?.outputs?.find((x) => x.batchId === src.id)
  if (origin && originOutput) {
    assertSideOutputAssayAllowsUse(origin, originOutput, { action: '开再提指令' })
  }
  const formula = origin ? getFormula(origin.formulaId) : null
  const batchNo = nextBatchNo()
  const order = {
    id: `bo-rx-${Date.now()}`,
    batchNo,
    status: 'running',
    seq: 1,
    batchCount: 1,
    qty: take,
    unit: src.unit || 'kg',
    formulaId: formula?.id || '',
    formulaVersion: formula?.version || '',
    formulaName: formula ? `${formula.name} 再提` : '再提',
    itemId: origin?.itemId || src.itemId,
    theoreticalOutput: formula ? round3(take * Number(formula.theoreticalYield || 1)) : take,
    theoreticalFeeds: [{ itemId: src.itemId, qty: take, feedSequence: 1, convertByContent: false }],
    expectedOutputs: [{ role: 'main', itemId: origin?.itemId || src.itemId, qty: take }],
    routeSnapshot: snapshotSteps(
      formula || { steps: [{ stepNo: 1, name: '再提', setpoints: {} }], routeId: '' },
    ),
    equipmentRoute: snapshotEquipmentRoute(formula),
    feeds: [],
    paramActuals: [],
    formActuals: [],
    ebrEntries: [],
    stepQcMap: {},
    confirmedSteps: [],
    outputs: [],
    actualOutput: null,
    yieldGap: null,
    deviation: '',
    remark: '',
    reworkOfBatchId: '',
    reextractOfBatchId: src.id,
    sourceLabel: `再提 ${src.batchNo}`,
    demandQty: take,
    createdAt: dayjs().format('YYYY-MM-DD HH:mm'),
    createdBy: currentOperator(),
  }
  appendOperationLog(order, '生成再提指令', src.batchNo || '')
  stampOpenStepEntered(order)
  batchInstructionState.orders.unshift(order)
  return order
}

/**
 * @deprecated 产出可用性改为「生产入库确认 + 检单硬门禁」，批令不再做成品放行。
 */
export function releaseOutputBatch() {
  throw new Error('已取消批令成品放行：请到待入库列表确认生产入库；硬门禁看检单是否合格')
}

/** 已入库确认的产出批次，若挂硬门禁则须化验合格才可发货/普通投料。 */
export function assertProcessOutputBatchUsable(batch, action = '使用') {
  if (!batch || batch.sourceType === 'purchase') return
  if (batch.status !== 'released') {
    throw new Error(`批次 ${batch.batchNo || ''} 尚未入库确认，不能${action}`)
  }
  const order =
    (batch.sourceId && getBatchOrder(batch.sourceId)) ||
    batchInstructionState.orders.find((row) =>
      (row.outputs || []).some((item) => item.batchId === batch.id),
    )
  const output = order?.outputs?.find((item) => item.batchId === batch.id)
  if (order && output) {
    assertSideOutputAssayAllowsUse(order, output, { action })
  }
}

export function isProcessOutputBatchUsable(batch) {
  try {
    assertProcessOutputBatchUsable(batch, '使用')
    return true
  } catch {
    return false
  }
}

export function listFeeds() {
  return batchInstructionState.orders.flatMap((order) =>
    (order.feeds || []).map((feed) => ({
      ...feed,
      orderId: order.id,
      orderNo: order.batchNo,
      workCenterId: order.workCenterId || '',
      productionLineId: order.productionLineId || '',
    })),
  )
}

/** 全库产出过账扁平列表（交班按时段汇总用）。 */
export function listOutputs() {
  return batchInstructionState.orders.flatMap((order) =>
    (order.outputs || []).map((out) => ({
      ...out,
      orderId: order.id,
      orderNo: order.batchNo,
      workCenterId: order.workCenterId || '',
      productionLineId: order.productionLineId || '',
    })),
  )
}

export function traceByBatch(batchId) {
  const batch = getMaterialBatch(batchId)
  const asFeed = listFeeds().filter((f) => f.materialBatchId === batchId)
  const asOutput = batchInstructionState.orders.filter((o) =>
    (o.outputs || []).some((x) => x.batchId === batchId),
  )
  const rework = batchInstructionState.orders.filter((o) => o.reworkOfBatchId === batchId)
  const reextract = batchInstructionState.orders.filter((o) => o.reextractOfBatchId === batchId)
  return { batch, asFeed, asOutput, rework, reextract }
}
