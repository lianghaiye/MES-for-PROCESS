<template>
  <div class="inbound-page list-page">
    <div class="filter-card">
      <a-form :model="filters" layout="inline" class="filter-form horizontal-form">
        <ListFilterBar
          storage-key="inbound-mgmt-filter-v1"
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
                placeholder="请选择 状态"
                size="small"
                :options="statusOpts"
              />
            </a-form-item>
          </template>
          <template #docNo>
            <a-form-item label="入库单号">
              <a-input
                v-model:value="filters.docNo"
                allow-clear
                placeholder="请输入 入库单号"
                size="small"
                @press-enter="handleSearch"
              />
            </a-form-item>
          </template>
          <template #inboundType>
            <a-form-item label="入库类型">
              <a-select
                v-model:value="filters.inboundType"
                allow-clear
                placeholder="请选择 入库类型"
                size="small"
                :options="inboundTypeOpts"
              />
            </a-form-item>
          </template>
          <template #locationType>
            <a-form-item label="位置类型">
              <a-select
                v-model:value="filters.locationType"
                allow-clear
                placeholder="请选择"
                size="small"
                :options="locationTypeOpts"
                @change="onFilterLocationTypeChange"
              />
            </a-form-item>
          </template>
          <template #warehouse>
            <a-form-item label="入库位置">
              <a-select
                v-model:value="filters.warehouse"
                allow-clear
                show-search
                option-filter-prop="label"
                :placeholder="filters.locationType === 'tank' ? '请选择储罐' : '请选择仓库'"
                size="small"
                :options="warehouseOpts"
              />
            </a-form-item>
          </template>
          <template #inboundDateRange>
            <a-form-item label="入库时间">
              <a-range-picker
                v-model:value="filters.inboundDateRange"
                size="small"
                style="width: 100%"
                :placeholder="['开始日期', '结束日期']"
              />
            </a-form-item>
          </template>
          <template #requisitionDept>
            <a-form-item label="申请部门">
              <a-select
                v-model:value="filters.requisitionDept"
                allow-clear
                placeholder="请选择 申请部门"
                size="small"
                :options="requisitionDeptOpts"
              />
            </a-form-item>
          </template>
          <template #sourceOrderNo>
            <a-form-item label="源单编号">
              <a-input
                v-model:value="filters.sourceOrderNo"
                allow-clear
                placeholder="请输入 源单编号"
                size="small"
                @press-enter="handleSearch"
              />
            </a-form-item>
          </template>
          <template #salesOrderNo>
            <a-form-item label="销售单号">
              <a-input
                v-model:value="filters.salesOrderNo"
                allow-clear
                placeholder="请输入 销售单号"
                size="small"
                @press-enter="handleSearch"
              />
            </a-form-item>
          </template>
        </ListFilterBar>
      </a-form>
    </div>

    <!-- 卡片视图：搜索下方独立操作条 -->
    <div v-if="layoutMode === 'split'" class="split-action-card">
      <a-space wrap :size="8" class="split-action-left">
        <a-button type="primary" size="small" @click="openCreate">
          <PlusOutlined />
          新增
        </a-button>
        <a-button size="small" @click="handleConfirmInbound">
          <CheckOutlined />
          确认入库
        </a-button>
        <a-button size="small" danger @click="handleRefuseInbound">
          <CloseCircleOutlined />
          拒绝入库
        </a-button>
        <a-button size="small" @click="handleBatchDelete">
          <DeleteOutlined />
          删除
        </a-button>
        <a-button size="small" @click="openPrintSelected">
          <PrinterOutlined />
          批量打印
        </a-button>
        <a-button size="small" @click="openBatchLabelSelected">打印批次标签</a-button>
        <a-dropdown>
          <a-button size="small" @click.prevent>
            批量操作
            <DownOutlined />
          </a-button>
          <template #overlay>
            <a-menu @click="({ key }) => stubAction(`批量操作：${key}`)">
              <a-menu-item key="export">导出</a-menu-item>
              <a-menu-item key="import">导入</a-menu-item>
            </a-menu>
          </template>
        </a-dropdown>
      </a-space>
      <div class="split-action-right">
        <a-radio-group
          :value="layoutMode"
          button-style="solid"
          class="layout-mode-switch"
          @change="onLayoutModeChange"
        >
          <a-radio-button value="split">主从视图</a-radio-button>
          <a-radio-button value="table">列表视图</a-radio-button>
        </a-radio-group>
        <ListDefaultViewPin
          v-model:open="defaultViewPopoverOpen"
          :current-mode="layoutMode"
          :default-mode="defaultLayoutMode"
          @change="onDefaultLayoutChange"
        />
        <a-tooltip title="刷新">
          <a-button type="text" class="layout-toggle-btn" @click="handleSearch">
            <ReloadOutlined />
          </a-button>
        </a-tooltip>
      </div>
    </div>

    <!-- 卡片主从视图 -->
    <MasterDetailSplit
      v-if="layoutMode === 'split'"
      class="master-detail"
      storage-key="inbound-management"
    >
      <template #master>
        <div class="list-card">
          <div class="list-title-row">
            <a-checkbox
              :checked="allPageSelected"
              :indeterminate="pageIndeterminate"
              @change="onToggleSelectAllPage"
            />
            <span class="list-title">入库单列表</span>
            <span v-if="selectedRowKeys.length" class="selected-count"
              >已选 {{ selectedRowKeys.length }}</span
            >
          </div>
          <div class="list-body">
            <div
              v-for="row in pagedOrders"
              :key="row.id"
              class="order-card"
              :class="{ active: selectedId === row.id, checked: selectedRowKeys.includes(row.id) }"
              @click="selectOrder(row.id)"
            >
              <a-checkbox
                class="card-checkbox"
                :checked="selectedRowKeys.includes(row.id)"
                @click.stop
                @change="(e) => toggleSelect(row.id, e.target.checked)"
              />
              <div class="card-content">
                <div class="card-head">
                  <a-tag :color="statusColor(row.status)" class="status-tag">
                    {{ row.status }}
                  </a-tag>
                  <a-dropdown :trigger="['click']">
                    <a-button type="text" size="small" class="more-btn" @click.stop>
                      <EllipsisOutlined />
                    </a-button>
                    <template #overlay>
                      <a-menu @click="({ key }) => onCardAction(key, row)">
                        <a-menu-item v-if="canEditInbound(row)" key="edit">编辑</a-menu-item>
                        <a-menu-item v-if="canConfirmInbound(row)" key="confirm"
                          >确认入库</a-menu-item
                        >
                        <a-menu-item v-if="canRefuseInbound(row)" key="refuse" danger>
                          拒绝入库
                        </a-menu-item>
                        <a-menu-item v-if="canDeleteInbound(row)" key="delete" danger>
                          删除
                        </a-menu-item>
                        <a-menu-item key="detail">打开详情</a-menu-item>
                      </a-menu>
                    </template>
                  </a-dropdown>
                </div>
                <div class="card-code">{{ row.docNo }}</div>
                <div class="card-name">
                  {{ row.inboundType }} · {{ locationTypeLabel(row.warehouse) }} ·
                  {{ row.warehouse || '—' }}
                </div>
                <div class="card-meta">
                  <span>{{ inboundSourceLabel(row.sourceChannel) }}</span>
                  <span class="meta-divider">·</span>
                  <span>数量 {{ formatInboundQtyRatio(row, formatQty) }}</span>
                </div>
                <div v-if="row.handler || row.creator" class="card-meta">
                  <span>申请人 {{ row.handler || row.creator }}</span>
                </div>
              </div>
            </div>
          </div>
          <div class="list-pagination">
            <a-pagination
              v-model:current="pagination.current"
              :total="filteredOrders.length"
              :page-size="pagination.pageSize"
              size="small"
              simple
            />
          </div>
        </div>
      </template>

      <template #detail>
        <div class="detail-card">
          <InboundOrderDetailPanel
            :order-id="selectedId"
            v-model:detail-tab="detailTab"
            @confirm="selectedRecord && handleConfirmOne(selectedRecord)"
            @refuse="selectedRecord && openRefuse([selectedRecord])"
            @edit="selectedRecord && openEdit(selectedRecord)"
            @delete="selectedRecord && confirmDelete(selectedRecord)"
            @approve-pass="selectedRecord && handleApprovePass(selectedRecord)"
            @approve-reject="selectedRecord && handleApproveReject(selectedRecord)"
            @open-full="selectedRecord && goDetail(selectedRecord)"
            @print="selectedRecord && openPrintOne(selectedRecord)"
            @saved="handleSearch"
          />
        </div>
      </template>
    </MasterDetailSplit>

    <!-- 表格视图 -->
    <template v-else>
      <div class="toolbar-row">
        <a-space wrap :size="8">
          <a-button type="primary" size="small" @click="openCreate">
            <PlusOutlined />
            新增
          </a-button>
          <a-button size="small" @click="handleConfirmInbound">
            <CheckOutlined />
            确认入库
          </a-button>
          <a-button size="small" danger @click="handleRefuseInbound">
            <CloseCircleOutlined />
            拒绝入库
          </a-button>
          <a-button size="small" @click="handleBatchDelete">
            <DeleteOutlined />
            删除
          </a-button>
          <a-button size="small" @click="openPrintSelected">
            <PrinterOutlined />
            批量打印
          </a-button>
          <a-button size="small" @click="openBatchLabelSelected">打印批次标签</a-button>
          <a-dropdown>
            <a-button size="small" @click.prevent>
              批量操作
              <DownOutlined />
            </a-button>
            <template #overlay>
              <a-menu @click="({ key }) => stubAction(`批量操作：${key}`)">
                <a-menu-item key="export">导出</a-menu-item>
                <a-menu-item key="import">导入</a-menu-item>
              </a-menu>
            </template>
          </a-dropdown>
        </a-space>
        <a-space :size="8" class="toolbar-icons" align="center">
          <a-radio-group
            :value="layoutMode"
            button-style="solid"
            class="layout-mode-switch"
            @change="onLayoutModeChange"
          >
            <a-radio-button value="split">主从视图</a-radio-button>
            <a-radio-button value="table">列表视图</a-radio-button>
          </a-radio-group>
          <ListDefaultViewPin
            v-model:open="defaultViewPopoverOpen"
            :current-mode="layoutMode"
            :default-mode="defaultLayoutMode"
            @change="onDefaultLayoutChange"
          />
          <a-tooltip title="刷新">
            <a-button type="text" @click="handleSearch">
              <ReloadOutlined />
            </a-button>
          </a-tooltip>
          <TableColumnSettingButton @click="columnDrawerOpen = true" />
        </a-space>
      </div>

      <a-alert type="info" show-icon class="summary-bar" :banner="false">
        <template #message>
          <span>
            列表按明细展示，共 {{ filteredLines.length }} 条；当前已选择
            <strong>{{ selectedRowKeys.length }}</strong> 单
            <a-button type="link" size="small" @click="selectedRowKeys = []">清空</a-button>
          </span>
        </template>
      </a-alert>

      <div class="table-card">
        <a-table
          :columns="mergedDisplayColumns"
          :data-source="pagedLines"
          row-key="id"
          size="small"
          bordered
          :scroll="{ x: tableScrollX }"
          :pagination="false"
          :row-selection="rowSelection"
          :custom-row="
            (record) => ({
              onClick: () => selectOrder(record.orderId),
            })
          "
        >
          <template #bodyCell="{ column, record, index }">
            <template v-if="column.key === 'index'">
              {{ rowIndex(index) }}
            </template>
            <template v-else-if="column.key === 'status'">
              <a-tag :color="statusColor(record.status)">{{ record.status }}</a-tag>
            </template>
            <template v-else-if="column.key === 'docNo'">
              <a class="link-code" @click.stop="goDetail(record)">{{ record.docNo || '—' }}</a>
            </template>
            <template v-else-if="column.key === 'inboundQtyTotal'">
              {{ record.inboundQtyTotal || '—' }}
            </template>
            <template v-else-if="column.key === 'itemName'">
              {{ record.itemName || '—' }}
            </template>
            <template v-else-if="column.key === 'itemCode'">
              {{ record.itemCode || '—' }}
            </template>
            <template v-else-if="column.key === 'specModel'">
              {{ record.specModel || '—' }}
            </template>
            <template v-else-if="column.key === 'qty'">
              {{ formatQtyWithUnit(record.qty, record.unit) }}
            </template>
            <template v-else-if="column.key === 'locationType'">
              {{ locationTypeLabel(record.warehouse) }}
            </template>
            <template v-else-if="column.key === 'warehouse'">
              {{ record.warehouse || '—' }}
            </template>
            <template v-else-if="column.key === 'productionDate'">
              {{ record.productionDate || '—' }}
            </template>
            <template v-else-if="column.key === 'expiryDate'">
              {{ record.expiryDate || '—' }}
            </template>
            <template v-else-if="column.key === 'sourceOrderNo'">
              <a v-if="record.sourceOrderNo" class="link-code" @click.stop="goSource(record)">
                {{ record.sourceOrderNo }}
              </a>
              <span v-else>—</span>
            </template>
            <template v-else-if="column.key === 'salesOrderNo'">
              <a v-if="record.salesOrderNo" class="link-code" @click.stop="goSalesOrder(record)">
                {{ record.salesOrderNo }}
              </a>
              <span v-else>—</span>
            </template>
            <template v-else-if="column.key === 'supplier'">
              {{ record.partnerName || '—' }}
            </template>
            <template v-else-if="column.key === 'inboundDate'">
              {{ record.inboundDate || '—' }}
            </template>
            <template v-else-if="column.key === 'sourceChannel'">
              {{ record.sourceChannelLabel || inboundSourceLabel(record.sourceChannel) || '—' }}
            </template>
            <template v-else-if="column.key === 'invoiceNo'">
              {{ record.invoiceNo || '—' }}
            </template>
            <template v-else-if="column.key === 'action'">
              <a-space :size="0" wrap>
                <a-button
                  v-if="canEditInbound(resolveOrder(record))"
                  type="link"
                  size="small"
                  @click.stop="openEdit(resolveOrder(record))"
                >
                  编辑
                </a-button>
                <template v-if="canApproveInbound(resolveOrder(record))">
                  <a-button
                    type="link"
                    size="small"
                    @click.stop="handleApprovePass(resolveOrder(record))"
                  >
                    通过
                  </a-button>
                  <a-button
                    type="link"
                    size="small"
                    danger
                    @click.stop="handleApproveReject(resolveOrder(record))"
                  >
                    拒绝
                  </a-button>
                </template>
                <a-button
                  v-if="canConfirmInbound(resolveOrder(record))"
                  type="link"
                  size="small"
                  @click.stop="handleConfirmOne(resolveOrder(record))"
                >
                  确认入库
                </a-button>
                <a-button
                  v-if="canRefuseInbound(resolveOrder(record))"
                  type="link"
                  size="small"
                  danger
                  @click.stop="openRefuse([resolveOrder(record)])"
                >
                  拒绝入库
                </a-button>
                <a-button
                  v-if="canDeleteInbound(resolveOrder(record))"
                  type="link"
                  size="small"
                  danger
                  @click.stop="confirmDelete(resolveOrder(record))"
                >
                  删除
                </a-button>
              </a-space>
            </template>
          </template>
        </a-table>

        <div class="table-pagination">
          <a-pagination
            v-model:current="pagination.current"
            v-model:page-size="pagination.pageSize"
            :total="filteredLines.length"
            size="small"
            show-size-changer
            :page-size-options="['10', '20', '50', '100']"
            :show-total="(t) => `共 ${t} 条`"
            show-quick-jumper
          />
        </div>
      </div>
    </template>

    <InboundRefuseModal
      v-model:open="refuseModalOpen"
      :doc-nos="refuseDocNos"
      @confirm="onRefuseConfirm"
    />

    <InboundOrderPrintModal
      v-model:open="printModalOpen"
      :order="printOrder"
      :orders="printOrders"
    />
    <BatchLabelPrintModal v-model:open="batchLabelPrintOpen" :items="batchLabelItems" />

    <TableColumnSettingDrawer
      v-model:open="columnDrawerOpen"
      v-model:settings="columnSettings"
      :default-settings="defaultColumnSettings"
    />
  </div>
