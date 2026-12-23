/**
 * 设备维保方案（对齐质检模板形态；业务类型：点检 / 巡检 / 保养）
 * 独立种子，不写入 qcTemplateStore
 */
import dayjs from 'dayjs'
import {
  QC_FIELD_JUDGE_RULE,
  buildStandardText,
  pickFieldStandardProps,
} from '@/utils/qcFieldStandard'
import { QC_TASK_RESULT } from '@/constants/qcTaskResult'
import { QC_TEMPLATE_SHEET_PASS_RULE, normalizeSheetPassRule } from '@/utils/qcTemplateSheetPass'
import { normalizeSheetConclusionOptionItems } from '@/utils/qcConclusionField'
import { pickComplexFieldProps } from '@/utils/qcComplexField'
import {
  EQUIPMENT_METRIC_SCENE,
  libraryFieldToEquipmentPlanItem,
} from '@/mock/equipmentMetricLibrary'
import {
  createInspectionStandardSeed,
  createMaintainPlanSeed,
  createEquipmentCategorySeed,
} from '@/mock/equipmentSeed'
import { getEquipmentMetricFieldById } from '@/store/equipmentMetricLibraryStore'

export const equipmentPlanTemplateStatusOptions = ['启用', '停用']

/** 业务类型（点检 / 巡检 / 保养；巡检与点检共用点巡检指标） */
export const EQUIPMENT_PLAN_BIZ_SCOPE = {
  INSP: '点检',
  PATROL: '巡检',
  MAINTAIN: '保养',
}

export const equipmentPlanBizScopeOptions = [
  EQUIPMENT_PLAN_BIZ_SCOPE.INSP,
  EQUIPMENT_PLAN_BIZ_SCOPE.PATROL,
  EQUIPMENT_PLAN_BIZ_SCOPE.MAINTAIN,
]

/** 模板业务类型 → 指标库 scenes 过滤值（巡检复用点检） */
export function metricSceneForPlanBizScope(bizScope) {
  if (bizScope === EQUIPMENT_PLAN_BIZ_SCOPE.MAINTAIN) return EQUIPMENT_METRIC_SCENE.MAINTAIN
  return EQUIPMENT_METRIC_SCENE.INSP
}

/** 适用范围：对齐质检模板（全局 / 单设备 / 设备分类） */
export const EQUIPMENT_PLAN_SCOPE_TYPE = {
  GLOBAL: 'global',
  SINGLE: 'single',
  CATEGORY: 'category',
}

export const equipmentPlanScopeTypeOptions = [
  { value: EQUIPMENT_PLAN_SCOPE_TYPE.GLOBAL, label: '全局' },
  { value: EQUIPMENT_PLAN_SCOPE_TYPE.SINGLE, label: '单设备' },
  { value: EQUIPMENT_PLAN_SCOPE_TYPE.CATEGORY, label: '设备分类' },
]

export function equipmentPlanScopeTypeLabel(scopeType) {
  return equipmentPlanScopeTypeOptions.find((o) => o.value === scopeType)?.label || '—'
}

function nowText() {
  return dayjs().format('YYYY-MM-DD HH:mm:ss')
}

/** 方案内字段快照（对齐质检 fields[]，无质检系统固定项） */
export function normalizePlanField(f = {}, idx = 0) {
  const standard = pickFieldStandardProps(f)
  const complex = pickComplexFieldProps(f)
  return {
    code: String(f.code || '').trim() || `F_${idx + 1}`,
    name: String(f.name || '').trim(),
    type: f.type || (f.checkType === '数值' ? 'number' : 'radio'),
    required: f.required !== false,
    allowDecimal: Boolean(f.allowDecimal),
    description: f.description || '',
    placeholder: f.placeholder || '',
    options: Array.isArray(f.options) ? [...f.options] : [],
    optionRows: Array.isArray(f.optionRows) ? f.optionRows.map((o) => ({ ...o })) : [],
    defaultValue: f.defaultValue ?? '',
    format: f.format || '',
    charLimit: f.charLimit ?? null,
    sortOrder: f.sortOrder ?? 10 + idx * 10,
    keyForSheetPass: Boolean(f.keyForSheetPass),
    libraryFieldId: f.libraryFieldId || f.id || '',
    part: f.part || '',
    method: f.method || '',
    checkType: f.checkType || (f.type === 'number' ? '数值' : '勾选'),
    standard: f.standard || f.standardText || '',
    // 保养项目快照（与指标库「保养指标」表单对齐）
    maintainType: String(f.maintainType || '').trim(),
    hours: f.hours != null && f.hours !== '' ? Number(f.hours) : null,
    sparePartIds: Array.isArray(f.sparePartIds) ? f.sparePartIds.filter(Boolean) : [],
    spare: String(f.spare || '').trim(),
    ...standard,
    ...complex,
    standardText: f.standardText || f.standard || buildStandardText({ ...f, ...standard }) || '',
  }
}

