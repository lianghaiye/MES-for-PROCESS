import { createInboundLine } from '@/mock/inboundOrders'
import { getOwnActiveBomForItem } from '@/store/productBomStore'
import { materialInfoState } from '@/store/materialInfoStore'
import { getStockQty, stockState } from '@/store/stockStore'
import { demoStockQty } from '@/utils/productionPlanWorkItem'
import {
  purchaseQtyToStockQty,
  resolveInventoryUnit,
  resolvePurchaseConvertRate,
  resolvePurchaseUnit,
} from '@/utils/purchaseUomConvert'
import { normalizeUnit } from '@/utils/unitCaliber'
import {
  DUAL_UNIT_MEASURE_MODE,
  INBOUND_ENTRY_MODE,
  allowsInboundTotalEntry,
  calcAreaSquareMeters,
  coerceInboundEntryMode,
  isAreaBasedDualUnit,
  isAreaStockUnit,
  resolveVariableLengthFields,
} from '@/utils/variableLengthMaterial'
import {
  applySettleFieldsFromMaterial,
  estimateSettleQty,
  hasSettleUnit,
  resolvePricingQty,
} from '@/utils/settleUnit'
import { isPlateAreaMeasureEnabled } from '@/store/functionParamStore'

function roundQty(val) {
  return Math.round((Number(val) || 0) * 1000) / 1000
}

function roundMoney(val) {
  return Math.round((Number(val) || 0) * 100) / 100
}

/** 结算数量录入方式 */
export const SETTLE_ENTRY_MODE = {
  UNIFORM: 'uniform',
  PIECE: 'piece',
  TOTAL: 'total',
}

export function findMaterialByCode(itemCode) {
  if (!itemCode) return null
  return materialInfoState.materials.find((m) => m.code === itemCode) || null
}

/**
 * 入库是否走「采购辅助单位」口径：采购单位 ≠ 库存单位。
 * 决定是否拆点收 / 入库两列（含按件填法与固定换算两种）。
 */
export function isInboundDualUnitLine(line = {}, material = null) {
  const mat = material || findMaterialByCode(line.itemCode)
  const inv = normalizeUnit(line.stockUnit || line.unit || resolveInventoryUnit(mat || {}))
  const pur = normalizeUnit(line.purchaseUnit || resolvePurchaseUnit(mat || {}))
  return Boolean(inv && pur && inv !== pur)
}

/**
 * 是否走「按件填法」（统一单件 / 逐件 / 直接填合计）。
 * 只要采购单位 ≠ 库存单位即出现；有固定换算率也可选，默认合计并预填换算值。
 */
export function usesInboundPieceEntry(line = {}, material = null) {
  return isInboundDualUnitLine(line, material)
}

/** 有换算率时：点收 → 库存合计预填值 */
export function prefillsInboundTotalFromConvert(line = {}, material = null) {
  const mat = material || findMaterialByCode(line.itemCode)
  const rate = resolvePurchaseConvertRate(mat || line)
  if (rate == null || !(Number(line.purchaseQty) > 0)) return null
  return purchaseQtyToStockQty(line.purchaseQty, rate)
}

/** 点收数量单位（有采购辅助单位用采购单位，否则库存单位） */
export function resolveInboundQtyUnit(line = {}, material = null) {
  const mat = material || findMaterialByCode(line.itemCode)
  if (isInboundDualUnitLine(line, mat)) {
    return line.purchaseUnit || resolvePurchaseUnit(mat || {}) || '件'
  }
  return line.unit || resolveInventoryUnit(mat || {}) || '件'
}

/** 入库数量单位（库存 / 主单位） */
export function resolveInboundStockUnit(line = {}, material = null) {
  const mat = material || findMaterialByCode(line.itemCode)
  if (usesInboundPieceEntry(line, mat) || isInboundDualUnitLine(line, mat)) {
    return line.stockUnit || line.unit || resolveInventoryUnit(mat || {}) || '米'
  }
  return line.stockUnit || line.unit || resolveInventoryUnit(mat || {}) || '件'
}

/** 点收数量：有采购辅助单位取 purchaseQty，否则同入库数量 */
export function getInboundQtyValue(line = {}) {
  if (isInboundDualUnitLine(line)) return line.purchaseQty
  return line.qty
}

