<template>
  <div class="eq-maintain-order-detail-page">
    <a-spin :spinning="loading">
      <a-result v-if="!loading && !order" status="warning" title="保养工单不存在或已删除">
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
            <span class="page-title">{{ order.orderNo || '—' }}</span>
            <a-tag :color="orderStatusColor(order.status)">
              {{ displayEquipmentOrderStatus(order.status) }}
            </a-tag>
            <a-tag color="purple">保养</a-tag>
          </div>
          <a-space :size="8">
            <a-button v-if="canEditHeader" type="primary" size="small" @click="editOpen = true">
              编辑
            </a-button>
            <a-button v-if="canVoidOrder" danger size="small" @click="handleVoidOrder">
              整单作废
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
                <div v-for="item in metaItems" :key="item.key" class="meta-item">
                  <span class="field-label">{{ item.label }}</span>
                  <span class="field-value" :title="item.value">
                    <a-tag v-if="item.key === 'status'" :color="orderStatusColor(order.status)">
                      {{ item.value }}
                    </a-tag>
                    <template v-else>{{ item.value }}</template>
                  </span>
                </div>
              </div>
              <div class="info-grid">
                <div
                  v-for="field in basicFields"
                  :key="field.key"
                  class="info-item"
                  :class="{ 'info-item-full': field.fullRow }"
                >
                  <span class="field-label">{{ field.label }}</span>
                  <span class="field-value" :title="field.value">{{ field.value }}</span>
                </div>
              </div>
            </div>
          </DetailSectionCard>

          <DetailSectionCard
            v-for="(line, idx) in lines"
            :key="line.id"
            :title="`设备明细 · ${line.deviceCode || ''} ${line.deviceName || ''}`.trim()"
          >
            <div class="line-summary">
              <a-space :size="8" wrap>
                <a-tag :color="lineStatusColor(line.status)">{{
                  displayLineStatus(line.status)
                }}</a-tag>
                <span class="muted">方案：{{ display(line.planName) }}</span>
                <span class="muted">保养类型：{{ display(line.maintainType) }}</span>
                <span class="muted">结论：{{ maintainConclusion(line) || '—' }}</span>
                <span class="muted">执行人：{{ display(line.executor) }}</span>
                <span class="muted">执行时间：{{ display(line.executedAt) }}</span>
              </a-space>
            </div>

            <div v-if="showAbnormalInfo(line)" class="abnormal-box">
              <span class="abnormal-label">异常描述</span>
              <span class="abnormal-value">{{ display(line.abnormalDesc) }}</span>
            </div>

            <div v-if="lineItems(line).length" class="inspect-fields-grid">
              <div
                v-for="item in lineItems(line)"
                :key="item.id || item.name"
                class="inspect-field-card"
                :class="{
                  'is-pass': item.done === true,
                  'is-pending': item.done !== true && line.status === MAINTAIN_ORDER_STATUS.PENDING,
                }"
              >
                <div class="inspect-field-head">
                  <div class="inspect-field-title">{{ item.name || '保养项' }}</div>
                  <a-tag :color="item.done ? 'success' : 'default'">
                    {{
                      line.status === MAINTAIN_ORDER_STATUS.PENDING
                        ? item.done
                          ? '已完成'
                          : '待执行'
                        : item.done
                          ? '已完成'
                          : '未完成'
                    }}
                  </a-tag>
                </div>
                <div class="inspect-field-standard">
                  内容：{{ display(item.content || item.standard) }}
                </div>
                <div v-if="item.hours != null || item.spare" class="result-meta">
                  <span v-if="item.hours != null">工时：{{ item.hours }}</span>
                  <span v-if="item.spare">备件：{{ item.spare }}</span>
                </div>
              </div>
            </div>
            <a-empty v-else description="暂无保养项目" :image="Empty.PRESENTED_IMAGE_SIMPLE" />
            <div v-if="idx >= 0 && line.remark" class="line-remark">备注：{{ line.remark }}</div>
          </DetailSectionCard>
        </template>
        <EquipmentOperationLogCard v-else :record="order" title="操作日志" />
      </template>
    </a-spin>

    <EquipmentOrderHeaderEditModal
      v-model:open="editOpen"
      kind="maintain"
      :order-id="order?.id || ''"
      @saved="onHeaderSaved"
    />
  </div>
