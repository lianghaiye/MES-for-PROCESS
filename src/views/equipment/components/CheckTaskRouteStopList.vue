<template>
  <div class="check-task-route-stop-list">
    <div class="list-head">
      <div class="list-head-left">
        <div v-if="title" class="list-title">{{ title }}</div>
        <span class="list-count">已选 {{ selectedCount }} 站</span>
      </div>
      <a-space :size="8">
        <a-button size="small" @click="pickerOpen = true">添加设备</a-button>
        <a-button size="small" @click="addStop">添加站点</a-button>
      </a-space>
    </div>
    <a-table
      :columns="stopColumns"
      :data-source="stops"
      row-key="id"
      size="small"
      :pagination="false"
      :show-expand-column="false"
      :expanded-row-keys="expandedStopKeys"
      :scroll="{ x: 1380 }"
      :locale="{ emptyText: '请添加设备或站点' }"
    >
      <template #bodyCell="{ column, record, index }">
        <template v-if="column.key === 'seq'">{{ index + 1 }}</template>
        <template v-else-if="column.key === 'code'">
          <EquipmentDeviceSelect
            v-if="record.inlineDevice"
            :model-value="record.deviceId"
            :exclude-ids="excludeIdsFor(record)"
            picker-title="选择巡检设备"
            @change="(v) => onInlineDeviceChange(record, v)"
          />
          <span v-else>{{ record.deviceCode || '—' }}</span>
        </template>
        <template v-else-if="column.key === 'name'">{{ record.deviceName || '—' }}</template>
        <template v-else-if="column.key === 'category'">
          {{ categoryText(record.deviceId) }}
        </template>
        <template v-else-if="column.key === 'status'">
          <a-tag
            v-if="statusText(record.deviceId)"
            :color="statusColor(statusText(record.deviceId))"
          >
            {{ statusText(record.deviceId) }}
          </a-tag>
          <span v-else>—</span>
        </template>
        <template v-else-if="column.key === 'auxiliary'">
          <a-checkbox
            :checked="record.includeAuxiliaries"
            :disabled="!hasAuxiliaries(record.deviceId)"
            @change="(e) => onToggleAuxiliary(record, e.target.checked)"
          >
            一起巡检
          </a-checkbox>
        </template>
        <template v-else-if="column.key === 'requireScan'">
          <a-switch v-model:checked="record.requireScan" size="small" />
        </template>
        <template v-else-if="column.key === 'requireCheckItems'">
          <a-switch v-model:checked="record.requireCheckItems" size="small" />
        </template>
        <template v-else-if="column.key === 'action'">
          <a-space :size="4">
            <a-button type="link" size="small" :disabled="index === 0" @click="moveStop(index, -1)">
              上移
            </a-button>
            <a-button
              type="link"
              size="small"
              :disabled="index >= stops.length - 1"
              @click="moveStop(index, 1)"
            >
              下移
            </a-button>
            <a-button type="link" size="small" danger @click="removeStop(index)">移除</a-button>
          </a-space>
        </template>
      </template>
      <template #expandedRowRender="{ record }">
        <div class="aux-block">
          <div class="aux-title">辅助设备（{{ usableAuxiliaries(record).length }}）</div>
          <a-table
            :columns="auxColumns"
            :data-source="usableAuxiliaries(record)"
            row-key="id"
            size="small"
            :pagination="false"
          >
            <template #bodyCell="{ column, record: aux, index }">
              <template v-if="column.key === 'seq'">{{ index + 1 }}</template>
              <template v-else-if="column.key === 'status'">
                <a-tag v-if="aux.status" :color="statusColor(aux.status)">{{ aux.status }}</a-tag>
                <span v-else>—</span>
              </template>
              <template v-else-if="column.key === 'action'">
                <a-button type="link" size="small" danger @click="removeAuxiliary(record, aux.id)">
                  移除
                </a-button>
              </template>
              <template v-else>{{ aux[column.dataIndex] || '—' }}</template>
            </template>
          </a-table>
        </div>
      </template>
    </a-table>

    <SelectEquipmentDeviceModal
      v-model:open="pickerOpen"
      title="选择巡检设备"
      :selected-ids="selectedDeviceIds"
      @confirm="onPicked"
    />
  </div>
</template>

<script>
export default { name: 'CheckTaskRouteStopList' }
</script>

<script setup>
import { computed, ref } from 'vue'
import { message } from 'ant-design-vue'
import { EQUIPMENT_STATUS } from '@/mock/equipmentSeed'
import { equipmentState, getDeviceById, listAuxiliaryDevices } from '@/store/equipmentStore'
import EquipmentDeviceSelect from './EquipmentDeviceSelect.vue'
import SelectEquipmentDeviceModal from './SelectEquipmentDeviceModal.vue'

const props = defineProps({
  stops: { type: Array, default: () => [] },
  title: { type: String, default: '' },
})

const emit = defineEmits(['update:stops', 'change'])

const pickerOpen = ref(false)

const stopColumns = [
  { title: '序号', key: 'seq', width: 56, align: 'center' },
  { title: '设备编码', key: 'code', width: 240 },
  { title: '设备名称', key: 'name', ellipsis: true },
  { title: '分类', key: 'category', width: 110 },
  { title: '状态', key: 'status', width: 100 },
  { title: '辅助设备', key: 'auxiliary', width: 140 },
  { title: '需扫码', key: 'requireScan', width: 88, align: 'center' },
  { title: '必填检查项', key: 'requireCheckItems', width: 110, align: 'center' },
  { title: '操作', key: 'action', width: 180 },
]

