/**
 * 产线看板：一列一个工段。执行中且已挂产线的指令，按当前步骤的设备落到工段上。
 */
import dayjs from 'dayjs'
import { QC_TASK_RESULT } from '@/constants/qcTaskResult'
import { EQUIPMENT_OCCUPY_STATUS } from '@/mock/equipmentSeed'
import { PROCESS_GATE_HARD, normalizeProcessGate } from '@/mock/processConfigSeed'
import { deviceLabelById, getDeviceById } from '@/store/equipmentStore'
import { getStepQcRecords } from '@/store/batchInstructionStore'
import { PRODUCTION_LINE_PATH_BRANCH } from '@/store/productionLineStore'
import { isStepEnabledOnOrder, sortedSnapshotSteps } from '@/utils/batchStageEnable'

function confirmedSet(order) {
  return new Set(
    (order?.confirmedSteps || []).map((step) =>
      Number(typeof step === 'object' ? step.stepNo : step),
    ),
  )
}

export function enabledRouteSteps(order) {
  return sortedSnapshotSteps(order?.routeSnapshot || []).filter((step) =>
    isStepEnabledOnOrder(step),
  )
}

/** 当前还没确认的启用步骤。全部确认则返回 null。 */
export function currentOpenStep(order) {
  const confirmed = confirmedSet(order)
  return enabledRouteSteps(order).find((step) => !confirmed.has(Number(step.stepNo))) || null
}

function placedEquipmentId(step) {
  const selected = String(step?.equipmentId || '').trim()
  if (selected) return selected
  const first = Array.isArray(step?.equipmentIds) ? step.equipmentIds[0] : ''
  return String(first || '').trim()
}

function nextEnabledStep(order, step) {
  const steps = enabledRouteSteps(order)
  const index = steps.findIndex((row) => Number(row.stepNo) === Number(step?.stepNo))
  if (index < 0) return null
  return steps[index + 1] || null
}

function fallbackEnteredAt(order, step) {
  const steps = enabledRouteSteps(order)
  const index = steps.findIndex((row) => Number(row.stepNo) === Number(step?.stepNo))
  if (index > 0) {
    const prev = steps[index - 1]
    const logs = (order.stepConfirmLogs || []).filter(
      (row) => Number(row.stepNo) === Number(prev.stepNo) && !row.superseded,
    )
    const at = logs.length ? logs[logs.length - 1].at : ''
    if (at) return at
  }
  const release = (order.operationLogs || []).find(
    (row) => row.action === '指定下发' || row.action === '下发',
  )
  return release?.operatedAt || order?.updatedAt || order?.createdAt || ''
}

export function formatElapsed(at, now = new Date()) {
  const start = dayjs(at)
  if (!at || !start.isValid()) return ''
  const minutes = Math.max(0, dayjs(now).diff(start, 'minute'))
  if (minutes < 1) return '刚进入'
  if (minutes < 60) return `${minutes}分钟`
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  if (hours < 24) return rest ? `${hours}小时${rest}分钟` : `${hours}小时`
  const days = Math.floor(hours / 24)
  const remainHours = hours % 24
  return remainHours ? `${days}天${remainHours}小时` : `${days}天`
}

function stepTiming(order, step, now) {
  if (step?.enteredAt) {
    return { text: formatElapsed(step.enteredAt, now) || '—', approximate: false }
  }
  const at = fallbackEnteredAt(order, step)
  const text = formatElapsed(at, now)
  if (!text) return { text: '—', approximate: false }
  return { text: `约 ${text}`, approximate: true }
}

function hardGateTag(order, step) {
  if (normalizeProcessGate(step?.gateMode) !== PROCESS_GATE_HARD) return ''
  const records = getStepQcRecords(order, step.stepNo)
  const passed = records.some(
    (row) => row.qcStatus === '已完成' && row.qcResult === QC_TASK_RESULT.PASS,
  )
  return passed ? '' : '化验门禁'
}

function stationEquipmentIds(station) {
  return [
    ...new Set((station?.equipmentIds || []).map((id) => String(id || '').trim()).filter(Boolean)),
  ]
}

function stationOwns(station, equipmentId) {
  if (!equipmentId) return false
  return stationEquipmentIds(station).includes(equipmentId)
}

function sortedStations(line) {
  return [...(line?.stations || [])].sort((a, b) => Number(a.seq) - Number(b.seq))
}

function occupantView(order, step, now) {
  const equipmentId = placedEquipmentId(step)
  const timing = stepTiming(order, step, now)
  return {
    orderId: order.id,
    batchNo: order.batchNo || '—',
    stepName: step.name || step.processName || `第${step.stepNo}步`,
    equipmentId,
    equipmentName: step.equipmentName || deviceLabelById(equipmentId) || '—',
    elapsedText: timing.text,
    approximate: timing.approximate,
    gateTag: hardGateTag(order, step),
  }
}