/**
 * 点巡检结论映射（行业常用正常/异常，不用质检「合格」）
 * value 仍用 QC_TASK_RESULT 以便复用整单判定工具
 */
export const EQUIPMENT_CONCLUSION_RESULT_OPTIONS = [
  { label: '正常', value: QC_TASK_RESULT.PASS },
  { label: '异常', value: QC_TASK_RESULT.FAIL },
  { label: '待观察', value: QC_TASK_RESULT.PARTIAL },
]

/** 维保默认结论：正常 / 异常（对齐点检行业习惯） */
export function createDefaultEquipmentConclusionOptions() {
  return [
    { value: '正常', result: QC_TASK_RESULT.PASS, locked: true, isDefault: true },
    { value: '异常', result: QC_TASK_RESULT.FAIL, locked: true, isDefault: false },
  ]
}

export function createEquipmentPlanTemplate(partial = {}) {
  const bizScope =
    partial.bizScope === EQUIPMENT_PLAN_BIZ_SCOPE.MAINTAIN
      ? EQUIPMENT_PLAN_BIZ_SCOPE.MAINTAIN
      : partial.bizScope === EQUIPMENT_PLAN_BIZ_SCOPE.PATROL
        ? EQUIPMENT_PLAN_BIZ_SCOPE.PATROL
        : EQUIPMENT_PLAN_BIZ_SCOPE.INSP
  const fields = (Array.isArray(partial.fields) ? partial.fields : []).map((f, i) =>
    normalizePlanField(f, i),
  )
  const scopeType =
    partial.scopeType === EQUIPMENT_PLAN_SCOPE_TYPE.SINGLE ||
    partial.scopeType === EQUIPMENT_PLAN_SCOPE_TYPE.CATEGORY ||
    partial.scopeType === EQUIPMENT_PLAN_SCOPE_TYPE.GLOBAL
      ? partial.scopeType
      : partial.category
        ? EQUIPMENT_PLAN_SCOPE_TYPE.CATEGORY
        : EQUIPMENT_PLAN_SCOPE_TYPE.GLOBAL
  const objects =
    Array.isArray(partial.objects) && partial.objects.length
      ? partial.objects.map((o) => ({ ...o }))
      : partial.category
        ? [{ type: 'category', value: partial.category, label: partial.category }]
        : []
  const sheetPassRule = normalizeSheetPassRule(
    partial.sheetPassRule ?? QC_TEMPLATE_SHEET_PASS_RULE.MANUAL,
  )
  const sheetConclusionOptionItems = normalizeSheetConclusionOptionItems(
    partial.sheetConclusionOptionItems ?? createDefaultEquipmentConclusionOptions(),
  )
  return {
    id: partial.id || `eq-pt-${Date.now()}`,
    code: String(partial.code || '').trim(),
    name: String(partial.name || '').trim(),
    status: partial.status === '停用' ? '停用' : partial.enabled === false ? '停用' : '启用',
    type: '自定义模板',
    bizScope,
    scopeType,
    objects,
    /** 兼容旧方案：主适用分类（取 objects 首个分类或 category） */
    category: partial.category || objects.find((o) => o.type === 'category')?.value || '',
    // 点检/保养频次均由调度配置；以下字段仅兼容旧数据
    cycle: partial.cycle || '',
    cycleDays: Number(partial.cycleDays) > 0 ? Number(partial.cycleDays) : 0,
    leadDays: Number(partial.leadDays) >= 0 ? Number(partial.leadDays) : 0,
    // 需停机/角色兼容旧字段，默认不在模板配置
    needStop: Boolean(partial.needStop),
    role: partial.role || '',
    fields,
    fieldCount: fields.length,
    sheetPassRule,
    sheetConclusionOptionItems,
    /** 兼容旧 itemIds */
    itemIds: Array.isArray(partial.itemIds)
      ? partial.itemIds.filter(Boolean)
      : fields.map((f) => f.libraryFieldId).filter(Boolean),
    remark: partial.remark || '',
    creator: partial.creator || 'admin1',
    createdAt: partial.createdAt || nowText(),
    updater: partial.updater || partial.creator || 'admin1',
    updatedAt: partial.updatedAt || partial.createdAt || nowText(),
  }
}

