<template>
  <div v-if="order" class="light-detail">
    <div class="page-header">
      <div class="header-left">
        <a-button type="text" size="small" @click="goList"><ArrowLeftOutlined /></a-button>
        <span class="order-no">{{ order.batchNo }}</span>
        <a-tag :color="statusColor(order.status)">{{ statusLabel(order.status) }}</a-tag>
        <a-tag>{{ typeText }}</a-tag>
      </div>
      <a-space :size="8">
        <a-button v-if="order.status === 'pending_release'" size="small" @click="formOpen = true">
          编辑
        </a-button>
        <a-button
          v-if="order.status === 'pending_release'"
          size="small"
          type="primary"
          @click="issue"
        >
          下发
        </a-button>
        <a-button
          v-if="order.status === 'running'"
          size="small"
          type="primary"
          @click="feedOpen = true"
        >
          投料
        </a-button>
        <a-button v-if="order.status === 'running'" size="small" @click="outputOpen = true">
          产出登记
        </a-button>
        <a-button v-if="order.status === 'running'" size="small" @click="finish">完成</a-button>
        <a-button
          v-if="order.status === 'pending_release' || order.status === 'running'"
          size="small"
          danger
          @click="voidOrder"
        >
          作废
        </a-button>
        <a-button size="small" @click="goList">返回列表</a-button>
      </a-space>
    </div>

    <a-tabs v-model:active-key="activeTab" class="detail-tabs detail-tabs-pill">
      <a-tab-pane key="basic" tab="基本信息">
        <DetailSectionCard title="基本信息">
          <a-row :gutter="[24, 8]">
            <a-col v-for="field in basicFields" :key="field.label" :span="field.span || 8">
              <span class="info-label">{{ field.label }}：</span>
              <a v-if="field.link" class="info-value" @click="field.link">{{ field.value }}</a>
              <span v-else class="info-value">{{ field.value }}</span>
            </a-col>
          </a-row>
        </DetailSectionCard>
      </a-tab-pane>
      <a-tab-pane key="feed" :tab="`投料 (${order.feeds.length})`">
        <DetailSectionCard title="投料">
          <a-table
            :columns="feedColumns"
            :data-source="feedRows"
            row-key="id"
            size="small"
            :pagination="false"
          />
        </DetailSectionCard>
      </a-tab-pane>
      <a-tab-pane key="output" :tab="`产出 (${order.outputs.length})`">
        <DetailSectionCard title="产出">
          <a-table
            :columns="outputColumns"
            :data-source="outputRows"
            row-key="id"
            size="small"
            :pagination="false"
          >
            <template #bodyCell="{ column, record }">
              <template v-if="column.key === 'inbound'">
                <a v-if="record.inboundOrderId" @click="openInbound(record)">{{
                  record.inboundText
                }}</a>
                <span v-else>—</span>
              </template>
              <template v-else-if="column.key === 'action'">
                <a-button
                  v-if="canPrintOutputBatchLabel(record)"
                  type="link"
                  size="small"
                  @click="printOutputBatchLabel(record)"
                  >打印批次标签</a-button
                >
                <span v-else>—</span>
              </template>
              <template v-else>{{ record[column.dataIndex] ?? '—' }}</template>
            </template>
          </a-table>
        </DetailSectionCard>
      </a-tab-pane>
      <a-tab-pane key="log" tab="操作日志">
        <DetailSectionCard title="操作日志">
          <a-timeline v-if="logs.length">
            <a-timeline-item v-for="(row, index) in logs" :key="index">
              {{ row.operatedAt || row.at }} {{ row.operator || '—' }} {{ row.action }}
              {{ row.remark || '' }}
            </a-timeline-item>
          </a-timeline>
          <a-empty v-else description="暂无操作" />
        </DetailSectionCard>
      </a-tab-pane>
    </a-tabs>

    <LightInstructionFormModal v-model:open="formOpen" :order-id="order.id" />
    <LightFeedModal v-model:open="feedOpen" :order-id="order.id" />
    <LightOutputModal v-model:open="outputOpen" :order-id="order.id" />
    <BatchLabelPrintModal v-model:open="batchLabelPrintOpen" :items="batchLabelItems" />
  </div>
  <a-empty v-else description="未找到轻量指令" />
