/** 出库按规则自动分配批次（FEFO / 自主多批）及行级改批 */

import { getBatchById, listBatches } from '@/store/stockBatchStore'
import {
  getStockPieceById,
  isPieceManagedBatch,
  listStockPieces,
  pickPiecesFifoForPartialQty,
} from '@/store/stockPieceStore'
import {
  OUTBOUND_ISSUE_RULES,
  DUAL_UNIT_ISSUE_STRATEGIES,
  isManualOutboundIssue,
  getDualUnitIssueStrategy,
} from '@/store/functionParamStore'
import { normalizeContentFraction } from '@/utils/batchContent'
import { resolveNeedsBlankingSettle } from '@/utils/blankingSettleMaterial'

/** 仓库批次失效日期：顶栏字段或 attrs.expiryDate（入库写入 attrs） */
export function resolveStockBatchExpiryDate(batch) {
  return String(batch?.expiryDate || batch?.attrs?.expiryDate || '').trim()
}

/** 在库批是否未过期（无失效日期视为可用） */
export function isStockBatchNotExpired(batch, today) {
  const exp = resolveStockBatchExpiryDate(batch)
  if (exp && today && exp < String(today)) return false
  return true
}

/** FEFO：失效日期升序；同效期再按批次号先进先出 */
export function compareStockBatchFefo(a, b) {
  const ea = resolveStockBatchExpiryDate(a)
  const eb = resolveStockBatchExpiryDate(b)
  if (ea && eb && ea !== eb) return ea < eb ? -1 : 1
  if (ea && !eb) return -1
  if (!ea && eb) return 1
  const ka = String(a?.batchNo || a?.createdAt || '')
  const kb = String(b?.batchNo || b?.createdAt || '')
  if (ka !== kb) return ka < kb ? -1 : 1
  return (Number(a?.currentLength) || 0) - (Number(b?.currentLength) || 0)
}

/**
 * 行级发料策略（仅「需要下料结算」能力物料读功能参数；普通料恒为 partial）：
 * - partial：无需下料结算（余料留线边仓）
 * - whole_with_remnant：需下料结算（余料回库）
 * 两种策略扣批数量一律 = 出库数量；差异仅是否进入下料结算。
 */
export function resolveLineBatchIssueStrategy(line = {}) {
  if (!resolveNeedsBlankingSettle(line)) {
    return DUAL_UNIT_ISSUE_STRATEGIES.PARTIAL
  }
  return getDualUnitIssueStrategy()
}

export function isLinePartialBatchIssue(line = {}) {
  return resolveLineBatchIssueStrategy(line) === DUAL_UNIT_ISSUE_STRATEGIES.PARTIAL
}

export function isLineWholeWithRemnantBatchIssue(line = {}) {
  return resolveLineBatchIssueStrategy(line) === DUAL_UNIT_ISSUE_STRATEGIES.WHOLE_WITH_REMNANT
}

/** 拣批是否用「优先整批 + 余料优先」（仅需下料结算物料） */
export function isLineEnhancedBlankingPick(line = {}) {
  return resolveNeedsBlankingSettle(line)
}

/** 该明细行是否走自主拣选（行级开关或全局出库规则） */
export function isLineManualBatchPick(line = {}) {
  if (isManualOutboundIssue()) return true
  if (line.manualBatchPick === true) return true
  if (line.outboundIssueRule === OUTBOUND_ISSUE_RULES.MANUAL) return true
  return false
}

/** 自主拣选已选批次 ID */
export function getManualPickBatchIds(line = {}) {
  if (Array.isArray(line.manualPickBatchIds) && line.manualPickBatchIds.length) {
    return line.manualPickBatchIds.filter(Boolean)
  }
  return getLineBatchAllocations(line)
    .map((a) => a.batchId)
    .filter(Boolean)
}

/**
 * 从所选批次按「余量小优先」跨批扣减，凑齐 demandQty
 * @returns {{ ok: boolean, message?: string, allocations: Array, available: number }}
 */
