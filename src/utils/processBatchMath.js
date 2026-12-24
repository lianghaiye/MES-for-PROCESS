/** 流程型批次：取整、投料、得率。纯函数，不依赖页面。 */

import { contentBasisLabel } from '@/utils/qcBatchWriteback'
import { BASIS_CALC_MODES, getBasisCalcMode } from '@/store/businessRuleStore'

export function round3(n) {
  return Math.round((Number(n) || 0) * 1000) / 1000
}

/**
 * 计划剩余目标拆成指令。整批等于基准批量。
 * ceil 关闭时余数单独一张；开启时最后一张按基准批量向上取整。
 * 没有基准批量时，剩余量合成一张。
 */
export function splitPlanFeedQty(remaining, baseBatchQty, { ceil = false } = {}) {
  const left = round3(remaining)
  if (!(left > 0)) return []
  const base = round3(baseBatchQty)
  if (!(base > 0)) return [{ qty: left, remainder: false }]
  const rows = []
  let used = 0
  while (used + base <= left + 1e-9) {
    rows.push({ qty: base, remainder: false })
    used = round3(used + base)
  }
  const rest = round3(left - used)
  if (rest > 0) rows.push({ qty: ceil ? base : rest, remainder: !ceil })
  return rows
}

/** 批次数 = ceil(需求 / 基准批量)。每一批都是完整基准批量。 */
export function planBatchCount(demandQty, baseBatchQty) {
  const demand = Number(demandQty)
  const base = Number(baseBatchQty)
  if (!(demand > 0) || !(base > 0)) return 0
  return Math.ceil(demand / base - 1e-9)
}

/**
 * 一行理论投料。投料量与配比二选一，再乘 (1+损耗)。
 * 开了按含量折算时，这个数就是假定含量下的毛重，不再除以含量。
 * 假定含量仍必填，现场指导量再用它反算。
 */
export function calcTheoreticalFeed(line, baseBatchQty) {
  const loss = Number(line?.lossRate) || 0
  const feedQty = line?.feedQty
  const ratio = line?.ratio
  const hasQty = feedQty !== '' && feedQty != null && Number(feedQty) > 0
  const hasRatio = ratio !== '' && ratio != null && Number(ratio) > 0
  if (hasQty === hasRatio) {
    return { ok: false, message: hasQty ? '投料量和配比只能填一个' : '请填写投料量或配比' }
  }
  const qty = hasQty
    ? Number(feedQty) * (1 + loss)
    : Number(baseBatchQty) * Number(ratio) * (1 + loss)
  if (line.convertByContent) {
    const divisor = basisDivisor(line.content)
    if (!(divisor > 0)) {
      const name = contentBasisLabel()
      const message =
        getBasisCalcMode() === BASIS_CALC_MODES.MOISTURE
          ? `${name}须小于 100%`
          : `按${name}折算时${name}必须大于 0`
      return { ok: false, message }
    }
  }
  if (!(qty > 0)) return { ok: false, message: '理论投料必须大于 0' }
  return { ok: true, qty: round3(qty) }
}

function positiveRatio(line) {
  const ratio = line?.ratio
  if (ratio === '' || ratio == null) return null
  const n = Number(ratio)
  return n > 0 ? n : null
}

/** 配比行合计（0～1）。投料量行不计入。 */
export function sumFeedRatios(lines) {
  const sum = (lines || []).reduce((total, line) => total + (positiveRatio(line) || 0), 0)
  return Math.round(sum * 10000) / 10000
}

/** 每一行都按配比、没有投料量时，合计必须是 1。 */
export function isRatioOnlyFormula(lines) {
  const rows = lines || []
  if (!rows.length) return false
  return rows.every((line) => positiveRatio(line) != null && !(Number(line.feedQty) > 0))
}

export function ratiosClosed(lines) {
  return Math.abs(sumFeedRatios(lines) - 1) < 0.0005
}

/**
 * 计划批量试算，不写回配方。
 * 配比行 = 计划批量 × 配比；投料量行保持填写的公斤数，不随计划批量变化。
 */
export function trialFeedQty(line, planQty) {
  const loss = Number(line?.lossRate) || 0
  const feedQty = line?.feedQty
  const hasQty = feedQty !== '' && feedQty != null && Number(feedQty) > 0
  const ratio = positiveRatio(line)
  if (hasQty === Boolean(ratio)) return null
  const qty = hasQty ? Number(feedQty) * (1 + loss) : Number(planQty) * ratio * (1 + loss)
  if (!(qty > 0)) return null
  if (line.convertByContent && !(basisDivisor(line.content) > 0)) return null
  return round3(qty)
}

