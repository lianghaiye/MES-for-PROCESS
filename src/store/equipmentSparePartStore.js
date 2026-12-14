/**
 * 设备备件台账 Store（主数据；不扣库存）
 */
import { reactive } from 'vue'
import dayjs from 'dayjs'
import {
  buildSpareSnapshotText,
  createEquipmentSparePartSeed,
  formatSparePartLabel,
  matchSparePartIdByName,
  nextSparePartCode,
} from '@/mock/equipmentSpareParts'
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

const SEED_KEY = 'i_doms_equipment_spare_parts_v'
const SEED_VERSION = '5'
const DATA_KEY = 'i_doms_equipment_spare_parts_data_v1'

function nowText() {
  return dayjs().format('YYYY-MM-DD HH:mm:ss')
}

/** 读本地；版本不一致时保留已有台账，只给缺材质的演示备件补字段 */
function loadParts() {
  try {
    const seed = createEquipmentSparePartSeed()
    if (localStorage.getItem(SEED_KEY) !== SEED_VERSION) {
      let next = seed
      const raw = localStorage.getItem(DATA_KEY)
      if (raw) {
        const parsed = JSON.parse(raw)
        if (Array.isArray(parsed) && parsed.length) {
          const byId = new Map(seed.map((p) => [p.id, p]))
          next = parsed.map((row) => {
            if (row.material != null && String(row.material).trim() !== '') return row
            const demo = byId.get(row.id)
            return { ...row, material: demo?.material || '' }
          })
        }
      }
      localStorage.setItem(SEED_KEY, SEED_VERSION)
      localStorage.setItem(DATA_KEY, JSON.stringify(next))
      return next
    }
    const raw = localStorage.getItem(DATA_KEY)
    if (raw) {
      const parsed = JSON.parse(raw)
      if (Array.isArray(parsed) && parsed.length) return parsed
    }
  } catch {
    /* ignore */
  }
  return createEquipmentSparePartSeed()
}

function persist() {
  try {
    localStorage.setItem(DATA_KEY, JSON.stringify(equipmentSparePartState.parts))
    localStorage.setItem(SEED_KEY, SEED_VERSION)
  } catch {
    /* ignore */
  }
}

export const equipmentSparePartState = reactive({
  parts: loadParts(),
})

/** 列表筛选 */
export function listEquipmentSpareParts(filters = {}) {
  const status = filters.status
  const code = String(filters.code || '').trim()
  const name = String(filters.name || '').trim()
  const category = String(filters.category || '').trim()
  const spec = String(filters.spec || '').trim()
  const archiveScope = filters.archiveScope || 'active'
  const keyword = String(filters.keyword || '')
    .trim()
    .toLowerCase()
  return equipmentSparePartState.parts
    .filter((row) => {
      if (archiveScope === 'archived' && !row.archived) return false
      if (archiveScope !== 'archived' && archiveScope !== 'all' && row.archived) return false
      if (status && row.status !== status) return false
      if (code && !(row.code || '').includes(code)) return false
      if (name && !(row.name || '').includes(name)) return false
      if (category && !(row.category || '').includes(category)) return false
      if (spec && !(row.spec || '').includes(spec)) return false
      const material = String(filters.material || '').trim()
      if (material && !(row.material || '').includes(material)) return false
      if (keyword) {
        const hay =
          `${row.code || ''} ${row.name || ''} ${row.spec || ''} ${row.material || ''} ${row.category || ''}`.toLowerCase()
        if (!hay.includes(keyword)) return false
      }
      return true
    })
    .slice()
    .sort((a, b) => String(a.code).localeCompare(String(b.code)))
}

/** 供分类改名等外部同步后落盘 */
export function persistEquipmentSpareParts() {
  persist()
}

export function getEquipmentSparePartById(id) {
  return equipmentSparePartState.parts.find((p) => p.id === id) || null
}

export function getEquipmentSparePartByCode(code) {
  const c = String(code || '')
    .trim()
    .toUpperCase()
  if (!c) return null
  return (
    equipmentSparePartState.parts.find(
      (p) =>
        String(p.code || '')
          .trim()
          .toUpperCase() === c,
    ) || null
  )
}

/** 选择器用：启用备件；已选停用项仍带回保证回显 */
export function listEnabledSparePartOptions(extraIds = []) {
  const extra = new Set((extraIds || []).filter(Boolean))
  return equipmentSparePartState.parts
    .filter((p) => extra.has(p.id) || (!p.archived && p.status === '启用'))
    .map((p) => ({
      value: p.id,
      label: formatSparePartLabel(p),
      disabled: Boolean(p.archived) || p.status !== '启用',
      part: p,
    }))
}

