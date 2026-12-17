<template>
  <div class="purchase-receipt-page">
    <div class="filter-card">
      <a-form :model="filters" layout="inline" class="filter-form horizontal-form">
        <ListFilterBar
          storage-key="purchase-receipt-filter-v1"
          :field-defs="filterFieldDefs"
          :filters="filters"
          search-text="搜索"
          reset-text="清空"
          @search="handleSearch"
          @reset="handleReset"
        >
          <template #receiptNo>
            <a-form-item label="收货单号">
              <a-input
                v-model:value="filters.receiptNo"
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
          <template #qcStatus>
            <a-form-item label="质检状态">
              <a-select
                v-model:value="filters.qcStatus"
                allow-clear
                size="small"
                placeholder="请选择"
                :options="qcStatusOpts"
              />
            </a-form-item>
          </template>
          <template #inboundStatus>
            <a-form-item label="入库状态">
              <a-select
                v-model:value="filters.inboundStatus"
                allow-clear
                size="small"
                placeholder="请选择"
                :options="inboundStatusOpts"
              />
            </a-form-item>
          </template>
          <template #receiptStatus>
            <a-form-item label="单据状态">
              <a-select
                v-model:value="filters.receiptStatus"
                allow-clear
                size="small"
                placeholder="请选择"
                :options="docStatusOpts"
              />
            </a-form-item>
          </template>
        </ListFilterBar>
      </a-form>
    </div>

    <div class="toolbar-row">
      <a-space wrap :size="8">
        <a-button size="small" @click="openGenerateQcModal">生成质检单</a-button>
        <a-button size="small" @click="openInboundModal">生成入库单</a-button>
        <a-button size="small" type="primary" @click="handleComplete">完成</a-button>
        <a-button size="small" @click="handleTerminate">终结</a-button>
        <a-button size="small" danger @click="handleBatchVoid">作废</a-button>
        <a-button size="small" @click="openBatchPrint">批量打印</a-button>
      </a-space>
      <a-space :size="8" class="toolbar-icons">
        <a-space :size="0" class="view-switch">
          <a-button
            size="small"
            :type="listViewMode === 'order' ? 'primary' : 'default'"
            @click="listViewMode = 'order'"
          >
            单据视图
          </a-button>
          <a-button
            size="small"
            :type="listViewMode === 'line' ? 'primary' : 'default'"
            @click="listViewMode = 'line'"
          >
            明细视图
          </a-button>
        </a-space>
        <a-popover
          v-model:open="defaultViewPopoverOpen"
          trigger="click"
          placement="bottomRight"
          overlay-class-name="purchase-default-view-popover"
        >
          <template #title>默认视图设置</template>
          <template #content>
            <div class="default-view-setting">
              <div class="default-view-hint">下次进入本页时默认展示：</div>
              <a-radio-group
                :value="defaultListViewMode"
                size="small"
                @change="onDefaultListViewChange"
              >
                <a-radio value="order">单据视图</a-radio>
                <a-radio value="line">明细视图</a-radio>
              </a-radio-group>
            </div>
          </template>
          <a-tooltip :title="defaultViewPopoverOpen ? '' : '设置默认视图'">
            <a-button
              type="text"
              size="small"
              class="default-view-pin-btn"
              :class="{ 'is-pinned': defaultListViewMode === listViewMode }"
            >
              <PushpinOutlined />
            </a-button>
          </a-tooltip>
        </a-popover>
        <a-tooltip title="刷新">
          <a-button type="text" size="small" @click="handleSearch">
            <ReloadOutlined />
          </a-button>
        </a-tooltip>
        <TableColumnSettingButton @click="openActiveColumnDrawer" />
      </a-space>
    </div>

    <a-alert type="info" show-icon class="summary-bar" :banner="false">
      <template #message>
        <span>
          当前表格已选择 <strong>{{ selectedRowKeys.length }}</strong> 项
          <a-button type="link" size="small" @click="selectedRowKeys = []">清空</a-button>
          <template v-if="listViewMode === 'order'"
            >共计 {{ filteredList.length }} 条数据。</template
          >
          <template v-else>共计 {{ filteredLineRows.length }} 条明细。</template>
        </span>
      </template>
    </a-alert>

    <div v-if="listViewMode === 'order'" class="table-card">
      <a-table
        :columns="displayColumns"
        :data-source="pagedList"
        row-key="id"
        size="small"
        bordered
        :pagination="false"
        :scroll="{ x: tableScrollX }"
        :row-selection="rowSelection"
      >
        <template #bodyCell="{ column, record, index }">
          <template v-if="column.key === 'index'">{{ rowIndex(index) }}</template>
          <template v-else-if="column.key === 'receiptNo'">
            <a class="link-code" @click.prevent="openDetail(record)">
              {{ record.receiptNo }}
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
          <template v-else-if="column.key === 'qcStatus'">
            <a-tag :color="qcStatusColor(record.qcStatus)">{{ record.qcStatus || '—' }}</a-tag>
          </template>
          <template v-else-if="column.key === 'inboundStatus'">
            <a-tag :color="inboundStatusColor(record.inboundStatus)">
              {{ record.inboundStatus || '—' }}
            </a-tag>
          </template>
          <template v-else-if="column.key === 'receiptQty'">
            {{ formatQty(receiptQtyTotal(record)) }}
          </template>
          <template v-else-if="column.key === 'warehouse'">
            {{ receiptWarehouseText(record) }}
          </template>
          <template v-else-if="column.key === 'inboundAt'">
            {{ formatDateTimeMinute(receiptInboundTime(record)) || '—' }}
          </template>
          <template v-else-if="column.key === 'qcFinishedAt'">
            {{ formatDateTimeMinute(receiptQcFinishTime(record)) || '—' }}
          </template>
          <template v-else-if="column.key === 'createdAt'">
            {{ formatDateTimeMinute(record.createdAt) }}
          </template>
          <template v-else-if="column.key === 'updatedAt'">
            {{ formatDateTimeMinute(record.updatedAt) }}
          </template>
          <template v-else-if="column.key === 'action'">
            <a-space :size="0">
              <a-button
                v-if="canShowReceiptInboundAction(record)"
                type="link"
                size="small"
                @click="openInboundForRow(record)"
              >
                入库
              </a-button>
              <a-button
                v-if="canEditPurchaseReceipt(record)"
                type="link"
                size="small"
                @click="handleEdit(record)"
              >
                编辑
              </a-button>
              <a-button
                v-if="canVoidPurchaseReceipt(record)"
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

    <div v-else class="table-card">
      <a-table
        :columns="lineDisplayColumns"
        :data-source="pagedLineRows"
        row-key="id"
        size="small"
        bordered
        :pagination="false"
        :scroll="{ x: lineTableScrollX }"
        :row-selection="rowSelection"
      >
        <template #bodyCell="{ column, record, index }">
          <template v-if="column.key === 'index'">{{ lineRowIndex(index) }}</template>
          <template v-else-if="column.key === 'receiptNo'">
            <a class="link-code" @click.prevent="openDetail(record)">{{ record.receiptNo }}</a>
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
          <template v-else-if="column.key === 'qcStatus'">
            <a-tag :color="qcStatusColor(record.qcStatus)">{{ record.qcStatus || '—' }}</a-tag>
          </template>
          <template v-else-if="column.key === 'inboundStatus'">
            <a-tag :color="inboundStatusColor(record.inboundStatus)">
              {{ record.inboundStatus || '—' }}
            </a-tag>
          </template>
          <template v-else-if="column.key === 'receiptQty'">
            {{ formatQty(record.receiptQty) }}
          </template>
          <template v-else-if="column.key === 'inboundAt'">
            {{ formatDateTimeMinute(record.inboundAt) || '—' }}
          </template>
          <template v-else-if="column.key === 'qcFinishedAt'">
            {{ formatDateTimeMinute(record.qcFinishedAt) || '—' }}
          </template>
          <template v-else-if="column.key === 'createdAt'">
            {{ formatDateTimeMinute(record.createdAt) }}
          </template>
          <template v-else-if="column.key === 'updatedAt'">
            {{ formatDateTimeMinute(record.updatedAt) }}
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

    <PurchaseReceiptPrintModal v-model:open="printModalOpen" :receipts="printReceipts" />

    <GenerateIncomingQcModal v-model:open="qcModalOpen" :receipt="qcReceipt" @saved="onQcSaved" />

    <GenerateInboundOrderModal
      v-model:open="inboundModalOpen"
      :purchase-order="inboundOrder"
      :purchase-receipt="inboundReceipt"
      :qc-qty-hints="inboundQcQtyHints"
      :qc-enforce-qty-cap="inboundQcEnforceCap"
      @saved="onInboundSaved"
    />

    <TableColumnSettingDrawer
      v-if="listViewMode === 'order'"
      v-model:open="columnDrawerOpen"
      v-model:settings="columnSettings"
      :default-settings="defaultColumnSettings"
    />
    <TableColumnSettingDrawer
      v-else
      v-model:open="lineColumnDrawerOpen"
      v-model:settings="lineColumnSettings"
      :default-settings="defaultLineColumnSettings"
    />
  </div>
