import { reactive, watch } from 'vue'
import dayjs from 'dayjs'

const STORAGE_KEY = 'i_doms_measure_units'
const SEED_VERSION_KEY = 'i_doms_measure_units_seed_v'
/** v7：件、个、套等计数单位适用类型改为仅备品备件 */
const CURRENT_SEED_VERSION = '7'

/** 图示计数单位只用于备件台账 */
const SPARE_ONLY_UNIT_NAMES = new Set([
  '件',
  '个',
  '套',
  '只',
  '双',
  '副',
  '顶',
  '台',
  '盒',
  '箱',
  '包',
  '卷',
  '条',
  '把',
  '根',
  '片',
  '块',
  '组',
  '米',
])

/** 适用类型 */
export const UNIT_SCOPE = {
  INVENTORY: 'inventory',
  PURCHASE: 'purchase',
  SETTLE: 'settle',
  SPARE: 'spare',
}

export const UNIT_SCOPE_OPTIONS = [
  { label: '库存单位', value: UNIT_SCOPE.INVENTORY },
  { label: '采购单位', value: UNIT_SCOPE.PURCHASE },
  { label: '结算单位', value: UNIT_SCOPE.SETTLE },
  { label: '备品备件', value: UNIT_SCOPE.SPARE },
]

const VALID_SCOPES = new Set(Object.values(UNIT_SCOPE))

export const UNIT_STATUS = {
  ENABLED: '启用',
  DISABLED: '停用',
}

/** 取舍规则 */
export const UNIT_ROUNDING = {
  HALF_UP: 'round',
  CEIL: 'ceil',
  FLOOR: 'floor',
}

export const UNIT_ROUNDING_OPTIONS = [
  { label: '四舍五入', value: UNIT_ROUNDING.HALF_UP },
  { label: '向上保留', value: UNIT_ROUNDING.CEIL },
  { label: '向下保留', value: UNIT_ROUNDING.FLOOR },
]

export const UNIT_ROUNDING_LABEL = {
  [UNIT_ROUNDING.HALF_UP]: '四舍五入',
  [UNIT_ROUNDING.CEIL]: '向上保留',
  [UNIT_ROUNDING.FLOOR]: '向下保留',
}

const DECIMAL_UNIT_NAMES = new Set([
  'kg',
  'g',
  'mg',
  't',
  '吨',
  'm',
  '米',
  'cm',
  'mm',
  '㎡',
  'm²',
  'm³',
  '立方米',
  'L',
  'l',
  '升',
  'ml',
  'mL',
  '毫升',
])

function defaultPrecisionForName(name) {
  return DECIMAL_UNIT_NAMES.has(String(name || '').trim()) ? 2 : 0
}

function defaultRoundingForName(name) {
  // 称重/长度类默认向上保留，计数类默认四舍五入（对齐常见现场口径）
  return DECIMAL_UNIT_NAMES.has(String(name || '').trim())
    ? UNIT_ROUNDING.CEIL
    : UNIT_ROUNDING.HALF_UP
}

