import { reactive, watch } from 'vue'
import dayjs from 'dayjs'
import {
  createEquipmentCategorySeed,
  createEquipmentDeviceSeed,
  createSlurryTankDemoDevices,
  createInspectionItemSeed,
  createInspectionStandardSeed,
  createInspectionTaskSeed,
  createMaintainItemSeed,
  createMaintainOrderSeed,
  createMaintainPlanSeed,
  createRepairOrderSeed,
  createScheduleSeed,
  createPatrolRouteSeed,
  normalizeCategory,
  normalizeDevice,
  normalizeInspectionItem,
  normalizeInspectionStandard,
  normalizeMaintainItem,
  normalizeMaintainPlan,
  normalizeSchedule,
  normalizeCheckOrder,
  normalizeMaintainOrder,
  normalizePatrolRoute,
  normalizePatrolRouteStop,
  normalizeRepairOrder,
  EQUIPMENT_CATEGORY_OPTIONS,
  EQUIPMENT_STATUS,
  validateVesselCapacity,
  INSPECTION_TASK_STATUS,
  CHECK_ITEM_CONCLUSION,
  CHECK_SHEET_CONCLUSION,
  MAINTAIN_ORDER_STATUS,
  MAINTAIN_SHEET_CONCLUSION,
  displayMaintainLineStatus,
  EQUIPMENT_ORDER_STATUS,
  CHECK_ORDER_SOURCE,
  REPAIR_STATUS,
  normalizeRepairStatus,
  isCheckLineExecuted,
  resolveCheckSheetConclusion,
  CALENDAR_DAY_TYPE,
  SCHEDULE_ASSIGN_TYPE,
  SCHEDULE_KIND,
  scheduleSkipsDayType,
  schedulePostponesStopDay,
  isScheduleDueOnDate,
  rollupOrderStatusFromLines,
  displayEquipmentOrderStatus,
  buildDefaultScheduleName,
  CALENDAR_TASK_STATUS,
  CALENDAR_TASK_STATUS_RANK,
  createDefaultCalendarPolicy,
  normalizeCalendarPolicy,
  resolveCalendarDayTypeByPolicy,
} from '@/mock/equipmentSeed'
import { getEmployeeGroupById } from '@/store/employeeGroupStore'
import { libraryFieldToEquipmentPlanItem } from '@/mock/equipmentMetricLibrary'
import {
  getEquipmentMetricFieldById,
  registerEquipmentMetricPlanRefChecker,
} from '@/store/equipmentMetricLibraryStore'
import {
  getEquipmentPlanTemplateById,
  listEnabledInspectionPlanAsStandards,
  listEnabledMaintainPlansFromTemplates,
  listEnabledPatrolPlanAsStandards,
} from '@/store/equipmentPlanTemplateStore'
import {
  EQUIPMENT_PLAN_BIZ_SCOPE,
  equipmentPlanMatchesDevice,
  planTemplateToLegacyStandard,
} from '@/mock/equipmentPlanTemplate'
import {
  appendEquipmentTemplateOperationLog,
  seedEquipmentCreateLog,
} from '@/utils/equipmentTemplateOperationLog'

const STORAGE_KEY = 'i_doms_equipment_v1'
const SEED_VERSION_KEY = 'i_doms_equipment_seed_v'
/** v23：流程台账字段（库存存放点/容积/工作中心）+ 流程分类种子 */
const CURRENT_SEED_VERSION = '23'

/** 运行时再取，避免与 materialBatchStore 顶层互相引用 */
function tankLocationApi() {
  // eslint-disable-next-line global-require
  return require('@/store/materialBatchStore')
}

function nowText() {
  return dayjs().format('YYYY-MM-DD HH:mm:ss')
}

function loadRaw() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return null
    return JSON.parse(raw)
  } catch {
    return null
  }
}

function shouldReseed() {
  return localStorage.getItem(SEED_VERSION_KEY) !== CURRENT_SEED_VERSION
}

function buildSeed() {
  const devices = createEquipmentDeviceSeed()
  const standards = createInspectionStandardSeed()
  return {
    categories: createEquipmentCategorySeed(),
    devices,
    inspectionItems: createInspectionItemSeed(),
    standards,
    inspectionTasks: createInspectionTaskSeed(devices, standards).map(normalizeCheckOrder),
    maintainItems: createMaintainItemSeed(),
    maintainPlans: createMaintainPlanSeed(),
    maintainOrders: createMaintainOrderSeed(devices).map(normalizeMaintainOrder),
    repairOrders: createRepairOrderSeed(devices).map((r) => normalizeRepairOrder(r)),
    schedules: createScheduleSeed().map(normalizeSchedule),
    patrolRoutes: createPatrolRouteSeed(devices),
    scheduleLogs: [],
    // date -> 生产日|休息日|停线日（手工覆盖）；常规规则见 calendarPolicy
    calendarDays: {},
    calendarPolicy: createDefaultCalendarPolicy(),
  }
}

function loadInitial() {
  if (shouldReseed()) return buildSeed()
  const stored = loadRaw()
  if (stored?.devices?.length) {
    const devices = (stored.devices || []).map(normalizeDevice)
    createSlurryTankDemoDevices().forEach((row) => {
      if (!devices.some((item) => item.id === row.id || item.code === row.code)) {
        devices.push(normalizeDevice(row))
      }
    })
    const slurry = devices.find((row) => row.id === 'eq-slurry-11')
    if (slurry && !(slurry.auxiliaryDeviceIds || []).length) {
      slurry.auxiliaryDeviceIds = [
        'eq-slurry-11-m1',
        'eq-slurry-11-p1',
        'eq-slurry-11-m2',
        'eq-slurry-11-g1',
      ].filter((id) => devices.some((item) => item.id === id))
    }
    if (!devices.some((row) => row.id === 'eq-handoff-refined')) {
      devices.push(
        normalizeDevice({
          id: 'eq-handoff-refined',
          code: 'TK-AL-REFINED',
          name: '精卤水槽',
          category: '反应设备',
          model: '中间罐',
          location: '中间罐区',
          status: EQUIPMENT_STATUS.IN_USE,
          asStockLocation: true,
          handoffTank: true,
          handoffItemId: 'pi-al-refined-brine',
          stockKeeperName: '酸浸班长',
          nominalCapacity: 2000000,
          workingCapacity: 1500000,
          capacityUnit: 'kg',
          remark: '酸浸与沉锂之间的交接罐，只放精卤水。取消中间罐后，生产计划不再出现这只罐。',
        }),
      )
    }
    return {
      categories: (stored.categories || []).map(normalizeCategory),
      devices,
      inspectionItems: (stored.inspectionItems || []).map(normalizeInspectionItem),
      standards: (stored.standards || []).map(normalizeInspectionStandard),
      inspectionTasks: (stored.inspectionTasks || []).map(normalizeCheckOrder),
      maintainItems: (stored.maintainItems || []).map(normalizeMaintainItem),
      maintainPlans: (stored.maintainPlans || []).map(normalizeMaintainPlan),
      maintainOrders: (stored.maintainOrders || []).map(normalizeMaintainOrder),
      repairOrders: (stored.repairOrders || []).map((r) => normalizeRepairOrder(r)),
      schedules: (stored.schedules || []).map(normalizeSchedule),
      patrolRoutes: (stored.patrolRoutes || []).map(normalizePatrolRoute),
      scheduleLogs: stored.scheduleLogs || [],
      calendarDays: stored.calendarDays || {},
      calendarPolicy: normalizeCalendarPolicy(
        stored.calendarPolicy || createDefaultCalendarPolicy(),
      ),
    }
  }
  return buildSeed()
}

const initial = loadInitial()

export const equipmentState = reactive({
  categories: initial.categories,
  devices: initial.devices,
  inspectionItems: initial.inspectionItems,
  standards: initial.standards,
  inspectionTasks: initial.inspectionTasks,
  maintainItems: initial.maintainItems,
  maintainPlans: initial.maintainPlans,
  maintainOrders: initial.maintainOrders,
  repairOrders: initial.repairOrders,
  schedules: initial.schedules,
  patrolRoutes: initial.patrolRoutes || [],
  scheduleLogs: initial.scheduleLogs,
  calendarDays: initial.calendarDays,
  calendarPolicy: initial.calendarPolicy || createDefaultCalendarPolicy(),
})

// 指标库删除前校验：是否被点检/保养方案 itemIds 引用（须在 equipmentState 就绪后注册）
registerEquipmentMetricPlanRefChecker((id) => {
  if (!id) return false
  if ((equipmentState.standards || []).some((s) => (s.itemIds || []).includes(id))) return true
  return (equipmentState.maintainPlans || []).some((p) => (p.itemIds || []).includes(id))
})

function persist() {
  localStorage.setItem(
    STORAGE_KEY,
    JSON.stringify({
      categories: equipmentState.categories,
      devices: equipmentState.devices,
      inspectionItems: equipmentState.inspectionItems,
      standards: equipmentState.standards,
      inspectionTasks: equipmentState.inspectionTasks,
      maintainItems: equipmentState.maintainItems,
      maintainPlans: equipmentState.maintainPlans,
      maintainOrders: equipmentState.maintainOrders,
      repairOrders: equipmentState.repairOrders,
      schedules: equipmentState.schedules,
      patrolRoutes: equipmentState.patrolRoutes,
      scheduleLogs: equipmentState.scheduleLogs,
      calendarDays: equipmentState.calendarDays,
      calendarPolicy: equipmentState.calendarPolicy,
    }),
  )
  localStorage.setItem(SEED_VERSION_KEY, CURRENT_SEED_VERSION)
}

watch(equipmentState, persist, { deep: true })
persist()

function logOp(record, action, remark, operator) {
  if (!record) return null
  if (action !== '创建') seedEquipmentCreateLog(record)
  return appendEquipmentTemplateOperationLog(record, {
    operator: operator || record.updater || record.creator || 'admin1',
    action,
    remark: remark || '',
  })
}

let deviceSeq = equipmentState.devices.length + 1
let standardSeq = equipmentState.standards.length + 1
let taskSeq = equipmentState.inspectionTasks.length + 1
let maintainSeq = equipmentState.maintainOrders.length + 1
let repairSeq = equipmentState.repairOrders.length + 1
let categorySeq = equipmentState.categories.length + 1
let inspItemSeq = equipmentState.inspectionItems.length + 1
let mainItemSeq = equipmentState.maintainItems.length + 1
let mainPlanSeq = equipmentState.maintainPlans.length + 1
function nextNo(prefix, seq) {
  return `${prefix}${dayjs().format('YYYYMMDD')}${String(seq).padStart(3, '0')}`
}

/** 下拉用：叶子分类名称（排除一级目录），空则回落流程常量 */
export function listCategorySelectOptions() {
  const leaves = (equipmentState.categories || []).filter(
    (c) => c.parentId || Number(c.level) === 2,
  )
  const names = (leaves.length ? leaves : equipmentState.categories || [])
    .map((c) => c.name)
    .filter(Boolean)
  const uniq = [...new Set(names)]
  if (!uniq.length) return EQUIPMENT_CATEGORY_OPTIONS
  return uniq.map((n) => ({ label: n, value: n }))
}

/**
 * 设备概览聚合（对齐原型一屏结构）
 * 完好率 = 在用 / (总数 - 报废)；今日任务含点检+保养
 */
export function getEquipmentOverview() {
  const devices = equipmentState.devices.filter((d) => !d.archived)
  const today = dayjs().format('YYYY-MM-DD')
  const inUse = devices.filter((d) => d.status === EQUIPMENT_STATUS.IN_USE).length
  const idle = devices.filter((d) => d.status === EQUIPMENT_STATUS.IDLE).length
  const repairing = devices.filter((d) => d.status === EQUIPMENT_STATUS.REPAIRING).length
  const scrapped = devices.filter((d) => d.status === EQUIPMENT_STATUS.SCRAPPED).length
  const activeTotal = Math.max(devices.length - scrapped, 1)
  const intactRate = Math.round((inUse / activeTotal) * 100)

  const todayCheckLines = listCheckOrderLines().filter((l) => l.planDate === today)
  const todayInspLines = todayCheckLines.filter(
    (l) => l.bizScope !== EQUIPMENT_PLAN_BIZ_SCOPE.PATROL,
  )
  const todayPatrolLines = todayCheckLines.filter(
    (l) => l.bizScope === EQUIPMENT_PLAN_BIZ_SCOPE.PATROL,
  )
  const inspDone = todayInspLines.filter((t) => isCheckLineExecuted(t.status)).length
  const inspPending = todayInspLines.filter(
    (t) => t.status === INSPECTION_TASK_STATUS.PENDING,
  ).length
  const inspTotal = todayInspLines.length
  const patrolDone = todayPatrolLines.filter((t) => isCheckLineExecuted(t.status)).length
  const patrolPending = todayPatrolLines.filter(
    (t) => t.status === INSPECTION_TASK_STATUS.PENDING,
  ).length
  const patrolTotal = todayPatrolLines.length

  // 保养与点检对齐：按计划日=今日
  const todayMaintainLines = listMaintainOrderLines().filter((l) => l.planDate === today)
  const maintainDone = todayMaintainLines.filter(
    (o) => o.status && o.status !== MAINTAIN_ORDER_STATUS.PENDING,
  ).length
  const maintainPending = todayMaintainLines.filter(
    (o) => !o.status || o.status === MAINTAIN_ORDER_STATUS.PENDING,
  ).length
  const maintainTotal = todayMaintainLines.length

  // 维修：今日报修单（按报修日）
  const todayRepairOrders = equipmentState.repairOrders.filter((r) =>
    String(r.reportedAt || r.createdAt || '').startsWith(today),
  )
  const repairDone = todayRepairOrders.filter((r) => r.status === REPAIR_STATUS.CLOSED).length
  const repairTotal = todayRepairOrders.length

  const abnormalTasks = listCheckOrderLines().filter(
    (t) => t.status === INSPECTION_TASK_STATUS.ABNORMAL,
  )
  const impactProductionAlerts = listCheckOrderLines().filter(
    (t) => t.status === INSPECTION_TASK_STATUS.ABNORMAL && t.affectProduction,
  )
  const closedFromAbnormal = equipmentState.repairOrders.filter(
    (r) =>
      (r.source === '点检异常' || r.source === '巡检异常') && r.status === REPAIR_STATUS.CLOSED,
  ).length
  const openAbnormalRepairs = equipmentState.repairOrders.filter(
    (r) =>
      (r.source === '点检异常' || r.source === '巡检异常') && r.status !== REPAIR_STATUS.CLOSED,
  ).length
  const loopTotal = Math.max(abnormalTasks.length, closedFromAbnormal + openAbnormalRepairs)
  const loopDone = closedFromAbnormal

  const todayTaskDone = inspDone + patrolDone + maintainDone
  const todayTaskPending = inspPending + patrolPending + maintainPending
  const todayTaskTotal = inspTotal + patrolTotal + maintainTotal

  const openRepairs = equipmentState.repairOrders.filter((r) => r.status !== REPAIR_STATUS.CLOSED)
  const pendingRepair = openRepairs.filter((r) => r.status === REPAIR_STATUS.PENDING).length
  const faultDevices = devices.filter((d) => d.status === EQUIPMENT_STATUS.FAULT).length

  // 最近动态：点检完成 / 保养完成 / 报修，按时间倒序取 4 条（按明细行）
  const activities = []
  listCheckOrderLines()
    .filter((t) => t.executedAt)
    .forEach((t) => {
      const isPatrol = t.bizScope === EQUIPMENT_PLAN_BIZ_SCOPE.PATROL
      const tag =
        t.status === INSPECTION_TASK_STATUS.ABNORMAL
          ? t.affectProduction
            ? '影响生产'
            : '异常'
          : t.status === INSPECTION_TASK_STATUS.WATCH
            ? '待观察'
            : '已完成'
      const tagColor =
        t.status === INSPECTION_TASK_STATUS.ABNORMAL
          ? 'error'
          : t.status === INSPECTION_TASK_STATUS.WATCH
            ? 'warning'
            : 'success'
      activities.push({
        who: t.executor || '操作工',
        text: `扫码${isPatrol ? '巡检' : '点检'} ${t.deviceCode || t.deviceName || ''}`.trim(),
        time: t.executedAt,
        tag,
        tagColor,
        sort: t.executedAt,
        linkKind: 'check',
        orderId: t.orderId,
        lineId: t.id,
        bizScope: t.bizScope,
      })
    })
  listMaintainOrderLines()
    .filter((o) => o.executedAt)
    .forEach((o) => {
      activities.push({
        who: o.executor || '操作工',
        text: `扫码保养 ${o.deviceCode || o.deviceName || ''}`.trim(),
        time: o.executedAt,
        tag: '已完成',
        tagColor: 'success',
        sort: o.executedAt,
        linkKind: 'maintain',
        orderId: o.orderId,
        lineId: o.id,
      })
    })
  equipmentState.repairOrders.forEach((r) => {
    activities.push({
      who: r.reporter || '报修人',
      text: `扫码报修 ${r.deviceCode || r.deviceName || ''}`.trim(),
      time: r.reportedAt || r.createdAt,
      tag: r.status === REPAIR_STATUS.CLOSED ? '已完成' : '已转工单',
      tagColor: r.status === REPAIR_STATUS.CLOSED ? 'success' : 'processing',
      sort: r.reportedAt || r.createdAt,
      linkKind: 'repair',
      repairId: r.id,
      orderId: r.id,
    })
  })
  activities.sort((a, b) => String(b.sort).localeCompare(String(a.sort)))

  return {
    deviceTotal: devices.length,
    inUse,
    idle,
    repairing,
    fault: faultDevices,
    scrapped,
    intactRate,
    qrCovered: devices.filter((d) => d.code).length,
    todayTaskTotal,
    todayTaskDone,
    todayTaskPending,
    inspDone,
    inspTotal,
    patrolDone,
    patrolTotal,
    maintainDone,
    maintainTotal,
    repairDone,
    repairTotal,
    loopDone,
    loopTotal,
    pendingInsp: inspPending,
    pendingPatrol: patrolPending,
    pendingMaintain: maintainPending,
    pendingRepair,
    openRepairCount: openRepairs.length,
    openRepairs: openRepairs.slice(0, 5),
    impactProductionAlerts: impactProductionAlerts.slice(0, 8),
    impactProductionCount: impactProductionAlerts.length,
    recentActivities: activities.slice(0, 4),
  }
}

/* ---------- 设备台账 ---------- */
export function listDevices(filters = {}) {
  const code = String(filters.code || '')
    .trim()
    .toUpperCase()
  const name = String(filters.name || '').trim()
  const model = String(filters.model || '').trim()
  const responsible = String(filters.responsible || '').trim()
  const status = filters.status
  const category = filters.category
  const archiveScope = filters.archiveScope || 'active'
  return equipmentState.devices.filter((d) => {
    if (archiveScope === 'archived' && !d.archived) return false
    if (archiveScope !== 'archived' && archiveScope !== 'all' && d.archived) return false
    if (
      code &&
      !String(d.code || '')
        .toUpperCase()
        .includes(code)
    )
      return false
    if (name && !String(d.name || '').includes(name)) return false
    if (model && !String(d.model || '').includes(model)) return false
    if (responsible && !String(d.responsible || '').includes(responsible)) return false
    if (status && d.status !== status) return false
    if (category && d.category !== category) return false
    return true
  })
}

export function getDeviceById(id) {
  return equipmentState.devices.find((d) => d.id === id) || null
}

export function formatDeviceLabel(device) {
  if (!device) return ''
  const code = String(device.code || '').trim()
  const name = String(device.name || '').trim()
  return [code, name].filter(Boolean).join(' ')
}

function uniqueDeviceIds(ids = []) {
  const seen = new Set()
  const out = []
  ;(ids || []).forEach((id) => {
    const value = String(id || '').trim()
    if (!value || seen.has(value)) return
    seen.add(value)
    out.push(value)
  })
  return out
}

export function listAuxiliaryDevices(deviceId) {
  const row = getDeviceById(deviceId)
  if (!row) return []
  return uniqueDeviceIds(row.auxiliaryDeviceIds)
    .map((id) => getDeviceById(id))
    .filter(Boolean)
}

export function listParentDevices(deviceId) {
  const id = String(deviceId || '').trim()
  if (!id) return []
  return (equipmentState.devices || []).filter((row) =>
    uniqueDeviceIds(row.auxiliaryDeviceIds).includes(id),
  )
}

function auxiliaryReaches(fromId, targetId, overrideMap = {}) {
  const target = String(targetId || '').trim()
  const start = String(fromId || '').trim()
  if (!start || !target) return false
  const seen = new Set()
  const stack = [start]
  while (stack.length) {
    const current = stack.pop()
    if (!current || seen.has(current)) continue
    seen.add(current)
    const nextIds =
      overrideMap[current] || uniqueDeviceIds(getDeviceById(current)?.auxiliaryDeviceIds)
    if (nextIds.includes(target)) return true
    nextIds.forEach((id) => stack.push(id))
  }
  return false
}

function validateAuxiliaryDeviceIds(mainId, ids, previousIds = []) {
  const next = uniqueDeviceIds(ids)
  const selfId = String(mainId || '').trim()
  if (selfId && next.includes(selfId)) {
    return { ok: false, message: '不能把设备自身设为辅助设备' }
  }
  const previous = new Set(uniqueDeviceIds(previousIds))
  for (const id of next) {
    const device = getDeviceById(id)
    if (!device) return { ok: false, message: '辅助设备不存在' }
    if (previous.has(id)) continue
    const label = formatDeviceLabel(device) || id
    if (device.archived) return { ok: false, message: `「${label}」已归档，不能新挂为辅助设备` }
    if (device.status === EQUIPMENT_STATUS.SCRAPPED) {
      return { ok: false, message: `「${label}」已报废，不能新挂为辅助设备` }
    }
  }
  if (selfId) {
    const overrideMap = { [selfId]: next }
    for (const id of next) {
      if (auxiliaryReaches(id, selfId, overrideMap)) {
        return { ok: false, message: '辅助设备会形成循环挂接' }
      }
    }
  }
  return { ok: true, ids: next }
}

export function deviceLabelById(id) {
  if (!id) return ''
  return formatDeviceLabel(getDeviceById(id))
}

/* ========== 巡检路线 ========== */

let patrolRouteSeq = (equipmentState.patrolRoutes || []).length + 1

export function listPatrolRoutes(filters = {}) {
  const keyword = String(filters.keyword || '')
    .trim()
    .toLowerCase()
  const enabled =
    filters.enabled === true || filters.enabled === false ? filters.enabled : undefined
  return (equipmentState.patrolRoutes || [])
    .filter((r) => {
      if (enabled === true && !r.enabled) return false
      if (enabled === false && r.enabled) return false
      if (!keyword) return true
      const hay =
        `${r.code || ''} ${r.name || ''} ${r.workshop || ''} ${r.remark || ''}`.toLowerCase()
      return hay.includes(keyword)
    })
    .slice()
    .sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')))
}