</template>

<script>
export default { name: 'InboundManagementView' }
</script>

<script setup>
import { computed, reactive, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { Modal, message } from 'ant-design-vue'
import {
  PlusOutlined,
  ReloadOutlined,
  DeleteOutlined,
  CheckOutlined,
  CloseCircleOutlined,
  PrinterOutlined,
  DownOutlined,
  EllipsisOutlined,
} from '@ant-design/icons-vue'
import { formatQty, formatQtyWithUnit } from '@/utils/numberFormat'
import {
  formatInboundQtyRatio,
  flattenInboundLines,
  comparePendingInboundLinesDefault,
  buildPendingInboundLineRowSpans,
  PENDING_INBOUND_ORDER_MERGE_KEYS,
} from '@/utils/pendingInboundLines'
import { filterInboundOrders } from '@/mock/inboundOrders'
import {
  inboundTypeOptions,
  inboundStatusOptions,
  inboundStatusColor,
  inboundSourceLabel,
} from '@/mock/inboundOptions'
import { requisitionDeptOptions } from '@/mock/outboundOptions'
import { warehouseState } from '@/store/warehouseStore'
import {
  getInboundLocationSelectOptions,
  inboundLocationTypeOptions,
  INBOUND_LOCATION_TYPE,
  resolveInboundLocationType,
} from '@/utils/inboundBatchDisplay'
import ListFilterBar from '@/components/ListFilterBar.vue'
import ListDefaultViewPin from '@/components/ListDefaultViewPin.vue'
import { useListDefaultView } from '@/composables/useListDefaultView'
import MasterDetailSplit from '@/components/MasterDetailSplit.vue'
import { materialBatchState } from '@/store/materialBatchStore'
import {
  inboundOrderState,
  confirmInboundOrders,
  deleteInboundOrder,
  approveInboundOrder,
  rejectInboundOrder,
  refuseInbound,
  canEditInbound,
  canDeleteInbound,
  canApproveInbound,
  canConfirmInbound,
  canRefuseInbound,
} from '@/store/inboundOrderStore'
import { resolveInboundSourceRoute } from '@/utils/inboundSourceLink'
import { findCreatePageByListPath } from '@/config/createPages'
import { openCreateTab } from '@/utils/openCreateTab'
import { useTabs } from '@/composables/useTabs'
import TableColumnSettingDrawer from '@/components/TableColumnSettingDrawer.vue'
import TableColumnSettingButton from '@/components/TableColumnSettingButton.vue'
import { useTableColumnSettings } from '@/composables/useTableColumnSettings'
import { findSalesOrderByOrderNo } from '@/store/salesOrderStore'
import InboundOrderDetailPanel from './components/InboundOrderDetailPanel.vue'
import InboundRefuseModal from './components/InboundRefuseModal.vue'
import InboundOrderPrintModal from './components/InboundOrderPrintModal.vue'
import BatchLabelPrintModal from './components/BatchLabelPrintModal.vue'
import { collectInboundOrdersBatchLabelItems } from '@/utils/batchLabelItems'

const router = useRouter()
const { openTab } = useTabs()

const {
  currentMode: layoutMode,
  defaultMode: defaultLayoutMode,
  popoverOpen: defaultViewPopoverOpen,
  setCurrentMode,
  onDefaultChange: onDefaultLayoutChange,
} = useListDefaultView('i_doms_inbound_layout', {
  modes: ['split', 'table'],
  labels: { split: '主从视图', table: '列表视图' },
  fallback: 'split',
})
const selectedId = ref('')
const detailTab = ref('basic')

const filters = reactive({
  docNo: '',
  inboundType: undefined,
  locationType: undefined,
  warehouse: undefined,
  inboundDateRange: null,
  requisitionDept: undefined,
  sourceOrderNo: '',
  salesOrderNo: '',
  status: undefined,
})

const filterFieldDefs = [
  { key: 'status', label: '状态', clearTo: undefined },
  { key: 'docNo', label: '入库单号', clearTo: '' },
  { key: 'inboundType', label: '入库类型', clearTo: undefined },
  { key: 'locationType', label: '位置类型', clearTo: undefined },
  { key: 'warehouse', label: '入库位置', clearTo: undefined },
  { key: 'inboundDateRange', label: '入库时间', clearTo: null },
  { key: 'requisitionDept', label: '申请部门', clearTo: undefined },
  { key: 'sourceOrderNo', label: '源单编号', clearTo: '' },
  { key: 'salesOrderNo', label: '销售单号', clearTo: '' },
]

const appliedFilters = ref({ ...filters, inboundDateRange: null })
const selectedRowKeys = ref([])
const pagination = reactive({ current: 1, pageSize: 10 })
const refuseModalOpen = ref(false)
const refuseTargets = ref([])
const printModalOpen = ref(false)
const printOrder = ref(null)
const printOrders = ref([])
const batchLabelPrintOpen = ref(false)
const batchLabelItems = ref([])
const refuseDocNos = computed(() => (refuseTargets.value || []).map((o) => o.docNo || o.id))

const statusOpts = inboundStatusOptions.map((v) => ({ label: v, value: v }))
const inboundTypeOpts = inboundTypeOptions.map((v) => ({ label: v, value: v }))
const requisitionDeptOpts = requisitionDeptOptions.map((v) => ({ label: v, value: v }))
const locationTypeOpts = inboundLocationTypeOptions
const warehouseOpts = computed(() => {
  void warehouseState.warehouses
  void materialBatchState.tanks
  return getInboundLocationSelectOptions(filters.locationType || INBOUND_LOCATION_TYPE.WAREHOUSE)
})

function onFilterLocationTypeChange() {
  const allowed = new Set(warehouseOpts.value.map((o) => o.value))
  if (filters.warehouse && !allowed.has(filters.warehouse)) {
    filters.warehouse = undefined
  }
}

function locationTypeLabel(warehouse) {
  return resolveInboundLocationType(warehouse) === INBOUND_LOCATION_TYPE.TANK ? '储罐' : '仓库'
}

/** 列表视图字段对齐待入库列表（明细行） */
const baseColumns = [
  { title: '#', key: 'index', width: 52, align: 'center', fixed: 'left' },
  { title: '状态', key: 'status', dataIndex: 'status', width: 100, fixed: 'left' },
  { title: '入库单号', key: 'docNo', dataIndex: 'docNo', width: 150, fixed: 'left' },
  { title: '入库类型', key: 'inboundType', dataIndex: 'inboundType', width: 110 },
  { title: '入库数量', key: 'inboundQtyTotal', width: 120, align: 'right' },
  { title: '物品名称', key: 'itemName', dataIndex: 'itemName', width: 140, ellipsis: true },
  { title: '物品编码', key: 'itemCode', dataIndex: 'itemCode', width: 120, ellipsis: true },
  { title: '规格型号', key: 'specModel', dataIndex: 'specModel', width: 110, ellipsis: true },
  { title: '入库数量', key: 'qty', width: 110, align: 'right' },
  { title: '位置类型', key: 'locationType', width: 90 },
  { title: '入库位置', key: 'warehouse', dataIndex: 'warehouse', width: 120 },
  { title: '生产日期', key: 'productionDate', dataIndex: 'productionDate', width: 120 },
  { title: '失效日期', key: 'expiryDate', dataIndex: 'expiryDate', width: 120 },
  { title: '源单号', key: 'sourceOrderNo', dataIndex: 'sourceOrderNo', width: 140, ellipsis: true },
  { title: '销售单号', key: 'salesOrderNo', dataIndex: 'salesOrderNo', width: 140, ellipsis: true },
  {
    title: '工作中心/供应商',
    key: 'supplier',
    dataIndex: 'partnerName',
    width: 150,
    ellipsis: true,
  },
  { title: '入库时间', key: 'inboundDate', dataIndex: 'inboundDate', width: 120 },
  { title: '来源', key: 'sourceChannel', width: 80 },
  { title: '发票号', key: 'invoiceNo', dataIndex: 'invoiceNo', width: 120, ellipsis: true },
  { title: '创建时间', key: 'createdAt', dataIndex: 'createdAt', width: 160 },
  { title: '创建人', key: 'creator', dataIndex: 'creator', width: 80 },
  { title: '确认时间', key: 'confirmedAt', dataIndex: 'confirmedAt', width: 160 },
  { title: '确认人', key: 'confirmer', dataIndex: 'confirmer', width: 80 },
  { title: '仓管员', key: 'warehouseKeeper', dataIndex: 'warehouseKeeper', width: 80 },
  { title: '操作', key: 'action', width: 240, fixed: 'right' },
]

const { columnSettings, columnDrawerOpen, displayColumns, tableScrollX, defaultColumnSettings } =
  useTableColumnSettings('inbound-list-v6-lines', baseColumns, { minScrollX: 3400 })

const filteredOrders = computed(() => {
  const range = appliedFilters.value.inboundDateRange
  const inboundDateRange =
    range?.length === 2 ? [range[0].format('YYYY-MM-DD'), range[1].format('YYYY-MM-DD')] : null
  return filterInboundOrders(inboundOrderState.orders, {
    ...appliedFilters.value,
    inboundDateRange,
  })
})

const filteredLines = computed(() =>
  [...flattenInboundLines(filteredOrders.value)].sort(comparePendingInboundLinesDefault),
)

const pagedOrders = computed(() => {
  const start = (pagination.current - 1) * pagination.pageSize
  return filteredOrders.value.slice(start, start + pagination.pageSize)
})

const pagedLines = computed(() => {
  const start = (pagination.current - 1) * pagination.pageSize
  return filteredLines.value.slice(start, start + pagination.pageSize)
})

const pageOrderRowSpans = computed(() => buildPendingInboundLineRowSpans(pagedLines.value))
const orderMergeKeySet = new Set(PENDING_INBOUND_ORDER_MERGE_KEYS)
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

const selectedRecord = computed(
  () => inboundOrderState.orders.find((o) => o.id === selectedId.value) || null,
)

const allPageSelected = computed(
  () =>
    pagedOrders.value.length > 0 &&
    pagedOrders.value.every((row) => selectedRowKeys.value.includes(row.id)),
)
const pageIndeterminate = computed(() => {
  const n = pagedOrders.value.filter((row) => selectedRowKeys.value.includes(row.id)).length
  return n > 0 && n < pagedOrders.value.length
})

const rowSelection = computed(() => ({
  fixed: true,
  selectedRowKeys: pagedLines.value
    .filter((r) => selectedRowKeys.value.includes(r.orderId))
    .map((r) => r.id),
  onSelect: (record, selected) => {
    toggleSelect(record.orderId, selected)
  },
  onSelectAll: (selected) => {
    const pageOrderIds = [...new Set(pagedLines.value.map((r) => r.orderId).filter(Boolean))]
    if (selected) {
      selectedRowKeys.value = Array.from(new Set([...selectedRowKeys.value, ...pageOrderIds]))
    } else {
      const drop = new Set(pageOrderIds)
      selectedRowKeys.value = selectedRowKeys.value.filter((id) => !drop.has(id))
    }
  },
}))

watch(
  filteredOrders,
  (list) => {
    if (!list.length) {
      selectedId.value = ''
      return
    }
    if (!list.some((o) => o.id === selectedId.value)) {
      selectedId.value = list[0].id
      detailTab.value = canEditInbound(list[0]) ? 'edit' : 'basic'
    }
  },
  { immediate: true },
)

function resolveOrder(record) {
  if (!record) return null
  if (Array.isArray(record.lineItems)) return record
  const id = record.orderId || record.id
  return inboundOrderState.orders.find((o) => o.id === id) || null
}

function rowIndex(index) {
  return (pagination.current - 1) * pagination.pageSize + index + 1
}

function statusColor(status) {
  return inboundStatusColor(status)
}

function onLayoutModeChange(e) {
  setCurrentMode(e?.target?.value ?? e)
}

function selectOrder(id) {
  selectedId.value = id
  const row = inboundOrderState.orders.find((o) => o.id === id)
  detailTab.value = canEditInbound(row) ? 'edit' : 'basic'
}

function toggleSelect(id, checked) {
  if (checked) {
    if (!selectedRowKeys.value.includes(id)) selectedRowKeys.value = [...selectedRowKeys.value, id]
  } else {
    selectedRowKeys.value = selectedRowKeys.value.filter((k) => k !== id)
  }
}

function onToggleSelectAllPage(e) {
  const ids = pagedOrders.value.map((r) => r.id)
  if (e.target.checked) {
    selectedRowKeys.value = Array.from(new Set([...selectedRowKeys.value, ...ids]))
  } else {
    const drop = new Set(ids)
    selectedRowKeys.value = selectedRowKeys.value.filter((id) => !drop.has(id))
  }
}

function onCardAction(key, row) {
  if (key === 'edit') {
    selectOrder(row.id)
    detailTab.value = 'edit'
  } else if (key === 'confirm') handleConfirmOne(row)
  else if (key === 'refuse') openRefuse([row])
  else if (key === 'delete') confirmDelete(row)
  else if (key === 'detail') goDetail(row)
}

function applyRefuseResult({ count, blocked }) {
  if (blocked?.length) {
    message.warning(
      blocked
        .map((b) => `${b.docNo}: ${b.message}`)
        .slice(0, 3)
        .join('；'),
    )
  }
  if (count > 0) {
    message.success(count === 1 ? '已拒绝入库' : `已拒绝入库 ${count} 条`)
    selectedRowKeys.value = []
    refuseModalOpen.value = false
    refuseTargets.value = []
    handleSearch()
  } else if (!blocked?.length) {
    message.warning('所选单据无法拒绝入库')
  }
}

function openRefuse(records) {
  const list = (records || []).filter(Boolean)
  if (!list.length) {
    message.warning('请先选择入库单')
    return
  }
  refuseTargets.value = list
  refuseModalOpen.value = true
}

function onRefuseConfirm(reason) {
  const ids = refuseTargets.value.map((o) => o.id)
  applyRefuseResult(refuseInbound(ids, { reason }))
}

function handleRefuseInbound() {
  if (!selectedRowKeys.value.length) {
    message.warning('请先选择入库单')
    return
  }
  const rows = inboundOrderState.orders.filter((o) => selectedRowKeys.value.includes(o.id))
  openRefuse(rows)
}

function handleSearch() {
  appliedFilters.value = { ...filters }
  pagination.current = 1
}

function handleReset() {
  filterFieldDefs.forEach((def) => {
    filters[def.key] = def.clearTo
  })
  handleSearch()
}

function stubAction(name) {
  message.info(`${name}功能开发中`)
}

function openPrintOne(record) {
  if (!record) return
  printOrder.value = record
  printOrders.value = []
  printModalOpen.value = true
}

function selectedInboundOrders() {
  return selectedRowKeys.value.length
    ? filteredOrders.value.filter((r) => selectedRowKeys.value.includes(r.id))
    : selectedRecord.value
      ? [selectedRecord.value]
      : []
}

function openBatchLabelSelected() {
  const rows = selectedInboundOrders()
  if (!rows.length) {
    message.warning('请先选择入库单')
    return
  }
  const items = collectInboundOrdersBatchLabelItems(rows)
  if (!items.length) {
    message.warning('所选入库单还没有可打印的批次号')
    return
  }
  batchLabelItems.value = items
  batchLabelPrintOpen.value = true
}

function openPrintSelected() {
  const rows = selectedRowKeys.value.length
    ? filteredOrders.value.filter((r) => selectedRowKeys.value.includes(r.id))
    : selectedRecord.value
      ? [selectedRecord.value]
      : []
  if (!rows.length) {
    message.warning('请先选择要打印的入库单')
    return
  }
  if (rows.length === 1) {
    openPrintOne(rows[0])
    return
  }
  printOrder.value = null
  printOrders.value = rows
  printModalOpen.value = true
}

function openCreate() {
  const page = findCreatePageByListPath('/inventory/inbound')
  if (!page) return
  openCreateTab(router, openTab, { path: page.newPath, title: page.title })
}

function openEdit(record) {
  const order = resolveOrder(record)
  if (!order?.id) return
  openCreateTab(router, openTab, {
    path: `/inventory/inbound/${order.id}/edit`,
    title: `编辑入库单 ${order.docNo || ''}`.trim(),
  })
}

function goDetail(record) {
  const order = resolveOrder(record)
  if (!order?.id) return
  const path = `/inventory/inbound/${order.id}`
  openTab(path, order.docNo || '入库单详情')
  router.push(path)
}

function goSource(record) {
  const order = resolveOrder(record) || record
  const route = resolveInboundSourceRoute(order)
  if (route?.path) {
    router.push(route.path)
  } else {
    message.info('暂无源单跳转')
  }
}

function goSalesOrder(record) {
  const no = record?.salesOrderNo
  if (!no) return
  const order = findSalesOrderByOrderNo(no)
  if (!order) {
    message.info('未找到关联销售订单')
    return
  }
  const path = `/sales/orders/${order.id}`
  openTab(path, `销售订单 ${no}`)
  router.push(path)
}

function handleConfirmOne(record) {
  if (!record) return
  Modal.confirm({
    title: `确认入库 ${record.docNo}？`,
    onOk: () => {
      const { count, blocked } = confirmInboundOrders([record.id])
      if (blocked.length) {
        message.warning(blocked.map((b) => b.message).join('；'))
        return
      }
      if (count > 0) {
        message.success('已确认入库')
        handleSearch()
      }
    },
  })
}

function handleConfirmInbound() {
  if (!selectedRowKeys.value.length) {
    message.warning('请先选择入库单')
    return
  }
  const { count, blocked } = confirmInboundOrders(selectedRowKeys.value)
  if (blocked.length) {
    message.warning(
      blocked
        .map((b) => `${b.docNo}: ${b.message}`)
        .slice(0, 3)
        .join('；'),
    )
  }
  if (count > 0) {
    message.success(`已确认入库 ${count} 条`)
    selectedRowKeys.value = []
    handleSearch()
  } else if (!blocked.length) {
    message.warning('所选单据无法确认入库')
  }
}

function handleBatchDelete() {
  if (!selectedRowKeys.value.length) {
    message.warning('请先选择要删除的入库单')
    return
  }
  Modal.confirm({
    title: '确认删除所选入库单？',
    onOk: () => {
      let n = 0
      selectedRowKeys.value.forEach((id) => {
        if (deleteInboundOrder(id)) n += 1
      })
      message.success(`已删除 ${n} 条`)
      selectedRowKeys.value = []
      handleSearch()
    },
  })
}

function confirmDelete(record) {
  Modal.confirm({
    title: `确认删除入库单 ${record.docNo}？`,
    onOk: () => {
      if (deleteInboundOrder(record.id)) {
        message.success('已删除')
        selectedRowKeys.value = selectedRowKeys.value.filter((k) => k !== record.id)
        if (selectedId.value === record.id) selectedId.value = ''
        handleSearch()
      } else {
        message.warning('当前状态不可删除')
      }
    },
  })
}

function handleApprovePass(record) {
  Modal.confirm({
    title: `通过审批 ${record.docNo}？`,
    content: '通过后状态变为「待入库」，可进行确认入库。',
    onOk: () => {
      const res = approveInboundOrder(record.id)
      if (res.ok) {
        message.success('审批已通过')
        handleSearch()
      } else message.warning(res.message)
    },
  })
}

function handleApproveReject(record) {
  Modal.confirm({
    title: `拒绝入库单 ${record.docNo}？`,
    content: '拒绝后小程序入库任务将恢复为「待开始」。',
    okType: 'danger',
    onOk: () => {
      const res = rejectInboundOrder(record.id)
      if (res.ok) {
        message.success('已拒绝，小程序任务已恢复为待开始')
        handleSearch()
      } else message.warning(res.message)
    },
  })
}
</script>

<style lang="less" scoped>
.inbound-page {
  margin: -12px;
  padding: 12px;
  background: var(--page-bg, #f0f2f5);
  min-height: calc(100vh - 112px);
}

.filter-card,
.table-card,
.list-card,
.detail-card {
  background: #fff;
  border-radius: 6px;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.05);
}

.filter-card {
  padding: 12px 16px;
  margin-bottom: 8px;
}

.horizontal-form {
  width: 100%;

  :deep(.ant-form-item) {
    width: 100%;
    margin-bottom: 0;
    margin-inline-end: 0;
  }

  :deep(.ant-form-item-row) {
    flex-wrap: nowrap;
    align-items: center;
  }

  :deep(.ant-form-item-label) {
    flex: 0 0 auto;
    padding-bottom: 0;
  }

  :deep(.ant-form-item-label > label) {
    height: 24px;
    line-height: 24px;
    font-size: 13px;
    white-space: nowrap;

    &::after {
      margin-inline: 2px 6px;
    }
  }

  :deep(.ant-form-item-control) {
    flex: 1;
    min-width: 0;
  }

  :deep(.ant-input),
  :deep(.ant-select),
  :deep(.ant-picker) {
    width: 100%;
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

  :deep(.ant-table-cell-fix-right) {
    background: #fff;
  }
}

.table-pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 12px;
  padding-top: 4px;
}

.link-code {
  color: #307068;
  cursor: pointer;
}

:deep(.ant-table-wrapper .ant-btn-link) {
  padding: 0 4px;
  height: auto;
}

.master-detail {
  display: flex;
  gap: 0;
  align-items: stretch;
  height: calc(100vh - 220px);
  min-height: 520px;
}

.list-card {
  width: 100%;
  min-width: 0;
  max-width: none;
  flex: 1;
  display: flex;
  flex-direction: column;
  height: 100%;
  max-height: none;

  .list-title-row {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 8px 10px 6px;
    border-bottom: 1px solid #f0f0f0;

    .list-title {
      font-weight: 600;
      font-size: 14px;
    }

    .selected-count {
      font-size: 12px;
      color: #307068;
      margin-left: auto;
    }
  }

  .list-body {
    flex: 1;
    overflow-y: auto;
    padding: 6px;
  }

  .list-pagination {
    padding: 6px 8px;
    border-top: 1px solid #f0f0f0;
    display: flex;
    justify-content: center;
  }
}

.detail-card {
  flex: 1;
  min-width: 0;
  padding: 8px 12px 10px;
  height: 100%;
  max-height: none;
  overflow: hidden;
  display: flex;
  flex-direction: column;
}

.order-card {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  border: 1px solid #e8eef8;
  border-radius: 6px;
  padding: 10px 12px;
  margin-bottom: 8px;
  cursor: pointer;
  background: linear-gradient(180deg, #f0f5ff 0%, #ffffff 100%);
  transition: all 0.2s;
  border-left: 3px solid transparent;
  box-sizing: border-box;

  &:hover {
    border-color: #a9c6c2;
    box-shadow: 0 1px 6px rgba(48, 112, 104, 0.12);
  }

  &.active {
    border-color: #307068;
    border-left-color: #307068;
    background: linear-gradient(180deg, #e7f2f0 0%, #f5faff 55%, #ffffff 100%);
    box-shadow: 0 1px 6px rgba(48, 112, 104, 0.16);
  }

  &.checked {
    border-color: #a9c6c2;
  }

  .card-checkbox {
    flex-shrink: 0;
    margin-top: 2px;
  }

  .card-content {
    flex: 1;
    min-width: 0;
  }

  .card-head {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 4px;
    margin-bottom: 6px;

    .status-tag {
      margin: 0;
      line-height: 18px;
      font-size: 12px;
      padding-inline: 6px;
    }

    .more-btn {
      flex-shrink: 0;
      padding: 0 2px;
      height: 22px;
      color: rgba(0, 0, 0, 0.45);
    }
  }

  .card-code {
    font-weight: 600;
    font-size: 13px;
    color: rgba(0, 0, 0, 0.88);
    margin-bottom: 4px;
    line-height: 1.3;
  }

  .card-name {
    font-size: 12px;
    color: rgba(0, 0, 0, 0.65);
    margin-bottom: 4px;
    line-height: 1.4;
  }

  .card-meta {
    font-size: 12px;
    color: rgba(0, 0, 0, 0.45);
    line-height: 1.5;
    margin-bottom: 4px;

    .meta-divider {
      margin: 0 4px;
    }
  }
}

@media (max-width: 960px) {
  .master-detail {
    flex-direction: column;
    height: auto;
  }

  .list-card {
    width: 100%;
    max-width: none;
    height: auto;
    max-height: 360px;
  }

  .detail-card {
    height: auto;
    max-height: none;
  }
}
</style>
