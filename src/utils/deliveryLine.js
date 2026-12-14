import { isScatterLine, normalizeDeliveryMode } from '@/utils/salesDeliveryMode'
import { calcSalesLineAppliedShipQty, calcSalesLineShippedQty } from '@/utils/salesLineShipped'
import { enrichOutboundLineStock } from '@/utils/outboundLineHelpers'
import { productInfoState } from '@/store/productInfoStore'
import { materialInfoState } from '@/store/materialInfoStore'
import { findSpuById } from '@/store/spuStore'
import { formatVariantSummary } from '@/utils/spuVariant'
import { formatNumber, roundNumber } from '@/utils/numberFormat'
import { pickLatestApprovedLinePrices } from '@/utils/salesPriceChange'
import { listPriceChangesByOrderId } from '@/store/salesPriceChangeStore'
import {
  contentSettlementReady,
  isContentPricing,
  settleContentLots,
} from '@/utils/salesContentPricing'

export { roundNumber as roundDeliveryDecimal, formatNumber as formatDeliveryDecimal }

function roundDeliveryDecimal(val, maxDecimals = 4) {
  const n = roundNumber(val, maxDecimals)
  return Number.isFinite(n) ? n : 0
}

/** 展示 SKU 变体属性：优先行内摘要，其次主数据 variantValues，否则规格属性 */
export function resolveDeliveryVariantAttr(line = {}) {
  if (line.variantSummary) return String(line.variantSummary)

  const master =
    (line.productId && productInfoState.products.find((p) => p.id === line.productId)) ||
    (line.productCode && productInfoState.products.find((p) => p.code === line.productCode)) ||
    (line.productId && materialInfoState.materials.find((m) => m.id === line.productId)) ||
    (line.productCode && materialInfoState.materials.find((m) => m.code === line.productCode)) ||
    null

  const variantValues = line.variantValues || master?.variantValues || {}
  const spuId = line.spuId || master?.spuId
  const axes = spuId ? findSpuById(spuId)?.variantAxes || [] : []
  const summary = formatVariantSummary(variantValues, axes)
  if (summary) return summary

  return line.specAttr || master?.standardSpec || ''
}

/** 行级发货状态：已发完仅看「已确认出库 ≥ 订单」；有占用但未出满为部分发货 */
export function calcLineShipStatus(confirmedOutboundQty, orderQty, occupiedQty) {
  const confirmed = Number(confirmedOutboundQty) || 0
  const order = Number(orderQty) || 0
  const occupied = occupiedQty != null ? Number(occupiedQty) || 0 : confirmed
  if (order > 0 && confirmed >= order - 1e-9) return '已发完'
  if (confirmed > 0 || occupied > 0) return '部分发货'
  return '未发货'
}

export function lineShipStatusColor(status) {
  const map = {
    未发货: 'default',
    部分发货: 'processing',
    已发完: 'success',
  }
  return map[status] || 'default'
}

/**
 * 发货明细行出库状态（相对本发货行申请量，对齐销售订单「出库状态」口径）
 * 无已出且有申请→待出库；已出未满→部分出库；出满→已出库；无申请→未出库
 */
export function calcDeliveryLineOutboundStatus(confirmedOutboundQty, shipQty) {
  const confirmed = Number(confirmedOutboundQty) || 0
  const ship = Number(shipQty) || 0
  if (confirmed <= 1e-9) return ship > 1e-9 ? '待出库' : '未出库'
  if (ship > 0 && confirmed + 1e-9 >= ship) return '已出库'
  return '部分出库'
}

/** @deprecated 使用 formatDeliveryDecimal */
export function formatDeliveryQtyInt(val) {
  return formatNumber(val, 4, { empty: '-' })
}

/**
 * 待发货占用 = 已占用总量 − 已出库（对齐采购「待入占用」）
 * 例：申请出库未确认 → 0/申请量/销售；已出库 → 已出库/0/销售
 */
export function calcPendingShipOccupyQty(confirmedOutboundQty, appliedShipQty) {
  const confirmed = Number(confirmedOutboundQty) || 0
  const applied = Number(appliedShipQty) || 0
  return Math.max(0, Math.round((applied - confirmed) * 10000) / 10000)
}

