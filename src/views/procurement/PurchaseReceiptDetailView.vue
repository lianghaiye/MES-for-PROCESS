<template>
  <div class="purchase-receipt-detail-page">
    <a-spin :spinning="loading">
      <template v-if="record">
        <div class="detail-sticky-bar">
          <div class="page-header">
            <div class="header-left">
              <span class="order-no">{{ record.receiptNo }}</span>
              <a-tag :color="docStatusColor(record.receiptStatus)">{{
                record.receiptStatus || '—'
              }}</a-tag>
              <a-tag :color="qcStatusColor(record.qcStatus)">{{ record.qcStatus || '—' }}</a-tag>
              <a-tag :color="inboundStatusColor(record.inboundStatus)">{{
                record.inboundStatus || '—'
              }}</a-tag>
            </div>
            <a-space :size="8" wrap>
              <a-button
                v-if="canEditPurchaseReceipt(record)"
                type="primary"
                size="small"
                @click="handleEdit"
              >
                编辑
              </a-button>
              <a-button
                v-if="canVoidPurchaseReceipt(record)"
                size="small"
                danger
                @click="handleVoid"
              >
                作废
              </a-button>
              <a-button
                v-if="canOpenInboundFromReceipt(record)"
                size="small"
                @click="openInboundModal"
              >
                生成入库
              </a-button>
              <a-button
                v-if="canCompletePurchaseReceipt(record)"
                size="small"
                @click="handleComplete"
              >
                完成
              </a-button>
              <a-button
                v-if="canTerminatePurchaseReceipt(record)"
                size="small"
                @click="handleTerminate"
              >
                终结
              </a-button>
              <a-button size="small" @click="openPrint">打印</a-button>
              <a-button size="small" @click="handleBack">返回列表</a-button>
            </a-space>
          </div>

          <div class="detail-tabs-wrap">
            <a-tabs
              v-model:active-key="activeTab"
              class="detail-tabs detail-tabs-pill detail-tabs-pill--nav-only"
            >
              <a-tab-pane key="basic" tab="基本信息" />
              <a-tab-pane key="qc" :tab="`质检信息 (${qcRows.length})`" />
              <a-tab-pane key="inbound" :tab="`入库信息 (${relatedInboundLines.length})`" />
            </a-tabs>
          </div>
        </div>

        <div class="tab-body">
          <template v-if="activeTab === 'basic'">
            <DetailSectionCard title="基本信息">
              <PurchaseReceiptBasicInfoSection :record="record">
                <template #purchaseOrderNo>
                  <a
                    v-if="record.purchaseOrderId"
                    class="link-code"
                    @click.prevent="openPurchaseOrder"
                  >
                    {{ record.purchaseOrderNo || '—' }}
                  </a>
                  <span v-else>{{ record.purchaseOrderNo || '—' }}</span>
                </template>
              </PurchaseReceiptBasicInfoSection>
            </DetailSectionCard>

            <DetailSectionCard title="收货明细">
              <a-table
                :columns="lineColumns"
                :data-source="record.lineItems || []"
                row-key="id"
                size="small"
                bordered
                :pagination="false"
                :scroll="{ x: lineTableScrollX }"
                :locale="{ emptyText: '暂无收货明细' }"
              >
                <template #bodyCell="{ column, record: line, index }">
                  <template v-if="column.key === 'index'">{{ index + 1 }}</template>
                  <template v-else-if="column.key === 'productName'">
                    {{ line.itemName || line.productName || '—' }}
                  </template>
                  <template v-else-if="column.key === 'productCode'">
                    {{ line.itemCode || line.productCode || '—' }}
                  </template>
                  <template v-else-if="column.key === 'purchaseQty'">
                    {{ formatQty(line.purchaseQty) }}
                  </template>
                  <template v-else-if="column.key === 'receiptQty'">
                    {{ formatQty(line.receiptQty) }}
                  </template>
                  <template v-else-if="column.key === 'receivingLocationType'">
                    {{
                      formatReceivingLocationLabel(
                        line.receivingLocationType,
                        line.receivingWarehouse,
                      )
                    }}
                  </template>
                  <template v-else>
                    {{ line[column.dataIndex] || '—' }}
                  </template>
                </template>
              </a-table>
              <div class="summary-row">
                <span class="summary-label">总计</span>
                <span class="summary-item">行数：{{ lineSummary.lineCount }}</span>
                <span class="summary-item">收货数量：{{ formatQty(lineSummary.totalQty) }}</span>
              </div>
            </DetailSectionCard>
          </template>

          <template v-else-if="activeTab === 'qc'">
            <DetailSectionCard title="质检信息">
              <a-table
                :columns="qcColumns"
                :data-source="qcRows"
                row-key="id"
                size="small"
                bordered
                :pagination="false"
                :scroll="{ x: 1400 }"
                :locale="{ emptyText: '暂无质检信息' }"
              >
                <template #bodyCell="{ column, record: row }">
                  <template v-if="column.key === 'qcNo'">
                    <a v-if="row.qcNo" class="link-code" @click.prevent="openQcDetail(row)">
                      {{ row.qcNo }}
                    </a>
                    <span v-else>—</span>
                  </template>
                  <template v-else-if="column.key === 'qcStatus'">
                    <a-tag :color="qcStatusColor(row.qcStatus)">{{ row.qcStatus || '—' }}</a-tag>
                  </template>
                  <template v-else-if="column.key === 'qcResult'">
                    <a-tag v-if="row.qcResult" :color="qcResultColor(row.qcResult)">
                      {{ row.qcResult }}
                    </a-tag>
                    <span v-else>—</span>
                  </template>
                  <template v-else-if="column.key === 'productInfo'">
                    <span :title="row.productInfo || ''">{{ row.productInfo || '—' }}</span>
                  </template>
                  <template
                    v-else-if="column.key === 'inspectQty' || column.key === 'acceptInboundQty'"
                  >
                    {{
                      row[column.key] === '' || row[column.key] == null || row[column.key] === '—'
                        ? '—'
                        : formatQty(row[column.key])
                    }}
                  </template>
                  <template v-else-if="column.key === 'inspectedAt'">
                    {{ formatDateTimeMinute(row.inspectedAt) || '—' }}
                  </template>
                  <template v-else>
                    {{ row[column.dataIndex] ?? row[column.key] ?? '—' }}
                  </template>
                </template>
              </a-table>
            </DetailSectionCard>
          </template>

          <template v-else-if="activeTab === 'inbound'">
            <DetailSectionCard title="入库信息">
              <a-table
                :columns="inboundLineColumns"
                :data-source="relatedInboundLines"
                row-key="id"
                size="small"
                bordered
                :pagination="false"
                :scroll="{ x: inboundLineScrollX }"
                :locale="{ emptyText: '暂无入库明细' }"
              >
                <template #bodyCell="{ column, record: row, index }">
                  <template v-if="column.key === 'index'">{{ index + 1 }}</template>
                  <template v-else-if="column.key === 'docNo'">
                    <a class="link-code" @click.prevent="goInboundDetailById(row.orderId)">
                      {{ row.docNo || '—' }}
                    </a>
                  </template>
                  <template v-else-if="column.key === 'applyQty'">
                    {{ formatQty(row.applyQty) }}
                  </template>
                  <template v-else-if="column.key === 'actualQty'">
                    {{ formatQty(row.actualQty) }}
                  </template>
                  <template v-else-if="column.key === 'barcodeBatchNo'">
                    <span :title="row.barcodeBatchNo || ''">{{ row.barcodeBatchNo || '—' }}</span>
                  </template>
                  <template v-else>
                    {{ row[column.dataIndex] || '—' }}
                  </template>
                </template>
              </a-table>
            </DetailSectionCard>
          </template>
        </div>

        <GenerateInboundOrderModal
          v-model:open="inboundModalOpen"
          :purchase-order="inboundOrder"
          :purchase-receipt="record"
          :qc-qty-hints="inboundQcQtyHints"
          :qc-enforce-qty-cap="inboundQcEnforceCap"
          @saved="onInboundSaved"
        />
      </template>
      <a-empty v-else-if="!loading" description="未找到该收货单" />
    </a-spin>

    <PurchaseReceiptPrintModal v-model:open="printModalOpen" :receipt="record" />
  </div>