/** 入库数量（库存单位）；按件填法按统一单件/逐件/合计展开 */
export function getStockUnitQtyValue(line = {}) {
  if (!usesInboundPieceEntry(line)) {
    const v = line.qty
    return v == null || v === '' ? null : v
  }
  const mode = coerceInboundEntryMode(line.inboundEntryMode, line.barcodeType)
  if (mode === INBOUND_ENTRY_MODE.UNIFORM) {
    let per = Number(line.uniformValue ?? line.uniformLength ?? line.uniformWeight)
    if (!(per > 0) && isAreaBasedDualUnit(line)) {
      per =
        calcAreaSquareMeters(
          line.uniformLength ?? line.uniformDimLength,
          line.uniformWidth ?? line.uniformDimWidth,
          line.dimUnit || line.uniformDimUnit,
        ) || 0
    }
    const n = Number(line.purchaseQty)
    if (Number.isFinite(per) && per > 0 && Number.isFinite(n) && n > 0) {
      return Math.round(per * n * 10000) / 10000
    }
  }
  if (mode === INBOUND_ENTRY_MODE.PIECE) {
    if (isAreaBasedDualUnit(line) && Array.isArray(line.pieceDims) && line.pieceDims.length) {
      const sum = line.pieceDims.reduce((s, d) => {
        const area = calcAreaSquareMeters(d?.length, d?.width, d?.unit || line.dimUnit)
        return s + (area || 0)
      }, 0)
      if (sum > 0) return Math.round(sum * 10000) / 10000
    }
    const pieces = line.pieceValues || line.pieceLengths || line.pieceWeights || []
    if (pieces.length) {
      const sum = pieces.reduce((s, v) => s + (Number(v) || 0), 0)
      return Math.round(sum * 10000) / 10000
    }
  }
  const v = line.totalValue ?? line.qty
  return v == null || v === '' ? null : v
}

/** 统一单件数量；板材优先用长×宽换算面积 */
export function getUniformPieceValue(line = {}) {
  if (!usesInboundPieceEntry(line)) return null
  if (isAreaBasedDualUnit(line)) {
    const fromDims = calcAreaSquareMeters(
      line.uniformLength ?? line.uniformDimLength,
      line.uniformWidth ?? line.uniformDimWidth,
      line.dimUnit || line.uniformDimUnit,
    )
    if (fromDims != null && fromDims > 0) return fromDims
  }
  const v = line.uniformValue ?? line.uniformLength ?? line.uniformWeight
  return v == null || v === '' ? null : v
}

/**
 * 按物料档案写入采购/结算/按件字段。
 * 双单位一律走按件填法；默认「直接填合计」；有换算率则预填合计。
 */
export function applyDualUnitFieldsToInboundLine(line = {}, itemCode = '') {
  const code = itemCode || line.itemCode
  const mat = findMaterialByCode(code)
  if (!mat) {
    line.stockUnit = line.unit || '件'
    return line
  }

  const inv = resolveInventoryUnit(mat)
  const pur = resolvePurchaseUnit(mat)
  const dual = Boolean(inv && pur && normalizeUnit(inv) !== normalizeUnit(pur))
  const rate = resolvePurchaseConvertRate(mat)

  line.barcodeType = mat.barcodeType || line.barcodeType || '一批一码'
  line.stockUnit = inv
  line.unit = inv

  if (dual) {
    const vl = resolveVariableLengthFields(mat)
    line.isVariableLength = true
    line.purchaseUnit = vl.purchaseUnit || pur
    line.stockUnit = vl.stockUnit || inv
    line.unit = line.stockUnit
    line.uomRelation = vl.uomRelation
    line.purchaseConvertRate = rate
    line.packageContent = rate
    const useArea =
      isPlateAreaMeasureEnabled() && isAreaStockUnit(vl.stockUnit || line.stockUnit || line.unit)
    line.inboundMeasureMode = useArea ? DUAL_UNIT_MEASURE_MODE.PLATE : DUAL_UNIT_MEASURE_MODE.LENGTH
    if (useArea && !line.dimUnit) line.dimUnit = 'mm'
    // 默认合计（一物一码不允许合计时回退统一单件）
    const defaultMode = allowsInboundTotalEntry(line.barcodeType)
      ? INBOUND_ENTRY_MODE.TOTAL
      : INBOUND_ENTRY_MODE.UNIFORM
    line.inboundEntryMode = coerceInboundEntryMode(
      line.inboundEntryMode || defaultMode,
      line.barcodeType,
    )
    if (line.purchaseQty == null || line.purchaseQty === '') {
      line.purchaseQty = 1
    }
    // 有换算率：预填合计 = 点收 × 换算率（仅当合计/入库尚未填写）
    const converted = prefillsInboundTotalFromConvert(line, mat)
    if (converted != null) {
      if (!(Number(line.totalValue) > 0) && !(Number(line.qty) > 0)) {
        line.totalValue = converted
        line.qty = converted
      } else if (!(Number(line.totalValue) > 0) && Number(line.qty) > 0) {
        line.totalValue = line.qty
      } else if (Number(line.totalValue) > 0 && !(Number(line.qty) > 0)) {
        line.qty = line.totalValue
      }
    } else if (
      allowsInboundTotalEntry(line.barcodeType) &&
      line.totalValue == null &&
      line.qty != null
    ) {
      line.totalValue = line.qty
    }
  } else {
    line.isVariableLength = false
    line.purchaseUnit = inv
    line.purchaseQty = undefined
    line.purchaseConvertRate = undefined
    line.packageContent = undefined
    line.inboundEntryMode = undefined
    line.inboundMeasureMode = undefined
    line.totalValue = undefined
  }

  applySettleFieldsFromMaterial(line, mat)
  if (hasSettleUnit(line)) {
    const baseQty = Number(line.purchaseQty ?? line.qty) || 0
    if (!(Number(line.settleQty) > 0)) {
      const est = estimateSettleQty(line, baseQty)
      if (est != null) line.settleQty = est
    }
    if (line.settledSettleQty == null) line.settledSettleQty = 0
    if (!line.settleEntryMode) line.settleEntryMode = SETTLE_ENTRY_MODE.TOTAL
  } else {
    line.settleQty = undefined
    line.settledSettleQty = undefined
  }
  return line
}

