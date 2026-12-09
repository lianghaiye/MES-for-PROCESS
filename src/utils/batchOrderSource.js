/**
 * 批次指令「来源」类型：按单据关联字段判定，与「来源计划」文案（计划号/备注）分开。
 *
 * 判定优先级：上游指令 > 再提 > 返工 > 生产计划 > 手工新增
 */

export const BATCH_ORDER_SOURCE = {
  PLAN: 'plan',
  MANUAL: 'manual',
  UPSTREAM: 'upstream',
  REWORK: 'rework',
  REEXTRACT: 'reextract',
}

export const BATCH_ORDER_SOURCE_LABEL = {
  [BATCH_ORDER_SOURCE.PLAN]: '生产计划',
  [BATCH_ORDER_SOURCE.MANUAL]: '手工新增',
  [BATCH_ORDER_SOURCE.UPSTREAM]: '上游指令',
  [BATCH_ORDER_SOURCE.REWORK]: '返工',
  [BATCH_ORDER_SOURCE.REEXTRACT]: '再提',
}

export const BATCH_ORDER_SOURCE_OPTIONS = [
  { value: BATCH_ORDER_SOURCE.PLAN, label: BATCH_ORDER_SOURCE_LABEL[BATCH_ORDER_SOURCE.PLAN] },
  { value: BATCH_ORDER_SOURCE.MANUAL, label: BATCH_ORDER_SOURCE_LABEL[BATCH_ORDER_SOURCE.MANUAL] },
  {
    value: BATCH_ORDER_SOURCE.UPSTREAM,
    label: BATCH_ORDER_SOURCE_LABEL[BATCH_ORDER_SOURCE.UPSTREAM],
  },
  { value: BATCH_ORDER_SOURCE.REWORK, label: BATCH_ORDER_SOURCE_LABEL[BATCH_ORDER_SOURCE.REWORK] },
  {
    value: BATCH_ORDER_SOURCE.REEXTRACT,
    label: BATCH_ORDER_SOURCE_LABEL[BATCH_ORDER_SOURCE.REEXTRACT],
  },
]

/** 解析批次指令来源类型 */
export function resolveBatchOrderSourceType(order = {}) {
  if (String(order.parentOrderId || '').trim()) return BATCH_ORDER_SOURCE.UPSTREAM
  if (String(order.reextractOfBatchId || '').trim()) return BATCH_ORDER_SOURCE.REEXTRACT
  if (String(order.reworkOfBatchId || '').trim()) return BATCH_ORDER_SOURCE.REWORK
  if (String(order.feedPlanId || '').trim()) return BATCH_ORDER_SOURCE.PLAN
  return BATCH_ORDER_SOURCE.MANUAL
}

export function batchOrderSourceLabel(orderOrType) {
  const type =
    typeof orderOrType === 'string' ? orderOrType : resolveBatchOrderSourceType(orderOrType || {})
  return BATCH_ORDER_SOURCE_LABEL[type] || BATCH_ORDER_SOURCE_LABEL[BATCH_ORDER_SOURCE.MANUAL]
}
