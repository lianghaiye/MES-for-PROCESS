/** 销售计价：按档次一口价 / 按含量依据计价。含量用百分数，98.5 表示 98.5%。 */

import { getSalesOrderPricingModeDefault } from '@/store/functionParamStore'
import { contentBasisLabel } from '@/utils/qcBatchWriteback'
import { BASIS_CALC_MODES, getBasisCalcMode } from '@/store/businessRuleStore'

export const SALES_PRICING_MODE = {
  FLAT: 'flat',
  CONTENT: 'content',
}

export const SALES_PRICING_MODE_OPTIONS = [
  { value: SALES_PRICING_MODE.FLAT, label: '按档次一口价' },
  {
    value: SALES_PRICING_MODE.CONTENT,
    get label() {
      return `按${contentBasisLabel('含量')}计价`
    },
  },
]

export function isContentPricing(line) {
  return line?.pricingMode === SALES_PRICING_MODE.CONTENT
}

function resolveDefaultPricingMode(masterMode) {
  if (masterMode === SALES_PRICING_MODE.CONTENT || masterMode === SALES_PRICING_MODE.FLAT) {
    return masterMode
  }
  try {
    return getSalesOrderPricingModeDefault()
  } catch {
    return SALES_PRICING_MODE.FLAT
  }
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
  if (!isContentPricing(line)) return '按档次一口价'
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
