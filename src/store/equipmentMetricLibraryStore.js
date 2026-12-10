/**
 * 设备指标库 Store（独立 localStorage，不并入质检检验项库）
 */
import { reactive } from 'vue'
import dayjs from 'dayjs'
import {
  cloneEquipmentMetricFields,
  createEquipmentMetricField,
  filterEquipmentMetricFields,
  libraryFieldToEquipmentPlanItem,
  nextEquipmentMetricCode,
} from '@/mock/equipmentMetricLibrary'
import { appendEquipmentTemplateOperationLog } from '@/utils/equipmentTemplateOperationLog'

/** 由 equipmentStore 注入，避免与设备主 Store 循环依赖 */
let planRefChecker = null

/** 注册「指标是否被点检/保养方案引用」检查器 */
export function registerEquipmentMetricPlanRefChecker(fn) {
  planRefChecker = typeof fn === 'function' ? fn : null
}

const LIBRARY_SEED_KEY = 'i_doms_equipment_metric_library_seed_v'
/** v4：保养 sparePartIds 对接备件台账 */
const LIBRARY_SEED_VERSION = '4'

function nowText() {
  return dayjs().format('YYYY-MM-DD HH:mm:ss')
}

function initLibraryFields() {
  try {
    if (localStorage.getItem(LIBRARY_SEED_KEY) !== LIBRARY_SEED_VERSION) {
      localStorage.setItem(LIBRARY_SEED_KEY, LIBRARY_SEED_VERSION)
      return cloneEquipmentMetricFields()
    }
  } catch {
    /* ignore */
  }
  return cloneEquipmentMetricFields()
}

export const equipmentMetricLibraryState = reactive({
  fields: initLibraryFields(),
})

/** 热更新时保证演示复合项存在 */
export function ensureEquipmentMetricDemoSeed() {
  const all = cloneEquipmentMetricFields()
  let changed = false
  const demo = all.find((f) => f.code === 'EQ_RUN_TEST')
  if (demo) {
    const idx = equipmentMetricLibraryState.fields.findIndex((f) => f.code === 'EQ_RUN_TEST')
    if (idx < 0) {
      equipmentMetricLibraryState.fields.unshift(demo)
      changed = true
    }
  }
  // 若库被清空，整包重种
  if (!equipmentMetricLibraryState.fields.length) {
    equipmentMetricLibraryState.fields.splice(0, 0, ...all)
    changed = true
  }
  if (changed) {
    try {
      localStorage.setItem(LIBRARY_SEED_KEY, LIBRARY_SEED_VERSION)
    } catch {
      /* ignore */
    }
  }
  return changed
}

export function listEquipmentMetricFields(filters = {}) {
  return filterEquipmentMetricFields(equipmentMetricLibraryState.fields, filters)
}

export function getEquipmentMetricFieldById(id) {
  return equipmentMetricLibraryState.fields.find((f) => f.id === id) || null
}

export function getEquipmentMetricFieldByCode(code) {
  const c = String(code || '')
    .trim()
    .toUpperCase()
  if (!c) return null
  return (
    equipmentMetricLibraryState.fields.find(
      (f) =>
        String(f.code || '')
          .trim()
          .toUpperCase() === c,
    ) || null
  )
}

/** 是否被点检方案或保养方案引用（按 id；依赖 registerEquipmentMetricPlanRefChecker） */
export function isEquipmentMetricFieldReferenced(id) {
  if (!id || !planRefChecker) return false
  return Boolean(planRefChecker(id))
}

