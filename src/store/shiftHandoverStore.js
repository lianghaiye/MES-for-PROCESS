import { reactive, watch } from 'vue'
import dayjs from 'dayjs'
import { persistJson } from '@/utils/safeStorage'
import { getUser } from '@/utils/auth'
import { itemLabel } from '@/store/processFormulaStore'
import { getWorkCenterById } from '@/store/workCenterStore'
import {
  SHIFT_LABEL,
  findShiftEnergyReport,
  resolveShiftRange,
} from '@/store/shiftEnergyReportStore'
import { resolveShiftReportTemplate } from '@/store/shiftReportTemplateStore'
import { BATCH_STATUS_LABEL, listTanks, tankLevelDetail } from '@/store/materialBatchStore'
import { CHECK_SHEET_CONCLUSION } from '@/mock/equipmentSeed'

export const SHIFT_HANDOVER_STORAGE_KEY = 'i_doms_shift_handovers'
const SEED_VERSION_KEY = 'i_doms_shift_handover_seed_v'
const SEED_VERSION = '1'

export const HANDOVER_STATUS = {
  DRAFT: 'draft',
  PENDING: 'pending',
  RECEIVED: 'received',
  REJECTED: 'rejected',
}

export const HANDOVER_STATUS_LABEL = {
  draft: '草稿',
  pending: '待接班',
  received: '已接班',
  rejected: '已退回',
}

export const HANDOVER_STATUS_COLOR = {
  draft: 'default',
  pending: 'processing',
  received: 'success',
  rejected: 'warning',
}

function currentOperator() {
  const user = getUser()
  return String(user?.displayName || user?.username || user?.name || 'admin')
}

function nowText() {
  return dayjs().format('YYYY-MM-DD HH:mm')
}

