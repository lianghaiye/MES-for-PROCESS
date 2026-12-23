<template>
  <div class="check-task-device-list">
    <div class="list-head">
      <div class="list-head-left">
        <div v-if="title" class="list-title">{{ title }}</div>
        <span class="list-count">已选 {{ selectedCount }} 台</span>
      </div>
      <a-button size="small" @click="pickerOpen = true">添加设备</a-button>
    </div>
    <a-table
      :columns="columns"
      :data-source="rows"
      row-key="id"
      size="small"
      :pagination="false"
      :show-expand-column="false"
      :expanded-row-keys="expandedKeys"
      :locale="{ emptyText }"
    >
      <template #headerCell="{ column }">
        <template v-if="column.key === 'auxiliary' && allowAuxiliaryOnly">
          <span class="aux-head">
            维修辅助设备
            <a-tooltip title="勾选后只维修辅助设备，主设备不修。不勾选则只维修本设备。">
              <QuestionCircleOutlined class="aux-tip" />
            </a-tooltip>
          </span>
        </template>
        <template v-else>{{ column.title }}</template>
      </template>
      <template #bodyCell="{ column, record, index }">
        <template v-if="column.key === 'index'">{{ index + 1 }}</template>
        <template v-else-if="column.key === 'status'">
          <a-tag v-if="record.status" :color="statusColor(record.status)">
            {{ record.status }}
          </a-tag>
          <span v-else>—</span>
        </template>
        <template v-else-if="column.key === 'parent'">
          {{ display(record.parentText) }}
        </template>
        <template v-else-if="column.key === 'auxiliary'">
          <a-checkbox
            :checked="record.includeAuxiliaries"
            :disabled="!record.hasAuxiliaries"
            @change="(e) => onToggleAuxiliary(record, e.target.checked)"
          >
            <template v-if="!allowAuxiliaryOnly">一起{{ bizLabel }}</template>
          </a-checkbox>
        </template>
        <template v-else-if="column.key === 'action'">
          <a-button type="link" size="small" danger @click="removeDevice(record.id)">移除</a-button>
        </template>
        <template v-else>{{ display(record[column.dataIndex]) }}</template>
      </template>
      <template #expandedRowRender="{ record }">
        <div class="aux-block">
          <div class="aux-title">
            {{ allowAuxiliaryOnly ? '维修辅助设备' : '辅助设备' }}（{{
              record.auxiliaries.length
            }}）
          </div>
          <a-table
            :columns="auxColumns"
            :data-source="record.auxiliaries"
            row-key="id"
            size="small"
            :pagination="false"
          >
            <template #bodyCell="{ column, record: aux, index }">
              <template v-if="column.key === 'index'">{{ index + 1 }}</template>
              <template v-else-if="column.key === 'status'">
                <a-tag v-if="aux.status" :color="statusColor(aux.status)">
                  {{ aux.status }}
                </a-tag>
                <span v-else>—</span>
              </template>
              <template v-else-if="column.key === 'action'">
                <a-button
                  type="link"
                  size="small"
                  danger
                  @click="removeAuxiliary(record.id, aux.id)"
                >
                  移除
                </a-button>
              </template>
              <template v-else>{{ display(aux[column.dataIndex]) }}</template>
            </template>
          </a-table>
        </div>
      </template>
    </a-table>

    <SelectEquipmentDeviceModal
      v-model:open="pickerOpen"
      :title="pickerTitle"
      :selected-ids="deviceIds"
      @confirm="onPicked"
    />
  </div>
</template>

<script>
export default { name: 'CheckTaskDeviceList' }
</script>

<script setup>
import { computed, ref, watch } from 'vue'
import { QuestionCircleOutlined } from '@ant-design/icons-vue'
import { EQUIPMENT_STATUS } from '@/mock/equipmentSeed'
import {
  equipmentState,
  getDeviceById,
  listAuxiliaryDevices,
  listParentDevices,
} from '@/store/equipmentStore'
import SelectEquipmentDeviceModal from './SelectEquipmentDeviceModal.vue'

