<template>
  <div class="purchase-detail-page list-page">
    <div class="filter-card">
      <a-form :model="filters" layout="inline" class="filter-form horizontal-form">
        <ListFilterBar
          storage-key="purchase-detail-filter-v1"
          :field-defs="filterFieldDefs"
          :filters="filters"
          search-text="搜索"
          reset-text="清空"
          @search="handleSearch"
          @reset="handleReset"
        >
          <template #orderNo>
            <a-form-item label="采购单号">
              <a-input
                v-model:value="filters.orderNo"
                allow-clear
                placeholder="请输入"
                size="small"
              />
            </a-form-item>
          </template>
          <template #supplier>
            <a-form-item label="供应商">
              <a-select
                v-model:value="filters.supplier"
                allow-clear
                show-search
                option-filter-prop="label"
                placeholder="请选择"
                size="small"
                :options="supplierOpts"
              />
            </a-form-item>
          </template>
          <template #productName>
            <a-form-item label="产品名称">
              <a-input
                v-model:value="filters.productName"
                allow-clear
                placeholder="请输入"
                size="small"
              />
            </a-form-item>
          </template>
          <template #productCode>
            <a-form-item label="产品编码">
              <a-input
                v-model:value="filters.productCode"
                allow-clear
                placeholder="请输入"
                size="small"
              />
            </a-form-item>
          </template>
          <template #specModel>
            <a-form-item label="规格型号">
              <a-input
                v-model:value="filters.specModel"
                allow-clear
                placeholder="请输入"
                size="small"
              />
            </a-form-item>
          </template>
          <template #receivingWarehouse>
            <a-form-item label="收货仓库">
              <a-select
                v-model:value="filters.receivingWarehouse"
                allow-clear
                placeholder="请选择"
                size="small"
                :options="warehouseOpts"
              />
            </a-form-item>
          </template>
          <template #deliveryDateRange>
            <a-form-item label="交货日期">
              <a-range-picker
                v-model:value="filters.deliveryDateRange"
                size="small"
                style="width: 100%"
              />
            </a-form-item>
          </template>
          <template #purchaser>
            <a-form-item label="采购员">
              <a-select
                v-model:value="filters.purchaser"
                allow-clear
                placeholder="请选择"
                size="small"
                :options="purchaserOpts"
              />
            </a-form-item>
          </template>
          <template #createdAtRange>
            <a-form-item label="创建时间">
              <a-range-picker
                v-model:value="filters.createdAtRange"
                show-time
                format="YYYY-MM-DD HH:mm"
                size="small"
                style="width: 100%"
              />
            </a-form-item>
          </template>
          <template #documentDateRange>
            <a-form-item label="采购日期">
              <a-range-picker
                v-model:value="filters.documentDateRange"
                size="small"
                style="width: 100%"
              />
            </a-form-item>
          </template>
        </ListFilterBar>
      </a-form>
    </div>

    <div class="toolbar-row">
      <a-dropdown>
        <a-button size="small" @click.prevent>
          批量操作
          <DownOutlined />
        </a-button>
        <template #overlay>
          <a-menu @click="onBatchMenu">
            <a-menu-item key="export">导出</a-menu-item>
          </a-menu>
        </template>
      </a-dropdown>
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
        </span>
      </template>
    </a-alert>

    <div class="table-card">
      <a-table
        :columns="mergedDisplayColumns"
        :data-source="pagedList"
        row-key="id"
        size="small"
        bordered
        :scroll="{ x: tableScrollX }"
        :pagination="false"
        :row-selection="rowSelection"
      >
        <template #bodyCell="{ column, record, index }">
          <template v-if="column.key === 'index'">
            {{ rowIndex(index) }}
          </template>
          <template v-else-if="column.key === 'orderNo'">
            <a class="link-code" @click="openPurchaseOrderDetail(record)">{{ record.orderNo }}</a>
          </template>
          <template v-else-if="column.key === 'inboundStatus'">
            <a-tag :color="inboundStatusColor(record.inboundStatus)">
              {{ record.inboundStatus || '—' }}
            </a-tag>
          </template>
          <template v-else-if="column.key === 'qcStatus'">
            <a-tag :color="qcStatusColor(record.qcStatus)">{{ record.qcStatus || '—' }}</a-tag>
          </template>
          <template v-else-if="column.key === 'qcResult'">
            <a-tag v-if="record.qcResult" :color="qcResultColor(record.qcResult)">
              {{ record.qcResult }}
            </a-tag>
            <span v-else>—</span>
          </template>
          <template v-else-if="column.key === 'unitPriceExTax'">
            {{ formatPurchaseDetailMoney(record.unitPriceExTax) }}
          </template>
          <template v-else-if="column.key === 'taxRate'">
            {{
              record.taxRate != null && record.taxRate !== ''
                ? `${formatPurchaseDetailQty(record.taxRate)}%`
                : '—'
            }}
          </template>
          <template v-else-if="column.key === 'unitPriceInTax'">
            {{ formatPurchaseDetailMoney(record.unitPriceInTax) }}
          </template>
          <template v-else-if="column.key === 'totalPriceInTax'">
            {{ formatPurchaseDetailMoney(record.totalPriceInTax) }}
          </template>
          <template v-else-if="column.key === 'totalPriceExTax'">
            {{ formatPurchaseDetailMoney(record.totalPriceExTax) }}
          </template>
          <template v-else-if="column.key === 'deliveryDate'">
            {{ formatPurchaseDetailDate(record.deliveryDate) }}
          </template>
          <template v-else-if="column.key === 'inboundDate'">
            {{ record.inboundDate || '—' }}
          </template>
          <template v-else-if="column.key === 'qcFinishedAt'">
            {{ formatDateTimeMinute(record.qcFinishedAt) }}
          </template>
          <template v-else-if="column.key === 'createdAt'">
            {{ formatDateTimeMinute(record.createdAt) }}
          </template>
          <template v-else>{{ record[column.dataIndex] || '—' }}</template>
        </template>
      </a-table>

      <div class="table-pagination">
        <a-pagination
          v-model:current="pagination.current"
          v-model:page-size="pagination.pageSize"
          :total="filteredList.length"
          size="small"
          show-size-changer
          :page-size-options="['10', '20', '50', '100']"
          :show-total="(t) => `共 ${t} 条`"
          show-quick-jumper
        />
      </div>
    </div>

    <TableColumnSettingDrawer
      v-model:open="columnDrawerOpen"
      v-model:settings="columnSettings"
      :default-settings="defaultColumnSettings"
    />

    <ExportExcelModal
      v-model:open="exportModalOpen"
      v-model:settings="exportFieldSettings"
      :default-settings="defaultExportFieldSettings"
      :filtered-count="filteredList.length"
      :selected-count="selectedRowKeys.length"
      @export="doExport"
    />
  </div>
