/**
 * 点检/巡检执行：按指标判定方式决定录入 UI，并映射到正常/异常/待观察
 */
import { QC_TASK_RESULT } from '@/constants/qcTaskResult'
import { CHECK_ITEM_CONCLUSION } from '@/mock/equipmentSeed'
import { createDefaultEquipmentConclusionOptions } from '@/mock/equipmentPlanTemplate'
import {
  QC_FIELD_JUDGE_RULE,
  evaluateFieldAgainstStandard,
  normalizeJudgeRule,
  normalizeManualOptionItems,
} from '@/utils/qcFieldStandard'

function resultToConclusion(result) {
  if (result === QC_TASK_RESULT.FAIL || result === 'fail') return CHECK_ITEM_CONCLUSION.ABNORMAL
  if (result === QC_TASK_RESULT.PARTIAL) return CHECK_ITEM_CONCLUSION.WATCH
  return CHECK_ITEM_CONCLUSION.OK
}

/** 方案/指标字段 → 执行态判定元数据 */
export function getCheckItemJudgeMeta(item = {}) {
  const rule = normalizeJudgeRule(item.judgeRule, item.type)

  if (rule === QC_FIELD_JUDGE_RULE.MANUAL) {
    const raw = Array.isArray(item.manualOptionItems) ? item.manualOptionItems : []
    const opts = raw.length
      ? normalizeManualOptionItems(item)
      : createDefaultEquipmentConclusionOptions().map((o) => ({
          value: o.value,
          result: o.result,
          locked: o.locked,
          isDefault: o.isDefault,
        }))
    return {
      mode: 'manual',
      options: opts
        .filter((o) => o.value)
        .map((o) => ({
          label: o.value,
          value: o.value,
          conclusion: resultToConclusion(o.result),
        })),
    }
  }

  if (rule === QC_FIELD_JUDGE_RULE.RANGE) {
    return { mode: 'range', options: [] }
  }

  if (rule === QC_FIELD_JUDGE_RULE.OPTION_PASS || rule === QC_FIELD_JUDGE_RULE.EQUALS) {
    const passSet = new Set((item.passOptions || []).map((o) => String(o).trim()).filter(Boolean))
    let labels = (item.options || [])
      .map((v) => (typeof v === 'string' ? v : v?.value))
      .map((v) => String(v || '').trim())
      .filter(Boolean)
    if (!labels.length && Array.isArray(item.optionRows)) {
      labels = item.optionRows.map((r) => String(r?.value || '').trim()).filter(Boolean)
    }
    if (!labels.length) {
      labels = ['正常', '异常']
      passSet.add('正常')
    }
    return {
      mode: 'option',
      options: labels.map((label) => ({
        label,
        value: label,
        conclusion: passSet.has(label)
          ? CHECK_ITEM_CONCLUSION.OK
          : label === '待观察'
            ? CHECK_ITEM_CONCLUSION.WATCH
            : CHECK_ITEM_CONCLUSION.ABNORMAL,
      })),
    }
  }

  return { mode: 'record', options: [] }
}

/** 根据录入解析最终结论 */
export function resolveCheckItemConclusion(item = {}, draft = {}) {
  const meta = getCheckItemJudgeMeta(item)
  if (meta.mode === 'manual' || meta.mode === 'option') {
    const hit = meta.options.find((o) => o.value === draft.optionValue)
    if (hit) return hit.conclusion
    if (draft.conclusion) return draft.conclusion
    return CHECK_ITEM_CONCLUSION.OK
  }
  if (meta.mode === 'range') {
    const ev = evaluateFieldAgainstStandard(item, draft.value)
    if (ev === 'fail') return CHECK_ITEM_CONCLUSION.ABNORMAL
    if (ev === 'pass') return CHECK_ITEM_CONCLUSION.OK
    // 未录入：仍算待执行侧校验，这里先给正常占位由提交校验拦住
    return draft.conclusion || CHECK_ITEM_CONCLUSION.OK
  }
  return CHECK_ITEM_CONCLUSION.OK
}

export function emptyCheckItemDraft(item = {}) {
  const meta = getCheckItemJudgeMeta(item)
  const defaultOpt =
    meta.options.find((o) => o.conclusion === CHECK_ITEM_CONCLUSION.OK) || meta.options[0]
  return {
    optionValue: defaultOpt?.value || '',
    conclusion: defaultOpt?.conclusion || CHECK_ITEM_CONCLUSION.OK,
    value: undefined,
    note: '',
  }
}
