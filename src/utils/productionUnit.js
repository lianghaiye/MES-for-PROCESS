/**
 * 生产侧单位：主产品/物料主单位为账本尺子；同量纲可换算，跨质量/体积不自动换。
 */
import { convertMassUnits, convertVolumeUnits } from '@/utils/metalWeightCalc'

const UNIT_ALIASES = {
  吨: 't',
  公斤: 'kg',
  千克: 'kg',
  克: 'g',
  升: 'L',
  毫升: 'mL',
  ml: 'mL',
  l: 'L',
  立方米: 'm3',
  'm³': 'm3',
}

export function normalizeProductionUnit(unit) {
  const raw = String(unit || '').trim()
  if (!raw) return ''
  return UNIT_ALIASES[raw] || raw
}

export function sameProductionUnit(left, right) {
  const a = normalizeProductionUnit(left).toLowerCase()
  const b = normalizeProductionUnit(right).toLowerCase()
  return Boolean(a) && a === b
}

/** 同量纲换算；无法换算返回 null */
export function convertCompatibleUnits(qty, fromUnit, toUnit) {
  const from = normalizeProductionUnit(fromUnit)
  const to = normalizeProductionUnit(toUnit)
  if (!(Number(qty) >= 0) || !Number.isFinite(Number(qty))) return null
  if (!from || !to) return null
  if (sameProductionUnit(from, to)) return Number(qty)
  const mass = convertMassUnits(qty, from, to)
  if (mass != null) return mass
  return convertVolumeUnits(qty, from, to)
}

export function unitsComparable(left, right) {
  if (sameProductionUnit(left, right)) return true
  return convertCompatibleUnits(1, left, right) != null
}

/**
 * 把数量换到目标单位后再比较大小。
 * @returns {{ ok: boolean, qty?: number, message?: string }}
 */
export function qtyInUnit(qty, fromUnit, toUnit) {
  if (sameProductionUnit(fromUnit, toUnit)) {
    return { ok: true, qty: Number(qty) }
  }
  const converted = convertCompatibleUnits(qty, fromUnit, toUnit)
  if (converted == null) {
    return {
      ok: false,
      message: `单位「${fromUnit || '—'}」与「${toUnit || '—'}」无法换算`,
    }
  }
  return { ok: true, qty: converted }
}

export function formatQtyWithUnit(qty, unit, formatQty = (n) => n) {
  if (qty == null || qty === '') return '—'
  const text = typeof formatQty === 'function' ? formatQty(qty) : String(qty)
  const u = String(unit || '').trim()
  return u ? `${text} ${u}` : String(text)
}
