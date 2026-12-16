/** 合同明细行：对齐销售订单的包装、计价与含税/不含税口径。 */

import { productInfoState } from '@/store/productInfoStore'
import { materialInfoState } from '@/store/materialInfoStore'
import { resolveSalesListPrice } from '@/utils/tradePrice'
import { lineVariantSummary } from '@/utils/spuLineResolve'
import {
  PACK_SPEC_NONE_LABEL,
  PACK_SPEC_NONE_VALUE,
  applyPackSpecToSalesLine,
  buildPackSpecSelectOptions,
  formatInventoryQtyCell,
} from '@/utils/packSpec'
import {
  PRICE_TIER_CONTENT_COLUMN_TITLE,
  SALES_PRICING_MODE,
  SALES_PRICING_MODE_OPTIONS,
  applyFlatPriceTierToLine,
  applyProductContentPricingToLine,
  flatPriceTierSelectOptions,
  formatPricingRule,
  hasMultiFlatPriceTiers,
  isContentPricing,
  isFlatPricing,
  isManualPricing,
  normalizeSalesPricingMode,
  readProductSalesPricingDefaults,
} from '@/utils/salesContentPricing'

export {
  PRICE_TIER_CONTENT_COLUMN_TITLE,
  SALES_PRICING_MODE_OPTIONS,
  formatInventoryQtyCell,
  formatPricingRule,
  isContentPricing,
  isFlatPricing,
  isManualPricing,
}

export function round2(n) {
  return Math.round((Number(n) || 0) * 100) / 100
}

export function isMasterContractLine(line) {
  return Boolean(line?.productId) && line.isManualLine === false
}

export function contractLineMaster(line) {
  const id = line?.productId
  if (!id) return null
  return (
    productInfoState.products.find((item) => item.id === id) ||
    materialInfoState.materials.find((item) => item.id === id) ||
    null
  )
}

function resolveMaster(payload) {
  if (!payload?.id) return null
  if (payload.itemType === '物料') {
    return materialInfoState.materials.find((item) => item.id === payload.id) || null
  }
  return (
    productInfoState.products.find((item) => item.id === payload.id) ||
    materialInfoState.materials.find((item) => item.id === payload.id) ||
    null
  )
}

export function contractLineVariantText(line) {
  const text = lineVariantSummary(line) || line?.variantSummary || ''
  return String(text).trim()
}

export function contractInventoryText(line) {
  if (line?.inventoryUnit || line?.packSpecId) return formatInventoryQtyCell(line)
  const qty = line?.qty
  if (qty == null || qty === '') return '—'
  return line?.unit ? `${qty} ${line.unit}` : String(qty)
}

export function contractLinePricingLabel(line) {
  const mode = normalizeSalesPricingMode(line?.pricingMode) || SALES_PRICING_MODE.MANUAL
  return SALES_PRICING_MODE_OPTIONS.find((item) => item.value === mode)?.label || '手工定价'
}

export function contractLineTierText(line) {
  if (isContentPricing(line) || isManualPricing(line)) return formatPricingRule(line)
  return String(line?.priceTierName || '').trim()
}

export function contractPackValue(line) {
  return line?.packSpecId ? line.packSpecId : PACK_SPEC_NONE_VALUE
}

export function contractPackOptions(line) {
  const master = contractLineMaster(line)
  return buildPackSpecSelectOptions(
    master,
    master?.inventoryUnit || line?.inventoryUnit || line?.unit,
  )
}

export function contractHasFlatTiers(line) {
  if (!isFlatPricing(line)) return false
  const master = contractLineMaster(line)
  return hasMultiFlatPriceTiers(master) || hasMultiFlatPriceTiers(line)
}

export function contractFlatTierOptions(line) {
  const master = contractLineMaster(line)
  return flatPriceTierSelectOptions(master?.salesFlatPriceTiers?.length ? master : line)
}

