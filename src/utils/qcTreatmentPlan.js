/**
 * 质检数量处置（多数量桶）
 *
 * - 来料：合格/让步 + 退换（合并桶）
 * - 外协回货：合格/让步 + 返工/报废
 * - 生产过程检 / 成品检·产出：不展示数量处置，结论看整单；去向在批令办理
 * treatmentPlan 由数量自动汇总，无需手选单一方案。
 *
 * 注意：过程中补加/复检留在原批令；「返工」仅指已入库后再加工。
 */

export const QC_BIZ_INCOMING = '来料质检'
export const QC_BIZ_OUTSOURCING = '外协回货检'
export const QC_BIZ_PROCESS = '生产过程检'
export const QC_BIZ_FINISHED = '成品检'

export const TREATMENT_REWORK = '返工'
export const TREATMENT_SCRAP = '报废'
export const TREATMENT_REMAKE = '换料重做'
export const TREATMENT_SCRAP_CLAIM = '料废索赔'
export const TREATMENT_CONCESSION = '让步接收'
export const TREATMENT_RETURN = '退货'
export const TREATMENT_EXCHANGE = '换货'

export function isOutsourcingQcScope(bizScope) {
  return bizScope === QC_BIZ_OUTSOURCING
}

export function isIncomingQcScope(bizScope) {
  return bizScope === QC_BIZ_INCOMING
}

export function isProductionDispositionScope(bizScope) {
  return bizScope === QC_BIZ_PROCESS || bizScope === QC_BIZ_FINISHED
}

/** 来料 / 外协 / 过程检 / 成品检：数量拆分处置（无单选方案） */
export function isMultiBucketDisposition(bizScope) {
  return (
    isIncomingQcScope(bizScope) ||
    isOutsourcingQcScope(bizScope) ||
    isProductionDispositionScope(bizScope)
  )
}

/** 录入/详情/打印展示数量处置。过程/产出化验只看整单结论，数量去向在批令办理。 */
export function showsQcQtyDisposition(bizScope) {
  return isIncomingQcScope(bizScope) || isOutsourcingQcScope(bizScope)
}

/** @deprecated 选项仅作兼容；多桶模式下录入不再展示 */
export function getQcTreatmentPlanOptions(bizScope) {
  if (isOutsourcingQcScope(bizScope) || isProductionDispositionScope(bizScope)) {
    return [
      { label: TREATMENT_REWORK, value: TREATMENT_REWORK },
      { label: TREATMENT_SCRAP, value: TREATMENT_SCRAP },
      { label: TREATMENT_REMAKE, value: TREATMENT_REMAKE },
      { label: TREATMENT_SCRAP_CLAIM, value: TREATMENT_SCRAP_CLAIM },
      { label: TREATMENT_CONCESSION, value: TREATMENT_CONCESSION },
    ]
  }
  return [
    { label: TREATMENT_RETURN, value: TREATMENT_RETURN },
    { label: TREATMENT_EXCHANGE, value: TREATMENT_EXCHANGE },
    { label: TREATMENT_CONCESSION, value: TREATMENT_CONCESSION },
  ]
}

/** 不合格时数量默认落入次要桶（来料退货 / 外协·过程·成品返工） */
export function getDefaultFailTreatmentPlan(bizScope) {
  if (isOutsourcingQcScope(bizScope) || isProductionDispositionScope(bizScope)) {
    return TREATMENT_REWORK
  }
  return TREATMENT_RETURN
}

export function isConcessionTreatmentPlan(plan) {
  const p = String(plan || '').trim()
  return p === TREATMENT_CONCESSION || p.includes('让步')
}

/**
 * @deprecated 多桶模式下剩余数量不再按方案联动；保留供旧逻辑/测试
 */
export function remainGoesToScrapField(bizScope, plan) {
  const p = String(plan || '').trim()
  if (isOutsourcingQcScope(bizScope) || isProductionDispositionScope(bizScope)) {
    return p === TREATMENT_SCRAP || p === TREATMENT_SCRAP_CLAIM
  }
  return p === TREATMENT_EXCHANGE
}

