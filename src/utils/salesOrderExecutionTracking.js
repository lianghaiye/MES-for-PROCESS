/**
 * 销售「订单执行跟踪」：按合同聚合销售订单大阶段（展示层，不落库）。
 * 对齐方案 docs/superpowers/specs/2026-12-03-sales-order-execution-tracking-design.md
 */
import dayjs from 'dayjs'
import {
  calcSalesLineAppliedShipQty,
  calcSalesLineAvailableQty,
  calcSalesLineShippedQty,
  calcSalesOrderShipProgressParts,
} from '@/utils/salesLineShipped'
import { isSalesOrderShipOverdue, resolveSalesOrderOverdueStatus } from '@/utils/salesOrderLineList'
import { normalizeSalesOrderProgressStatus, SALES_ORDER_STATUS } from '@/utils/salesOrderStatus'
import { resolveSalesOrderDisplayProgressStatus } from '@/store/salesPriceChangeStore'
import { resolveSalesOrderFulfillmentParts } from '@/utils/salesOrderFulfillmentStatus'
import { formatShipProgress } from '@/utils/deliveryLine'
import { workOrderState } from '@/store/workOrderStore'
import { assemblyWorkOrderState } from '@/store/assemblyWorkOrderStore'
import { purchaseOrderState } from '@/store/purchaseOrderStore'
import { outsourcingOrderState } from '@/store/outsourcingOrderStore'
import {
  isOutsourcingBusinessType,
  isPurchasedBusinessType,
  resolveLineBusinessType,
} from '@/utils/salesOrderBusiness'

/** 销售页默认五大阶段 */
export const EXEC_MAJOR_STAGES = [
  { key: 'design', label: '设计', detailKeys: ['design'] },
  { key: 'material', label: '备料', detailKeys: ['purchase', 'incomingQc', 'blankInbound'] },
  {
    key: 'produce',
    label: '生产',
    detailKeys: ['machining', 'processQc', 'semiInbound', 'assembly'],
  },
  { key: 'warehouse', label: '入库', detailKeys: ['fgQc', 'fgInbound'] },
  { key: 'ship', label: '发运', detailKeys: ['outbound'] },
]

/** 完整 11 段（抽屉可切换） */
export const EXEC_DETAIL_STAGES = [
  { key: 'design', label: '设计' },
  { key: 'purchase', label: '采购' },
  { key: 'incomingQc', label: '来料质检' },
  { key: 'blankInbound', label: '毛坯入库' },
  { key: 'machining', label: '生产加工' },
  { key: 'processQc', label: '工序质检' },
  { key: 'semiInbound', label: '半成品入库' },
  { key: 'assembly', label: '总装' },
  { key: 'fgQc', label: '产成品质检' },
  { key: 'fgInbound', label: '产成品入库' },
  { key: 'outbound', label: '出库发货' },
]

export const EXEC_NODE_STATUS = {
  NOT_STARTED: '未开始',
  DOING: '进行中',
  DONE: '已完成',
  BLOCKED: '阻塞/逾期',
  NA: '不适用',
}

export const EXEC_MAJOR_STAGE_OPTIONS = EXEC_MAJOR_STAGES.map((s) => ({
  label: s.label,
  value: s.key,
}))

/** 无合同号时的分组键与展示名 */
export const NO_CONTRACT_KEY = '__NO_CONTRACT__'
export const NO_CONTRACT_LABEL = '无合同'

function includesText(haystack, needle) {
  if (!needle) return true
  return String(haystack || '')
    .toLowerCase()
    .includes(String(needle).trim().toLowerCase())
}

function nodeStatusColor(status) {
  if (status === EXEC_NODE_STATUS.DONE) return 'success'
  if (status === EXEC_NODE_STATUS.DOING) return 'processing'
  if (status === EXEC_NODE_STATUS.BLOCKED) return 'error'
  if (status === EXEC_NODE_STATUS.NA) return 'default'
  return 'default'
}

export { nodeStatusColor as execNodeStatusColor }

/** 简易哈希：让不同订单 Mock 进度有差异 */
function hashId(id) {
  const s = String(id || '')
  let h = 0
  for (let i = 0; i < s.length; i += 1) h = (h * 31 + s.charCodeAt(i)) >>> 0
  return h
}

/**
 * 按订单状态推断「已完成到第几个明细阶段」的进度游标（0～11）。
 * 仅作展示聚合；无真实下游时用确定性 Mock，避免全站同一进度。
 */
function resolveDetailProgressCursor(order) {
  const progress = normalizeSalesOrderProgressStatus(order?.progressStatus)
  if (
    progress === SALES_ORDER_STATUS.DRAFT ||
    progress === SALES_ORDER_STATUS.PENDING ||
    progress === SALES_ORDER_STATUS.REJECTED
  ) {
    return 0
  }
  if (progress === SALES_ORDER_STATUS.VOIDED) {
    return 0
  }
  if (progress === SALES_ORDER_STATUS.COMPLETED) {
    return 11
  }

  const delivery = order?.deliveryStatus || '未发货'
  if (delivery === '已签收') return 11
  if (delivery === '已发货') return 11

  const apps = order?.deliveryApplications || []
  if (apps.length) {
    // 已申请发货：至少到发运进行中 → 明细游标 10 完成、11 进行
    return 10
  }

  // 有可发量说明成品侧大体就绪，仍可能未发
  const lines = order?.lineItems || []
  let avail = 0
  lines.forEach((line) => {
    avail += calcSalesLineAvailableQty(order, line)
  })
  const totalQty =
    Number(order?.totalQty) || lines.reduce((s, l) => s + (Number(l.salesQty ?? l.qty) || 0), 0)
  if (totalQty > 0 && avail <= 1e-9 && (Number(order?.totalIssuedQty) || 0) > 0) {
    return 11
  }

  // 进行中订单：用 id 哈希落在 2～9，模拟设计后～入库前
  const h = hashId(order?.id || order?.orderNo)
  return 2 + (h % 8)
}

