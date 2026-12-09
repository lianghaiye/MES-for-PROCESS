/**
 * 单张批次指令过程指标（与投料计划 KPI 同口径，范围缩到本指令）。
 * - 投入产出比 = 主产出实收 ÷ 主原料实投
 * - 主元素收率 = Σ(主产出×含量) ÷ Σ(主原料实投×含量)；缺含量的行不计入，全缺则 —
 */

import { getFormula } from '@/store/processFormulaStore'
import { getMaterialBatch } from '@/store/materialBatchStore'
import { basisDivisor, round3 } from '@/utils/processBatchMath'

function round4(n) {
  return Math.round((Number(n) || 0) * 10000) / 10000
}

/** 与 feedPlanStore.mainRawMaterialIds 一致：关键原料，否则首条非辅料。 */
export function mainRawMaterialIdsOfFormula(formula) {
  const lines = formula?.lines || []
  const keys = lines.filter((line) => line.isKeyMaterial && !line.isAuxiliary)
  if (keys.length) return keys.map((line) => line.itemId)
  const first = lines.find((line) => !line.isAuxiliary)
  return first ? [first.itemId] : []
}

export function orderMainFeedQty(order) {
  if (!order) return 0
  const formula = getFormula(order.formulaId)
  const mainIds = new Set(mainRawMaterialIdsOfFormula(formula))
  if (!mainIds.size) {
    return round3((order.feeds || []).reduce((sum, row) => sum + (Number(row.qty) || 0), 0))
  }
  let sum = 0
  for (const feed of order.feeds || []) {
    if (!mainIds.has(feed.itemId)) continue
    sum += Number(feed.qty) || 0
  }
  return round3(sum)
}

/** 投入产出比：主产出实收 / 主原料实投。 */
export function orderFeedOutputRatio(order) {
  if (!order) return null
  const input = orderMainFeedQty(order)
  const output = Number(order.actualOutput)
  if (!(input > 0) || !Number.isFinite(output) || !(output > 0)) return null
  return round4(output / input)
}

export function orderMetalInput(order) {
  if (!order) return null
  const formula = getFormula(order.formulaId)
  const mainIds = new Set(mainRawMaterialIdsOfFormula(formula))
  if (!mainIds.size) return null
  let sum = 0
  let any = false
  for (const feed of order.feeds || []) {
    if (!mainIds.has(feed.itemId)) continue
    const frac = basisDivisor(feed.contentUsed)
    if (frac == null) continue
    any = true
    sum += (Number(feed.qty) || 0) * frac
  }
  return any ? round3(sum) : null
}

export function orderMetalOutput(order) {
  if (!order) return null
  let sum = 0
  let any = false
  for (const row of order.outputs || []) {
    if (row.role && row.role !== 'main') continue
    const batch = row.batchId ? getMaterialBatch(row.batchId) : null
    const frac = basisDivisor(batch?.content ?? row.contentUsed ?? row.content)
    if (frac == null) continue
    any = true
    sum += (Number(row.qty) || 0) * frac
  }
  return any ? round3(sum) : null
}

/** 主元素收率 = 金属产出 / 金属投入。 */
export function orderMetalRecoveryRate(order) {
  const input = orderMetalInput(order)
  const output = orderMetalOutput(order)
  if (!(input > 0) || output == null || !(output >= 0)) return null
  return round4(output / input)
}