export function getPatrolRouteById(id) {
  return (equipmentState.patrolRoutes || []).find((r) => r.id === id) || null
}

export function listEnabledPatrolRoutes() {
  return listPatrolRoutes({ enabled: true })
}

export function addPatrolRoute(payload = {}, operator = 'admin1') {
  const name = String(payload.name || '').trim()
  if (!name) return { ok: false, message: '请输入路线名称' }
  const stops = Array.isArray(payload.stops) ? payload.stops : []
  if (!stops.length) return { ok: false, message: '请至少添加一个巡检站点' }
  patrolRouteSeq += 1
  const code = String(payload.code || '').trim() || `XL-${String(patrolRouteSeq).padStart(3, '0')}`
  if ((equipmentState.patrolRoutes || []).some((r) => r.code === code)) {
    return { ok: false, message: `路线编码「${code}」已存在` }
  }
  const t = nowText()
  const row = normalizePatrolRoute({
    ...payload,
    id: `eq-pr-${Date.now()}`,
    code,
    name,
    creator: operator,
    createdAt: t,
    updater: operator,
    updatedAt: t,
    operationLogs: [],
  })
  appendEquipmentTemplateOperationLog(row, {
    operatedAt: t,
    operator,
    action: '创建',
    remark: '新建巡检路线',
  })
  if (!equipmentState.patrolRoutes) equipmentState.patrolRoutes = []
  equipmentState.patrolRoutes.unshift(row)
  return { ok: true, route: row }
}

export function updatePatrolRoute(id, payload = {}, operator = 'admin1') {
  const row = getPatrolRouteById(id)
  if (!row) return { ok: false, message: '路线不存在' }
  const nextCode = payload.code != null ? String(payload.code).trim() : row.code
  if (
    nextCode &&
    (equipmentState.patrolRoutes || []).some((r) => r.id !== id && r.code === nextCode)
  ) {
    return { ok: false, message: `路线编码「${nextCode}」已存在` }
  }
  const name = payload.name != null ? String(payload.name).trim() : row.name
  if (!name) return { ok: false, message: '请输入路线名称' }
  const stops = payload.stops != null ? payload.stops : row.stops
  if (!Array.isArray(stops) || !stops.length)
    return { ok: false, message: '请至少添加一个巡检站点' }
  const prevLogs = Array.isArray(row.operationLogs) ? row.operationLogs : []
  Object.assign(
    row,
    normalizePatrolRoute({
      ...row,
      ...payload,
      id: row.id,
      code: nextCode,
      name,
      stops,
      creator: row.creator,
      createdAt: row.createdAt,
      updater: operator,
      updatedAt: nowText(),
    }),
  )
  row.operationLogs = prevLogs
  appendEquipmentTemplateOperationLog(row, {
    operator,
    action: '更新',
    remark: '保存路线修改',
  })
  return { ok: true, route: row }
}

export function setPatrolRouteEnabled(id, enabled, operator = 'admin1') {
  const row = getPatrolRouteById(id)
  if (!row) return { ok: false, message: '路线不存在' }
  row.enabled = !!enabled
  row.updater = operator
  row.updatedAt = nowText()
  appendEquipmentTemplateOperationLog(row, {
    operator,
    action: enabled ? '启用' : '停用',
    remark: enabled ? '启用巡检路线' : '停用巡检路线',
  })
  return { ok: true, route: row }
}

export function deletePatrolRoute(id) {
  const idx = (equipmentState.patrolRoutes || []).findIndex((r) => r.id === id)
  if (idx < 0) return { ok: false, message: '路线不存在' }
  const usedBySchedule = (equipmentState.schedules || []).some((s) => s.routeId === id)
  if (usedBySchedule) return { ok: false, message: '路线已被定时任务引用，请先解除或停用' }
  equipmentState.patrolRoutes.splice(idx, 1)
  return { ok: true }
}

/**
 * 设备 ↔ 库存位置：以 asStockLocation 为准。
 * 取消勾选只解除挂接，不删位置。
 */
function syncDeviceStockLocation(device, previouslyAsStock = false) {
  if (!device) return
  const { upsertTankLocationFromEquipment, detachTankLocationFromEquipment } = tankLocationApi()
  if (device.asStockLocation) {
    const loc = upsertTankLocationFromEquipment(device)
    if (loc) device.inventoryLocationId = loc.id
    return
  }
  if (previouslyAsStock || device.inventoryLocationId) {
    detachTankLocationFromEquipment(device.id)
    device.inventoryLocationId = ''
  }
}

queueMicrotask(() => {
  ;(equipmentState.devices || []).forEach((device) => syncDeviceStockLocation(device))
  persist()
})

export function addDevice(payload = {}, operator = 'admin1') {
  const code = String(payload.code || '').trim() || `EQ-${String(deviceSeq).padStart(3, '0')}`
  deviceSeq += 1
  if (equipmentState.devices.some((d) => d.code === code)) {
    return { ok: false, message: `设备编码「${code}」已存在` }
  }
  if (!String(payload.name || '').trim()) return { ok: false, message: '请输入设备名称' }
  const capacityCheck = validateVesselCapacity(payload)
  if (!capacityCheck.ok) return capacityCheck
  const auxCheck = validateAuxiliaryDeviceIds('', payload.auxiliaryDeviceIds)
  if (!auxCheck.ok) return auxCheck
  const t = nowText()
  const row = normalizeDevice({
    ...payload,
    id: `eq-d-${Date.now()}-${deviceSeq}`,
    code,
    auxiliaryDeviceIds: auxCheck.ids,
    creator: operator,
    createdAt: t,
    updater: operator,
    updatedAt: t,
  })
  equipmentState.devices.unshift(row)
  syncDeviceStockLocation(row)
  const auxCount = row.auxiliaryDeviceIds.length
  logOp(row, '创建', auxCount ? `新建设备，挂接辅助设备 ${auxCount} 台` : '新建设备', operator)
  return { ok: true, device: row }
}

function deviceHasOpenWork(id) {
  return (
    listCheckOrderLines().some(
      (t) => t.deviceId === id && t.status === INSPECTION_TASK_STATUS.PENDING,
    ) ||
    listMaintainOrderLines().some(
      (t) => t.deviceId === id && t.status === MAINTAIN_ORDER_STATUS.PENDING,
    ) ||
    equipmentState.repairOrders.some(
      (t) => t.status !== REPAIR_STATUS.CLOSED && repairOrderHasDevice(t, id),
    )
  )
}

export function archiveDevice(id, operator = 'admin1') {
  const row = getDeviceById(id)
  if (!row) return { ok: false, message: '设备不存在' }
  if (row.archived) return { ok: false, message: '该设备已归档' }
  if (deviceHasOpenWork(id)) {
    return { ok: false, message: '存在未完成的点检/保养/维修任务，无法归档' }
  }
  if (String(row.occupiedBatchNo || '').trim()) {
    return { ok: false, message: '设备正被批次占用，无法归档' }
  }
  row.archived = true
  row.archivedAt = nowText()
  row.updater = operator
  row.updatedAt = row.archivedAt
  logOp(row, '归档', '归档后不能用于新的点检、保养、维修和工艺选设备', operator)
  return { ok: true, device: row }
}

export function unarchiveDevice(id, operator = 'admin1') {
  const row = getDeviceById(id)
  if (!row) return { ok: false, message: '设备不存在' }
  if (!row.archived) return { ok: false, message: '仅已归档的设备可取消归档' }
  row.archived = false
  row.archivedAt = ''
  row.updater = operator
  row.updatedAt = nowText()
  logOp(row, '取消归档', '恢复后可再次选用', operator)
  return { ok: true, device: row }
}

export function updateDevice(id, payload = {}, operator = 'admin1') {
  const row = getDeviceById(id)
  if (!row) return { ok: false, message: '设备不存在' }
  if (row.archived) return { ok: false, message: '已归档的设备不可编辑，请先取消归档' }
  const previouslyAsStock = Boolean(row.asStockLocation)
  const nextCode = payload.code != null ? String(payload.code).trim() : row.code
  if (nextCode && equipmentState.devices.some((d) => d.id !== id && d.code === nextCode)) {
    return { ok: false, message: `设备编码「${nextCode}」已存在` }
  }
  const capacityCheck = validateVesselCapacity({ ...row, ...payload, code: nextCode })
  if (!capacityCheck.ok) return capacityCheck
  const nextAuxIds =
    payload.auxiliaryDeviceIds != null ? payload.auxiliaryDeviceIds : row.auxiliaryDeviceIds
  const auxCheck = validateAuxiliaryDeviceIds(id, nextAuxIds, row.auxiliaryDeviceIds)
  if (!auxCheck.ok) return auxCheck
  Object.assign(
    row,
    normalizeDevice({ ...row, ...payload, code: nextCode, auxiliaryDeviceIds: auxCheck.ids }),
    {
      id: row.id,
      creator: row.creator,
      createdAt: row.createdAt,
      updater: operator,
      updatedAt: nowText(),
    },
  )
  syncDeviceStockLocation(row, previouslyAsStock)
  logOp(row, '更新', '保存修改', operator)
  return { ok: true, device: row }
}

function draftCodeTaken(code, reservedCodes) {
  const value = String(code || '').trim()
  if (!value) return false
  if (reservedCodes.has(value)) return true
  return equipmentState.devices.some((row) => row.code === value)
}

/** 保存主设备，并把当场新建的辅助设备一并写入台账后挂接 */
export function saveDeviceWithAuxiliaries(
  { id, payload = {}, newAuxiliaries = [] } = {},
  operator = 'admin1',
) {
  const drafts = Array.isArray(newAuxiliaries) ? newAuxiliaries : []
  const reservedCodes = new Set()
  const mainCode = String(payload.code || '').trim()
  if (mainCode) reservedCodes.add(mainCode)
  for (const draft of drafts) {
    if (!String(draft?.name || '').trim()) return { ok: false, message: '请输入辅助设备名称' }
    const capacityCheck = validateVesselCapacity(draft)
    if (!capacityCheck.ok) {
      return { ok: false, message: `辅助设备「${draft.name}」：${capacityCheck.message}` }
    }
    const code = String(draft.code || '').trim()
    if (code && draftCodeTaken(code, reservedCodes)) {
      return { ok: false, message: `设备编码「${code}」已存在` }
    }
    if (code) reservedCodes.add(code)
  }

  const created = []
  for (const draft of drafts) {
    const res = addDevice({ ...draft, auxiliaryDeviceIds: [] }, operator)
    if (!res.ok) {
      created.forEach((row) => deleteDevice(row.id))
      return res
    }
    created.push(res.device)
  }

  const nextPayload = {
    ...payload,
    auxiliaryDeviceIds: uniqueDeviceIds([
      ...(payload.auxiliaryDeviceIds || []),
      ...created.map((row) => row.id),
    ]),
  }
  const res = id ? updateDevice(id, nextPayload, operator) : addDevice(nextPayload, operator)
  if (!res.ok) {
    created.forEach((row) => deleteDevice(row.id))
    return res
  }
  return { ok: true, device: res.device, createdAuxiliaries: created }
}

export function deleteDevice(id) {
  const idx = equipmentState.devices.findIndex((d) => d.id === id)
  if (idx < 0) return { ok: false, message: '设备不存在' }
  if (deviceHasOpenWork(id)) {
    return { ok: false, message: '存在未完成的点检/保养/维修任务，无法删除' }
  }
  tankLocationApi().detachTankLocationFromEquipment(id)
  equipmentState.devices.splice(idx, 1)
  return { ok: true }
}

/* ---------- 点检标准 ---------- */
export function listInspectionStandards(filters = {}) {
  const keyword = String(filters.keyword || '').trim()
  return equipmentState.standards.filter((s) => {
    if (filters.enabled != null && Boolean(s.enabled) !== Boolean(filters.enabled)) return false
    if (filters.category && s.category !== filters.category) return false
    if (keyword && !`${s.code}${s.name}`.includes(keyword)) {
      return false
    }
    return true
  })
}

export function addInspectionStandard(payload = {}, operator = 'admin1') {
  const code = String(payload.code || '').trim() || `IS-${String(standardSeq).padStart(3, '0')}`
  standardSeq += 1
  if (!String(payload.name || '').trim()) return { ok: false, message: '请输入标准名称' }
  const items = (payload.items || []).filter((i) => String(i.name || '').trim())
  if (!items.length) return { ok: false, message: '请至少添加一个点检项' }
  const t = nowText()
  const row = normalizeInspectionStandard({
    ...payload,
    id: `eq-is-${Date.now()}`,
    code,
    items,
    creator: operator,
    createdAt: t,
    updater: operator,
    updatedAt: t,
  })
  equipmentState.standards.unshift(row)
  return { ok: true, standard: row }
}

export function updateInspectionStandard(id, payload = {}, operator = 'admin1') {
  const row = equipmentState.standards.find((s) => s.id === id)
  if (!row) return { ok: false, message: '点检标准不存在' }
  const items = (payload.items || row.items || []).filter((i) => String(i.name || '').trim())
  if (!items.length) return { ok: false, message: '请至少添加一个点检项' }
  Object.assign(
    row,
    normalizeInspectionStandard({
      ...row,
      ...payload,
      items,
      updater: operator,
      updatedAt: nowText(),
    }),
    { id: row.id, creator: row.creator, createdAt: row.createdAt },
  )
  return { ok: true, standard: row }
}

export function deleteInspectionStandard(id) {
  const idx = equipmentState.standards.findIndex((s) => s.id === id)
  if (idx < 0) return { ok: false, message: '点检标准不存在' }
  equipmentState.standards.splice(idx, 1)
  return { ok: true }
}

/* ---------- 点检 / 巡检工单（头 + 设备明细；bizScope 区分，缺省=点检） ---------- */
function taskBizScope(t) {
  return t?.bizScope === EQUIPMENT_PLAN_BIZ_SCOPE.PATROL
    ? EQUIPMENT_PLAN_BIZ_SCOPE.PATROL
    : EQUIPMENT_PLAN_BIZ_SCOPE.INSP
}

function syncCheckOrderHeader(order) {
  if (!order) return
  const lines = order.lines || []
  order.lineCount = lines.length
  order.doneCount = lines.filter((l) => isCheckLineExecuted(l.status)).length
  order.status = rollupOrderStatusFromLines(lines)
  order.taskNo = order.orderNo || order.taskNo
}

function sameAssignee(order, opts = {}) {
  const at =
    opts.assignType || (opts.groupId ? SCHEDULE_ASSIGN_TYPE.GROUP : SCHEDULE_ASSIGN_TYPE.PERSON)
  const orderAt = order.assignType || SCHEDULE_ASSIGN_TYPE.PERSON
  if (at !== orderAt) return false
  if (at === SCHEDULE_ASSIGN_TYPE.GROUP) {
    return String(order.groupId || '') === String(opts.groupId || '')
  }
  // 指定人员 / 设备负责人：均按头上执行人聚合
  return String(order.executor || '') === String(opts.executor || '')
}

function findOrCreateCheckOrderHeader({
  planDate,
  bizScope,
  assignType,
  executor,
  groupId,
  groupName,
  scheduleId,
  operator,
  remark,
  taskSource,
  routeId,
  routeName,
  orderNo,
}) {
  const at = assignType || (groupId ? SCHEDULE_ASSIGN_TYPE.GROUP : SCHEDULE_ASSIGN_TYPE.PERSON)
  const rid = String(routeId || '').trim()
  const customNo = String(orderNo || '').trim()
  const open = customNo
    ? (equipmentState.inspectionTasks || []).find(
        (o) => o.orderNo === customNo || o.taskNo === customNo,
      )
    : equipmentState.inspectionTasks.find(
        (o) =>
          o.planDate === planDate &&
          taskBizScope(o) === bizScope &&
          sameAssignee(o, { assignType: at, executor, groupId }) &&
          (o.status === EQUIPMENT_ORDER_STATUS.PENDING ||
            o.status === EQUIPMENT_ORDER_STATUS.PARTIAL) &&
          (!scheduleId || !o.scheduleId || o.scheduleId === scheduleId) &&
          String(o.routeId || '') === rid,
      )
  if (open) return open
  taskSeq += 1
  const isPatrol = bizScope === EQUIPMENT_PLAN_BIZ_SCOPE.PATROL
  const nextOrderNo = customNo || nextNo(isPatrol ? 'XJ' : 'DJ', taskSeq)
  const source =
    taskSource || (scheduleId ? CHECK_ORDER_SOURCE.SCHEDULE : CHECK_ORDER_SOURCE.MANUAL)
  const header = normalizeCheckOrder({
    id: `eq-it-ord-${Date.now()}-${taskSeq}`,
    orderNo: nextOrderNo,
    taskNo: nextOrderNo,
    bizScope,
    planDate,
    assignType: at,
    executor: at === SCHEDULE_ASSIGN_TYPE.GROUP ? '' : executor || '',
    groupId: at === SCHEDULE_ASSIGN_TYPE.GROUP ? groupId || '' : '',
    groupName: at === SCHEDULE_ASSIGN_TYPE.GROUP ? groupName || '' : '',
    status: EQUIPMENT_ORDER_STATUS.PENDING,
    scheduleId: scheduleId || '',
    routeId: rid,
    routeName: String(routeName || '').trim(),
    taskSource: source,
    lines: [],
    remark: remark || '',
    createdAt: nowText(),
    creator: operator || 'admin1',
  })
  equipmentState.inspectionTasks.unshift(header)
  logOp(header, '创建', scheduleId ? '定时任务生成' : '新建工单', operator)
  return header
}