/**
 * 各明细阶段默认负责人 / 工作中心（一期 Mock；后续可改为真实单据回填）
 * key → { owner, workCenter }
 */
const STAGE_OWNER_WORKCENTER = {
  design: { owner: '设计员·李工', workCenter: '技术中心' },
  purchase: { owner: '采购员·周敏', workCenter: '采购部' },
  incomingQc: { owner: '质检员·陈静', workCenter: '来料检组' },
  blankInbound: { owner: '仓管·刘强', workCenter: '毛坯仓' },
  machining: { owner: '班长·张伟', workCenter: '机加车间' },
  processQc: { owner: '质检员·赵磊', workCenter: '工序检组' },
  semiInbound: { owner: '仓管·刘强', workCenter: '半成品仓' },
  assembly: { owner: '总装主管·王磊', workCenter: '总装车间' },
  fgQc: { owner: '质检员·陈静', workCenter: '成品检组' },
  fgInbound: { owner: '仓管·孙悦', workCenter: '成品仓' },
  outbound: { owner: '跟单·赵六', workCenter: '发运组' },
}

/** 取阶段默认负责人/工作中心；未配置则用业务员兜底 */
function resolveStageOwnerWorkCenter(stageKey, order) {
  const preset = STAGE_OWNER_WORKCENTER[stageKey]
  if (preset) return { owner: preset.owner, workCenter: preset.workCenter }
  return {
    owner: order?.salesperson || '—',
    workCenter: '—',
  }
}

/**
 * 从销售单关联工单回填生产加工负责人/工作中心（有真实工单时优先）
 */
function resolveMachiningOwnerFromWorkOrders(order) {
  const orderNo = order?.orderNo
  const orderId = order?.id
  if (!orderNo && !orderId) return null
  const hits = (workOrderState.orders || []).filter((wo) => {
    if (orderId && wo.salesOrderId === orderId) return true
    if (!orderNo) return false
    const src = String(wo.sourceOrderNo || '')
    return src === orderNo || src.includes(orderNo)
  })
  const prefer = hits.find((wo) => String(wo.orderCategory || '').includes('生产')) || hits[0]
  if (!prefer) return null
  const owner = prefer.owner || prefer.personInCharge || ''
  const workCenter = prefer.workCenter || ''
  if (!owner && !workCenter) return null
  return {
    owner: owner || '—',
    workCenter: workCenter || '—',
  }
}

/**
 * 交期取值：优先指定销售明细行，否则整单最早行交期 / reminderDate
 * @param {object} order
 * @param {object} [line] 销售明细
 */
function resolveOrderEarliestDeliveryDate(order, line) {
  if (line?.deliveryDate) return String(line.deliveryDate)
  const dates = (order?.lineItems || [])
    .map((l) => l?.deliveryDate)
    .filter(Boolean)
    .sort()
  return dates[0] || order?.reminderDate || ''
}

/**
 * 节点阻塞原因/逾期天数 + 交期 vs 计划完成对比
 * （销售跟单视角：卡点与能否赶上交期；可按明细行交期计算）
 * @param {object} [line] 指定明细时用该行交期
 */
function resolveNodeBlockAndSchedule(order, nodeLike, overdueShip, line) {
  const deliveryRaw = resolveOrderEarliestDeliveryDate(order, line)
  const deliveryDate = deliveryRaw || '—'
  const planRaw = nodeLike?.planDate && nodeLike.planDate !== '—' ? String(nodeLike.planDate) : ''
  const today = dayjs().startOf('day')
  const delivery =
    deliveryRaw && dayjs(deliveryRaw).isValid() ? dayjs(deliveryRaw).startOf('day') : null
  const plan = planRaw && dayjs(planRaw).isValid() ? dayjs(planRaw).startOf('day') : null
  const status = nodeLike?.status
  const done = status === EXEC_NODE_STATUS.DONE || status === EXEC_NODE_STATUS.NA

  let overdueDays = null
  let blockReason = '—'

  if (!done) {
    if (status === EXEC_NODE_STATUS.BLOCKED) {
      blockReason =
        nodeLike?.summary && nodeLike.summary !== status ? String(nodeLike.summary) : '阶段阻塞'
      if (delivery && delivery.isBefore(today)) {
        overdueDays = today.diff(delivery, 'day')
        if (blockReason === '阶段阻塞') {
          blockReason = `交期已过 ${overdueDays} 天，本阶段未完成`
        }
      }
    } else if (overdueShip && status !== EXEC_NODE_STATUS.NOT_STARTED) {
      overdueDays = delivery ? Math.max(0, today.diff(delivery, 'day')) : null
      blockReason =
        overdueDays != null ? `交期已过 ${overdueDays} 天，本阶段未完成` : '交期已过，本阶段未完成'
    } else if (plan && plan.isBefore(today) && status === EXEC_NODE_STATUS.DOING) {
      overdueDays = today.diff(plan, 'day')
      blockReason = `已超计划日 ${overdueDays} 天`
    }
  }

  // 交期 vs 计划：计划相对交期的天数差（正=计划更晚，风险）
  let scheduleGapDays = null
  let scheduleHint = '—'
  if (delivery && plan) {
    scheduleGapDays = plan.diff(delivery, 'day')
    if (scheduleGapDays <= 0) scheduleHint = '计划不晚于交期，可赶上'
    else if (scheduleGapDays <= 3) scheduleHint = `计划晚于交期 ${scheduleGapDays} 天，偏紧`
    else scheduleHint = `计划晚于交期 ${scheduleGapDays} 天，可能赶不上`
  } else if (delivery && !done) {
    const remain = delivery.diff(today, 'day')
    if (remain < 0) {
      scheduleGapDays = -remain
      scheduleHint = `已过交期 ${-remain} 天`
    } else if (remain <= 3) scheduleHint = `距交期 ${remain} 天，偏紧`
    else scheduleHint = `距交期 ${remain} 天`
  }

  return {
    deliveryDate,
    blockReason,
    overdueDays,
    overdueDaysText: overdueDays == null ? '—' : `${overdueDays} 天`,
    scheduleGapDays,
    scheduleHint,
    scheduleCompareText:
      deliveryDate !== '—' && planRaw
        ? `交期 ${deliveryDate} / 计划 ${planRaw}`
        : deliveryDate !== '—'
          ? `交期 ${deliveryDate} / 计划 —`
          : '—',
  }
}