export function resolveSpareDisplayText(ids = [], fallbackText = '') {
  const text = buildSpareSnapshotText(equipmentSparePartState.parts, ids)
  if (text) return text
  const fb = String(fallbackText || '').trim()
  return fb && fb !== '无' ? fb : ''
}

export function matchSpareIdsFromText(nameText) {
  const id = matchSparePartIdByName(equipmentSparePartState.parts, nameText)
  return id ? [id] : []
}

/** 新增备件 */
export function addEquipmentSparePart(payload = {}, operator = 'admin1') {
  const name = String(payload.name || '').trim()
  if (!name) return { ok: false, message: '请输入备件名称' }
  const unit = String(payload.unit || '').trim() || '个'
  const code = String(payload.code || '').trim() || nextSparePartCode(equipmentSparePartState.parts)
  if (getEquipmentSparePartByCode(code)) {
    return { ok: false, message: `备件编码「${code}」已存在` }
  }
  const minStockQty =
    payload.minStockQty != null && payload.minStockQty !== ''
      ? Number(payload.minStockQty)
      : payload.safeQty != null && payload.safeQty !== ''
        ? Number(payload.safeQty)
        : null
  const maxStockQty =
    payload.maxStockQty != null && payload.maxStockQty !== '' ? Number(payload.maxStockQty) : null
  if (minStockQty != null && (Number.isNaN(minStockQty) || minStockQty < 0)) {
    return { ok: false, message: '最低库存须为不小于 0 的数字' }
  }
  if (maxStockQty != null && (Number.isNaN(maxStockQty) || maxStockQty < 0)) {
    return { ok: false, message: '最高库存须为不小于 0 的数字' }
  }
  const now = nowText()
  const row = {
    id: payload.id || `eq-sp-${Date.now()}`,
    code,
    name,
    spec: String(payload.spec || '').trim(),
    material: String(payload.material || '').trim(),
    unit,
    categoryId: String(payload.categoryId || '').trim(),
    category: String(payload.category || payload.categoryName || '').trim(),
    defaultWarehouseId: String(payload.defaultWarehouseId || '').trim(),
    defaultWarehouseName: String(payload.defaultWarehouseName || '').trim(),
    inputTaxRate: payload.inputTaxRate,
    purchaseControlStrategy: payload.purchaseControlStrategy || '订购数量',
    purchaseSuppliers: Array.isArray(payload.purchaseSuppliers)
      ? payload.purchaseSuppliers.map((s) => ({ ...s }))
      : [],
    stockAlertEnabled: !!payload.stockAlertEnabled,
    maxStockQty: payload.stockAlertEnabled ? maxStockQty : null,
    minStockQty: payload.stockAlertEnabled ? minStockQty : null,
    safeQty: payload.stockAlertEnabled ? minStockQty : null,
    remark: String(payload.remark || '').trim(),
    status: payload.status || '启用',
    creator: operator,
    createdAt: now,
    updater: operator,
    updatedAt: now,
  }
  equipmentSparePartState.parts.push(row)
  logOp(row, '创建', '新建备件', operator)
  persist()
  return { ok: true, part: row }
}

export function archiveEquipmentSparePart(id, operator = 'admin1') {
  const row = getEquipmentSparePartById(id)
  if (!row) return { ok: false, message: '备件不存在' }
  if (row.archived) return { ok: false, message: '该备件已归档' }
  row.archived = true
  row.archivedAt = nowText()
  row.updater = operator
  row.updatedAt = row.archivedAt
  logOp(row, '归档', '归档后不能再被申领或选用', operator)
  persist()
  return { ok: true, part: row }
}

export function unarchiveEquipmentSparePart(id, operator = 'admin1') {
  const row = getEquipmentSparePartById(id)
  if (!row) return { ok: false, message: '备件不存在' }
  if (!row.archived) return { ok: false, message: '仅已归档的备件可取消归档' }
  row.archived = false
  row.archivedAt = ''
  row.updater = operator
  row.updatedAt = nowText()
  logOp(row, '取消归档', '恢复后可再次选用', operator)
  persist()
  return { ok: true, part: row }
}

