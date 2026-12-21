<template>
  <div class="modal-basic-card section-block aux-section">
    <div class="section-title-row">
      <div class="section-title">辅助设备</div>
      <a-space :size="8">
        <a-button size="small" @click="pickerOpen = true">添加辅助设备</a-button>
        <a-button size="small" @click="createOpen = true">新增辅助设备</a-button>
      </a-space>
    </div>
    <p class="aux-hint">
      辅助设备也是设备台账。一台辅助设备可以挂在多台主设备上。移除只解除挂接，不删除台账。
    </p>
    <a-table
      :columns="columns"
      :data-source="rows"
      row-key="rowKey"
      size="small"
      :pagination="false"
      :locale="{ emptyText: '还没有辅助设备' }"
    >
      <template #bodyCell="{ column, record, index }">
        <template v-if="column.key === 'index'">{{ index + 1 }}</template>
        <template v-else-if="column.key === 'source'">
          <a-tag :color="record.draft ? 'processing' : 'default'">
            {{ record.draft ? '本次新增' : '已有台账' }}
          </a-tag>
        </template>
        <template v-else-if="column.key === 'status'">
          <a-tag v-if="record.status" :color="statusColor(record.status)">
            {{ record.status }}
          </a-tag>
          <span v-else>—</span>
          <a-tag v-if="record.archived" color="warning">已归档</a-tag>
        </template>
        <template v-else-if="column.key === 'action'">
          <a-button type="link" size="small" danger @click="removeRow(record)">移除</a-button>
        </template>
        <template v-else>{{ display(record[column.dataIndex]) }}</template>
      </template>
    </a-table>

    <SelectEquipmentDeviceModal
      v-model:open="pickerOpen"
      title="选择辅助设备"
      :selected-ids="existingIds"
      :exclude-ids="mainDeviceId ? [mainDeviceId] : []"
      @confirm="onPicked"
    />
    <DeviceAuxiliaryCreateModal
      v-model:open="createOpen"
      :reserved-codes="reservedCodes"
      @confirm="onCreated"
    />
  </div>
</template>

<script>
export default { name: 'DeviceAuxiliarySection' }
</script>

<script setup>
import { computed, ref } from 'vue'
import { Modal } from 'ant-design-vue'
import { EQUIPMENT_STATUS } from '@/mock/equipmentSeed'
import { getDeviceById } from '@/store/equipmentStore'
import SelectEquipmentDeviceModal from './SelectEquipmentDeviceModal.vue'
import DeviceAuxiliaryCreateModal from './DeviceAuxiliaryCreateModal.vue'

const props = defineProps({
  mainDeviceId: { type: String, default: '' },
  mainCode: { type: String, default: '' },
  existingIds: { type: Array, default: () => [] },
  drafts: { type: Array, default: () => [] },
})
const emit = defineEmits(['update:existingIds', 'update:drafts'])

const pickerOpen = ref(false)
const createOpen = ref(false)

const columns = [
  { title: '序号', key: 'index', width: 56, align: 'center' },
  { title: '来源', key: 'source', width: 100 },
  { title: '设备编码', dataIndex: 'code', width: 140 },
  { title: '设备名称', dataIndex: 'name', ellipsis: true },
  { title: '设备类型', dataIndex: 'category', width: 110 },
  { title: '规格型号', dataIndex: 'model', width: 120 },
  { title: '状态', key: 'status', width: 140 },
  { title: '操作', key: 'action', width: 80 },
]

const reservedCodes = computed(() => {
  const codes = (props.drafts || []).map((row) => String(row.code || '').trim()).filter(Boolean)
  const mainCode = String(props.mainCode || '').trim()
  if (mainCode) codes.push(mainCode)
  return codes
})

const rows = computed(() => {
  const existing = (props.existingIds || []).map((id) => {
    const device = getDeviceById(id) || {}
    return {
      rowKey: `exist-${id}`,
      id,
      draft: false,
      code: device.code,
      name: device.name,
      category: device.category,
      model: device.model,
      status: device.status,
      archived: Boolean(device.archived),
    }
  })
  const drafts = (props.drafts || []).map((row) => ({
    rowKey: row.draftKey,
    draftKey: row.draftKey,
    draft: true,
    code: row.code,
    name: row.name,
    category: row.category,
    model: row.model,
    status: row.status,
    archived: false,
  }))
  return [...existing, ...drafts]
})

function display(value) {
  return value != null && String(value).trim() !== '' ? value : '—'
}

function statusColor(status) {
  if (status === EQUIPMENT_STATUS.IN_USE) return 'success'
  if (status === EQUIPMENT_STATUS.REPAIRING) return 'error'
  if (status === EQUIPMENT_STATUS.FAULT) return 'magenta'
  if (status === EQUIPMENT_STATUS.IDLE) return 'warning'
  return 'default'
}

function onPicked(ids) {
  emit('update:existingIds', [...new Set((ids || []).filter(Boolean))])
}

function onCreated(payload) {
  const draftKey = `draft-${Date.now()}-${(props.drafts || []).length + 1}`
  emit('update:drafts', [...(props.drafts || []), { ...payload, draftKey }])
}

function removeRow(record) {
  Modal.confirm({
    title: '移除辅助设备',
    content: record.draft
      ? `确定移除本次新增的「${record.name || '辅助设备'}」吗？`
      : `确定解除「${record.code || ''} ${record.name || ''}」的挂接吗？台账仍保留。`,
    okText: '移除',
    cancelText: '取消',
    onOk() {
      if (record.draft) {
        emit(
          'update:drafts',
          (props.drafts || []).filter((row) => row.draftKey !== record.draftKey),
        )
        return
      }
      emit(
        'update:existingIds',
        (props.existingIds || []).filter((id) => id !== record.id),
      )
    },
  })
}
</script>

<style lang="less" scoped>
.aux-section {
  padding-bottom: 16px;
}

.section-title-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 8px;
}

.section-title {
  font-size: var(--fs-section, 14px);
  font-weight: 600;
  color: #1f2329;
}

.aux-hint {
  margin: 0 0 8px;
  font-size: var(--fs-aux, 12px);
  line-height: 18px;
  color: #86909c;
}
</style>
