import { findProcessItem, listProcessItems } from '@/store/materialBatchStore'
import { materialInfoState } from '@/store/materialInfoStore'
import { productInfoState } from '@/store/productInfoStore'

export function normalizeDefaultOutputItemIds(list) {
  if (!Array.isArray(list)) return []
  const seen = new Set()
  const result = []
  list.forEach((raw) => {
    const id = String(raw || '').trim()
    if (!id || seen.has(id)) return
    seen.add(id)
    result.push(id)
  })
  return result
}

/** 阶段有选定产出用阶段；未配或空数组回落工序默认 */
export function resolveDefaultOutputItemIds(step, process) {
  const fromStep = normalizeDefaultOutputItemIds(step?.defaultOutputItemIds)
  if (fromStep.length) return fromStep
  if (Array.isArray(step?.defaultOutputs) && step.defaultOutputs.length) {
    return normalizeDefaultOutputItemIds(step.defaultOutputs.map((row) => row?.itemId || row?.id))
  }
  return normalizeDefaultOutputItemIds(process?.defaultOutputItemIds)
}

export function resolveProcessItemProfile(itemId) {
  const id = String(itemId || '').trim()
  if (!id) return null
  const product = (productInfoState.products || []).find((row) => row.id === id || row.code === id)
  if (product) return product
  const material = (materialInfoState.materials || []).find(
    (row) => row.id === id || row.code === id,
  )
  if (material) return material
  return findProcessItem(id)
}

export function defaultOutputItemLabel(itemId) {
  const item = resolveProcessItemProfile(itemId)
  if (!item) return String(itemId || '').trim() || '—'
  const text = `${item.code || ''} ${item.name || ''}`.trim()
  return text || String(itemId)
}

export function formatDefaultOutputLabels(itemIds) {
  const ids = normalizeDefaultOutputItemIds(itemIds)
  if (!ids.length) return '—'
  return ids.map((id) => defaultOutputItemLabel(id)).join('、')
}

export function listDefaultOutputSelectOptions() {
  const seen = new Set()
  const options = []
  const push = (row) => {
    const id = String(row?.id || '').trim()
    if (!id || seen.has(id)) return
    seen.add(id)
    const code = String(row.code || '').trim()
    const name = String(row.name || '').trim()
    options.push({
      value: id,
      label: `${code} ${name}`.trim() || id,
    })
  }
  ;(productInfoState.products || []).forEach(push)
  ;(materialInfoState.materials || []).forEach(push)
  listProcessItems().forEach(push)
  return options
}

export function snapshotDefaultOutputs(itemIds) {
  return normalizeDefaultOutputItemIds(itemIds).map((itemId) => {
    const item = resolveProcessItemProfile(itemId)
    return {
      itemId,
      itemCode: item?.code || itemId,
      itemName: item?.name || '',
      unit: item?.inventoryUnit || item?.unit || '',
    }
  })
}

/** 发起过程化验时的候选物料：有默认产出用默认产出，否则回落指令主产品 */
export function assayItemCandidatesForStep(step, process, fallbackItemId) {
  const ids = resolveDefaultOutputItemIds(step, process)
  if (ids.length) {
    return snapshotDefaultOutputs(ids)
  }
  const fallback = String(fallbackItemId || '').trim()
  if (!fallback) return []
  return snapshotDefaultOutputs([fallback])
}

export function recordAssayItemKey(record, task) {
  return String(record?.itemId || task?.itemId || record?.itemCode || task?.itemCode || '').trim()
}