</template>

<script setup>
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { Modal, message } from 'ant-design-vue'
import { ArrowLeftOutlined } from '@ant-design/icons-vue'
import DetailSectionCard from '@/components/DetailSectionCard.vue'
import {
  ORDER_STATUS_LABEL,
  batchInstructionState,
  getBatchOrder,
} from '@/store/batchInstructionStore'
import { getInboundOrderById } from '@/store/inboundOrderStore'
import { normalizeInboundStatus } from '@/mock/inboundOptions'
import { finishLightOrder, issueLightOrder, voidLightOrder } from '@/store/lightInstructionStore'
import { formatWorkCenterLabel } from '@/store/workCenterStore'
import { itemLabel } from '@/store/processFormulaStore'
import { formatQty } from '@/utils/numberFormat'
import {
  catalogItemLabel,
  isLightOrder,
  lightPlanQty,
  lightTypeLabel,
} from '@/utils/lightInstruction'
import { useTabs } from '@/composables/useTabs'
import LightInstructionFormModal from '@/views/production/components/LightInstructionFormModal.vue'
import LightFeedModal from '@/views/production/components/LightFeedModal.vue'
import LightOutputModal from '@/views/production/components/LightOutputModal.vue'
import BatchLabelPrintModal from '@/views/inventory/components/BatchLabelPrintModal.vue'
import { canPrintOutputBatchLabel, toOutputBatchLabelItem } from '@/utils/outputBatchLabelPrint'

const route = useRoute()
const router = useRouter()
const { openTab } = useTabs()
const activeTab = ref('basic')
const formOpen = ref(false)
const feedOpen = ref(false)
const outputOpen = ref(false)

const order = computed(() => {
  void batchInstructionState.orders
  const row = getBatchOrder(route.params.id)
  return isLightOrder(row) ? row : null
})
const typeText = computed(() => lightTypeLabel(order.value))

const feedColumns = [
  { title: '物料', dataIndex: 'itemText', width: 180 },
  { title: '批次', dataIndex: 'batchNo', width: 160 },
  { title: '实投', dataIndex: 'qtyText', width: 120, align: 'right' },
  { title: '时间', dataIndex: 'at', width: 160 },
  { title: '操作人', dataIndex: 'operator', width: 100 },
]
const outputColumns = [
  { title: '成品', dataIndex: 'itemText', width: 180 },
  { title: '产出批次', dataIndex: 'batchNo', width: 180 },
  { title: '实产', dataIndex: 'qtyText', width: 120, align: 'right' },
  { title: '入库单', key: 'inbound', width: 180 },
  { title: '时间', dataIndex: 'at', width: 160 },
  { title: '操作', key: 'action', width: 140, fixed: 'right' },
]

function statusLabel(status) {
  return ORDER_STATUS_LABEL[status] || '—'
}
function statusColor(status) {
  if (status === 'running') return 'processing'
  if (status === 'done') return 'success'
  if (status === 'cancelled') return 'default'
  return 'blue'
}
function planFieldLabel(row) {
  return lightPlanQty(row).field || '计划数量'
}
function planFieldValue(row) {
  const plan = lightPlanQty(row)
  if (!plan.basis) return '—'
  return qtyText(plan.qty, row.unit)
}
function qtyText(qty, unit) {
  if (!(Number(qty) > 0)) return '—'
  return `${formatQty(qty)} ${unit || ''}`.trim()
}
function sumFeed() {
  return (order.value?.feeds || []).reduce((sum, row) => sum + (Number(row.qty) || 0), 0)
}