/**
 * 发货进度：已出库数量 / 待发货占用 / 销售数量（对齐采购入库进度）
 * @param confirmedOutboundQty 已确认出库数量
 * @param appliedShipQty 已占用总量（待出库申请 + 已出库）；展示时会折成待发货占用
 * @param orderQty 销售数量
 */
export function formatShipProgress(confirmedOutboundQty, appliedShipQty, orderQty) {
  const pending = calcPendingShipOccupyQty(confirmedOutboundQty, appliedShipQty)
  return `${formatNumber(confirmedOutboundQty, 4, { empty: '-' })} / ${formatNumber(pending, 4, { empty: '-' })} / ${formatNumber(orderQty, 4, { empty: '-' })}`
}

export const SHIP_PROGRESS_TOOLTIP = '已出库数量 / 待发货（待出库申请占用，未确认出库） / 销售数量'

/**
 * 是否锁定不可再申请：
 * - 待出库申请已占满订单额度 → 锁定
 * - 已确认出库已达订单数量 → 锁定
 * - 实际出库 < 订单，且无待出库占用差额 → 不锁定，可再次申请
 */
export function isDeliveryLineShipLocked(line) {
  if (!line) return false
  if (line.shipLocked === true) return true
  const orderQty = Number(line.orderQty ?? line.salesQty ?? line.qty) || 0
  const remain =
    line.remainShipQty != null
      ? Number(line.remainShipQty)
      : Math.max(
          0,
          orderQty - Number(line.appliedShipQty ?? line.occupiedShipQty ?? line.shippedQty ?? 0),
        )
  return orderQty > 0 && remain <= 1e-9
}

function resolveDeliveryLineUnitPrices(line, order) {
  const lineId = line?.id || line?.salesLineId
  const changed = pickLatestApprovedLinePrices(
    order?.id ? listPriceChangesByOrderId(order.id) : [],
    lineId,
  )
  if (changed) {
    return {
      unitPriceExTax: roundDeliveryDecimal(changed.unitPriceExTax, 4),
      unitPriceInTax: roundDeliveryDecimal(changed.unitPriceInTax, 4),
    }
  }
  return {
    unitPriceExTax: roundDeliveryDecimal(Number(line?.unitPriceExTax ?? 0), 4),
    unitPriceInTax: roundDeliveryDecimal(Number(line?.unitPriceInTax ?? 0), 4),
  }
}

/** 发货行包装规格展示：优先包装规格文本，其次名称，默认散装 */
export function resolveDeliveryPackSpecText(line) {
  const text = String(line?.packSpecText || line?.packSpecName || '').trim()
  if (text) return text
  return '散装'
}

function buildDeliveryLineBase(line, order) {
  const orderQty = roundDeliveryDecimal(Number(line.salesQty ?? line.qty ?? 0), 4)
  const confirmedOutboundQty = roundDeliveryDecimal(calcSalesLineShippedQty(order, line), 4)
  const appliedShipQty = roundDeliveryDecimal(calcSalesLineAppliedShipQty(order, line), 4)
  const shippedQty = confirmedOutboundQty
  const remainShipQty = Math.max(0, orderQty - appliedShipQty)
  const shipLocked = remainShipQty <= 1e-9 && orderQty > 0
  const { unitPriceExTax, unitPriceInTax } = resolveDeliveryLineUnitPrices(line, order)
  const shipQty = shipLocked ? 0 : remainShipQty
  const shipWeight = roundDeliveryDecimal(Number(line.shipWeight ?? line.itemWeightKg ?? 0), 4)
  const master =
    (line.productId && productInfoState.products.find((p) => p.id === line.productId)) ||
    (line.productCode && productInfoState.products.find((p) => p.code === line.productCode)) ||
    null
  const inventoryUnit =
    String(line.inventoryUnit || master?.inventoryUnit || line.unit || '').trim() || 'kg'

  return {
    ...JSON.parse(JSON.stringify(line)),
    inventoryUnit,
    orderQty,
    shippedQty,
    confirmedOutboundQty,
    appliedShipQty,
    occupiedShipQty: appliedShipQty,
    remainShipQty,
    shipLocked,
    lineShipStatus: calcLineShipStatus(confirmedOutboundQty, orderQty, appliedShipQty),
    unitPriceExTax,
    unitPriceInTax,
    pricingMode: line.pricingMode || 'flat',
    priceTierId: line.priceTierId || '',
    priceTierName: line.priceTierName || '',
    baseContent: line.baseContent ?? null,
    contentStep: line.contentStep ?? null,
    priceStepUp: line.priceStepUp ?? null,
    priceStepDown: line.priceStepDown ?? null,
    declaredContent: line.declaredContent ?? null,
    taxRate: line.taxRate ?? 0,
    baseUnitPriceExTax: unitPriceExTax,
    baseUnitPriceInTax: unitPriceInTax,
    settlementLots: Array.isArray(line.settlementLots) ? line.settlementLots : [],
    settlementText: line.settlementText || '',
    priceManuallyEdited: Boolean(line.priceManuallyEdited),
    batchAllocations: Array.isArray(line.batchAllocations)
      ? line.batchAllocations.map((a) => ({ ...a }))
      : [],
    drawingNo: line.drawingNo || '',
    shipQty,
    shipWeight,
    deliveryUnitPriceExTax: unitPriceExTax,
    deliveryAmountExTax: calcDeliveryAmount(shipQty, unitPriceExTax),
    deliveryUnitPriceInTax: unitPriceInTax,
    deliveryAmountInTax: calcDeliveryAmount(shipQty, unitPriceInTax),
    deliveryMode: normalizeDeliveryMode(line, order),
    packagingForm: line.packagingForm || '',
    packSpecId: line.packSpecId || '',
    packSpecName: line.packSpecName || '',
    packSpecText: resolveDeliveryPackSpecText(line),
    inventoryQty: line.inventoryQty ?? null,
    lineRemark: line.lineRemark || '',
    shipWarehouse: line.shipWarehouse || '',
    stockQty: line.stockQty ?? null,
    warehouseStockQty: line.warehouseStockQty ?? null,
    variantAttr: resolveDeliveryVariantAttr(line),
  }
}