function newId(prefix = 'sho') {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`
}

function load() {
  try {
    const raw = localStorage.getItem(SHIFT_HANDOVER_STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed : null
  } catch {
    return null
  }
}

function currentStepName(order) {
  const confirmed = new Set(
    (order.confirmedSteps || []).map((step) =>
      Number(typeof step === 'object' ? step.stepNo : step),
    ),
  )
  const step = [...(order.routeSnapshot || [])]
    .filter((row) => row && row.enabledOnOrder !== false)
    .sort((a, b) => Number(a.stepNo) - Number(b.stepNo))
    .find((row) => !confirmed.has(Number(row.stepNo)))
  return step?.name || '—'
}

function matchWorkCenter(rowCenterId, workCenterId) {
  const want = String(workCenterId || '').trim()
  if (!want) return true
  return String(rowCenterId || '').trim() === want
}

function listOrdersSafe() {
  // eslint-disable-next-line global-require
  return require('@/store/batchInstructionStore').listBatchOrders() || []
}

function listQcSafe() {
  // eslint-disable-next-line global-require
  return require('@/store/qcTaskStore').listQcTasks() || []
}

function listPendingOutputsSafe() {
  // eslint-disable-next-line global-require
  return require('@/store/batchInstructionStore').listPendingDispositionOutputs() || []
}

function getOrderSafe(id) {
  // eslint-disable-next-line global-require
  return require('@/store/batchInstructionStore').getBatchOrder(id)
}

function inShiftRange(at, start, end) {
  const t = dayjs(at)
  if (!t.isValid()) return false
  return !t.isBefore(start) && t.isBefore(end)
}

function collectProcessParams(workCenterId, start, end) {
  const rows = []
  listOrdersSafe()
    .filter((order) => matchWorkCenter(order.workCenterId, workCenterId))
    .forEach((order) => {
      const actuals = order.paramActuals || []
      const maxRound = new Map()
      actuals.forEach((row) => {
        const stepNo = Number(row.stepNo)
        const round = Number(row.round) > 0 ? Number(row.round) : 1
        maxRound.set(stepNo, Math.max(maxRound.get(stepNo) || 0, round))
      })
      actuals.forEach((row) => {
        const stepNo = Number(row.stepNo)
        const round = Number(row.round) > 0 ? Number(row.round) : 1
        const latest = round === (maxRound.get(stepNo) || 1)
        const inShift = inShiftRange(row.at, start, end)
        if (!latest && !inShift) return
        if (order.status !== 'running' && !inShift) return
        const step = (order.routeSnapshot || []).find((item) => Number(item.stepNo) === stepNo)
        rows.push({
          key: `${order.id}-${stepNo}-${row.paramKey || row.key || row.name}-${round}`,
          batchNo: order.batchNo || '—',
          stepName: step?.name || `步骤${stepNo}`,
          name: row.name || row.key || '—',
          value: row.value,
          unit: row.unit || '',
          min: row.min,
          max: row.max,
          over: Boolean(row.over),
          round,
          at: row.at || '',
        })
      })
    })
  return rows.sort((a, b) => String(b.at).localeCompare(String(a.at)))
}

function collectTankLevels() {
  return (listTanks() || []).map((tank) => {
    const detail = tankLevelDetail(tank.id)
    return {
      id: tank.id,
      name: tank.name || tank.code || '—',
      kind: tank.kind === 'tank' ? '储罐' : '料仓',
      level: detail.level,
      capacity: detail.capacity,
      unit: detail.capacityUnit || tank.capacityUnit || '',
      missingDensity: Boolean(detail.missingDensity),
    }
  })
}

function isOpenCheckIssue(row) {
  if (row.lineStatus === '作废' || row.orderStatus === '已作废') return false
  const conclusion = String(row.sheetConclusion || '')
  if (conclusion === CHECK_SHEET_CONCLUSION.OK) return false
  if (
    conclusion === CHECK_SHEET_CONCLUSION.ABNORMAL ||
    conclusion === CHECK_SHEET_CONCLUSION.WATCH ||
    conclusion.startsWith('维修')
  ) {
    return true
  }
  return Boolean(row.affectProduction || row.severeAbnormal || row.markAsWatch)
}

function collectCheckIssues() {
  // eslint-disable-next-line global-require
  const equipment = require('@/store/equipmentStore')
  const lines = [
    ...(equipment.listInspectionTaskLines() || []),
    ...(equipment.listPatrolTaskLines() || []),
  ]
  return lines.filter(isOpenCheckIssue).map((row) => ({
    id: row.id,
    kind: row.bizScope === '巡检' ? '巡检' : '点检',
    orderNo: row.orderNo || '—',
    deviceName: row.deviceName || row.deviceCode || '—',
    conclusion: row.sheetConclusion || (row.markAsWatch ? '待观察' : '异常'),
    planDate: row.planDate || '',
  }))
}

/** 带出本工作中心当前执行事实，以及本班班报摘要。 */
export function collectHandoverFacts(date, shift, workCenterId) {
  const center = getWorkCenterById(workCenterId)
  const centerName = center?.name || ''
  const runningOrders = listOrdersSafe()
    .filter(
      (order) => order.status === 'running' && matchWorkCenter(order.workCenterId, workCenterId),
    )
    .map((order) => ({
      id: order.id,
      batchNo: order.batchNo || '—',
      productName: itemLabel(order.itemId) || order.formulaName || '—',
      currentStep: currentStepName(order),
    }))

  const runningBatchNos = new Set(runningOrders.map((row) => row.batchNo).filter(Boolean))
  const pendingQc = listQcSafe()
    .filter((task) => String(task.qcStatus || '') === '待质检')
    .filter((task) => {
      const scope = String(task.bizScope || '')
      if (scope && scope !== '生产过程检' && scope !== '成品检') return false
      const taskCenter = String(task.workCenterId || task.workCenter || '').trim()
      if (taskCenter) {
        return taskCenter === workCenterId || (centerName && taskCenter === centerName)
      }
      const batchNo = String(task.batchNo || task.workOrderNo || '').trim()
      return Boolean(batchNo && runningBatchNos.has(batchNo))
    })
    .map((task) => ({
      id: task.id,
      qcNo: task.qcNo || '—',
      itemName: task.itemName || itemLabel(task.itemId) || '—',
      assayType: task.assayType || task.assaySchemeName || task.bizScope || '—',
      qcStatus: task.qcStatus || '待质检',
    }))

  const pendingOutputs = listPendingOutputsSafe()
    .filter((row) => {
      const order = getOrderSafe(row.orderId)
      return matchWorkCenter(order?.workCenterId, workCenterId)
    })
    .map((row) => ({
      key: row.key,
      batchNo: row.batchNo || row.orderNo || '—',
      itemName: itemLabel(row.itemId) || '—',
      status: row.status,
      statusLabel: BATCH_STATUS_LABEL[row.status] || row.status || '—',
      qty: row.qty,
      unit: row.unit || '',
    }))

  const template = resolveShiftReportTemplate(null)
  const { start, end } = resolveShiftRange(date, shift, template)
  const processParams = collectProcessParams(workCenterId, start, end)
  const tankLevels = collectTankLevels()
  const checkIssues = collectCheckIssues()

  const report = findShiftEnergyReport(date, shift, workCenterId)
  const reportSummary = report
    ? {
        id: report.id,
        filled: true,
        feedTotalTon: report.feedTotalTon,
        outputTotalTon: report.outputTotalTon,
        electricityKwh: report.electricityKwh,
        steamTon: report.steamTon,
        downtimeHours: report.downtimeHours,
        downtimeReason: report.downtimeReason || '',
        reporter: report.reporter || '',
      }
    : { filled: false }

  return {
    collectedAt: nowText(),
    runningOrders,
    pendingQc,
    pendingOutputs,
    processParams,
    tankLevels,
    checkIssues,
    reportSummary,
  }
}

export function previousShiftSlot(date, shift) {
  const day = dayjs(date).format('YYYY-MM-DD')
  if (shift === 'night') return { date: day, shift: 'day' }
  return { date: dayjs(day).subtract(1, 'day').format('YYYY-MM-DD'), shift: 'night' }
}

function normalizeLeftover(row = {}) {
  const content = String(row.content || '').trim()
  if (!content) return null
  return {
    id: row.id || newId('lo'),
    content,
    owner: String(row.owner || '').trim(),
    dueText: String(row.dueText || '').trim(),
    status: row.status === 'closed' ? 'closed' : 'open',
    carriedFromId: row.carriedFromId || '',
    carriedShifts: Number(row.carriedShifts) || 0,
    closedAt: row.closedAt || '',
    closedBy: row.closedBy || '',
  }
}

function carryOpenLeftovers(workCenterId, date, shift) {
  const prev = previousShiftSlot(date, shift)
  const prevDoc = findShiftHandover(prev.date, prev.shift, workCenterId)
  if (!prevDoc || prevDoc.status !== HANDOVER_STATUS.RECEIVED) return []
  return (prevDoc.leftovers || [])
    .filter((row) => row.status !== 'closed')
    .map((row) => ({
      ...normalizeLeftover(row),
      id: newId('lo'),
      carriedFromId: row.id,
      carriedShifts: (Number(row.carriedShifts) || 0) + 1,
      status: 'open',
      closedAt: '',
      closedBy: '',
    }))
    .filter(Boolean)
}

function buildDocNo(date, shift, workCenterId) {
  const center = getWorkCenterById(workCenterId)
  const code = String(center?.code || workCenterId || 'WC')
    .replace(/[^A-Za-z0-9]/g, '')
    .slice(-6)
  const shiftCode = shift === 'night' ? 'N' : 'D'
  return `JJB${dayjs(date).format('YYYYMMDD')}${shiftCode}${code}`
}

function seedRows() {
  const yesterday = dayjs().subtract(1, 'day').format('YYYY-MM-DD')
  let facts = {
    collectedAt: `${yesterday} 19:40`,
    runningOrders: [],
    pendingQc: [],
    pendingOutputs: [],
    reportSummary: { filled: false },
  }
  try {
    facts = collectHandoverFacts(yesterday, 'night', 'wc-acid-1')
  } catch {
    /* 种子阶段业务 store 未就绪时用空快照 */
  }
  return [
    {
      id: 'sho-seed-prev-night',
      docNo: buildDocNo(yesterday, 'night', 'wc-acid-1'),
      date: yesterday,
      shift: 'night',
      workCenterId: 'wc-acid-1',
      workCenterName: getWorkCenterById('wc-acid-1')?.name || '酸浸一线',
      status: HANDOVER_STATUS.RECEIVED,
      facts,
      leftovers: [
        {
          id: 'lo-seed-1',
          content: '酸浸一线 2 号槽出口含量待复检，下一班先核对本班化验结果',
          owner: '班组长',
          dueText: '接班后 2 小时内',
          status: 'open',
          carriedFromId: '',
          carriedShifts: 0,
          closedAt: '',
          closedBy: '',
        },
      ],
      remark: '夜班已交，白班接班后跟进复检',
      conditionNote: '夜班工况平稳',
      alarmNote: '无',
      permitNote: '无',
      rejectReason: '',
      outgoingBy: '夜班班长',
      outgoingAt: `${yesterday} 20:05`,
      incomingBy: '白班班长',
      incomingAt: `${dayjs().format('YYYY-MM-DD')} 08:10`,
      createdAt: `${yesterday} 19:40`,
      createdBy: '夜班班长',
      updatedAt: `${dayjs().format('YYYY-MM-DD')} 08:10`,
      updatedBy: '白班班长',
    },
  ]
}

function ensureSeeded(list) {
  const versionOk = localStorage.getItem(SEED_VERSION_KEY) === SEED_VERSION
  if (versionOk && Array.isArray(list) && list.length) return list
  const seed = seedRows()
  persistJson(SHIFT_HANDOVER_STORAGE_KEY, seed)
  localStorage.setItem(SEED_VERSION_KEY, SEED_VERSION)
  return seed
}

export const shiftHandoverState = reactive({
  docs: ensureSeeded(load()),
})

watch(
  () => shiftHandoverState.docs,
  (list) => persistJson(SHIFT_HANDOVER_STORAGE_KEY, list),
  { deep: true },
)

export function listShiftHandovers({ dateFrom, dateTo, workCenterId, shift, status } = {}) {
  let rows = [...(shiftHandoverState.docs || [])]
  if (dateFrom) rows = rows.filter((row) => row.date >= dateFrom)
  if (dateTo) rows = rows.filter((row) => row.date <= dateTo)
  if (workCenterId) rows = rows.filter((row) => row.workCenterId === workCenterId)
  if (shift) rows = rows.filter((row) => row.shift === shift)
  if (status) rows = rows.filter((row) => row.status === status)
  return rows.sort((a, b) => {
    const d = String(b.date).localeCompare(String(a.date))
    if (d) return d
    if (a.shift !== b.shift) return a.shift === 'day' ? -1 : 1
    return String(a.workCenterName || '').localeCompare(String(b.workCenterName || ''), 'zh-CN')
  })
}

export function getShiftHandover(id) {
  return (shiftHandoverState.docs || []).find((row) => row.id === id) || null
}

export function findShiftHandover(date, shift, workCenterId) {
  const d = dayjs(date).format('YYYY-MM-DD')
  const centerId = String(workCenterId || '').trim()
  return (
    (shiftHandoverState.docs || []).find(
      (row) => row.date === d && row.shift === shift && String(row.workCenterId) === centerId,
    ) || null
  )
}

function assertEditable(row) {
  if (!row) throw new Error('交接班单不存在')
  if (row.status !== HANDOVER_STATUS.DRAFT && row.status !== HANDOVER_STATUS.REJECTED) {
    throw new Error('只有草稿或已退回的交接班可以修改')
  }
}

export function buildEmptyHandoverForm(workCenterId = 'wc-acid-1') {
  const date = dayjs().format('YYYY-MM-DD')
  const shift = dayjs().hour() >= 8 && dayjs().hour() < 20 ? 'day' : 'night'
  return {
    date,
    shift,
    workCenterId,
    leftovers: carryOpenLeftovers(workCenterId, date, shift),
    remark: '',
    conditionNote: '',
    alarmNote: '',
    permitNote: '',
    facts: collectHandoverFacts(date, shift, workCenterId),
  }
}

export function refreshHandoverFacts(form) {
  return collectHandoverFacts(form.date, form.shift, form.workCenterId)
}

export function saveShiftHandover(payload, id) {
  const date = dayjs(payload.date).format('YYYY-MM-DD')
  if (!dayjs(date).isValid()) throw new Error('请选择日期')
  const shift = payload.shift
  if (!SHIFT_LABEL[shift]) throw new Error('请选择班次')
  const workCenterId = String(payload.workCenterId || '').trim()
  const center = getWorkCenterById(workCenterId)
  if (!center) throw new Error('请选择工作中心')
  const leftovers = Array.isArray(payload.leftovers)
    ? payload.leftovers.map(normalizeLeftover).filter(Boolean)
    : []
  const facts = payload.facts || collectHandoverFacts(date, shift, workCenterId)
  const remark = String(payload.remark || '').trim()
  const conditionNote = String(payload.conditionNote || '').trim()
  const alarmNote = String(payload.alarmNote || '').trim()
  const permitNote = String(payload.permitNote || '').trim()
  const now = nowText()
  const operator = currentOperator()

  if (id) {
    const row = getShiftHandover(id)
    assertEditable(row)
    const conflict = findShiftHandover(date, shift, workCenterId)
    if (conflict && conflict.id !== id) throw new Error('该日该班该工作中心已有交接班单')
    Object.assign(row, {
      date,
      shift,
      workCenterId,
      workCenterName: center.name,
      leftovers,
      facts,
      remark,
      conditionNote,
      alarmNote,
      permitNote,
      updatedAt: now,
      updatedBy: operator,
    })
    return row
  }

  const conflict = findShiftHandover(date, shift, workCenterId)
  if (conflict) throw new Error('该日该班该工作中心已有交接班单，请打开原单')
  const row = {
    id: newId(),
    docNo: buildDocNo(date, shift, workCenterId),
    date,
    shift,
    workCenterId,
    workCenterName: center.name,
    status: HANDOVER_STATUS.DRAFT,
    leftovers: Array.isArray(payload.leftovers)
      ? leftovers
      : carryOpenLeftovers(workCenterId, date, shift),
    facts,
    remark,
    conditionNote,
    alarmNote,
    permitNote,
    rejectReason: '',
    outgoingBy: '',
    outgoingAt: '',
    incomingBy: '',
    incomingAt: '',
    createdAt: now,
    createdBy: operator,
    updatedAt: now,
    updatedBy: operator,
  }
  shiftHandoverState.docs.unshift(row)
  return row
}

export function submitShiftHandover(id) {
  const row = getShiftHandover(id)
  assertEditable(row)
  if (!String(row.conditionNote || '').trim()) throw new Error('请填写装置工况，无异常填「无」')
  if (!String(row.alarmNote || '').trim()) throw new Error('请填写报警，无报警填「无」')
  if (!String(row.permitNote || '').trim()) throw new Error('请填写作业许可，无许可填「无」')
  row.facts = collectHandoverFacts(row.date, row.shift, row.workCenterId)
  row.status = HANDOVER_STATUS.PENDING
  row.rejectReason = ''
  row.outgoingBy = currentOperator()
  row.outgoingAt = nowText()
  row.updatedAt = row.outgoingAt
  row.updatedBy = row.outgoingBy
  return row
}

export function receiveShiftHandover(id) {
  const row = getShiftHandover(id)
  if (!row) throw new Error('交接班单不存在')
  if (row.status !== HANDOVER_STATUS.PENDING) throw new Error('只有待接班的单据可以确认接班')
  row.status = HANDOVER_STATUS.RECEIVED
  row.incomingBy = currentOperator()
  row.incomingAt = nowText()
  row.updatedAt = row.incomingAt
  row.updatedBy = row.incomingBy
  return row
}

export function rejectShiftHandover(id, reason) {
  const row = getShiftHandover(id)
  if (!row) throw new Error('交接班单不存在')
  if (row.status !== HANDOVER_STATUS.PENDING) throw new Error('只有待接班的单据可以退回')
  const text = String(reason || '').trim()
  if (!text) throw new Error('请填写退回原因')
  row.status = HANDOVER_STATUS.REJECTED
  row.rejectReason = text
  row.incomingBy = currentOperator()
  row.incomingAt = nowText()
  row.updatedAt = row.incomingAt
  row.updatedBy = row.incomingBy
  return row
}

export function closeHandoverLeftover(id, leftoverId) {
  const row = getShiftHandover(id)
  if (!row) throw new Error('交接班单不存在')
  if (row.status !== HANDOVER_STATUS.RECEIVED) throw new Error('接班确认后才能关闭遗留事项')
  const item = (row.leftovers || []).find((entry) => entry.id === leftoverId)
  if (!item) throw new Error('遗留事项不存在')
  if (item.status === 'closed') return row
  item.status = 'closed'
  item.closedAt = nowText()
  item.closedBy = currentOperator()
  row.updatedAt = item.closedAt
  row.updatedBy = item.closedBy
  return row
}

export function deleteShiftHandover(id) {
  const row = getShiftHandover(id)
  if (!row) throw new Error('交接班单不存在')
  if (row.status !== HANDOVER_STATUS.DRAFT && row.status !== HANDOVER_STATUS.REJECTED) {
    throw new Error('只有草稿或已退回的交接班可以删除')
  }
  shiftHandoverState.docs = shiftHandoverState.docs.filter((item) => item.id !== id)
}