</template>

<script>
export default { name: 'PurchaseReceiptDetailView' }
</script>

<script setup>
import DetailSectionCard from '@/components/DetailSectionCard.vue'
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { Modal, message } from 'ant-design-vue'
import { formatQty } from '@/utils/numberFormat'
import { formatReceivingLocationLabel } from '@/utils/inboundBatchDisplay'
import { calcReceiptQtySummary } from '@/mock/purchaseReceipts'
import {
  getPurchaseReceiptById,
  canEditPurchaseReceipt,
  canVoidPurchaseReceipt,
  canCompletePurchaseReceipt,
  canTerminatePurchaseReceipt,
  voidPurchaseReceipt,
  completePurchaseReceipt,
  terminatePurchaseReceipt,
  hasReceiptQcSheet,
} from '@/store/purchaseReceiptStore'
import {
  getPurchaseOrderById,
  canGenerateInbound,
  explainCannotGenerateReceiptOrInbound,
} from '@/store/purchaseOrderStore'
import { getInboundOrdersByReceipt } from '@/store/inboundOrderStore'
import {
  flattenPurchaseOrderInboundLines,
  createInboundInfoLineColumns,
  getInboundInfoLineScrollX,
} from '@/utils/purchaseOrderInboundLines'
import { evaluateReceiptInboundByQc } from '@/utils/qcInboundFromReceipt'
import { attachQcTaskInboundOrder, qcTaskState } from '@/store/qcTaskStore'
import { listQcProductResultLinesForReceipt } from '@/utils/purchaseOrderQc'
import { formatDateTimeMinute } from '@/utils/dateTimeDisplay'
import { QC_TASK_RESULT } from '@/constants/qcTaskResult'
import { getQcTaskRouteBundle } from '@/utils/qcTaskRoutes'
import { tabStore, useTabs } from '@/composables/useTabs'
import PurchaseReceiptBasicInfoSection from './components/PurchaseReceiptBasicInfoSection.vue'
import PurchaseReceiptPrintModal from './components/PurchaseReceiptPrintModal.vue'
import GenerateInboundOrderModal from './components/GenerateInboundOrderModal.vue'

