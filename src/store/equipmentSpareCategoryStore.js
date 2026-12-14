/**
 * 备件分类 Store（最多两级；改名同步备件台账 category 文本）
 */
import { reactive } from 'vue'
import dayjs from 'dayjs'
import { createEquipmentSpareCategorySeed } from '@/mock/equipmentSpareCategory'
import {
  equipmentSparePartState,
  persistEquipmentSpareParts,
} from '@/store/equipmentSparePartStore'
import {
  appendEquipmentTemplateOperationLog,
  seedEquipmentCreateLog,
} from '@/utils/equipmentTemplateOperationLog'

function logOp(record, action, remark, operator) {
  if (!record) return null
  if (action !== '创建') seedEquipmentCreateLog(record)
  return appendEquipmentTemplateOperationLog(record, {
    operator: operator || record.updater || record.creator || 'admin1',
    action,
    remark: remark || '',
  })
}

const SEED_KEY = 'i_doms_equipment_spare_categories_v'
const SEED_VERSION = '1'
const DATA_KEY = 'i_doms_equipment_spare_categories_data_v1'

function nowText() {
  return dayjs().format('YYYY-MM-DD HH:mm:ss')
}

function normalizeCategory(row = {}) {
  return {
    id: row.id,
    code: String(row.code || '').trim(),
    name: String(row.name || '').trim(),
    parentId: row.parentId || null,
    level: Number(row.level) === 2 ? 2 : 1,
    remark: String(row.remark || '').trim(),
    creator: row.creator || '',
    createdAt: row.createdAt || '',
    updater: row.updater || row.creator || '',
    updatedAt: row.updatedAt || '',
    operationLogs: Array.isArray(row.operationLogs) ? row.operationLogs : [],
  }
}

function loadCategories() {
  try {
    if (localStorage.getItem(SEED_KEY) !== SEED_VERSION) {
      const seed = createEquipmentSpareCategorySeed().map(normalizeCategory)
      localStorage.setItem(SEED_KEY, SEED_VERSION)
      localStorage.setItem(DATA_KEY, JSON.stringify(seed))
      return seed
    }
    const raw = localStorage.getItem(DATA_KEY)
    if (raw) {
      const parsed = JSON.parse(raw)
      if (Array.isArray(parsed) && parsed.length) return parsed.map(normalizeCategory)
    }
  } catch {
    /* ignore */
  }
  return createEquipmentSpareCategorySeed().map(normalizeCategory)
}

function persist() {
  try {
    localStorage.setItem(DATA_KEY, JSON.stringify(equipmentSpareCategoryState.categories))
    localStorage.setItem(SEED_KEY, SEED_VERSION)
  } catch {
    /* ignore */
  }
}

export const equipmentSpareCategoryState = reactive({
  categories: loadCategories(),
})

let categorySeq = equipmentSpareCategoryState.categories.length + 10

export function listSpareCategories(filters = {}) {
  const keyword = String(filters.keyword || '').trim()
  return equipmentSpareCategoryState.categories
    .filter((c) => {
      if (!keyword) return true
      return `${c.code}${c.name}`.includes(keyword)
    })
    .slice()
    .sort((a, b) => String(a.code).localeCompare(String(b.code)))
}

export function getSpareCategoryById(id) {
  return equipmentSpareCategoryState.categories.find((c) => c.id === id) || null
}

export function listChildSpareCategories(parentId) {
  if (!parentId) return []
  return equipmentSpareCategoryState.categories
    .filter((c) => c.parentId === parentId)
    .slice()
    .sort((a, b) => String(a.code).localeCompare(String(b.code)))
}

export function listSpareCategoryOptions(level = null) {
  return equipmentSpareCategoryState.categories
    .filter((c) => (level == null ? true : c.level === level))
    .map((c) => ({
      value: c.id,
      label: c.level === 2 ? `${c.name}` : c.name,
      level: c.level,
      name: c.name,
    }))
}

