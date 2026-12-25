<template>
  <div class="material-req-page list-page">
    <div class="filter-card">
      <a-form layout="inline" class="filter-form horizontal-form" :model="filters">
        <ListFilterBar
          storage-key="material-requisition-filter-v1"
          :field-defs="filterFieldDefs"
          :filters="filters"
          search-text="搜索"
          reset-text="清空"
          @search="handleSearch"
          @reset="handleReset"
        >
          <template #reqNo>
            <a-form-item label="申请单号">
              <a-input
                v-model:value="filters.reqNo"
                allow-clear
                placeholder="搜索申请单号"
                size="small"
              />
            </a-form-item>
          </template>
          <template #auditStatus>
            <a-form-item label="申请状态">
              <a-select
                v-model:value="filters.auditStatus"
                allow-clear
                placeholder="全部"
                size="small"
                :options="auditStatusOptions"
              />
            </a-form-item>
          </template>
          <template #mode>
            <a-form-item label="领料方式">
              <a-select
                v-model:value="filters.mode"
                allow-clear
                placeholder="全部"
                size="small"
                :options="modeOptions"
              />
            </a-form-item>
          </template>
          <template #outboundStatus>
            <a-form-item label="出库状态">
              <a-select
                v-model:value="filters.outboundStatus"
                allow-clear
                placeholder="全部"
                size="small"
                :options="statusOptions"
              />
            </a-form-item>
          </template>
          <template #workOrderNo>
            <a-form-item label="批次指令">
              <a-input
                v-model:value="filters.workOrderNo"
                allow-clear
                placeholder="批次指令"
                size="small"
              />
            </a-form-item>
          </template>
          <template #applicant>
            <a-form-item label="申请人">
              <a-input
                v-model:value="filters.applicant"
                allow-clear
                placeholder="申请人"
                size="small"
              />
            </a-form-item>
          </template>
        </ListFilterBar>
      </a-form>
    </div>

    <div class="toolbar-row">
      <a-space wrap :size="8">
        <a-button type="primary" size="small" @click="goCreate">申请领料</a-button>
        <a-button size="small" @click="openPrintModal">
          <PrinterOutlined />
          打印领料单
        </a-button>
        <a-button size="small" @click="openExportModal">导出</a-button>
      </a-space>
      <a-space :size="4" class="toolbar-icons">
        <a-tooltip title="刷新">
          <a-button type="text" size="small" @click="handleRefresh">
            <ReloadOutlined />
          </a-button>
        </a-tooltip>
      </a-space>
    </div>

    <a-alert type="info" show-icon class="summary-bar" :banner="false">
      <template #message>
        <span>
          当前表格已选择 <strong>{{ selectedRowKeys.length }}</strong> 项
          <a-button type="link" size="small" @click="selectedRowKeys = []">清空</a-button>
          共计 {{ filteredList.length }} 条数据
        </span>
      </template>
    </a-alert>

    <div class="table-card">
      <a-table
        :columns="columns"
        :data-source="pagedList"
        row-key="id"
        size="small"
        bordered
        :pagination="false"
        :scroll="{ x: 1200 }"
        :row-selection="rowSelection"
      >
        <template #bodyCell="{ column, record }">
          <template v-if="column.key === 'auditStatus'">
            <a-tag :color="auditColor(record.auditStatus)">{{ record.auditStatus }}</a-tag>
          </template>
          <template v-else-if="column.key === 'outboundStatus'">
            <a-badge :status="statusBadge(record.outboundStatus)" :text="record.outboundStatus" />
          </template>
          <template v-else-if="column.key === 'reqNo'">
            <a class="link-code" @click="goDetail(record)">{{ record.reqNo }}</a>
          </template>
          <template v-else-if="column.key === 'mode'">
            <a-tag :color="modeColor(record.mode)">{{ record.modeLabel }}</a-tag>
          </template>
          <template v-else-if="column.key === 'workOrder'">
            <span :title="relatedWorkOrderText(record)">{{
              truncate(relatedWorkOrderText(record), 28)
            }}</span>
          </template>
          <template v-else-if="column.key === 'product'">
            <span :title="relatedProductText(record)">{{
              truncate(relatedProductText(record), 24)
            }}</span>
          </template>
          <template v-else-if="column.key === 'outboundDocNo'">
            <template v-if="outboundLinksOf(record).length">
              <a
                v-for="(link, idx) in outboundLinksOf(record)"
                :key="link.id || link.docNo"
                class="link-code"
                @click="goOutbound(link)"
              >
                {{ link.docNo
                }}<template v-if="idx < outboundLinksOf(record).length - 1">、</template>
              </a>
            </template>
            <span v-else class="muted">—</span>
          </template>
          <template v-else-if="column.key === 'qty'">
            {{ record.lineCount || 0 }} 行 / {{ record.totalQty || 0 }}
          </template>
          <template v-else-if="column.key === 'action'">
            <a-space :size="4">
              <a-button type="link" size="small" @click="goDetail(record)">详情</a-button>
              <a-button type="link" size="small" @click="openPrintOne(record)">打印</a-button>
              <template v-if="record.auditStatus === MATERIAL_REQ_AUDIT.PENDING">
                <a-button type="link" size="small" @click="onApprove(record)">通过</a-button>
                <a-button type="link" size="small" danger @click="onReject(record)">驳回</a-button>
              </template>
            </a-space>
          </template>
        </template>
      </a-table>

      <div class="table-pagination">
        <a-pagination
          v-model:current="pagination.current"
          v-model:page-size="pagination.pageSize"
          :total="filteredList.length"
          size="small"
          show-size-changer
          :page-size-options="['10', '20', '50']"
          :show-total="(t) => `共 ${t} 条`"
          show-quick-jumper
        />
      </div>
    </div>

    <ExportExcelModal
      v-model:open="exportModalOpen"
      v-model:settings="exportFieldSettings"
      :default-settings="defaultExportFieldSettings"
      :filtered-count="exportRowCount"
      :selected-count="selectedExportRowCount"
      @export="doExport"
    />

    <MaterialRequisitionPrintModal
      v-model:open="printModalOpen"
      :record="printRecord"
      :records="printRecords"
    />
  </div>