const auxColumns = [
  { title: '序号', key: 'seq', width: 56, align: 'center' },
  { title: '设备编码', dataIndex: 'code', width: 140 },
  { title: '设备名称', dataIndex: 'name', ellipsis: true },
  { title: '分类', dataIndex: 'category', width: 110 },
  { title: '状态', key: 'status', width: 100 },
  { title: '操作', key: 'action', width: 80 },
]

const selectedDeviceIds = computed(() =>
  (props.stops || []).map((stop) => String(stop?.deviceId || '').trim()).filter(Boolean),
)
const selectedCount = computed(() => selectedDeviceIds.value.length)

const expandedStopKeys = computed(() =>
  (props.stops || [])
    .filter((stop) => stop.includeAuxiliaries && usableAuxiliaries(stop).length)
    .map((stop) => stop.id),
)

function emitStops(next) {
  emit('update:stops', next)
  emit('change', next)
}

function newStop(device, inlineDevice = false) {
  return {
    id: `stop-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    deviceId: device?.id,
    deviceCode: device?.code || '',
    deviceName: device?.name || '',
    requireScan: true,
    requireCheckItems: false,
    includeAuxiliaries: false,
    excludedAuxiliaryIds: [],
    inlineDevice,
    remark: '',
  }
}

function excludeIdsFor(stop) {
  return (props.stops || [])
    .filter((item) => item !== stop)
    .map((item) => String(item?.deviceId || '').trim())
    .filter(Boolean)
}

function addStop() {
  emitStops([...(props.stops || []), newStop(null, true)])
}

function onInlineDeviceChange(stop, deviceId) {
  const id = String(deviceId || '').trim()
  if (id && (props.stops || []).some((item) => item !== stop && item.deviceId === id)) {
    message.warning('同一路线内设备不可重复')
    return
  }
  const device = id ? getDeviceById(id) : null
  stop.deviceId = device?.id
  stop.deviceCode = device?.code || ''
  stop.deviceName = device?.name || ''
  stop.includeAuxiliaries = false
  stop.excludedAuxiliaryIds = []
  emitStops([...(props.stops || [])])
}

function ledgerAuxiliaries(deviceId) {
  void equipmentState.devices.length
  return listAuxiliaryDevices(deviceId).filter(
    (aux) => aux && !aux.archived && aux.status !== EQUIPMENT_STATUS.SCRAPPED,
  )
}

function usableAuxiliaries(stop) {
  const excluded = new Set(stop?.excludedAuxiliaryIds || [])
  return ledgerAuxiliaries(stop?.deviceId).filter((aux) => !excluded.has(aux.id))
}

function hasAuxiliaries(deviceId) {
  return ledgerAuxiliaries(deviceId).length > 0
}

function categoryText(deviceId) {
  const device = getDeviceById(deviceId)
  return device?.category || '—'
}

function statusText(deviceId) {
  const device = getDeviceById(deviceId)
  return device?.status || ''
}

function statusColor(status) {
  if (status === EQUIPMENT_STATUS.IN_USE) return 'success'
  if (status === EQUIPMENT_STATUS.REPAIRING) return 'error'
  if (status === EQUIPMENT_STATUS.FAULT) return 'magenta'
  if (status === EQUIPMENT_STATUS.IDLE) return 'warning'
  return 'default'
}

function onPicked(ids) {
  const nextIds = [...new Set((ids || []).filter(Boolean))]
  const current = new Map(
    (props.stops || [])
      .filter((stop) => String(stop?.deviceId || '').trim())
      .map((stop) => [stop.deviceId, stop]),
  )
  const kept = (props.stops || []).filter(
    (stop) => !String(stop?.deviceId || '').trim() || nextIds.includes(stop.deviceId),
  )
  const keptIds = new Set(kept.map((stop) => stop.deviceId).filter(Boolean))
  const added = nextIds
    .filter((id) => !keptIds.has(id))
    .map((id) => current.get(id) || newStop(getDeviceById(id)))
    .filter((stop) => stop.deviceId)
  emitStops([...kept, ...added])
}

function onToggleAuxiliary(stop, checked) {
  if (!checked) {
    stop.includeAuxiliaries = false
    stop.excludedAuxiliaryIds = []
    emitStops([...(props.stops || [])])
    return
  }
  if (!hasAuxiliaries(stop.deviceId)) return
  stop.excludedAuxiliaryIds = []
  stop.includeAuxiliaries = true
  emitStops([...(props.stops || [])])
}

function removeAuxiliary(stop, auxId) {
  const excluded = new Set(stop.excludedAuxiliaryIds || [])
  excluded.add(auxId)
  stop.excludedAuxiliaryIds = [...excluded]
  if (!usableAuxiliaries(stop).length) stop.includeAuxiliaries = false
  emitStops([...(props.stops || [])])
}

function removeStop(index) {
  const next = [...(props.stops || [])]
  next.splice(index, 1)
  emitStops(next)
}

function moveStop(index, delta) {
  const nextIndex = index + delta
  const next = [...(props.stops || [])]
  if (nextIndex < 0 || nextIndex >= next.length) return
  const tmp = next[index]
  next[index] = next[nextIndex]
  next[nextIndex] = tmp
  emitStops(next)
}
</script>

<style lang="less" scoped>
.check-task-route-stop-list {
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
</style>
