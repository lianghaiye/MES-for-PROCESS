import { formatOutboundQtyInt, formatShipWeight, formatAmountExTax } from '@/utils/deliveryOrder'
import { cell } from './exportFieldHelpers'
import {
  formatPriceTierOrContentCell,
  PRICE_TIER_CONTENT_COLUMN_TITLE,
  SALES_PRICING_MODE_OPTIONS,
} from '@/utils/salesContentPricing'

function pricingModeLabel(row) {
  const mode = row?.pricingMode
  return SALES_PRICING_MODE_OPTIONS.find((o) => o.value === mode)?.label || '按档次一口价'
}

export const deliveryLineExportFields = [
  { key: 'deliveryStatus', title: '发货状态', getValue: (row) => cell(row, 'deliveryStatus') },
  { key: 'deliveryCode', title: '发货单号', getValue: (row) => cell(row, 'deliveryCode') },
  { key: 'sourceOrderNo', title: '源单号', getValue: (row) => cell(row, 'sourceOrderNo') },
  { key: 'outboundOrderNo', title: '出库单号', getValue: (row) => cell(row, 'outboundOrderNo') },
  { key: 'customerName', title: '客户', getValue: (row) => cell(row, 'customerName') },
  {
    key: 'lineShipStatus',
    title: '行发货状态',
    getValue: (row) => cell(row, 'lineShipStatus') || '未发货',
  },
  {
    key: 'lineOutboundStatus',
    title: '行出库状态',
    getValue: (row) => cell(row, 'lineOutboundStatus') || '未出库',
  },
  { key: 'productName', title: '产品名称', getValue: (row) => cell(row, 'productName') },
  { key: 'productCode', title: '产品编码', getValue: (row) => cell(row, 'productCode') },
  { key: 'specModel', title: '规格', getValue: (row) => cell(row, 'specModel') },
  { key: 'variantAttr', title: '变体属性', getValue: (row) => cell(row, 'variantAttr') },
  { key: 'pricingMode', title: '计价方式', getValue: (row) => pricingModeLabel(row) },
  {
    key: 'priceTierName',
    title: PRICE_TIER_CONTENT_COLUMN_TITLE,
    getValue: (row) => formatPriceTierOrContentCell(row),
  },
  {
    key: 'packSpecText',
    title: '包装规格',
    getValue: (row) => cell(row, 'packSpecText') || cell(row, 'packSpecName') || '散装',
  },
  {
    key: 'orderQty',
    title: '订单数量',
    getValue: (row) => formatOutboundQtyInt(row.orderQty),
  },
  {
    key: 'shipQty',
    title: '本次发货数量',
    getValue: (row) => formatOutboundQtyInt(row.shipQty),
  },
  {
    key: 'unitPriceExTax',
    title: '本次发货单价（不含税）',
    getValue: (row) => formatAmountExTax(row.unitPriceExTax),
  },
  {
    key: 'unitPriceInTax',
    title: '本次发货单价（含税）',
    getValue: (row) => formatAmountExTax(row.unitPriceInTax),
  },
  { key: 'shipWarehouse', title: '出库仓库', getValue: (row) => cell(row, 'shipWarehouse') },
  {
    key: 'deliveryAmountExTax',
    title: '发货总额（不含税）',
    getValue: (row) => formatAmountExTax(row.deliveryAmountExTax),
  },
  {
    key: 'deliveryAmountInTax',
    title: '发货总额（含税）',
    getValue: (row) => formatAmountExTax(row.deliveryAmountInTax),
  },
  {
    key: 'shipWeight',
    title: '发货重量',
    getValue: (row) => formatShipWeight(row.shipWeight),
  },
  { key: 'lineShipStatus', title: '行发货状态', getValue: (row) => cell(row, 'lineShipStatus') },
  { key: 'lineRemark', title: '备注', getValue: (row) => cell(row, 'lineRemark') },
]
