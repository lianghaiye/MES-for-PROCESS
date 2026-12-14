import { reactive, watch } from 'vue'
import { persistJson } from '@/utils/safeStorage'
import { getFormula } from '@/store/processFormulaStore'
import { getDeviceById, listDevices } from '@/store/equipmentStore'
import { calcTheoreticalFeed, round3 } from '@/utils/processBatchMath'

const STORAGE_KEY = 'i_doms_handoff_tanks_v1'

const handoffTankState = reactive({
  openings: {},
})

function load() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    const parsed = raw ? JSON.parse(raw) : {}
    handoffTankState.openings =
      parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {}
  } catch {
    handoffTankState.openings = {}
  }
}

load()

watch(handoffTankState, () => persistJson(STORAGE_KEY, handoffTankState.openings), { deep: true })

/** 设备台账里勾了中间罐、并且罐内物料就是这种料。 */
export function isSharedTankFeed(itemId) {
  if (!itemId) return false
  return listDevices().some((device) => device.handoffTank && device.handoffItemId === itemId)
}

export function getTankOpening(itemId) {
  return Number(handoffTankState.openings[itemId]) || 0
}

export function setTankOpening(itemId, qty) {
  if (!itemId) return
  const next = round3(Math.max(0, Number(qty) || 0))
  handoffTankState.openings[itemId] = next
}

function entryHold(stage, formula) {
  const key = (formula?.lines || []).find((line) => line.isKeyMaterial && !line.isAuxiliary)
  if (!key) return null
  const holdQty = Number(calcTheoreticalFeed(key, Number(formula.baseBatchQty) || 0).qty) || 0
  return {
    itemId: key.itemId,
    holdQty,
    stageId: stage.id || stage.stageId || '',
  }
}

/** 这条路线配了领用罐才在计划上出现。一条路线只有一只。 */
export function tanksForRoute(route) {
  if (!route) return []
  const deviceId = String(route.receiveTankId || '').trim()
  if (!deviceId) return []
  const device = getDeviceById(deviceId)
  if (!device) return []
  const entry = (route.stages || [])[0]
  const formula = entry?.formula || getFormula(entry?.formulaId)
  const hold = entry ? entryHold(entry, formula) : null
  return [
    {
      deviceId,
      itemId: device.handoffItemId || hold?.itemId || '',
      holdQty: hold?.holdQty || 0,
      name: device.name || device.code || '中间罐',
    },
  ]
}

/** 已保存的分段上如果没有等罐标记，仍按配方关键料判断。 */
export function resolveStageTankHold(stage, links = []) {
  if (!stage) return null
  const incoming = (links || []).some(
    (link) => link.toStageId === (stage.stageId || stage.id) && link.drive !== false,
  )
  if (incoming) return null
  if (!String(stage.receiveTankId || '').trim()) return null
  if (stage.tankHold && stage.handoffItemId) {
    return { itemId: stage.handoffItemId, holdQty: Number(stage.handoffQty) || 0 }
  }
  const formula = getFormula(stage.formulaId)
  return entryHold(stage, formula)
}

export function tankBalance(itemId, orders, holdQty) {
  const posted = (orders || []).reduce((sum, order) => {
    if (!order || order.status === 'cancelled') return sum
    const qty = (order.outputs || [])
      .filter((row) => row.itemId === itemId)
      .reduce((inner, row) => inner + (Number(row.qty) || 0), 0)
    return sum + qty
  }, 0)
  const released = (orders || []).filter(
    (order) =>
      order &&
      order.tankHold &&
      !order.feedHold &&
      order.holdItemId === itemId &&
      order.status !== 'cancelled',
  ).length
  const opening = getTankOpening(itemId)
  const have = opening + posted
  const hold = Number(holdQty) || 0
  const ready = hold > 0 ? Math.floor(have / hold + 1e-9) - released : 0
  return {
    opening,
    posted: round3(posted),
    released,
    balance: round3(Math.max(0, have - released * hold)),
    readyCharges: Math.max(0, ready),
  }
}
