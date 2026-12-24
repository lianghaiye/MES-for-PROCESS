/**
 * 设备管理：台账 / 分类 / 点检项与方案 / 保养项与方案 / 调度 / 维修 演示种子
 * 对照原型补缺口；视觉仍走 IDOMS 列表规范，不照搬原型皮肤
 */
import dayjs from 'dayjs'

export const EQUIPMENT_STATUS = {
  IN_USE: '在用',
  IDLE: '闲置',
  FAULT: '故障',
  REPAIRING: '维修中',
  SCRAPPED: '报废',
}

export const EQUIPMENT_STATUS_OPTIONS = Object.values(EQUIPMENT_STATUS).map((v) => ({
  label: v,
  value: v,
}))

/**
 * 流程型设备类型兜底枚举；优先用分类主数据 listCategorySelectOptions。
 * 「是否库存存放点」由 asStockLocation 单独控制。
 */
export const EQUIPMENT_CATEGORY_OPTIONS = [
  { label: '反应设备', value: '反应设备' },
  { label: '换热设备', value: '换热设备' },
  { label: '分离设备', value: '分离设备' },
  { label: '储运设备', value: '储运设备' },
  { label: '输送设备', value: '输送设备' },
  { label: '干燥设备', value: '干燥设备' },
  { label: '计量灌装', value: '计量灌装' },
  { label: '公用工程', value: '公用工程' },
  { label: '其他', value: '其他' },
]

/** 反应/储运才维护占釜；容积在反应/储运或勾选库存存放点时展示 */
export const VESSEL_CATEGORIES = ['反应设备', '储运设备']

export const EQUIPMENT_OCCUPY_STATUS = {
  CLEAN: '清洁',
  OCCUPIED: '在用',
  WAIT_DISCHARGE: '待出料',
}

export const EQUIPMENT_OCCUPY_STATUS_OPTIONS = Object.values(EQUIPMENT_OCCUPY_STATUS).map((v) => ({
  label: v,
  value: v,
}))

export const CAPACITY_UNIT_OPTIONS = [
  { label: 'L', value: 'L' },
  { label: 'm³', value: 'm³' },
  { label: 'kg', value: 'kg' },
]

export function isVesselCategory(category) {
  return VESSEL_CATEGORIES.includes(category)
}

export function needsCapacityFields(payload = {}) {
  return isVesselCategory(payload.category) || Boolean(payload.asStockLocation)
}

function positiveOrNull(value) {
  if (value == null || value === '') return null
  const n = Number(value)
  return Number.isFinite(n) ? n : null
}

/** 有填容积时校合理性；公称/工作/单位/占釜均可空 */
export function validateVesselCapacity(payload = {}) {
  const vessel = isVesselCategory(payload.category)
  const asStock = Boolean(payload.asStockLocation)
  if (!vessel && !asStock) return { ok: true }
  const hasNominal = payload.nominalCapacity != null && payload.nominalCapacity !== ''
  const nominal = positiveOrNull(payload.nominalCapacity)
  if (hasNominal && !(nominal > 0)) return { ok: false, message: '公称容积须大于 0' }
  const unit = String(payload.capacityUnit || '').trim()
  if (unit && !CAPACITY_UNIT_OPTIONS.some((item) => item.value === unit)) {
    return { ok: false, message: '请选择有效的容积单位' }
  }
  const hasWorking = payload.workingCapacity != null && payload.workingCapacity !== ''
  const working = positiveOrNull(payload.workingCapacity)
  if (hasWorking && !(working > 0)) return { ok: false, message: '工作容积须大于 0' }
  if (working != null && nominal != null && working - nominal > 1e-9) {
    return { ok: false, message: '工作容积不能超过公称容积' }
  }
  if (vessel) {
    const occupy = String(payload.occupyStatus || '').trim()
    if (occupy && !Object.values(EQUIPMENT_OCCUPY_STATUS).includes(occupy)) {
      return { ok: false, message: '请选择有效的占釜状态' }
    }
  }
  return { ok: true }
}

/** 旧「储罐」→ 储运设备 + 作为库存存放点 */
export function migrateLegacyEquipmentCategory(category, asStockLocation) {
  const raw = String(category || '').trim()
  if (raw === '储罐') return { category: '储运设备', asStockLocation: true }
  return { category: raw || '公用工程', asStockLocation: Boolean(asStockLocation) }
}

/** 调度规则触发类型 */
export const SCHEDULE_KIND = {
  INSPECTION: '点检',
  PATROL: '巡检',
  MAINTAIN: '保养',
}

export const SCHEDULE_KIND_OPTIONS = [
  { label: SCHEDULE_KIND.INSPECTION, value: SCHEDULE_KIND.INSPECTION },
  { label: SCHEDULE_KIND.PATROL, value: SCHEDULE_KIND.PATROL },
  { label: SCHEDULE_KIND.MAINTAIN, value: SCHEDULE_KIND.MAINTAIN },
]

/** 调度执行频率（配置用；不自动到点跑，靠「立即执行」演示） */
export const SCHEDULE_FREQ = {
  DAILY: 'daily',
  WEEKLY: 'weekly',
  MONTHLY: 'monthly',
  INTERVAL: 'interval',
}

export const SCHEDULE_FREQ_OPTIONS = [
  { label: '每天', value: SCHEDULE_FREQ.DAILY },
  { label: '每周', value: SCHEDULE_FREQ.WEEKLY },
  { label: '每月', value: SCHEDULE_FREQ.MONTHLY },
  { label: '每N天', value: SCHEDULE_FREQ.INTERVAL },
]

/** 命中休息日/停线日（法定假日可在日历标为休息日）时的策略 */
export const SCHEDULE_CALENDAR_POLICY = {
  SKIP: 'skip',
  POSTPONE: 'postpone',
}

export const SCHEDULE_CALENDAR_POLICY_OPTIONS = [
  { label: '跳过（不生成）', value: SCHEDULE_CALENDAR_POLICY.SKIP },
  { label: '顺延至下一生产日', value: SCHEDULE_CALENDAR_POLICY.POSTPONE },
]

/** 定时任务生成规则：勾选的日类型当天不生成；未勾选则不跳过 */
export const SCHEDULE_GENERATE_RULE = {
  SKIP_REST: 'skipRest',
  SKIP_STOP: 'skipStop',
}

export const SCHEDULE_GENERATE_RULE_OPTIONS = [
  { label: '跳过休息日', value: SCHEDULE_GENERATE_RULE.SKIP_REST },
  { label: '跳过停线日', value: SCHEDULE_GENERATE_RULE.SKIP_STOP },
]

export function normalizeScheduleGenerateRules(row = {}) {
  const allowed = new Set(Object.values(SCHEDULE_GENERATE_RULE))
  if (Array.isArray(row.generateRules)) {
    return [...new Set(row.generateRules.filter((value) => allowed.has(value)))]
  }
  if (row.calendarPolicy === SCHEDULE_CALENDAR_POLICY.SKIP) {
    return [SCHEDULE_GENERATE_RULE.SKIP_REST, SCHEDULE_GENERATE_RULE.SKIP_STOP]
  }
  return []
}

/** 仅在勾选跳过停线日时生效：停线日任务顺延到下一工作日 */
export function normalizeSchedulePostponeStop(row = {}) {
  const rules = normalizeScheduleGenerateRules(row)
  if (!rules.includes(SCHEDULE_GENERATE_RULE.SKIP_STOP)) return false
  return row.postponeStop === true
}

export function formatScheduleGenerateRules(row = {}) {
  const selected = new Set(normalizeScheduleGenerateRules(row))
  const labels = SCHEDULE_GENERATE_RULE_OPTIONS.filter((item) => selected.has(item.value)).map(
    (item) => item.label,
  )
  if (normalizeSchedulePostponeStop(row)) labels.push('停线日任务顺延')
  return labels.length ? labels.join('、') : '—'
}

/** 调度派工对象 */
export const SCHEDULE_ASSIGN_TYPE = {
  PERSON: 'person',
  GROUP: 'group',
  DEVICE_OWNER: 'deviceOwner',
}

export const SCHEDULE_ASSIGN_TYPE_OPTIONS = [
  { label: '指定人员', value: SCHEDULE_ASSIGN_TYPE.PERSON },
  { label: '指定班组', value: SCHEDULE_ASSIGN_TYPE.GROUP },
  { label: '设备负责人', value: SCHEDULE_ASSIGN_TYPE.DEVICE_OWNER },
]

/** 列表展示派工文案 */
export function formatScheduleAssignee(row = {}) {
  if (row.assignType === SCHEDULE_ASSIGN_TYPE.GROUP) {
    return row.groupName ? `班组：${row.groupName}` : '班组：—'
  }
  if (row.assignType === SCHEDULE_ASSIGN_TYPE.DEVICE_OWNER) {
    return '设备负责人'
  }
  return row.assigneeName ? `人员：${row.assigneeName}` : '人员：—'
}

/** 规则名称留空时：类型-执行频率-派工方式 + 定时任务 */
export function buildDefaultScheduleName(row = {}) {
  const kind =
    row.kind === SCHEDULE_KIND.MAINTAIN
      ? SCHEDULE_KIND.MAINTAIN
      : row.kind === SCHEDULE_KIND.PATROL
        ? SCHEDULE_KIND.PATROL
        : SCHEDULE_KIND.INSPECTION
  const freqOpt = SCHEDULE_FREQ_OPTIONS.find((o) => o.value === row.freq)
  const freqLabel = freqOpt?.label || '每天'
  const assignLabel =
    row.assignType === SCHEDULE_ASSIGN_TYPE.GROUP
      ? '指定班组'
      : row.assignType === SCHEDULE_ASSIGN_TYPE.DEVICE_OWNER
        ? '设备负责人'
        : '指定人员'
  return `${kind}-${freqLabel}-${assignLabel}定时任务`
}

/** 周一=1 … 周日=7 */
export const SCHEDULE_WEEKDAY_OPTIONS = [
  { label: '周一', value: 1 },
  { label: '周二', value: 2 },
  { label: '周三', value: 3 },
  { label: '周四', value: 4 },
  { label: '周五', value: 5 },
  { label: '周六', value: 6 },
  { label: '周日', value: 7 },
]

/** 每月可选日号 1~28（避开月末差异） */
export const SCHEDULE_MONTH_DAY_OPTIONS = Array.from({ length: 28 }, (_, i) => ({
  label: `${i + 1}日`,
  value: i + 1,
}))

const WEEKDAY_SHORT = { 1: '一', 2: '二', 3: '三', 4: '四', 5: '五', 6: '六', 7: '日' }

/** 归一化每月日号多选；兼容旧单值 monthDay */
export function normalizeScheduleMonthDays(row = {}) {
  const fromArr = Array.isArray(row.monthDays) ? row.monthDays : null
  const raw =
    fromArr != null ? fromArr : row.monthDay != null && row.monthDay !== '' ? [row.monthDay] : []
  const days = raw.map((d) => Number(d)).filter((d) => d >= 1 && d <= 28)
  return [...new Set(days)].sort((a, b) => a - b)
}

/** 列表/详情展示：如「每天 07:30」「每周一、三 08:00」「每月1、15日 09:00」 */
export function formatScheduleFreq(row = {}) {
  const time = String(row.time || '08:00').trim() || '08:00'
  const freq = row.freq || SCHEDULE_FREQ.DAILY
  if (freq === SCHEDULE_FREQ.WEEKLY) {
    const days = (Array.isArray(row.weekdays) ? row.weekdays : [])
      .map((d) => Number(d))
      .filter((d) => d >= 1 && d <= 7)
      .sort((a, b) => a - b)
    const label = days.length ? days.map((d) => WEEKDAY_SHORT[d] || d).join('、') : '一'
    return `每周${label} ${time}`
  }
  if (freq === SCHEDULE_FREQ.MONTHLY) {
    const days = normalizeScheduleMonthDays(row)
    const label = (days.length ? days : [1]).join('、')
    return `每月${label}日 ${time}`
  }
  if (freq === SCHEDULE_FREQ.INTERVAL) {
    const n = Math.max(1, Number(row.intervalDays) || 1)
    return `每${n}天 ${time}`
  }
  return `每天 ${time}`
}

/**
 * 判断某日是否落在规则执行日（不含生产日历；日历另判）
 * @param {object} row
 * @param {string|import('dayjs').Dayjs} date
 */