/** 把阻塞/交期对比字段挂到节点上（可选按销售明细行） */
function attachBlockAndSchedule(order, node, overdueShip, line) {
  const extra = resolveNodeBlockAndSchedule(order, node, overdueShip, line)
  return { ...node, ...extra }
}

/**
 * 按所选销售明细重算大阶段/子环节的交期对比与阻塞信息
 * （阶段状态仍按订单汇总；交期/卡点按产品行区分）
 */
export function applyLineContextToMajorNodes(majorNodes = [], order, line, overdueShip) {
  const shipOverdue = overdueShip ?? false
  return (majorNodes || []).map((maj) => {
    const children = (maj.children || []).map((c) =>
      attachBlockAndSchedule(order, c, shipOverdue, line),
    )
    return attachBlockAndSchedule(order, { ...maj, children }, shipOverdue, line)
  })
}

/**
 * 构造单个明细节点。
 * cursor：已完成段数（0～11）；下标小于 cursor 为已完成；等于 cursor 且未到 11 为进行中。
 */
function buildDetailNode(stageDef, cursor, order, overdueShip) {
  const idx = EXEC_DETAIL_STAGES.findIndex((s) => s.key === stageDef.key)
  let status = EXEC_NODE_STATUS.NOT_STARTED
  let planDate = ''
  let actualDate = ''
  let summary = ''

  if (cursor >= 11 || idx < cursor) {
    status = EXEC_NODE_STATUS.DONE
    actualDate = dayjs(order?.approvedAt || order?.documentDate || undefined)
      .add(idx + 1, 'day')
      .format('YYYY-MM-DD')
    summary = '已完成'
  } else if (idx === cursor) {
    status = EXEC_NODE_STATUS.DOING
    planDate = dayjs()
      .add(2 + idx, 'day')
      .format('YYYY-MM-DD')
    summary = '进行中'
  }

  // 发运段：用真实发货口径覆盖 Mock 游标
  if (stageDef.key === 'outbound') {
    const parts = resolveSalesOrderFulfillmentParts(order)
    if (parts[0] === '已签收' || parts[0] === '已发货') {
      status = EXEC_NODE_STATUS.DONE
      summary = parts.join(' / ')
    } else if (parts[0] !== '未发货') {
      status = overdueShip ? EXEC_NODE_STATUS.BLOCKED : EXEC_NODE_STATUS.DOING
      summary = parts.join(' / ')
    } else if (status === EXEC_NODE_STATUS.DOING || cursor >= 10) {
      status = overdueShip ? EXEC_NODE_STATUS.BLOCKED : EXEC_NODE_STATUS.DOING
      summary = overdueShip ? '逾期未发完' : '待发货'
    } else {
      status = EXEC_NODE_STATUS.NOT_STARTED
      summary = '未发货'
    }
  }

  let { owner, workCenter } = resolveStageOwnerWorkCenter(stageDef.key, order)
  // 生产加工：优先用工单上的负责人 / 工作中心
  if (stageDef.key === 'machining') {
    const fromWo = resolveMachiningOwnerFromWorkOrders(order)
    if (fromWo) {
      owner = fromWo.owner
      workCenter = fromWo.workCenter
    }
  }

  // 生产加工：附 Mock 工序（二次展开）
  let processes = null
  if (stageDef.key === 'machining') {
    processes = buildMockProcesses(status, { owner, workCenter })
  }

  const baseNode = {
    key: stageDef.key,
    label: stageDef.label,
    status,
    planDate: planDate || '—',
    actualDate: actualDate || '—',
    summary: summary || status,
    owner: owner || '—',
    workCenter: workCenter || '—',
    links: [],
    processes,
  }
  return attachBlockAndSchedule(order, baseNode, overdueShip)
}

