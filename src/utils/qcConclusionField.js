import { QC_TASK_RESULT } from '@/constants/qcTaskResult'

/**
 * 默认结论选项文案（流程 MES）
 * 放行 / 不放行 / 偏差放行 / 待复检；不用离散「合格/让步/部分」
 */
export const QC_CONCLUSION_PASS_OPTION = '放行'
export const QC_CONCLUSION_FAIL_OPTION = '不放行'
export const QC_CONCLUSION_CONCESSION_OPTION = '偏差放行'
export const QC_CONCLUSION_RECHECK_OPTION = '待复检'
/** @deprecated 离散遗留，不再进默认项 */
export const QC_CONCLUSION_PARTIAL_OPTION = '部分放行'

export const QC_CONCLUSION_FIELD_CODE = 'QC_CONCLUSION'
export const QC_INSPECT_METHOD_FIELD_CODE = 'QC_INSPECT_METHOD'
/** 指标库别名：过程/产出侧「化验方式」，模板内仍规范为 QC_INSPECT_METHOD */
export const QC_ASSAY_METHOD_FIELD_CODE = 'QC_ASSAY_METHOD'
export const QC_INSPECT_QTY_FIELD_CODE = 'QC_INSPECT_QTY'
/** 指标库别名：过程/产出侧「取样量」，模板内仍规范为 QC_INSPECT_QTY */
export const QC_SAMPLE_QTY_FIELD_CODE = 'QC_SAMPLE_QTY'
export const QC_INSPECT_REMARK_FIELD_CODE = 'QC_INSPECT_REMARK'

/** 来料 / 外协：按件或按批收货 */
export const LOT_INSPECT_METHODS = ['抽检', '全检']
/** 过程检 / 产出化验 / 出厂化验：取样代表整批，结论不按样品拆件 */
export const PROCESS_INSPECT_METHODS = ['取样送检', '在线检测', '留样复验']

export function isProcessAssayBizScope(bizScope) {
  return bizScope === '生产过程检' || bizScope === '成品检'
}

/** 使用「化验方式 + 取样量」槽位的业务类型（过程 / 成品 / 出厂） */
export function usesAssayInspectFields(bizScope) {
  return isProcessAssayBizScope(bizScope) || bizScope === '出厂质检'
}

export function inspectMethodsForBizScope(bizScope) {
  return usesAssayInspectFields(bizScope) ? [...PROCESS_INSPECT_METHODS] : [...LOT_INSPECT_METHODS]
}

export function defaultInspectMethodForBizScope(bizScope) {
  return usesAssayInspectFields(bizScope) ? '取样送检' : '抽检'
}

/** 来料/外协叫质检方式；过程/产出/出厂叫化验方式（同一系统槽位） */
export function inspectMethodFieldName(bizScope) {
  return usesAssayInspectFields(bizScope) ? '化验方式' : '质检方式'
}

export function inspectQtyFieldName(bizScope) {
  return usesAssayInspectFields(bizScope) ? '取样量' : '质检数量'
}

function resolveInspectMethodOptions(partial = {}) {
  const given = Array.isArray(partial.options)
    ? partial.options.map((o) => String(o).trim()).filter(Boolean)
    : []
  if (!partial.bizScope) return given.length ? given : [...LOT_INSPECT_METHODS]
  const catalog = inspectMethodsForBizScope(partial.bizScope)
  if (!given.length) return catalog
  const other = usesAssayInspectFields(partial.bizScope)
    ? LOT_INSPECT_METHODS
    : PROCESS_INSPECT_METHODS
  if (given.every((o) => other.includes(o))) return catalog
  return given
}

/** 结论选项可映射的任务结果 */
export const QC_CONCLUSION_RESULT_OPTIONS = [
  { label: '质检通过', value: QC_TASK_RESULT.PASS },
  { label: '质检不通过', value: QC_TASK_RESULT.FAIL },
  { label: '部分通过', value: QC_TASK_RESULT.PARTIAL },
]