function seedUnits() {
  const now = dayjs().format('YYYY-MM-DD HH:mm')
  const settle = ['inventory', 'purchase', 'settle']
  const spare = ['inventory', 'purchase', 'settle', 'spare']
  const spareOnly = ['spare']
  // 排序即使用频率：质量、体积在前，包装在后
  const rows = [
    {
      code: 'UNIT005',
      name: 'kg',
      scopes: spare,
      sort: 10,
      precision: 2,
      remark: '配方、库存、投料的主单位',
    },
    {
      code: 'UNIT013',
      name: '升',
      scopes: spare,
      sort: 20,
      precision: 2,
      remark: '液体体积。与公斤换算取物料密度',
    },
    {
      code: 'UNIT014',
      name: '吨',
      scopes: settle,
      sort: 30,
      precision: 3,
      remark: '大宗原料。1 吨 = 1000 kg',
    },
    { code: 'UNIT015', name: 'g', scopes: settle, sort: 40, precision: 2, remark: '小料、助剂' },
    {
      code: 'UNIT016',
      name: 'mL',
      scopes: settle,
      sort: 50,
      precision: 2,
      remark: '微量液体。1000 mL = 1 升',
    },
    {
      code: 'UNIT017',
      name: 'm³',
      scopes: settle,
      sort: 60,
      precision: 3,
      remark: '储罐与大宗液体。1 m³ = 1000 升',
    },
    {
      code: 'UNIT018',
      name: '桶',
      scopes: settle,
      sort: 70,
      precision: 0,
      remark: '包装单位，换算率写在具体物料上',
    },
    { code: 'UNIT019', name: '袋', scopes: settle, sort: 80, precision: 0, remark: '粉体包装' },
    { code: 'UNIT020', name: '瓶', scopes: settle, sort: 90, precision: 0, remark: '小包装液体' },
    { code: 'UNIT021', name: '罐', scopes: settle, sort: 100, precision: 0, remark: '成品罐装' },
    {
      code: 'UNIT023',
      name: '吨桶',
      scopes: settle,
      sort: 105,
      precision: 0,
      remark: '大宗液体包装',
    },
    {
      code: 'UNIT024',
      name: '吨袋',
      scopes: settle,
      sort: 108,
      precision: 0,
      remark: '粉体吨包装',
    },
    { code: 'UNIT002', name: '件', scopes: spareOnly, sort: 110, precision: 0, remark: '成件出货' },
    {
      code: 'UNIT025',
      name: '个',
      scopes: spareOnly,
      sort: 111,
      precision: 0,
      remark: '备品备件、劳保用品计数',
    },
    {
      code: 'UNIT026',
      name: '套',
      scopes: spareOnly,
      sort: 112,
      precision: 0,
      remark: '成套备件、劳保套装',
    },
    {
      code: 'UNIT027',
      name: '只',
      scopes: spareOnly,
      sort: 113,
      precision: 0,
      remark: '单只备件、口罩等',
    },
    {
      code: 'UNIT028',
      name: '双',
      scopes: spareOnly,
      sort: 114,
      precision: 0,
      remark: '劳保手套、劳保鞋',
    },
    {
      code: 'UNIT029',
      name: '副',
      scopes: spareOnly,
      sort: 115,
      precision: 0,
      remark: '护目镜、耳罩等',
    },
    { code: 'UNIT030', name: '顶', scopes: spareOnly, sort: 116, precision: 0, remark: '安全帽' },
    {
      code: 'UNIT031',
      name: '台',
      scopes: spareOnly,
      sort: 117,
      precision: 0,
      remark: '整机或成台备件',
    },
    {
      code: 'UNIT032',
      name: '盒',
      scopes: spareOnly,
      sort: 118,
      precision: 0,
      remark: '盒装备件、劳保',
    },
    {
      code: 'UNIT033',
      name: '箱',
      scopes: spareOnly,
      sort: 119,
      precision: 0,
      remark: '箱装备件、劳保',
    },
    {
      code: 'UNIT034',
      name: '包',
      scopes: spareOnly,
      sort: 121,
      precision: 0,
      remark: '包装备件、劳保',
    },
    {
      code: 'UNIT035',
      name: '卷',
      scopes: spareOnly,
      sort: 122,
      precision: 0,
      remark: '胶带、密封带、滤材',
    },
    {
      code: 'UNIT036',
      name: '条',
      scopes: spareOnly,
      sort: 123,
      precision: 0,
      remark: '皮带、密封条',
    },
    {
      code: 'UNIT037',
      name: '把',
      scopes: spareOnly,
      sort: 124,
      precision: 0,
      remark: '工具类备件',
    },
    {
      code: 'UNIT038',
      name: '根',
      scopes: spareOnly,
      sort: 125,
      precision: 0,
      remark: '轴、管、棒料备件',
    },
    {
      code: 'UNIT039',
      name: '片',
      scopes: spareOnly,
      sort: 126,
      precision: 0,
      remark: '垫片、滤片',
    },
    { code: 'UNIT040', name: '块', scopes: spareOnly, sort: 127, precision: 0, remark: '块状备件' },
    { code: 'UNIT041', name: '组', scopes: spareOnly, sort: 128, precision: 0, remark: '成组备件' },
    {
      code: 'UNIT042',
      name: '米',
      scopes: spareOnly,
      sort: 129,
      precision: 2,
      remark: '管线、电缆、软管按长度计',
    },
    { code: 'UNIT022', name: 'mg', scopes: settle, sort: 140, precision: 2, remark: '微量固体' },
  ]
  return rows.map((r, i) =>
    normalizeUnit({
      id: `unit-${i + 1}`,
      code: r.code,
      name: r.name,
      scopes: [...r.scopes],
      status: UNIT_STATUS.ENABLED,
      precision: r.precision,
      roundingRule: defaultRoundingForName(r.name),
      remark: r.remark,
      sort: r.sort,
      creator: 'admin',
      createdAt: now,
      updatedAt: now,
    }),
  )
}