export function allocateFromSelectedBatches({ batchIds = [], demandQty, unit = '' } = {}) {
  const need = roundQty(demandQty)
  const ids = Array.isArray(batchIds) ? batchIds.filter(Boolean) : []
  if (!ids.length) {
    return { ok: false, message: '请至少选择一个批次', allocations: [], available: 0 }
  }
  if (!(need > 0)) {
    return { ok: false, message: '出库数量须大于 0', allocations: [], available: 0 }
  }
  const batches = ids.map((id) => getBatchById(id)).filter((b) => b && b.status === '在库')
  if (batches.length !== ids.length) {
    return { ok: false, message: '所选批次不存在或不在库', allocations: [], available: 0 }
  }
  // 优先扣数量小的批次，允许跨批
  batches.sort((a, b) => {
    const da = Number(a.currentLength) || 0
    const db = Number(b.currentLength) || 0
    if (da !== db) return da - db
    return String(a.batchNo || '').localeCompare(String(b.batchNo || ''), 'zh-CN')
  })
  const available = roundQty(batches.reduce((s, b) => s + (Number(b.currentLength) || 0), 0))
  if (need > available) {
    return {
      ok: false,
      message: `出库数量 ${need} 大于所选批次合计 ${available}，请减少出库数量或增选批次`,
      allocations: [],
      available,
    }
  }
  let left = need
  const allocations = []
  for (const b of batches) {
    if (!(left > 0)) break
    const avail = roundQty(Number(b.currentLength) || 0)
    if (!(avail > 0)) continue
    // 一律按出库数量扣，余量留原批（是否下料结算不改变扣库量）
    const take = roundQty(Math.min(avail, left))
    allocations.push({
      batchId: b.id,
      batchNo: b.batchNo,
      qty: take,
      unit: b.unit || unit || '',
      available: avail,
    })
    left = roundQty(left - take)
  }
  if (!(left <= 0) || !allocations.length) {
    return {
      ok: false,
      message: `所选批次不足（需 ${need}，可用 ${available}）`,
      allocations: [],
      available,
    }
  }
  return { ok: true, allocations, available, total: sumBatchAllocations(allocations) }
}

function roundQty(val) {
  return Math.round((Number(val) || 0) * 10000) / 10000
}

function isRemnantBatch(batch) {
  return Boolean(batch?.attrs?.remnant)
}

function isRemnantPiece(piece) {
  return Boolean(piece?.remnant)
}

/**
 * 出库候选排序：余料优先 → 数量短优先（够用前提下）→ FEFO（效期 / 批次号）
 * @param {{ remnant: boolean, length: number, batchNo: string, serialNo?: string, expiryDate?: string }} a
 * @param {{ remnant: boolean, length: number, batchNo: string, serialNo?: string, expiryDate?: string }} b
 */
export function compareOutboundPickCandidates(a, b) {
  if (Boolean(a.remnant) !== Boolean(b.remnant)) {
    return a.remnant ? -1 : 1
  }
  const la = Number(a.length) || 0
  const lb = Number(b.length) || 0
  if (la !== lb) return la - lb
  const expCmp = compareStockBatchFefo(
    { batchNo: a.batchNo, expiryDate: a.expiryDate, currentLength: la },
    { batchNo: b.batchNo, expiryDate: b.expiryDate, currentLength: lb },
  )
  if (expCmp) return expCmp
  const sa = String(a.serialNo || '')
  const sb = String(b.serialNo || '')
  if (sa !== sb) return sa < sb ? -1 : 1
  return 0
}

/** 跨批回退：余料优先 → FEFO → 数量短优先 */
export function sortBatchesByIssueRule(batches) {
  const list = (batches || []).slice()
  list.sort((a, b) => {
    const ra = isRemnantBatch(a)
    const rb = isRemnantBatch(b)
    if (ra !== rb) return ra ? -1 : 1
    return compareStockBatchFefo(a, b)
  })
  return list
}

