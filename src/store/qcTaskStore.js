import { reactive, watch } from 'vue'
import dayjs from 'dayjs'
import { resolveQcGatePolicy } from '@/utils/qcGatePolicy'
import { matchQcTemplate } from '@/utils/qcTemplateMatchService'
import {
  PROCESS_INSPECT_METHODS,
  aggregateLineConclusions,
  defaultInspectMethodForBizScope,
  ensureFieldsWithSystemFixedItems,
  isProcessAssayBizScope,
  normalizeSheetConclusionOptionItems,
  resolveQcResultFromFieldValues,
  upsertSheetConclusionField,
  usesAssayInspectFields,
} from '@/utils/qcConclusionField'
import { normalizeSheetPassRule } from '@/utils/qcTemplateSheetPass'
import { updatePurchaseReceipt } from '@/store/purchaseReceiptStore'
import { updateOutsourcingReceipt } from '@/store/outsourcingReceiptStore'
import { QC_TASK_RESULT, QC_TASK_RESULT_OPTIONS } from '@/constants/qcTaskResult'
import { cloneMockIncomingQcTasks } from '@/mock/qcTasks'
import { buildSharedQcTaskSeed } from '@/mock/qcSharedDemoSeed'
import { buildProcessLotIncomingQcTasks } from '@/mock/processInventorySeed'
import { getQcTemplateByCode } from '@/store/qcTemplateStore'
import { persistJson, safeSetItem } from '@/utils/safeStorage'
import { generateCodeByBusiness } from '@/store/codingRuleStore'
import { OUTPUT_ROLE_LABEL } from '@/store/processFormulaStore'

export { QC_TASK_RESULT, QC_TASK_RESULT_OPTIONS }

const STORAGE_KEY = 'i_doms_qc_tasks'
const STORAGE_VERSION = 3
const SEED_VERSION_KEY = 'i_doms_qc_tasks_seed_v'
/** v27：跟库存种子补酸浸/沉锂来料检单 */
const CURRENT_SEED_VERSION = '27'

export const QC_TASK_STATUS = {
  PENDING: '待质检',
  COMPLETED: '已完成',
  CANCELLED: '已终止',
}

/** 历史「检验中」并入「待质检」（不再保留该状态） */
function normalizeQcTaskStatus(status) {
  if (status === '检验中' || status === '检测中') return QC_TASK_STATUS.PENDING
  return status || QC_TASK_STATUS.PENDING
}

const QC_NO_PREFIX = {
  来料质检: 'LLZJ',
  外协回货检: 'WXHJ',
  生产过程检: 'GCZJ',
  成品检: 'CPZJ',
  出厂质检: 'CCZJ',
}

function shouldReseed() {
  return localStorage.getItem(SEED_VERSION_KEY) !== CURRENT_SEED_VERSION
}

function markSeeded() {
  safeSetItem(SEED_VERSION_KEY, CURRENT_SEED_VERSION)
}

/** 落盘瘦身：不存 templateFields / fieldMap（可按 templateCode 回填），避免撑爆 localStorage */
function slimTasksForStorage(tasks = []) {
  return (tasks || []).map((t) => {
    const taskRest = { ...(t || {}) }
    delete taskRest.templateFields
    return {
      ...taskRest,
      lineItems: (t.lineItems || []).map((l) => {
        const lineRest = { ...(l || {}) }
        delete lineRest.templateFields
        delete lineRest.fieldMap
        return {
          ...lineRest,
          sheetConclusionOptionItems: Array.isArray(l.sheetConclusionOptionItems)
            ? l.sheetConclusionOptionItems.map((o) => ({ ...o }))
            : l.sheetConclusionOptionItems,
          fieldValues: Array.isArray(l.fieldValues) ? l.fieldValues.map((v) => ({ ...v })) : [],
        }
      }),
    }
  })
}

function hydrateLineTemplateFields(line = {}) {
  if (Array.isArray(line.templateFields) && line.templateFields.length) {
    return line
  }
  const tpl = getQcTemplateByCode(line.templateCode)
  if (!tpl?.fields?.length) return line
  const sheetConclusionOptionItems = normalizeSheetConclusionOptionItems(
    line.sheetConclusionOptionItems || tpl.sheetConclusionOptionItems,
  )
  return {
    ...line,
    sheetPassRule: normalizeSheetPassRule(line.sheetPassRule || tpl.sheetPassRule),
    sheetConclusionOptionItems,
    templateId: line.templateId || tpl.id,
    templateName: line.templateName || tpl.name,
    templateFields: cloneTemplateFieldsSnapshot(tpl.fields, sheetConclusionOptionItems),
  }
}

function hydrateTasksAfterLoad(tasks = []) {
  return (tasks || []).map((t) => ({
    ...t,
    qcStatus: normalizeQcTaskStatus(t.qcStatus),
    lineItems: (t.lineItems || []).map((l) => hydrateLineTemplateFields(l)),
  }))
}

function loadFromStorage() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw)
      if (
        (parsed.version === STORAGE_VERSION || parsed.version === 2) &&
        Array.isArray(parsed.tasks)
      ) {
        return hydrateTasksAfterLoad(parsed.tasks)
      }
    }
  } catch {
    /* ignore */
  }
  return null
}

function mergeSharedDemoTasks(tasks = []) {
  const shared = buildSharedQcTaskSeed()
  const processLots = buildProcessLotIncomingQcTasks()
  const rest = (tasks || []).filter(
    (t) =>
      !String(t.id || '').startsWith('shared-') &&
      !String(t.id || '').startsWith('qctask-proc-lot-'),
  )
  return [...shared, ...processLots, ...rest]
}

function initTasks() {
  if (shouldReseed()) {
    markSeeded()
    const seeded = mergeSharedDemoTasks(cloneMockIncomingQcTasks())
    // 立刻按瘦身格式写入，腾出配额并避免首屏 deep watch 再写膨胀数据
    persistJson(STORAGE_KEY, {
      version: STORAGE_VERSION,
      tasks: slimTasksForStorage(seeded),
    })
    return hydrateTasksAfterLoad(seeded)
  }
  const loaded = loadFromStorage()
  if (loaded) {
    const merged = mergeSharedDemoTasks(loaded)
    // 补齐同源演示单并回写（不改 seed 版本）
    persistJson(STORAGE_KEY, {
      version: STORAGE_VERSION,
      tasks: slimTasksForStorage(merged),
    })
    return hydrateTasksAfterLoad(merged)
  }
  return hydrateTasksAfterLoad(mergeSharedDemoTasks(cloneMockIncomingQcTasks()))
}

