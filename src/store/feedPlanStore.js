import { reactive, watch } from 'vue'
import dayjs from 'dayjs'
import isoWeek from 'dayjs/plugin/isoWeek'
import { persistJson } from '@/utils/safeStorage'
import { getUser } from '@/utils/auth'
import {
  batchInstructionState,
  cancelBatchOrder,
  attachRouteInstructionGroup,
  createTankChargeFromPlan,
  listOrdersByFeedPlan,
  releaseSharedTankHolds,
} from '@/store/batchInstructionStore'
import { getMaterialBatch } from '@/store/materialBatchStore'
import { getFormula } from '@/store/processFormulaStore'
import { getProductionRoute } from '@/store/productionRouteStore'
import { isSharedTankFeed, resolveStageTankHold } from '@/store/handoffTankStore'
import {
  carryRoutePeriods,
  explodeProductionRoute,
  topoRouteStages,
} from '@/utils/productionRouteMath'
import { normalizeOwnerNames, resolveWorkCenterOwners } from '@/store/workCenterStore'
import {
  buildFeedPlanPeriod,
  defaultPlanName,
  dateInPeriod,
  distributeTargetQty,
  FEED_PLAN_PERIOD,
  FEED_PLAN_PERIOD_LABEL,
  FEED_PLAN_SOURCE,
  FEED_PLAN_SPLIT,
  listChildPeriods,
  parentPeriodType,
  periodCovers,
  splitTargetPeriodType,
} from '@/utils/feedPlanPeriod'
import { roundNumber } from '@/utils/numberFormat'
import { basisDivisor, round3, splitPlanFeedQty, theoreticalOutput } from '@/utils/processBatchMath'
import { appendOperationLog, AUTO_ACTOR } from '@/utils/operationLog'
import { sumShiftReportsInRange } from '@/store/shiftEnergyReportStore'

dayjs.extend(isoWeek)

const STORAGE_KEY = 'i_doms_feed_plans'
const AUTO_RELEASE_KEY = 'i_doms_feed_plan_auto_release'
const PLAN_NO_SEQ_KEY = 'i_doms_feed_plan_no_seq'

function currentOperator() {
  const user = getUser()
  return String(user?.displayName || user?.username || user?.name || 'admin')
}

function nextRootPlanNo(at = dayjs()) {
  const dayKey = at.format('YYYYMMDD')
  let bag = {}
  try {
    bag = JSON.parse(localStorage.getItem(PLAN_NO_SEQ_KEY) || '{}') || {}
  } catch {
    bag = {}
  }
  const seq = (Number(bag[dayKey]) || 0) + 1
  bag[dayKey] = seq
  persistJson(PLAN_NO_SEQ_KEY, bag)
  return `PP${dayKey}${String(seq).padStart(3, '0')}`
}

function childPlanNo(parentNo, index) {
  return `${parentNo}-${String(index).padStart(2, '0')}`
}

function ensurePlanNumbers(plans) {
  const list = Array.isArray(plans) ? plans : []
  const byId = new Map(list.map((row) => [row.id, row]))
  list.forEach((row) => {
    if (!row.source) row.source = FEED_PLAN_SOURCE.MPS
    if (row.sourceRef == null) row.sourceRef = ''
    if (row.planNo) return
    if (row.parentId && byId.has(row.parentId)) return
    row.planNo = nextRootPlanNo(dayjs(row.createdAt || row.start || undefined))
    row.rootPlanNo = row.planNo
  })
  list.forEach((row) => {
    if (row.planNo || !row.parentId) return
    const parent = byId.get(row.parentId)
    if (!parent?.planNo) return
    const siblings = list
      .filter((item) => item.parentId === row.parentId)
      .sort((a, b) => String(a.start).localeCompare(String(b.start)))
    const index = siblings.findIndex((item) => item.id === row.id) + 1
    row.planNo = childPlanNo(parent.planNo, index || 1)
    row.rootPlanNo = parent.rootPlanNo || parent.planNo
  })
  return list
}

const SEED_VERSION_KEY = 'i_doms_feed_plan_seed_v'
/** 升版本会在下次进入时合并补种；空库即使版本已到也会再灌。 */
const CURRENT_SEED_VERSION = '6'

function planSeedRow({
  id,
  planNo,
  formula,
  periodType,
  period,
  workCenterId,
  owners,
  targetQty,
  parentId,
  rootPlanNo,
  source,
  sourceRef,
  splitTo,
  remark,
  planName,
  createdAt,
  demandLinks,
}) {
  const range = periodType === FEED_PLAN_PERIOD.CUSTOM ? [period.start, period.end] : undefined
  const centerId = workCenterId || ''
  const ownerNames = normalizeOwnerNames(
    owners != null ? owners : resolveWorkCenterOwners(centerId),
  )
  return {
    id,
    periodType,
    ...period,
    formulaId: formula.id,
    itemId: formula.itemId,
    workCenterId: centerId,
    owners: ownerNames,
    targetQty,
    parentId: parentId || '',
    source,
    sourceRef: sourceRef || '',
    splitTo,
    remark: remark || '',
    planName: planName || defaultPlanName(periodType, period.start, range),
    theoreticalYield: Number(formula.theoreticalYield),
    theoreticalOutput: theoreticalOutput(targetQty, formula.theoreticalYield),
    planNo,
    rootPlanNo: rootPlanNo || planNo,
    createdBy: '系统',
    createdAt,
    executedAt: '',
    executedBy: '',
    demandLinks: Array.isArray(demandLinks) ? demandLinks : [],
  }
}

/** 示例计划：挂已有生效配方和工作中心。只补一次，不覆盖已有同编号或同配方同工作中心同期间的计划。 */
function seedPlans() {
  const paint = getFormula('formula-paint')
  const alkyd = getFormula('formula-alkyd')
  const custom = getFormula('formula-custom')
  const licarbon = getFormula('formula-licarbon')
  const monthNov = buildFeedPlanPeriod(FEED_PLAN_PERIOD.MONTH, '2026-11-01')
  const monthDec = buildFeedPlanPeriod(FEED_PLAN_PERIOD.MONTH, '2026-12-01')
  const weekDec = buildFeedPlanPeriod(FEED_PLAN_PERIOD.WEEK, '2026-12-01')
  const day = buildFeedPlanPeriod(FEED_PLAN_PERIOD.DAY, '2026-12-08')
  const customPeriod = buildFeedPlanPeriod(FEED_PLAN_PERIOD.CUSTOM, null, [
    '2026-12-10',
    '2026-12-12',
  ])
  const rows = []

  // —— 2026-12：无下级主计划（未开启，可改期间）——
  if (paint && monthDec) {
    rows.push(
      planSeedRow({
        id: 'fp-seed-paint-dec-leaf',
        planNo: 'PP20261201003',
        formula: paint,
        periodType: FEED_PLAN_PERIOD.MONTH,
        period: monthDec,
        workCenterId: '',
        targetQty: 800,
        source: FEED_PLAN_SOURCE.MPS,
        sourceRef: '',
        splitTo: FEED_PLAN_SPLIT.NONE,
        planName: '2026年12月面漆月计划（未拆）',
        remark: 'MOCK：无下级主计划，未开启，可改期间。',
        createdAt: '2026-12-01 09:00',
      }),
    )
  }

  // —— 2026-12：主计划 + 周计划下级 ——
  if (paint && monthDec && weekDec) {
    const parentNo = 'PP20261201001'
    rows.push(
      planSeedRow({
        id: 'fp-seed-paint-dec-month',
        planNo: parentNo,
        formula: paint,
        periodType: FEED_PLAN_PERIOD.MONTH,
        period: monthDec,
        workCenterId: 'wc-paint',
        targetQty: 2400,
        source: FEED_PLAN_SOURCE.MPS,
        sourceRef: '',
        splitTo: FEED_PLAN_SPLIT.WEEK,
        planName: '2026年12月月计划',
        remark: 'MOCK：已拆周，有下级时不可改期间。',
        createdAt: '2026-12-01 09:10',
      }),
    )
    const weeks = listChildPeriods(
      { start: monthDec.start, end: monthDec.end },
      FEED_PLAN_SPLIT.WEEK,
    )
    const qtys = distributeTargetQty(2400, weeks.length)
    weeks.forEach((period, index) => {
      rows.push(
        planSeedRow({
          id: `fp-seed-paint-dec-${period.periodKey}`,
          planNo: childPlanNo(parentNo, index + 1),
          formula: paint,
          periodType: FEED_PLAN_PERIOD.WEEK,
          period,
          workCenterId: 'wc-paint',
          targetQty: qtys[index],
          parentId: 'fp-seed-paint-dec-month',
          rootPlanNo: parentNo,
          source: FEED_PLAN_SOURCE.MPS,
          splitTo: FEED_PLAN_SPLIT.NONE,
          createdAt: '2026-12-01 09:12',
        }),
      )
    })
  }

  // —— 2026-12：碳酸锂月计划（未拆）——
  if (licarbon && monthDec) {
    rows.push(
      planSeedRow({
        id: 'fp-seed-licarbon-dec',
        planNo: 'PP20261201004',
        formula: licarbon,
        periodType: FEED_PLAN_PERIOD.MONTH,
        period: monthDec,
        workCenterId: 'wc-acid-1',
        targetQty: 600000,
        source: FEED_PLAN_SOURCE.REPLENISH,
        sourceRef: 'RP-LIC-1201',
        splitTo: FEED_PLAN_SPLIT.NONE,
        planName: '2026年12月碳酸锂月计划',
        remark: 'MOCK：酸浸沉锂；已挂主令 BO-PLAN-LIC-001 及其下游子令 BO-PLAN-FSW-001。',
        createdAt: '2026-12-02 08:30',
      }),
    )
  }

  // —— 2026-12：日计划叶子 ——
  if (alkyd && day) {
    rows.push(
      planSeedRow({
        id: 'fp-seed-alkyd-day',
        planNo: 'PP20261208001',
        formula: alkyd,
        periodType: FEED_PLAN_PERIOD.DAY,
        period: day,
        workCenterId: 'wc-acid-2',
        targetQty: 120,
        source: FEED_PLAN_SOURCE.SALES_ORDER,
        sourceRef: 'SO-202612-008',
        splitTo: FEED_PLAN_SPLIT.NONE,
        planName: '2026年12月8日树脂日计划',
        remark: 'MOCK：当日补班日计划。',
        createdAt: '2026-12-07 08:20',
      }),
    )
  }

  // —— 2026-12：自定义期间试产 ——
  if (custom && customPeriod) {
    rows.push(
      planSeedRow({
        id: 'fp-seed-custom-dec',
        planNo: 'PP20261210001',
        formula: custom,
        periodType: FEED_PLAN_PERIOD.CUSTOM,
        period: customPeriod,
        workCenterId: 'wc-paint',
        targetQty: 60,
        source: FEED_PLAN_SOURCE.TRIAL,
        sourceRef: 'SY-2026-120',
        splitTo: FEED_PLAN_SPLIT.NONE,
        planName: '色漆试产（12/10–12/12）',
        remark: 'MOCK：自定义三天，不拆分。',
        createdAt: '2026-12-07 10:00',
      }),
    )
  }

  // —— 保留 11 月演示（销售需求挂钩）——
  if (paint && monthNov) {
    rows.push(
      planSeedRow({
        id: 'fp-seed-paint-month',
        planNo: 'PP-SEED-PAINT-11',
        formula: paint,
        periodType: FEED_PLAN_PERIOD.MONTH,
        period: monthNov,
        workCenterId: 'wc-paint',
        targetQty: 1200,
        source: FEED_PLAN_SOURCE.SALES_ORDER,
        sourceRef: 'SO-PROC-POOL-002',
        splitTo: FEED_PLAN_SPLIT.NONE,
        remark: '销售需求合并演示：部分纳入 SO-PROC-POOL-002 面漆需求。',
        createdAt: '2026-11-18 09:00',
        demandLinks: [
          {
            demandId: 'sd-proc-pool-2a',
            salesOrderId: 'so-proc-pool-2',
            salesOrderNo: 'SO-PROC-POOL-002',
            salesLineId: 'line-proc-pool-2a',
            productCode: 'FG-PAINT',
            productName: '醇酸面漆',
            qty: 1200,
            at: '2026-11-20 10:00',
          },
        ],
      }),
    )
  }
  if (alkyd && monthNov) {
    const parentNo = 'PP-SEED-ALKYD-11'
    rows.push(
      planSeedRow({
        id: 'fp-seed-alkyd-month',
        planNo: parentNo,
        formula: alkyd,
        periodType: FEED_PLAN_PERIOD.MONTH,
        period: monthNov,
        workCenterId: 'wc-acid-1',
        targetQty: 2000,
        source: FEED_PLAN_SOURCE.REPLENISH,
        sourceRef: 'RP-ALKYD-11',
        splitTo: FEED_PLAN_SPLIT.WEEK,
        remark: '酸浸一线树脂液，已拆到周。',
        createdAt: '2026-11-18 09:10',
      }),
    )
    const weeks = listChildPeriods(
      { start: monthNov.start, end: monthNov.end },
      FEED_PLAN_SPLIT.WEEK,
    )
    const qtys = distributeTargetQty(2000, weeks.length)
    weeks.forEach((period, index) => {
      rows.push(
        planSeedRow({
          id: `fp-seed-alkyd-${period.periodKey}`,
          planNo: childPlanNo(parentNo, index + 1),
          formula: alkyd,
          periodType: FEED_PLAN_PERIOD.WEEK,
          period,
          workCenterId: 'wc-acid-1',
          targetQty: qtys[index],
          parentId: 'fp-seed-alkyd-month',
          rootPlanNo: parentNo,
          source: FEED_PLAN_SOURCE.REPLENISH,
          sourceRef: 'RP-ALKYD-11',
          splitTo: FEED_PLAN_SPLIT.NONE,
          createdAt: '2026-11-18 09:12',
        }),
      )
    })
  }
  return rows
}

