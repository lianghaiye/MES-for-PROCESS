/**
 * 设备项目库 mock（点检项 / 保养项；底层仍复用 fields 结构供方案引用）
 * 点检：项目+部位+方法+录入方式+判定标准；保养：作业项目（非「指标」）
 */
import dayjs from 'dayjs'
import {
  QC_FIELD_JUDGE_RULE,
  QC_UNIT_POSITION,
  buildStandardText,
  pickFieldStandardProps,
} from '@/utils/qcFieldStandard'
import { isComplexField, pickComplexFieldProps } from '@/utils/qcComplexField'
import { createInspectionItemSeed, createMaintainItemSeed } from '@/mock/equipmentSeed'

export const equipmentMetricStatusOptions = ['启用', '停用']

/** 设备侧分类（点检/保养通用） */
export const equipmentMetricCategoryOptions = [
  '机械',
  '电气',
  '润滑',
  '安全',
  '液压',
  '清洁',
  '其他',
]

/** 项目类型（点检项 / 保养项；表单按类型分字段，不再混用「指标」） */
export const EQUIPMENT_METRIC_SCENE = {
  INSP: '点检',
  MAINTAIN: '保养',
}

export const equipmentMetricSceneOptions = [
  { value: EQUIPMENT_METRIC_SCENE.INSP, label: '点巡检指标' },
  { value: EQUIPMENT_METRIC_SCENE.MAINTAIN, label: '保养指标' },
]

/** 保养类型选项 */
export const EQUIPMENT_MAINTAIN_TYPE_OPTIONS = [
  { label: '日常保养', value: '日常保养' },
  { label: '一级保养', value: '一级保养' },
  { label: '二级保养', value: '二级保养' },
]

/** 点检方法（行业点检卡常见） */
export const EQUIPMENT_INSP_METHOD_OPTIONS = [
  { label: '目视', value: '目视' },
  { label: '听音', value: '听音' },
  { label: '仪表', value: '仪表' },
  { label: '手摸', value: '手摸' },
  { label: '试操作', value: '试操作' },
  { label: '其他', value: '其他' },
]

/** 录入方式 → 落库 type / 选项 */
export const EQUIPMENT_INPUT_MODE = {
  NORMAL_ABNORMAL: 'normalAbnormal',
  NUMBER: 'number',
  TEXT: 'text',
  DONE: 'done',
}

export const equipmentInspInputModeOptions = [
  { label: '正常 / 异常', value: EQUIPMENT_INPUT_MODE.NORMAL_ABNORMAL },
  { label: '数值', value: EQUIPMENT_INPUT_MODE.NUMBER },
  { label: '文本', value: EQUIPMENT_INPUT_MODE.TEXT },
]

export const equipmentMaintainInputModeOptions = [
  { label: '完成确认', value: EQUIPMENT_INPUT_MODE.DONE },
  { label: '文本备注', value: EQUIPMENT_INPUT_MODE.TEXT },
]

export function equipmentInputModeLabel(mode) {
  const all = [...equipmentInspInputModeOptions, ...equipmentMaintainInputModeOptions]
  return all.find((o) => o.value === mode)?.label || '—'
}

/** 由已有字段反推录入方式（兼容旧数据） */
export function inferEquipmentInputMode(field = {}) {
  const saved = String(field.inputMode || '').trim()
  if (Object.values(EQUIPMENT_INPUT_MODE).includes(saved)) return saved
  if (field.type === 'number') return EQUIPMENT_INPUT_MODE.NUMBER
  if (field.type === 'text' || field.type === 'textarea') return EQUIPMENT_INPUT_MODE.TEXT
  const opts = Array.isArray(field.options) ? field.options.map(String) : []
  if (opts.some((v) => v === '已完成' || v === '未完成')) return EQUIPMENT_INPUT_MODE.DONE
  return EQUIPMENT_INPUT_MODE.NORMAL_ABNORMAL
}

/**
 * 按录入方式生成落库字段片段（type/options/判定）
 * @param {string} inputMode
 * @param {{ standardMin?: any, standardMax?: any, unit?: string }} extra
 */
