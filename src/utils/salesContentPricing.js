/** 销售计价：按档次一口价 / 按含量计价 / 手工定价。含量用百分数，98.5 表示 98.5%。 */

import { getSalesOrderPricingModeDefault } from '@/store/functionParamStore'
import { contentBasisLabel } from '@/utils/qcBatchWriteback'
import { BASIS_CALC_MODES, getBasisCalcMode } from '@/store/businessRuleStore'

export const SALES_PRICING_MODE = {
  FLAT: 'flat',
  CONTENT: 'content',
  /** 手填单价：无含量规则、无价档关联 */
  MANUAL: 'manual',
}

export const SALES_PRICING_MODE_OPTIONS = [
  { value: SALES_PRICING_MODE.FLAT, label: '按档次一口价' },
  {
    value: SALES_PRICING_MODE.CONTENT,
    get label() {
      return `按${contentBasisLabel('含量')}计价`
    },
  },
  { value: SALES_PRICING_MODE.MANUAL, label: '手工定价' },
]

export function normalizeSalesPricingMode(mode) {
  if (mode === SALES_PRICING_MODE.CONTENT) return SALES_PRICING_MODE.CONTENT
  if (mode === SALES_PRICING_MODE.MANUAL) return SALES_PRICING_MODE.MANUAL
  if (mode === SALES_PRICING_MODE.FLAT) return SALES_PRICING_MODE.FLAT
  return null
}

export function isContentPricing(line) {
  return line?.pricingMode === SALES_PRICING_MODE.CONTENT
}

export function isFlatPricing(line) {
  return normalizeSalesPricingMode(line?.pricingMode) === SALES_PRICING_MODE.FLAT
}

export function isManualPricing(line) {
  return line?.pricingMode === SALES_PRICING_MODE.MANUAL
}

function resolveDefaultPricingMode(masterMode) {
  const normalized = normalizeSalesPricingMode(masterMode)
  if (normalized) return normalized
  try {
    return getSalesOrderPricingModeDefault()
  } catch {
    return SALES_PRICING_MODE.MANUAL
  }
}

