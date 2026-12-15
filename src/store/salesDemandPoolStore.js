import { reactive, watch } from 'vue'
import dayjs from 'dayjs'
import isoWeek from 'dayjs/plugin/isoWeek'
import { persistJson } from '@/utils/safeStorage'
import { getUser } from '@/utils/auth'
import { PROCESS_ITEMS } from '@/store/materialBatchStore'
import { getActiveFormulaByItem, getFormula } from '@/store/processFormulaStore'
import { getFreeQtyByItemCode } from '@/store/salesStockAllocationStore'
import {
  FEED_PLAN_SOURCE,
  FEED_PLAN_STATUS,
  feedPlanState,
  getFeedPlan,
  resolveFeedPlanStatus,
  saveFeedPlan,
} from '@/store/feedPlanStore'
import { theoreticalOutput } from '@/utils/processBatchMath'
import { roundNumber } from '@/utils/numberFormat'
import { FEED_PLAN_PERIOD, buildFeedPlanPeriod } from '@/utils/feedPlanPeriod'
import { mergeProcessDemandPoolSeed } from '@/mock/salesDemandPoolSeed'
import { salesLineInventoryNeed } from '@/utils/packSpec'

dayjs.extend(isoWeek)

export const SALES_DEMAND_STORAGE_KEY = 'i_doms_sales_demand_pool'
const DEMAND_SEED_VERSION_KEY = 'i_doms_sales_demand_pool_seed_v'
const DEMAND_SEED_VERSION = '1'

export const DEMAND_STATUS = {
  OPEN: 'open',
  PARTIAL: 'partial',
  CLOSED: 'closed',
  CANCELLED: 'cancelled',
}

export const DEMAND_STATUS_LABEL = {
  [DEMAND_STATUS.OPEN]: '未纳入',
  [DEMAND_STATUS.PARTIAL]: '部分纳入',
  [DEMAND_STATUS.CLOSED]: '已纳入',
  [DEMAND_STATUS.CANCELLED]: '已取消',
}

export const DEMAND_STATUS_COLOR = {
  [DEMAND_STATUS.OPEN]: 'orange',
  [DEMAND_STATUS.PARTIAL]: 'blue',
  [DEMAND_STATUS.CLOSED]: 'green',
  [DEMAND_STATUS.CANCELLED]: 'default',
}

function currentOperator() {
  const user = getUser()
  return String(user?.displayName || user?.username || user?.name || 'admin')
}

function load() {
  let list = []
  try {
    const raw = localStorage.getItem(SALES_DEMAND_STORAGE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw)
      list = Array.isArray(parsed) ? parsed : []
    }
  } catch {
    list = []
  }
  if (localStorage.getItem(DEMAND_SEED_VERSION_KEY) === DEMAND_SEED_VERSION) return list
  const merged = mergeProcessDemandPoolSeed(list)
  if (persistJson(SALES_DEMAND_STORAGE_KEY, merged)) {
    try {
      localStorage.setItem(DEMAND_SEED_VERSION_KEY, DEMAND_SEED_VERSION)
    } catch {
      /* ignore */
    }
  }
  return merged
}

export const salesDemandPoolState = reactive({
  demands: load(),
})

watch(
  () => salesDemandPoolState.demands,
  (list) => persistJson(SALES_DEMAND_STORAGE_KEY, list),
  { deep: true },
)