</template>

<script>
export default { name: 'MaintainOrderDetailView' }
</script>

<script setup>
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { Empty, Modal, message } from 'ant-design-vue'
import { ArrowLeftOutlined } from '@ant-design/icons-vue'
import DetailSectionCard from '@/components/DetailSectionCard.vue'
import EquipmentOperationLogCard from './components/EquipmentOperationLogCard.vue'
import { useTabs } from '@/composables/useTabs'
import {
  EQUIPMENT_ORDER_STATUS,
  MAINTAIN_ORDER_STATUS,
  SCHEDULE_ASSIGN_TYPE,
  displayEquipmentOrderStatus,
  displayMaintainLineStatus,
} from '@/mock/equipmentSeed'
import {
  equipmentState,
  getMaintainOrderById,
  resolveMaintainLineConclusion,
  voidMaintainOrder,
} from '@/store/equipmentStore'
import EquipmentOrderHeaderEditModal from './components/EquipmentOrderHeaderEditModal.vue'
import { ensureEquipmentTemplateOperationLogs } from '@/utils/equipmentTemplateOperationLog'

const LIST_PATH = '/equipment/maintain-orders'
const route = useRoute()
const router = useRouter()
const { closeTab } = useTabs()

const loading = ref(true)
const order = ref(null)
const editOpen = ref(false)
const activeTab = ref('overview')
const operationLogCount = computed(() => ensureEquipmentTemplateOperationLogs(order.value).length)

const canEditHeader = computed(() => order.value?.status === EQUIPMENT_ORDER_STATUS.PENDING)
const canVoidOrder = computed(() => order.value?.status === EQUIPMENT_ORDER_STATUS.PENDING)

const lines = computed(() => order.value?.lines || [])

const assignText = computed(() => {
  const o = order.value
  if (!o) return '—'
  if (o.assignType === SCHEDULE_ASSIGN_TYPE.GROUP) {
    return o.groupName || o.groupId || '—'
  }
  return o.executor || '—'
})

const metaItems = computed(() => {
  const o = order.value || {}
  return [
    {
      key: 'status',
      label: '状态',
      value: displayEquipmentOrderStatus(o.status),
    },
    { key: 'creator', label: '创建人', value: display(o.creator) },
    { key: 'createdAt', label: '创建时间', value: display(o.createdAt) },
  ]
})

const basicFields = computed(() => {
  const o = order.value || {}
  return [
    { key: 'orderNo', label: '工单号', value: display(o.orderNo) },
    { key: 'planDate', label: '计划日期', value: display(o.planDate) },
    { key: 'assign', label: '派工', value: assignText.value },
    {
      key: 'progress',
      label: '进度',
      value: `${o.doneCount || 0} / ${o.lineCount || lines.value.length || 0}`,
    },
    { key: 'remark', label: '备注', value: display(o.remark), fullRow: true },
  ]
})

function display(v) {
  if (v == null || String(v).trim() === '') return '—'
  return String(v)
}

function lineItems(line) {
  return Array.isArray(line.items) ? line.items : []
}

function displayLineStatus(status) {
  return displayMaintainLineStatus(status)
}

function maintainConclusion(line) {
  return resolveMaintainLineConclusion(line)
}

function showAbnormalInfo(line) {
  const text = maintainConclusion(line)
  return Boolean(String(line?.abnormalDesc || '').trim()) || (text && text !== '保养完成')
}

