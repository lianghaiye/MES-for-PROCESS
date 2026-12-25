import { reactive, watch } from 'vue'
import dayjs from 'dayjs'
import { persistJson } from '@/utils/safeStorage'
import { getUser } from '@/utils/auth'
import { roundNumber } from '@/utils/numberFormat'
import { itemLabel } from '@/store/processFormulaStore'
import { getWorkCenterById } from '@/store/workCenterStore'
import {
  DEFAULT_SHIFT_WINDOWS,
  enabledSections,
  getShiftReportTemplate,
  resolveShiftReportTemplate,
} from '@/store/shiftReportTemplateStore'

export const SHIFT_ENERGY_REPORT_STORAGE_KEY = 'i_doms_shift_energy_reports'
const REPORT_SEED_VERSION_KEY = 'i_doms_shift_report_seed_v'
/** v5：班报与交接合成一张单。 */
const REPORT_SEED_VERSION = '5'
const HANDOVER_MERGE_KEY = 'i_doms_shift_report_handover_merged'
const HANDOVER_STORAGE_KEY = 'i_doms_shift_handovers'

export const SHIFT_REPORT_STATUS = {
  DRAFT: 'draft',
  PENDING: 'pending',
  RECEIVED: 'received',
  REJECTED: 'rejected',
}

export const SHIFT_REPORT_STATUS_LABEL = {
  draft: '草稿',
  pending: '待接班',
  received: '已接班',
  rejected: '已退回',
}

export const SHIFT_REPORT_STATUS_COLOR = {
  draft: 'default',
  pending: 'processing',
  received: 'success',
  rejected: 'warning',
}

export const SHIFT_OPTIONS = [
  { value: 'day', label: '白班' },
  { value: 'night', label: '夜班' },
]

export const SHIFT_LABEL = Object.fromEntries(SHIFT_OPTIONS.map((row) => [row.value, row.label]))

export const WORKSHOP_OPTIONS = [
  { value: 'acid_leach', label: '酸浸车间' },
  { value: 'water_leach', label: '水浸车间' },
  { value: 'evaporation', label: '蒸发浓缩(MVR)' },
  { value: 'precip', label: '除杂沉锂' },
  { value: 'packaging', label: '成品包装' },
]

export const WORKSHOP_LABEL = Object.fromEntries(
  WORKSHOP_OPTIONS.map((row) => [row.value, row.label]),
)

function currentOperator() {
  const user = getUser()
  return String(user?.displayName || user?.username || user?.name || 'admin')
}

function normalizeNum(val) {
  if (val === '' || val == null) return null
  const n = Number(val)
  return Number.isFinite(n) ? n : null
}

function sumQty(rows) {
  return roundNumber(
    (rows || []).reduce((acc, row) => acc + (Number(row.qty) || 0), 0),
    3,
  )
}

function listFeedsSafe() {
  // eslint-disable-next-line global-require
  return require('@/store/batchInstructionStore').listFeeds() || []
}

function listOutputsSafe() {
  // eslint-disable-next-line global-require
  return require('@/store/batchInstructionStore').listOutputs() || []
}

function listQcTasksSafe() {
  // eslint-disable-next-line global-require
  return require('@/store/qcTaskStore').listQcTasks() || []
}

export function resolveShiftRange(date, shift, template) {
  const windows = template?.shiftWindows || DEFAULT_SHIFT_WINDOWS
  const win = windows[shift] || DEFAULT_SHIFT_WINDOWS[shift] || DEFAULT_SHIFT_WINDOWS.day
  const day = dayjs(date).format('YYYY-MM-DD')
  const start = dayjs(`${day} ${win.start}`)
  let end = dayjs(`${day} ${win.end}`)
  if (!end.isAfter(start)) end = end.add(1, 'day')
  return {
    start,
    end,
    startText: start.format('YYYY-MM-DD HH:mm'),
    endText: end.format('YYYY-MM-DD HH:mm'),
  }
}

function inShiftRange(at, start, end) {
  const t = dayjs(at)
  if (!t.isValid()) return false
  return !t.isBefore(start) && t.isBefore(end)
}

function matchWorkCenter(rowCenterId, filterCenterId) {
  const want = String(filterCenterId || '').trim()
  if (!want) return true
  return String(rowCenterId || '').trim() === want
}