/** 指标库项 → 方案 fields 行 */
export function metricToPlanField(lib, idx = 0) {
  const snap = libraryFieldToEquipmentPlanItem(lib)
  return normalizePlanField(
    {
      ...snap,
      sortOrder: 10 + idx * 10,
      placeholder: lib.placeholder || '',
      description: lib.description || '',
    },
    idx,
  )
}

function fieldsFromItemIds(itemIds = []) {
  return (itemIds || [])
    .map((id, i) => {
      const lib = getEquipmentMetricFieldById(id)
      return lib ? metricToPlanField(lib, i) : null
    })
    .filter(Boolean)
}

/** 种子：由旧点检方案 + 保养方案迁移 */
export function createEquipmentPlanTemplateSeed() {
  const cats = createEquipmentCategorySeed()
  const defaultCat = cats[0]?.name || '机加工设备'
  const insp = createInspectionStandardSeed().map((s) => {
    let fields = []
    try {
      fields = fieldsFromItemIds(s.itemIds)
    } catch {
      fields = (s.items || []).map((it, i) =>
        normalizePlanField(
          {
            ...it,
            code: it.code || `LEGACY_${i + 1}`,
            type: it.checkType === '数值' ? 'number' : 'radio',
            options: it.checkType === '数值' ? [] : ['正常', '异常'],
            judgeRule:
              it.checkType === '数值' ? QC_FIELD_JUDGE_RULE.RANGE : QC_FIELD_JUDGE_RULE.OPTION_PASS,
            passOptions: it.checkType === '数值' ? [] : ['正常'],
            libraryFieldId: it.id,
          },
          i,
        ),
      )
    }
    return createEquipmentPlanTemplate({
      id: s.id,
      code: s.code,
      name: s.name,
      bizScope: EQUIPMENT_PLAN_BIZ_SCOPE.INSP,
      status: s.enabled !== false ? '启用' : '停用',
      category: s.category || defaultCat,
      scopeType: EQUIPMENT_PLAN_SCOPE_TYPE.CATEGORY,
      objects: [{ type: 'category', value: s.category, label: s.category }],
      cycle: s.cycle || '每日',
      fields,
      itemIds: s.itemIds || [],
      remark: s.remark || '',
      creator: s.creator,
      createdAt: s.createdAt,
      updatedAt: s.updatedAt,
    })
  })

  const main = createMaintainPlanSeed().map((p) => {
    let fields = []
    try {
      fields = fieldsFromItemIds(p.itemIds)
    } catch {
      fields = []
    }
    return createEquipmentPlanTemplate({
      id: p.id,
      code: p.code,
      name: p.name,
      bizScope: EQUIPMENT_PLAN_BIZ_SCOPE.MAINTAIN,
      status: p.enabled !== false ? '启用' : '停用',
      category: p.category || defaultCat,
      scopeType: EQUIPMENT_PLAN_SCOPE_TYPE.CATEGORY,
      objects: [{ type: 'category', value: p.category, label: p.category }],
      cycleDays: p.cycleDays,
      leadDays: p.leadDays,
      needStop: p.needStop,
      role: p.role,
      fields,
      itemIds: p.itemIds || [],
      remark: p.remark || '',
      creator: p.creator,
      createdAt: p.createdAt,
      updatedAt: p.updatedAt,
    })
  })

  // 演示：复制首条点检方案为巡检模板
  const patrol = insp[0]
    ? [
        createEquipmentPlanTemplate({
          ...insp[0],
          id: 'eq-pt-patrol-demo',
          code: 'XJFA-001',
          name: `${insp[0].name}（巡检）`,
          bizScope: EQUIPMENT_PLAN_BIZ_SCOPE.PATROL,
        }),
      ]
    : []

  const processCategories = [
    '反应设备',
    '换热设备',
    '分离设备',
    '储运设备',
    '输送设备',
    '干燥设备',
    '计量灌装',
    '公用工程',
    '焊接设备',
    '其他',
  ]
  const processObjects = processCategories.map((name) => ({
    type: 'category',
    value: name,
    label: name,
  }))
  const processInsp = insp[0]
    ? [
        createEquipmentPlanTemplate({
          ...insp[0],
          id: 'eq-is-process',
          code: 'IS-PROCESS-DAY',
          name: '流程设备日点检',
          category: '反应设备',
          scopeType: EQUIPMENT_PLAN_SCOPE_TYPE.CATEGORY,
          objects: processObjects,
          remark: '覆盖流程型台账分类，手工新增点检任务按此匹配检查项',
        }),
      ]
    : []
  const processPatrol = processInsp[0]
    ? [
        createEquipmentPlanTemplate({
          ...processInsp[0],
          id: 'eq-pt-patrol-process',
          code: 'XJFA-002',
          name: '流程设备巡检',
          bizScope: EQUIPMENT_PLAN_BIZ_SCOPE.PATROL,
        }),
      ]
    : []

  return [...insp, ...processInsp, ...patrol, ...processPatrol, ...main]
}