/** 普通物料：纯 FEFO（效期升序，同效期批次号 FIFO） */
export function sortBatchesSimpleFifo(batches) {
  return (batches || []).slice().sort(compareStockBatchFefo)
}

function sortedInStockPiecesForBatch(batchId) {
  return listStockPieces({ batchId, inStockOnly: true })
    .slice()
    .sort((a, b) => {
      const sa = String(a.serialNo || '')
      const sb = String(b.serialNo || '')
      if (sa !== sb) return sa < sb ? -1 : 1
      return (a.index || 0) - (b.index || 0)
    })
}

/**
 * 优先单批/单件够用：找 ≥ 出库数量的最优候选，分配量仍 = 出库数量（不整批多扣）
 * 排序：余料优先 → 最短够用 → 批次号 FIFO/LIFO
 * @returns {null | {batchId,batchNo,qty,unit,pieceIds?,pieceSerialNos?,pieceSplit?}}
 */
export function pickWholeSatisfyAllocation(batches, demandQty) {
  const need = roundQty(demandQty)
  if (!(need > 0)) return null
  const candidates = []

  for (const b of batches || []) {
    const avail = roundQty(Number(b.currentLength) || 0)
    if (!(avail > 0)) continue
    const expiryDate = resolveStockBatchExpiryDate(b)

    if (isPieceManagedBatch(b)) {
      for (const p of sortedInStockPiecesForBatch(b.id)) {
        const pq = roundQty(Number(p.pieceQty) || 0)
        if (pq + 0.0001 < need) continue
        candidates.push({
          remnant: isRemnantPiece(p) || isRemnantBatch(b),
          length: pq,
          batchNo: b.batchNo || '',
          expiryDate,
          serialNo: p.serialNo || '',
          allocation: {
            batchId: b.id,
            batchNo: b.batchNo,
            qty: need,
            unit: b.unit || p.unit || '',
            pieceIds: [p.id],
            pieceSerialNos: [p.serialNo],
            pieceSplit: pq > need + 0.0001,
          },
        })
      }
      continue
    }

    if (avail + 0.0001 < need) continue
    candidates.push({
      remnant: isRemnantBatch(b),
      length: avail,
      batchNo: b.batchNo || '',
      expiryDate,
      serialNo: '',
      allocation: {
        batchId: b.id,
        batchNo: b.batchNo,
        qty: need,
        unit: b.unit || '',
      },
    })
  }

  if (!candidates.length) return null
  candidates.sort((a, b) => compareOutboundPickCandidates(a, b))
  return candidates[0].allocation
}

/** 仓库+物料在库批次可用合计（已排除过期批） */
export function getOutboundAvailableBatchQty(warehouse, itemCode) {
  if (!warehouse || !itemCode) return 0
  const now = new Date()
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
  return roundQty(
    listBatches({ warehouse, itemCode, inStockOnly: true })
      .filter((b) => isStockBatchNotExpired(b, today))
      .reduce((s, b) => s + (Number(b.currentLength) || 0), 0),
  )
}

/**
 * 按出库规则拆分配额
 * @returns {{ ok: boolean, message?: string, allocations: Array<{batchId,batchNo,qty,unit}>, available: number }}
 */