const route = useRoute()
const router = useRouter()
const { openTab } = useTabs()

const loading = ref(false)
const printModalOpen = ref(false)
const record = ref(null)
const inboundModalOpen = ref(false)
const inboundOrder = ref(null)
const inboundQcQtyHints = ref(null)
const inboundQcEnforceCap = ref(false)
const inboundFromQcId = ref('')
const activeTab = ref('basic')

const lineColumns = [
  { title: '序号', key: 'index', width: 56, align: 'center' },
  { title: '产品名称', key: 'productName', width: 140, ellipsis: true },
  { title: '产品编号', key: 'productCode', width: 120, ellipsis: true },
  { title: '规格型号', dataIndex: 'specModel', width: 110, ellipsis: true },
  { title: '变体属性', dataIndex: 'variantSummary', width: 140, ellipsis: true },
  { title: '采购数量', key: 'purchaseQty', width: 100, align: 'right' },
  { title: '收货数量', key: 'receiptQty', width: 100, align: 'right' },
  { title: '单位', dataIndex: 'unit', width: 70 },
  { title: '收货位置', key: 'receivingLocationType', width: 90 },
  {
    title: '收货仓库',
    dataIndex: 'receivingWarehouse',
    key: 'receivingWarehouse',
    width: 110,
    ellipsis: true,
  },
  { title: '收货模式', dataIndex: 'receivingMode', width: 100 },
  { title: '备注', dataIndex: 'remark', width: 120, ellipsis: true },
]

const qcColumns = [
  { title: '质检单号', key: 'qcNo', width: 150, ellipsis: true },
  { title: '质检状态', key: 'qcStatus', width: 90 },
  { title: '质检结果', key: 'qcResult', width: 100 },
  { title: '产品信息', key: 'productInfo', width: 240, ellipsis: true },
  { title: '质检方式', dataIndex: 'inspectMethod', width: 90 },
  { title: '质检数量', key: 'inspectQty', width: 90, align: 'right' },
  { title: '处理方案', dataIndex: 'treatmentPlan', width: 100, ellipsis: true },
  { title: '合格入库数', key: 'acceptInboundQty', width: 100, align: 'right' },
  { title: '退/换货', dataIndex: 'returnExchange', width: 120, ellipsis: true },
  { title: '质检人', dataIndex: 'inspector', width: 90 },
  { title: '质检时间', key: 'inspectedAt', width: 150 },
]

const inboundLineColumns = createInboundInfoLineColumns()
const inboundLineScrollX = getInboundInfoLineScrollX(inboundLineColumns)
const lineTableScrollX = lineColumns.reduce((sum, col) => sum + (col.width || 100), 0)

const lineSummary = computed(() => calcReceiptQtySummary(record.value))

