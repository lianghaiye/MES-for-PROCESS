<template>
  <div class="repair-detail-page">
    <a-spin :spinning="loading">
      <a-result v-if="!loading && !order" status="warning" title="维修单不存在或已删除">
        <template #extra>
          <a-button type="primary" @click="handleBack">返回列表</a-button>
        </template>
      </a-result>
      <template v-else-if="order">
        <div class="page-header">
          <div class="header-left">
            <a-button type="text" size="small" class="back-btn" @click="handleBack">
              <ArrowLeftOutlined />
            </a-button>
            <span class="page-title">{{ order.orderNo }}</span>
            <a-tag :color="statusColor(order.status)">{{ order.status }}</a-tag>
            <a-tag v-if="order.source">{{ order.source }}</a-tag>
          </div>
          <a-space :size="8">
            <a-button
              v-if="order.status === REPAIR_STATUS.PENDING"
              type="primary"
              size="small"
              @click="openHandle('dispatch')"
            >
              派工
            </a-button>
            <a-button
              v-if="order.status === REPAIR_STATUS.DOING"
              type="primary"
              size="small"
              @click="openHandle('finish')"
            >
              完工
            </a-button>
            <a-button
              v-if="order.status === REPAIR_STATUS.ACCEPT"
              type="primary"
              size="small"
              @click="openHandle('accept')"
            >
              验收
            </a-button>
            <a-button size="small" @click="handleBack">返回列表</a-button>
          </a-space>
        </div>
        <div class="detail-tabs-wrap">
          <a-tabs
            v-model:active-key="activeTab"
            class="detail-tabs detail-tabs-pill detail-tabs-pill--nav-only"
          >
            <a-tab-pane key="overview" tab="概览" />
            <a-tab-pane key="logs" :tab="`操作日志 (${operationLogCount})`" />
          </a-tabs>
        </div>

        <template v-if="activeTab === 'overview'">
          <DetailSectionCard title="基本信息">
            <div class="basic-section">
              <div class="meta-bar">
                <div class="meta-item">
                  <span class="field-label">状态</span>
                  <span class="field-value">
                    <a-tag :color="statusColor(order.status)">{{ order.status || '—' }}</a-tag>
                  </span>
                </div>
                <div class="meta-item">
                  <span class="field-label">报修人</span>
                  <span class="field-value">{{ order.reporter || '—' }}</span>
                </div>
                <div class="meta-item">
                  <span class="field-label">报修时间</span>
                  <span class="field-value">{{ order.reportedAt || '—' }}</span>
                </div>
                <div class="meta-item">
                  <span class="field-label">维修人</span>
                  <span class="field-value">{{ order.handler || '—' }}</span>
                </div>
                <div class="meta-item">
                  <span class="field-label">完成时间</span>
                  <span class="field-value">{{ order.closedAt || order.finishedAt || '—' }}</span>
                </div>
              </div>
              <div class="info-grid">
                <div class="info-item">
                  <span class="field-label">维修单号</span>
                  <span class="field-value">{{ order.orderNo || '—' }}</span>
                </div>
                <div class="info-item">
                  <span class="field-label">计划日期</span>
                  <span class="field-value">{{ order.planDate || '—' }}</span>
                </div>
                <div class="info-item">
                  <span class="field-label">来源类型</span>
                  <span class="field-value">{{ order.source || '—' }}</span>
                </div>
                <div class="info-item">
                  <span class="field-label">来源单号</span>
                  <span class="field-value">{{ order.sourceOrderNo || '—' }}</span>
                </div>
                <div class="info-item info-item-full">
                  <span class="field-label">故障描述</span>
                  <span class="field-value">{{ order.faultDesc || '—' }}</span>
                </div>
              </div>
            </div>
          </DetailSectionCard>

          <DetailSectionCard title="维修设备">
            <a-table
              :columns="deviceColumns"
              :data-source="deviceRows"
              row-key="id"
              size="small"
              :pagination="false"
            >
              <template #bodyCell="{ column, record, index }">
                <template v-if="column.key === 'index'">{{ index + 1 }}</template>
                <template v-else-if="column.key === 'status'">
                  <a-tag v-if="record.status" :color="deviceStatusColor(record.status)">
                    {{ record.status }}
                  </a-tag>
                  <span v-else>—</span>
                </template>
                <template v-else-if="column.key === 'parent'">
                  {{ parentText(record) }}
                </template>
                <template v-else>{{ record[column.dataIndex] || '—' }}</template>
              </template>
            </a-table>
          </DetailSectionCard>

          <DetailSectionCard title="维修结果">
            <div class="basic-section">
              <div class="info-grid result-fields">
                <div class="info-item info-item-full">
                  <span class="field-label">处理结果项</span>
                  <span class="field-value result-tags">
                    <template v-if="resultPresets.length">
                      <a-tag v-for="label in resultPresets" :key="label" color="#1677ff">
                        {{ label }}
                      </a-tag>
                    </template>
                    <template v-else>—</template>
                  </span>
                </div>
                <div class="info-item info-item-full">
                  <span class="field-label">处理结果</span>
                  <span class="field-value">{{ order.result || '—' }}</span>
                </div>
                <div class="info-item info-item-full">
                  <span class="field-label">备注</span>
                  <span class="field-value">{{ order.remark || '—' }}</span>
                </div>
              </div>
            </div>
          </DetailSectionCard>
          <DetailSectionCard title="备件消耗记录">
            <div v-if="!spareUsageRows.length" class="empty-usage">暂无备件消耗记录</div>
            <a-table
              v-else
              :columns="spareColumns"
              :data-source="spareUsageRows"
              row-key="id"
              size="small"
              :pagination="false"
            >
              <template #bodyCell="{ column, record, index }">
                <template v-if="column.key === 'index'">{{ index + 1 }}</template>
                <template v-else-if="column.key === 'qty'">{{ record.qty ?? '—' }}</template>
                <template v-else>{{ record[column.dataIndex] || '—' }}</template>
              </template>
            </a-table>
          </DetailSectionCard>
        </template>
        <EquipmentOperationLogCard v-else :record="order" title="操作日志" />
      </template>
    </a-spin>

    <RepairHandleModal
      v-model:open="handleOpen"
      :order="order"
      :mode="handleMode"
      @saved="onSaved"
    />
  </div>