export function isScheduleDueOnDate(row = {}, date = dayjs()) {
  const d = dayjs(date)
  if (!d.isValid()) return false
  const start = row.startDate ? dayjs(row.startDate) : null
  const end = row.endDate ? dayjs(row.endDate) : null
  if (start && start.isValid() && d.isBefore(start, 'day')) return false
  if (end && end.isValid() && d.isAfter(end, 'day')) return false

  const freq = row.freq || SCHEDULE_FREQ.DAILY
  if (freq === SCHEDULE_FREQ.WEEKLY) {
    // dayjs: 0=周日 → 7；1=周一 … 6=周六
    const wd = d.day() === 0 ? 7 : d.day()
    const days = (Array.isArray(row.weekdays) ? row.weekdays : [1]).map((x) => Number(x))
    return days.includes(wd)
  }
  if (freq === SCHEDULE_FREQ.MONTHLY) {
    const days = normalizeScheduleMonthDays(row)
    const set = new Set(days.length ? days : [1])
    return set.has(d.date())
  }
  if (freq === SCHEDULE_FREQ.INTERVAL) {
    const n = Math.max(1, Number(row.intervalDays) || 1)
    const anchor = row.startDate ? dayjs(row.startDate) : dayjs(row.createdAt || undefined)
    if (!anchor.isValid()) return true
    const diff = d.startOf('day').diff(anchor.startOf('day'), 'day')
    return diff >= 0 && diff % n === 0
  }
  return true
}

/** 生产日历日类型（简化，非完整排产日历） */
export const CALENDAR_DAY_TYPE = {
  WORK: '生产日',
  REST: '休息日',
  STOP: '停线日',
}

export const CALENDAR_DAY_TYPE_OPTIONS = Object.values(CALENDAR_DAY_TYPE).map((v) => ({
  label: v,
  value: v,
}))

/** 休息日快捷方案（星期：1=周一 … 7=周日） */
export const CALENDAR_REST_PRESET = {
  DOUBLE: 'double', // 双休 六、日
  SUNDAY: 'sunday', // 单休 周日
  CUSTOM: 'custom',
}

export const CALENDAR_REST_PRESET_OPTIONS = [
  { label: '双休（周六、周日）', value: CALENDAR_REST_PRESET.DOUBLE },
  { label: '单休（周日）', value: CALENDAR_REST_PRESET.SUNDAY },
  { label: '自定义星期', value: CALENDAR_REST_PRESET.CUSTOM },
]

export function createDefaultCalendarPolicy() {
  return {
    restPreset: CALENDAR_REST_PRESET.DOUBLE,
    restWeekdays: [6, 7],
    stopWeekdays: [],
    stopMonthDays: [],
  }
}

export function normalizeCalendarPolicy(row = {}) {
  const weekdays = (Array.isArray(row.restWeekdays) ? row.restWeekdays : [])
    .map((d) => Number(d))
    .filter((d) => d >= 1 && d <= 7)
  const uniqueRest = [...new Set(weekdays)].sort((a, b) => a - b)
  let restPreset = row.restPreset
  if (
    restPreset !== CALENDAR_REST_PRESET.DOUBLE &&
    restPreset !== CALENDAR_REST_PRESET.SUNDAY &&
    restPreset !== CALENDAR_REST_PRESET.CUSTOM
  ) {
    // 兼容旧数据：仅有 weekdays 时推断
    const key = uniqueRest.join(',')
    if (!uniqueRest.length || key === '6,7') restPreset = CALENDAR_REST_PRESET.DOUBLE
    else if (key === '7') restPreset = CALENDAR_REST_PRESET.SUNDAY
    else restPreset = CALENDAR_REST_PRESET.CUSTOM
  }
  let restWeekdays = uniqueRest
  if (restPreset === CALENDAR_REST_PRESET.DOUBLE) restWeekdays = [6, 7]
  else if (restPreset === CALENDAR_REST_PRESET.SUNDAY) restWeekdays = [7]
  else if (!restWeekdays.length) restWeekdays = [6, 7]

  const stopWeekdays = [
    ...new Set(
      (Array.isArray(row.stopWeekdays) ? row.stopWeekdays : [])
        .map((d) => Number(d))
        .filter((d) => d >= 1 && d <= 7),
    ),
  ].sort((a, b) => a - b)
  const stopMonthDays = [
    ...new Set(
      (Array.isArray(row.stopMonthDays) ? row.stopMonthDays : [])
        .map((d) => Number(d))
        .filter((d) => d >= 1 && d <= 28),
    ),
  ].sort((a, b) => a - b)

  return {
    restPreset,
    restWeekdays,
    stopWeekdays,
    stopMonthDays,
  }
}

/** 按规则解析日类型（不含手工覆盖） */
export function resolveCalendarDayTypeByPolicy(dateStr, policy = {}) {
  const p = normalizeCalendarPolicy(policy)
  const d = dayjs(dateStr)
  if (!d.isValid()) return CALENDAR_DAY_TYPE.WORK
  const wd = d.day() === 0 ? 7 : d.day()
  const monthDay = d.date()
  if (p.stopWeekdays.includes(wd) || p.stopMonthDays.includes(monthDay)) {
    return CALENDAR_DAY_TYPE.STOP
  }
  if (p.restWeekdays.includes(wd)) return CALENDAR_DAY_TYPE.REST
  return CALENDAR_DAY_TYPE.WORK
}

/** 该定时任务是否跳过这一类日历日 */
export function scheduleSkipsDayType(schedule = {}, dayType = '') {
  const rules = normalizeScheduleGenerateRules(schedule)
  if (dayType === CALENDAR_DAY_TYPE.REST) return rules.includes(SCHEDULE_GENERATE_RULE.SKIP_REST)
  if (dayType === CALENDAR_DAY_TYPE.STOP) return rules.includes(SCHEDULE_GENERATE_RULE.SKIP_STOP)
  return false
}

/** 跳过停线日且勾选顺延时，停线日任务改到下一工作日生成 */
export function schedulePostponesStopDay(schedule = {}) {
  return (
    scheduleSkipsDayType(schedule, CALENDAR_DAY_TYPE.STOP) &&
    normalizeSchedulePostponeStop(schedule)
  )
}

export const INSPECTION_CYCLE_OPTIONS = [
  { label: '每班', value: '每班' },
  { label: '每日', value: '每日' },
  { label: '每周', value: '每周' },
]

/** 点检项结论 */
export const CHECK_ITEM_CONCLUSION = {
  OK: '正常',
  ABNORMAL: '异常',
  WATCH: '待观察',
}

/** 明细行状态（点检/巡检） */
export const INSPECTION_TASK_STATUS = {
  PENDING: '待执行',
  DONE: '已完成',
  WATCH: '待观察',
  ABNORMAL: '异常',
  VOIDED: '作废',
}

/** 工单头状态（点检/巡检/保养共用） */
export const EQUIPMENT_ORDER_STATUS = {
  PENDING: '待执行',
  PARTIAL: '部分完成',
  DONE: '已完成',
  ABNORMAL: '异常',
  VOIDED: '已作废',
}

/** 点检/巡检工单任务来源 */
export const CHECK_ORDER_SOURCE = {
  SCHEDULE: '调度生成',
  MANUAL: '新增',
  RECHECK: '复检',
  OTHER: '其他',
}

export const MAINTAIN_TYPE_OPTIONS = [
  { label: '日常保养', value: '日常保养' },
  { label: '一级保养', value: '一级保养' },
  { label: '二级保养', value: '二级保养' },
  { label: '外委校准', value: '外委校准' },
]

/** 设备二维码深链接（演示）；真环境可换小程序码 / 短链 */
export function buildDeviceQrPayload(code) {
  const c = String(code || '').trim()
  return c ? `idom://equipment/device?code=${encodeURIComponent(c)}` : ''
}

/** 保养明细行状态；头状态用 EQUIPMENT_ORDER_STATUS */
export const MAINTAIN_ORDER_STATUS = {
  PENDING: '待执行',
  DONE: '已完成',
  OVERDUE: '已逾期',
  PARTIAL: '部分完成',
  ABNORMAL: '异常',
  VOIDED: '作废',
}

/**
 * 按明细行汇总工单头状态
 * - 全部作废 → 已作废
 * - 全待执行 → 待执行
 * - 有待执行且有已处理 → 部分完成
 * - 其余（含异常/完成/作废混排）→ 已完成
 */
export function rollupOrderStatusFromLines(lines = [], linePending = '待执行') {
  const list = Array.isArray(lines) ? lines : []
  if (!list.length) return EQUIPMENT_ORDER_STATUS.PENDING
  const pending = list.filter((l) => l.status === linePending || !l.status).length
  const voided = list.filter((l) => String(l.status || '') === '作废').length
  if (voided === list.length) return EQUIPMENT_ORDER_STATUS.VOIDED
  if (pending === list.length) return EQUIPMENT_ORDER_STATUS.PENDING
  if (pending > 0) return EQUIPMENT_ORDER_STATUS.PARTIAL
  return EQUIPMENT_ORDER_STATUS.DONE
}

/** 列表用：任务状态筛选项 */
export const EQUIPMENT_ORDER_STATUS_FILTER_OPTIONS = [
  { label: EQUIPMENT_ORDER_STATUS.PENDING, value: EQUIPMENT_ORDER_STATUS.PENDING },
  { label: EQUIPMENT_ORDER_STATUS.PARTIAL, value: EQUIPMENT_ORDER_STATUS.PARTIAL },
  { label: EQUIPMENT_ORDER_STATUS.DONE, value: EQUIPMENT_ORDER_STATUS.DONE },
  { label: EQUIPMENT_ORDER_STATUS.VOIDED, value: EQUIPMENT_ORDER_STATUS.VOIDED },
]

/** 保养结论。执行状态不再使用「异常」，异常写在结论上。 */
export const MAINTAIN_SHEET_CONCLUSION = {
  DONE: '保养完成',
  HANDLED: '异常-已现场处理',
  WATCH: '异常-观察跟进',
  REPAIR: '异常-转维修',
}

/** 保养结论筛选项 */
export const MAINTAIN_CONCLUSION_FILTER_OPTIONS = [
  { label: MAINTAIN_SHEET_CONCLUSION.DONE, value: MAINTAIN_SHEET_CONCLUSION.DONE },
  { label: MAINTAIN_SHEET_CONCLUSION.HANDLED, value: MAINTAIN_SHEET_CONCLUSION.HANDLED },
  { label: MAINTAIN_SHEET_CONCLUSION.WATCH, value: MAINTAIN_SHEET_CONCLUSION.WATCH },
  { label: MAINTAIN_SHEET_CONCLUSION.REPAIR, value: MAINTAIN_SHEET_CONCLUSION.REPAIR },
]

/** 列表执行状态：历史「异常」并入已完成，异常见保养结论 */
export function displayMaintainLineStatus(status) {
  if (!status || status === MAINTAIN_ORDER_STATUS.PENDING) return MAINTAIN_ORDER_STATUS.PENDING
  if (status === MAINTAIN_ORDER_STATUS.DONE || status === MAINTAIN_ORDER_STATUS.ABNORMAL) {
    return MAINTAIN_ORDER_STATUS.DONE
  }
  return status
}

/** 列表用：明细执行状态 */
export const CHECK_LINE_EXEC_STATUS = {
  PENDING: '待执行',
  DONE: '已完成',
  VOIDED: '作废',
}

export const CHECK_LINE_EXEC_STATUS_OPTIONS = [
  { label: CHECK_LINE_EXEC_STATUS.PENDING, value: CHECK_LINE_EXEC_STATUS.PENDING },
  { label: CHECK_LINE_EXEC_STATUS.DONE, value: CHECK_LINE_EXEC_STATUS.DONE },
  { label: CHECK_LINE_EXEC_STATUS.VOIDED, value: CHECK_LINE_EXEC_STATUS.VOIDED },
]

/** 点巡结论展示值 */
export const CHECK_SHEET_CONCLUSION = {
  OK: '正常',
  ABNORMAL: '异常',
  WATCH: '待观察',
  REPAIR: '维修',
  REPAIR_AFFECT: '维修（影响生产）',
  REPAIR_SEVERE: '维修（严重故障）',
}

/** 任务结论筛选项（「维修」匹配所有维修变体） */
export const CHECK_SHEET_CONCLUSION_FILTER_OPTIONS = [
  { label: CHECK_SHEET_CONCLUSION.OK, value: CHECK_SHEET_CONCLUSION.OK },
  { label: CHECK_SHEET_CONCLUSION.ABNORMAL, value: CHECK_SHEET_CONCLUSION.ABNORMAL },
  { label: CHECK_SHEET_CONCLUSION.WATCH, value: CHECK_SHEET_CONCLUSION.WATCH },
  { label: CHECK_SHEET_CONCLUSION.REPAIR, value: CHECK_SHEET_CONCLUSION.REPAIR },
  { label: CHECK_SHEET_CONCLUSION.REPAIR_AFFECT, value: CHECK_SHEET_CONCLUSION.REPAIR_AFFECT },
  { label: CHECK_SHEET_CONCLUSION.REPAIR_SEVERE, value: CHECK_SHEET_CONCLUSION.REPAIR_SEVERE },
]

