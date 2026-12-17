<template>
  <div class="purchase-return-page">
    <div class="filter-card">
      <a-form :model="filters" layout="inline" class="filter-form horizontal-form">
        <ListFilterBar
          storage-key="purchase-return-filter-v1"
          :field-defs="filterFieldDefs"
          :filters="filters"
          search-text="搜索"
          reset-text="清空"
          @search="handleSearch"
          @reset="handleReset"
        >
          <template #status>
            <a-form-item label="状态">
              <a-select
                v-model:value="filters.status"
                allow-clear
                size="small"
                placeholder="请选择"
                :options="statusOpts"
              />
            </a-form-item>
          </template>
          <template #returnNo>
            <a-form-item label="退货单号">
              <a-input
                v-model:value="filters.returnNo"
                allow-clear
                size="small"
                placeholder="请输入"
              />
            </a-form-item>
          </template>
          <template #purchaseOrderNo>
            <a-form-item label="采购单号">
              <a-input
                v-model:value="filters.purchaseOrderNo"
                allow-clear
                size="small"
                placeholder="请输入"
              />
            </a-form-item>
          </template>
          <template #supplier>
            <a-form-item label="供应商">
              <a-select
                v-model:value="filters.supplier"
                allow-clear
                size="small"
                placeholder="请选择"
                show-search
                :options="supplierOpts"
              />
            </a-form-item>
          </template>
          <template #shipWarehouse>
            <a-form-item label="出货仓库">
              <a-select
                v-model:value="filters.shipWarehouse"
                allow-clear
                size="small"
                placeholder="请选择"
                :options="warehouseOpts"
              />
            </a-form-item>
          </template>
          <template #outboundStatus>
            <a-form-item label="出库状态">
              <a-select
                v-model:value="filters.outboundStatus"
                allow-clear
                size="small"
                placeholder="请选择"
                :options="outboundStatusOpts"
              />
            </a-form-item>
          </template>
          <template #createdAtRange>
            <a-form-item label="创建日期">
              <a-range-picker
                v-model:value="filters.createdAtRange"
                size="small"
                style="width: 100%"
              />
            </a-form-item>
          </template>
          <template #operator>
            <a-form-item label="操作人">
              <a-select
                v-model:value="filters.operator"
                allow-clear
                size="small"
                placeholder="请选择"
                show-search
                :options="operatorOpts"
              />
            </a-form-item>
          </template>
        </ListFilterBar>
      </a-form>
    </div>

    <div class="toolbar-row">
      <a-space wrap :size="8">
        <a-button type="primary" size="small" @click="openCreate">
          <PlusOutlined />
          新增
        </a-button>
        <a-button size="small" @click="handleConfirmUninbound">确认退货</a-button>
        <a-button size="small" @click="handleGenerateOutbound">生成出库单</a-button>
        <a-dropdown>
          <a-button size="small">
            批量打印
            <DownOutlined />
          </a-button>
          <template #overlay>
            <a-menu @click="onPrintMenuClick">
              <a-menu-item key="打印退货明细">打印退货明细</a-menu-item>
            </a-menu>
          </template>
        </a-dropdown>
      </a-space>
      <a-space :size="4" class="toolbar-icons">
        <a-tooltip title="刷新">
          <a-button type="text" size="small" @click="handleSearch">
            <ReloadOutlined />
          </a-button>
        </a-tooltip>
        <TableColumnSettingButton @click="columnDrawerOpen = true" />
      </a-space>
    </div>

    <a-alert type="info" show-icon class="summary-bar" :banner="false">
      <template #message>
        <span>
          当前表格已选择 <strong>{{ selectedRowKeys.length }}</strong> 项
          <a-button type="link" size="small" @click="selectedRowKeys = []">清空</a-button>
          共计 {{ filteredLineRows.length }} 条数据。
        </span>
      </template>
    </a-alert>

    <div class="table-card">
      <a-table
        :columns="mergedDisplayColumns"
        :data-source="pagedLineRows"
        row-key="id"
        size="small"
        bordered
        :pagination="false"
        :scroll="{ x: tableScrollX }"
        :row-selection="detailRowSelection"
      >
        <template #bodyCell="{ column, record, index }">
          <template v-if="column.key === 'index'">{{ rowIndex(index) }}</template>
          <template v-else-if="column.key === 'status'">
            <a-tag :color="statusColor(record.status)">{{ record.status || '—' }}</a-tag>
          </template>
          <template v-else-if="column.key === 'outboundStatus'">
            <a-tag :color="outboundStatusColor(record.outboundStatus)">
              {{ record.outboundStatus || '—' }}
            </a-tag>
          </template>
          <template v-else-if="column.key === 'returnNo'">
            <a class="link-code" @click.prevent="openDetail(record)">
              {{ record.returnNo }}
            </a>
          </template>
          <template v-else-if="column.key === 'purchaseOrderNo'">
            <a
              v-if="record.purchaseOrderId"
              class="link-code"
              @click.prevent="openPurchaseOrder(record)"
            >
              {{ record.purchaseOrderNo || '—' }}
            </a>
            <span v-else>{{ record.purchaseOrderNo || '—' }}</span>
          </template>
          <template v-else-if="column.key === 'returnQty'">
            {{ record.returnQtyText }}
          </template>
          <template v-else-if="column.key === 'createdAt'">
            {{ formatDateTimeMinute(record.createdAt) || '—' }}
          </template>
          <template v-else-if="column.key === 'updatedAt'">
            {{ formatDateTimeMinute(record.updatedAt) || '—' }}
          </template>
          <template v-else-if="column.key === 'action'">
            <a-space :size="0">
              <a-button
                v-if="canEditPurchaseReturn(resolveReturnRecord(record))"
                type="link"
                size="small"
                @click="handleEdit(record)"
              >
                编辑
              </a-button>
              <a-button
                v-if="canConfirmUninboundPurchaseReturn(resolveReturnRecord(record))"
                type="link"
                size="small"
                @click="handleConfirmUninboundRow(resolveReturnRecord(record))"
              >
                确认
              </a-button>
              <a-button
                v-if="canGeneratePurchaseReturnOutbound(resolveReturnRecord(record))"
                type="link"
                size="small"
                @click="openGenerateOutbound(resolveReturnRecord(record))"
              >
                出库
              </a-button>
              <a-button
                v-if="canVoidPurchaseReturn(resolveReturnRecord(record))"
                type="link"
                size="small"
                danger
                @click="handleVoid(record)"
              >
                作废
              </a-button>
              <a-button type="link" size="small" @click="openPrintForRow(record)">打印</a-button>
            </a-space>
          </template>
          <template v-else>{{ record[column.dataIndex] || '—' }}</template>
        </template>
      </a-table>

      <div class="table-pagination">
        <a-pagination
          v-model:current="pagination.current"
          v-model:page-size="pagination.pageSize"
          :total="filteredLineRows.length"
          size="small"
          show-size-changer
          :page-size-options="['10', '20', '50', '100']"
          :show-total="(t) => `共 ${t} 条`"
          show-quick-jumper
        />
      </div>
    </div>

    <PurchaseReturnPrintModal v-model:open="printModalOpen" :purchase-returns="printReturns" />

    <ReturnGenerateOutboundModal
      v-model:open="outboundModalOpen"
      return-type="purchase"
      :return-record="outboundReturn"
      @confirmed="onOutboundConfirmed"
    />

    <TableColumnSettingDrawer
      v-model:open="columnDrawerOpen"
      v-model:settings="columnSettings"
      :default-settings="defaultColumnSettings"
    />
  </div>