export function syncContractLineAmount(line, taxInclusive) {
  if (!line) return line
  const qty = Number(line.qty) || 0
  const taxRate = Number(line.taxRate) || 0
  const factor = 1 + taxRate / 100
  if (taxInclusive !== false) {
    const unitIn = round2(Number(line.unitPriceInTax) || 0)
    line.unitPriceInTax = unitIn
    line.amountInTax = round2(qty * unitIn)
    line.unitPriceExTax = factor > 0 ? round2(unitIn / factor) : unitIn
    line.amountExTax = round2(qty * (Number(line.unitPriceExTax) || 0))
  } else {
    const unitEx = round2(Number(line.unitPriceExTax) || 0)
    line.unitPriceExTax = unitEx
    line.amountExTax = round2(qty * unitEx)
    line.unitPriceInTax = round2(unitEx * factor)
    line.amountInTax = round2(qty * (Number(line.unitPriceInTax) || 0))
  }
  return line
}

/** 无包装主数据时只按数量折合，避免把历史行的单位改成 kg。 */
export function refreshContractInventoryQty(line) {
  if (!line) return line
  const master = contractLineMaster(line)
  if (master || line.packSpecId) {
    applyPackSpecToSalesLine(
      line,
      master || { inventoryUnit: line.inventoryUnit || line.unit || '台' },
      line.packSpecId || PACK_SPEC_NONE_VALUE,
    )
    return line
  }
  line.inventoryUnit = line.inventoryUnit || line.unit || '台'
  line.inventoryQty = Math.round((Number(line.qty) || 0) * 1000) / 1000
  if (!line.packSpecText) line.packSpecText = PACK_SPEC_NONE_LABEL
  if (!line.packSpecName) line.packSpecName = PACK_SPEC_NONE_LABEL
  return line
}

export function applyContractPackChange(line, packSpecId, taxInclusive) {
  if (!line) return line
  const prevFactor = Number(line.packContentQty) > 0 ? Number(line.packContentQty) : 1
  const unitEx = Number(line.unitPriceExTax) || 0
  const unitIn = Number(line.unitPriceInTax) || 0
  const master = contractLineMaster(line)
  applyPackSpecToSalesLine(
    line,
    master || { inventoryUnit: line.inventoryUnit || line.unit || '台' },
    packSpecId || PACK_SPEC_NONE_VALUE,
  )
  const nextFactor = Number(line.packContentQty) > 0 ? Number(line.packContentQty) : 1
  if (prevFactor !== nextFactor && (unitEx > 0 || unitIn > 0)) {
    const ratio = nextFactor / prevFactor
    line.unitPriceExTax = round2(unitEx * ratio)
    line.unitPriceInTax = round2(unitIn * ratio)
  }
  return syncContractLineAmount(line, taxInclusive)
}

function applyCatalogUnitPrice(line, taxInclusive) {
  const catalogEx = Number(line.listUnitPriceExTax) || 0
  if (!(catalogEx > 0)) return syncContractLineAmount(line, taxInclusive)
  const factor = 1 + (Number(line.taxRate) || 0) / 100
  line.unitPriceExTax = round2(catalogEx)
  line.unitPriceInTax = round2(catalogEx * factor)
  return syncContractLineAmount(line, taxInclusive)
}

