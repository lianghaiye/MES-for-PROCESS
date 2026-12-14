<template>
  <div class="sr-detail-page">
    <a-spin :spinning="loading">
      <a-empty v-if="!loading && !record" description="申请单不存在或已删除" />
      <template v-else-if="record">
        <div class="detail-sticky-bar">
          <div class="page-header">
            <div class="header-left">
              <a-button type="text" size="small" @click="handleBack">
                <ArrowLeftOutlined />
              </a-button>
              <span class="order-no">{{ record.reqNo }}</span>
              <a-tag :color="auditColor(record.auditStatus)">{{ record.auditStatus }}</a-tag>
              <a-tag>{{ record.outboundStatus || '—' }}</a-tag>
            </div>
            <a-space :size="8">
              <template v-if="record.auditStatus === SPARE_REQ_AUDIT.PENDING">
                <a-button type="primary" size="small" @click="onApprove">审核通过</a-button>
                <a-button danger size="small" @click="onReject">审核驳回</a-button>
              </template>
              <a-button size="small" @click="handleBack">返回列表</a-button>
            </a-space>
          </div>
          <div class="detail-tabs-wrap">
            <a-tabs
              v-model:active-key="activeTab"
              class="detail-tabs detail-tabs-pill detail-tabs-pill--nav-only"
            >
              <a-tab-pane key="basic" tab="基本信息" />
              <a-tab-pane key="outbound" :tab="`出库信息 (${outboundRows.length})`" />
              <a-tab-pane key="logs" :tab="`操作日志 (${operationLogCount})`" />
            </a-tabs>
          </div>
        </div>

        <div class="tab-body">
          <template v-if="activeTab === 'basic'">
            <DetailSectionCard title="基本信息">
              <SpareRequisitionBasicInfoSection :record="record" />
            </DetailSectionCard>
            <DetailSectionCard :title="`申领明细（${record.lineCount || 0}）`">
              <a-table
                :columns="lineColumns"
                :data-source="record.lines || []"
                row-key="id"
                size="small"
                bordered
                :pagination="false"
              >
                <template #bodyCell="{ column, record: line, index }">
                  <template v-if="column.key === 'seq'">{{ index + 1 }}</template>
                  <template v-else-if="column.key === 'stock'">
                    {{
                      line.warehouseStockQty == null || line.warehouseStockQty === ''
                        ? '—'
                        : `${line.warehouseStockQty}${line.unit || ''}`
                    }}
                  </template>
                  <template v-else>
                    {{ display(line[column.dataIndex]) }}
                  </template>
                </template>
              </a-table>
            </DetailSectionCard>
          </template>

          <template v-else-if="activeTab === 'outbound'">
            <DetailSectionCard title="出库信息">
              <a-table
                :columns="outboundColumns"
                :data-source="outboundRows"
                row-key="id"
                size="small"
                bordered
                :pagination="false"
                :scroll="{ x: 1680 }"
                :locale="{ emptyText: '暂无出库单（审核通过后生成）' }"
              >
                <template #bodyCell="{ column, record: row, index }">
                  <template v-if="column.key === 'seq'">{{ index + 1 }}</template>
                  <template v-else-if="column.key === 'docNo'">
                    <a v-if="row.docNo" class="doc-link" @click.prevent="goOutbound(row)">
                      {{ row.docNo }}
                    </a>
                    <span v-else>—</span>
                  </template>
                  <template v-else-if="column.key === 'applyQty' || column.key === 'actualQty'">
                    {{ row[column.key] == null || row[column.key] === '' ? '—' : row[column.key] }}
                  </template>
                  <template v-else>{{ display(row[column.dataIndex]) }}</template>
                </template>
              </a-table>
            </DetailSectionCard>
          </template>
          <EquipmentOperationLogCard
            v-else-if="activeTab === 'logs'"
            :record="record"
            title="操作日志"
          />
        </div>
      </template>
    </a-spin>
  </div>
</template>