/** 当班投料按物料合并（可按工作中心过滤）。 */
export function aggregateFeedsForShift(date, shift, { templateId, workCenterId } = {}) {
  const template = templateId
    ? getShiftReportTemplate(templateId)
    : resolveShiftReportTemplate(null)
  const { start, end } = resolveShiftRange(date, shift, template)
  const map = new Map()
  for (const feed of listFeedsSafe()) {
    if (!inShiftRange(feed.at, start, end)) continue
    if (!matchWorkCenter(feed.workCenterId, workCenterId)) continue
    const itemId = feed.itemId || ''
    const name = itemLabel(itemId) || feed.itemName || itemId || '未知名物料'
    const key = itemId || name
    const prev = map.get(key) || {
      itemId,
      name,
      qty: 0,
      unit: 't',
      source: 'auto',
      feedCount: 0,
    }
    prev.qty = roundNumber(prev.qty + (Number(feed.qty) || 0), 3)
    prev.feedCount += 1
    map.set(key, prev)
  }
  return [...map.values()].sort((a, b) => String(a.name).localeCompare(String(b.name), 'zh-CN'))
}

/** 当班产出按物料合并（可按工作中心过滤）。 */
export function aggregateOutputsForShift(date, shift, { templateId, workCenterId } = {}) {
  const template = templateId
    ? getShiftReportTemplate(templateId)
    : resolveShiftReportTemplate(null)
  const { start, end } = resolveShiftRange(date, shift, template)
  const map = new Map()
  for (const out of listOutputsSafe()) {
    if (!inShiftRange(out.at, start, end)) continue
    if (!matchWorkCenter(out.workCenterId, workCenterId)) continue
    const itemId = out.itemId || ''
    const name = itemLabel(itemId) || out.itemName || itemId || '未知名物料'
    const key = `${itemId || name}::${out.role || ''}`
    const prev = map.get(key) || {
      itemId,
      name,
      role: out.role || '',
      qty: 0,
      unit: 't',
      source: 'auto',
      outputCount: 0,
    }
    prev.qty = roundNumber(prev.qty + (Number(out.qty) || 0), 3)
    prev.outputCount += 1
    map.set(key, prev)
  }
  return [...map.values()].sort((a, b) => String(a.name).localeCompare(String(b.name), 'zh-CN'))
}

/** 当班化验任务（按检验完成时间，无则用创建时间；可按工作中心过滤）。 */
export function aggregateAssaysForShift(date, shift, { templateId, workCenterId } = {}) {
  const template = templateId
    ? getShiftReportTemplate(templateId)
    : resolveShiftReportTemplate(null)
  const { start, end } = resolveShiftRange(date, shift, template)
  const centerName = workCenterId ? getWorkCenterById(workCenterId)?.name || '' : ''
  const rows = []
  for (const task of listQcTasksSafe()) {
    const at = task.inspectedAt || task.updatedAt || task.createdAt
    if (!inShiftRange(at, start, end)) continue
    if (workCenterId) {
      const taskCenter = String(task.workCenterId || task.workCenter || '').trim()
      // 已挂工作中心的化验单必须匹配；未挂的仍纳入本班，避免一期漏数
      if (taskCenter && taskCenter !== workCenterId && !(centerName && taskCenter === centerName)) {
        continue
      }
    }
    rows.push({
      id: task.id,
      qcNo: task.qcNo || '',
      itemName: task.itemName || itemLabel(task.itemId) || '—',
      assayType: task.assayType || task.assaySchemeName || task.bizScope || '—',
      qcStatus: task.qcStatus || '—',
      qcResult: task.qcResult || '',
      inspector: task.inspector || '',
      at: at ? dayjs(at).format('YYYY-MM-DD HH:mm') : '',
      source: 'auto',
    })
  }
  return rows.sort((a, b) => String(b.at).localeCompare(String(a.at)))
}

export function buildEmptyReportForm(workCenterId = 'wc-acid-1', template) {
  const tpl = template || resolveShiftReportTemplate(null)
  const textValues = {}
  for (const sec of enabledSections(tpl)) {
    if (sec.type === 'text' && sec.textKey) textValues[sec.textKey] = ''
  }
  return {
    date: dayjs(),
    shift: 'night',
    workCenterId,
    workshop: '',
    templateId: tpl?.id || '',
    plannedCount: null,
    actualCount: null,
    feedRows: [],
    outputRows: [],
    assayRows: [],
    feedAutoSyncedAt: '',
    outputAutoSyncedAt: '',
    assayAutoSyncedAt: '',
    electricityKwh: null,
    steamTon: null,
    downtimeHours: null,
    downtimeReason: '',
    textValues,
  }
}

function normalizeQtyRows(rows, { withRole = false } = {}) {
  if (!Array.isArray(rows)) return []
  return rows
    .map((row) => {
      const name = String(row.name || '').trim()
      if (!name && !row.itemId) return null
      const qty = normalizeNum(row.qty)
      const base = {
        itemId: row.itemId || '',
        name: name || itemLabel(row.itemId) || '—',
        qty: qty == null ? 0 : roundNumber(qty, 3),
        unit: String(row.unit || 't').trim() || 't',
        source: row.source === 'manual' ? 'manual' : 'auto',
      }
      if (withRole) base.role = row.role || ''
      return base
    })
    .filter(Boolean)
}

