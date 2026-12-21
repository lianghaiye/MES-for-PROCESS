import dayjs from 'dayjs'
import { getUser } from '@/utils/auth'
import { getProcessById, resolveProcessForStep } from '@/store/processConfigStore'
import {
  FORMULA_STATUS_LABEL,
  appendFormulaOperationLog,
  formatStepParams,
  listFormulas,
  reviseFormula,
  stepParamRows,
} from '@/store/processFormulaStore'
import { formatDeviceLabel, getDeviceById } from '@/store/equipmentStore'
import {
  formatDefaultOutputLabels,
  resolveDefaultOutputItemIds,
} from '@/utils/processDefaultOutputs'
import {
  assayTypeLabel,
  deriveProcessGateFromAssaySchemes,
  isFinishedAssayScheme,
  isProcessAssayScheme,
  normalizeProcessQcConfigs,
} from '@/utils/qcProcessConfig'

export const PROCESS_FORMULA_SYNC_FIELDS = [
  { key: 'params', label: '工艺参数' },
  { key: 'assays', label: '过程化验' },
  { key: 'defaultOutputs', label: '默认产出' },
  { key: 'equipment', label: '候选设备收口' },
]

function operatorName() {
  const user = getUser()
  return user?.name || user?.username || user?.realName || 'admin1'
}

function nowText() {
  return dayjs().format('YYYY-MM-DD HH:mm')
}

function numOrNull(value) {
  if (value === '' || value == null) return null
  const num = Number(value)
  return Number.isFinite(num) ? num : null
}

function cloneParams(params) {
  return (params || [])
    .filter((param) => String(param?.name || '').trim())
    .map((param) => ({
      name: String(param.name).trim(),
      unit: String(param.unit || '').trim(),
      target: numOrNull(param.target),
      min: numOrNull(param.min),
      max: numOrNull(param.max),
    }))
}

function paramSignature(params) {
  return JSON.stringify(cloneParams(params))
}

function processAssaySchemes(list) {
  return normalizeProcessQcConfigs(list || []).filter((row) => isProcessAssayScheme(row))
}

function assaySignature(list) {
  return JSON.stringify(
    processAssaySchemes(list).map((row) => ({
      assayType: row.assayType,
      bizScope: row.bizScope,
      gateMode: row.gateMode,
      allowMultiple: row.allowMultiple !== false,
    })),
  )
}

function formatAssaySchemes(list) {
  const rows = processAssaySchemes(list)
  if (!rows.length) return '—'
  return rows
    .map((row) => {
      const gate = row.gateMode === 'hard' ? '硬门禁' : '记录'
      return `${row.name || assayTypeLabel(row.assayType, row.bizScope)}（${gate}）`
    })
    .join('、')
}

function formatOutputs(ids) {
  const text = formatDefaultOutputLabels(ids)
  return !text || text === '—' ? '—' : text
}

function formatEquipment(ids) {
  const labels = (ids || [])
    .map((id) => {
      const device = getDeviceById(id)
      return device ? formatDeviceLabel(device) : id
    })
    .filter(Boolean)
  return labels.length ? labels.join('、') : '—'
}

function lineageIdOf(formula) {
  return formula?.lineageId || formula?.formulaNo || formula?.id || ''
}

function pendingOfLineage(formula) {
  const lineageId = lineageIdOf(formula)
  return (
    listFormulas().find((row) => lineageIdOf(row) === lineageId && row.status === 'pending') || null
  )
}

export function formulaStepsUsingProcess(formula, processId) {
  return (formula?.steps || [])
    .map((step, index) => ({ step, index }))
    .filter(({ step }) => resolveProcessForStep(step)?.id === processId)
}

function pruneEquipmentIds(step, process) {
  const current = Array.isArray(step?.equipmentIds)
    ? [...step.equipmentIds]
    : step?.equipmentId
      ? [step.equipmentId]
      : []
  const allowed = Array.isArray(process?.equipmentIds) ? process.equipmentIds.filter(Boolean) : []
  if (!allowed.length) return current
  const allowSet = new Set(allowed)
  return current.filter((id) => allowSet.has(id))
}

