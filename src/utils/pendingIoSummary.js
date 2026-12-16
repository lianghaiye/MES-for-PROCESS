/** 待入待出统计：项数按明细行，总数按数量相加；列表可按单据或按物料 */

/**
 * 按物品编码、物品名称、仓库筛选明细。
 * 编码和名称是包含匹配，仓库是整仓相等。三个都空时原样返回。
 * @param {Array} rows
 * @param {{ itemCode?: string, itemName?: string, warehouse?: string }} filters
 */
export function filterPendingSummaryLines(rows = [], filters = {}) {
  const code = String(filters?.itemCode || '')
    .trim()
    .toLowerCase()
  const name = String(filters?.itemName || '')
    .trim()
    .toLowerCase()
  const warehouse = filters?.warehouse ? String(filters.warehouse).trim() : ''
  if (!code && !name && !warehouse) return rows || []
  return (rows || []).filter((row) => {
    if (
      code &&
      !String(row.itemCode || '')
        .toLowerCase()
        .includes(code)
    ) {
      return false
    }
    if (
      name &&
      !String(row.itemName || '')
        .toLowerCase()
        .includes(name)
    ) {
      return false
    }
    if (warehouse && String(row.warehouse || '').trim() !== warehouse) return false
    return true
  })
}

/**
 * 数量合计。空数量跳过，不把不同单位拆开（卡片上的总数就是这个数）。
 * @param {Array} rows
 * @param {string} qtyKey 入库用 qty，出库用 shipQty
 */
export function sumLineQty(rows = [], qtyKey = 'qty') {
  let total = 0
  for (const row of rows || []) {
    const n = Number(row?.[qtyKey])
    if (Number.isFinite(n)) total += n
  }
  return total
}

/** 去重后的非空文本，保持出现顺序 */
function uniqueTexts(rows, field) {
  const list = []
  const seen = new Set()
  for (const row of rows || []) {
    const text = String(row?.[field] || '').trim()
    if (!text || seen.has(text)) continue
    seen.add(text)
    list.push(text)
  }
  return list
}

/** 规格、仓库等多值时只露前两个，避免单元格撑满 */
function joinBrief(list) {
  if (!list.length) return ''
  if (list.length <= 2) return list.join('、')
  return `${list.slice(0, 2).join('、')} 等`
}

/**
 * 同一物品编码且单位相同的行合成一行，数量相加。
 * 编码为空的行不合并，避免不同单据被收成一条空物料。
 * 单位不同不合并（件和米不能加在一起）。
 * extraKey 有值且该字段非空时，再按这个字段拆开（待采购按指定供应商）。
 * @param {Array} rows
 * @param {string} qtyKey
 * @param {string} [extraKey]
 */
export function groupLinesByMaterial(rows = [], qtyKey = 'qty', extraKey = '') {
  const buckets = new Map()
  const loose = []
  for (const row of rows || []) {
    const code = String(row?.itemCode || '').trim()
    if (!code) {
      loose.push(row)
      continue
    }
    const unit = String(row?.unit || '').trim()
    const extra = extraKey ? String(row?.[extraKey] ?? '').trim() : ''
    const key = extra ? `${code}||${unit}||${extra}` : `${code}||${unit}`
    if (!buckets.has(key)) buckets.set(key, [])
    buckets.get(key).push(row)
  }
  const grouped = [...buckets.entries()]
    .map(([key, list]) => buildMaterialRow(key, list, qtyKey))
    .sort((a, b) => String(a.itemCode).localeCompare(String(b.itemCode), 'zh-CN'))
  const looseRows = loose.map((row, index) =>
    buildMaterialRow(`__empty_${row.id || index}`, [row], qtyKey),
  )
  return [...grouped, ...looseRows]
}

/** 把同一组明细收成列表上的一行 */
function buildMaterialRow(id, list, qtyKey) {
  const docs = uniqueTexts(list, 'docNo')
  const warehouses = uniqueTexts(list, 'warehouse')
  return {
    id,
    itemCode: String(list[0]?.itemCode || '').trim(),
    itemName: joinBrief(uniqueTexts(list, 'itemName')),
    specModel: joinBrief(uniqueTexts(list, 'specModel')),
    material: joinBrief(uniqueTexts(list, 'material')),
    unit: String(list[0]?.unit || '').trim(),
    warehouses,
    warehouse: joinBrief(warehouses),
    qty: sumLineQty(list, qtyKey),
    docCount: docs.length || list.length,
    docNo: docs.length === 1 ? docs[0] : '',
    sources: list,
  }
}