function addCheckOrderLine(header, device, std, lineMeta = {}) {
  if (!header.lines) header.lines = []
  const existsPending = header.lines.some(
    (l) =>
      l.deviceId === device.id &&
      l.standardId === std.id &&
      l.status === INSPECTION_TASK_STATUS.PENDING,
  )
  if (existsPending) return false
  // 同日同派工其它开放工单也不重复
  const dup = listCheckOrderLines().some(
    (l) =>
      l.planDate === header.planDate &&
      taskBizScope(l) === taskBizScope(header) &&
      l.deviceId === device.id &&
      l.standardId === std.id &&
      l.status === INSPECTION_TASK_STATUS.PENDING,
  )
  if (dup) return false
  header.lines.push({
    id: `eq-it-line-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    orderId: header.id,
    deviceId: device.id,
    deviceCode: device.code,
    deviceName: device.name,
    standardId: std.id,
    standardName: std.name,
    status: INSPECTION_TASK_STATUS.PENDING,
    executor: '',
    executedAt: '',
    results: [],
    remark: '',
    routeId: lineMeta.routeId || header.routeId || '',
    routeName: lineMeta.routeName || header.routeName || '',
    routeStopSeq: Number(lineMeta.routeStopSeq) || 0,
    routeStopCount: Number(lineMeta.routeStopCount) || 0,
    requireScan: lineMeta.requireScan !== false && Boolean(lineMeta.routeId || header.routeId),
    // 有路线：看站点配置；无路线（点检等）：默认必须填检查项
    requireCheckItems:
      lineMeta.routeId || header.routeId ? lineMeta.requireCheckItems === true : true,
  })
  return true
}

function assignTextOfOrder(order) {
  if (!order) return '—'
  if (order.assignType === SCHEDULE_ASSIGN_TYPE.GROUP) {
    return order.groupName || order.groupId || '—'
  }
  if (order.assignType === SCHEDULE_ASSIGN_TYPE.DEVICE_OWNER) {
    return order.executor ? `负责人：${order.executor}` : '设备负责人'
  }
  return order.executor || '—'
}

/** 展平点检/巡检明细行（带上头字段 + 台账快照） */
export function listCheckOrderLines(orderId) {
  const deviceMap = new Map((equipmentState.devices || []).map((d) => [d.id, d]))
  const out = []
  for (const o of equipmentState.inspectionTasks) {
    if (orderId && o.id !== orderId) continue
    for (const l of o.lines || []) {
      const device = deviceMap.get(l.deviceId) || null
      out.push({
        ...l,
        orderId: o.id,
        orderNo: o.orderNo || o.taskNo,
        planDate: o.planDate,
        bizScope: taskBizScope(o),
        orderStatus: o.status,
        assignText: assignTextOfOrder(o),
        assignType: o.assignType,
        executor: o.executor,
        groupName: o.groupName,
        taskSource: o.taskSource || CHECK_ORDER_SOURCE.OTHER,
        orderRemark: o.remark || '',
        scheduleId: o.scheduleId || '',
        routeId: l.routeId || o.routeId || '',
        routeName: l.routeName || o.routeName || '',
        routeStopSeq: Number(l.routeStopSeq) || 0,
        routeStopCount: Number(l.routeStopCount) || 0,
        requireCheckItems: l.requireCheckItems === true,
        requireScan: l.requireScan !== false && Boolean(l.routeId || o.routeId),
        creator: o.creator || '—',
        createdAt: o.createdAt || '',
        deviceCategory: device?.category || '',
        deviceModel: device?.model || '',
        deviceWorkshop: device?.workshop || '',
        deviceStatus: device?.status || '',
        lineStatus: l.status,
        affectProduction: !!l.affectProduction,
        severeAbnormal: !!l.severeAbnormal,
        markAsWatch: !!l.markAsWatch,
        sheetConclusion: l.sheetConclusion || '',
        disposition: l.disposition || '',
        repairOrderId: l.repairOrderId || '',
        repairOrderNo: l.repairOrderNo || '',
      })
    }
  }
  return out
}

/** 列表筛选用：与展示一致的点巡结论 */
function resolveLineSheetConclusionForFilter(row = {}) {
  if (row.sheetConclusion) return row.sheetConclusion
  if (row.lineStatus === INSPECTION_TASK_STATUS.PENDING || !row.lineStatus) return ''
  if (row.disposition === 'repair' || row.repairOrderNo) {
    return resolveCheckSheetConclusion({
      hasAbnormal: true,
      createRepair: true,
      affectProduction: !!row.affectProduction,
      severeAbnormal: !!row.severeAbnormal,
    })
  }
  if (row.markAsWatch || row.disposition === 'watch') return CHECK_SHEET_CONCLUSION.WATCH
  if (row.lineStatus === INSPECTION_TASK_STATUS.ABNORMAL) return CHECK_SHEET_CONCLUSION.ABNORMAL
  if (row.lineStatus === INSPECTION_TASK_STATUS.WATCH) return CHECK_SHEET_CONCLUSION.WATCH
  if (row.lineStatus === INSPECTION_TASK_STATUS.DONE) return CHECK_SHEET_CONCLUSION.OK
  return ''
}

function matchCreatedAtRange(createdAt, range) {
  if (!Array.isArray(range) || range.length !== 2 || !range[0] || !range[1]) return true
  const day = String(createdAt || '').slice(0, 10)
  if (!day) return false
  return day >= range[0] && day <= range[1]
}

/**
 * 点检/巡检明细列表（一行一台设备）
 * filters: keyword / status / lineStatus / sheetConclusion / planDate / taskSource / creator / createdAtRange
 */
function filterCheckOrderLines(filters = {}, bizScope = EQUIPMENT_PLAN_BIZ_SCOPE.INSP) {
  const keyword = String(filters.keyword || '').trim()
  const creator = String(filters.creator || '').trim()
  return listCheckOrderLines().filter((row) => {
    if (row.bizScope !== bizScope) return false
    // 任务状态：历史「异常」头状态按「已完成」匹配
    if (filters.status) {
      if (filters.status === EQUIPMENT_ORDER_STATUS.DONE) {
        if (
          row.orderStatus !== EQUIPMENT_ORDER_STATUS.DONE &&
          row.orderStatus !== EQUIPMENT_ORDER_STATUS.ABNORMAL
        ) {
          return false
        }
      } else if (row.orderStatus !== filters.status) {
        return false
      }
    }
    // 明细执行状态：仅「待执行 / 已完成」（已完成 = 非待执行）
    if (filters.lineStatus === '待执行') {
      if (row.lineStatus !== '待执行') return false
    } else if (filters.lineStatus === '作废') {
      if (row.lineStatus !== INSPECTION_TASK_STATUS.VOIDED) return false
    } else if (filters.lineStatus === '已完成') {
      if (
        row.lineStatus === '待执行' ||
        !row.lineStatus ||
        row.lineStatus === INSPECTION_TASK_STATUS.VOIDED
      ) {
        return false
      }
    } else if (filters.lineStatus && row.lineStatus !== filters.lineStatus) {
      return false
    }
    if (filters.sheetConclusion) {
      const conclusion = resolveLineSheetConclusionForFilter(row)
      if (filters.sheetConclusion === CHECK_SHEET_CONCLUSION.REPAIR) {
        if (!String(conclusion).startsWith('维修')) return false
      } else if (conclusion !== filters.sheetConclusion) {
        return false
      }
    }
    if (filters.planDate && row.planDate !== filters.planDate) return false
    if (filters.taskSource && row.taskSource !== filters.taskSource) return false
    if (creator && !String(row.creator || '').includes(creator)) return false
    if (!matchCreatedAtRange(row.createdAt, filters.createdAtRange)) return false
    if (
      keyword &&
      !`${row.orderNo || ''}${row.assignText || ''}${row.deviceCode || ''}${row.deviceName || ''}${row.creator || ''}`.includes(
        keyword,
      )
    ) {
      return false
    }
    return true
  })
}

export function listInspectionTaskLines(filters = {}) {
  return filterCheckOrderLines(filters, EQUIPMENT_PLAN_BIZ_SCOPE.INSP)
}

export function listPatrolTaskLines(filters = {}) {
  return filterCheckOrderLines(filters, EQUIPMENT_PLAN_BIZ_SCOPE.PATROL)
}

/** 异常明细是否已有未关闭的同源维修单 */
export function findOpenRepairForCheckLine(lineId) {
  const meta = getCheckOrderLineById(lineId)
  if (!meta) return null
  const isPatrol = meta.bizScope === EQUIPMENT_PLAN_BIZ_SCOPE.PATROL
  const source = isPatrol ? '巡检异常' : '点检异常'
  const orderNo = meta.orderNo || ''
  return (
    (equipmentState.repairOrders || []).find(
      (r) =>
        repairOrderHasDevice(r, meta.deviceId) &&
        r.source === source &&
        r.status !== REPAIR_STATUS.CLOSED &&
        (!orderNo || String(r.faultDesc || '').includes(orderNo)),
    ) || null
  )
}

/** 异常明细转报修（已有未关闭单则直接返回） */
export function createRepairFromCheckLine(lineId, operator = 'admin1') {
  const meta = getCheckOrderLineById(lineId)
  if (!meta) return { ok: false, message: '明细不存在' }
  if (meta.status !== INSPECTION_TASK_STATUS.ABNORMAL) {
    return { ok: false, message: '仅异常明细可转报修' }
  }
  const existed = findOpenRepairForCheckLine(lineId)
  if (existed) {
    const line = meta._order?.lines?.find((l) => l.id === lineId)
    if (line && !line.repairOrderNo) {
      line.repairOrderId = existed.id
      line.repairOrderNo = existed.orderNo
      line.disposition = 'repair'
      if (!line.sheetConclusion || line.sheetConclusion === CHECK_SHEET_CONCLUSION.ABNORMAL) {
        line.sheetConclusion = resolveCheckSheetConclusion({
          hasAbnormal: true,
          createRepair: true,
          affectProduction: !!line.affectProduction,
          severeAbnormal: !!line.severeAbnormal,
        })
      }
    }
    return { ok: true, order: existed, existed: true }
  }
  const isPatrol = meta.bizScope === EQUIPMENT_PLAN_BIZ_SCOPE.PATROL
  const abnormalNames = (meta.results || [])
    .filter((r) => !r.ok)
    .map((r) => r.name)
    .join('、')
  const res = addRepairOrder(
    {
      deviceId: meta.deviceId,
      source: isPatrol ? '巡检异常' : '点检异常',
      sourceOrderNo: meta.orderNo || '',
      faultDesc: `${isPatrol ? '巡检' : '点检'} ${meta.orderNo || ''} / ${meta.deviceCode || ''} 异常项：${abnormalNames || '见点检结果'}`,
      reporter: meta.executor || operator,
      checkLineId: lineId,
      checkOrderId: meta.orderId,
    },
    operator,
  )
  if (res.ok) {
    const line = meta._order?.lines?.find((l) => l.id === lineId)
    if (line) {
      line.repairOrderId = res.order.id
      line.repairOrderNo = res.order.orderNo
      line.disposition = 'repair'
      line.sheetConclusion = resolveCheckSheetConclusion({
        hasAbnormal: true,
        createRepair: true,
        affectProduction: !!line.affectProduction,
        severeAbnormal: !!line.severeAbnormal,
      })
    }
  }
  return res
}

export function getCheckOrderById(id) {
  return equipmentState.inspectionTasks.find((t) => t.id === id) || null
}

/**
 * 编辑待执行点检/巡检工单头：计划日期、派工、备注
 * 仅工单头状态为「待执行」时可改
 */
export function updatePendingCheckOrder(id, payload = {}, operator = 'admin1') {
  const order = getCheckOrderById(id)
  if (!order) return { ok: false, message: '工单不存在' }
  if (order.status !== EQUIPMENT_ORDER_STATUS.PENDING) {
    return { ok: false, message: '仅待执行工单可编辑' }
  }
  const planDate = String(payload.planDate || '').trim()
  if (!planDate) return { ok: false, message: '请选择计划日期' }

  const assignType =
    payload.assignType ||
    (payload.groupId ? SCHEDULE_ASSIGN_TYPE.GROUP : SCHEDULE_ASSIGN_TYPE.PERSON)
  let executor = ''
  let groupId = ''
  let groupName = ''
  if (assignType === SCHEDULE_ASSIGN_TYPE.PERSON) {
    const names = parseAssigneeNames(payload)
    if (!names.length) return { ok: false, message: '请选择执行人' }
    executor = names.join('、')
  } else if (assignType === SCHEDULE_ASSIGN_TYPE.GROUP) {
    groupId = String(payload.groupId || '').trim()
    if (!groupId) return { ok: false, message: '请选择班组' }
    const group = getEmployeeGroupById(groupId)
    groupName = group?.name || String(payload.groupName || '').trim()
  } else if (assignType === SCHEDULE_ASSIGN_TYPE.DEVICE_OWNER) {
    executor = String(payload.executor || order.executor || '').trim()
  } else {
    return { ok: false, message: '派工方式无效' }
  }

  order.planDate = planDate
  order.assignType = assignType
  order.executor = assignType === SCHEDULE_ASSIGN_TYPE.GROUP ? '' : executor
  order.groupId = assignType === SCHEDULE_ASSIGN_TYPE.GROUP ? groupId : ''
  order.groupName = assignType === SCHEDULE_ASSIGN_TYPE.GROUP ? groupName : ''
  if (payload.remark != null) order.remark = String(payload.remark || '').trim()
  order.updater = operator
  order.updatedAt = nowText()
  syncCheckOrderHeader(order)
  logOp(order, '更新', '修改计划或派工', operator)
  return { ok: true, order }
}

export function getCheckOrderLineById(lineId) {
  for (const o of equipmentState.inspectionTasks) {
    const line = (o.lines || []).find((l) => l.id === lineId)
    if (line) {
      return {
        ...line,
        orderId: o.id,
        orderNo: o.orderNo || o.taskNo,
        planDate: o.planDate,
        bizScope: taskBizScope(o),
        routeId: line.routeId || o.routeId || '',
        routeName: line.routeName || o.routeName || '',
        requireCheckItems:
          line.requireCheckItems === true ||
          (!(line.routeId || o.routeId) && line.requireCheckItems !== false),
        _order: o,
      }
    }
  }
  return null
}

function filterCheckOrders(filters = {}, bizScope = EQUIPMENT_PLAN_BIZ_SCOPE.INSP) {
  const keyword = String(filters.keyword || '').trim()
  return equipmentState.inspectionTasks.filter((t) => {
    if (taskBizScope(t) !== bizScope) return false
    if (filters.status && t.status !== filters.status) return false
    if (filters.planDate && t.planDate !== filters.planDate) return false
    if (
      keyword &&
      !`${t.orderNo || t.taskNo}${t.executor || ''}${t.groupName || ''}`.includes(keyword)
    ) {
      return false
    }
    return true
  })
}

export function listInspectionTasks(filters = {}) {
  return filterCheckOrders(filters, EQUIPMENT_PLAN_BIZ_SCOPE.INSP)
}

export function listPatrolTasks(filters = {}) {
  return filterCheckOrders(filters, EQUIPMENT_PLAN_BIZ_SCOPE.PATROL)
}

/** 解析某日生产日历类型：手工覆盖 > 日历规则（停线优先于休息）> 生产日 */
export function getCalendarDayType(dateStr) {
  const key = dateStr || dayjs().format('YYYY-MM-DD')
  if (equipmentState.calendarDays[key]) return equipmentState.calendarDays[key]
  return resolveCalendarDayTypeByPolicy(key, equipmentState.calendarPolicy)
}

export function getCalendarPolicy() {
  return normalizeCalendarPolicy(equipmentState.calendarPolicy || createDefaultCalendarPolicy())
}

/**
 * 保存统一日历规则
 * @param {object} payload
 * @param {{ clearOverrides?: boolean }} [opts] clearOverrides=true 时清空全部手工日
 */
export function updateCalendarPolicy(payload = {}, opts = {}) {
  equipmentState.calendarPolicy = normalizeCalendarPolicy({
    ...(equipmentState.calendarPolicy || {}),
    ...payload,
  })
  if (opts.clearOverrides) {
    equipmentState.calendarDays = {}
  }
  return { ok: true, policy: getCalendarPolicy() }
}

/** 清除指定月份的手工覆盖（保留规则） */
export function clearCalendarOverridesInMonth(month = dayjs()) {
  const start = dayjs(month).startOf('month')
  const end = dayjs(month).endOf('month')
  let removed = 0
  Object.keys(equipmentState.calendarDays || {}).forEach((key) => {
    const d = dayjs(key)
    if (d.isBefore(start, 'day') || d.isAfter(end, 'day')) return
    delete equipmentState.calendarDays[key]
    removed += 1
  })
  return { ok: true, removed }
}

/** 仅生产日允许落库计划日；休息日/停线日（假日可标休息）按规则 skip 或 postpone */
export function isScheduleGenerateDay(dateStr) {
  return getCalendarDayType(dateStr) === CALENDAR_DAY_TYPE.WORK
}

/** 下一生产日（最多向后看 60 天） */
export function findNextWorkDay(dateStr, maxLook = 60) {
  let d = dayjs(dateStr || undefined).add(1, 'day')
  for (let i = 0; i < maxLook; i += 1) {
    const key = d.format('YYYY-MM-DD')
    if (isScheduleGenerateDay(key)) return key
    d = d.add(1, 'day')
  }
  return dayjs(dateStr || undefined)
    .add(1, 'day')
    .format('YYYY-MM-DD')
}

/**
 * 按生成规则解析本次计划日
 * - 未勾选跳过：休息日、停线日当天也生成
 * - 勾选跳过休息日/停线日：当天不生成
 * - 勾选跳过停线日且勾选顺延：停线日任务改到下一工作日
 */
export function resolveSchedulePlanDate(schedule = {}, runDate = dayjs()) {
  const today = dayjs(runDate).format('YYYY-MM-DD')
  const type = getCalendarDayType(today)

  if (isScheduleGenerateDay(today) || !scheduleSkipsDayType(schedule, type)) {
    return { skipped: false, planDate: today, postponed: false, message: '' }
  }
  if (type === CALENDAR_DAY_TYPE.STOP && schedulePostponesStopDay(schedule)) {
    const next = findNextWorkDay(today)
    return {
      skipped: false,
      planDate: next,
      postponed: true,
      fromDate: today,
      message: `今日为「停线日」，当天不生成；任务顺延至 ${next}`,
    }
  }
  return {
    skipped: true,
    planDate: '',
    postponed: false,
    message: `今日为「${type}」，按生成规则跳过任务生成`,
  }
}

/** 工作日执行时：前面被跳过且勾选顺延的停线日命中频次、顺延落点为本日 → 视为补跑 */
export function isPostponedCatchUpDue(schedule = {}, runDate = dayjs()) {
  const today = dayjs(runDate).format('YYYY-MM-DD')
  if (!isScheduleGenerateDay(today)) return false
  if (!schedulePostponesStopDay(schedule)) return false
  let d = dayjs(today).subtract(1, 'day')
  for (let i = 0; i < 14; i += 1) {
    const key = d.format('YYYY-MM-DD')
    if (isScheduleGenerateDay(key)) break
    if (
      getCalendarDayType(key) === CALENDAR_DAY_TYPE.STOP &&
      isScheduleDueOnDate(schedule, key) &&
      findNextWorkDay(key) === today
    ) {
      return true
    }
    d = d.subtract(1, 'day')
  }
  return false
}

/** 循环切换：生产日 → 休息日 → 停线日 → 清除自定义（回默认） */
export function cycleCalendarDay(dateStr) {
  const key = dateStr || dayjs().format('YYYY-MM-DD')
  const order = [CALENDAR_DAY_TYPE.WORK, CALENDAR_DAY_TYPE.REST, CALENDAR_DAY_TYPE.STOP]
  const cur = equipmentState.calendarDays[key]
  if (!cur) {
    equipmentState.calendarDays[key] = CALENDAR_DAY_TYPE.REST
    return equipmentState.calendarDays[key]
  }
  const idx = order.indexOf(cur)
  if (idx < 0 || idx === order.length - 1) {
    delete equipmentState.calendarDays[key]
    return getCalendarDayType(key)
  }
  equipmentState.calendarDays[key] = order[idx + 1]
  return equipmentState.calendarDays[key]
}

export function setCalendarDayType(dateStr, type) {
  const key = dateStr || dayjs().format('YYYY-MM-DD')
  if (!type) {
    delete equipmentState.calendarDays[key]
    return getCalendarDayType(key)
  }
  equipmentState.calendarDays[key] = type
  return type
}

function calendarKindRank(k) {
  return k === SCHEDULE_KIND.INSPECTION ? 0 : k === SCHEDULE_KIND.PATROL ? 1 : 2
}

function pickCalendarStatus(candidates = []) {
  let best = null
  let bestRank = -1
  candidates.forEach((s) => {
    const r = CALENDAR_TASK_STATUS_RANK[s] || 0
    if (r > bestRank) {
      bestRank = r
      best = s
    }
  })
  return best || CALENDAR_TASK_STATUS.WAIT_GENERATE
}

function repairStatusToCalendar(status) {
  if (status === REPAIR_STATUS.CLOSED) return CALENDAR_TASK_STATUS.REPAIR_DONE
  if (status === REPAIR_STATUS.DOING || status === REPAIR_STATUS.ACCEPT) {
    return CALENDAR_TASK_STATUS.REPAIR_DOING
  }
  if (status === REPAIR_STATUS.PENDING) return CALENDAR_TASK_STATUS.REPAIR_WAIT
  return null
}

function repairSourceForKind(kind) {
  if (kind === SCHEDULE_KIND.PATROL) return '巡检异常'
  if (kind === SCHEDULE_KIND.MAINTAIN) return '保养异常'
  return '点检异常'
}

/**
 * 同日多张单据 → 日历单据态（与列表头状态口径一致）
 */
function rollupCalendarDocStatus(statuses = []) {
  const list = (statuses || []).filter(Boolean)
  if (!list.length) return CALENDAR_TASK_STATUS.WAIT_GENERATE
  if (list.every((s) => s === EQUIPMENT_ORDER_STATUS.VOIDED)) {
    return CALENDAR_TASK_STATUS.VOIDED
  }
  if (list.some((s) => s === EQUIPMENT_ORDER_STATUS.PARTIAL)) {
    return CALENDAR_TASK_STATUS.DOING
  }
  const pending = list.filter((s) => s === EQUIPMENT_ORDER_STATUS.PENDING).length
  const doneLike = list.filter(
    (s) => s === EQUIPMENT_ORDER_STATUS.DONE || s === EQUIPMENT_ORDER_STATUS.VOIDED,
  ).length
  if (pending > 0 && doneLike > 0) return CALENDAR_TASK_STATUS.DOING
  if (pending === list.length) return CALENDAR_TASK_STATUS.WAIT_START
  if (pending > 0) return CALENDAR_TASK_STATUS.DOING
  return CALENDAR_TASK_STATUS.DONE
}

/**
 * 月历叠加：每种类型一条「类型·状态」
 * 状态：待生成 / 待执行 / 部分完成 / 已完成 / 已作废 / 维修待处理 / 维修中 / 维修完成
 * @returns {Record<string, { items: Array<{ kind: string, status: string, label: string, orderCount: number, doneCount: number, lineCount: number }> }>}
 */
export function getMonthCalendarTaskOverlay(month = dayjs()) {
  const start = dayjs(month).startOf('month')
  const end = dayjs(month).endOf('month')
  /** @type {Record<string, { planned: Set<string>, byKind: Map<string, any> }>} */
  const bucket = {}

  function ensure(date) {
    if (!bucket[date]) {
      bucket[date] = { planned: new Set(), byKind: new Map() }
    }
    return bucket[date]
  }

  function ensureKind(date, kind) {
    const day = ensure(date)
    if (!day.byKind.has(kind)) {
      day.byKind.set(kind, {
        kind,
        orderCount: 0,
        doneCount: 0,
        lineCount: 0,
        _docStatuses: [],
        deviceIds: new Set(),
        abnormalDeviceIds: new Set(),
      })
    }
    return day.byKind.get(kind)
  }

  // 向前多看 14 天：停线日顺延可能落到本月首日
  let scan = start.subtract(14, 'day')
  const scanEnd = end
  while (scan.isBefore(scanEnd) || scan.isSame(scanEnd, 'day')) {
    const dateStr = scan.format('YYYY-MM-DD')
    for (const sch of equipmentState.schedules || []) {
      if (sch.enabled === false) continue
      const due = isScheduleDueOnDate(sch, dateStr) || isPostponedCatchUpDue(sch, dateStr)
      if (!due) continue
      const planInfo = resolveSchedulePlanDate(sch, dateStr)
      if (planInfo.skipped || !planInfo.planDate) continue
      const land = planInfo.planDate
      if (dayjs(land).isBefore(start, 'day') || dayjs(land).isAfter(end, 'day')) continue
      ensure(land).planned.add(sch.kind || SCHEDULE_KIND.INSPECTION)
    }
    scan = scan.add(1, 'day')
  }

  function absorbOrder(kind, order) {
    const planDate = order.planDate
    if (!planDate) return
    if (dayjs(planDate).isBefore(start, 'day') || dayjs(planDate).isAfter(end, 'day')) return
    const row = ensureKind(planDate, kind)
    row.orderCount += 1
    const lines = Array.isArray(order.lines) ? order.lines : []
    const headerStatus = displayEquipmentOrderStatus(
      order.status || rollupOrderStatusFromLines(lines),
    )
    row._docStatuses.push(headerStatus)
    if (!lines.length) {
      row.lineCount += Number(order.lineCount) || 0
      row.doneCount += Number(order.doneCount) || 0
      return
    }
    lines.forEach((l) => {
      row.lineCount += 1
      if (l.deviceId) row.deviceIds.add(l.deviceId)
      const st = String(l.status || '')
      if (
        st === INSPECTION_TASK_STATUS.VOIDED ||
        st === MAINTAIN_ORDER_STATUS.VOIDED ||
        st === '作废'
      ) {
        return
      }
      if (
        st === INSPECTION_TASK_STATUS.ABNORMAL ||
        st === MAINTAIN_ORDER_STATUS.ABNORMAL ||
        String(l.sheetConclusion || '').startsWith('异常')
      ) {
        row.doneCount += 1
        if (l.deviceId) row.abnormalDeviceIds.add(l.deviceId)
      } else if (
        st === INSPECTION_TASK_STATUS.DONE ||
        st === INSPECTION_TASK_STATUS.WATCH ||
        st === MAINTAIN_ORDER_STATUS.DONE
      ) {
        row.doneCount += 1
      }
    })
  }

  for (const o of equipmentState.inspectionTasks || []) {
    const kind =
      o.bizScope === EQUIPMENT_PLAN_BIZ_SCOPE.PATROL
        ? SCHEDULE_KIND.PATROL
        : SCHEDULE_KIND.INSPECTION
    absorbOrder(kind, o)
  }
  for (const o of equipmentState.maintainOrders || []) {
    absorbOrder(SCHEDULE_KIND.MAINTAIN, o)
  }

  const out = {}
  const allDates = new Set([...Object.keys(bucket)])
  allDates.forEach((date) => {
    const { planned, byKind } = bucket[date] || { planned: new Set(), byKind: new Map() }
    const kinds = new Set([...planned, ...byKind.keys()])
    const items = [...kinds]
      .sort((a, b) => calendarKindRank(a) - calendarKindRank(b))
      .map((kind) => {
        const row = byKind.get(kind)
        const candidates = []
        if (!row || row.orderCount === 0) {
          candidates.push(CALENDAR_TASK_STATUS.WAIT_GENERATE)
        } else {
          candidates.push(rollupCalendarDocStatus(row._docStatuses))

          const source = repairSourceForKind(kind)
          const deviceSet = row.abnormalDeviceIds.size ? row.abnormalDeviceIds : row.deviceIds
          for (const r of equipmentState.repairOrders || []) {
            if (r.source !== source) continue
            // 按报修日对齐到日历日，避免跨日维修状态互相盖住
            const repairDay = dayjs(r.reportedAt || r.createdAt || '').format('YYYY-MM-DD')
            if (!repairDay || repairDay === 'Invalid Date' || repairDay !== date) continue
            if (deviceSet.size && !repairOrderDeviceIds(r).some((id) => deviceSet.has(id))) continue
            const cal = repairStatusToCalendar(normalizeRepairStatus(r.status))
            if (cal) candidates.push(cal)
          }
        }
        const status = pickCalendarStatus(candidates)
        return {
          kind,
          status,
          label: `${kind}·${status}`,
          orderCount: row?.orderCount || 0,
          doneCount: row?.doneCount || 0,
          lineCount: row?.lineCount || 0,
        }
      })
    if (items.length) out[date] = { items }
  })
  return out
}

/** 调度可选设备范围：空 = 不额外收窄 */
function filterDevicesBySchedule(devices = [], deviceIds = []) {
  const ids = Array.isArray(deviceIds) ? deviceIds.filter(Boolean) : []
  if (!ids.length) return devices
  const set = new Set(ids)
  return devices.filter((d) => set.has(d.id))
}

/**
 * 解析调度派工：人员 → 执行人姓名；班组 → 班组长作默认执行人 + 班组快照
 * @returns {{ ok: boolean, message?: string, executor: string, groupId: string, groupName: string, assignType: string }}
 */
export function resolveScheduleAssignee(schedule = {}) {
  if (schedule.assignType === SCHEDULE_ASSIGN_TYPE.DEVICE_OWNER) {
    return {
      ok: true,
      message: '',
      executor: '',
      groupId: '',
      groupName: '',
      assignType: SCHEDULE_ASSIGN_TYPE.DEVICE_OWNER,
    }
  }
  const assignType =
    schedule.assignType === SCHEDULE_ASSIGN_TYPE.GROUP
      ? SCHEDULE_ASSIGN_TYPE.GROUP
      : SCHEDULE_ASSIGN_TYPE.PERSON
  if (assignType === SCHEDULE_ASSIGN_TYPE.GROUP) {
    const groupId = String(schedule.groupId || '').trim()
    const group = groupId ? getEmployeeGroupById(groupId) : null
    const groupName = group?.name || String(schedule.groupName || '').trim()
    if (!groupId && !groupName) {
      return {
        ok: false,
        message: '请选择派工班组',
        executor: '',
        groupId: '',
        groupName: '',
        assignType,
      }
    }
    const executor = String(group?.leaderName || schedule.assigneeName || groupName || '').trim()
    return {
      ok: !!executor || !!groupName,
      message: executor || groupName ? '' : '班组缺少班组长，无法派工',
      executor: executor || groupName,
      groupId: group?.id || groupId,
      groupName,
      assignType,
    }
  }
  const executor = String(schedule.assigneeName || '').trim()
  return {
    ok: !!executor,
    message: executor ? '' : '请选择派工人员',
    executor,
    groupId: '',
    groupName: '',
    assignType,
  }
}

function listCheckStandards(bizScope) {
  const isPatrol = bizScope === EQUIPMENT_PLAN_BIZ_SCOPE.PATROL
  const standards = isPatrol
    ? listEnabledPatrolPlanAsStandards()
    : listEnabledInspectionPlanAsStandards()
  if (!isPatrol && !standards.length) {
    return equipmentState.standards.filter((s) => s.enabled)
  }
  return standards
}

function deviceMatchesCheckStandard(device, std, isPatrol) {
  if (!device || device.archived || device.status === EQUIPMENT_STATUS.SCRAPPED) return false
  if (!isPatrol && device.inspPlanId) return device.inspPlanId === std.id
  if (std.scopeType || (std.objects && std.objects.length)) {
    return equipmentPlanMatchesDevice(std, device)
  }
  return device.category === std.category
}

/** 与生成逻辑同一套：设备匹配启用方案，未匹配的辅助设备沿用主设备方案 */
function collectCheckPlanPairs(bizScope, deviceIds = [], auxiliaryParentById = {}) {
  const isPatrol = bizScope === EQUIPMENT_PLAN_BIZ_SCOPE.PATROL
  const pairs = []
  const matchedDeviceIds = new Set()
  listCheckStandards(bizScope).forEach((std) => {
    const devices = filterDevicesBySchedule(
      equipmentState.devices.filter((d) => deviceMatchesCheckStandard(d, std, isPatrol)),
      deviceIds,
    )
    devices.forEach((device) => {
      pairs.push({ device, std })
      matchedDeviceIds.add(device.id)
    })
  })
  Object.keys(auxiliaryParentById).forEach((auxId) => {
    if (matchedDeviceIds.has(auxId)) return
    if (deviceIds.length && !deviceIds.includes(auxId)) return
    const device = getDeviceById(auxId)
    if (!device || device.archived || device.status === EQUIPMENT_STATUS.SCRAPPED) return
    const parentPair = pairs.find((pair) => pair.device.id === auxiliaryParentById[auxId])
    if (!parentPair) return
    pairs.push({ device, std: parentPair.std, inheritedFromParent: true })
    matchedDeviceIds.add(auxId)
  })
  return pairs
}

function checkPlanPreviewRow(device, std, extra = {}) {
  return {
    key: `${device.id}-${std?.id || 'none'}${extra.seq ? `-${extra.seq}` : ''}`,
    deviceId: device.id,
    deviceCode: device.code || '',
    deviceName: device.name || '',
    planId: std?.id || '',
    planName: std?.name || '',
    matched: Boolean(std?.id || std?.name),
    ...extra,
  }
}

/**
 * 新增点检/巡检：按所选设备或本次巡检站点预览将匹配到的启用方案
 */
export function previewCheckPlanMatches(bizScope, payload = {}) {
  const scope =
    bizScope === EQUIPMENT_PLAN_BIZ_SCOPE.PATROL
      ? EQUIPMENT_PLAN_BIZ_SCOPE.PATROL
      : EQUIPMENT_PLAN_BIZ_SCOPE.INSP
  if (
    scope === EQUIPMENT_PLAN_BIZ_SCOPE.PATROL &&
    (String(payload.routeId || '').trim() || Array.isArray(payload.stops))
  ) {
    const configured = Array.isArray(payload.stops) ? payload.stops : []
    return expandPatrolRouteStops({ stops: configured })
      .map((stop) => {
        const device = getDeviceById(stop.deviceId)
        if (!device) return null
        let std = resolvePatrolStandardForDevice(device, stop.standardId)
        if (!std && stop.parentDeviceId) {
          const parent = getDeviceById(stop.parentDeviceId)
          const parentStop = configured.find((item) => item.deviceId === stop.parentDeviceId)
          if (parent) std = resolvePatrolStandardForDevice(parent, parentStop?.standardId)
        }
        return checkPlanPreviewRow(device, std, { seq: stop.seq })
      })
      .filter(Boolean)
  }
  const { deviceIds, auxiliaryParentById } = expandMaintainManualDevices(payload)
  const pairs = collectCheckPlanPairs(scope, deviceIds, auxiliaryParentById)
  const rows = pairs.map((pair) => checkPlanPreviewRow(pair.device, pair.std))
  const matchedIds = new Set(pairs.map((pair) => pair.device.id))
  deviceIds.forEach((id) => {
    if (matchedIds.has(id)) return
    const device = getDeviceById(id)
    if (!device) return
    rows.push(checkPlanPreviewRow(device, null))
  })
  return rows
}

/**
 * 按点检/巡检方案生成当日工单头 + 设备明细
 * 模板：该类型全部启用模板自动匹配设备；deviceIds 再求交；同派工聚合成一张头
 */
/**
 * @param {object} [opts]
 * @param {string[]} [opts.deviceIds]
 * @param {string} [opts.planDate] 指定计划日时不再做日历拦截（由调度策略已解析）
 * @param {string} [opts.remark]
 * @param {string} [opts.executor] 派工执行人
 * @param {string} [opts.groupId]
 * @param {string} [opts.groupName]
 * @param {string} [opts.assignType]
 * @param {string} [opts.scheduleId]
 */
function generateCheckTasksForToday(bizScope, operator = 'admin1', opts = {}) {
  const isPatrol = bizScope === EQUIPMENT_PLAN_BIZ_SCOPE.PATROL
  const label = isPatrol ? '巡检' : '点检'
  const deviceIds = Array.isArray(opts) ? opts : opts.deviceIds || []
  const planDate = (!Array.isArray(opts) && opts.planDate) || dayjs().format('YYYY-MM-DD')
  const extraRemark = (!Array.isArray(opts) && opts.remark) || ''
  const groupId = (!Array.isArray(opts) && opts.groupId) || ''
  const groupName = (!Array.isArray(opts) && opts.groupName) || ''
  const assignType =
    (!Array.isArray(opts) && opts.assignType) ||
    (groupId ? SCHEDULE_ASSIGN_TYPE.GROUP : SCHEDULE_ASSIGN_TYPE.PERSON)
  const executor =
    (!Array.isArray(opts) && opts.executor) ||
    (assignType === SCHEDULE_ASSIGN_TYPE.PERSON ? operator || '当前操作人' : '')
  const scheduleId = (!Array.isArray(opts) && opts.scheduleId) || ''
  const taskSource =
    (!Array.isArray(opts) && opts.taskSource) ||
    (scheduleId ? CHECK_ORDER_SOURCE.SCHEDULE : CHECK_ORDER_SOURCE.MANUAL)
  const orderNo = (!Array.isArray(opts) && String(opts.orderNo || '').trim()) || ''
  if (!opts.planDate && !isScheduleGenerateDay(planDate)) {
    return {
      ok: true,
      created: 0,
      lineCreated: 0,
      skipped: true,
      message: `今日为「${getCalendarDayType(planDate)}」，跳过${label}任务生成`,
    }
  }
  const auxiliaryParentById = opts.auxiliaryParentById || {}
  const pairs = collectCheckPlanPairs(bizScope, deviceIds, auxiliaryParentById)
  if (!pairs.length) return { ok: true, created: 0, lineCreated: 0 }

  let lineCreated = 0
  const touchedHeaders = new Set()

  if (assignType === SCHEDULE_ASSIGN_TYPE.DEVICE_OWNER) {
    // 按设备台账责任人各自聚单
    pairs.forEach(({ device, std }) => {
      const parentId = auxiliaryParentById[device.id]
      const ownerDevice = (parentId && getDeviceById(parentId)) || device
      const owner = String(ownerDevice.responsible || '').trim() || operator || '当前操作人'
      const header = findOrCreateCheckOrderHeader({
        planDate,
        bizScope,
        assignType: SCHEDULE_ASSIGN_TYPE.DEVICE_OWNER,
        executor: owner,
        groupId: '',
        groupName: '',
        scheduleId,
        operator,
        remark: extraRemark,
        taskSource,
        orderNo,
      })
      if (extraRemark && !header.remark) header.remark = extraRemark
      if (addCheckOrderLine(header, device, std)) lineCreated += 1
      touchedHeaders.add(header)
    })
  } else {
    const header = findOrCreateCheckOrderHeader({
      planDate,
      bizScope,
      assignType,
      executor,
      groupId,
      groupName,
      scheduleId,
      operator,
      remark: extraRemark,
      taskSource,
      orderNo,
    })
    if (extraRemark && !header.remark) header.remark = extraRemark
    pairs.forEach(({ device, std }) => {
      if (addCheckOrderLine(header, device, std)) lineCreated += 1
    })
    touchedHeaders.add(header)
  }

  touchedHeaders.forEach((h) => syncCheckOrderHeader(h))
  return {
    ok: true,
    created: lineCreated ? touchedHeaders.size : 0,
    lineCreated,
    orderId: [...touchedHeaders][0]?.id,
  }
}

export function generateInspectionTasksForToday(operator = 'admin1', deviceIdsOrOpts = []) {
  const opts = Array.isArray(deviceIdsOrOpts)
    ? { deviceIds: deviceIdsOrOpts }
    : deviceIdsOrOpts || {}
  return generateCheckTasksForToday(EQUIPMENT_PLAN_BIZ_SCOPE.INSP, operator, opts)
}

export function generatePatrolTasksForToday(operator = 'admin1', deviceIdsOrOpts = []) {
  const opts = Array.isArray(deviceIdsOrOpts)
    ? { deviceIds: deviceIdsOrOpts }
    : deviceIdsOrOpts || {}
  if (opts.routeId) return generatePatrolTasksFromRoute(opts.routeId, operator, opts)
  return generateCheckTasksForToday(EQUIPMENT_PLAN_BIZ_SCOPE.PATROL, operator, opts)
}

function resolvePatrolStandardForDevice(device, preferredStandardId = '') {
  if (preferredStandardId) {
    const fromTpl = planTemplateToLegacyStandard(getEquipmentPlanTemplateById(preferredStandardId))
    if (fromTpl) return fromTpl
    const fromStd = equipmentState.standards.find((s) => s.id === preferredStandardId)
    if (fromStd) return fromStd
  }
  const list = listEnabledPatrolPlanAsStandards()
  const hit = list.find((std) => {
    if (std.scopeType || (std.objects && std.objects.length)) {
      return equipmentPlanMatchesDevice(std, device)
    }
    return device.category === std.category
  })
  return hit || list[0] || null
}

/**
 * 勾选一起巡检的站点，把未排除的辅助设备插到该站后面。
 * 已归档、已报废，以及路线里已经单独占站的设备不再重复纳入。
 */
export function expandPatrolRouteStops(route = {}) {
  const stops = Array.isArray(route.stops) ? route.stops : []
  const expanded = []
  const seen = new Set()
  stops.forEach((stop) => {
    const deviceId = String(stop?.deviceId || '').trim()
    const device = getDeviceById(deviceId)
    if (!device || device.archived || device.status === EQUIPMENT_STATUS.SCRAPPED) return
    if (!seen.has(device.id)) {
      expanded.push({
        ...stop,
        deviceId: device.id,
        deviceCode: device.code || stop.deviceCode || '',
        deviceName: device.name || stop.deviceName || '',
        parentDeviceId: '',
      })
      seen.add(device.id)
    }
    if (stop.includeAuxiliaries !== true) return
    const excluded = new Set(
      (Array.isArray(stop.excludedAuxiliaryIds) ? stop.excludedAuxiliaryIds : [])
        .map((id) => String(id || '').trim())
        .filter(Boolean),
    )
    listAuxiliaryDevices(device.id).forEach((aux) => {
      if (!aux?.id || aux.archived || aux.status === EQUIPMENT_STATUS.SCRAPPED) return
      if (excluded.has(aux.id) || seen.has(aux.id)) return
      expanded.push({
        ...stop,
        id: `${stop.id || 'stop'}-aux-${aux.id}`,
        deviceId: aux.id,
        deviceCode: aux.code || '',
        deviceName: aux.name || '',
        standardId: '',
        standardName: '',
        parentDeviceId: device.id,
        requireScan: stop.requireScan !== false,
        requireCheckItems: stop.requireCheckItems === true,
        remark: '',
      })
      seen.add(aux.id)
    })
  })
  return expanded.map((stop, index) => ({ ...stop, seq: index + 1 }))
}

export function generatePatrolTasksFromRoute(routeId, operator = 'admin1', opts = {}) {
  const route = getPatrolRouteById(routeId)
  if (!route) return { ok: false, created: 0, lineCreated: 0, message: '巡检路线不存在' }
  if (!route.enabled) return { ok: false, created: 0, lineCreated: 0, message: '巡检路线未启用' }
  const overrideStops = Array.isArray(opts.stops) ? opts.stops : null
  const configuredStops = overrideStops
    ? overrideStops
        .map((stop, index) => normalizePatrolRouteStop(stop, index))
        .filter((stop) => stop.deviceId)
    : Array.isArray(route.stops)
      ? route.stops
      : []
  if (!configuredStops.length)
    return {
      ok: false,
      created: 0,
      lineCreated: 0,
      message: overrideStops ? '请为站点选择设备' : '路线未配置站点',
    }
  if (overrideStops) {
    const ids = []
    configuredStops.forEach((stop) => {
      ids.push(stop.deviceId)
      if (stop.includeAuxiliaries !== true) return
      const excluded = new Set(stop.excludedAuxiliaryIds || [])
      listAuxiliaryDevices(stop.deviceId).forEach((aux) => {
        if (!aux?.id || aux.archived || aux.status === EQUIPMENT_STATUS.SCRAPPED) return
        if (!excluded.has(aux.id)) ids.push(aux.id)
      })
    })
    if (new Set(ids).size !== ids.length) {
      return {
        ok: false,
        created: 0,
        lineCreated: 0,
        message: '同一任务内设备不可重复，含勾选纳入的辅助设备',
      }
    }
  }
  const stops = expandPatrolRouteStops({ ...route, stops: configuredStops })

  const planDate = opts.planDate || dayjs().format('YYYY-MM-DD')
  const extraRemark = opts.remark || ''
  const groupId = opts.groupId || ''
  const groupName = opts.groupName || ''
  const assignType =
    opts.assignType || (groupId ? SCHEDULE_ASSIGN_TYPE.GROUP : SCHEDULE_ASSIGN_TYPE.PERSON)
  const executor =
    opts.executor || (assignType === SCHEDULE_ASSIGN_TYPE.PERSON ? operator || '当前操作人' : '')
  const scheduleId = opts.scheduleId || ''
  const taskSource =
    opts.taskSource || (scheduleId ? CHECK_ORDER_SOURCE.SCHEDULE : CHECK_ORDER_SOURCE.MANUAL)

  if (!opts.planDate && !isScheduleGenerateDay(planDate)) {
    return {
      ok: true,
      created: 0,
      lineCreated: 0,
      skipped: true,
      message: `今日为「${getCalendarDayType(planDate)}」，跳过巡检任务生成`,
    }
  }

  const header = findOrCreateCheckOrderHeader({
    planDate,
    bizScope: EQUIPMENT_PLAN_BIZ_SCOPE.PATROL,
    assignType,
    executor,
    groupId,
    groupName,
    scheduleId,
    operator,
    remark: extraRemark || `路线：${route.name}`,
    taskSource,
    routeId: route.id,
    routeName: route.name,
    orderNo: String(opts.orderNo || '').trim(),
  })
  if (extraRemark && !header.remark) header.remark = extraRemark
  header.routeId = route.id
  header.routeName = route.name

  let lineCreated = 0
  const stopCount = stops.length
  stops.forEach((stop, index) => {
    const device = getDeviceById(stop.deviceId)
    if (!device || device.archived || device.status === EQUIPMENT_STATUS.SCRAPPED) return
    let std = resolvePatrolStandardForDevice(device, stop.standardId)
    if (!std && stop.parentDeviceId) {
      const parent = getDeviceById(stop.parentDeviceId)
      const parentStop = configuredStops.find((item) => item.deviceId === stop.parentDeviceId)
      if (parent) std = resolvePatrolStandardForDevice(parent, parentStop?.standardId)
    }
    if (!std) return
    if (
      addCheckOrderLine(header, device, std, {
        routeId: route.id,
        routeName: route.name,
        routeStopSeq: stop.seq || index + 1,
        routeStopCount: stopCount,
        requireScan: stop.requireScan !== false,
        requireCheckItems: stop.requireCheckItems === true,
      })
    ) {
      lineCreated += 1
    }
  })
  syncCheckOrderHeader(header)
  return {
    ok: true,
    created: lineCreated ? 1 : 0,
    lineCreated,
    orderId: header.id,
    routeId: route.id,
    routeName: route.name,
  }
}

/** 执行人多选组件回写顿号拼接字符串，也兼容数组 */
function parseAssigneeNames(payload = {}) {
  const raw = payload.assigneeNames
  if (Array.isArray(raw)) {
    return raw.map((s) => String(s || '').trim()).filter(Boolean)
  }
  const text = String(raw || payload.executor || '').trim()
  if (!text) return []
  return text
    .split(/[,，、;；]+/)
    .map((s) => s.trim())
    .filter(Boolean)
}

/**
 * 手工新增点检/巡检任务（按所选设备匹配启用方案生成明细）
 * @param {'点检'|'巡检'} bizScope
 */
export function createManualCheckTasks(bizScope, payload = {}, operator = 'admin1') {
  const scope =
    bizScope === EQUIPMENT_PLAN_BIZ_SCOPE.PATROL
      ? EQUIPMENT_PLAN_BIZ_SCOPE.PATROL
      : EQUIPMENT_PLAN_BIZ_SCOPE.INSP
  const routeId = String(payload.routeId || '').trim()
  let deviceIds = Array.isArray(payload.deviceIds) ? payload.deviceIds.filter(Boolean) : []
  const auxiliaryParentById = {}
  const includeAuxiliaryDeviceIds = Array.isArray(payload.includeAuxiliaryDeviceIds)
    ? payload.includeAuxiliaryDeviceIds.filter(Boolean)
    : payload.includeAuxiliaries
      ? [...deviceIds]
      : []
  const excludedAuxiliaryKeys = new Set(
    (Array.isArray(payload.excludedAuxiliaries) ? payload.excludedAuxiliaries : [])
      .map((item) => `${item?.parentId || ''}::${item?.auxId || ''}`)
      .filter((key) => key !== '::'),
  )
  if (includeAuxiliaryDeviceIds.length && !(scope === EQUIPMENT_PLAN_BIZ_SCOPE.PATROL && routeId)) {
    includeAuxiliaryDeviceIds.forEach((parentId) => {
      if (!deviceIds.includes(parentId)) return
      listAuxiliaryDevices(parentId).forEach((aux) => {
        if (!aux?.id || aux.archived || aux.status === EQUIPMENT_STATUS.SCRAPPED) return
        if (excludedAuxiliaryKeys.has(`${parentId}::${aux.id}`)) return
        if (!auxiliaryParentById[aux.id]) auxiliaryParentById[aux.id] = parentId
        if (!deviceIds.includes(aux.id)) deviceIds.push(aux.id)
      })
    })
  }
  const routeStops = Array.isArray(payload.stops) ? payload.stops : null
  if (scope === EQUIPMENT_PLAN_BIZ_SCOPE.PATROL && routeId) {
    if (routeStops && !routeStops.some((stop) => String(stop?.deviceId || '').trim())) {
      return { ok: false, message: '请为站点选择设备' }
    }
  } else if (!deviceIds.length) {
    return { ok: false, message: '请选择设备' }
  }
  const planDate = String(payload.planDate || '').trim() || dayjs().format('YYYY-MM-DD')
  const orderNo = String(payload.orderNo || '').trim()
  if (
    orderNo &&
    (equipmentState.inspectionTasks || []).some(
      (row) => row.orderNo === orderNo || row.taskNo === orderNo,
    )
  ) {
    return { ok: false, message: `任务单号「${orderNo}」已存在` }
  }
  const assignType = payload.assignType || SCHEDULE_ASSIGN_TYPE.PERSON
  let executor = ''
  let groupId = ''
  let groupName = ''
  if (assignType === SCHEDULE_ASSIGN_TYPE.PERSON) {
    const names = parseAssigneeNames(payload)
    if (!names.length) return { ok: false, message: '请选择执行人' }
    executor = names.join('、')
  } else if (assignType === SCHEDULE_ASSIGN_TYPE.GROUP) {
    groupId = String(payload.groupId || '').trim()
    if (!groupId) return { ok: false, message: '请选择班组' }
    const group = getEmployeeGroupById(groupId)
    groupName = group?.name || String(payload.groupName || '').trim()
  }
  if (
    orderNo &&
    assignType === SCHEDULE_ASSIGN_TYPE.DEVICE_OWNER &&
    !(scope === EQUIPMENT_PLAN_BIZ_SCOPE.PATROL && routeId)
  ) {
    const owners = new Set()
    deviceIds.forEach((id) => {
      const device = getDeviceById(id)
      if (!device) return
      const parentId = auxiliaryParentById[device.id]
      const ownerDevice = (parentId && getDeviceById(parentId)) || device
      owners.add(String(ownerDevice.responsible || '').trim() || operator || '当前操作人')
    })
    if (owners.size > 1) {
      return { ok: false, message: '设备负责人派工会按负责人拆成多张工单，不能手填同一个任务单号' }
    }
  }
  const genOpts = {
    orderNo,
    deviceIds,
    planDate,
    remark: String(payload.remark || '').trim(),
    executor,
    groupId,
    groupName,
    assignType,
    taskSource: CHECK_ORDER_SOURCE.MANUAL,
    routeId,
    auxiliaryParentById,
    stops: routeStops || undefined,
  }
  const res =
    scope === EQUIPMENT_PLAN_BIZ_SCOPE.PATROL && routeId
      ? generatePatrolTasksFromRoute(routeId, operator, genOpts)
      : generateCheckTasksForToday(scope, operator, genOpts)
  if (res.skipped) {
    return { ok: false, message: res.message || '今日不可生成任务', ...res }
  }
  if (!res.ok && res.message) return res
  if (!res.lineCreated) {
    return {
      ok: false,
      message: routeId
        ? '未生成明细：请确认路线站点设备有效且已匹配启用巡检方案'
        : '未生成明细：请确认设备已匹配启用方案，且当日无重复待执行行',
      ...res,
    }
  }
  return { ok: true, ...res }
}

export function createManualInspectionTasks(payload = {}, operator = 'admin1') {
  return createManualCheckTasks(EQUIPMENT_PLAN_BIZ_SCOPE.INSP, payload, operator)
}

export function createManualPatrolTasks(payload = {}, operator = 'admin1') {
  return createManualCheckTasks(EQUIPMENT_PLAN_BIZ_SCOPE.PATROL, payload, operator)
}

function normalizeItemConclusion(raw) {
  if (raw === CHECK_ITEM_CONCLUSION.ABNORMAL || raw === false || raw === '异常') {
    return CHECK_ITEM_CONCLUSION.ABNORMAL
  }
  if (raw === CHECK_ITEM_CONCLUSION.WATCH || raw === '待观察') {
    return CHECK_ITEM_CONCLUSION.WATCH
  }
  if (raw === true || raw === CHECK_ITEM_CONCLUSION.OK || raw === '正常') {
    return CHECK_ITEM_CONCLUSION.OK
  }
  // 兼容旧 { ok: boolean }
  if (raw && typeof raw === 'object') {
    if (raw.conclusion) return normalizeItemConclusion(raw.conclusion)
    if (raw.ok === false) return CHECK_ITEM_CONCLUSION.ABNORMAL
  }
  return CHECK_ITEM_CONCLUSION.OK
}

/**
 * 执行点检/巡检明细行（入参为行 id；兼容误传工单头 id 且仅 1 行时）
 * payload.results[itemId] = { conclusion|ok, value, note }
 * payload.affectProduction / severeAbnormal / createRepair / markAsWatch
 * markAsWatch 与 createRepair 互斥：有异常项时可选「待观察」闭环（不转维修）
 */
export function executeInspectionTask(id, payload = {}, operator = 'admin1') {
  let lineMeta = getCheckOrderLineById(id)
  let order = lineMeta?._order
  let line = order ? (order.lines || []).find((l) => l.id === id) : null
  if (!line) {
    order = getCheckOrderById(id)
    if (order && (order.lines || []).length === 1) {
      line = order.lines[0]
      lineMeta = { ...line, orderNo: order.orderNo || order.taskNo, bizScope: taskBizScope(order) }
    }
  }
  if (!line || !order) return { ok: false, message: '明细不存在' }
  if (line.status !== INSPECTION_TASK_STATUS.PENDING) {
    return { ok: false, message: '明细已执行，不可重复提交' }
  }
  const scope = taskBizScope(order)
  const isPatrol = scope === EQUIPMENT_PLAN_BIZ_SCOPE.PATROL
  const standard =
    equipmentState.standards.find((s) => s.id === line.standardId) ||
    planTemplateToLegacyStandard(getEquipmentPlanTemplateById(line.standardId))
  const items =
    Array.isArray(payload.items) && payload.items.length
      ? payload.items
      : resolveStandardItems(standard || { id: line.standardId })

  /** 打卡型站点：不填检查项，直接正常 / 登记异常 */
  const quickMode = !!payload.quickMode || (isPatrol && line.requireCheckItems === false)
  let results = []
  if (quickMode && payload.quickMode !== false) {
    const conclusion = normalizeItemConclusion(payload.quickConclusion || CHECK_ITEM_CONCLUSION.OK)
    const note = String(payload.remark || payload.quickNote || '').trim()
    if (
      (conclusion === CHECK_ITEM_CONCLUSION.ABNORMAL ||
        conclusion === CHECK_ITEM_CONCLUSION.WATCH) &&
      !note
    ) {
      return { ok: false, message: '请填写异常说明' }
    }
    results = [
      {
        itemId: 'route-checkin',
        name: '到站确认',
        checkType: '勾选',
        standard: '目视正常即可通过',
        conclusion,
        optionValue: conclusion,
        ok: conclusion === CHECK_ITEM_CONCLUSION.OK,
        value: '',
        note,
      },
    ]
  } else {
    const resultMap = payload.results || {}
    results = items.map((item) => {
      const r = resultMap[item.id] || {}
      const conclusion = normalizeItemConclusion(r.conclusion != null ? r.conclusion : r)
      return {
        itemId: item.id,
        name: item.name,
        checkType: item.checkType,
        standard: item.standard,
        conclusion,
        optionValue: r.optionValue || '',
        ok: conclusion === CHECK_ITEM_CONCLUSION.OK,
        value: r.value ?? '',
        note: String(r.note || '').trim(),
      }
    })
    const missingNote = results.find(
      (r) =>
        (r.conclusion === CHECK_ITEM_CONCLUSION.ABNORMAL ||
          r.conclusion === CHECK_ITEM_CONCLUSION.WATCH) &&
        !r.note,
    )
    if (missingNote) {
      return {
        ok: false,
        message: `「${missingNote.name}」为${missingNote.conclusion}，请填写现象说明`,
      }
    }
  }
  const hasAbnormal = results.some((r) => r.conclusion === CHECK_ITEM_CONCLUSION.ABNORMAL)
  const hasWatch = results.some((r) => r.conclusion === CHECK_ITEM_CONCLUSION.WATCH)

  const markAsWatch = hasAbnormal && !!payload.markAsWatch
  const createRepair = hasAbnormal && !markAsWatch && payload.createRepair !== false
  const affectProduction = createRepair && !!payload.affectProduction
  const severeAbnormal = createRepair && !!payload.severeAbnormal

  line.results = results
  line.executor = payload.executor || operator
  line.executedAt = nowText()
  line.remark = payload.remark || ''
  line.affectProduction = affectProduction
  line.severeAbnormal = severeAbnormal
  line.markAsWatch = markAsWatch
  // 点巡结论：正常 / 异常 / 待观察 / 维修（影响生产|严重故障）
  line.sheetConclusion = resolveCheckSheetConclusion({
    hasAbnormal,
    hasWatch,
    markAsWatch,
    createRepair,
    affectProduction,
    severeAbnormal,
  })
  line.disposition = markAsWatch ? 'watch' : createRepair ? 'repair' : hasAbnormal ? 'none' : ''
  if (hasAbnormal && markAsWatch) {
    // 有异常项但处置选「待观察」：整单按待观察闭环
    line.status = INSPECTION_TASK_STATUS.WATCH
  } else if (hasAbnormal) {
    line.status = INSPECTION_TASK_STATUS.ABNORMAL
  } else if (hasWatch) {
    line.status = INSPECTION_TASK_STATUS.WATCH
  } else {
    line.status = INSPECTION_TASK_STATUS.DONE
  }
  syncCheckOrderHeader(order)

  let repair = null
  const device = getDeviceById(line.deviceId)
  if (createRepair) {
    const abnormalNames = results
      .filter((r) => r.conclusion === CHECK_ITEM_CONCLUSION.ABNORMAL)
      .map((r) => r.name)
      .join('、')
    const res = addRepairOrder(
      {
        deviceId: line.deviceId,
        source: isPatrol ? '巡检异常' : '点检异常',
        sourceOrderNo: order.orderNo || order.taskNo || '',
        faultDesc: `${isPatrol ? '巡检' : '点检'} ${order.orderNo || order.taskNo} / ${line.deviceCode} 异常项：${abnormalNames}${affectProduction ? '（影响生产）' : ''}`,
        reporter: line.executor,
        remark: severeAbnormal ? '严重异常' : '',
        checkLineId: line.id,
        checkOrderId: order.id,
      },
      operator,
    )
    if (res.ok) {
      repair = res.order
      line.repairOrderId = repair.id
      line.repairOrderNo = repair.orderNo
    }
  } else if (severeAbnormal && device) {
    // 严重异常且不转单：台账改「故障」；待观察不改状态
    if (device.status === EQUIPMENT_STATUS.IN_USE || device.status === EQUIPMENT_STATUS.IDLE) {
      device.status = EQUIPMENT_STATUS.FAULT
      device.updatedAt = nowText()
    }
  }

  logOp(
    order,
    '执行',
    `${line.deviceCode || line.deviceName || '设备'} ${line.sheetConclusion || ''}`.trim(),
    operator,
  )
  return {
    ok: true,
    task: {
      ...line,
      orderId: order.id,
      orderNo: order.orderNo || order.taskNo,
      planDate: order.planDate,
    },
    markAsWatch,
    order,
    repair,
    affectProduction,
    severeAbnormal,
  }
}

/**
 * 作废点检/巡检待执行明细（未执行作废，不计完成）
 */
export function voidCheckOrderLine(lineId, operator = 'admin1', remark = '作废') {
  const meta = getCheckOrderLineById(lineId)
  if (!meta?._order) return { ok: false, message: '明细不存在' }
  const order = meta._order
  const line = (order.lines || []).find((l) => l.id === lineId)
  if (!line) return { ok: false, message: '明细不存在' }
  if (line.status !== INSPECTION_TASK_STATUS.PENDING) {
    return { ok: false, message: '仅待执行明细可作废' }
  }
  line.status = INSPECTION_TASK_STATUS.VOIDED
  line.executor = operator
  line.executedAt = nowText()
  line.remark = remark || '作废'
  line.disposition = 'voided'
  line.sheetConclusion = ''
  syncCheckOrderHeader(order)
  logOp(
    order,
    '作废明细',
    `${line.deviceCode || line.deviceName || ''} ${remark || '作废'}`.trim(),
    operator,
  )
  return { ok: true, line, order }
}

/**
 * 整单作废点检/巡检：仅工单头「待执行」时，作废全部待执行明细
 */
export function voidCheckOrder(id, operator = 'admin1', remark = '整单作废') {
  const order = getCheckOrderById(id)
  if (!order) return { ok: false, message: '工单不存在' }
  if (order.status !== EQUIPMENT_ORDER_STATUS.PENDING) {
    return { ok: false, message: '仅待执行工单可整单作废' }
  }
  const lines = order.lines || []
  const blocked = lines.filter(
    (l) =>
      l.status &&
      l.status !== INSPECTION_TASK_STATUS.PENDING &&
      l.status !== INSPECTION_TASK_STATUS.VOIDED,
  )
  if (blocked.length) {
    return { ok: false, message: '存在已执行明细，无法整单作废' }
  }
  const pending = lines.filter((l) => !l.status || l.status === INSPECTION_TASK_STATUS.PENDING)
  if (!pending.length) {
    return { ok: false, message: '没有可作废的明细' }
  }
  const at = nowText()
  const note = remark || '整单作废'
  pending.forEach((line) => {
    line.status = INSPECTION_TASK_STATUS.VOIDED
    line.executor = operator
    line.executedAt = at
    line.remark = note
    line.disposition = 'voided'
    line.sheetConclusion = ''
  })
  order.updater = operator
  order.updatedAt = at
  syncCheckOrderHeader(order)
  logOp(order, '整单作废', remark || `作废 ${pending.length} 条明细`, operator)
  return { ok: true, order, voidedCount: pending.length }
}

/** @deprecated 使用 voidCheckOrderLine */
export function closeCheckOrderLine(...args) {
  return voidCheckOrderLine(...args)
}

/**
 * 作废保养待执行明细
 */
export function voidMaintainOrderLine(lineId, operator = 'admin1', remark = '作废') {
  const meta = getMaintainOrderLineById(lineId)
  if (!meta?._order) return { ok: false, message: '明细不存在' }
  const order = meta._order
  const line = (order.lines || []).find((l) => l.id === lineId)
  if (!line) return { ok: false, message: '明细不存在' }
  if (line.status !== MAINTAIN_ORDER_STATUS.PENDING) {
    return { ok: false, message: '仅待执行明细可作废' }
  }
  line.status = MAINTAIN_ORDER_STATUS.VOIDED
  line.executor = operator
  line.executedAt = nowText()
  line.remark = remark || '作废'
  line.disposition = 'voided'
  syncMaintainOrderHeader(order)
  logOp(
    order,
    '作废明细',
    `${line.deviceCode || line.deviceName || ''} ${remark || '作废'}`.trim(),
    operator,
  )
  return { ok: true, line, order }
}

/**
 * 整单作废保养：仅工单头「待执行」时，作废全部待执行明细
 */
export function voidMaintainOrder(id, operator = 'admin1', remark = '整单作废') {
  const order = getMaintainOrderById(id)
  if (!order) return { ok: false, message: '工单不存在' }
  if (order.status !== EQUIPMENT_ORDER_STATUS.PENDING) {
    return { ok: false, message: '仅待执行工单可整单作废' }
  }
  const lines = order.lines || []
  const blocked = lines.filter(
    (l) =>
      l.status &&
      l.status !== MAINTAIN_ORDER_STATUS.PENDING &&
      l.status !== MAINTAIN_ORDER_STATUS.VOIDED,
  )
  if (blocked.length) {
    return { ok: false, message: '存在已执行明细，无法整单作废' }
  }
  const pending = lines.filter((l) => !l.status || l.status === MAINTAIN_ORDER_STATUS.PENDING)
  if (!pending.length) {
    return { ok: false, message: '没有可作废的明细' }
  }
  const at = nowText()
  const note = remark || '整单作废'
  pending.forEach((line) => {
    line.status = MAINTAIN_ORDER_STATUS.VOIDED
    line.executor = operator
    line.executedAt = at
    line.remark = note
    line.disposition = 'voided'
  })
  order.updater = operator
  order.updatedAt = at
  syncMaintainOrderHeader(order)
  logOp(order, '整单作废', remark || `作废 ${pending.length} 条明细`, operator)
  return { ok: true, order, voidedCount: pending.length }
}

/** @deprecated 使用 voidMaintainOrderLine */
export function closeMaintainOrderLine(...args) {
  return voidMaintainOrderLine(...args)
}

/* ---------- 保养工单（头 + 设备明细） ---------- */
function syncMaintainOrderHeader(order) {
  if (!order) return
  const lines = order.lines || []
  order.lineCount = lines.length
  order.doneCount = lines.filter(
    (l) =>
      l.status === MAINTAIN_ORDER_STATUS.DONE ||
      l.status === MAINTAIN_ORDER_STATUS.ABNORMAL ||
      l.status === MAINTAIN_ORDER_STATUS.VOIDED,
  ).length
  order.status = rollupOrderStatusFromLines(lines)
}

/** 按最新 rollup 回写头状态（全明细作废 → 已作废） */
function resyncAllEquipmentOrderHeaders() {
  ;(equipmentState.inspectionTasks || []).forEach((o) => syncCheckOrderHeader(o))
  ;(equipmentState.maintainOrders || []).forEach((o) => syncMaintainOrderHeader(o))
}
resyncAllEquipmentOrderHeaders()

function findOrCreateMaintainOrderHeader({
  planDate,
  assignType,
  executor,
  groupId,
  groupName,
  scheduleId,
  operator,
  remark,
  orderNo,
}) {
  const at = assignType || (groupId ? SCHEDULE_ASSIGN_TYPE.GROUP : SCHEDULE_ASSIGN_TYPE.PERSON)
  const customNo = String(orderNo || '').trim()
  const open = customNo
    ? equipmentState.maintainOrders.find((o) => o.orderNo === customNo)
    : equipmentState.maintainOrders.find(
        (o) =>
          o.planDate === planDate &&
          sameAssignee(o, { assignType: at, executor, groupId }) &&
          (o.status === EQUIPMENT_ORDER_STATUS.PENDING ||
            o.status === EQUIPMENT_ORDER_STATUS.PARTIAL) &&
          (!scheduleId || !o.scheduleId || o.scheduleId === scheduleId),
      )
  if (open) return open
  maintainSeq += 1
  const nextOrderNo = customNo || nextNo('BY', maintainSeq)
  const header = normalizeMaintainOrder({
    id: `eq-mo-ord-${Date.now()}-${maintainSeq}`,
    orderNo: nextOrderNo,
    planDate,
    assignType: at,
    executor: at === SCHEDULE_ASSIGN_TYPE.GROUP ? '' : executor || '',
    groupId: at === SCHEDULE_ASSIGN_TYPE.GROUP ? groupId || '' : '',
    groupName: at === SCHEDULE_ASSIGN_TYPE.GROUP ? groupName || '' : '',
    status: EQUIPMENT_ORDER_STATUS.PENDING,
    scheduleId: scheduleId || '',
    lines: [],
    remark: remark || '',
    createdAt: nowText(),
    creator: operator || 'admin1',
  })
  equipmentState.maintainOrders.unshift(header)
  logOp(header, '创建', scheduleId ? '定时任务生成' : '新建工单', operator)
  return header
}

function addMaintainOrderLine(header, device, plan, items, maintainType) {
  if (!header.lines) header.lines = []
  const existsPending = header.lines.some(
    (l) =>
      l.deviceId === device.id &&
      l.planId === plan.id &&
      l.status === MAINTAIN_ORDER_STATUS.PENDING,
  )
  if (existsPending) return false
  const dup = listMaintainOrderLines().some(
    (l) =>
      l.planDate === header.planDate &&
      l.deviceId === device.id &&
      l.planId === plan.id &&
      l.status === MAINTAIN_ORDER_STATUS.PENDING,
  )
  if (dup) return false
  header.lines.push({
    id: `eq-mo-line-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    orderId: header.id,
    deviceId: device.id,
    deviceCode: device.code,
    deviceName: device.name,
    planId: plan.id,
    planName: plan.name,
    maintainType: maintainType || '一级保养',
    status: MAINTAIN_ORDER_STATUS.PENDING,
    items: items.map((it) => ({ ...it, done: false })),
    executor: '',
    executedAt: '',
    remark: '',
  })
  return true
}

