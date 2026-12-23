/**
 * 产品/物料标签打印：sessionStorage + 独立窗口预览打印（standalone）
 * 二维码内容 = 产品/物料编码，供小程序扫码匹配
 */
import { message } from 'ant-design-vue'

const STORAGE_PREFIX = 'product-label-print-preview:'
export const PRODUCT_LABEL_PRINT_PATH = '/product-process/product-label-print-preview'
export const PRODUCT_LABEL_PRINT_ROUTE_NAME = 'product-process-product-label-preview'

/** 一行可打标签数 */
export const PRODUCT_LABEL_PER_ROW_OPTIONS = [3, 4, 5, 6]
export const DEFAULT_PRODUCT_LABEL_PER_ROW = 3

export function normalizeLabelPerRow(value) {
  const n = Number(value)
  return PRODUCT_LABEL_PER_ROW_OPTIONS.includes(n) ? n : DEFAULT_PRODUCT_LABEL_PER_ROW
}

/**
 * @param {import('vue-router').Router} router
 * @param {Array<object>} items
 * @param {{ copies?: number, perRow?: number, autoPrint?: boolean }} [opts]
 */
export function openProductLabelPrintPreview(router, items = [], opts = {}) {
  const list = (Array.isArray(items) ? items : [])
    .map((item) => normalizeLabelItem(item))
    .filter((item) => item.code)
  if (!list.length) {
    message.warning('请先选择有编码的产品/物料')
    return { ok: false }
  }
  const copies = Math.min(99, Math.max(1, Number(opts.copies) || 1))
  const perRow = normalizeLabelPerRow(opts.perRow)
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
    console.error('[productLabelPrint] save failed', err)
    message.error('无法打开打印预览')
    return { ok: false }
  }
  const { href } = router.resolve({
    name: PRODUCT_LABEL_PRINT_ROUTE_NAME,
    query: { token },
  })
  const win = window.open(href, '_blank')
  if (!win) {
    message.warning('浏览器拦截了新窗口，请允许弹窗后重试')
    return { ok: false }
  }
  return { ok: true, href }
}

export function loadProductLabelPrintPayload(token) {
  if (!token) return null
  try {
    const raw = sessionStorage.getItem(`${STORAGE_PREFIX}${token}`)
    if (!raw) return null
    return JSON.parse(raw)
  } catch {
    return null
  }
}

function normalizeLabelItem(item) {
  const code = String(item?.code || item?.itemCode || '').trim()
  return {
    id: item?.id || code,
    code,
    name: String(item?.name || item?.itemName || '').trim(),
    specModel: String(item?.specModel || item?.spec || '').trim(),
    material: String(item?.material || '').trim(),
    barcodeType: String(item?.barcodeType || '').trim(),
    inventoryUnit: String(item?.inventoryUnit || item?.stockUnit || item?.unit || '').trim(),
  }
}