/** 刷新发货明细行库存（与出库明细一致） */
export function refreshDeliveryLineStock(line) {
  if (!line) return line
  const stock = enrichOutboundLineStock({
    itemCode: line.productCode || line.itemCode || '',
    shipWarehouse: line.shipWarehouse || '',
  })
  line.stockQty = stock.stockQty
  line.warehouseStockQty = stock.warehouseStockQty
  return line
}

/** 将销售订单明细转为申请发货明细行（已取消行不再发货） */
export function mapSalesLineToDeliveryLine(line, order) {
  if (line?.cancelled) return null
  return buildDeliveryLineBase(line, order)
}

/** 散件发运产品行展示（字段与整机一致，不含本次发货数量列） */
export function mapScatterShipDisplayLine(line, order) {
  if (line?.cancelled) return null
  if (order && !isScatterLine(line, order)) return null
  const base = buildDeliveryLineBase(line, order)
  return {
    ...base,
    id: line.id,
    salesLineId: line.id,
  }
}

export function calcDeliveryAmount(shipQty, unitPriceExTax) {
  return roundDeliveryDecimal((Number(shipQty) || 0) * (Number(unitPriceExTax) || 0), 4)
}

export function resolveDeliveryUnitPriceInTax(line) {
  return roundDeliveryDecimal(Number(line?.unitPriceInTax) || 0, 4)
}