export function getSettleEntryModeOptions() {
  return [
    { label: '统一单件', value: SETTLE_ENTRY_MODE.UNIFORM },
    { label: '逐件数量', value: SETTLE_ENTRY_MODE.PIECE },
    { label: '直接填合计', value: SETTLE_ENTRY_MODE.TOTAL },
  ]
}

/** 未写过录入方式的旧行，按「直接填合计」使用已有 settleQty */
export function resolveSettleEntryMode(line = {}) {
  const mode = String(line?.settleEntryMode || '')
  if (
    mode === SETTLE_ENTRY_MODE.UNIFORM ||
    mode === SETTLE_ENTRY_MODE.PIECE ||
    mode === SETTLE_ENTRY_MODE.TOTAL
  ) {
    return mode
  }
  return SETTLE_ENTRY_MODE.TOTAL
}

/**
 * 结算录入用的入库件数。
 * 采购单位≠库存单位时取点收件数；否则取整数入库数量。
 */
export function resolveInboundPieceCount(line = {}) {
  if (isInboundDualUnitLine(line)) {
    const n = Number(line.purchaseQty)
    if (!Number.isFinite(n) || n <= 0) return 0
    return Math.round(n)
  }
  const n = Number(line.qty)
  if (!Number.isFinite(n) || n <= 0) return 0
  if (Math.abs(n - Math.round(n)) > 1e-6) return 0
  return Math.round(n)
}

function roundSettleQty(val) {
  return Math.round((Number(val) || 0) * 10000) / 10000
}

/** 按当前录入方式回写结算数量合计；输入不完整时保留原合计 */
export function materializeSettleQty(line = {}) {
  if (!hasSettleUnit(line)) return line.settleQty
  const mode = resolveSettleEntryMode(line)
  if (mode === SETTLE_ENTRY_MODE.UNIFORM) {
    const n = resolveInboundPieceCount(line)
    const per = Number(line.settleUniformValue)
    if (n > 0 && per > 0) line.settleQty = roundSettleQty(per * n)
  } else if (mode === SETTLE_ENTRY_MODE.PIECE) {
    const pieces = Array.isArray(line.settlePieceValues) ? line.settlePieceValues.map(Number) : []
    const sum = pieces.reduce((acc, v) => acc + (v > 0 ? v : 0), 0)
    if (sum > 0) line.settleQty = roundSettleQty(sum)
  }
  return line.settleQty
}