</template>

<script>
export default { name: 'RepairOrderDetailView' }
</script>

<script setup>
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ArrowLeftOutlined } from '@ant-design/icons-vue'
import DetailSectionCard from '@/components/DetailSectionCard.vue'
import EquipmentOperationLogCard from './components/EquipmentOperationLogCard.vue'
import { useTabs } from '@/composables/useTabs'
import { EQUIPMENT_STATUS, REPAIR_STATUS } from '@/mock/equipmentSeed'
import { detectRepairResultPresets } from '@/mock/repairResultPresets'
import { ensureEquipmentTemplateOperationLogs } from '@/utils/equipmentTemplateOperationLog'
import { equipmentState, getRepairOrderById, getRepairOrderByNo } from '@/store/equipmentStore'
import { getEquipmentSparePartById } from '@/store/equipmentSparePartStore'
import RepairHandleModal from './components/RepairHandleModal.vue'

const LIST_PATH = '/equipment/repair-orders'
const route = useRoute()
const router = useRouter()
const { closeTab } = useTabs()

const loading = ref(true)
const order = ref(null)
const handleOpen = ref(false)
const handleMode = ref('dispatch')
const activeTab = ref('overview')
const operationLogCount = computed(() => ensureEquipmentTemplateOperationLogs(order.value).length)
const resultPresets = computed(() => detectRepairResultPresets(order.value?.result))
const deviceColumns = [
  { title: '序号', key: 'index', width: 56, align: 'center' },
  { title: '设备编码', dataIndex: 'deviceCode', width: 140 },
  { title: '设备名称', dataIndex: 'deviceName', ellipsis: true },
  { title: '分类', dataIndex: 'category', width: 110 },
  { title: '规格型号', dataIndex: 'deviceModel', width: 120 },
  { title: '状态', key: 'status', width: 100 },
  { title: '上级设备', key: 'parent', width: 180 },
]
const deviceRows = computed(() => order.value?.lines || [])

