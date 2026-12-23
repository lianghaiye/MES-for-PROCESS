/**
 * 批次标签打印：sessionStorage + 独立窗口预览
 * 二维码内容 = 批次号|库存数量
 */
import { message } from 'ant-design-vue'
import { buildBatchQrPayload } from '@/utils/batchQr'
import { resolveBatchAssayDisplay } from '@/utils/batchAssayDisplay'
import { resolveBatchLabelDates } from '@/utils/batchLabelItems'

const STORAGE_PREFIX = 'batch-label-print-preview:'
export const BATCH_LABEL_PRINT_PATH = '/inventory/batch-label-print-preview'
export const BATCH_LABEL_PRINT_ROUTE_NAME = 'inventory-batch-label-preview'

export const BATCH_LABEL_PER_ROW_OPTIONS = [3, 4, 5, 6]
export const DEFAULT_BATCH_LABEL_PER_ROW = 3

export function normalizeBatchLabelPerRow(value) {
  const n = Number(value)
  return BATCH_LABEL_PER_ROW_OPTIONS.includes(n) ? n : DEFAULT_BATCH_LABEL_PER_ROW
}

function normalizeLabelItem(item) {
  const batchNo = String(item?.batchNo || '').trim()
  const qty = item?.qty
  const assay = resolveBatchAssayDisplay(batchNo)
  const dates = resolveBatchLabelDates(batchNo)
  return {
    id: item?.id || batchNo,
    batchNo,
    qty,
    unit: String(item?.unit || '').trim(),
    itemCode: String(item?.itemCode || '').trim(),
    itemName: String(item?.itemName || item?.name || '').trim(),
    specModel: String(item?.specModel || '').trim(),
    inboundDocNo: String(item?.inboundDocNo || item?.sourceDocNo || '').trim(),
    statusText: String(item?.statusText || item?.status || '').trim(),
    productionDate: String(item?.productionDate || '').trim(),
    expiryDate: String(item?.expiryDate || dates.expiryDate || '').trim(),
    inboundTime: String(item?.inboundTime || dates.inboundTime || '').trim(),
    contentText: assay.contentText,
    qcAttrText: assay.qcAttrText,
    qrPayload: buildBatchQrPayload(batchNo, qty),
  }
}

/**
 * @param {import('vue-router').Router} router
 * @param {Array<object>} items
 * @param {{ copies?: number, perRow?: number, autoPrint?: boolean }} [opts]
 */
export function openBatchLabelPrintPreview(router, items = [], opts = {}) {
  const list = (Array.isArray(items) ? items : [])
    .map((item) => normalizeLabelItem(item))
    .filter((item) => item.batchNo && item.qrPayload)
  if (!list.length) {
    message.warning('请先选择有批次号的记录')
    return { ok: false }
  }
  const copies = Math.min(99, Math.max(1, Number(opts.copies) || 1))
  const perRow = normalizeBatchLabelPerRow(opts.perRow)
  const token = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
  const payload = {
    copies,
    perRow,
    autoPrint: Boolean(opts.autoPrint),
    items: list,
    createdAt: new Date().toISOString(),
  }
  try {
    sessionStorage.setItem(`${STORAGE_PREFIX}${token}`, JSON.stringify(payload))
  } catch (err) {
    console.error('[batchLabelPrint] save failed', err)
    message.error('无法打开打印预览')
    return { ok: false }
  }
  const { href } = router.resolve({
    name: BATCH_LABEL_PRINT_ROUTE_NAME,
    query: { token },
  })
  const win = window.open(href, '_blank')
  if (!win) {
    message.warning('浏览器拦截了新窗口，请允许弹窗后重试')
    return { ok: false }
  }
  return { ok: true, href }
}

export function loadBatchLabelPrintPayload(token) {
  if (!token) return null
  try {
    const raw = sessionStorage.getItem(`${STORAGE_PREFIX}${token}`)
    if (!raw) return null
    return JSON.parse(raw)
  } catch {
    return null
  }
}