export function listMaintainOrderLines(orderId) {
  const deviceMap = new Map((equipmentState.devices || []).map((d) => [d.id, d]))
  const out = []
  for (const o of equipmentState.maintainOrders) {
    if (orderId && o.id !== orderId) continue
    for (const l of o.lines || []) {
      const device = deviceMap.get(l.deviceId) || null
      out.push({
        ...l,
        orderId: o.id,
        orderNo: o.orderNo,
        planDate: o.planDate,
        bizScope: '保养',
        orderStatus: o.status,
        assignText: assignTextOfOrder(o),
        assignType: o.assignType,
        executor: o.executor,
        groupId: o.groupId || '',
        groupName: o.groupName,
        creator: o.creator || '—',
        createdAt: o.createdAt || '',
        deviceCategory: device?.category || '',
        deviceModel: device?.model || '',
        deviceWorkshop: device?.workshop || '',
        lineStatus: l.status,
        disposition: l.disposition || '',
        repairOrderId: l.repairOrderId || '',
        repairOrderNo: l.repairOrderNo || '',
      })
    }
  }
  return out
}

/** 保养明细结论（与列表「保养结论」列一致） */
export function resolveMaintainLineConclusion(row = {}) {
  const st = row.lineStatus || row.status
  if (!st || st === MAINTAIN_ORDER_STATUS.PENDING || st === MAINTAIN_ORDER_STATUS.VOIDED) return ''
  const saved = String(row.sheetConclusion || '').trim()
  if (saved) return saved
  const transferred = row.disposition === 'repair' || row.repairOrderNo
  if (transferred) return MAINTAIN_SHEET_CONCLUSION.REPAIR
  if (row.disposition === 'watch') return MAINTAIN_SHEET_CONCLUSION.WATCH
  if (row.disposition === 'handled') return MAINTAIN_SHEET_CONCLUSION.HANDLED
  if (st === MAINTAIN_ORDER_STATUS.ABNORMAL) return '异常'
  if (st === MAINTAIN_ORDER_STATUS.DONE) return MAINTAIN_SHEET_CONCLUSION.DONE
  return ''
}

