<template>
  <a-drawer
    :open="open"
    :title="drawerTitle"
    placement="right"
    v-bind="drawerBind"
    destroy-on-close
    @close="emit('update:open', false)"
  >
    <template v-if="order">
      <div class="section-title">基本信息</div>
      <div class="drawer-basic-card">
        <a-row :gutter="[24, 8]" class="drawer-basic-info">
          <a-col :span="12">
            <span class="info-label">工单号：</span>
            <span class="info-value">{{ order.orderNo || order.taskNo || '—' }}</span>
          </a-col>
          <a-col :span="12">
            <span class="info-label">计划日期：</span>
            <span class="info-value">{{ order.planDate || '—' }}</span>
          </a-col>
          <a-col :span="12">
            <span class="info-label">派工：</span>
            <span class="info-value">{{ assignText }}</span>
          </a-col>
          <a-col :span="12">
            <span class="info-label">状态：</span>
            <a-tag :color="statusColor(order.status)">
              {{ displayEquipmentOrderStatus(order.status) }}
            </a-tag>
          </a-col>
          <a-col :span="12">
            <span class="info-label">进度：</span>
            <span class="info-value">{{ order.doneCount || 0 }} / {{ order.lineCount || 0 }}</span>
          </a-col>
          <a-col :span="24">
            <span class="info-label">备注：</span>
            <span class="info-value">{{ order.remark || '—' }}</span>
          </a-col>
        </a-row>
      </div>

      <div class="section-title">设备明细</div>
      <a-table
        size="small"
        bordered
        row-key="id"
        :pagination="false"
        :data-source="lines"
        :columns="lineColumns"
      >
        <template #bodyCell="{ column, record, index }">
          <template v-if="column.key === 'index'">{{ index + 1 }}</template>
          <template v-else-if="column.key === 'status'">
            <a-tag :color="lineStatusColor(record.status)">
              {{ displayCheckLineExecStatus(record.status) }}
            </a-tag>
          </template>
          <template v-else-if="column.key === 'sheetConclusion'">
            <template
              v-if="!record.sheetConclusion && record.status === INSPECTION_TASK_STATUS.PENDING"
            >
              —
            </template>
            <a-tag
              v-else-if="record.sheetConclusion"
              :color="conclusionColor(record.sheetConclusion)"
            >
              {{ record.sheetConclusion }}
            </a-tag>
            <template v-else>—</template>
          </template>
          <template v-else-if="column.key === 'action'">
            <a-button type="link" size="small" @click="openExecute(record)">
              {{ record.status === INSPECTION_TASK_STATUS.PENDING ? '执行' : '查看' }}
            </a-button>
          </template>
          <template v-else-if="column.key === 'flags'">
            <a-space :size="4">
              <a-tag v-if="record.affectProduction" color="error">影响生产</a-tag>
              <a-tag v-if="record.severeAbnormal" color="magenta">严重</a-tag>
              <span v-if="!record.affectProduction && !record.severeAbnormal">—</span>
            </a-space>
          </template>
        </template>
      </a-table>
      <EquipmentOperationLogCard :record="order" />
    </template>
  </a-drawer>
</template>

<script setup>
import { computed, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useDrawerWidth } from '@/composables/useDrawerWidth'
import { useTabs } from '@/composables/useTabs'
import {
  CHECK_SHEET_CONCLUSION,
  EQUIPMENT_ORDER_STATUS,
  INSPECTION_TASK_STATUS,
  SCHEDULE_ASSIGN_TYPE,
  displayCheckLineExecStatus,
  displayEquipmentOrderStatus,
} from '@/mock/equipmentSeed'
import { getCheckOrderById } from '@/store/equipmentStore'
import EquipmentOperationLogCard from './EquipmentOperationLogCard.vue'

const props = defineProps({
  open: { type: Boolean, default: false },
  orderId: { type: String, default: '' },
  /** 点检 | 巡检 */
  bizLabel: { type: String, default: '点检' },
})
const emit = defineEmits(['update:open', 'saved'])

const router = useRouter()
const { openTab } = useTabs()
const { drawerBind } = useDrawerWidth('l')
const tick = ref(0)

const order = computed(() => {
  void tick.value
  if (!props.orderId) return null
  return getCheckOrderById(props.orderId)
})

const lines = computed(() => order.value?.lines || [])

const drawerTitle = computed(
  () => `${props.bizLabel}工单 ${order.value?.orderNo || order.value?.taskNo || ''}`,
)

const assignText = computed(() => {
  const o = order.value
  if (!o) return '—'
  if (o.assignType === SCHEDULE_ASSIGN_TYPE.GROUP) {
    return o.groupName || o.groupId || '—'
  }
  return o.executor || '—'
})

const lineColumns = [
  { title: '序号', key: 'index', width: 56, align: 'center' },
  { title: '设备编码', dataIndex: 'deviceCode', width: 120 },
  { title: '设备名称', dataIndex: 'deviceName', width: 140 },
  { title: '方案', dataIndex: 'standardName', ellipsis: true },
  { title: '执行状态', key: 'status', width: 90 },
  { title: '结论', key: 'sheetConclusion', width: 120 },
  { title: '标记', key: 'flags', width: 120 },
  { title: '执行人', dataIndex: 'executor', width: 90 },
  { title: '操作', key: 'action', width: 90 },
]

watch(
  () => props.open,
  (v) => {
    if (v) tick.value += 1
  },
)

function statusColor(status) {
  const s = displayEquipmentOrderStatus(status)
  if (s === EQUIPMENT_ORDER_STATUS.DONE) return 'success'
  if (s === EQUIPMENT_ORDER_STATUS.PARTIAL) return 'warning'
  return 'processing'
}

function lineStatusColor(status) {
  if (displayCheckLineExecStatus(status) === '已完成') return 'success'
  return 'processing'
}

function conclusionColor(c) {
  if (c === CHECK_SHEET_CONCLUSION.ABNORMAL) return 'error'
  if (c === CHECK_SHEET_CONCLUSION.WATCH) return 'warning'
  if (c === CHECK_SHEET_CONCLUSION.OK) return 'success'
  if (String(c || '').startsWith('维修')) return 'error'
  return 'default'
}

function openExecute(line) {
  const isPatrol = props.bizLabel === '巡检'
  const base = isPatrol
    ? `/equipment/patrol-tasks/execute/${line.id}`
    : `/equipment/inspection-tasks/execute/${line.id}`
  const title =
    line.status === INSPECTION_TASK_STATUS.PENDING
      ? `执行${props.bizLabel}`
      : `查看${props.bizLabel}`
  emit('update:open', false)
  openTab(base, title)
  router.push(base)
}
</script>

<style scoped lang="less">
.section-title {
  margin-bottom: 8px;
  font-size: 14px;
  font-weight: 600;
  color: #1f2329;
}
.drawer-basic-card {
  margin-bottom: 16px;
  padding: 12px 16px;
  background: #fff;
  border: 1px solid #e5e6eb;
  border-radius: 8px;
}
.drawer-basic-info {
  .info-label {
    color: #4e5969;
  }
  .info-value {
    color: #1f2329;
  }
}
</style>