</template>

<script>
export default { name: 'MaterialRequisitionManagementView' }
</script>

<script setup>
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { message, Modal } from 'ant-design-vue'
import { PrinterOutlined, ReloadOutlined } from '@ant-design/icons-vue'
import ListFilterBar from '@/components/ListFilterBar.vue'
import {
  listMobileMaterialReqs,
  refreshMobileMaterialReqs,
  relatedWorkOrderText,
  relatedProductText,
  approveMaterialRequisition,
  rejectMaterialRequisition,
  MATERIAL_REQ_MODES,
  MATERIAL_REQ_AUDIT,
  MATERIAL_REQ_AUDIT_OPTIONS,
  isMaterialOutboundSkipApproval,
} from '@/store/mobileMaterialReqStore'
import ExportExcelModal from '@/components/ExportExcelModal.vue'
import MaterialRequisitionPrintModal from '@/views/production/components/MaterialRequisitionPrintModal.vue'
import { useListExport } from '@/composables/useListExport'
import {
  flattenMaterialRequisitionRows,
  materialRequisitionExportFields,
} from '@/utils/exportFields/materialRequisitionExport'

const router = useRouter()

const filters = reactive({
  reqNo: '',
  mode: undefined,
  auditStatus: undefined,
  outboundStatus: undefined,
  workOrderNo: '',
  applicant: '',
})
const filterFieldDefs = [
  { key: 'reqNo', label: '申请单号', clearTo: '' },
  { key: 'auditStatus', label: '申请状态', clearTo: undefined },
  { key: 'mode', label: '领料方式', clearTo: undefined },
  { key: 'outboundStatus', label: '出库状态', clearTo: undefined },
  { key: 'workOrderNo', label: '批次指令', clearTo: '' },
  { key: 'applicant', label: '申请人', clearTo: '' },
]

const applied = reactive({ ...filters })

const pagination = reactive({
  current: 1,
  pageSize: 10,
})

const selectedRowKeys = ref([])

const modeOptions = [
  { label: '快速领料', value: MATERIAL_REQ_MODES.QUICK },
  { label: '批次领料', value: MATERIAL_REQ_MODES.BATCH_ORDER },
]

const auditStatusOptions = MATERIAL_REQ_AUDIT_OPTIONS

const statusOptions = computed(() => {
  const base = [
    { label: '待出库', value: '待出库' },
    { label: '已出库', value: '已出库' },
    { label: '已拒绝', value: '已拒绝' },
    { label: '拒绝领料', value: '拒绝领料' },
  ]
  if (!isMaterialOutboundSkipApproval()) {
    base.unshift({ label: '待处理', value: '待处理' })
  }
  return base
})