const CONCLUSION_MAP_RESULTS = new Set([
  QC_TASK_RESULT.PASS,
  QC_TASK_RESULT.FAIL,
  QC_TASK_RESULT.PARTIAL,
])

/** 默认结论选项（放行/不放行不可删；偏差放行、待复检可删） */
export const DEFAULT_CONCLUSION_OPTION_ITEMS = [
  { value: QC_CONCLUSION_PASS_OPTION, result: QC_TASK_RESULT.PASS, locked: true },
  { value: QC_CONCLUSION_FAIL_OPTION, result: QC_TASK_RESULT.FAIL, locked: true },
  { value: QC_CONCLUSION_CONCESSION_OPTION, result: QC_TASK_RESULT.PASS, locked: false },
  { value: QC_CONCLUSION_RECHECK_OPTION, result: QC_TASK_RESULT.FAIL, locked: false },
]

/** 不可删除的结论文案（含历史合格*） */
export const LOCKED_CONCLUSION_OPTION_VALUES = new Set([
  QC_CONCLUSION_PASS_OPTION,
  QC_CONCLUSION_FAIL_OPTION,
  '合格',
  '合格放行',
  '不合格',
])

const DELETABLE_CONCLUSION_PRESETS = new Set([
  QC_CONCLUSION_CONCESSION_OPTION,
  QC_CONCLUSION_RECHECK_OPTION,
  QC_CONCLUSION_PARTIAL_OPTION,
  '让步放行',
  '让步合格',
  '部分合格',
  '部分放行',
  '需复检',
  '待复检',
])

export const PRESET_CONCLUSION_OPTION_VALUES = new Set([
  ...DEFAULT_CONCLUSION_OPTION_ITEMS.map((o) => o.value),
  '合格',
  '合格放行',
  '不合格',
  '让步合格',
  '让步放行',
  '部分合格',
  '部分放行',
  '需复检',
])

/** locked = 不可删除；文案仍可改。偏差放行/待复检可删。 */
export function isLockedConclusionOption(item = {}) {
  if (item?.locked === true) return true
  const v = String(item?.value || '').trim()
  if (DELETABLE_CONCLUSION_PRESETS.has(v)) return false
  return LOCKED_CONCLUSION_OPTION_VALUES.has(v)
}

const PASS_VALUES = new Set([
  QC_CONCLUSION_PASS_OPTION,
  QC_CONCLUSION_CONCESSION_OPTION,
  '合格',
  '合格放行',
  '让步合格',
  '让步放行',
  '通过',
  '质检通过',
  'OK',
  'PASS',
  'pass',
  'ok',
])
const FAIL_VALUES = new Set([
  QC_CONCLUSION_FAIL_OPTION,
  QC_CONCLUSION_RECHECK_OPTION,
  '不合格',
  '待复检',
  '需复检',
  '不通过',
  '质检不通过',
  'NG',
  'FAIL',
  'fail',
  'ng',
])
const PARTIAL_VALUES = new Set([
  QC_CONCLUSION_PARTIAL_OPTION,
  '部分合格',
  '部分通过',
  QC_TASK_RESULT.PARTIAL,
  'PARTIAL',
  'partial',
])

function guessResultForLabel(label) {
  const v = String(label || '').trim()
  if (!v) return QC_TASK_RESULT.PASS
  if (
    PARTIAL_VALUES.has(v) ||
    v.includes('部分合格') ||
    v.includes('部分通过') ||
    v.includes('部分放行')
  ) {
    return QC_TASK_RESULT.PARTIAL
  }
  // 「不放行」须先于「放行」判断
  if (
    FAIL_VALUES.has(v) ||
    v === '不放行' ||
    v.includes('不合格') ||
    v.includes('不通过') ||
    v.includes('复检')
  ) {
    return QC_TASK_RESULT.FAIL
  }
  if (
    PASS_VALUES.has(v) ||
    v.includes('让步') ||
    v.includes('偏差') ||
    v.includes('放行') ||
    v.includes('通过')
  ) {
    return QC_TASK_RESULT.PASS
  }
  return QC_TASK_RESULT.PASS
}

