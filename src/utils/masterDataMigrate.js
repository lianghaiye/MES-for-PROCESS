import { isForbiddenProductOnlyProduce } from '@/utils/masterItemKind'

/** 物料类型（与表单下拉一致） */
export const MATERIAL_TYPE_OPTIONS = [
  '成品',
  '中间体',
  '原材料',
  '辅料',
  '劳保用品',
  '联产品',
  '副产品',
  '回收料',
  '废弃物',
]

/**
 * 供应型态：决定本厂做、采购、外协加工还是客户来料。
 * 自制 = 本厂产线；外购 = 直接采购；外协 = 本厂有配方/规格，原料发出外厂加工后收回；
 * 客供 = 客户来料，不产生采购。
 * 组装等离散项保留在旧数据里，不再作为新主数据的可选项。
 */
export const SUPPLY_FORM_OPTIONS = ['自制', '外购', '外协', '客供']

/** ISG50 泵体/泵头总成：主数据为半成品 + 组装 */
const SEMI_ASSEMBLY_CODES = new Set(['010040001', '010070014'])
const SEMI_FINISHED_NAME_KEYWORDS = ['总成', '半成品', '泵体部件', '泵头部件']

const LEGACY_SUPPLY_MAP = {
  自制件: '自制',
  外购件: '外购',
  外购: '外购',
  外协件: '外协',
  虚拟件: '自制',
  虚拟: '自制',
  半成品: '自制',
}

const LEGACY_TYPE_MAP = {
  毛胚件: '原材料',
  毛胚: '原材料',
  零部件: '中间体',
  半成品: '中间体',
  标准件: '辅料',
  虚拟件: '中间体',
  配件: '辅料',
}

export function normalizeSupplyForm(value) {
  const v = String(value || '').trim()
  if (!v) return ''
  if (SUPPLY_FORM_OPTIONS.includes(v)) return v
  return LEGACY_SUPPLY_MAP[v] || v
}

/** 备品备件在设备管理维护，产品信息不保留该类型档案 */
export function dropSparePartMasters(list) {
  return (Array.isArray(list) ? list : []).filter((row) => row?.materialType !== '备品备件')
}

export function normalizeMaterialType(value) {
  const v = String(value || '').trim()
  if (!v) return ''
  if (MATERIAL_TYPE_OPTIONS.includes(v)) return v
  return LEGACY_TYPE_MAP[v] || v
}

function inferMaterialType(record) {
  const code = String(record.code || '')
  const name = String(record.name || '')
  if (SEMI_ASSEMBLY_CODES.has(code)) return '中间体'
  if (record.materialType === '虚拟件') return '中间体'
  if (record.supplyForm === '虚拟件' || record.supplyForm === '虚拟') return '中间体'
  if (record.materialType === '半成品') return '中间体'
  if (SEMI_FINISHED_NAME_KEYWORDS.some((k) => name.includes(k))) return '中间体'
  return normalizeMaterialType(record.materialType) || record.materialType
}

function inferSupplyForm(record) {
  const type = inferMaterialType(record)
  if (type === '虚拟件') return '其他'
  if (SEMI_ASSEMBLY_CODES.has(String(record.code || ''))) return '组装'
  if (type === '中间体') {
    const sf = normalizeSupplyForm(record.supplyForm)
    return sf && sf !== '其他' ? sf : '自制'
  }
  return normalizeSupplyForm(record.supplyForm) || record.supplyForm
}

/** 刷物料/产品行上的类型与供应型态枚举 */
export function migrateMaterialRecord(record) {
  if (!record || typeof record !== 'object') return record
  const materialType = inferMaterialType(record)
  const supplyForm = inferSupplyForm({ ...record, materialType })
  return {
    ...record,
    materialType,
    supplyForm,
  }
}

export function migrateMaterialList(list) {
  return (list || []).map((row) => migrateMaterialRecord(row))
}

export function migrateProductRecord(record) {
  if (!record || typeof record !== 'object') return record
  const production = {
    planStrategy: 'mto',
    replenishQty: undefined,
    ...(record.production || {}),
  }
  if (!production.planStrategy) production.planStrategy = 'mto'
  const status =
    record.status === '已归档' || record.status === 'archived' || record.status === '停用'
      ? '已归档'
      : '启用'
  return {
    ...record,
    status,
    materialType: record.materialType
      ? normalizeMaterialType(record.materialType)
      : record.materialType,
    supplyForm: record.supplyForm ? normalizeSupplyForm(record.supplyForm) : record.supplyForm,
    productAttribute: normalizeProductAttribute(record.productAttribute),
    production,
  }
}

export function migrateProductList(list) {
  return (list || [])
    .filter((row) => !isForbiddenProductOnlyProduce(row))
    .map((row) => migrateProductRecord(row))
}

const LEGACY_PRODUCT_ATTR_MAP = {
  '标准-成品': '标准零部件',
  '标准-成品零部件': '标准零部件',
  '定制-成品零部件': '定制零部件',
  试制产品: '定制零部件',
}

export function normalizeProductAttribute(value) {
  const v = String(value || '').trim()
  if (!v) return '标准产品'
  if (LEGACY_PRODUCT_ATTR_MAP[v]) return LEGACY_PRODUCT_ATTR_MAP[v]
  return v
}

/** 纯函数：为产品物料补齐同 ID 物料行（不依赖 store） */
export function linkProductMaterialRows(products, materials, buildMaterialFromProduct) {
  const list = [...materials]
  const byId = new Map(list.map((m) => [m.id, m]))
  const byCode = new Map(list.map((m) => [m.code, m]))

  products.forEach((p) => {
    if (!p.isProductMaterial) return
    const patch = buildMaterialFromProduct(p)
    const hit = byId.get(p.id) || byCode.get(p.code)
    if (hit) {
      Object.assign(hit, patch, { id: p.id })
      byId.set(p.id, hit)
    } else {
      list.unshift(patch)
      byId.set(p.id, patch)
      byCode.set(p.code, patch)
    }
  })

  return list
}
