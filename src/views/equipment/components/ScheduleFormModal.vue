<template>
  <a-modal
    :open="open"
    :title="record?.id ? '编辑定时任务' : '添加定时任务'"
    :confirm-loading="saving"
    destroy-on-close
    :width="720"
    :mask-closable="false"
    @ok="handleSave"
    @cancel="emit('update:open', false)"
  >
    <div class="modal-basic-card">
      <div class="section-title">基本信息</div>
      <a-form
        ref="formRef"
        layout="inline"
        class="header-form horizontal-form"
        :model="form"
        :rules="rules"
      >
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
          <a-col :span="12">
            <a-form-item label="类型" name="kind" required>
              <a-select
                v-model:value="form.kind"
                size="small"
                :options="kindOpts"
                style="width: 100%"
              />
            </a-form-item>
          </a-col>
          <a-col :span="12">
            <a-form-item label="执行频率" name="freq" required>
              <a-select
                v-model:value="form.freq"
                size="small"
                :options="freqOpts"
                style="width: 100%"
              />
            </a-form-item>
          </a-col>
          <a-col :span="12">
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
          <a-col v-if="form.freq === SCHEDULE_FREQ.WEEKLY" :span="12">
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
          <a-col v-else-if="form.freq === SCHEDULE_FREQ.MONTHLY" :span="12">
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
          <a-col v-else-if="form.freq === SCHEDULE_FREQ.INTERVAL" :span="12">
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
          <a-col :span="12">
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
          <a-col v-if="!form.longTerm" :span="12">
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
          <a-col v-else :span="24">
            <a-form-item label="适用设备" name="deviceIds">
              <EquipmentDeviceMultiSelect
                v-model="form.deviceIds"
                size="small"
                placeholder="空=全部设备各自匹配启用方案；可再勾选收窄"
              />
            </a-form-item>
          </a-col>
          <a-col :span="12">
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
          <a-col v-if="form.assignType === SCHEDULE_ASSIGN_TYPE.PERSON" :span="12">
            <a-form-item label="执行人" name="assigneeName" required>
              <WorkOrderOwnerSelect
                v-model="form.assigneeName"
                multiple
                size="small"
                placeholder="搜索或选择执行人（可多选）"
              />
            </a-form-item>
          </a-col>
          <a-col v-else-if="form.assignType === SCHEDULE_ASSIGN_TYPE.GROUP" :span="12">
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
          <a-col v-else :span="12">
            <a-form-item label="设备负责人">
              <span class="assign-readonly" :title="deviceOwnerText">{{ deviceOwnerText }}</span>
            </a-form-item>
          </a-col>
          <a-col :span="12">
            <a-form-item label="非生产日" name="calendarPolicy" required>
              <a-select
                v-model:value="form.calendarPolicy"
                size="small"
                :options="calendarPolicyOpts"
                style="width: 100%"
              />
            </a-form-item>
          </a-col>
          <a-col :span="12">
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
                placeholder="选填；法定假日请在上方日历标为休息日；非生产日可顺延"
                style="width: 100%"
              />
            </a-form-item>
          </a-col>
        </a-row>
      </a-form>
    </div>
    <EquipmentOperationLogCard v-if="record?.id" :record="record" />
  </a-modal>
</template>

<script>
export default { name: 'ScheduleFormModal' }
</script>

<script setup>
/**
 * 调度规则：类型 + 完整频次 + 时刻 + 可选设备；模板由类型+适用范围自动匹配
 * 不做自动到点执行，配置供展示与后续对接
 */
import { computed, reactive, ref, watch } from 'vue'
import EquipmentOperationLogCard from './EquipmentOperationLogCard.vue'
import { message } from 'ant-design-vue'
import {
  SCHEDULE_ASSIGN_TYPE,
  SCHEDULE_ASSIGN_TYPE_OPTIONS,
  SCHEDULE_CALENDAR_POLICY,
  SCHEDULE_CALENDAR_POLICY_OPTIONS,
  SCHEDULE_FREQ,
  SCHEDULE_FREQ_OPTIONS,
  SCHEDULE_KIND,
  SCHEDULE_MONTH_DAY_OPTIONS,
  SCHEDULE_WEEKDAY_OPTIONS,
  buildDefaultScheduleName,
  normalizeScheduleMonthDays,
} from '@/mock/equipmentSeed'
import { getEnabledEmployeeGroups } from '@/store/employeeGroupStore'
import {
  addSchedule,
  equipmentState,
  listEnabledPatrolRoutes,
  updateSchedule,
} from '@/store/equipmentStore'
import WorkOrderOwnerSelect from '@/views/production/components/WorkOrderOwnerSelect.vue'
import EquipmentDeviceMultiSelect from './EquipmentDeviceMultiSelect.vue'

const props = defineProps({
  open: { type: Boolean, default: false },
  record: { type: Object, default: null },
  /** 新增时预填类型：点检 / 巡检 / 保养 */
  defaultKind: { type: String, default: '' },
})
const emit = defineEmits(['update:open', 'saved'])

const formRef = ref(null)
const saving = ref(false)
const form = reactive(emptyForm())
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
        const list = Array.isArray(v)
          ? v.filter(Boolean)
          : String(v || '')
              .split(/[,，、;；]+/)
              .map((s) => s.trim())
              .filter(Boolean)
        if (!list.length) throw new Error('请选择执行人')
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

const kindOpts = [
  { label: '点检', value: SCHEDULE_KIND.INSPECTION },
  { label: '巡检', value: SCHEDULE_KIND.PATROL },
  { label: '保养', value: SCHEDULE_KIND.MAINTAIN },
]
const freqOpts = SCHEDULE_FREQ_OPTIONS
const weekdayOpts = SCHEDULE_WEEKDAY_OPTIONS
const monthDayOpts = SCHEDULE_MONTH_DAY_OPTIONS
const calendarPolicyOpts = SCHEDULE_CALENDAR_POLICY_OPTIONS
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