/** 由处置标志推导点巡结论文案 */
export function resolveCheckSheetConclusion({
  hasAbnormal = false,
  hasWatch = false,
  markAsWatch = false,
  createRepair = false,
  affectProduction = false,
  severeAbnormal = false,
  sheetConclusion = '',
} = {}) {
  if (sheetConclusion) return sheetConclusion
  if (createRepair) {
    if (affectProduction) return CHECK_SHEET_CONCLUSION.REPAIR_AFFECT
    if (severeAbnormal) return CHECK_SHEET_CONCLUSION.REPAIR_SEVERE
    return CHECK_SHEET_CONCLUSION.REPAIR
  }
  if (markAsWatch) return CHECK_SHEET_CONCLUSION.WATCH
  if (hasAbnormal) return CHECK_SHEET_CONCLUSION.ABNORMAL
  if (hasWatch) return CHECK_SHEET_CONCLUSION.WATCH
  return CHECK_SHEET_CONCLUSION.OK
}

/** 列表展示：任务头状态（历史「异常」归入已完成；已作废保留） */
export function displayEquipmentOrderStatus(status) {
  if (status === EQUIPMENT_ORDER_STATUS.VOIDED || status === '已作废') {
    return EQUIPMENT_ORDER_STATUS.VOIDED
  }
  if (status === EQUIPMENT_ORDER_STATUS.ABNORMAL) return EQUIPMENT_ORDER_STATUS.DONE
  return status || EQUIPMENT_ORDER_STATUS.PENDING
}

/** 列表展示：明细执行状态（作废单独展示） */
export function displayCheckLineExecStatus(status) {
  if (!status || status === INSPECTION_TASK_STATUS.PENDING) return CHECK_LINE_EXEC_STATUS.PENDING
  if (
    status === INSPECTION_TASK_STATUS.VOIDED ||
    status === MAINTAIN_ORDER_STATUS.VOIDED ||
    status === '作废'
  ) {
    return CHECK_LINE_EXEC_STATUS.VOIDED
  }
  return CHECK_LINE_EXEC_STATUS.DONE
}

/** 点检/巡检行是否已执行完成（含异常、待观察、作废） */
export function isCheckLineExecuted(status) {
  return (
    status === INSPECTION_TASK_STATUS.DONE ||
    status === INSPECTION_TASK_STATUS.ABNORMAL ||
    status === INSPECTION_TASK_STATUS.WATCH ||
    status === INSPECTION_TASK_STATUS.VOIDED
  )
}

export const REPAIR_STATUS = {
  PENDING: '待派工',
  DOING: '维修中',
  ACCEPT: '待验收',
  /** 验收通过后的终态（历史「已关闭」归一为已完成） */
  CLOSED: '已完成',
}

/** 兼容本地旧数据「已关闭」 */
export function normalizeRepairStatus(status) {
  if (status === '已关闭') return REPAIR_STATUS.CLOSED
  return status || REPAIR_STATUS.PENDING
}

function normalizeRepairLine(line = {}, orderId = '', index = 0) {
  return {
    id: line.id || `${orderId || 'ro'}-line-${index + 1}`,
    deviceId: String(line.deviceId || '').trim(),
    deviceCode: String(line.deviceCode || '').trim(),
    deviceName: String(line.deviceName || '').trim(),
    parentDeviceId: String(line.parentDeviceId || '').trim(),
    parentDeviceCode: String(line.parentDeviceCode || '').trim(),
    parentDeviceName: String(line.parentDeviceName || '').trim(),
  }
}

/** 维修单：旧数据只有一台设备，归一成明细行；表头保留首台设备，并汇总全部设备编码和名称 */
export function normalizeRepairOrder(row = {}) {
  const rawLines = Array.isArray(row.lines) ? row.lines : []
  let lines = rawLines
    .map((line, index) => normalizeRepairLine(line, row.id, index))
    .filter((line) => line.deviceId)
  if (!lines.length && row.deviceId) {
    lines = [
      normalizeRepairLine(
        {
          deviceId: row.deviceId,
          deviceCode: row.deviceCode,
          deviceName: row.deviceName,
          parentDeviceId: row.parentDeviceId,
          parentDeviceCode: row.parentDeviceCode,
          parentDeviceName: row.parentDeviceName,
        },
        row.id,
        0,
      ),
    ]
  }
  const first = lines[0] || {}
  const codes = lines.map((line) => line.deviceCode).filter(Boolean)
  const names = lines.map((line) => line.deviceName).filter(Boolean)
  return {
    ...row,
    lines,
    deviceId: first.deviceId || String(row.deviceId || '').trim(),
    deviceCode: codes.join('、') || String(row.deviceCode || '').trim(),
    deviceName: names.join('、') || String(row.deviceName || '').trim(),
    parentDeviceId: first.parentDeviceId || String(row.parentDeviceId || '').trim(),
    parentDeviceCode: first.parentDeviceCode || String(row.parentDeviceCode || '').trim(),
    parentDeviceName: first.parentDeviceName || String(row.parentDeviceName || '').trim(),
    planDate: String(row.planDate || row.reportedAt || '').slice(0, 10),
    status: normalizeRepairStatus(row.status),
  }
}

/**
 * 生产日历任务叠加状态（与点检/巡检/保养单据状态对齐）
 * - 待生成：规则到期尚未建单
 * - 待执行 / 部分完成 / 已完成 / 已作废：同 EQUIPMENT_ORDER_STATUS（异常头展示归已完成）
 * - 维修*：关联维修单时覆盖展示
 */
export const CALENDAR_TASK_STATUS = {
  WAIT_GENERATE: '待生成',
  WAIT_START: EQUIPMENT_ORDER_STATUS.PENDING,
  DOING: EQUIPMENT_ORDER_STATUS.PARTIAL,
  DONE: EQUIPMENT_ORDER_STATUS.DONE,
  VOIDED: EQUIPMENT_ORDER_STATUS.VOIDED,
  /** @deprecated 异常已归入已完成；保留键以免旧本地缓存报错 */
  ABNORMAL: EQUIPMENT_ORDER_STATUS.DONE,
  REPAIR_WAIT: '维修待处理',
  REPAIR_DOING: '维修中',
  REPAIR_DONE: '维修完成',
}

/** 状态优先级：越大越优先展示（维修* 高于单据态） */
export const CALENDAR_TASK_STATUS_RANK = {
  [CALENDAR_TASK_STATUS.REPAIR_DOING]: 80,
  [CALENDAR_TASK_STATUS.REPAIR_WAIT]: 70,
  [CALENDAR_TASK_STATUS.REPAIR_DONE]: 65,
  [CALENDAR_TASK_STATUS.DOING]: 50,
  [CALENDAR_TASK_STATUS.WAIT_START]: 40,
  [CALENDAR_TASK_STATUS.DONE]: 20,
  [CALENDAR_TASK_STATUS.VOIDED]: 15,
  [CALENDAR_TASK_STATUS.WAIT_GENERATE]: 10,
}

export const REPAIR_SOURCE_OPTIONS = [
  { label: '人工报修', value: '人工报修' },
  { label: '点检异常', value: '点检异常' },
  { label: '巡检异常', value: '巡检异常' },
  { label: '保养异常', value: '保养异常' },
]

function nowText() {
  return dayjs().format('YYYY-MM-DD HH:mm:ss')
}

/** 系统内置设备分类：不可修改 / 删除（含一级「流程设备」与流程基础叶子） */
export const SYSTEM_EQUIPMENT_CATEGORY_IDS = [
  'eq-cat-root',
  ...EQUIPMENT_CATEGORY_OPTIONS.map((_, i) => `eq-cat-${i + 1}`),
]

export const SYSTEM_EQUIPMENT_CATEGORY_NAMES = [
  '流程设备',
  ...EQUIPMENT_CATEGORY_OPTIONS.map((opt) => opt.value),
]

export function isSystemEquipmentCategory(row) {
  if (!row) return false
  if (row.isSystem) return true
  if (SYSTEM_EQUIPMENT_CATEGORY_IDS.includes(row.id)) return true
  return SYSTEM_EQUIPMENT_CATEGORY_NAMES.includes(String(row.name || '').trim())
}

/** 设备分类种子：流程型企业基础类型（叶子名称与台账 category 对齐） */
export function createEquipmentCategorySeed() {
  const t = nowText()
  const root = {
    id: 'eq-cat-root',
    code: 'C01',
    name: '流程设备',
    parentId: null,
    level: 1,
    isSystem: true,
    remark: '系统内置一级分类，不可修改或删除',
    creator: '系统管理员',
    createdAt: t,
    updatedAt: t,
  }
  const leaves = EQUIPMENT_CATEGORY_OPTIONS.map((opt, i) => ({
    id: `eq-cat-${i + 1}`,
    code: `C01${String(i + 1).padStart(2, '0')}`,
    name: opt.value,
    parentId: root.id,
    level: 2,
    isSystem: true,
    remark: '系统内置分类，不可修改或删除',
    creator: '系统管理员',
    createdAt: t,
    updatedAt: t,
  }))
  return [root, ...leaves]
}

/** 点检项标准库 */
export function createInspectionItemSeed() {
  const t = nowText()
  return [
    {
      id: 'eq-ii-1',
      code: 'JC-01',
      name: '急停按钮有效',
      part: '操作面板',
      method: '试按',
      checkType: '勾选',
      standard: '按下立即停机',
      unit: '',
      min: '',
      max: '',
      creator: '系统管理员',
      createdAt: t,
      updatedAt: t,
    },
    {
      id: 'eq-ii-2',
      code: 'JC-02',
      name: '润滑油位',
      part: '油箱',
      method: '目视',
      checkType: '勾选',
      standard: '介于上下限之间',
      unit: '',
      min: '',
      max: '',
      creator: '系统管理员',
      createdAt: t,
      updatedAt: t,
    },
    {
      id: 'eq-ii-3',
      code: 'JC-03',
      name: '主轴温升',
      part: '主轴',
      method: '仪表',
      checkType: '数值',
      standard: '≤60',
      unit: '℃',
      min: '',
      max: '60',
      creator: '系统管理员',
      createdAt: t,
      updatedAt: t,
    },
    {
      id: 'eq-ii-4',
      code: 'JC-04',
      name: '防护罩完好',
      part: '防护',
      method: '目视',
      checkType: '勾选',
      standard: '无松动破损',
      unit: '',
      min: '',
      max: '',
      creator: '系统管理员',
      createdAt: t,
      updatedAt: t,
    },
    {
      id: 'eq-ii-5',
      code: 'JC-05',
      name: '制动器灵敏',
      part: '制动',
      method: '试吊',
      checkType: '勾选',
      standard: '空载试吊正常',
      unit: '',
      min: '',
      max: '',
      creator: '系统管理员',
      createdAt: t,
      updatedAt: t,
    },
    {
      id: 'eq-ii-6',
      code: 'JC-06',
      name: '钢丝绳无断丝',
      part: '钢丝绳',
      method: '目视',
      checkType: '勾选',
      standard: '目视合格',
      unit: '',
      min: '',
      max: '',
      creator: '系统管理员',
      createdAt: t,
      updatedAt: t,
    },
    {
      id: 'eq-ii-7',
      code: 'JC-07',
      name: '限位开关',
      part: '限位',
      method: '试按',
      checkType: '勾选',
      standard: '上下限位有效',
      unit: '',
      min: '',
      max: '',
      creator: '系统管理员',
      createdAt: t,
      updatedAt: t,
    },
  ]
}

/** 保养项标准库 */
export function createMaintainItemSeed() {
  const t = nowText()
  return [
    {
      id: 'eq-mi-1',
      code: 'BY-01',
      name: '清理导轨及防护罩',
      maintainType: '一级保养',
      content: '清除积屑、检查防护罩紧固',
      hours: 0.5,
      spare: '无',
      creator: '系统管理员',
      createdAt: t,
      updatedAt: t,
    },
    {
      id: 'eq-mi-2',
      code: 'BY-02',
      name: '检查液压油/切削液',
      maintainType: '一级保养',
      content: '目视液位与清洁度，不足则补充',
      hours: 0.3,
      spare: '切削液',
      creator: '系统管理员',
      createdAt: t,
      updatedAt: t,
    },
    {
      id: 'eq-mi-3',
      code: 'BY-03',
      name: '紧固松动螺栓',
      maintainType: '日常保养',
      content: '关键部位力矩复查',
      hours: 0.4,
      spare: '无',
      creator: '系统管理员',
      createdAt: t,
      updatedAt: t,
    },
    {
      id: 'eq-mi-4',
      code: 'BY-04',
      name: '清理焊枪嘴',
      maintainType: '日常保养',
      content: '清理飞溅、检查导电嘴磨损',
      hours: 0.2,
      spare: '导电嘴',
      creator: '系统管理员',
      createdAt: t,
      updatedAt: t,
    },
    {
      id: 'eq-mi-5',
      code: 'BY-05',
      name: '检查接地线',
      maintainType: '日常保养',
      content: '接地可靠、无破损',
      hours: 0.2,
      spare: '无',
      creator: '系统管理员',
      createdAt: t,
      updatedAt: t,
    },
  ]
}