/** 保养明细列表过滤 */
export function filterMaintainOrderLines(filters = {}) {
  const keyword = String(filters.keyword || '').trim()
  const conclusion = String(filters.sheetConclusion || filters.conclusion || '').trim()
  return listMaintainOrderLines().filter((row) => {
    if (filters.status && row.orderStatus !== filters.status) return false
    if (filters.lineStatus && displayMaintainLineStatus(row.lineStatus) !== filters.lineStatus) {
      return false
    }
    if (filters.maintainType && row.maintainType !== filters.maintainType) return false
    if (filters.planDate && row.planDate !== filters.planDate) return false
    if (conclusion && resolveMaintainLineConclusion(row) !== conclusion) return false
    if (
      keyword &&
      !`${row.orderNo || ''}${row.assignText || ''}${row.deviceCode || ''}${row.deviceName || ''}${row.creator || ''}`.includes(
        keyword,
      )
    ) {
      return false
    }
    return true
  })
}

export function getMaintainOrderById(id) {
  return equipmentState.maintainOrders.find((o) => o.id === id) || null
}

/**
 * 编辑待执行保养工单头：计划日期、派工、备注
 */
export function updatePendingMaintainOrder(id, payload = {}, operator = 'admin1') {
  const order = getMaintainOrderById(id)
  if (!order) return { ok: false, message: '工单不存在' }
  if (order.status !== EQUIPMENT_ORDER_STATUS.PENDING) {
    return { ok: false, message: '仅待执行工单可编辑' }
  }
  const planDate = String(payload.planDate || '').trim()
  if (!planDate) return { ok: false, message: '请选择计划日期' }

  const assignType =
    payload.assignType ||
    (payload.groupId ? SCHEDULE_ASSIGN_TYPE.GROUP : SCHEDULE_ASSIGN_TYPE.PERSON)
  let executor = ''
  let groupId = ''
  let groupName = ''
  if (assignType === SCHEDULE_ASSIGN_TYPE.PERSON) {
    const names = parseAssigneeNames(payload)
    if (!names.length) return { ok: false, message: '请选择执行人' }
    executor = names.join('、')
  } else if (assignType === SCHEDULE_ASSIGN_TYPE.GROUP) {
    groupId = String(payload.groupId || '').trim()
    if (!groupId) return { ok: false, message: '请选择班组' }
    const group = getEmployeeGroupById(groupId)
    groupName = group?.name || String(payload.groupName || '').trim()
  } else if (assignType === SCHEDULE_ASSIGN_TYPE.DEVICE_OWNER) {
    executor = String(payload.executor || order.executor || '').trim()
  } else {
    return { ok: false, message: '派工方式无效' }
  }

  order.planDate = planDate
  order.assignType = assignType
  order.executor = assignType === SCHEDULE_ASSIGN_TYPE.GROUP ? '' : executor
  order.groupId = assignType === SCHEDULE_ASSIGN_TYPE.GROUP ? groupId : ''
  order.groupName = assignType === SCHEDULE_ASSIGN_TYPE.GROUP ? groupName : ''
  if (payload.remark != null) order.remark = String(payload.remark || '').trim()
  order.updater = operator
  order.updatedAt = nowText()
  syncMaintainOrderHeader(order)
  logOp(order, '更新', '修改计划或派工', operator)
  return { ok: true, order }
}