export function recalcDeliveryLine(line) {
  line.shipQty = roundDeliveryDecimal(line.shipQty, 4)
  if (isContentPricing(line)) {
    if (line.baseUnitPriceExTax == null || line.baseUnitPriceExTax === '') {
      line.baseUnitPriceExTax = roundDeliveryDecimal(line.unitPriceExTax, 4)
      line.baseUnitPriceInTax = roundDeliveryDecimal(line.unitPriceInTax, 4)
    }
    if (contentSettlementReady(line)) {
      const settled = settleContentLots(line)
      line.settlementLots = settled.rows
      line.settlementText = settled.text
      line.shipWeight = settled.weighSum
      // 实发/过磅写入 actualShipQty；本次发货数量(shipQty)保持申请量
      line.actualShipQty = settled.weighSum
      // 本次发货单价保持申请/基准价，不写结算加权均价（分批价见含量结算明细）
      if (!line.priceManuallyEdited) {
        line.unitPriceExTax = roundDeliveryDecimal(line.baseUnitPriceExTax, 4)
        line.unitPriceInTax = roundDeliveryDecimal(line.baseUnitPriceInTax, 4)
      }
      line.settlementUnitPriceExTax = settled.unitEx
      line.settlementUnitPriceInTax = settled.unitIn
      line.deliveryUnitPriceExTax = line.unitPriceExTax
      line.deliveryUnitPriceInTax = line.unitPriceInTax
      line.deliveryAmountExTax = settled.amountEx
      line.deliveryAmountInTax = settled.amountIn
      return
    }
    // 尚未出库返写：数量手填；未手改价时用基准价估算
    if (!line.priceManuallyEdited) {
      line.unitPriceExTax = roundDeliveryDecimal(line.baseUnitPriceExTax, 4)
      line.unitPriceInTax = roundDeliveryDecimal(line.baseUnitPriceInTax, 4)
    }
  }
  line.shipWeight = roundDeliveryDecimal(line.shipWeight, 4)
  line.unitPriceExTax = roundDeliveryDecimal(line.unitPriceExTax, 4)
  line.unitPriceInTax = roundDeliveryDecimal(line.unitPriceInTax, 4)
  line.deliveryUnitPriceExTax = line.unitPriceExTax
  line.deliveryUnitPriceInTax = line.unitPriceInTax
  line.deliveryAmountExTax = calcDeliveryAmount(line.shipQty, line.unitPriceExTax)
  line.deliveryAmountInTax = calcDeliveryAmount(line.shipQty, line.unitPriceInTax)
}

export function formatDeliveryQty(val) {
  return formatNumber(val, 4, { empty: '-' })
}

export function formatDeliveryPrice(val) {
  return formatNumber(val, 4, { empty: '-' })
}

export function formatDeliveryWeight(val) {
  return formatNumber(val, 4, { empty: '-' })
}

function isBlank(val) {
  return val == null || String(val).trim() === ''
}

function fillBlank(target, key, value) {
  if (!isBlank(target[key]) || isBlank(value)) return
  target[key] = value
}

function findMatchingSalesLine(line, salesOrder) {
  const lines = salesOrder?.lineItems || []
  if (line?.salesLineId) {
    const byId = lines.find((l) => l.id === line.salesLineId)
    if (byId) return byId
  }
  if (line?.productCode) {
    const byCode = lines.find((l) => l.productCode === line.productCode)
    if (byCode) return byCode
  }
  if (line?.productName) {
    return (
      lines.find((l) => l.productName === line.productName) ||
      lines.find(
        (l) =>
          l.productName &&
          (String(l.productName).includes(String(line.productName)) ||
            String(line.productName).includes(String(l.productName))),
      )
    )
  }
  return null
}