function readStoredUnits() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw)
      if (Array.isArray(parsed.units) && parsed.units.length) {
        return parsed.units.map(normalizeUnit)
      }
    }
  } catch {
    /* ignore */
  }
  return null
}

/** 旧库一次性补上结算、备品备件勾选；已有勾选保留 */
function backfillNewScopes(units) {
  const seedByName = new Map(seedUnits().map((u) => [u.name, u]))
  return units.map((unit) => {
    const scopes = new Set(unit.scopes || [])
    const seed = seedByName.get(unit.name)
    if (seed) {
      seed.scopes.forEach((scope) => {
        if (scope === UNIT_SCOPE.SETTLE || scope === UNIT_SCOPE.SPARE) scopes.add(scope)
      })
    } else if (
      !scopes.has(UNIT_SCOPE.SETTLE) &&
      (scopes.has(UNIT_SCOPE.INVENTORY) || scopes.has(UNIT_SCOPE.PURCHASE))
    ) {
      // 升级前辅助单位下拉取库存单位，用户自建单位补结算以免下拉变空
      scopes.add(UNIT_SCOPE.SETTLE)
    }
    return { ...unit, scopes: [...scopes] }
  })
}

function applySpareOnlyScopes(units) {
  return units.map((unit) =>
    SPARE_ONLY_UNIT_NAMES.has(unit.name) ? { ...unit, scopes: [UNIT_SCOPE.SPARE] } : unit,
  )
}

function loadUnits() {
  const storedVersion = localStorage.getItem(SEED_VERSION_KEY)
  const stored = readStoredUnits()
  let merged = mergeMissingSeedUnits(stored || seedUnits())
  if (storedVersion === CURRENT_SEED_VERSION) return merged
  if (storedVersion !== '6') merged = backfillNewScopes(merged)
  return applySpareOnlyScopes(merged)
}

/** 旧库保留用户单位，只补种子里还没有的名称 */
function mergeMissingSeedUnits(units) {
  const names = new Set(units.map((u) => u.name))
  const codes = new Set(units.map((u) => u.code))
  const ids = new Set(units.map((u) => u.id))
  const extras = []
  seedUnits().forEach((seed) => {
    if (names.has(seed.name) || codes.has(seed.code)) return
    let id = seed.id
    if (ids.has(id)) id = `unit-${String(seed.code || '').toLowerCase()}`
    extras.push({ ...seed, id })
    names.add(seed.name)
    codes.add(seed.code)
    ids.add(id)
  })
  return extras.length ? [...units, ...extras] : units
}

function normalizeRoundingRule(value, unitName) {
  const v = String(value || '').trim()
  if (v === UNIT_ROUNDING.HALF_UP || v === '四舍五入') return UNIT_ROUNDING.HALF_UP
  if (v === UNIT_ROUNDING.CEIL || v === '向上保留' || v === '向上取整') return UNIT_ROUNDING.CEIL
  if (v === UNIT_ROUNDING.FLOOR || v === '向下保留' || v === '向下取整') return UNIT_ROUNDING.FLOOR
  return defaultRoundingForName(unitName)
}

function normalizePrecision(value, unitName) {
  if (value === '' || value == null) return defaultPrecisionForName(unitName)
  const n = Number(value)
  if (!Number.isFinite(n)) return defaultPrecisionForName(unitName)
  return Math.min(6, Math.max(0, Math.round(n)))
}