function normalizeAssayRows(rows) {
  if (!Array.isArray(rows)) return []
  return rows.map((row) => ({
    id: row.id || '',
    qcNo: row.qcNo || '',
    itemName: row.itemName || '—',
    assayType: row.assayType || '—',
    qcStatus: row.qcStatus || '—',
    qcResult: row.qcResult || '',
    inspector: row.inspector || '',
    at: row.at || '',
    source: row.source === 'manual' ? 'manual' : 'auto',
  }))
}

function resolveWorkCenterMeta(workCenterId, fallbackName = '') {
  const center = getWorkCenterById(workCenterId)
  return {
    workCenterId: String(workCenterId || '').trim(),
    workCenterName: center?.name || String(fallbackName || '').trim(),
  }
}

function emptyFacts() {
  return {
    collectedAt: '',
    runningOrders: [],
    pendingQc: [],
    pendingOutputs: [],
    processParams: [],
    tankLevels: [],
    checkIssues: [],
  }
}

function normalizeLeftover(row = {}) {
  const content = String(row.content || '').trim()
  if (!content) return null
  return {
    id: row.id || `lo-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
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

function normalizeStoredRow(row) {
  if (!row || typeof row !== 'object') return row
  const meta = resolveWorkCenterMeta(row.workCenterId, row.workCenterName)
  const status = SHIFT_REPORT_STATUS_LABEL[row.status] ? row.status : SHIFT_REPORT_STATUS.DRAFT
  return {
    ...row,
    ...meta,
    workshop: row.workshop || '',
    templateId: row.templateId || '',
    plannedCount: row.plannedCount ?? null,
    actualCount: row.actualCount ?? null,
    feedRows: Array.isArray(row.feedRows) ? row.feedRows : [],
    outputRows: Array.isArray(row.outputRows) ? row.outputRows : [],
    assayRows: Array.isArray(row.assayRows) ? row.assayRows : [],
    feedAutoSyncedAt: row.feedAutoSyncedAt || '',
    outputAutoSyncedAt: row.outputAutoSyncedAt || '',
    assayAutoSyncedAt: row.assayAutoSyncedAt || '',
    textValues: row.textValues && typeof row.textValues === 'object' ? row.textValues : {},
    electricityKwh: row.electricityKwh ?? 0,
    steamTon: row.steamTon ?? 0,
    downtimeHours: row.downtimeHours ?? 0,
    downtimeReason: String(row.downtimeReason || ''),
    abnormalities: String(row.abnormalities || row.textValues?.abnormalities || ''),
    remark: String(row.remark || row.textValues?.remark || ''),
    status,
    conditionNote: String(row.conditionNote || ''),
    alarmNote: String(row.alarmNote || ''),
    permitNote: String(row.permitNote || ''),
    leftovers: Array.isArray(row.leftovers)
      ? row.leftovers.map(normalizeLeftover).filter(Boolean)
      : [],
    facts: row.facts && typeof row.facts === 'object' ? row.facts : emptyFacts(),
    rejectReason: String(row.rejectReason || ''),
    outgoingBy: String(row.outgoingBy || ''),
    outgoingAt: String(row.outgoingAt || ''),
    incomingBy: String(row.incomingBy || ''),
    incomingAt: String(row.incomingAt || ''),
  }
}

function collectShiftFacts(date, shift, workCenterId) {
  try {
    // eslint-disable-next-line global-require
    const facts = require('@/store/shiftHandoverStore').collectHandoverFacts(
      date,
      shift,
      workCenterId,
    )
    return {
      collectedAt: facts.collectedAt || '',
      runningOrders: facts.runningOrders || [],
      pendingQc: facts.pendingQc || [],
      pendingOutputs: facts.pendingOutputs || [],
      processParams: facts.processParams || [],
      tankLevels: facts.tankLevels || [],
      checkIssues: facts.checkIssues || [],
    }
  } catch {
    return emptyFacts()
  }
}

export function previousShiftSlot(date, shift) {
  const day = dayjs(date).format('YYYY-MM-DD')
  if (shift === 'night') return { date: day, shift: 'day' }
  return { date: dayjs(day).subtract(1, 'day').format('YYYY-MM-DD'), shift: 'night' }
}

function carryOpenLeftovers(workCenterId, date, shift, reports) {
  const prev = previousShiftSlot(date, shift)
  const prevDoc = (reports || []).find(
    (row) =>
      row.date === prev.date &&
      row.shift === prev.shift &&
      String(row.workCenterId) === String(workCenterId),
  )
  if (!prevDoc || prevDoc.status !== SHIFT_REPORT_STATUS.RECEIVED) return []
  return (prevDoc.leftovers || [])
    .filter((row) => row.status !== 'closed')
    .map((row) => ({
      ...normalizeLeftover(row),
      id: `lo-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      carriedFromId: row.id,
      carriedShifts: (Number(row.carriedShifts) || 0) + 1,
      status: 'open',
      closedAt: '',
      closedBy: '',
    }))
    .filter(Boolean)
}

