/**
 * 订货换算（原「订货尺寸」）：采购侧独立字段，与生产「下料尺寸」分离。
 * 支持尺寸/面积/重量，以及克·毫升·升 → 公斤；定尺外发时可默认带出下料尺寸。
 */

import {
  normalizeBlankSize,
  formatBlankSizeText,
  normalizeBlankSizeMode,
  inferBlankSizeMode,
} from '@/utils/bomBlankSize'
import { convertToFeedKg } from '@/utils/processBatchMath'
import { formatNumber } from '@/utils/numberFormat'

/** 界面列名 / 弹窗标题（字段 key 仍用 orderSize* 兼容存量） */
export const ORDER_SIZE_LABEL = '订货换算'

/** 克 / 毫升 / 升（与统一换算工具一致） */
export const ORDER_CONVERT_MASS_MODES = ['g', 'mL', 'L']

export function isOrderMassConvertMode(mode) {
  return ORDER_CONVERT_MASS_MODES.includes(String(mode || ''))
}

/** 从来源行取订货换算；未单独维护时默认用下料尺寸 */
export function pickOrderSizeFields(source = {}) {
  const blankSizeText = source.blankSizeText || ''
  const blankSize = source.blankSize || null
  const blankSizeMode = source.blankSizeMode || ''
  return {
    orderSizeText: source.orderSizeText || blankSizeText || '',
    orderSize: source.orderSize ?? blankSize ?? null,
    orderSizeMode: source.orderSizeMode || blankSizeMode || '',
  }
}

/** 列表/详情展示文案（兼容旧数据仅有 blankSizeText） */
export function displayOrderSizeText(line) {
  if (!line) return ''
  return line.orderSizeText || line.blankSizeText || ''
}

/** 是否已有订货换算（含下料尺寸回填） */
export function hasOrderSizeValue(line) {
  return Boolean(String(displayOrderSizeText(line) || '').trim())
}

/**
 * 生产计划带来的换算/尺寸：展示且不可改
 * 手工/其它来源（含计划行原先无值、后手填）：可点开填写或修改
 */
export function isOrderSizeReadonly(line) {
  if (!line) return false
  if (!hasOrderSizeValue(line)) return false
  return line.orderSizeLocked === true || line.orderSizeFromPlan === true
}

/** 合并申请行时：来源为生产计划且带值 → 锁定 */
export function resolveOrderSizeFromPlan(reqSource, line) {
  const fromPlan = String(reqSource || '').trim() === '生产计划'
  const sizeText = String(line?.orderSizeText || line?.blankSizeText || '').trim()
  return fromPlan && Boolean(sizeText)
}

/** createLineItem 等工厂：补齐订货换算默认 */
export function ensureOrderSizeDefaults(line) {
  if (!line || typeof line !== 'object') return line
  if (!line.orderSizeText && line.blankSizeText) {
    line.orderSizeText = line.blankSizeText
  }
  if (line.orderSize == null && line.blankSize != null) {
    line.orderSize = line.blankSize
  }
  if (!line.orderSizeMode && line.blankSizeMode) {
    line.orderSizeMode = line.blankSizeMode
  }
  if (line.orderSizeText == null) line.orderSizeText = ''
  if (line.orderSize === undefined) line.orderSize = null
  if (line.orderSizeMode == null) line.orderSizeMode = ''
  return line
}

/** 重量互算 / 毫升/升→公斤 展示文案 */
export function formatOrderMassConvertText({ mode, qty, density, kg, massUnit } = {}) {
  const unit = String(mode || '')
  const q = Number(qty)
  const k = Number(kg)
  if (!(q > 0) || !(k > 0) || !isOrderMassConvertMode(unit)) return ''
  const qtyText = formatNumber(q, 4, { empty: '' })
  const kgText = formatNumber(k, 4, { empty: '' })
  if (unit === 'g') {
    const mu = ['g', 'kg', 't'].includes(String(massUnit || '')) ? massUnit : 'g'
    return `${qtyText} ${mu}（折合 ${kgText} kg）`
  }
  const dens = Number(density)
  const densText = dens > 0 ? formatNumber(dens, 4, { empty: '' }) : '—'
  return `${qtyText} ${unit} × ${densText} kg/L（折合 ${kgText} kg）`
}

/**
 * 写入采购行订货换算（不改 blankSize / 不写 blankArea）
 * @param {{ mode?: string, qty?: number, density?: number, kg?: number, text?: string }} [options]
 */
export function applyOrderSizeToLine(line, size, options = {}) {
  if (!line) return line
  const mode = String(options.mode || '')

  if (isOrderMassConvertMode(mode)) {
    const qty = Number(options.qty)
    const density = options.density == null ? null : Number(options.density)
    const kg =
      options.kg != null && Number(options.kg) > 0
        ? Number(options.kg)
        : convertToFeedKg(qty, mode, density)
    const text = options.text || formatOrderMassConvertText({ mode, qty, density, kg }) || ''
    line.orderSize = {
      convertMode: mode,
      qty: qty > 0 ? qty : null,
      density: density > 0 ? density : null,
      kg: kg > 0 ? kg : null,
    }
    line.orderSizeText = text
    line.orderSizeMode = mode
    return line
  }

  const bs = normalizeBlankSize(size)
  line.orderSize = bs
  line.orderSizeText = formatBlankSizeText(bs)
  line.orderSizeMode =
    normalizeBlankSizeMode(options.mode) ||
    normalizeBlankSizeMode(line.orderSizeMode) ||
    normalizeBlankSizeMode(line.blankSizeMode) ||
    inferBlankSizeMode(line) ||
    ''
  return line
}

/** 供弹窗编辑：把订货换算映射为 blankSize / 质量换算字段 */
export function toOrderSizeModalLine(line) {
  if (!line) return null
  const mode = line.orderSizeMode || line.blankSizeMode || ''
  const raw = line.orderSize || null
  const isMass = isOrderMassConvertMode(mode) || isOrderMassConvertMode(raw?.convertMode)
  return {
    ...line,
    id: line.id,
    materialCode:
      line.productCode || line.itemCode || line.inventoryCode || line.materialCode || '',
    itemName: line.productName || line.itemName || line.inventoryName || line.materialName || '',
    blankSize: isMass ? null : raw || line.blankSize || null,
    blankSizeMode: isMass ? mode || raw?.convertMode || '' : mode,
    blankSizeText: line.orderSizeText || line.blankSizeText || '',
    orderConvert: isMass
      ? {
          mode: raw?.convertMode || mode,
          qty: raw?.qty ?? null,
          density: raw?.density ?? null,
          kg: raw?.kg ?? null,
        }
      : null,
  }
}