/** Mock 工艺工序行（带负责人/工作中心） */
function buildMockProcesses(machiningStatus, meta = {}) {
  const owner = meta.owner || '—'
  const workCenter = meta.workCenter || '机加车间'
  const base = [
    { name: '下料', code: 'OP10', owner, workCenter },
    { name: '机加', code: 'OP20', owner, workCenter },
    { name: '焊接', code: 'OP30', owner, workCenter },
    { name: '试压', code: 'OP40', owner, workCenter },
  ]
  if (machiningStatus === EXEC_NODE_STATUS.NOT_STARTED) {
    return base.map((p) => ({
      ...p,
      status: EXEC_NODE_STATUS.NOT_STARTED,
      planEnd: '—',
      actualEnd: '—',
    }))
  }
  if (machiningStatus === EXEC_NODE_STATUS.DONE) {
    return base.map((p, i) => ({
      ...p,
      status: EXEC_NODE_STATUS.DONE,
      planEnd: dayjs()
        .subtract(10 - i, 'day')
        .format('YYYY-MM-DD'),
      actualEnd: dayjs()
        .subtract(9 - i, 'day')
        .format('YYYY-MM-DD'),
    }))
  }
  // 进行中：前两道完成，第三道进行
  return base.map((p, i) => {
    if (i < 2) {
      return {
        ...p,
        status: EXEC_NODE_STATUS.DONE,
        planEnd: dayjs()
          .subtract(4 - i, 'day')
          .format('YYYY-MM-DD'),
        actualEnd: dayjs()
          .subtract(3 - i, 'day')
          .format('YYYY-MM-DD'),
      }
    }
    if (i === 2) {
      return {
        ...p,
        status: EXEC_NODE_STATUS.DOING,
        planEnd: dayjs().add(2, 'day').format('YYYY-MM-DD'),
        actualEnd: '—',
      }
    }
    return {
      ...p,
      status: EXEC_NODE_STATUS.NOT_STARTED,
      planEnd: dayjs().add(5, 'day').format('YYYY-MM-DD'),
      actualEnd: '—',
    }
  })
}

/** 由明细节点汇总大阶段状态 */
function rollupMajorStatus(detailNodes, detailKeys) {
  const nodes = detailKeys.map((k) => detailNodes.find((n) => n.key === k)).filter(Boolean)
  if (!nodes.length) return EXEC_NODE_STATUS.NA
  if (nodes.every((n) => n.status === EXEC_NODE_STATUS.DONE)) return EXEC_NODE_STATUS.DONE
  if (nodes.some((n) => n.status === EXEC_NODE_STATUS.BLOCKED)) return EXEC_NODE_STATUS.BLOCKED
  if (
    nodes.some((n) => n.status === EXEC_NODE_STATUS.DOING || n.status === EXEC_NODE_STATUS.DONE)
  ) {
    return EXEC_NODE_STATUS.DOING
  }
  return EXEC_NODE_STATUS.NOT_STARTED
}

/**
 * 单张销售订单的执行跟踪快照
 * @param {object} order
 */
export function buildSalesOrderExecutionSnapshot(order) {
  if (!order) return null
  const overdueShip = isSalesOrderShipOverdue(order)
  const overdueStatus = resolveSalesOrderOverdueStatus(order)
  const cursor = resolveDetailProgressCursor(order)
  const detailNodes = EXEC_DETAIL_STAGES.map((def) =>
    buildDetailNode(def, cursor, order, overdueShip),
  )

  const majorNodes = EXEC_MAJOR_STAGES.map((maj) => {
    const status = rollupMajorStatus(detailNodes, maj.detailKeys)
    const children = detailNodes.filter((n) => maj.detailKeys.includes(n.key))
    let planDate = '—'
    let actualDate = '—'
    const doing = children.find((c) => c.status === EXEC_NODE_STATUS.DOING)
    const lastDone = [...children].reverse().find((c) => c.status === EXEC_NODE_STATUS.DONE)
    if (doing?.planDate && doing.planDate !== '—') planDate = doing.planDate
    else if (lastDone?.actualDate && lastDone.actualDate !== '—') actualDate = lastDone.actualDate
    // 大阶段负责人/工作中心：优先进行中子环节，否则取首个有值的子环节
    const ownerSrc = doing || children.find((c) => c.owner && c.owner !== '—') || children[0]
    const majorBase = {
      key: maj.key,
      label: maj.label,
      status,
      planDate,
      actualDate,
      summary: status,
      owner: ownerSrc?.owner || '—',
      workCenter: ownerSrc?.workCenter || '—',
      detailKeys: maj.detailKeys,
      children,
    }
    return attachBlockAndSchedule(order, majorBase, overdueShip)
  })

  // 当前大阶段：第一个未完成；全完成则「已完成」
  let currentMajorKey = 'design'
  let currentMajorLabel = '设计'
  const firstOpen = majorNodes.find(
    (n) => n.status !== EXEC_NODE_STATUS.DONE && n.status !== EXEC_NODE_STATUS.NA,
  )
  if (!firstOpen) {
    currentMajorKey = 'done'
    currentMajorLabel = '已完成'
  } else {
    currentMajorKey = firstOpen.key
    currentMajorLabel = firstOpen.label
  }

  const doneMajorCount = majorNodes.filter((n) => n.status === EXEC_NODE_STATUS.DONE).length
  const majorProgressText = `${doneMajorCount}/${majorNodes.length}`

  // 预计完工：生产大阶段计划日
  const produceNode = majorNodes.find((n) => n.key === 'produce')
  let expectedCompleteDate = '—'
  if (produceNode?.status === EXEC_NODE_STATUS.DONE) {
    expectedCompleteDate = produceNode.actualDate !== '—' ? produceNode.actualDate : '—'
  } else if (produceNode?.planDate && produceNode.planDate !== '—') {
    expectedCompleteDate = produceNode.planDate
  }

  // 预计可发：优先成品入库完成日，否则预计完工+1
  const fgInbound = detailNodes.find((n) => n.key === 'fgInbound')
  let expectedShipDate = '—'
  if (fgInbound?.status === EXEC_NODE_STATUS.DONE && fgInbound.actualDate !== '—') {
    expectedShipDate = fgInbound.actualDate
  } else if (expectedCompleteDate !== '—') {
    expectedShipDate = dayjs(expectedCompleteDate).add(1, 'day').format('YYYY-MM-DD')
  }

  const shipParts = calcSalesOrderShipProgressParts(order)
  const shipProgressText = formatShipProgress(
    shipParts.confirmedOutboundQty,
    shipParts.appliedShipQty,
    shipParts.orderQty,
  )

  const lines = order.lineItems || []
  const productSummary = lines
    .slice(0, 2)
    .map((l) => l.productName || l.itemName || l.productCode || '')
    .filter(Boolean)
    .join('、')
  const more = lines.length > 2 ? ` 等${lines.length}项` : ''

  // 阻塞一句话
  let blockHint = ''
  if (overdueShip) blockHint = '交期已过仍未发齐'
  else if (currentMajorKey === 'design') blockHint = '设计未闭环'
  else if (currentMajorKey === 'material') blockHint = '备料未完成'
  else if (currentMajorKey === 'produce') blockHint = '生产未完成'
  else if (currentMajorKey === 'warehouse') blockHint = '待成品入库'
  else if (currentMajorKey === 'ship') blockHint = '待发运'

  const displayProgress = resolveSalesOrderDisplayProgressStatus(order)

  return {
    orderId: order.id,
    orderNo: order.orderNo || '',
    contractNo: String(order.contractNo || '').trim(),
    customerName: order.customerName || '',
    salesperson: order.salesperson || '',
    deliveryDate:
      lines
        .map((l) => l.deliveryDate)
        .filter(Boolean)
        .sort()[0] ||
      order.reminderDate ||
      '',
    reminderDate: order.reminderDate || '',
    totalQty: Number(order.totalQty) || 0,
    productSummary: productSummary ? `${productSummary}${more}` : '—',
    displayProgressStatus: displayProgress,
    overdue: overdueShip,
    overdueStatus,
    currentMajorKey,
    currentMajorLabel,
    majorProgressText,
    expectedCompleteDate,
    expectedShipDate,
    shipProgressText,
    blockHint,
    majorNodes,
    detailNodes,
    order,
  }
}