function mergeLegacyHandovers(reports) {
  if (localStorage.getItem(HANDOVER_MERGE_KEY) === '1') return reports
  let docs = []
  try {
    const parsed = JSON.parse(localStorage.getItem(HANDOVER_STORAGE_KEY) || '[]')
    docs = Array.isArray(parsed) ? parsed : []
  } catch {
    docs = []
  }
  docs.forEach((doc) => {
    if (!doc?.date || !doc?.shift || !doc?.workCenterId) return
    const existing = reports.find(
      (row) =>
        row.date === doc.date &&
        row.shift === doc.shift &&
        String(row.workCenterId) === String(doc.workCenterId),
    )
    const patch = {
      status: SHIFT_REPORT_STATUS_LABEL[doc.status] ? doc.status : SHIFT_REPORT_STATUS.DRAFT,
      conditionNote: doc.conditionNote || '',
      alarmNote: doc.alarmNote || '',
      permitNote: doc.permitNote || '',
      leftovers: doc.leftovers || [],
      facts: doc.facts || emptyFacts(),
      rejectReason: doc.rejectReason || '',
      outgoingBy: doc.outgoingBy || '',
      outgoingAt: doc.outgoingAt || '',
      incomingBy: doc.incomingBy || '',
      incomingAt: doc.incomingAt || '',
      remark: doc.remark || existing?.remark || '',
    }
    if (existing) {
      Object.assign(existing, patch)
      return
    }
    reports.unshift(
      normalizeStoredRow({
        id: doc.id || `ser-${Date.now()}`,
        date: doc.date,
        shift: doc.shift,
        workCenterId: doc.workCenterId,
        workCenterName: doc.workCenterName || '',
        reporter: doc.outgoingBy || doc.createdBy || '',
        createdAt: doc.createdAt || '',
        updatedAt: doc.updatedAt || '',
        updatedBy: doc.updatedBy || '',
        source: 'handover-merge',
        ...patch,
      }),
    )
  })
  localStorage.setItem(HANDOVER_MERGE_KEY, '1')
  return reports
}

function buildDemoReports() {
  const now = dayjs().format('YYYY-MM-DD HH:mm')
  return [
    {
      id: 'ser-demo-mvr-20251014-night',
      date: '2025-10-14',
      shift: 'night',
      workCenterId: 'wc-mvr',
      workCenterName: '蒸发浓缩',
      workshop: 'evaporation',
      templateId: 'tpl-mvr',
      plannedCount: 2,
      actualCount: 2,
      feedRows: [],
      outputRows: [
        { itemId: '', name: '母液浓缩液', role: 'main', qty: 16, unit: '方', source: 'manual' },
      ],
      assayRows: [],
      feedAutoSyncedAt: '',
      outputAutoSyncedAt: '',
      assayAutoSyncedAt: '',
      electricityKwh: 1860,
      steamTon: 12.5,
      downtimeHours: 0,
      downtimeReason: '',
      textValues: { abnormalities: '', remark: '00:00 开机；进料约 253 方，蒸发约 160 方' },
      abnormalities: '',
      remark: '00:00 开机；进料约 253 方，蒸发约 160 方',
      feedTotalTon: 0,
      outputTotalTon: 16,
      reporter: '王杏',
      createdAt: now,
      updatedAt: now,
      updatedBy: '王杏',
      source: 'demo',
      status: SHIFT_REPORT_STATUS.DRAFT,
    },
    {
      id: 'ser-demo-acid-20251014-night',
      date: '2025-10-14',
      shift: 'night',
      workCenterId: 'wc-acid-1',
      workCenterName: '酸浸一线',
      workshop: 'acid_leach',
      templateId: 'tpl-acid',
      plannedCount: 10,
      actualCount: 10,
      feedRows: [
        { itemId: '', name: '瑞麒', qty: 42, unit: 't', source: 'manual' },
        { itemId: '', name: '黄渣', qty: 28, unit: 't', source: 'manual' },
      ],
      outputRows: [
        { itemId: '', name: '精卤', role: 'main', qty: 102, unit: '方', source: 'manual' },
      ],
      assayRows: [
        {
          id: 'demo-qc-1',
          qcNo: 'ZJ-DEMO-001',
          itemName: '精卤',
          assayType: '中控取样',
          qcStatus: '已完成',
          qcResult: '合格',
          inspector: '化验室',
          at: '2025-10-15 06:20',
          source: 'manual',
        },
      ],
      feedAutoSyncedAt: '',
      outputAutoSyncedAt: '',
      assayAutoSyncedAt: '',
      electricityKwh: 920,
      steamTon: 0,
      downtimeHours: 2,
      downtimeReason: '5-2 搅拌机变频器更换',
      textValues: {
        abnormalities: '5#浆化槽搅拌机变频器烧毁已更换；加酸管阀门漏酸已更换。',
        remark: '',
      },
      abnormalities: '5#浆化槽搅拌机变频器烧毁已更换；加酸管阀门漏酸已更换。',
      remark: '',
      feedTotalTon: 70,
      outputTotalTon: 102,
      reporter: '闵勇',
      createdAt: now,
      updatedAt: '2025-10-15 08:10',
      updatedBy: '闵勇',
      source: 'demo',
      status: SHIFT_REPORT_STATUS.DRAFT,
    },
  ]
}