function persist() {
  const ok = persistJson(STORAGE_KEY, {
    version: STORAGE_VERSION,
    tasks: slimTasksForStorage(qcTaskState.tasks),
  })
  if (ok) return
  // 配额满时切勿回写「仅 MOCK」覆盖内存中的真实检单，否则批令上挂的 taskId 会变孤儿
  if (typeof console !== 'undefined' && console.warn) {
    console.warn('[qcTaskStore] persist failed; keep in-memory tasks, skip seed wipe')
  }
}

export function generateQcTaskNo(bizScope) {
  const coded = generateCodeByBusiness('qc_task', {
    params: { bizScope: String(bizScope || '') },
  })
  if (coded) return coded
  const prefixKey = QC_NO_PREFIX[bizScope] || 'QC'
  const datePart = dayjs().format('YYYYMMDD')
  const prefix = `${prefixKey}${datePart}`
  let maxSeq = 0
  qcTaskState.tasks.forEach((t) => {
    const no = t.qcNo
    if (!no || !no.startsWith(prefix)) return
    const seq = parseInt(no.slice(prefix.length), 10)
    if (!Number.isNaN(seq)) maxSeq = Math.max(maxSeq, seq)
  })
  return `${prefix}${String(maxSeq + 1).padStart(4, '0')}`
}

export function createQcTaskLineItem(partial = {}) {
  const sheetConclusionOptionItems = normalizeSheetConclusionOptionItems(
    partial.sheetConclusionOptionItems,
  )
  const templateFields = Array.isArray(partial.templateFields)
    ? cloneTemplateFieldsSnapshot(partial.templateFields, sheetConclusionOptionItems)
    : []
  return {
    id: partial.id || `qtl-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    itemCode: partial.itemCode || '',
    itemName: partial.itemName || '',
    specModel: partial.specModel || '',
    unit: partial.unit || '件',
    inspectQty: partial.inspectQty ?? partial.qty ?? 0,
    inspectMethod: partial.inspectMethod || '',
    lineQcResult: partial.lineQcResult,
    treatmentPlan: partial.treatmentPlan,
    acceptInboundQty: partial.acceptInboundQty,
    concessionQty: partial.concessionQty,
    returnQty: partial.returnQty,
    exchangeQty: partial.exchangeQty,
    fieldValues: Array.isArray(partial.fieldValues) ? [...partial.fieldValues] : [],
    sourceLineId: partial.sourceLineId,
    templateId: partial.templateId || '',
    templateCode: partial.templateCode || '',
    templateName: partial.templateName || '',
    templateMatchSource: partial.templateMatchSource || '',
    ...partial,
    sheetPassRule: normalizeSheetPassRule(partial.sheetPassRule),
    sheetConclusionOptionItems,
    templateFields: Array.isArray(partial.templateFields)
      ? cloneTemplateFieldsSnapshot(partial.templateFields, sheetConclusionOptionItems)
      : templateFields,
  }
}

/** 冻结模板字段快照到质检行（补齐整单结论字段） */
export function cloneTemplateFieldsSnapshot(fields = [], sheetConclusionOptionItems, bizScope) {
  const list = upsertSheetConclusionField(
    ensureFieldsWithSystemFixedItems(fields || [], { bizScope }),
    sheetConclusionOptionItems,
  )
  return list.map((f) => ({
    ...f,
    options: f.options ? [...f.options] : [],
    optionItems: f.optionItems ? f.optionItems.map((o) => ({ ...o })) : undefined,
    optionResults: f.optionResults ? { ...f.optionResults } : undefined,
    children: Array.isArray(f.children) ? f.children.map((c) => ({ ...c })) : [],
    matrixColumns: Array.isArray(f.matrixColumns) ? f.matrixColumns.map((c) => ({ ...c })) : [],
    matrixRows: Array.isArray(f.matrixRows) ? f.matrixRows.map((r) => ({ ...r })) : [],
    matrixAllowAddRow: f.matrixAllowAddRow,
    keyForSheetPass: Boolean(f.keyForSheetPass),
  }))
}

/** 按物料匹配模板并绑定到行（建单时冻结） */
export function bindQcLineTemplate(linePartial = {}, { bizScope, categoryCode, categoryKey } = {}) {
  const itemCode = linePartial.itemCode || linePartial.productCode || ''
  const matched = matchQcTemplate({
    bizScope,
    itemCode,
    categoryCode: categoryCode || linePartial.categoryCode,
    categoryKey: categoryKey || linePartial.categoryKey,
  })
  if (!matched.ok) {
    return { ok: false, message: matched.message || `物料 ${itemCode || '—'} 未匹配到模板` }
  }
  const template = matched.template
  const sheetConclusionOptionItems = normalizeSheetConclusionOptionItems(
    template.sheetConclusionOptionItems,
  )
  const line = createQcTaskLineItem({
    ...linePartial,
    templateId: template.id,
    templateCode: template.code,
    templateName: template.name,
    templateMatchSource: matched.matchSource,
    templateFields: cloneTemplateFieldsSnapshot(
      template.fields,
      sheetConclusionOptionItems,
      template.bizScope,
    ),
    sheetPassRule: normalizeSheetPassRule(template.sheetPassRule),
    sheetConclusionOptionItems,
    inspectMethod:
      linePartial.inspectMethod ||
      resolveInspectMethodFromTemplate(template) ||
      defaultInspectMethodForBizScope(template?.bizScope),
  })
  return { ok: true, line, template, matchSource: matched.matchSource }
}

/** 单头模板摘要：多行模板不一致时标记「多模板」 */
export function summarizeTaskTemplates(lineItems = []) {
  const lines = lineItems || []
  const names = [...new Set(lines.map((l) => l.templateName || l.templateCode).filter(Boolean))]
  const codes = [...new Set(lines.map((l) => l.templateCode).filter(Boolean))]
  const first = lines[0]
  if (names.length <= 1) {
    return {
      multiTemplate: false,
      templateId: first?.templateId || '',
      templateCode: codes[0] || '',
      templateName: names[0] || '',
      templateFields: cloneTemplateFieldsSnapshot(first?.templateFields || []),
      inspectMethod: first?.inspectMethod || '抽检',
    }
  }
  return {
    multiTemplate: true,
    templateId: '',
    templateCode: codes.join('、'),
    templateName: '多模板',
    templateFields: [],
    inspectMethod: '',
  }
}

function resolveInspectMethodFromTemplate(template) {
  const fields = template?.fields || []
  const hit =
    fields.find((f) => f.code === 'QC_INSPECT_METHOD') ||
    fields.find((f) => {
      const name = String(f.name || '').trim()
      return name === '质检方式' || name === '化验方式'
    })
  const def = String(hit?.defaultValue || '').trim()
  if (usesAssayInspectFields(template?.bizScope)) {
    if (PROCESS_INSPECT_METHODS.includes(def)) return def
    return defaultInspectMethodForBizScope(template.bizScope)
  }
  if (def === '抽检' || def === '全检') return def
  return ''
}

export function createQcTask(partial = {}) {
  const bizScope = partial.bizScope || '来料质检'
  const template = partial.template || null
  // 门控仅跟功能参数按业务类型，不再读工序/模板
  const gatePolicy =
    partial.gatePolicy ||
    resolveQcGatePolicy({
      bizScope,
    })

  return {
    id: partial.id || `qctask-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    qcNo: partial.qcNo || generateQcTaskNo(bizScope),
    bizScope,
    qcStatus: normalizeQcTaskStatus(partial.qcStatus || QC_TASK_STATUS.PENDING),
    qcResult: partial.qcResult || '',
    templateId: template?.id || partial.templateId || '',
    templateCode: template?.code || partial.templateCode || '',
    templateName: template?.name || partial.templateName || '',
    gatePolicy,
    inspectMethod:
      partial.inspectMethod ||
      resolveInspectMethodFromTemplate(template) ||
      defaultInspectMethodForBizScope(bizScope),
    inspectDate: partial.inspectDate || dayjs().format('YYYY-MM-DD'),
    sourceType: partial.sourceType || '',
    sourceDocNo: partial.sourceDocNo || '',
    sourceDocId: partial.sourceDocId || '',
    workOrderNo: partial.workOrderNo || '',
    workOrderId: partial.workOrderId || '',
    processCode: partial.processCode || '',
    processName: partial.processName || '',
    processIndex: partial.processIndex ?? null,
    assaySchemeId: partial.assaySchemeId || '',
    assaySchemeName: partial.assaySchemeName || '',
    assayType: partial.assayType || '',
    /** 过程化验方案门禁：记录 / 硬门禁（与功能参数 gatePolicy 不同） */
    hardGate: Boolean(partial.hardGate),
    /** 现场取样口/罐位等，发起时选填 */
    sampleLocation: partial.sampleLocation || '',
    scheduleBatchId: partial.scheduleBatchId || '',
    scheduleBatchNo: partial.scheduleBatchNo ?? null,
    itemId: partial.itemId || '',
    itemCode: partial.itemCode || '',
    itemName: partial.itemName || '',
    specModel: partial.specModel || '',
    unit: partial.unit || '',
    supplier: partial.supplier || '',
    workCenter: partial.workCenter || '',
    processRouteName: partial.processRouteName || '',
    scheduleQty: partial.scheduleQty ?? null,
    inboundOrderNo: partial.inboundOrderNo || '',
    inboundOrderId: partial.inboundOrderId || '',
    inboundOrderIds: Array.isArray(partial.inboundOrderIds) ? [...partial.inboundOrderIds] : [],
    /** web | miniprogram — 录入端，WEB/小程序共用同一任务与提交接口 */
    entryChannel: partial.entryChannel || '',
    inspector: partial.inspector || '',
    inspectedAt: partial.inspectedAt || '',
    multiTemplate: Boolean(partial.multiTemplate),
    creator: partial.creator || 'admin1',
    remark: partial.remark || '',
    treatmentPlan: partial.treatmentPlan || '',
    lineItems: Array.isArray(partial.lineItems)
      ? partial.lineItems.map((l) => createQcTaskLineItem(l))
      : [],
    templateFields: Array.isArray(partial.templateFields)
      ? partial.templateFields.map((f) => ({ ...f, options: f.options ? [...f.options] : [] }))
      : Array.isArray(template?.fields)
        ? template.fields.map((f) => ({ ...f, options: f.options ? [...f.options] : [] }))
        : [],
    createdAt: partial.createdAt || dayjs().format('YYYY-MM-DD HH:mm:ss'),
    updatedAt: partial.updatedAt || dayjs().format('YYYY-MM-DD HH:mm:ss'),
  }
}

