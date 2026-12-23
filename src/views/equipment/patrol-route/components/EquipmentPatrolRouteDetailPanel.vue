<template>
  <div v-if="record" class="eq-patrol-route-detail-panel">
    <DetailSectionCard title="基本信息">
      <div class="route-basic-section">
        <div class="meta-bar">
          <div v-for="item in metaItems" :key="item.key" class="meta-item">
            <span class="field-label">{{ item.label }}</span>
            <span class="field-value" :title="item.value">
              <a-tag v-if="item.key === 'enabled'" :color="record.enabled ? 'success' : 'default'">
                {{ item.value }}
              </a-tag>
              <template v-else>{{ item.value }}</template>
            </span>
          </div>
        </div>

        <div class="info-grid">
          <div
            v-for="field in fields"
            :key="field.key"
            class="info-item"
            :class="{ 'info-item-full': field.fullRow }"
          >
            <span class="field-label">{{ field.label }}</span>
            <span class="field-value" :title="fieldText(field)">{{ fieldText(field) }}</span>
          </div>
        </div>
      </div>
    </DetailSectionCard>

    <DetailSectionCard :title="`巡检站点 (${stopList.length})`">
      <a-table
        :columns="stopColumns"
        :data-source="stopList"
        row-key="id"
        size="small"
        bordered
        :pagination="false"
        :scroll="{ x: 940 }"
      >
        <template #bodyCell="{ column, record: row, index }">
          <template v-if="column.key === 'seq'">{{ row.seq || index + 1 }}</template>
          <template v-else-if="column.key === 'device'">
            {{ display(`${row.deviceCode || ''} ${row.deviceName || ''}`.trim()) }}
          </template>
          <template v-else-if="column.key === 'auxiliary'">
            {{ auxiliaryText(row) }}
          </template>
          <template v-else-if="column.key === 'requireScan'">
            <a-tag :color="row.requireScan !== false ? 'blue' : 'default'">
              {{ row.requireScan !== false ? '是' : '否' }}
            </a-tag>
          </template>
          <template v-else-if="column.key === 'requireCheckItems'">
            <a-tag :color="row.requireCheckItems ? 'orange' : 'default'">
              {{ row.requireCheckItems ? '填表' : '打卡' }}
            </a-tag>
          </template>
          <template v-else-if="column.key === 'mode'">
            {{ row.requireCheckItems ? '到站须填检查项' : '到站确认即可' }}
          </template>
          <template v-else-if="column.key === 'remark'">
            {{ display(row.remark) }}
          </template>
        </template>
      </a-table>
      <div v-if="!stopList.length" class="empty-hint">暂无站点</div>
    </DetailSectionCard>

    <DetailSectionCard v-if="showLogs" :title="`操作日志 (${operationLogs.length})`">
      <a-table
        :columns="logColumns"
        :data-source="operationLogs"
        row-key="id"
        size="small"
        bordered
        :pagination="false"
        :locale="{ emptyText: '暂无操作日志' }"
      />
    </DetailSectionCard>
  </div>
</template>

<script>
export default { name: 'EquipmentPatrolRouteDetailPanel' }
</script>

<script setup>
import { computed } from 'vue'
import DetailSectionCard from '@/components/DetailSectionCard.vue'
import { EQUIPMENT_STATUS } from '@/mock/equipmentSeed'
import { equipmentState, listAuxiliaryDevices } from '@/store/equipmentStore'
import {
  EQUIPMENT_TEMPLATE_LOG_COLUMNS,
  ensureEquipmentTemplateOperationLogs,
} from '@/utils/equipmentTemplateOperationLog'

const props = defineProps({
  record: { type: Object, default: null },
  showLogs: { type: Boolean, default: true },
})

const stopList = computed(() => props.record?.stops || [])
const logColumns = EQUIPMENT_TEMPLATE_LOG_COLUMNS
const operationLogs = computed(() => ensureEquipmentTemplateOperationLogs(props.record))

const metaItems = computed(() => {
  const r = props.record || {}
  return [
    { key: 'enabled', label: '状态', value: r.enabled ? '启用' : '停用' },
    { key: 'creator', label: '创建人', value: display(r.creator) },
    { key: 'createdAt', label: '创建时间', value: display(r.createdAt) },
    { key: 'updater', label: '更新人', value: display(r.updater) },
    { key: 'updatedAt', label: '更新时间', value: display(r.updatedAt) },
  ]
})

const fields = computed(() => [
  { key: 'code', label: '路线编码' },
  { key: 'name', label: '路线名称' },
  { key: 'workshop', label: '所属车间' },
  {
    key: 'stopCount',
    label: '站点数',
    format: () => String(stopList.value.length),
  },
  { key: 'remark', label: '备注', fullRow: true },
])

const stopColumns = [
  { title: '序号', key: 'seq', width: 64, align: 'center' },
  { title: '设备', key: 'device', width: 220, ellipsis: true },
  { title: '辅助设备', key: 'auxiliary', width: 220, ellipsis: true },
  { title: '需扫码', key: 'requireScan', width: 88, align: 'center' },
  { title: '执行模式', key: 'requireCheckItems', width: 96, align: 'center' },
  { title: '说明', key: 'mode', width: 160 },
  { title: '备注', key: 'remark', ellipsis: true },
]

function auxiliaryText(row) {
  void equipmentState.devices.length
  if (!row?.includeAuxiliaries) return '—'
  const excluded = new Set(row.excludedAuxiliaryIds || [])
  const names = listAuxiliaryDevices(row.deviceId)
    .filter((aux) => aux && !aux.archived && aux.status !== EQUIPMENT_STATUS.SCRAPPED)
    .filter((aux) => !excluded.has(aux.id))
    .map((aux) => `${aux.code || ''} ${aux.name || ''}`.trim())
    .filter(Boolean)
  return names.length ? names.join('、') : '—'
}

function display(v) {
  if (v == null || String(v).trim() === '') return '—'
  return String(v)
}

function fieldText(field) {
  if (field.format) return field.format()
  return display(props.record?.[field.key])
}
</script>

<style scoped lang="less">
@label-width: 96px;

.eq-patrol-route-detail-panel {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.route-basic-section {
  padding: 10px 12px;
  background: #fff;
  border: 1px solid #f0f0f0;
  border-radius: 8px;
}

.field-label {
  flex: 0 0 @label-width;
  width: @label-width;
  padding-right: 8px;
  text-align: right;
  font-size: 13px;
  line-height: 22px;
  color: rgba(0, 0, 0, 0.45);
  white-space: nowrap;
}

.field-value {
  flex: 1;
  min-width: 0;
  font-size: 13px;
  line-height: 22px;
  color: rgba(0, 0, 0, 0.88);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.meta-bar {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 24px;
  margin-bottom: 10px;
  padding-bottom: 10px;
  border-bottom: 1px dashed #e8e8e8;
}

.meta-item {
  display: flex;
  align-items: center;
  min-width: 0;
}

.info-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  column-gap: 20px;
  row-gap: 10px;
}

.info-item {
  display: flex;
  align-items: flex-start;
  min-width: 0;
}

.info-item-full {
  grid-column: 1 / -1;

  .field-value {
    white-space: pre-wrap;
    word-break: break-word;
  }
}

.empty-hint {
  padding: 24px 0;
  text-align: center;
  color: #86909c;
  font-size: 13px;
}

@media (max-width: 1200px) {
  .info-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
</style>