/**
 * 按合同分组
 * @param {object[]} orders
 */
export function buildContractExecutionRows(orders = []) {
  const map = new Map()
  for (const order of orders || []) {
    const snap = buildSalesOrderExecutionSnapshot(order)
    if (!snap) continue
    // 草稿/作废等可不进跟踪：仍纳入，便于「未完成」筛选；关闭态可筛掉
    const progress = normalizeSalesOrderProgressStatus(order.progressStatus)
    // 未审/作废不进执行跟踪列表
    if (
      progress === SALES_ORDER_STATUS.DRAFT ||
      progress === SALES_ORDER_STATUS.PENDING ||
      progress === SALES_ORDER_STATUS.REJECTED ||
      progress === SALES_ORDER_STATUS.VOIDED
    ) {
      continue
    }

    const rawContract = snap.contractNo
    const contractKey = rawContract || NO_CONTRACT_KEY
    const contractLabel = rawContract || NO_CONTRACT_LABEL
    if (!map.has(contractKey)) {
      map.set(contractKey, {
        rowKey: `contract-${contractKey}`,
        contractKey,
        contractNo: contractLabel,
        customerName: snap.customerName,
        salesperson: snap.salesperson,
        orders: [],
      })
    }
    const group = map.get(contractKey)
    group.orders.push(snap)
    if (!group.customerName) group.customerName = snap.customerName
    if (!group.salesperson) group.salesperson = snap.salesperson
  }

  const rows = []
  for (const group of map.values()) {
    const snaps = group.orders
    // 合同当前阶段 = 最落后（大阶段顺序）
    const stageRank = (key) => {
      if (key === 'done') return 99
      const i = EXEC_MAJOR_STAGES.findIndex((s) => s.key === key)
      return i < 0 ? 0 : i
    }
    const lag = snaps.reduce((a, b) =>
      stageRank(a.currentMajorKey) <= stageRank(b.currentMajorKey) ? a : b,
    )
    const shipDates = snaps
      .map((s) => s.expectedShipDate)
      .filter((d) => d && d !== '—')
      .sort()
    const deliveryDates = snaps
      .map((s) => s.deliveryDate)
      .filter(Boolean)
      .sort()
    const overdue = snaps.some((s) => s.overdue)
    const doneOrders = snaps.filter((s) => s.currentMajorKey === 'done').length

    rows.push({
      ...group,
      orderCount: snaps.length,
      currentMajorKey: lag.currentMajorKey,
      currentMajorLabel: lag.currentMajorLabel,
      majorProgressText: `${doneOrders}/${snaps.length}`,
      expectedShipDate: shipDates[0] || '—',
      deliveryDate: deliveryDates[0] || '',
      overdue,
      overdueStatus: overdue ? '逾期' : '未逾期',
      // 子表数据
      children: snaps.map((s) => ({
        ...s,
        rowKey: `order-${s.orderId}`,
      })),
    })
  }

  // 有合同在前，无合同在后；同组按合同号
  rows.sort((a, b) => {
    if (a.contractKey === NO_CONTRACT_KEY) return 1
    if (b.contractKey === NO_CONTRACT_KEY) return -1
    return String(a.contractNo).localeCompare(String(b.contractNo), 'zh-CN')
  })
  return rows
}

