/**
 * 设备备件台账种子与工具（主数据，不接库存）
 */
import dayjs from 'dayjs'

/** 固定 id，便于保养种子按名称回填 sparePartIds */
export const EQUIPMENT_SPARE_PART_SEED = [
  {
    id: 'eq-sp-1',
    code: 'BJ001',
    name: '切削液',
    spec: '水溶性',
    material: '水基',
    unit: 'L',
    categoryId: 'eq-spc-seal',
    category: '密封润滑',
    defaultWarehouseId: 'wh-006',
    defaultWarehouseName: '备件仓',
    safeQty: 20,
    minStockQty: 20,
    maxStockQty: 80,
    stockAlertEnabled: true,
    inputTaxRate: 13,
    purchaseControlStrategy: '订购数量',
    purchaseSuppliers: [],
    remark: '液位不足时补充',
  },
  {
    id: 'eq-sp-2',
    code: 'BJ002',
    name: '导电嘴',
    spec: '1.0mm',
    material: '紫铜',
    unit: '个',
    categoryId: 'eq-spc-wire',
    category: '焊接耗材',
    defaultWarehouseId: 'wh-006',
    defaultWarehouseName: '备件仓',
    safeQty: 50,
    minStockQty: 50,
    maxStockQty: 200,
    stockAlertEnabled: true,
    inputTaxRate: 13,
    purchaseControlStrategy: '订购数量',
    purchaseSuppliers: [],
    remark: '',
  },
  {
    id: 'eq-sp-3',
    code: 'BJ003',
    name: '锂基脂 EP2',
    spec: 'EP2',
    material: '锂基',
    unit: 'kg',
    categoryId: 'eq-spc-seal',
    category: '密封润滑',
    defaultWarehouseId: 'wh-006',
    defaultWarehouseName: '备件仓',
    safeQty: 5,
    minStockQty: 5,
    maxStockQty: 20,
    stockAlertEnabled: true,
    inputTaxRate: 13,
    purchaseControlStrategy: '订购数量',
    purchaseSuppliers: [],
    remark: '主轴润滑',
  },
  {
    id: 'eq-sp-4',
    code: 'BJ004',
    name: '轴承',
    spec: '6205-2RS',
    material: '轴承钢',
    unit: '套',
    categoryId: 'eq-spc-bearing',
    category: '轴承类',
    defaultWarehouseId: 'wh-006',
    defaultWarehouseName: '备件仓',
    safeQty: 10,
    minStockQty: 10,
    maxStockQty: 40,
    stockAlertEnabled: true,
    inputTaxRate: 13,
    purchaseControlStrategy: '订购数量',
    purchaseSuppliers: [],
    remark: '',
  },
  {
    id: 'eq-sp-5',
    code: 'BJ005',
    name: '液压油',
    spec: '46#',
    material: '矿物油',
    unit: 'L',
    categoryId: 'eq-spc-seal',
    category: '密封润滑',
    defaultWarehouseId: 'wh-006',
    defaultWarehouseName: '备件仓',
    safeQty: 30,
    minStockQty: 30,
    maxStockQty: 100,
    stockAlertEnabled: true,
    inputTaxRate: 13,
    purchaseControlStrategy: '订购数量',
    purchaseSuppliers: [],
    remark: '',
  },
  {
    id: 'eq-sp-6',
    code: 'BJ006',
    name: '密封圈',
    spec: '通用',
    material: '丁腈橡胶',
    unit: '个',
    categoryId: 'eq-spc-seal',
    category: '密封润滑',
    defaultWarehouseId: 'wh-006',
    defaultWarehouseName: '备件仓',
    safeQty: 100,
    minStockQty: 100,
    maxStockQty: 500,
    stockAlertEnabled: true,
    inputTaxRate: 13,
    purchaseControlStrategy: '订购数量',
    purchaseSuppliers: [],
    remark: '',
  },
]

/** 生成种子行（补齐状态与审计字段） */
export function createEquipmentSparePartSeed() {
  const t = dayjs().format('YYYY-MM-DD HH:mm:ss')
  return EQUIPMENT_SPARE_PART_SEED.map((row) => ({
    ...row,
    status: '启用',
    createdAt: t,
    updatedAt: t,
    creator: '系统管理员',
    updater: '系统管理员',
  }))
}

/** 消耗行展示：名称×数量单位（规格型号 …，材质 …） */
export function formatSpareUsageLine(usage = {}) {
  const name = String(usage.name || '').trim() || '备件'
  const unit = String(usage.unit || '').trim()
  const head = usage.qty != null && usage.qty !== '' ? `${name}×${usage.qty}${unit}` : name
  const extra = []
  const spec = String(usage.spec || '').trim()
  const material = String(usage.material || '').trim()
  if (spec) extra.push(`规格型号 ${spec}`)
  if (material) extra.push(`材质 ${material}`)
  return extra.length ? `${head}（${extra.join('，')}）` : head
}

/** 展示标签：名称（规格） */
export function formatSparePartLabel(part) {
  if (!part) return ''
  const name = String(part.name || '').trim()
  const spec = String(part.spec || '').trim()
  if (!name) return part.code || ''
  return spec ? `${name}（${spec}）` : name
}

/** 按名称匹配启用备件 id（导入 / 旧文本迁移） */
export function matchSparePartIdByName(list = [], nameText = '') {
  const n = String(nameText || '').trim()
  if (!n || n === '无') return ''
  const hit = (list || []).find((p) => p.status !== '停用' && String(p.name || '').trim() === n)
  return hit?.id || ''
}

/** 多个 id → 名称快照文案 */
export function buildSpareSnapshotText(list = [], ids = []) {
  const idSet = Array.isArray(ids) ? ids.filter(Boolean) : []
  if (!idSet.length) return ''
  const map = new Map((list || []).map((p) => [p.id, p]))
  return idSet
    .map((id) => {
      const p = map.get(id)
      return p ? formatSparePartLabel(p) : ''
    })
    .filter(Boolean)
    .join('、')
}

/** 下一编码 BJ + 三位流水 */
export function nextSparePartCode(list = []) {
  const nums = (list || [])
    .map((p) => {
      const m = String(p.code || '').match(/^BJ(\d+)$/i)
      return m ? Number(m[1]) : 0
    })
    .filter((n) => n > 0)
  const next = (nums.length ? Math.max(...nums) : 0) + 1
  return `BJ${String(next).padStart(3, '0')}`
}