function newTierId() {
  return `tier-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
}

/** 一口价多档：新建空行 */
export function createEmptyFlatPriceTier(partial = {}) {
  return {
    id: partial.id || newTierId(),
    name: partial.name != null ? String(partial.name) : '',
    contentMin:
      partial.contentMin == null || partial.contentMin === '' ? null : Number(partial.contentMin),
    contentMax:
      partial.contentMax == null || partial.contentMax === '' ? null : Number(partial.contentMax),
    unitPrice:
      partial.unitPrice == null || partial.unitPrice === '' ? null : Number(partial.unitPrice),
    isDefault: Boolean(partial.isDefault),
  }
}

/** 规范化主数据价档表；保证至多一个默认档 */
export function normalizeFlatPriceTiers(list) {
  const rows = (Array.isArray(list) ? list : [])
    .map((row) => createEmptyFlatPriceTier(row || {}))
    .filter((row) => row.name.trim() || Number.isFinite(Number(row.unitPrice)))
  if (!rows.length) return []
  const defaultIdx = rows.findIndex((row) => row.isDefault)
  return rows.map((row, index) => ({
    ...row,
    name: String(row.name || '').trim(),
    contentMin: Number.isFinite(Number(row.contentMin)) ? Number(row.contentMin) : null,
    contentMax: Number.isFinite(Number(row.contentMax)) ? Number(row.contentMax) : null,
    unitPrice: Number.isFinite(Number(row.unitPrice)) ? Number(row.unitPrice) : 0,
    isDefault: defaultIdx >= 0 ? index === defaultIdx : index === 0,
  }))
}

export function validateFlatPriceTiers(list) {
  const rows = Array.isArray(list) ? list : []
  if (!rows.length) return { ok: true, tiers: [] }
  for (let i = 0; i < rows.length; i += 1) {
    const row = rows[i] || {}
    const name = String(row.name || '').trim()
    if (!name) return { ok: false, message: `第 ${i + 1} 行价档名称不能为空` }
    const price = Number(row.unitPrice)
    if (!Number.isFinite(price) || price < 0) {
      return { ok: false, message: `价档「${name}」请填写不含税单价` }
    }
    const min = row.contentMin == null || row.contentMin === '' ? null : Number(row.contentMin)
    const max = row.contentMax == null || row.contentMax === '' ? null : Number(row.contentMax)
    if (min != null && (!Number.isFinite(min) || min < 0 || min > 100)) {
      return { ok: false, message: `价档「${name}」含量下限须在 0~100` }
    }
    if (max != null && (!Number.isFinite(max) || max < 0 || max > 100)) {
      return { ok: false, message: `价档「${name}」含量上限须在 0~100` }
    }
    if (min != null && max != null && min > max) {
      return { ok: false, message: `价档「${name}」含量下限不能大于上限` }
    }
  }
  return { ok: true, tiers: normalizeFlatPriceTiers(rows) }
}

export function formatFlatPriceTierLabel(tier) {
  if (!tier) return '—'
  const name = String(tier.name || '').trim()
  const min = Number(tier.contentMin)
  const max = Number(tier.contentMax)
  const range =
    Number.isFinite(min) && Number.isFinite(max)
      ? `${min}%～${max}%`
      : Number.isFinite(min)
        ? `≥${min}%`
        : Number.isFinite(max)
          ? `≤${max}%`
          : ''
  if (name && range && !name.includes('%')) return `${name}（${range}）`
  return name || range || '—'
}

export function hasMultiFlatPriceTiers(masterOrLine) {
  return normalizeFlatPriceTiers(masterOrLine?.salesFlatPriceTiers).length > 0
}

/**
 * 整单保存：一口价且存在多档时，必须已选手选档。
 * @param {object[]} lines
 * @param {(line: object) => object|null} [resolveMaster] 可选，用主数据补全价档表
 */
export function validateSalesLinesFlatPriceTiers(lines, resolveMaster) {
  const list = Array.isArray(lines) ? lines : []
  for (let i = 0; i < list.length; i += 1) {
    const line = list[i]
    if (!line || line.cancelled) continue
    if (!isFlatPricing(line)) continue
    const master = typeof resolveMaster === 'function' ? resolveMaster(line) : null
    const hasTiers = hasMultiFlatPriceTiers(master) || hasMultiFlatPriceTiers(line)
    if (!hasTiers) continue
    if (!String(line.priceTierId || '').trim()) {
      const name = String(line.productName || line.productCode || `第 ${i + 1} 行`).trim()
      return { ok: false, message: `「${name}」为按档次一口价且有多档，请选择价档` }
    }
  }
  return { ok: true }
}

/** 列表/标签展示：计价方式 + 价档名 */
export function formatPricingModeWithTier(line) {
  if (!line) return '—'
  const mode =
    SALES_PRICING_MODE_OPTIONS.find((o) => o.value === line.pricingMode)?.label ||
    (isManualPricing(line) ? '手工定价' : '按档次一口价')
  const tierName = String(line.priceTierName || '').trim()
  if (isFlatPricing(line) && tierName) return `${mode} · ${tierName}`
  return mode
}

export function findFlatPriceTier(masterOrLine, tierId) {
  const tiers = normalizeFlatPriceTiers(masterOrLine?.salesFlatPriceTiers)
  if (!tiers.length) return null
  if (tierId) {
    const hit = tiers.find((row) => row.id === tierId)
    if (hit) return hit
  }
  return tiers.find((row) => row.isDefault) || tiers[0]
}

export function flatPriceTierSelectOptions(master) {
  return normalizeFlatPriceTiers(master?.salesFlatPriceTiers).map((tier) => ({
    value: tier.id,
    label: formatFlatPriceTierLabel(tier),
    tier,
  }))
}

/** 默认档单价；无多档时回退主数据 unitPrice */
export function resolveDefaultFlatListPrice(master) {
  const tiers = normalizeFlatPriceTiers(master?.salesFlatPriceTiers)
  if (tiers.length) {
    const tier = tiers.find((row) => row.isDefault) || tiers[0]
    return {
      price: Number(tier.unitPrice) || 0,
      source: 'flat_tier',
      priceUnit: 'inventory',
      tier,
    }
  }
  const n = Number(master?.unitPrice)
  if (Number.isFinite(n) && n > 0) {
    return { price: n, source: 'standard', priceUnit: 'inventory', tier: null }
  }
  return { price: 0, source: 'none', priceUnit: 'inventory', tier: null }
}

/**
 * 把一口价档次落到销售行（手选；不按发货含量自动落档）。
 * @param {{ force?: boolean, tierId?: string }} options
 */
export function applyFlatPriceTierToLine(line, master, options = {}) {
  if (!line || !isFlatPricing(line)) {
    if (line && options.force) {
      line.priceTierId = ''
      line.priceTierName = ''
      line.salesFlatPriceTiers = []
    }
    return line
  }
  const tiers = normalizeFlatPriceTiers(master?.salesFlatPriceTiers)
  if (!tiers.length) {
    if (options.force) {
      line.priceTierId = ''
      line.priceTierName = ''
      line.salesFlatPriceTiers = []
    }
    return line
  }
  const force = Boolean(options.force)
  const preferId = options.tierId != null ? options.tierId : line.priceTierId
  const tier = findFlatPriceTier({ salesFlatPriceTiers: tiers }, preferId)
  if (!tier) return line
  const shouldApply = force || !line.priceTierId || options.tierId != null
  if (!shouldApply && line.priceTierId && line.priceTierId !== tier.id) return line
  line.priceTierId = tier.id
  line.priceTierName = formatFlatPriceTierLabel(tier)
  line.salesFlatPriceTiers = tiers
  if (force || options.tierId != null || !(Number(line.listUnitPriceExTax) > 0)) {
    line.listUnitPriceExTax = Number(tier.unitPrice) || 0
  }
  return line
}

/** 从产品主数据读取默认销售计价（含量规则一次维护，下单带出） */
export function readProductSalesPricingDefaults(master) {
  if (!master) {
    return {
      pricingMode: resolveDefaultPricingMode(null),
      baseContent: null,
      contentStep: null,
      priceStepUp: null,
      priceStepDown: null,
      salesFlatPriceTiers: [],
    }
  }
  const mode = resolveDefaultPricingMode(master.defaultSalesPricingMode)
  return {
    pricingMode: mode,
    baseContent: toContentPercent(master.salesBaseContent),
    contentStep: Number(master.salesContentStep) > 0 ? Number(master.salesContentStep) : null,
    priceStepUp:
      master.salesPriceStepUp == null || master.salesPriceStepUp === ''
        ? null
        : Number(master.salesPriceStepUp),
    priceStepDown:
      master.salesPriceStepDown == null || master.salesPriceStepDown === ''
        ? null
        : Number(master.salesPriceStepDown),
    salesFlatPriceTiers:
      mode === SALES_PRICING_MODE.FLAT ? normalizeFlatPriceTiers(master.salesFlatPriceTiers) : [],
  }
}

/**
 * 把产品默认含量规则落到销售行。
 * @param {{ force?: boolean }} options force=true 时覆盖行上已有规则（切换计价方式时用）
 */
export function applyProductContentPricingToLine(line, master, options = {}) {
  if (!line) return line
  const defaults = readProductSalesPricingDefaults(master)
  const force = Boolean(options.force)
  if (line.pricingMode !== SALES_PRICING_MODE.CONTENT) return line

  if (force || toContentPercent(line.baseContent) == null) {
    line.baseContent = defaults.baseContent
  }
  if (force || !(Number(line.contentStep) > 0)) {
    line.contentStep = defaults.contentStep > 0 ? defaults.contentStep : 0.1
  }
  if (force || line.priceStepUp == null || line.priceStepUp === '') {
    line.priceStepUp = defaults.priceStepUp == null ? 0 : defaults.priceStepUp
  }
  if (force || line.priceStepDown == null || line.priceStepDown === '') {
    line.priceStepDown = defaults.priceStepDown == null ? 0 : defaults.priceStepDown
  }
  line.priceTierId = ''
  line.priceTierName = ''
  line.salesFlatPriceTiers = []
  return line
}

/** 批次含量可能是 0.986，订单上写的是 98.6。大于 1 视为已经是百分数。 */
export function toContentPercent(value) {
  const n = Number(value)
  if (!Number.isFinite(n) || n <= 0) return null
  if (n <= 1) return round4(n * 100)
  return round4(n)
}

export function formatPricingRule(line) {
  if (!line) return '—'
  if (isManualPricing(line)) return '手工定价（手填单价）'
  if (!isContentPricing(line)) {
    const tierName = String(line.priceTierName || '').trim()
    if (tierName) return `按档次一口价 · ${tierName}`
    return '按档次一口价'
  }
  const base = toContentPercent(line.baseContent)
  const step = Number(line.contentStep)
  const up = Number(line.priceStepUp)
  const down = Number(line.priceStepDown)
  const baseText = base == null ? '基准含量未填' : `基准 ${base}%`
  const stepText = step > 0 ? `每 ${step}%` : '档距未填'
  const upText = Number.isFinite(up) ? `加 ${up}` : '加 —'
  const downText = Number.isFinite(down) ? `减 ${down}` : '减 —'
  return `${baseText}，${stepText} ${upText}、${downText}（不含税）`
}

/** 订单明细「价档/含量」列标题 */
export const PRICE_TIER_CONTENT_COLUMN_TITLE = '价档/含量'

/** 手工定价可选含量展示（百分数）；空为 — */
export function formatDeclaredContent(line) {
  const pct = toContentPercent(line?.declaredContent)
  return pct == null ? '—' : `${pct}%`
}

/**
 * 订单/列表「价档/含量」列展示：
 * - 含量计价 → 规则只读文案
 * - 一口价 → 价档名
 * - 手工 → 可选含量
 */
export function formatPriceTierOrContentCell(line) {
  if (!line) return '—'
  if (isContentPricing(line)) return formatPricingRule(line)
  if (isManualPricing(line)) return formatDeclaredContent(line)
  const tierName = String(line.priceTierName || '').trim()
  return tierName || '—'
}

/**
 * 结算不含税单价 = 基准单价 + 档数 × 每档加减。
 * 高出按 priceStepUp，低出按 priceStepDown，两者都填正数。
 */
export function calcContentUnitPrice({ basePrice, baseContent, content, step, up, down }) {
  const base = Number(basePrice) || 0
  const basePct = toContentPercent(baseContent)
  const actual = toContentPercent(content)
  const stepPct = Number(step)
  if (basePct == null || actual == null || !(stepPct > 0)) return round4(base)
  const steps = Math.round(((actual - basePct) / stepPct) * 1e6) / 1e6
  if (Math.abs(steps) < 1e-9) return round4(base)
  const per = steps > 0 ? Number(up) || 0 : Number(down) || 0
  return round4(base + steps * per)
}

export function emptySettlementLot() {
  return {
    key: `lot-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    batchId: undefined,
    batchNo: '',
    content: null,
    weighQty: null,
  }
}

