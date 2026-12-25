import { reactive, watch } from 'vue'

const STORAGE_KEY = 'i_doms_business_rules'

export const PRODUCTION_MODE_OPTIONS = [
  { value: 'standard', label: '标准模式' },
  { value: 'minimal', label: '极简报工' },
  { value: 'minimal_salary', label: '下发即报工' },
]

/** 极简报工下的报工方式（互斥） */
export const MINIMAL_REPORT_TYPE_OPTIONS = [
  { value: 'quick', label: '快速报工' },
  { value: 'task', label: '任务报工' },
]

export const PRODUCTION_MODE_DESCRIPTIONS = {
  standard:
    '完整生产流程：工单下发 → 任务领取 → 报工 → 审核 → 工时核算 → 工资推送。工序是否按时序放开由功能参数「工序任务时序下发」控制。',
  minimal:
    '简化报工确认环节，保留现场报工数据采集。选择下方报工方式后，小程序与 Web 工序报工仅启用对应入口。',
  minimal_salary: '工单下发后自动视为已报工，跳过现场报工与确认环节。',
}

export const MINIMAL_REPORT_TYPE_DESCRIPTIONS = {
  quick:
    '适用于无固定工单或临时加工场景。工人无需领取工单任务，直接选择产品与工序即可提交报工，流程最短，适合小批量、零散生产。',
  task: '适用于按工单有序生产的场景。工人须先领取工单下发的工序任务，再按任务报工，报工数据与工单进度、工序计划自动关联，便于追溯与统计。',
}

export const BASIS_CALC_MODES = {
  CONTENT: 'content',
  MOISTURE: 'moisture',
  CONCENTRATION: 'concentration',
}

export const BASIS_CALC_MODE_OPTIONS = [
  { value: BASIS_CALC_MODES.CONTENT, label: '按含量' },
  { value: BASIS_CALC_MODES.MOISTURE, label: '按水分' },
  { value: BASIS_CALC_MODES.CONCENTRATION, label: '按浓度' },
]

export const BUSINESS_RULE_CATEGORIES = [
  {
    key: 'production',
    label: '生产',
    description: '生产模式与报工入口。',
  },
  {
    key: 'basis',
    label: '核算',
    description: '投料折算、合并入库和发货结算共用一种核算方式。上线前定好，全企业只选一种。',
  },
]

export const BUSINESS_RULE_ROWS = [
  {
    key: 'productionMode',
    category: 'production',
    scenario: '生产模式',
  },
  {
    key: 'basisCalcMode',
    category: 'basis',
    scenario: '核算方式',
  },
]

function loadFromStorage() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw)
      if (parsed && typeof parsed === 'object') return parsed
    }
  } catch {
    /* ignore */
  }
  return null
}

function persist() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(businessRuleState.rules))
}

export const businessRuleState = reactive({
  rules: normalizeRules(loadFromStorage()),
})

function normalizeRules(raw) {
  const rules = raw && typeof raw === 'object' ? raw : {}
  const mode = BASIS_CALC_MODE_OPTIONS.some((item) => item.value === rules.basisCalcMode)
    ? rules.basisCalcMode
    : BASIS_CALC_MODES.CONTENT
  const unit = String(rules.basisConcentrationUnit || '').trim() || 'g/L'
  return {
    productionMode: PRODUCTION_MODE_OPTIONS.some((item) => item.value === rules.productionMode)
      ? rules.productionMode
      : 'standard',
    minimalReportType: MINIMAL_REPORT_TYPE_OPTIONS.some(
      (item) => item.value === rules.minimalReportType,
    )
      ? rules.minimalReportType
      : 'task',
    basisCalcMode: mode,
    basisSourceFieldCode: String(rules.basisSourceFieldCode || '').trim(),
    basisConcentrationUnit: unit,
  }
}

export function saveBusinessRules() {
  persist()
  return { ok: true }
}

export function getBusinessRuleCategoryGroups() {
  return BUSINESS_RULE_CATEGORIES.map((cat) => ({
    ...cat,
    rows: BUSINESS_RULE_ROWS.filter((row) => row.category === cat.key).map((row) => ({
      ...row,
      description: businessRuleDescription(row.key),
    })),
  })).filter((cat) => cat.rows.length > 0)
}

function businessRuleDescription(key) {
  if (key === 'productionMode') {
    const mode = getProductionMode()
    if (mode === 'minimal') {
      return MINIMAL_REPORT_TYPE_DESCRIPTIONS[getMinimalReportType()] || ''
    }
    return PRODUCTION_MODE_DESCRIPTIONS[mode] || ''
  }
  if (key === 'basisCalcMode') return basisCalcModeDescription()
  return ''
}

export function getBasisCalcMode() {
  const mode = businessRuleState.rules.basisCalcMode
  return BASIS_CALC_MODE_OPTIONS.some((item) => item.value === mode)
    ? mode
    : BASIS_CALC_MODES.CONTENT
}