/** 筛选合同行 */
export function filterContractExecutionRows(rows = [], filters = {}) {
  const f = filters || {}
  return (rows || []).filter((row) => {
    if (f.contractNo && !includesText(row.contractNo, f.contractNo)) return false
    if (f.customerName && row.customerName !== f.customerName) return false
    if (f.salesperson && row.salesperson !== f.salesperson) return false
    if (f.currentMajorKey && row.currentMajorKey !== f.currentMajorKey) return false
    if (f.overdueOnly && !row.overdue) return false
    if (f.scope === 'open' && row.currentMajorKey === 'done') return false
    if (f.scope === 'overdue' && !row.overdue) return false

    if (f.salesOrderNo) {
      const hit = (row.children || []).some((c) => includesText(c.orderNo, f.salesOrderNo))
      if (!hit) return false
    }
    if (f.deliveryDateRange?.length === 2) {
      const [a, b] = f.deliveryDateRange
      const d = row.deliveryDate
      if (!d || d < a || d > b) {
        // 任一子单落在区间也算
        const childHit = (row.children || []).some((c) => {
          const cd = c.deliveryDate
          return cd && cd >= a && cd <= b
        })
        if (!childHit) return false
      }
    }
    return true
  })
}

/** 统计卡（随筛选后的合同行） */
export function summarizeContractExecutionRows(rows = []) {
  const list = rows || []
  let designPending = 0
  let producing = 0
  let shipPending = 0
  let overdue = 0
  let unfinished = 0
  list.forEach((row) => {
    if (row.overdue) overdue += 1
    if (row.currentMajorKey !== 'done') unfinished += 1
    if (row.currentMajorKey === 'design') designPending += 1
    if (row.currentMajorKey === 'produce') producing += 1
    if (row.currentMajorKey === 'ship') shipPending += 1
  })
  return {
    unfinishedContracts: unfinished,
    overdueContracts: overdue,
    designPending,
    producing,
    shipPending,
    totalContracts: list.length,
  }
}

/** 按销售单号找到所在合同行（详情跳转；兼容合同分组行） */
export function findContractRowBySalesOrderNo(rows = [], salesOrderNo) {
  const no = String(salesOrderNo || '').trim()
  if (!no) return null
  const hit = (rows || []).find((row) => {
    if ((row.children || []).some((c) => c.orderNo === no)) return true
    return row.orderNo === no
  })
  if (!hit) return null
  // 明细扁平行：聚合同合同下订单快照，供全过程抽屉使用
  if (!hit.children && hit.contractKey) {
    const snaps = []
    const seen = new Set()
    for (const r of rows || []) {
      if (r.contractKey !== hit.contractKey) continue
      if (seen.has(r.orderId)) continue
      seen.add(r.orderId)
      if (r.orderSnapshot) snaps.push(r.orderSnapshot)
    }
    return {
      contractNo: hit.contractNo,
      contractKey: hit.contractKey,
      children: snaps,
    }
  }
  return hit
}

/** 文本是否匹配销售单号（含包含关系，兼容历史 Mock） */
function matchesSalesOrderNo(value, orderNo) {
  if (!value || !orderNo) return false
  const v = String(value)
  return v === orderNo || v.includes(orderNo) || orderNo.includes(v)
}

/**
 * 单据物料是否就是销售明细产品本身（非整机 BOM 下级件）
 * 只比编码 / 名称 / productId，不因同 salesLineId 就把下级件算进来
 */
function isDirectSalesLineProduct(doc, salesLine) {
  if (!doc || !salesLine) return false
  const lineCode = String(salesLine.productCode || salesLine.itemCode || '')
    .trim()
    .toLowerCase()
  const lineName = String(salesLine.productName || salesLine.itemName || '')
    .trim()
    .toLowerCase()
  const lineProductId = String(salesLine.productId || '').trim()
  const docCode = String(
    doc.materialCode || doc.productCode || doc.itemCode || doc.inventoryCode || '',
  )
    .trim()
    .toLowerCase()
  const docName = String(doc.productName || doc.itemName || '')
    .trim()
    .toLowerCase()
  const docProductId = String(doc.productId || '').trim()
  if (lineProductId && docProductId && lineProductId === docProductId) return true
  if (lineCode && docCode && lineCode === docCode) return true
  if (lineName && docName && lineName === docName) return true
  return false
}

function sameSalesOrderDoc(doc, order) {
  if (!doc || !order) return false
  const orderNo = order.orderNo
  const orderId = order.id
  if (orderId && (doc.salesOrderId === orderId || doc.sourceSalesOrderId === orderId)) return true
  return (
    matchesSalesOrderNo(doc.sourceOrderNo, orderNo) ||
    matchesSalesOrderNo(doc.salesOrderNo, orderNo)
  )
}

function pushRelatedDoc(docs, seen, kind, kindLabel, docNo, status) {
  const no = String(docNo || '').trim()
  if (!no) return
  const key = `${kind}:${no}`
  if (seen.has(key)) return
  seen.add(key)
  docs.push({
    kind,
    kindLabel,
    docNo: no,
    status: status || '—',
  })
}

/** 外购销售：主产品对应采购订单 */
function collectPurchaseDocsForLine(order, line, docs, seen) {
  for (const po of purchaseOrderState.orders || []) {
    if (!matchesSalesOrderNo(po.salesOrderNo, order.orderNo)) continue
    const poLines = Array.isArray(po.lineItems) ? po.lineItems : []
    const hit = poLines.length
      ? poLines.some((pl) => isDirectSalesLineProduct(pl, line))
      : isDirectSalesLineProduct(po, line) ||
        (Array.isArray(order.lineItems) && order.lineItems.length === 1)
    if (!hit) continue
    pushRelatedDoc(docs, seen, 'purchase', '采购', po.orderNo || po.poNo, po.status)
  }
}