/** 保养方案：按分类 + 项组合 + 周期 */
export function createMaintainPlanSeed() {
  const t = nowText()
  return [
    {
      id: 'eq-mp-1',
      code: 'MP-CNC-M',
      name: '数控设备月度一级保养',
      category: '机加工设备',
      cycleDays: 30,
      leadDays: 3,
      needStop: true,
      role: '设备责任人',
      itemIds: ['eq-mi-1', 'eq-mi-2', 'eq-mi-3'],
      enabled: true,
      remark: '',
      creator: '系统管理员',
      createdAt: t,
      updatedAt: t,
    },
    {
      id: 'eq-mp-2',
      code: 'MP-WELD-D',
      name: '焊机日常保养',
      category: '焊接设备',
      cycleDays: 1,
      leadDays: 0,
      needStop: false,
      role: '操作工',
      itemIds: ['eq-mi-4', 'eq-mi-5'],
      enabled: true,
      remark: '',
      creator: '系统管理员',
      createdAt: t,
      updatedAt: t,
    },
  ]
}

/** 定时调度规则种子（含完整频次配置；执行靠手动「立即执行」） */
export function createScheduleSeed() {
  const t = nowText()
  return [
    {
      id: 'eq-sch-1',
      code: 'SCH-DJ-001',
      name: '每日点检任务生成',
      kind: SCHEDULE_KIND.INSPECTION,
      freq: SCHEDULE_FREQ.DAILY,
      time: '07:30',
      weekdays: [],
      monthDays: [],
      intervalDays: 1,
      startDate: '',
      endDate: '',
      calendarPolicy: SCHEDULE_CALENDAR_POLICY.POSTPONE,
      assignType: SCHEDULE_ASSIGN_TYPE.PERSON,
      assigneeName: '张三',
      groupId: '',
      groupName: '',
      enabled: true,
      remark: '按已启用点检方案匹配分类下设备生成当日任务',
      lastRunAt: '',
      lastResult: '',
      creator: '系统管理员',
      createdAt: t,
      updater: '系统管理员',
      updatedAt: t,
    },
    {
      id: 'eq-sch-patrol',
      code: 'SCH-XJ-001',
      name: '每日巡检任务（机加路线）',
      kind: SCHEDULE_KIND.PATROL,
      freq: SCHEDULE_FREQ.DAILY,
      time: '08:00',
      weekdays: [],
      monthDays: [],
      intervalDays: 1,
      startDate: '',
      endDate: '',
      calendarPolicy: SCHEDULE_CALENDAR_POLICY.POSTPONE,
      assignType: SCHEDULE_ASSIGN_TYPE.GROUP,
      assigneeName: '',
      groupId: 'eg-1',
      groupName: '加工小组',
      routeId: 'eq-pr-1',
      routeName: '机加车间日巡路线',
      enabled: true,
      remark: '按巡检路线站点顺序生成当日巡检任务',
      lastRunAt: '',
      lastResult: '',
      creator: '系统管理员',
      createdAt: t,
      updater: '系统管理员',
      updatedAt: t,
    },
    {
      id: 'eq-sch-2',
      code: 'SCH-BY-001',
      name: '每日保养生成',
      kind: SCHEDULE_KIND.MAINTAIN,
      freq: SCHEDULE_FREQ.DAILY,
      time: '09:00',
      weekdays: [],
      monthDays: [],
      intervalDays: 1,
      startDate: '',
      endDate: '',
      calendarPolicy: SCHEDULE_CALENDAR_POLICY.POSTPONE,
      assignType: SCHEDULE_ASSIGN_TYPE.PERSON,
      assigneeName: '李四',
      groupId: '',
      groupName: '',
      enabled: true,
      remark: '按启用保养模板每日生成工单（演示日历待生成）',
      lastRunAt: '',
      lastResult: '',
      creator: '系统管理员',
      createdAt: t,
      updater: '系统管理员',
      updatedAt: t,
    },
  ]
}

export function createEquipmentDeviceSeed() {
  const t = nowText()
  return [
    {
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
      occupyStatus: EQUIPMENT_OCCUPY_STATUS.CLEAN,
      remark: '酸浸与沉锂之间的交接罐，只放精卤水。取消中间罐后，生产计划不再出现这只罐。',
      creator: '系统管理员',
      createdAt: t,
      updater: '系统管理员',
      updatedAt: t,
    },
    {
      id: 'eq-d-1',
      code: 'EQ-R-101',
      name: '配料罐 R-101',
      category: '反应设备',
      model: 'JK-2000L',
      workCenterId: 'wc-paint',
      location: 'A区-配料跨',
      status: EQUIPMENT_STATUS.IN_USE,
      nominalCapacity: 2000,
      workingCapacity: 1300,
      capacityUnit: 'L',
      occupyStatus: EQUIPMENT_OCCUPY_STATUS.CLEAN,
      occupiedBatchNo: '',
      serialNo: '',
      responsible: '配料班长',
      manufacturer: '南通反应设备',
      installDate: '2023-05-12',
      remark: '带称重模块，常用于固体/液体投料',
      creator: '系统管理员',
      createdAt: t,
      updater: '系统管理员',
      updatedAt: t,
    },
    {
      id: 'eq-d-2',
      code: 'EQ-R-201',
      name: '反应釜 R-201',
      category: '反应设备',
      model: 'FK-5000L',
      workCenterId: 'wc-react',
      location: 'B区-1号位',
      status: EQUIPMENT_STATUS.IN_USE,
      nominalCapacity: 5000,
      workingCapacity: 3300,
      capacityUnit: 'L',
      occupyStatus: EQUIPMENT_OCCUPY_STATUS.OCCUPIED,
      occupiedBatchNo: '',
      serialNo: '',
      responsible: '反应班长',
      manufacturer: '无锡化工设备',
      installDate: '2022-09-18',
      remark: '夹套加热，带搅拌与温控',
      creator: '系统管理员',
      createdAt: t,
      updater: '系统管理员',
      updatedAt: t,
    },
    {
      id: 'eq-d-3',
      code: 'EQ-F-301',
      name: '板框过滤机 F-301',
      category: '分离设备',
      model: 'BK-80',
      workCenterId: 'wc-acid-1',
      location: 'C区-过滤线',
      status: EQUIPMENT_STATUS.IN_USE,
      serialNo: '',
      responsible: '分离班长',
      manufacturer: '杭州过滤设备',
      installDate: '2023-01-20',
      remark: '滤液/滤渣分路收集',
      creator: '系统管理员',
      createdAt: t,
      updater: '系统管理员',
      updatedAt: t,
    },
    {
      id: 'eq-d-4',
      code: 'EQ-C-401',
      name: '离心机 C-401',
      category: '分离设备',
      model: 'LX-1200',
      workCenterId: 'wc-acid-1',
      location: 'C区-离心线',
      status: EQUIPMENT_STATUS.IN_USE,
      serialNo: '',
      responsible: '分离班长',
      manufacturer: '湘潭离心机',
      installDate: '2021-11-08',
      remark: '',
      creator: '系统管理员',
      createdAt: t,
      updater: '系统管理员',
      updatedAt: t,
    },
    {
      id: 'eq-d-5',
      code: 'EQ-T-501',
      name: '中间罐 T-501',
      category: '储运设备',
      asStockLocation: true,
      model: 'CG-3000L',
      workCenterId: 'wc-mvr',
      location: 'D区-中间罐区',
      status: EQUIPMENT_STATUS.IN_USE,
      nominalCapacity: 3000,
      workingCapacity: 2000,
      capacityUnit: 'L',
      occupyStatus: EQUIPMENT_OCCUPY_STATUS.WAIT_DISCHARGE,
      occupiedBatchNo: '',
      stockKeeperName: '储运班长',
      serialNo: '',
      responsible: '储运班长',
      manufacturer: '自制',
      installDate: '2022-04-15',
      remark: '过滤/离心后暂存',
      creator: '系统管理员',
      createdAt: t,
      updater: '系统管理员',
      updatedAt: t,
    },
    {
      id: 'eq-d-6',
      code: 'EQ-T-601',
      name: '成品罐 T-601',
      category: '储运设备',
      asStockLocation: true,
      model: 'CG-5000L',
      workCenterId: 'wc-mvr',
      location: 'D区-成品罐区',
      status: EQUIPMENT_STATUS.IN_USE,
      nominalCapacity: 5000,
      workingCapacity: null,
      capacityUnit: 'L',
      occupyStatus: EQUIPMENT_OCCUPY_STATUS.CLEAN,
      occupiedBatchNo: '',
      stockKeeperName: '储运班长',
      serialNo: '',
      responsible: '储运班长',
      manufacturer: '自制',
      installDate: '2022-04-16',
      remark: '',
      creator: '系统管理员',
      createdAt: t,
      updater: '系统管理员',
      updatedAt: t,
    },
    {
      id: 'eq-d-7',
      code: 'EQ-P-701',
      name: '计量灌装机 P-701',
      category: '计量灌装',
      model: 'GZ-50',
      workCenterId: 'wc-assy',
      location: 'E区-灌装线',
      status: EQUIPMENT_STATUS.IDLE,
      serialNo: '',
      responsible: '灌装班长',
      manufacturer: '广州包装机械',
      installDate: '2024-02-01',
      remark: '待校准称重传感器',
      creator: '系统管理员',
      createdAt: t,
      updater: '系统管理员',
      updatedAt: t,
    },
    ...createSlurryTankDemoDevices(t),
  ]
}

/** 11#调浆桶及其辅助设备，对照现场设备档案卡 */
export function createSlurryTankDemoDevices(t = nowText()) {
  const stamp = {
    creator: '系统管理员',
    createdAt: t,
    updater: '系统管理员',
    updatedAt: t,
  }
  const site = {
    workCenterId: 'wc-acid-1',
    location: '调浆',
    status: EQUIPMENT_STATUS.IN_USE,
    installDate: '2026-06-21',
    ...stamp,
  }
  return [
    {
      id: 'eq-slurry-11-m1',
      code: 'EQ-M-011A',
      name: '三相电机',
      category: '公用工程',
      model: '',
      manufacturer: '',
      remark: '11#调浆桶辅助设备，搅拌用，1 台',
      ...site,
    },
    {
      id: 'eq-slurry-11-p1',
      code: 'EQ-P-011',
      name: '离心泵',
      category: '输送设备',
      model: '',
      manufacturer: '',
      remark: '11#调浆桶辅助设备，1 台',
      ...site,
    },
    {
      id: 'eq-slurry-11-m2',
      code: 'EQ-M-011B',
      name: '三相电机',
      category: '公用工程',
      model: '',
      manufacturer: '',
      remark: '11#调浆桶辅助设备，泵用，1 台',
      ...site,
    },
    {
      id: 'eq-slurry-11-g1',
      code: 'EQ-G-011',
      name: '减速机',
      category: '公用工程',
      model: '',
      manufacturer: '',
      remark: '11#调浆桶辅助设备，搅拌减速，1 台',
      ...site,
    },
    {
      id: 'eq-slurry-11',
      code: 'EQ-T-011',
      name: '11#调浆桶',
      category: '反应设备',
      model: '',
      manufacturer: '',
      nominalCapacity: null,
      workingCapacity: null,
      capacityUnit: 'L',
      occupyStatus: EQUIPMENT_OCCUPY_STATUS.CLEAN,
      occupiedBatchNo: '',
      auxiliaryDeviceIds: [
        'eq-slurry-11-m1',
        'eq-slurry-11-p1',
        'eq-slurry-11-m2',
        'eq-slurry-11-g1',
      ],
      remark:
        '湖南铖昱新能源科技设备档案。设计日期 2026-06-21。辅助设备：三相电机、离心泵、三相电机、减速机。',
      ...site,
    },
  ]
}