export function allocateOutboundBatches({
  warehouse,
  itemCode,
  demandQty,
  rule,
  salesOrderId,
  salesOrderNo,
  freeOnly = false,
  excludeOtherDedicated = false,
  line,
} = {}) {
  const need = roundQty(demandQty)
  if (!(need > 0)) {
    return { ok: false, message: '出库数量须大于 0', allocations: [], available: 0 }
  }
  if (!warehouse || !itemCode) {
    return { ok: false, message: '缺少仓库或物料编码', allocations: [], available: 0 }
  }

  // rule 参数保留兼容；自动扣批统一 FEFO（manual 由调用方改走手选）
  void rule
  const enhancedPick = line ? isLineEnhancedBlankingPick(line) : false
  let rawBatches = listBatches({ warehouse, itemCode, inStockOnly: true })
  if (freeOnly) {
    rawBatches = rawBatches.filter((b) => !(b.salesOrderId || b.salesOrderNo))
  } else if (salesOrderId || salesOrderNo) {
    rawBatches = rawBatches.filter(
      (b) =>
        (salesOrderId && b.salesOrderId === salesOrderId) ||
        (!salesOrderId && salesOrderNo && String(b.salesOrderNo || '') === String(salesOrderNo)),
    )
  } else if (excludeOtherDedicated) {
    // 显式开启：可扣自由备货，剔除挂了销售单的按单批（避免误扣他单）
    rawBatches = rawBatches.filter((b) => !(b.salesOrderId || b.salesOrderNo))
  }
  const now = new Date()
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
  // 过期批不参与（效期在 attrs.expiryDate 或顶栏 expiryDate）
  rawBatches = rawBatches.filter((b) => isStockBatchNotExpired(b, today))
  const available = roundQty(rawBatches.reduce((s, b) => s + (Number(b.currentLength) || 0), 0))
  if (available < need) {
    return {
      ok: false,
      message: `可用库存不足（需 ${need}，可用 ${available}）`,
      allocations: [],
      available,
    }
  }

  // 需下料结算能力物料：优先单批够用 + 余料优先；分配量仍 = 出库数量
  if (enhancedPick) {
    const wholePick = pickWholeSatisfyAllocation(rawBatches, need)
    if (wholePick) {
      return { ok: true, allocations: [wholePick], available }
    }
  }

  const batches = enhancedPick
    ? sortBatchesByIssueRule(rawBatches)
    : sortBatchesSimpleFifo(rawBatches)
  let left = need
  const allocations = []
  for (const b of batches) {
    if (!(left > 0)) break
    const avail = roundQty(Number(b.currentLength) || 0)
    if (!(avail > 0)) continue

    if (isPieceManagedBatch(b)) {
      const target = roundQty(Math.min(avail, left))
      const pick = pickPiecesFifoForPartialQty(b.id, target)
      if (!pick.ok) continue
      const take = roundQty(pick.consumeQty ?? pick.total)
      if (!(take > 0)) continue
      allocations.push({
        batchId: b.id,
        batchNo: b.batchNo,
        qty: take,
        unit: b.unit || '',
        pieceIds: pick.pieces.map((p) => p.id),
        pieceSerialNos: pick.pieces.map((p) => p.serialNo),
        pieceSplit: Boolean(pick.split),
      })
      left = roundQty(left - take)
      continue
    }

    // 一批一码 / 一类一码：按出库数量扣，余量留原批
    const take = roundQty(Math.min(avail, left))
    allocations.push({
      batchId: b.id,
      batchNo: b.batchNo,
      qty: take,
      unit: b.unit || '',
    })
    left = roundQty(left - take)
  }

  if (!(left <= 0) || !allocations.length) {
    const pieceHint =
      left > 0 ? `；剩余 ${left} 无法从在库件码分配（无足够整件可凑齐，也无单件 ≥ 需求可拆）` : ''
    return {
      ok: false,
      message: `可用库存不足（需 ${need}，可用 ${available}）${pieceHint}`,
      allocations: [],
      available,
    }
  }

  return { ok: true, allocations, available }
}

/** 预览文案：将扣哪些批次 */
export function formatBatchAllocationPreview(allocations = [], unit = '') {
  if (!allocations.length) return ''
  const u = unit || allocations[0]?.unit || ''
  return allocations.map((a) => `${a.batchNo}×${a.qty}${u}`).join('；')
}

export function sumBatchAllocations(allocations = []) {
  return roundQty(allocations.reduce((s, a) => s + (Number(a.qty) || 0), 0))
}

