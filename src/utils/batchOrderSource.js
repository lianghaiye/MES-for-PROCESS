/**
 * 批次指令「来源」类型：按单据关联字段判定，与「来源计划」文案（计划号/备注）分开。
 *
 * 判定优先级：再提 > 返工 > 开下游（上游指令）> 多开一槽 > 生产计划 > 手工新增
 *
 * 注意：多配方路线段之间也会写 parentOrderId（段间交接），不能一律当成「上游指令」。
 * 「上游指令」仅表示从产出另开下游子令；同路线配方段 / 锚点槽次仍算生产计划。
 */

export const BATCH_ORDER_SOURCE = {
  PLAN: 'plan',
  MANUAL: 'manual',
  UPSTREAM: 'upstream',
  EXTRA: 'extra',
  REWORK: 'rework',
  REEXTRACT: 'reextract',
  LIGHT_TOLL: 'light_toll',
  LIGHT_SELF: 'light_self',
}

export const BATCH_ORDER_SOURCE_LABEL = {
  [BATCH_ORDER_SOURCE.PLAN]: '生产计划',
  [BATCH_ORDER_SOURCE.MANUAL]: '手工新增',
  [BATCH_ORDER_SOURCE.UPSTREAM]: '上游指令',
  [BATCH_ORDER_SOURCE.EXTRA]: '多开一槽',
  [BATCH_ORDER_SOURCE.REWORK]: '返工',
  [BATCH_ORDER_SOURCE.REEXTRACT]: '再提',
  [BATCH_ORDER_SOURCE.LIGHT_TOLL]: '轻量-代工',
  [BATCH_ORDER_SOURCE.LIGHT_SELF]: '轻量-自制',
}

export const BATCH_ORDER_SOURCE_OPTIONS = [
  { value: BATCH_ORDER_SOURCE.PLAN, label: BATCH_ORDER_SOURCE_LABEL[BATCH_ORDER_SOURCE.PLAN] },
  { value: BATCH_ORDER_SOURCE.MANUAL, label: BATCH_ORDER_SOURCE_LABEL[BATCH_ORDER_SOURCE.MANUAL] },
  {
    value: BATCH_ORDER_SOURCE.UPSTREAM,
    label: BATCH_ORDER_SOURCE_LABEL[BATCH_ORDER_SOURCE.UPSTREAM],
  },
  { value: BATCH_ORDER_SOURCE.EXTRA, label: BATCH_ORDER_SOURCE_LABEL[BATCH_ORDER_SOURCE.EXTRA] },
  { value: BATCH_ORDER_SOURCE.REWORK, label: BATCH_ORDER_SOURCE_LABEL[BATCH_ORDER_SOURCE.REWORK] },
  {
    value: BATCH_ORDER_SOURCE.REEXTRACT,
    label: BATCH_ORDER_SOURCE_LABEL[BATCH_ORDER_SOURCE.REEXTRACT],
  },
  {
    value: BATCH_ORDER_SOURCE.LIGHT_TOLL,
    label: BATCH_ORDER_SOURCE_LABEL[BATCH_ORDER_SOURCE.LIGHT_TOLL],
  },
  {
    value: BATCH_ORDER_SOURCE.LIGHT_SELF,
    label: BATCH_ORDER_SOURCE_LABEL[BATCH_ORDER_SOURCE.LIGHT_SELF],
  },
]

export function isLightSourceType(type) {
  return type === BATCH_ORDER_SOURCE.LIGHT_TOLL || type === BATCH_ORDER_SOURCE.LIGHT_SELF
}

/** 是否为产出开下游形成的子令（有源产出/源批痕迹） */
export function isOpenDownstreamOrder(order = {}) {
  if (
    Array.isArray(order.parentOutputIds) &&
    order.parentOutputIds.some((id) => String(id || '').trim())
  ) {
    return true
  }
  if (String(order.parentOutputId || '').trim()) return true
  if (
    Array.isArray(order.branchSourceBatchIds) &&
    order.branchSourceBatchIds.some((id) => String(id || '').trim())
  ) {
    return true
  }
  if (String(order.branchSourceBatchId || '').trim()) return true
  return false
}

/** 是否为同路线下的配方段（含多开一槽），parentOrderId 只表示段间交接 */
function isRouteStageCharge(order = {}) {
  if (order.instructionRole === 'charge') return true
  if (order.extraCharge) return true
  return Boolean(
    String(order.routeInstructionId || '').trim() || String(order.productionRouteId || '').trim(),
  )
}

/** 解析批次指令来源类型 */
export function resolveBatchOrderSourceType(order = {}) {
  if (order.instructionMode === 'light') {
    return order.lightType === 'self'
      ? BATCH_ORDER_SOURCE.LIGHT_SELF
      : BATCH_ORDER_SOURCE.LIGHT_TOLL
  }
  if (String(order.reextractOfBatchId || '').trim()) return BATCH_ORDER_SOURCE.REEXTRACT
  if (String(order.reworkOfBatchId || '').trim()) return BATCH_ORDER_SOURCE.REWORK
  // 开下游：有产出/源批痕迹，或单配方挂 parent 且非路线段
  if (isOpenDownstreamOrder(order)) return BATCH_ORDER_SOURCE.UPSTREAM
  if (order.extraCharge) return BATCH_ORDER_SOURCE.EXTRA
  // 多配方段间 parentOrderId ≠ 上游开令
  if (String(order.parentOrderId || '').trim() && !isRouteStageCharge(order)) {
    return BATCH_ORDER_SOURCE.UPSTREAM
  }
  if (String(order.feedPlanId || '').trim()) return BATCH_ORDER_SOURCE.PLAN
  if (isRouteStageCharge(order) || order.instructionRole === 'route') return BATCH_ORDER_SOURCE.PLAN
  return BATCH_ORDER_SOURCE.MANUAL
}

export function batchOrderSourceLabel(orderOrType) {
  const type =
    typeof orderOrType === 'string' ? orderOrType : resolveBatchOrderSourceType(orderOrType || {})
  return BATCH_ORDER_SOURCE_LABEL[type] || BATCH_ORDER_SOURCE_LABEL[BATCH_ORDER_SOURCE.MANUAL]
}