export function createInspectionStandardSeed() {
  const t = nowText()
  return [
    {
      id: 'eq-is-1',
      code: 'IS-CNC-DAY',
      name: '数控车床日点检',
      category: '机加工设备',
      cycle: '每日',
      enabled: true,
      // 引用点检项库；执行时仍可回落嵌套 items 快照
      itemIds: ['eq-ii-1', 'eq-ii-2', 'eq-ii-3', 'eq-ii-4'],
      items: [
        {
          id: 'eq-ii-1',
          name: '急停按钮有效',
          checkType: '勾选',
          standard: '按下立即停机',
          required: true,
        },
        {
          id: 'eq-ii-2',
          name: '润滑油位',
          checkType: '勾选',
          standard: '介于上下限之间',
          required: true,
        },
        { id: 'eq-ii-3', name: '主轴温升', checkType: '数值', standard: '≤60', required: true },
        {
          id: 'eq-ii-4',
          name: '防护罩完好',
          checkType: '勾选',
          standard: '无松动破损',
          required: true,
        },
      ],
      remark: '',
      creator: '系统管理员',
      createdAt: t,
      updater: '系统管理员',
      updatedAt: t,
    },
    {
      id: 'eq-is-2',
      code: 'IS-CRANE-SHIFT',
      name: '行车班前点检',
      category: '起重设备',
      cycle: '每班',
      enabled: true,
      itemIds: ['eq-ii-5', 'eq-ii-6', 'eq-ii-7'],
      items: [
        {
          id: 'eq-ii-5',
          name: '制动器灵敏',
          checkType: '勾选',
          standard: '空载试吊正常',
          required: true,
        },
        {
          id: 'eq-ii-6',
          name: '钢丝绳无断丝',
          checkType: '勾选',
          standard: '目视合格',
          required: true,
        },
        {
          id: 'eq-ii-7',
          name: '限位开关',
          checkType: '勾选',
          standard: '上下限位有效',
          required: true,
        },
      ],
      remark: '',
      creator: '系统管理员',
      createdAt: t,
      updater: '系统管理员',
      updatedAt: t,
    },
  ]
}

/** 当月工作日（周一~周五），用于日历状态演示铺点 */
function listDemoWorkDates(month = dayjs(), count = 10) {
  const start = month.startOf('month')
  const end = month.endOf('month')
  const out = []
  let d = start
  while ((d.isBefore(end) || d.isSame(end, 'day')) && out.length < count) {
    const wd = d.day()
    if (wd !== 0 && wd !== 6) out.push(d.format('YYYY-MM-DD'))
    d = d.add(1, 'day')
  }
  return out
}

function demoDevice(devices, index = 0) {
  return devices[index] || devices[0] || null
}

function demoCheckPlanItems(standard) {
  const fromStd = Array.isArray(standard?.items) ? standard.items : []
  if (fromStd.length) {
    return fromStd.map((it) => ({
      id: it.id,
      name: it.name,
      checkType: it.checkType || '',
      standard: it.standard || it.standardText || '',
      required: it.required !== false,
    }))
  }
  return [
    {
      id: 'eq-ii-1',
      name: '急停按钮有效',
      checkType: '人工判定',
      standard: '按下立即停机',
      required: true,
    },
    {
      id: 'eq-ii-2',
      name: '润滑油位',
      checkType: '人工判定',
      standard: '介于上下限',
      required: true,
    },
    { id: 'eq-ii-3', name: '主轴温升', checkType: '数值', standard: '≤ 60℃', required: true },
  ]
}

/** 按行状态生成演示用检查项结果，便于详情页展示 */
function buildDemoCheckResults(standard, lineStatus) {
  const items = demoCheckPlanItems(standard)
  if (
    lineStatus !== INSPECTION_TASK_STATUS.DONE &&
    lineStatus !== INSPECTION_TASK_STATUS.ABNORMAL &&
    lineStatus !== INSPECTION_TASK_STATUS.WATCH
  ) {
    return []
  }
  return items.map((it, idx) => {
    let conclusion = CHECK_ITEM_CONCLUSION.OK
    let note = ''
    let value = it.checkType === '数值' || /温升|温度/.test(it.name) ? '45' : ''
    if (lineStatus === INSPECTION_TASK_STATUS.ABNORMAL && idx === 0) {
      conclusion = CHECK_ITEM_CONCLUSION.ABNORMAL
      note = '演示：异常现象，需跟进处置'
      value = it.checkType === '数值' || /温升|温度/.test(it.name) ? '72' : value
    } else if (lineStatus === INSPECTION_TASK_STATUS.WATCH && idx === 0) {
      conclusion = CHECK_ITEM_CONCLUSION.WATCH
      note = '演示：待观察，暂不转维修'
    }
    return {
      itemId: it.id,
      name: it.name,
      checkType: it.checkType,
      standard: it.standard,
      conclusion,
      optionValue: conclusion,
      ok: conclusion === CHECK_ITEM_CONCLUSION.OK,
      value,
      note,
    }
  })
}

function buildCheckOrder({
  id,
  bizScope,
  planDate,
  device,
  standard,
  lineStatus,
  executor = '张三',
  /** 异常处置：watch | repair | none | '' */
  disposition = '',
  affectProduction = false,
  severeAbnormal = false,
  repairOrderId = '',
  repairOrderNo = '',
}) {
  if (!device) return null
  const lineId = `${id}-line-1`
  // 任务头状态统一：待执行 / 部分完成 / 已完成（异常明细视作已完成）
  const headerStatus =
    lineStatus === INSPECTION_TASK_STATUS.ABNORMAL ||
    lineStatus === INSPECTION_TASK_STATUS.DONE ||
    lineStatus === INSPECTION_TASK_STATUS.WATCH
      ? EQUIPMENT_ORDER_STATUS.DONE
      : lineStatus === 'partial'
        ? EQUIPMENT_ORDER_STATUS.PARTIAL
        : EQUIPMENT_ORDER_STATUS.PENDING
  const resolvedDisposition =
    disposition ||
    (lineStatus === INSPECTION_TASK_STATUS.WATCH
      ? 'watch'
      : lineStatus === INSPECTION_TASK_STATUS.ABNORMAL
        ? repairOrderId || repairOrderNo
          ? 'repair'
          : 'none'
        : '')
  const seedSheetConclusion = resolveCheckSheetConclusion({
    hasAbnormal: lineStatus === INSPECTION_TASK_STATUS.ABNORMAL,
    hasWatch: lineStatus === INSPECTION_TASK_STATUS.WATCH,
    markAsWatch: resolvedDisposition === 'watch',
    createRepair: resolvedDisposition === 'repair',
    affectProduction,
    severeAbnormal,
  })
  const mkLine = (lid, status, extra = {}) => {
    const executed = isCheckLineExecuted(status)
    return {
      id: lid,
      orderId: id,
      deviceId: device.id,
      deviceCode: device.code,
      deviceName: device.name,
      standardId: standard?.id || '',
      standardName: standard?.name || (bizScope === '巡检' ? '巡检方案' : '点检标准'),
      status,
      executor: executed ? executor : '',
      executedAt: executed ? `${planDate} 10:00:00` : '',
      results: buildDemoCheckResults(standard, status),
      sheetConclusion:
        status === INSPECTION_TASK_STATUS.PENDING
          ? ''
          : resolveCheckSheetConclusion({
              hasAbnormal: status === INSPECTION_TASK_STATUS.ABNORMAL,
              hasWatch: status === INSPECTION_TASK_STATUS.WATCH,
              markAsWatch: status === INSPECTION_TASK_STATUS.WATCH,
              createRepair: false,
            }),
      disposition: '',
      markAsWatch: status === INSPECTION_TASK_STATUS.WATCH,
      affectProduction: false,
      severeAbnormal: false,
      repairOrderId: '',
      repairOrderNo: '',
      remark: '',
      ...extra,
    }
  }
  const lines =
    lineStatus === 'partial'
      ? [
          mkLine(`${id}-line-1`, INSPECTION_TASK_STATUS.DONE, {
            sheetConclusion: CHECK_SHEET_CONCLUSION.OK,
          }),
          mkLine(`${id}-line-2`, INSPECTION_TASK_STATUS.PENDING),
        ]
      : [
          mkLine(lineId, lineStatus, {
            sheetConclusion: seedSheetConclusion,
            disposition: resolvedDisposition,
            markAsWatch: resolvedDisposition === 'watch',
            affectProduction: !!affectProduction,
            severeAbnormal: !!severeAbnormal,
            repairOrderId: repairOrderId || '',
            repairOrderNo: repairOrderNo || '',
          }),
        ]
  const prefix = bizScope === '巡检' ? 'XJ' : 'DJ'
  return {
    id,
    orderNo: `${prefix}${dayjs(planDate).format('YYYYMMDD')}${id.slice(-3)}`,
    taskNo: `${prefix}${dayjs(planDate).format('YYYYMMDD')}${id.slice(-3)}`,
    bizScope,
    planDate,
    assignType: SCHEDULE_ASSIGN_TYPE.PERSON,
    executor,
    groupId: '',
    groupName: '',
    status: headerStatus,
    lineCount: lines.length,
    doneCount: lines.filter((l) => isCheckLineExecuted(l.status)).length,
    scheduleId: '',
    taskSource: CHECK_ORDER_SOURCE.OTHER,
    lines,
    remark: '日历状态演示',
    createdAt: nowText(),
    creator: '系统管理员',
  }
}

function buildMaintainOrder({ id, planDate, device, lineStatus, executor = '李四' }) {
  if (!device) return null
  /** 与指标库 eq-mi-* 对齐，执行页展示类型/工时/备件/内容 */
  const itemSnap = [
    {
      id: 'eq-mi-1',
      name: '清理导轨及防护罩',
      maintainType: '一级保养',
      hours: 0.5,
      spare: '无',
      standardText: '清除积屑、检查防护罩紧固',
    },
    {
      id: 'eq-mi-2',
      name: '检查液压油/切削液',
      maintainType: '一级保养',
      hours: 0.3,
      spare: '切削液',
      sparePartIds: ['eq-sp-1'],
      standardText: '目视液位与清洁度，不足则补充',
    },
  ]
  const itemsDone = itemSnap.map((it) => ({ ...it, done: true }))
  const itemsPending = itemSnap.map((it) => ({ ...it, done: false }))
  const itemsPartial = [
    { ...itemSnap[0], done: true },
    { ...itemSnap[1], done: false },
  ]
  let status = MAINTAIN_ORDER_STATUS.PENDING
  let items = itemsPending
  let headerStatus = EQUIPMENT_ORDER_STATUS.PENDING
  if (lineStatus === 'partial') {
    status = MAINTAIN_ORDER_STATUS.PENDING
    items = itemsPartial
    headerStatus = EQUIPMENT_ORDER_STATUS.PARTIAL
  } else if (lineStatus === MAINTAIN_ORDER_STATUS.DONE) {
    status = MAINTAIN_ORDER_STATUS.DONE
    items = itemsDone
    headerStatus = EQUIPMENT_ORDER_STATUS.DONE
  } else if (lineStatus === MAINTAIN_ORDER_STATUS.ABNORMAL) {
    status = MAINTAIN_ORDER_STATUS.ABNORMAL
    items = itemsDone
    headerStatus = EQUIPMENT_ORDER_STATUS.ABNORMAL
  }
  const lines = [
    {
      id: `${id}-line-1`,
      orderId: id,
      deviceId: device.id,
      deviceCode: device.code,
      deviceName: device.name,
      planId: '',
      planName: '演示保养方案',
      maintainType: '一级保养',
      status,
      items,
      executor:
        status === MAINTAIN_ORDER_STATUS.PENDING && lineStatus !== 'partial' ? '' : executor,
      executedAt:
        status === MAINTAIN_ORDER_STATUS.DONE || status === MAINTAIN_ORDER_STATUS.ABNORMAL
          ? `${planDate} 11:00:00`
          : '',
      remark: '',
    },
  ]
  // 执行中：两台设备一行完成一行未完
  if (lineStatus === 'partial') {
    lines.push({
      id: `${id}-line-2`,
      orderId: id,
      deviceId: device.id,
      deviceCode: device.code,
      deviceName: device.name,
      planId: '',
      planName: '演示保养方案',
      maintainType: '一级保养',
      status: MAINTAIN_ORDER_STATUS.PENDING,
      items: itemsPending,
      executor: '',
      executedAt: '',
      remark: '',
    })
    lines[0].status = MAINTAIN_ORDER_STATUS.DONE
    lines[0].items = itemsDone
    lines[0].executor = executor
    lines[0].executedAt = `${planDate} 11:00:00`
  }
  return {
    id,
    orderNo: `BY${dayjs(planDate).format('YYYYMMDD')}${id.slice(-3)}`,
    bizScope: '保养',
    planDate,
    assignType: SCHEDULE_ASSIGN_TYPE.PERSON,
    executor,
    groupId: '',
    groupName: '',
    status: headerStatus,
    lineCount: lines.length,
    doneCount: lines.filter(
      (l) => l.status === MAINTAIN_ORDER_STATUS.DONE || l.status === MAINTAIN_ORDER_STATUS.ABNORMAL,
    ).length,
    scheduleId: '',
    lines,
    remark: '日历状态演示',
    createdAt: nowText(),
    creator: '系统管理员',
  }
}