/** 校验并回写结算数量合计 */
export function validateSettleEntry(line = {}) {
  if (!hasSettleUnit(line)) return { ok: true }
  const unit = line.settleUnit || 'kg'
  const mode = resolveSettleEntryMode(line)
  line.settleEntryMode = mode
  const n = resolveInboundPieceCount(line)
  if (mode === SETTLE_ENTRY_MODE.UNIFORM) {
    const per = Number(line.settleUniformValue)
    if (!(n > 0)) {
      return { ok: false, message: '请先填写整数入库件数，或改用直接填合计' }
    }
    if (!(per > 0)) return { ok: false, message: `请填写单件结算数量（${unit}）` }
    line.settleQty = roundSettleQty(per * n)
    line.settlePieceValues = undefined
    return { ok: true, settleQty: line.settleQty }
  }
  if (mode === SETTLE_ENTRY_MODE.PIECE) {
    const pieces = Array.isArray(line.settlePieceValues) ? line.settlePieceValues.map(Number) : []
    if (!(n > 0)) {
      return { ok: false, message: '请先填写整数入库件数，或改用直接填合计' }
    }
    if (pieces.length !== n || pieces.some((v) => !(v > 0))) {
      return { ok: false, message: `须录入 ${n} 条结算数量（${unit}），且每条大于 0` }
    }
    line.settleQty = roundSettleQty(pieces.reduce((sum, v) => sum + v, 0))
    line.settleUniformValue = undefined
    return { ok: true, settleQty: line.settleQty }
  }
  const total = Number(line.settleQty)
  if (!(total > 0)) return { ok: false, message: `请填写结算数量合计（${unit}）` }
  line.settleQty = roundSettleQty(total)
  line.settleUniformValue = undefined
  line.settlePieceValues = undefined
  return { ok: true, settleQty: line.settleQty }
}

export function calcInboundLineTotalPrice(line = {}) {
  if (hasSettleUnit(line)) materializeSettleQty(line)
  const qty = hasSettleUnit(line)
    ? resolvePricingQty(line)
    : Number(getStockUnitQtyValue(line)) || 0
  const price = Number(line.unitPrice) || 0
  return roundMoney(qty * price)
}

export function enrichInboundLinePricing(line = {}) {
  return { totalPrice: calcInboundLineTotalPrice(line) }
}

export function syncInboundLineTotalFromUnit(line) {
  line.totalPrice = calcInboundLineTotalPrice(line)
}

export function syncInboundLineUnitFromTotal(line) {
  const qty = Number(getStockUnitQtyValue(line)) || 0
  if (qty <= 0) return
  line.unitPrice = roundMoney((Number(line.totalPrice) || 0) / qty)
}

export function getTotalStockQty(itemCode) {
  if (!itemCode) return 0
  void stockState.records
  const total = stockState.records
    .filter((r) => r.itemCode === itemCode)
    .reduce((sum, r) => sum + (Number(r.qty) || 0), 0)
  if (total > 0) return roundQty(total)
  return roundQty(demoStockQty(10, String(itemCode).length))
}

export function getWarehouseStockQty(warehouse, itemCode) {
  if (!warehouse || !itemCode) return 0
  void stockState.records
  const qty = getStockQty(warehouse, itemCode)
  if (qty > 0) return roundQty(qty)
  return roundQty(demoStockQty(5, String(itemCode).length))
}

export function enrichInboundLineStock(line = {}) {
  const itemCode = line.itemCode || ''
  const warehouse = line.warehouse || ''
  return {
    stockQty: getTotalStockQty(itemCode),
    warehouseStockQty: getWarehouseStockQty(warehouse, itemCode),
  }
}

export function enrichInboundLine(line = {}) {
  const next = { ...line }
  applyDualUnitFieldsToInboundLine(next)
  return {
    ...next,
    ...enrichInboundLineStock(next),
    ...enrichInboundLinePricing(next),
  }
}

export function buildInboundLineFromPickerItem(item, defaultWarehouse = '') {
  const line = createInboundLine({
    itemId: item.itemId,
    itemCode: item.code,
    itemName: item.name,
    itemType: item.itemType,
    specAttr: item.productAttribute || item.materialType || '',
    specModel: item.specModel || '',
    material: item.material || '',
    drawingNo: item.drawingNo || '',
    unit: item.inventoryUnit || '件',
    unitPrice: item.unitPrice ?? null,
    qty: 1,
    warehouse: defaultWarehouse || '',
    isSpuLine: item.isSpuLine === true,
    spuId: item.spuId || '',
    spuName: item.spuName || '',
    productId: item.productId || item.itemId || '',
    variantValues: item.variantValues ? { ...item.variantValues } : {},
    variantSummary: item.variantSummary || '',
  })
  return enrichInboundLine(line)
}