/** 详情展示：用销售行 / 产品主数据补齐发货明细缺失字段，不覆盖本次发货数量与金额 */
export function enrichDeliveryLineForDisplay(line, salesOrder, header = {}) {
  if (!line) return line
  const row = { ...line }
  const salesLine = findMatchingSalesLine(row, salesOrder)
  const code = row.productCode || salesLine?.productCode || row.itemCode || ''
  const product =
    (code && productInfoState.products.find((p) => p.code === code)) ||
    productInfoState.products.find((p) => p.name === (row.productName || salesLine?.productName)) ||
    null

  if (salesLine) {
    fillBlank(row, 'salesLineId', salesLine.id)
    fillBlank(row, 'productCode', salesLine.productCode)
    fillBlank(row, 'productName', salesLine.productName)
    fillBlank(row, 'specModel', salesLine.specModel)
    fillBlank(row, 'material', salesLine.material)
    fillBlank(row, 'drawingNo', salesLine.drawingNo)
    fillBlank(row, 'unit', salesLine.unit)
    {
      const prices = resolveDeliveryLineUnitPrices(salesLine, salesOrder)
      fillBlank(row, 'unitPriceExTax', prices.unitPriceExTax)
      fillBlank(row, 'unitPriceInTax', prices.unitPriceInTax)
    }
    fillBlank(row, 'deliveryMode', salesLine.deliveryMode)
    fillBlank(row, 'packagingForm', salesLine.packagingForm)
    fillBlank(row, 'packSpecId', salesLine.packSpecId)
    fillBlank(row, 'packSpecName', salesLine.packSpecName)
    fillBlank(row, 'packSpecText', resolveDeliveryPackSpecText(salesLine))
    fillBlank(row, 'pricingMode', salesLine.pricingMode)
    fillBlank(row, 'priceTierId', salesLine.priceTierId)
    fillBlank(row, 'priceTierName', salesLine.priceTierName)
    fillBlank(row, 'baseContent', salesLine.baseContent)
    fillBlank(row, 'contentStep', salesLine.contentStep)
    fillBlank(row, 'priceStepUp', salesLine.priceStepUp)
    fillBlank(row, 'priceStepDown', salesLine.priceStepDown)
    fillBlank(row, 'declaredContent', salesLine.declaredContent)
    // 含量计价：基准单价始终对齐销售行，避免出库结算均价误写入 base 后「本次发货单价」对不上
    if (isContentPricing(row) || isContentPricing(salesLine)) {
      const salesEx = salesLine.baseUnitPriceExTax ?? salesLine.unitPriceExTax
      const salesIn = salesLine.baseUnitPriceInTax ?? salesLine.unitPriceInTax
      if (salesEx != null && salesEx !== '') row.baseUnitPriceExTax = salesEx
      if (salesIn != null && salesIn !== '') row.baseUnitPriceInTax = salesIn
    } else {
      fillBlank(row, 'baseUnitPriceExTax', salesLine.baseUnitPriceExTax ?? salesLine.unitPriceExTax)
      fillBlank(row, 'baseUnitPriceInTax', salesLine.baseUnitPriceInTax ?? salesLine.unitPriceInTax)
    }
    fillBlank(row, 'inventoryQty', salesLine.inventoryQty)
    fillBlank(row, 'inventoryUnit', salesLine.inventoryUnit)
    fillBlank(row, 'variantSummary', salesLine.variantSummary)
    fillBlank(row, 'orderQty', salesLine.salesQty ?? salesLine.qty)
  }
  row.packSpecText = resolveDeliveryPackSpecText(row)
  if (product) {
    fillBlank(row, 'productCode', product.code)
    fillBlank(row, 'productName', product.name)
    fillBlank(row, 'specModel', product.specModel)
    fillBlank(row, 'material', product.material)
    fillBlank(row, 'drawingNo', product.drawingNo)
    fillBlank(row, 'unit', product.inventoryUnit)
  }
  fillBlank(row, 'shipWarehouse', header.outboundWarehouse)
  if (isBlank(row.shipWeight) || Number(row.shipWeight) === 0) {
    const unitW = Number(row.itemWeightKg) || 0
    const qty = Number(row.shipQty) || 0
    if (unitW > 0 && qty > 0) row.shipWeight = roundDeliveryDecimal(unitW * qty, 4)
  }
  row.variantAttr = resolveDeliveryVariantAttr(row)
  if (salesLine && salesOrder) {
    syncDeliveryLineOccupyMetrics(row, salesOrder, salesLine, {
      excludeIds: header.excludeDeliveryIds,
    })
  }
  refreshDeliveryLineStock(row)
  return row
}

/**
 * 刷新发货行占用/可发/锁定：编辑本单时须 excludeIds 排除本发货单，避免把自己的申请量算成「已占满」误锁灰。
 */
export function syncDeliveryLineOccupyMetrics(row, salesOrder, salesLine, opts = {}) {
  if (!row || !salesOrder) return row
  const line = salesLine || row
  const excludeIds = opts.excludeIds || []
  const orderQty = Number(row.orderQty ?? line.salesQty ?? line.qty ?? line.orderQty) || 0
  const confirmed = calcSalesLineShippedQty(salesOrder, line, { excludeIds })
  const applied = calcSalesLineAppliedShipQty(salesOrder, line, { excludeIds })
  const remain = Math.max(0, orderQty - applied)
  row.orderQty = orderQty
  row.confirmedOutboundQty = confirmed
  row.shippedQty = confirmed
  row.appliedShipQty = applied
  row.occupiedShipQty = applied
  row.remainShipQty = remain
  row.shipLocked = orderQty > 0 && remain <= 1e-9
  row.lineShipStatus = calcLineShipStatus(confirmed, orderQty, applied)
  return row
}

/** InputNumber：展示去尾 0，录入按数字解析 */
export function deliveryDecimalFormatter(value) {
  if (value === undefined || value === null || value === '') return ''
  return formatNumber(value, 4, { empty: '' })
}

export function deliveryDecimalParser(value) {
  const raw = String(value ?? '').replace(/[^\d.-]/g, '')
  if (raw === '' || raw === '-' || raw === '.') return raw
  return raw
}