/** 投料小工具：克直接折公斤；毫升、升按密度（kg/L）折公斤。 */
export function convertToFeedKg(qty, unit, density) {
  const amount = Number(qty)
  if (!(amount > 0)) return null
  if (unit === 'g') return round3(amount / 1000)
  const rate = Number(density)
  if (!(rate > 0)) return null
  if (unit === 'mL') return round3((amount * rate) / 1000)
  if (unit === 'L') return round3(amount * rate)
  return null
}

export function theoreticalOutput(baseBatchQty, yieldRate) {
  const base = Number(baseBatchQty)
  const y = Number(yieldRate)
  if (!(base > 0) || !(y >= 0)) return 0
  return round3(base * y)
}

/** 理论得率存 0～1，界面按百分比展示。空值或无效返回 —。 */
export function formatYieldPercent(value) {
  if (value == null || value === '') return '—'
  const rate = Number(value)
  if (!Number.isFinite(rate)) return '—'
  const percent = Math.round(rate * 10000) / 100
  return `${percent}%`
}

/**
 * 按目标主产品产出反算目标投料量（投料 = 产出 ÷ 理论得率）。
 * 得率须 > 0；与 theoreticalOutput 互为近似逆运算（受 round3 影响）。
 */
export function feedQtyFromTargetOutput(targetOutput, yieldRate) {
  const out = Number(targetOutput)
  const y = Number(yieldRate)
  if (!(out > 0) || !(y > 0)) return 0
  return round3(out / y)
}

export function yieldGap(actual, theoretical) {
  return round3((Number(actual) || 0) - (Number(theoretical) || 0))
}

const ISSUE_OK = new Set(['released', '合格', '已放行'])

/** 旧库存批次没有状态时仍允许出库；有状态则必须合格且未过期。 */
export function isIssueAllowedBatch(batch, today) {
  if (!batch) return false
  const status = batch.qcStatus || batch.releaseStatus || batch.status
  if (status && !ISSUE_OK.has(status)) return false
  if (batch.expiryDate && today && String(batch.expiryDate) < today) return false
  return true
}

export function compareExpiry(a, b) {
  if (a?.expiryDate && b?.expiryDate)
    return String(a.expiryDate).localeCompare(String(b.expiryDate))
  if (a?.expiryDate) return -1
  if (b?.expiryDate) return 1
  return 0
}

/** 折算除数。含量用含量本身，水分用 1−水分，浓度用浓度原值。无效返回 null。 */
export function basisDivisor(value) {
  if (value == null || value === '') return null
  const n = Number(value)
  if (!Number.isFinite(n) || n < 0) return null
  const mode = getBasisCalcMode()
  if (mode === BASIS_CALC_MODES.CONCENTRATION) return n > 0 ? n : null
  const frac = Math.abs(n) <= 1 ? n : n / 100
  if (mode === BASIS_CALC_MODES.MOISTURE) {
    if (frac >= 1) return null
    return 1 - frac
  }
  return frac > 0 ? frac : null
}

/** 这个数能不能当作已填写的核算值。水分 0 表示全干，仍然算已填。 */
export function hasBasisMeasure(value) {
  if (value == null || value === '') return false
  const n = Number(value)
  if (!Number.isFinite(n) || n < 0) return false
  return basisDivisor(n) != null
}

/** 含量统一成 0~1 小数；无效返回 null（界面百分比 >1 时除以 100）。 */
export function contentAsFraction(value) {
  if (value == null || value === '') return null
  const n = Number(value)
  if (!Number.isFinite(n) || !(n > 0)) return null
  return Math.abs(n) <= 1 ? n : n / 100
}

/**
 * 指导量，不按库存截断。
 * 开了折算：剩余理论是假定含量下的毛重，指导量 = 剩余理论 × 假定含量 ÷ 当前含量。
 * 没开折算：按含量 100% 理解。含量为空、等于或高于 100% 时指导量 = 剩余理论；
 * 低于 100% 时指导量 = 剩余理论 ÷ 当前含量。浓度口径没有 100% 基准，没开折算时等于剩余理论。
 */
export function calcFeedGuideQty({
  planRemainQty,
  convertByContent,
  assumedContent,
  batchContent,
}) {
  const remain = round3(Math.max(0, Number(planRemainQty) || 0))
  if (!(remain > 0)) return null
  const mode = getBasisCalcMode()
  const batchC = basisDivisor(batchContent)
  if (!convertByContent) {
    if (mode === BASIS_CALC_MODES.CONCENTRATION) return remain
    if (batchC == null || !(batchC < 1)) return remain
    return round3(remain / batchC)
  }
  const assumed = basisDivisor(assumedContent)
  if (!(assumed > 0) || !(batchC > 0)) return null
  return round3((remain * assumed) / batchC)
}
