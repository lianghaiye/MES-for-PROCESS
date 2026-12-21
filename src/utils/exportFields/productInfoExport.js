import { formatBusinessTypeLabels } from '@/utils/businessTypeLabel'
import { formatStorageConditions } from '@/mock/productInfoOptions'
import { getBomInfoLabelForItem } from '@/store/productBomStore'
import { resolveBomItemTypeForKind } from '@/utils/masterItemKind'
import { formatPurchaseSuppliersSummary } from '@/utils/purchaseSuppliers'
import { cell, numCell } from './exportFieldHelpers'

function formatDate(val) {
  if (!val) return ''
  return String(val).slice(0, 10)
}

function formatStatus(row) {
  if (row?.status === '已归档' || row?.status === 'archived') return '已归档'
  if (row?.itemKind === '物料' && !row?.canSell) return ''
  return row?.status || '启用'
}

function formatBomInfo(row) {
  const itemType = resolveBomItemTypeForKind(row.itemKind)
  return getBomInfoLabelForItem(itemType, row.id) || ''
}

/** 与产品信息列表列对齐；不含离散遗留的材质、图号、变体属性、重量等 */
export const productInfoExportFields = [
  { key: 'code', title: '产品编号', getValue: (row) => cell(row, 'code') },
  { key: 'name', title: '产品名称', getValue: (row) => cell(row, 'name') },
  { key: 'itemKindLabel', title: '物品类型', getValue: (row) => cell(row, 'itemKindLabel') },
  { key: 'specModel', title: '规格型号', getValue: (row) => cell(row, 'specModel') },
  {
    key: 'storageCondition',
    title: '储存条件',
    getValue: (row) => formatStorageConditions(row.storageCondition) || '',
  },
  { key: 'materialType', title: '类型', getValue: (row) => cell(row, 'materialType') },
  { key: 'categoryName', title: '类别', getValue: (row) => cell(row, 'categoryName') },
  { key: 'standardSpec', title: '标准规范', getValue: (row) => cell(row, 'standardSpec') },
  { key: 'supplyForm', title: '供应型态', getValue: (row) => cell(row, 'supplyForm') },
  { key: 'techParams', title: '技术参数', getValue: (row) => cell(row, 'techParams') },
  { key: 'density', title: '密度', getValue: (row) => numCell(row.density) },
  { key: 'shelfLifeDays', title: '保质期(天)', getValue: (row) => numCell(row.shelfLifeDays, 0) },
  { key: 'inventoryUnit', title: '库存单位', getValue: (row) => cell(row, 'inventoryUnit') },
  { key: 'unitPrice', title: '标准单价(不含税)', getValue: (row) => numCell(row.unitPrice) },
  { key: 'bomInfo', title: 'BOM信息', getValue: formatBomInfo },
  {
    key: 'defaultWorkCenter',
    title: '默认工作中心',
    getValue: (row) => row.production?.defaultWorkCenter || '',
  },
  {
    key: 'defaultSupplier',
    title: '默认采购供应商',
    getValue: (row) =>
      formatPurchaseSuppliersSummary(row.production?.purchaseSuppliers) ||
      row.production?.defaultSupplier ||
      '',
  },
  {
    key: 'businessType',
    title: '业务类型',
    getValue: (row) => formatBusinessTypeLabels(row) || '',
  },
  { key: 'productAttribute', title: '产品属性', getValue: (row) => cell(row, 'productAttribute') },
  { key: 'createdAt', title: '创建日期', getValue: (row) => formatDate(row.createdAt) },
  { key: 'updatedAt', title: '更新日期', getValue: (row) => formatDate(row.updatedAt) },
  { key: 'creator', title: '创建人', getValue: (row) => cell(row, 'creator') },
  { key: 'status', title: '状态', getValue: formatStatus },
]