export function cloneEquipmentPlanTemplates() {
  return createEquipmentPlanTemplateSeed().map((t) => createEquipmentPlanTemplate({ ...t }))
}

export function filterEquipmentPlanTemplates(list = [], filters = {}) {
  const scopeObjectKw = String(filters.scopeObject || '')
    .trim()
    .toLowerCase()
  const creator = String(filters.creator || '').trim()
  const createdAtRange = filters.createdAtRange
  return (list || []).filter((row) => {
    if (filters.status && row.status !== filters.status) return false
    if (filters.bizScope && row.bizScope !== filters.bizScope) return false
    if (filters.category && row.category !== filters.category) return false
    if (filters.keyword) {
      const kw = String(filters.keyword).trim().toLowerCase()
      const hay = `${row.code || ''} ${row.name || ''}`.toLowerCase()
      if (!hay.includes(kw)) return false
    }
    if (scopeObjectKw) {
      const objs = Array.isArray(row.objects) ? row.objects : []
      const labels = objs.map((o) => o.label || o.value).filter(Boolean)
      const scopeType = row.scopeType || EQUIPMENT_PLAN_SCOPE_TYPE.CATEGORY
      const hay = [
        scopeType === EQUIPMENT_PLAN_SCOPE_TYPE.GLOBAL ? '全部设备' : '',
        equipmentPlanScopeTypeLabel(scopeType),
        row.category || '',
        ...labels,
      ]
        .join(' ')
        .toLowerCase()
      if (!hay.includes(scopeObjectKw)) return false
    }
    if (creator && !String(row.creator || '').includes(creator)) return false
    if (
      Array.isArray(createdAtRange) &&
      createdAtRange.length === 2 &&
      createdAtRange[0] &&
      createdAtRange[1]
    ) {
      const day = String(row.createdAt || '').slice(0, 10)
      if (!day || day < createdAtRange[0] || day > createdAtRange[1]) return false
    }
    return true
  })
}

export function nextEquipmentPlanTemplateCode(list = [], bizScope = EQUIPMENT_PLAN_BIZ_SCOPE.INSP) {
  const prefix =
    bizScope === EQUIPMENT_PLAN_BIZ_SCOPE.MAINTAIN
      ? 'BYFA'
      : bizScope === EQUIPMENT_PLAN_BIZ_SCOPE.PATROL
        ? 'XJFA'
        : 'DJFA'
  const nums = (list || [])
    .map((t) => {
      const m = String(t.code || '').match(new RegExp(`${prefix}-(\\d+)`, 'i'))
      return m ? Number(m[1]) : 0
    })
    .filter((n) => n > 0)
  const next = (nums.length ? Math.max(...nums) : 0) + 1
  return `${prefix}-${String(next).padStart(3, '0')}`
}