/**
 * 兼容旧数据：仅有 pickedBatchId 时转为 batchAllocations
 * @returns {Array<{batchId,batchNo,qty,unit,available?}>}
 */
export function getLineBatchAllocations(line = {}) {
  if (Array.isArray(line.batchAllocations) && line.batchAllocations.length) {
    return line.batchAllocations
      .map((a) => ({
        batchId: a.batchId,
        batchNo: a.batchNo || '',
        qty: roundQty(a.qty),
        unit: a.unit || line.unit || '',
        available: a.available != null ? roundQty(a.available) : undefined,
        pieceIds: Array.isArray(a.pieceIds) ? a.pieceIds.filter(Boolean) : undefined,
        pieceSerialNos: Array.isArray(a.pieceSerialNos)
          ? a.pieceSerialNos.filter(Boolean)
          : undefined,
      }))
      .filter((a) => a.batchId)
  }
  if (line.pickedBatchId) {
    const batch = getBatchById(line.pickedBatchId)
    const avail = roundQty(Number(batch?.currentLength ?? line.pickedLength) || 0)
    const qty = roundQty(Number(line.shipQty) || avail)
    return [
      {
        batchId: line.pickedBatchId,
        batchNo: line.pickedBatchNo || batch?.batchNo || '',
        qty: qty > 0 ? qty : avail,
        unit: line.unit || batch?.unit || '',
        available: avail,
      },
    ]
  }
  return []
}

/**
 * 写回行上的批次分配
 * @param {{ syncShipQty?: boolean }} [opts] syncShipQty 默认 true；自主拣选填数量时传 false
 */
export function applyBatchAllocationsToLine(line, allocations = [], opts = {}) {
  const syncShipQty = opts.syncShipQty !== false
  const list = (allocations || [])
    .map((a) => ({
      batchId: a.batchId,
      batchNo: a.batchNo || getBatchById(a.batchId)?.batchNo || '',
      qty: roundQty(a.qty),
      unit: a.unit || line.unit || '',
      available:
        a.available != null
          ? roundQty(a.available)
          : roundQty(Number(getBatchById(a.batchId)?.currentLength) || 0),
      pieceIds: Array.isArray(a.pieceIds) ? a.pieceIds.filter(Boolean) : undefined,
      pieceSerialNos: Array.isArray(a.pieceSerialNos)
        ? a.pieceSerialNos.filter(Boolean)
        : undefined,
    }))
    .filter((a) => a.batchId && (Number(a.qty) > 0 || !syncShipQty))

  const positive = list.filter((a) => Number(a.qty) > 0)
  line.batchAllocations = syncShipQty ? positive : list.length ? list : positive
  line.manualPickBatchIds = (syncShipQty ? positive : list).map((a) => a.batchId)
  const total = sumBatchAllocations(positive)
  if (syncShipQty) {
    line.shipQty = total > 0 ? total : null
  }
  const display = positive.length ? positive : list
  if (display.length) {
    line.pickedBatchId = display[0].batchId
    line.pickedBatchNo = display[0].batchNo
    line.pickedLength = display[0].available ?? display[0].qty
    line.barcodeBatchNo = display
      .map((a) => a.batchNo)
      .filter(Boolean)
      .join('、')
  } else {
    line.pickedBatchId = null
    line.pickedBatchNo = ''
    line.pickedLength = null
    line.barcodeBatchNo = ''
  }
  return line
}

/**
 * 自主拣选：写入所选批次，并按出库数量预览「小批优先」跨批分配（不改 shipQty）
 */
