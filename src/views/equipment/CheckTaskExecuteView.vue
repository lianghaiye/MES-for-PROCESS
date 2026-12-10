<template>
  <FormCreateShell page-mode :title="pageTitle" @cancel="goBack">
    <template #footer>
      <a-button @click="goBack">取消</a-button>
      <a-button
        type="primary"
        :loading="saving"
        :disabled="!line || alreadyDone"
        @click="handleSubmit"
      >
        提交
      </a-button>
    </template>

    <a-skeleton v-if="loading" active :paragraph="{ rows: 8 }" />
    <a-result v-else-if="!line" status="warning" title="明细不存在或已删除">
      <template #extra>
        <a-button type="primary" @click="goBack">返回列表</a-button>
      </template>
    </a-result>
    <template v-else>
      <div class="section-card">
        <div class="section-title">基本信息</div>
        <div class="basic-panel">
          <a-row :gutter="[24, 8]">
            <a-col :span="8">
              <span class="info-label">工单号：</span>
              <span class="info-value">{{ line.orderNo || '—' }}</span>
            </a-col>
            <a-col :span="8">
              <span class="info-label">设备：</span>
              <span class="info-value">{{ line.deviceCode }} {{ line.deviceName }}</span>
            </a-col>
            <a-col :span="8">
              <span class="info-label">方案：</span>
              <span class="info-value">{{ line.standardName || '—' }}</span>
            </a-col>
            <a-col :span="8">
              <span class="info-label">计划日期：</span>
              <span class="info-value">{{ line.planDate || '—' }}</span>
            </a-col>
            <a-col :span="8">
              <span class="info-label">派工：</span>
              <span class="info-value">{{ assignHint || '—' }}</span>
            </a-col>
            <a-col :span="8">
              <span class="info-label">执行状态：</span>
              <a-tag :color="lineStatusColor(line.status)">{{ line.status }}</a-tag>
            </a-col>
            <a-col v-if="line.routeName" :span="8">
              <span class="info-label">巡检路线：</span>
              <span class="info-value">{{ line.routeName }}</span>
            </a-col>
            <a-col v-if="line.routeStopSeq" :span="8">
              <span class="info-label">站点：</span>
              <span class="info-value">
                {{ line.routeStopSeq }}/{{ line.routeStopCount || '—' }}
              </span>
            </a-col>
          </a-row>
        </div>
      </div>

      <div v-if="alreadyDone" class="section-card">
        <a-alert type="info" show-icon message="该明细已执行，仅可查看结果" />
        <div class="inspect-fields-grid result-grid">
          <div
            v-for="record in line.results || []"
            :key="record.itemId || record.name"
            class="inspect-field-card"
            :class="{
              'is-pass': conclusionText(record) === CHECK_ITEM_CONCLUSION.OK,
              'is-fail': conclusionText(record) === CHECK_ITEM_CONCLUSION.ABNORMAL,
              'is-watch': conclusionText(record) === CHECK_ITEM_CONCLUSION.WATCH,
            }"
          >
            <div class="inspect-field-head">
              <div class="inspect-field-title">{{ record.name }}</div>
              <a-tag :color="conclusionColor(record)" class="judge-tag">
                {{ conclusionText(record) }}
              </a-tag>
            </div>
            <div class="inspect-field-standard">合格标准：{{ record.standard || '—' }}</div>
            <div class="result-meta">
              <span
                >实测：{{ record.value != null && record.value !== '' ? record.value : '—' }}</span
              >
              <span>说明：{{ record.note || '—' }}</span>
            </div>
          </div>
        </div>

        <div class="line-sheet-section line-conclusion-section">
          <div class="line-conclusion-head">
            <div class="line-conclusion-left">
              <div class="line-sheet-title">整单结论</div>
              <div class="line-conclusion-hint">{{ sheetConclusionHint }}</div>
            </div>
            <div class="line-conclusion-right">
              <div
                class="auto-conclusion-box"
                :class="{
                  'is-pass': line.status === INSPECTION_TASK_STATUS.DONE,
                  'is-fail': line.status === INSPECTION_TASK_STATUS.ABNORMAL,
                  'is-watch': line.status === INSPECTION_TASK_STATUS.WATCH,
                }"
              >
                <a-tag :color="lineStatusColor(line.status)">{{ doneSheetConclusionLabel }}</a-tag>
                <span class="auto-conclusion-text">已按检查项结论自动汇总</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div v-else class="section-card">
        <div class="section-title">填写{{ bizLabel }}结果</div>

        <div class="fill-meta">
          <div class="meta-row">
            <span class="meta-label required">执行人</span>
            <WorkOrderOwnerSelect
              v-model="executors"
              multiple
              size="small"
              class="meta-control-owner"
              placeholder="默认带出任务派工对象，可多选"
            />
          </div>
          <div class="meta-row meta-remark">
            <span class="meta-label">整体备注</span>
            <a-textarea
              v-model:value="remark"
              :rows="2"
              size="small"
              class="meta-control meta-control-textarea"
              allow-clear
              placeholder="选填"
            />
          </div>
        </div>

        <!-- 打卡型站点：不强制填检查项 -->
        <div v-if="isQuickCheckin" class="quick-checkin">
          <a-alert
            type="info"
            show-icon
            message="本站为打卡型：目视正常可直接标记；发现异常请登记说明（可选转维修）。"
            style="margin-bottom: 12px"
          />
          <div class="quick-actions">
            <a-radio-group v-model:value="quickConclusion" size="middle" button-style="solid">
              <a-radio-button :value="CHECK_ITEM_CONCLUSION.OK">标记正常</a-radio-button>
              <a-radio-button :value="CHECK_ITEM_CONCLUSION.ABNORMAL">登记异常</a-radio-button>
            </a-radio-group>
          </div>
          <div v-if="quickConclusion === CHECK_ITEM_CONCLUSION.ABNORMAL" class="quick-abnormal">
            <a-textarea
              v-model:value="quickNote"
              :rows="3"
              size="small"
              placeholder="异常现象说明（必填）"
              style="width: 100%; margin-top: 12px"
            />
            <div class="abnormal-actions" style="margin-top: 12px">
              <div class="abnormal-actions-label">异常处置</div>
              <a-radio-group v-model:value="disposition" size="small" class="disposition-radios">
                <a-radio value="repair">生成维修工单</a-radio>
                <a-radio value="watch">待观察（不转维修）</a-radio>
              </a-radio-group>
              <template v-if="disposition === 'repair'">
                <a-checkbox v-model:checked="affectProduction">影响生产</a-checkbox>
                <a-checkbox v-model:checked="severeAbnormal">严重异常（设备改「故障」）</a-checkbox>
              </template>
            </div>
          </div>
        </div>

        <div v-else class="line-sheet-section">
          <div class="line-sheet-title">检验项目</div>
          <div v-if="items.length" class="inspect-fields-grid">
            <div
              v-for="item in items"
              :key="item.id"
              class="inspect-field-card"
              :class="{
                'is-pass': results[item.id]?.conclusion === CHECK_ITEM_CONCLUSION.OK,
                'is-fail': results[item.id]?.conclusion === CHECK_ITEM_CONCLUSION.ABNORMAL,
                'is-watch': results[item.id]?.conclusion === CHECK_ITEM_CONCLUSION.WATCH,
              }"
            >
              <div class="inspect-field-head">
                <div class="inspect-field-title">
                  <span v-if="item.required" class="req">*</span>
                  {{ item.name }}
                </div>
                <a-tag
                  v-if="results[item.id]?.conclusion === CHECK_ITEM_CONCLUSION.OK"
                  color="success"
                  class="judge-tag"
                >
                  {{ results[item.id].conclusion }}
                </a-tag>
                <a-tag
                  v-else-if="results[item.id]?.conclusion === CHECK_ITEM_CONCLUSION.ABNORMAL"
                  color="error"
                  class="judge-tag"
                >
                  {{ results[item.id].conclusion }}
                </a-tag>
                <a-tag
                  v-else-if="results[item.id]?.conclusion === CHECK_ITEM_CONCLUSION.WATCH"
                  color="warning"
                  class="judge-tag"
                >
                  {{ results[item.id].conclusion }}
                </a-tag>
                <span v-else class="judge-placeholder">待判定</span>
              </div>
              <div class="inspect-field-standard">
                合格标准：{{ item.standard || item.standardText || '未设置（仅记录实测值）' }}
              </div>

              <template
                v-if="judgeMeta(item).mode === 'manual' || judgeMeta(item).mode === 'option'"
              >
                <div class="field-input-wrap">
                  <a-select
                    v-model:value="results[item.id].optionValue"
                    size="middle"
                    allow-clear
                    :placeholder="`请选择${item.name}`"
                    :options="
                      judgeMeta(item).options.map((o) => ({ label: o.label, value: o.value }))
                    "
                    style="flex: 1; min-width: 0"
                    @change="() => syncConclusion(item)"
                  />
                </div>
              </template>
              <template v-else-if="judgeMeta(item).mode === 'range' || item.checkType === '数值'">
                <div class="field-input-wrap">
                  <a-input-number
                    v-model:value="results[item.id].value"
                    size="middle"
                    placeholder="请输入实测值"
                    style="flex: 1; min-width: 0"
                    @change="() => syncConclusion(item)"
                  />
                  <span v-if="item.unit" class="unit-affix">{{ item.unit }}</span>
                </div>
              </template>
              <div v-else class="muted-record">仅记录说明</div>

              <div class="choice-fill-row">
                <span class="fill-label">说明</span>
                <a-input
                  v-model:value="results[item.id].note"
                  size="middle"
                  allow-clear
                  style="flex: 1; min-width: 0"
                  :placeholder="notePlaceholder(results[item.id]?.conclusion)"
                />
              </div>
            </div>
          </div>
          <div v-else class="muted">该方案未配置检验项目</div>

          <div class="line-sheet-section line-conclusion-section">
            <div class="line-conclusion-head">
              <div class="line-conclusion-left">
                <div class="line-sheet-title">整单结论</div>
                <div class="line-conclusion-hint">{{ sheetConclusionHint }}</div>
              </div>
              <div class="line-conclusion-right">
                <div
                  class="auto-conclusion-box"
                  :class="{
                    'is-pass': sheetConclusion.status === 'ok',
                    'is-fail': sheetConclusion.status === 'abnormal',
                    'is-watch': sheetConclusion.status === 'watch',
                    'is-pending': sheetConclusion.status === 'pending',
                  }"
                >
                  <a-tag v-if="sheetConclusion.status === 'ok'" color="success">正常</a-tag>
                  <a-tag v-else-if="sheetConclusion.status === 'abnormal'" color="error"
                    >异常</a-tag
                  >
                  <a-tag v-else-if="sheetConclusion.status === 'watch'" color="warning"
                    >待观察</a-tag
                  >
                  <a-tag v-else color="default">待判定</a-tag>
                  <span class="auto-conclusion-text">{{ sheetConclusion.reason }}</span>
                </div>
              </div>
            </div>

            <div v-if="hasAbnormal" class="abnormal-actions">
              <div class="abnormal-actions-label">异常处置</div>
              <a-radio-group v-model:value="disposition" size="small" class="disposition-radios">
                <a-radio value="repair">生成维修工单</a-radio>
                <a-radio value="watch">待观察（不转维修）</a-radio>
              </a-radio-group>
              <template v-if="disposition === 'repair'">
                <a-checkbox v-model:checked="affectProduction">影响生产</a-checkbox>
                <a-checkbox v-model:checked="severeAbnormal">严重异常（设备改「故障」）</a-checkbox>
              </template>
              <div class="hint">
                「生成维修工单」与「待观察」互斥。选待观察：整单按待观察闭环，不转维修、不改设备状态。
              </div>
            </div>
          </div>
        </div>
      </div>
    </template>
  </FormCreateShell>
