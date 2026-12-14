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
            <span class="info-value">{{ order.orderNo || '—' }}</span>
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
              {{ displayOrderStatus(order.status) }}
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
              {{ displayLineStatus(record.status) }}
            </a-tag>
          </template>
          <template v-else-if="column.key === 'action'">
            <a-button type="link" size="small" @click="openExecute(record)">
              {{ record.status === MAINTAIN_ORDER_STATUS.PENDING ? '执行' : '查看' }}
            </a-button>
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
  EQUIPMENT_ORDER_STATUS,
  MAINTAIN_ORDER_STATUS,
  SCHEDULE_ASSIGN_TYPE,
  displayEquipmentOrderStatus,
} from '@/mock/equipmentSeed'
import { getMaintainOrderById } from '@/store/equipmentStore'
import EquipmentOperationLogCard from './EquipmentOperationLogCard.vue'

const props = defineProps({
  open: { type: Boolean, default: false },
  orderId: { type: String, default: '' },
})
const emit = defineEmits(['update:open', 'saved'])

const router = useRouter()
const { openTab } = useTabs()
const { drawerBind } = useDrawerWidth('l')
const tick = ref(0)

const order = computed(() => {
  void tick.value
  if (!props.orderId) return null
  return getMaintainOrderById(props.orderId)
})

const lines = computed(() => order.value?.lines || [])

const drawerTitle = computed(() => `保养工单 ${order.value?.orderNo || ''}`)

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
  { title: '方案', dataIndex: 'planName', ellipsis: true },
  { title: '保养类型', dataIndex: 'maintainType', width: 110 },
  { title: '执行状态', key: 'status', width: 90 },
  { title: '执行人', dataIndex: 'executor', width: 90 },
  { title: '操作', key: 'action', width: 90 },
]

watch(
  () => props.open,
  (v) => {
    if (v) tick.value += 1
  },
)

function displayOrderStatus(status) {
  return displayEquipmentOrderStatus(status)
}

function displayLineStatus(status) {
  if (!status || status === MAINTAIN_ORDER_STATUS.PENDING) return '待执行'
  if (status === MAINTAIN_ORDER_STATUS.DONE || status === MAINTAIN_ORDER_STATUS.ABNORMAL) {
    return '已完成'
  }
  return status
}

function statusColor(status) {
  const s = displayEquipmentOrderStatus(status)
  if (s === EQUIPMENT_ORDER_STATUS.DONE) return 'success'
  if (s === EQUIPMENT_ORDER_STATUS.PARTIAL) return 'warning'
  return 'processing'
}

function lineStatusColor(status) {
  if (status === MAINTAIN_ORDER_STATUS.DONE) return 'success'
  if (status === MAINTAIN_ORDER_STATUS.ABNORMAL) return 'error'
  if (status === MAINTAIN_ORDER_STATUS.OVERDUE) return 'warning'
  return 'processing'
}

function openExecute(line) {
  const path = `/equipment/maintain-orders/execute/${line.id}`
  const title = line.status === MAINTAIN_ORDER_STATUS.PENDING ? '执行保养' : '查看保养'
  emit('update:open', false)
  openTab(path, title)
  router.push(path)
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
