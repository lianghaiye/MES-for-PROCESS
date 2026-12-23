<template>
  <FormCreateShell page-mode :title="pageTitle" @cancel="goBack">
    <template #footer>
      <a-button @click="goBack">取消</a-button>
      <a-button type="primary" :loading="saving" :disabled="loading" @click="handleSave">
        保存
      </a-button>
    </template>

    <a-skeleton v-if="loading" active :paragraph="{ rows: 8 }" />
    <template v-else>
      <div class="section-block">
        <div class="section-title">基本信息</div>
        <a-form ref="formRef" layout="inline" class="horizontal-form" :model="form" :rules="rules">
          <a-row :gutter="[12, 8]" style="width: 100%">
            <a-col :span="24">
              <a-form-item label="规则名称" name="name">
                <a-input
                  v-model:value="form.name"
                  size="small"
                  allow-clear
                  :placeholder="namePlaceholder"
                />
              </a-form-item>
            </a-col>
            <a-col :span="8">
              <a-form-item label="类型" name="kind" required>
                <a-select
                  v-model:value="form.kind"
                  size="small"
                  :options="kindOpts"
                  style="width: 100%"
                />
              </a-form-item>
            </a-col>
            <a-col :span="8">
              <a-form-item label="执行频率" name="freq" required>
                <a-select
                  v-model:value="form.freq"
                  size="small"
                  :options="freqOpts"
                  style="width: 100%"
                />
              </a-form-item>
            </a-col>
            <a-col :span="8">
              <a-form-item label="执行时刻" name="time" required>
                <a-time-picker
                  v-model:value="form.time"
                  size="small"
                  format="HH:mm"
                  value-format="HH:mm"
                  style="width: 100%"
                />
              </a-form-item>
            </a-col>
            <a-col v-if="form.freq === SCHEDULE_FREQ.WEEKLY" :span="8">
              <a-form-item label="星期" name="weekdays" required>
                <a-select
                  v-model:value="form.weekdays"
                  mode="multiple"
                  allow-clear
                  size="small"
                  :options="weekdayOpts"
                  placeholder="选择执行日"
                  style="width: 100%"
                />
              </a-form-item>
            </a-col>
            <a-col v-else-if="form.freq === SCHEDULE_FREQ.MONTHLY" :span="8">
              <a-form-item label="每月几号" name="monthDays" required>
                <a-select
                  v-model:value="form.monthDays"
                  mode="multiple"
                  allow-clear
                  size="small"
                  :options="monthDayOpts"
                  :max-tag-count="4"
                  placeholder="可多选，如 1、15"
                  style="width: 100%"
                />
              </a-form-item>
            </a-col>
            <a-col v-else-if="form.freq === SCHEDULE_FREQ.INTERVAL" :span="8">
              <a-form-item label="间隔天数" name="intervalDays" required>
                <a-input-number
                  v-model:value="form.intervalDays"
                  size="small"
                  :min="1"
                  :max="365"
                  style="width: 100%"
                />
              </a-form-item>
            </a-col>
            <a-col :span="8">
              <a-form-item label="长期" name="longTerm">
                <a-switch
                  v-model:checked="form.longTerm"
                  size="small"
                  checked-children="开"
                  un-checked-children="关"
                  @change="onLongTermChange"
                />
              </a-form-item>
            </a-col>
            <a-col v-if="!form.longTerm" :span="8">
              <a-form-item label="生效期间" name="dateRange" required>
                <a-range-picker
                  v-model:value="form.dateRange"
                  size="small"
                  value-format="YYYY-MM-DD"
                  allow-clear
                  style="width: 100%"
                  :placeholder="['开始日期', '结束日期']"
                />
              </a-form-item>
            </a-col>
            <a-col v-if="form.kind === SCHEDULE_KIND.PATROL" :span="24">
              <a-form-item label="巡检路线" name="routeId" required>
                <a-select
                  v-model:value="form.routeId"
                  size="small"
                  show-search
                  option-filter-prop="label"
                  placeholder="请选择巡检路线（必选，按站点顺序生成任务）"
                  :options="routeOpts"
                  style="width: 100%"
                  @change="onRouteChange"
                />
              </a-form-item>
            </a-col>
            <a-col :span="8">
              <a-form-item label="派工方式" name="assignType" required>
                <a-select
                  v-model:value="form.assignType"
                  size="small"
                  :options="assignTypeOpts"
                  style="width: 100%"
                  @change="onAssignTypeChange"
                />
              </a-form-item>
            </a-col>
            <a-col v-if="form.assignType === SCHEDULE_ASSIGN_TYPE.PERSON" :span="8">
              <a-form-item label="执行人" name="assigneeName" required>
                <WorkOrderOwnerSelect
                  v-model="form.assigneeName"
                  multiple
                  size="small"
                  placeholder="搜索或选择执行人（可多选）"
                />
              </a-form-item>
            </a-col>
            <a-col v-else-if="form.assignType === SCHEDULE_ASSIGN_TYPE.GROUP" :span="8">
              <a-form-item label="班组" name="groupId" required>
                <a-select
                  v-model:value="form.groupId"
                  size="small"
                  allow-clear
                  show-search
                  option-filter-prop="label"
                  placeholder="请选择班组"
                  :options="groupOpts"
                  style="width: 100%"
                />
              </a-form-item>
            </a-col>
            <a-col v-else :span="8">
              <a-form-item label="设备负责人">
                <span class="assign-readonly" :title="deviceOwnerText">{{ deviceOwnerText }}</span>
              </a-form-item>
            </a-col>
            <a-col :span="8">
              <a-form-item label="生成规则" name="generateRules">
                <a-checkbox-group
                  v-model:value="form.generateRules"
                  class="generate-rule-group"
                  :options="generateRuleOpts"
                />
              </a-form-item>
            </a-col>
            <a-col v-if="skipStopChecked" :span="8">
              <a-form-item label="停线顺延" name="postponeStop">
                <a-checkbox v-model:checked="form.postponeStop">停线日任务顺延</a-checkbox>
              </a-form-item>
            </a-col>
            <a-col :span="8">
              <a-form-item label="启用" name="enabled">
                <a-switch v-model:checked="form.enabled" size="small" />
              </a-form-item>
            </a-col>
            <a-col :span="24">
              <a-form-item label="备注" class="remark-item" name="remark">
                <a-textarea
                  v-model:value="form.remark"
                  :rows="2"
                  size="small"
                  placeholder="选填；勾选跳过后，对应休息日或停线日当天不生成任务"
                  style="width: 100%"
                />
              </a-form-item>
            </a-col>
          </a-row>
        </a-form>
      </div>

      <div v-if="form.kind === SCHEDULE_KIND.PATROL && form.routeId" class="section-block">
        <div class="section-title">巡检站点</div>
        <CheckTaskRouteStopList v-model:stops="form.routeStops" />
        <div class="form-hint">
          选择路线后带出站点设备。点「添加设备」可继续加入，点「添加站点」加一行空站点后再选设备。也可移除、调整顺序，并改扫码、检查项和辅助设备。改动只作用于本条定时任务，不改巡检路线。生成时按当前站点顺序，勾选一起巡检的辅助设备排在该站后面，各占一站。空站点不保存。
        </div>
      </div>

      <div v-if="form.kind !== SCHEDULE_KIND.PATROL" class="section-block">
        <CheckTaskDeviceList
          title="适用设备"
          v-model:device-ids="form.deviceIds"
          v-model:include-auxiliary-device-ids="form.includeAuxiliaryDeviceIds"
          v-model:excluded-auxiliaries="form.excludedAuxiliaries"
          :biz-label="deviceBizLabel"
          empty-text="未添加设备时，按全部设备各自匹配启用方案"
        />
        <div class="form-hint">
          未添加设备时，按全部设备各自匹配启用方案。添加后只对这些设备生成任务。有辅助设备的行可勾选一起{{
            deviceBizLabel
          }}，勾选后在该行下方展示辅助设备清单，可移除本次不纳入的辅助设备。
        </div>
      </div>

      <div v-if="previewRows.length" class="section-block">
        <div class="section-title">匹配方案</div>
        <div v-if="previewHint" class="form-hint preview-hint">{{ previewHint }}</div>
        <a-table
          :columns="previewColumns"
          :data-source="previewRows"
          row-key="key"
          size="small"
          :pagination="false"
        >
          <template #bodyCell="{ column, record, index }">
            <template v-if="column.key === 'index'">{{ index + 1 }}</template>
            <template v-else-if="column.key === 'planName'">
              <span v-if="record.matched">{{ record.planName || '—' }}</span>
              <a-tag v-else>未匹配到启用方案</a-tag>
            </template>
            <template v-else>{{ record[column.dataIndex] || '—' }}</template>
          </template>
        </a-table>
      </div>

      <EquipmentOperationLogCard v-if="editId" :record="editRecord" />
    </template>
  </FormCreateShell>