function coerceConclusionResult(result, label = '') {
  if (CONCLUSION_MAP_RESULTS.has(result)) return result
  return guessResultForLabel(label)
}

/** 判定是否为结论字段 */
export function isQcConclusionField(field = {}) {
  if (field.isConclusion === true || field.role === 'conclusion' || field.isPresetConclusion) {
    return true
  }
  const code = String(field.code || '')
    .trim()
    .toUpperCase()
  if (code === QC_CONCLUSION_FIELD_CODE) return true
  const name = String(field.name || '').trim()
  if (name === '检验结论' || name === '质检结论' || name === '质检结果') return true
  return /(_RESULT|_CONCLUSION)$/.test(code) || code === 'RESULT' || code === 'CONCLUSION'
}

/** 判定是否为系统固定「质检方式 / 化验方式」 */
export function isQcInspectMethodField(field = {}) {
  if (field.isPresetInspectMethod === true) return true
  const code = String(field.code || '')
    .trim()
    .toUpperCase()
  if (code === QC_INSPECT_METHOD_FIELD_CODE || code === QC_ASSAY_METHOD_FIELD_CODE) return true
  const name = String(field.name || '').trim()
  return name === '质检方式' || name === '化验方式'
}

/** 判定是否为系统固定「质检数量 / 取样量」 */
export function isQcInspectQtyField(field = {}) {
  if (field.isPresetInspectQty === true) return true
  const code = String(field.code || '')
    .trim()
    .toUpperCase()
  if (code === QC_INSPECT_QTY_FIELD_CODE || code === QC_SAMPLE_QTY_FIELD_CODE) return true
  const name = String(field.name || '').trim()
  return name === '质检数量' || name === '取样量'
}

/** 判定是否为系统默认「检验备注」 */
export function isQcInspectRemarkField(field = {}) {
  if (field.isPresetInspectRemark === true) return true
  const code = String(field.code || '')
    .trim()
    .toUpperCase()
  if (code === QC_INSPECT_REMARK_FIELD_CODE || code === 'QC_FIELD_REMARK') return true
  return String(field.name || '').trim() === '检验备注'
}

/** 检验项库中的系统预置项（方式/数量/备注等） */
export function isQcSystemLibraryField(field = {}) {
  if (field?.isSystem === true || field?.isSystemLibrary === true) return true
  return (
    isQcInspectMethodField(field) || isQcInspectQtyField(field) || isQcInspectRemarkField(field)
  )
}

/** 系统固定项（历史兼容）：结论仍可识别；模板侧不再强制不可删 */
export function isQcSystemFixedField(field = {}) {
  return (
    isQcInspectMethodField(field) ||
    isQcInspectQtyField(field) ||
    isQcInspectRemarkField(field) ||
    isQcConclusionField(field)
  )
}

function parseRawOptionItems(field = {}) {
  if (Array.isArray(field.optionItems) && field.optionItems.length) {
    return field.optionItems
      .map((item) => {
        if (typeof item === 'string') {
          const value = String(item).trim()
          if (!value) return null
          return { value, result: guessResultForLabel(value) }
        }
        const value = String(item?.value ?? item?.label ?? '').trim()
        if (!value) return null
        return {
          value,
          result: coerceConclusionResult(item?.result, value),
        }
      })
      .filter(Boolean)
  }

  const optionResults =
    field.optionResults && typeof field.optionResults === 'object' ? field.optionResults : {}
  const options = Array.isArray(field.options) ? field.options : []
  if (options.length) {
    return options
      .map((o) => {
        const value = String(o || '').trim()
        if (!value) return null
        return {
          value,
          result: coerceConclusionResult(optionResults[value], value),
        }
      })
      .filter(Boolean)
  }

  return []
}

