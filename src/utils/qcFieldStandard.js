/**
 * 检验项/模板字段共用：单位位置、合格判定标准
 */
import {
  isCountByQtyField,
  evaluateCountByQtyValue,
  formatCountByQtyDisplay,
} from '@/utils/qcFieldCountByQty'
import { QC_TASK_RESULT } from '@/constants/qcTaskResult'

export const QC_UNIT_POSITION = {
  PREFIX: 'prefix',
  SUFFIX: 'suffix',
}

export const QC_UNIT_POSITION_OPTIONS = [
  { value: QC_UNIT_POSITION.SUFFIX, label: '后缀（如 12 mm）' },
  { value: QC_UNIT_POSITION.PREFIX, label: '前缀（如 ¥ 12）' },
]

/** 单项合格判定方式 */
export const QC_FIELD_JUDGE_RULE = {
  NONE: 'none',
  MANUAL: 'manual',
  RANGE: 'range',
  OPTION_PASS: 'optionPass',
  EQUALS: 'equals',
}

export const QC_FIELD_JUDGE_RULE_OPTIONS = [
  { value: QC_FIELD_JUDGE_RULE.NONE, label: '不设标准（仅记录）' },
  { value: QC_FIELD_JUDGE_RULE.MANUAL, label: '人工判定' },
  { value: QC_FIELD_JUDGE_RULE.RANGE, label: '数值区间（合格范围）' },
  { value: QC_FIELD_JUDGE_RULE.OPTION_PASS, label: '选项合格集' },
  { value: QC_FIELD_JUDGE_RULE.EQUALS, label: '等于指定值' },
]

/**
 * 人工判定本项结论（流程 MES 默认文案；映射质检通过/不通过/部分通过）
 * 默认四项：放行 / 不放行 / 偏差放行 / 待复检（不用离散件「合格/让步/部分」口径）
 * 历史文案仍可识别并迁到新名。
 */
export const QC_MANUAL_JUDGMENT = {
  PASS: '放行',
  FAIL: '不放行',
  CONCESSION: '偏差放行',
  RECHECK: '待复检',
  /** @deprecated 离散遗留；不再进默认项，仍可识别 */
  PARTIAL: '部分放行',
}

/** 可删的预设文案（含历史别名） */
const DELETABLE_MANUAL_PRESETS = new Set([
  QC_MANUAL_JUDGMENT.CONCESSION,
  QC_MANUAL_JUDGMENT.RECHECK,
  QC_MANUAL_JUDGMENT.PARTIAL,
  '让步放行',
  '让步合格',
  '部分合格',
  '部分放行',
  '需复检',
])

/** @deprecated 请用 listManualJudgmentSelectOptions(field) */
export const QC_MANUAL_JUDGMENT_OPTIONS = [
  { value: QC_MANUAL_JUDGMENT.PASS, label: QC_MANUAL_JUDGMENT.PASS },
  { value: QC_MANUAL_JUDGMENT.FAIL, label: QC_MANUAL_JUDGMENT.FAIL },
  { value: QC_MANUAL_JUDGMENT.CONCESSION, label: QC_MANUAL_JUDGMENT.CONCESSION },
  { value: QC_MANUAL_JUDGMENT.RECHECK, label: QC_MANUAL_JUDGMENT.RECHECK },
]

export function isManualJudgeField(field = {}) {
  return normalizeJudgeRule(field.judgeRule, field.type) === QC_FIELD_JUDGE_RULE.MANUAL
}

export function isManualJudgmentOption(v, field = null) {
  const s = String(v ?? '').trim()
  if (!s) return false
  if (field) {
    return normalizeManualOptionItems(field).some((o) => o.value === s)
  }
  return (
    s === QC_MANUAL_JUDGMENT.PASS ||
    s === QC_MANUAL_JUDGMENT.FAIL ||
    s === QC_MANUAL_JUDGMENT.CONCESSION ||
    s === QC_MANUAL_JUDGMENT.RECHECK ||
    s === QC_MANUAL_JUDGMENT.PARTIAL ||
    s === '合格放行' ||
    s === '不合格' ||
    s === '让步放行' ||
    s === '需复检'
  )
}

function coerceManualOptionResult(result) {
  if (result === QC_TASK_RESULT.FAIL) return QC_TASK_RESULT.FAIL
  if (result === QC_TASK_RESULT.PARTIAL) return QC_TASK_RESULT.PARTIAL
  return QC_TASK_RESULT.PASS
}