export const qcTaskState = reactive({
  tasks: initTasks(),
})

watch(
  () => qcTaskState.tasks,
  () => persist(),
  { deep: true },
)

export function listQcTasks(filter = {}) {
  return qcTaskState.tasks.filter((t) => {
    if (filter.bizScope && t.bizScope !== filter.bizScope) return false
    if (filter.workOrderNo && t.workOrderNo !== filter.workOrderNo) return false
    if (filter.workOrderId && t.workOrderId !== filter.workOrderId) return false
    if (filter.sourceDocId && t.sourceDocId !== filter.sourceDocId) return false
    if (filter.sourceType && t.sourceType !== filter.sourceType) return false
    if (filter.qcStatus && t.qcStatus !== filter.qcStatus) return false
    if (filter.processCode && t.processCode !== filter.processCode) return false
    if (filter.scheduleBatchId && t.scheduleBatchId !== filter.scheduleBatchId) return false
    return true
  })
}

export function getQcTaskById(id) {
  if (!id) return null
  return qcTaskState.tasks.find((t) => t.id === id) || null
}

/** 按质检单号查找（用于批令关联孤儿 taskId 时的兜底） */
export function getQcTaskByNo(qcNo) {
  const no = String(qcNo || '').trim()
  if (!no || no === '—') return null
  return qcTaskState.tasks.find((t) => String(t.qcNo || '').trim() === no) || null
}

/** id 优先，其次单号 */
export function resolveQcTask(taskId, qcNo) {
  return getQcTaskById(taskId) || getQcTaskByNo(qcNo)
}

export function findQcTaskByKey(key = {}) {
  const {
    bizScope,
    sourceType,
    sourceDocId,
    sourceLineId,
    workOrderId,
    processCode,
    scheduleBatchId,
  } = key
  return (
    qcTaskState.tasks.find((t) => {
      if (bizScope && t.bizScope !== bizScope) return false
      if (sourceType && t.sourceType !== sourceType) return false
      if (sourceDocId && t.sourceDocId !== sourceDocId) return false
      if (workOrderId && t.workOrderId !== workOrderId) return false
      if (processCode && t.processCode !== processCode) return false
      if (scheduleBatchId && t.scheduleBatchId !== scheduleBatchId) return false
      if (sourceLineId) {
        const hit = (t.lineItems || []).some((l) => l.sourceLineId === sourceLineId)
        if (!hit && t.sourceLineId !== sourceLineId) return false
      }
      return true
    }) || null
  )
}