const LEGACY_CONCLUSION_LABEL_MAP = {
  合格: QC_CONCLUSION_PASS_OPTION,
  合格放行: QC_CONCLUSION_PASS_OPTION,
  不合格: QC_CONCLUSION_FAIL_OPTION,
  让步合格: QC_CONCLUSION_CONCESSION_OPTION,
  让步放行: QC_CONCLUSION_CONCESSION_OPTION,
  需复检: QC_CONCLUSION_RECHECK_OPTION,
  待复检: QC_CONCLUSION_RECHECK_OPTION,
}

function migrateLegacyConclusionLabel(value) {
  const v = String(value || '').trim()
  return LEGACY_CONCLUSION_LABEL_MAP[v] || v
}

/**
 * 规范化结论选项（与检验项「人工判定」一致）：
 * - 文案可改；放行/不放行不可删除；偏差放行/待复检可删
 * - 历史默认名迁到当前流程 MES 文案；不强制补回已删项
 */
export function normalizeConclusionOptionItems(field = {}) {
  const parsed = parseRawOptionItems(field)
  if (!parsed.length) {
    return DEFAULT_CONCLUSION_OPTION_ITEMS.map((def) => ({ ...def }))
  }

  const defaultSet = new Set()
  parsed.forEach((o) => {
    const migrated = migrateLegacyConclusionLabel(o?.value)
    if (o?.isDefault && migrated) defaultSet.add(migrated)
  })
  const defVal = migrateLegacyConclusionLabel(field.defaultValue || '')
  if (defVal) defaultSet.add(defVal)

  const filled = []
  const missingDefaults = DEFAULT_CONCLUSION_OPTION_ITEMS.filter(
    (def) =>
      !parsed.some((o) => migrateLegacyConclusionLabel(o?.value) === def.value) &&
      !parsed.some((o) => String(o?.value || '').trim() === def.value),
  )
  let missingIndex = 0
  parsed.forEach((o) => {
    let value = migrateLegacyConclusionLabel(o?.value)
    let result = coerceConclusionResult(o?.result, value)
    // 空文案占位补上尚未出现的默认项（偏差放行 / 待复检）
    if (!value && missingDefaults[missingIndex]) {
      const next = missingDefaults[missingIndex]
      missingIndex += 1
      value = next.value
      result = next.result
    }
    if (!value) return
    const locked = DELETABLE_CONCLUSION_PRESETS.has(value)
      ? false
      : Boolean(o?.locked) || LOCKED_CONCLUSION_OPTION_VALUES.has(value)
    filled.push({
      value,
      result,
      locked,
      isDefault: Boolean(value && defaultSet.has(value)),
    })
  })
  return filled.length ? filled : DEFAULT_CONCLUSION_OPTION_ITEMS.map((def) => ({ ...def }))
}

export function optionItemsToOptions(optionItems = []) {
  return (optionItems || []).map((o) => o.value).filter(Boolean)
}

export function optionItemsToResultMap(optionItems = []) {
  const map = {}
  ;(optionItems || []).forEach((o) => {
    if (o?.value) map[o.value] = o.result
  })
  return map
}

/** 预设结论字段（默认启用、固定末位；选项可扩展并配置结果映射） */
export function createPresetConclusionField(partial = {}) {
  const safeItems = normalizeConclusionOptionItems(partial)
  const defaultValue =
    String(partial.defaultValue || '').trim() || safeItems.find((o) => o.isDefault)?.value || ''

  return {
    name: partial.name || '质检结果',
    enabled: partial.enabled !== false,
    placeholder: partial.placeholder || '请选择质检结果',
    defaultValue,
    format: partial.format || '',
    charLimit: partial.charLimit ?? null,
    category: partial.category || '',
    unit: partial.unit || '',
    judgeRule: partial.judgeRule || '',
    sortOrder: partial.sortOrder != null ? partial.sortOrder : 9999,
    code: QC_CONCLUSION_FIELD_CODE,
    type: 'radio',
    required: true,
    isConclusion: true,
    isPresetConclusion: true,
    isPresetField: true,
    isSystemFixed: true,
    optionItems: safeItems,
    options: optionItemsToOptions(safeItems),
    optionResults: optionItemsToResultMap(safeItems),
    passOption: safeItems.find((o) => o.result === QC_TASK_RESULT.PASS)?.value || '',
    failOption: safeItems.find((o) => o.result === QC_TASK_RESULT.FAIL)?.value || '',
  }
}