const props = defineProps({
  deviceIds: { type: Array, default: () => [] },
  includeAuxiliaryDeviceIds: { type: Array, default: () => [] },
  excludedAuxiliaries: { type: Array, default: () => [] },
  bizLabel: { type: String, default: '点检' },
  emptyText: { type: String, default: '请添加设备' },
  title: { type: String, default: '' },
  pickerTitle: { type: String, default: '选择适用设备' },
  /** 维修：可只修辅助设备，主设备可移除后留下辅助设备 */
  allowAuxiliaryOnly: { type: Boolean, default: false },
})

const emit = defineEmits([
  'update:deviceIds',
  'update:includeAuxiliaryDeviceIds',
  'update:excludedAuxiliaries',
  'change',
])

const pickerOpen = ref(false)

const columns = computed(() => {
  const list = [
    { title: '序号', key: 'index', width: 56, align: 'center' },
    { title: '设备编码', dataIndex: 'code', width: 140 },
    { title: '设备名称', dataIndex: 'name', ellipsis: true },
    { title: '分类', dataIndex: 'category', width: 110 },
    { title: '状态', key: 'status', width: 100 },
  ]
  if (props.allowAuxiliaryOnly) {
    list.push({ title: '上级设备', key: 'parent', width: 180, ellipsis: true })
  }
  list.push(
    {
      title: props.allowAuxiliaryOnly ? '维修辅助设备' : '辅助设备',
      key: 'auxiliary',
      width: props.allowAuxiliaryOnly ? 160 : 140,
    },
    { title: '操作', key: 'action', width: 80 },
  )
  return list
})

const auxColumns = [
  { title: '序号', key: 'index', width: 56, align: 'center' },
  { title: '设备编码', dataIndex: 'code', width: 140 },
  { title: '设备名称', dataIndex: 'name', ellipsis: true },
  { title: '分类', dataIndex: 'category', width: 110 },
  { title: '状态', key: 'status', width: 100 },
  { title: '操作', key: 'action', width: 80 },
]

function excludeKey(parentId, auxId) {
  return `${parentId}::${auxId}`
}

function excludedKeySet(list = props.excludedAuxiliaries) {
  return new Set(
    (list || [])
      .map((item) => excludeKey(item?.parentId, item?.auxId))
      .filter((key) => key !== '::'),
  )
}

function ledgerAuxiliaries(deviceId) {
  return listAuxiliaryDevices(deviceId).filter(
    (aux) => aux && !aux.archived && aux.status !== EQUIPMENT_STATUS.SCRAPPED,
  )
}

function usableAuxiliaries(deviceId, excluded = excludedKeySet()) {
  return ledgerAuxiliaries(deviceId).filter((aux) => !excluded.has(excludeKey(deviceId, aux.id)))
}

function parentText(deviceId) {
  return listParentDevices(deviceId)
    .map((parent) => [parent.code, parent.name].filter(Boolean).join(' '))
    .filter(Boolean)
    .join('、')
}

const rows = computed(() => {
  void equipmentState.devices.length
  const included = new Set(props.includeAuxiliaryDeviceIds || [])
  const excluded = excludedKeySet()
  const selected = new Set(props.deviceIds || [])
  return (props.deviceIds || [])
    .map((id) => {
      const device = getDeviceById(id)
      if (!device) return null
      let auxiliaries = usableAuxiliaries(id, excluded)
      if (props.allowAuxiliaryOnly) {
        auxiliaries = auxiliaries.filter((aux) => !selected.has(aux.id))
      }
      return {
        id: device.id,
        code: device.code,
        name: device.name,
        category: device.category,
        status: device.status,
        parentText: parentText(device.id),
        auxiliaries,
        hasAuxiliaries: props.allowAuxiliaryOnly
          ? ledgerAuxiliaries(id).some((aux) => !selected.has(aux.id))
          : ledgerAuxiliaries(id).length > 0,
        includeAuxiliaries: auxiliaries.length > 0 && included.has(device.id),
      }
    })
    .filter(Boolean)
})

const selectedCount = computed(() => {
  if (!props.allowAuxiliaryOnly) return rows.value.length
  const ids = new Set()
  rows.value.forEach((row) => {
    if (row.includeAuxiliaries) {
      row.auxiliaries.forEach((aux) => ids.add(aux.id))
      return
    }
    ids.add(row.id)
  })
  return ids.size
})

const expandedKeys = computed(() =>
  rows.value.filter((row) => row.includeAuxiliaries).map((row) => row.id),
)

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

