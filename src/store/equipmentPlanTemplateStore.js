/**
 * 设备维保方案 Store（业务类型 bizScope = 点检 | 巡检 | 保养）
 * 启用冲突检测对齐质检：同 bizScope + 同 scopeType 下对象不可重叠
 */
import { reactive } from 'vue'
import dayjs from 'dayjs'
import {
  EQUIPMENT_PLAN_BIZ_SCOPE,
  EQUIPMENT_PLAN_SCOPE_TYPE,
  cloneEquipmentPlanTemplates,
  createEquipmentPlanTemplate,
  filterEquipmentPlanTemplates,
  metricSceneForPlanBizScope,
  metricToPlanField,
  nextEquipmentPlanTemplateCode,
  planTemplateToLegacyMaintainPlan,
  planTemplateToLegacyStandard,
} from '@/mock/equipmentPlanTemplate'
import { pickMetricFieldsForPlan } from '@/store/equipmentMetricLibraryStore'
import {
  applyQcTemplateConflictResolution,
  findEnabledScopeConflicts,
} from '@/utils/qcTemplateConflictService'
import { appendEquipmentTemplateOperationLog } from '@/utils/equipmentTemplateOperationLog'

const SEED_KEY = 'i_doms_equipment_plan_template_seed_v'
/** v2：适用范围 global|single|category + 整单结论 sheetPassRule */
/** v3：业务类型增加巡检演示模板 */
const SEED_VERSION = '3'

function nowText() {
  return dayjs().format('YYYY-MM-DD HH:mm:ss')
}

function initTemplates() {
  try {
    if (localStorage.getItem(SEED_KEY) !== SEED_VERSION) {
      localStorage.setItem(SEED_KEY, SEED_VERSION)
      return cloneEquipmentPlanTemplates()
    }
  } catch {
    /* ignore */
  }
  return cloneEquipmentPlanTemplates()
}

export const equipmentPlanTemplateState = reactive({
  templates: initTemplates(),
})

export function ensureEquipmentPlanTemplateSeed() {
  if (!equipmentPlanTemplateState.templates.length) {
    equipmentPlanTemplateState.templates.splice(0, 0, ...cloneEquipmentPlanTemplates())
    try {
      localStorage.setItem(SEED_KEY, SEED_VERSION)
    } catch {
      /* ignore */
    }
    return true
  }
  return false
}

export function listEquipmentPlanTemplates(filters = {}) {
  return filterEquipmentPlanTemplates(equipmentPlanTemplateState.templates, filters)
}

export function getEquipmentPlanTemplateById(id) {
  return equipmentPlanTemplateState.templates.find((t) => t.id === id) || null
}

function resolveBizScope(raw) {
  if (raw === EQUIPMENT_PLAN_BIZ_SCOPE.MAINTAIN) return EQUIPMENT_PLAN_BIZ_SCOPE.MAINTAIN
  if (raw === EQUIPMENT_PLAN_BIZ_SCOPE.PATROL) return EQUIPMENT_PLAN_BIZ_SCOPE.PATROL
  return EQUIPMENT_PLAN_BIZ_SCOPE.INSP
}

/** 同业务类型下启用范围冲突（迁自质检 findQcTemplateConflicts） */
export function findEquipmentPlanTemplateConflicts(payload = {}) {
  const scope = String(payload.bizScope || '').trim()
  if (!scope || !payload.scopeType) {
    return { hasConflict: false, conflicts: [], kind: payload.scopeType }
  }
  return findEnabledScopeConflicts(equipmentPlanTemplateState.templates, {
    id: payload.id,
    bizScope: scope,
    scopeType: payload.scopeType,
    objects: payload.objects || [],
  })
}

export function addEquipmentPlanTemplate(payload = {}, operator = 'admin1') {
  const bizScope = resolveBizScope(payload.bizScope)
  if (!String(payload.name || '').trim()) return { ok: false, message: '请输入方案名称' }
  const fields = Array.isArray(payload.fields) ? payload.fields : []
  if (!fields.length) return { ok: false, message: '请至少从指标库添加一个指标' }
  const now = nowText()
  const row = createEquipmentPlanTemplate({
    ...payload,
    id: `eq-pt-${Date.now()}`,
    code:
      String(payload.code || '').trim() ||
      nextEquipmentPlanTemplateCode(equipmentPlanTemplateState.templates, bizScope),
    bizScope,
    fields,
    // 对齐质检：新建默认停用，列表启用后再参与任务生成
    status: '停用',
    creator: operator,
    createdAt: now,
    updater: operator,
    updatedAt: now,
    operationLogs: [],
  })
  appendEquipmentTemplateOperationLog(row, {
    operatedAt: now,
    operator,
    action: '创建',
    remark: '新建维保方案',
  })
  equipmentPlanTemplateState.templates.unshift(row)
  return { ok: true, template: row }
}

export function updateEquipmentPlanTemplate(id, payload = {}, operator = 'admin1') {
  const row = getEquipmentPlanTemplateById(id)
  if (!row) return { ok: false, message: '方案不存在' }
  const fields = Array.isArray(payload.fields) ? payload.fields : row.fields
  if (!fields.length) return { ok: false, message: '请至少保留一个指标' }
  const next = createEquipmentPlanTemplate({
    ...row,
    ...payload,
    id: row.id,
    // 编辑保存不直接改启停；启停走 enable/disable
    status: row.status,
    fields,
    creator: row.creator,
    createdAt: row.createdAt,
    updater: operator,
    updatedAt: nowText(),
    operationLogs: row.operationLogs || [],
  })
  Object.assign(row, next)
  appendEquipmentTemplateOperationLog(row, {
    operator,
    action: '更新',
    remark: '保存方案修改',
  })
  return { ok: true, template: row }
}