<script>
export default { name: 'SpareRequisitionDetailView' }
</script>

<script setup>
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { Modal, message } from 'ant-design-vue'
import { ArrowLeftOutlined } from '@ant-design/icons-vue'
import DetailSectionCard from '@/components/DetailSectionCard.vue'
import { useTabs } from '@/composables/useTabs'
import {
  SPARE_REQ_AUDIT,
  approveSpareRequisition,
  getSpareRequisitionById,
  rejectSpareRequisition,
} from '@/store/spareRequisitionStore'
import { getOutboundOrderById } from '@/store/outboundStore'
import { getEquipmentSparePartByCode } from '@/store/equipmentSparePartStore'
import SpareRequisitionBasicInfoSection from './components/SpareRequisitionBasicInfoSection.vue'
import EquipmentOperationLogCard from '@/views/equipment/components/EquipmentOperationLogCard.vue'
import { ensureEquipmentTemplateOperationLogs } from '@/utils/equipmentTemplateOperationLog'

const LIST_PATH = '/equipment/spare-requisition'
const route = useRoute()
const router = useRouter()
const { openTab, closeTab } = useTabs()

const loading = ref(false)
const record = ref(null)
const activeTab = ref('basic')
const operationLogCount = computed(() => ensureEquipmentTemplateOperationLogs(record.value).length)

const lineColumns = [
  { title: '序号', key: 'seq', width: 56, align: 'center' },
  { title: '备件编码', dataIndex: 'itemCode', width: 110 },
  { title: '备件名称', dataIndex: 'itemName', width: 140 },
  { title: '规格型号', dataIndex: 'specModel', width: 120 },
  { title: '单位', dataIndex: 'unit', width: 72 },
  { title: '可用库存', key: 'stock', width: 110, align: 'right' },
  { title: '申领数量', dataIndex: 'shipQty', width: 100, align: 'right' },
  { title: '发货仓库', dataIndex: 'shipWarehouse', width: 140 },
]

const outboundColumns = [
  { title: '序号', key: 'seq', width: 56, align: 'center', fixed: 'left' },
  { title: '出库状态', dataIndex: 'status', width: 96 },
  { title: '出库单号', key: 'docNo', dataIndex: 'docNo', width: 160 },
  { title: '物料名称', dataIndex: 'itemName', width: 140, ellipsis: true },
  { title: '编号', dataIndex: 'itemCode', width: 120 },
  { title: '规格型号', dataIndex: 'specModel', width: 120, ellipsis: true },
  { title: '材质', dataIndex: 'material', width: 100, ellipsis: true },
  { title: '申请出库数量', key: 'applyQty', width: 120, align: 'right' },
  { title: '实际出库数量', key: 'actualQty', width: 120, align: 'right' },
  { title: '条码号/批次号', dataIndex: 'barcodeBatchNo', width: 140, ellipsis: true },
  { title: '出库仓库', dataIndex: 'warehouse', width: 120, ellipsis: true },
  { title: '出库时间', dataIndex: 'outboundTime', width: 160 },
  { title: '确认人', dataIndex: 'confirmer', width: 100 },
  { title: '创建时间', dataIndex: 'createdAt', width: 160 },
  { title: '创建人', dataIndex: 'creator', width: 100 },
]