function emitState(deviceIds, includeAuxiliaryDeviceIds, excludedAuxiliaries) {
  emit('update:deviceIds', deviceIds)
  emit('update:includeAuxiliaryDeviceIds', includeAuxiliaryDeviceIds)
  emit('update:excludedAuxiliaries', excludedAuxiliaries)
  emit('change', deviceIds)
}

function pruneExcluded(deviceIds, excluded) {
  const selected = new Set(deviceIds)
  return (excluded || []).filter(
    (item) => item?.parentId && item?.auxId && selected.has(item.parentId),
  )
}

function pruneIncludeIds(deviceIds, includeIds, excluded) {
  const selected = new Set(deviceIds)
  const excludedSet = excludedKeySet(excluded)
  return (includeIds || []).filter(
    (id) =>
      selected.has(id) && ledgerAuxiliaries(id).length && usableAuxiliaries(id, excludedSet).length,
  )
}

function clearParentExclusions(parentId, excluded) {
  return (excluded || []).filter((item) => item?.parentId !== parentId)
}

function onPicked(ids) {
  const nextIds = [...new Set((ids || []).filter(Boolean))]
  const excluded = pruneExcluded(nextIds, props.excludedAuxiliaries)
  emitState(nextIds, pruneIncludeIds(nextIds, props.includeAuxiliaryDeviceIds, excluded), excluded)
}

function onToggleAuxiliary(record, checked) {
  const deviceIds = [...(props.deviceIds || [])]
  const current = new Set(props.includeAuxiliaryDeviceIds || [])
  let excluded = [...(props.excludedAuxiliaries || [])]
  if (checked) {
    excluded = clearParentExclusions(record.id, excluded)
    if (!ledgerAuxiliaries(record.id).length) return
    current.add(record.id)
  } else {
    current.delete(record.id)
    excluded = clearParentExclusions(record.id, excluded)
  }
  emitState(deviceIds, pruneIncludeIds(deviceIds, [...current], excluded), excluded)
}

function removeDevice(id) {
  let nextIds = (props.deviceIds || []).filter((item) => item !== id)
  if (props.allowAuxiliaryOnly && (props.includeAuxiliaryDeviceIds || []).includes(id)) {
    usableAuxiliaries(id).forEach((aux) => {
      if (aux?.id && !nextIds.includes(aux.id)) nextIds.push(aux.id)
    })
  }
  const excluded = pruneExcluded(nextIds, props.excludedAuxiliaries)
  emitState(nextIds, pruneIncludeIds(nextIds, props.includeAuxiliaryDeviceIds, excluded), excluded)
}

function removeAuxiliary(parentId, auxId) {
  const deviceIds = [...(props.deviceIds || [])]
  const excluded = [...(props.excludedAuxiliaries || [])]
  if (!excluded.some((item) => item.parentId === parentId && item.auxId === auxId)) {
    excluded.push({ parentId, auxId })
  }
  emitState(
    deviceIds,
    pruneIncludeIds(deviceIds, props.includeAuxiliaryDeviceIds, excluded),
    pruneExcluded(deviceIds, excluded),
  )
}

watch(
  () => [...(props.deviceIds || [])],
  (ids) => {
    const excluded = pruneExcluded(ids, props.excludedAuxiliaries)
    const pruned = pruneIncludeIds(ids, props.includeAuxiliaryDeviceIds, excluded)
    if (excluded.length !== (props.excludedAuxiliaries || []).length) {
      emit('update:excludedAuxiliaries', excluded)
    }
    if (pruned.length !== (props.includeAuxiliaryDeviceIds || []).length) {
      emit('update:includeAuxiliaryDeviceIds', pruned)
    }
  },
)
</script>

<style lang="less" scoped>
.check-task-device-list {
  width: 100%;
}

.list-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 8px;
}

.list-head-left {
  min-width: 0;
}

.list-title {
  margin-bottom: 4px;
  font-size: var(--fs-section, 16px);
  font-weight: 600;
  color: #1f2329;
}

.list-count {
  color: #86909c;
  font-size: var(--fs-aux, 12px);
}

.aux-block {
  padding: 4px 0 4px 24px;
}

.aux-title {
  margin-bottom: 8px;
  color: #4e5969;
  font-size: var(--fs-body, 14px);
  font-weight: 600;
}

.aux-head {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.aux-tip {
  color: #86909c;
  font-size: var(--fs-aux, 12px);
}
</style>