function fieldDiffs(step, process, fields) {
  const diffs = []
  if (fields.params) {
    const before = formatStepParams({ params: stepParamRows(step) })
    const after = formatStepParams({ params: cloneParams(process.params) })
    if (paramSignature(stepParamRows(step)) !== paramSignature(process.params)) {
      diffs.push({ field: 'params', label: '工艺参数', before, after })
    }
  }
  if (fields.assays) {
    const current = Array.isArray(step.assaySchemes) ? step.assaySchemes : process.qcConfigs
    if (assaySignature(current) !== assaySignature(process.qcConfigs)) {
      diffs.push({
        field: 'assays',
        label: '过程化验',
        before: formatAssaySchemes(current),
        after: formatAssaySchemes(process.qcConfigs),
      })
    }
  }
  if (fields.defaultOutputs) {
    const beforeIds = resolveDefaultOutputItemIds(step, process)
    const afterIds = Array.isArray(process.defaultOutputItemIds) ? process.defaultOutputItemIds : []
    if (JSON.stringify(beforeIds) !== JSON.stringify(afterIds)) {
      diffs.push({
        field: 'defaultOutputs',
        label: '默认产出',
        before: formatOutputs(beforeIds),
        after: formatOutputs(afterIds),
      })
    }
  }
  if (fields.equipment) {
    const beforeIds = Array.isArray(step.equipmentIds)
      ? step.equipmentIds
      : step.equipmentId
        ? [step.equipmentId]
        : []
    const afterIds = pruneEquipmentIds(step, process)
    if (JSON.stringify(beforeIds) !== JSON.stringify(afterIds)) {
      diffs.push({
        field: 'equipment',
        label: '候选设备',
        before: formatEquipment(beforeIds),
        after: formatEquipment(afterIds),
      })
    }
  }
  return diffs
}

function resolveSyncTarget(formula) {
  if (!formula) return null
  if (formula.status === 'pending') {
    return {
      source: formula,
      target: formula,
      action: 'update',
      actionText: '直接更新待发布版本',
    }
  }
  if (formula.status === 'active') {
    const pending = pendingOfLineage(formula)
    if (pending) {
      return {
        source: formula,
        target: pending,
        action: 'update-pending',
        actionText: `同步到已有待发布 ${pending.version}`,
      }
    }
    return {
      source: formula,
      target: formula,
      action: 'revise',
      actionText: '升版后同步到新的待发布版本',
    }
  }
  return null
}

export function listProcessFormulaSyncRows(processId, fields = {}) {
  const process = getProcessById(processId)
  if (!process) return []
  const selected = {
    params: fields.params !== false,
    assays: fields.assays !== false,
    defaultOutputs: fields.defaultOutputs !== false,
    equipment: fields.equipment !== false,
  }
  const seen = new Set()
  const rows = []
  listFormulas().forEach((formula) => {
    if (!formula || formula.status === 'archived') return
    const plan = resolveSyncTarget(formula)
    if (!plan) return
    const sourceSteps = formulaStepsUsingProcess(formula, processId)
    if (!sourceSteps.length) return
    const targetSteps = formulaStepsUsingProcess(plan.target, processId)
    const compareFormula = targetSteps.length ? plan.target : formula
    const compareSteps = targetSteps.length ? targetSteps : sourceSteps
    const key = `${lineageIdOf(formula)}:${compareFormula.id}`
    if (seen.has(key)) return
    seen.add(key)
    const diffs = compareSteps.flatMap(({ step }) =>
      fieldDiffs(step, process, selected).map((diff) => ({
        ...diff,
        stepNo: step.stepNo,
        stepName: step.name,
      })),
    )
    rows.push({
      key: compareFormula.id,
      formulaId: formula.id,
      targetId: compareFormula.id,
      formulaNo: formula.formulaNo,
      name: formula.name,
      version: compareFormula.version,
      status: compareFormula.status,
      statusLabel: FORMULA_STATUS_LABEL[compareFormula.status] || compareFormula.status,
      targetVersion: compareFormula.version,
      action: plan.action,
      actionText: plan.actionText,
      stepText: compareSteps.map(({ step }) => `${step.stepNo} ${step.name}`).join('、'),
      diffs,
      hasDiff: diffs.length > 0,
    })
  })
  return rows
}