export function contentSettlementReady(line) {
  if (!isContentPricing(line)) return true
  const lots = Array.isArray(line?.settlementLots) ? line.settlementLots : []
  if (!lots.length) return false
  const mode = getBasisCalcMode()
  return lots.every((lot) => {
    if (!(Number(lot.weighQty) > 0)) return false
    if (mode === BASIS_CALC_MODES.CONCENTRATION) return Number(lot.content) > 0
    if (mode === BASIS_CALC_MODES.MOISTURE) {
      const pct = moisturePercent(lot.content)
      return pct != null && pct < 100
    }
    return toContentPercent(lot.content) != null
  })
}

function moisturePercent(raw) {
  const n = Number(raw)
  if (!Number.isFinite(n) || n < 0) return null
  if (n === 0) return 0
  return toContentPercent(n)
}

function settlementQty(weigh, rawContent, mode) {
  const qty = Number(weigh) || 0
  if (mode === BASIS_CALC_MODES.MOISTURE) {
    const pct = moisturePercent(rawContent)
    if (pct == null || pct >= 100) return 0
    return round4(qty * (1 - pct / 100))
  }
  if (mode === BASIS_CALC_MODES.CONCENTRATION) {
    const conc = Number(rawContent)
    if (!(conc > 0)) return 0
    return round4(qty * conc)
  }
  return qty
}