export function getDispositionFieldLabels(bizScope) {
  if (bizScope === QC_BIZ_PROCESS) {
    return {
      accept: '放行数',
      concession: '偏差放行数',
      secondary: '待复检数',
      tertiary: '废弃数',
      tip: '放行数 + 偏差放行数 + 待复检数 + 废弃数 ≤ 排产数量。取样量只记录样品；待复检不放行本步，在原批令补加/重检，不开返工单',
      columnReturnExchange: '待复检/废弃',
      treatmentTip: '按整批数量拆分处置；上限为排产数量；取样量不参与拆分',
      passOptionalTip: '化验结论为放行时可不填，默认整批放行；也可按需拆分',
      qtyCapLabel: '排产',
      mode: 'multi_bucket',
      failHint: '整单未放行时，仍可将部分数量记为偏差放行，其余待复检或废弃。',
      mixedHint:
        '当前为混合处置（部分放行、部分待复检/废弃）。整单结论由检验项规则判定；数量按排产拆分，二者含义不同。',
    }
  }
  if (bizScope === QC_BIZ_FINISHED) {
    return {
      accept: '可入库存数',
      concession: '偏差可入数',
      secondary: '转再提数',
      tertiary: '废弃数',
      tip: '可入库存数 + 偏差可入数 + 转再提数 + 废弃数 ≤ 排产数量。取样量只记录样品；再提走批令/待处置产出，已入库后再加工才叫返工',
      columnReturnExchange: '再提/废弃',
      treatmentTip: '按整批数量拆分处置；上限为排产数量；取样量不参与拆分',
      passOptionalTip: '化验结论为放行时可不填，默认整批可入库存；也可按需拆分',
      qtyCapLabel: '排产',
      mode: 'multi_bucket',
      failHint: '整单未放行时，仍可将部分数量记为偏差可入，其余转再提或废弃。',
      mixedHint:
        '当前为混合处置（部分可入、部分再提/废弃）。整单结论由检验项规则判定；数量按排产拆分，二者含义不同。',
    }
  }
  if (isOutsourcingQcScope(bizScope)) {
    return {
      accept: '合格入库',
      concession: '让步入库',
      secondary: '返工',
      tertiary: '报废',
      tip: '合格入库 + 让步入库 + 返工 + 报废 ≤ 收货数量（抽检时按整批收货拆分，非质检数量；料废计入报废）',
      columnReturnExchange: '返工/报废',
      treatmentTip: '按数量拆分处置；上限为收货数量；处理方案由数量自动汇总，无需单选',
      passOptionalTip: '合格可不填，默认全量合格入库；也可按需拆分',
      qtyCapLabel: '收货',
      mode: 'multi_bucket',
      failHint: '检验项未全达标故整单为不合格，仍可将部分数量记为让步入库，其余返工或报废。',
      mixedHint:
        '当前为混合处置（部分可入库、部分返工/报废）。整单结论由检验项规则判定；数量按收货实物拆分，二者含义不同。',
    }
  }
  return {
    accept: '合格入库',
    concession: '让步入库',
    secondary: '退/换货',
    tertiary: '',
    tip: '合格入库 + 让步入库 + 退/换货 ≤ 收货数量（抽检时按整批收货拆分，非质检数量）',
    columnReturnExchange: '退/换货',
    treatmentTip: '按数量拆分处置；上限为收货数量；处理方案由数量自动汇总，无需单选',
    passOptionalTip: '合格可不填，默认全量合格入库；也可按需拆分',
    qtyCapLabel: '收货',
    mode: 'multi_bucket',
    /** 来料：退货与换货合并为一个录入桶，数量写入 returnQty */
    mergeRejectBuckets: true,
    failHint: '检验项未全达标故整单为不合格，仍可将部分数量记为让步入库，其余退货/换货。',
    mixedHint:
      '当前为混合处置（部分可入库、部分退换）。整单结论由检验项规则判定；数量按收货实物拆分，二者含义不同。',
  }
}

function fmtQty(n, formatNumber) {
  if (typeof formatNumber === 'function') return formatNumber(n)
  const t = Math.round(n * 1e4) / 1e4
  return String(t)
}

/**
 * 由数量桶汇总处理方案文案（存 treatmentPlan）
 * 外协例：合格2/让步2/返工2/报废4
 * 来料例：合格2/让步2/退货2/换货2
 * 过程例：放行2/偏差放行2/待复检2/废弃4；产出例：可入库存2/偏差可入2/转再提2/废弃4
 */