</template>

<script>
export default { name: 'ScheduleFormView' }
</script>

<script setup>
import { computed, reactive, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { message } from 'ant-design-vue'
import FormCreateShell from '@/components/FormCreateShell.vue'
import { useFormCreatePage } from '@/composables/useFormCreatePage'
import {
  EQUIPMENT_STATUS,
  SCHEDULE_ASSIGN_TYPE,
  SCHEDULE_ASSIGN_TYPE_OPTIONS,
  SCHEDULE_FREQ,
  SCHEDULE_GENERATE_RULE,
  SCHEDULE_GENERATE_RULE_OPTIONS,
  SCHEDULE_FREQ_OPTIONS,
  SCHEDULE_KIND,
  SCHEDULE_MONTH_DAY_OPTIONS,
  SCHEDULE_WEEKDAY_OPTIONS,
  buildDefaultScheduleName,
  normalizeScheduleGenerateRules,
  normalizeScheduleMonthDays,
  normalizeSchedulePostponeStop,
} from '@/mock/equipmentSeed'
import { getEnabledEmployeeGroups } from '@/store/employeeGroupStore'
import { equipmentPlanTemplateState } from '@/store/equipmentPlanTemplateStore'
import {
  addSchedule,
  equipmentState,
  getPatrolRouteById,
  getScheduleById,
  listAuxiliaryDevices,
  listEnabledPatrolRoutes,
  previewCheckPlanMatches,
  previewMaintainPlanMatches,
  updateSchedule,
} from '@/store/equipmentStore'
import WorkOrderOwnerSelect from '@/views/production/components/WorkOrderOwnerSelect.vue'
import CheckTaskDeviceList from './components/CheckTaskDeviceList.vue'
import CheckTaskRouteStopList from './components/CheckTaskRouteStopList.vue'
import EquipmentOperationLogCard from './components/EquipmentOperationLogCard.vue'

const route = useRoute()
const { goBack } = useFormCreatePage('/equipment/schedules')

const editId = computed(() => String(route.params.id || '').trim())
const isEdit = computed(() => Boolean(editId.value))
const pageTitle = computed(() => (isEdit.value ? '编辑定时任务' : '新增定时任务'))

const formRef = ref(null)
const saving = ref(false)
const loading = ref(false)
const editRecord = ref(null)
const form = reactive(emptyForm())

const kindOpts = [
  { label: '点检', value: SCHEDULE_KIND.INSPECTION },
  { label: '巡检', value: SCHEDULE_KIND.PATROL },
  { label: '保养', value: SCHEDULE_KIND.MAINTAIN },
]
const freqOpts = SCHEDULE_FREQ_OPTIONS
const weekdayOpts = SCHEDULE_WEEKDAY_OPTIONS
const monthDayOpts = SCHEDULE_MONTH_DAY_OPTIONS
const generateRuleOpts = SCHEDULE_GENERATE_RULE_OPTIONS
const assignTypeOpts = SCHEDULE_ASSIGN_TYPE_OPTIONS

const groupOpts = computed(() =>
  getEnabledEmployeeGroups().map((g) => ({
    value: g.id,
    label: `${g.name}${g.leaderName ? `（组长 ${g.leaderName}）` : ''}`,
  })),
)
const routeOpts = computed(() => {
  void equipmentState.patrolRoutes?.length
  return listEnabledPatrolRoutes().map((r) => ({
    value: r.id,
    label: `${r.code} ${r.name}（${r.stopCount || (r.stops || []).length} 站）`,
  }))
})
const skipStopChecked = computed(() =>
  (form.generateRules || []).includes(SCHEDULE_GENERATE_RULE.SKIP_STOP),
)
const deviceBizLabel = computed(() => (form.kind === SCHEDULE_KIND.MAINTAIN ? '保养' : '点检'))
const previewColumns = [
  { title: '序号', key: 'index', width: 56, align: 'center' },
  { title: '设备编码', dataIndex: 'deviceCode', width: 140 },
  { title: '设备名称', dataIndex: 'deviceName', ellipsis: true },
  { title: '方案', key: 'planName', ellipsis: true },
]
const previewRows = computed(() => {
  void equipmentState.devices.length
  void equipmentState.standards.length
  void equipmentState.maintainPlans.length
  void equipmentPlanTemplateState.templates.length
  if (form.kind === SCHEDULE_KIND.PATROL) {
    if (!form.routeId) return []
    const stops = (form.routeStops || []).filter((stop) => String(stop?.deviceId || '').trim())
    if (!stops.length) return []
    return previewCheckPlanMatches('巡检', { routeId: form.routeId, stops })
  }
  const payload = {
    deviceIds: form.deviceIds,
    includeAuxiliaryDeviceIds: form.includeAuxiliaryDeviceIds,
    excludedAuxiliaries: form.excludedAuxiliaries,
  }
  if (form.kind === SCHEDULE_KIND.MAINTAIN) return previewMaintainPlanMatches(payload)
  return previewCheckPlanMatches('点检', payload)
})
const previewHint = computed(() => {
  if (form.kind === SCHEDULE_KIND.PATROL) {
    return '按当前站点顺序预览，含勾选一起巡检的辅助设备。未匹配到启用方案的设备，生成时不进入工单。'
  }
  if (!(form.deviceIds || []).length) {
    return '未添加设备时，预览全部能匹配到启用方案的设备。生成时按此范围出任务。'
  }
  return '未匹配到启用方案的设备，生成时不进入工单。辅助设备没有自己的方案时，沿用主设备的方案。'
})
function routeStopDeviceIds() {
  const ids = []
  const seen = new Set()
  ;(form.routeStops || []).forEach((stop) => {
    const deviceId = String(stop?.deviceId || '').trim()
    if (!deviceId) return
    if (!seen.has(deviceId)) {
      seen.add(deviceId)
      ids.push(deviceId)
    }
    if (stop.includeAuxiliaries !== true) return
    const excluded = new Set(stop.excludedAuxiliaryIds || [])
    listAuxiliaryDevices(deviceId).forEach((aux) => {
      if (!aux?.id || aux.archived || aux.status === EQUIPMENT_STATUS.SCRAPPED) return
      if (excluded.has(aux.id) || seen.has(aux.id)) return
      seen.add(aux.id)
      ids.push(aux.id)
    })
  })
  return ids
}

const deviceOwnerText = computed(() => {
  void equipmentState.devices.length
  const ids =
    form.kind === SCHEDULE_KIND.PATROL
      ? routeStopDeviceIds()
      : Array.isArray(form.deviceIds)
        ? form.deviceIds.filter(Boolean)
        : []
  if (!ids.length) return '—'
  const idSet = new Set(ids)
  const names = []
  const seen = new Set()
  ;(equipmentState.devices || []).forEach((d) => {
    if (!idSet.has(d.id)) return
    const name = String(d.responsible || '').trim()
    if (!name || seen.has(name)) return
    seen.add(name)
    names.push(name)
  })
  return names.length ? names.join('、') : '—'
})
const namePlaceholder = computed(
  () =>
    `留空则自动：${buildDefaultScheduleName({
      kind: form.kind,
      freq: form.freq,
      assignType: form.assignType,
    })}`,
)

const rules = {
  kind: [{ required: true, message: '请选择类型', trigger: 'change' }],
  freq: [{ required: true, message: '请选择频率', trigger: 'change' }],
  time: [{ required: true, message: '请选择时刻', trigger: 'change' }],
  weekdays: [
    {
      validator: async (_r, v) => {
        if (form.freq !== SCHEDULE_FREQ.WEEKLY) return
        if (!Array.isArray(v) || !v.length) throw new Error('请选择至少一个星期')
      },
      trigger: 'change',
    },
  ],
  monthDays: [
    {
      validator: async (_r, v) => {
        if (form.freq !== SCHEDULE_FREQ.MONTHLY) return
        if (!Array.isArray(v) || !v.length) throw new Error('请选择至少一个日期')
      },
      trigger: 'change',
    },
  ],
  intervalDays: [
    {
      validator: async (_r, v) => {
        if (form.freq !== SCHEDULE_FREQ.INTERVAL) return
        if (!(Number(v) >= 1)) throw new Error('间隔至少 1 天')
      },
      trigger: 'change',
    },
  ],
  dateRange: [
    {
      validator: async (_r, v) => {
        if (form.longTerm) return
        if (!Array.isArray(v) || v.length !== 2 || !v[0] || !v[1]) {
          throw new Error('请选择生效期间')
        }
        if (v[1] < v[0]) throw new Error('结束日期不能早于开始日期')
      },
      trigger: 'change',
    },
  ],
  routeId: [
    {
      validator: async (_r, v) => {
        if (form.kind !== SCHEDULE_KIND.PATROL) return
        if (!String(v || '').trim()) throw new Error('请选择巡检路线')
      },
      trigger: 'change',
    },
  ],
  assignType: [{ required: true, message: '请选择派工方式', trigger: 'change' }],
  assigneeName: [
    {
      validator: async (_r, v) => {
        if (form.assignType !== SCHEDULE_ASSIGN_TYPE.PERSON) return
        if (!assigneeNameList(v).length) throw new Error('请选择执行人')
      },
      trigger: 'change',
    },
  ],
  groupId: [
    {
      validator: async (_r, v) => {
        if (form.assignType !== SCHEDULE_ASSIGN_TYPE.GROUP) return
        if (!String(v || '').trim()) throw new Error('请选择班组')
      },
      trigger: 'change',
    },
  ],
}

function resolveDefaultKind() {
  const k = String(route.query.kind || '').trim()
  if (k === SCHEDULE_KIND.PATROL) return SCHEDULE_KIND.PATROL
  if (k === SCHEDULE_KIND.MAINTAIN) return SCHEDULE_KIND.MAINTAIN
  if (k === SCHEDULE_KIND.INSPECTION) return SCHEDULE_KIND.INSPECTION
  return SCHEDULE_KIND.INSPECTION
}

function emptyForm() {
  return {
    name: '',
    kind: resolveDefaultKind(),
    freq: SCHEDULE_FREQ.DAILY,
    time: '07:30',
    weekdays: [1],
    monthDays: [1],
    intervalDays: 7,
    longTerm: true,
    dateRange: [],
    generateRules: [],
    postponeStop: false,
    assignType: SCHEDULE_ASSIGN_TYPE.PERSON,
    assigneeName: [],
    groupId: '',
    deviceIds: [],
    includeAuxiliaryDeviceIds: [],
    excludedAuxiliaries: [],
    routeId: undefined,
    routeName: '',
    routeStops: [],
    enabled: true,
    remark: '',
  }
}

function cloneRouteStops(routeId, savedStops) {
  const source =
    Array.isArray(savedStops) && savedStops.length
      ? savedStops
      : getPatrolRouteById(routeId)?.stops || []
  return source.map((stop, index) => ({
    id: stop.id || `stop-${index + 1}`,
    deviceId: stop.deviceId,
    deviceCode: stop.deviceCode || '',
    deviceName: stop.deviceName || '',
    requireScan: stop.requireScan !== false,
    requireCheckItems: stop.requireCheckItems === true,
    includeAuxiliaries: stop.includeAuxiliaries === true,
    excludedAuxiliaryIds: Array.isArray(stop.excludedAuxiliaryIds)
      ? [...stop.excludedAuxiliaryIds]
      : [],
    standardId: stop.standardId || '',
    standardName: stop.standardName || '',
    remark: stop.remark || '',
  }))
}

function assigneeNameList(value) {
  if (Array.isArray(value)) {
    return value.map((item) => String(item || '').trim()).filter(Boolean)
  }
  return String(value || '')
    .split(/[,，、;；]+/)
    .map((item) => item.trim())
    .filter(Boolean)
}

function joinAssigneeNames(list) {
  return assigneeNameList(list).join('、')
}

function onRouteChange(routeId) {
  const hit = listEnabledPatrolRoutes().find((r) => r.id === routeId)
  form.routeName = hit?.name || ''
  form.routeStops = routeId ? cloneRouteStops(routeId) : []
  if (routeId) {
    form.deviceIds = []
    form.includeAuxiliaryDeviceIds = []
    form.excludedAuxiliaries = []
  }
}

function onLongTermChange(checked) {
  if (checked) {
    form.dateRange = []
    formRef.value?.clearValidate?.(['dateRange'])
  }
}

function onAssignTypeChange() {
  form.assigneeName = []
  form.groupId = ''
  formRef.value?.clearValidate?.(['assigneeName', 'groupId'])
}

function fillFromRecord(record) {
  Object.assign(form, emptyForm(), {
    name: record.name || '',
    kind: record.kind || SCHEDULE_KIND.INSPECTION,
    freq: record.freq || SCHEDULE_FREQ.DAILY,
    time: record.time || '07:30',
    weekdays: Array.isArray(record.weekdays) && record.weekdays.length ? [...record.weekdays] : [1],
    monthDays: (() => {
      const days = normalizeScheduleMonthDays(record)
      return days.length ? days : [1]
    })(),
    intervalDays: record.intervalDays ?? 7,
    longTerm: !record.startDate && !record.endDate,
    dateRange:
      record.startDate || record.endDate
        ? [record.startDate || record.endDate, record.endDate || record.startDate]
        : [],
    generateRules: normalizeScheduleGenerateRules(record),
    postponeStop: normalizeSchedulePostponeStop(record),
    assignType:
      record.assignType === SCHEDULE_ASSIGN_TYPE.GROUP
        ? SCHEDULE_ASSIGN_TYPE.GROUP
        : record.assignType === SCHEDULE_ASSIGN_TYPE.DEVICE_OWNER
          ? SCHEDULE_ASSIGN_TYPE.DEVICE_OWNER
          : SCHEDULE_ASSIGN_TYPE.PERSON,
    assigneeName: assigneeNameList(record.assigneeName),
    groupId: record.groupId || '',
    deviceIds: Array.isArray(record.deviceIds) ? [...record.deviceIds] : [],
    includeAuxiliaryDeviceIds: Array.isArray(record.includeAuxiliaryDeviceIds)
      ? [...record.includeAuxiliaryDeviceIds]
      : [],
    excludedAuxiliaries: Array.isArray(record.excludedAuxiliaries)
      ? record.excludedAuxiliaries.map((item) => ({ ...item }))
      : [],
    routeId: record.routeId || undefined,
    routeName: record.routeName || '',
    routeStops: record.routeId ? cloneRouteStops(record.routeId, record.stops) : [],
    enabled: record.enabled !== false,
    remark: record.remark || '',
  })
}

function loadPage() {
  if (!isEdit.value) {
    editRecord.value = null
    Object.assign(form, emptyForm())
    return
  }
  loading.value = true
  const record = getScheduleById(editId.value)
  if (!record) {
    loading.value = false
    message.warning('定时任务不存在')
    goBack()
    return
  }
  editRecord.value = record
  fillFromRecord(record)
  loading.value = false
}

watch(skipStopChecked, (checked) => {
  if (!checked) form.postponeStop = false
})

watch(
  () => form.kind,
  (kind) => {
    if (kind !== SCHEDULE_KIND.PATROL) {
      form.routeId = undefined
      form.routeName = ''
      form.routeStops = []
    } else {
      form.deviceIds = []
      form.includeAuxiliaryDeviceIds = []
      form.excludedAuxiliaries = []
      formRef.value?.clearValidate?.(['routeId'])
    }
  },
)

watch(
  () => [editId.value, String(route.query.kind || '')],
  () => loadPage(),
  { immediate: true },
)

async function handleSave() {
  try {
    await formRef.value?.validate()
  } catch {
    return
  }
  const patrol = form.kind === SCHEDULE_KIND.PATROL && form.routeId
  if (patrol) {
    const stops = (form.routeStops || []).filter((stop) => String(stop?.deviceId || '').trim())
    if (!stops.length) {
      message.warning('请添加设备')
      return
    }
  }
  saving.value = true
  try {
    const range = form.longTerm ? [] : form.dateRange || []
    const payload = {
      name: String(form.name || '').trim(),
      kind: form.kind,
      freq: form.freq,
      time: form.time,
      weekdays: form.freq === SCHEDULE_FREQ.WEEKLY ? [...(form.weekdays || [])] : [],
      monthDays: form.freq === SCHEDULE_FREQ.MONTHLY ? [...(form.monthDays || [])] : [],
      intervalDays: form.intervalDays,
      startDate: form.longTerm ? '' : range[0] || '',
      endDate: form.longTerm ? '' : range[1] || '',
      generateRules: [...(form.generateRules || [])],
      postponeStop: skipStopChecked.value ? Boolean(form.postponeStop) : false,
      assignType: form.assignType,
      assigneeName:
        form.assignType === SCHEDULE_ASSIGN_TYPE.PERSON ? joinAssigneeNames(form.assigneeName) : '',
      groupId: form.assignType === SCHEDULE_ASSIGN_TYPE.GROUP ? form.groupId || '' : '',
      groupName:
        form.assignType === SCHEDULE_ASSIGN_TYPE.GROUP
          ? getEnabledEmployeeGroups().find((g) => g.id === form.groupId)?.name || ''
          : '',
      deviceIds: patrol ? [] : Array.isArray(form.deviceIds) ? form.deviceIds.filter(Boolean) : [],
      includeAuxiliaryDeviceIds: patrol ? [] : [...(form.includeAuxiliaryDeviceIds || [])],
      excludedAuxiliaries: patrol ? [] : [...(form.excludedAuxiliaries || [])],
      routeId: form.kind === SCHEDULE_KIND.PATROL ? form.routeId || '' : '',
      routeName: form.kind === SCHEDULE_KIND.PATROL ? form.routeName || '' : '',
      stops:
        form.kind === SCHEDULE_KIND.PATROL
          ? (form.routeStops || [])
              .filter((stop) => String(stop?.deviceId || '').trim())
              .map((stop) => ({
                id: stop.id,
                deviceId: stop.deviceId,
                deviceCode: stop.deviceCode,
                deviceName: stop.deviceName,
                requireScan: stop.requireScan !== false,
                requireCheckItems: stop.requireCheckItems === true,
                includeAuxiliaries: stop.includeAuxiliaries === true,
                excludedAuxiliaryIds: stop.includeAuxiliaries
                  ? [...(stop.excludedAuxiliaryIds || [])]
                  : [],
                standardId: stop.standardId || '',
                standardName: stop.standardName || '',
                remark: stop.remark || '',
              }))
          : [],
      enabled: form.enabled,
      remark: form.remark,
    }
    const res = isEdit.value ? updateSchedule(editId.value, payload) : addSchedule(payload)
    if (!res.ok) {
      message.warning(res.message || '保存失败')
      return
    }
    message.success('保存成功')
    goBack()
  } finally {
    saving.value = false
  }
}
</script>

<style lang="less" scoped>
.section-block {
  background: #fff;
  border: 1px solid var(--divider, #e5e6eb);
  border-radius: 8px;
  padding: 16px;
}
.section-block + .section-block {
  margin-top: 8px;
}
.section-title {
  margin-bottom: 12px;
  font-size: var(--fs-section, 16px);
  font-weight: 600;
  color: #1f2329;
}
.form-hint {
  margin-top: 12px;
  font-size: var(--fs-aux, 12px);
  color: #86909c;
  line-height: 1.5;
}
.preview-hint {
  margin-top: 0;
  margin-bottom: 12px;
}
.assign-readonly {
  display: inline-block;
  max-width: 100%;
  line-height: 32px;
  color: #1f2329;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.generate-rule-group {
  display: flex;
  flex-wrap: nowrap;
  align-items: center;
  white-space: nowrap;
}
</style>