const columns = [
  { title: '申请状态', key: 'auditStatus', width: 110, fixed: 'left' },
  { title: '申请单号', key: 'reqNo', width: 150, fixed: 'left' },
  { title: '领料方式', key: 'mode', width: 110 },
  { title: '批次指令', key: 'workOrder', width: 180, ellipsis: true },
  { title: '产品/摘要', key: 'product', width: 160, ellipsis: true },
  { title: '申请车间', dataIndex: 'workshop', key: 'workshop', width: 120 },
  { title: '出库单号', key: 'outboundDocNo', width: 200 },
  { title: '出库状态', key: 'outboundStatus', width: 110 },
  { title: '申请人', dataIndex: 'applicant', key: 'applicant', width: 90 },
  { title: '申请时间', dataIndex: 'createdAt', key: 'createdAt', width: 170 },
  { title: '数量', key: 'qty', width: 110 },
  { title: '操作', key: 'action', width: 200, fixed: 'right' },
]

const printModalOpen = ref(false)
const printRecord = ref(null)
const printRecords = ref([])

const allList = computed(() => listMobileMaterialReqs())

const filteredList = computed(() => {
  const reqNo = applied.reqNo.trim().toLowerCase()
  const wo = applied.workOrderNo.trim().toLowerCase()
  const applicant = applied.applicant.trim().toLowerCase()
  return allList.value.filter((r) => {
    if (
      reqNo &&
      !String(r.reqNo || '')
        .toLowerCase()
        .includes(reqNo)
    )
      return false
    if (applied.mode && r.mode !== applied.mode) return false
    if (applied.auditStatus && r.auditStatus !== applied.auditStatus) return false
    if (applied.outboundStatus && r.outboundStatus !== applied.outboundStatus) return false
    if (
      applicant &&
      !String(r.applicant || '')
        .toLowerCase()
        .includes(applicant)
    )
      return false
    if (wo) {
      const text = `${relatedWorkOrderText(r)} ${r.workOrderCode || ''} ${(r.workOrders || [])
        .map((w) => w.code)
        .join(' ')}`.toLowerCase()
      if (!text.includes(wo)) return false
    }
    return true
  })
})

const pagedList = computed(() => {
  const start = (pagination.current - 1) * pagination.pageSize
  return filteredList.value.slice(start, start + pagination.pageSize)
})

const exportFlatRows = computed(() =>
  flattenMaterialRequisitionRows(filteredList.value, {
    relatedWorkOrderText,
    relatedProductText,
  }),
)
const selectedExportFlatRows = computed(() =>
  flattenMaterialRequisitionRows(
    allList.value.filter((r) => selectedRowKeys.value.includes(r.id)),
    { relatedWorkOrderText, relatedProductText },
  ),
)
const exportRowCount = computed(() => exportFlatRows.value.length)
const selectedExportRowCount = computed(() => selectedExportFlatRows.value.length)

const {
  exportModalOpen,
  openExportModal,
  exportFieldSettings,
  defaultExportFieldSettings,
  doExport,
} = useListExport({
  storageKey: 'production-material-requisition-list-v2',
  fieldDefinitions: materialRequisitionExportFields,
  getFilteredRows: () => exportFlatRows.value,
  getSelectedRows: () => selectedExportFlatRows.value,
  fileNamePrefix: '领料申请明细',
  sheetName: '领料物料明细',
})

const rowSelection = computed(() => ({
  selectedRowKeys: selectedRowKeys.value,
  onChange: (keys) => {
    selectedRowKeys.value = keys
  },
}))

watch(
  () => [
    applied.reqNo,
    applied.mode,
    applied.auditStatus,
    applied.outboundStatus,
    applied.workOrderNo,
    applied.applicant,
  ],
  () => {
    pagination.current = 1
    selectedRowKeys.value = []
  },
)

onMounted(() => {
  refreshMobileMaterialReqs()
})

function handleSearch() {
  Object.assign(applied, { ...filters })
}

function handleReset() {
  filters.reqNo = ''
  filters.mode = undefined
  filters.auditStatus = undefined
  filters.outboundStatus = undefined
  filters.workOrderNo = ''
  filters.applicant = ''
  Object.assign(applied, { ...filters })
}

