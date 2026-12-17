/**
 * 储罐罐容 ↔ 批次数量量纲换算。
 * 密度单位约定：kg/L（公斤/升）。
 * 配方/入库/发货数量不读这里；仅罐容校验与液位体积展示使用。
 */

import { normalizeUnit } from '@/utils/unitCaliber'

export function isMassUnit(unit) {
  const u = normalizeUnit(unit).toLowerCase()
  return u === 'kg' || u === '公斤' || u === '千克'
}

export function isVolumeUnit(unit) {
  const u = normalizeUnit(unit)
  const lower = u.toLowerCase()
  return (
    lower === 'l' ||
    u === '升' ||
    lower === 'ml' ||
    u === '毫升' ||
    u === 'm³' ||
    lower === 'm3' ||
    u === '立方米'
  )
}

/** 统一成 L / m³ / kg；无法识别则原样返回 trim 后字符串 */
export function normalizeCapacityUnit(unit) {
  const u = normalizeUnit(unit)
  const lower = u.toLowerCase()
  if (lower === 'l' || u === '升') return 'L'
  if (lower === 'ml' || u === '毫升') return 'mL'
  if (u === 'm³' || lower === 'm3' || u === '立方米') return 'm³'
  if (isMassUnit(u)) return 'kg'
  return u
}

function volumeToLiters(qty, unit) {
  const u = normalizeCapacityUnit(unit)
  if (u === 'L') return Number(qty)
  if (u === 'mL') return Number(qty) / 1000
  if (u === 'm³') return Number(qty) * 1000
  return null
}

function litersToVolume(liters, unit) {
  const u = normalizeCapacityUnit(unit)
  if (u === 'L') return liters
  if (u === 'mL') return liters * 1000
  if (u === 'm³') return liters / 1000
  return null
}

/**
 * 把数量换算到罐容单位。
 * @returns {{ ok: true, value: number } | { ok: false, code: 'NEED_DENSITY'|'UNSUPPORTED', message: string }}
 */
export function qtyToCapacityMeasure(qty, qtyUnit, capacityUnit, density) {
  const q = Number(qty)
  if (!(q > 0)) return { ok: true, value: 0 }
  const from = normalizeCapacityUnit(qtyUnit)
  const to = normalizeCapacityUnit(capacityUnit)
  if (!to) return { ok: true, value: q }

  if (from === to) return { ok: true, value: q }

  if (isVolumeUnit(from) && isVolumeUnit(to)) {
    const liters = volumeToLiters(q, from)
    const value = litersToVolume(liters, to)
    if (value == null || !Number.isFinite(value)) {
      return { ok: false, code: 'UNSUPPORTED', message: '体积单位无法换算' }
    }
    return { ok: true, value }
  }

  if (isMassUnit(from) && isMassUnit(to)) {
    return { ok: true, value: q }
  }

  const d = Number(density)
  if (isMassUnit(from) && isVolumeUnit(to)) {
    if (!(d > 0)) {
      return {
        ok: false,
        code: 'NEED_DENSITY',
        message: '库存按重量记账，罐容是体积：请在产品信息维护密度(kg/L)，用于折算体积校验罐容',
      }
    }
    const liters = q / d
    const value = litersToVolume(liters, to)
    return { ok: true, value }
  }

  if (isVolumeUnit(from) && isMassUnit(to)) {
    if (!(d > 0)) {
      return {
        ok: false,
        code: 'NEED_DENSITY',
        message: '批次是体积、罐容是重量：请在产品信息维护密度(kg/L)',
      }
    }
    const liters = volumeToLiters(q, from)
    if (liters == null) {
      return { ok: false, code: 'UNSUPPORTED', message: '体积单位无法换算' }
    }
    return { ok: true, value: liters * d }
  }

  return {
    ok: false,
    code: 'UNSUPPORTED',
    message: `数量单位「${qtyUnit || '—'}」与罐容单位「${capacityUnit || '—'}」无法换算`,
  }
}