/**
 * 点检/巡检工单种子：覆盖日历演示状态
 * 第 1 个工作日不建单 → 待生成；其后依次：待执行/部分完成/已完成/异常(归已完成)/维修*
 */
export function createInspectionTaskSeed(devices = [], standards = []) {
  const dates = listDemoWorkDates(dayjs(), 8)
  const std = standards[0]
  const d0 = demoDevice(devices, 0)
  const d1 = demoDevice(devices, 1)
  const d2 = demoDevice(devices, 2)
  const orders = []
  // dates[0] 留空 → 待生成（靠每日调度规则预览）
  const scenarios = [
    { date: dates[1], status: INSPECTION_TASK_STATUS.PENDING },
    { date: dates[2], status: 'partial' },
    { date: dates[3], status: INSPECTION_TASK_STATUS.DONE },
    { date: dates[4], status: INSPECTION_TASK_STATUS.ABNORMAL, affectProduction: true }, // 异常待处理（影响生产）
    { date: dates[5], status: INSPECTION_TASK_STATUS.ABNORMAL, affectProduction: true }, // + 维修待处理
    { date: dates[6], status: INSPECTION_TASK_STATUS.ABNORMAL }, // + 维修中
    { date: dates[7], status: INSPECTION_TASK_STATUS.ABNORMAL }, // + 维修完成
  ]
  scenarios.forEach((sc, i) => {
    if (!sc.date) return
    // dates[5..7] 与维修种子 eq-ro-demo-insp/pat-0..2 对齐
    const repairIdx = i >= 4 ? i - 4 : -1
    const inspRepair =
      repairIdx >= 0
        ? {
            disposition: 'repair',
            repairOrderId: `eq-ro-demo-insp-${repairIdx}`,
            repairOrderNo: `WX${dayjs(sc.date).format('YYYYMMDD')}${String(
              `eq-ro-demo-insp-${repairIdx}`,
            ).slice(-2)}`,
          }
        : sc.status === INSPECTION_TASK_STATUS.ABNORMAL
          ? { disposition: 'none' }
          : {}
    const patRepair =
      repairIdx >= 0
        ? {
            disposition: 'repair',
            repairOrderId: `eq-ro-demo-pat-${repairIdx}`,
            repairOrderNo: `WX${dayjs(sc.date).format('YYYYMMDD')}${String(
              `eq-ro-demo-pat-${repairIdx}`,
            ).slice(-2)}`,
          }
        : sc.status === INSPECTION_TASK_STATUS.ABNORMAL
          ? { disposition: 'none' }
          : {}
    const insp = buildCheckOrder({
      id: `eq-it-demo-insp-${i + 1}`,
      bizScope: '点检',
      planDate: sc.date,
      device: d0,
      standard: std,
      lineStatus: sc.status,
      affectProduction: !!sc.affectProduction,
      ...inspRepair,
    })
    const patrol = buildCheckOrder({
      id: `eq-it-demo-pat-${i + 1}`,
      bizScope: '巡检',
      planDate: sc.date,
      device: d1,
      standard: std,
      lineStatus: sc.status,
      executor: '王五',
      affectProduction: !!sc.affectProduction,
      ...patRepair,
    })
    if (insp) orders.push(insp)
    if (patrol) orders.push(patrol)
  })
  // 额外保证至少有今日点检可在列表看到
  if (!orders.length && d0) {
    const o = buildCheckOrder({
      id: 'eq-it-ord-1',
      bizScope: '点检',
      planDate: dayjs().format('YYYY-MM-DD'),
      device: d0,
      standard: std,
      lineStatus: INSPECTION_TASK_STATUS.PENDING,
    })
    if (o) orders.push(o)
  }

  // 多站巡检工单：挂「全厂四站日巡路线」，覆盖已完成/待执行/异常
  const multi = buildPatrolRouteOrder({
    id: 'eq-it-demo-pat-multi',
    planDate: dayjs().format('YYYY-MM-DD'),
    standard: std,
    executor: '王五',
    route: {
      id: 'eq-pr-3',
      code: 'XL-ALL-02',
      name: '全厂四站日巡路线',
      stops: [
        {
          device: d0,
          requireCheckItems: true,
          requireScan: true,
          status: INSPECTION_TASK_STATUS.DONE,
        },
        {
          device: d1,
          requireCheckItems: false,
          requireScan: true,
          status: INSPECTION_TASK_STATUS.DONE,
        },
        {
          device: d2,
          requireCheckItems: false,
          requireScan: true,
          status: INSPECTION_TASK_STATUS.PENDING,
        },
        {
          device: devices[3] || d0,
          requireCheckItems: true,
          requireScan: true,
          status: INSPECTION_TASK_STATUS.ABNORMAL,
          affectProduction: true,
          disposition: 'repair',
          repairOrderId: 'eq-ro-demo-pat-multi',
          repairOrderNo: `WX${dayjs().format('YYYYMMDD')}PM`,
        },
      ],
    },
  })
  if (multi) orders.unshift(multi)

  return orders
}

/**
 * 按路线多站点生成巡检工单（演示用）
 * route.stops[].device / status / requireCheckItems / disposition...
 */
function buildPatrolRouteOrder({ id, planDate, standard, executor = '王五', route }) {
  const stops = (route?.stops || []).filter((s) => s?.device?.id)
  if (!stops.length) return null
  const stopCount = stops.length
  const lines = stops.map((stop, index) => {
    const device = stop.device
    const status = stop.status || INSPECTION_TASK_STATUS.PENDING
    const executed = isCheckLineExecuted(status)
    const requireCheckItems = stop.requireCheckItems === true
    const disposition =
      stop.disposition ||
      (status === INSPECTION_TASK_STATUS.WATCH
        ? 'watch'
        : status === INSPECTION_TASK_STATUS.ABNORMAL
          ? stop.repairOrderId || stop.repairOrderNo
            ? 'repair'
            : 'none'
          : '')
    const sheetConclusion = executed
      ? resolveCheckSheetConclusion({
          hasAbnormal: status === INSPECTION_TASK_STATUS.ABNORMAL,
          hasWatch: status === INSPECTION_TASK_STATUS.WATCH,
          markAsWatch: disposition === 'watch',
          createRepair: disposition === 'repair',
          affectProduction: !!stop.affectProduction,
          severeAbnormal: !!stop.severeAbnormal,
        })
      : ''
    // 打卡站已执行：写入到站结果；填表站用方案明细结果
    let results = []
    if (executed && !requireCheckItems) {
      const conclusion =
        status === INSPECTION_TASK_STATUS.ABNORMAL
          ? CHECK_ITEM_CONCLUSION.ABNORMAL
          : status === INSPECTION_TASK_STATUS.WATCH
            ? CHECK_ITEM_CONCLUSION.WATCH
            : CHECK_ITEM_CONCLUSION.OK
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
          note: conclusion === CHECK_ITEM_CONCLUSION.OK ? '' : '演示：打卡站异常说明',
        },
      ]
    } else if (executed) {
      results = buildDemoCheckResults(standard, status)
    }
    return {
      id: `${id}-line-${index + 1}`,
      orderId: id,
      deviceId: device.id,
      deviceCode: device.code,
      deviceName: device.name,
      standardId: standard?.id || '',
      standardName: standard?.name || '巡检日方案',
      status,
      executor: executed ? executor : '',
      executedAt: executed ? `${planDate} 0${9 + index}:30:00` : '',
      results,
      sheetConclusion,
      disposition,
      markAsWatch: disposition === 'watch',
      affectProduction: !!stop.affectProduction,
      severeAbnormal: !!stop.severeAbnormal,
      repairOrderId: stop.repairOrderId || '',
      repairOrderNo: stop.repairOrderNo || '',
      remark: '',
      routeId: route.id,
      routeName: route.name,
      routeStopSeq: index + 1,
      routeStopCount: stopCount,
      requireScan: stop.requireScan !== false,
      requireCheckItems,
    }
  })
  const doneCount = lines.filter((l) => isCheckLineExecuted(l.status)).length
  const headerStatus =
    doneCount === 0
      ? EQUIPMENT_ORDER_STATUS.PENDING
      : doneCount >= lines.length
        ? EQUIPMENT_ORDER_STATUS.DONE
        : EQUIPMENT_ORDER_STATUS.PARTIAL
  return {
    id,
    orderNo: `XJ${dayjs(planDate).format('YYYYMMDD')}MLT`,
    taskNo: `XJ${dayjs(planDate).format('YYYYMMDD')}MLT`,
    bizScope: '巡检',
    planDate,
    assignType: SCHEDULE_ASSIGN_TYPE.PERSON,
    executor,
    groupId: '',
    groupName: '',
    status: headerStatus,
    lineCount: lines.length,
    doneCount,
    scheduleId: '',
    routeId: route.id,
    routeName: route.name,
    taskSource: CHECK_ORDER_SOURCE.OTHER,
    lines,
    remark: `演示：挂路线「${route.name}」的多站巡检`,
    createdAt: nowText(),
    creator: '系统管理员',
  }
}

/** 保养工单种子：与点检/巡检同一套日历演示日 */
export function createMaintainOrderSeed(devices = []) {
  const dates = listDemoWorkDates(dayjs(), 8)
  const d0 = demoDevice(devices, 0)
  const orders = []
  const scenarios = [
    { date: dates[1], status: MAINTAIN_ORDER_STATUS.PENDING },
    { date: dates[2], status: 'partial' },
    { date: dates[3], status: MAINTAIN_ORDER_STATUS.DONE },
    { date: dates[4], status: MAINTAIN_ORDER_STATUS.ABNORMAL },
    { date: dates[5], status: MAINTAIN_ORDER_STATUS.ABNORMAL },
    { date: dates[6], status: MAINTAIN_ORDER_STATUS.ABNORMAL },
    { date: dates[7], status: MAINTAIN_ORDER_STATUS.ABNORMAL },
  ]
  scenarios.forEach((sc, i) => {
    if (!sc.date) return
    const o = buildMaintainOrder({
      id: `eq-mo-demo-${i + 1}`,
      planDate: sc.date,
      device: d0,
      lineStatus: sc.status,
    })
    if (o) orders.push(o)
  })
  return orders
}

/** 维修种子：覆盖待处理/维修中/已完成，并关联日历异常演示设备 */
export function createRepairOrderSeed(devices = []) {
  const t = nowText()
  const dates = listDemoWorkDates(dayjs(), 8)
  const d0 = demoDevice(devices, 0)
  const d1 = demoDevice(devices, 1)
  const test = devices.find((d) => d.code === 'EQ-TEST-004') || devices[3]
  const repairs = [
    {
      id: 'eq-ro-1',
      orderNo: `WX${dayjs().format('YYYYMMDD')}001`,
      deviceId: test?.id,
      deviceCode: test?.code,
      deviceName: test?.name,
      source: '人工报修',
      faultDesc: '压力传感器读数漂移，无法完成水泵性能试验',
      status: REPAIR_STATUS.PENDING,
      reporter: '赵工',
      handler: '',
      result: '',
      spareParts: '',
      reportedAt: t,
      closedAt: '',
      remark: '',
      createdAt: t,
      updatedAt: t,
    },
  ]
  const mk = (id, device, source, status, planDate) => {
    if (!device || !planDate) return null
    return {
      id,
      orderNo: `WX${dayjs(planDate).format('YYYYMMDD')}${id.slice(-2)}`,
      deviceId: device.id,
      deviceCode: device.code,
      deviceName: device.name,
      source,
      faultDesc: `${source}演示：${device.code}`,
      status,
      reporter: '系统管理员',
      handler: status === REPAIR_STATUS.PENDING ? '' : '维修班',
      result: status === REPAIR_STATUS.CLOSED || status === REPAIR_STATUS.ACCEPT ? '已修复' : '',
      spareParts: '',
      spareUsages: [],
      reportedAt: `${planDate} 12:00:00`,
      finishedAt:
        status === REPAIR_STATUS.CLOSED || status === REPAIR_STATUS.ACCEPT
          ? `${planDate} 15:30:00`
          : status === REPAIR_STATUS.DOING
            ? ''
            : '',
      closedAt: status === REPAIR_STATUS.CLOSED ? `${planDate} 16:00:00` : '',
      remark: '日历状态演示',
      createdAt: t,
      updatedAt: t,
    }
  }
  // dates[5] 维修待处理；dates[6] 维修中；dates[7] 维修完成 — 点检/巡检/保养各一条
  ;[
    [dates[5], REPAIR_STATUS.PENDING],
    [dates[6], REPAIR_STATUS.DOING],
    [dates[7], REPAIR_STATUS.CLOSED],
  ].forEach(([date, status], i) => {
    const a = mk(`eq-ro-demo-insp-${i}`, d0, '点检异常', status, date)
    const b = mk(`eq-ro-demo-pat-${i}`, d1, '巡检异常', status, date)
    const c = mk(`eq-ro-demo-main-${i}`, d0, '保养异常', status, date)
    if (a) repairs.push(a)
    if (b) repairs.push(b)
    if (c) repairs.push(c)
  })
  // 多站巡检异常站对应维修单
  const multiDevice = devices[3] || d0
  const multiRepair = mk(
    'eq-ro-demo-pat-multi',
    multiDevice,
    '巡检异常',
    REPAIR_STATUS.PENDING,
    dayjs().format('YYYY-MM-DD'),
  )
  if (multiRepair) {
    multiRepair.orderNo = `WX${dayjs().format('YYYYMMDD')}PM`
    multiRepair.checkLineId = 'eq-it-demo-pat-multi-line-4'
    multiRepair.faultDesc = `巡检 XJ${dayjs().format('YYYYMMDD')}MLT / ${multiDevice?.code || ''} 异常项：演示多站`
    repairs.push(multiRepair)
  }
  return repairs.filter(Boolean)
}