function applyFieldsToStep(step, process, fields) {
  if (fields.params) {
    step.params = cloneParams(process.params)
  }
  if (fields.assays) {
    const finished = (Array.isArray(step.assaySchemes) ? step.assaySchemes : []).filter((row) =>
      isFinishedAssayScheme(row),
    )
    step.assaySchemes = [...processAssaySchemes(process.qcConfigs), ...finished]
    step.gateMode = deriveProcessGateFromAssaySchemes(step.assaySchemes)
  }
  if (fields.defaultOutputs) {
    step.defaultOutputItemIds = Array.isArray(process.defaultOutputItemIds)
      ? [...process.defaultOutputItemIds]
      : []
  }
  if (fields.equipment) {
    const nextIds = pruneEquipmentIds(step, process)
    step.equipmentIds = nextIds
    step.equipmentId = nextIds[0] || ''
  }
}

export function applyProcessFormulaSync(processId, formulaIds, fields = {}) {
  const process = getProcessById(processId)
  if (!process) return { ok: false, message: '工序不存在' }
  const selectedFields = {
    params: Boolean(fields.params),
    assays: Boolean(fields.assays),
    defaultOutputs: Boolean(fields.defaultOutputs),
    equipment: Boolean(fields.equipment),
  }
  if (!Object.values(selectedFields).some(Boolean)) {
    return { ok: false, message: '请选择要替换的内容' }
  }
  const ids = [...new Set((formulaIds || []).filter(Boolean))]
  if (!ids.length) return { ok: false, message: '请选择要同步的配方' }

  const rows = listProcessFormulaSyncRows(processId, selectedFields)
  const chosen = rows.filter(
    (row) => (ids.includes(row.formulaId) || ids.includes(row.targetId)) && row.hasDiff,
  )
  if (!chosen.length) return { ok: false, message: '所选配方没有可替换的差异' }

  const fieldText = PROCESS_FORMULA_SYNC_FIELDS.filter((item) => selectedFields[item.key])
    .map((item) => item.label)
    .join('、')
  const results = []
  chosen.forEach((row) => {
    let target = listFormulas().find((item) => item.id === row.targetId)
    if (row.action === 'revise') {
      try {
        target = reviseFormula(row.formulaId)
      } catch (err) {
        results.push({
          ok: false,
          formulaNo: row.formulaNo,
          message: err?.message || '升版失败',
        })
        return
      }
    } else if (row.action === 'update-pending') {
      target = listFormulas().find((item) => item.id === row.targetId)
    }
    if (!target) {
      results.push({ ok: false, formulaNo: row.formulaNo, message: '配方不存在' })
      return
    }
    if (target.status !== 'pending') {
      results.push({ ok: false, formulaNo: row.formulaNo, message: '只能写入待发布配方' })
      return
    }
    const steps = formulaStepsUsingProcess(target, processId)
    if (!steps.length) {
      results.push({
        ok: false,
        formulaNo: row.formulaNo,
        message: `${target.version} 没有使用这道工序`,
      })
      return
    }
    steps.forEach(({ step }) => applyFieldsToStep(step, process, selectedFields))
    target.updater = operatorName()
    target.updatedAt = nowText()
    appendFormulaOperationLog(target, '同步工序', `${process.name}：${fieldText}`)
    results.push({
      ok: true,
      formulaNo: target.formulaNo,
      version: target.version,
      revised: row.action === 'revise',
    })
  })

  const okRows = results.filter((item) => item.ok)
  const failRows = results.filter((item) => !item.ok)
  if (!okRows.length) {
    return { ok: false, message: failRows[0]?.message || '同步失败', results }
  }
  return {
    ok: true,
    count: okRows.length,
    revised: okRows.filter((item) => item.revised).length,
    failed: failRows,
    results,
  }
}
