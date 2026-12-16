import { cell } from './exportFieldHelpers'
import {
  formatPurchaseDetailDate,
  formatPurchaseDetailMoney,
  formatPurchaseDetailQty,
} from '@/utils/purchaseDetailLines'
import { formatDateTimeMinute } from '@/utils/dateTimeDisplay'

function money(val) {
  const text = formatPurchaseDetailMoney(val)
  return text === '—' ? '' : text
}

function qtyText(row, key) {
  const text = String(row?.[key] || '').trim()
  return text === '—' ? '' : text
}

export const purchaseDetailExportFields = [
  { key: 'orderNo', title: '采购单号', getValue: (row) => cell(row, 'orderNo') },
  { key: 'supplier', title: '供应商', getValue: (row) => cell(row, 'supplier') },
  { key: 'inboundStatus', title: '入库状态', getValue: (row) => cell(row, 'inboundStatus') },
  { key: 'inboundProgress', title: '入库进度', getValue: (row) => cell(row, 'inboundProgress') },
  { key: 'qcStatus', title: '质检状态', getValue: (row) => cell(row, 'qcStatus') },
  { key: 'qcResult', title: '质检结果', getValue: (row) => cell(row, 'qcResult') },
  { key: 'productName', title: '产品名称', getValue: (row) => cell(row, 'productName') },
  { key: 'productCode', title: '产品编码', getValue: (row) => cell(row, 'productCode') },
  { key: 'specModel', title: '规格', getValue: (row) => cell(row, 'specModel') },
  { key: 'purchaseQtyText', title: '采购数量', getValue: (row) => qtyText(row, 'purchaseQtyText') },
  { key: 'returnQtyText', title: '退货数量', getValue: (row) => qtyText(row, 'returnQtyText') },
  { key: 'settleQtyText', title: '结算数量', getValue: (row) => qtyText(row, 'settleQtyText') },
  {
    key: 'accountedQtyText',
    title: '入账数量',
    getValue: (row) => qtyText(row, 'accountedQtyText'),
  },
  {
    key: 'unitPriceExTax',
    title: '采购单价（不含税）',
    getValue: (row) => money(row.unitPriceExTax),
  },
  {
    key: 'taxRate',
    title: '税率',
    getValue: (row) =>
      row.taxRate != null && row.taxRate !== '' ? `${formatPurchaseDetailQty(row.taxRate)}%` : '',
  },
  {
    key: 'unitPriceInTax',
    title: '采购单价（含税）',
    getValue: (row) => money(row.unitPriceInTax),
  },
  {
    key: 'totalPriceExTax',
    title: '总价（不含税）',
    getValue: (row) => money(row.totalPriceExTax),
  },
  {
    key: 'totalPriceInTax',
    title: '总价（含税）',
    getValue: (row) => money(row.totalPriceInTax),
  },
  {
    key: 'receivingWarehouse',
    title: '收货仓库',
    getValue: (row) => cell(row, 'receivingWarehouse'),
  },
  {
    key: 'inboundQcRequirement',
    title: '入库质检要求',
    getValue: (row) => cell(row, 'inboundQcRequirement'),
  },
  {
    key: 'deliveryDate',
    title: '交货日期',
    getValue: (row) => {
      const text = formatPurchaseDetailDate(row.deliveryDate)
      return text === '—' ? '' : text
    },
  },
  { key: 'inboundDate', title: '入库日期', getValue: (row) => cell(row, 'inboundDate') },
  {
    key: 'qcFinishedAt',
    title: '质检完成时间',
    getValue: (row) => {
      const text = formatDateTimeMinute(row.qcFinishedAt)
      return text === '—' ? '' : text
    },
  },
  { key: 'source', title: '来源', getValue: (row) => cell(row, 'source') },
  { key: 'sourceDocNo', title: '来源单号', getValue: (row) => cell(row, 'sourceDocNo') },
  { key: 'purchaser', title: '采购员', getValue: (row) => cell(row, 'purchaser') },
  { key: 'creator', title: '创建人', getValue: (row) => cell(row, 'creator') },
  {
    key: 'createdAt',
    title: '创建时间',
    getValue: (row) => {
      const text = formatDateTimeMinute(row.createdAt)
      return text === '—' ? '' : text
    },
  },
  { key: 'approverName', title: '审核人', getValue: (row) => cell(row, 'approverName') },
  {
    key: 'approvedAt',
    title: '审核时间',
    getValue: (row) => (row.approvedAt === '—' ? '' : cell(row, 'approvedAt')),
  },
]
