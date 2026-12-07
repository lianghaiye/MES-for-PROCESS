/**
 * 入库行效期：生产日期 + 主数据保质期 → 建议失效日期；确认入库写到批次。
 */
import dayjs from 'dayjs'
import { findMasterItemByCode } from '@/utils/stockAlertDisplay'

/** @returns {number|null} 保质期天数 */
export function resolveItemShelfLifeDays(itemCode) {
  const hit = findMasterItemByCode(itemCode)
  const days = Number(hit?.item?.shelfLifeDays)
  return Number.isFinite(days) && days > 0 ? Math.round(days) : null
}

/**
 * 由生产日期 + 保质期推算失效日期（YYYY-MM-DD）。
 * @returns {string}
 */
export function calcExpiryFromShelfLife(productionDate, shelfLifeDays) {
  const day = String(productionDate || '').trim()
  const days = Number(shelfLifeDays)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return ''
  if (!Number.isFinite(days) || days <= 0) return ''
  return dayjs(day).add(Math.round(days), 'day').format('YYYY-MM-DD')
}

/**
 * 填了生产日期且尚未填失效日期时，按主数据保质期预填。
 * 已有失效日期不覆盖（避免改生产日期冲掉人工改过的效期）。
 */
export function suggestInboundLineExpiry(line) {
  if (!line) return
  const productionDate = String(line.productionDate || '').trim()
  if (!/^\d{4}-\d{2}-\d{2}$/.test(productionDate)) return
  if (String(line.expiryDate || '').trim()) return
  const days = resolveItemShelfLifeDays(line.itemCode)
  if (!days) return
  line.expiryDate = calcExpiryFromShelfLife(productionDate, days)
}
