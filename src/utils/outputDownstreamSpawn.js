/**
 * 方案 A：配方产出行「下游配方 / 开下游指令」配置归一与展示。
 * 可配多个下游配方；多于 1 个时只能手动生成（现场选配方），不能自动开。
 * 是否启用整套能力：看功能参数「支线处理方式」是否含另开指令。
 */

import { isSpawnBranchOrderEnabled } from '@/store/functionParamStore'
import { isPendingDecideDisposition, normalizeOutputDisposition } from '@/store/processFormulaStore'

export const DOWNSTREAM_SPAWN_MODE = {
  MANUAL: 'manual',
  AUTO: 'auto',
}

export const DOWNSTREAM_SPAWN_MODE_OPTIONS = [
  { value: DOWNSTREAM_SPAWN_MODE.MANUAL, label: '手动合批开（已登记明细 / 下游总览勾选合并开）' },
  {
    value: DOWNSTREAM_SPAWN_MODE.AUTO,
    label: '过账后自动开（已停用：软合批后不再按笔自动开）',
  },
]

/** 归一下游配方 id 列表（兼容旧字段 downstreamFormulaId 单值） */
export function listDownstreamFormulaIds(source = {}) {
  if (Array.isArray(source.downstreamFormulaIds)) {
    return [
      ...new Set(source.downstreamFormulaIds.map((id) => String(id || '').trim()).filter(Boolean)),
    ]
  }
  const one = String(source.downstreamFormulaId || '').trim()
  return one ? [one] : []
}

/**
 * 从产出行 / 计划行解析下游开单配置。
 * 多个下游时强制 manual，并保留 ids + 兼容字段 formulaId=第一项。
 */
export function normalizeDownstreamSpawn(source = {}) {
  const enabled = Boolean(source.downstreamSpawnEnabled)
  const ids = listDownstreamFormulaIds(source)
  let mode =
    source.downstreamSpawnMode === DOWNSTREAM_SPAWN_MODE.AUTO
      ? DOWNSTREAM_SPAWN_MODE.AUTO
      : DOWNSTREAM_SPAWN_MODE.MANUAL
  // 多个下游无法自动选配方 → 强制手动
  if (ids.length !== 1) mode = DOWNSTREAM_SPAWN_MODE.MANUAL
  if (!enabled) {
    return {
      downstreamSpawnEnabled: false,
      downstreamFormulaIds: [],
      downstreamFormulaId: '',
      downstreamSpawnMode: DOWNSTREAM_SPAWN_MODE.MANUAL,
    }
  }
  return {
    downstreamSpawnEnabled: true,
    downstreamFormulaIds: ids,
    downstreamFormulaId: ids[0] || '',
    downstreamSpawnMode: mode,
  }
}

/** 是否具备「可开子令」的配置（不校验批次是否已产出；受功能参数约束） */
export function hasDownstreamSpawnConfig(row = {}) {
  if (!isSpawnBranchOrderEnabled()) return false
  const cfg = normalizeDownstreamSpawn(row)
  return cfg.downstreamSpawnEnabled && cfg.downstreamFormulaIds.length > 0
}

/**
 * 产出行缺下游配置时，从配方/预期产出计划行回补（兼容已过账旧数据）。
 * @param {object} outputRow
 * @param {object[]} [planRows] expectedOutputs 或 formula.outputs
 */
export function withDownstreamSpawnFromPlan(outputRow = {}, planRows = []) {
  if (hasDownstreamSpawnConfig(outputRow)) return outputRow
  const list = Array.isArray(planRows) ? planRows : []
  const plan = list.find((line) => {
    if (String(line.itemId || '') !== String(outputRow.itemId || '')) return false
    if (outputRow.role && line.role && line.role !== outputRow.role) return false
    if (
      outputRow.stepNo != null &&
      line.stepNo != null &&
      Number(line.stepNo) !== Number(outputRow.stepNo)
    ) {
      return false
    }
    return hasDownstreamSpawnConfig(line)
  })
  if (!plan) return outputRow
  return { ...outputRow, ...normalizeDownstreamSpawn(plan) }
}

/**
 * 是否允许自动开。
 * 软合批后按笔自动开会打散合批，故始终 false；配方配置可暂留 AUTO 文案提示已停用。
 */
export function canAutoSpawnBranch() {
  return false
}

/**
 * 开下游允许的去向：下游待投，或留位待判（开时强制确认为下游待投）。
 * 回用 / 入库 / 再提走「确认去向」，不开下游。
 */
export function isDownstreamSpawnDisposition(disposition) {
  const next = normalizeOutputDisposition(disposition)
  return next === 'hold_feed' || isPendingDecideDisposition(next)
}