function handleRefresh() {
  refreshMobileMaterialReqs()
  message.success('已刷新')
}

function goCreate() {
  router.push('/production/material-requisition/create')
}

function goDetail(record) {
  router.push(`/production/material-requisition/${record.id}`)
}

function openPrintOne(record) {
  if (!record) return
  printRecord.value = record
  printRecords.value = []
  printModalOpen.value = true
}

function openPrintModal() {
  if (!selectedRowKeys.value.length) {
    message.warning('请先选择要打印的领料申请')
    return
  }
  const targets = filteredList.value.filter((r) => selectedRowKeys.value.includes(r.id))
  if (!targets.length) {
    message.warning('未找到可打印的领料申请')
    return
  }
  if (targets.length === 1) {
    openPrintOne(targets[0])
    return
  }
  printRecord.value = null
  printRecords.value = targets
  printModalOpen.value = true
}

function goOutbound(linkOrRecord) {
  const link =
    linkOrRecord?.docNo && (linkOrRecord.id || linkOrRecord.docNo)
      ? linkOrRecord
      : outboundLinksOf(linkOrRecord)[0]
  if (!link?.id) {
    message.info('暂无关联出库单')
    return
  }
  router.push(`/inventory/outbound/${link.id}`)
}

function outboundLinksOf(record) {
  if (!record) return []
  const list = Array.isArray(record.outboundOrders) ? record.outboundOrders : []
  if (list.length) {
    return list.map((o) => ({ id: o.id || '', docNo: o.docNo || '' })).filter((o) => o.docNo)
  }
  if (record.outboundDocNo) {
    return [{ id: record.outboundId || '', docNo: record.outboundDocNo }]
  }
  return []
}

function onApprove(record) {
  Modal.confirm({
    title: '审核通过',
    content: `确认通过申请单 ${record.reqNo}？通过后将按仓库生成领料出库单。`,
    onOk() {
      const res = approveMaterialRequisition(record.id)
      if (!res.ok) {
        message.warning(res.message)
        return
      }
      const nos = res.record.outboundDocNo || ''
      message.success(nos ? `已通过，出库单 ${nos}` : '已通过')
    },
  })
}

function onReject(record) {
  Modal.confirm({
    title: '审核驳回',
    content: `确认驳回申请单 ${record.reqNo}？`,
    okType: 'danger',
    onOk() {
      const res = rejectMaterialRequisition(record.id, '')
      if (!res.ok) {
        message.warning(res.message)
        return
      }
      message.success('已驳回')
    },
  })
}

function modeColor(mode) {
  if (mode === MATERIAL_REQ_MODES.QUICK) return 'purple'
  if (mode === MATERIAL_REQ_MODES.BATCH_ORDER) return 'blue'
  if (mode === MATERIAL_REQ_MODES.SALES_ORDER) return 'geekblue'
  if (mode === MATERIAL_REQ_MODES.BATCH) return 'blue'
  return 'cyan'
}

function auditColor(status) {
  if (status === MATERIAL_REQ_AUDIT.APPROVED) return 'success'
  if (status === MATERIAL_REQ_AUDIT.REJECTED) return 'error'
  return 'warning'
}

function statusBadge(status) {
  const map = {
    待处理: 'warning',
    待出库: 'processing',
    已出库: 'success',
    已拒绝: 'error',
    拒绝领料: 'error',
  }
  return map[status] || 'default'
}

function truncate(text, max) {
  const s = String(text || '')
  if (s.length <= max) return s
  return `${s.slice(0, max)}…`
}
</script>

<style lang="less" scoped>
.horizontal-form {
  width: 100%;

  :deep(.ant-form-item) {
    width: 100%;
    margin-bottom: 0;
  }

  :deep(.ant-form-item-row) {
    flex-wrap: nowrap;
    align-items: center;
  }

  :deep(.ant-form-item-label > label) {
    height: 24px;
    line-height: 24px;
    font-size: 13px;
  }

  .filter-actions-item {
    :deep(.ant-form-item-label) {
      display: none;
    }
  }
}

.toolbar-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 8px;

  .toolbar-icons {
    color: rgba(0, 0, 0, 0.45);
  }
}

.summary-bar {
  margin-bottom: 8px;
  padding: 6px 12px;

  :deep(.ant-alert-message) {
    font-size: 13px;
  }
}

.muted {
  color: rgba(0, 0, 0, 0.25);
}
</style>