function normalizePlanRow(row) {
  if (!row || typeof row !== 'object') return row
  const workCenterId = String(row.workCenterId || '').trim()
  let owners = normalizeOwnerNames(row.owners != null ? row.owners : row.ownerNames)
  if (!owners.length && workCenterId) owners = resolveWorkCenterOwners(workCenterId)
  const next = { ...row, workCenterId, owners }
  delete next.productionLineId
  delete next.ownerNames
  return next
}

/** 把上级路线按这一档的锚点数量重算各段，并写回子计划。 */
function inheritRouteFromParent(child, parent, typedQty) {
  const route = getProductionRoute(parent?.productionRouteId)
  const qty = Number(typedQty)
  if (!route || !(qty > 0) || !parent?.anchorStageId) return false
  const stages = explodeProductionRoute(
    {
      ...route,
      stages: (route.stages || []).map((stage) => ({
        ...stage,
        formula: getFormula(stage.formulaId),
      })),
    },
    parent.anchorStageId,
    parent.anchorMode || 'forward',
    qty,
    { isTankFeed: isSharedTankFeed },
  )
  if (!stages.length || stages.some((row) => row.scale == null)) return false
  const anchor = stages.find((row) => row.stageId === parent.anchorStageId) || stages[0]
  const formula = getFormula(anchor.formulaId)
  child.productionRouteId = route.id
  child.productionRouteName = parent.productionRouteName || route.name || ''
  child.anchorStageId = parent.anchorStageId
  child.anchorMode = parent.anchorMode || 'forward'
  child.anchorQty = round3(qty)
  child.stages = stages
  child.links = route.links || []
  child.formulaId = anchor.formulaId || parent.formulaId
  child.itemId = parent.itemId || formula?.itemId || child.itemId
  child.targetQty = round3(anchor.targetFeed || qty)
  child.theoreticalYield = Number(formula?.theoreticalYield)
  child.theoreticalOutput =
    anchor.targetOutput == null
      ? theoreticalOutput(child.targetQty, child.theoreticalYield)
      : round3(anchor.targetOutput)
  return true
}

function routeWithFormulas(routeId) {
  const route = getProductionRoute(routeId)
  if (!route) return null
  return {
    ...route,
    stages: (route.stages || []).map((stage) => ({
      ...stage,
      formula: getFormula(stage.formulaId),
    })),
  }
}

function planSortKey(plan) {
  return `${plan.start || ''}|${plan.planNo || ''}`
}

/** 同一路线、同一工作中心、同一上级下，按期间把留罐结转到下一张计划。 */
function carryPlanFamily(family, allPlans) {
  const sorted = [...family].sort((a, b) => planSortKey(a).localeCompare(planSortKey(b)))
  const route = routeWithFormulas(sorted[0]?.productionRouteId)
  if (!route || !sorted.length) return false
  const memberIds = new Set(sorted.map((plan) => plan.id))
  const parent = sorted[0].parentId
    ? (allPlans || []).find((row) => row.id === sorted[0].parentId)
    : null
  const previous = parent
    ? null
    : (allPlans || [])
        .filter(
          (row) =>
            !memberIds.has(row.id) &&
            !row.parentId &&
            row.productionRouteId === sorted[0].productionRouteId &&
            String(row.workCenterId || '') === String(sorted[0].workCenterId || '') &&
            String(row.end || '') <= String(sorted[0].start || ''),
        )
        .sort((a, b) => String(b.end || '').localeCompare(String(a.end || '')))[0]
  const opening = {}
  const sourceStages = parent?.stages || previous?.stages || []
  sourceStages.forEach((stage) => {
    opening[stage.stageId] = parent
      ? Number(stage.openingQty) || 0
      : Number(stage.remainderQty) || 0
  })
  const next = carryRoutePeriods(
    route,
    sorted.map((plan) => plan.stages || []),
    opening,
  )
  let changed = false
  sorted.forEach((plan, index) => {
    const before = plan.stages || []
    const after = next[index] || before
    const dirty =
      before.length !== after.length ||
      before.some((row, rowIndex) => {
        const nextRow = after[rowIndex]
        return (
          Number(row.openingQty) !== Number(nextRow?.openingQty) ||
          Number(row.charges) !== Number(nextRow?.charges) ||
          Number(row.remainderQty) !== Number(nextRow?.remainderQty)
        )
      })
    if (dirty) {
      plan.stages = after
      changed = true
    }
  })
  return changed
}

function applyOpeningOverrides(plan, overrides) {
  if (!plan?.productionRouteId || !Array.isArray(overrides) || !overrides.length) return
  const route = routeWithFormulas(plan.productionRouteId)
  if (!route || !plan.stages?.length) return
  const map = {}
  overrides.forEach((item) => {
    if (!item?.stageId || item.openingQty == null || item.openingQty === '') return
    map[item.stageId] = Number(item.openingQty) || 0
  })
  if (!Object.keys(map).length) return
  const [next] = carryRoutePeriods(route, [plan.stages], {}, map)
  plan.stages = next
}

function planDepth(plan, plans, seen = new Set()) {
  if (!plan?.parentId || seen.has(plan.id)) return 0
  seen.add(plan.id)
  const parent = plans.find((row) => row.id === plan.parentId)
  return 1 + planDepth(parent, plans, seen)
}

function carryRouteFamilies(plans) {
  const groups = new Map()
  plans.forEach((plan) => {
    if (!plan?.productionRouteId || !plan.stages?.length) return
    const key = `${plan.parentId || ''}|${plan.productionRouteId}|${plan.workCenterId || ''}`
    const list = groups.get(key) || []
    list.push(plan)
    groups.set(key, list)
  })
  let changed = false
  ;[...groups.values()]
    .sort((a, b) => planDepth(a[0], plans) - planDepth(b[0], plans))
    .forEach((family) => {
      if (carryPlanFamily(family, plans)) changed = true
    })
  return changed
}

/** 上级是生产路线、下级还是单配方时，按现有目标量份额把路线重算到下级。 */
function backfillRouteChildren(plans) {
  let changed = false
  let pending = true
  while (pending) {
    pending = false
    plans.forEach((parent) => {
      if (!parent?.productionRouteId) return
      const kids = plans.filter((row) => row.parentId === parent.id && !row.productionRouteId)
      if (!kids.length) return
      const totalTyped =
        Number(parent.anchorQty) > 0 ? Number(parent.anchorQty) : Number(parent.targetQty)
      const shares = allocateByWeights(
        totalTyped,
        kids.map((row) => Number(row.targetQty) || 0),
      )
      kids.forEach((child, index) => {
        if (!inheritRouteFromParent(child, parent, shares[index])) return
        changed = true
        pending = true
      })
    })
  }
  return changed
}