export function addQcTask(partial = {}) {
  const row = createQcTask(partial)
  qcTaskState.tasks.unshift(row)
  return row
}

export function updateQcTask(id, patch = {}) {
  const row = getQcTaskById(id)
  if (!row) return null
  Object.assign(row, patch, { updatedAt: dayjs().format('YYYY-MM-DD HH:mm:ss') })
  return row
}

/** 质检提交后回写关联收货单的质检状态/结果（与收货列表联动） */
function syncSourceReceiptAfterQcSubmit(task) {
  if (!task?.sourceDocId) return
  let receiptQcStatus = ''
  if (task.qcResult === QC_TASK_RESULT.PASS) receiptQcStatus = '质检通过'
  else if (task.qcResult === QC_TASK_RESULT.FAIL) receiptQcStatus = '质检不通过'
  else if (task.qcResult === QC_TASK_RESULT.PARTIAL) receiptQcStatus = '部分通过'
  if (!receiptQcStatus) return
  const patch = {
    qcStatus: receiptQcStatus,
    qcResult: task.qcResult || '',
    inspector: task.inspector || '',
    inspectedAt: task.inspectedAt || '',
  }
  if (task.qcNo) patch.qcNo = task.qcNo
  if (task.bizScope === '外协回货检' || task.sourceType === 'outsourcing_receipt') {
    updateOutsourcingReceipt(task.sourceDocId, patch)
    return
  }
  if (task.bizScope === '来料质检' || task.sourceType === 'purchase_receipt' || !task.bizScope) {
    updatePurchaseReceipt(task.sourceDocId, patch)
    try {
      const { releaseReceiptQtyByQcResult } = require('@/utils/purchaseReceiptSettle')
      releaseReceiptQtyByQcResult(task.sourceDocId, task)
    } catch {
      /* ignore */
    }
  }
}

/**
 * 提交检验：从模板「检验结论」字段挖掘任务级 qcResult，并完成任务
 * WEB / 小程序共用本接口（entryChannel 区分录入端）
 */
export function submitQcTaskInspection(
  id,
  { lineItems, inspector = 'admin1', inspectMethod, entryChannel = 'web', remark } = {},
) {
  const row = getQcTaskById(id)
  if (!row) return { ok: false, message: '质检任务不存在' }
  if (row.qcStatus === QC_TASK_STATUS.CANCELLED) {
    return { ok: false, message: '已终止任务不可提交' }
  }
  if (row.qcStatus === QC_TASK_STATUS.COMPLETED) {
    return { ok: false, message: '任务已完成' }
  }

  const nextLines = Array.isArray(lineItems) ? lineItems : row.lineItems || []
  const lineResults = nextLines.map((line) => {
    const fields =
      (Array.isArray(line.templateFields) && line.templateFields.length
        ? line.templateFields
        : row.templateFields) || []
    return resolveQcResultFromFieldValues(fields, line.fieldValues)
  })
  if (lineResults.some((r) => !r)) {
    return { ok: false, message: '请填写各物料的质检结果' }
  }

  const qcResult = aggregateLineConclusions(lineResults)
  const summary = summarizeTaskTemplates(nextLines)
  const headerMethod =
    inspectMethod ||
    summary.inspectMethod ||
    [...new Set(nextLines.map((l) => l.inspectMethod).filter(Boolean))].join('、') ||
    row.inspectMethod

  Object.assign(row, {
    lineItems: nextLines.map((line, idx) => ({
      ...line,
      lineQcResult: line.lineQcResult || lineResults[idx] || '',
    })),
    qcStatus: QC_TASK_STATUS.COMPLETED,
    qcResult,
    multiTemplate: summary.multiTemplate,
    templateId: summary.templateId || row.templateId,
    templateCode: summary.templateCode || row.templateCode,
    templateName: summary.templateName || row.templateName,
    inspectMethod: headerMethod,
    inspector,
    inspectedAt: dayjs().format('YYYY-MM-DD HH:mm:ss'),
    entryChannel: entryChannel || row.entryChannel || 'web',
    remark: remark != null ? remark : row.remark,
    updatedAt: dayjs().format('YYYY-MM-DD HH:mm:ss'),
  })
  syncSourceReceiptAfterQcSubmit(row)
  try {
    const { syncBatchStepQcFromTask } = require('@/store/batchInstructionStore')
    syncBatchStepQcFromTask(row)
  } catch {
    /* ignore */
  }
  return { ok: true, task: row, qcResult }
}

/** 批次产品编码：主数据优先，避免中间体/定制漆只剩物料 id 对不上单产品模板 */
function resolveBatchItemProfile(itemId) {
  const id = String(itemId || '').trim()
  if (!id) return null
  try {
    const { productInfoState } = require('@/store/productInfoStore')
    const product = (productInfoState.products || []).find(
      (row) => row.id === id || row.code === id,
    )
    if (product) return product
  } catch {
    /* ignore */
  }
  try {
    const { materialInfoState } = require('@/store/materialInfoStore')
    const material = (materialInfoState.materials || []).find(
      (row) => row.id === id || row.code === id,
    )
    if (material) return material
  } catch {
    /* ignore */
  }
  try {
    const { findProcessItem } = require('@/store/materialBatchStore')
    return findProcessItem(id) || null
  } catch {
    return null
  }
}

/**
 * 批次指令步骤「化验」：按工序配置的方案生成过程检/成品检，可重复发起
 * @returns {{ ok: boolean, task?: object, created?: boolean, message?: string }}
 */