/** 规范化模板级整单结论选项（与检验项人工判定一致） */
export function normalizeSheetConclusionOptionItems(items) {
  return normalizeConclusionOptionItems({ optionItems: items })
}

/**
 * 将模板级结论选项同步进字段列表（写入/覆盖 QC_CONCLUSION）。
 * 整单「人工判定」不再依赖检验项库「质检结果」，由模板配置驱动。
 */
export function upsertSheetConclusionField(fields = [], sheetConclusionOptionItems) {
  const list = Array.isArray(fields) ? fields.filter((f) => !isQcConclusionField(f)) : []
  const existing = findQcConclusionField(fields)
  const sourceItems = Array.isArray(sheetConclusionOptionItems)
    ? sheetConclusionOptionItems
    : existing?.optionItems
  const conclusion = createPresetConclusionField({
    name: existing?.name || '质检结果',
    enabled: existing?.enabled !== false,
    placeholder: existing?.placeholder || '请选择质检结果',
    defaultValue: existing?.defaultValue || '',
    optionItems: sourceItems,
    sortOrder: existing?.sortOrder != null ? existing.sortOrder : 9999,
  })
  return [...list, conclusion]
}

/** 从模板字段中提取结论选项，供表单回填 */
export function extractSheetConclusionOptionItems(fields = [], fallbackItems) {
  const conclusion = findQcConclusionField(fields)
  if (conclusion) return normalizeConclusionOptionItems(conclusion)
  if (Array.isArray(fallbackItems) && fallbackItems.length) {
    return normalizeSheetConclusionOptionItems(fallbackItems)
  }
  return DEFAULT_CONCLUSION_OPTION_ITEMS.map((o) => ({ ...o }))
}

/** 系统固定：质检方式（来料/外协）或化验方式（过程/产出） */
export function createPresetInspectMethodField(partial = {}) {
  const opts = resolveInspectMethodOptions(partial)
  const preferred = String(partial.defaultValue || '').trim()
  const fallback = defaultInspectMethodForBizScope(partial.bizScope)
  const def = opts.includes(preferred) ? preferred : opts.includes(fallback) ? fallback : opts[0]
  const name = partial.bizScope
    ? inspectMethodFieldName(partial.bizScope)
    : partial.name === '化验方式'
      ? '化验方式'
      : '质检方式'
  const placeholder =
    name === '化验方式'
      ? '请选择化验方式'
      : partial.placeholder && !String(partial.placeholder).includes('化验方式')
        ? partial.placeholder
        : '请选择质检方式'
  return {
    code: QC_INSPECT_METHOD_FIELD_CODE,
    name,
    type: 'radio',
    required: true,
    enabled: partial.enabled !== false,
    options: opts,
    defaultValue: def,
    placeholder,
    sortOrder: 1,
    isPresetField: true,
    isPresetInspectMethod: true,
    isSystemFixed: true,
    isConclusion: false,
    isPresetConclusion: false,
    category: '',
    unit: '',
    judgeRule: partial.judgeRule || 'none',
    format: '',
    charLimit: null,
    description: partial.description || '',
    isSystem: true,
  }
}

