/**
 * 批次二维码：批次号为身份，库存数量写入码内，便于扫码直接读数量。
 * 格式：`{batchNo}|{qty}`；兼容只扫批次号（无数量段）。
 */

import { formatNumber } from '@/utils/numberFormat'

export function formatBatchQrQty(qty) {
  if (qty == null || qty === '') return ''
  const text = formatNumber(qty)
  return text === '—' ? '' : text
}

export function buildBatchQrPayload(batchNo, qty) {
  const no = String(batchNo || '').trim()
  if (!no) return ''
  const qtyText = formatBatchQrQty(qty)
  return qtyText ? `${no}|${qtyText}` : no
}

/**
 * @param {string} raw
 * @returns {{ batchNo: string, qty: number|null, raw: string }}
 */
export function parseBatchQrPayload(raw) {
  const text = String(raw || '').trim()
  if (!text) return { batchNo: '', qty: null, raw: text }
  const idx = text.lastIndexOf('|')
  if (idx <= 0) return { batchNo: text, qty: null, raw: text }
  const batchNo = text.slice(0, idx).trim()
  const qtyRaw = text.slice(idx + 1).trim()
  const qty = Number(qtyRaw)
  return {
    batchNo: batchNo || text,
    qty: Number.isFinite(qty) ? qty : null,
    raw: text,
  }
}
