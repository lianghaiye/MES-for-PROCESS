/** 采购申请明细列定义（新增/编辑表单，不含采购状态） */

const purchaseRequisitionLineBodyColumns = [
  { title: '产品编码', dataIndex: 'productCode', key: 'productCode', width: 120, ellipsis: true },
  { title: '规格型号', dataIndex: 'specModel', key: 'specModel', width: 110, ellipsis: true },
  {
    title: '变体属性',
    dataIndex: 'variantSummary',
    key: 'variantAttr',
    width: 140,
    ellipsis: true,
  },
  { title: '库存需求', dataIndex: 'demandQty', key: 'demandQty', width: 130, align: 'right' },
  { title: '换算说明', dataIndex: 'convertHint', key: 'convertHint', width: 130, ellipsis: true },
  { title: '库存数', dataIndex: 'stockQty', key: 'stockQty', width: 90, align: 'right' },
  { title: '计划采购数', key: 'planPurchaseQty', width: 140 },
  { title: '预计结算数量', key: 'settleQty', width: 150 },
  { title: '指定供应商', key: 'designatedSupplier', width: 100, align: 'center' },
  { title: '供应商', key: 'supplierName', width: 160 },
  { title: '收货位置', key: 'receivingLocationType', width: 90 },
  { title: '收货仓库', key: 'receivingWarehouse', width: 130 },
  { title: '销售单号', dataIndex: 'salesOrderNo', key: 'salesOrderNo', width: 140, ellipsis: true },
  { title: '备注', key: 'remark', width: 140, ellipsis: true },
]

const indexColumn = { title: '序号', key: 'index', width: 56, align: 'center', fixed: 'left' }
const productNameColumn = {
  title: '产品名称',
  dataIndex: 'productName',
  key: 'productName',
  width: 140,
  ellipsis: true,
  fixed: 'left',
}

export const purchaseRequisitionFormLineColumns = [
  indexColumn,
  productNameColumn,
  ...purchaseRequisitionLineBodyColumns,
  { title: '操作', key: 'actions', width: 80 },
]

/** 采购申请详情页明细列：含采购状态，不含操作列 */
export const purchaseRequisitionDetailLineColumns = [
  indexColumn,
  productNameColumn,
  { title: '采购状态', dataIndex: 'poGenStatus', key: 'poGenStatus', width: 110 },
  ...purchaseRequisitionLineBodyColumns,
]