/**
 * 启用维保方案。冲突时返回 needConflict，由 UI 弹冲突框后带 conflictResolution 重试
 */
export function enableEquipmentPlanTemplate(id, { conflictResolution, operator = 'admin1' } = {}) {
  const row = getEquipmentPlanTemplateById(id)
  if (!row) return { ok: false, message: '方案不存在' }
  if (row.status === '启用') return { ok: true, template: row }

  const conflict = findEquipmentPlanTemplateConflicts({
    id: row.id,
    bizScope: row.bizScope,
    scopeType: row.scopeType,
    objects: row.objects || [],
  })

  if (conflict.hasConflict && !conflictResolution) {
    return { ok: false, needConflict: true, conflict, template: row }
  }

  if (conflict.hasConflict && conflictResolution) {
    const { objectsToSave } = applyQcTemplateConflictResolution(
      equipmentPlanTemplateState.templates,
      row.objects || [],
      conflict.conflicts,
      conflictResolution,
      operator,
    )
    if (row.scopeType !== EQUIPMENT_PLAN_SCOPE_TYPE.GLOBAL && !objectsToSave.length) {
      return { ok: false, message: '跳过冲突后无剩余适用对象，无法启用' }
    }
    row.objects = objectsToSave
  }

  row.status = '启用'
  row.updater = operator
  row.updatedAt = nowText()
  appendEquipmentTemplateOperationLog(row, {
    operator,
    action: '启用',
    remark: '启用维保方案',
  })
  return { ok: true, template: row }
}

export function disableEquipmentPlanTemplate(id, operator = 'admin1') {
  const row = getEquipmentPlanTemplateById(id)
  if (!row) return { ok: false, message: '方案不存在' }
  if (row.status !== '启用') return { ok: true, template: row }
  row.status = '停用'
  row.updater = operator
  row.updatedAt = nowText()
  appendEquipmentTemplateOperationLog(row, {
    operator,
    action: '停用',
    remark: '停用维保方案',
  })
  return { ok: true, template: row }
}

/** @deprecated 请用 enable/disable；保留给旧调用 */
export function toggleEquipmentPlanTemplateStatus(id, operator = 'admin1') {
  const row = getEquipmentPlanTemplateById(id)
  if (!row) return { ok: false, message: '方案不存在' }
  if (row.status === '启用') return disableEquipmentPlanTemplate(id, operator)
  return enableEquipmentPlanTemplate(id, { operator })
}

export function deleteEquipmentPlanTemplate(id) {
  const row = getEquipmentPlanTemplateById(id)
  if (!row) return { ok: false, message: '方案不存在' }
  if (row.status === '启用') return { ok: false, message: '请先停用后再删除' }
  const idx = equipmentPlanTemplateState.templates.findIndex((t) => t.id === id)
  if (idx < 0) return { ok: false, message: '方案不存在' }
  equipmentPlanTemplateState.templates.splice(idx, 1)
  return { ok: true }
}

/** 启用中的点检方案（旧 standard 形态，供任务生成） */
export function listEnabledInspectionPlanAsStandards() {
  return listEquipmentPlanTemplates({
    bizScope: EQUIPMENT_PLAN_BIZ_SCOPE.INSP,
    status: '启用',
  }).map(planTemplateToLegacyStandard)
}

/** 启用中的巡检方案（旧 standard 形态，供巡检任务生成） */
export function listEnabledPatrolPlanAsStandards() {
  return listEquipmentPlanTemplates({
    bizScope: EQUIPMENT_PLAN_BIZ_SCOPE.PATROL,
    status: '启用',
  }).map(planTemplateToLegacyStandard)
}

/** 启用中的保养方案（旧 plan 形态） */
export function listEnabledMaintainPlansFromTemplates() {
  return listEquipmentPlanTemplates({
    bizScope: EQUIPMENT_PLAN_BIZ_SCOPE.MAINTAIN,
    status: '启用',
  }).map(planTemplateToLegacyMaintainPlan)
}

/** 从指标库挑入方案 fields（巡检按点巡检指标 scenes=点检 过滤） */
export function pickMetricsIntoPlanFields(libraryIds = [], currentFields = [], bizScope = '') {
  const scene = metricSceneForPlanBizScope(bizScope)
  const { added, skipped } = pickMetricFieldsForPlan(libraryIds, currentFields, scene)
  const start = currentFields.length
  const normalized = added.map((snap, i) =>
    metricToPlanField(
      {
        id: snap.libraryFieldId || snap.id,
        code: snap.code,
        name: snap.name,
        type: snap.type,
        required: snap.required,
        options: snap.options,
        optionRows: snap.optionRows,
        judgeRule: snap.judgeRule,
        standardMin: snap.standardMin,
        standardMax: snap.standardMax,
        standardValue: snap.standardValue,
        passOptions: snap.passOptions,
        standardText: snap.standardText,
        withUnit: snap.withUnit,
        unit: snap.unit,
        unitPosition: snap.unitPosition,
        allowDecimal: snap.allowDecimal,
        children: snap.children,
        part: snap.part,
        method: snap.method,
        description: snap.description,
        placeholder: snap.placeholder,
      },
      start + i,
    ),
  )
  return { ok: true, added: normalized, skipped }
}