const basicFields = computed(() => {
  const row = order.value
  if (!row) return []
  const fields = []
  if (row.lightType === 'toll') {
    fields.push(
      { label: '客户', value: row.customerName || '—' },
      {
        label: '销售订单',
        value: row.salesOrderNo || '—',
        link: row.salesOrderId ? () => openSales(row.salesOrderId) : null,
      },
    )
  }
  fields.push(
    { label: '成品', value: catalogItemLabel(row.itemId) },
    { label: planFieldLabel(row), value: planFieldValue(row) },
    {
      label: '工作中心',
      value: row.workCenterId ? formatWorkCenterLabel(row.workCenterId) || '—' : '—',
    },
    { label: '实投', value: qtyText(sumFeed(), row.unit) },
    { label: '实际产出', value: qtyText(row.actualOutput, row.unit) },
    { label: '备注', value: row.remark || '—', span: 24 },
  )
  return fields
})
const feedRows = computed(() =>
  (order.value?.feeds || []).map((row) => ({
    ...row,
    itemText: itemLabel(row.itemId),
    qtyText: qtyText(row.qty, order.value?.unit),
    operator: row.operator || '—',
  })),
)
const outputRows = computed(() =>
  (order.value?.outputs || []).map((row) => {
    const inbound = row.inboundOrderId ? getInboundOrderById(row.inboundOrderId) : null
    const status = inbound ? normalizeInboundStatus(inbound.status) : ''
    return {
      ...row,
      itemText: itemLabel(row.itemId),
      itemName: itemLabel(row.itemId),
      unit: order.value?.unit || '',
      disposition: row.disposition || 'warehouse',
      qtyText: qtyText(row.qty, order.value?.unit),
      inboundText: inbound ? `${inbound.docNo || row.inboundOrderNo || '入库单'} ${status}` : '—',
    }
  }),
)
const logs = computed(() => [...(order.value?.operationLogs || [])].reverse())
const batchLabelPrintOpen = ref(false)
const batchLabelItems = ref([])

function printOutputBatchLabel(record) {
  const item = toOutputBatchLabelItem(record)
  if (!item || !canPrintOutputBatchLabel(record)) {
    message.warning('仅入库--仓库、入库--储罐的产出可打印批次标签')
    return
  }
  batchLabelItems.value = [item]
  batchLabelPrintOpen.value = true
}

function goList() {
  const path = '/production/light-orders'
  openTab(path, '轻量指令')
  router.push(path)
}
function openSales(id) {
  const path = `/sales/orders/${id}`
  openTab(path, order.value?.salesOrderNo || '销售订单')
  router.push(path)
}
function openInbound(record) {
  const path = `/inventory/inbound/${record.inboundOrderId}`
  openTab(path, record.inboundOrderNo || '入库单')
  router.push(path)
}
function issue() {
  try {
    issueLightOrder(order.value.id)
    message.success('已下发')
  } catch (error) {
    message.error(error?.message || '下发失败')
  }
}
function finish() {
  try {
    finishLightOrder(order.value.id)
    message.success('已完成')
  } catch (error) {
    message.error(error?.message || '完成失败')
  }
}
function voidOrder() {
  const posted = order.value.feeds.length || order.value.outputs.length
  Modal.confirm({
    title: posted ? '已有投料或产出，确认作废？过账记录会保留。' : '作废这条轻量指令？',
    okText: '作废',
    okType: 'danger',
    cancelText: '取消',
    onOk: () => {
      try {
        voidLightOrder(order.value.id)
        message.success('已作废')
      } catch (error) {
        message.error(error?.message || '作废失败')
      }
    },
  })
}
</script>

<style scoped>
.light-detail {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.page-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 8px 12px;
  background: var(--card-bg, #fff);
  border-radius: 8px;
}
.header-left {
  display: flex;
  align-items: center;
  gap: 8px;
}
.order-no {
  font-size: var(--fs-page-title, 16px);
  font-weight: 600;
  line-height: var(--lh-page-title, 24px);
}
.info-label {
  color: var(--text-2, #4e5969);
  font-size: var(--fs-body, 14px);
}
.info-value {
  color: var(--text-1, #1f2329);
  font-size: var(--fs-body, 14px);
}
</style>