/** 选择器用：全部启用分类（展示名） */
export function listSpareCategorySelectOptions() {
  const map = new Map(equipmentSpareCategoryState.categories.map((c) => [c.id, c]))
  return equipmentSpareCategoryState.categories
    .slice()
    .sort((a, b) => String(a.code).localeCompare(String(b.code)))
    .map((c) => {
      const parent = c.parentId ? map.get(c.parentId) : null
      const label = parent ? `${parent.name} / ${c.name}` : c.name
      return { value: c.id, label, name: c.name }
    })
}

export function addSpareCategory(payload = {}, operator = 'admin1') {
  const name = String(payload.name || '').trim()
  if (!name) return { ok: false, message: '请输入分类名称' }
  if (equipmentSpareCategoryState.categories.some((c) => c.name === name)) {
    return { ok: false, message: `分类「${name}」已存在` }
  }
  const parentId = payload.parentId || null
  const parent = parentId
    ? equipmentSpareCategoryState.categories.find((c) => c.id === parentId)
    : null
  if (parentId && !parent) return { ok: false, message: '上级分类不存在' }
  if (parent && parent.level >= 2) return { ok: false, message: '最多两级分类' }
  categorySeq += 1
  const code =
    String(payload.code || '').trim() ||
    (parent
      ? `${parent.code}${String(categorySeq).padStart(2, '0')}`
      : `SC${String(categorySeq).padStart(2, '0')}`)
  const t = nowText()
  const row = normalizeCategory({
    id: `eq-spc-${Date.now()}`,
    code,
    name,
    parentId: parent ? parent.id : null,
    level: parent ? 2 : 1,
    remark: payload.remark || '',
    creator: operator,
    createdAt: t,
    updater: operator,
    updatedAt: t,
  })
  equipmentSpareCategoryState.categories.push(row)
  logOp(row, '创建', '新建分类', operator)
  persist()
  return { ok: true, category: row }
}

export function updateSpareCategory(id, payload = {}, operator = 'admin1') {
  const row = equipmentSpareCategoryState.categories.find((c) => c.id === id)
  if (!row) return { ok: false, message: '分类不存在' }
  const name = String(payload.name != null ? payload.name : row.name).trim()
  if (!name) return { ok: false, message: '请输入分类名称' }
  if (equipmentSpareCategoryState.categories.some((c) => c.id !== id && c.name === name)) {
    return { ok: false, message: `分类「${name}」已存在` }
  }
  const oldName = row.name
  if (payload.code != null) row.code = String(payload.code).trim() || row.code
  row.name = name
  if (payload.remark != null) row.remark = payload.remark
  row.updater = operator
  row.updatedAt = nowText()
  if (oldName !== name) {
    ;(equipmentSparePartState.parts || []).forEach((p) => {
      if (p.category === oldName) p.category = name
    })
    persistEquipmentSpareParts()
  }
  logOp(row, '更新', '保存修改', operator)
  persist()
  return { ok: true, category: row }
}

export function deleteSpareCategory(id) {
  const row = equipmentSpareCategoryState.categories.find((c) => c.id === id)
  if (!row) return { ok: false, message: '分类不存在' }
  if (equipmentSpareCategoryState.categories.some((c) => c.parentId === id)) {
    return { ok: false, message: '请先删除子分类' }
  }
  if (
    (equipmentSparePartState.parts || []).some(
      (p) => p.categoryId === id || p.category === row.name,
    )
  ) {
    return { ok: false, message: '仍有备件使用该分类，无法删除' }
  }
  const idx = equipmentSpareCategoryState.categories.findIndex((c) => c.id === id)
  equipmentSpareCategoryState.categories.splice(idx, 1)
  persist()
  return { ok: true }
}

export function countSparePartsByCategoryName(name) {
  return (equipmentSparePartState.parts || []).filter(
    (p) => p.category === name || p.categoryName === name,
  ).length
}
