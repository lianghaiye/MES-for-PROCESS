/** 批次/单据含量栏：内部按 0~1 小数存储。单位为 % 时界面按百分比展示。 */

import { contentBasisUnit, isConcentrationBasis } from '@/utils/qcBatchWriteback'

export function contentToPct(value) {
  if (value == null || value === '') return null
  const n = Number(value)
  if (!Number.isFinite(n)) return null
  if (isConcentrationBasis()) return n
  return Math.abs(n) <= 1 ? n * 100 : n
}

export function contentPctToFraction(value) {
  if (value == null || value === '') return null
  const n = Number(value)
  if (!Number.isFinite(n) || !(n > 0)) return null
  if (isConcentrationBasis()) return n
  return Math.abs(n) <= 1 ? n : n / 100
}

/** 展示用：98.5% / 12°Bx / — 。单位跟含量依据；没标时仍是 %。最多 4 位小数、不补尾零 */
export function formatContentPctText(value) {
  const pct = contentToPct(value)
  if (pct == null || !Number.isFinite(pct)) return '—'
  const num = Number(pct.toFixed(4))
  const unit = contentBasisUnit()
  if (isConcentrationBasis()) return unit ? `${num}${unit}` : `${num}`
  if (!unit || unit === '%' || unit === '％') return `${num}%`
  return `${num}${unit}`
}

export function normalizeContentFraction(value) {
  if (value == null || value === '') return null
  const n = Number(value)
  if (!Number.isFinite(n) || !(n > 0)) return null
  return Math.abs(n) <= 1 ? n : n / 100
}