function mergeSeedPlans(list) {
  const next = (Array.isArray(list) ? list : []).map(normalizePlanRow)
  seedPlans().forEach((demo) => {
    const idx = next.findIndex((row) => row.id === demo.id || row.planNo === demo.planNo)
    if (idx >= 0) {
      // 已有种子计划：同步 MOCK 备注；有销售需求关联时一并回写
      next[idx] = {
        ...next[idx],
        remark: demo.remark || next[idx].remark,
      }
      if (demo.demandLinks?.length) {
        next[idx] = {
          ...next[idx],
          demandLinks: demo.demandLinks,
          source: demo.source,
          sourceRef: demo.sourceRef,
        }
      }
      return
    }
    const sameSlot = next.some(
      (row) =>
        row.formulaId === demo.formulaId &&
        row.periodKey === demo.periodKey &&
        String(row.workCenterId || '') === String(demo.workCenterId || ''),
    )
    if (sameSlot) return
    if (demo.parentId && !next.some((row) => row.id === demo.parentId)) return
    next.push(demo)
  })
  return next
}

/** 清掉指定计划及其下级、以及挂在这些计划上的批次指令。只执行一次。 */
function purgePlanOnce(list, planNo, flagKey) {
  try {
    if (localStorage.getItem(flagKey) === '1') return list
  } catch {
    return list
  }
  const root = list.find((row) => row.planNo === planNo)
  const remove = new Set(root ? [root.id] : [])
  let grew = true
  while (grew) {
    grew = false
    list.forEach((row) => {
      if (!row.parentId || remove.has(row.id) || !remove.has(row.parentId)) return
      remove.add(row.id)
      grew = true
    })
  }
  if (remove.size) {
    const orders = batchInstructionState.orders
    for (let index = orders.length - 1; index >= 0; index -= 1) {
      if (remove.has(orders[index].feedPlanId)) orders.splice(index, 1)
    }
  }
  try {
    localStorage.setItem(flagKey, '1')
  } catch {
    /* 标记写不进时，下次进入再删一次 */
  }
  if (!remove.size) return list
  const next = list.filter((row) => !remove.has(row.id))
  persistJson(STORAGE_KEY, next)
  return next
}

function load() {
  let list = []
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw)
      list = ensurePlanNumbers(Array.isArray(parsed) ? parsed : []).map(normalizePlanRow)
      const backfilled = backfillRouteChildren(list)
      const carried = carryRouteFamilies(list)
      if (backfilled || carried) persistJson(STORAGE_KEY, list)
    }
  } catch {
    list = []
  }
  const seedDone = localStorage.getItem(SEED_VERSION_KEY) === CURRENT_SEED_VERSION
  // 版本已到且库里有数据：直接用；空库（刷新丢数/清仓）即使版本到了也要再灌种子
  if (seedDone && list.length)
    return purgePlanOnce(list, 'PP20261211001', 'i_doms_purge_pp20261211001')
  const formulasReady =
    getFormula('formula-paint') && getFormula('formula-alkyd') && getFormula('formula-custom')
  if (!formulasReady) return purgePlanOnce(list, 'PP20261211001', 'i_doms_purge_pp20261211001')
  const merged = mergeSeedPlans(list)
  if (persistJson(STORAGE_KEY, merged)) {
    try {
      localStorage.setItem(SEED_VERSION_KEY, CURRENT_SEED_VERSION)
    } catch {
      /* 版本写不进时，下次进入还会再补一次 */
    }
  }
  return purgePlanOnce(merged, 'PP20261211001', 'i_doms_purge_pp20261211001')
}

function defaultAutoRelease() {
  return {
    enabled: false,
    /** next_day=只开次日；ahead=今天起共 N 天；from_tomorrow=明天起共 N 天 */
    mode: 'next_day',
    days: 1,
    runAtHour: 0,
    /** 余数不足一个基准批量时，最后一张按基准批量补满 */
    ceilBatch: false,
    lastRunKey: '',
  }
}

function loadAutoRelease() {
  try {
    const raw = localStorage.getItem(AUTO_RELEASE_KEY)
    if (!raw) return defaultAutoRelease()
    return { ...defaultAutoRelease(), ...JSON.parse(raw) }
  } catch {
    return defaultAutoRelease()
  }
}

export const feedPlanState = reactive({
  plans: load(),
  autoRelease: loadAutoRelease(),
})

feedPlanState.plans.forEach((plan) => {
  if (plan.productionRouteId) attachRouteInstructionGroup(plan)
})

watch(
  () => feedPlanState.plans,
  () => persistJson(STORAGE_KEY, feedPlanState.plans),
  { deep: true },
)

watch(
  () => feedPlanState.autoRelease,
  () => persistJson(AUTO_RELEASE_KEY, feedPlanState.autoRelease),
  { deep: true },
)

export const FEED_PLAN_BATCH_MODE = {
  ALL: 'all',
  NEXT_DAYS: 'next_days',
  THIS_WEEK: 'this_week',
  DATE_RANGE: 'date_range',
}

export const FEED_PLAN_BATCH_MODE_OPTIONS = [
  { value: FEED_PLAN_BATCH_MODE.NEXT_DAYS, label: '今天起 N 天' },
  { value: FEED_PLAN_BATCH_MODE.THIS_WEEK, label: '本周剩余（含今天）' },
  { value: FEED_PLAN_BATCH_MODE.DATE_RANGE, label: '自定义日期区间' },
  { value: FEED_PLAN_BATCH_MODE.ALL, label: '全部未开启下级' },
]

export const FEED_PLAN_AUTO_MODE = {
  NEXT_DAY: 'next_day',
  AHEAD: 'ahead',
  FROM_TOMORROW: 'from_tomorrow',
}

export const FEED_PLAN_AUTO_MODE_OPTIONS = [
  { value: FEED_PLAN_AUTO_MODE.NEXT_DAY, label: '每晚只开次日' },
  { value: FEED_PLAN_AUTO_MODE.AHEAD, label: '开今天起共 N 天' },
  { value: FEED_PLAN_AUTO_MODE.FROM_TOMORROW, label: '开明天起共 N 天' },
]

export function saveAutoReleaseSettings(partial) {
  Object.assign(feedPlanState.autoRelease, partial || {})
  return feedPlanState.autoRelease
}

/** 主原料：关键料优先；没有关键料时取第一条非辅料。 */
export function mainRawMaterialIds(formula) {
  const lines = formula?.lines || []
  const keys = lines.filter((line) => line.isKeyMaterial && !line.isAuxiliary)
  if (keys.length) return keys.map((line) => line.itemId)
  const first = lines.find((line) => !line.isAuxiliary)
  return first ? [first.itemId] : []
}

export function getFeedPlan(id) {
  return feedPlanState.plans.find((row) => row.id === id) || null
}

export function childPlans(parentId) {
  return feedPlanState.plans.filter((row) => row.parentId === parentId)
}

/** 由挂靠槽次推导，不另手填关闭。日计划不因当天无产出自动关。 */
export const FEED_PLAN_STATUS = {
  OPEN: 'open',
  RUNNING: 'running',
  DONE: 'done',
  STOPPED: 'stopped',
}

export const FEED_PLAN_STATUS_LABEL = {
  [FEED_PLAN_STATUS.OPEN]: '未开启',
  [FEED_PLAN_STATUS.RUNNING]: '执行中',
  [FEED_PLAN_STATUS.DONE]: '已完成',
  [FEED_PLAN_STATUS.STOPPED]: '已终止',
}

export const FEED_PLAN_STATUS_COLOR = {
  [FEED_PLAN_STATUS.OPEN]: 'default',
  [FEED_PLAN_STATUS.RUNNING]: 'processing',
  [FEED_PLAN_STATUS.DONE]: 'success',
  [FEED_PLAN_STATUS.STOPPED]: 'warning',
}

function collectDescendantIds(planId, bag = []) {
  childPlans(planId).forEach((row) => {
    bag.push(row.id)
    collectDescendantIds(row.id, bag)
  })
  return bag
}

/** 本档及下级挂靠批次汇总后的计划状态。已终止的计划直接显示已终止。 */
export function resolveFeedPlanStatus(planId) {
  if (getFeedPlan(planId)?.stopped) return FEED_PLAN_STATUS.STOPPED
  const ids = [planId, ...collectDescendantIds(planId)]
  let hasPending = false
  let hasRunning = false
  let hasDone = false
  let hasCancelled = false
  ids.forEach((id) => {
    listOrdersByFeedPlan(id).forEach((order) => {
      if (order.status === 'pending_release') hasPending = true
      else if (order.status === 'running') hasRunning = true
      else if (order.status === 'done') hasDone = true
      else if (order.status === 'cancelled') hasCancelled = true
    })
  })
  if (hasPending || hasRunning) return FEED_PLAN_STATUS.RUNNING
  if (hasDone) return FEED_PLAN_STATUS.DONE
  if (hasCancelled || getFeedPlan(planId)?.stopped) return FEED_PLAN_STATUS.STOPPED
  return FEED_PLAN_STATUS.OPEN
}

function resolveOwnFeedPlanStatus(planId) {
  let hasPending = false
  let hasRunning = false
  let hasDone = false
  let hasCancelled = false
  listOrdersByFeedPlan(planId).forEach((order) => {
    if (order.status === 'pending_release') hasPending = true
    else if (order.status === 'running') hasRunning = true
    else if (order.status === 'done') hasDone = true
    else if (order.status === 'cancelled') hasCancelled = true
  })
  if (hasPending || hasRunning) return FEED_PLAN_STATUS.RUNNING
  if (hasDone) return FEED_PLAN_STATUS.DONE
  if (hasCancelled || getFeedPlan(planId)?.stopped) return FEED_PLAN_STATUS.STOPPED
  return FEED_PLAN_STATUS.OPEN
}

export function sumActualFeed(plan) {
  if (!plan) return 0
  const formula = getFormula(plan.formulaId)
  const ids = new Set(mainRawMaterialIds(formula))
  if (!ids.size) return 0
  let sum = 0
  for (const order of batchInstructionState.orders || []) {
    if (order.status === 'cancelled') continue
    if (order.parentOrderId) continue
    if (order.formulaId !== plan.formulaId) continue
    for (const feed of order.feeds || []) {
      if (!ids.has(feed.itemId)) continue
      if (!dateInPeriod(feed.at, plan.start, plan.end)) continue
      sum += Number(feed.qty) || 0
    }
  }
  return roundNumber(sum, 3)
}