export function getMaintainOrderLineById(lineId) {
  for (const o of equipmentState.maintainOrders) {
    const line = (o.lines || []).find((l) => l.id === lineId)
    if (line) {
      return {
        ...line,
        orderId: o.id,
        orderNo: o.orderNo,
        planDate: o.planDate,
        _order: o,
      }
    }
  }
  return null
}

export function listMaintainOrders(filters = {}) {
  const keyword = String(filters.keyword || '').trim()
  return equipmentState.maintainOrders.filter((t) => {
    if (filters.status && t.status !== filters.status) return false
    if (filters.maintainType) {
      const hit = (t.lines || []).some((l) => l.maintainType === filters.maintainType)
      if (!hit) return false
    }
    if (keyword && !`${t.orderNo}${t.executor || ''}${t.groupName || ''}`.includes(keyword)) {
      return false
    }
    return true
  })
}

export function addMaintainOrder(payload = {}, operator = 'admin1') {
  const device = getDeviceById(payload.deviceId)
  if (!device) return { ok: false, message: '请选择设备' }
  if (device.archived) return { ok: false, message: '已归档的设备不能保养' }
  const items = (payload.items || [])
    .map((it, i) => ({
      id: it.id || `m-${i + 1}`,
      name: String(it.name || '').trim(),
      done: false,
    }))
    .filter((it) => it.name)
  if (!items.length) return { ok: false, message: '请至少添加一个保养项' }
  const planDate = payload.planDate || dayjs().format('YYYY-MM-DD')
  const executor = payload.executor || operator || '当前操作人'
  const orderNo = String(payload.orderNo || '').trim()
  if (orderNo && (equipmentState.maintainOrders || []).some((row) => row.orderNo === orderNo)) {
    return { ok: false, message: `任务单号「${orderNo}」已存在` }
  }
  let header
  if (orderNo) {
    maintainSeq += 1
    header = normalizeMaintainOrder({
      id: `eq-mo-ord-${Date.now()}-${maintainSeq}`,
      orderNo,
      planDate,
      assignType: SCHEDULE_ASSIGN_TYPE.PERSON,
      executor,
      groupId: '',
      groupName: '',
      status: EQUIPMENT_ORDER_STATUS.PENDING,
      scheduleId: '',
      lines: [],
      remark: payload.remark || '',
      createdAt: nowText(),
      creator: operator || 'admin1',
    })
    equipmentState.maintainOrders.unshift(header)
    logOp(header, '创建', '新建工单', operator)
  } else {
    header = findOrCreateMaintainOrderHeader({
      planDate,
      assignType: SCHEDULE_ASSIGN_TYPE.PERSON,
      executor,
      operator,
      remark: payload.remark || '',
    })
  }
  const plan = {
    id: payload.planId || '',
    name: payload.planName || payload.maintainType || '手工保养',
  }
  addMaintainOrderLine(header, device, plan, items, payload.maintainType || '日常保养')
  syncMaintainOrderHeader(header)
  return { ok: true, order: header }
}

/**
 * 执行保养明细行（入参为行 id；兼容误传工单头且仅 1 行）
 * payload.createRepair 默认 false：发现故障时可选转维修
 */
export function executeMaintainOrder(id, payload = {}, operator = 'admin1') {
  let lineMeta = getMaintainOrderLineById(id)
  let order = lineMeta?._order
  let line = order ? (order.lines || []).find((l) => l.id === id) : null
  if (!line) {
    order = getMaintainOrderById(id)
    if (order && (order.lines || []).length === 1) {
      line = order.lines[0]
    }
  }
  if (!line || !order) return { ok: false, message: '保养明细不存在' }
  if (
    line.status === MAINTAIN_ORDER_STATUS.DONE ||
    line.status === MAINTAIN_ORDER_STATUS.ABNORMAL
  ) {
    return { ok: false, message: '明细已执行' }
  }
  const sheetConclusion =
    payload.sheetConclusion ||
    (payload.createRepair ? MAINTAIN_SHEET_CONCLUSION.REPAIR : MAINTAIN_SHEET_CONCLUSION.DONE)
  const createRepair = sheetConclusion === MAINTAIN_SHEET_CONCLUSION.REPAIR
  const faultDesc = String(payload.faultDesc || payload.abnormalDesc || '').trim()
  if (createRepair && !faultDesc) {
    return { ok: false, message: '异常-转维修时请填写异常现状' }
  }
  const doneMap = payload.doneMap || {}
  line.items = (line.items || []).map((it) => ({
    ...it,
    done: doneMap[it.id] != null ? Boolean(doneMap[it.id]) : true,
  }))
  line.executor = payload.executor || operator
  line.executedAt = nowText()
  line.remark = payload.remark || line.remark

  let repair = null
  if (createRepair) {
    const res = addRepairOrder(
      {
        deviceId: line.deviceId,
        source: '保养异常',
        sourceOrderNo: order.orderNo || '',
        faultDesc: `保养 ${order.orderNo || ''} / ${line.deviceCode || ''}：${faultDesc}`,
        reporter: line.executor,
        checkLineId: line.id,
        checkOrderId: order.id,
      },
      operator,
    )
    if (!res.ok) return res
    repair = res.order
    line.disposition = 'repair'
    line.repairOrderId = repair.id
    line.repairOrderNo = repair.orderNo
  } else if (sheetConclusion === MAINTAIN_SHEET_CONCLUSION.WATCH) {
    line.disposition = 'watch'
    line.repairOrderId = ''
    line.repairOrderNo = ''
  } else if (sheetConclusion === MAINTAIN_SHEET_CONCLUSION.HANDLED) {
    line.disposition = 'handled'
    line.repairOrderId = ''
    line.repairOrderNo = ''
  } else {
    line.disposition = ''
    line.repairOrderId = ''
    line.repairOrderNo = ''
  }
  line.status = MAINTAIN_ORDER_STATUS.DONE
  line.sheetConclusion = sheetConclusion
  line.abnormalDesc = faultDesc
  syncMaintainOrderHeader(order)
  logOp(
    order,
    '执行',
    `${line.deviceCode || line.deviceName || '设备'} ${line.sheetConclusion || line.status || ''}`.trim(),
    operator,
  )
  return {
    ok: true,
    order,
    repair,
    line: { ...line, orderId: order.id, orderNo: order.orderNo, planDate: order.planDate },
  }
}

/** 保养异常明细转报修（已有未关闭单则直接返回） */
export function createRepairFromMaintainLine(lineId, operator = 'admin1') {
  const meta = getMaintainOrderLineById(lineId)
  if (!meta) return { ok: false, message: '明细不存在' }
  if (
    meta.status === MAINTAIN_ORDER_STATUS.PENDING ||
    meta.status === MAINTAIN_ORDER_STATUS.VOIDED
  ) {
    return { ok: false, message: '未执行或已作废的明细不能转报修' }
  }
  const conclusion = resolveMaintainLineConclusion(meta)
  const canTransfer =
    conclusion === MAINTAIN_SHEET_CONCLUSION.WATCH ||
    conclusion === '异常' ||
    meta.status === MAINTAIN_ORDER_STATUS.ABNORMAL
  if (!canTransfer || conclusion === MAINTAIN_SHEET_CONCLUSION.REPAIR) {
    return { ok: false, message: '仅观察跟进、且尚未转维修的明细可转报修' }
  }
  const existed = findOpenRepairForCheckLine(lineId)
  if (existed) {
    const line = meta._order?.lines?.find((l) => l.id === lineId)
    if (line && !line.repairOrderNo) {
      line.repairOrderId = existed.id
      line.repairOrderNo = existed.orderNo
      line.disposition = 'repair'
      line.status = MAINTAIN_ORDER_STATUS.DONE
      line.sheetConclusion = MAINTAIN_SHEET_CONCLUSION.REPAIR
    }
    return { ok: true, order: existed, existed: true }
  }
  const res = addRepairOrder(
    {
      deviceId: meta.deviceId,
      source: '保养异常',
      sourceOrderNo: meta.orderNo || '',
      faultDesc:
        meta.abnormalDesc ||
        meta.remark ||
        `保养 ${meta.orderNo || ''} / ${meta.deviceCode || ''} 异常，见保养结果`,
      reporter: meta.executor || operator,
      checkLineId: lineId,
      checkOrderId: meta.orderId,
    },
    operator,
  )
  if (res.ok) {
    const line = meta._order?.lines?.find((l) => l.id === lineId)
    if (line) {
      line.repairOrderId = res.order.id
      line.repairOrderNo = res.order.orderNo
      line.disposition = 'repair'
      line.status = MAINTAIN_ORDER_STATUS.DONE
      line.sheetConclusion = MAINTAIN_SHEET_CONCLUSION.REPAIR
    }
  }
  return res
}

/* ---------- 维修工单 ---------- */
function repairOrderDeviceIds(order = {}) {
  const lines = Array.isArray(order.lines) ? order.lines : []
  const ids = lines.map((line) => String(line?.deviceId || '').trim()).filter(Boolean)
  if (!ids.length && order.deviceId) ids.push(String(order.deviceId).trim())
  return [...new Set(ids.filter(Boolean))]
}

function repairOrderHasDevice(order, deviceId) {
  const id = String(deviceId || '').trim()
  if (!id) return false
  return repairOrderDeviceIds(order).includes(id)
}

function repairOrderDevices(order = {}) {
  return repairOrderDeviceIds(order)
    .map((id) => getDeviceById(id))
    .filter(Boolean)
}

export function enrichRepairOrder(t = {}) {
  const normalized = normalizeRepairOrder(t)
  const deviceMap = new Map((equipmentState.devices || []).map((d) => [d.id, d]))
  const sourceOrderNo =
    String(normalized.sourceOrderNo || '').trim() ||
    resolveRepairSourceOrderNo({
      sourceOrderNo: normalized.sourceOrderNo,
      checkOrderId: normalized.checkOrderId,
    })
  const lines = (normalized.lines || []).map((line) => {
    const device = deviceMap.get(line.deviceId)
    const parent = line.parentDeviceId ? deviceMap.get(line.parentDeviceId) : null
    return {
      ...line,
      deviceCode: device?.code || line.deviceCode || '',
      deviceName: device?.name || line.deviceName || '',
      deviceModel: device?.model || '',
      category: device?.category || '',
      status: device?.status || '',
      parentDeviceCode: parent?.code || line.parentDeviceCode || '',
      parentDeviceName: parent?.name || line.parentDeviceName || '',
    }
  })
  const first = lines[0] || {}
  const device = deviceMap.get(first.deviceId || normalized.deviceId)
  return {
    ...normalized,
    lines,
    deviceId: first.deviceId || normalized.deviceId || '',
    deviceCode:
      lines
        .map((line) => line.deviceCode)
        .filter(Boolean)
        .join('、') || normalized.deviceCode,
    deviceName:
      lines
        .map((line) => line.deviceName)
        .filter(Boolean)
        .join('、') || normalized.deviceName,
    status: normalizeRepairStatus(normalized.status),
    sourceOrderNo: sourceOrderNo || '',
    deviceModel: first.deviceModel || device?.model || '',
    parentDeviceCode: first.parentDeviceCode || '',
    parentDeviceName: first.parentDeviceName || '',
    finishedAt: normalized.finishedAt || '',
  }
}

export function listRepairOrders(filters = {}) {
  const keyword = String(filters.keyword || '').trim()
  const handler = String(filters.handler || '').trim()
  const reporter = String(filters.reporter || '').trim()
  const openOnly =
    filters.openOnly === true ||
    filters.openOnly === '1' ||
    filters.openOnly === 1 ||
    String(filters.open || '') === '1'
  return equipmentState.repairOrders
    .map((t) => enrichRepairOrder(t))
    .filter((t) => {
      if (openOnly && t.status === REPAIR_STATUS.CLOSED) return false
      if (!openOnly && filters.status && t.status !== filters.status) return false
      if (filters.source && t.source !== filters.source) return false
      if (handler && !String(t.handler || '').includes(handler)) return false
      if (reporter && !String(t.reporter || '').includes(reporter)) return false
      if (!matchCreatedAtRange(t.finishedAt, filters.finishedAtRange)) return false
      if (!matchCreatedAtRange(t.reportedAt, filters.reportedAtRange)) return false
      if (
        keyword &&
        !`${t.orderNo}${t.sourceOrderNo || ''}${t.deviceCode}${t.deviceName}${t.deviceModel || ''}${t.faultDesc}${t.handler || ''}${t.reporter || ''}`.includes(
          keyword,
        )
      ) {
        return false
      }
      return true
    })
    .sort((a, b) => {
      const ca = String(a.createdAt || a.reportedAt || '')
      const cb = String(b.createdAt || b.reportedAt || '')
      if (ca !== cb) return cb.localeCompare(ca)
      return String(b.orderNo || '').localeCompare(String(a.orderNo || ''))
    })
}

export function getRepairOrderById(id) {
  const row = equipmentState.repairOrders.find((o) => o.id === id)
  return row ? enrichRepairOrder(row) : null
}

export function getRepairOrderByNo(orderNo) {
  const no = String(orderNo || '').trim()
  if (!no) return null
  const row = equipmentState.repairOrders.find((o) => o.orderNo === no)
  return row ? enrichRepairOrder(row) : null
}

function resolveRepairSourceOrderNo(payload = {}) {
  const direct = String(payload.sourceOrderNo || '').trim()
  if (direct) return direct
  const orderId = String(payload.checkOrderId || '').trim()
  if (!orderId) return ''
  const check = getCheckOrderById(orderId)
  if (check) return check.orderNo || check.taskNo || ''
  const maintain = getMaintainOrderById(orderId)
  if (maintain) return maintain.orderNo || ''
  return ''
}

function resolveRepairParentId(deviceId, baseIds = [], includeIds = []) {
  const parents = listParentDevices(deviceId)
  if (!parents.length) return ''
  const onOrder = parents.filter(
    (parent) => baseIds.includes(parent.id) || includeIds.includes(parent.id),
  )
  if (onOrder.length === 1) return onOrder[0].id
  if (parents.length === 1) return parents[0].id
  return ''
}

function collectRepairDeviceEntries(payload = {}) {
  const entries = []
  const seen = new Set()
  const push = (deviceId, parentDeviceId = '') => {
    const id = String(deviceId || '').trim()
    if (!id || seen.has(id)) return
    seen.add(id)
    entries.push({ deviceId: id, parentDeviceId: String(parentDeviceId || '').trim() })
  }
  const baseIds = Array.isArray(payload.deviceIds)
    ? payload.deviceIds
    : payload.deviceId
      ? [payload.deviceId]
      : []
  const includeIds = Array.isArray(payload.includeAuxiliaryDeviceIds)
    ? payload.includeAuxiliaryDeviceIds.filter(Boolean)
    : []
  baseIds.forEach((id) => {
    if (includeIds.includes(id)) return
    push(id, resolveRepairParentId(id, baseIds, includeIds))
  })
  const excluded = new Set(
    (Array.isArray(payload.excludedAuxiliaries) ? payload.excludedAuxiliaries : [])
      .map((item) => `${item?.parentId || ''}::${item?.auxId || ''}`)
      .filter((key) => key !== '::'),
  )
  includeIds.forEach((parentId) => {
    if (!baseIds.includes(parentId)) return
    listAuxiliaryDevices(parentId).forEach((aux) => {
      if (!aux?.id || aux.archived || aux.status === EQUIPMENT_STATUS.SCRAPPED) return
      if (excluded.has(`${parentId}::${aux.id}`)) return
      push(aux.id, parentId)
    })
  })
  const parentId = String(payload.parentDeviceId || '').trim()
  if (parentId && entries.length === 1 && entries[0].deviceId !== parentId) {
    entries[0].parentDeviceId = parentId
  }
  return entries
}

export function addRepairOrder(payload = {}, operator = 'admin1') {
  const entries = collectRepairDeviceEntries(payload)
  if (!entries.length) return { ok: false, message: '请选择要维修的设备' }
  const lines = []
  for (const entry of entries) {
    const device = getDeviceById(entry.deviceId)
    if (!device) return { ok: false, message: '请选择设备' }
    if (device.archived)
      return { ok: false, message: `「${device.code || ''} ${device.name || ''}」已归档，不能报修` }
    let parent = null
    if (entry.parentDeviceId && entry.parentDeviceId !== device.id) {
      parent = getDeviceById(entry.parentDeviceId)
      if (!parent) return { ok: false, message: '上级设备不存在' }
      if (!uniqueDeviceIds(parent.auxiliaryDeviceIds).includes(device.id)) {
        return { ok: false, message: '该设备不是所选上级设备的辅助设备' }
      }
    }
    lines.push({
      id: `eq-ro-line-${Date.now()}-${lines.length + 1}`,
      deviceId: device.id,
      deviceCode: device.code,
      deviceName: device.name,
      parentDeviceId: parent?.id || '',
      parentDeviceCode: parent?.code || '',
      parentDeviceName: parent?.name || '',
    })
  }
  const orderNo = String(payload.orderNo || '').trim()
  if (orderNo && (equipmentState.repairOrders || []).some((row) => row.orderNo === orderNo)) {
    return { ok: false, message: `维修单号「${orderNo}」已存在` }
  }
  const handlerNames = parseAssigneeNames({
    assigneeNames: payload.handlerNames != null ? payload.handlerNames : payload.handler,
  })
  const handler = handlerNames.join('、')
  repairSeq += 1
  const t = nowText()
  const planDate = String(payload.planDate || '').trim() || dayjs().format('YYYY-MM-DD')
  const first = lines[0]
  const row = normalizeRepairOrder({
    id: `eq-ro-${Date.now()}-${repairSeq}`,
    orderNo: orderNo || nextNo('WX', repairSeq),
    lines,
    deviceId: first.deviceId,
    deviceCode: first.deviceCode,
    deviceName: first.deviceName,
    parentDeviceId: first.parentDeviceId,
    parentDeviceCode: first.parentDeviceCode,
    parentDeviceName: first.parentDeviceName,
    source: payload.source || '人工报修',
    sourceOrderNo: resolveRepairSourceOrderNo(payload),
    faultDesc: String(payload.faultDesc || '').trim(),
    status: handler ? REPAIR_STATUS.DOING : REPAIR_STATUS.PENDING,
    reporter: payload.reporter || operator,
    handler,
    result: '',
    sparePartIds: [],
    spareUsages: [],
    sparePartsExtra: '',
    spareParts: '',
    planDate,
    reportedAt: t,
    finishedAt: '',
    closedAt: '',
    remark: payload.remark || '',
    checkLineId: payload.checkLineId || '',
    checkOrderId: payload.checkOrderId || '',
    createdAt: t,
    updatedAt: t,
  })
  equipmentState.repairOrders.unshift(row)
  logOp(row, '创建', row.faultDesc || '新建报修', operator)
  if (handler) logOp(row, '派工', `维修人 ${handler}`, operator)
  lines.forEach((line) => {
    const device = getDeviceById(line.deviceId)
    if (
      device &&
      (device.status === EQUIPMENT_STATUS.IN_USE ||
        device.status === EQUIPMENT_STATUS.IDLE ||
        device.status === EQUIPMENT_STATUS.FAULT)
    ) {
      const prevStatus = device.status
      device.status = EQUIPMENT_STATUS.REPAIRING
      device.updatedAt = t
      logOp(device, '状态变更', `${prevStatus} → ${device.status}（报修 ${row.orderNo}）`, operator)
    }
  })
  return { ok: true, order: row }
}

