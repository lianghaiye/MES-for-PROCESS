<template>
  <FormCreateShell page-mode :title="pageTitle" @cancel="goBack">
    <template #footer>
      <a-button @click="goBack">取消</a-button>
      <a-button type="primary" :loading="saving" @click="handleSave">保存</a-button>
    </template>

    <div class="section-block">
      <div class="section-title">基本信息</div>
      <a-form ref="formRef" layout="inline" class="horizontal-form" :model="form" :rules="rules">
        <a-row :gutter="[12, 8]" style="width: 100%">
          <a-col :span="8">
            <a-form-item label="计划日期" name="planDate" required>
              <a-date-picker
                v-model:value="form.planDate"
                value-format="YYYY-MM-DD"
                size="small"
                style="width: 100%"
                allow-clear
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
            <a-form-item label="执行人" name="assigneeNames" required>
              <WorkOrderOwnerSelect
                v-model="form.assigneeNames"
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
          <a-col v-if="isPatrol" :span="24">
            <a-form-item label="巡检路线" name="routeId">
              <a-select
                v-model:value="form.routeId"
                size="small"
                allow-clear
                show-search
                option-filter-prop="label"
                placeholder="选填；选择后按路线站点顺序生成"
                :options="routeOpts"
                style="width: 100%"
                @change="onRouteChange"
              />
            </a-form-item>
          </a-col>
          <a-col v-if="!isPatrol || !form.routeId" :span="24">
            <a-form-item label="适用设备" name="deviceIds" :required="!form.routeId">
              <EquipmentDeviceMultiSelect
                v-model="form.deviceIds"
                size="small"
                placeholder="请选择设备（按启用方案自动匹配检查项）"
              />
            </a-form-item>
          </a-col>
          <a-col :span="24">
            <a-form-item label="备注" class="remark-item" name="remark">
              <a-textarea
                v-model:value="form.remark"
                :rows="2"
                size="small"
                placeholder="选填"
                style="width: 100%"
              />
            </a-form-item>
          </a-col>
        </a-row>
      </a-form>
      <div class="form-hint">
        <template v-if="isPatrol && form.routeId">
          保存后按巡检路线站点顺序生成任务明细；任务来源为「新增」。
        </template>
        <template v-else>
          保存后按所选设备匹配已启用的{{
            bizLabel
          }}方案生成任务明细；任务来源为「新增」。同日同设备同方案已有待执行行时不会重复创建。
        </template>
      </div>
    </div>
  </FormCreateShell>
</template>

<script>
export default { name: 'CheckTaskCreateView' }
</script>

<script setup>
import { computed, reactive, ref } from 'vue'
import { useRoute } from 'vue-router'
import dayjs from 'dayjs'
import { message } from 'ant-design-vue'
import FormCreateShell from '@/components/FormCreateShell.vue'
import { useFormCreatePage } from '@/composables/useFormCreatePage'
import { SCHEDULE_ASSIGN_TYPE, SCHEDULE_ASSIGN_TYPE_OPTIONS } from '@/mock/equipmentSeed'
import { getEnabledEmployeeGroups } from '@/store/employeeGroupStore'
import {
  createManualInspectionTasks,
  createManualPatrolTasks,
  equipmentState,
  listEnabledPatrolRoutes,
} from '@/store/equipmentStore'
import WorkOrderOwnerSelect from '@/views/production/components/WorkOrderOwnerSelect.vue'
import EquipmentDeviceMultiSelect from './components/EquipmentDeviceMultiSelect.vue'

const route = useRoute()
const listPath = computed(() => route.meta?.listPath || '/equipment/inspection-tasks')
const { goBack } = useFormCreatePage(() => listPath.value)

const isPatrol = computed(
  () =>
    listPath.value.includes('patrol') ||
    route.meta?.bizLabel === '巡检' ||
    String(route.query?.biz || '') === '巡检',
)
const bizLabel = computed(() => (isPatrol.value ? '巡检' : '点检'))
const pageTitle = computed(() => `新增${bizLabel.value}任务`)

const formRef = ref(null)
const saving = ref(false)
const form = reactive({
  planDate: dayjs().format('YYYY-MM-DD'),
  assignType: SCHEDULE_ASSIGN_TYPE.PERSON,
  assigneeNames: [],
  groupId: undefined,
  deviceIds: [],
  routeId: undefined,
  remark: '',
})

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

function onRouteChange(routeId) {
  if (routeId) form.deviceIds = []
}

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

const rules = {
  planDate: [{ required: true, message: '请选择计划日期', trigger: 'change' }],
  assignType: [{ required: true, message: '请选择派工方式', trigger: 'change' }],
  deviceIds: [
    {
      validator: async (_r, v) => {
        if (form.routeId) return
        if (!Array.isArray(v) || !v.length) throw new Error('请选择设备')
      },
      trigger: 'change',
    },
  ],
  assigneeNames: [
    {
      validator: async (_r, v) => {
        if (form.assignType !== SCHEDULE_ASSIGN_TYPE.PERSON) return
        const list = Array.isArray(v) ? v.filter(Boolean) : []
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

function onAssignTypeChange() {
  form.assigneeNames = []
  form.groupId = undefined
}

async function handleSave() {
  try {
    await formRef.value?.validate()
  } catch {
    return
  }
  saving.value = true
  try {
    const payload = {
      planDate: form.planDate,
      assignType: form.assignType,
      assigneeNames: form.assigneeNames,
      groupId: form.groupId,
      deviceIds: form.routeId ? [] : form.deviceIds,
      routeId: form.routeId || '',
      remark: form.remark,
    }
    const res = isPatrol.value
      ? createManualPatrolTasks(payload)
      : createManualInspectionTasks(payload)
    if (!res.ok) {
      message.warning(res.message || '保存失败')
      return
    }
    message.success(`保存成功：生成 ${res.created || 0} 张工单（${res.lineCreated || 0} 台设备）`)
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
.section-title {
  margin-bottom: 12px;
  font-size: 16px;
  font-weight: 600;
  color: #1f2329;
}
.form-hint {
  margin-top: 12px;
  font-size: 13px;
  color: #86909c;
  line-height: 1.5;
}
.assign-readonly {
  display: inline-block;
  min-height: 32px;
  line-height: 32px;
  color: #1f2329;
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