export function createProcessQcFromBatchStep({
  orderId,
  stepNo,
  schemeId,
  inspectQty,
  sampleLocation,
  itemId,
  sameLaunch = false,
} = {}) {
  let getBatchOrder
  let attachStepQc
  let getStepQcRecords
  let resolveProcessForStep
  try {
    ;({ getBatchOrder, attachStepQc, getStepQcRecords } = require('@/store/batchInstructionStore'))
  } catch {
    return { ok: false, message: '批次指令模块不可用' }
  }
  try {
    ;({ resolveProcessForStep } = require('@/store/processConfigStore'))
  } catch {
    resolveProcessForStep = () => null
  }
  const { isAssaySchemeHardGate, resolveAssaySchemesForStep } = require('@/utils/qcProcessConfig')

  const order = getBatchOrder(orderId)
  if (!order) return { ok: false, message: '批次指令不存在' }
  if (order.status !== 'running') return { ok: false, message: '请先下发批次指令后再化验' }
  const step = (order.routeSnapshot || []).find((s) => Number(s.stepNo) === Number(stepNo))
  if (!step) return { ok: false, message: '步骤不存在' }

  const proc = resolveProcessForStep(step)
  const schemes = resolveAssaySchemesForStep(step, proc)
  if (!schemes.length) {
    return { ok: false, message: '本工序未配置可发起的化验方案' }
  }
  let scheme = schemes.find((s) => s.id === schemeId)
  if (!scheme && schemes.length === 1) scheme = schemes[0]
  if (!scheme) return { ok: false, message: '请选择化验方案' }

  const {
    assayItemCandidatesForStep,
    isFeedCheckAssay,
    recordAssayItemKey,
  } = require('@/utils/processDefaultOutputs')
  const candidates = assayItemCandidatesForStep(step, proc, order.itemId, {
    scheme,
    order,
  })
  let selectedItemId = String(itemId || '').trim()
  if (!selectedItemId && candidates.length === 1) selectedItemId = candidates[0].itemId
  if (!selectedItemId) {
    const feedCheck = isFeedCheckAssay(scheme)
    return {
      ok: false,
      message:
        candidates.length > 1
          ? '请选择化验物料'
          : feedCheck
            ? '本步没有投料物料，不能发起投料前核对'
            : '缺少化验物料',
    }
  }
  if (candidates.length && !candidates.some((row) => row.itemId === selectedItemId)) {
    const feedCheck = isFeedCheckAssay(scheme)
    return {
      ok: false,
      message: feedCheck ? '所选物料不在本步投料物料里' : '所选物料不在本步默认可选产出里',
    }
  }

  const selectedProfile = resolveBatchItemProfile(selectedItemId)
  const selectedCode = selectedProfile?.code || selectedItemId
  const records = getStepQcRecords(order, step.stepNo).filter((row) => {
    if (row.schemeId !== scheme.id) return false
    const prev = getQcTaskById(row.taskId)
    const key = recordAssayItemKey(row, prev)
    return !key || key === selectedItemId || key === selectedCode
  })
  const pending = [...records].reverse().find((row) => {
    const prev = getQcTaskById(row.taskId)
    return (
      prev &&
      prev.qcStatus !== QC_TASK_STATUS.COMPLETED &&
      prev.qcStatus !== QC_TASK_STATUS.CANCELLED
    )
  })
  if (pending) {
    const prev = getQcTaskById(pending.taskId)
    return { ok: true, task: prev, created: false }
  }
  if (isAssaySchemeHardGate(scheme) && !sameLaunch) {
    const launched = getStepQcRecords(order, step.stepNo).some((row) => {
      if (row.schemeId !== scheme.id) return false
      const prev = getQcTaskById(row.taskId)
      const status = prev?.qcStatus || row.qcStatus || ''
      return Boolean(row.taskId) && status !== QC_TASK_STATUS.CANCELLED
    })
    if (launched) return { ok: false, message: '硬门禁仅可发起一次' }
  }
  const completedRecords = records.filter((row) => {
    const prev = getQcTaskById(row.taskId)
    const status = prev?.qcStatus || row.qcStatus || ''
    return status === QC_TASK_STATUS.COMPLETED
  })
  if (completedRecords.length) {
    const last = completedRecords[completedRecords.length - 1]
    const lastTask = last.taskId ? getQcTaskById(last.taskId) : null
    const result = lastTask?.qcResult || last.qcResult || ''
    const passed = result === QC_TASK_RESULT.PASS || result === '合格'
    if (passed) {
      return { ok: false, message: '该物料上次化验已通过，无需再次发起' }
    }
  }
  if (
    isAssaySchemeHardGate(scheme) &&
    records.some((row) => {
      const prev = getQcTaskById(row.taskId)
      const status = prev?.qcStatus || row.qcStatus || ''
      return status === QC_TASK_STATUS.COMPLETED
    })
  ) {
    return { ok: false, message: '硬门禁仅可发起一次' }
  }

  const item = selectedProfile
  const itemCode = item?.code || selectedItemId || ''
  const itemName = item?.name || ''
  const unit = item?.inventoryUnit || item?.unit || order.unit || 'kg'
  const qty =
    Number(inspectQty) > 0
      ? Number(inspectQty)
      : Math.max(1, Number((Number(order.qty) * 0.01).toFixed(3)) || 1)

  const bizScope = scheme.bizScope || '生产过程检'
  // 工序不钉模板：一律按业务类型 + 物料 + 工序匹配
  const matched = matchQcTemplate({
    bizScope,
    itemCode,
    processCode: step.processCode || '',
    processName: step.name || step.processName || '',
    assayType: scheme.assayType || '',
  })
  if (!matched.ok) {
    return { ok: false, message: matched.message || `未匹配到${bizScope}模板` }
  }
  const template = matched.template
  const matchSource = matched.matchSource
  if (!template || template.status === '停用') {
    return { ok: false, message: `未匹配到可用的${bizScope}模板` }
  }

  const sheetConclusionOptionItems = normalizeSheetConclusionOptionItems(
    template.sheetConclusionOptionItems,
  )
  const line = createQcTaskLineItem({
    sourceLineId: `batch-step-${order.id}-${step.stepNo}-${scheme.id}-${Date.now()}`,
    itemCode,
    itemName,
    unit,
    receiptQty: Number(order.qty) || qty,
    inspectQty: qty,
    templateId: template.id,
    templateCode: template.code,
    templateName: template.name,
    templateMatchSource: matchSource || 'process_scheme',
    templateFields: cloneTemplateFieldsSnapshot(
      template.fields,
      sheetConclusionOptionItems,
      bizScope,
    ),
    sheetPassRule: normalizeSheetPassRule(template.sheetPassRule),
    sheetConclusionOptionItems,
    inspectMethod:
      resolveInspectMethodFromTemplate({ ...template, bizScope }) ||
      defaultInspectMethodForBizScope(bizScope),
  })
  const summary = summarizeTaskTemplates([line])
  const task = addQcTask({
    bizScope,
    sourceType: 'batch_instruction',
    sourceDocId: order.id,
    sourceDocNo: order.batchNo,
    workOrderNo: order.batchNo,
    workOrderId: order.id,
    processCode: step.processCode || '',
    processName: step.name || '',
    processIndex: step.stepNo,
    scheduleBatchId: order.id,
    scheduleBatchNo: order.batchNo,
    itemId: selectedItemId,
    itemCode,
    itemName,
    unit,
    processRouteName: order.equipmentRoute?.routeName || order.formulaName || '',
    scheduleQty: Number(order.qty) || null,
    assaySchemeId: scheme.id,
    assaySchemeName: scheme.name,
    assayType: scheme.assayType || '',
    hardGate: isAssaySchemeHardGate(scheme),
    sampleLocation: String(sampleLocation || '').trim(),
    remark: `批次 ${order.batchNo} · 步骤 ${step.stepNo} ${step.name || ''} · ${scheme.name}`,
    multiTemplate: summary.multiTemplate,
    templateId: summary.templateId,
    templateCode: summary.templateCode,
    templateName: summary.templateName,
    templateFields: summary.templateFields,
    inspectMethod:
      summary.inspectMethod || line.inspectMethod || defaultInspectMethodForBizScope(bizScope),
    lineItems: [line],
    qcStatus: QC_TASK_STATUS.PENDING,
  })
  attachStepQc(order.id, step.stepNo, task, scheme)
  return { ok: true, task, created: true }
}

