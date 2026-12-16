import { formatOutboundQtyInt, formatShipWeight, formatAmountExTax } from '@/utils/deliveryOrder'
import { listLinkedSalesOutbounds } from '@/utils/deliveryOutbound'
import { cell } from './exportFieldHelpers'

function outboundOrderNoOf(row) {
  if (row?.outboundOrderNo) return cell(row, 'outboundOrderNo')
  if (Array.isArray(row?.outboundOrderNos) && row.outboundOrderNos.length) {
    return row.outboundOrderNos.join('、')
  }
  return listLinkedSalesOutbounds(row)
    .map((o) => o.docNo || o.outboundNo || '')
    .filter(Boolean)
    .join('、')
}

export const deliveryExportFields = [
  { key: 'deliveryStatus', title: '发货状态', getValue: (row) => cell(row, 'deliveryStatus') },
  { key: 'deliveryCode', title: '发货单号', getValue: (row) => cell(row, 'deliveryCode') },
  { key: 'sourceOrderNo', title: '源单号', getValue: (row) => cell(row, 'sourceOrderNo') },
  { key: 'outboundOrderNo', title: '出库单号', getValue: (row) => outboundOrderNoOf(row) },
  { key: 'customerName', title: '客户', getValue: (row) => cell(row, 'customerName') },
  {
    key: 'applyShipQty',
    title: '申请发货数量',
    getValue: (row) => formatOutboundQtyInt(row.applyShipQty),
  },
  {
    key: 'actualOutboundQty',
    title: '实际出库数量',
    getValue: (row) => formatOutboundQtyInt(row.actualOutboundQty),
  },
  {
    key: 'shipWeight',
    title: '发货重量',
    getValue: (row) => formatShipWeight(row.shipWeight),
  },
  {
    key: 'totalAmountInTax',
    title: '发货总额（含税）',
    getValue: (row) => formatAmountExTax(row.totalAmountInTax),
  },
  {
    key: 'totalAmountExTax',
    title: '发货总额（不含税）',
    getValue: (row) => formatAmountExTax(row.totalAmountExTax),
  },
  { key: 'shipmentMethod', title: '交货方式', getValue: (row) => cell(row, 'shipmentMethod') },
  { key: 'logisticsNo', title: '物流单号', getValue: (row) => cell(row, 'logisticsNo') },
  {
    key: 'freightAmount',
    title: '运费',
    getValue: (row) => formatAmountExTax(row.freightAmount),
  },
  { key: 'contactPerson', title: '客户联系人', getValue: (row) => cell(row, 'contactPerson') },
  { key: 'contactPhone', title: '联系方式', getValue: (row) => cell(row, 'contactPhone') },
  { key: 'deliveryAddress', title: '交货地址', getValue: (row) => cell(row, 'deliveryAddress') },
  { key: 'driverName', title: '司机姓名', getValue: (row) => cell(row, 'driverName') },
  { key: 'driverPhone', title: '司机联系方式', getValue: (row) => cell(row, 'driverPhone') },
  { key: 'plateNo', title: '车牌号', getValue: (row) => cell(row, 'plateNo') },
  { key: 'creator', title: '创建人', getValue: (row) => cell(row, 'creator') },
  { key: 'createdAt', title: '创建时间', getValue: (row) => cell(row, 'createdAt') },
  { key: 'operator', title: '操作人', getValue: (row) => cell(row, 'operator') },
  { key: 'operatedAt', title: '操作时间', getValue: (row) => cell(row, 'operatedAt') },
]