export function buildPayloadByInputMode(inputMode, extra = {}) {
  if (inputMode === EQUIPMENT_INPUT_MODE.NUMBER) {
    return {
      inputMode,
      type: 'number',
      options: [],
      optionRows: [],
      judgeRule: QC_FIELD_JUDGE_RULE.RANGE,
      standardMin: extra.standardMin ?? '',
      standardMax: extra.standardMax ?? '',
      passOptions: [],
      allowDecimal: true,
      withUnit: Boolean(extra.unit),
      unit: extra.unit || '',
      unitPosition: QC_UNIT_POSITION.SUFFIX,
    }
  }
  if (inputMode === EQUIPMENT_INPUT_MODE.TEXT) {
    return {
      inputMode,
      type: 'textarea',
      options: [],
      optionRows: [],
      judgeRule: QC_FIELD_JUDGE_RULE.NONE,
      standardMin: '',
      standardMax: '',
      passOptions: [],
      allowDecimal: false,
      withUnit: false,
      unit: '',
    }
  }
  if (inputMode === EQUIPMENT_INPUT_MODE.DONE) {
    const options = ['已完成', '未完成']
    return {
      inputMode,
      type: 'radio',
      options,
      optionRows: options.map((value, i) => ({
        value,
        isDefault: i === 0,
        allowFill: false,
        fillPlaceholder: '',
      })),
      judgeRule: QC_FIELD_JUDGE_RULE.OPTION_PASS,
      passOptions: ['已完成'],
      standardMin: '',
      standardMax: '',
      allowDecimal: false,
      withUnit: false,
      unit: '',
      defaultValue: '已完成',
    }
  }
  // 默认：正常 / 异常（点检）
  const options = ['正常', '异常']
  return {
    inputMode: EQUIPMENT_INPUT_MODE.NORMAL_ABNORMAL,
    type: 'radio',
    options,
    optionRows: options.map((value, i) => ({
      value,
      isDefault: i === 0,
      allowFill: false,
      fillPlaceholder: '',
    })),
    judgeRule: QC_FIELD_JUDGE_RULE.OPTION_PASS,
    passOptions: ['正常'],
    standardMin: '',
    standardMax: '',
    allowDecimal: false,
    withUnit: false,
    unit: '',
    defaultValue: '正常',
  }
}

/** 主场景：取 scenes 首项；双场景历史数据优先点检 */
export function primaryEquipmentScene(field = {}) {
  const scenes = Array.isArray(field.scenes) ? field.scenes : []
  if (scenes.includes(EQUIPMENT_METRIC_SCENE.INSP)) return EQUIPMENT_METRIC_SCENE.INSP
  if (scenes.includes(EQUIPMENT_METRIC_SCENE.MAINTAIN)) return EQUIPMENT_METRIC_SCENE.MAINTAIN
  return EQUIPMENT_METRIC_SCENE.INSP
}

export const equipmentMetricTypeOptions = [
  { value: 'text', label: '文本框' },
  { value: 'textarea', label: '文本域' },
  { value: 'number', label: '数字' },
  { value: 'date', label: '日期' },
  { value: 'datetime', label: '日期时间' },
  { value: 'radio', label: '单选' },
  { value: 'checkbox', label: '多选' },
  { value: 'composite', label: '复合项（多子项）' },
]

export const equipmentMetricBasicTypeOptions = equipmentMetricTypeOptions.filter(
  (o) => o.value !== 'composite',
)

export function equipmentMetricTypeLabel(type) {
  return equipmentMetricTypeOptions.find((o) => o.value === type)?.label || type || '—'
}

export function equipmentMetricTypeTagColor(type) {
  if (type === 'composite') return 'blue'
  if (type === 'radio' || type === 'checkbox') return 'geekblue'
  if (type === 'number') return 'cyan'
  return 'default'
}

function normalizeOptionRows(partial = {}) {
  const options = Array.isArray(partial.options) ? [...partial.options] : []
  const isChoice = partial.type === 'radio' || partial.type === 'checkbox'
  if (!isChoice) return []
  const rows = Array.isArray(partial.optionRows)
    ? partial.optionRows.map((o) => ({
        value: String(o?.value ?? o ?? '').trim(),
        isDefault: Boolean(o?.isDefault),
        allowFill: Boolean(o?.allowFill),
        fillPlaceholder: String(o?.fillPlaceholder ?? ''),
      }))
    : []
  if (rows.length) return rows.filter((o) => o.value)
  const def = String(partial.defaultValue ?? '').trim()
  return options
    .map((v) => String(v || '').trim())
    .filter(Boolean)
    .map((value) => ({
      value,
      isDefault: Boolean(def && value === def),
      allowFill: false,
      fillPlaceholder: '',
    }))
}

function normalizeScenes(scenes) {
  const allowed = new Set([EQUIPMENT_METRIC_SCENE.INSP, EQUIPMENT_METRIC_SCENE.MAINTAIN])
  const list = (Array.isArray(scenes) ? scenes : [])
    .map((s) => String(s || '').trim())
    .filter((s) => allowed.has(s))
  // 未标场景时默认点检（项目库按单类型维护）
  return list.length ? [...new Set(list)] : [EQUIPMENT_METRIC_SCENE.INSP]
}