export function updateRepairOrder(id, payload = {}, operator = 'admin1') {
  const order = equipmentState.repairOrders.find((o) => o.id === id)
  if (!order) return { ok: false, message: '维修工单不存在' }
  const nextStatus = payload.status || order.status
  if (payload.handler != null) order.handler = payload.handler
  if (payload.result != null) order.result = payload.result
  if (payload.sparePartIds != null) {
    order.sparePartIds = Array.isArray(payload.sparePartIds)
      ? payload.sparePartIds.filter(Boolean)
      : []
  }
  if (payload.spareUsages != null) {
    order.spareUsages = Array.isArray(payload.spareUsages)
      ? payload.spareUsages
          .map((u) => ({
            sparePartId: u.sparePartId || '',
            qty: u.qty != null && u.qty !== '' ? Number(u.qty) : null,
            name: u.name || '',
          }))
          .filter((u) => u.sparePartId)
      : []
  }
  if (payload.sparePartsExtra != null) order.sparePartsExtra = payload.sparePartsExtra
  if (payload.spareParts != null) order.spareParts = payload.spareParts
  if (payload.remark != null) order.remark = payload.remark
  if (payload.finishedAt != null) order.finishedAt = payload.finishedAt
  const prevStatus = order.status
  order.status = nextStatus
  order.updatedAt = nowText()
  order.updater = operator
  if (nextStatus !== prevStatus) {
    let action = '状态变更'
    let remark = `${prevStatus} → ${nextStatus}`
    if (nextStatus === REPAIR_STATUS.DOING) {
      action = '派工'
      remark = order.handler ? `维修人 ${order.handler}` : '开始维修'
    } else if (nextStatus === REPAIR_STATUS.ACCEPT) {
      action = '完工'
      remark = order.result || '提交验收'
    } else if (nextStatus === REPAIR_STATUS.CLOSED) {
      action = '验收'
      remark = '关闭工单'
    }
    logOp(order, action, remark, operator)
  } else {
    logOp(order, '更新', '保存修改', operator)
  }

  const devices = repairOrderDevices(order)
  devices.forEach((device) => {
    const prevDeviceStatus = device.status
    if (nextStatus === REPAIR_STATUS.CLOSED) {
      if (device.status === EQUIPMENT_STATUS.REPAIRING) {
        device.status = EQUIPMENT_STATUS.IN_USE
        device.updatedAt = nowText()
      }
    } else if (
      (nextStatus === REPAIR_STATUS.DOING || nextStatus === REPAIR_STATUS.ACCEPT) &&
      device.status === EQUIPMENT_STATUS.IN_USE
    ) {
      device.status = EQUIPMENT_STATUS.REPAIRING
      device.updatedAt = nowText()
    }
    if (prevDeviceStatus && device.status !== prevDeviceStatus) {
      logOp(
        device,
        '状态变更',
        `${prevDeviceStatus} → ${device.status}（${order.orderNo}）`,
        operator,
      )
    }
  })
  if (nextStatus === REPAIR_STATUS.CLOSED) order.closedAt = nowText()
  return { ok: true, order }
}

export function dispatchRepairOrder(id, handler, operator = 'admin1') {
  if (!String(handler || '').trim()) return { ok: false, message: '请填写维修人' }
  return updateRepairOrder(
    id,
    { handler: String(handler).trim(), status: REPAIR_STATUS.DOING },
    operator,
  )
}

export function finishRepairOrder(id, payload = {}, operator = 'admin1') {
  if (!String(payload.result || '').trim()) return { ok: false, message: '请填写处理结果' }
  const spareUsages = Array.isArray(payload.spareUsages)
    ? payload.spareUsages
        .map((u) => ({
          sparePartId: u.sparePartId || '',
          qty: u.qty != null && u.qty !== '' ? Number(u.qty) : null,
          name: u.name || '',
          unit: u.unit || '',
          spec: u.spec || '',
          material: u.material || '',
        }))
        .filter((u) => u.sparePartId)
    : []
  return updateRepairOrder(
    id,
    {
      result: payload.result,
      // 备件：逐行 id + 用量（不扣库存）
      spareUsages,
      sparePartIds: spareUsages.map((u) => u.sparePartId),
      sparePartsExtra: String(payload.sparePartsExtra || '').trim(),
      spareParts: payload.spareParts || '',
      remark: payload.remark,
      finishedAt: nowText(),
      status: REPAIR_STATUS.ACCEPT,
    },
    operator,
  )
}

export function acceptRepairOrder(id, operator = 'admin1', opts = {}) {
  const res = updateRepairOrder(id, { status: REPAIR_STATUS.CLOSED }, operator)
  if (!res.ok) return res
  let recheck = null
  if (opts.generateRecheck) {
    recheck = createRecheckFromRepair(id, operator)
  }
  return { ...res, recheck }
}

/**
 * 维修验收后可选生成复检：独立「复检」来源工单 + 今日同设备点检/巡检明细
 * 落点：点检任务列表 / 巡检任务列表（任务来源=复检）
 */
export function createRecheckFromRepair(repairId, operator = 'admin1') {
  const repair = equipmentState.repairOrders.find((o) => o.id === repairId)
  if (!repair) return { ok: false, message: '维修单不存在' }
  const devices = repairOrderDevices(repair)
  const device = devices[0]
  if (!device) return { ok: false, message: '设备不存在' }
  const isPatrol = repair.source === '巡检异常'
  const bizScope = isPatrol ? EQUIPMENT_PLAN_BIZ_SCOPE.PATROL : EQUIPMENT_PLAN_BIZ_SCOPE.INSP
  const listPath = isPatrol ? '/equipment/patrol-tasks' : '/equipment/inspection-tasks'
  const listLabel = isPatrol ? '巡检任务' : '点检任务'
  const standards = isPatrol
    ? listEnabledPatrolPlanAsStandards()
    : listEnabledInspectionPlanAsStandards()
  const list =
    !isPatrol && !standards.length ? equipmentState.standards.filter((s) => s.enabled) : standards
  const std =
    list.find((s) => {
      if (!isPatrol && device.inspPlanId) return device.inspPlanId === s.id
      if (s.scopeType || (s.objects && s.objects.length)) {
        return equipmentPlanMatchesDevice(s, device)
      }
      return device.category === s.category
    }) || list[0]
  if (!std) return { ok: false, message: '无可用复检方案' }
  const planDate = dayjs().format('YYYY-MM-DD')
  const hasPendingRecheck = (deviceId) =>
    listCheckOrderLines().find(
      (l) =>
        l.planDate === planDate &&
        taskBizScope(l) === bizScope &&
        l.deviceId === deviceId &&
        l.status === INSPECTION_TASK_STATUS.PENDING &&
        (l.taskSource === CHECK_ORDER_SOURCE.RECHECK ||
          String(l.remark || '').includes('维修复检') ||
          String(l.orderRemark || '').includes('维修复检')),
    )
  const pendingDevices = devices.filter((item) => !hasPendingRecheck(item.id))
  if (!pendingDevices.length) {
    const existed = hasPendingRecheck(device.id)
    return {
      ok: true,
      skipped: true,
      message: `已有同日待执行复检，见【${listLabel}】${existed?.orderNo || ''}`,
      orderId: existed?.orderId,
      orderNo: existed?.orderNo,
      listPath,
      listLabel,
    }
  }

  // 独立复检工单（不并入调度生成单，便于在列表按「任务来源=复检」筛选）
  taskSeq += 1
  const orderNo = nextNo(isPatrol ? 'XJ' : 'DJ', taskSeq)
  const header = normalizeCheckOrder({
    id: `eq-it-ord-${Date.now()}-${taskSeq}`,
    orderNo,
    taskNo: orderNo,
    bizScope,
    planDate,
    assignType: SCHEDULE_ASSIGN_TYPE.PERSON,
    executor: operator || '',
    groupId: '',
    groupName: '',
    status: EQUIPMENT_ORDER_STATUS.PENDING,
    scheduleId: '',
    taskSource: CHECK_ORDER_SOURCE.RECHECK,
    lines: [],
    remark: `维修复检（来源 ${repair.orderNo}）`,
    createdAt: nowText(),
    creator: operator || 'admin1',
  })
  equipmentState.inspectionTasks.unshift(header)
  logOp(header, '创建', `维修复检（来源 ${repair.orderNo}）`, operator)
  let lineCreated = 0
  pendingDevices.forEach((item) => {
    const itemStd =
      list.find((s) => {
        if (!isPatrol && item.inspPlanId) return item.inspPlanId === s.id
        if (s.scopeType || (s.objects && s.objects.length)) {
          return equipmentPlanMatchesDevice(s, item)
        }
        return item.category === s.category
      }) ||
      std ||
      list[0]
    if (!itemStd) return
    if (!addCheckOrderLine(header, item, itemStd)) return
    lineCreated += 1
    const line = header.lines[header.lines.length - 1]
    if (line) {
      line.remark = `维修复检（来源 ${repair.orderNo}）`
      line.fromRepairId = repair.id
      line.fromRepairNo = repair.orderNo
    }
  })
  syncCheckOrderHeader(header)
  if (!lineCreated) {
    equipmentState.inspectionTasks = (equipmentState.inspectionTasks || []).filter(
      (item) => item.id !== header.id,
    )
    return {
      ok: true,
      skipped: true,
      message: `已有同日待执行复检，见【${listLabel}】`,
      listPath,
      listLabel,
    }
  }
  return {
    ok: true,
    orderId: header.id,
    orderNo: header.orderNo,
    lineCreated,
    listPath,
    listLabel,
    message: `已生成至【${listLabel}】，单号 ${header.orderNo}（任务来源：复检）`,
  }
}

/* ---------- 设备分类 ---------- */
export function listCategories(filters = {}) {
  const keyword = String(filters.keyword || '').trim()
  return equipmentState.categories
    .filter((c) => {
      if (!keyword) return true
      return `${c.code}${c.name}`.includes(keyword)
    })
    .slice()
    .sort((a, b) => String(a.code).localeCompare(String(b.code)))
}

export function getCategoryById(id) {
  return equipmentState.categories.find((c) => c.id === id) || null
}

export function listChildCategories(parentId) {
  if (!parentId) return []
  return equipmentState.categories
    .filter((c) => c.parentId === parentId)
    .slice()
    .sort((a, b) => String(a.code).localeCompare(String(b.code)))
}

export function addCategory(payload = {}, operator = 'admin1') {
  const name = String(payload.name || '').trim()
  if (!name) return { ok: false, message: '请输入分类名称' }
  if (equipmentState.categories.some((c) => c.name === name)) {
    return { ok: false, message: `分类「${name}」已存在` }
  }
  const parentId = payload.parentId || null
  const parent = parentId ? equipmentState.categories.find((c) => c.id === parentId) : null
  if (parentId && !parent) return { ok: false, message: '上级分类不存在' }
  if (parent && parent.level >= 2) return { ok: false, message: '最多两级分类' }
  categorySeq += 1
  const code =
    String(payload.code || '').trim() ||
    (parent
      ? `${parent.code}${String(categorySeq).padStart(2, '0')}`
      : `C${String(categorySeq).padStart(2, '0')}`)
  const t = nowText()
  const row = normalizeCategory({
    id: `eq-cat-${Date.now()}`,
    code,
    name,
    parentId: parent ? parent.id : null,
    level: parent ? 2 : 1,
    isSystem: false,
    remark: payload.remark || '',
    creator: operator,
    createdAt: t,
    updater: operator,
    updatedAt: t,
  })
  // 用户新增即使撞上系统名，也不得写成系统分类；系统名已在上方重名校验拦住
  row.isSystem = false
  equipmentState.categories.push(row)
  logOp(row, '创建', '新建分类', operator)
  return { ok: true, category: row }
}

export function updateCategory(id, payload = {}, operator = 'admin1') {
  const row = equipmentState.categories.find((c) => c.id === id)
  if (!row) return { ok: false, message: '分类不存在' }
  if (row.isSystem) return { ok: false, message: '系统分类不可修改' }
  const name = String(payload.name != null ? payload.name : row.name).trim()
  if (!name) return { ok: false, message: '请输入分类名称' }
  if (equipmentState.categories.some((c) => c.id !== id && c.name === name)) {
    return { ok: false, message: `分类「${name}」已存在` }
  }
  // 改名时同步台账 / 方案上的 category 文本
  const oldName = row.name
  if (payload.code != null) row.code = String(payload.code).trim() || row.code
  row.name = name
  if (payload.remark != null) row.remark = payload.remark
  row.updater = operator
  row.updatedAt = nowText()
  if (oldName !== name) {
    equipmentState.devices.forEach((d) => {
      if (d.category === oldName) d.category = name
    })
    equipmentState.standards.forEach((s) => {
      if (s.category === oldName) s.category = name
    })
    equipmentState.maintainPlans.forEach((p) => {
      if (p.category === oldName) p.category = name
    })
  }
  logOp(row, '更新', '保存修改', operator)
  return { ok: true, category: row }
}

export function deleteCategory(id) {
  const row = equipmentState.categories.find((c) => c.id === id)
  if (!row) return { ok: false, message: '分类不存在' }
  if (row.isSystem) return { ok: false, message: '系统分类不可删除' }
  if (equipmentState.categories.some((c) => c.parentId === id)) {
    return { ok: false, message: '请先删除子分类' }
  }
  if (equipmentState.devices.some((d) => d.category === row.name)) {
    return { ok: false, message: '仍有设备使用该分类，无法删除' }
  }
  const idx = equipmentState.categories.findIndex((c) => c.id === id)
  equipmentState.categories.splice(idx, 1)
  return { ok: true }
}

export function countDevicesByCategoryName(name) {
  return equipmentState.devices.filter((d) => d.category === name).length
}

/* ---------- 点检项库 ---------- */
export function listInspectionItems(filters = {}) {
  const keyword = String(filters.keyword || '').trim()
  return equipmentState.inspectionItems.filter((it) => {
    if (!keyword) return true
    return `${it.code}${it.name}${it.part}${it.standard}`.includes(keyword)
  })
}

export function addInspectionItem(payload = {}, operator = 'admin1') {
  const name = String(payload.name || '').trim()
  if (!name) return { ok: false, message: '请输入点检项名称' }
  inspItemSeq += 1
  const code = String(payload.code || '').trim() || `JC-${String(inspItemSeq).padStart(2, '0')}`
  if (equipmentState.inspectionItems.some((i) => i.code === code)) {
    return { ok: false, message: `编码「${code}」已存在` }
  }
  const t = nowText()
  const row = normalizeInspectionItem({
    ...payload,
    id: `eq-ii-${Date.now()}`,
    code,
    name,
    creator: operator,
    createdAt: t,
    updatedAt: t,
  })
  equipmentState.inspectionItems.unshift(row)
  return { ok: true, item: row }
}

export function updateInspectionItem(id, payload = {}) {
  const row = equipmentState.inspectionItems.find((i) => i.id === id)
  if (!row) return { ok: false, message: '点检项不存在' }
  Object.assign(
    row,
    normalizeInspectionItem({ ...row, ...payload, id: row.id, createdAt: row.createdAt }),
    {
      updatedAt: nowText(),
    },
  )
  return { ok: true, item: row }
}

export function deleteInspectionItem(id) {
  const used = equipmentState.standards.some((s) => (s.itemIds || []).includes(id))
  if (used) return { ok: false, message: '已被点检方案引用，无法删除' }
  const idx = equipmentState.inspectionItems.findIndex((i) => i.id === id)
  if (idx < 0) return { ok: false, message: '点检项不存在' }
  equipmentState.inspectionItems.splice(idx, 1)
  return { ok: true }
}

/**
 * 按方案拼执行用点检项：
 * 1) 设备维保方案 fields
 * 2) 指标库 itemIds
 * 3) 内嵌 items / 旧 inspectionItems
 */
export function resolveStandardItems(standard) {
  if (!standard) return []
  const plan = getEquipmentPlanTemplateById(standard.id)
  if (plan?.fields?.length) {
    return planTemplateToLegacyStandard(plan).items
  }
  const ids = standard.itemIds || []
  if (ids.length) {
    const fromMetric = ids
      .map((id) => getEquipmentMetricFieldById(id))
      .filter(Boolean)
      .map((f) => libraryFieldToEquipmentPlanItem(f))
    if (fromMetric.length) return fromMetric
    const mapped = ids
      .map((id) => equipmentState.inspectionItems.find((i) => i.id === id))
      .filter(Boolean)
      .map((i) => ({
        id: i.id,
        name: i.name,
        checkType: i.checkType,
        standard: i.standard,
        required: true,
      }))
    if (mapped.length) return mapped
  }
  return standard.items || []
}

/* ---------- 保养项 / 保养方案 ---------- */
export function listMaintainItems(filters = {}) {
  const keyword = String(filters.keyword || '').trim()
  return equipmentState.maintainItems.filter((it) => {
    if (filters.maintainType && it.maintainType !== filters.maintainType) return false
    if (!keyword) return true
    return `${it.code}${it.name}${it.content}`.includes(keyword)
  })
}

export function addMaintainItem(payload = {}, operator = 'admin1') {
  const name = String(payload.name || '').trim()
  if (!name) return { ok: false, message: '请输入保养项名称' }
  mainItemSeq += 1
  const code = String(payload.code || '').trim() || `BY-${String(mainItemSeq).padStart(2, '0')}`
  const t = nowText()
  const row = normalizeMaintainItem({
    ...payload,
    id: `eq-mi-${Date.now()}`,
    code,
    name,
    creator: operator,
    createdAt: t,
    updatedAt: t,
  })
  equipmentState.maintainItems.unshift(row)
  return { ok: true, item: row }
}

export function updateMaintainItem(id, payload = {}) {
  const row = equipmentState.maintainItems.find((i) => i.id === id)
  if (!row) return { ok: false, message: '保养项不存在' }
  Object.assign(
    row,
    normalizeMaintainItem({ ...row, ...payload, id: row.id, createdAt: row.createdAt }),
    {
      updatedAt: nowText(),
    },
  )
  return { ok: true, item: row }
}

export function deleteMaintainItem(id) {
  const used = equipmentState.maintainPlans.some((p) => (p.itemIds || []).includes(id))
  if (used) return { ok: false, message: '已被保养方案引用，无法删除' }
  const idx = equipmentState.maintainItems.findIndex((i) => i.id === id)
  if (idx < 0) return { ok: false, message: '保养项不存在' }
  equipmentState.maintainItems.splice(idx, 1)
  return { ok: true }
}

export function listMaintainPlans(filters = {}) {
  const keyword = String(filters.keyword || '').trim()
  return equipmentState.maintainPlans.filter((p) => {
    if (filters.category && p.category !== filters.category) return false
    if (filters.enabled != null && Boolean(p.enabled) !== Boolean(filters.enabled)) return false
    if (!keyword) return true
    return `${p.code}${p.name}`.includes(keyword)
  })
}

export function addMaintainPlan(payload = {}, operator = 'admin1') {
  const name = String(payload.name || '').trim()
  if (!name) return { ok: false, message: '请输入方案名称' }
  if (!String(payload.category || '').trim()) return { ok: false, message: '请选择适用分类' }
  const itemIds = (payload.itemIds || []).filter(Boolean)
  if (!itemIds.length) return { ok: false, message: '请至少选择一个保养项' }
  mainPlanSeq += 1
  const code = String(payload.code || '').trim() || `MP-${String(mainPlanSeq).padStart(2, '0')}`
  const t = nowText()
  const row = normalizeMaintainPlan({
    ...payload,
    id: `eq-mp-${Date.now()}`,
    code,
    name,
    itemIds,
    creator: operator,
    createdAt: t,
    updatedAt: t,
  })
  equipmentState.maintainPlans.unshift(row)
  return { ok: true, plan: row }
}

export function updateMaintainPlan(id, payload = {}) {
  const row = equipmentState.maintainPlans.find((p) => p.id === id)
  if (!row) return { ok: false, message: '保养方案不存在' }
  const itemIds = payload.itemIds != null ? payload.itemIds.filter(Boolean) : row.itemIds
  if (!itemIds.length) return { ok: false, message: '请至少选择一个保养项' }
  Object.assign(
    row,
    normalizeMaintainPlan({ ...row, ...payload, itemIds, id: row.id, createdAt: row.createdAt }),
    { updatedAt: nowText() },
  )
  return { ok: true, plan: row }
}

export function deleteMaintainPlan(id) {
  if (equipmentState.devices.some((d) => d.mainPlanId === id)) {
    return { ok: false, message: '仍有设备绑定该方案，无法删除' }
  }
  const idx = equipmentState.maintainPlans.findIndex((p) => p.id === id)
  if (idx < 0) return { ok: false, message: '保养方案不存在' }
  equipmentState.maintainPlans.splice(idx, 1)
  return { ok: true }
}

function listMaintainPlansForGenerate() {
  const plansFromTpl = listEnabledMaintainPlansFromTemplates()
  return plansFromTpl.length ? plansFromTpl : equipmentState.maintainPlans.filter((p) => p.enabled)
}

/** 带上指标库配置：类型/工时/备件/内容，供执行页展示 */
function buildMaintainPlanItems(plan) {
  const items = (plan.itemIds || [])
    .map((id) => {
      const metric = getEquipmentMetricFieldById(id)
      if (metric) {
        return {
          id: metric.id,
          code: metric.code || '',
          name: metric.name,
          maintainType: metric.maintainType || '',
          hours: metric.hours != null && metric.hours !== '' ? Number(metric.hours) : null,
          sparePartIds: Array.isArray(metric.sparePartIds)
            ? metric.sparePartIds.filter(Boolean)
            : [],
          spare: String(metric.spare || '').trim(),
          standardText: String(metric.standardText || '').trim(),
          done: false,
        }
      }
      const legacy = equipmentState.maintainItems.find((i) => i.id === id)
      return legacy
        ? {
            id: legacy.id,
            name: legacy.name,
            maintainType: legacy.maintainType || '',
            hours: legacy.hours ?? null,
            spare: legacy.spare || '',
            standardText: legacy.content || legacy.standardText || '',
            done: false,
          }
        : null
    })
    .filter(Boolean)
  if (!items.length && (plan.items || []).length) {
    plan.items.forEach((it, idx) => {
      items.push({
        id: it.libraryFieldId || it.id || `m-${idx}`,
        code: it.code || '',
        name: it.name,
        maintainType: it.maintainType || '',
        hours: it.hours != null && it.hours !== '' ? Number(it.hours) : null,
        sparePartIds: Array.isArray(it.sparePartIds) ? it.sparePartIds.filter(Boolean) : [],
        spare: String(it.spare || '').trim(),
        standardText: String(it.standardText || it.standard || '').trim(),
        done: false,
      })
    })
  }
  return items
}

function deviceMatchesMaintainPlan(device, plan) {
  if (!device || device.archived || device.status === EQUIPMENT_STATUS.SCRAPPED) return false
  if (device.mainPlanId) return device.mainPlanId === plan.id
  if (plan.scopeType || (plan.objects && plan.objects.length)) {
    return equipmentPlanMatchesDevice(plan, device)
  }
  return device.category === plan.category
}

function collectMaintainPlanPairs({
  deviceIds = [],
  auxiliaryParentById = {},
  baseDate,
  exactPlanDate = false,
} = {}) {
  const byDate = new Map()
  listMaintainPlansForGenerate().forEach((plan) => {
    const items = buildMaintainPlanItems(plan)
    if (!items.length) return
    let devices = equipmentState.devices.filter((d) => deviceMatchesMaintainPlan(d, plan))
    devices = filterDevicesBySchedule(devices, deviceIds)
    const planDate = exactPlanDate
      ? baseDate
      : dayjs(baseDate)
          .add(plan.leadDays || 0, 'day')
          .format('YYYY-MM-DD')
    if (!byDate.has(planDate)) byDate.set(planDate, [])
    devices.forEach((device) => {
      byDate.get(planDate).push({
        device,
        plan,
        items,
        maintainType: items[0]?.maintainType || '一级保养',
        needStop: plan.needStop,
      })
    })
  })
  const matchedMaintainIds = new Set()
  byDate.forEach((pairs) => pairs.forEach((pair) => matchedMaintainIds.add(pair.device.id)))
  Object.keys(auxiliaryParentById).forEach((auxId) => {
    if (matchedMaintainIds.has(auxId)) return
    if (deviceIds.length && !deviceIds.includes(auxId)) return
    const device = getDeviceById(auxId)
    if (!device || device.archived || device.status === EQUIPMENT_STATUS.SCRAPPED) return
    let parentPair = null
    let parentDate = ''
    byDate.forEach((pairs, planDate) => {
      if (parentPair) return
      const hit = pairs.find((pair) => pair.device.id === auxiliaryParentById[auxId])
      if (!hit) return
      parentPair = hit
      parentDate = planDate
    })
    if (!parentPair || !parentDate) return
    byDate.get(parentDate).push({ ...parentPair, device, inheritedFromParent: true })
    matchedMaintainIds.add(auxId)
  })
  return byDate
}