const SIDE_OUTPUT_ROLES = new Set(['co', 'by'])

/**
 * 联产品、副产品实收。配方里定义了的先占一格，再把挂靠槽次已入库的数量加上。
 * 回收料、废弃物不放进这里。
 */
export function listSideOutputQtys(plan) {
  if (!plan) return []
  const formula = getFormula(plan.formulaId)
  const bag = new Map()
  const ensure = (itemId, role) => {
    const key = `${role}:${itemId}`
    if (!bag.has(key)) bag.set(key, { itemId, role, qty: 0 })
    return bag.get(key)
  }
  for (const line of formula?.outputs || []) {
    if (!SIDE_OUTPUT_ROLES.has(line.role) || !line.itemId) continue
    ensure(line.itemId, line.role)
  }
  for (const order of planLinkedOrders(plan)) {
    for (const row of order.outputs || []) {
      const role = row.role || ''
      if (!SIDE_OUTPUT_ROLES.has(role) || !row.itemId) continue
      const slot = ensure(row.itemId, role)
      slot.qty = roundNumber(slot.qty + (Number(row.qty) || 0), 3)
    }
  }
  const roleOrder = { co: 0, by: 1 }
  return [...bag.values()].sort(
    (a, b) =>
      roleOrder[a.role] - roleOrder[b.role] || String(a.itemId).localeCompare(String(b.itemId)),
  )
}

/** 主产出实收：优先按挂靠计划树，否则按同配方且期间内有投料的槽次。不含下游子令（配方通常不同）。 */
export function sumActualOutput(plan) {
  if (!plan) return 0
  const planIds = new Set([plan.id, ...collectDescendantIds(plan.id)])
  let sum = 0
  for (const order of batchInstructionState.orders || []) {
    if (order.status === 'cancelled') continue
    // 下游子令另配方，不计入本计划主产出
    if (order.parentOrderId) continue
    let hit = false
    if (order.feedPlanId) {
      hit = planIds.has(order.feedPlanId)
    } else if (order.formulaId === plan.formulaId) {
      hit = (order.feeds || []).some((feed) => dateInPeriod(feed.at, plan.start, plan.end))
    }
    if (!hit) continue
    sum += Number(order.actualOutput) || 0
  }
  return roundNumber(sum, 3)
}

/** 投入产出比 = 主产出实收 / 主原料实投。缺数返回 null。 */
export function feedOutputRatio(plan) {
  const input = sumActualFeed(plan)
  const output = sumActualOutput(plan)
  if (!(input > 0) || !(output >= 0)) return null
  if (!(output > 0)) return null
  return roundNumber(output / input, 4)
}

/**
 * 计划关联批次（物料类 KPI 用）。默认不含下游子令，避免异配方产出/投料打进本计划口径。
 * @param {{ includeBranch?: boolean }} [options] includeBranch=true 时含开下游子令（执行张数等）
 */
function planLinkedOrders(plan, { includeBranch = false } = {}) {
  if (!plan) return []
  const planIds = new Set([plan.id, ...collectDescendantIds(plan.id)])
  const linkedIds = new Set()
  ;(batchInstructionState.orders || []).forEach((order) => {
    if (order.status === 'cancelled') return
    if (order.feedPlanId && planIds.has(order.feedPlanId)) {
      linkedIds.add(order.id)
      return
    }
    if (order.formulaId !== plan.formulaId) return
    if ((order.feeds || []).some((feed) => dateInPeriod(feed.at, plan.start, plan.end))) {
      linkedIds.add(order.id)
    }
  })
  if (includeBranch) {
    let grew = true
    while (grew) {
      grew = false
      ;(batchInstructionState.orders || []).forEach((order) => {
        if (order.status === 'cancelled' || linkedIds.has(order.id)) return
        if (order.parentOrderId && linkedIds.has(order.parentOrderId)) {
          linkedIds.add(order.id)
          grew = true
        }
      })
    }
  }
  return (batchInstructionState.orders || []).filter((order) => {
    if (!linkedIds.has(order.id)) return false
    if (!includeBranch && order.parentOrderId) return false
    return true
  })
}

/** 辅料实投（配方辅料，或非主原料行）。 */
export function sumAuxFeed(plan) {
  if (!plan) return 0
  const formula = getFormula(plan.formulaId)
  const mainIds = new Set(mainRawMaterialIds(formula))
  let sum = 0
  for (const order of planLinkedOrders(plan)) {
    for (const feed of order.feeds || []) {
      const line = (formula?.lines || []).find((row) => row.itemId === feed.itemId)
      const isAux = Boolean(line?.isAuxiliary) || (mainIds.size > 0 && !mainIds.has(feed.itemId))
      if (!isAux) continue
      sum += Number(feed.qty) || 0
    }
  }
  return roundNumber(sum, 3)
}

/** 主元素投入量 ≈ Σ(实投 × 含量)。含量缺则跳过该行。 */
export function sumMetalInput(plan) {
  if (!plan) return 0
  const formula = getFormula(plan.formulaId)
  const mainIds = new Set(mainRawMaterialIds(formula))
  if (!mainIds.size) return 0
  let sum = 0
  let any = false
  for (const order of planLinkedOrders(plan)) {
    for (const feed of order.feeds || []) {
      if (!mainIds.has(feed.itemId)) continue
      const frac = basisDivisor(feed.contentUsed)
      if (frac == null) continue
      any = true
      sum += (Number(feed.qty) || 0) * frac
    }
  }
  return any ? roundNumber(sum, 3) : null
}

/** 主元素产出量 ≈ Σ(主产出 × 产出批次含量)。 */
export function sumMetalOutput(plan) {
  if (!plan) return 0
  let sum = 0
  let any = false
  for (const order of planLinkedOrders(plan)) {
    for (const row of order.outputs || []) {
      if (row.role && row.role !== 'main') continue
      const batch = row.batchId ? getMaterialBatch(row.batchId) : null
      const frac = basisDivisor(batch?.content)
      if (frac == null) continue
      any = true
      sum += (Number(row.qty) || 0) * frac
    }
  }
  return any ? roundNumber(sum, 3) : null
}

/** 主元素收率 = 金属产出 / 金属投入。 */
export function metalRecoveryRate(plan) {
  const input = sumMetalInput(plan)
  const output = sumMetalOutput(plan)
  if (!(input > 0) || output == null || !(output >= 0)) return null
  return roundNumber(output / input, 4)
}

/**
 * 计划详情可统计的过程指标。缺数返回 null，页面显示 —。
 * 能耗单耗 / 故障停时：来自班次交班填报，按计划期间汇总，不拆槽次。
 * 优级品率：一期仍无产出等级汇总。
 */
export function buildFeedPlanKpis(plan) {
  if (!plan) return null
  // 物料 KPI 不含下游子令；张数含主令+子令（同计划执行全景）
  const materialOrders = planLinkedOrders(plan, { includeBranch: false })
  const orders = planLinkedOrders(plan, { includeBranch: true })
  const feedQty = sumActualFeed(plan)
  const outputQty = sumActualOutput(plan)
  const auxQty = sumAuxFeed(plan)
  const target = Number(plan.targetQty) || 0
  const completeRate = target > 0 ? roundNumber(feedQty / target, 4) : null
  const ioRatio = feedOutputRatio(plan)
  const auxUnitConsume = outputQty > 0 && auxQty >= 0 ? roundNumber(auxQty / outputQty, 4) : null
  const recovery = metalRecoveryRate(plan)

  const doneOrders = materialOrders.filter((row) => row.status === 'done')
  const runningCount = orders.filter((row) => row.status === 'running').length
  const pendingCount = orders.filter((row) => row.status === 'pending_release').length
  const doneCount = doneOrders.length

  const gaps = doneOrders.map((row) => Number(row.yieldGap)).filter((n) => Number.isFinite(n))
  const avgYieldGap = gaps.length
    ? roundNumber(gaps.reduce((a, b) => a + b, 0) / gaps.length, 3)
    : null

  const cycles = doneOrders
    .map((row) => {
      const start = dayjs(row.createdAt || row.planStart)
      const end = dayjs(row.completedAt)
      if (!start.isValid() || !end.isValid()) return null
      const hours = end.diff(start, 'hour', true)
      return hours >= 0 ? hours : null
    })
    .filter((n) => n != null)
  const avgCycleHours = cycles.length
    ? roundNumber(cycles.reduce((a, b) => a + b, 0) / cycles.length, 1)
    : null

  const shiftSum = sumShiftReportsInRange(plan.start, plan.end)
  const energyUnitConsume =
    shiftSum.reportCount > 0 && feedQty > 0
      ? roundNumber(shiftSum.electricityKwh / feedQty, 4)
      : null
  const downtimeHours = shiftSum.reportCount > 0 ? shiftSum.downtimeHours : null
  const electricityKwh = shiftSum.reportCount > 0 ? shiftSum.electricityKwh : null

  return {
    childCount: childPlans(plan.id).length,
    runningCount,
    pendingCount,
    doneCount,
    feedQty,
    targetQty: target,
    outputQty,
    sideOutputs: listSideOutputQtys(plan),
    auxQty,
    completeRate,
    ioRatio,
    auxUnitConsume,
    recovery,
    avgYieldGap,
    avgCycleHours,
    wipOrderCount: runningCount,
    energyUnitConsume,
    electricityKwh,
    downtimeHours,
    shiftReportCount: shiftSum.reportCount,
  }
}

function assertParent(plan, parentId) {
  if (!parentId) return null
  const parent = getFeedPlan(parentId)
  if (!parent) throw new Error('上级计划不存在')
  if (parent.formulaId !== plan.formulaId) throw new Error('上级计划须是同一张配方')
  if (String(parent.workCenterId || '') !== String(plan.workCenterId || '')) {
    throw new Error('上级计划须是同一工作中心')
  }
  if (parent.periodType !== parentPeriodType(plan.periodType)) {
    throw new Error(
      plan.periodType === FEED_PLAN_PERIOD.WEEK ? '周计划只能挂月计划' : '日计划只能挂周计划',
    )
  }
  if (!periodCovers(parent, plan)) throw new Error('上级计划的期间盖不住这一档')
  return parent
}