const qcRows = computed(() => {
  void qcTaskState.tasks
  return listQcProductResultLinesForReceipt(record.value)
})

const relatedInboundLines = computed(() =>
  flattenPurchaseOrderInboundLines(getInboundOrdersByReceipt(record.value)),
)

function loadRecord() {
  loading.value = true
  record.value = getPurchaseReceiptById(route.params.id)
  loading.value = false
  if (record.value) {
    const tab = tabStore.tabs.find((t) => t.path === route.path)
    if (tab) tab.title = `采购收货 ${record.value.receiptNo}`
  }
}

watch(() => route.params.id, loadRecord, { immediate: true })

function docStatusColor(status) {
  const map = {
    新建: 'default',
    进行中: 'processing',
    已完成: 'success',
    已终结: 'warning',
    作废: 'default',
  }
  return map[status] || 'default'
}

function qcStatusColor(status) {
  const map = {
    待质检: 'warning',
    检验中: 'processing',
    已完成: 'success',
    已终止: 'default',
    未质检: 'default',
    质检中: 'processing',
    质检通过: 'success',
    部分通过: 'warning',
    质检不通过: 'error',
  }
  return map[status] || 'default'
}

function qcResultColor(result) {
  if (result === QC_TASK_RESULT.PASS || result === '合格') return 'success'
  if (result === QC_TASK_RESULT.PARTIAL || result === '部分合格') return 'processing'
  if (result === QC_TASK_RESULT.FAIL || result === '不合格') return 'error'
  return 'default'
}

function openQcDetail(row) {
  if (!row?.taskId && !row?.qcNo) {
    message.info('暂无质检单号')
    return
  }
  const bundle = getQcTaskRouteBundle('来料质检')
  if (row.taskId) {
    const path = `${bundle.listPath}/${row.taskId}`
    openTab(path, row.qcNo || bundle.detailTitle)
    router.push({ name: bundle.detailName, params: { id: row.taskId } })
    return
  }
  message.info(`未找到质检单「${row.qcNo}」`)
}

function inboundStatusColor(status) {
  const map = {
    待入库: 'default',
    入库中: 'processing',
    部分入库: 'warning',
    已入库: 'success',
  }
  return map[status] || 'default'
}

function goInboundDetailById(orderId) {
  if (!orderId) return
  const order = getInboundOrdersByReceipt(record.value).find((o) => o.id === orderId)
  const path = `/inventory/inbound/${orderId}`
  openTab(path, `入库单 ${order?.docNo || ''}`)
  router.push({ name: 'inventory-inbound-detail', params: { id: orderId } })
}

function canOpenInboundFromReceipt(receipt) {
  if (
    !receipt ||
    receipt.receiptStatus === '作废' ||
    receipt.receiptStatus === '已完成' ||
    receipt.receiptStatus === '已终结'
  ) {
    return false
  }
  if (receipt.inboundStatus === '已入库') return false
  const po = getPurchaseOrderById(receipt.purchaseOrderId)
  if (!(po && canGenerateInbound(po))) return false
  // 未生成质检单可直接入库；已生成须质检完成
  if (hasReceiptQcSheet(receipt)) {
    return evaluateReceiptInboundByQc(receipt.id, {
      bizScope: '来料质检',
      receiptNo: receipt.receiptNo,
    }).ok
  }
  return true
}

function openInboundModal() {
  const receipt = record.value
  if (!canOpenInboundFromReceipt(receipt)) {
    const po = getPurchaseOrderById(receipt?.purchaseOrderId)
    if (po && !canGenerateInbound(po)) {
      message.warning(
        explainCannotGenerateReceiptOrInbound(po, '入库') || '关联采购单不可生成入库单',
      )
      return
    }
    if (hasReceiptQcSheet(receipt)) {
      const gate = evaluateReceiptInboundByQc(receipt?.id, {
        bizScope: '来料质检',
        receiptNo: receipt?.receiptNo,
      })
      message.warning(gate.message || '已生成质检单但未完成质检，不可生成入库单')
      return
    }
    message.warning('当前收货单不可生成入库单')
    return
  }

  let gate = { ok: true, mode: 'no_qc', qtyHints: null, enforceQtyCap: false, task: null }
  if (hasReceiptQcSheet(receipt)) {
    gate = evaluateReceiptInboundByQc(receipt.id, {
      bizScope: '来料质检',
      receiptNo: receipt.receiptNo,
    })
  }
  inboundOrder.value = getPurchaseOrderById(receipt.purchaseOrderId)
  inboundQcQtyHints.value = gate.qtyHints || null
  inboundQcEnforceCap.value = Boolean(gate.enforceQtyCap && gate.qtyHints)
  inboundFromQcId.value = gate.task?.id || ''
  inboundModalOpen.value = true
}

