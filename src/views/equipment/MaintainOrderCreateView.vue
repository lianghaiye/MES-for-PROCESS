<template>
  <FormCreateShell page-mode title="新建保养工单" @cancel="goBack">
    <template #footer>
      <a-button @click="goBack">取消</a-button>
      <a-button type="primary" :loading="saving" @click="handleSave">保存</a-button>
    </template>

    <div class="section-block">
      <div class="section-title">基本信息</div>
      <a-form
        ref="formRef"
        layout="inline"
        class="horizontal-form"
        :model="form"
        :rules="basicRules"
      >
        <a-row :gutter="[12, 8]" style="width: 100%">
          <a-col :span="8">
            <a-form-item label="任务单号" name="orderNo">
              <a-input
                v-model:value="form.orderNo"
                size="small"
                allow-clear
                placeholder="空则自动生成"
              />
            </a-form-item>
          </a-col>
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
    </div>

    <div class="section-block">
      <a-form ref="deviceFormRef" :model="form" :rules="rules">
        <a-form-item name="deviceIds" :colon="false" class="device-list-item">
          <CheckTaskDeviceList
            title="适用设备"
            v-model:device-ids="form.deviceIds"
            v-model:include-auxiliary-device-ids="form.includeAuxiliaryDeviceIds"
            v-model:excluded-auxiliaries="form.excludedAuxiliaries"
            biz-label="保养"
            @change="onDeviceIdsChange"
          />
        </a-form-item>
      </a-form>
      <div class="form-hint">
        保存后按所选设备匹配已启用的保养方案生成任务明细。同日同设备同方案已有待执行行时不会重复创建。有辅助设备的行可勾选一起保养，勾选后在该行下方展示辅助设备清单，可移除本次不纳入的辅助设备，其余与主设备进入同一张工单。辅助设备没有匹配方案时，沿用主设备匹配到的方案。
      </div>
    </div>

    <div v-if="previewRows.length" class="section-block">
      <div class="section-title">匹配方案</div>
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
  </FormCreateShell>
</template>

<script>
export default { name: 'MaintainOrderCreateView' }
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
  createManualMaintainOrders,
  equipmentState,
  previewMaintainPlanMatches,
} from '@/store/equipmentStore'
import WorkOrderOwnerSelect from '@/views/production/components/WorkOrderOwnerSelect.vue'
import CheckTaskDeviceList from './components/CheckTaskDeviceList.vue'

const route = useRoute()
const { goBack } = useFormCreatePage(() => route.meta?.listPath || '/equipment/maintain-orders')

const formRef = ref(null)
const deviceFormRef = ref(null)
const saving = ref(false)
const form = reactive({
  orderNo: '',
  planDate: dayjs().format('YYYY-MM-DD'),
  assignType: SCHEDULE_ASSIGN_TYPE.PERSON,
  assigneeNames: [],
  groupId: undefined,
  deviceIds: [],
  includeAuxiliaryDeviceIds: [],
  excludedAuxiliaries: [],
  remark: '',
})

const assignTypeOpts = SCHEDULE_ASSIGN_TYPE_OPTIONS
const groupOpts = computed(() =>
  getEnabledEmployeeGroups().map((g) => ({
    value: g.id,
    label: `${g.name}${g.leaderName ? `（组长 ${g.leaderName}）` : ''}`,
  })),
)

const previewColumns = [
  { title: '序号', key: 'index', width: 56, align: 'center' },
  { title: '设备编码', dataIndex: 'deviceCode', width: 140 },
  { title: '设备名称', dataIndex: 'deviceName', ellipsis: true },
  { title: '方案', key: 'planName', ellipsis: true },
]

const previewRows = computed(() => {
  void equipmentState.devices.length
  void equipmentState.maintainPlans.length
  if (!form.deviceIds.length) return []
  return previewMaintainPlanMatches({
    deviceIds: form.deviceIds,
    includeAuxiliaryDeviceIds: form.includeAuxiliaryDeviceIds,
    excludedAuxiliaries: form.excludedAuxiliaries,
    planDate: form.planDate,
  })
})

function onDeviceIdsChange() {
  deviceFormRef.value?.validateFields?.(['deviceIds']).catch(() => {})
}

const deviceOwnerText = computed(() => {
  void equipmentState.devices.length
  const rows = previewRows.value
  const ids = rows.length ? rows.map((row) => row.deviceId) : form.deviceIds.filter(Boolean)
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

const basicRules = {
  planDate: [{ required: true, message: '请选择计划日期', trigger: 'change' }],
  assignType: [{ required: true, message: '请选择派工方式', trigger: 'change' }],
  assigneeNames: [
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

const rules = {
  deviceIds: [
    {
      validator: async (_r, v) => {
        if (!Array.isArray(v) || !v.length) throw new Error('请添加设备')
      },
      trigger: 'change',
    },
  ],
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

function onAssignTypeChange() {
  form.assigneeNames = []
  form.groupId = undefined
}

async function handleSave() {
  try {
    await formRef.value?.validate()
    await deviceFormRef.value?.validate()
  } catch {
    return
  }
  saving.value = true
  try {
    const res = createManualMaintainOrders({
      orderNo: form.orderNo,
      planDate: form.planDate,
      assignType: form.assignType,
      assigneeNames: form.assigneeNames,
      groupId: form.groupId,
      deviceIds: form.deviceIds,
      includeAuxiliaryDeviceIds: form.includeAuxiliaryDeviceIds,
      excludedAuxiliaries: form.excludedAuxiliaries,
      remark: form.remark,
    })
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
.section-block + .section-block {
  margin-top: 8px;
}
.device-list-item {
  margin-bottom: 0;
}
.device-list-item :deep(.ant-form-item-control-input) {
  min-height: 0;
}
</style>