</template>

<script setup>
import { computed, reactive, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { message } from 'ant-design-vue'
import FormCreateShell from '@/components/FormCreateShell.vue'
import { useFormCreatePage } from '@/composables/useFormCreatePage'
import {
  CHECK_ITEM_CONCLUSION,
  INSPECTION_TASK_STATUS,
  SCHEDULE_ASSIGN_TYPE,
} from '@/mock/equipmentSeed'
import {
  equipmentState,
  executeInspectionTask,
  getCheckOrderLineById,
  resolveStandardItems,
} from '@/store/equipmentStore'
import { getEmployeeGroupById } from '@/store/employeeGroupStore'
import { getEquipmentPlanTemplateById } from '@/store/equipmentPlanTemplateStore'
import { planTemplateToLegacyStandard } from '@/mock/equipmentPlanTemplate'
import {
  emptyCheckItemDraft,
  getCheckItemJudgeMeta,
  resolveCheckItemConclusion,
} from '@/utils/equipmentCheckJudge'
import {
  QC_TEMPLATE_SHEET_PASS_RULE,
  normalizeSheetPassRule,
  sheetPassRuleLabel,
} from '@/utils/qcTemplateSheetPass'
import WorkOrderOwnerSelect from '@/views/production/components/WorkOrderOwnerSelect.vue'

const route = useRoute()
const bizLabel = computed(() => route.meta?.bizLabel || '点检')
const listPath = computed(() => route.meta?.listPath || '/equipment/inspection-tasks')
const { goBack } = useFormCreatePage(() => listPath.value)

const loading = ref(true)
const saving = ref(false)
const line = ref(null)
const executors = ref([])
const remark = ref('')
/** repair | watch —— 与生成维修互斥 */
const disposition = ref('repair')
const affectProduction = ref(false)
const severeAbnormal = ref(false)
const results = reactive({})
const judgeCache = new Map()
const quickConclusion = ref(CHECK_ITEM_CONCLUSION.OK)
const quickNote = ref('')

const pageTitle = computed(() => `执行${bizLabel.value}`)
const alreadyDone = computed(
  () => line.value && line.value.status !== INSPECTION_TASK_STATUS.PENDING,
)
/** 巡检路线打卡站：不强制填检查项 */
const isQuickCheckin = computed(
  () =>
    !!line.value?.routeId &&
    line.value?.requireCheckItems !== true &&
    line.value?.status === INSPECTION_TASK_STATUS.PENDING,
)

const planTemplate = computed(() => {
  const id = line.value?.standardId
  return id ? getEquipmentPlanTemplateById(id) : null
})

const items = computed(() => {
  const id = line.value?.standardId
  if (!id) return []
  const fromPlan = planTemplateToLegacyStandard(planTemplate.value)
  return resolveStandardItems(fromPlan || { id })
})

const sheetPassRule = computed(() => normalizeSheetPassRule(planTemplate.value?.sheetPassRule))

const sheetConclusionHint = computed(() => {
  const rule = sheetPassRule.value
  const label = sheetPassRuleLabel(rule)
    .replace(/合格/g, '正常')
    .replace(/不合格/g, '异常')
  if (rule === QC_TEMPLATE_SHEET_PASS_RULE.KEY_FIELDS) {
    return `整单规则为「${label}」：无需手选，系统按关键项结论自动汇总为正常/待观察/异常；单项异常即可处置下游。`
  }
  if (rule === QC_TEMPLATE_SHEET_PASS_RULE.ALL_PASS) {
    return `整单规则为「${label}」：无需手选，系统根据检查项结论自动汇总为正常/待观察/异常；单项异常即可处置下游。`
  }
  return `无需手选，系统根据检查项结论自动汇总为正常/待观察/异常；单项异常即可处置下游（不因整单结论拦截）。`
})

const doneSheetConclusionLabel = computed(() => {
  const row = line.value
  if (!row) return '—'
  if (row.sheetConclusion) return row.sheetConclusion
  const status = row.status
  if (status === INSPECTION_TASK_STATUS.ABNORMAL) return CHECK_ITEM_CONCLUSION.ABNORMAL
  if (status === INSPECTION_TASK_STATUS.WATCH) return CHECK_ITEM_CONCLUSION.WATCH
  if (status === INSPECTION_TASK_STATUS.DONE) return CHECK_ITEM_CONCLUSION.OK
  return status || '—'
})

const assignHint = computed(() => {
  const order = line.value?._order
  if (!order) return ''
  if (order.assignType === SCHEDULE_ASSIGN_TYPE.GROUP) {
    return order.groupName ? `班组：${order.groupName}` : '班组'
  }
  if (order.assignType === SCHEDULE_ASSIGN_TYPE.DEVICE_OWNER) {
    return order.executor ? `设备负责人：${order.executor}` : '设备负责人'
  }
  return order.executor ? `人员：${order.executor}` : ''
})

const hasAbnormal = computed(() =>
  Object.values(results).some((r) => r?.conclusion === CHECK_ITEM_CONCLUSION.ABNORMAL),
)

/** 参与整单汇总的检查项（关键项规则时仅关键项） */
const sheetJudgeItems = computed(() => {
  const list = items.value || []
  if (sheetPassRule.value === QC_TEMPLATE_SHEET_PASS_RULE.KEY_FIELDS) {
    const keys = list.filter((it) => it.keyForSheetPass)
    return keys.length ? keys : list
  }
  return list
})

function isItemFilled(item) {
  const draft = results[item.id]
  if (!draft) return false
  const meta = judgeMeta(item)
  if (meta.mode === 'range' || item.checkType === '数值') {
    return draft.value !== undefined && draft.value !== null && draft.value !== ''
  }
  if (meta.mode === 'manual' || meta.mode === 'option') {
    return !!String(draft.optionValue || '').trim()
  }
  return true
}

const sheetConclusion = computed(() => {
  const judgeItems = sheetJudgeItems.value
  if (!judgeItems.length) {
    return { status: 'pending', reason: '暂无检查项，结论待判定' }
  }
  const incomplete = judgeItems.filter((it) => it.required !== false && !isItemFilled(it))
  if (incomplete.length) {
    return {
      status: 'pending',
      reason: `检查项尚未全部录入完成，结论待自动判定（缺 ${incomplete.length} 项）`,
    }
  }
  const conclusions = judgeItems.map((it) => resolveCheckItemConclusion(it, results[it.id] || {}))
  if (conclusions.some((c) => c === CHECK_ITEM_CONCLUSION.ABNORMAL)) {
    return {
      status: 'abnormal',
      reason: '存在异常项，整单自动判定为「异常」；可在下方选择异常处置',
    }
  }
  if (conclusions.some((c) => c === CHECK_ITEM_CONCLUSION.WATCH)) {
    return {
      status: 'watch',
      reason: '存在待观察项，整单自动判定为「待观察」',
    }
  }
  return {
    status: 'ok',
    reason: '检查项均正常，整单自动判定为「正常」',
  }
})

function splitNames(text) {
  return String(text || '')
    .split(/[,，、;；]+/)
    .map((s) => s.trim())
    .filter(Boolean)
}

function defaultExecutorsFromLine(row) {
  if (!row) return []
  const order = row._order || {}
  if (order.assignType === SCHEDULE_ASSIGN_TYPE.GROUP) {
    const group = order.groupId ? getEmployeeGroupById(order.groupId) : null
    const workers = (group?.workers || []).map((w) => w.name).filter(Boolean)
    if (workers.length) return workers
    if (order.executor) return splitNames(order.executor)
    return []
  }
  if (row.executor) return splitNames(row.executor)
  if (order.executor) return splitNames(order.executor)
  return []
}

function judgeMeta(item) {
  const key = item?.id || item?.code || ''
  if (key && judgeCache.has(key)) return judgeCache.get(key)
  const meta = getCheckItemJudgeMeta(item)
  if (key) judgeCache.set(key, meta)
  return meta
}

function syncConclusion(item) {
  const draft = results[item.id]
  if (!draft) return
  draft.conclusion = resolveCheckItemConclusion(item, draft)
}

function notePlaceholder(conclusion) {
  if (conclusion === CHECK_ITEM_CONCLUSION.ABNORMAL) return '异常现象说明（必填）'
  if (conclusion === CHECK_ITEM_CONCLUSION.WATCH) return '待观察说明（必填）'
  return '备注'
}

function lineStatusColor(status) {
  if (status === INSPECTION_TASK_STATUS.DONE) return 'success'
  if (status === INSPECTION_TASK_STATUS.ABNORMAL) return 'error'
  if (status === INSPECTION_TASK_STATUS.WATCH) return 'warning'
  return 'processing'
}

function conclusionText(record) {
  if (record.conclusion) return record.conclusion
  return record.ok === false ? CHECK_ITEM_CONCLUSION.ABNORMAL : CHECK_ITEM_CONCLUSION.OK
}

function conclusionColor(record) {
  const c = conclusionText(record)
  if (c === CHECK_ITEM_CONCLUSION.ABNORMAL) return 'error'
  if (c === CHECK_ITEM_CONCLUSION.WATCH) return 'warning'
  return 'success'
}

function resetForm() {
  executors.value = defaultExecutorsFromLine(line.value)
  remark.value = ''
  disposition.value = 'repair'
  affectProduction.value = false
  severeAbnormal.value = false
  judgeCache.clear()
  Object.keys(results).forEach((k) => delete results[k])
  items.value.forEach((item) => {
    results[item.id] = emptyCheckItemDraft(item)
  })
}

function loadLine() {
  loading.value = true
  void equipmentState.inspectionTasks.length
  const id = String(route.params.lineId || '').trim()
  line.value = id ? getCheckOrderLineById(id) : null
  loading.value = false
  if (line.value && line.value.status === INSPECTION_TASK_STATUS.PENDING) {
    resetForm()
  }
}

watch(
  () => [route.params.lineId, equipmentState.inspectionTasks.length],
  () => loadLine(),
  { immediate: true },
)

watch(
  items,
  (list) => {
    if (alreadyDone.value) return
    judgeCache.clear()
    ;(list || []).forEach((item) => {
      if (!results[item.id]) {
        results[item.id] = emptyCheckItemDraft(item)
      }
    })
  },
  { immediate: true },
)

watch(hasAbnormal, (v) => {
  if (!v) {
    disposition.value = 'repair'
    affectProduction.value = false
    severeAbnormal.value = false
  } else if (!disposition.value) {
    disposition.value = 'repair'
  }
})

watch(disposition, (v) => {
  if (v !== 'repair') {
    affectProduction.value = false
    severeAbnormal.value = false
  }
})

async function handleSubmit() {
  if (!line.value) return
  const names = (executors.value || []).map((n) => String(n || '').trim()).filter(Boolean)
  if (!names.length) {
    message.warning('请选择执行人')
    return
  }
  if (isQuickCheckin.value) {
    if (
      quickConclusion.value === CHECK_ITEM_CONCLUSION.ABNORMAL &&
      !String(quickNote.value || remark.value || '').trim()
    ) {
      message.warning('请填写异常说明')
      return
    }
    saving.value = true
    try {
      const isAbn = quickConclusion.value === CHECK_ITEM_CONCLUSION.ABNORMAL
      const markAsWatch = isAbn && disposition.value === 'watch'
      const createRepair = isAbn && disposition.value === 'repair'
      const res = executeInspectionTask(line.value.id, {
        executor: names.join('、'),
        remark: remark.value,
        quickMode: true,
        quickConclusion: quickConclusion.value,
        quickNote: quickNote.value || remark.value,
        createRepair,
        markAsWatch,
        affectProduction: createRepair ? affectProduction.value : false,
        severeAbnormal: createRepair ? severeAbnormal.value : false,
      })
      if (!res.ok) {
        message.warning(res.message || '提交失败')
        return
      }
      message.success(
        isAbn
          ? res.repair
            ? `已登记异常并生成维修单 ${res.repair.orderNo}`
            : '已登记异常'
          : '到站已标记正常',
      )
      goBack()
    } finally {
      saving.value = false
    }
    return
  }
  for (const item of items.value) {
    const draft = results[item.id] || {}
    const meta = judgeMeta(item)
    syncConclusion(item)
    if (
      meta.mode === 'range' &&
      (draft.value === undefined || draft.value === null || draft.value === '')
    ) {
      message.warning(`请填写「${item.name}」实测值`)
      return
    }
    if (
      (meta.mode === 'manual' || meta.mode === 'option') &&
      !String(draft.optionValue || '').trim()
    ) {
      message.warning(`请选择「${item.name}」结论`)
      return
    }
    if (
      (draft.conclusion === CHECK_ITEM_CONCLUSION.ABNORMAL ||
        draft.conclusion === CHECK_ITEM_CONCLUSION.WATCH) &&
      !String(draft.note || '').trim()
    ) {
      message.warning(`请填写「${item.name}」说明`)
      return
    }
  }
  saving.value = true
  try {
    const payloadResults = {}
    items.value.forEach((item) => {
      const draft = results[item.id] || emptyCheckItemDraft(item)
      const conclusion = resolveCheckItemConclusion(item, draft)
      payloadResults[item.id] = {
        ...draft,
        conclusion,
        ok: conclusion === CHECK_ITEM_CONCLUSION.OK,
      }
    })
    const markAsWatch = hasAbnormal.value && disposition.value === 'watch'
    const createRepair = hasAbnormal.value && disposition.value === 'repair'
    const res = executeInspectionTask(line.value.id, {
      executor: names.join('、'),
      remark: remark.value,
      createRepair,
      markAsWatch,
      affectProduction: createRepair ? affectProduction.value : false,
      severeAbnormal: createRepair ? severeAbnormal.value : false,
      results: payloadResults,
      items: items.value,
    })
    if (!res.ok) {
      message.warning(res.message || '提交失败')
      return
    }
    const parts = [`${bizLabel.value}已提交`]
    if (res.markAsWatch) parts.push('已按待观察闭环')
    if (res.repair) parts.push(`已生成维修单 ${res.repair.orderNo}`)
    if (res.severeAbnormal && !res.repair) parts.push('设备已标为故障')
    if (res.affectProduction) parts.push('已标记影响生产')
    message.success(parts.join('；'))
    goBack()
  } finally {
    saving.value = false
  }
}
</script>

<style scoped lang="less">
.quick-checkin {
  .quick-actions {
    margin-bottom: 4px;
  }
  .quick-abnormal {
    max-width: 640px;
  }
}
.section-card {
  background: #fff;
  border: 1px solid #f0f0f0;
  border-radius: 8px;
  padding: 12px 16px;
  margin-bottom: 8px;
}
.section-title {
  font-size: 16px;
  font-weight: 600;
  margin-bottom: 8px;
  color: #1f2329;
}
.basic-panel {
  padding: 12px 16px;
  border: 1px solid #e5e6eb;
  border-radius: 8px;
  .info-label {
    color: #4e5969;
  }
  .info-value {
    color: #1f2329;
  }
}
.fill-meta {
  margin-bottom: 16px;
  padding-bottom: 12px;
  border-bottom: 1px dashed #e5e6eb;
}
.meta-row {
  display: flex;
  align-items: flex-start;
  gap: 12px;
  margin-bottom: 12px;
  &:last-child {
    margin-bottom: 0;
  }
}
.meta-label {
  flex: 0 0 88px;
  align-self: flex-start;
  line-height: 32px;
  color: #4e5969;
  font-size: 14px;
  text-align: right;
  &.required::before {
    content: '*';
    color: #ff4d4f;
    margin-right: 4px;
  }
}
.meta-remark .meta-label {
  line-height: 22px;
  padding-top: 5px;
}
.meta-control-owner {
  width: 360px;
  max-width: 100%;
}
.meta-control {
  flex: 1;
  min-width: 0;
}
.meta-control-textarea {
  flex: 1;
  min-width: 0;
  width: 100%;
  align-self: flex-start;
}
.meta-control-textarea :deep(textarea) {
  resize: vertical;
  max-height: none !important;
}
.line-sheet-section {
  margin-top: 12px;
}
.line-sheet-title {
  margin-bottom: 8px;
  font-size: 14px;
  font-weight: 600;
  color: #1f2329;
  padding-left: 8px;
  border-left: 3px solid #1677ff;
  line-height: 1.2;
}
.line-conclusion-section {
  margin-top: 16px;
  padding-top: 12px;
  border-top: 1px dashed #f0f0f0;
}
.line-conclusion-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
}
.line-conclusion-left {
  min-width: 0;
  flex: 1;
}
.line-conclusion-right {
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: flex-end;
  max-width: 48%;
}
.line-conclusion-hint {
  margin-top: 4px;
  font-size: 12px;
  color: rgba(0, 0, 0, 0.45);
  line-height: 1.5;
}
.auto-conclusion-box {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  min-height: 32px;
  padding: 6px 12px;
  border-radius: 8px;
  border: 1px solid #f0f0f0;
  background: #fafbfc;
}
.auto-conclusion-box.is-pass {
  border-color: #b7eb8f;
  background: #f6ffed;
}
.auto-conclusion-box.is-fail {
  border-color: #ffa39e;
  background: #fff2f0;
}
.auto-conclusion-box.is-watch {
  border-color: #ffe58f;
  background: #fffbe6;
}
.auto-conclusion-box.is-pending {
  border-color: #e5e6eb;
  background: #fafbfc;
}
.auto-conclusion-text {
  font-size: 12px;
  color: rgba(0, 0, 0, 0.45);
  line-height: 1.4;
}
@media (max-width: 900px) {
  .line-conclusion-head {
    flex-direction: column;
  }
  .line-conclusion-right {
    max-width: 100%;
    justify-content: flex-start;
  }
}
.inspect-fields-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 8px;
}
@media (max-width: 1280px) {
  .inspect-fields-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
@media (max-width: 720px) {
  .inspect-fields-grid {
    grid-template-columns: 1fr;
  }
}
.inspect-field-card {
  padding: 12px 14px;
  background: #fafbfc;
  border: 1px solid #f0f0f0;
  border-radius: 8px;
  transition:
    border-color 0.2s,
    background 0.2s;
}
.inspect-field-card.is-pass {
  border-color: #b7eb8f;
  background: #f6ffed;
}
.inspect-field-card.is-fail {
  border-color: #ffa39e;
  background: #fff2f0;
}
.inspect-field-card.is-watch {
  border-color: #ffe58f;
  background: #fffbe6;
}
.inspect-field-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 4px;
}
.inspect-field-title {
  font-size: 13px;
  font-weight: 600;
  color: rgba(0, 0, 0, 0.88);
  line-height: 22px;
  display: inline-flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 4px;
}
.inspect-field-title .req {
  margin-right: 2px;
  color: #ff4d4f;
}
.judge-tag {
  margin: 0;
}
.judge-placeholder {
  font-size: 12px;
  color: rgba(0, 0, 0, 0.45);
}
.inspect-field-standard {
  margin-bottom: 8px;
  font-size: 12px;
  color: rgba(0, 0, 0, 0.45);
  line-height: 1.4;
}
.field-input-wrap {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
}
.unit-affix {
  flex-shrink: 0;
  color: rgba(0, 0, 0, 0.65);
  font-size: 13px;
}
.choice-fill-row {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 8px;
}
.fill-label {
  flex-shrink: 0;
  font-size: 13px;
  color: rgba(0, 0, 0, 0.65);
  white-space: nowrap;
}
.muted,
.muted-record {
  color: #c9cdd4;
  font-size: 13px;
}
.result-grid {
  margin-top: 12px;
}
.result-meta {
  display: flex;
  flex-direction: column;
  gap: 4px;
  font-size: 12px;
  color: #4e5969;
}
.abnormal-actions {
  margin-top: 12px;
  padding: 10px 12px;
  background: #fff7e6;
  border: 1px solid #ffd591;
  border-radius: 6px;
  display: flex;
  flex-wrap: wrap;
  gap: 12px 16px;
  align-items: center;
}
.abnormal-actions-label {
  width: 100%;
  font-size: 13px;
  font-weight: 600;
  color: #1f2329;
}
.disposition-radios {
  width: 100%;
  :deep(.ant-radio-wrapper) {
    margin-inline-end: 16px;
  }
}
.abnormal-actions .hint {
  width: 100%;
  font-size: 12px;
  color: #8c8c8c;
}
</style>