function isDeletableManualPreset(value) {
  return DELETABLE_MANUAL_PRESETS.has(String(value || '').trim())
}

/** 默认人工判定选项（与整单结论预设一致） */
export function createDefaultManualOptionItems() {
  return [
    {
      value: QC_MANUAL_JUDGMENT.PASS,
      result: QC_TASK_RESULT.PASS,
      locked: true,
      isDefault: false,
    },
    {
      value: QC_MANUAL_JUDGMENT.FAIL,
      result: QC_TASK_RESULT.FAIL,
      locked: true,
      isDefault: false,
    },
    {
      value: QC_MANUAL_JUDGMENT.CONCESSION,
      result: QC_TASK_RESULT.PASS,
      locked: false,
      isDefault: false,
    },
    {
      value: QC_MANUAL_JUDGMENT.RECHECK,
      result: QC_TASK_RESULT.FAIL,
      locked: false,
      isDefault: false,
    },
  ]
}

/** 把历史/过渡默认文案迁到当前流程 MES 文案（仅精确匹配时） */
const LEGACY_MANUAL_LABEL_MAP = {
  合格: QC_MANUAL_JUDGMENT.PASS,
  合格放行: QC_MANUAL_JUDGMENT.PASS,
  不合格: QC_MANUAL_JUDGMENT.FAIL,
  让步合格: QC_MANUAL_JUDGMENT.CONCESSION,
  让步放行: QC_MANUAL_JUDGMENT.CONCESSION,
  需复检: QC_MANUAL_JUDGMENT.RECHECK,
  待复检: QC_MANUAL_JUDGMENT.RECHECK,
  // 部分* 保留原词，不默认迁名（数量拆分走处置桶）
}

function migrateLegacyManualLabel(value) {
  const v = String(value || '').trim()
  return LEGACY_MANUAL_LABEL_MAP[v] || v
}

/**
 * 规范化人工判定选项：
 * - 「放行 / 不放行」可改文案、不可删除（locked）
 * - 「偏差放行 / 待复检」默认可删；历史让步/需复检/部分* 亦然
 * - 可追加自定义项
 * - 不强制把已改文案重置为默认四项；仅精确旧默认名迁到新名
 */
export function normalizeManualOptionItems(field = {}) {
  const rawItems = Array.isArray(field.manualOptionItems)
    ? field.manualOptionItems
    : Array.isArray(field.optionItems)
      ? field.optionItems
      : []
  if (!rawItems.length) return createDefaultManualOptionItems()

  const defaultSet = new Set()
  rawItems.forEach((o) => {
    const migrated = migrateLegacyManualLabel(o?.value)
    if (o?.isDefault && migrated) defaultSet.add(migrated)
  })
  const defVal = migrateLegacyManualLabel(field.manualDefaultValue || field.defaultJudgment || '')
  if (defVal) defaultSet.add(defVal)

  return rawItems.map((o) => {
    const value = migrateLegacyManualLabel(o?.value)
    const result = coerceManualOptionResult(o?.result)
    // 偏差/待复检/部分* 可删；放行/不放行（含历史合格*）锁定
    const locked = isDeletableManualPreset(value)
      ? false
      : Boolean(o?.locked) ||
        value === QC_MANUAL_JUDGMENT.PASS ||
        value === QC_MANUAL_JUDGMENT.FAIL ||
        value === '合格' ||
        value === '合格放行' ||
        value === '不合格'
    return {
      value,
      result,
      locked,
      isDefault: Boolean(value && defaultSet.has(value)),
    }
  })
}

export function listManualJudgmentSelectOptions(field = {}) {
  return normalizeManualOptionItems(field)
    .filter((o) => o.value)
    .map((o) => ({
      label: o.value,
      value: o.value,
    }))
}

/** locked = 不可删除；文案仍可改 */
export function isLockedManualOption(item = {}) {
  return item?.locked === true
}