export function buildInboundLinesFromBom(
  pickerRow,
  inboundQty = 1,
  defaultWarehouse = '',
  includeTopItem = false,
) {
  const storeType = pickerRow.itemType === '产品' ? 'product' : 'material'
  const bom = getOwnActiveBomForItem(storeType, pickerRow.itemId)
  if (!bom?.lineItems?.length) return []

  const qty = Number(inboundQty) || 1
  const map = new Map()

  const pushLine = (partial, lineQty) => {
    const code = partial.itemCode
    if (!code) return
    const lineQtyVal = roundQty(lineQty)
    if (map.has(code)) {
      const hit = map.get(code)
      hit.qty = roundQty(hit.qty + lineQtyVal)
      Object.assign(hit, enrichInboundLinePricing(hit))
      return
    }
    const line = enrichInboundLine(
      createInboundLine({
        ...partial,
        qty: lineQtyVal || 1,
        sourceDocNo: partial.sourceDocNo || bom.bomNo || bom.bomName || '',
      }),
    )
    map.set(code, line)
  }

  if (includeTopItem) {
    pushLine(
      buildInboundLineFromPickerItem(
        {
          itemId: pickerRow.itemId,
          itemType: pickerRow.itemType,
          code: pickerRow.code,
          name: pickerRow.name,
          specModel: pickerRow.specModel,
          material: pickerRow.material,
          drawingNo: pickerRow.drawingNo,
          inventoryUnit: pickerRow.inventoryUnit || '件',
          unitPrice: pickerRow.unitPrice,
        },
        defaultWarehouse,
      ),
      qty,
    )
  }

  bom.lineItems.forEach((line, index) => {
    const code = line.materialCode || line.itemCode || ''
    pushLine(
      createInboundLine({
        itemCode: code,
        itemName: line.itemName || line.materialName || '',
        itemType: line.itemType || '物料',
        specModel: line.specModel || '',
        specAttr: line.specAttr || '',
        material: line.material || '',
        drawingNo: line.drawingNo || '',
        unit: line.unit || '件',
        unitPrice: line.unitPrice ?? null,
        warehouse: defaultWarehouse || '',
      }),
      (Number(line.unitQty) || 0) * qty || demoStockQty(1, index),
    )
  })

  return [...map.values()]
}

export function mergeInboundLines(existing = [], incoming = []) {
  const result = existing.map((l) => ({ ...l }))
  incoming.forEach((line) => {
    const code = line.itemCode
    if (!code) {
      result.push(enrichInboundLine({ ...line }))
      return
    }
    const hit = result.find((l) => l.itemCode === code)
    if (hit) {
      hit.qty = roundQty((Number(hit.qty) || 0) + (Number(line.qty) || 0))
      if (!hit.sourceDocNo && line.sourceDocNo) hit.sourceDocNo = line.sourceDocNo
      Object.assign(hit, enrichInboundLinePricing(hit))
      return
    }
    result.push(enrichInboundLine({ ...line }))
  })
  return result
}

export function createBlankInboundLine(defaultWarehouse = '') {
  return enrichInboundLine(
    createInboundLine({
      itemCode: '',
      itemName: '',
      qty: 1,
      warehouse: defaultWarehouse || '',
    }),
  )
}

export function applyPickerItemToInboundLine(line, item, defaultWarehouse = '') {
  const normalized = {
    itemId: item.itemId ?? item.id,
    itemType: item.itemType,
    code: item.code,
    name: item.name,
    specModel: item.specModel,
    material: item.material,
    drawingNo: item.drawingNo,
    inventoryUnit: item.inventoryUnit,
    unitPrice: item.unitPrice,
    productAttribute: item.productAttribute || item.materialType,
    materialType: item.materialType,
    isSpuLine: item.isSpuLine === true,
    spuId: item.spuId || '',
    spuName: item.spuName || '',
    productId: item.productId || '',
    variantValues: item.variantValues ? { ...item.variantValues } : {},
    variantSummary: item.variantSummary || '',
  }
  const fresh = buildInboundLineFromPickerItem(normalized, line.warehouse || defaultWarehouse || '')
  return enrichInboundLine({
    ...line,
    itemId: fresh.itemId,
    itemCode: fresh.itemCode,
    itemName: fresh.itemName,
    itemType: fresh.itemType,
    specAttr: fresh.specAttr,
    specModel: fresh.specModel,
    material: fresh.material,
    drawingNo: fresh.drawingNo,
    unit: fresh.unit,
    unitPrice: fresh.unitPrice ?? line.unitPrice,
    stockQty: fresh.stockQty,
    warehouseStockQty: fresh.warehouseStockQty,
    isSpuLine: fresh.isSpuLine,
    spuId: fresh.spuId,
    spuName: fresh.spuName,
    productId: fresh.productId,
    variantValues: fresh.variantValues ? { ...fresh.variantValues } : {},
    variantSummary: fresh.variantSummary || '',
    totalPrice: calcInboundLineTotalPrice({
      ...line,
      unitPrice: fresh.unitPrice ?? line.unitPrice,
    }),
  })
}

export function cloneInboundLine(line) {
  return enrichInboundLine(
    createInboundLine({
      ...line,
      id: undefined,
    }),
  )
}