function load() {
  try {
    const raw = localStorage.getItem(SHIFT_ENERGY_REPORT_STORAGE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed.map(normalizeStoredRow) : []
  } catch {
    return []
  }
}

function ensureSeeded(list) {
  const versionOk = localStorage.getItem(REPORT_SEED_VERSION_KEY) === REPORT_SEED_VERSION
  const rows = versionOk && Array.isArray(list) && list.length ? list : buildDemoReports()
  const merged = mergeLegacyHandovers(rows.map(normalizeStoredRow))
  persistJson(SHIFT_ENERGY_REPORT_STORAGE_KEY, merged)
  localStorage.setItem(REPORT_SEED_VERSION_KEY, REPORT_SEED_VERSION)
  return merged
}

export const shiftEnergyReportState = reactive({
  reports: ensureSeeded(load()),
})

watch(
  () => shiftEnergyReportState.reports,
  (list) => persistJson(SHIFT_ENERGY_REPORT_STORAGE_KEY, list),
  { deep: true },
)

function newId() {
  return `ser-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
}

function assertPayload(payload) {
  const date = String(payload.date || '').trim()
  if (!dayjs(date).isValid()) throw new Error('请选择日期')
  const shift = payload.shift
  if (!SHIFT_LABEL[shift]) throw new Error('请选择班次')
  const workCenterId = String(payload.workCenterId || '').trim()
  if (!workCenterId) throw new Error('请选择工作中心')
  const center = getWorkCenterById(workCenterId)
  if (!center) throw new Error('工作中心不存在或已停用')
  const workCenterName = center.name || ''
  const workshop = String(payload.workshop || '').trim()

  const template =
    (payload.templateId && getShiftReportTemplate(payload.templateId)) ||
    resolveShiftReportTemplate(workshop || null)
  if (!template) throw new Error('请先配置交班模板')

  const plannedCount = normalizeNum(payload.plannedCount)
  const actualCount = normalizeNum(payload.actualCount)
  if (plannedCount != null && plannedCount < 0) throw new Error('应到人数不能为负')
  if (actualCount != null && actualCount < 0) throw new Error('实到人数不能为负')

  const electricityKwh = normalizeNum(payload.electricityKwh)
  const steamTon = normalizeNum(payload.steamTon)
  const downtimeHours = normalizeNum(payload.downtimeHours)
  if (electricityKwh != null && electricityKwh < 0) throw new Error('用电量不能为负')
  if (steamTon != null && steamTon < 0) throw new Error('蒸汽用量不能为负')
  if (downtimeHours != null && downtimeHours < 0) throw new Error('故障停时不能为负')

  const feedRows = normalizeQtyRows(payload.feedRows)
  const outputRows = normalizeQtyRows(payload.outputRows, { withRole: true })
  const assayRows = normalizeAssayRows(payload.assayRows)
  const textValues = { ...(payload.textValues || {}) }
  const downtimeReason = String(payload.downtimeReason || '').trim()
  const abnormalities = String(textValues.abnormalities ?? payload.abnormalities ?? '').trim()
  const remark = String(textValues.remark ?? payload.remark ?? '').trim()
  textValues.abnormalities = abnormalities
  textValues.remark = remark

  const hasAttendance = plannedCount != null || actualCount != null
  const hasFeed = feedRows.some((r) => r.qty > 0)
  const hasOut = outputRows.some((r) => r.qty > 0)
  const hasAssay = assayRows.length > 0
  const hasEnergy =
    (electricityKwh != null && electricityKwh > 0) ||
    (steamTon != null && steamTon > 0) ||
    (downtimeHours != null && downtimeHours > 0)
  const hasText = Boolean(abnormalities || remark || downtimeReason)
  const hasHandover = Boolean(
    String(payload.conditionNote || '').trim() ||
    String(payload.alarmNote || '').trim() ||
    String(payload.permitNote || '').trim() ||
    (Array.isArray(payload.leftovers) &&
      payload.leftovers.some((row) => String(row.content || '').trim())),
  )

  if (
    !hasAttendance &&
    !hasFeed &&
    !hasOut &&
    !hasAssay &&
    !hasEnergy &&
    !hasText &&
    !hasHandover
  ) {
    throw new Error('请至少同步投料/产出/化验，或填写能耗、停时、异常、工况中的一项')
  }

  return {
    date: dayjs(date).format('YYYY-MM-DD'),
    shift,
    workCenterId,
    workCenterName,
    workshop,
    templateId: template.id,
    plannedCount: plannedCount == null ? null : Math.round(plannedCount),
    actualCount: actualCount == null ? null : Math.round(actualCount),
    feedRows,
    outputRows,
    assayRows,
    feedAutoSyncedAt: String(payload.feedAutoSyncedAt || '').trim(),
    outputAutoSyncedAt: String(payload.outputAutoSyncedAt || '').trim(),
    assayAutoSyncedAt: String(payload.assayAutoSyncedAt || '').trim(),
    electricityKwh: electricityKwh == null ? 0 : roundNumber(electricityKwh, 2),
    steamTon: steamTon == null ? 0 : roundNumber(steamTon, 3),
    downtimeHours: downtimeHours == null ? 0 : roundNumber(downtimeHours, 2),
    downtimeReason,
    textValues,
    abnormalities,
    remark,
    feedTotalTon: sumQty(feedRows),
    outputTotalTon: sumQty(outputRows),
    conditionNote: String(payload.conditionNote || '').trim(),
    alarmNote: String(payload.alarmNote || '').trim(),
    permitNote: String(payload.permitNote || '').trim(),
    leftovers: Array.isArray(payload.leftovers)
      ? payload.leftovers.map(normalizeLeftover).filter(Boolean)
      : [],
    facts: payload.facts && typeof payload.facts === 'object' ? payload.facts : emptyFacts(),
  }
}

export function listShiftEnergyReports({
  dateFrom,
  dateTo,
  workCenterId,
  workshop,
  shift,
  status,
  keyword,
} = {}) {
  let rows = [...(shiftEnergyReportState.reports || [])]
  if (dateFrom) rows = rows.filter((row) => row.date >= dateFrom)
  if (dateTo) rows = rows.filter((row) => row.date <= dateTo)
  if (workCenterId) rows = rows.filter((row) => row.workCenterId === workCenterId)
  if (workshop) rows = rows.filter((row) => row.workshop === workshop)
  if (shift) rows = rows.filter((row) => row.shift === shift)
  if (status) rows = rows.filter((row) => row.status === status)
  const kw = String(keyword || '')
    .trim()
    .toLowerCase()
  if (kw) {
    rows = rows.filter((row) => {
      const blob = [
        row.workCenterName,
        WORKSHOP_LABEL[row.workshop],
        SHIFT_LABEL[row.shift],
        row.reporter,
        row.downtimeReason,
        row.abnormalities,
        row.remark,
      ]
        .join(' ')
        .toLowerCase()
      return blob.includes(kw)
    })
  }
  return rows.sort((a, b) => {
    const d = String(b.date).localeCompare(String(a.date))
    if (d) return d
    if (a.shift !== b.shift) return a.shift === 'day' ? -1 : 1
    return String(a.workCenterName || a.workshop).localeCompare(
      String(b.workCenterName || b.workshop),
      'zh-CN',
    )
  })
}

export function getShiftEnergyReport(id) {
  return (shiftEnergyReportState.reports || []).find((row) => row.id === id) || null
}

/** 唯一键：日期 + 班次 + 工作中心。兼容旧数据无 workCenterId 时回退车间。 */
export function findShiftEnergyReport(date, shift, workCenterId, workshop) {
  const d = dayjs(date).format('YYYY-MM-DD')
  const centerId = String(workCenterId || '').trim()
  return (
    (shiftEnergyReportState.reports || []).find((row) => {
      if (row.date !== d || row.shift !== shift) return false
      if (centerId) return String(row.workCenterId || '') === centerId
      if (workshop) return row.workshop === workshop
      return false
    }) || null
  )
}

export function saveShiftEnergyReport(payload, id) {
  const draft = assertPayload(payload)
  const now = dayjs().format('YYYY-MM-DD HH:mm')
  const operator = currentOperator()

  if (id) {
    const row = getShiftEnergyReport(id)
    if (!row) throw new Error('记录不存在')
    assertEditable(row)
    const conflict = findShiftEnergyReport(draft.date, draft.shift, draft.workCenterId)
    if (conflict && conflict.id !== id) {
      throw new Error('该日该班该工作中心已有填报，请直接编辑原记录')
    }
    Object.assign(row, draft, {
      status: row.status || SHIFT_REPORT_STATUS.DRAFT,
      updatedAt: now,
      updatedBy: operator,
    })
    return row
  }

  const existing = findShiftEnergyReport(draft.date, draft.shift, draft.workCenterId)
  if (existing) {
    assertEditable(existing)
    Object.assign(existing, draft, {
      status: existing.status || SHIFT_REPORT_STATUS.DRAFT,
      updatedAt: now,
      updatedBy: operator,
    })
    return existing
  }

  const row = {
    id: newId(),
    ...draft,
    status: SHIFT_REPORT_STATUS.DRAFT,
    leftovers: Array.isArray(payload.leftovers)
      ? draft.leftovers
      : carryOpenLeftovers(
          draft.workCenterId,
          draft.date,
          draft.shift,
          shiftEnergyReportState.reports,
        ),
    facts:
      payload.facts && typeof payload.facts === 'object'
        ? payload.facts
        : collectShiftFacts(draft.date, draft.shift, draft.workCenterId),
    rejectReason: '',
    outgoingBy: '',
    outgoingAt: '',
    incomingBy: '',
    incomingAt: '',
    reporter: operator,
    createdAt: now,
    updatedAt: now,
    updatedBy: operator,
    source: payload.source || 'web',
  }
  shiftEnergyReportState.reports.unshift(row)
  return row
}

function assertEditable(row) {
  if (!row) throw new Error('记录不存在')
  if (row.status !== SHIFT_REPORT_STATUS.DRAFT && row.status !== SHIFT_REPORT_STATUS.REJECTED) {
    throw new Error('只有草稿或已退回的班组交班可以修改')
  }
}

export function buildEmptyShiftReportForm(workCenterId = 'wc-acid-1') {
  const date = dayjs().format('YYYY-MM-DD')
  const shift = dayjs().hour() >= 8 && dayjs().hour() < 20 ? 'day' : 'night'
  return {
    leftovers: carryOpenLeftovers(workCenterId, date, shift, shiftEnergyReportState.reports),
    facts: collectShiftFacts(date, shift, workCenterId),
    conditionNote: '',
    alarmNote: '',
    permitNote: '',
  }
}

export function refreshShiftReportFacts(form) {
  return collectShiftFacts(form.date, form.shift, form.workCenterId)
}

export function submitShiftEnergyReport(id) {
  const row = getShiftEnergyReport(id)
  assertEditable(row)
  if (!String(row.conditionNote || '').trim()) throw new Error('请填写装置工况，无异常填「无」')
  if (!String(row.alarmNote || '').trim()) throw new Error('请填写报警，无报警填「无」')
  if (!String(row.permitNote || '').trim()) throw new Error('请填写作业许可，无许可填「无」')
  row.facts = collectShiftFacts(row.date, row.shift, row.workCenterId)
  row.status = SHIFT_REPORT_STATUS.PENDING
  row.rejectReason = ''
  row.outgoingBy = currentOperator()
  row.outgoingAt = dayjs().format('YYYY-MM-DD HH:mm')
  row.updatedAt = row.outgoingAt
  row.updatedBy = row.outgoingBy
  return row
}

export function receiveShiftEnergyReport(id) {
  const row = getShiftEnergyReport(id)
  if (!row) throw new Error('记录不存在')
  if (row.status !== SHIFT_REPORT_STATUS.PENDING) throw new Error('只有待接班的单据可以确认接班')
  row.status = SHIFT_REPORT_STATUS.RECEIVED
  row.incomingBy = currentOperator()
  row.incomingAt = dayjs().format('YYYY-MM-DD HH:mm')
  row.updatedAt = row.incomingAt
  row.updatedBy = row.incomingBy
  return row
}

export function rejectShiftEnergyReport(id, reason) {
  const row = getShiftEnergyReport(id)
  if (!row) throw new Error('记录不存在')
  if (row.status !== SHIFT_REPORT_STATUS.PENDING) throw new Error('只有待接班的单据可以退回')
  const text = String(reason || '').trim()
  if (!text) throw new Error('请填写退回原因')
  row.status = SHIFT_REPORT_STATUS.REJECTED
  row.rejectReason = text
  row.incomingBy = currentOperator()
  row.incomingAt = dayjs().format('YYYY-MM-DD HH:mm')
  row.updatedAt = row.incomingAt
  row.updatedBy = row.incomingBy
  return row
}

export function closeShiftReportLeftover(id, leftoverId) {
  const row = getShiftEnergyReport(id)
  if (!row) throw new Error('记录不存在')
  if (row.status !== SHIFT_REPORT_STATUS.RECEIVED) throw new Error('接班确认后才能关闭遗留事项')
  const item = (row.leftovers || []).find((entry) => entry.id === leftoverId)
  if (!item) throw new Error('遗留事项不存在')
  if (item.status === 'closed') return row
  item.status = 'closed'
  item.closedAt = dayjs().format('YYYY-MM-DD HH:mm')
  item.closedBy = currentOperator()
  row.updatedAt = item.closedAt
  row.updatedBy = item.closedBy
  return row
}

export function deleteShiftEnergyReport(id) {
  const row = getShiftEnergyReport(id)
  if (!row) throw new Error('记录不存在')
  assertEditable(row)
  shiftEnergyReportState.reports = shiftEnergyReportState.reports.filter((item) => item.id !== id)
}

export function sumShiftReportsInRange(start, end, { workshop, workCenterId } = {}) {
  const from = dayjs(start).isValid() ? dayjs(start).format('YYYY-MM-DD') : ''
  const to = dayjs(end).isValid() ? dayjs(end).format('YYYY-MM-DD') : ''
  if (!from || !to) {
    return { electricityKwh: 0, steamTon: 0, downtimeHours: 0, reportCount: 0 }
  }
  let electricityKwh = 0
  let steamTon = 0
  let downtimeHours = 0
  let reportCount = 0
  for (const row of shiftEnergyReportState.reports || []) {
    if (row.date < from || row.date > to) continue
    if (workCenterId && row.workCenterId !== workCenterId) continue
    if (workshop && row.workshop !== workshop) continue
    reportCount += 1
    electricityKwh += Number(row.electricityKwh) || 0
    steamTon += Number(row.steamTon) || 0
    downtimeHours += Number(row.downtimeHours) || 0
  }
  return {
    electricityKwh: roundNumber(electricityKwh, 2),
    steamTon: roundNumber(steamTon, 3),
    downtimeHours: roundNumber(downtimeHours, 2),
    reportCount,
  }
}

export function formatShiftReportPreview(record) {
  if (!record) return ''
  const template =
    getShiftReportTemplate(record.templateId) || resolveShiftReportTemplate(record.workshop)
  const centerName =
    record.workCenterName ||
    getWorkCenterById(record.workCenterId)?.name ||
    WORKSHOP_LABEL[record.workshop] ||
    '工作中心'
  const shiftName = SHIFT_LABEL[record.shift] || ''
  const lines = [`${centerName}${shiftName}工作汇报`]
  const dateLabel = dayjs(record.date).isValid()
    ? `${dayjs(record.date).month() + 1}月${dayjs(record.date).date()}日`
    : record.date
  lines.push(dateLabel)

  for (const sec of enabledSections(template)) {
    if (sec.type === 'attendance') {
      if (record.plannedCount != null || record.actualCount != null) {
        lines.push(
          `${sec.title || '出勤'}：应到${record.plannedCount ?? '—'}人，实到${
            record.actualCount ?? '—'
          }人。`,
        )
      }
      continue
    }
    if (sec.type === 'feed_summary') {
      const feeds = record.feedRows || []
      if (!feeds.length) continue
      lines.push(`${sec.title || '投料汇总'}：合计${sumQty(feeds)}吨`)
      feeds.forEach((r) => lines.push(`${r.name}${r.qty}${r.unit || 't'}`))
      continue
    }
    if (sec.type === 'output_summary') {
      const outs = record.outputRows || []
      if (!outs.length) continue
      lines.push(`${sec.title || '产出汇总'}：合计${sumQty(outs)}`)
      outs.forEach((r) => lines.push(`${r.name}${r.qty}${r.unit || ''}`))
      continue
    }
    if (sec.type === 'assay_summary') {
      const assays = record.assayRows || []
      if (!assays.length) continue
      lines.push(`${sec.title || '本班化验'}：${assays.length} 单`)
      assays.forEach((r) => {
        const result = r.qcResult || r.qcStatus || '—'
        lines.push(`${r.qcNo || ''} ${r.itemName} ${r.assayType} ${result}`.trim())
      })
      continue
    }
    if (sec.type === 'energy') {
      const energyBits = []
      if (Number(record.electricityKwh) > 0) energyBits.push(`用电${record.electricityKwh}kWh`)
      if (Number(record.steamTon) > 0) energyBits.push(`蒸汽${record.steamTon}t`)
      if (Number(record.downtimeHours) > 0) {
        energyBits.push(`故障停时${record.downtimeHours}h`)
      }
      if (energyBits.length) {
        lines.push(`${sec.title || '能耗/停时'}：${energyBits.join('，')}`)
        if (record.downtimeReason) lines.push(`停时说明：${record.downtimeReason}`)
      }
      continue
    }
    if (sec.type === 'text') {
      const key = sec.textKey
      const val = String(record.textValues?.[key] ?? record[key] ?? '').trim()
      if (!val) continue
      lines.push(`${sec.title || '说明'}：`)
      lines.push(val)
    }
  }

  if (record.conditionNote) lines.push(`装置工况：${record.conditionNote}`)
  if (record.alarmNote) lines.push(`报警：${record.alarmNote}`)
  if (record.permitNote) lines.push(`作业许可：${record.permitNote}`)
  const openLeftovers = (record.leftovers || []).filter((row) => row.status !== 'closed')
  if (openLeftovers.length) {
    lines.push('遗留事项：')
    openLeftovers.forEach((row) => lines.push(row.content))
  }

  return lines.join('\n')
}