/** 只读带出：所选设备台账「责任人」（去重） */
const deviceOwnerText = computed(() => {
  void equipmentState.devices.length
  const ids = Array.isArray(form.deviceIds) ? form.deviceIds.filter(Boolean) : []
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

/** 留空时按类型-频率-派工方式自动生成 */
const namePlaceholder = computed(
  () =>
    `留空则自动：${buildDefaultScheduleName({
      kind: form.kind,
      freq: form.freq,
      assignType: form.assignType,
    })}`,
)

function resolveDefaultKind() {
  const k = String(props.defaultKind || '').trim()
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
    calendarPolicy: SCHEDULE_CALENDAR_POLICY.POSTPONE,
    assignType: SCHEDULE_ASSIGN_TYPE.PERSON,
    assigneeName: [],
    groupId: '',
    deviceIds: [],
    routeId: undefined,
    routeName: '',
    enabled: true,
    remark: '',
  }
}

function onRouteChange(routeId) {
  const hit = listEnabledPatrolRoutes().find((r) => r.id === routeId)
  form.routeName = hit?.name || ''
  if (routeId) form.deviceIds = []
}

function splitAssigneeNames(text) {
  return String(text || '')
    .split(/[,，、;；]+/)
    .map((s) => s.trim())
    .filter(Boolean)
}

function joinAssigneeNames(list) {
  return (Array.isArray(list) ? list : [])
    .map((s) => String(s || '').trim())
    .filter(Boolean)
    .join('、')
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

watch(
  () => [props.open, props.record],
  ([open]) => {
    if (!open) return
    if (props.record?.id) {
      Object.assign(form, emptyForm(), {
        name: props.record.name || '',
        kind: props.record.kind || SCHEDULE_KIND.INSPECTION,
        freq: props.record.freq || SCHEDULE_FREQ.DAILY,
        time: props.record.time || '07:30',
        weekdays:
          Array.isArray(props.record.weekdays) && props.record.weekdays.length
            ? [...props.record.weekdays]
            : [1],
        monthDays: (() => {
          const days = normalizeScheduleMonthDays(props.record)
          return days.length ? days : [1]
        })(),
        intervalDays: props.record.intervalDays ?? 7,
        longTerm: !props.record.startDate && !props.record.endDate,
        dateRange:
          props.record.startDate || props.record.endDate
            ? [
                props.record.startDate || props.record.endDate,
                props.record.endDate || props.record.startDate,
              ]
            : [],
        calendarPolicy:
          props.record.calendarPolicy === SCHEDULE_CALENDAR_POLICY.SKIP
            ? SCHEDULE_CALENDAR_POLICY.SKIP
            : SCHEDULE_CALENDAR_POLICY.POSTPONE,
        assignType:
          props.record.assignType === SCHEDULE_ASSIGN_TYPE.GROUP
            ? SCHEDULE_ASSIGN_TYPE.GROUP
            : props.record.assignType === SCHEDULE_ASSIGN_TYPE.DEVICE_OWNER
              ? SCHEDULE_ASSIGN_TYPE.DEVICE_OWNER
              : SCHEDULE_ASSIGN_TYPE.PERSON,
        assigneeName: splitAssigneeNames(props.record.assigneeName),
        groupId: props.record.groupId || '',
        deviceIds: Array.isArray(props.record.deviceIds) ? [...props.record.deviceIds] : [],
        routeId: props.record.routeId || undefined,
        routeName: props.record.routeName || '',
        enabled: props.record.enabled !== false,
        remark: props.record.remark || '',
      })
    } else {
      Object.assign(form, emptyForm())
    }
  },
)

watch(
  () => form.kind,
  (kind) => {
    if (kind !== SCHEDULE_KIND.PATROL) {
      form.routeId = undefined
      form.routeName = ''
    } else {
      form.deviceIds = []
      formRef.value?.clearValidate?.(['routeId'])
    }
  },
)

async function handleSave() {
  try {
    await formRef.value?.validate()
  } catch {
    return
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
      calendarPolicy: form.calendarPolicy,
      assignType: form.assignType,
      assigneeName:
        form.assignType === SCHEDULE_ASSIGN_TYPE.PERSON ? joinAssigneeNames(form.assigneeName) : '',
      groupId: form.assignType === SCHEDULE_ASSIGN_TYPE.GROUP ? form.groupId || '' : '',
      groupName:
        form.assignType === SCHEDULE_ASSIGN_TYPE.GROUP
          ? getEnabledEmployeeGroups().find((g) => g.id === form.groupId)?.name || ''
          : '',
      deviceIds:
        form.kind === SCHEDULE_KIND.PATROL && form.routeId
          ? []
          : Array.isArray(form.deviceIds)
            ? form.deviceIds.filter(Boolean)
            : [],
      routeId: form.kind === SCHEDULE_KIND.PATROL ? form.routeId || '' : '',
      routeName: form.kind === SCHEDULE_KIND.PATROL ? form.routeName || '' : '',
      enabled: form.enabled,
      remark: form.remark,
    }
    const res = props.record?.id ? updateSchedule(props.record.id, payload) : addSchedule(payload)
    if (!res.ok) {
      message.warning(res.message || '保存失败')
      return
    }
    message.success('保存成功')
    emit('update:open', false)
    emit('saved')
  } finally {
    saving.value = false
  }
}
</script>

<style lang="less" scoped>
.assign-readonly {
  display: inline-block;
  max-width: 100%;
  line-height: 32px;
  color: #1f2329;
  font-size: 14px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