/** 创建设备项目（点检项/保养项；含 inputMode/part/method） */
export function createEquipmentMetricField(partial = {}) {
  const options = Array.isArray(partial.options) ? [...partial.options] : []
  const optionRows = normalizeOptionRows({ ...partial, options })
  const standard = pickFieldStandardProps({ ...partial, options })
  const complex = pickComplexFieldProps(partial)
  const row = {
    id: partial.id || `eq-mf-${Date.now()}`,
    code: String(partial.code || '').trim(),
    name: String(partial.name || '').trim(),
    type: partial.type || 'text',
    status: partial.status || '启用',
    category: partial.category || '其他',
    scenes: normalizeScenes(partial.scenes),
    part: String(partial.part || '').trim(),
    method: String(partial.method || '').trim(),
    /** 录入方式：normalAbnormal | number | text | done */
    inputMode: inferEquipmentInputMode(partial),
    /** 保养：类型 / 标准工时 / 备件 */
    maintainType: String(partial.maintainType || '').trim(),
    hours: partial.hours != null && partial.hours !== '' ? Number(partial.hours) : null,
    /** 备件 id 多选；spare 为名称快照（兼容旧文本） */
    sparePartIds: Array.isArray(partial.sparePartIds) ? partial.sparePartIds.filter(Boolean) : [],
    spare: String(partial.spare || '').trim(),
    required: Boolean(partial.required),
    allowDecimal: Boolean(partial.allowDecimal),
    description: partial.description || '',
    placeholder: partial.placeholder || '',
    options,
    optionRows,
    defaultValue: partial.defaultValue ?? '',
    format: partial.format || '',
    charLimit: partial.charLimit ?? null,
    isSystem: Boolean(partial.isSystem),
    ...standard,
    ...complex,
    creator: partial.creator || 'admin1',
    createdAt: partial.createdAt || dayjs().format('YYYY-MM-DD HH:mm:ss'),
    updater: partial.updater || partial.creator || 'admin1',
    updatedAt: partial.updatedAt || partial.createdAt || dayjs().format('YYYY-MM-DD HH:mm:ss'),
  }
  if (isComplexField(row)) {
    row.standardText =
      row.standardText || (row.type === 'composite' ? '含子项分别判定' : '多点测点录入')
  } else if (!row.standardText) {
    row.standardText = buildStandardText(row)
  }
  return row
}

function nowText() {
  return dayjs().format('YYYY-MM-DD HH:mm:ss')
}

/** 旧点检勾选 → 单选+选项合格；数值 → 数字+区间 */
function fromLegacyInspectionItem(it) {
  const t = it.createdAt || nowText()
  if (it.checkType === '数值') {
    return createEquipmentMetricField({
      id: it.id,
      code: it.code,
      name: it.name,
      type: 'number',
      category: '机械',
      scenes: [EQUIPMENT_METRIC_SCENE.INSP],
      inputMode: EQUIPMENT_INPUT_MODE.NUMBER,
      part: it.part,
      method: it.method,
      required: true,
      withUnit: Boolean(it.unit),
      unit: it.unit || '',
      unitPosition: QC_UNIT_POSITION.SUFFIX,
      allowDecimal: true,
      judgeRule: QC_FIELD_JUDGE_RULE.RANGE,
      standardMin: it.min || '',
      standardMax: it.max || '',
      standardText: it.standard || '',
      description: '',
      creator: it.creator || '系统管理员',
      createdAt: t,
      updatedAt: it.updatedAt || t,
    })
  }
  return createEquipmentMetricField({
    id: it.id,
    code: it.code,
    name: it.name,
    type: 'radio',
    category: '安全',
    scenes: [EQUIPMENT_METRIC_SCENE.INSP],
    inputMode: EQUIPMENT_INPUT_MODE.NORMAL_ABNORMAL,
    part: it.part,
    method: it.method,
    required: true,
    options: ['正常', '异常'],
    optionRows: [
      { value: '正常', isDefault: true, allowFill: false, fillPlaceholder: '' },
      { value: '异常', isDefault: false, allowFill: false, fillPlaceholder: '' },
    ],
    defaultValue: '正常',
    judgeRule: QC_FIELD_JUDGE_RULE.OPTION_PASS,
    passOptions: ['正常'],
    standardText: it.standard || '正常',
    description: '',
    creator: it.creator || '系统管理员',
    createdAt: t,
    updatedAt: it.updatedAt || t,
  })
}

/** 旧保养种子名 → 备件台账固定 id（与 equipmentSpareParts 种子一致） */
const LEGACY_SPARE_NAME_TO_ID = {
  切削液: 'eq-sp-1',
  导电嘴: 'eq-sp-2',
  '锂基脂 EP2': 'eq-sp-3',
}

