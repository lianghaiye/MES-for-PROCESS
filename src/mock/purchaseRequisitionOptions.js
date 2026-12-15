export { urgencyOptions, getUrgencyOptions } from '@/constants/urgency'

export const docStatusOptions = [
  '草稿',
  '待审核',
  '已驳回',
  '待处理',
  '处理中',
  '处理完成',
  '已作废',
]

export const overdueStatusOptions = ['未逾期', '已逾期']

export const sourceOptions = ['新增', '销售订单', '库存补货', '手工补货']

export const operatorOptions = ['管理员', '张三', '李四']

export const supplierOptions = [
  { label: '采购供应商A', value: '采购供应商A' },
  { label: '采购供应商B', value: '采购供应商B' },
  { label: 'SKF代理商', value: 'SKF代理商' },
  { label: '标准件供应商', value: '标准件供应商' },
]

export const settlementTypeOptions = ['预付款+货到付', '货到付款', '月结', '预付全款']

export const receivingModeOptions = ['正常收货', '免检收货', '抽检收货']

export const warehouseOptions = [
  { label: '原材料仓', value: '原材料仓' },
  { label: '半成品仓', value: '半成品仓' },
  { label: '成品仓', value: '成品仓' },
  { label: '辅料仓', value: '辅料仓' },
]

export const designatedSupplierOptions = [
  { label: '是', value: true },
  { label: '否', value: false },
]