export function buildContractLine(partial = {}, options = {}) {
  const taxInclusive = options.taxInclusive !== false
  const defaultTaxRate = options.defaultTaxRate ?? 13
  const hasProduct = Boolean(partial.productId)
  const line = {
    id: partial.id || `sci-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    productId: partial.productId || '',
    isManualLine: partial.isManualLine != null ? Boolean(partial.isManualLine) : !hasProduct,
    productCode: partial.productCode || '',
    productName: partial.productName || '',
    specModel: partial.specModel || '',
    material: partial.material || '',
    variantValues: partial.variantValues ? { ...partial.variantValues } : {},
    variantSummary: partial.variantSummary || '',
    spuId: partial.spuId || '',
    qty: partial.qty != null ? Number(partial.qty) : 1,
    unit: partial.unit || '台',
    inventoryUnit: partial.inventoryUnit || partial.unit || '台',
    inventoryQty: partial.inventoryQty ?? null,
    packSpecId: partial.packSpecId || '',
    packSpecName: partial.packSpecName || PACK_SPEC_NONE_LABEL,
    packSpecText: partial.packSpecText || PACK_SPEC_NONE_LABEL,
    packConvertText: partial.packConvertText || '',
    packContentQty: partial.packContentQty ?? null,
    pricingMode: partial.pricingMode || SALES_PRICING_MODE.MANUAL,
    priceTierId: partial.priceTierId || '',
    priceTierName: partial.priceTierName || '',
    salesFlatPriceTiers: Array.isArray(partial.salesFlatPriceTiers)
      ? partial.salesFlatPriceTiers
      : [],
    baseContent: partial.baseContent ?? null,
    contentStep: partial.contentStep ?? null,
    priceStepUp: partial.priceStepUp ?? null,
    priceStepDown: partial.priceStepDown ?? null,
    declaredContent: partial.declaredContent ?? null,
    listUnitPriceExTax: partial.listUnitPriceExTax ?? null,
    taxRate: partial.taxRate != null ? Number(partial.taxRate) : defaultTaxRate,
    unitPriceExTax: partial.unitPriceExTax ?? null,
    unitPriceInTax: partial.unitPriceInTax ?? null,
    amountExTax: partial.amountExTax ?? null,
    amountInTax: partial.amountInTax ?? null,
    deliveryDate: partial.deliveryDate || '',
    supplementDesc: partial.supplementDesc || '',
  }
  if (!line.variantSummary) line.variantSummary = lineVariantSummary(line) || ''
  refreshContractInventoryQty(line)
  syncContractLineAmount(line, taxInclusive)
  return line
}

export function fillContractLineFromMaster(line, payload, options = {}) {
  if (!line || !payload) return line
  const master = resolveMaster(payload)
  const defaults = readProductSalesPricingDefaults(master)
  const listPrice =
    resolveSalesListPrice(master, { packSpecId: '', priceTierId: '' }).price ||
    Number(payload.unitPrice) ||
    0
  const taxRate =
    master?.outputTaxRate != null && master.outputTaxRate !== ''
      ? Number(master.outputTaxRate)
      : master?.inputTaxRate != null && master.inputTaxRate !== ''
        ? Number(master.inputTaxRate)
        : (options.defaultTaxRate ?? 13)
  line.productId = payload.id || master?.id || ''
  line.isManualLine = false
  line.productCode = payload.code || master?.code || ''
  line.productName = payload.name || master?.name || ''
  line.specModel = payload.specModel || master?.specModel || ''
  line.material = payload.material || master?.material || ''
  line.variantValues = master?.variantValues
    ? { ...master.variantValues }
    : { ...(payload.variantValues || {}) }
  line.spuId = master?.spuId || payload.spuId || ''
  line.variantSummary =
    lineVariantSummary(line) || payload.variantSummary || master?.variantSummary || ''
  line.inventoryUnit = payload.inventoryUnit || master?.inventoryUnit || line.unit || '台'
  line.unit = line.inventoryUnit
  line.taxRate = taxRate
  line.pricingMode = defaults.pricingMode || SALES_PRICING_MODE.MANUAL
  line.listUnitPriceExTax = listPrice
  line.packSpecId = ''
  applyPackSpecToSalesLine(
    line,
    master || { inventoryUnit: line.inventoryUnit },
    PACK_SPEC_NONE_VALUE,
  )
  if (line.pricingMode === SALES_PRICING_MODE.CONTENT) {
    applyProductContentPricingToLine(line, master, { force: true })
  } else if (line.pricingMode === SALES_PRICING_MODE.FLAT) {
    applyFlatPriceTierToLine(line, master, { force: true })
  } else {
    line.priceTierId = ''
    line.priceTierName = ''
    line.salesFlatPriceTiers = []
  }
  return applyCatalogUnitPrice(line, options.taxInclusive)
}

export function changeContractPricingMode(line, mode, taxInclusive) {
  if (!line) return line
  line.pricingMode = normalizeSalesPricingMode(mode) || SALES_PRICING_MODE.MANUAL
  const master = contractLineMaster(line)
  if (line.pricingMode === SALES_PRICING_MODE.CONTENT) {
    applyProductContentPricingToLine(line, master, { force: false })
    if (!(Number(line.contentStep) > 0)) line.contentStep = 0.1
    line.priceTierId = ''
    line.priceTierName = ''
    line.salesFlatPriceTiers = []
    line.declaredContent = null
    return line
  }
  line.baseContent = null
  line.contentStep = null
  line.priceStepUp = null
  line.priceStepDown = null
  if (line.pricingMode === SALES_PRICING_MODE.MANUAL) {
    line.priceTierId = ''
    line.priceTierName = ''
    line.salesFlatPriceTiers = []
    return line
  }
  applyFlatPriceTierToLine(line, master || line, { force: true })
  return applyCatalogUnitPrice(line, taxInclusive)
}

export function changeContractPriceTier(line, tierId, taxInclusive) {
  if (!line) return line
  applyFlatPriceTierToLine(line, contractLineMaster(line) || line, { force: true, tierId })
  return applyCatalogUnitPrice(line, taxInclusive)
}

export function serializeContractLine(item, taxInclusive) {
  syncContractLineAmount(item, taxInclusive)
  refreshContractInventoryQty(item)
  return {
    id: item.id,
    productId: item.productId || '',
    isManualLine: item.isManualLine === true,
    productCode: item.productCode?.trim() || '',
    productName: item.productName?.trim() || '',
    specModel: item.specModel || '',
    material: item.material || '',
    variantValues: item.variantValues || {},
    variantSummary: contractLineVariantText(item),
    spuId: item.spuId || '',
    qty: Number(item.qty) || 0,
    unit: item.unit || '',
    inventoryUnit: item.inventoryUnit || item.unit || '',
    inventoryQty: item.inventoryQty ?? null,
    packSpecId: item.packSpecId || '',
    packSpecName: item.packSpecName || '',
    packSpecText: item.packSpecText || '',
    packConvertText: item.packConvertText || '',
    packContentQty: item.packContentQty ?? null,
    pricingMode: item.pricingMode || SALES_PRICING_MODE.MANUAL,
    priceTierId: item.priceTierId || '',
    priceTierName: item.priceTierName || '',
    salesFlatPriceTiers: item.salesFlatPriceTiers || [],
    baseContent: item.baseContent ?? null,
    contentStep: item.contentStep ?? null,
    priceStepUp: item.priceStepUp ?? null,
    priceStepDown: item.priceStepDown ?? null,
    declaredContent: item.declaredContent ?? null,
    listUnitPriceExTax: item.listUnitPriceExTax ?? null,
    taxRate: Number(item.taxRate) || 0,
    unitPriceExTax: item.unitPriceExTax,
    unitPriceInTax: item.unitPriceInTax,
    amountExTax: item.amountExTax,
    amountInTax: item.amountInTax,
    deliveryDate: item.deliveryDate || '',
    supplementDesc: item.supplementDesc || '',
  }
}

export const CONTRACT_LINE_COLUMNS = [
  { title: '序号', key: 'index', width: 56, align: 'center', fixed: 'left' },
  { title: '产品名称', key: 'productName', width: 200, fixed: 'left' },
  { title: '产品编码', key: 'productCode', width: 130 },
  { title: '规格', key: 'specModel', width: 120 },
  { title: '变体属性', key: 'variantAttr', width: 160 },
  { title: '数量', key: 'qty', width: 100 },
  { title: '单位', key: 'unit', width: 80 },
  { title: '包装规格', key: 'packSpec', width: 180 },
  { title: '折合库存数量', key: 'inventoryQty', width: 160 },
  { title: '计价方式', key: 'pricingRule', width: 140 },
  { title: PRICE_TIER_CONTENT_COLUMN_TITLE, key: 'priceTier', width: 180 },
  { title: '税率', key: 'taxRate', width: 100 },
  { title: '单价（不含税）', key: 'unitPriceExTax', width: 130 },
  { title: '单价（含税）', key: 'unitPriceInTax', width: 130 },
  { title: '金额（不含税）', key: 'amountExTax', width: 130 },
  { title: '金额（含税）', key: 'amountInTax', width: 130 },
  { title: '交期', key: 'deliveryDate', width: 130 },
  { title: '补充说明', key: 'supplementDesc', width: 100 },
  { title: '操作', key: 'action', width: 70, fixed: 'right' },
]