function joinOccupantText(occupants) {
  if (!occupants.length) return ''
  const first = occupants[0]
  const extra = occupants.length > 1 ? ` 等${occupants.length}张` : ''
  return `${first.batchNo} · ${first.stepName}${extra}`
}

function prevStatus(station, occupants) {
  if (!station) return { text: '—', tag: '' }
  if (occupants.length) return { text: joinOccupantText(occupants), tag: '执行中' }
  const waiting = stationEquipmentIds(station)
    .map((id) => getDeviceById(id))
    .find((device) => device?.occupyStatus === EQUIPMENT_OCCUPY_STATUS.WAIT_DISCHARGE)
  if (waiting) return { text: deviceLabelById(waiting.id) || waiting.name || '设备', tag: '待出料' }
  return { text: '空闲', tag: '空闲' }
}

function nextStatus(station, occupants, currentOccupantOrders) {
  if (!station) return { text: '—', tag: '' }
  if (occupants.length) {
    const first = occupants[0]
    const extra = occupants.length > 1 ? ` 等${occupants.length}张` : ''
    return { text: `${first.batchNo}${extra}`, tag: '占用' }
  }
  const waitingFeed = currentOccupantOrders.some((row) => {
    const next = nextEnabledStep(row.order, row.step)
    return stationOwns(station, placedEquipmentId(next))
  })
  if (waitingFeed) return { text: '等待来料', tag: '等待来料' }
  return { text: '空闲', tag: '空闲' }
}

function columnOf(station, occupantRows, prevStation, nextStation, prevRows, nextRows) {
  const occupants = occupantRows.map((row) => row.view)
  const used = new Set(occupants.map((row) => row.equipmentId).filter(Boolean))
  const idleEquipment = stationEquipmentIds(station)
    .filter((id) => !used.has(id))
    .map((id) => deviceLabelById(id) || id)
  return {
    id: station.id,
    name: station.name || `工段${station.seq}`,
    branchName: station.branchName || '',
    pathKind: station.pathKind,
    equipmentText: stationEquipmentIds(station)
      .map((id) => deviceLabelById(id))
      .filter(Boolean)
      .join('、'),
    occupants,
    idleEquipment,
    prev: prevStatus(
      prevStation,
      prevRows.map((row) => row.view),
    ),
    next: nextStatus(
      nextStation,
      nextRows.map((row) => row.view),
      occupantRows,
    ),
  }
}

/**
 * @param {object} line 产线
 * @param {object[]} orders 全部批次指令
 * @param {Date|string|number} now
 */
export function buildLineBoard(line, orders, now = new Date()) {
  const empty = {
    lineId: line?.id || '',
    lineName: line?.name || '',
    main: [],
    branches: [],
    unplaced: [],
    unboundCount: 0,
    pendingComplete: [],
  }
  if (!line) return empty

  const stations = sortedStations(line)
  const main = stations.filter((station) => station.pathKind !== PRODUCTION_LINE_PATH_BRANCH)
  const branches = stations.filter((station) => station.pathKind === PRODUCTION_LINE_PATH_BRANCH)
  const running = (orders || []).filter((order) => order.status === 'running')
  const unboundCount = running.filter(
    (order) => !String(order.productionLineId || '').trim(),
  ).length
  const onLine = running.filter((order) => String(order.productionLineId || '') === String(line.id))

  const placed = []
  const unplaced = []
  const pendingComplete = []
  onLine.forEach((order) => {
    const step = currentOpenStep(order)
    if (!step) {
      pendingComplete.push({ orderId: order.id, batchNo: order.batchNo || '—' })
      return
    }
    const equipmentId = placedEquipmentId(step)
    const station = stations.find((item) => stationOwns(item, equipmentId))
    if (!station) {
      unplaced.push({
        orderId: order.id,
        batchNo: order.batchNo || '—',
        stepName: step.name || step.processName || `第${step.stepNo}步`,
      })
      return
    }
    placed.push({
      stationId: station.id,
      order,
      step,
      view: occupantView(order, step, now),
    })
  })

  const rowsOf = (station) => placed.filter((row) => row.stationId === station?.id)

  const mainColumns = main.map((station, index) =>
    columnOf(
      station,
      rowsOf(station),
      main[index - 1] || null,
      main[index + 1] || null,
      rowsOf(main[index - 1]),
      rowsOf(main[index + 1]),
    ),
  )

  const branchColumns = branches.map((station) => {
    const prev = main.find((item) => Number(item.seq) === Number(station.forkAfterSeq)) || null
    const next = main.find((item) => Number(item.seq) === Number(station.joinBeforeSeq)) || null
    return columnOf(station, rowsOf(station), prev, next, rowsOf(prev), rowsOf(next))
  })

  return {
    lineId: line.id,
    lineName: line.name || '',
    main: mainColumns,
    branches: branchColumns,
    unplaced,
    unboundCount,
    pendingComplete,
  }
}
