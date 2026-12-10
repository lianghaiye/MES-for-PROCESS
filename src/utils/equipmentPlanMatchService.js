/**
 * 设备维保方案匹配 / 试算
 * 优先级：单设备 > 设备分类 > 全局（同层取最近更新）
 */
import { EQUIPMENT_PLAN_SCOPE_TYPE, equipmentPlanMatchesDevice } from '@/mock/equipmentPlanTemplate'
import { equipmentPlanTemplateState } from '@/store/equipmentPlanTemplateStore'
import { getDeviceById, equipmentState } from '@/store/equipmentStore'

function scopeRank(scopeType) {
  if (scopeType === EQUIPMENT_PLAN_SCOPE_TYPE.SINGLE) return 3
  if (scopeType === EQUIPMENT_PLAN_SCOPE_TYPE.CATEGORY) return 2
  if (scopeType === EQUIPMENT_PLAN_SCOPE_TYPE.GLOBAL) return 1
  return 0
}

function isEnabled(row) {
  return row?.status === '启用'
}

function sortCandidates(list = []) {
  return (list || []).slice().sort((a, b) => {
    const scopeDiff = scopeRank(b.scopeType) - scopeRank(a.scopeType)
    if (scopeDiff !== 0) return scopeDiff
    return String(b.updatedAt || '').localeCompare(String(a.updatedAt || ''))
  })
}

function listEnabledByBizScope(bizScope) {
  return (equipmentPlanTemplateState.templates || []).filter(
    (t) => t.bizScope === bizScope && isEnabled(t),
  )
}

/**
 * 解析一台设备在某业务类型下的生效模板
 * @returns {{ ok: boolean, message?: string, template?: object, matchSource?: string }}
 */
export function matchEquipmentPlanTemplate({ bizScope, deviceId } = {}) {
  const scope = String(bizScope || '').trim()
  if (!scope) return { ok: false, message: '请选择业务类型' }
  const device = deviceId
    ? getDeviceById(deviceId) || (equipmentState.devices || []).find((d) => d.id === deviceId)
    : null
  if (!device) return { ok: false, message: '请选择设备' }

  const candidates = listEnabledByBizScope(scope).filter((t) =>
    equipmentPlanMatchesDevice(t, device),
  )
  if (!candidates.length) {
    return { ok: false, message: `未找到适用于该设备的已启用「${scope}」模板` }
  }
  const winner = sortCandidates(candidates)[0]
  const st = winner.scopeType || EQUIPMENT_PLAN_SCOPE_TYPE.CATEGORY
  const matchSource =
    st === EQUIPMENT_PLAN_SCOPE_TYPE.SINGLE
      ? 'single'
      : st === EQUIPMENT_PLAN_SCOPE_TYPE.CATEGORY
        ? 'category'
        : 'global'
  return { ok: true, template: winner, matchSource }
}

const MATCH_SOURCE_LABELS = {
  single: '单设备',
  category: '设备分类',
  global: '全局',
}

/**
 * 匹配试算：生效模板 + 各优先级层候选
 */
export function probeEquipmentPlanMatch(params = {}) {
  const result = matchEquipmentPlanTemplate(params)
  const { bizScope, deviceId } = params
  const device = deviceId
    ? getDeviceById(deviceId) || (equipmentState.devices || []).find((d) => d.id === deviceId)
    : null

  if (!result.ok) {
    return { ...result, layers: [], priorityTip: '', matchSourceLabel: '' }
  }

  const enabled = listEnabledByBizScope(bizScope)
  const winnerId = result.template?.id

  const byScope = (scopeType, needMatch) =>
    sortCandidates(
      enabled.filter((t) => {
        if ((t.scopeType || EQUIPMENT_PLAN_SCOPE_TYPE.CATEGORY) !== scopeType) return false
        return needMatch ? equipmentPlanMatchesDevice(t, device) : true
      }),
    )

  const layers = [
    {
      key: 'single',
      label: '单设备',
      priority: 1,
      items: byScope(EQUIPMENT_PLAN_SCOPE_TYPE.SINGLE, true),
    },
    {
      key: 'category',
      label: '设备分类',
      priority: 2,
      items: byScope(EQUIPMENT_PLAN_SCOPE_TYPE.CATEGORY, true),
    },
    {
      key: 'global',
      label: '全局',
      priority: 3,
      items: byScope(EQUIPMENT_PLAN_SCOPE_TYPE.GLOBAL, false),
    },
  ].map((layer) => ({
    ...layer,
    items: (layer.items || []).map((t) => ({
      id: t.id,
      code: t.code,
      name: t.name,
      scopeType: t.scopeType,
      status: t.status,
      updatedAt: t.updatedAt,
      isWinner: t.id === winnerId,
    })),
  }))

  return {
    ...result,
    matchSourceLabel: MATCH_SOURCE_LABELS[result.matchSource] || result.matchSource,
    priorityTip: '优先级：单设备 > 设备分类 > 全局（同层取最近更新）',
    layers,
  }
}