/** 系统固定：质检数量 */
export function createPresetInspectQtyField(partial = {}) {
  const name = partial.bizScope
    ? inspectQtyFieldName(partial.bizScope)
    : partial.name === '取样量'
      ? '取样量'
      : '质检数量'
  const placeholder =
    name === '取样量'
      ? '请输入取样量'
      : partial.placeholder && partial.placeholder !== '请输入取样量'
        ? partial.placeholder
        : '请输入质检数量'
  return {
    code: QC_INSPECT_QTY_FIELD_CODE,
    name,
    type: 'number',
    required: true,
    enabled: partial.enabled !== false,
    allowDecimal: partial.allowDecimal !== false,
    options: [],
    defaultValue: partial.defaultValue ?? '',
    placeholder,
    sortOrder: 2,
    isPresetField: true,
    isPresetInspectQty: true,
    isSystemFixed: true,
    isConclusion: false,
    isPresetConclusion: false,
    category: '',
    unit: partial.unit || '',
    judgeRule: partial.judgeRule || 'none',
    format: '',
    charLimit: null,
    description: partial.description || '',
    isSystem: true,
  }
}

/** 系统默认：检验备注 */
export function createPresetInspectRemarkField(partial = {}) {
  return {
    code: QC_INSPECT_REMARK_FIELD_CODE,
    name: '检验备注',
    type: 'textarea',
    required: false,
    enabled: partial.enabled !== false,
    options: [],
    defaultValue: partial.defaultValue ?? '',
    placeholder: partial.placeholder || '请输入检验备注',
    sortOrder: partial.sortOrder != null ? partial.sortOrder : 3,
    isPresetField: true,
    isPresetInspectRemark: true,
    isSystemFixed: false,
    isConclusion: false,
    isPresetConclusion: false,
    category: partial.category || '其他',
    unit: '',
    judgeRule: 'none',
    format: '',
    charLimit: partial.charLimit ?? null,
    description: partial.description || '',
    isSystem: true,
  }
}

function cloneFieldShallow(f = {}) {
  return {
    ...f,
    options: f.options ? [...f.options] : [],
    optionItems: f.optionItems
      ? f.optionItems.map((o) => (typeof o === 'string' ? o : { ...o }))
      : undefined,
    optionResults: f.optionResults ? { ...f.optionResults } : undefined,
  }
}

/**
 * 规范化模板字段。
 * 默认不自动补齐系统项（由用户从检验项库选用）；传 inject:true 可兼容旧行为补齐方式/数量/结果。
 * @param {object[]} fields
 * @param {{ layout?: 'preserve' | 'default', inject?: boolean, bizScope?: string }} [options]
 */