/** 人工判定选项校验：须有文案、不重复，且至少各有一个通过/不通过映射 */
export function validateManualOptionItems(optionItems = []) {
  const items = (optionItems || [])
    .map((o) => ({
      value: String(o?.value ?? '').trim(),
      result: coerceManualOptionResult(o?.result),
      locked: Boolean(o?.locked),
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
  }
  const hasPass = items.some((o) => o.result === QC_TASK_RESULT.PASS)
  const hasFail = items.some((o) => o.result === QC_TASK_RESULT.FAIL)
  if (!hasPass || !hasFail) {
    return { ok: false, message: '结论选项中需至少各有一个「质检通过」与「质检不通过」' }
  }
  return { ok: true, items }
}

/** 根据选项映射判定达标：不通过/部分通过→fail，通过→pass */
export function mapManualJudgmentToPassFail(field = {}, judgment) {
  const v = String(judgment ?? '').trim()
  if (!v) return ''
  const items = normalizeManualOptionItems(field)
  const hit = items.find((o) => o.value === v)
  if (hit) {
    if (hit.result === QC_TASK_RESULT.FAIL || hit.result === QC_TASK_RESULT.PARTIAL) return 'fail'
    return 'pass'
  }
  if (
    v === QC_MANUAL_JUDGMENT.FAIL ||
    v === QC_MANUAL_JUDGMENT.PARTIAL ||
    v === QC_MANUAL_JUDGMENT.RECHECK ||
    v === '待复检'
  ) {
    return 'fail'
  }
  if (v === QC_MANUAL_JUDGMENT.PASS || v === QC_MANUAL_JUDGMENT.CONCESSION) return 'pass'
  return ''
}

/**
 * 解析人工判定字段取值：{ measured, judgment }
 * 兼容历史纯标量（仅实测）及纯结论文案。
 */
export function parseManualFieldValue(raw) {
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    const judgmentRaw = raw.judgment ?? raw.passResult ?? raw.manualJudgment
    const measured =
      raw.value !== undefined ? raw.value : raw.measured !== undefined ? raw.measured : ''
    const judgment =
      judgmentRaw != null && String(judgmentRaw).trim() !== '' ? String(judgmentRaw).trim() : ''
    return { measured, judgment }
  }
  if (isManualJudgmentOption(raw)) {
    return { measured: '', judgment: String(raw).trim() }
  }
  return {
    measured: raw === undefined || raw === null ? '' : raw,
    judgment: '',
  }
}

export function wrapManualFieldValue(measured, judgment) {
  return {
    __manual: true,
    value: measured === undefined ? '' : measured,
    judgment: judgment ? String(judgment).trim() : '',
  }
}

export function isManualJudgmentMissing(raw) {
  return !parseManualFieldValue(raw).judgment
}

function isMeasuredEmpty(measured) {
  if (measured === undefined || measured === null) return true
  if (Array.isArray(measured)) return !measured.length
  return String(measured).trim() === ''
}

export function normalizeUnitPosition(pos) {
  return pos === QC_UNIT_POSITION.PREFIX ? QC_UNIT_POSITION.PREFIX : QC_UNIT_POSITION.SUFFIX
}

export function normalizeJudgeRule(rule, fieldType) {
  const r = String(rule || '').trim()
  if (
    r === QC_FIELD_JUDGE_RULE.NONE ||
    r === QC_FIELD_JUDGE_RULE.MANUAL ||
    r === QC_FIELD_JUDGE_RULE.RANGE ||
    r === QC_FIELD_JUDGE_RULE.OPTION_PASS ||
    r === QC_FIELD_JUDGE_RULE.EQUALS
  ) {
    return r
  }
  // 未配置时默认不设标准，避免历史字段被强行套区间
  if (!r) return QC_FIELD_JUDGE_RULE.NONE
  if (fieldType === 'number') return QC_FIELD_JUDGE_RULE.RANGE
  if (fieldType === 'radio' || fieldType === 'checkbox') return QC_FIELD_JUDGE_RULE.OPTION_PASS
  return QC_FIELD_JUDGE_RULE.MANUAL
}

export function buildStandardText(field = {}) {
  let text = ''
  if (field.standardText) {
    text = String(field.standardText).trim()
  } else {
    const rule = normalizeJudgeRule(field.judgeRule, field.type)
    if (rule === QC_FIELD_JUDGE_RULE.RANGE) {
      const min = field.standardMin
      const max = field.standardMax
      const unit = field.withUnit ? String(field.unit || '').trim() : ''
      const pos = normalizeUnitPosition(field.unitPosition)
      const fmt = (n) => {
        if (n == null || n === '') return ''
        const s = String(n)
        if (!unit) return s
        return pos === QC_UNIT_POSITION.PREFIX ? `${unit}${s}` : `${s}${unit}`
      }
      if (min !== '' && min != null && max !== '' && max != null) text = `${fmt(min)} ~ ${fmt(max)}`
      else if (min !== '' && min != null) text = `≥ ${fmt(min)}`
      else if (max !== '' && max != null) text = `≤ ${fmt(max)}`
    } else if (rule === QC_FIELD_JUDGE_RULE.OPTION_PASS) {
      const opts = Array.isArray(field.passOptions) ? field.passOptions.filter(Boolean) : []
      text = opts.length ? `合格选项：${opts.join('、')}` : ''
    } else if (rule === QC_FIELD_JUDGE_RULE.EQUALS) {
      const v = field.standardValue
      text = v != null && String(v).trim() !== '' ? `标准值：${v}` : ''
    } else if (rule === QC_FIELD_JUDGE_RULE.MANUAL) {
      const labels = normalizeManualOptionItems(field)
        .map((o) => o.value)
        .filter(Boolean)
      text = labels.length
        ? `人工判定：${labels.join(' / ')}`
        : '人工判定（放行 / 不放行 / 偏差放行 / 待复检）'
    }
  }
  return appendCountByQtyHint(text, field)
}

function appendCountByQtyHint(text, field) {
  if (!isCountByQtyField(field)) return text
  const tip = '按数量统计（合格数/不合格数）'
  if (!text) return tip
  if (String(text).includes('按数量统计')) return text
  return `${text}；${tip}`
}

/** 选项+填空：存储格式 `选项值|@@FILL@@填空内容` */
export const QC_CHOICE_FILL_SEP = '|@@FILL@@'

export function parseChoiceFillValue(raw) {
  if (raw && typeof raw === 'object' && !Array.isArray(raw) && 'selected' in raw) {
    return {
      selected: String(raw.selected ?? '').trim(),
      fillText: String(raw.fillText ?? '').trim(),
    }
  }
  const s = String(raw ?? '')
  const i = s.indexOf(QC_CHOICE_FILL_SEP)
  if (i < 0) return { selected: s.trim(), fillText: '' }
  return {
    selected: s.slice(0, i).trim(),
    fillText: s.slice(i + QC_CHOICE_FILL_SEP.length),
  }
}

export function wrapChoiceFillValue(selected, fillText = '') {
  const sel = String(selected ?? '').trim()
  const fill = String(fillText ?? '')
  if (!sel) return ''
  if (!fill) return sel
  return `${sel}${QC_CHOICE_FILL_SEP}${fill}`
}

export function formatChoiceFillDisplay(raw) {
  if (Array.isArray(raw)) {
    return raw
      .map((v) => formatChoiceFillDisplay(v))
      .filter(Boolean)
      .join('、')
  }
  const { selected, fillText } = parseChoiceFillValue(raw)
  if (!selected) return ''
  return fillText ? `${selected}（${fillText}）` : selected
}

function unwrapChoiceForJudge(measured) {
  if (Array.isArray(measured)) {
    return measured.map((v) => parseChoiceFillValue(v).selected).filter(Boolean)
  }
  return parseChoiceFillValue(measured).selected
}

/**
 * 根据录入值与标准粗判单项是否合格。
 * @returns {'pass'|'fail'|''} 空表示无法自动判定
 */
export function evaluateFieldAgainstStandard(field = {}, rawValue) {
  if (isCountByQtyField(field)) {
    return evaluateCountByQtyValue(rawValue)
  }
  const rule = normalizeJudgeRule(field.judgeRule, field.type)
  if (rule === QC_FIELD_JUDGE_RULE.NONE) return ''

  if (rule === QC_FIELD_JUDGE_RULE.MANUAL) {
    const { judgment } = parseManualFieldValue(rawValue)
    return mapManualJudgmentToPassFail(field, judgment)
  }

  const measured = rawValue

  if (rule === QC_FIELD_JUDGE_RULE.RANGE) {
    if (isMeasuredEmpty(measured)) return ''
    const num = Number(measured)
    if (!Number.isFinite(num)) return ''
    const hasMin = field.standardMin !== '' && field.standardMin != null
    const hasMax = field.standardMax !== '' && field.standardMax != null
    if (!hasMin && !hasMax) return ''
    if (hasMin && num < Number(field.standardMin)) return 'fail'
    if (hasMax && num > Number(field.standardMax)) return 'fail'
    return 'pass'
  }

  if (rule === QC_FIELD_JUDGE_RULE.OPTION_PASS) {
    const passSet = new Set((field.passOptions || []).map((o) => String(o).trim()).filter(Boolean))
    if (!passSet.size) return ''
    const unwrapped = unwrapChoiceForJudge(measured)
    if (Array.isArray(unwrapped)) {
      if (!unwrapped.length) return ''
      return unwrapped.every((v) => passSet.has(String(v).trim())) ? 'pass' : 'fail'
    }
    const v = String(unwrapped ?? '').trim()
    if (!v) return ''
    return passSet.has(v) ? 'pass' : 'fail'
  }

  if (rule === QC_FIELD_JUDGE_RULE.EQUALS) {
    const expect = String(field.standardValue ?? '').trim()
    if (!expect) return ''
    const v = String(unwrapChoiceForJudge(measured) ?? '').trim()
    if (!v) return ''
    return v === expect ? 'pass' : 'fail'
  }

  return ''
}

/** 按单位前后缀格式化展示值 */
export function formatFieldValueWithUnit(field = {}, rawValue) {
  if (isCountByQtyField(field)) {
    return formatCountByQtyDisplay(rawValue)
  }
  const raw = isManualJudgeField(field) ? parseManualFieldValue(rawValue) : null
  const measured = raw ? raw.measured : rawValue
  const judgment = raw ? raw.judgment : ''

  if (isMeasuredEmpty(measured) && !judgment) return '—'

  let text = '—'
  if (!isMeasuredEmpty(measured)) {
    const isChoice = field.type === 'radio' || field.type === 'checkbox' || field.type === 'select'
    text = isChoice
      ? formatChoiceFillDisplay(measured)
      : Array.isArray(measured)
        ? measured
            .map((v) => String(v).trim())
            .filter(Boolean)
            .join('、')
        : String(measured).trim()
    const unit = field.withUnit || field.unit ? String(field.unit || '').trim() : ''
    if (unit && text) {
      text =
        normalizeUnitPosition(field.unitPosition) === QC_UNIT_POSITION.PREFIX
          ? `${unit} ${text}`
          : `${text} ${unit}`
    }
  }

  if (judgment) {
    return text === '—' ? judgment : `${text}（${judgment}）`
  }
  return text || '—'
}

/**
 * 收集未达单项标准的提示文案（用于提交轻提示）
 * @returns {string[]}
 */
export function collectFailingStandardHints(lines = [], resolveFields) {
  const hints = []
  ;(lines || []).forEach((line) => {
    const fields = typeof resolveFields === 'function' ? resolveFields(line) || [] : []
    const valueMap = {}
    if (line?.fieldMap && typeof line.fieldMap === 'object') {
      Object.assign(valueMap, line.fieldMap)
    }
    ;(line?.fieldValues || []).forEach((v) => {
      const code = v.fieldCode || v.code
      if (code) valueMap[code] = v.value ?? v.fieldValue
    })
    fields.forEach((field) => {
      if (!field?.code) return
      const judge = evaluateFieldAgainstStandard(field, valueMap[field.code])
      if (judge !== 'fail') return
      const item = line.itemName || line.itemCode || '明细'
      hints.push(`${item} · ${field.name || field.code}`)
    })
  })
  return hints
}

/** 从库/模板字段规范化标准相关属性 */
export function pickFieldStandardProps(partial = {}) {
  const type = partial.type || 'text'
  const withUnit = Boolean(partial.withUnit) || Boolean(partial.unit)
  const judgeRule = normalizeJudgeRule(partial.judgeRule, type)
  const base = {
    withUnit,
    unit: withUnit ? String(partial.unit || '').trim() : '',
    unitPosition: withUnit ? normalizeUnitPosition(partial.unitPosition) : QC_UNIT_POSITION.SUFFIX,
    judgeRule,
    standardMin: partial.standardMin ?? '',
    standardMax: partial.standardMax ?? '',
    standardValue: partial.standardValue ?? '',
    passOptions: Array.isArray(partial.passOptions) ? [...partial.passOptions] : [],
    standardText: partial.standardText || '',
    countByQty: false,
  }
  if (judgeRule === QC_FIELD_JUDGE_RULE.MANUAL) {
    base.manualOptionItems = normalizeManualOptionItems(partial)
  }
  return base
}