function newId() {
  return `sd-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
}

/**
 * 销售行 → 需求池物料 id。
 * 入池不要求已有生效配方（流程 MES 无「设计加 BOM」链路）；配方在「需求池转计划」时校验。
 */
export function resolveProcessItemId(line) {
  if (!line) return ''
  const byId = String(line.productId || '').trim()
  if (byId) return byId
  const code = String(line.productCode || '').trim()
  if (!code) return ''
  const process = PROCESS_ITEMS.find((row) => row.code === code)
  if (process) return process.id
  return ''
}

/** 能解析到产品物料的自制行 → 走销售需求池（不要求生效配方）。 */
export function isProcessManufacturedLine(line) {
  return Boolean(resolveProcessItemId(line))
}

function refreshDemandStatus(row) {
  if (row.status === DEMAND_STATUS.CANCELLED) return row
  const need = Number(row.qty) || 0
  const allocated = Number(row.allocatedQty) || 0
  if (allocated <= 0) row.status = DEMAND_STATUS.OPEN
  else if (allocated + 1e-9 >= need) row.status = DEMAND_STATUS.CLOSED
  else row.status = DEMAND_STATUS.PARTIAL
  row.remainingQty = roundNumber(Math.max(0, need - allocated), 3)
  return row
}

export function listSalesDemands(filters = {}) {
  let rows = [...(salesDemandPoolState.demands || [])]
  if (filters.status) rows = rows.filter((row) => row.status === filters.status)
  if (filters.productCode) {
    const code = String(filters.productCode).trim().toLowerCase()
    rows = rows.filter((row) =>
      String(row.productCode || '')
        .toLowerCase()
        .includes(code),
    )
  }
  if (filters.itemId) rows = rows.filter((row) => row.itemId === filters.itemId)
  if (filters.salesOrderId) rows = rows.filter((row) => row.salesOrderId === filters.salesOrderId)
  if (filters.openOnly) {
    rows = rows.filter(
      (row) => row.status === DEMAND_STATUS.OPEN || row.status === DEMAND_STATUS.PARTIAL,
    )
  }
  if (filters.keyword) {
    const kw = String(filters.keyword).trim().toLowerCase()
    rows = rows.filter((row) => {
      const blob = [row.salesOrderNo, row.productCode, row.productName, row.itemId]
        .join(' ')
        .toLowerCase()
      return blob.includes(kw)
    })
  }
  return rows
    .map((row) => refreshDemandStatus({ ...row }))
    .sort((a, b) => {
      const d = String(a.deliveryDate || '').localeCompare(String(b.deliveryDate || ''))
      if (d) return d
      return String(b.createdAt || '').localeCompare(String(a.createdAt || ''))
    })
}

export function getSalesDemand(id) {
  return (salesDemandPoolState.demands || []).find((row) => row.id === id) || null
}

export function listDemandsBySalesOrder(salesOrderId) {
  return listSalesDemands({ salesOrderId })
}

/**
 * 审核通过：把流程型自制缺口写入需求池（同一订单行覆盖刷新未纳入量）。
 * qty = planProduceQty（缺口），现货占用不进池。不要求行产品已有生效配方。
 */
export function upsertDemandsFromSalesOrder(order, lines = []) {
  if (!order) return []
  const now = dayjs().format('YYYY-MM-DD HH:mm')
  const created = []
  for (const line of lines) {
    const itemId = resolveProcessItemId(line)
    if (!itemId) continue
    const qty = roundNumber(
      Math.max(0, Number(line.planProduceQty ?? salesLineInventoryNeed(line)) || 0),
      3,
    )
    if (!(qty > 0)) continue

    const existing = salesDemandPoolState.demands.find(
      (row) =>
        row.salesOrderId === order.id &&
        row.salesLineId === line.id &&
        row.status !== DEMAND_STATUS.CANCELLED,
    )
    if (existing) {
      // 已纳入部分保留；总需求提到新缺口（不低于已分配）
      const allocated = Number(existing.allocatedQty) || 0
      existing.qty = roundNumber(Math.max(qty, allocated), 3)
      existing.productId = line.productId || existing.productId
      existing.productCode = line.productCode || existing.productCode
      existing.productName = line.productName || existing.productName
      existing.deliveryDate = line.deliveryDate || order.deliveryDate || existing.deliveryDate
      existing.unit = line.unit || existing.unit || 'kg'
      existing.updatedAt = now
      refreshDemandStatus(existing)
      created.push(existing)
      continue
    }

    const row = {
      id: newId(),
      salesOrderId: order.id,
      salesOrderNo: order.orderNo,
      salesLineId: line.id,
      productId: line.productId || '',
      productCode: line.productCode || '',
      productName: line.productName || '',
      itemId,
      qty,
      allocatedQty: 0,
      remainingQty: qty,
      deliveryDate: line.deliveryDate || order.deliveryDate || '',
      unit: line.unit || 'kg',
      status: DEMAND_STATUS.OPEN,
      planLinks: [],
      createdAt: now,
      updatedAt: now,
      createdBy: currentOperator(),
    }
    salesDemandPoolState.demands.unshift(row)
    created.push(row)
  }
  return created
}

/** 反审：未纳入的取消；已有纳入的保留追溯但标取消剩余。 */
export function cancelDemandsBySalesOrder(salesOrderId) {
  const now = dayjs().format('YYYY-MM-DD HH:mm')
  let n = 0
  for (const row of salesDemandPoolState.demands) {
    if (row.salesOrderId !== salesOrderId) continue
    if (row.status === DEMAND_STATUS.CANCELLED) continue
    if ((Number(row.allocatedQty) || 0) <= 0) {
      row.status = DEMAND_STATUS.CANCELLED
      row.remainingQty = 0
      row.updatedAt = now
      n += 1
    } else {
      // 已部分/全部纳入：冻结剩余，不再参与合并
      row.qty = Number(row.allocatedQty) || 0
      refreshDemandStatus(row)
      row.updatedAt = now
      n += 1
    }
  }
  return n
}

export function deliveryBucketKey(date, bucket = 'week') {
  const d = dayjs(date)
  if (!d.isValid()) return bucket === 'month' ? '未定月' : '未定周'
  if (bucket === 'month') return d.format('YYYY-MM')
  const start = d.startOf('isoWeek')
  return `${start.isoWeekYear()}-W${String(start.isoWeek()).padStart(2, '0')}`
}

export function deliveryBucketLabel(date, bucket = 'week') {
  const d = dayjs(date)
  if (!d.isValid()) return bucket === 'month' ? '交期未定（月）' : '交期未定（周）'
  if (bucket === 'month') return d.format('YYYY年M月')
  const start = d.startOf('isoWeek')
  const end = d.endOf('isoWeek')
  return `${start.isoWeekYear()}-W${String(start.isoWeek()).padStart(2, '0')}（${start.format('MM-DD')}~${end.format('MM-DD')}）`
}

/** 按产品 + 交期周/月汇总待排需求。 */
export function summarizeOpenDemandsByProductPeriod(bucket = 'week') {
  const bag = new Map()
  for (const row of listSalesDemands({ openOnly: true })) {
    const periodKey = deliveryBucketKey(row.deliveryDate, bucket)
    const itemKey = row.itemId || row.productCode || ''
    const key = `${itemKey}::${periodKey}`
    if (!bag.has(key)) {
      bag.set(key, {
        key,
        itemId: row.itemId,
        productCode: row.productCode,
        productName: row.productName,
        unit: row.unit || 'kg',
        periodKey,
        periodLabel: deliveryBucketLabel(row.deliveryDate, bucket),
        remainingQty: 0,
        lineCount: 0,
        demandIds: [],
        earliestDelivery: row.deliveryDate || '',
      })
    }
    const slot = bag.get(key)
    slot.remainingQty = roundNumber(slot.remainingQty + (Number(row.remainingQty) || 0), 3)
    slot.lineCount += 1
    slot.demandIds.push(row.id)
    if (row.deliveryDate && (!slot.earliestDelivery || row.deliveryDate < slot.earliestDelivery)) {
      slot.earliestDelivery = row.deliveryDate
      slot.periodLabel = deliveryBucketLabel(row.deliveryDate, bucket)
    }
  }
  return [...bag.values()].sort((a, b) => {
    const p = String(a.periodKey).localeCompare(String(b.periodKey))
    if (p) return p
    return String(a.productCode).localeCompare(String(b.productCode))
  })
}

export function summarizeOpenDemandsByItem() {
  const bag = new Map()
  for (const row of listSalesDemands({ openOnly: true })) {
    const key = row.itemId || row.productCode
    if (!bag.has(key)) {
      bag.set(key, {
        itemId: row.itemId,
        productCode: row.productCode,
        productName: row.productName,
        unit: row.unit || 'kg',
        remainingQty: 0,
        lineCount: 0,
        earliestDelivery: row.deliveryDate || '',
      })
    }
    const slot = bag.get(key)
    slot.remainingQty = roundNumber(slot.remainingQty + (Number(row.remainingQty) || 0), 3)
    slot.lineCount += 1
    if (row.deliveryDate && (!slot.earliestDelivery || row.deliveryDate < slot.earliestDelivery)) {
      slot.earliestDelivery = row.deliveryDate
    }
  }
  return [...bag.values()].sort((a, b) =>
    String(a.productCode).localeCompare(String(b.productCode)),
  )
}

/** 销售明细行 → 需求池纳入状态（无需求时 null）。 */
export function getDemandStatusForSalesLine(salesOrderId, salesLineId) {
  const row = (salesDemandPoolState.demands || []).find(
    (item) =>
      item.salesOrderId === salesOrderId &&
      item.salesLineId === salesLineId &&
      item.status !== DEMAND_STATUS.CANCELLED,
  )
  if (!row) return null
  refreshDemandStatus(row)
  return {
    status: row.status,
    label: DEMAND_STATUS_LABEL[row.status] || row.status,
    color: DEMAND_STATUS_COLOR[row.status] || 'default',
    demandId: row.id,
    qty: Number(row.qty) || 0,
    allocatedQty: Number(row.allocatedQty) || 0,
    remainingQty: Number(row.remainingQty) || 0,
  }
}

export function listOpenDemandIdsBySalesOrder(salesOrderId) {
  return listSalesDemands({ salesOrderId, openOnly: true }).map((row) => row.id)
}

/**
 * @param {string[]} demandIds
 * @param {Record<string, number>} [allocations] 本次纳入量；缺省则用全部剩余
 */
export function calcNetDemandForLines(demandIds = [], allocations) {
  const rows = demandIds.map((id) => getSalesDemand(id)).filter(Boolean)
  const takeOf = (row) => {
    if (allocations && Object.prototype.hasOwnProperty.call(allocations, row.id)) {
      const n = Number(allocations[row.id])
      if (!Number.isFinite(n) || n < 0) return 0
      return roundNumber(Math.min(n, Number(row.remainingQty) || 0), 3)
    }
    return roundNumber(Number(row.remainingQty) || 0, 3)
  }
  const demandQty = roundNumber(
    rows.reduce((s, row) => s + takeOf(row), 0),
    3,
  )
  const code = rows[0]?.productCode || ''
  const freeQty = code ? roundNumber(getFreeQtyByItemCode(code), 3) : 0
  const netOutputQty = roundNumber(Math.max(0, demandQty - freeQty), 3)
  const itemId = rows[0]?.itemId || ''
  const formula = itemId ? getActiveFormulaByItem(itemId) : null
  const yieldRate = Number(formula?.theoreticalYield) || 0
  const suggestFeedQty = yieldRate > 0 ? roundNumber(netOutputQty / yieldRate, 3) : netOutputQty
  return {
    rows,
    takeOf,
    allocations: Object.fromEntries(rows.map((row) => [row.id, takeOf(row)])),
    demandQty,
    freeQty,
    netOutputQty,
    formula,
    yieldRate,
    suggestFeedQty,
    itemId,
    productCode: code,
    productName: rows[0]?.productName || '',
    unit: rows[0]?.unit || 'kg',
  }
}

function mergeSourceRef(existing, orderNos = []) {
  const set = new Set(
    String(existing || '')
      .split(/[,，\s]+/)
      .map((s) => s.trim())
      .filter(Boolean),
  )
  orderNos.forEach((no) => {
    if (no) set.add(no)
  })
  return [...set].join(',')
}

/**
 * 把勾选需求合并到生产计划（新建或并入未开启计划）。
 * allocations: { [demandId]: qty } 本次纳入量，可小于剩余量以便拆到多张计划。
 */
export function mergeDemandsIntoFeedPlan({
  demandIds,
  allocations,
  mode = 'create',
  feedPlanId,
  formulaId,
  workCenterId,
  periodType = FEED_PLAN_PERIOD.WEEK,
  date,
  range,
  targetFeedQty,
  planName,
  splitTo,
  skipRestDays = true,
} = {}) {
  const calc = calcNetDemandForLines(demandIds, allocations)
  if (!calc.rows.length) throw new Error('请选择销售需求')
  if (calc.rows.some((row) => row.itemId !== calc.itemId)) {
    throw new Error('一次只能合并同一产品的需求')
  }
  if (!(calc.demandQty > 0)) throw new Error('本次纳入量须大于 0')
  const formula = formulaId ? getFormula(formulaId) : calc.formula
  if (!formula || formula.status !== 'active') {
    throw new Error('合并排产须选择该产品的生效配方；若尚无配方请先在配方管理中维护并发布')
  }
  if (formula.itemId !== calc.itemId) throw new Error('配方主产品与需求产品不一致')

  const feedQty = Number(targetFeedQty)
  if (!(feedQty > 0)) throw new Error('目标投料量须大于 0')

  const orderNos = [...new Set(calc.rows.map((row) => row.salesOrderNo).filter(Boolean))]
  const now = dayjs().format('YYYY-MM-DD HH:mm')
  let plan

  if (mode === 'merge') {
    plan = getFeedPlan(feedPlanId)
    if (!plan) throw new Error('目标生产计划不存在')
    if (resolveFeedPlanStatus(plan.id) !== FEED_PLAN_STATUS.OPEN) {
      throw new Error('只能并入未开启的生产计划')
    }
    if (plan.formulaId !== formula.id) throw new Error('目标计划配方不一致')
    if (String(plan.workCenterId || '') !== String(workCenterId || '').trim()) {
      throw new Error('目标计划工作中心不一致')
    }
    plan.targetQty = roundNumber((Number(plan.targetQty) || 0) + feedQty, 3)
    plan.theoreticalYield = Number(formula.theoreticalYield)
    plan.theoreticalOutput = theoreticalOutput(plan.targetQty, formula.theoreticalYield)
    plan.source = FEED_PLAN_SOURCE.SALES_ORDER
    plan.sourceRef = mergeSourceRef(plan.sourceRef, orderNos)
    plan.updatedAt = now
  } else {
    plan = saveFeedPlan(
      {
        periodType,
        date: date || calc.rows[0]?.deliveryDate || dayjs().format('YYYY-MM-DD'),
        range,
        formulaId: formula.id,
        workCenterId,
        targetQty: feedQty,
        source: FEED_PLAN_SOURCE.SALES_ORDER,
        sourceRef: orderNos.join(','),
        planName,
        splitTo,
        skipRestDays,
        remark: `销售需求合并：${orderNos.join('、')}`,
      },
      undefined,
    )
  }

  if (!Array.isArray(plan.demandLinks)) plan.demandLinks = []

  for (const demand of calc.rows) {
    const live = getSalesDemand(demand.id)
    if (!live || live.status === DEMAND_STATUS.CANCELLED) continue
    const take = calc.takeOf(live)
    if (!(take > 0)) continue
    live.allocatedQty = roundNumber((Number(live.allocatedQty) || 0) + take, 3)
    if (!Array.isArray(live.planLinks)) live.planLinks = []
    live.planLinks.push({
      feedPlanId: plan.id,
      planNo: plan.planNo,
      qty: take,
      at: now,
    })
    live.updatedAt = now
    refreshDemandStatus(live)

    plan.demandLinks.push({
      demandId: live.id,
      salesOrderId: live.salesOrderId,
      salesOrderNo: live.salesOrderNo,
      salesLineId: live.salesLineId,
      productCode: live.productCode,
      productName: live.productName,
      qty: take,
      at: now,
    })
  }

  const idx = feedPlanState.plans.findIndex((row) => row.id === plan.id)
  if (idx >= 0) feedPlanState.plans[idx] = { ...plan }

  return {
    plan,
    net: calc,
    expectedOutput: theoreticalOutput(feedQty, formula.theoreticalYield),
  }
}

export function listOpenFeedPlansForItem(itemId, workCenterId) {
  return (feedPlanState.plans || []).filter((row) => {
    if (row.itemId !== itemId) return false
    if (row.parentId) return false
    if (resolveFeedPlanStatus(row.id) !== FEED_PLAN_STATUS.OPEN) return false
    if (workCenterId != null && String(row.workCenterId || '') !== String(workCenterId || '')) {
      return false
    }
    return true
  })
}

export function listFeedPlansForSalesOrder(salesOrderId) {
  const demandIds = new Set(listDemandsBySalesOrder(salesOrderId).map((row) => row.id))
  const plans = []
  for (const plan of feedPlanState.plans || []) {
    const links = plan.demandLinks || []
    const hit = links.filter(
      (link) => link.salesOrderId === salesOrderId || demandIds.has(link.demandId),
    )
    if (!hit.length) continue
    const demandUnit =
      hit.map((link) => getSalesDemand(link.demandId)?.unit).find(Boolean) ||
      plan.unit ||
      plan.inventoryUnit ||
      ''
    plans.push({
      ...plan,
      unit: demandUnit,
      linkedQty: roundNumber(
        hit.reduce((s, link) => s + (Number(link.qty) || 0), 0),
        3,
      ),
    })
  }
  return plans
}

/** 供期间默认：按最早交期落到周/月。 */
export function suggestPeriodFromDemands(demandIds, periodType = FEED_PLAN_PERIOD.WEEK) {
  const rows = demandIds.map((id) => getSalesDemand(id)).filter(Boolean)
  const date =
    rows
      .map((row) => row.deliveryDate)
      .filter(Boolean)
      .sort()[0] || dayjs().format('YYYY-MM-DD')
  return buildFeedPlanPeriod(periodType, date)
}