export function ensureFieldsWithSystemFixedItems(fields = [], options = {}) {
  const layout = options.layout === 'default' ? 'default' : 'preserve'
  const inject = options.inject === true
  const bizScope = options.bizScope || ''
  const list = Array.isArray(fields) ? fields.map(cloneFieldShallow) : []

  let methodSrc = null
  let qtySrc = null
  let remarkSrc = null
  let conclusionSrc = null
  const others = []
  list.forEach((f) => {
    if (!methodSrc && isQcInspectMethodField(f)) methodSrc = f
    else if (!qtySrc && isQcInspectQtyField(f)) qtySrc = f
    else if (!remarkSrc && isQcInspectRemarkField(f)) remarkSrc = f
    else if (!conclusionSrc && isQcConclusionField(f)) conclusionSrc = f
    else {
      others.push({
        ...f,
        isConclusion: false,
        isPresetConclusion: false,
        isPresetInspectMethod: false,
        isPresetInspectQty: false,
        isPresetInspectRemark: false,
        isSystemFixed: false,
      })
    }
  })

  const method = methodSrc ? createPresetInspectMethodField({ ...methodSrc, bizScope }) : null
  const qty = qtySrc ? createPresetInspectQtyField({ ...qtySrc, bizScope }) : null
  const remark = remarkSrc ? createPresetInspectRemarkField(remarkSrc) : null
  const conclusion = conclusionSrc
    ? createPresetConclusionField({
        name: conclusionSrc.name === '检验结论' ? '质检结果' : conclusionSrc.name || '质检结果',
        enabled: conclusionSrc.enabled !== false,
        placeholder:
          conclusionSrc.placeholder === '请选择检验结论'
            ? '请选择质检结果'
            : conclusionSrc.placeholder || '请选择质检结果',
        defaultValue: conclusionSrc.defaultValue || '',
        optionItems: conclusionSrc.optionItems,
        options: conclusionSrc.options,
        optionResults: conclusionSrc.optionResults,
      })
    : null

  if (inject) {
    const m = method || createPresetInspectMethodField({ bizScope })
    const q = qty || createPresetInspectQtyField({ bizScope })
    const c = conclusion || createPresetConclusionField()
    if (layout === 'default') {
      return [m, q, ...(remark ? [remark] : []), ...others, c]
    }
  }

  if (layout === 'default') {
    return [
      ...(method ? [method] : []),
      ...(qty ? [qty] : []),
      ...(remark ? [remark] : []),
      ...others,
      ...(conclusion ? [conclusion] : []),
    ]
  }

  // preserve：按原顺序回写规范化后的系统项，跳过重复；默认不补缺失项
  const used = { method: false, qty: false, remark: false, conclusion: false }
  const result = []
  list.forEach((f) => {
    if (isQcInspectMethodField(f)) {
      if (used.method) return
      used.method = true
      if (method) result.push(method)
      return
    }
    if (isQcInspectQtyField(f)) {
      if (used.qty) return
      used.qty = true
      if (qty) result.push(qty)
      return
    }
    if (isQcInspectRemarkField(f)) {
      if (used.remark) return
      used.remark = true
      if (remark) result.push(remark)
      return
    }
    if (isQcConclusionField(f)) {
      if (used.conclusion) return
      used.conclusion = true
      if (conclusion) result.push(conclusion)
      return
    }
    result.push({
      ...f,
      isConclusion: false,
      isPresetConclusion: false,
      isPresetInspectMethod: false,
      isPresetInspectQty: false,
      isPresetInspectRemark: false,
      isSystemFixed: false,
    })
  })

  if (inject) {
    if (!used.method) result.unshift(method || createPresetInspectMethodField({ bizScope }))
    if (!used.qty) {
      const methodIdx = result.findIndex((f) => isQcInspectMethodField(f))
      result.splice(
        methodIdx >= 0 ? methodIdx + 1 : 0,
        0,
        qty || createPresetInspectQtyField({ bizScope }),
      )
    }
    if (!used.conclusion) result.push(conclusion || createPresetConclusionField())
  }

  return result
}

/**
 * @deprecated 使用 ensureFieldsWithSystemFixedItems
 */
export function ensureFieldsWithPresetConclusion(fields = []) {
  return ensureFieldsWithSystemFixedItems(fields, { layout: 'preserve' })
}

export function findQcConclusionField(fields = []) {
  const list = Array.isArray(fields) ? fields : []
  return list.find((f) => isQcConclusionField(f) && f.enabled !== false) || null
}

export function getConclusionFieldIndex(fields = []) {
  const list = Array.isArray(fields) ? fields : []
  return list.findIndex((f) => isQcConclusionField(f))
}

/**
 * 新增普通字段：插到结论前；无结论则追加末尾。不再强制补齐系统项。
 */
export function insertFieldBeforeConclusion(fields, field) {
  const list = ensureFieldsWithSystemFixedItems(fields, { layout: 'preserve' })
  const idx = getConclusionFieldIndex(list)
  if (idx < 0) {
    list.push(field)
    return list
  }
  list.splice(idx, 0, field)
  return list
}

/**
 * 将结论字段原始值映射为任务级 qcResult。
 * 优先读 optionItems / optionResults；无配置时回退文案启发式（偏差放行/让步*→质检通过；待复检→不通过）。
 */