const outboundRows = computed(() => {
  const row = record.value
  if (!row) return []
  const refs = Array.isArray(row.outboundOrders) ? row.outboundOrders : []
  const list = refs.length
    ? refs
    : row.outboundId || row.outboundDocNo
      ? [{ id: row.outboundId, docNo: row.outboundDocNo }]
      : []
  const rows = []
  list.forEach((ref) => {
    const order = ref.id ? getOutboundOrderById(ref.id) : null
    const lines =
      Array.isArray(order?.lineItems) && order.lineItems.length ? order.lineItems : [null]
    lines.forEach((line, index) => {
      const part = line?.itemCode ? getEquipmentSparePartByCode(line.itemCode) : null
      const status = line?.lineStatus || order?.status || row.outboundStatus || ''
      const shipped = status === '已出库'
      const applyQty = line?.shipQty
      rows.push({
        id: `${order?.id || ref.id || ref.docNo}-${line?.id || index}`,
        orderId: order?.id || ref.id || '',
        docNo: order?.docNo || ref.docNo || '',
        status,
        itemName: line?.itemName || '',
        itemCode: line?.itemCode || '',
        specModel: line?.specModel || part?.spec || '',
        material: line?.material || part?.material || '',
        applyQty: applyQty == null || applyQty === '' ? null : applyQty,
        actualQty: shipped ? Number(applyQty) || 0 : 0,
        barcodeBatchNo: line?.barcodeBatchNo || '',
        warehouse: line?.shipWarehouse || order?.warehouse || '',
        outboundTime: shipped
          ? order?.completedAt || order?.auditDate || order?.outboundTime || ''
          : '',
        confirmer: shipped ? order?.auditor || order?.warehouseKeeper || '' : '',
        createdAt: order?.createdAt || '',
        creator: order?.creator || '',
      })
    })
  })
  return rows
})

function display(v) {
  return v != null && String(v).trim() !== '' ? String(v) : '—'
}

function auditColor(status) {
  if (status === SPARE_REQ_AUDIT.APPROVED) return 'success'
  if (status === SPARE_REQ_AUDIT.REJECTED) return 'error'
  return 'processing'
}

function loadRecord() {
  loading.value = true
  try {
    const id = String(route.params.id || '').trim()
    record.value = id ? getSpareRequisitionById(id) : null
  } finally {
    loading.value = false
  }
}

function handleBack() {
  closeTab?.(route.fullPath)
  router.push(LIST_PATH)
}

function onApprove() {
  Modal.confirm({
    title: '审核通过',
    content: `确认通过申请单 ${record.value.reqNo}？通过后将生成备件出库单。`,
    okText: '审核通过',
    onOk() {
      const res = approveSpareRequisition(record.value.id)
      if (!res.ok) {
        message.warning(res.message)
        return
      }
      record.value = res.record
      const nos = res.record.outboundDocNo || ''
      message.success(nos ? `已通过，出库单 ${nos}` : '已通过')
    },
  })
}

function onReject() {
  Modal.confirm({
    title: '审核驳回',
    content: `确认驳回申请单 ${record.value.reqNo}？`,
    okText: '驳回',
    okType: 'danger',
    onOk() {
      const res = rejectSpareRequisition(record.value.id, '')
      if (!res.ok) {
        message.warning(res.message)
        return
      }
      record.value = res.record
      message.success('已驳回')
    },
  })
}

function goOutbound(row) {
  if (!row?.orderId && !row?.docNo) return
  const path = row.orderId ? `/inventory/outbound/${row.orderId}` : '/inventory/outbound'
  openTab(path, `出库 ${row.docNo || ''}`.trim())
  router.push(path)
}

onMounted(loadRecord)
watch(
  () => route.params.id,
  () => loadRecord(),
)
</script>

<style lang="less" scoped>
.sr-detail-page {
  margin: -12px;
  padding: 12px;
  height: calc(var(--vh-z, 100vh) - 112px);
  max-height: calc(var(--vh-z, 100vh) - 112px);
  min-height: 0;
  background: var(--page-bg, #f0f2f5);
  display: flex;
  flex-direction: column;
  overflow: hidden;
  box-sizing: border-box;

  :deep(.ant-spin-nested-loading),
  :deep(.ant-spin-container) {
    flex: 1;
    min-height: 0;
    height: 100%;
    display: flex;
    flex-direction: column;
  }
}

.detail-sticky-bar {
  flex-shrink: 0;
  position: sticky;
  top: 0;
  z-index: 30;
  background: var(--page-bg, #f0f2f5);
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
  min-height: 0;
  padding: 8px 12px 16px;
  overflow: auto;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.doc-link {
  color: #1677ff;
  cursor: pointer;
}
</style>