export function setBasisCalcMode(mode) {
  const hit = BASIS_CALC_MODE_OPTIONS.find((item) => item.value === mode)
  if (!hit) return { ok: false, message: '无效的核算方式' }
  businessRuleState.rules.basisCalcMode = mode
  return { ok: true }
}

export function getBasisSourceFieldCode() {
  return String(businessRuleState.rules.basisSourceFieldCode || '').trim()
}

export function setBasisSourceFieldCode(code) {
  businessRuleState.rules.basisSourceFieldCode = String(code || '').trim()
  return { ok: true }
}

export function getBasisConcentrationUnit() {
  return String(businessRuleState.rules.basisConcentrationUnit || '').trim() || 'g/L'
}

export function setBasisConcentrationUnit(unit) {
  businessRuleState.rules.basisConcentrationUnit = String(unit || '').trim() || 'g/L'
  return { ok: true }
}

export function basisCalcModeDescription() {
  const mode = getBasisCalcMode()
  if (mode === BASIS_CALC_MODES.MOISTURE) {
    return '开了按水分折算时，投料量是该水分下的毛重。现场指导量 = 剩余理论 × (1−假定水分) ÷ (1−当前水分)。发货结算重量 = 过磅净重 × (1 − 水分)。合并时水分规则见功能参数「待合并入库水分」。取值检验项只决定化验完把哪个实测值写入这个数。'
  }
  if (mode === BASIS_CALC_MODES.CONCENTRATION) {
    return `开了按浓度折算时，投料量是该浓度下的量。现场指导量 = 剩余理论 × 假定浓度 ÷ 当前浓度。发货按有效量结算：有效量 = 体积 × 浓度。单位 ${getBasisConcentrationUnit()}。合并时浓度规则见功能参数「待合并入库浓度」。`
  }
  return '开了按含量折算时，投料量是该假定含量下的毛重。现场指导量 = 剩余理论量 × 假定含量 ÷ 当前含量。发货按含量比基准高几档、低几档加减价。合并时含量规则见功能参数「待合并入库含量」。'
}

export function basisFeedFormulaText() {
  const mode = getBasisCalcMode()
  if (mode === BASIS_CALC_MODES.MOISTURE) {
    return '（投料量或基准批量×配比）×(1+损耗)，这个毛重对应所填水分。现场指导量 = 剩余理论 × (1−假定水分) ÷ (1−当前水分)'
  }
  if (mode === BASIS_CALC_MODES.CONCENTRATION) {
    return `（投料量或基准批量×配比）×(1+损耗)，这个量对应所填浓度。现场指导量 = 剩余理论 × 假定浓度 ÷ 当前浓度`
  }
  return '（投料量或基准批量×配比）×(1+损耗)，这个毛重对应所填含量。现场指导量 = 剩余理论 × 假定含量 ÷ 当前含量'
}

watch(
  () => businessRuleState.rules,
  () => persist(),
  { deep: true },
)

export function getProductionMode() {
  return businessRuleState.rules.productionMode || 'standard'
}

export function setProductionMode(mode) {
  const hit = PRODUCTION_MODE_OPTIONS.find((item) => item.value === mode)
  if (!hit) return { ok: false, message: '无效的生产模式' }
  businessRuleState.rules.productionMode = mode
  if (mode === 'minimal' && !businessRuleState.rules.minimalReportType) {
    businessRuleState.rules.minimalReportType = 'task'
  }
  return { ok: true }
}

export function getMinimalReportType() {
  return businessRuleState.rules.minimalReportType || 'task'
}

export function setMinimalReportType(type) {
  const hit = MINIMAL_REPORT_TYPE_OPTIONS.find((item) => item.value === type)
  if (!hit) return { ok: false, message: '无效的报工方式' }
  businessRuleState.rules.minimalReportType = type
  return { ok: true }
}

export function isMinimalReportMode() {
  return getProductionMode() === 'minimal'
}

/**
 * 工序任务是否并行下发（不做串行锁定）
 * - 极简报工：始终并行
 * - 其他：由功能参数「工序任务时序下发」控制；关闭=并行，开启=时序
 */
export function isParallelTaskDispatch() {
  if (isMinimalReportMode()) return true
  const { isSequentialProcessTaskEnabled } = require('@/store/functionParamStore')
  return !isSequentialProcessTaskEnabled()
}

export function isQuickReportEnabled() {
  if (getProductionMode() === 'standard') return true
  if (getProductionMode() === 'minimal') return getMinimalReportType() === 'quick'
  return false
}

export function isTaskReportEnabled() {
  if (getProductionMode() === 'standard') return true
  if (getProductionMode() === 'minimal') return getMinimalReportType() === 'task'
  return false
}

export function isMinimalSalaryMode() {
  return getProductionMode() === 'minimal_salary'
}

export function getProductionModeLabel(mode = getProductionMode()) {
  return PRODUCTION_MODE_OPTIONS.find((item) => item.value === mode)?.label || '标准模式'
}