function newPlanId() {
  return `fp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
}

/** 未开启计划在整棵子树上都没有未作废槽次时可删（含级联下级）。 */
export function canDeleteFeedPlan(id) {
  if (!id || !getFeedPlan(id)) return false
  if (resolveFeedPlanStatus(id) !== FEED_PLAN_STATUS.OPEN) return false
  const ids = [id, ...collectDescendantIds(id)]
  return ids.every(
    (planId) => listOrdersByFeedPlan(planId).filter((o) => o.status !== 'cancelled').length === 0,
  )
}

/** 按权重把总量分到各项，末项吃掉尾差，保证合计等于 total。 */
function allocateByWeights(total, weights) {
  const n = weights.length
  if (!n) return []
  const sumW = weights.reduce((a, b) => a + (Number(b) || 0), 0)
  if (!(sumW > 0)) return distributeTargetQty(total, n)
  const rows = weights.map((w, index) => {
    if (index === n - 1) return 0
    return Math.floor(((Number(total) * (Number(w) || 0)) / sumW) * 1000) / 1000
  })
  const used = rows.slice(0, -1).reduce((a, b) => a + b, 0)
  rows[n - 1] = Math.round((Number(total) - used) * 1000) / 1000
  return rows
}

/**
 * 主计划目标量变更后，按现有份额比例重分到直接下级，并递归到更深层。
 * 下级原目标量全为 0 时退化为均分。
 */
function redistributeDescendantTargetQty(parentId, newTotal) {
  const kids = childPlans(parentId)
  if (!kids.length) return
  const weights = kids.map((row) => Number(row.targetQty) || 0)
  const qtys = allocateByWeights(newTotal, weights)
  const yieldFallback = Number(getFeedPlan(parentId)?.theoreticalYield)
  kids.forEach((child, index) => {
    const qty = roundNumber(qtys[index], 3)
    child.targetQty = qty
    const yieldRate = Number(child.theoreticalYield) || yieldFallback
    child.theoreticalYield = yieldRate
    child.theoreticalOutput = theoreticalOutput(qty, yieldRate)
    redistributeDescendantTargetQty(child.id, qty)
  })
}

function reexplodeRouteDescendants(parent) {
  const kids = childPlans(parent.id)
  if (!parent?.productionRouteId || !kids.length) return
  const totalTyped =
    Number(parent.anchorQty) > 0 ? Number(parent.anchorQty) : Number(parent.targetQty)
  const shares = allocateByWeights(
    totalTyped,
    kids.map((row) => Number(row.targetQty) || Number(row.anchorQty) || 0),
  )
  kids.forEach((child, index) => {
    inheritRouteFromParent(child, parent, shares[index])
    child.workCenterId = parent.workCenterId || ''
    child.owners = normalizeOwnerNames(parent.owners)
    child.source = parent.source
    child.sourceRef = parent.sourceRef || ''
  })
  carryPlanFamily(childPlans(parent.id), feedPlanState.plans)
  kids.forEach((child) => reexplodeRouteDescendants(child))
}

/** 把主计划的产品/配方/工作中心/来源同步到全部下级；目标量按比例重分（期间不覆盖）。 */
function syncDescendantsIdentity(parent, { prevTargetQty } = {}) {
  if (!parent?.id) return
  const yieldRate = Number(parent.theoreticalYield)
  collectDescendantIds(parent.id).forEach((childId) => {
    const child = getFeedPlan(childId)
    if (!child) return
    child.formulaId = parent.formulaId
    child.itemId = parent.itemId
    child.workCenterId = parent.workCenterId || ''
    child.owners = normalizeOwnerNames(parent.owners)
    child.source = parent.source
    child.sourceRef = parent.sourceRef || ''
    child.theoreticalYield = yieldRate
    child.theoreticalOutput = theoreticalOutput(child.targetQty, yieldRate)
    appendOperationLog(child, '随主计划同步', parent.planNo || parent.id)
  })
  if (parent.productionRouteId) {
    reexplodeRouteDescendants(parent)
    return
  }
  const nextTargetQty = Number(parent.targetQty) || 0
  const prev = prevTargetQty == null ? nextTargetQty : Number(prevTargetQty) || 0
  if (Math.abs(nextTargetQty - prev) > 1e-9) {
    redistributeDescendantTargetQty(parent.id, nextTargetQty)
    appendOperationLog(parent, '同步下级目标量', `按比例重分 ${prev} → ${nextTargetQty}`)
  }
}

export function saveFeedPlan(payload, id) {
  // 空串视为新增；避免编辑时 id 未传到却走新建
  const editId = id != null && String(id).trim() !== '' ? String(id).trim() : ''
  if (editId && resolveFeedPlanStatus(editId) !== FEED_PLAN_STATUS.OPEN) {
    throw new Error('只有未开启的计划可以编辑')
  }
  const existing = editId ? getFeedPlan(editId) : null
  if (editId && !existing) throw new Error('计划不存在')

  const period = buildFeedPlanPeriod(payload.periodType, payload.date, payload.range)
  if (!period) throw new Error('请选择期间')
  let routeStages = []
  let routeLinks = []
  let routeMeta = null
  if (payload.productionRouteId) {
    const route = getProductionRoute(payload.productionRouteId)
    if (!route || route.status !== 'active') throw new Error('请选择生效的生产路线')
    const withFormula = {
      ...route,
      stages: route.stages.map((stage) => ({ ...stage, formula: getFormula(stage.formulaId) })),
    }
    routeStages = explodeProductionRoute(
      withFormula,
      payload.anchorStageId,
      payload.anchorMode || 'forward',
      payload.targetQty,
      { isTankFeed: isSharedTankFeed },
    )
    if (!routeStages.length || routeStages.some((row) => row.scale == null)) {
      throw new Error('锚点推不到全部段，请检查交接物料')
    }
    const anchor = routeStages.find((row) => row.stageId === payload.anchorStageId)
    if (!anchor) throw new Error('请选择锚点段')
    const typedQty = Number(payload.targetQty)
    payload = {
      ...payload,
      formulaId: anchor.formulaId,
      targetQty: anchor.targetFeed,
      splitTo: FEED_PLAN_SPLIT.NONE,
    }
    routeLinks = route.links || []
    routeMeta = { route, anchor, mode: payload.anchorMode || 'forward', typedQty }
  }
  const formula = getFormula(payload.formulaId)
  if (!formula || formula.status !== 'active') throw new Error('请选择生效配方')
  const targetQty = Number(payload.targetQty)
  if (!(targetQty > 0)) throw new Error('目标投料量须大于 0')
  const workCenterId = String(payload.workCenterId || '').trim()
  const duplicated = feedPlanState.plans.find((row) => {
    if (row.id === editId) return false
    if (row.periodKey !== period.periodKey) return false
    if (String(row.workCenterId || '') !== workCenterId) return false
    if (routeMeta) return row.productionRouteId === routeMeta.route.id
    return row.formulaId === formula.id && !row.productionRouteId
  })
  if (duplicated) {
    throw new Error(
      routeMeta
        ? '这条生产路线在该期间已经有计划'
        : workCenterId
          ? '这张配方在该工作中心、该期间已经有计划'
          : '这张配方在该期间已经有未指定工作中心的计划',
    )
  }
  const source = payload.source || FEED_PLAN_SOURCE.MPS
  if (!Object.values(FEED_PLAN_SOURCE).includes(source)) {
    throw new Error('请选择计划来源')
  }

  // 编辑时：有下级则不允许改期间类型/期间键，避免与子计划脱节
  const hasChildren = editId ? childPlans(editId).length > 0 : false
  if (editId && hasChildren) {
    if (payload.periodType !== existing.periodType || period.periodKey !== existing.periodKey) {
      throw new Error('已有下级计划时不能改期间，请先删除下级或只改产品/配方等信息')
    }
  }

  // 子计划编辑时产品/配方/工作中心/负责人跟主计划走，不允许单独改
  let parentId = payload.parentId || ''
  let owners = normalizeOwnerNames(payload.owners)
  if (editId && existing.parentId) {
    parentId = existing.parentId
    const parent = getFeedPlan(parentId)
    if (parent) {
      if (
        formula.itemId !== parent.itemId ||
        formula.id !== parent.formulaId ||
        workCenterId !== String(parent.workCenterId || '')
      ) {
        throw new Error('子计划的产品、配方、工作中心须与主计划一致，请编辑主计划')
      }
      owners = normalizeOwnerNames(parent.owners)
    }
  }

  // 编辑时：主产品、计划编号不可改（主/子计划）
  if (editId) {
    if (formula.itemId !== existing.itemId) {
      throw new Error('不能修改主产品')
    }
  }

  const draft = {
    periodType: hasChildren && existing ? existing.periodType : payload.periodType,
    ...(hasChildren && existing
      ? {
          periodKey: existing.periodKey,
          periodLabel: existing.periodLabel,
          start: existing.start,
          end: existing.end,
        }
      : period),
    formulaId: formula.id,
    itemId: existing ? existing.itemId : formula.itemId,
    workCenterId,
    owners,
    targetQty: roundNumber(targetQty, 3),
    parentId,
    source,
    sourceRef: String(payload.sourceRef || '').trim(),
    splitTo: payload.splitTo || FEED_PLAN_SPLIT.NONE,
    remark: String(payload.remark || '').trim(),
    planName:
      String(payload.planName || '').trim() ||
      defaultPlanName(payload.periodType, payload.date, payload.range),
    theoreticalYield: Number(formula.theoreticalYield),
    theoreticalOutput: routeMeta
      ? routeMeta.anchor.targetOutput
      : theoreticalOutput(targetQty, formula.theoreticalYield),
    productionRouteId: routeMeta ? routeMeta.route.id : '',
    productionRouteName: routeMeta ? routeMeta.route.name : '',
    anchorStageId: routeMeta ? routeMeta.anchor.stageId : '',
    anchorMode: routeMeta ? routeMeta.mode : '',
    anchorQty: routeMeta ? routeMeta.typedQty : 0,
    anchorInputMode: payload.anchorInputMode === 'charge' ? 'charge' : 'qty',
    anchorChargeCount:
      payload.anchorInputMode === 'charge' ? Math.round(Number(payload.anchorChargeCount) || 0) : 0,
    stages: routeStages,
    links: routeLinks,
  }
  assertParent(draft, draft.parentId)

  const customNo = String(payload.planNo || '').trim()
  // 仅新增允许指定/校验计划编号；编辑一律保留原编号
  if (!editId && customNo) {
    const clash = feedPlanState.plans.find((row) => row.planNo === customNo)
    if (clash) throw new Error('计划编号已存在')
  }

  let row
  if (!editId) {
    const parent = draft.parentId ? getFeedPlan(draft.parentId) : null
    let planNo
    let rootPlanNo
    if (customNo) {
      planNo = customNo
      rootPlanNo = parent?.rootPlanNo || customNo
    } else if (parent?.planNo) {
      const siblings = childPlans(parent.id)
      planNo = childPlanNo(parent.planNo, siblings.length + 1)
      rootPlanNo = parent.rootPlanNo || parent.planNo
    } else {
      planNo = nextRootPlanNo()
      rootPlanNo = planNo
    }
    row = {
      id: newPlanId(),
      ...draft,
      planNo,
      rootPlanNo,
      createdBy: currentOperator(),
      createdAt: dayjs().format('YYYY-MM-DD HH:mm'),
      executedAt: '',
      executedBy: '',
    }
    appendOperationLog(row, '新增计划')
    feedPlanState.plans.unshift(row)
    carryPlanFamily([row], feedPlanState.plans)
    applyOpeningOverrides(row, payload.stageOpenings)
  } else {
    row = existing
    const prevTargetQty = Number(existing.targetQty) || 0
    Object.assign(row, draft)
    // 计划编号保持原值，不随表单改写
    appendOperationLog(row, '编辑计划')
    carryPlanFamily(
      feedPlanState.plans.filter(
        (plan) =>
          (plan.parentId || '') === (row.parentId || '') &&
          plan.productionRouteId === row.productionRouteId &&
          String(plan.workCenterId || '') === String(row.workCenterId || '') &&
          String(plan.start || '') >= String(row.start || ''),
      ),
      feedPlanState.plans,
    )
    applyOpeningOverrides(row, payload.stageOpenings)
    if (!row.parentId && hasChildren) {
      syncDescendantsIdentity(row, { prevTargetQty })
    }
  }

  const splitTo = draft.splitTo
  if (!editId && splitTo && splitTo !== FEED_PLAN_SPLIT.NONE) {
    // 新增时勾选的「跳过休息日」仅对拆日生效
    splitFeedPlan(row.id, splitTo, {
      replace: true,
      skipRestDays: payload.skipRestDays !== false,
    })
  }
  return row
}

/**
 * 把月/周计划拆成下级草稿。下级目标均分，拆完可改。
 * 已有下级时默认拒绝；replace=true 时先清未挂指令的下级。
 * @param {{ replace?: boolean, skipRestDays?: boolean }} [options]
 *   skipRestDays：拆日时是否跳过周末；默认 true（与表单勾选默认一致）
 */
export function splitFeedPlan(planId, splitTo, { replace = false, skipRestDays = true } = {}) {
  const parent = getFeedPlan(planId)
  if (!parent) throw new Error('计划不存在')
  if (splitTo !== FEED_PLAN_SPLIT.WEEK && splitTo !== FEED_PLAN_SPLIT.DAY) {
    throw new Error('请选择拆到周或拆到日')
  }
  if (parent.periodType === FEED_PLAN_PERIOD.DAY) throw new Error('日计划不能再拆')
  if (parent.periodType === FEED_PLAN_PERIOD.CUSTOM) throw new Error('自定义期间不能再拆')
  if (resolveFeedPlanStatus(planId) !== FEED_PLAN_STATUS.OPEN) {
    throw new Error('只有未开启的计划可以拆分')
  }
  if (parent.periodType === FEED_PLAN_PERIOD.WEEK && splitTo === FEED_PLAN_SPLIT.WEEK) {
    throw new Error('周计划只能拆到日')
  }

  const childType = splitTargetPeriodType(splitTo)
  const existing = childPlans(planId)
  if (existing.length) {
    if (!replace) throw new Error('已有下级计划，请先删下级或确认覆盖')
    for (const child of existing) {
      const nested = childPlans(child.id)
      if (nested.length) throw new Error(`下级「${child.periodLabel}」还有更下级，请先删掉再拆`)
      const linked = listOrdersByFeedPlan(child.id).filter((o) => o.status !== 'cancelled')
      if (linked.length) {
        throw new Error(`下级「${child.periodLabel}」已挂槽次，不能覆盖拆分`)
      }
      const removed = deleteFeedPlan(child.id)
      if (!removed.ok) throw new Error(removed.message || '清理下级失败')
    }
  }

  // 仅拆日时尊重勾选；拆周不涉及休息日
  const applySkipRest = splitTo === FEED_PLAN_SPLIT.DAY && skipRestDays !== false
  const periods = listChildPeriods(parent, splitTo, { skipRestDays: applySkipRest })
  if (!periods.length) {
    throw new Error(applySkipRest ? '该期间没有工作日可拆（休息日已过滤）' : '该期间拆不出下级')
  }
  if (!parent.planNo) {
    parent.planNo = nextRootPlanNo(dayjs(parent.createdAt || parent.start || undefined))
    parent.rootPlanNo = parent.planNo
  }
  const routeParent = Boolean(parent.productionRouteId)
  const shareSource = routeParent
    ? Number(parent.anchorQty) > 0
      ? Number(parent.anchorQty)
      : Number(parent.targetQty)
    : parent.targetQty
  const qtys = distributeTargetQty(shareSource, periods.length)
  const created = []
  periods.forEach((period, index) => {
    const dup = feedPlanState.plans.find((row) => {
      if (row.periodKey !== period.periodKey) return false
      if (String(row.workCenterId || '') !== String(parent.workCenterId || '')) return false
      if (routeParent) return row.productionRouteId === parent.productionRouteId
      return row.formulaId === parent.formulaId && !row.productionRouteId
    })
    if (dup) return
    const row = {
      id: newPlanId(),
      periodType: childType,
      ...period,
      formulaId: parent.formulaId,
      itemId: parent.itemId,
      workCenterId: parent.workCenterId || '',
      owners: normalizeOwnerNames(parent.owners),
      targetQty: qtys[index],
      parentId: parent.id,
      source: parent.source || FEED_PLAN_SOURCE.MPS,
      sourceRef: parent.sourceRef || '',
      splitTo: FEED_PLAN_SPLIT.NONE,
      remark: '',
      planName: defaultPlanName(childType, period.start),
      theoreticalYield: Number(getFormula(parent.formulaId)?.theoreticalYield),
      theoreticalOutput: theoreticalOutput(
        qtys[index],
        getFormula(parent.formulaId)?.theoreticalYield,
      ),
      planNo: childPlanNo(parent.planNo, index + 1),
      rootPlanNo: parent.rootPlanNo || parent.planNo,
      createdBy: currentOperator(),
      createdAt: dayjs().format('YYYY-MM-DD HH:mm'),
      executedAt: '',
      executedBy: '',
    }
    if (routeParent && !inheritRouteFromParent(row, parent, qtys[index])) {
      throw new Error('锚点推不到全部段，请检查交接物料')
    }
    appendOperationLog(row, '新增计划', '从上级拆出')
    feedPlanState.plans.push(row)
    created.push(row)
  })
  carryPlanFamily(childPlans(planId), feedPlanState.plans)
  parent.splitTo = splitTo
  appendOperationLog(parent, '拆分子计划', `${created.length} 条`)
  return created
}

/**
 * 未开启叶子计划的预计开启时间（按当前自动下发规则反推首次落入窗口的跑批日）。
 * 未启用自动下发时返回空。
 */
export function estimateExpectedExecuteAt(plan, settings = feedPlanState.autoRelease) {
  if (!plan) return ''
  if (plan.executedAt) return plan.executedAt
  if (!settings?.enabled) return ''
  if (childPlans(plan.id).length) return ''
  const start = dayjs(plan.start)
  if (!start.isValid()) return ''
  const hour = Math.min(23, Math.max(0, Number(settings.runAtHour) || 0))
  const days = Math.max(1, Number(settings.days) || 1)
  let runDay
  if (settings.mode === FEED_PLAN_AUTO_MODE.NEXT_DAY) {
    runDay = start.subtract(1, 'day')
  } else if (settings.mode === FEED_PLAN_AUTO_MODE.FROM_TOMORROW) {
    runDay = start.subtract(days, 'day')
  } else {
    runDay = start.subtract(days - 1, 'day')
  }
  return runDay.hour(hour).minute(0).second(0).format('YYYY-MM-DD HH:mm')
}

function planSourceLabel(plan) {
  const typeLabel = FEED_PLAN_PERIOD_LABEL[plan.periodType] || '计划'
  return `${typeLabel} ${plan.periodLabel}`
}

function markPlanExecuted(plan) {
  if (!plan) return
  if (!plan.executedAt) {
    plan.executedAt = dayjs().format('YYYY-MM-DD HH:mm')
    plan.executedBy = currentOperator()
  }
}

export function hasActiveTankCharge(planId) {
  return listOrdersByFeedPlan(planId).some(
    (row) => row.status === 'pending_release' || row.status === 'running' || row.status === 'done',
  )
}

export function planFeedCoverage(planId) {
  const plan = getFeedPlan(planId)
  const formula = plan ? getFormula(plan.formulaId) : null
  const linkedQty = round3(
    listOrdersByFeedPlan(planId)
      .filter(
        (row) =>
          row.status !== 'cancelled' &&
          row.instructionRole !== 'route' &&
          row.instructionRole !== 'formula',
      )
      .reduce((sum, row) => sum + (Number(row.qty) || 0), 0),
  )
  const target = round3(plan?.targetQty || 0)
  return {
    target,
    linkedQty,
    remaining: round3(Math.max(0, target - linkedQty)),
    base: Number(formula?.baseBatchQty) || 0,
  }
}

function activeOrdersOfPlan(planId) {
  return listOrdersByFeedPlan(planId).filter(
    (row) =>
      row &&
      row.status !== 'cancelled' &&
      row.instructionRole !== 'route' &&
      row.instructionRole !== 'formula',
  )
}

/** 路线计划按锚点槽次累计后，各段这次该新开几张。已开的不重复开。 */
export function routeIssuePlan(plan, issueCharges) {
  const stages = topoRouteStages(plan?.stages || [], plan?.links || [])
  const issued = {}
  activeOrdersOfPlan(plan?.id).forEach((row) => {
    if (!row.stageId || row.extraCharge) return
    issued[row.stageId] = (issued[row.stageId] || 0) + 1
  })
  const anchor = stages.find((row) => row.stageId === plan?.anchorStageId) || stages[0]
  const anchorTotal = Number(anchor?.charges) || 0
  const anchorIssued = anchor ? issued[anchor.stageId] || 0 : 0
  const anchorLeft = Math.max(0, anchorTotal - anchorIssued)
  const requested =
    issueCharges == null ? anchorLeft : Math.max(0, Math.round(Number(issueCharges) || 0))
  const opening = Math.min(anchorLeft, requested)
  return {
    anchor,
    anchorTotal,
    anchorIssued,
    anchorLeft,
    requested,
    rows: stages.map((stage) => {
      const total = Number(stage.charges) || 0
      const already = issued[stage.stageId] || 0
      return { stage, total, already, thisTime: opening }
    }),
  }
}

/** 单配方：目标投料按基准批量切成整槽，已开的张数不算在剩余里。 */
export function formulaChargeLeft(plan) {
  const base = Number(getFormula(plan?.formulaId)?.baseBatchQty) || 0
  const total = base > 0 ? Math.floor((Number(plan?.targetQty) || 0) / base + 1e-9) : 0
  const issued = activeOrdersOfPlan(plan?.id).length
  return { base, total, issued, left: Math.max(0, total - issued) }
}

/** 生成前按当前生产路线补齐分段。已有分段的期初、余量保留，新分段用路线上的交接。 */
function refreshRouteSnapshot(plan) {
  if (!plan?.id || !plan.productionRouteId) return false
  const ready = routeWithFormulas(plan.productionRouteId)
  if (!ready?.stages?.length || ready.stages.some((stage) => !stage.formula)) return false
  const qty = Number(plan.anchorQty) || Number(plan.targetQty) || 0
  if (!(qty > 0) || !plan.anchorStageId) return false
  const exploded = explodeProductionRoute(
    ready,
    plan.anchorStageId,
    plan.anchorMode || 'forward',
    qty,
  )
  if (!exploded.length || exploded.some((row) => row.scale == null)) return false
  const previous = new Map((plan.stages || []).map((row) => [row.stageId, row]))
  plan.stages = exploded.map((row) => {
    const old = previous.get(row.stageId)
    if (!old) return row
    return { ...row, openingQty: old.openingQty, remainderQty: old.remainderQty }
  })
  plan.links = (ready.links || []).map((link) => ({ ...link }))
  plan.productionRouteName = ready.name || plan.productionRouteName
  return true
}

/** 整段重算失败时，仍把当前路线里多出来的配方补进计划。 */
function ensureCurrentRouteStages(plan) {
  if (!plan?.id || !plan.productionRouteId) return
  refreshRouteSnapshot(plan)
  const live = listRouteGenerateStages(plan.productionRouteId)
  const have = new Set((plan.stages || []).map((row) => row.stageId))
  const missing = live.filter((row) => row.stageId && !have.has(row.stageId))
  if (!missing.length) return
  plan.stages = [...(plan.stages || []), ...missing]
  const route = getProductionRoute(plan.productionRouteId)
  if (route?.links) plan.links = route.links.map((link) => ({ ...link }))
  if (route?.name) plan.productionRouteName = route.name
}

/** 不挂生产计划时，按当前路线直接开批。每批每个配方一张。 */
function manualRouteIssue(plan, issueCharges) {
  const stages = topoRouteStages(plan?.stages || [], plan?.links || [])
  const requested = Math.max(0, Math.round(Number(issueCharges) || 0))
  return {
    anchor: stages[0],
    anchorTotal: requested,
    anchorIssued: 0,
    anchorLeft: 200,
    requested,
    rows: stages.map((stage) => ({ stage, total: requested, already: 0, thisTime: requested })),
  }
}

/** 按当前路线展开各段，供生成预览。数量按锚点一段的基准批量正推。 */
export function listRouteGenerateStages(routeId) {
  const ready = routeWithFormulas(routeId)
  if (!ready?.stages?.length) return []
  const anchor = ready.stages[0]
  const base = Number(anchor?.formula?.baseBatchQty) || 1
  return explodeProductionRoute(ready, anchor.id, 'forward', base)
}

/** 按生产路线生成各段指令。一批一张主指令，每个配方一张子指令，计划投料量是基准批量。 */
function executeRoutePlan(plan, { actor, workCenterId, owners, issueCharges, remark } = {}) {
  const who = actor || currentOperator()
  const centerId = String(
    workCenterId === undefined ? plan.workCenterId : workCenterId || '',
  ).trim()
  const ownerNames = normalizeOwnerNames(owners != null ? owners : plan.owners)
  if (centerId) plan.workCenterId = centerId
  plan.owners = ownerNames
  if (plan.id) ensureCurrentRouteStages(plan)
  const issue = plan.id ? routeIssuePlan(plan, issueCharges) : manualRouteIssue(plan, issueCharges)
  if (issueCharges != null && issue.requested > issue.anchorLeft) {
    throw new Error(`锚点段还可开 ${issue.anchorLeft} 槽`)
  }
  const created = []
  const tankItems = []
  const count = Math.min(issue.anchorLeft, issue.requested)
  for (let index = 0; index < count; index += 1) {
    const campaignSeq = issue.anchorIssued + index + 1
    const createdInPass = {}
    issue.rows.forEach(({ stage }) => {
      const incoming = (plan.links || []).filter(
        (link) => link.toStageId === stage.stageId && link.drive !== false,
      )
      const parentStageId = incoming[0]?.fromStageId || ''
      const parent = parentStageId ? createdInPass[parentStageId] : null
      const base = Number(stage.baseBatchQty) || 0
      const tank = resolveStageTankHold(stage, plan.links)
      if (tank?.itemId) tankItems.push(tank.itemId)
      const holdQty = tank ? tank.holdQty : stage.handoffQty
      const order = createTankChargeFromPlan({
        formulaId: stage.formulaId,
        feedPlanId: plan.id,
        productionLineId: plan.productionLineId,
        workCenterId: centerId,
        owners: ownerNames,
        sourceLabel: plan.id ? planSourceLabel(plan) : plan.productionRouteName || '生产路线',
        planStart: plan.start,
        planEnd: plan.end,
        plannedQty: base,
        seq: campaignSeq,
        batchCount: issue.anchorTotal || count,
        createdBy: who,
        remark: tank ? '等罐，罐内凑够一槽后由本车间下发' : String(remark || '').trim(),
        parentOrderId: parent?.id || '',
        feedHold: Boolean(tank),
        tankHold: Boolean(tank),
        holdItemId: tank ? tank.itemId : stage.handoffItemId,
        holdQty,
        stageId: stage.stageId,
        campaignSeq,
      })
      order.productionRouteId = plan.productionRouteId
      order.productionRouteName = plan.productionRouteName
      createdInPass[stage.stageId] = order
      created.push(order)
    })
  }
  if (!created.length) {
    if (issueCharges == null) return []
    throw new Error('可开批数都是 0，不满一批的量先不开指令')
  }
  if (tankItems.length) releaseSharedTankHolds(tankItems)
  if (plan.id) {
    attachRouteInstructionGroup(plan)
    markPlanExecuted(plan)
    appendOperationLog(plan, '生成批次指令', `${created.length} 张`, who)
  } else {
    attachRouteInstructionGroup(plan, created)
  }
  return created
}

/** 不选生产计划，按一条生产路线直接生成主指令。 */
export function executeStandaloneRoute({
  routeId,
  issueCharges,
  workCenterId,
  owners,
  remark,
} = {}) {
  const route = getProductionRoute(routeId)
  if (!route || route.status !== 'active') throw new Error('请选择生效的生产路线')
  const stages = listRouteGenerateStages(route.id)
  if (!stages.length) throw new Error('这条路线还不能生成指令')
  const count = Math.round(Number(issueCharges) || 0)
  if (!(count > 0)) throw new Error('请填写本次开批数')
  if (count > 200) throw new Error('一次最多开 200 批')
  return executeRoutePlan(
    {
      id: '',
      productionRouteId: route.id,
      productionRouteName: route.name || '',
      stages,
      links: route.links || [],
      workCenterId: '',
      owners: [],
    },
    { issueCharges: count, workCenterId, owners, remark },
  )
}

/** 在本档计划上按计划投料量生成批次指令。未传数量时按剩余目标和基准批量拆分。 */
export function executeFeedPlan(
  planId,
  { qtys, ceil = false, actor, workCenterId, owners, batchNos, remark, issueCharges } = {},
) {
  const plan = getFeedPlan(planId)
  if (!plan) throw new Error('计划不存在')
  if (plan.stopped || resolveFeedPlanStatus(planId) === FEED_PLAN_STATUS.STOPPED) {
    throw new Error('该计划已终止，不能再生成批次指令')
  }
  if (resolveFeedPlanStatus(planId) === FEED_PLAN_STATUS.DONE) {
    throw new Error('已完成的计划不能再生成批次指令')
  }
  if (childPlans(planId).length) {
    throw new Error('已拆下级，请到周/日计划上生成，或使用批量生成')
  }
  if (plan.productionRouteId && plan.stages?.length) {
    return executeRoutePlan(plan, { actor, workCenterId, owners, issueCharges, remark })
  }
  const formula = getFormula(plan.formulaId)
  if (!formula || formula.status !== 'active') throw new Error('请选择生效配方')
  const charge = formulaChargeLeft(plan)
  const byCharge = plan.anchorInputMode === 'charge'
  if (byCharge && (issueCharges != null || !Array.isArray(qtys))) {
    if (!(charge.base > 0)) throw new Error('配方没有基准批量，不能按槽次生成')
    if (issueCharges == null && charge.left <= 0) return []
    const count = issueCharges == null ? charge.left : Math.round(Number(issueCharges) || 0)
    if (!(count > 0)) throw new Error('请填写本次开槽数')
    if (count > charge.left) throw new Error(`还可开 ${charge.left} 槽`)
    const who = actor || currentOperator()
    const lockedWorkCenterId = String(plan.workCenterId || '').trim()
    const centerId = lockedWorkCenterId
      ? lockedWorkCenterId
      : workCenterId === undefined
        ? ''
        : String(workCenterId || '').trim()
    const ownerNames = normalizeOwnerNames(
      owners != null
        ? owners
        : plan.owners?.length
          ? plan.owners
          : resolveWorkCenterOwners(centerId),
    )
    const seqBase = listOrdersByFeedPlan(plan.id).reduce(
      (max, row) => Math.max(max, Number(row.seq) || 0),
      0,
    )
    const orders = Array.from({ length: count }, (_, index) =>
      createTankChargeFromPlan({
        formulaId: plan.formulaId,
        feedPlanId: plan.id,
        workCenterId: centerId,
        owners: ownerNames,
        sourceLabel: planSourceLabel(plan),
        planStart: plan.start,
        planEnd: plan.end,
        plannedQty: charge.base,
        seq: seqBase + index + 1,
        batchCount: count,
        createdBy: who,
        remark: String(remark || '').trim(),
      }),
    )
    markPlanExecuted(plan)
    appendOperationLog(plan, '生成批次指令', `${orders.length} 张`, who)
    return orders
  }
  const coverage = planFeedCoverage(planId)
  const rows = Array.isArray(qtys)
    ? qtys.map((qty) => round3(qty)).filter((qty) => qty > 0)
    : splitPlanFeedQty(coverage.remaining, formula.baseBatchQty, { ceil }).map((row) => row.qty)
  if (!rows.length) throw new Error('剩余目标投料量已用完')
  const who = actor || currentOperator()
  const lockedWorkCenterId = String(plan.workCenterId || '').trim()
  const centerId = lockedWorkCenterId
    ? lockedWorkCenterId
    : workCenterId === undefined
      ? ''
      : String(workCenterId || '').trim()
  const ownerNames = normalizeOwnerNames(
    owners != null ? owners : plan.owners?.length ? plan.owners : resolveWorkCenterOwners(centerId),
  )
  const remarkText = String(remark || '').trim()
  const created = rows.map((qty, index) =>
    createTankChargeFromPlan({
      formulaId: plan.formulaId,
      feedPlanId: plan.id,
      workCenterId: centerId,
      owners: ownerNames,
      sourceLabel: planSourceLabel(plan),
      planStart: plan.start,
      planEnd: plan.end,
      plannedQty: qty,
      seq: index + 1,
      batchCount: rows.length,
      createdBy: who,
      batchNo: Array.isArray(batchNos) ? batchNos[index] : '',
      remark: remarkText,
    }),
  )
  markPlanExecuted(plan)
  appendOperationLog(plan, '生成批次指令', `${created.length} 张`, who)
  return created
}

function deepestLeaves(planId) {
  const kids = childPlans(planId)
  if (!kids.length) return []
  return kids.flatMap((row) => {
    const nested = deepestLeaves(row.id)
    return nested.length ? nested : [row]
  })
}

function resolveBatchWindow(mode, { days = 7, startDate, endDate } = {}) {
  const today = dayjs().startOf('day')
  if (mode === FEED_PLAN_BATCH_MODE.ALL) return null
  if (mode === FEED_PLAN_BATCH_MODE.NEXT_DAYS) {
    const n = Math.max(1, Number(days) || 1)
    return {
      start: today.format('YYYY-MM-DD'),
      end: today.add(n - 1, 'day').format('YYYY-MM-DD'),
    }
  }
  if (mode === FEED_PLAN_BATCH_MODE.THIS_WEEK) {
    return {
      start: today.format('YYYY-MM-DD'),
      end: today.endOf('isoWeek').format('YYYY-MM-DD'),
    }
  }
  if (mode === FEED_PLAN_BATCH_MODE.DATE_RANGE) {
    const start = dayjs(startDate)
    const end = dayjs(endDate)
    if (!start.isValid() || !end.isValid()) throw new Error('请选择日期区间')
    if (end.isBefore(start, 'day')) throw new Error('结束日期不能早于开始日期')
    return {
      start: start.format('YYYY-MM-DD'),
      end: end.format('YYYY-MM-DD'),
    }
  }
  throw new Error('请选择开启方式')
}

function leafInWindow(leaf, window) {
  if (!window) return true
  return leaf.start <= window.end && leaf.end >= window.start
}

/** 按规则给下级叶子生成指令：用每张叶子的剩余目标，按基准批量拆开。 */
export function executeChildFeedPlans(planId, options = {}) {
  const mode = options.mode || FEED_PLAN_BATCH_MODE.ALL
  const window = resolveBatchWindow(mode, options)
  const leaves = deepestLeaves(planId).filter(
    (row) => leafInWindow(row, window) && !row.stopped && planFeedCoverage(row.id).remaining > 0,
  )
  if (!leaves.length) throw new Error('所选范围内没有剩余目标投料量')
  return leaves.flatMap((row) => executeFeedPlan(row.id))
}

function resolveAutoWindow(settings, now = dayjs()) {
  const base = now.startOf('day')
  const days = Math.max(1, Number(settings.days) || 1)
  if (settings.mode === FEED_PLAN_AUTO_MODE.NEXT_DAY) {
    const d = base.add(1, 'day')
    return { start: d.format('YYYY-MM-DD'), end: d.format('YYYY-MM-DD') }
  }
  if (settings.mode === FEED_PLAN_AUTO_MODE.FROM_TOMORROW) {
    const start = base.add(1, 'day')
    return {
      start: start.format('YYYY-MM-DD'),
      end: start.add(days - 1, 'day').format('YYYY-MM-DD'),
    }
  }
  return {
    start: base.format('YYYY-MM-DD'),
    end: base.add(days - 1, 'day').format('YYYY-MM-DD'),
  }
}

/**
 * 自动下发：扫描全部日/周叶子，按窗口补开未开启计划。
 * 浏览器端无法保证整点后台任务；进入页面或定时轮询时补跑。
 */
export function runAutoReleaseFeedPlans({ force = false, now = dayjs() } = {}) {
  const settings = feedPlanState.autoRelease
  if (!settings.enabled && !force) return { ok: false, skipped: true, created: [] }
  const hour = now.hour()
  const runKey = now.format('YYYY-MM-DD')
  if (!force) {
    if (hour < Number(settings.runAtHour || 0)) {
      return { ok: false, skipped: true, reason: '未到执行时刻', created: [] }
    }
    if (settings.lastRunKey === runKey) {
      return { ok: false, skipped: true, reason: '今日已跑过', created: [] }
    }
  }
  const window = resolveAutoWindow(settings, now)
  const leaves = feedPlanState.plans.filter((row) => {
    if (childPlans(row.id).length) return false
    if (row.stopped) return false
    if (hasActiveTankCharge(row.id)) return false
    return leafInWindow(row, window)
  })
  const created = []
  leaves.forEach((row) => {
    created.push(
      ...executeFeedPlan(row.id, { ceil: Boolean(settings.ceilBatch), actor: AUTO_ACTOR }),
    )
  })
  settings.lastRunKey = runKey
  return { ok: true, window, created }
}

/** 终止本计划及未完成的下级。只作废待下发批次，执行中和已完成的批次不动。 */
export function stopFeedPlanOrders(planId) {
  const ids = [planId, ...collectDescendantIds(planId)]
  let count = 0
  ids.forEach((id) => {
    listOrdersByFeedPlan(id)
      .filter((row) => row.status === 'pending_release')
      .forEach((row) => {
        cancelBatchOrder(row.id)
        count += 1
      })
  })
  ids.forEach((id) => {
    const plan = getFeedPlan(id)
    if (!plan) return
    if (resolveOwnFeedPlanStatus(id) === FEED_PLAN_STATUS.DONE) return
    plan.stopped = true
    appendOperationLog(plan, '终止计划', id === planId && count ? `作废待下发批次 ${count} 张` : '')
  })
  return count
}

/** 没有下级、且还有剩余目标投料量时，才能再生成批次指令。 */
export function canGenerateFeedPlan(planId) {
  const plan = getFeedPlan(planId)
  if (!plan || plan.stopped) return false
  if (childPlans(planId).length) return false
  const status = resolveFeedPlanStatus(planId)
  if (status !== FEED_PLAN_STATUS.OPEN && status !== FEED_PLAN_STATUS.RUNNING) return false
  if (plan.productionRouteId && Array.isArray(plan.stages) && plan.stages.length) {
    return routeIssuePlan(plan, 0).anchorLeft > 0
  }
  if (plan.anchorInputMode === 'charge') {
    const charge = formulaChargeLeft(plan)
    if (charge.base > 0) return charge.left > 0
  }
  return planFeedCoverage(planId).remaining > 0
}

/** 生成批次指令弹窗：可选的生产计划下拉。 */
export function listGeneratableFeedPlanOptions() {
  return feedPlanState.plans
    .filter((row) => canGenerateFeedPlan(row.id))
    .slice()
    .sort((a, b) => String(b.start || '').localeCompare(String(a.start || '')))
    .map((row) => {
      const typeLabel = FEED_PLAN_PERIOD_LABEL[row.periodType] || '计划'
      const coverage = planFeedCoverage(row.id)
      const name = row.planName || `${typeLabel} ${row.periodLabel || ''}`.trim()
      return {
        value: row.id,
        label: `${row.planNo || row.id} ${name} · 剩余 ${coverage.remaining} kg`,
        plan: row,
      }
    })
}

export function deleteFeedPlan(id) {
  const plan = getFeedPlan(id)
  if (!plan) return { ok: false, message: '计划不存在' }
  if (resolveFeedPlanStatus(id) !== FEED_PLAN_STATUS.OPEN) {
    return { ok: false, message: '只有未开启的计划可以删除' }
  }
  if (!canDeleteFeedPlan(id)) {
    return { ok: false, message: '还有未作废的槽次，请先作废再删计划' }
  }
  const removeIds = new Set([id, ...collectDescendantIds(id)])
  feedPlanState.plans = feedPlanState.plans.filter((row) => !removeIds.has(row.id))
  return { ok: true, deleted: removeIds.size }
}
