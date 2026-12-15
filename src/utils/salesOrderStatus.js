/** 销售订单状态（与采购订单对齐） */
export const SALES_ORDER_STATUS = {
  DRAFT: '待提交',
  PENDING: '待审核',
  REJECTED: '已拒绝',
  IN_PROGRESS: '进行中',
  COMPLETED: '已完成',
  VOIDED: '已作废',
}

/** 列表/详情展示用：订单变更叠加在单据状态上 */
export const SALES_ORDER_CHANGE_DISPLAY_STATUS = {
  CHANGE_DRAFT: '变更草稿',
  CHANGING: '变更中',
  CHANGE_REJECTED: '变更已拒绝',
}

export const SALES_ORDER_STATUS_OPTIONS = [
  SALES_ORDER_STATUS.DRAFT,
  SALES_ORDER_STATUS.PENDING,
  SALES_ORDER_STATUS.REJECTED,
  SALES_ORDER_STATUS.IN_PROGRESS,
  SALES_ORDER_STATUS.COMPLETED,
  SALES_ORDER_STATUS.VOIDED,
]

/** 列表筛选：含变更叠加态 */
export const SALES_ORDER_DISPLAY_STATUS_OPTIONS = [
  ...SALES_ORDER_STATUS_OPTIONS,
  SALES_ORDER_CHANGE_DISPLAY_STATUS.CHANGE_DRAFT,
  SALES_ORDER_CHANGE_DISPLAY_STATUS.CHANGING,
  SALES_ORDER_CHANGE_DISPLAY_STATUS.CHANGE_REJECTED,
]

const LEGACY_STATUS_MAP = {
  未审: SALES_ORDER_STATUS.PENDING,
  已审: SALES_ORDER_STATUS.IN_PROGRESS,
  已终止: SALES_ORDER_STATUS.VOIDED,
}

/** 旧状态 → 新状态 */
export function normalizeSalesOrderProgressStatus(status) {
  if (!status) return SALES_ORDER_STATUS.DRAFT
  return LEGACY_STATUS_MAP[status] || status
}

export function salesOrderStatusColor(status) {
  const map = {
    待提交: 'default',
    待审核: 'warning',
    已拒绝: 'error',
    进行中: 'processing',
    已完成: 'success',
    已作废: 'default',
    变更草稿: 'default',
    变更中: 'warning',
    变更已拒绝: 'error',
  }
  if (status === SALES_ORDER_CHANGE_DISPLAY_STATUS.CHANGE_DRAFT) return map['变更草稿']
  if (status === SALES_ORDER_CHANGE_DISPLAY_STATUS.CHANGING) return map['变更中']
  if (status === SALES_ORDER_CHANGE_DISPLAY_STATUS.CHANGE_REJECTED) return map['变更已拒绝']
  return map[normalizeSalesOrderProgressStatus(status)] || 'default'
}

/** 发货状态：冷色系（蓝/青/绿），与出库状态暖色区分；空态也用浅色，避免看起来像无颜色 */
export function salesDeliveryStatusColor(status) {
  const map = {
    未发货: 'geekblue',
    部分发货: 'blue',
    已发货: 'green',
    已签收: 'cyan',
  }
  return map[status] || 'geekblue'
}

/** 已审核通过（进行中/已完成；兼容旧「已审」） */
export function isSalesOrderApproved(orderOrStatus) {
  const status = normalizeSalesOrderProgressStatus(
    typeof orderOrStatus === 'string' ? orderOrStatus : orderOrStatus?.progressStatus,
  )
  return (
    status === SALES_ORDER_STATUS.IN_PROGRESS ||
    status === SALES_ORDER_STATUS.COMPLETED ||
    status === '已审'
  )
}