/**
 * 产出行是否还能开下游指令（有批、已配下游、尚未开过）。
 * 仅「下游待投」或「留位待判」可开；留位待判在弹窗内确认为下游待投。
 * 硬门禁是否已化验合格由调用方结合订单再判（见 store assert）。
 */
export function canSpawnBranchFromOutput(outputRow = {}) {
  if (!hasDownstreamSpawnConfig(outputRow)) return false
  if (!outputRow.batchId) return false
  if (outputRow.branchOrderId) return false
  const disposition = normalizeOutputDisposition(outputRow.disposition)
  if (disposition === 'scrap') return false
  if (!isDownstreamSpawnDisposition(disposition)) return false
  return true
}

/** 是否须在开下游时顺带确认去向（仅留位待判；最终去向固定下游待投） */
export function needsDecideOnSpawn(outputRow = {}) {
  return isPendingDecideDisposition(outputRow.disposition)
}

/** 不可开下游时的短原因（用于 UI 提示） */
export function spawnBlockedReason(outputRow = {}) {
  if (!hasDownstreamSpawnConfig(outputRow)) return '未配置下游配方'
  if (!outputRow.batchId) return '产出尚未生成批次'
  if (outputRow.branchOrderId) return '已开过下游指令'
  const disposition = normalizeOutputDisposition(outputRow.disposition)
  if (disposition === 'scrap') return '废弃产出不能开下游'
  if (!isDownstreamSpawnDisposition(disposition)) {
    return '回用/入库/再提请走「确认去向」；开下游仅支持「下游待投」或「留位待判」'
  }
  return ''
}

/** 多笔产出是否可软合批开同一张下游（同物料 + 下游配方有交集） */
export function canMergeSpawnOutputs(rows = []) {
  const list = (Array.isArray(rows) ? rows : []).filter(Boolean)
  if (list.length < 1) return false
  if (!list.every((row) => canSpawnBranchFromOutput(row))) return false
  const itemId = String(list[0].itemId || '')
  if (!itemId || list.some((row) => String(row.itemId || '') !== itemId)) return false
  let intersection = listDownstreamFormulaIds(list[0])
  for (let i = 1; i < list.length; i += 1) {
    const ids = new Set(listDownstreamFormulaIds(list[i]))
    intersection = intersection.filter((id) => ids.has(id))
  }
  return intersection.length > 0
}

/** 多笔待开产出的下游配方交集 */
export function intersectDownstreamFormulaIds(rows = []) {
  const list = (Array.isArray(rows) ? rows : []).filter(Boolean)
  if (!list.length) return []
  let intersection = listDownstreamFormulaIds(list[0])
  for (let i = 1; i < list.length; i += 1) {
    const ids = new Set(listDownstreamFormulaIds(list[i]))
    intersection = intersection.filter((id) => ids.has(id))
  }
  return intersection
}

/** 开单方式下拉：多配方时只留手动生成 */
export function downstreamSpawnModeOptionsFor(ids = []) {
  const list = Array.isArray(ids) ? ids : []
  if (list.length > 1) {
    return DOWNSTREAM_SPAWN_MODE_OPTIONS.filter((o) => o.value === DOWNSTREAM_SPAWN_MODE.MANUAL)
  }
  return DOWNSTREAM_SPAWN_MODE_OPTIONS
}

/** 开单方式短标签（详情只读） */
export function formatDownstreamSpawnModeLabel(mode) {
  const m =
    mode === DOWNSTREAM_SPAWN_MODE.AUTO ? DOWNSTREAM_SPAWN_MODE.AUTO : DOWNSTREAM_SPAWN_MODE.MANUAL
  if (m === DOWNSTREAM_SPAWN_MODE.AUTO) return '自动开（已停用）'
  return '手动合批开'
}

/**
 * 详情只读文案：未启用 → —；启用则「方式 · 配方A；配方B」
 * @param {object} row 产出行
 * @param {(id: string) => { formulaNo?: string, name?: string }|null} resolveFormula
 */
export function formatDownstreamSpawnDetailText(row, resolveFormula) {
  const cfg = normalizeDownstreamSpawn(row || {})
  if (!cfg.downstreamSpawnEnabled) return '—'
  if (!cfg.downstreamFormulaIds.length) return '已启用（未选下游配方）'
  const names = cfg.downstreamFormulaIds.map((id) => {
    const f = typeof resolveFormula === 'function' ? resolveFormula(id) : null
    const label = f ? `${f.formulaNo || ''} ${f.name || ''}`.trim() : id
    return label || id
  })
  return `${formatDownstreamSpawnModeLabel(cfg.downstreamSpawnMode)} · ${names.join('；')}`
}