/** 更新备件（编码不可改） */
export function updateEquipmentSparePart(id, payload = {}, operator = 'admin1') {
  const idx = equipmentSparePartState.parts.findIndex((p) => p.id === id)
  if (idx < 0) return { ok: false, message: '备件不存在' }
  if (equipmentSparePartState.parts[idx].archived) {
    return { ok: false, message: '已归档的备件不可编辑，请先取消归档' }
  }
  const name = String(
    payload.name != null ? payload.name : equipmentSparePartState.parts[idx].name,
  ).trim()
  if (!name) return { ok: false, message: '请输入备件名称' }
  const unit =
    String(payload.unit != null ? payload.unit : equipmentSparePartState.parts[idx].unit).trim() ||
    '个'
  const prev = equipmentSparePartState.parts[idx]
  let minStockQty = prev.minStockQty != null ? prev.minStockQty : prev.safeQty
  let maxStockQty = prev.maxStockQty
  if (payload.minStockQty !== undefined || payload.safeQty !== undefined) {
    const raw = payload.minStockQty !== undefined ? payload.minStockQty : payload.safeQty
    minStockQty = raw != null && raw !== '' ? Number(raw) : null
    if (minStockQty != null && (Number.isNaN(minStockQty) || minStockQty < 0)) {
      return { ok: false, message: '最低库存须为不小于 0 的数字' }
    }
  }
  if (payload.maxStockQty !== undefined) {
    maxStockQty =
      payload.maxStockQty != null && payload.maxStockQty !== '' ? Number(payload.maxStockQty) : null
    if (maxStockQty != null && (Number.isNaN(maxStockQty) || maxStockQty < 0)) {
      return { ok: false, message: '最高库存须为不小于 0 的数字' }
    }
  }
  const stockAlertEnabled =
    payload.stockAlertEnabled != null ? !!payload.stockAlertEnabled : !!prev.stockAlertEnabled
  const prevStatus = prev.status
  equipmentSparePartState.parts[idx] = {
    ...prev,
    name,
    spec: payload.spec != null ? String(payload.spec).trim() : prev.spec,
    material: payload.material != null ? String(payload.material).trim() : prev.material || '',
    unit,
    categoryId:
      payload.categoryId != null ? String(payload.categoryId).trim() : prev.categoryId || '',
    category:
      payload.category != null
        ? String(payload.category).trim()
        : payload.categoryName != null
          ? String(payload.categoryName).trim()
          : prev.category || '',
    defaultWarehouseId:
      payload.defaultWarehouseId != null
        ? String(payload.defaultWarehouseId).trim()
        : prev.defaultWarehouseId || '',
    defaultWarehouseName:
      payload.defaultWarehouseName != null
        ? String(payload.defaultWarehouseName).trim()
        : prev.defaultWarehouseName || '',
    inputTaxRate: payload.inputTaxRate !== undefined ? payload.inputTaxRate : prev.inputTaxRate,
    purchaseControlStrategy:
      payload.purchaseControlStrategy != null
        ? payload.purchaseControlStrategy
        : prev.purchaseControlStrategy || '订购数量',
    purchaseSuppliers: Array.isArray(payload.purchaseSuppliers)
      ? payload.purchaseSuppliers.map((s) => ({ ...s }))
      : prev.purchaseSuppliers || [],
    stockAlertEnabled,
    maxStockQty: stockAlertEnabled ? maxStockQty : null,
    minStockQty: stockAlertEnabled ? minStockQty : null,
    safeQty: stockAlertEnabled ? minStockQty : null,
    remark: payload.remark != null ? String(payload.remark).trim() : prev.remark,
    status: payload.status != null ? payload.status : prev.status,
    updater: operator,
    updatedAt: nowText(),
  }
  const saved = equipmentSparePartState.parts[idx]
  const statusChanged = saved.status !== prevStatus
  logOp(
    saved,
    statusChanged ? (saved.status === '停用' ? '停用' : '启用') : '更新',
    statusChanged ? saved.status : '保存修改',
    operator,
  )
  persist()
  return { ok: true, part: saved }
}

/** 启用 / 停用 */
export function setEquipmentSparePartStatus(id, status, operator = 'admin1') {
  if (!['启用', '停用'].includes(status)) return { ok: false, message: '状态无效' }
  const row = getEquipmentSparePartById(id)
  if (row?.archived) return { ok: false, message: '已归档的备件不可启用或停用，请先取消归档' }
  return updateEquipmentSparePart(id, { status }, operator)
}