const OUTPUT_INBOUND_ASSAY_SCOPES = new Set(['成品检'])

/**
 * 产出确认后按勾选生成产出化验单（仅成品检）。
 * 口径：每个产出库存批各自一张检单（按 outputBatchId / outputId 绑定）；不再跨多次过账共用。
 * 同一产出批已有未终止检单时幂等返回，避免双击重复建。
 * 过程检在工序化验清单发起；出厂化验走销售出库/发货。
 */
export function createOutputInboundQc({
  orderId,
  stepNo,
  itemId,
  role,
  inspectQty,
  bizScope = '成品检',
  outputBatchId = '',
  outputId = '',
  outputBatchNo = '',
} = {}) {
  let getBatchOrder
  let attachOutputInboundQc
  try {
    ;({ getBatchOrder, attachOutputInboundQc } = require('@/store/batchInstructionStore'))
  } catch {
    return { ok: false, message: '批次指令模块不可用' }
  }
  const order = getBatchOrder(orderId)
  if (!order) return { ok: false, message: '批次指令不存在' }
  if (order.status !== 'running') return { ok: false, message: '请先下发批次指令后再化验' }
  if (!OUTPUT_INBOUND_ASSAY_SCOPES.has(bizScope)) {
    return { ok: false, message: '产出过账仅支持产出化验' }
  }
  const step = (order.routeSnapshot || []).find((s) => Number(s.stepNo) === Number(stepNo))
  if (!step) return { ok: false, message: '步骤不存在' }
  const output = (order.expectedOutputs || []).find(
    (line) => line.itemId === itemId && line.role === role,
  )
  if (!output) return { ok: false, message: '该物料不在本配方产出里' }

  const batchKey = String(outputBatchId || '').trim()
  const outKey = String(outputId || '').trim()
  const batchNoText = String(outputBatchNo || '').trim()
  if (batchKey || outKey) {
    const existing = [...(order.outputQcRecords || [])].reverse().find((row) => {
      if (row.itemId !== itemId || row.role !== role) return false
      if (Number(row.stepNo) !== Number(step.stepNo)) return false
      if ((row.bizScope || '成品检') !== bizScope) return false
      if (batchKey && String(row.outputBatchId || '') === batchKey) return true
      if (outKey && String(row.outputId || '') === outKey) return true
      return false
    })
    if (existing) {
      const prev = resolveQcTask(existing.taskId, existing.qcNo)
      if (prev && prev.qcStatus !== QC_TASK_STATUS.CANCELLED) {
        return { ok: true, task: prev, created: false }
      }
    }
  }

  const item = resolveBatchItemProfile(itemId)
  const itemCode = item?.code || itemId || ''
  const itemName = item?.name || ''
  const unit = item?.inventoryUnit || item?.unit || order.unit || 'kg'
  const planned = Number(output.qty) > 0 ? Number(output.qty) : 1
  const processAssay = isProcessAssayBizScope(bizScope)
  const sampleDefault = Math.max(0.1, Number((planned * 0.01).toFixed(3)))
  const qty = Number(inspectQty) > 0 ? Number(inspectQty) : processAssay ? sampleDefault : planned
  const assayType = bizScope === '成品检' ? 'finished' : ''
  const matched = matchQcTemplate({
    bizScope,
    itemCode,
    processCode: step.processCode || '',
    processName: step.name || step.processName || '',
    assayType,
  })
  if (!matched.ok || !matched.template || matched.template.status === '停用') {
    return { ok: false, message: matched.message || `未匹配到可用的${bizScope}模板` }
  }
  const template = matched.template
  const sheetConclusionOptionItems = normalizeSheetConclusionOptionItems(
    template.sheetConclusionOptionItems,
  )
  const bindKey = batchKey || outKey || `${Date.now()}`
  const line = createQcTaskLineItem({
    sourceLineId: `batch-output-${order.id}-${step.stepNo}-${role}-${bizScope}-${itemId}-${bindKey}`,
    itemCode,
    itemName,
    unit,
    receiptQty: planned,
    inspectQty: qty,
    templateId: template.id,
    templateCode: template.code,
    templateName: template.name,
    templateMatchSource: matched.matchSource || 'single',
    templateFields: cloneTemplateFieldsSnapshot(
      template.fields,
      sheetConclusionOptionItems,
      bizScope,
    ),
    sheetPassRule: normalizeSheetPassRule(template.sheetPassRule),
    sheetConclusionOptionItems,
    inspectMethod:
      resolveInspectMethodFromTemplate({ ...template, bizScope }) ||
      defaultInspectMethodForBizScope(bizScope),
  })
  const summary = summarizeTaskTemplates([line])
  const roleText = OUTPUT_ROLE_LABEL[role] || '产出'
  const outBatchHint = batchNoText ? ` · 产出批 ${batchNoText}` : ''
  const task = addQcTask({
    bizScope,
    sourceType: 'batch_output',
    sourceDocId: order.id,
    sourceDocNo: order.batchNo,
    workOrderNo: order.batchNo,
    workOrderId: order.id,
    processCode: step.processCode || '',
    processName: step.name || '',
    processIndex: step.stepNo,
    scheduleBatchId: order.id,
    scheduleBatchNo: order.batchNo,
    itemCode,
    itemName,
    unit,
    processRouteName: order.equipmentRoute?.routeName || order.formulaName || '',
    scheduleQty: planned,
    assayType,
    assaySchemeName: bizScope,
    remark: `批次 ${order.batchNo}${outBatchHint} · ${roleText} ${itemName || itemCode} · ${bizScope}`,
    multiTemplate: summary.multiTemplate,
    templateId: summary.templateId,
    templateCode: summary.templateCode,
    templateName: summary.templateName,
    templateFields: summary.templateFields,
    inspectMethod:
      summary.inspectMethod || line.inspectMethod || defaultInspectMethodForBizScope(bizScope),
    lineItems: [line],
    qcStatus: QC_TASK_STATUS.PENDING,
  })
  attachOutputInboundQc(order.id, {
    role,
    itemId,
    stepNo: step.stepNo,
    bizScope,
    assayType,
    schemeName: task.assaySchemeName || template.name || bizScope,
    templateName: task.templateName || template.name || '',
    templateCode: task.templateCode || template.code || '',
    hardGate: true,
    taskId: task.id,
    qcNo: task.qcNo,
    qcStatus: task.qcStatus,
    outputBatchId: batchKey,
    outputId: outKey,
    outputBatchNo: batchNoText,
  })
  return { ok: true, task, created: true }
}

