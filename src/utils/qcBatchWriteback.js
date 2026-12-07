import { getQcLibraryFieldByCode } from '@/store/qcFieldLibraryStore'
import {
  BASIS_CALC_MODES,
  getBasisCalcMode,
  getBasisConcentrationUnit,
  getBasisSourceFieldCode,
} from '@/store/businessRuleStore'

function fieldCodeOf(field) {
  return String(field?.code || field?.fieldCode || '')
    .trim()
    .toUpperCase()
}

/** 以指标库当前标记为准；库里没有该项则不回写。 */
export function resolveLibraryWriteback(code) {
  const lib = getQcLibraryFieldByCode(code)
  if (!lib) return null
  const asContentBasis = Boolean(lib.asContentBasis)
  const writeBackToBatch = asContentBasis || Boolean(lib.writeBackToBatch)
  if (!writeBackToBatch) return null
  return {
    code: fieldCodeOf(lib),
    name: lib.name || code,
    unit: String(lib.unit || '').trim(),
    asContentBasis,
  }
}

function collectTaskFields(task) {
  const fields = []
  const push = (list) => {
    ;(list || []).forEach((field) => {
      if (field) fields.push(field)
    })
  }
  push(task?.templateFields)
  ;(task?.lineItems || []).forEach((line) => push(line.templateFields))
  return fields
}

function readRawValue(task, code) {
  const target = fieldCodeOf({ code })
  for (const line of task?.lineItems || []) {
    const hit = (line.fieldValues || []).find((row) => fieldCodeOf(row) === target)
    if (hit && hit.value != null && hit.value !== '') return hit.value
    if (line.fieldMap) {
      const key = Object.keys(line.fieldMap).find((item) => fieldCodeOf({ code: item }) === target)
      if (key && line.fieldMap[key] != null && line.fieldMap[key] !== '') return line.fieldMap[key]
    }
  }
  return null
}

function toNumber(raw) {
  if (raw == null || raw === '') return null
  if (typeof raw === 'object') return null
  const n = Number(raw)
  return Number.isFinite(n) ? n : null
}

/** 页面名称跟着业务规则里的核算方式，不跟着检验项名称。 */
export function contentBasisLabel(fallback = '有效含量') {
  const mode = getBasisCalcMode()
  if (mode === BASIS_CALC_MODES.MOISTURE) return '水分'
  if (mode === BASIS_CALC_MODES.CONCENTRATION) return '浓度'
  return fallback
}

export function isConcentrationBasis() {
  return getBasisCalcMode() === BASIS_CALC_MODES.CONCENTRATION
}

export function contentBasisUnit() {
  if (isConcentrationBasis()) return getBasisConcentrationUnit()
  return '%'
}

export function contentBasisSettleLabel() {
  return `${contentBasisLabel('含量')}结算`
}

export function contentBasisMeasureLabel() {
  const name = contentBasisLabel('含量')
  const unit = contentBasisUnit()
  return unit ? `实测${name}(${unit})` : `实测${name}`
}

/** 列头里写死的「有效含量」换成当前含量依据名称。 */
export function withContentBasisTitles(columns) {
  const name = contentBasisLabel()
  const unit = contentBasisUnit()
  return (columns || []).map((col) => {
    if (!col || typeof col.title !== 'string') return col
    const title = col.title.trim()
    if (title === '有效含量') return { ...col, title: name }
    if (title === '按有效含量折算') return { ...col, title: `按${name}折算` }
    if (/^有效含量\s*\(/.test(title)) {
      return { ...col, title: unit ? `${name}(${unit})` : name }
    }
    return col
  })
}

/** 含量、水分按 0~1 存，实测大于 1 时按百分数换算。浓度存原始数。 */
export function toContentFraction(raw) {
  const n = toNumber(raw)
  if (n == null || !(n > 0)) return null
  if (isConcentrationBasis()) return n
  return Math.abs(n) <= 1 ? n : n / 100
}

/**
 * 从已完成的化验单取出回写结果。
 * contentFraction 只来自业务规则「取值检验项」；attrs 是其余「回写批次」项。
 */
export function parseQcTaskBatchWriteback(task) {
  const fields = collectTaskFields(task)
  const seen = new Set()
  let contentFraction = null
  const attrs = []
  fields.forEach((field) => {
    const code = fieldCodeOf(field)
    if (!code || seen.has(code)) return
    seen.add(code)
    const source = fieldCodeOf({ code: getBasisSourceFieldCode() })
    if (source && code === source) {
      const frac = toContentFraction(readRawValue(task, code))
      if (frac != null) contentFraction = frac
      return
    }
    const mark = resolveLibraryWriteback(code)
    if (!mark || !mark.writeBackToBatch) return
    const raw = readRawValue(task, code)
    const n = toNumber(raw)
    const text = n != null ? String(n) : raw == null ? '' : String(raw).trim()
    if (!text) return
    attrs.push({
      code,
      name: mark.name,
      value: text,
      unit: mark.unit,
    })
  })
  return { contentFraction, attrs }
}

export function formatBatchQcAttrs(batch) {
  const list = Array.isArray(batch?.qcAttrs) ? batch.qcAttrs : []
  if (!list.length) return ''
  return list
    .map((row) => {
      const name = row.name || row.code
      const unit = String(row.unit || '').trim()
      return unit ? `${name} ${row.value} ${unit}` : `${name} ${row.value}`
    })
    .join(' · ')
}

export function writebackHintText(code) {
  const source = fieldCodeOf({ code: getBasisSourceFieldCode() })
  if (source && fieldCodeOf({ code }) === source) return `回写至批次 · ${contentBasisLabel()}`
  const mark = resolveLibraryWriteback(code)
  if (!mark || !mark.writeBackToBatch) return ''
  return '回写至批次'
}

export function applyQcAttrsToBatch(batch, attrs = []) {
  if (!batch || !attrs.length) return
  const map = new Map(
    (batch.qcAttrs || []).map((row) => [String(row.code || '').toUpperCase(), row]),
  )
  attrs.forEach((row) => {
    const code = String(row.code || '').toUpperCase()
    if (!code) return
    map.set(code, { ...row, code })
  })
  batch.qcAttrs = [...map.values()]
}