function orderStatusColor(status) {
  const s = displayEquipmentOrderStatus(status)
  if (s === EQUIPMENT_ORDER_STATUS.DONE) return 'success'
  if (s === EQUIPMENT_ORDER_STATUS.PARTIAL) return 'warning'
  if (s === EQUIPMENT_ORDER_STATUS.VOIDED) return 'default'
  return 'processing'
}

function lineStatusColor(status) {
  const shown = displayMaintainLineStatus(status)
  if (shown === MAINTAIN_ORDER_STATUS.DONE) return 'success'
  if (status === MAINTAIN_ORDER_STATUS.OVERDUE) return 'warning'
  return 'processing'
}

function loadOrder() {
  loading.value = true
  try {
    void equipmentState.maintainOrders?.length
    const id = String(route.params.id || '').trim()
    order.value = id ? getMaintainOrderById(id) : null
  } finally {
    loading.value = false
  }
}

function onHeaderSaved() {
  loadOrder()
}

function handleVoidOrder() {
  if (!canVoidOrder.value || !order.value?.id) return
  const n = (order.value.lines || []).filter(
    (l) => !l.status || l.status === MAINTAIN_ORDER_STATUS.PENDING,
  ).length
  Modal.confirm({
    title: '作废整单保养？',
    content: `将作废本单全部待执行明细（共 ${n} 项），作废后不可再执行。`,
    okText: '作废',
    okType: 'danger',
    cancelText: '取消',
    onOk() {
      const res = voidMaintainOrder(order.value.id)
      if (!res.ok) {
        message.warning(res.message || '作废失败')
        return Promise.reject()
      }
      message.success(`已整单作废（${res.voidedCount || n} 项）`)
      loadOrder()
    },
  })
}

function handleBack() {
  closeTab?.(route.fullPath)
  router.push(LIST_PATH)
}

watch(
  () => [route.params.id, equipmentState.maintainOrders?.length],
  () => loadOrder(),
  { immediate: true },
)
</script>

<style lang="less" scoped>
@label-width: 96px;

.eq-maintain-order-detail-page {
  margin: -12px;
  padding: 12px;
  background: var(--page-bg, #f0f2f5);
  min-height: calc(var(--vh-z, 100vh) - 112px);
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.page-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  min-height: 48px;
  padding: 0 16px;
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

.line-summary {
  margin-bottom: 12px;
}

.muted {
  font-size: 13px;
  color: rgba(0, 0, 0, 0.45);
}

.line-remark {
  margin-top: 12px;
  font-size: 13px;
  color: rgba(0, 0, 0, 0.65);
}

.abnormal-box {
  display: flex;
  align-items: flex-start;
  gap: 16px;
  margin: 12px 0;
  padding: 10px 16px;
  background: #fffbe6;
  border: 1px solid #ffe58f;
  border-radius: 8px;
  font-size: 13px;
  line-height: 22px;
}

.abnormal-label {
  flex: 0 0 auto;
  color: rgba(0, 0, 0, 0.45);
}

.abnormal-value {
  flex: 1;
  min-width: 0;
  color: rgba(0, 0, 0, 0.88);
  white-space: pre-wrap;
  word-break: break-word;
}

.inspect-fields-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}

.inspect-field-card {
  padding: 12px;
  border: 1px solid #f0f0f0;
  border-radius: 8px;
  background: #fafafa;
}

.inspect-field-card.is-pass {
  border-color: #b7eb8f;
  background: #f6ffed;
}

.inspect-field-card.is-pending {
  border-color: #d9d9d9;
}

.inspect-field-head {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 8px;
  margin-bottom: 6px;
}

.inspect-field-title {
  font-size: 14px;
  font-weight: 600;
  color: #1f2329;
}

.inspect-field-standard {
  font-size: 12px;
  color: rgba(0, 0, 0, 0.45);
  margin-bottom: 8px;
}

.result-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 16px;
  font-size: 13px;
  color: rgba(0, 0, 0, 0.88);
}

@media (max-width: 1200px) {
  .info-grid,
  .inspect-fields-grid {
    grid-template-columns: 1fr;
  }
}
</style>
