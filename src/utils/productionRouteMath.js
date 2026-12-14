import { calcTheoreticalFeed, round3, theoreticalOutput } from '@/utils/processBatchMath'

function chargeProfile(formula) {
  const base = Number(formula?.baseBatchQty) || 0
  const mainLine = (formula?.outputs || []).find((row) => row.role === 'main')
  const mainQty =
    Number(mainLine?.expectedQty) || theoreticalOutput(base, formula?.theoreticalYield)
  const outputs = (formula?.outputs || []).map((row) => ({
    itemId: row.itemId,
    role: row.role,
    qty: Number(row.expectedQty) || 0,
  }))
  const feeds = (formula?.lines || []).map((line) => ({
    itemId: line.itemId,
    qty: Number(calcTheoreticalFeed(line, base).qty) || 0,
  }))
  return {
    base,
    mainItemId: formula?.itemId || mainLine?.itemId || '',
    mainQty,
    outputs,
    feeds,
  }
}

function outputPerCharge(profile, itemId) {
  const line = profile.outputs.find((row) => row.itemId === itemId)
  if (line && line.qty > 0) return line.qty
  if (itemId && itemId === profile.mainItemId) return profile.mainQty
  return 0
}

function feedPerCharge(profile, itemId) {
  return profile.feeds.find((row) => row.itemId === itemId)?.qty || 0
}

/** 按锚点正推或反推整条生产路线。返回每段目标、可开批数、不满一批的量。 */
export function explodeProductionRoute(route, anchorStageId, mode, qty) {
  const stages = route?.stages || []
  const links = route?.links || []
  const profiles = {}
  stages.forEach((stage) => {
    profiles[stage.id] = chargeProfile(stage.formula)
  })
  const anchor = stages.find((stage) => stage.id === anchorStageId)
  const scale = {}
  if (anchor && profiles[anchor.id]) {
    const profile = profiles[anchor.id]
    const amount = Number(qty) || 0
    if (mode === 'backward') {
      scale[anchor.id] = profile.mainQty > 0 ? amount / profile.mainQty : 0
    } else {
      scale[anchor.id] = profile.base > 0 ? amount / profile.base : 0
    }
  }
  const drivingLinks = links.filter((link) => link.drive !== false)
  for (let guard = 0; guard < stages.length + 2; guard += 1) {
    let changed = false
    drivingLinks.forEach((link) => {
      const up = profiles[link.fromStageId]
      const down = profiles[link.toStageId]
      if (!up || !down) return
      const outPer = outputPerCharge(up, link.itemId)
      const feedPer = feedPerCharge(down, link.itemId)
      if (scale[link.fromStageId] != null && scale[link.toStageId] == null && feedPer > 0) {
        scale[link.toStageId] = (scale[link.fromStageId] * outPer) / feedPer
        changed = true
      } else if (scale[link.toStageId] != null && scale[link.fromStageId] == null && outPer > 0) {
        scale[link.fromStageId] = (scale[link.toStageId] * feedPer) / outPer
        changed = true
      }
    })
    if (!changed) break
  }
  return stages.map((stage) => {
    const profile = profiles[stage.id]
    const value = scale[stage.id]
    const full = value == null ? 0 : Math.floor(value + 1e-9)
    const incoming = drivingLinks.find((link) => link.toStageId === stage.id)
    const stageUnit = incoming ? feedPerCharge(profile, incoming.itemId) : profile.base
    const remainder = value == null ? 0 : round3(Math.max(0, value - full) * (stageUnit || 0))
    const keyLine = (stage.formula?.lines || []).find(
      (line) => line.isKeyMaterial && !line.isAuxiliary,
    )
    const routeReceiveTankId = String(route?.receiveTankId || '').trim()
    const entryStageId = stages[0]?.id || ''
    const receiveTankId =
      routeReceiveTankId && stage.id === entryStageId && !incoming ? routeReceiveTankId : ''
    const tankItemId = receiveTankId && keyLine ? keyLine.itemId : ''
    const tankQty = tankItemId ? feedPerCharge(profile, tankItemId) : 0
    return {
      stageId: stage.id,
      formulaId: stage.formulaId,
      formulaName: stage.formula?.name || stage.formulaName || '',
      formulaNo: stage.formula?.formulaNo || '',
      itemId: profile.mainItemId,
      baseBatchQty: profile.base,
      scale: value == null ? null : round3(value),
      targetFeed: value == null ? null : round3(value * profile.base),
      targetOutput: value == null ? null : round3(value * profile.mainQty),
      charges: full,
      openingQty: 0,
      remainderQty: remainder,
      receiveTankId,
      handoffItemId: incoming?.itemId || tankItemId || '',
      handoffQty: round3(incoming ? stageUnit || 0 : tankItemId ? tankQty : stageUnit || 0),
      feedHold: Boolean(incoming) || Boolean(tankItemId),
      tankHold: Boolean(tankItemId),
    }
  })
}