export function syncManualPickBatchesToLine(line, batchIds = []) {
  const ids = Array.isArray(batchIds) ? batchIds.filter(Boolean) : []
  line.manualBatchPick = true
  line.manualPickBatchIds = ids
  if (!ids.length) {
    line.batchAllocations = []
    line.pickedBatchId = null
    line.pickedBatchNo = ''
    line.pickedLength = null
    line.barcodeBatchNo = ''
    return line
  }
  const demand = Number(line.shipQty) || 0
  if (demand > 0) {
    const res = allocateFromSelectedBatches({
      batchIds: ids,
      demandQty: demand,
      unit: line.unit || '',
      line,
    })
    if (res.ok) {
      applyBatchAllocationsToLine(line, res.allocations, { syncShipQty: false })
      return line
    }
  }
  // 仅选批、尚未填数量或数量超限：先挂上批次余量预览（qty=0 表示待按出库数量扣）
  const preview = ids.map((id) => {
    const batch = getBatchById(id)
    const avail = roundQty(Number(batch?.currentLength) || 0)
    return {
      batchId: id,
      batchNo: batch?.batchNo || '',
      qty: 0,
      unit: batch?.unit || line.unit || '',
      available: avail,
    }
  })
  applyBatchAllocationsToLine(line, preview, { syncShipQty: false })
  return line
}

/** 批次含量原始值（attrs 优先） */
export function resolveBatchContentValue(batch) {
  if (!batch) return null
  return batch.attrs?.content ?? batch.content ?? null
}

/** 按含量分组用的稳定 key；无含量归为一组 */
export function batchContentGroupKey(batch) {
  const frac = normalizeContentFraction(resolveBatchContentValue(batch))
  if (frac == null) return '__empty__'
  return String(Math.round(frac * 1e8) / 1e8)
}

/**
 * 所选批次按含量分组（顺序=首次出现顺序）
 * @returns {Array<{ key: string, content: number|null, batchIds: string[] }>}
 */
export function groupBatchIdsByContent(batchIds = []) {
  const order = []
  const map = new Map()
  ;(Array.isArray(batchIds) ? batchIds : []).filter(Boolean).forEach((id) => {
    const batch = getBatchById(id)
    const key = batchContentGroupKey(batch)
    if (!map.has(key)) {
      map.set(key, {
        key,
        content: normalizeContentFraction(resolveBatchContentValue(batch)),
        batchIds: [],
      })
      order.push(key)
    }
    map.get(key).batchIds.push(id)
  })
  return order.map((k) => map.get(k))
}

/** 行含量快照：跟所选批次（拆行后每组含量一致） */
export function applyLineContentFromBatchIds(line, batchIds = []) {
  if (!line) return line
  const groups = groupBatchIdsByContent(batchIds)
  if (!groups.length) return line
  line.content = groups[0].content
  return line
}

/**
 * 自主拣选写入批次；含量不同时按含量拆成多行。
 * @param {object} line 当前明细（会被就地改成第一组）
 * @param {string[]} batchIds
 * @param {{ cloneLine?: (src: object) => object }} [options] 拆行时须提供 cloneLine
 * @returns {{ lines: object[], split: boolean, allocateWarning?: string }}
 */