/**
 * 判断维保方案是否适用于某台设备（对齐质检模板适用范围）
 * 匹配试算优先级：单设备 > 分类 > 全局
 */
export function equipmentPlanMatchesDevice(plan, device) {
  if (!plan || !device) return false
  const scopeType = plan.scopeType || EQUIPMENT_PLAN_SCOPE_TYPE.CATEGORY
  const objects = Array.isArray(plan.objects) ? plan.objects : []
  if (scopeType === EQUIPMENT_PLAN_SCOPE_TYPE.GLOBAL) return true
  if (scopeType === EQUIPMENT_PLAN_SCOPE_TYPE.SINGLE) {
    return objects.some(
      (o) =>
        o.type === 'device' &&
        (o.value === device.id || o.code === device.code || o.value === device.code),
    )
  }
  // 分类：objects 多选，或兼容旧 category 单字段
  const cats = objects
    .filter((o) => o.type === 'category')
    .map((o) => o.value)
    .filter(Boolean)
  if (cats.length) return cats.includes(device.category)
  return Boolean(plan.category) && plan.category === device.category
}

/** 方案 → 旧点检 standard 形态（任务执行兼容） */
export function planTemplateToLegacyStandard(t) {
  if (!t) return null
  return {
    id: t.id,
    code: t.code,
    name: t.name,
    category: t.category,
    scopeType: t.scopeType || EQUIPMENT_PLAN_SCOPE_TYPE.CATEGORY,
    objects: Array.isArray(t.objects) ? t.objects.map((o) => ({ ...o })) : [],
    sheetPassRule: t.sheetPassRule,
    sheetConclusionOptionItems: t.sheetConclusionOptionItems,
    cycle: t.cycle || '每日',
    enabled: t.status === '启用',
    itemIds: t.itemIds || t.fields.map((f) => f.libraryFieldId).filter(Boolean),
    items: (t.fields || []).map((f) => ({
      id: f.libraryFieldId || f.code,
      code: f.code,
      name: f.name,
      type: f.type,
      checkType: f.type === 'number' ? '数值' : '勾选',
      standard: f.standardText || f.standard || '',
      required: f.required !== false,
      keyForSheetPass: Boolean(f.keyForSheetPass),
      libraryFieldId: f.libraryFieldId,
      ...pickFieldStandardProps(f),
      options: f.options,
      optionRows: f.optionRows,
    })),
    remark: t.remark || '',
  }
}

/** 方案 → 旧保养 plan 形态 */
export function planTemplateToLegacyMaintainPlan(t) {
  if (!t) return null
  return {
    id: t.id,
    code: t.code,
    name: t.name,
    category: t.category,
    scopeType: t.scopeType || EQUIPMENT_PLAN_SCOPE_TYPE.CATEGORY,
    objects: Array.isArray(t.objects) ? t.objects.map((o) => ({ ...o })) : [],
    sheetPassRule: t.sheetPassRule,
    sheetConclusionOptionItems: t.sheetConclusionOptionItems,
    cycleDays: t.cycleDays,
    leadDays: t.leadDays,
    needStop: t.needStop,
    role: t.role,
    itemIds: t.itemIds || t.fields.map((f) => f.libraryFieldId).filter(Boolean),
    items: (t.fields || []).map((f) => ({
      ...f,
      id: f.libraryFieldId || f.id || f.code,
      maintainType: f.maintainType || '',
      hours: f.hours != null && f.hours !== '' ? Number(f.hours) : null,
      sparePartIds: Array.isArray(f.sparePartIds) ? f.sparePartIds.filter(Boolean) : [],
      spare: f.spare || '',
      standardText: f.standardText || f.standard || '',
    })),
    enabled: t.status === '启用',
    remark: t.remark || '',
  }
}

export { EQUIPMENT_METRIC_SCENE }