</template>

<script>
export default { name: 'PurchaseDetailView' }
</script>

<script setup>
import { computed, reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import { ReloadOutlined, DownOutlined } from '@ant-design/icons-vue'
import ListFilterBar from '@/components/ListFilterBar.vue'
import { purchaseOrderState } from '@/store/purchaseOrderStore'
import { inboundOrderState } from '@/store/inboundOrderStore'
import { purchaserOptions, supplierOptions } from '@/mock/purchaseOrderOptions'
import { warehouseState } from '@/store/warehouseStore'
import { INBOUND_LOCATION_TYPE, locationOptionsForType } from '@/utils/inboundBatchDisplay'
import { QC_TASK_RESULT } from '@/constants/qcTaskResult'
import TableColumnSettingDrawer from '@/components/TableColumnSettingDrawer.vue'
import TableColumnSettingButton from '@/components/TableColumnSettingButton.vue'
import ExportExcelModal from '@/components/ExportExcelModal.vue'
import { useTableColumnSettings } from '@/composables/useTableColumnSettings'
import { useListExport } from '@/composables/useListExport'
import { purchaseDetailExportFields } from '@/utils/exportFields/purchaseDetailExport'
import {
  buildPurchaseDetailLines,
  buildPurchaseDetailLineRowSpans,
  comparePurchaseDetailLinesDefault,
  filterPurchaseDetailLines,
  formatPurchaseDetailDate,
  formatPurchaseDetailMoney,
  formatPurchaseDetailQty,
  PURCHASE_LINE_ORDER_MERGE_KEYS,
} from '@/utils/purchaseDetailLines'
import { formatDateTimeMinute } from '@/utils/dateTimeDisplay'
import { useTabs } from '@/composables/useTabs'

const router = useRouter()
const { openTab } = useTabs()

const filters = reactive({
  orderNo: '',
  supplier: undefined,
  productName: '',
  productCode: '',
  specModel: '',
  receivingWarehouse: undefined,
  deliveryDateRange: null,
  purchaser: undefined,
  createdAtRange: null,
  documentDateRange: null,
})
const filterFieldDefs = [
  { key: 'orderNo', label: '采购单号', clearTo: '' },
  { key: 'supplier', label: '供应商', clearTo: undefined },
  { key: 'productName', label: '产品名称', clearTo: '' },
  { key: 'productCode', label: '产品编码', clearTo: '' },
  { key: 'specModel', label: '规格型号', clearTo: '' },
  { key: 'receivingWarehouse', label: '收货仓库', clearTo: undefined },
  { key: 'deliveryDateRange', label: '交货日期', clearTo: null },
  { key: 'purchaser', label: '采购员', clearTo: undefined },
  { key: 'createdAtRange', label: '创建时间', clearTo: null },
  { key: 'documentDateRange', label: '采购日期', clearTo: null },
]

const appliedFilters = ref({ ...filters })
const selectedRowKeys = ref([])
const pagination = reactive({ current: 1, pageSize: 10 })

const warehouseOpts = computed(() => {
  void warehouseState.warehouses
  const seen = new Set()
  return [
    ...locationOptionsForType(INBOUND_LOCATION_TYPE.WAREHOUSE),
    ...locationOptionsForType(INBOUND_LOCATION_TYPE.TANK),
  ].filter((opt) => {
    if (!opt?.value || seen.has(opt.value)) return false
    seen.add(opt.value)
    return true
  })
})
const purchaserOpts = purchaserOptions.map((v) => ({ label: v, value: v }))
const supplierOpts = supplierOptions

const allLines = computed(() =>
  buildPurchaseDetailLines(purchaseOrderState.orders, inboundOrderState.orders),
)

const filteredList = computed(() =>
  [...filterPurchaseDetailLines(allLines.value, appliedFilters.value)].sort(
    comparePurchaseDetailLinesDefault,
  ),
)

const {
  exportModalOpen,
  openExportModal,
  exportFieldSettings,
  defaultExportFieldSettings,
  doExport,
} = useListExport({
  storageKey: 'purchase-detail-list-v2',
  fieldDefinitions: purchaseDetailExportFields,
  getFilteredRows: () => filteredList.value,
  getSelectedRows: () =>
    filteredList.value.filter((item) => selectedRowKeys.value.includes(item.id)),
  fileNamePrefix: '采购明细',
})

const pagedList = computed(() => {
  const start = (pagination.current - 1) * pagination.pageSize
  return filteredList.value.slice(start, start + pagination.pageSize)
})

const rowSelection = computed(() => ({
  fixed: true,
  columnWidth: 40,
  selectedRowKeys: selectedRowKeys.value,
  onChange: (keys) => {
    selectedRowKeys.value = keys
  },
}))

const baseColumns = [
  { title: '序号', key: 'index', width: 56, align: 'center', fixed: 'left' },
  { title: '采购单号', key: 'orderNo', dataIndex: 'orderNo', width: 150, fixed: 'left' },
  { title: '供应商', key: 'supplier', dataIndex: 'supplier', width: 140, ellipsis: true },
  { title: '入库状态', key: 'inboundStatus', width: 100 },
  {
    title: '入库进度',
    key: 'inboundProgress',
    dataIndex: 'inboundProgress',
    width: 180,
    ellipsis: true,
  },
  { title: '质检状态', key: 'qcStatus', width: 100 },
  { title: '质检结果', key: 'qcResult', width: 100 },
  { title: '产品名称', key: 'productName', dataIndex: 'productName', width: 160, ellipsis: true },
  { title: '产品编码', key: 'productCode', dataIndex: 'productCode', width: 120, ellipsis: true },
  { title: '规格', key: 'specModel', dataIndex: 'specModel', width: 120, ellipsis: true },
  {
    title: '采购数量',
    key: 'purchaseQtyText',
    dataIndex: 'purchaseQtyText',
    width: 120,
    align: 'right',
  },
  {
    title: '退货数量',
    key: 'returnQtyText',
    dataIndex: 'returnQtyText',
    width: 120,
    align: 'right',
  },
  {
    title: '结算数量',
    key: 'settleQtyText',
    dataIndex: 'settleQtyText',
    width: 140,
    align: 'right',
  },
  {
    title: '入账数量',
    key: 'accountedQtyText',
    dataIndex: 'accountedQtyText',
    width: 120,
    align: 'right',
  },
  { title: '采购单价（不含税）', key: 'unitPriceExTax', width: 140, align: 'right' },
  { title: '税率', key: 'taxRate', width: 72, align: 'right' },
  { title: '采购单价（含税）', key: 'unitPriceInTax', width: 130, align: 'right' },
  { title: '总价（不含税）', key: 'totalPriceExTax', width: 120, align: 'right' },
  { title: '总价（含税）', key: 'totalPriceInTax', width: 110, align: 'right' },
  {
    title: '收货仓库',
    key: 'receivingWarehouse',
    dataIndex: 'receivingWarehouse',
    width: 110,
    ellipsis: true,
  },
  {
    title: '入库质检要求',
    key: 'inboundQcRequirement',
    dataIndex: 'inboundQcRequirement',
    width: 120,
  },
  { title: '交货日期', key: 'deliveryDate', width: 110 },
  { title: '入库日期', key: 'inboundDate', width: 120 },
  { title: '质检完成时间', key: 'qcFinishedAt', width: 150 },
  { title: '来源', key: 'source', dataIndex: 'source', width: 100 },
  { title: '来源单号', key: 'sourceDocNo', dataIndex: 'sourceDocNo', width: 160, ellipsis: true },
  { title: '采购员', key: 'purchaser', dataIndex: 'purchaser', width: 90 },
  { title: '创建人', key: 'creator', dataIndex: 'creator', width: 90 },
  { title: '创建时间', key: 'createdAt', width: 150 },
  { title: '审核人', key: 'approverName', dataIndex: 'approverName', width: 90 },
  { title: '审核时间', key: 'approvedAt', dataIndex: 'approvedAt', width: 150 },
]

const { columnSettings, columnDrawerOpen, displayColumns, tableScrollX, defaultColumnSettings } =
  useTableColumnSettings('purchase-detail-list-v7', baseColumns, { minScrollX: 4200 })

const pageOrderRowSpans = computed(() => buildPurchaseDetailLineRowSpans(pagedList.value))
const orderMergeKeySet = new Set(PURCHASE_LINE_ORDER_MERGE_KEYS)
const mergedDisplayColumns = computed(() =>
  displayColumns.value.map((col) => {
    if (!orderMergeKeySet.has(col.key)) return col
    return {
      ...col,
      customCell: (_record, index) => ({
        rowSpan: pageOrderRowSpans.value[index] ?? 1,
        style: { verticalAlign: 'middle' },
      }),
    }
  }),
)
function inboundStatusColor(status) {
  const map = {
    待入库: 'default',
    部分入库: 'processing',
    已入库: 'success',
  }
  return map[status] || 'default'
}

function qcStatusColor(status) {
  const map = {
    未质检: 'default',
    待质检: 'warning',
    质检中: 'processing',
    检验中: 'processing',
    质检通过: 'success',
    已完成: 'success',
    部分通过: 'warning',
    质检不通过: 'error',
    已终止: 'default',
  }
  return map[status] || 'default'
}

function qcResultColor(result) {
  if (result === QC_TASK_RESULT.PASS || result === '合格') return 'success'
  if (result === QC_TASK_RESULT.PARTIAL || result === '部分合格') return 'processing'
  if (result === QC_TASK_RESULT.FAIL || result === '不合格') return 'error'
  return 'default'
}

function rowIndex(index) {
  return (pagination.current - 1) * pagination.pageSize + index + 1
}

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
  selectedRowKeys.value = []
}

function onBatchMenu({ key }) {
  if (key === 'export') openExportModal()
}

function openPurchaseOrderDetail(record) {
  if (!record?.orderId) return
  const path = `/procurement/purchase-orders/${record.orderId}`
  openTab({ path, title: '采购订单详情' })
  router.push(path)
}
</script>

<style scoped>
.link-code:hover {
  text-decoration: underline;
}
</style>