/** 外协销售：主产品对应外协订单；无单时回落外协工单 */
function collectOutsourcingDocsForLine(order, line, docs, seen) {
  const lineId = String(line.id || '')
  for (const oo of outsourcingOrderState.orders || []) {
    if (!sameSalesOrderDoc(oo, order)) continue
    const ooLines = Array.isArray(oo.lineItems) ? oo.lineItems : []
    let hit = false
    if (ooLines.length) {
      hit = ooLines.some(
        (ol) =>
          (lineId && String(ol.salesLineId || ol.sourceSalesLineId || '') === lineId) ||
          isDirectSalesLineProduct(ol, line),
      )
    } else {
      hit =
        isDirectSalesLineProduct(oo, line) ||
        (Array.isArray(order.lineItems) && order.lineItems.length === 1)
    }
    if (!hit) continue
    pushRelatedDoc(docs, seen, 'outsourcing', '外协', oo.orderNo, oo.status)
  }
  if (docs.length) return
  // 无外协采购订单时，展示销售直出的外协工单
  for (const wo of workOrderState.orders || []) {
    if (!sameSalesOrderDoc(wo, order)) continue
    if (String(wo.orderCategory || '') !== '外协工单') continue
    if (lineId && wo.salesLineId && String(wo.salesLineId) !== lineId) continue
    if (!isDirectSalesLineProduct(wo, line)) continue
    pushRelatedDoc(docs, seen, 'workOrder', '外协工单', wo.code || wo.orderNo, wo.status)
  }
}

/**
 * 自产/定制：只展示主产品「一张」主工单
 * 有总装工单优先总装（整机）；否则生产/维修工单。不并排生产+总装，避免列表像一产品两单。
 */
function collectProduceDocsForLine(order, line, docs, seen) {
  const lineId = String(line.id || '')
  const assemblyHits = []
  for (const wo of assemblyWorkOrderState.orders || []) {
    if (!sameSalesOrderDoc(wo, order)) continue
    if (lineId && wo.salesLineId && String(wo.salesLineId) !== lineId) continue
    if (!isDirectSalesLineProduct(wo, line)) continue
    assemblyHits.push(wo)
  }
  if (assemblyHits.length) {
    for (const wo of assemblyHits) {
      pushRelatedDoc(docs, seen, 'assembly', '总装工单', wo.code || wo.orderNo, wo.status)
    }
    return
  }

  for (const wo of workOrderState.orders || []) {
    if (!sameSalesOrderDoc(wo, order)) continue
    if (lineId && wo.salesLineId && String(wo.salesLineId) !== lineId) continue
    if (!isDirectSalesLineProduct(wo, line)) continue
    const cat = String(wo.orderCategory || '')
    // 外协工单归外协路径；BOM 下级件生产工单已被产品对齐排除
    if (cat.includes('外协')) continue
    const kindLabel = cat.includes('维修') ? '维修工单' : '工单'
    pushRelatedDoc(docs, seen, 'workOrder', kindLabel, wo.code || wo.orderNo, wo.status)
  }
}

/**
 * 销售明细主产品关联单据：按业务类型择一路径展示
 * - 外购销售 → 采购订单
 * - 外协销售 → 外协订单（或外协工单）
 * - 自产/定制/其它 → 总装优先，否则生产/维修工单
 * 不含 BOM 下级件展开单据
 */
export function resolveSalesLineDownstreamDocs(order, line) {
  if (!order || !line) return []
  const docs = []
  const seen = new Set()
  const biz = resolveLineBusinessType(line, order)

  if (isPurchasedBusinessType(biz)) {
    collectPurchaseDocsForLine(order, line, docs, seen)
    return docs
  }
  if (isOutsourcingBusinessType(biz)) {
    collectOutsourcingDocsForLine(order, line, docs, seen)
    return docs
  }
  collectProduceDocsForLine(order, line, docs, seen)
  return docs
}

/**
 * 从关联单据取计划完成日（工单计划结束 / 采购交期 / 外协计划结束）
 * @returns {string[]} YYYY-MM-DD
 */
function collectRelatedDocPlanDates(order, line, relatedDocs = []) {
  const dates = []
  const pushDate = (v) => {
    const s = String(v || '').trim()
    if (s && s !== '—' && dayjs(s).isValid()) dates.push(dayjs(s).format('YYYY-MM-DD'))
  }

  for (const doc of relatedDocs || []) {
    if (doc.kind === 'purchase') {
      const po = (purchaseOrderState.orders || []).find(
        (o) => String(o.orderNo || o.poNo || '') === String(doc.docNo),
      )
      if (!po) continue
      const poLine = (po.lineItems || []).find((pl) => isDirectSalesLineProduct(pl, line))
      pushDate(poLine?.deliveryDate)
      pushDate(po.deliveryDate)
      continue
    }
    if (doc.kind === 'outsourcing') {
      const oo = (outsourcingOrderState.orders || []).find(
        (o) => String(o.orderNo || '') === String(doc.docNo),
      )
      if (!oo) continue
      pushDate(oo.planEndDate)
      pushDate(oo.planDate)
      continue
    }
    // 生产 / 外协 / 维修 / 总装工单：取 planDateRange 结束日
    const fromWo = (workOrderState.orders || []).find(
      (wo) => String(wo.code || wo.orderNo || '') === String(doc.docNo),
    )
    const fromAsm = (assemblyWorkOrderState.orders || []).find(
      (wo) => String(wo.code || wo.orderNo || '') === String(doc.docNo),
    )
    const wo = fromWo || fromAsm
    if (!wo) continue
    const rangeEnd = Array.isArray(wo.planDateRange) ? wo.planDateRange[1] : ''
    pushDate(rangeEnd)
    pushDate(wo.planEndDate)
    pushDate(wo.planDate)
  }
  return dates
}

