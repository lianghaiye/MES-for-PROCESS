import { PURCHASE_REQ_TYPES } from '@/constants/purchaseRequisition'

export const poStatusOptions = [
  '待提交',
  '待审核',
  '已拒绝',
  '进行中',
  '已完成',
  '已终结',
  '已作废',
  '变更中',
  '变更草稿',
  '变更已拒绝',
]

export const poSourceOptions = ['新增', '采购申请']

/** 采购订单来源只有手工新增和采购申请。外购销售先生成采购申请，销售单号另记。 */
export function normalizePurchaseOrderSource(value) {
  const text = String(value || '').trim()
  if (text === '外购销售') return '采购申请'
  if (text === '新增' || text === '采购申请') return text
  return text || '新增'
}

export const inboundStatusOptions = ['待入库', '部分入库', '已入库']

/** 采购订单整单入账状态（对账口径） */
export const accountStatusOptions = ['未入账', '入账待确认', '部分入账', '已入账']

/** 采购订单明细入账状态（对账口径） */
export const lineAccountStatusOptions = ['未入账', '入账待确认', '已入账']

export const overdueStatusOptions = ['未逾期', '已逾期']

/** 采购类型：与采购申请同一套（生产采购 / 日常采购 / 备件采购） */
export const applyTypeOptions = [...PURCHASE_REQ_TYPES]

/** 旧采购单类型收口到采购申请字典。紧急采购归入日常采购，紧急程度另记在紧急度。 */
export function normalizePurchaseOrderType(value) {
  const text = String(value || '').trim()
  if (PURCHASE_REQ_TYPES.includes(text)) return text
  if (text === '销售转采') return '生产采购'
  return text === '紧急采购' ? '日常采购' : '生产采购'
}

export const settlementTypeOptions = ['先款后货', '预付款+货到付', '货到付款', '月结']

export const settlementCycleOptions = ['月结', '周结', '半月结', '季结', '现结']

export const settlementMethodOptions = ['现金结算', '银行转账', '承兑汇票']

export const deliveryMethodOptions = ['定时交货', '随到随交', '分批交货']

export const approvalResultOptions = ['审核通过', '已拒绝', '待审核']

export const purchaserOptions = ['admin1', '张三', '李四']

export const supplierOptions = [
  { label: '多功能供应商01', value: '多功能供应商01' },
  { label: '多功能供应商02', value: '多功能供应商02' },
  { label: '采购供应商A', value: '采购供应商A' },
  { label: '采购供应商B', value: '采购供应商B' },
  { label: 'SKF代理商', value: 'SKF代理商' },
  { label: '标准件供应商', value: '标准件供应商' },
]

export const contactOptions = [
  { label: '张经理', value: '张经理', phone: '13800138001' },
  { label: '李主管', value: '李主管', phone: '13800138002' },
]

export const receivingModeOptions = ['正常收货', '免检收货', '抽检收货']

export const warehouseOptions = [
  { label: '原材料仓', value: '原材料仓' },
  { label: '半成品仓', value: '半成品仓' },
  { label: '成品仓', value: '成品仓' },
  { label: '报废仓', value: '报废仓' },
  { label: '辅料仓', value: '辅料仓' },
]
