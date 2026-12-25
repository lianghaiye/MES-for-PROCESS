/** 待合并入库：按功能参数判断多批含量能否合并，并算出合并后含量。 */

import { contentToPct, formatContentPctText } from '@/utils/batchContent'
import { contentBasisLabel, contentBasisUnit, isConcentrationBasis } from '@/utils/qcBatchWriteback'
import {
  WORKSHOP_STAGING_MERGE_CONTENT_MODES,
  getWorkshopStagingMergeContentMode,
  getWorkshopStagingMergeContentRange,
} from '@/store/functionParamStore'

function contentKey(content) {
  if (content == null || content === '') return ''
  const n = Number(content)
  if (!Number.isFinite(n)) return String(content)
  return String(Math.round(n * 1e6) / 1e6)
}

function storedFromDisplay(display) {
  if (display == null || !Number.isFinite(display)) return null
  if (isConcentrationBasis()) return display
  return display / 100
}

/**
 * @param {Array<{ content?: *, qty?: * }>} rows
 * @returns {{ ok: boolean, message?: string, content: number|null }}
 */
export function resolveStagingMergeContent(rows = []) {
  const list = Array.isArray(rows) ? rows : []
  const basis = contentBasisLabel()
  if (!list.length) return { ok: false, message: '请勾选待合并入库产出', content: null }

  const mode = getWorkshopStagingMergeContentMode()
  if (mode === WORKSHOP_STAGING_MERGE_CONTENT_MODES.SAME) {
    const key = contentKey(list[0].content)
    if (list.some((row) => contentKey(row.content) !== key)) {
      return {
        ok: false,
        message: `${basis}不一致，不能合并（可在功能参数中调整合并策略）`,
        content: null,
      }
    }
    const raw = list[0].content
    const n = raw == null || raw === '' ? null : Number(raw)
    return { ok: true, content: Number.isFinite(n) ? n : null }
  }

  const displays = list.map((row) => contentToPct(row.content))
  const missing = displays.some((value) => value == null || !Number.isFinite(value))
  const allMissing = displays.every((value) => value == null || !Number.isFinite(value))
  if (allMissing) return { ok: true, content: null }
  if (missing) {
    return { ok: false, message: `有批次缺少${basis}，不能按范围合并`, content: null }
  }

  const range = getWorkshopStagingMergeContentRange()
  const min = Math.min(...displays)
  const max = Math.max(...displays)
  if (max - min > range + 1e-6) {
    return {
      ok: false,
      message: `${basis}相差 ${formatContentPctText(storedFromDisplay(max - min))}，超过允许差额 ${range}${isConcentrationBasis() ? contentBasisUnit() || '' : '个百分点'}`,
      content: null,
    }
  }

  let display = min
  if (mode === WORKSHOP_STAGING_MERGE_CONTENT_MODES.RANGE_MAX) display = max
  else if (mode === WORKSHOP_STAGING_MERGE_CONTENT_MODES.RANGE_WEIGHTED_AVG) {
    const qtySum = list.reduce((sum, row) => sum + (Number(row.qty) || 0), 0)
    if (!(qtySum > 0)) {
      return { ok: false, message: '合并数量无效', content: null }
    }
    display =
      list.reduce((sum, row, index) => sum + displays[index] * (Number(row.qty) || 0), 0) / qtySum
  }
  return { ok: true, content: storedFromDisplay(display) }
}