export function mapConclusionValueToQcResult(raw, field = null) {
  const v = String(raw ?? '').trim()
  if (!v) return ''

  if (field) {
    const items = normalizeConclusionOptionItems(field)
    const hit = items.find((o) => o.value === v)
    if (hit) return coerceConclusionResult(hit.result, v)

    const mapped = field.optionResults?.[v]
    if (mapped != null) return coerceConclusionResult(mapped, v)

    if (field.passOption && v === field.passOption) return QC_TASK_RESULT.PASS
    if (field.failOption && v === field.failOption) return QC_TASK_RESULT.FAIL
  }

  if (
    PARTIAL_VALUES.has(v) ||
    v.includes('部分合格') ||
    v.includes('部分通过') ||
    v.includes('部分放行')
  ) {
    return QC_TASK_RESULT.PARTIAL
  }
  if (
    FAIL_VALUES.has(v) ||
    v === '不放行' ||
    v.includes('不合格') ||
    v.includes('不通过') ||
    v.includes('复检')
  ) {
    return QC_TASK_RESULT.FAIL
  }
  if (
    PASS_VALUES.has(v) ||
    v.includes('让步') ||
    v.includes('偏差') ||
    v.includes('放行') ||
    v.includes('通过')
  ) {
    return QC_TASK_RESULT.PASS
  }
  return ''
}

export function resolveQcResultFromFieldValues(fields = [], fieldValues = []) {
  const conclusionField = findQcConclusionField(fields)
  if (!conclusionField) return ''

  const values = Array.isArray(fieldValues) ? fieldValues : []
  const hit =
    values.find((v) => v.fieldCode === conclusionField.code || v.code === conclusionField.code) ||
    values.find((v) => v.fieldName === conclusionField.name || v.name === conclusionField.name)

  return mapConclusionValueToQcResult(hit?.value ?? hit?.fieldValue, conclusionField)
}

export function aggregateLineConclusions(lineResults = []) {
  const list = (lineResults || []).filter(Boolean)
  if (!list.length) return ''
  const allPass = list.every((r) => r === QC_TASK_RESULT.PASS)
  if (allPass) return QC_TASK_RESULT.PASS
  const allFail = list.every((r) => r === QC_TASK_RESULT.FAIL)
  if (allFail) return QC_TASK_RESULT.FAIL
  return QC_TASK_RESULT.PARTIAL
}

/** 校验结论选项配置（与检验项人工判定一致：须有通过/不通过映射；让步合格可无） */
export function validateConclusionOptionItems(optionItems = []) {
  const items = (optionItems || [])
    .map((o) => ({
      value: String(o?.value ?? '').trim(),
      result: coerceConclusionResult(o?.result, o?.value),
      locked:
        Boolean(o?.locked) || LOCKED_CONCLUSION_OPTION_VALUES.has(String(o?.value ?? '').trim()),
      isDefault: Boolean(o?.isDefault),
    }))
    .filter((o) => o.value)

  if (items.length < 2) {
    return { ok: false, message: '请至少配置两个结论选项' }
  }

  const names = new Set()
  for (const item of items) {
    if (names.has(item.value)) {
      return { ok: false, message: `结论选项「${item.value}」重复` }
    }
    names.add(item.value)
    if (!CONCLUSION_MAP_RESULTS.has(item.result)) {
      return { ok: false, message: `请为「${item.value}」选择质检通过、质检不通过或部分通过` }
    }
  }
  const hasPass = items.some((o) => o.result === QC_TASK_RESULT.PASS)
  const hasFail = items.some((o) => o.result === QC_TASK_RESULT.FAIL)
  if (!hasPass || !hasFail) {
    return { ok: false, message: '结论选项中需至少各有一个「质检通过」与「质检不通过」' }
  }
  return { ok: true, items }
}

/** @deprecated 使用 createPresetConclusionField */
export function normalizeAsConclusionField(field = {}) {
  return createPresetConclusionField(field)
}