/** 打开录入页时记录录入端；状态保持「待质检」，提交后变为「已完成」 */
export function startQcTaskInspection(id, { entryChannel = 'web' } = {}) {
  const row = getQcTaskById(id)
  if (!row) return { ok: false, message: '质检任务不存在' }
  if (row.qcStatus === QC_TASK_STATUS.CANCELLED) {
    return { ok: false, message: '已终止任务不可检验' }
  }
  if (row.qcStatus === QC_TASK_STATUS.COMPLETED) {
    return { ok: false, message: '任务已完成' }
  }
  // 兼容历史「检验中」数据
  if (row.qcStatus === '检验中' || row.qcStatus === '检测中') {
    row.qcStatus = QC_TASK_STATUS.PENDING
  }
  if (row.qcStatus === QC_TASK_STATUS.PENDING) {
    row.entryChannel = entryChannel
    row.updatedAt = dayjs().format('YYYY-MM-DD HH:mm:ss')
  }
  return { ok: true, task: row }
}

export function canInspectQcTask(task) {
  if (!task) return false
  const status = normalizeQcTaskStatus(task.qcStatus)
  return status === QC_TASK_STATUS.PENDING
}

/** 质检单回写入库单号 */
export function attachQcTaskInboundOrder(id, { inboundOrderNo, inboundOrderId } = {}) {
  const row = getQcTaskById(id)
  if (!row) return null
  const nos = String(row.inboundOrderNo || '')
    .split(/[、,，]/)
    .map((s) => s.trim())
    .filter(Boolean)
  const nextNo = String(inboundOrderNo || '').trim()
  if (nextNo && !nos.includes(nextNo)) nos.push(nextNo)
  const ids = new Set(row.inboundOrderIds || [])
  if (inboundOrderId) ids.add(inboundOrderId)
  if (row.inboundOrderId) ids.add(row.inboundOrderId)
  Object.assign(row, {
    inboundOrderNo: nos.join('、'),
    inboundOrderId: inboundOrderId || row.inboundOrderId || [...ids][0] || '',
    inboundOrderIds: [...ids],
    updatedAt: dayjs().format('YYYY-MM-DD HH:mm:ss'),
  })
  return row
}

/** 质检单回写返工单号 */
export function attachQcTaskReworkOrder(id, { reworkOrderNo, reworkOrderId } = {}) {
  const row = getQcTaskById(id)
  if (!row) return null
  const nos = String(row.reworkOrderNo || '')
    .split(/[、,，]/)
    .map((s) => s.trim())
    .filter(Boolean)
  const nextNo = String(reworkOrderNo || '').trim()
  if (nextNo && !nos.includes(nextNo)) nos.push(nextNo)
  Object.assign(row, {
    reworkOrderNo: nos.join('、'),
    reworkOrderId: reworkOrderId || row.reworkOrderId || '',
    updatedAt: dayjs().format('YYYY-MM-DD HH:mm:ss'),
  })
  return row
}

export const QC_TASK_STATUS_OPTIONS = Object.values(QC_TASK_STATUS)

export function filterQcTasks(list = [], filters = {}) {
  const qcNo = String(filters.qcNo || '').trim()
  const itemCode = String(filters.itemCode || '').trim()
  const itemName = String(filters.itemName || '').trim()
  const sourceDocNo = String(filters.sourceDocNo || '').trim()
  const workOrderNo = String(filters.workOrderNo || '').trim()
  const batchNo = String(filters.batchNo || '').trim()
  const processName = String(filters.processName || '').trim()
  const assayType = String(filters.assayType || '').trim()

  return (list || []).filter((row) => {
    if (filters.bizScope && row.bizScope !== filters.bizScope) return false
    if (filters.qcStatus && row.qcStatus !== filters.qcStatus) return false
    if (filters.qcResult && row.qcResult !== filters.qcResult) return false
    if (assayType && String(row.assayType || '').trim() !== assayType) return false
    if (qcNo && !(row.qcNo || '').includes(qcNo)) return false
    if (itemCode && !(row.itemCode || '').includes(itemCode)) return false
    if (itemName && !(row.itemName || '').includes(itemName)) return false
    if (sourceDocNo && !(row.sourceDocNo || '').includes(sourceDocNo)) return false
    if (workOrderNo && !(row.workOrderNo || '').includes(workOrderNo)) return false
    if (processName && !(row.processName || '').includes(processName)) return false
    if (batchNo) {
      const text = [row.scheduleBatchNo, row.sourceDocNo, row.workOrderNo]
        .map((v) => String(v || ''))
        .join(' ')
      if (!text.includes(batchNo)) return false
    }
    return true
  })
}

export function cancelQcTasks(ids = []) {
  let count = 0
  ;(ids || []).forEach((id) => {
    const row = getQcTaskById(id)
    if (!row) return
    if (row.qcStatus === QC_TASK_STATUS.COMPLETED) return
    if (row.qcStatus === QC_TASK_STATUS.CANCELLED) return
    row.qcStatus = QC_TASK_STATUS.CANCELLED
    row.updatedAt = dayjs().format('YYYY-MM-DD HH:mm:ss')
    count += 1
  })
  return { ok: true, count }
}