</template>

<script>
export default { name: 'PurchaseReturnView' }
</script>

<script setup>
import { computed, onMounted, reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import { Modal, message } from 'ant-design-vue'
import { ReloadOutlined, DownOutlined, PlusOutlined } from '@ant-design/icons-vue'
import ListFilterBar from '@/components/ListFilterBar.vue'
import {
  filterPurchaseReturns,
  purchaseReturnStatusOptions,
  purchaseReturnOutboundStatusOptions,
} from '@/mock/purchaseReturns'
import {
  ensureProcessDemoPurchaseReturns,
  purchaseReturnState,
  canEditPurchaseReturn,
  canVoidPurchaseReturn,
  canConfirmUninboundPurchaseReturn,
  canGeneratePurchaseReturnOutbound,
  confirmUninboundPurchaseReturn,
  voidPurchaseReturn,
  listReturnOperators,
} from '@/store/purchaseReturnStore'
import { supplierOptions, warehouseOptions } from '@/mock/purchaseOrderOptions'
import TableColumnSettingDrawer from '@/components/TableColumnSettingDrawer.vue'
import TableColumnSettingButton from '@/components/TableColumnSettingButton.vue'
import PurchaseReturnPrintModal from './components/PurchaseReturnPrintModal.vue'
import ReturnGenerateOutboundModal from './components/ReturnGenerateOutboundModal.vue'
import { useTableColumnSettings } from '@/composables/useTableColumnSettings'
import { useMergedDetailSelection } from '@/composables/useMergedDetailSelection'
import { useTabs } from '@/composables/useTabs'
import { openCreateTab } from '@/utils/openCreateTab'
import { findCreatePageByListPath } from '@/config/createPages'
import { formatDateTimeMinute } from '@/utils/dateTimeDisplay'
import { formatQtyWithUnit } from '@/utils/purchaseReturnLine'

/** 同一退货单可合并的单据级字段 */
const RETURN_LINE_DOC_MERGE_KEYS = [
  'status',
  'outboundStatus',
  'returnNo',
  'purchaseOrderNo',
  'supplier',
  'creator',
  'createdAt',
  'updater',
  'updatedAt',
  'action',
]

const router = useRouter()
const { openTab } = useTabs()

const filters = reactive({
  status: undefined,
  returnNo: '',
  purchaseOrderNo: '',
  supplier: undefined,
  shipWarehouse: undefined,
  outboundStatus: undefined,
  createdAtRange: undefined,
  operator: undefined,
})

const filterFieldDefs = [
  { key: 'status', label: '状态', clearTo: undefined },
  { key: 'returnNo', label: '退货单号', clearTo: '' },
  { key: 'purchaseOrderNo', label: '采购单号', clearTo: '' },
  { key: 'supplier', label: '供应商', clearTo: undefined },
  { key: 'shipWarehouse', label: '出货仓库', clearTo: undefined },
  { key: 'outboundStatus', label: '出库状态', clearTo: undefined },
  { key: 'createdAtRange', label: '创建日期', clearTo: undefined },
  { key: 'operator', label: '操作人', clearTo: undefined },
]

const appliedFilters = ref({ ...filters })
const selectedRowKeys = ref([])
const printModalOpen = ref(false)
const printReturns = ref([])
const outboundModalOpen = ref(false)
const outboundReturn = ref(null)
const pagination = reactive({ current: 1, pageSize: 10 })

const statusOpts = purchaseReturnStatusOptions.map((v) => ({ label: v, value: v }))
const outboundStatusOpts = purchaseReturnOutboundStatusOptions.map((v) => ({
  label: v,
  value: v,
}))
const supplierOpts = supplierOptions
const warehouseOpts = warehouseOptions
const operatorOpts = computed(() => listReturnOperators())

const baseColumns = [
  { title: '序号', key: 'index', width: 56, align: 'center', fixed: 'left' },
  { title: '状态', key: 'status', width: 90, fixed: 'left' },
  { title: '退货单号', key: 'returnNo', dataIndex: 'returnNo', width: 150, fixed: 'left' },
  { title: '采购单号', key: 'purchaseOrderNo', dataIndex: 'purchaseOrderNo', width: 140 },
  { title: '供应商', key: 'supplier', dataIndex: 'supplier', width: 160, ellipsis: true },
  { title: '出库状态', key: 'outboundStatus', width: 100 },
  { title: '退货类型', key: 'returnType', dataIndex: 'returnType', width: 120, ellipsis: true },
  { title: '产品名称', key: 'productName', dataIndex: 'productName', width: 160, ellipsis: true },
  { title: '产品编号', key: 'productCode', dataIndex: 'productCode', width: 120, ellipsis: true },
  { title: '规格', key: 'specModel', dataIndex: 'specModel', width: 120, ellipsis: true },
  { title: '退货数量', key: 'returnQty', width: 110, align: 'right' },
  {
    title: '出库仓库',
    key: 'shipWarehouse',
    dataIndex: 'shipWarehouse',
    width: 120,
    ellipsis: true,
  },
  { title: '创建人', key: 'creator', dataIndex: 'creator', width: 90 },
  { title: '创建时间', key: 'createdAt', dataIndex: 'createdAt', width: 150 },
  { title: '更新人', key: 'updater', dataIndex: 'updater', width: 90 },
  { title: '更新时间', key: 'updatedAt', dataIndex: 'updatedAt', width: 150 },
  { title: '操作', key: 'action', width: 220, fixed: 'right' },
]

const { columnSettings, columnDrawerOpen, displayColumns, tableScrollX, defaultColumnSettings } =
  useTableColumnSettings('purchase-return-list-line-v4', baseColumns)

const filteredList = computed(() =>
  filterPurchaseReturns(purchaseReturnState.returns, appliedFilters.value),
)

function textOrDash(value) {
  const text = String(value ?? '').trim()
  return text || '—'
}

const filteredLineRows = computed(() => {
  const warehouse = appliedFilters.value.shipWarehouse
  const rows = []
  filteredList.value.forEach((row) => {
    const lines = (row.lineItems || []).filter((line) => {
      if (!warehouse) return true
      return String(line.shipWarehouse || row.shipWarehouse || '').trim() === warehouse
    })
    lines.forEach((line, index) => {
      rows.push({
        id: line.id || `${row.id}-line-${index}`,
        returnId: row.id,
        status: row.status,
        outboundStatus: row.outboundStatus,
        returnNo: row.returnNo,
        purchaseOrderNo: row.purchaseOrderNo,
        purchaseOrderId: row.purchaseOrderId,
        supplier: textOrDash(row.supplier),
        returnType: textOrDash(line.returnType),
        productName: textOrDash(line.productName || line.itemName),
        productCode: textOrDash(line.productCode || line.itemCode),
        specModel: textOrDash(line.specModel),
        returnQtyText: formatQtyWithUnit(line.returnQty, line.unit),
        shipWarehouse: textOrDash(line.shipWarehouse || row.shipWarehouse),
        creator: textOrDash(row.creator),
        createdAt: row.createdAt,
        updater: textOrDash(row.updater),
        updatedAt: row.updatedAt,
      })
    })
  })
  return rows
})

const pagedLineRows = computed(() => {
  const start = (pagination.current - 1) * pagination.pageSize
  return filteredLineRows.value.slice(start, start + pagination.pageSize)
})

const { detailRowSpans, detailRowSelection } = useMergedDetailSelection({
  selectedKeysRef: selectedRowKeys,
  pagedRows: pagedLineRows,
  allRows: filteredLineRows,
  getGroupId: (row) => String(row?.returnId || row?.returnNo || ''),
  getRowKey: (row) => row.id,
})

const docMergeKeySet = new Set(RETURN_LINE_DOC_MERGE_KEYS)
const mergedDisplayColumns = computed(() =>
  displayColumns.value.map((col) => {
    if (!docMergeKeySet.has(col.key)) return col
    return {
      ...col,
      customCell: (_record, index) => ({
        rowSpan: detailRowSpans.value[index] ?? 1,
        style: { verticalAlign: 'middle' },
      }),
    }
  }),
)

function selectedReturns() {
  const seen = new Set()
  const list = []
  filteredLineRows.value.forEach((row) => {
    if (!selectedRowKeys.value.includes(row.id) || !row.returnId || seen.has(row.returnId)) return
    seen.add(row.returnId)
    const record = purchaseReturnState.returns.find((item) => item.id === row.returnId)
    if (record) list.push(record)
  })
  return list
}

function rowIndex(index) {
  return (pagination.current - 1) * pagination.pageSize + index + 1
}

function statusColor(status) {
  const map = {
    新建: 'default',
    进行中: 'processing',
    已完成: 'success',
    作废: 'default',
  }
  return map[status] || 'default'
}

function outboundStatusColor(status) {
  const map = {
    待出库: 'default',
    出库中: 'processing',
    部分出库: 'warning',
    已出库: 'success',
    无需出库: 'cyan',
  }
  return map[status] || 'default'
}

onMounted(() => {
  ensureProcessDemoPurchaseReturns()
})

function handleSearch() {
  appliedFilters.value = { ...filters }
  pagination.current = 1
}

function handleReset() {
  filterFieldDefs.forEach((def) => {
    filters[def.key] = def.clearTo
  })
  appliedFilters.value = { ...filters }
  pagination.current = 1
}

function openCreate() {
  const page = findCreatePageByListPath('/procurement/purchase-returns')
  if (!page) return
  openCreateTab(router, openTab, { path: page.newPath, title: page.title })
}

function resolveReturnRecord(record) {
  if (!record) return null
  if (record.lineItems) return record
  return purchaseReturnState.returns.find((item) => item.id === record.returnId) || null
}

function openDetail(record) {
  const id = record?.returnId || record?.id
  if (!id) return
  const path = `/procurement/purchase-returns/${id}`
  openTab(path, `采购退货 ${record.returnNo || ''}`)
  router.push({ name: 'procurement-purchase-returns-detail', params: { id } })
}

function openPurchaseOrder(record) {
  if (!record?.purchaseOrderId) return
  const path = `/procurement/purchase-orders/${record.purchaseOrderId}`
  openTab(path, `采购订单 ${record.purchaseOrderNo || ''}`)
  router.push({
    name: 'procurement-purchase-orders-detail',
    params: { id: record.purchaseOrderId },
  })
}

function handleEdit(record) {
  const row = resolveReturnRecord(record)
  if (!canEditPurchaseReturn(row)) {
    message.warning('仅「新建」状态的退货单可编辑')
    return
  }
  const path = `/procurement/purchase-returns/${row.id}/edit`
  openTab(path, `编辑退货单 ${row.returnNo || ''}`)
  router.push({ name: 'procurement-purchase-returns-edit', params: { id: row.id } })
}

function handleVoid(record) {
  const row = resolveReturnRecord(record)
  if (!canVoidPurchaseReturn(row)) {
    message.warning('仅「新建」状态的退货单可作废')
    return
  }
  Modal.confirm({
    title: '确认作废',
    content: `确定作废退货单「${row.returnNo}」吗？`,
    okType: 'danger',
    onOk: () => {
      const result = voidPurchaseReturn(row.id)
      result.ok ? message.success(result.message) : message.warning(result.message)
    },
  })
}

function openPrintForRow(record) {
  const row = resolveReturnRecord(record)
  if (!row) {
    message.warning('未找到退货单')
    return
  }
  printReturns.value = [row]
  printModalOpen.value = true
}

function handleConfirmUninboundRow(record) {
  if (!canConfirmUninboundPurchaseReturn(record)) {
    message.warning('仅「新建」且全部为未入库退货的单据可确认完成')
    return
  }
  Modal.confirm({
    title: '确认退货',
    content: `未入库退货确认后将完成单据「${record.returnNo}」，无需出库。确定继续吗？`,
    onOk: () => {
      const result = confirmUninboundPurchaseReturn(record.id)
      result.ok ? message.success(result.message) : message.warning(result.message)
    },
  })
}

function handleConfirmUninbound() {
  const records = selectedReturns()
  if (records.length !== 1) {
    message.warning('请勾选一条全部为未入库退货的「新建」退货单后再确认')
    return
  }
  handleConfirmUninboundRow(records[0])
}

function openGenerateOutbound(record) {
  if (!canGeneratePurchaseReturnOutbound(record)) {
    message.warning('仅「新建」且含已入库退货的退货单可生成出库单')
    return
  }
  outboundReturn.value = record
  outboundModalOpen.value = true
}

function handleGenerateOutbound() {
  const records = selectedReturns()
  if (records.length !== 1) {
    message.warning('请勾选一条含已入库退货的「新建」退货单后再生成出库单')
    return
  }
  openGenerateOutbound(records[0])
}

function onOutboundConfirmed() {
  selectedRowKeys.value = []
}

function onPrintMenuClick({ key }) {
  if (key === '打印退货明细') {
    openBatchPrint()
  }
}

function openBatchPrint() {
  printReturns.value = selectedReturns()
  if (!printReturns.value.length) {
    message.warning('请先勾选要打印的退货单')
    return
  }
  printModalOpen.value = true
}
</script>

<style lang="less" scoped>
.purchase-return-page {
  margin: -12px;
  padding: 12px;
  background: var(--page-bg, #f0f2f5);
  min-height: calc(100vh - 112px);
}

.filter-card,
.table-card {
  background: #fff;
  border-radius: 6px;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.05);
}

.filter-card {
  padding: 10px 12px 6px;
  margin-bottom: 8px;
}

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
  margin-bottom: 8px;
  flex-wrap: wrap;
  gap: 8px;
}

.summary-bar {
  margin-bottom: 8px;
  padding: 6px 12px;

  :deep(.ant-alert-message) {
    font-size: 13px;
  }
}

.table-card {
  padding: 8px 12px 12px;

  :deep(.ant-table-thead > tr > th) {
    background: #fafafa;
    font-weight: 500;
    padding: 8px;
    font-size: 13px;
  }

  :deep(.ant-table-tbody > tr > td) {
    padding: 6px 8px;
    font-size: 13px;
  }
}

.link-code {
  color: #307068;
  cursor: pointer;
}

.table-pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 12px;
}
</style>