export function applyManualPickWithContentSplit(line, batchIds = [], { cloneLine } = {}) {
  const ids = Array.isArray(batchIds) ? batchIds.filter(Boolean) : []
  if (!line) return { lines: [], split: false }
  if (!ids.length) {
    syncManualPickBatchesToLine(line, [])
    return { lines: [line], split: false }
  }

  const groups = groupBatchIdsByContent(ids)
  const applyExplicitOrSync = (target, batchIds) => {
    const explicit = getLineBatchAllocations(target).filter(
      (a) => batchIds.includes(a.batchId) && Number(a.qty) > 0,
    )
    target.manualBatchPick = true
    target.manualPickBatchIds = batchIds
    if (explicit.length) {
      applyBatchAllocationsToLine(target, explicit, { syncShipQty: true })
    } else {
      syncManualPickBatchesToLine(target, batchIds)
    }
    applyLineContentFromBatchIds(target, batchIds)
  }

  if (groups.length <= 1) {
    applyExplicitOrSync(line, ids)
    return { lines: [line], split: false }
  }

  if (typeof cloneLine !== 'function') {
    applyExplicitOrSync(line, ids)
    return { lines: [line], split: false }
  }

  const allocMap = new Map()
  let allocateWarning
  const explicit = getLineBatchAllocations(line).filter(
    (a) => ids.includes(a.batchId) && Number(a.qty) > 0,
  )
  if (explicit.length) {
    explicit.forEach((a) => {
      if (a?.batchId) allocMap.set(a.batchId, { ...a })
    })
  } else {
    const demand = Number(line.shipQty) || 0
    if (demand > 0) {
      const check = allocateFromSelectedBatches({
        batchIds: ids,
        demandQty: demand,
        unit: line.unit || '',
        line,
      })
      if (check.ok) {
        ;(check.allocations || []).forEach((a) => {
          if (a?.batchId) allocMap.set(a.batchId, { ...a })
        })
      } else {
        allocateWarning = check.message
      }
    }
  }

  const lines = groups.map((group, index) => {
    const target = index === 0 ? line : cloneLine(line)
    if (index > 0) {
      target.weight = null
      target.totalPrice = null
    }

    const groupIds = group.batchIds
    if (allocMap.size) {
      const preview = groupIds.map((id) => {
        const hit = allocMap.get(id)
        if (hit) return { ...hit }
        const batch = getBatchById(id)
        return {
          batchId: id,
          batchNo: batch?.batchNo || '',
          qty: 0,
          unit: batch?.unit || target.unit || '',
          available: roundQty(Number(batch?.currentLength) || 0),
        }
      })
      const qtySum = roundQty(preview.reduce((s, a) => s + (Number(a.qty) || 0), 0))
      const positive = preview.filter((a) => Number(a.qty) > 0)
      target.manualBatchPick = true
      target.manualPickBatchIds = groupIds
      if (positive.length) {
        applyBatchAllocationsToLine(target, positive, { syncShipQty: false })
        target.shipQty = qtySum
        target.manualPickBatchIds = groupIds
      } else {
        // 本组未分到数量：仍挂批次预览，数量留给用户填
        syncManualPickBatchesToLine(target, groupIds)
        target.shipQty = null
      }
    } else {
      if (index > 0) target.shipQty = null
      syncManualPickBatchesToLine(target, groupIds)
    }
    applyLineContentFromBatchIds(target, groupIds)
    return target
  })

  return { lines, split: true, allocateWarning }
}

/**
 * 多选批次 ID → 分配行（保留已有数量）
 * @param {'available'|'zero'} [options.defaultQtyMode] 新增行默认：取满余量 / 0（由用户按批填写）
 */
export function buildAllocationsFromBatchIds(
  line,
  batchIds = [],
  prevAllocations = null,
  { defaultQtyMode = 'available' } = {},
) {
  const prev = new Map(
    (prevAllocations || getLineBatchAllocations(line)).map((a) => [a.batchId, a]),
  )
  const ids = Array.isArray(batchIds) ? batchIds.filter(Boolean) : []
  return ids.map((id) => {
    const batch = getBatchById(id)
    const avail = roundQty(Number(batch?.currentLength) || 0)
    const old = prev.get(id)
    let qty
    if (old != null) {
      qty = roundQty(old.qty)
      if (!(qty >= 0)) qty = defaultQtyMode === 'zero' ? 0 : avail
    } else {
      qty = defaultQtyMode === 'zero' ? 0 : avail
    }
    if (avail > 0 && qty > avail) qty = avail
    const row = {
      batchId: id,
      batchNo: batch?.batchNo || old?.batchNo || '',
      qty,
      unit: batch?.unit || line?.unit || '',
      available: avail,
    }
    if (old?.pieceIds?.length) {
      row.pieceIds = [...old.pieceIds]
      row.pieceSerialNos = old.pieceSerialNos ? [...old.pieceSerialNos] : undefined
    }
    return row
  })
}