function normalizeUnit(row) {
  const scopes = Array.isArray(row.scopes) ? row.scopes.filter((s) => VALID_SCOPES.has(s)) : []
  // 兼容旧字段
  if (!scopes.length) {
    if (row.forInventory !== false) scopes.push(UNIT_SCOPE.INVENTORY)
    if (row.forPurchase) scopes.push(UNIT_SCOPE.PURCHASE)
    if (!scopes.length) scopes.push(UNIT_SCOPE.INVENTORY)
  }
  const name = String(row.name || '').trim()
  return {
    id: row.id,
    code: String(row.code || '').trim(),
    name,
    scopes: [...new Set(scopes)],
    status: row.status === UNIT_STATUS.DISABLED ? UNIT_STATUS.DISABLED : UNIT_STATUS.ENABLED,
    precision: normalizePrecision(row.precision, name),
    roundingRule: normalizeRoundingRule(row.roundingRule, name),
    remark: row.remark || '',
    sort: Number.isFinite(Number(row.sort)) ? Number(row.sort) : 0,
    creator: row.creator || 'admin',
    createdAt: row.createdAt || '',
    updatedAt: row.updatedAt || '',
    lastModifier: row.lastModifier || '',
  }
}

export function formatUnitRoundingRule(rule) {
  return UNIT_ROUNDING_LABEL[rule] || UNIT_ROUNDING_LABEL[UNIT_ROUNDING.HALF_UP]
}

/** 按单位精度与取舍规则格式化数量（业务侧可选调用） */
export function roundQtyByUnit(qty, unitOrName) {
  const n = Number(qty)
  if (!Number.isFinite(n)) return 0
  const name = typeof unitOrName === 'string' ? unitOrName : unitOrName?.name
  const unit =
    (typeof unitOrName === 'object' && unitOrName) ||
    unitState.units.find((u) => u.name === name) ||
    null
  const precision = unit ? Number(unit.precision) : defaultPrecisionForName(name)
  const rule = unit ? unit.roundingRule : defaultRoundingForName(name)
  const factor = 10 ** Math.min(6, Math.max(0, precision || 0))
  if (rule === UNIT_ROUNDING.CEIL) return Math.ceil(n * factor - 1e-12) / factor
  if (rule === UNIT_ROUNDING.FLOOR) return Math.floor(n * factor + 1e-12) / factor
  return Math.round(n * factor) / factor
}

function persist() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify({ units: unitState.units }))
  localStorage.setItem(SEED_VERSION_KEY, CURRENT_SEED_VERSION)
}

export const unitState = reactive({
  units: loadUnits(),
})

persist()

watch(
  () => unitState.units,
  () => persist(),
  { deep: true },
)

function sortedUnits(list) {
  return [...list].sort((a, b) => (a.sort || 0) - (b.sort || 0) || a.code.localeCompare(b.code))
}

export function getUnitById(id) {
  return unitState.units.find((u) => u.id === id) || null
}

export function formatUnitScopes(scopes = []) {
  const labels = []
  if (scopes.includes(UNIT_SCOPE.INVENTORY)) labels.push('库存单位')
  if (scopes.includes(UNIT_SCOPE.PURCHASE)) labels.push('采购单位')
  if (scopes.includes(UNIT_SCOPE.SETTLE)) labels.push('结算单位')
  if (scopes.includes(UNIT_SCOPE.SPARE)) labels.push('备品备件')
  return labels.join('、') || '—'
}

function enabledScopeOptions(scope) {
  void unitState.units
  return sortedUnits(unitState.units)
    .filter((u) => u.status === UNIT_STATUS.ENABLED && u.scopes.includes(scope))
    .map((u) => ({ label: u.name, value: u.name, code: u.code }))
}

/** 库存单位下拉（启用） */
export function getInventoryUnitOptions() {
  void unitState.units
  return sortedUnits(unitState.units)
    .filter((u) => u.status === UNIT_STATUS.ENABLED && u.scopes.includes(UNIT_SCOPE.INVENTORY))
    .map((u) => ({ label: u.name, value: u.name, code: u.code }))
}

/** 采购单位下拉（启用） */
export function getPurchaseUnitOptions() {
  void unitState.units
  return sortedUnits(unitState.units)
    .filter((u) => u.status === UNIT_STATUS.ENABLED && u.scopes.includes(UNIT_SCOPE.PURCHASE))
    .map((u) => ({ label: u.name, value: u.name, code: u.code }))
}

/** 结算单位下拉（启用） */
export function getSettleUnitOptions() {
  return enabledScopeOptions(UNIT_SCOPE.SETTLE)
}

/** 备品备件单位下拉（启用） */
export function getSpareUnitOptions() {
  return enabledScopeOptions(UNIT_SCOPE.SPARE)
}