export function addEquipmentMetricField(payload = {}, operator = 'admin1') {
  const code =
    String(payload.code || '').trim() || nextEquipmentMetricCode(equipmentMetricLibraryState.fields)
  if (getEquipmentMetricFieldByCode(code)) {
    return { ok: false, message: `指标编码「${code}」已存在` }
  }
  if (!String(payload.name || '').trim()) {
    return { ok: false, message: '请输入指标名称' }
  }
  if (!payload.type) {
    return { ok: false, message: '请选择指标类型' }
  }
  const now = nowText()
  const row = createEquipmentMetricField({
    ...payload,
    id: payload.id || `eq-mf-${Date.now()}`,
    code,
    status: payload.status || '启用',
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
    remark: '新建指标',
  })
  equipmentMetricLibraryState.fields.unshift(row)
  return { ok: true, field: row }
}

export function updateEquipmentMetricField(id, payload = {}, operator = 'admin1') {
  const row = getEquipmentMetricFieldById(id)
  if (!row) return { ok: false, message: '指标不存在' }
  const nextCode = payload.code != null ? String(payload.code).trim() : row.code
  const dup = getEquipmentMetricFieldByCode(nextCode)
  if (dup && dup.id !== id) {
    return { ok: false, message: `指标编码「${nextCode}」已存在` }
  }
  const next = createEquipmentMetricField({
    ...row,
    ...payload,
    id: row.id,
    code: nextCode,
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
    remark: '保存指标修改',
  })
  return { ok: true, field: row }
}

export function toggleEquipmentMetricFieldStatus(id, operator = 'admin1') {
  const row = getEquipmentMetricFieldById(id)
  if (!row) return { ok: false, message: '指标不存在' }
  const next = row.status === '启用' ? '停用' : '启用'
  row.status = next
  row.updater = operator
  row.updatedAt = nowText()
  appendEquipmentTemplateOperationLog(row, {
    operator,
    action: next,
    remark: `${next}指标`,
  })
  return { ok: true, field: row }
}

export function deleteEquipmentMetricField(id) {
  const row = getEquipmentMetricFieldById(id)
  if (!row) return { ok: false, message: '指标不存在' }
  if (row.isSystem) return { ok: false, message: '系统默认指标不可删除' }
  if (row.status === '启用') return { ok: false, message: '请先停用后再删除' }
  if (isEquipmentMetricFieldReferenced(id)) {
    return { ok: false, message: '该指标已被点检/保养方案引用，不可删除，请保持停用' }
  }
  const idx = equipmentMetricLibraryState.fields.findIndex((f) => f.id === id)
  if (idx < 0) return { ok: false, message: '指标不存在' }
  equipmentMetricLibraryState.fields.splice(idx, 1)
  return { ok: true }
}

/**
 * 方案从表单挑选指标：去重、仅启用项，返回方案明细快照
 * @param {string[]} libraryIds
 * @param {Array} currentItems 已有明细（按 code 去重）
 * @param {'点检'|'保养'|''} scene 可选场景过滤
 */
export function pickMetricFieldsForPlan(libraryIds = [], currentItems = [], scene = '') {
  const ids = Array.isArray(libraryIds) ? libraryIds : []
  const existingCodes = new Set(
    (currentItems || [])
      .map((f) =>
        String(f.code || '')
          .trim()
          .toUpperCase(),
      )
      .filter(Boolean),
  )
  const added = []
  const skipped = []
  ids.forEach((id) => {
    const lib = getEquipmentMetricFieldById(id)
    if (!lib) {
      skipped.push({ id, reason: '不存在' })
      return
    }
    if (lib.status !== '启用') {
      skipped.push({ id, code: lib.code, reason: '已停用' })
      return
    }
    if (scene && !(lib.scenes || []).includes(scene)) {
      skipped.push({ id, code: lib.code, reason: `不适用${scene}` })
      return
    }
    const code = String(lib.code || '')
      .trim()
      .toUpperCase()
    if (existingCodes.has(code)) {
      skipped.push({ id, code: lib.code, reason: '方案中已存在' })
      return
    }
    existingCodes.add(code)
    added.push(libraryFieldToEquipmentPlanItem(lib))
  })
  return { ok: true, added, skipped }
}

export { filterEquipmentMetricFields, libraryFieldToEquipmentPlanItem }
