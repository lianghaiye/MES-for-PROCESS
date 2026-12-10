/**
 * 设备二维码打印：sessionStorage + 独立窗口预览打印（standalone）
 * 二维码内容 = buildDeviceQrPayload（idom 深链接），与台账预览/扫码演示一致
 */
import { message } from 'ant-design-vue'
import { buildDeviceQrPayload } from '@/mock/equipmentSeed'

const STORAGE_PREFIX = 'device-qr-print-preview:'
export const DEVICE_QR_PRINT_PATH = '/equipment/device-qr-print-preview'
export const DEVICE_QR_PRINT_ROUTE_NAME = 'equipment-device-qr-print-preview'

/** 一行可打标签数 */
export const DEVICE_QR_PER_ROW_OPTIONS = [3, 4, 5, 6]
export const DEFAULT_DEVICE_QR_PER_ROW = 3

export function normalizeDeviceQrPerRow(value) {
  const n = Number(value)
  return DEVICE_QR_PER_ROW_OPTIONS.includes(n) ? n : DEFAULT_DEVICE_QR_PER_ROW
}

/**
 * 打开设备二维码打印预览窗
 * @param {import('vue-router').Router} router
 * @param {Array<object>} devices
 * @param {{ copies?: number, perRow?: number, autoPrint?: boolean }} [opts]
 */
export function openDeviceQrPrintPreview(router, devices = [], opts = {}) {
  const list = (Array.isArray(devices) ? devices : [])
    .map((item) => normalizeDevicePrintItem(item))
    .filter((item) => item.code && item.qrPayload)
  if (!list.length) {
    message.warning('请先选择有编码的设备')
    return { ok: false }
  }
  const copies = Math.min(99, Math.max(1, Number(opts.copies) || 1))
  const perRow = normalizeDeviceQrPerRow(opts.perRow)
  const token = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
  const payload = {
    copies,
    perRow,
    items: list,
    createdAt: new Date().toISOString(),
  }
  try {
    sessionStorage.setItem(`${STORAGE_PREFIX}${token}`, JSON.stringify(payload))
  } catch (err) {
    console.error('[deviceQrPrint] save failed', err)
    message.error('无法打开打印预览')
    return { ok: false }
  }
  const query = { token }
  if (opts.autoPrint) query.autoPrint = '1'
  const { href } = router.resolve({
    name: DEVICE_QR_PRINT_ROUTE_NAME,
    query,
  })
  const win = window.open(href, '_blank')
  if (!win) {
    message.warning('浏览器拦截了新窗口，请允许弹窗后重试')
    return { ok: false }
  }
  return { ok: true, href }
}

export function loadDeviceQrPrintPayload(token) {
  if (!token) return null
  try {
    const raw = sessionStorage.getItem(`${STORAGE_PREFIX}${token}`)
    if (!raw) return null
    return JSON.parse(raw)
  } catch {
    return null
  }
}

/** 归一化打印项：编码/名称/分类/位置 + 扫码深链接 */
function normalizeDevicePrintItem(item) {
  const code = String(item?.code || '').trim()
  return {
    id: item?.id || code,
    code,
    name: String(item?.name || '').trim(),
    category: String(item?.category || '').trim(),
    serialNo: String(item?.serialNo || '').trim(),
    model: String(item?.model || '').trim(),
    workshop: String(item?.workshop || '').trim(),
    location: String(item?.location || '').trim(),
    qrPayload: buildDeviceQrPayload(code),
  }
}