/** 产品辅助单位：采购或结算适用的启用单位 */
export function getAuxUnitOptions() {
  void unitState.units
  return sortedUnits(unitState.units)
    .filter(
      (u) =>
        u.status === UNIT_STATUS.ENABLED &&
        (u.scopes.includes(UNIT_SCOPE.PURCHASE) || u.scopes.includes(UNIT_SCOPE.SETTLE)),
    )
    .map((u) => ({ label: u.name, value: u.name, code: u.code }))
}

/** 全部启用单位（BOM/工单等通用计量） */
export function getAllEnabledUnitOptions() {
  void unitState.units
  return sortedUnits(unitState.units)
    .filter((u) => u.status === UNIT_STATUS.ENABLED)
    .map((u) => ({ label: u.name, value: u.name, code: u.code }))
}

/** 兼容旧 mock：返回名称数组 */
export function getInventoryUnitNames() {
  return getInventoryUnitOptions().map((o) => o.value)
}

export function getPurchaseUnitNames() {
  return getPurchaseUnitOptions().map((o) => o.value)
}

function nextUnitCode() {
  const nums = unitState.units
    .map((u) => {
      const m = String(u.code || '').match(/^UNIT(\d+)$/i)
      return m ? Number(m[1]) : 0
    })
    .filter((n) => n > 0)
  const max = nums.length ? Math.max(...nums) : 0
  return `UNIT${String(max + 1).padStart(3, '0')}`
}

export function addUnit(payload, operator = 'admin') {
  const name = payload.name?.trim()
  const code = (payload.code?.trim() || nextUnitCode()).toUpperCase()
  const scopes = Array.isArray(payload.scopes) ? [...new Set(payload.scopes)] : []
  if (!name) return { ok: false, message: '请输入单位名称' }
  if (!scopes.length) return { ok: false, message: '请至少选择一种适用类型' }
  if (unitState.units.some((u) => u.code === code)) {
    return { ok: false, message: '单位编码已存在' }
  }
  if (unitState.units.some((u) => u.name === name)) {
    return { ok: false, message: '单位名称已存在' }
  }
  const now = dayjs().format('YYYY-MM-DD HH:mm')
  const row = normalizeUnit({
    id: `unit-${Date.now()}`,
    code,
    name,
    scopes,
    status: payload.status || UNIT_STATUS.ENABLED,
    precision: payload.precision,
    roundingRule: payload.roundingRule,
    remark: payload.remark || '',
    sort: payload.sort ?? (unitState.units.length + 1) * 10,
    creator: operator,
    createdAt: now,
    updatedAt: now,
  })
  unitState.units.unshift(row)
  return { ok: true, data: row }
}

export function updateUnit(id, patch, operator = 'admin') {
  const idx = unitState.units.findIndex((u) => u.id === id)
  if (idx < 0) return { ok: false, message: '单位不存在' }
  const name = patch.name?.trim()
  const code = patch.code?.trim()?.toUpperCase()
  const scopes = Array.isArray(patch.scopes) ? [...new Set(patch.scopes)] : null
  if (name === '') return { ok: false, message: '请输入单位名称' }
  if (scopes && !scopes.length) return { ok: false, message: '请至少选择一种适用类型' }
  if (code && unitState.units.some((u) => u.code === code && u.id !== id)) {
    return { ok: false, message: '单位编码已存在' }
  }
  if (name && unitState.units.some((u) => u.name === name && u.id !== id)) {
    return { ok: false, message: '单位名称已存在' }
  }
  const current = unitState.units[idx]
  Object.assign(
    current,
    normalizeUnit({
      ...current,
      ...patch,
      code: code || current.code,
      name: name || current.name,
      scopes: scopes || current.scopes,
      updatedAt: dayjs().format('YYYY-MM-DD HH:mm'),
      lastModifier: operator,
    }),
  )
  return { ok: true, data: current }
}

export function deleteUnit(id) {
  const idx = unitState.units.findIndex((u) => u.id === id)
  if (idx < 0) return { ok: false, message: '单位不存在' }
  unitState.units.splice(idx, 1)
  return { ok: true }
}

export function setUnitStatus(id, status, operator = 'admin') {
  return updateUnit(id, { status }, operator)
}