export function normalizeDevice(row = {}) {
  // 懒取工作中心，避免与 store 顶层循环依赖
  // eslint-disable-next-line global-require
  const { getWorkCenterByName, getWorkCenterById } = require('@/store/workCenterStore')
  const migrated = migrateLegacyEquipmentCategory(row.category, row.asStockLocation)
  const category = migrated.category
  const asStockLocation = migrated.asStockLocation
  const vessel = isVesselCategory(category)
  const keepCapacity = vessel || asStockLocation
  const occupy = vessel ? row.occupyStatus || EQUIPMENT_OCCUPY_STATUS.CLEAN : ''
  const holdsBatch =
    occupy === EQUIPMENT_OCCUPY_STATUS.OCCUPIED || occupy === EQUIPMENT_OCCUPY_STATUS.WAIT_DISCHARGE
  // 离散 workshop 可能是名称或 id；流程统一存 workCenterId
  let workCenterId = String(row.workCenterId || '').trim()
  if (!workCenterId && row.workshop) {
    const raw = String(row.workshop).trim()
    workCenterId = getWorkCenterById(raw)?.id || getWorkCenterByName(raw)?.id || ''
  }
  return {
    id: row.id || `eq-d-${Date.now()}`,
    code: String(row.code || '').trim(),
    name: String(row.name || '').trim(),
    category,
    asStockLocation,
    model: row.model || '',
    workCenterId,
    /** @deprecated 兼容离散字段；展示请用 workCenterId */
    workshop: row.workshop || '',
    location: row.location || '',
    status: row.status || EQUIPMENT_STATUS.IN_USE,
    nominalCapacity: keepCapacity ? positiveOrNull(row.nominalCapacity) : null,
    workingCapacity: keepCapacity ? positiveOrNull(row.workingCapacity) : null,
    capacityUnit: keepCapacity ? String(row.capacityUnit || 'L').trim() : '',
    occupyStatus: occupy,
    occupiedBatchNo: vessel && holdsBatch ? String(row.occupiedBatchNo || '').trim() : '',
    inventoryLocationId: asStockLocation ? String(row.inventoryLocationId || '').trim() : '',
    stockKeeperName: asStockLocation ? String(row.stockKeeperName || '').trim() : '',
    handoffTank: Boolean(row.handoffTank) && asStockLocation,
    handoffItemId:
      Boolean(row.handoffTank) && asStockLocation ? String(row.handoffItemId || '').trim() : '',
    responsible: row.responsible || '',
    manufacturer: row.manufacturer || '',
    installDate: row.installDate || '',
    serialNo: String(row.serialNo || '').trim(),
    inspPlanId: row.inspPlanId || '',
    mainPlanId: row.mainPlanId || '',
    auxiliaryDeviceIds: Array.isArray(row.auxiliaryDeviceIds)
      ? [...new Set(row.auxiliaryDeviceIds.map((id) => String(id || '').trim()).filter(Boolean))]
      : [],
    remark: row.remark || '',
    archived: Boolean(row.archived),
    archivedAt: row.archivedAt || '',
    creator: row.creator || 'admin1',
    createdAt: row.createdAt || nowText(),
    updater: row.updater || row.creator || 'admin1',
    updatedAt: row.updatedAt || row.createdAt || nowText(),
    operationLogs: Array.isArray(row.operationLogs) ? row.operationLogs : [],
  }
}

export function normalizeCategory(row = {}) {
  const normalized = {
    id: row.id || `eq-cat-${Date.now()}`,
    code: String(row.code || '').trim(),
    name: String(row.name || '').trim(),
    parentId: row.parentId || null,
    level: Number(row.level) === 2 ? 2 : 1,
    remark: row.remark || '',
    creator: row.creator || 'admin1',
    createdAt: row.createdAt || nowText(),
    updater: row.updater || row.creator || 'admin1',
    updatedAt: row.updatedAt || row.createdAt || nowText(),
    operationLogs: Array.isArray(row.operationLogs) ? row.operationLogs : [],
  }
  normalized.isSystem =
    Boolean(row.isSystem) ||
    SYSTEM_EQUIPMENT_CATEGORY_IDS.includes(normalized.id) ||
    SYSTEM_EQUIPMENT_CATEGORY_NAMES.includes(normalized.name)
  return normalized
}

export function normalizeInspectionItem(row = {}) {
  return {
    id: row.id || `eq-ii-${Date.now()}`,
    code: String(row.code || '').trim(),
    name: String(row.name || '').trim(),
    part: row.part || '',
    method: row.method || '',
    checkType: row.checkType === '数值' ? '数值' : '勾选',
    standard: row.standard || '',
    unit: row.unit || '',
    min: row.min ?? '',
    max: row.max ?? '',
    creator: row.creator || 'admin1',
    createdAt: row.createdAt || nowText(),
    updatedAt: row.updatedAt || row.createdAt || nowText(),
  }
}

export function normalizeMaintainItem(row = {}) {
  return {
    id: row.id || `eq-mi-${Date.now()}`,
    code: String(row.code || '').trim(),
    name: String(row.name || '').trim(),
    maintainType: row.maintainType || '日常保养',
    content: row.content || '',
    hours: Number(row.hours) || 0,
    spare: row.spare || '无',
    creator: row.creator || 'admin1',
    createdAt: row.createdAt || nowText(),
    updatedAt: row.updatedAt || row.createdAt || nowText(),
  }
}

export function normalizeMaintainPlan(row = {}) {
  return {
    id: row.id || `eq-mp-${Date.now()}`,
    code: String(row.code || '').trim(),
    name: String(row.name || '').trim(),
    category: row.category || '',
    cycleDays: Number(row.cycleDays) > 0 ? Number(row.cycleDays) : 30,
    leadDays: Number(row.leadDays) >= 0 ? Number(row.leadDays) : 0,
    needStop: row.needStop !== false,
    role: row.role || '',
    itemIds: Array.isArray(row.itemIds) ? row.itemIds.filter(Boolean) : [],
    // 可选明细快照（与点检方案一致，便于打开编辑回显）
    items: Array.isArray(row.items) ? row.items.map((it) => ({ ...it })) : [],
    enabled: row.enabled !== false,
    remark: row.remark || '',
    creator: row.creator || 'admin1',
    createdAt: row.createdAt || nowText(),
    updatedAt: row.updatedAt || row.createdAt || nowText(),
  }
}

/** 点检/巡检工单头 + 明细规范化（兼容旧扁平任务） */
export function normalizeCheckOrder(row = {}) {
  const id = row.id || `eq-it-ord-${Date.now()}`
  let lines = Array.isArray(row.lines) ? row.lines.map((l) => ({ ...l })) : []
  // 旧扁平：设备字段在头上 → 升为单行
  if (!lines.length && (row.deviceId || row.deviceCode)) {
    lines = [
      {
        id: `${id}-line-1`,
        orderId: id,
        deviceId: row.deviceId,
        deviceCode: row.deviceCode,
        deviceName: row.deviceName,
        standardId: row.standardId,
        standardName: row.standardName,
        status:
          row.status === EQUIPMENT_ORDER_STATUS.PARTIAL
            ? INSPECTION_TASK_STATUS.PENDING
            : row.status,
        executor: row.executor || '',
        executedAt: row.executedAt || '',
        results: Array.isArray(row.results) ? row.results : [],
        remark: row.remark || '',
      },
    ]
  }
  lines = lines.map((l, i) => ({
    id: l.id || `${id}-line-${i + 1}`,
    orderId: id,
    deviceId: l.deviceId,
    deviceCode: l.deviceCode || '',
    deviceName: l.deviceName || '',
    standardId: l.standardId || '',
    standardName: l.standardName || '',
    status: l.status || INSPECTION_TASK_STATUS.PENDING,
    executor: l.executor || '',
    executedAt: l.executedAt || '',
    results: Array.isArray(l.results) ? l.results : [],
    remark: l.remark || '',
    affectProduction: !!l.affectProduction,
    severeAbnormal: !!l.severeAbnormal,
    markAsWatch: !!l.markAsWatch,
    sheetConclusion: l.sheetConclusion || '',
    disposition: l.disposition || '',
    repairOrderId: l.repairOrderId || '',
    repairOrderNo: l.repairOrderNo || '',
    routeId: l.routeId || row.routeId || '',
    routeName: l.routeName || row.routeName || '',
    routeStopSeq: Number(l.routeStopSeq) > 0 ? Number(l.routeStopSeq) : 0,
    routeStopCount: Number(l.routeStopCount) > 0 ? Number(l.routeStopCount) : 0,
    requireScan: l.requireScan !== false && !!(l.routeId || row.routeId),
    requireCheckItems:
      l.requireCheckItems === true ||
      l.requireCheckItems === 'true' ||
      (!(l.routeId || row.routeId) && l.requireCheckItems !== false),
  }))
  const doneCount = lines.filter((l) => isCheckLineExecuted(l.status)).length
  const orderNo = row.orderNo || row.taskNo || ''
  const taskSource = Object.values(CHECK_ORDER_SOURCE).includes(row.taskSource)
    ? row.taskSource
    : row.scheduleId
      ? CHECK_ORDER_SOURCE.SCHEDULE
      : CHECK_ORDER_SOURCE.OTHER
  return {
    id,
    orderNo,
    taskNo: orderNo,
    bizScope: row.bizScope === '巡检' ? '巡检' : '点检',
    planDate: row.planDate || '',
    assignType:
      row.assignType === SCHEDULE_ASSIGN_TYPE.GROUP
        ? SCHEDULE_ASSIGN_TYPE.GROUP
        : row.assignType === SCHEDULE_ASSIGN_TYPE.DEVICE_OWNER
          ? SCHEDULE_ASSIGN_TYPE.DEVICE_OWNER
          : SCHEDULE_ASSIGN_TYPE.PERSON,
    executor: row.executor || '',
    groupId: row.groupId || '',
    groupName: row.groupName || '',
    status: rollupOrderStatusFromLines(lines),
    lineCount: lines.length,
    doneCount,
    scheduleId: row.scheduleId || '',
    routeId: row.routeId || '',
    routeName: row.routeName || '',
    taskSource,
    lines,
    remark: row.remark || '',
    createdAt: row.createdAt || nowText(),
    creator: row.creator || 'admin1',
    operationLogs: Array.isArray(row.operationLogs) ? row.operationLogs : [],
  }
}

