/**
 * 备件预警：只看备件台账已开预警的最低、最高库存，对照默认仓库现存量。
 * 不进入计划排产的库存预警，也不写入补货台账。
 */
import { SPARE_DEFAULT_WAREHOUSE } from '@/mock/spareRequisitionSeed'
import { equipmentSparePartState } from '@/store/equipmentSparePartStore'
import { getStockQty } from '@/store/stockStore'
import { stockState } from '@/store/stockStore'

export const SPARE_ALERT_KIND = {
  BELOW_MIN: 'below_min',
  ABOVE_MAX: 'above_max',
}

export const SPARE_ALERT_KIND_OPTIONS = [
  { value: SPARE_ALERT_KIND.BELOW_MIN, label: '超低' },
  { value: SPARE_ALERT_KIND.ABOVE_MAX, label: '超高' },
]

function finiteQty(value) {
  if (value == null || value === '') return null
  const n = Number(value)
  return Number.isFinite(n) ? n : null
}

export function spareAlertKind(part, onHand) {
  if (!part?.stockAlertEnabled || part.archived || part.status === '停用') return ''
  const qty = Number(onHand) || 0
  const min = finiteQty(part.minStockQty != null ? part.minStockQty : part.safeQty)
  const max = finiteQty(part.maxStockQty)
  if (min != null && qty <= min) return SPARE_ALERT_KIND.BELOW_MIN
  if (max != null && qty > max) return SPARE_ALERT_KIND.ABOVE_MAX
  return ''
}

export function sparePurchaseQty(part, onHand) {
  const min = finiteQty(part?.minStockQty != null ? part.minStockQty : part.safeQty)
  const qty = Number(onHand) || 0
  if (min == null) return 1
  return Math.max(min - qty, 1)
}

export function listSpareStockAlerts(filters = {}) {
  void equipmentSparePartState.parts.length
  void stockState.records.length
  const kind = String(filters.alertKind || '').trim()
  const code = String(filters.code || '').trim()
  const name = String(filters.name || '').trim()
  const spec = String(filters.spec || '').trim()
  return equipmentSparePartState.parts
    .map((part) => {
      const warehouse = part.defaultWarehouseName || SPARE_DEFAULT_WAREHOUSE
      const onHand = getStockQty(warehouse, part.code)
      const alertKind = spareAlertKind(part, onHand)
      if (!alertKind) return null
      return {
        id: part.id,
        code: part.code,
        name: part.name,
        spec: part.spec || '',
        material: part.material || '',
        unit: part.unit || '',
        warehouse,
        onHand,
        minStockQty: finiteQty(part.minStockQty != null ? part.minStockQty : part.safeQty),
        maxStockQty: finiteQty(part.maxStockQty),
        alertKind,
        purchaseQty: alertKind === SPARE_ALERT_KIND.BELOW_MIN ? sparePurchaseQty(part, onHand) : 0,
      }
    })
    .filter(Boolean)
    .filter((row) => {
      if (kind && row.alertKind !== kind) return false
      if (code && !String(row.code || '').includes(code)) return false
      if (name && !String(row.name || '').includes(name)) return false
      if (spec && !String(row.spec || '').includes(spec)) return false
      return true
    })
    .sort((a, b) => String(a.code).localeCompare(String(b.code)))
}
