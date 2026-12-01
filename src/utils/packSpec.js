/** 产品自有包装规格：1 个包装单位 = N 个库存单位。散装不设固定含量。 */

/** 销售明细「不指定包装」：按库存单位下单，不定件装（用哨兵值，避免 Select 把空串当未选） */
export const PACK_SPEC_NONE_VALUE = '__pack_none__'
export const PACK_SPEC_NONE_LABEL = '不指定包装'

export function createEmptyPackSpec(partial = {}) {
  return {
    id: partial.id || `pack-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    name: partial.name || '',
    packUnit: partial.packUnit || '',
    qty: partial.qty == null || partial.qty === '' ? null : Number(partial.qty),
    isBulk: Boolean(partial.isBulk),
    isDefault: Boolean(partial.isDefault),
    enabled: partial.enabled !== false,
    salesPrice: priceOrNull(partial.salesPrice),
    purchasePrice: priceOrNull(partial.purchasePrice),
    remark: partial.remark || '',
  }
}

function priceOrNull(value) {
  if (value == null || value === '') return null
  const n = Number(value)
  return Number.isFinite(n) ? n : null
}

/** 不含税单价，按库存单位。 */
export function formatPackPrice(value, inventoryUnit) {
  const n = priceOrNull(value)
  if (n == null) return '—'
  const unit = String(inventoryUnit || '').trim()
  return unit ? `${n.toFixed(2)} 元/${unit}` : n.toFixed(2)
}

export function formatPackSpecText(row, inventoryUnit) {
  if (!row) return '—'
  if (row.isBulk) return '散装，不设固定含量'
  const qty = Number(row.qty)
  const unit = String(row.packUnit || '').trim()
  const base = String(inventoryUnit || '').trim() || '库存单位'
  if (unit && Number.isFinite(qty) && qty > 0) return `1 ${unit} = ${qty} ${base}`
  return '—'
}

function parseLegacyPackSpec(text, inventoryUnit) {
  const raw = String(text || '').trim()
  if (!raw) return null
  if (raw === '散装') {
    return createEmptyPackSpec({ name: '散装', isBulk: true, isDefault: true })
  }
  const matched = raw.match(/^(\d+(?:\.\d+)?)(kg|g|吨|L|升|mL)\/(.+)$/)
  if (matched && (matched[2] === 'kg' || matched[2] === inventoryUnit)) {
    return createEmptyPackSpec({
      name: raw,
      packUnit: matched[3],
      qty: Number(matched[1]),
      isDefault: true,
    })
  }
  return createEmptyPackSpec({ name: raw, packUnit: '', qty: null, isDefault: true })
}

export function normalizePackSpecs(list, legacyPackSpec, inventoryUnit) {
  const source = Array.isArray(list) && list.length ? list : []
  const rows = source.length
    ? source.map((row) => createEmptyPackSpec(row))
    : [parseLegacyPackSpec(legacyPackSpec, inventoryUnit)].filter(Boolean)
  const enabled = rows.filter((row) => row.enabled !== false)
  if (enabled.length && !enabled.some((row) => row.isDefault)) {
    const first = rows.find((row) => row.enabled !== false)
    if (first) first.isDefault = true
  }
  return rows
}

export function listEnabledPackSpecs(master) {
  if (!master) return []
  return normalizePackSpecs(master.packSpecs, master.packSpec, master.inventoryUnit).filter(
    (row) => row.enabled !== false,
  )
}

export function defaultPackSpec(master) {
  const rows = listEnabledPackSpecs(master)
  return rows.find((row) => row.isDefault) || rows[0] || null
}

export function normalizePackSpecId(packSpecId) {
  const id = String(packSpecId || '').trim()
  if (!id || id === PACK_SPEC_NONE_VALUE) return PACK_SPEC_NONE_VALUE
  return id
}

export function findEnabledPackSpec(master, packSpecId) {
  const id = normalizePackSpecId(packSpecId)
  if (id === PACK_SPEC_NONE_VALUE) return null
  return listEnabledPackSpecs(master).find((row) => row.id === id) || null
}

/** 有固定件装含量的包装（可选包装单位下单） */
export function isConcretePackSpec(spec) {
  if (!spec || spec.isBulk) return false
  const qty = Number(spec.qty)
  return Number.isFinite(qty) && qty > 0 && Boolean(String(spec.packUnit || '').trim())
}

/** 1 销售单位 = N 库存单位；不指定/散装为 1 */
export function salesLinePackFactor(spec) {
  return isConcretePackSpec(spec) ? Number(spec.qty) : 1
}

export function resolveSalesLineUnit(spec, inventoryUnit) {
  if (isConcretePackSpec(spec)) return String(spec.packUnit).trim()
  return String(inventoryUnit || '').trim() || 'kg'
}

export function calcSalesLineInventoryQty(salesQty, spec) {
  const q = Number(salesQty)
  const qty = Number.isFinite(q) ? q : 0
  const inv = qty * salesLinePackFactor(spec)
  return Math.round(inv * 1000) / 1000
}

/** 销售行库存需求（履约/需求池/库存提醒统一口径） */
export function salesLineInventoryNeed(line, master) {
  if (
    line?.inventoryQty != null &&
    line.inventoryQty !== '' &&
    Number.isFinite(Number(line.inventoryQty))
  ) {
    return Math.max(0, Number(line.inventoryQty))
  }
  if (line?.packContentQty != null && Number(line.packContentQty) > 0 && line?.packSpecId) {
    return calcSalesLineInventoryQty(line.salesQty ?? line.qty, {
      packUnit: 'x',
      qty: Number(line.packContentQty),
      isBulk: false,
    })
  }
  const spec = findEnabledPackSpec(master, line?.packSpecId)
  return calcSalesLineInventoryQty(line?.salesQty ?? line?.qty, spec)
}

/** 折合库存数量列展示，如「40 kg（1 桶 = 20 kg）」 */
export function formatInventoryQtyCell(line) {
  const invUnit = String(line?.inventoryUnit || '').trim() || 'kg'
  const invQty = salesLineInventoryNeed(line)
  const main = `${invQty} ${invUnit}`
  if (line?.packConvertText && line.packConvertText !== '—') {
    return `${main}（${line.packConvertText}）`
  }
  return main
}

/** 把包装选择同步到销售行：单位、折合库存、换算文案；可选回写销售单位口径单价 */
export function applyPackSpecToSalesLine(line, master, packSpecId, options = {}) {
  const inventoryUnit = String(master?.inventoryUnit || line.inventoryUnit || '').trim() || 'kg'
  const id = normalizePackSpecId(packSpecId)
  const spec = findEnabledPackSpec(master, id)
  const concrete = isConcretePackSpec(spec)

  // 落库仍用空串表示不指定，界面 Select 用哨兵值
  line.packSpecId = concrete ? spec.id : ''
  line.packSpecName = concrete ? spec.name || '' : PACK_SPEC_NONE_LABEL
  line.packSpecText = concrete ? packSpecOptionLabel(spec, inventoryUnit) : PACK_SPEC_NONE_LABEL
  line.packConvertText = concrete ? formatPackSpecText(spec, inventoryUnit) : '—'
  line.packContentQty = concrete ? Number(spec.qty) : null
  line.inventoryUnit = inventoryUnit
  line.unit = resolveSalesLineUnit(spec, inventoryUnit)
  line.inventoryQty = calcSalesLineInventoryQty(line.salesQty ?? line.qty, spec)

  if (options.updatePrice) {
    const invPrice = options.inventoryListPrice
    if (invPrice != null && Number(invPrice) > 0) {
      const factor = salesLinePackFactor(spec)
      const salesList = Math.round(Number(invPrice) * factor * 10000) / 10000
      line.listUnitPriceExTax = salesList
    }
  }
  return line
}

/** 销售明细包装规格下拉（默认含「不指定包装」） */
export function buildPackSpecSelectOptions(master, inventoryUnit) {
  const unit = String(inventoryUnit || master?.inventoryUnit || '').trim() || 'kg'
  const rows = listEnabledPackSpecs(master).filter((row) => !row.isBulk)
  return [
    { value: PACK_SPEC_NONE_VALUE, label: PACK_SPEC_NONE_LABEL },
    ...rows.map((row) => ({
      value: row.id,
      label: packSpecOptionLabel(row, unit),
    })),
  ]
}

/** 下拉和明细展示：名称 + 换算。散装不写含量。 */
export function packSpecOptionLabel(row, inventoryUnit) {
  if (!row) return PACK_SPEC_NONE_LABEL
  const name = String(row.name || '').trim() || '包装规格'
  if (row.isBulk) return `${name}（散装）`
  const text = formatPackSpecText(row, inventoryUnit)
  return text && text !== '—' ? `${name}（${text}）` : name
}

export function validatePackSpecs(list) {
  const rows = Array.isArray(list) ? list : []
  const names = new Set()
  let defaultCount = 0
  for (const row of rows) {
    const name = String(row.name || '').trim()
    if (!name) return { ok: false, message: '请填写包装规格名称' }
    if (names.has(name)) return { ok: false, message: `包装规格「${name}」重复` }
    names.add(name)
    if (!row.isBulk) {
      if (!String(row.packUnit || '').trim()) {
        return { ok: false, message: `请填写「${name}」的包装单位` }
      }
      const qty = Number(row.qty)
      if (!Number.isFinite(qty) || qty <= 0) {
        return { ok: false, message: `「${name}」的每件含量须大于 0` }
      }
    }
    if (priceOrNull(row.salesPrice) != null && Number(row.salesPrice) < 0) {
      return { ok: false, message: `「${name}」的销售单价不能小于 0` }
    }
    if (priceOrNull(row.purchasePrice) != null && Number(row.purchasePrice) < 0) {
      return { ok: false, message: `「${name}」的采购单价不能小于 0` }
    }
    if (row.enabled !== false && row.isDefault) defaultCount += 1
  }
  if (defaultCount > 1) return { ok: false, message: '只能有一条默认包装规格' }
  return { ok: true }
}