/**
 * 校验自主拣选：优先用分配表已填的各批数量；否则按出库数量小批优先跨批扣减。再校验件码。
 * @returns {{ ok: boolean, message?: string, allocations?: Array, total?: number }}
 */
export function validateManualBatchAllocations(line, { requireAllocations = true } = {}) {
  const ids = getManualPickBatchIds(line)
  if (!ids.length) {
    if (!requireAllocations) return { ok: true }
    return { ok: false, message: '请至少选择一个批次' }
  }

  const explicit = getLineBatchAllocations(line).filter(
    (a) => ids.includes(a.batchId) && Number(a.qty) > 0,
  )
  let allocations
  if (explicit.length) {
    const missingQty = ids.filter((id) => !explicit.some((a) => a.batchId === id))
    if (missingQty.length) {
      return { ok: false, message: '请在分配表为每个所选批次填写出库数量' }
    }
    for (const a of explicit) {
      const batch = getBatchById(a.batchId)
      const avail = roundQty(Number(batch?.currentLength) || 0)
      if (roundQty(a.qty) > avail + 0.0001) {
        return {
          ok: false,
          message: `批次 ${a.batchNo || a.batchId} 出库数量不能超过余量 ${avail}`,
        }
      }
    }
    allocations = explicit.map((a) => ({ ...a }))
  } else {
    const demand = Number(line.shipQty) || 0
    if (!(demand > 0)) {
      return { ok: false, message: '请在分配表填写各批出库数量' }
    }
    const allocated = allocateFromSelectedBatches({
      batchIds: ids,
      demandQty: demand,
      unit: line.unit || '',
      line,
    })
    if (!allocated.ok) {
      return allocated
    }
    allocations = allocated.allocations.map((a) => ({ ...a }))
  }

  for (const a of allocations) {
    const batch = getBatchById(a.batchId)
    if (!batch) {
      return { ok: false, message: `批次 ${a.batchNo || a.batchId} 不存在` }
    }
    if (isPieceManagedBatch(batch)) {
      const prev = getLineBatchAllocations(line).find((x) => x.batchId === a.batchId)
      if (Array.isArray(prev?.pieceIds) && prev.pieceIds.length) {
        a.pieceIds = [...prev.pieceIds]
        a.pieceSerialNos = prev.pieceSerialNos ? [...prev.pieceSerialNos] : undefined
      }
      if (Array.isArray(a.pieceIds) && a.pieceIds.length) {
        let sum = 0
        for (const pid of a.pieceIds) {
          const p = getStockPieceById(pid)
          if (!p || p.batchId !== a.batchId) {
            return { ok: false, message: `批次 ${a.batchNo} 件码无效` }
          }
          if (p.status !== '在库') {
            return { ok: false, message: `件码 ${p.serialNo} 不在库` }
          }
          sum = roundQty(sum + (Number(p.pieceQty) || 0))
        }
        const qty = roundQty(a.qty)
        const canSplit =
          a.pieceIds.length === 1 && sum + 0.0001 >= qty && Math.abs(sum - qty) > 0.0001
        if (!canSplit && Math.abs(sum - qty) > 0.0001) {
          return {
            ok: false,
            message: `批次 ${a.batchNo} 勾选件码合计 ${sum} 与分配数量 ${qty} 不一致`,
          }
        }
        if (canSplit) a.pieceSplit = true
      } else {
        const partialPick = pickPiecesFifoForPartialQty(a.batchId, a.qty)
        if (!partialPick.ok) {
          return { ok: false, message: partialPick.message }
        }
        a.pieceIds = partialPick.pieces.map((p) => p.id)
        a.pieceSerialNos = partialPick.pieces.map((p) => p.serialNo)
        a.pieceSplit = Boolean(partialPick.split)
      }
    }
  }
  const total = sumBatchAllocations(allocations)
  if (!(total > 0)) {
    return { ok: false, message: '出库数量须大于 0' }
  }
  return { ok: true, allocations, total }
}