function onInboundSaved(order, allCreated = []) {
  const list = allCreated?.length ? allCreated : order ? [order] : []
  if (inboundFromQcId.value && list.length) {
    list.forEach((o) => {
      attachQcTaskInboundOrder(inboundFromQcId.value, {
        inboundOrderNo: o.docNo,
        inboundOrderId: o.id,
      })
    })
  }
  inboundQcQtyHints.value = null
  inboundQcEnforceCap.value = false
  inboundFromQcId.value = ''
  loadRecord()
}

function openPrint() {
  printModalOpen.value = true
}

function handleBack() {
  router.push('/procurement/purchase-receipts')
}

function handleEdit() {
  message.info(`编辑收货单「${record.value?.receiptNo}」功能开发中`)
}

function handleVoid() {
  if (!record.value) return
  Modal.confirm({
    title: '确认作废',
    content: `确定作废收货单「${record.value.receiptNo}」吗？`,
    okType: 'danger',
    onOk: () => {
      const result = voidPurchaseReceipt(record.value.id)
      if (result.ok) {
        message.success(result.message)
        loadRecord()
      } else {
        message.warning(result.message)
      }
    },
  })
}

function handleComplete() {
  if (!record.value) return
  Modal.confirm({
    title: '确认完成',
    content: `确定完成收货单「${record.value.receiptNo}」吗？`,
    onOk: () => {
      const result = completePurchaseReceipt(record.value.id)
      if (result.ok) {
        message.success(result.message)
        loadRecord()
      } else {
        message.warning(result.message)
      }
    },
  })
}

function handleTerminate() {
  if (!record.value) return
  Modal.confirm({
    title: '确认终结',
    content: `确定终结收货单「${record.value.receiptNo}」吗？未入库占用将释放，采购订单可重新生成收货单。`,
    onOk: () => {
      const result = terminatePurchaseReceipt(record.value.id)
      if (result.ok) {
        message.success(result.message)
        loadRecord()
      } else {
        message.warning(result.message)
      }
    },
  })
}

function openPurchaseOrder() {
  if (!record.value?.purchaseOrderId) return
  const path = `/procurement/purchase-orders/${record.value.purchaseOrderId}`
  openTab(path, `采购订单 ${record.value.purchaseOrderNo || ''}`)
  router.push({
    name: 'procurement-purchase-orders-detail',
    params: { id: record.value.purchaseOrderId },
  })
}
</script>

<style lang="less" scoped>
.purchase-receipt-detail-page {
  margin: -12px;
  padding: 12px;
  min-height: calc(100vh - 112px);
  background: var(--page-bg, #f0f2f5);
  display: flex;
  flex-direction: column;
}

.detail-sticky-bar {
  flex-shrink: 0;
  position: sticky;
  top: 0;
  z-index: 30;
  background: var(--page-bg, #f0f2f5);
}

.detail-sticky-bar .detail-tabs-wrap {
  flex-shrink: 0;
}

.page-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  height: 48px;
  min-height: 48px;
  padding: 0 16px;
  box-sizing: border-box;
  background: #fff;
  border-bottom: 1px solid #f0f0f0;
}

.header-left {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.order-no {
  font-size: 16px;
  font-weight: 600;
  color: rgba(0, 0, 0, 0.88);
}

.tab-body {
  flex: 1;
  padding: 8px 12px 16px;
  overflow: auto;
}

.section-card {
  background: #fff;
  border-radius: 6px;
  padding: 12px;
  margin-bottom: 8px;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.05);
}

.section-title {
  font-weight: 600;
  font-size: 14px;
  margin-bottom: 10px;
}

.summary-row {
  display: flex;
  justify-content: flex-end;
  align-items: center;
  gap: 24px;
  margin-top: 12px;
  padding-top: 8px;
  font-size: 13px;

  .summary-label {
    font-weight: 600;
    color: rgba(0, 0, 0, 0.88);
  }

  .summary-item {
    color: rgba(0, 0, 0, 0.65);
  }
}

.link-code {
  color: #307068;
  cursor: pointer;
}
</style>