/**
 * 销售明细预计完成时间：优先关联单据计划日（取最晚），否则回落明细交期
 */
export function resolveSalesLineExpectedCompleteDate(order, line, relatedDocs) {
  const fromDocs = collectRelatedDocPlanDates(order, line, relatedDocs)
  if (fromDocs.length) {
    return fromDocs.sort()[fromDocs.length - 1]
  }
  const lineDate = String(line?.deliveryDate || line?.expectedCompleteDate || '').trim()
  if (lineDate && lineDate !== '—' && dayjs(lineDate).isValid()) {
    return dayjs(lineDate).format('YYYY-MM-DD')
  }
  return '—'
}

/**
 * 明细视图扁平行：合同 → 销售订单 → 销售明细（一行一物料）
 * 合同/订单公共字段带在每行上，列表用 rowSpan 合并
 */
export function flattenExecutionLineRows(orders = []) {
  const contractRows = buildContractExecutionRows(orders)
  const flat = []
  for (const contract of contractRows) {
    for (const snap of contract.children || []) {
      const order = snap.order
      const lines = Array.isArray(order?.lineItems) ? order.lineItems : []
      const lineList = lines.length
        ? lines
        : [
            {
              id: `${snap.orderId}-empty`,
              productName: '—',
              productCode: '—',
              specModel: '—',
              material: '—',
              salesQty: null,
              qty: null,
              deliveryDate: '',
            },
          ]
      lineList.forEach((line, idx) => {
        const salesQty = Number(line.salesQty ?? line.qty)
        // 行发货进度：已确认出库 / 未出库占用 / 行销售数量
        const lineShipped = calcSalesLineShippedQty(order, line)
        const lineApplied = calcSalesLineAppliedShipQty(order, line)
        const lineOrderQty = Number.isFinite(salesQty) ? salesQty : 0
        const relatedDocs = resolveSalesLineDownstreamDocs(order, line)
        // 预计完成时间按明细：跟关联单据/行交期走，不合并订单单元格
        const expectedCompleteDate = resolveSalesLineExpectedCompleteDate(order, line, relatedDocs)
        flat.push({
          rowKey: `${snap.orderId}-${line.id || idx}`,
          // 合同级（合并）：仅身份信息，不再展示合同阶段/进度/逾期
          contractKey: contract.contractKey,
          contractNo: contract.contractNo,
          customerName: contract.customerName || snap.customerName,
          contractOrderCount: contract.orderCount,
          contractMajorKey: contract.currentMajorKey,
          contractMajorLabel: contract.currentMajorLabel,
          contractOverdue: contract.overdue,
          // 订单级（合并）：阶段与预计可发等
          orderId: snap.orderId,
          orderNo: snap.orderNo,
          salesperson: snap.salesperson,
          orderMajorKey: snap.currentMajorKey,
          orderMajorLabel: snap.currentMajorLabel,
          orderProgressText: snap.majorProgressText,
          expectedShipDate: snap.expectedShipDate,
          blockHint: snap.blockHint,
          orderOverdue: snap.overdue,
          orderOverdueStatus: snap.overdueStatus,
          orderSnapshot: snap,
          // 明细级：产品 + 关联单据 + 行预计完成 + 行发货进度
          lineId: line.id || `${idx}`,
          productName: line.productName || line.itemName || '—',
          productCode: line.productCode || line.itemCode || '—',
          specModel: line.specModel || '—',
          material: line.material || '—',
          salesQty: Number.isFinite(salesQty) ? salesQty : null,
          unit: line.unit || '',
          lineDeliveryDate: line.deliveryDate || '—',
          relatedDocs,
          relatedDocsText: relatedDocs.length
            ? relatedDocs.map((d) => `${d.kindLabel}${d.docNo}·${d.status}`).join('；')
            : '—',
          expectedCompleteDate,
          shipProgressText: formatShipProgress(lineShipped, lineApplied, lineOrderQty),
        })
      })
    }
  }
  return flat
}

/** 筛选明细扁平行 */
export function filterExecutionLineRows(rows = [], filters = {}) {
  const f = filters || {}
  return (rows || []).filter((row) => {
    if (f.contractNo && !includesText(row.contractNo, f.contractNo)) return false
    if (f.salesOrderNo && !includesText(row.orderNo, f.salesOrderNo)) return false
    if (f.customerName && row.customerName !== f.customerName) return false
    if (f.salesperson && row.salesperson !== f.salesperson) return false
    // 阶段：合同最落后阶段 或 本单阶段命中均可
    if (f.currentMajorKey) {
      const hit =
        row.contractMajorKey === f.currentMajorKey || row.orderMajorKey === f.currentMajorKey
      if (!hit) return false
    }
    if (f.overdueOnly && !row.contractOverdue && !row.orderOverdue) return false
    if (f.scope === 'open' && row.contractMajorKey === 'done') return false
    if (f.scope === 'overdue' && !row.contractOverdue) return false
    if (f.deliveryDateRange?.length === 2) {
      const [a, b] = f.deliveryDateRange
      const d = row.lineDeliveryDate
      if (!d || d === '—' || d < a || d > b) return false
    }
    return true
  })
}

/** 按合同去重统计（明细行上的合同字段） */
export function summarizeExecutionLineRows(rows = []) {
  const seen = new Map()
  for (const row of rows || []) {
    if (seen.has(row.contractKey)) continue
    seen.set(row.contractKey, row)
  }
  return summarizeContractExecutionRows(
    [...seen.values()].map((r) => ({
      overdue: r.contractOverdue,
      currentMajorKey: r.contractMajorKey,
    })),
  )
}
