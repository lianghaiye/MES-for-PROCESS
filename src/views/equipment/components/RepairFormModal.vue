<template>
  <a-modal
    :open="open"
    title="设备报修"
    :confirm-loading="saving"
    :width="720"
    :mask-closable="false"
    destroy-on-close
    @cancel="handleCancel"
  >
    <div class="modal-basic-card">
      <div class="section-title">基本信息</div>
      <a-form
        ref="formRef"
        :model="form"
        :rules="rules"
        layout="inline"
        class="header-form horizontal-form"
      >
        <a-row :gutter="[12, 8]" style="width: 100%">
          <a-col :span="24">
            <a-form-item label="设备" name="deviceId" required>
              <a-select
                v-model:value="form.deviceId"
                size="small"
                show-search
                option-filter-prop="label"
                placeholder="请选择设备"
                :options="deviceOpts"
                style="width: 100%"
              />
            </a-form-item>
          </a-col>
          <a-col :span="12">
            <a-form-item label="报修人" name="reporter">
              <a-input v-model:value="form.reporter" size="small" placeholder="请输入报修人" />
            </a-form-item>
          </a-col>
          <a-col :span="24">
            <a-form-item label="故障描述" name="faultDesc" required class="remark-item">
              <a-textarea
                v-model:value="form.faultDesc"
                :rows="3"
                size="small"
                placeholder="请描述故障现象"
              />
            </a-form-item>
          </a-col>
          <a-col :span="24">
            <a-form-item label="备注" class="remark-item">
              <a-input v-model:value="form.remark" size="small" allow-clear />
            </a-form-item>
          </a-col>
        </a-row>
      </a-form>
    </div>

    <div v-if="faultChoices.length" class="aux-block">
      <div class="section-title">辅助设备</div>
      <p class="aux-hint">
        已带出该设备挂靠的辅助设备。可多选实际报修的设备，默认勾选当前设备。每台设备各生成一张维修单。
      </p>
      <a-table
        :columns="auxColumns"
        :data-source="faultChoices"
        row-key="id"
        size="small"
        :pagination="false"
        :row-selection="rowSelection"
      >
        <template #bodyCell="{ column, record }">
          <template v-if="column.key === 'relation'">
            {{ record.relation }}
          </template>
          <template v-else-if="column.key === 'status'">
            <a-tag>{{ record.status || '—' }}</a-tag>
            <a-tag v-if="record.archived" color="warning">已归档</a-tag>
          </template>
          <template v-else>{{ display(record[column.dataIndex]) }}</template>
        </template>
      </a-table>
    </div>

    <template #footer>
      <a-button @click="handleCancel">取消</a-button>
      <a-button type="primary" :loading="saving" @click="handleSave">确定</a-button>
    </template>
  </a-modal>
</template>

<script setup>
import { computed, reactive, ref, watch } from 'vue'
import { Modal, message } from 'ant-design-vue'
import {
  addRepairOrder,
  equipmentState,
  getDeviceById,
  listAuxiliaryDevices,
} from '@/store/equipmentStore'

const props = defineProps({ open: { type: Boolean, default: false } })
const emit = defineEmits(['update:open', 'saved'])

const formRef = ref(null)
const saving = ref(false)
const form = reactive(emptyForm())
const rules = {
  deviceId: [{ required: true, message: '请选择设备', trigger: 'change' }],
  faultDesc: [{ required: true, message: '请填写故障描述', trigger: 'blur' }],
}

const auxColumns = [
  { title: '关系', key: 'relation', width: 90 },
  { title: '设备编码', dataIndex: 'code', width: 120 },
  { title: '设备名称', dataIndex: 'name', ellipsis: true },
  { title: '设备类型', dataIndex: 'category', width: 110 },
  { title: '状态', key: 'status', width: 140 },
]

const deviceOpts = computed(() =>
  equipmentState.devices
    .filter((d) => !d.archived)
    .map((d) => ({
      label: `${d.code} ${d.name}`,
      value: d.id,
    })),
)

const faultChoices = computed(() => {
  void equipmentState.devices.length
  const parent = getDeviceById(form.deviceId)
  if (!parent) return []
  const auxiliaries = listAuxiliaryDevices(parent.id)
  if (!auxiliaries.length) return []
  return [
    { ...parent, relation: '本设备' },
    ...auxiliaries.map((row) => ({ ...row, relation: '辅助设备' })),
  ]
})

const rowSelection = computed(() => ({
  selectedRowKeys: form.faultDeviceIds,
  onChange: (keys) => {
    form.faultDeviceIds = keys
  },
  getCheckboxProps: (record) => ({
    disabled: Boolean(record.archived),
  }),
}))

function emptyForm() {
  return {
    deviceId: undefined,
    faultDeviceIds: [],
    reporter: '',
    faultDesc: '',
    remark: '',
  }
}

function display(value) {
  return value != null && String(value).trim() !== '' ? value : '—'
}

function isDirty() {
  return Boolean(form.deviceId || form.reporter || form.faultDesc || form.remark)
}

watch(
  () => props.open,
  (open) => {
    if (!open) return
    Object.assign(form, emptyForm())
  },
)

watch(
  () => form.deviceId,
  (id) => {
    form.faultDeviceIds = id ? [id] : []
  },
)

function closeModal() {
  emit('update:open', false)
}

function handleCancel() {
  if (!isDirty()) {
    closeModal()
    return
  }
  Modal.confirm({
    title: '内容未保存，确认离开？',
    okText: '离开',
    cancelText: '继续编辑',
    onOk: () => closeModal(),
  })
}

async function handleSave() {
  try {
    await formRef.value?.validate()
  } catch {
    return
  }
  const faultIds = faultChoices.value.length
    ? [...new Set((form.faultDeviceIds || []).filter(Boolean))]
    : [form.deviceId]
  if (!faultIds.length) {
    message.warning('请至少选择一台报修设备')
    return
  }
  for (const faultId of faultIds) {
    const fault = getDeviceById(faultId)
    if (!fault) {
      message.warning('请选择报修设备')
      return
    }
    if (fault.archived) {
      message.warning(`「${fault.code || ''} ${fault.name || ''}」已归档，不能报修`)
      return
    }
  }
  saving.value = true
  try {
    const created = []
    for (const faultId of faultIds) {
      const parentId = form.deviceId && faultId !== form.deviceId ? form.deviceId : ''
      const res = addRepairOrder({
        deviceId: faultId,
        parentDeviceId: parentId,
        reporter: form.reporter,
        faultDesc: form.faultDesc,
        remark: form.remark,
        source: '人工报修',
      })
      if (!res.ok) {
        message.warning(res.message || '报修失败')
        if (created.length) emit('saved')
        return
      }
      created.push(res.order)
    }
    if (created.length === 1) {
      message.success(`已创建维修单 ${created[0].orderNo}`)
    } else {
      message.success(`已创建 ${created.length} 张维修单`)
    }
    closeModal()
    emit('saved')
  } finally {
    saving.value = false
  }
}
</script>

<style lang="less" scoped>
.section-title {
  margin-bottom: 8px;
  font-size: var(--fs-section, 14px);
  font-weight: 600;
  color: #1f2329;
}

.aux-block {
  margin-top: 12px;
}

.aux-hint {
  margin: 0 0 8px;
  font-size: var(--fs-aux, 12px);
  line-height: 18px;
  color: #86909c;
}
</style>