function parentText(record) {
  if (!record?.parentDeviceId) return '—'
  return [record.parentDeviceCode, record.parentDeviceName].filter(Boolean).join(' ') || '—'
}

const spareColumns = [
  { title: '序号', key: 'index', width: 64, align: 'center' },
  { title: '备件编码', dataIndex: 'code', width: 110 },
  { title: '备件名称', dataIndex: 'name', width: 140 },
  { title: '规格型号', dataIndex: 'spec', width: 140 },
  { title: '材质', dataIndex: 'material', width: 120 },
  { title: '消耗数量', key: 'qty', width: 100, align: 'right' },
  { title: '单位', dataIndex: 'unit', width: 72 },
]

const spareUsageRows = computed(() => {
  const o = order.value
  if (!o) return []
  const usages = Array.isArray(o.spareUsages) ? o.spareUsages : []
  return usages.map((u, index) => {
    const part = getEquipmentSparePartById(u.sparePartId)
    return {
      id: `${u.sparePartId || 'row'}-${index}`,
      code: part?.code || '',
      name: u.name || part?.name || '',
      spec: u.spec || part?.spec || '',
      material: u.material || part?.material || '',
      qty: u.qty,
      unit: u.unit || part?.unit || '',
    }
  })
})

function statusColor(status) {
  if (status === REPAIR_STATUS.CLOSED) return 'success'
  if (status === REPAIR_STATUS.PENDING) return 'warning'
  if (status === REPAIR_STATUS.DOING) return 'processing'
  if (status === REPAIR_STATUS.ACCEPT) return 'blue'
  return 'default'
}

function deviceStatusColor(status) {
  if (status === EQUIPMENT_STATUS.IN_USE) return 'success'
  if (status === EQUIPMENT_STATUS.REPAIRING) return 'error'
  if (status === EQUIPMENT_STATUS.FAULT) return 'magenta'
  if (status === EQUIPMENT_STATUS.IDLE) return 'warning'
  return 'default'
}

function loadOrder() {
  loading.value = true
  try {
    void equipmentState.repairOrders.length
    const id = String(route.params.id || '').trim()
    const byId = id ? getRepairOrderById(id) : null
    if (byId) {
      order.value = byId
      return
    }
    const no = String(route.query.orderNo || route.params.orderNo || '').trim()
    order.value = no ? getRepairOrderByNo(no) : null
  } finally {
    loading.value = false
  }
}

function handleBack() {
  closeTab(route.fullPath)
  router.push(LIST_PATH)
}

function openHandle(mode) {
  handleMode.value = mode
  handleOpen.value = true
}

function onSaved() {
  loadOrder()
}

watch(
  () => [route.params.id, route.query.orderNo, equipmentState.repairOrders.length],
  () => loadOrder(),
  { immediate: true },
)
</script>

<style lang="less" scoped>
.repair-detail-page {
  margin: -12px;
  padding: 12px;
  background: var(--page-bg, #f0f2f5);
  min-height: calc(var(--vh-z, 100vh) - 112px);
  box-sizing: border-box;
}
.page-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  min-height: 48px;
  padding: 0 16px;
  margin-bottom: 8px;
  background: #fff;
  border: 1px solid #e8eef8;
  border-radius: 8px;
  box-sizing: border-box;
}
.header-left {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}
.back-btn {
  padding: 0 4px;
}
.page-title {
  font-size: 20px;
  font-weight: 600;
  color: #1f2329;
  line-height: 28px;
}
.basic-section {
  padding: 10px 12px;
  background: #fff;
  border: 1px solid #f0f0f0;
  border-radius: 8px;
}
.field-label {
  flex: 0 0 96px;
  width: 96px;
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
.empty-usage {
  padding: 8px 0 4px;
  color: rgba(0, 0, 0, 0.45);
  font-size: 14px;
}
.info-item-full {
  grid-column: 1 / -1;
  .field-value {
    white-space: pre-wrap;
    word-break: break-word;
  }
}
.result-fields {
  row-gap: 20px;
}
.result-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  :deep(.ant-tag) {
    margin-inline-end: 0;
  }
}
@media (max-width: 1200px) {
  .info-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
</style>