/** 旧保养项 → 单选完成判定 + 内容进描述 */
function fromLegacyMaintainItem(it) {
  const t = it.createdAt || nowText()
  const spareText = it.spare && it.spare !== '无' ? String(it.spare).trim() : ''
  const spareId = spareText ? LEGACY_SPARE_NAME_TO_ID[spareText] : ''
  return createEquipmentMetricField({
    id: it.id,
    code: it.code,
    name: it.name,
    type: 'radio',
    category: it.maintainType?.includes('液压') ? '液压' : '清洁',
    scenes: [EQUIPMENT_METRIC_SCENE.MAINTAIN],
    inputMode: EQUIPMENT_INPUT_MODE.DONE,
    maintainType: it.maintainType || '日常保养',
    hours: it.hours != null ? Number(it.hours) : null,
    sparePartIds: spareId ? [spareId] : [],
    spare: spareText,
    required: true,
    options: ['已完成', '未完成'],
    optionRows: [
      { value: '已完成', isDefault: false, allowFill: false, fillPlaceholder: '' },
      { value: '未完成', isDefault: true, allowFill: false, fillPlaceholder: '' },
    ],
    defaultValue: '未完成',
    judgeRule: QC_FIELD_JUDGE_RULE.OPTION_PASS,
    passOptions: ['已完成'],
    standardText: it.content || '',
    description: '',
    placeholder: '',
    creator: it.creator || '系统管理员',
    createdAt: t,
    updatedAt: it.updatedAt || t,
  })
}

/** 种子：迁移原点检项 + 保养项（作业型） */
export function createEquipmentMetricLibrarySeed() {
  const fromInsp = createInspectionItemSeed().map(fromLegacyInspectionItem)
  const fromMain = createMaintainItemSeed().map(fromLegacyMaintainItem)
  return [...fromInsp, ...fromMain]
}

export function cloneEquipmentMetricFields() {
  return createEquipmentMetricLibrarySeed().map((f) =>
    createEquipmentMetricField({
      ...f,
      options: f.options ? [...f.options] : [],
      scenes: f.scenes ? [...f.scenes] : undefined,
      children: f.children,
    }),
  )
}

export function filterEquipmentMetricFields(list = [], filters = {}) {
  return (list || []).filter((row) => {
    if (filters.status && row.status !== filters.status) return false
    if (filters.category && row.category !== filters.category) return false
    if (filters.type && row.type !== filters.type) return false
    if (filters.scene && !(row.scenes || []).includes(filters.scene)) return false
    if (filters.code && !(row.code || '').includes(String(filters.code).trim())) return false
    if (filters.name && !(row.name || '').includes(String(filters.name).trim())) return false
    if (filters.keyword) {
      const kw = String(filters.keyword).trim().toLowerCase()
      const hay =
        `${row.code || ''} ${row.name || ''} ${row.part || ''} ${row.method || ''}`.toLowerCase()
      if (!hay.includes(kw)) return false
    }
    return true
  })
}

export function nextEquipmentMetricCode(list = []) {
  const nums = (list || [])
    .map((f) => {
      const m = String(f.code || '').match(/EQ_FIELD_(\d+)/i)
      return m ? Number(m[1]) : 0
    })
    .filter((n) => n > 0)
  const next = (nums.length ? Math.max(...nums) : 0) + 1
  return `EQ_FIELD_${String(next).padStart(3, '0')}`
}

/** 库字段 → 点检/保养方案明细快照（保留执行兼容 checkType） */
export function libraryFieldToEquipmentPlanItem(lib = {}) {
  const standard = pickFieldStandardProps(lib)
  const complex = pickComplexFieldProps(lib)
  const checkType = lib.type === 'number' ? '数值' : '勾选'
  const isMaintain = primaryEquipmentScene(lib) === EQUIPMENT_METRIC_SCENE.MAINTAIN
  return {
    id: lib.id,
    code: lib.code,
    name: lib.name,
    type: lib.type,
    required: Boolean(lib.required),
    checkType,
    standard: lib.standardText || buildStandardText({ ...lib, ...standard }) || '',
    part: lib.part || '',
    method: lib.method || '',
    unit: lib.unit || '',
    options: lib.options ? [...lib.options] : [],
    optionRows: normalizeOptionRows(lib),
    ...standard,
    ...complex,
    libraryFieldId: lib.id || '',
    // 保养指标快照：与指标库表单字段对齐
    maintainType: isMaintain ? String(lib.maintainType || '').trim() : '',
    hours: isMaintain && lib.hours != null && lib.hours !== '' ? Number(lib.hours) : null,
    sparePartIds: isMaintain
      ? Array.isArray(lib.sparePartIds)
        ? lib.sparePartIds.filter(Boolean)
        : []
      : [],
    spare: isMaintain ? String(lib.spare || '').trim() : '',
    standardText:
      lib.standardText ||
      (isComplexField(lib)
        ? lib.type === 'composite'
          ? '含子项分别判定'
          : '多点测点录入'
        : buildStandardText({ ...lib, ...standard })),
  }
}