function expandMaintainManualDevices(payload = {}) {
  let deviceIds = Array.isArray(payload.deviceIds) ? payload.deviceIds.filter(Boolean) : []
  const auxiliaryParentById = {}
  const includeAuxiliaryDeviceIds = Array.isArray(payload.includeAuxiliaryDeviceIds)
    ? payload.includeAuxiliaryDeviceIds.filter(Boolean)
    : []
  const excludedAuxiliaryKeys = new Set(
    (Array.isArray(payload.excludedAuxiliaries) ? payload.excludedAuxiliaries : [])
      .map((item) => `${item?.parentId || ''}::${item?.auxId || ''}`)
      .filter((key) => key !== '::'),
  )
  includeAuxiliaryDeviceIds.forEach((parentId) => {
    if (!deviceIds.includes(parentId)) return
    listAuxiliaryDevices(parentId).forEach((aux) => {
      if (!aux?.id || aux.archived || aux.status === EQUIPMENT_STATUS.SCRAPPED) return
      if (excludedAuxiliaryKeys.has(`${parentId}::${aux.id}`)) return
      if (!auxiliaryParentById[aux.id]) auxiliaryParentById[aux.id] = parentId
      if (!deviceIds.includes(aux.id)) deviceIds.push(aux.id)
    })
  })
  return { deviceIds, auxiliaryParentById }
}

/**
 * 按启用保养方案生成工单头 + 设备明细；deviceIds 非空则与模板适用范围求交
 * @param {string} [operator]
 * @param {string[]|{ deviceIds?: string[], planDate?: string, remark?: string, executor?: string, groupId?: string, groupName?: string, assignType?: string, scheduleId?: string, orderNo?: string, exactPlanDate?: boolean }} [deviceIdsOrOpts]
 */
export function generateMaintainOrdersFromPlans(operator = 'admin1', deviceIdsOrOpts = []) {
  const opts = Array.isArray(deviceIdsOrOpts)
    ? { deviceIds: deviceIdsOrOpts }
    : deviceIdsOrOpts || {}
  const deviceIds = opts.deviceIds || []
  const auxiliaryParentById = opts.auxiliaryParentById || {}
  const baseDate = opts.planDate || dayjs().format('YYYY-MM-DD')
  const extraRemark = opts.remark || ''
  const groupId = opts.groupId || ''
  const groupName = opts.groupName || ''
  const assignType =
    opts.assignType || (groupId ? SCHEDULE_ASSIGN_TYPE.GROUP : SCHEDULE_ASSIGN_TYPE.PERSON)
  const executor =
    opts.executor || (assignType === SCHEDULE_ASSIGN_TYPE.PERSON ? operator || '当前操作人' : '')
  const scheduleId = opts.scheduleId || ''
  const orderNo = String(opts.orderNo || '').trim()
  if (!opts.planDate && !isScheduleGenerateDay(baseDate)) {
    return {
      ok: true,
      created: 0,
      lineCreated: 0,
      skipped: true,
      message: `今日为「${getCalendarDayType(baseDate)}」，跳过保养工单生成`,
    }
  }
  const byDate = collectMaintainPlanPairs({
    deviceIds,
    auxiliaryParentById,
    baseDate,
    exactPlanDate: opts.exactPlanDate === true,
  })

  let lineCreated = 0
  const touchedHeaders = new Set()
  byDate.forEach((pairs, planDate) => {
    if (!pairs.length) return
    const remarkParts = [pairs.some((p) => p.needStop) ? '含需停机保养' : '', extraRemark].filter(
      Boolean,
    )
    const remarkText = remarkParts.join('；')
    if (assignType === SCHEDULE_ASSIGN_TYPE.DEVICE_OWNER) {
      pairs.forEach(({ device, plan, items, maintainType }) => {
        const parentId = auxiliaryParentById[device.id]
        const ownerDevice = (parentId && getDeviceById(parentId)) || device
        const owner = String(ownerDevice.responsible || '').trim() || operator || '当前操作人'
        const header = findOrCreateMaintainOrderHeader({
          planDate,
          assignType: SCHEDULE_ASSIGN_TYPE.DEVICE_OWNER,
          executor: owner,
          groupId: '',
          groupName: '',
          scheduleId,
          operator,
          remark: remarkText,
          orderNo,
        })
        if (remarkText && !header.remark) header.remark = remarkText
        if (addMaintainOrderLine(header, device, plan, items, maintainType)) {
          lineCreated += 1
          syncMaintainOrderHeader(header)
          touchedHeaders.add(header.id)
        }
      })
      return
    }
    const header = findOrCreateMaintainOrderHeader({
      planDate,
      assignType,
      executor,
      groupId,
      groupName,
      scheduleId,
      operator,
      remark: remarkText,
      orderNo,
    })
    let added = 0
    pairs.forEach(({ device, plan, items, maintainType }) => {
      if (addMaintainOrderLine(header, device, plan, items, maintainType)) added += 1
    })
    syncMaintainOrderHeader(header)
    if (added) {
      lineCreated += added
      touchedHeaders.add(header.id)
    }
  })
  return {
    ok: true,
    created: touchedHeaders.size,
    lineCreated,
  }
}

/** 新建保养工单：按所选设备预览将匹配到的启用方案和保养项目 */
export function previewMaintainPlanMatches(payload = {}) {
  const { deviceIds, auxiliaryParentById } = expandMaintainManualDevices(payload)
  const planDate = String(payload.planDate || '').trim() || dayjs().format('YYYY-MM-DD')
  const byDate = collectMaintainPlanPairs({
    deviceIds,
    auxiliaryParentById,
    baseDate: planDate,
    exactPlanDate: true,
  })
  const rows = []
  const matchedIds = new Set()
  byDate.forEach((pairs) => {
    pairs.forEach((pair) => {
      matchedIds.add(pair.device.id)
      rows.push({
        key: `${pair.device.id}-${pair.plan.id}`,
        deviceId: pair.device.id,
        deviceCode: pair.device.code || '',
        deviceName: pair.device.name || '',
        planId: pair.plan.id,
        planName: pair.plan.name || '',
        maintainType: pair.maintainType || '',
        itemNames: (pair.items || []).map((it) => it.name).filter(Boolean),
        inheritedFromParent: pair.inheritedFromParent === true,
        matched: true,
      })
    })
  })
  deviceIds.forEach((id) => {
    if (matchedIds.has(id)) return
    const device = getDeviceById(id)
    if (!device) return
    rows.push({
      key: `${id}-none`,
      deviceId: id,
      deviceCode: device.code || '',
      deviceName: device.name || '',
      planId: '',
      planName: '',
      maintainType: '',
      itemNames: [],
      inheritedFromParent: false,
      matched: false,
    })
  })
  return rows
}

/**
 * 手工新建保养工单：按所选设备匹配启用方案生成明细
 */
export function createManualMaintainOrders(payload = {}, operator = 'admin1') {
  const { deviceIds, auxiliaryParentById } = expandMaintainManualDevices(payload)
  if (!deviceIds.length) return { ok: false, message: '请选择设备' }
  const planDate = String(payload.planDate || '').trim() || dayjs().format('YYYY-MM-DD')
  const orderNo = String(payload.orderNo || '').trim()
  if (orderNo && (equipmentState.maintainOrders || []).some((row) => row.orderNo === orderNo)) {
    return { ok: false, message: `任务单号「${orderNo}」已存在` }
  }
  const assignType = payload.assignType || SCHEDULE_ASSIGN_TYPE.PERSON
  let executor = ''
  let groupId = ''
  let groupName = ''
  if (assignType === SCHEDULE_ASSIGN_TYPE.PERSON) {
    const names = parseAssigneeNames(payload)
    if (!names.length) return { ok: false, message: '请选择执行人' }
    executor = names.join('、')
  } else if (assignType === SCHEDULE_ASSIGN_TYPE.GROUP) {
    groupId = String(payload.groupId || '').trim()
    if (!groupId) return { ok: false, message: '请选择班组' }
    const group = getEmployeeGroupById(groupId)
    groupName = group?.name || String(payload.groupName || '').trim()
  }
  if (orderNo && assignType === SCHEDULE_ASSIGN_TYPE.DEVICE_OWNER) {
    const owners = new Set()
    deviceIds.forEach((id) => {
      const device = getDeviceById(id)
      if (!device) return
      const parentId = auxiliaryParentById[device.id]
      const ownerDevice = (parentId && getDeviceById(parentId)) || device
      owners.add(String(ownerDevice.responsible || '').trim() || operator || '当前操作人')
    })
    if (owners.size > 1) {
      return { ok: false, message: '设备负责人派工会按负责人拆成多张工单，不能手填同一个任务单号' }
    }
  }
  const res = generateMaintainOrdersFromPlans(operator, {
    deviceIds,
    planDate,
    remark: String(payload.remark || '').trim(),
    executor,
    groupId,
    groupName,
    assignType,
    orderNo,
    auxiliaryParentById,
    exactPlanDate: true,
  })
  if (!res.lineCreated) {
    return {
      ok: false,
      message: '未生成明细：请确认设备已匹配启用保养方案，且当日无重复待执行行',
      ...res,
    }
  }
  return { ok: true, ...res }
}

/* ---------- 定时任务（完整频次配置；执行靠手动触发） ---------- */
export function listSchedules() {
  return equipmentState.schedules.slice()
}

export function getScheduleById(id) {
  return equipmentState.schedules.find((s) => s.id === id) || null
}

/** 定时任务勾选一起执行时，把辅助设备并入本次生成范围 */
function expandScheduleAuxiliaryDevices(row = {}) {
  const deviceIds = Array.isArray(row.deviceIds) ? row.deviceIds.filter(Boolean) : []
  const nextIds = [...deviceIds]
  const auxiliaryParentById = {}
  if (!deviceIds.length) return { deviceIds: nextIds, auxiliaryParentById }
  const includeIds = Array.isArray(row.includeAuxiliaryDeviceIds)
    ? row.includeAuxiliaryDeviceIds.filter(Boolean)
    : []
  const excluded = new Set(
    (Array.isArray(row.excludedAuxiliaries) ? row.excludedAuxiliaries : [])
      .map((item) => `${item?.parentId || ''}::${item?.auxId || ''}`)
      .filter((key) => key !== '::'),
  )
  includeIds.forEach((parentId) => {
    if (!deviceIds.includes(parentId)) return
    listAuxiliaryDevices(parentId).forEach((aux) => {
      if (!aux?.id || aux.archived || aux.status === EQUIPMENT_STATUS.SCRAPPED) return
      if (excluded.has(`${parentId}::${aux.id}`)) return
      if (!auxiliaryParentById[aux.id]) auxiliaryParentById[aux.id] = parentId
      if (!nextIds.includes(aux.id)) nextIds.push(aux.id)
    })
  })
  return { deviceIds: nextIds, auxiliaryParentById }
}

function assertPatrolScheduleRoute(draft) {
  if (draft.kind !== SCHEDULE_KIND.PATROL) return { ok: true }
  const routeId = String(draft.routeId || '').trim()
  if (!routeId) return { ok: false, message: '巡检定时任务必须选择巡检路线' }
  const route = getPatrolRouteById(routeId)
  if (!route) return { ok: false, message: '所选巡检路线不存在' }
  if (!route.enabled) return { ok: false, message: '所选巡检路线未启用' }
  const stops = (draft.stops || []).filter((stop) => String(stop?.deviceId || '').trim())
  if (!stops.length && !(route.stops || []).length) {
    return { ok: false, message: '请为站点选择设备' }
  }
  if (stops.length) {
    const ids = []
    stops.forEach((stop) => {
      ids.push(stop.deviceId)
      if (stop.includeAuxiliaries !== true) return
      const excluded = new Set(stop.excludedAuxiliaryIds || [])
      listAuxiliaryDevices(stop.deviceId).forEach((aux) => {
        if (!aux?.id || aux.archived || aux.status === EQUIPMENT_STATUS.SCRAPPED) return
        if (!excluded.has(aux.id)) ids.push(aux.id)
      })
    })
    if (new Set(ids).size !== ids.length) {
      return { ok: false, message: '同一任务内设备不可重复，含勾选纳入的辅助设备' }
    }
  }
  return { ok: true, route }
}

export function addSchedule(payload = {}, operator = 'admin1') {
  const draft = normalizeSchedule({ ...payload })
  const routeGuard = assertPatrolScheduleRoute(draft)
  if (!routeGuard.ok) return routeGuard
  if (routeGuard.route) {
    draft.routeId = routeGuard.route.id
    draft.routeName = routeGuard.route.name
    draft.deviceIds = []
    if (!(draft.stops || []).length) {
      draft.stops = (routeGuard.route.stops || []).map((stop, index) =>
        normalizePatrolRouteStop(stop, index),
      )
    }
  } else {
    draft.stops = []
  }
  const assignee = resolveScheduleAssignee(draft)
  if (!assignee.ok) return { ok: false, message: assignee.message || '请配置派工对象' }
  const name = String(payload.name || '').trim() || buildDefaultScheduleName(draft)
  const t = nowText()
  const id = `eq-sch-${Date.now()}`
  const row = normalizeSchedule({
    ...draft,
    name,
    id,
    code: draft.code || `SCH-${String(Date.now()).slice(-8)}`,
    assigneeName:
      draft.assignType === SCHEDULE_ASSIGN_TYPE.PERSON ? assignee.executor : draft.assigneeName,
    groupId: assignee.groupId,
    groupName: assignee.groupName,
    creator: operator,
    createdAt: t,
    updater: operator,
    updatedAt: t,
  })
  equipmentState.schedules.unshift(row)
  logOp(row, '创建', '新建定时任务', operator)
  return { ok: true, schedule: row }
}

export function updateSchedule(id, payload = {}, operator = 'admin1') {
  const row = equipmentState.schedules.find((s) => s.id === id)
  if (!row) return { ok: false, message: '规则不存在' }
  const prevEnabled = row.enabled
  const draft = normalizeSchedule({
    ...row,
    ...payload,
    id: row.id,
    creator: row.creator,
    createdAt: row.createdAt,
  })
  const routeGuard = assertPatrolScheduleRoute(draft)
  if (!routeGuard.ok) return routeGuard
  if (routeGuard.route) {
    draft.routeId = routeGuard.route.id
    draft.routeName = routeGuard.route.name
    draft.deviceIds = []
    if (!(draft.stops || []).length) {
      draft.stops = (routeGuard.route.stops || []).map((stop, index) =>
        normalizePatrolRouteStop(stop, index),
      )
    }
  } else {
    draft.routeId = ''
    draft.routeName = ''
    draft.stops = []
  }
  const assignee = resolveScheduleAssignee(draft)
  if (!assignee.ok) return { ok: false, message: assignee.message || '请配置派工对象' }
  const name =
    payload.name != null
      ? String(payload.name || '').trim() || buildDefaultScheduleName(draft)
      : draft.name || buildDefaultScheduleName(draft)
  Object.assign(row, draft, {
    name,
    assigneeName:
      draft.assignType === SCHEDULE_ASSIGN_TYPE.PERSON ? assignee.executor : draft.assigneeName,
    groupId: assignee.groupId,
    groupName: assignee.groupName,
    creator: row.creator,
    createdAt: row.createdAt,
    updater: operator,
    updatedAt: nowText(),
  })
  logOp(
    row,
    row.enabled !== prevEnabled ? (row.enabled ? '启用' : '停用') : '更新',
    row.enabled !== prevEnabled ? row.name || '' : '保存修改',
    operator,
  )
  return { ok: true, schedule: row }
}

export function deleteSchedule(id) {
  const idx = equipmentState.schedules.findIndex((s) => s.id === id)
  if (idx < 0) return { ok: false, message: '规则不存在' }
  equipmentState.schedules.splice(idx, 1)
  return { ok: true }
}

/** 立即执行一条调度规则（演示；含跳过休息日/停线日，以及停线日顺延） */
export function runScheduleNow(id, operator = 'admin1') {
  const row = equipmentState.schedules.find((s) => s.id === id)
  if (!row) return { ok: false, message: '规则不存在' }
  if (!row.enabled) return { ok: false, message: '规则已停用' }
  const assignee = resolveScheduleAssignee(row)
  if (!assignee.ok) {
    return { ok: false, message: assignee.message || '请配置派工对象' }
  }

  const planInfo = resolveSchedulePlanDate(row)
  if (planInfo.skipped) {
    row.lastRunAt = nowText()
    row.lastResult = planInfo.message
    row.updatedAt = nowText()
    equipmentState.scheduleLogs.unshift({
      id: `eq-slog-${Date.now()}`,
      scheduleId: row.id,
      scheduleName: row.name || '',
      scheduleCode: row.code || row.id || '',
      time: row.lastRunAt,
      kind: row.kind,
      count: 0,
      by: '手动触发',
      status: '跳过',
    })
    if (equipmentState.scheduleLogs.length > 50) equipmentState.scheduleLogs.length = 50
    logOp(row, '立即执行', planInfo.message || '非生产日跳过', operator)
    return { ok: true, created: 0, message: planInfo.message, skipped: true }
  }

  let created = 0
  let kind = row.kind
  let skippedMsg = ''
  const expanded = expandScheduleAuxiliaryDevices(row)
  const deviceIds = expanded.deviceIds
  const genOpts = {
    deviceIds,
    auxiliaryParentById: expanded.auxiliaryParentById,
    planDate: planInfo.planDate,
    remark: planInfo.postponed
      ? `由 ${planInfo.fromDate}（${getCalendarDayType(planInfo.fromDate)}）顺延`
      : '',
    executor: assignee.executor,
    groupId: assignee.groupId,
    groupName: assignee.groupName,
    assignType: assignee.assignType || row.assignType,
    scheduleId: row.id,
  }
  let lineCreated = 0
  if (row.kind === SCHEDULE_KIND.MAINTAIN) {
    const res = generateMaintainOrdersFromPlans(operator, genOpts)
    created = res.created || 0
    lineCreated = res.lineCreated || 0
    if (res.skipped) skippedMsg = res.message
  } else if (row.kind === SCHEDULE_KIND.PATROL) {
    if (!String(row.routeId || '').trim()) {
      const msg = '巡检定时任务未绑定路线，请编辑规则后重试'
      row.lastRunAt = nowText()
      row.lastResult = msg
      row.updatedAt = nowText()
      equipmentState.scheduleLogs.unshift({
        id: `eq-slog-${Date.now()}`,
        scheduleId: row.id,
        scheduleName: row.name || '',
        scheduleCode: row.code || row.id || '',
        time: row.lastRunAt,
        kind: SCHEDULE_KIND.PATROL,
        count: 0,
        by: '手动触发',
        status: '失败',
      })
      if (equipmentState.scheduleLogs.length > 50) equipmentState.scheduleLogs.length = 50
      logOp(row, '立即执行', msg, operator)
      return { ok: false, created: 0, lineCreated: 0, message: msg }
    }
    const patrolOpts = {
      ...genOpts,
      routeId: row.routeId || '',
      routeName: row.routeName || '',
      stops: Array.isArray(row.stops) && row.stops.length ? row.stops : undefined,
    }
    const res = generatePatrolTasksForToday(operator, patrolOpts)
    created = res.created || 0
    lineCreated = res.lineCreated || 0
    kind = SCHEDULE_KIND.PATROL
    if (res.skipped) skippedMsg = res.message
    if (!res.ok && res.message && !skippedMsg) skippedMsg = res.message
  } else {
    const res = generateInspectionTasksForToday(operator, genOpts)
    created = res.created || 0
    lineCreated = res.lineCreated || 0
    kind = SCHEDULE_KIND.INSPECTION
    if (res.skipped) skippedMsg = res.message
  }
  const base = skippedMsg || `生成 ${created} 张${kind}工单（${lineCreated} 台设备）`
  const result = planInfo.postponed && !skippedMsg ? `${planInfo.message}；${base}` : base
  row.lastRunAt = nowText()
  row.lastResult = result
  row.updatedAt = nowText()
  equipmentState.scheduleLogs.unshift({
    id: `eq-slog-${Date.now()}`,
    scheduleId: row.id,
    scheduleName: row.name || '',
    scheduleCode: row.code || row.id || '',
    time: row.lastRunAt,
    kind,
    count: lineCreated || created,
    by: '手动触发',
    status: skippedMsg ? '跳过' : planInfo.postponed ? '顺延' : '成功',
  })
  if (equipmentState.scheduleLogs.length > 50) equipmentState.scheduleLogs.length = 50
  logOp(row, '立即执行', result, operator)
  return {
    ok: true,
    created,
    lineCreated,
    message: result,
    skipped: !!skippedMsg,
    postponed: !!planInfo.postponed,
  }
}

export function listScheduleLogs() {
  const scheduleMap = new Map((equipmentState.schedules || []).map((s) => [s.id, s]))
  return equipmentState.scheduleLogs.slice().map((log) => {
    const sch = scheduleMap.get(log.scheduleId)
    return {
      ...log,
      scheduleName: log.scheduleName || sch?.name || '—',
      scheduleCode: log.scheduleCode || sch?.code || sch?.id || '',
    }
  })
}

/** 规则列表筛选：名称/编码、类型、启用状态 */
export function filterSchedules(filters = {}) {
  const keyword = String(filters.keyword || '')
    .trim()
    .toLowerCase()
  const kind = filters.kind
  const enabled =
    filters.enabled === true || filters.enabled === false
      ? filters.enabled
      : filters.enabled === 'true'
        ? true
        : filters.enabled === 'false'
          ? false
          : undefined
  return listSchedules().filter((row) => {
    if (kind && row.kind !== kind) return false
    if (enabled !== undefined && !!row.enabled !== enabled) return false
    if (keyword) {
      const hay = [row.name, row.code, row.id].map((v) => String(v || '').toLowerCase()).join(' ')
      if (!hay.includes(keyword)) return false
    }
    return true
  })
}

export function getMaintainPlanById(id) {
  return equipmentState.maintainPlans.find((p) => p.id === id) || null
}

export function getInspectionStandardById(id) {
  return equipmentState.standards.find((s) => s.id === id) || null
}