</template>

<script>
export default { name: 'PurchaseReceiptView' }
</script>

<script setup>
import { computed, onMounted, reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import { Modal, message } from 'ant-design-vue'
import { ReloadOutlined, PushpinOutlined } from '@ant-design/icons-vue'
import ListFilterBar from '@/components/ListFilterBar.vue'
import {
  filterPurchaseReceipts,
  receiptQcStatusOptions,
  receiptInboundStatusOptions,
  receiptDocStatusOptions,
} from '@/mock/purchaseReceipts'
import {
  ensureProcessDemoPurchaseReceipts,
  purchaseReceiptState,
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
  canGenerateInbound,
  explainCannotGenerateReceiptOrInbound,
  getPurchaseOrderById,
} from '@/store/purchaseOrderStore'
import { supplierOptions } from '@/mock/purchaseOrderOptions'
import PurchaseReceiptPrintModal from './components/PurchaseReceiptPrintModal.vue'
import GenerateIncomingQcModal from './components/GenerateIncomingQcModal.vue'
import GenerateInboundOrderModal from './components/GenerateInboundOrderModal.vue'
import TableColumnSettingDrawer from '@/components/TableColumnSettingDrawer.vue'
import TableColumnSettingButton from '@/components/TableColumnSettingButton.vue'
import { useTableColumnSettings } from '@/composables/useTableColumnSettings'
import { useDocLineListView } from '@/composables/useDocLineListView'
import { useTabs } from '@/composables/useTabs'
import { formatDateTimeMinute } from '@/utils/dateTimeDisplay'
import { formatQty } from '@/utils/numberFormat'
import { inboundOrderState, getInboundOrdersByReceipt } from '@/store/inboundOrderStore'
import { qcTaskState } from '@/store/qcTaskStore'
import { listQcProductResultLinesForReceipt } from '@/utils/purchaseOrderQc'
import { evaluateReceiptInboundByQc, canStartReceiptQc } from '@/utils/qcInboundFromReceipt'
import { attachQcTaskInboundOrder } from '@/store/qcTaskStore'

const router = useRouter()
const { openTab } = useTabs()

const filters = reactive({
  receiptNo: '',
  purchaseOrderNo: '',
  supplier: undefined,
  qcStatus: undefined,
  inboundStatus: undefined,
  receiptStatus: undefined,
})

const filterFieldDefs = [
  { key: 'receiptNo', label: '收货单号', clearTo: '' },
  { key: 'purchaseOrderNo', label: '采购单号', clearTo: '' },
  { key: 'supplier', label: '供应商', clearTo: undefined },
  { key: 'qcStatus', label: '质检状态', clearTo: undefined },
  { key: 'inboundStatus', label: '入库状态', clearTo: undefined },
  { key: 'receiptStatus', label: '单据状态', clearTo: undefined },
]

const appliedFilters = ref({ ...filters })
const selectedRowKeys = ref([])
const {
  listViewMode,
  defaultListViewMode,
  defaultViewPopoverOpen,
  onDefaultListViewChange,
  bindResetOnModeChange,
} = useDocLineListView('i_doms_purchase_receipt_list_view_default', 'order')
const printModalOpen = ref(false)
const printReceipts = ref([])
const inboundModalOpen = ref(false)
const inboundOrder = ref(null)
const inboundReceipt = ref(null)
const inboundQcQtyHints = ref(null)
const inboundQcEnforceCap = ref(false)
const inboundFromQcId = ref('')
const qcModalOpen = ref(false)
const qcReceipt = ref(null)
const pagination = reactive({ current: 1, pageSize: 10 })

bindResetOnModeChange(() => {
  selectedRowKeys.value = []
  pagination.current = 1
})

const supplierOpts = supplierOptions
const qcStatusOpts = receiptQcStatusOptions
  .filter((status) => status !== '未质检')
  .map((status) => ({ label: status, value: status }))
const inboundStatusOpts = receiptInboundStatusOptions.map((v) => ({ label: v, value: v }))
const docStatusOpts = receiptDocStatusOptions.map((v) => ({ label: v, value: v }))

const baseColumns = [
  { title: '序号', key: 'index', width: 56, align: 'center', fixed: 'left' },
  { title: '收货单号', key: 'receiptNo', dataIndex: 'receiptNo', width: 150, fixed: 'left' },
  { title: '采购单号', key: 'purchaseOrderNo', dataIndex: 'purchaseOrderNo', width: 140 },
  { title: '供应商', dataIndex: 'supplier', width: 160, ellipsis: true },
  { title: '质检状态', key: 'qcStatus', width: 100 },
  { title: '入库状态', key: 'inboundStatus', width: 100 },
  { title: '收货数量', key: 'receiptQty', width: 100, align: 'right' },
  { title: '入库仓库', key: 'warehouse', width: 140, ellipsis: true },
  { title: '入库时间', key: 'inboundAt', width: 150 },
  { title: '质检完成时间', key: 'qcFinishedAt', width: 150 },
  { title: '创建人', dataIndex: 'creator', width: 90 },
  { title: '创建时间', key: 'createdAt', dataIndex: 'createdAt', width: 150 },
  { title: '更新人', dataIndex: 'updater', width: 90 },
  { title: '更新时间', key: 'updatedAt', dataIndex: 'updatedAt', width: 150 },
  { title: '操作', key: 'action', width: 200, fixed: 'right' },
]

const { columnSettings, columnDrawerOpen, displayColumns, tableScrollX, defaultColumnSettings } =
  useTableColumnSettings('purchase-receipt-list-v6', baseColumns)

const lineBaseColumns = [
  { title: '序号', key: 'index', width: 56, align: 'center', fixed: 'left' },
  { title: '收货单号', key: 'receiptNo', dataIndex: 'receiptNo', width: 150, fixed: 'left' },
  { title: '采购单号', key: 'purchaseOrderNo', dataIndex: 'purchaseOrderNo', width: 140 },
  { title: '供应商', dataIndex: 'supplier', width: 140, ellipsis: true },
  { title: '质检状态', key: 'qcStatus', width: 100 },
  { title: '入库状态', key: 'inboundStatus', width: 100 },
  { title: '产品名称', dataIndex: 'productName', width: 160, ellipsis: true },
  { title: '产品编号', dataIndex: 'productCode', width: 120, ellipsis: true },
  { title: '规格', dataIndex: 'specModel', width: 120, ellipsis: true },
  { title: '收货数量', key: 'receiptQty', width: 100, align: 'right' },
  { title: '入库仓库', dataIndex: 'warehouse', width: 120, ellipsis: true },
  { title: '入库时间', key: 'inboundAt', width: 150 },
  { title: '质检完成时间', key: 'qcFinishedAt', width: 150 },
  { title: '创建人', dataIndex: 'creator', width: 90 },
  { title: '创建时间', key: 'createdAt', width: 150 },
  { title: '更新人', dataIndex: 'updater', width: 90 },
  { title: '更新时间', key: 'updatedAt', width: 150 },
]

const {
  columnSettings: lineColumnSettings,
  columnDrawerOpen: lineColumnDrawerOpen,
  displayColumns: lineDisplayColumns,
  tableScrollX: lineTableScrollX,
  defaultColumnSettings: defaultLineColumnSettings,
} = useTableColumnSettings('purchase-receipt-list-line-v1', lineBaseColumns)

function openActiveColumnDrawer() {
  if (listViewMode.value === 'line') lineColumnDrawerOpen.value = true
  else columnDrawerOpen.value = true
}

const filteredList = computed(() =>
  filterPurchaseReceipts(purchaseReceiptState.receipts, appliedFilters.value),
)

const pagedList = computed(() => {
  const start = (pagination.current - 1) * pagination.pageSize
  return filteredList.value.slice(start, start + pagination.pageSize)
})

function joinBrief(values) {
  const list = [...new Set((values || []).map((v) => String(v || '').trim()).filter(Boolean))]
  if (!list.length) return ''
  if (list.length <= 2) return list.join('、')
  return `${list.slice(0, 2).join('、')}等`
}

function latestTime(values) {
  const times = (values || [])
    .map((v) => String(v || '').trim())
    .filter(Boolean)
    .sort()
  return times.length ? times[times.length - 1] : ''
}

function lineCode(line) {
  return String(line?.itemCode || line?.productCode || '').trim()
}

function inboundOrdersOf(receipt) {
  void inboundOrderState.orders
  return getInboundOrdersByReceipt(receipt)
}

function qcRowsOf(receipt) {
  void qcTaskState.tasks
  return listQcProductResultLinesForReceipt(receipt)
}

function receiptQtyTotal(receipt) {
  return (receipt?.lineItems || []).reduce((sum, line) => sum + (Number(line.receiptQty) || 0), 0)
}

function inboundTimeOf(order) {
  return order?.createdAt || order?.operatedAt || (order?.inboundDate ? `${order.inboundDate}` : '')
}

function warehouseNamesForLine(receipt, line) {
  const code = lineCode(line)
  const names = []
  inboundOrdersOf(receipt).forEach((order) => {
    const items = order.lineItems || []
    if (!items.length) {
      names.push(order.warehouse)
      return
    }
    items.forEach((item) => {
      if (code && lineCode(item) !== code) return
      names.push(item.warehouse || order.warehouse)
    })
  })
  if (names.some((name) => String(name || '').trim())) return names
  const planned = String(line?.receivingWarehouse || '').trim()
  return planned ? [planned] : []
}

function inboundTimeForLine(receipt, line) {
  const code = lineCode(line)
  const orders = inboundOrdersOf(receipt).filter((order) => {
    const items = order.lineItems || []
    if (!code || !items.length) return true
    return items.some((item) => lineCode(item) === code)
  })
  return latestTime(orders.map(inboundTimeOf))
}

function qcFinishForLine(receipt, line) {
  const code = lineCode(line)
  const rows = qcRowsOf(receipt).filter((row) => {
    if (!row?.inspectedAt) return false
    if (!code) return true
    return lineCode(row) === code
  })
  return latestTime(rows.map((row) => row.inspectedAt)) || String(receipt?.inspectedAt || '').trim()
}

function receiptWarehouseText(receipt) {
  const names = (receipt?.lineItems || []).flatMap((line) => warehouseNamesForLine(receipt, line))
  return joinBrief(names) || '—'
}

function receiptInboundTime(receipt) {
  return latestTime(inboundOrdersOf(receipt).map(inboundTimeOf))
}

function receiptQcFinishTime(receipt) {
  const fromLines = (receipt?.lineItems || []).map((line) => qcFinishForLine(receipt, line))
  return latestTime(fromLines) || String(receipt?.inspectedAt || '').trim()
}

const filteredLineRows = computed(() => {
  void inboundOrderState.orders
  void qcTaskState.tasks
  const rows = []
  filteredList.value.forEach((receipt) => {
    ;(receipt.lineItems || []).forEach((line, index) => {
      rows.push({
        id: line.id || `${receipt.id}-line-${index}`,
        receiptId: receipt.id,
        receiptNo: receipt.receiptNo,
        purchaseOrderNo: receipt.purchaseOrderNo,
        purchaseOrderId: receipt.purchaseOrderId,
        supplier: receipt.supplier || '—',
        qcStatus: receipt.qcStatus,
        inboundStatus: receipt.inboundStatus,
        productName: line.productName || line.itemName || '—',
        productCode: line.productCode || line.itemCode || '—',
        specModel: line.specModel || '—',
        receiptQty: line.receiptQty,
        warehouse: joinBrief(warehouseNamesForLine(receipt, line)) || '—',
        inboundAt: inboundTimeForLine(receipt, line),
        qcFinishedAt: qcFinishForLine(receipt, line),
        creator: receipt.creator || '—',
        createdAt: receipt.createdAt,
        updater: receipt.updater || '—',
        updatedAt: receipt.updatedAt,
      })
    })
  })
  return rows
})

const pagedLineRows = computed(() => {
  const start = (pagination.current - 1) * pagination.pageSize
  return filteredLineRows.value.slice(start, start + pagination.pageSize)
})

function selectedReceipts() {
  if (listViewMode.value !== 'line') {
    return selectedRowKeys.value
      .map((id) => purchaseReceiptState.receipts.find((row) => row.id === id))
      .filter(Boolean)
  }
  const seen = new Set()
  const list = []
  filteredLineRows.value.forEach((row) => {
    if (!selectedRowKeys.value.includes(row.id) || !row.receiptId || seen.has(row.receiptId)) return
    seen.add(row.receiptId)
    const receipt = purchaseReceiptState.receipts.find((item) => item.id === row.receiptId)
    if (receipt) list.push(receipt)
  })
  return list
}

const rowSelection = computed(() => ({
  fixed: true,
  selectedRowKeys: selectedRowKeys.value,
  onChange: (keys) => {
    selectedRowKeys.value = keys
  },
}))

function rowIndex(index) {
  return (pagination.current - 1) * pagination.pageSize + index + 1
}

function lineRowIndex(index) {
  return rowIndex(index)
}

function qcStatusColor(status) {
  const map = {
    未质检: 'default',
    质检中: 'processing',
    质检通过: 'success',
    部分通过: 'warning',
    质检不通过: 'error',
    已终止: 'default',
  }
  return map[status] || 'default'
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

onMounted(() => {
  ensureProcessDemoPurchaseReceipts()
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

function openDetail(record) {
  if (!record?.id) return
  const path = `/procurement/purchase-receipts/${record.id}`
  openTab(path, `采购收货 ${record.receiptNo || ''}`)
  router.push({ name: 'procurement-purchase-receipts-detail', params: { id: record.id } })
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

/** 新建/进行中：未质检可发起；质检不通过可再次发起 */
function canShowReceiptQcAction(record) {
  return canStartReceiptQc(record)
}

/** 新建/进行中且入库未完成、关联采购单仍可入库；有关联质检时须通过门控 */
function canShowReceiptInboundAction(record) {
  if (record?.receiptStatus !== '进行中' && record?.receiptStatus !== '新建') return false
  if (record.inboundStatus === '已入库') return false
  const po = getPurchaseOrderById(record.purchaseOrderId)
  if (!(po && canGenerateInbound(po))) return false
  if (hasReceiptQcSheet(record)) {
    return evaluateReceiptInboundByQc(record.id, {
      bizScope: '来料质检',
      receiptNo: record.receiptNo,
    }).ok
  }
  return true
}

function openQcForReceipt(receipt) {
  if (!receipt) {
    message.warning('未找到收货单')
    return
  }
  if (!canShowReceiptQcAction(receipt)) {
    if (
      hasReceiptQcSheet(receipt) &&
      (receipt.qcStatus === '质检中' || receipt.qcStatus === '待质检')
    ) {
      message.warning('该收货单已有进行中的质检单')
    } else if (hasReceiptQcSheet(receipt) && receipt.qcStatus !== '质检不通过') {
      message.warning('当前收货单不可再次生成质检单')
    } else {
      message.warning('当前收货单不可生成质检单')
    }
    return
  }
  if (!(receipt.lineItems || []).some((l) => (Number(l.receiptQty) || 0) > 0)) {
    message.warning('收货明细为空，无法生成质检单')
    return
  }
  qcReceipt.value = receipt
  qcModalOpen.value = true
}

function openGenerateQcModal() {
  const receipts = selectedReceipts()
  if (receipts.length !== 1) {
    message.warning('请勾选一条收货单后再生成质检单')
    return
  }
  openQcForReceipt(receipts[0])
}

function onQcSaved() {
  qcReceipt.value = null
  selectedRowKeys.value = []
}

function openInboundForRow(receipt) {
  if (!receipt) {
    message.warning('未找到所选收货单')
    return
  }
  if (
    receipt.receiptStatus === '作废' ||
    receipt.receiptStatus === '已完成' ||
    receipt.receiptStatus === '已终结'
  ) {
    message.warning('已完成、已终结或作废的收货单不可生成入库单')
    return
  }
  if (receipt.inboundStatus === '已入库') {
    message.warning('该收货单已入库完成')
    return
  }
  const po = getPurchaseOrderById(receipt.purchaseOrderId)
  if (!po || !canGenerateInbound(po)) {
    const tip = explainCannotGenerateReceiptOrInbound(po, '入库') || '关联采购单不可生成入库单'
    message.warning(tip)
    return
  }

  // 未生成质检单：可直接入库；已生成则须质检完成
  let gate = { ok: true, mode: 'no_qc', qtyHints: null, enforceQtyCap: false, task: null }
  if (hasReceiptQcSheet(receipt)) {
    gate = evaluateReceiptInboundByQc(receipt.id, {
      bizScope: '来料质检',
      receiptNo: receipt.receiptNo,
    })
    if (!gate.ok) {
      message.warning(gate.message || '已生成质检单但未完成质检，不可生成入库单')
      return
    }
  }

  inboundReceipt.value = receipt
  inboundOrder.value = po
  inboundQcQtyHints.value = gate.qtyHints || null
  inboundQcEnforceCap.value = Boolean(gate.enforceQtyCap && gate.qtyHints)
  inboundFromQcId.value = gate.task?.id || ''
  inboundModalOpen.value = true
}

function openInboundModal() {
  const receipts = selectedReceipts()
  if (receipts.length !== 1) {
    message.warning('请勾选一条收货单后再生成入库单')
    return
  }
  openInboundForRow(receipts[0])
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
  inboundReceipt.value = null
  inboundOrder.value = null
  inboundQcQtyHints.value = null
  inboundQcEnforceCap.value = false
  inboundFromQcId.value = ''
  selectedRowKeys.value = []
}

function handleEdit(record) {
  if (!canEditPurchaseReceipt(record)) {
    message.warning('仅「新建」状态的收货单可编辑')
    return
  }
  message.info(`编辑收货单「${record.receiptNo}」功能开发中`)
}

function handleVoid(record) {
  if (!canVoidPurchaseReceipt(record)) {
    message.warning('已生成质检单或入库单的收货单不可作废')
    return
  }
  Modal.confirm({
    title: '确认作废',
    content: `确定作废收货单「${record.receiptNo}」吗？`,
    okType: 'danger',
    onOk: () => {
      const result = voidPurchaseReceipt(record.id)
      result.ok ? message.success(result.message) : message.warning(result.message)
    },
  })
}

function handleBatchVoid() {
  if (!selectedRowKeys.value.length) {
    message.warning('请先选择要作废的收货单')
    return
  }
  const targets = selectedReceipts()
  const voidable = targets.filter(canVoidPurchaseReceipt)
  if (!voidable.length) {
    message.warning('所选收货单均不可作废（仅新建且未生成质检单/入库单可作废）')
    return
  }
  Modal.confirm({
    title: '确认作废',
    content: `确定作废选中的 ${voidable.length} 条收货单吗？`,
    okType: 'danger',
    onOk: () => {
      let okCount = 0
      voidable.forEach((row) => {
        const result = voidPurchaseReceipt(row.id)
        if (result.ok) okCount += 1
      })
      message.success(`已作废 ${okCount} 条收货单`)
      selectedRowKeys.value = []
    },
  })
}

function handleComplete() {
  const targets = selectedReceipts()
  if (!targets.length) {
    message.warning('请先选择收货单')
    return
  }
  const completable = targets.filter(canCompletePurchaseReceipt)
  if (!completable.length) {
    message.warning('所选收货单均不可完成（需无未完成的来料质检单、采购入库单）')
    return
  }
  Modal.confirm({
    title: '确认完成',
    content: `确定完成选中的 ${completable.length} 条收货单吗？`,
    onOk: () => {
      let okCount = 0
      completable.forEach((row) => {
        const result = completePurchaseReceipt(row.id)
        if (result.ok) okCount += 1
      })
      message.success(`已完成 ${okCount} 条收货单`)
      selectedRowKeys.value = []
    },
  })
}

function handleTerminate() {
  const targets = selectedReceipts()
  if (!targets.length) {
    message.warning('请先选择收货单')
    return
  }
  const terminable = targets.filter(canTerminatePurchaseReceipt)
  if (!terminable.length) {
    message.warning('所选收货单均不可终结（需无未完成的来料质检单、采购入库单）')
    return
  }
  Modal.confirm({
    title: '确认终结',
    content: `确定终结选中的 ${terminable.length} 条收货单吗？未入库占用将释放，采购订单可重新生成收货单。`,
    onOk: () => {
      let okCount = 0
      terminable.forEach((row) => {
        const result = terminatePurchaseReceipt(row.id)
        if (result.ok) okCount += 1
      })
      message.success(`已终结 ${okCount} 条收货单`)
      selectedRowKeys.value = []
    },
  })
}

function openPrintForRow(record) {
  const receipt =
    purchaseReceiptState.receipts.find((row) => row.id === (record?.id || record?.receiptId)) ||
    null
  if (!receipt) {
    message.warning('未找到收货单')
    return
  }
  printReceipts.value = [receipt]
  printModalOpen.value = true
}

function openBatchPrint() {
  printReceipts.value = selectedReceipts()
  if (!printReceipts.value.length) {
    message.warning('请先勾选要打印的收货单')
    return
  }
  printModalOpen.value = true
}
</script>

<style lang="less" scoped>
.purchase-receipt-page {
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

.view-switch {
  :deep(.ant-btn:first-child) {
    border-top-right-radius: 0;
    border-bottom-right-radius: 0;
  }

  :deep(.ant-btn:last-child) {
    margin-left: -1px;
    border-top-left-radius: 0;
    border-bottom-left-radius: 0;
  }
}

.default-view-pin-btn.is-pinned {
  color: #307068;
}

.default-view-setting {
  min-width: 168px;

  .default-view-hint {
    margin-bottom: 8px;
    color: #4e5969;
    font-size: 12px;
    line-height: 20px;
  }

  :deep(.ant-radio-group) {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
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