export function buildTreatmentPlanSummary(bizScope, line = {}, formatNumber) {
  const labels = getDispositionFieldLabels(bizScope)
  const parts = []
  const a = Number(line.acceptInboundQty) || 0
  const c = Number(line.concessionQty) || 0
  const r = Number(line.returnQty) || 0
  const s = Number(line.exchangeQty) || 0
  if (a > 0) parts.push(`合格${fmtQty(a, formatNumber)}`)
  if (c > 0) parts.push(`让步${fmtQty(c, formatNumber)}`)
  if (labels.mergeRejectBuckets) {
    const reject = r + s
    if (reject > 0) {
      parts.push(
        `${(labels.columnReturnExchange || labels.secondary).replace(/数$/, '')}${fmtQty(reject, formatNumber)}`,
      )
    }
  } else {
    if (r > 0) parts.push(`${labels.secondary.replace(/数$/, '')}${fmtQty(r, formatNumber)}`)
    if (s > 0)
      parts.push(`${String(labels.tertiary || '').replace(/数$/, '')}${fmtQty(s, formatNumber)}`)
  }
  return parts.length ? parts.join('/') : ''
}

/**
 * 详情/列表展示用处理方案（完整标签；有数量桶则优先重算，否则回退已存文案）
 */
export function formatTreatmentPlanDisplay(bizScope, line = {}, formatNumber) {
  const a = Number(line.acceptInboundQty) || 0
  const c = Number(line.concessionQty) || 0
  const r = Number(line.returnQty) || 0
  const s = Number(line.exchangeQty) || 0
  const hasQty = a > 1e-9 || c > 1e-9 || r > 1e-9 || s > 1e-9
  if (hasQty && isMultiBucketDisposition(bizScope)) {
    const fmt = (n) => fmtQty(n, formatNumber)
    const labels = getDispositionFieldLabels(bizScope)
    const parts = [`${labels.accept}：${fmt(a)}`, `${labels.concession}：${fmt(c)}`]
    if (labels.mergeRejectBuckets) {
      parts.push(`${labels.columnReturnExchange || labels.secondary}：${fmt(r + s)}`)
    } else {
      parts.push(`${labels.secondary}：${fmt(r)}`, `${labels.tertiary}：${fmt(s)}`)
    }
    return parts.join('/')
  }
  const stored = String(line.treatmentPlan || '').trim()
  if (stored) return stored
  return buildTreatmentPlanSummary(bizScope, line, formatNumber)
}

/** @deprecated 使用 buildTreatmentPlanSummary(bizScope, line) */
export function buildOutsourcingTreatmentPlanSummary(line = {}, formatNumber) {
  return buildTreatmentPlanSummary(QC_BIZ_OUTSOURCING, line, formatNumber)
}

/** 可入库数量（合格 + 让步） */
export function resolveInboundableQty(line = {}) {
  const a = Number(line.acceptInboundQty)
  const c = Number(line.concessionQty)
  let sum = 0
  if (Number.isFinite(a) && a > 0) sum += a
  if (Number.isFinite(c) && c > 0) sum += c
  return sum
}

/** 详情/列表：退货换货或返工报废数量展示 */
export function formatDispositionSecondaryQty(bizScope, record = {}, formatNumber) {
  const labels = getDispositionFieldLabels(bizScope)
  const r = Number(record.returnQty)
  const e = Number(record.exchangeQty)
  const rOk = Number.isFinite(r) && r > 0
  const eOk = Number.isFinite(e) && e > 0
  if (labels.mergeRejectBuckets) {
    const sum = (rOk ? r : 0) + (eOk ? e : 0)
    if (!(sum > 0)) return '—'
    return `${labels.columnReturnExchange || labels.secondary} ${fmtQty(sum, formatNumber)}`
  }
  const parts = []
  if (rOk) parts.push(`${labels.secondary} ${fmtQty(r, formatNumber)}`)
  if (eOk) parts.push(`${labels.tertiary} ${fmtQty(e, formatNumber)}`)
  return parts.length ? parts.join(' / ') : '—'
}