/** 保养工单头 + 明细规范化（兼容旧扁平工单） */
export function normalizeMaintainOrder(row = {}) {
  const id = row.id || `eq-mo-ord-${Date.now()}`
  let lines = Array.isArray(row.lines) ? row.lines.map((l) => ({ ...l })) : []
  if (!lines.length && (row.deviceId || row.deviceCode)) {
    lines = [
      {
        id: `${id}-line-1`,
        orderId: id,
        deviceId: row.deviceId,
        deviceCode: row.deviceCode,
        deviceName: row.deviceName,
        planId: row.planId || '',
        planName: row.planName || '',
        maintainType: row.maintainType || '日常保养',
        status:
          row.status === EQUIPMENT_ORDER_STATUS.PARTIAL
            ? MAINTAIN_ORDER_STATUS.PENDING
            : row.status,
        items: Array.isArray(row.items) ? row.items.map((it) => ({ ...it })) : [],
        executor: row.executor || '',
        executedAt: row.executedAt || '',
        remark: row.remark || '',
      },
    ]
  }
  lines = lines.map((l, i) => ({
    id: l.id || `${id}-line-${i + 1}`,
    orderId: id,
    deviceId: l.deviceId,
    deviceCode: l.deviceCode || '',
    deviceName: l.deviceName || '',
    planId: l.planId || '',
    planName: l.planName || '',
    maintainType: l.maintainType || '日常保养',
    status: l.status || MAINTAIN_ORDER_STATUS.PENDING,
    items: Array.isArray(l.items) ? l.items.map((it) => ({ ...it })) : [],
    executor: l.executor || '',
    executedAt: l.executedAt || '',
    remark: l.remark || '',
    disposition: l.disposition || '',
    repairOrderId: l.repairOrderId || '',
    repairOrderNo: l.repairOrderNo || '',
  }))
  const doneCount = lines.filter(
    (l) => l.status === MAINTAIN_ORDER_STATUS.DONE || l.status === MAINTAIN_ORDER_STATUS.ABNORMAL,
  ).length
  return {
    id,
    orderNo: row.orderNo || '',
    bizScope: '保养',
    planDate: row.planDate || '',
    assignType:
      row.assignType === SCHEDULE_ASSIGN_TYPE.GROUP
        ? SCHEDULE_ASSIGN_TYPE.GROUP
        : row.assignType === SCHEDULE_ASSIGN_TYPE.DEVICE_OWNER
          ? SCHEDULE_ASSIGN_TYPE.DEVICE_OWNER
          : SCHEDULE_ASSIGN_TYPE.PERSON,
    executor: row.executor || '',
    groupId: row.groupId || '',
    groupName: row.groupName || '',
    status: rollupOrderStatusFromLines(lines),
    lineCount: lines.length,
    doneCount,
    scheduleId: row.scheduleId || '',
    lines,
    remark: row.remark || '',
    createdAt: row.createdAt || nowText(),
    creator: row.creator || 'admin1',
    operationLogs: Array.isArray(row.operationLogs) ? row.operationLogs : [],
  }
}

export function normalizeSchedule(row = {}) {
  // deviceIds 空 = 不额外收窄设备；非空则与模板适用范围求交
  // 兼容旧字段 templateIds：忽略，改由模板自动匹配
  const deviceIds = Array.isArray(row.deviceIds)
    ? row.deviceIds.map((id) => String(id || '').trim()).filter(Boolean)
    : []
  const freqOk = Object.values(SCHEDULE_FREQ).includes(row.freq)
  const freq = freqOk ? row.freq : SCHEDULE_FREQ.DAILY
  const weekdays = (Array.isArray(row.weekdays) ? row.weekdays : [])
    .map((d) => Number(d))
    .filter((d) => d >= 1 && d <= 7)
  const uniqueWeekdays = [...new Set(weekdays)].sort((a, b) => a - b)
  const monthDays = normalizeScheduleMonthDays(row)
  return {
    id: row.id || `eq-sch-${Date.now()}`,
    code: String(row.code || '').trim(),
    name: String(row.name || '').trim(),
    kind:
      row.kind === SCHEDULE_KIND.MAINTAIN
        ? SCHEDULE_KIND.MAINTAIN
        : row.kind === SCHEDULE_KIND.PATROL
          ? SCHEDULE_KIND.PATROL
          : SCHEDULE_KIND.INSPECTION,
    freq,
    time: String(row.time || '08:00').trim() || '08:00',
    weekdays: uniqueWeekdays.length ? uniqueWeekdays : freq === SCHEDULE_FREQ.WEEKLY ? [1] : [],
    monthDays: monthDays.length ? monthDays : freq === SCHEDULE_FREQ.MONTHLY ? [1] : [],
    intervalDays: Math.max(1, Number(row.intervalDays) || 1),
    startDate: row.startDate || '',
    endDate: row.endDate || '',
    generateRules: normalizeScheduleGenerateRules(row),
    postponeStop: normalizeSchedulePostponeStop(row),
    calendarPolicy:
      normalizeScheduleGenerateRules(row).includes(SCHEDULE_GENERATE_RULE.SKIP_REST) &&
      normalizeScheduleGenerateRules(row).includes(SCHEDULE_GENERATE_RULE.SKIP_STOP) &&
      !normalizeSchedulePostponeStop(row)
        ? SCHEDULE_CALENDAR_POLICY.SKIP
        : SCHEDULE_CALENDAR_POLICY.POSTPONE,
    assignType:
      row.assignType === SCHEDULE_ASSIGN_TYPE.GROUP
        ? SCHEDULE_ASSIGN_TYPE.GROUP
        : row.assignType === SCHEDULE_ASSIGN_TYPE.DEVICE_OWNER
          ? SCHEDULE_ASSIGN_TYPE.DEVICE_OWNER
          : SCHEDULE_ASSIGN_TYPE.PERSON,
    assigneeName: String(row.assigneeName || '').trim(),
    groupId: String(row.groupId || '').trim(),
    groupName: String(row.groupName || '').trim(),
    deviceIds,
    includeAuxiliaryDeviceIds: Array.isArray(row.includeAuxiliaryDeviceIds)
      ? row.includeAuxiliaryDeviceIds.map((id) => String(id || '').trim()).filter(Boolean)
      : [],
    excludedAuxiliaries: (Array.isArray(row.excludedAuxiliaries) ? row.excludedAuxiliaries : [])
      .map((item) => ({
        parentId: String(item?.parentId || '').trim(),
        auxId: String(item?.auxId || '').trim(),
      }))
      .filter((item) => item.parentId && item.auxId),
    /** 巡检专用：绑定路线后按站点顺序生成明细 */
    routeId: String(row.routeId || '').trim(),
    routeName: String(row.routeName || '').trim(),
    /** 本条定时任务自己的站点；空则生成时回落路线本身的站点 */
    stops: (Array.isArray(row.stops) ? row.stops : [])
      .map((stop, index) => normalizePatrolRouteStop(stop, index))
      .filter((stop) => stop.deviceId)
      .map((stop, index) => ({ ...stop, seq: index + 1 })),
    enabled: row.enabled !== false,
    remark: row.remark || '',
    lastRunAt: row.lastRunAt || '',
    lastResult: row.lastResult || '',
    creator: row.creator || 'admin1',
    createdAt: row.createdAt || nowText(),
    updater: row.updater || row.creator || 'admin1',
    updatedAt: row.updatedAt || row.createdAt || nowText(),
    operationLogs: Array.isArray(row.operationLogs) ? row.operationLogs : [],
  }
}

/** 巡检路线站点 */
export function normalizePatrolRouteStop(row = {}, index = 0) {
  return {
    id: row.id || `eq-pr-stop-${index + 1}`,
    seq: Number(row.seq) > 0 ? Number(row.seq) : index + 1,
    deviceId: String(row.deviceId || '').trim(),
    deviceCode: String(row.deviceCode || '').trim(),
    deviceName: String(row.deviceName || '').trim(),
    /** 可选：指定方案；空则生成时按设备自动匹配启用巡检方案 */
    standardId: String(row.standardId || '').trim(),
    standardName: String(row.standardName || '').trim(),
    requireScan: row.requireScan !== false,
    /**
     * 必填检查项：true=到站须填完整点巡检表；false=打卡型，可直接标正常或登记异常
     * 未传时默认 false（轻量到站），显式 true 才强制填表
     */
    requireCheckItems: row.requireCheckItems === true || row.requireCheckItems === 'true',
    /** 勾选后，该站设备的辅助设备按顺序纳入本路线 */
    includeAuxiliaries: row.includeAuxiliaries === true || row.includeAuxiliaries === 'true',
    excludedAuxiliaryIds: [
      ...new Set(
        (Array.isArray(row.excludedAuxiliaryIds) ? row.excludedAuxiliaryIds : [])
          .map((id) => String(id || '').trim())
          .filter(Boolean),
      ),
    ],
    remark: String(row.remark || '').trim(),
  }
}

export function normalizePatrolRoute(row = {}) {
  const stops = (Array.isArray(row.stops) ? row.stops : [])
    .map((s, i) => normalizePatrolRouteStop(s, i))
    .filter((s) => s.deviceId)
    .map((s, i) => ({ ...s, seq: i + 1 }))
  return {
    id: row.id || `eq-pr-${Date.now()}`,
    code: String(row.code || '').trim(),
    name: String(row.name || '').trim(),
    workshop: String(row.workshop || '').trim(),
    enabled: row.enabled !== false,
    stops,
    stopCount: stops.length,
    remark: String(row.remark || '').trim(),
    creator: row.creator || 'admin1',
    createdAt: row.createdAt || nowText(),
    updater: row.updater || row.creator || 'admin1',
    updatedAt: row.updatedAt || row.createdAt || nowText(),
  }
}

/** 巡检路线种子：机加车间日巡 / 跨车间周巡 / 全厂四站日巡 */
export function createPatrolRouteSeed(devices = []) {
  const t = nowText()
  const byCode = new Map((devices || []).map((d) => [d.code, d]))
  const d1 = byCode.get('EQ-CNC-001') || devices[0]
  const d2 = byCode.get('EQ-WELD-002') || devices[1]
  const d3 = byCode.get('EQ-CRANE-003') || devices[2]
  const d4 = byCode.get('EQ-TEST-004') || devices[3]
  const mkStop = (device, seq, extra = {}) =>
    normalizePatrolRouteStop(
      {
        deviceId: device?.id,
        deviceCode: device?.code,
        deviceName: device?.name,
        requireScan: true,
        ...extra,
      },
      seq - 1,
    )
  return [
    normalizePatrolRoute({
      id: 'eq-pr-1',
      code: 'XL-JJ-01',
      name: '机加车间日巡路线',
      workshop: '反应车间',
      enabled: true,
      // 站1 必填检查项；站2 打卡即可
      stops: [
        mkStop(d1, 1, { requireCheckItems: true }),
        mkStop(d2, 2, { requireCheckItems: false }),
      ].filter((s) => s.deviceId),
      remark: '每日班前巡检：关键站填表，其余到站确认',
      creator: '系统管理员',
      createdAt: t,
      updatedAt: t,
    }),
    normalizePatrolRoute({
      id: 'eq-pr-2',
      code: 'XL-ALL-01',
      name: '跨车间周巡路线',
      workshop: '',
      enabled: true,
      stops: [
        mkStop(d1, 1, { requireCheckItems: false }),
        mkStop(d2, 2, { requireCheckItems: false }),
        mkStop(d3, 3, { requireCheckItems: true }),
      ].filter((s) => s.deviceId),
      remark: '每周例行：多数站打卡，行车站须填检查项',
      creator: '系统管理员',
      createdAt: t,
      updatedAt: t,
    }),
    // 多设备路线（4 站）：用于详情「路线执行」Tab 演示
    normalizePatrolRoute({
      id: 'eq-pr-3',
      code: 'XL-ALL-02',
      name: '全厂四站日巡路线',
      workshop: '',
      enabled: true,
      stops: [
        mkStop(d1, 1, { requireCheckItems: true }),
        mkStop(d2, 2, { requireCheckItems: false }),
        mkStop(d3, 3, { requireCheckItems: false }),
        mkStop(d4, 4, { requireCheckItems: true }),
      ].filter((s) => s.deviceId),
      remark: '演示多站巡检：站1/站4填表，站2/站3打卡',
      creator: '系统管理员',
      createdAt: t,
      updatedAt: t,
    }),
  ]
}

export function normalizeInspectionStandard(row = {}) {
  // 明细可来自设备指标库快照：保留 type/code/判定字段，兼容旧 checkType
  const items = Array.isArray(row.items)
    ? row.items.map((it, i) => ({
        ...it,
        id: it.id || `item-${i + 1}`,
        code: it.code || '',
        name: String(it.name || '').trim(),
        type: it.type || '',
        checkType: it.checkType === '数值' || it.type === 'number' ? '数值' : '勾选',
        standard: it.standard || it.standardText || '',
        standardText: it.standardText || it.standard || '',
        required: it.required !== false,
        libraryFieldId: it.libraryFieldId || it.id || '',
      }))
    : []
  return {
    id: row.id || `eq-is-${Date.now()}`,
    code: String(row.code || '').trim(),
    name: String(row.name || '').trim(),
    category: row.category || '',
    cycle: row.cycle || '每日',
    enabled: row.enabled !== false,
    itemIds: Array.isArray(row.itemIds) ? row.itemIds.filter(Boolean) : items.map((i) => i.id),
    items,
    remark: row.remark || '',
    creator: row.creator || 'admin1',
    createdAt: row.createdAt || nowText(),
    updater: row.updater || row.creator || 'admin1',
    updatedAt: row.updatedAt || row.createdAt || nowText(),
  }
}