/** 手动创建质检任务 */
export function createManualQcTask(payload = {}) {
  const bizScope = payload.bizScope || '来料质检'
  const itemCode = String(payload.itemCode || '').trim()
  if (!itemCode) return { ok: false, message: '请输入物料编码' }

  const inspectQty = Number(payload.inspectQty)
  if (!Number.isFinite(inspectQty) || inspectQty <= 0) {
    return { ok: false, message: '检验数量须大于 0' }
  }

  const built = buildQcTaskFromTemplateMatch({
    bizScope,
    templateCode: payload.templateCode,
    itemCode,
    inspectMethod: payload.inspectMethod,
    sourceType: payload.sourceType || 'manual',
    sourceDocId: payload.sourceDocId || '',
    sourceDocNo: payload.sourceDocNo || '',
    workOrderNo: payload.workOrderNo || '',
    workOrderId: payload.workOrderId || '',
    processCode: payload.processCode || '',
    processName: payload.processName || '',
    itemName: payload.itemName || '',
    specModel: payload.specModel || '',
    unit: payload.unit || '件',
    remark: payload.remark || '',
    lineItems: [
      createQcTaskLineItem({
        sourceLineId: payload.sourceLineId,
        itemCode,
        itemName: payload.itemName || '',
        specModel: payload.specModel || '',
        unit: payload.unit || '件',
        inspectQty,
      }),
    ],
  })
  if (!built.ok) return { ok: false, message: built.message || '创建失败' }

  const task = addQcTask(built.task)
  return { ok: true, task }
}

/**
 * 收货单生成质检单（一单多行；每行独立匹配并冻结质检模板）
 * 支持来料质检 / 外协回货检
 * @param {{ receipt, lineIds?: string[], qcNo?: string, remark?: string, bizScope?: string, sourceType?: string }} payload
 */
export function createInboundQcFromReceipt(payload = {}) {
  const receipt = payload.receipt
  if (!receipt?.id) return { ok: false, message: '收货单无效' }

  const bizScope = payload.bizScope || '来料质检'
  const sourceType =
    payload.sourceType || (bizScope === '外协回货检' ? 'outsourcing_receipt' : 'purchase_receipt')

  const allLines = receipt.lineItems || receipt.lines || []
  const lineIdSet =
    Array.isArray(payload.lineIds) && payload.lineIds.length
      ? new Set(payload.lineIds.map(String))
      : null
  const selectedLines = allLines.filter((l) => {
    if (!l) return false
    if (lineIdSet && !lineIdSet.has(String(l.id))) return false
    return (Number(l.receiptQty) || Number(l.qty) || 0) > 0
  })
  if (!selectedLines.length) return { ok: false, message: '请至少保留一行质检清单' }

  const customNo = String(payload.qcNo || '').trim()
  if (customNo) {
    const dup = qcTaskState.tasks.find((t) => t.qcNo === customNo)
    if (dup) return { ok: false, message: '质检单号已存在' }
  }

  const boundLines = []
  for (const line of selectedLines) {
    const bound = bindQcLineTemplate(
      {
        sourceLineId: line.id,
        itemCode: line.itemCode || line.productCode || '',
        itemName: line.itemName || line.productName || '',
        productCode: line.productCode || line.itemCode || '',
        productName: line.productName || line.itemName || '',
        specModel: line.specModel || '',
        material: line.material || line.materialGrade || '',
        variantSummary: line.variantSummary || '',
        categoryCode: line.categoryCode || '',
        categoryKey: line.categoryKey || '',
        unit: line.unit || '件',
        purchaseQty: line.purchaseQty ?? line.planQty,
        receiptQty: line.receiptQty ?? line.qty,
        receivingWarehouse: line.receivingWarehouse || line.warehouse || '',
        inboundQcRequirement: line.inboundQcRequirement || '',
        inspectQty:
          Number(line.inspectQty) > 0
            ? Number(line.inspectQty)
            : Number(line.receiptQty ?? line.qty) || 0,
      },
      { bizScope },
    )
    if (!bound.ok) return { ok: false, message: bound.message || '模板匹配失败' }
    boundLines.push(bound.line)
  }

  const first = boundLines[0]
  const summary = summarizeTaskTemplates(boundLines)
  const task = createQcTask({
    bizScope,
    sourceType,
    sourceDocId: receipt.id,
    sourceDocNo: receipt.receiptNo || '',
    itemCode: first.itemCode || '',
    itemName: first.itemName || '',
    specModel: first.specModel || '',
    unit: first.unit || '件',
    supplier: receipt.supplier || '',
    creator: receipt.purchaser || receipt.creator || 'admin1',
    remark: payload.remark || '',
    multiTemplate: summary.multiTemplate,
    templateId: summary.templateId,
    templateCode: summary.templateCode,
    templateName: summary.templateName,
    templateFields: summary.templateFields,
    inspectMethod: summary.inspectMethod || first.inspectMethod || '抽检',
    lineItems: boundLines,
    qcStatus: QC_TASK_STATUS.PENDING,
    qcNo: customNo || undefined,
  })

  const saved = addQcTask(task)
  return { ok: true, task: saved }
}

/** @deprecated 使用 createInboundQcFromReceipt；保留兼容采购收货入口 */
export function createIncomingQcFromReceipt(payload = {}) {
  return createInboundQcFromReceipt({
    ...payload,
    bizScope: '来料质检',
    sourceType: 'purchase_receipt',
  })
}

/** 外协收货生成外协回货检质检单 */
export function createOutsourcingQcFromReceipt(payload = {}) {
  return createInboundQcFromReceipt({
    ...payload,
    bizScope: '外协回货检',
    sourceType: 'outsourcing_receipt',
  })
}

export function sumTaskInspectQty(task) {
  const lines = task?.lineItems || []
  if (!lines.length) return 0
  return lines.reduce((s, l) => s + (Number(l.inspectQty) || 0), 0)
}

export function buildQcTaskFromTemplateMatch({
  bizScope,
  templateCode,
  itemCode,
  categoryCode,
  processCode,
  processName,
  ...rest
}) {
  const matched = matchQcTemplate({
    bizScope,
    templateCode,
    itemCode,
    categoryCode,
    processCode,
    processName,
  })
  if (!matched.ok) return { ok: false, message: matched.message || '未匹配到模板' }
  const template = matched.template
  const task = createQcTask({
    ...rest,
    bizScope,
    processCode,
    processName,
    template,
    templateCode: template.code,
    inspectMethod:
      rest.inspectMethod ||
      resolveInspectMethodFromTemplate(template) ||
      defaultInspectMethodForBizScope(template?.bizScope || rest.bizScope),
  })
  return { ok: true, task, matchSource: matched.matchSource }
}
