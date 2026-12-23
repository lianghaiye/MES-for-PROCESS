<template>
  <a-modal
    :open="open"
    title="编辑任务"
    :width="520"
    :mask-closable="false"
    destroy-on-close
    :confirm-loading="saving"
    @cancel="handleCancel"
    @ok="handleOk"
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
          <a-col :span="12">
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
          <a-col v-if="form.assignType === SCHEDULE_ASSIGN_TYPE.PERSON" :span="24">
            <a-form-item label="执行人" name="assigneeNames" required>
              <WorkOrderOwnerSelect
                v-model="form.assigneeNames"
                multiple
                size="small"
                placeholder="搜索或选择执行人（可多选）"
              />
            </a-form-item>
          </a-col>
          <a-col v-else-if="form.assignType === SCHEDULE_ASSIGN_TYPE.GROUP" :span="24">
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
          <a-col v-else :span="24">
            <a-form-item label="设备负责人">
              <span class="assign-readonly">按各设备责任人派工</span>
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
  </a-modal>
</template>

<script>
export default { name: 'EquipmentOrderHeaderEditModal' }
</script>

<script setup>
/**
 * 待执行点检/巡检/保养工单头编辑：计划日期、派工、备注
 */
import { computed, reactive, ref, watch } from 'vue'
import { message } from 'ant-design-vue'
import { SCHEDULE_ASSIGN_TYPE, SCHEDULE_ASSIGN_TYPE_OPTIONS } from '@/mock/equipmentSeed'
import { getEnabledEmployeeGroups } from '@/store/employeeGroupStore'
import {
  getCheckOrderById,
  getMaintainOrderById,
  updatePendingCheckOrder,
  updatePendingMaintainOrder,
} from '@/store/equipmentStore'
import WorkOrderOwnerSelect from '@/views/production/components/WorkOrderOwnerSelect.vue'

const props = defineProps({
  open: { type: Boolean, default: false },
  /** check | maintain */
  kind: { type: String, default: 'check' },
  orderId: { type: String, default: '' },
})

const emit = defineEmits(['update:open', 'saved'])

const formRef = ref(null)
const saving = ref(false)
const form = reactive({
  planDate: undefined,
  assignType: SCHEDULE_ASSIGN_TYPE.PERSON,
  assigneeNames: [],
  groupId: undefined,
  remark: '',
})

const assignTypeOpts = SCHEDULE_ASSIGN_TYPE_OPTIONS
const groupOpts = computed(() =>
  getEnabledEmployeeGroups().map((g) => ({
    value: g.id,
    label: `${g.name}${g.leaderName ? `（组长 ${g.leaderName}）` : ''}`,
  })),
)

const rules = {
  planDate: [{ required: true, message: '请选择计划日期', trigger: 'change' }],
  assignType: [{ required: true, message: '请选择派工方式', trigger: 'change' }],
  assigneeNames: [
    {
      validator: async (_r, v) => {
        if (form.assignType !== SCHEDULE_ASSIGN_TYPE.PERSON) return
        const list = Array.isArray(v)
          ? v.filter(Boolean)
          : String(v || '')
              .split(/[,，、;；]+/)
              .map((item) => item.trim())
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

function splitExecutor(text) {
  return String(text || '')
    .split(/[,，、;；]+/)
    .map((s) => s.trim())
    .filter(Boolean)
}

function fillForm(order) {
  if (!order) return
  form.planDate = order.planDate || undefined
  form.assignType = order.assignType || SCHEDULE_ASSIGN_TYPE.PERSON
  form.assigneeNames =
    form.assignType === SCHEDULE_ASSIGN_TYPE.PERSON ? splitExecutor(order.executor) : []
  form.groupId =
    form.assignType === SCHEDULE_ASSIGN_TYPE.GROUP ? order.groupId || undefined : undefined
  form.remark = order.remark || ''
}

watch(
  () => [props.open, props.orderId, props.kind],
  ([visible]) => {
    if (!visible || !props.orderId) return
    const order =
      props.kind === 'maintain'
        ? getMaintainOrderById(props.orderId)
        : getCheckOrderById(props.orderId)
    fillForm(order)
  },
)

function onAssignTypeChange() {
  form.assigneeNames = []
  form.groupId = undefined
  formRef.value?.clearValidate?.(['assigneeNames', 'groupId'])
}

function handleCancel() {
  emit('update:open', false)
}

async function handleOk() {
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
      remark: form.remark,
    }
    const res =
      props.kind === 'maintain'
        ? updatePendingMaintainOrder(props.orderId, payload)
        : updatePendingCheckOrder(props.orderId, payload)
    if (!res.ok) {
      message.warning(res.message || '保存失败')
      return
    }
    message.success('保存成功')
    emit('saved', res.order)
    emit('update:open', false)
  } finally {
    saving.value = false
  }
}
</script>

<style lang="less" scoped>
.assign-readonly {
  display: inline-block;
  min-height: 24px;
  line-height: 24px;
  color: rgba(0, 0, 0, 0.65);
  font-size: 13px;
}
</style>
