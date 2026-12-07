export const businessTypeOptions = [
  '自产销售',
  '外购销售',
  '维修服务',
  '外协销售',
  '质检服务',
  '定制销售',
]
export { urgencyOptions, getUrgencyOptions } from '@/constants/urgency'
export const contractTypeOptions = ['标准合同', '框架合同', '临时合同']
export const settlementCurrencyOptions = ['人民币', '美元', '欧元']
export const orderTypeOptions = ['国内订单', '海外订单']
export const deliveryMethodOptions = ['送货', '物流', '自提', '快递']
/** @deprecated 请使用行级 deliveryMode（整件 / 散件） */
export const fulfillmentMethodOptions = ['整机成品发货', '软件零部件发货']
export const deliveryModeOptions = ['整件', '散件']
export const orderSourceOptions = ['内部新增', '客户门户', 'API导入']
export const deliveryStatusOptions = ['未发货', '部分发货', '已发货', '已签收']
export const overdueStatusOptions = ['未逾期', '已逾期']
export const progressStatusOptions = [
  '待提交',
  '待审核',
  '已拒绝',
  '进行中',
  '已完成',
  '已作废',
  '变更中',
  '变更已拒绝',
]
export const salesChannelOptions = ['直销', '经销', '电商']
export const inventoryStatusOptions = ['充足', '缺货', '部分缺货']
export const settlementTypeOptions = ['月结', '预付', '货到付款']
export const paymentRatioOptions = ['30%', '50%', '100%']
export const outboundWarehouseOptions = ['成品仓', '半成品仓', '备件仓']
export const shipmentMethodOptions = ['送货', '物流', '自提', '快递']

export const customerOptions = [
  { label: '测试人员', value: '测试人员', contacts: [{ name: 'TEST', phone: '16522033362' }] },
  { label: '人纷纷', value: '人纷纷', contacts: [{ name: '张三', phone: '13800138000' }] },
  { label: '华东机械制造有限公司', value: '华东机械制造有限公司', contacts: [] },
]

export const salespersonOptions = ['admin1', '张三', '李四', '王五']