export function topoRouteStages(stages, links) {
  const driving = (links || []).filter((link) => link.drive !== false)
  const ids = stages.map((stage) => stage.stageId || stage.id)
  const indeg = Object.fromEntries(ids.map((id) => [id, 0]))
  driving.forEach((link) => {
    if (indeg[link.toStageId] != null) indeg[link.toStageId] += 1
  })
  const queue = ids.filter((id) => indeg[id] === 0)
  const ordered = []
  while (queue.length) {
    const id = queue.shift()
    ordered.push(stages.find((stage) => (stage.stageId || stage.id) === id))
    driving
      .filter((link) => link.fromStageId === id)
      .forEach((link) => {
        indeg[link.toStageId] -= 1
        if (indeg[link.toStageId] === 0) queue.push(link.toStageId)
      })
  }
  return ordered.filter(Boolean).length === stages.length ? ordered.filter(Boolean) : stages
}

/**
 * 按期间顺序结转留罐。每一段的期末留罐是下一期的期初。
 * 本期可开批数 = floor((期初 + 本期新进料) / 一批用量)。只计满批产出，不满一批留到下期。
 * periods 里每项是 explodeProductionRoute 的结果，按时间从早到晚。
 */
export function carryRoutePeriods(route, periods, openingByStage = {}, openingOverrides = {}) {
  const stages = route?.stages || []
  const links = (route?.links || []).filter((link) => link.drive !== false)
  const profiles = {}
  stages.forEach((stage) => {
    profiles[stage.id] = chargeProfile(stage.formula)
  })
  const ordered = topoRouteStages(stages, route?.links || [])
  const carried = {}
  ordered.forEach((stage) => {
    carried[stage.id] = Number(openingByStage[stage.id] || openingByStage[stage.stageId]) || 0
  })
  return (periods || []).map((rows) => {
    const byId = {}
    ;(rows || []).forEach((row) => {
      byId[row.stageId] = { ...row }
    })
    ordered.forEach((stage) => {
      const row = byId[stage.id]
      if (!row) return
      const profile = profiles[stage.id]
      const incoming = links.find((link) => link.toStageId === stage.id)
      const opening =
        openingOverrides[stage.id] != null
          ? Number(openingOverrides[stage.id]) || 0
          : carried[stage.id] || 0
      let incomingQty = 0
      let unit = Number(row.baseBatchQty) || profile?.base || 0
      if (!incoming) {
        incomingQty = Number(row.targetFeed) || 0
      } else {
        const upstream = byId[incoming.fromStageId]
        const outPer = outputPerCharge(profiles[incoming.fromStageId], incoming.itemId)
        incomingQty = (Number(upstream?.charges) || 0) * outPer
        unit = Number(row.handoffQty) || feedPerCharge(profile, incoming.itemId) || unit
      }
      const available = opening + incomingQty
      const charges = unit > 0 ? Math.floor(available / unit + 1e-9) : 0
      const remainder = unit > 0 ? round3(Math.max(0, available - charges * unit)) : 0
      row.openingQty = round3(opening)
      row.incomingQty = round3(incomingQty)
      row.charges = charges
      row.remainderQty = remainder
      carried[stage.id] = remainder
    })
    return (rows || []).map((row) => byId[row.stageId] || row)
  })
}