export function settleContentLots(line, lots = line?.settlementLots) {
  const baseEx = Number(line?.baseUnitPriceExTax ?? line?.unitPriceExTax) || 0
  const taxRate = Number(line?.taxRate) || 0
  const mode = getBasisCalcMode()
  const rows = (Array.isArray(lots) ? lots : []).map((lot) => {
    const weigh = round4(lot.weighQty)
    const content = toContentPercent(lot.content)
    const settleQty = settlementQty(weigh, lot.content, mode)
    const unitEx =
      mode === BASIS_CALC_MODES.CONTENT
        ? calcContentUnitPrice({
            basePrice: baseEx,
            baseContent: line?.baseContent,
            content,
            step: line?.contentStep,
            up: line?.priceStepUp,
            down: line?.priceStepDown,
          })
        : round4(baseEx)
    const unitIn = round4(unitEx * (1 + taxRate / 100))
    return {
      ...lot,
      content,
      weighQty: weigh,
      settleQty,
      unitPriceExTax: unitEx,
      unitPriceInTax: unitIn,
      amountExTax: round4(settleQty * unitEx),
      amountInTax: round4(settleQty * unitIn),
    }
  })
  const weighSum = round4(
    rows.reduce(
      (sum, row) =>
        sum + (Number(mode === BASIS_CALC_MODES.CONTENT ? row.weighQty : row.settleQty) || 0),
      0,
    ),
  )
  const amountEx = round4(rows.reduce((sum, row) => sum + (Number(row.amountExTax) || 0), 0))
  const amountIn = round4(rows.reduce((sum, row) => sum + (Number(row.amountInTax) || 0), 0))
  const text = rows
    .map((row) => {
      const no = row.batchNo ? `${row.batchNo} ` : ''
      if (mode === BASIS_CALC_MODES.MOISTURE) return `${no}干基 ${row.settleQty}`
      if (mode === BASIS_CALC_MODES.CONCENTRATION) return `${no}有效量 ${row.settleQty}`
      return `${no}${row.content}% × ${row.weighQty}`
    })
    .join('；')
  return {
    rows,
    weighSum,
    amountEx,
    amountIn,
    unitEx: weighSum > 0 ? round4(amountEx / weighSum) : round4(baseEx),
    unitIn: weighSum > 0 ? round4(amountIn / weighSum) : round4(baseEx * (1 + taxRate / 100)),
    text,
  }
}

/** 按 800 公斤/袋把吨重折成袋数。单位不是吨时不折。 */
export function bagCountFromTons(qty, unit) {
  const u = String(unit || '')
    .trim()
    .toLowerCase()
  if (u !== '吨' && u !== 't' && u !== 'ton') return null
  const tons = Number(qty)
  if (!(tons > 0)) return null
  return round4((tons * 1000) / 800)
}

function round4(n) {
  const x = Number(n)
  if (!Number.isFinite(x)) return 0
  return Math.round(x * 10000) / 10000
}
