<template>
  <div class="purchase-order-page">
    <PurchaseOrderStatsPanel />
    <div class="filter-card">
      <a-form :model="filters" layout="inline" class="filter-form horizontal-form">
        <a-row :gutter="[12, 8]" style="width: 100%">
          <a-col :xs="24" :sm="12" :md="6">
            <a-form-item label="采购单号">
              <a-input
                v-model:value="filters.orderNo"
                allow-clear
                placeholder="请输入"
                size="small"
              />
            </a-form-item>
          </a-col>
          <a-col :xs="24" :sm="12" :md="6">
            <a-form-item label="供应商">
              <a-select
                v-model:value="filters.supplier"
                allow-clear
                placeholder="请选择"
                size="small"
                show-search
                :options="supplierOpts"
              />
            </a-form-item>
          </a-col>
          <a-col :xs="24" :sm="12" :md="6">
            <a-form-item label="申请单号">
              <a-input
                v-model:value="filters.reqNo"
                allow-clear
                placeholder="请输入"
                size="small"
              />
            </a-form-item>
          </a-col>
          <a-col :xs="24" :sm="12" :md="6">
            <a-form-item label="状态">
              <a-select
                v-model:value="filters.status"
                allow-clear
                placeholder="请选择"
                size="small"
                :options="statusOpts"
              />
            </a-form-item>
          </a-col>
          <a-col :xs="24" :sm="12" :md="6">
            <a-form-item label="入库状态">
              <a-select
                v-model:value="filters.inboundStatus"
                allow-clear
                placeholder="请选择"
                size="small"
                :options="inboundStatusOpts"
              />
            </a-form-item>
          </a-col>
          <a-col :xs="24" :sm="12" :md="6">
            <a-form-item label="订单来源">
              <a-select
                v-model:value="filters.orderSource"
                allow-clear
                placeholder="请选择"
                size="small"
                :options="sourceOpts"
              />
            </a-form-item>
          </a-col>
          <a-col :xs="24" :sm="12" :md="6">
            <a-form-item label="逾期状态">
              <a-select
                v-model:value="filters.overdueStatus"
                allow-clear
                placeholder="请选择"
                size="small"
                :options="overdueOpts"
              />
            </a-form-item>
          </a-col>
          <a-col :xs="24" :sm="12" :md="6">
            <a-form-item label="入账状态">
              <a-select
                v-model:value="filters.accountStatus"
                allow-clear
                placeholder="请选择"
                size="small"
                :options="accountStatusOpts"
              />
            </a-form-item>
          </a-col>
          <a-col :xs="24" :sm="12" :md="8">
            <a-form-item label="单据日期">
              <a-range-picker
                v-model:value="filters.documentDateRange"
                size="small"
                style="width: 100%"
              />
            </a-form-item>
          </a-col>
          <a-col :xs="24" :sm="12" :md="8">
            <a-form-item class="filter-actions-item">
              <a-space>
                <a-button type="primary" size="small" @click="handleSearch">
                  <SearchOutlined />
                  搜索
                </a-button>
                <a-button size="small" @click="handleReset">清空</a-button>
              </a-space>
            </a-form-item>
          </a-col>
        </a-row>
      </a-form>
    </div>

    <div class="toolbar-row">
      <a-space wrap :size="8">
        <a-button type="primary" size="small" @click="openCreate">
          <PlusOutlined />
          新增
        </a-button>
        <a-button size="small" @click="openToolbarApprove">
          <CheckOutlined />
          审核
        </a-button>
        <a-button size="small" @click="handleBatchSubmit">批量提交</a-button>
        <a-button size="small" @click="openToolbarPriceChange">订单变更</a-button>
        <a-button size="small" @click="openReceiptModal">
          <CheckCircleOutlined />
          生成收货单
        </a-button>
        <a-button size="small" @click="openInboundModal">
          <InboxOutlined />
          生成入库单
        </a-button>
        <a-dropdown>
          <a-button size="small">
            更多操作
            <DownOutlined />
          </a-button>
          <template #overlay>
            <a-menu @click="onMoreMenuClick">
              <a-menu-item key="采购退货">采购退货</a-menu-item>
              <a-menu-item key="完成">完成</a-menu-item>
              <a-menu-item key="终结" danger>终结</a-menu-item>
              <a-menu-item key="打印采购单">打印采购订单明细</a-menu-item>
              <a-menu-item key="批量审核">批量审核</a-menu-item>
              <a-menu-item key="批量作废">批量作废</a-menu-item>
            </a-menu>
          </template>
        </a-dropdown>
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
          <template v-if="listViewMode === 'order'">
            共计 {{ filteredList.length }} 条数据，总计采购数量：{{
              formatQty(summary.totalQty)
            }}，总计采购金额含税：￥{{ formatQty(summary.amountInTax) }}元，不含税：￥{{
              formatQty(summary.amountExTax)
            }}元。
          </template>
          <template v-else>
            共计 {{ filteredLineRows.length }} 条明细，采购数量合计：{{
              formatQty(lineSummary.totalQty)
            }}，总价含税：￥{{ formatQty(lineSummary.amountInTax) }}元。
          </template>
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
        :scroll="{ x: tableScrollX }"
        :pagination="false"
        :row-selection="rowSelection"
      >
        <template #bodyCell="{ column, record, index }">
          <template v-if="column.key === 'index'">{{ rowIndex(index) }}</template>
          <template v-else-if="column.key === 'orderNo'">
            <a class="link-code" @click.prevent="openDetail(record)">{{ record.orderNo }}</a>
          </template>
          <template v-else-if="column.key === 'purchaseQty'">
            {{ formatPurchaseQty(record) }}
          </template>
          <template v-else-if="column.key === 'status'">
            <a-tag :color="statusColor(displayStatus(record))">{{ displayStatus(record) }}</a-tag>
          </template>
          <template v-else-if="column.key === 'inboundStatus'">
            <a-tag :color="inboundColor(record.inboundStatus)">{{ record.inboundStatus }}</a-tag>
          </template>
          <template v-else-if="column.key === 'accountStatus'">
            <a-tag :color="poLineAccountStatusColor(record.accountStatus || '未入账')">
              {{ record.accountStatus || '未入账' }}
            </a-tag>
          </template>
          <template v-else-if="column.key === 'overdueStatus'">
            <a-tag :color="overdueColor(overdueStatusOf(record))">
              {{ overdueStatusOf(record) }}
            </a-tag>
          </template>
          <template v-else-if="column.key === 'approverName'">
            {{ record.approverName || '—' }}
          </template>
          <template v-else-if="column.key === 'approvedAt'">
            {{ resolveApprovalTime(record) }}
          </template>
          <template v-else-if="column.key === 'createdAt'">
            {{ formatDateTimeMinute(record.createdAt) }}
          </template>
          <template v-else-if="column.key === 'updatedAt'">
            {{ formatDateTimeMinute(record.updatedAt) }}
          </template>
          <template v-else-if="column.key === 'updater'">
            {{ record.updater || '—' }}
          </template>
          <template v-else-if="column.key === 'action'">
            <a-space :size="0">
              <a-button
                v-if="record.status === '草稿'"
                type="link"
                size="small"
                @click="continueDraft(record)"
              >
                继续编辑
              </a-button>
              <a-button
                v-if="canEditPurchaseOrder(record)"
                type="link"
                size="small"
                @click="openEdit(record)"
              >
                编辑
              </a-button>
              <a-button
                v-if="canSubmitPurchaseOrder(record)"
                type="link"
                size="small"
                @click="handleSubmit(record)"
              >
                提交审核
              </a-button>
              <a-button
                v-if="canApprovePurchaseOrder(record)"
                type="link"
                size="small"
                @click="openApproveForOrder(record)"
              >
                审核
              </a-button>
              <a-button
                v-if="canWithdrawPurchaseOrder(record)"
                type="link"
                size="small"
                @click="handleWithdraw(record)"
              >
                撤回
              </a-button>
              <a-button
                v-if="canResubmitPurchaseOrder(record)"
                type="link"
                size="small"
                @click="handleResubmit(record)"
              >
                重新提交
              </a-button>
              <a-button
                v-if="canVoidPurchaseOrder(record)"
                type="link"
                size="small"
                danger
                @click="handleVoid(record)"
              >
                作废
              </a-button>
              <template v-if="record.status === '进行中'">
                <a-button
                  v-if="canGenerateReceipt(record)"
                  type="link"
                  size="small"
                  @click="openReceiptForRow(record)"
                >
                  收货
                </a-button>
                <a-button
                  v-if="canGenerateInbound(record)"
                  type="link"
                  size="small"
                  @click="openInboundForRow(record)"
                >
                  入库
                </a-button>
              </template>
              <span v-if="!hasRowActions(record)" class="action-disabled">-</span>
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
        :scroll="{ x: lineTableScrollX }"
        :pagination="false"
        :row-selection="rowSelection"
      >
        <template #bodyCell="{ column, record, index }">
          <template v-if="column.key === 'index'">{{ lineRowIndex(index) }}</template>
          <template v-else-if="column.key === 'status'">
            <a-tag :color="statusColor(displayStatus(record))">{{
              displayStatus(record) || '—'
            }}</a-tag>
          </template>
          <template v-else-if="column.key === 'orderNo'">
            <a class="link-code" @click.prevent="openDetail(record)">{{ record.orderNo }}</a>
          </template>
          <template v-else-if="column.key === 'purchaseQty'">
            {{ formatQty(record.purchaseQty) }}
          </template>
          <template v-else-if="column.key === 'unitPriceExTax'">
            {{ formatQty(record.unitPriceExTax) }}
          </template>
          <template v-else-if="column.key === 'unitPriceInTax'">
            {{ formatQty(record.unitPriceInTax) }}
          </template>
          <template v-else-if="column.key === 'totalPriceInTax'">
            {{ formatQty(record.totalPriceInTax) }}
          </template>
          <template v-else-if="column.key === 'totalPriceExTax'">
            {{ formatQty(record.totalPriceExTax) }}
          </template>
          <template v-else-if="column.key === 'receivingLocationType'">
            {{ inboundLocationTypeLabel(record.receivingLocationType) || '—' }}
          </template>
          <template v-else-if="column.key === 'urgency'">
            <a-tag v-if="record.urgency" :color="purchaseReqUrgencyColor(record.urgency)">
              {{ record.urgency }}
            </a-tag>
            <span v-else>—</span>
          </template>
          <template v-else>
            {{ record[column.dataIndex] || '—' }}
          </template>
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

    <GenerateReceiptModal
      v-model:open="receiptModalOpen"
      :purchase-orders="receiptOrders"
      @confirmed="onReceiptConfirmed"
    />

    <GenerateInboundOrderModal
      v-model:open="inboundModalOpen"
      :purchase-orders="inboundOrders"
      @saved="onInboundSaved"
    />

    <PurchaseOrderPrintModal v-model:open="printModalOpen" :purchase-orders="printOrders" />

    <PurchasePriceChangeModal
      v-model:open="priceChangeOpen"
      :purchase-order="priceChangeOrder"
      :pending-change="priceChangePending"
      @done="onPriceChangeDone"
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
export default { name: 'PurchaseOrderView' }
</script>

<script setup>
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { Modal, message } from 'ant-design-vue'
import dayjs from 'dayjs'
import {
  PlusOutlined,
  SearchOutlined,
  ReloadOutlined,
  PushpinOutlined,
  DownOutlined,
  CheckOutlined,
  CheckCircleOutlined,
  InboxOutlined,
} from '@ant-design/icons-vue'
import { filterPurchaseOrders, computePurchaseOrderOverdueStatus } from '@/mock/purchaseOrders'
import {
  purchaseOrderState,
  approvePurchaseOrder,
  voidPurchaseOrder,
  completePurchaseOrder,
  evaluatePurchaseOrderComplete,
  canTerminatePurchaseOrder,
  evaluatePurchaseOrderTerminate,
  terminatePurchaseOrder,
  canEditPurchaseOrder,
  canApprovePurchaseOrder,
  canVoidPurchaseOrder,
  canSubmitPurchaseOrder,
  submitPurchaseOrderForApprove,
  canWithdrawPurchaseOrder,
  withdrawPurchaseOrder,
  canResubmitPurchaseOrder,
  resubmitPurchaseOrder,
  canGenerateReceipt,
  canGenerateInbound,
  canCompletePurchaseOrder,
  getPurchaseOrdersByIds,
  refreshPurchaseOrderOverdueStatusAll,
  batchSubmitPurchaseOrders,
} from '@/store/purchaseOrderStore'
import {
  poStatusOptions,
  poSourceOptions,
  supplierOptions,
  overdueStatusOptions,
  accountStatusOptions,
  inboundStatusOptions,
} from '@/mock/purchaseOrderOptions'
import { poLineAccountStatusColor } from '@/utils/purchaseLineInbound'
import GenerateReceiptModal from './components/GenerateReceiptModal.vue'
import GenerateInboundOrderModal from './components/GenerateInboundOrderModal.vue'
import PurchaseOrderPrintModal from './components/PurchaseOrderPrintModal.vue'
import PurchaseOrderStatsPanel from './components/PurchaseOrderStatsPanel.vue'
import PurchasePriceChangeModal from './components/PurchasePriceChangeModal.vue'
import TableColumnSettingDrawer from '@/components/TableColumnSettingDrawer.vue'
import TableColumnSettingButton from '@/components/TableColumnSettingButton.vue'
import { useTableColumnSettings } from '@/composables/useTableColumnSettings'
import { useDocLineListView } from '@/composables/useDocLineListView'
import { useTabs } from '@/composables/useTabs'
import { openCreateTab } from '@/utils/openCreateTab'
import { findCreatePageByListPath } from '@/config/createPages'
import { formatDateTimeMinute, resolveApprovalTime } from '@/utils/dateTimeDisplay'
import { formatQty } from '@/utils/numberFormat'
import { inboundLocationTypeLabel } from '@/utils/inboundBatchDisplay'
import { purchaseReqUrgencyColor } from '@/constants/purchaseRequisition'
import {
  canApplyPurchasePriceChange,
  getPendingPurchasePriceChange,
  getPendingPurchasePriceChangeBlock,
  purchasePriceChangeState,
  resolvePurchaseOrderDisplayStatus,
} from '@/store/purchasePriceChangeStore'

const route = useRoute()
const router = useRouter()
const { openTab } = useTabs()

const filters = reactive({
  orderNo: '',
  supplier: undefined,
  reqNo: '',
  status: undefined,
  inboundStatus: undefined,
  orderSource: undefined,
  overdueStatus: undefined,
  accountStatus: undefined,
  documentDateRange: null,
})
const appliedFilters = ref({ ...filters })
const selectedRowKeys = ref([])
const {
  listViewMode,
  defaultListViewMode,
  defaultViewPopoverOpen,
  onDefaultListViewChange,
  bindResetOnModeChange,
} = useDocLineListView('i_doms_purchase_order_list_view_default', 'order')
const receiptModalOpen = ref(false)
const inboundModalOpen = ref(false)
const printModalOpen = ref(false)
const receiptOrders = ref([])
const inboundOrders = ref([])
const printOrders = ref([])
const priceChangeOpen = ref(false)
const priceChangeOrder = ref(null)
const priceChangePending = computed(() => getPendingPurchasePriceChange(priceChangeOrder.value?.id))
const pagination = reactive({ current: 1, pageSize: 10 })

bindResetOnModeChange(() => {
  selectedRowKeys.value = []
  pagination.current = 1
})

function applyFiltersFromRouteQuery() {
  const status = String(route.query.status || '').trim()
  if (!status) return
  filters.status = status
  appliedFilters.value = { ...filters }
  pagination.current = 1
}

watch(
  () => route.query.status,
  () => applyFiltersFromRouteQuery(),
  { immediate: true },
)

const supplierOpts = supplierOptions
const statusOpts = poStatusOptions.map((v) => ({ label: v, value: v }))
const inboundStatusOpts = inboundStatusOptions.map((v) => ({ label: v, value: v }))
const sourceOpts = poSourceOptions.map((v) => ({ label: v, value: v }))
const overdueOpts = overdueStatusOptions.map((v) => ({ label: v, value: v }))
const accountStatusOpts = accountStatusOptions.map((v) => ({ label: v, value: v }))

const baseColumns = [
  { title: '#', key: 'index', width: 48, align: 'center', fixed: 'left' },
  { title: '状态', key: 'status', width: 110, fixed: 'left' },
  { title: '采购单号', key: 'orderNo', dataIndex: 'orderNo', width: 140, fixed: 'left' },
  { title: '入库状态', key: 'inboundStatus', width: 90 },
  { title: '入账状态', key: 'accountStatus', width: 90 },
  { title: '逾期状态', key: 'overdueStatus', width: 90 },
  { title: '采购申请单号', dataIndex: 'reqNo', width: 150, ellipsis: true },
  { title: '采购类型', dataIndex: 'applyType', width: 100 },
  { title: '供应商', dataIndex: 'supplier', width: 130, ellipsis: true },
  { title: '采购数量', key: 'purchaseQty', width: 120 },
  { title: '合同编号', dataIndex: 'contractNo', width: 120, ellipsis: true },
  { title: '结算类型', dataIndex: 'settlementType', width: 110 },
  { title: '结算周期', dataIndex: 'settlementCycle', width: 90 },
  { title: '结算方式', dataIndex: 'settlementMethod', width: 100 },
  { title: '交货方式', dataIndex: 'deliveryMethod', width: 100 },
  { title: '供货期/天', dataIndex: 'leadTimeDays', width: 90, align: 'right' },
  { title: '交货日期', dataIndex: 'deliveryDate', width: 110 },
  { title: '采购员', dataIndex: 'purchaser', width: 90 },
  { title: '订单来源', dataIndex: 'orderSource', width: 100 },
  { title: '审批人', key: 'approverName', dataIndex: 'approverName', width: 90 },
  { title: '审批时间', key: 'approvedAt', width: 140 },
  { title: '创建人', dataIndex: 'creator', width: 90 },
  { title: '创建时间', key: 'createdAt', dataIndex: 'createdAt', width: 140 },
  { title: '更新人', key: 'updater', dataIndex: 'updater', width: 90 },
  { title: '更新时间', key: 'updatedAt', dataIndex: 'updatedAt', width: 140 },
  { title: '操作', key: 'action', width: 240, fixed: 'right' },
]

const { columnSettings, columnDrawerOpen, displayColumns, tableScrollX, defaultColumnSettings } =
  useTableColumnSettings('purchase-order-list-v12', baseColumns)

const lineBaseColumns = [
  { title: '#', key: 'index', width: 48, align: 'center', fixed: 'left' },
  { title: '状态', key: 'status', width: 110, fixed: 'left' },
  { title: '采购单号', key: 'orderNo', dataIndex: 'orderNo', width: 140, fixed: 'left' },
  { title: '供应商', dataIndex: 'supplier', width: 130, ellipsis: true },
  { title: '产品名称', dataIndex: 'productName', width: 160, ellipsis: true },
  { title: '产品编码', dataIndex: 'productCode', width: 120, ellipsis: true },
  { title: '规格型号', dataIndex: 'specModel', width: 120, ellipsis: true },
  { title: '采购数量', key: 'purchaseQty', width: 100, align: 'right' },
  { title: '单位', dataIndex: 'unit', width: 72 },
  { title: '不含税单价', key: 'unitPriceExTax', width: 110, align: 'right' },
  { title: '税率(%)', dataIndex: 'taxRate', width: 80, align: 'right' },
  { title: '含税单价', key: 'unitPriceInTax', width: 100, align: 'right' },
  { title: '总价（含税）', key: 'totalPriceInTax', width: 110, align: 'right' },
  { title: '总价（不含税）', key: 'totalPriceExTax', width: 120, align: 'right' },
  { title: '收货位置', key: 'receivingLocationType', width: 90 },
  { title: '收货仓库', dataIndex: 'receivingWarehouse', width: 110, ellipsis: true },
  { title: '交货日期', dataIndex: 'deliveryDate', width: 110 },
  { title: '紧急度', key: 'urgency', width: 80 },
  { title: '采购员', dataIndex: 'purchaser', width: 90 },
]

const {
  columnSettings: lineColumnSettings,
  columnDrawerOpen: lineColumnDrawerOpen,
  displayColumns: lineDisplayColumns,
  tableScrollX: lineTableScrollX,
  defaultColumnSettings: defaultLineColumnSettings,
} = useTableColumnSettings('purchase-order-list-line-v1', lineBaseColumns)

function openActiveColumnDrawer() {
  if (listViewMode.value === 'line') lineColumnDrawerOpen.value = true
  else columnDrawerOpen.value = true
}

const filteredList = computed(() => {
  void purchasePriceChangeState.orders
  const f = { ...appliedFilters.value, resolveDisplayStatus: resolvePurchaseOrderDisplayStatus }
  if (f.documentDateRange?.length === 2) {
    f.documentDateRange = [
      f.documentDateRange[0].format('YYYY-MM-DD'),
      f.documentDateRange[1].format('YYYY-MM-DD'),
    ]
  } else {
    f.documentDateRange = null
  }
  const statusRank = {
    待提交: 0,
    已拒绝: 1,
    待审核: 2,
    进行中: 3,
    已完成: 4,
    已终结: 5,
    已作废: 6,
  }
  return filterPurchaseOrders(purchaseOrderState.orders, f)
    .filter((o) => o.status !== '草稿')
    .sort((a, b) => {
      const ra = statusRank[a.status] ?? 99
      const rb = statusRank[b.status] ?? 99
      if (ra !== rb) return ra - rb
      const ta = dayjs(a.createdAt || a.documentDate).valueOf() || 0
      const tb = dayjs(b.createdAt || b.documentDate).valueOf() || 0
      return tb - ta
    })
})

const pagedList = computed(() => {
  const start = (pagination.current - 1) * pagination.pageSize
  return filteredList.value.slice(start, start + pagination.pageSize)
})

const filteredLineRows = computed(() => {
  const rows = []
  filteredList.value.forEach((order) => {
    ;(order.lineItems || []).forEach((line, index) => {
      rows.push({
        id: line.id || `${order.id}-line-${index}`,
        orderId: order.id,
        status: order.status,
        orderNo: order.orderNo,
        supplier: order.supplier || '—',
        productName: line.productName || line.itemName || '—',
        productCode: line.productCode || line.itemCode || '—',
        specModel: line.specModel || '—',
        purchaseQty: line.purchaseQty,
        unit: line.unit || '—',
        unitPriceExTax: line.unitPriceExTax,
        taxRate: line.taxRate,
        unitPriceInTax: line.unitPriceInTax,
        totalPriceInTax: line.totalPriceInTax,
        totalPriceExTax: line.totalPriceExTax,
        receivingLocationType: line.receivingLocationType || order.receivingLocationType,
        receivingWarehouse: line.receivingWarehouse || order.receivingWarehouse || '—',
        deliveryDate: line.deliveryDate || order.deliveryDate || '—',
        urgency: line.urgency || '',
        purchaser: order.purchaser || '—',
      })
    })
  })
  return rows
})

const pagedLineRows = computed(() => {
  const start = (pagination.current - 1) * pagination.pageSize
  return filteredLineRows.value.slice(start, start + pagination.pageSize)
})

const lineSummary = computed(() => ({
  totalQty: filteredLineRows.value.reduce((sum, row) => sum + (Number(row.purchaseQty) || 0), 0),
  amountInTax: filteredLineRows.value.reduce(
    (sum, row) => sum + (Number(row.totalPriceInTax) || 0),
    0,
  ),
}))

function selectedOrders() {
  if (listViewMode.value !== 'line') return getPurchaseOrdersByIds(selectedRowKeys.value)
  const ids = []
  const seen = new Set()
  filteredLineRows.value.forEach((row) => {
    if (!selectedRowKeys.value.includes(row.id) || !row.orderId || seen.has(row.orderId)) return
    seen.add(row.orderId)
    ids.push(row.orderId)
  })
  return getPurchaseOrdersByIds(ids)
}

const summary = computed(() => ({
  totalQty: filteredList.value.reduce((s, o) => s + (Number(o.totalQty) || 0), 0),
  amountInTax: filteredList.value.reduce((s, o) => s + (Number(o.amountInTax) || 0), 0),
  amountExTax: filteredList.value.reduce((s, o) => s + (Number(o.amountExTax) || 0), 0),
}))

const rowSelection = computed(() => ({
  selectedRowKeys: selectedRowKeys.value,
  onChange: (keys) => {
    selectedRowKeys.value = keys
  },
}))

function formatPurchaseQty(record) {
  const lines = record?.lineItems || []
  const total =
    record?.totalQty != null && record.totalQty !== ''
      ? Number(record.totalQty)
      : lines.reduce((sum, line) => sum + (Number(line.purchaseQty) || 0), 0)
  return `${formatQty(total)}/${lines.length}`
}

function rowIndex(index) {
  return (pagination.current - 1) * pagination.pageSize + index + 1
}

function lineRowIndex(index) {
  return rowIndex(index)
}

function statusColor(status) {
  const map = {
    草稿: 'processing',
    待提交: 'default',
    待审核: 'default',
    进行中: 'processing',
    已拒绝: 'error',
    已完成: 'success',
    已终结: 'warning',
    已作废: 'default',
    变更中: 'warning',
    变更草稿: 'default',
    变更已拒绝: 'error',
  }
  return map[status] || 'default'
}

function displayStatus(record) {
  return resolvePurchaseOrderDisplayStatus(record?.orderId || record)
}

function inboundColor(status) {
  const map = { 待入库: 'default', 部分入库: 'warning', 已入库: 'success' }
  return map[status] || 'default'
}

function overdueStatusOf(record) {
  return record?.overdueStatus || computePurchaseOrderOverdueStatus(record)
}

function overdueColor(status) {
  return status === '已逾期' ? 'error' : 'default'
}

function hasRowActions(record) {
  return (
    record.status === '草稿' ||
    record.status === '进行中' ||
    record.status === '已完成' ||
    record.status === '已终结' ||
    canEditPurchaseOrder(record) ||
    canSubmitPurchaseOrder(record) ||
    canApprovePurchaseOrder(record) ||
    canWithdrawPurchaseOrder(record) ||
    canResubmitPurchaseOrder(record) ||
    canVoidPurchaseOrder(record) ||
    canGenerateReceipt(record) ||
    canGenerateInbound(record) ||
    canCompletePurchaseOrder(record) ||
    canTerminatePurchaseOrder(record)
  )
}

function openDetail(record) {
  if (record.status === '草稿') {
    continueDraft(record)
    return
  }
  const id = record.orderId || record.id
  const path = `/procurement/purchase-orders/${id}`
  openTab(path, `采购订单 ${record.orderNo}`)
  router.push({ name: 'procurement-purchase-orders-detail', params: { id } })
}

function continueDraft(record) {
  const ids = (record.sourceReqIds || []).join(',')
  const path = `/procurement/purchase-req/generate-po?draftId=${record.id}${
    ids ? `&ids=${ids}` : ''
  }`
  openTab(path, '生成采购订单')
  router.push(path)
}

function handleSearch() {
  appliedFilters.value = { ...filters }
  pagination.current = 1
}

function handleReset() {
  filters.orderNo = ''
  filters.supplier = undefined
  filters.reqNo = ''
  filters.status = undefined
  filters.inboundStatus = undefined
  filters.orderSource = undefined
  filters.overdueStatus = undefined
  filters.accountStatus = undefined
  filters.documentDateRange = null
  appliedFilters.value = { ...filters }
  pagination.current = 1
}

onMounted(() => {
  refreshPurchaseOrderOverdueStatusAll()
})

function reportBatchResult({ ok, errors }, successLabel) {
  if (ok) message.success(`${successLabel} ${ok} 条`)
  if (errors?.length) {
    const preview = errors.slice(0, 3).join('；')
    message.warning(errors.length > 3 ? `${preview}…等 ${errors.length} 条失败` : preview)
  }
}

function handleBatchSubmit() {
  if (!selectedRowKeys.value.length) {
    message.warning('请先选择要提交的采购单')
    return
  }
  const targets = selectedOrders().filter(
    (o) => canSubmitPurchaseOrder(o) || canResubmitPurchaseOrder(o),
  )
  if (!targets.length) {
    message.warning('所选采购单均不可提交（仅待提交/已拒绝）')
    return
  }
  Modal.confirm({
    title: '批量提交',
    content: `确定提交选中的 ${targets.length} 条采购单审核吗？`,
    onOk: () => {
      const result = batchSubmitPurchaseOrders(targets.map((o) => o.id))
      reportBatchResult(result, '已提交审核')
      selectedRowKeys.value = []
    },
  })
}

function openCreate() {
  const page = findCreatePageByListPath('/procurement/purchase-orders')
  if (!page) return
  openCreateTab(router, openTab, { path: page.newPath, title: page.title })
}

function openApproveForOrder(record) {
  if (!canApprovePurchaseOrder(record)) {
    message.warning('仅「待审核」状态的采购单可审核')
    return
  }
  const path = `/procurement/purchase-orders/${record.id}/approve`
  openTab(path, `审核采购单 ${record.orderNo || ''}`.trim())
  router.push({ name: 'procurement-purchase-orders-approve', params: { id: record.id } })
}

function openToolbarApprove() {
  const orders = selectedOrders()
  if (orders.length !== 1) {
    message.warning('请勾选一条待审核的采购单后再审核')
    return
  }
  openApproveForOrder(orders[0])
}

function openEdit(record) {
  if (!canEditPurchaseOrder(record)) {
    message.warning('仅待提交 / 已拒绝的采购单可编辑')
    return
  }
  openCreateTab(router, openTab, {
    path: `/procurement/purchase-orders/${record.id}/edit`,
    title: `编辑采购单 ${record.orderNo || ''}`.trim(),
  })
}

function openReceiptModal() {
  if (!selectedRowKeys.value.length) {
    message.warning('请先勾选采购单后再生成收货单')
    return
  }
  const selected = selectedOrders()
  const blocked = selected.find((o) => getPendingPurchasePriceChangeBlock(o.id, '生成收货单'))
  if (blocked) {
    message.warning(getPendingPurchasePriceChangeBlock(blocked.id, '生成收货单'))
    return
  }
  const targets = selected.filter(canGenerateReceipt)
  if (!targets.length) {
    message.warning('所选采购单均不可生成收货单（需进行中且仍有可收货数量）')
    return
  }
  if (targets.length < selected.length) {
    message.info(`已过滤 ${selected.length - targets.length} 条不可收货的采购单`)
  }
  receiptOrders.value = targets
  receiptModalOpen.value = true
}

function openInboundModal() {
  if (!selectedRowKeys.value.length) {
    message.warning('请先勾选采购单后再生成入库单')
    return
  }
  const selected = selectedOrders()
  const blocked = selected.find((o) => getPendingPurchasePriceChangeBlock(o.id, '生成入库单'))
  if (blocked) {
    message.warning(getPendingPurchasePriceChangeBlock(blocked.id, '生成入库单'))
    return
  }
  const targets = selected.filter(canGenerateInbound)
  if (!targets.length) {
    message.warning('所选采购单均不可生成入库单（需进行中且仍有可入库数量）')
    return
  }
  if (targets.length < selected.length) {
    message.info(`已过滤 ${selected.length - targets.length} 条不可入库的采购单`)
  }
  inboundOrders.value = targets
  inboundModalOpen.value = true
}

function openReceiptForRow(record) {
  const block = getPendingPurchasePriceChangeBlock(record?.id, '生成收货单')
  if (block) {
    message.warning(block)
    return
  }
  if (!canGenerateReceipt(record)) {
    message.warning('仅进行中且仍有可收货/入库数量的采购单可生成收货单')
    return
  }
  receiptOrders.value = [record]
  receiptModalOpen.value = true
}

function openInboundForRow(record) {
  const block = getPendingPurchasePriceChangeBlock(record?.id, '生成入库单')
  if (block) {
    message.warning(block)
    return
  }
  if (!canGenerateInbound(record)) {
    message.warning('仅进行中且仍有可收货/入库数量的采购单可生成入库单')
    return
  }
  inboundOrders.value = [record]
  inboundModalOpen.value = true
}

function openPriceChangeForOrder(order) {
  if (!canApplyPurchasePriceChange(order)) {
    message.warning('仅「进行中 / 已完成」的采购订单可申请订单变更')
    return
  }
  priceChangeOrder.value = order
  priceChangeOpen.value = true
}

function openToolbarPriceChange() {
  const orders = selectedOrders()
  if (orders.length !== 1) {
    message.warning('请勾选一条采购订单后再做订单变更')
    return
  }
  openPriceChangeForOrder(orders[0])
}

function onMoreMenuClick({ key }) {
  if (key === '采购退货') {
    openPurchaseReturnFromToolbar()
    return
  }
  if (key === '完成') {
    handleComplete()
    return
  }
  if (key === '终结') {
    handleTerminate()
    return
  }
  if (key === '打印采购单') {
    openBatchPrint()
    return
  }
  if (key === '批量审核') {
    handleBatchApprove()
    return
  }
  if (key === '批量作废') {
    handleBatchVoid()
  }
}

function onPriceChangeDone() {
  priceChangeOrder.value = null
}

function openPurchaseReturnCreate(order) {
  if (!order?.orderNo) return
  openCreateTab(router, openTab, {
    path: '/procurement/purchase-returns/new',
    title: '新增采购退货单',
    query: { purchaseOrderNo: order.orderNo },
  })
}

function openPurchaseReturnFromToolbar() {
  const orders = selectedOrders()
  if (orders.length !== 1) {
    message.warning('请勾选一条进行中、已完成或已终结的采购单后再采购退货')
    return
  }
  const order = orders[0]
  if (!order) {
    message.warning('未找到所选采购单')
    return
  }
  if (order.status !== '进行中' && order.status !== '已完成' && order.status !== '已终结') {
    message.warning('仅进行中、已完成或已终结的采购单可采购退货')
    return
  }
  openPurchaseReturnCreate(order)
}

function handleSubmit(record) {
  Modal.confirm({
    title: '确认提交审核',
    content: `确定提交采购单「${record.orderNo}」审核吗？`,
    onOk: () => {
      const result = submitPurchaseOrderForApprove(record.id)
      result.ok ? message.success(result.message) : message.warning(result.message)
    },
  })
}

function handleWithdraw(record) {
  Modal.confirm({
    title: '确认撤回',
    content: `确定撤回采购单「${record.orderNo}」吗？撤回后可继续编辑。`,
    onOk: () => {
      const result = withdrawPurchaseOrder(record.id)
      result.ok ? message.success(result.message) : message.warning(result.message)
    },
  })
}

function handleResubmit(record) {
  Modal.confirm({
    title: '确认重新提交',
    content: `确定重新提交采购单「${record.orderNo}」审核吗？`,
    onOk: () => {
      const result = resubmitPurchaseOrder(record.id)
      result.ok ? message.success(result.message) : message.warning(result.message)
    },
  })
}

function handleVoid(record) {
  Modal.confirm({
    title: '确认作废',
    content: `确定作废采购单「${record.orderNo}」吗？作废后不可再编辑。`,
    okType: 'danger',
    onOk: () => {
      const result = voidPurchaseOrder(record.id)
      result.ok ? message.success(result.message) : message.warning(result.message)
    },
  })
}

function handleBatchApprove() {
  if (!selectedRowKeys.value.length) {
    message.warning('请先选择要审核的采购单')
    return
  }
  const targets = selectedOrders().filter(canApprovePurchaseOrder)
  if (!targets.length) {
    message.warning('所选采购单均不可审核')
    return
  }
  targets.forEach((o) => approvePurchaseOrder(o.id))
  message.success(`已审核通过 ${targets.length} 条采购单`)
  selectedRowKeys.value = []
}

function handleBatchVoid() {
  if (!selectedRowKeys.value.length) {
    message.warning('请先选择要作废的采购单')
    return
  }
  const targets = selectedOrders().filter(canVoidPurchaseOrder)
  if (!targets.length) {
    message.warning('所选采购单均不可作废')
    return
  }
  Modal.confirm({
    title: '批量作废',
    content: `确定作废选中的 ${targets.length} 条采购单吗？`,
    okType: 'danger',
    onOk: () => {
      targets.forEach((o) => voidPurchaseOrder(o.id))
      message.success(`已作废 ${targets.length} 条采购单`)
      selectedRowKeys.value = []
    },
  })
}

function openBatchPrint() {
  if (!selectedRowKeys.value.length) {
    message.warning('请先勾选要打印的采购订单')
    return
  }
  printOrders.value = selectedOrders()
  printModalOpen.value = true
}

function handleComplete() {
  if (!selectedRowKeys.value.length) {
    message.warning('请先选择要完成的采购单')
    return
  }
  const selected = selectedOrders()
  const targets = selected.filter(canCompletePurchaseOrder)
  if (!targets.length) {
    // 尽量给出第一条不可完成原因
    const first = selected.find((o) => o.status === '进行中') || selected[0]
    const gate = first ? evaluatePurchaseOrderComplete(first) : null
    if (gate?.code === 'HAS_UNFINISHED_RELATED') {
      Modal.warning({
        title: '无法完成采购单',
        content: gate.message,
        okText: '知道了',
      })
      return
    }
    message.warning(gate?.message || '所选采购单均不可完成（需进行中且无未结清关联单）')
    return
  }

  const shortCloseTargets = targets.filter((o) => evaluatePurchaseOrderComplete(o).shortClose)
  const normalTargets = targets.filter((o) => !evaluatePurchaseOrderComplete(o).shortClose)

  const runComplete = (list, confirmShortClose) => {
    let okCount = 0
    const blocked = []
    list.forEach((o) => {
      const result = completePurchaseOrder(o.id, { confirmShortClose })
      if (result.ok) {
        okCount += 1
        return
      }
      blocked.push(`「${o.orderNo}」${result.message}`)
    })
    return { okCount, blocked }
  }

  const finishBatch = (normalResult, shortResult) => {
    const okCount = (normalResult?.okCount || 0) + (shortResult?.okCount || 0)
    const blocked = [...(normalResult?.blocked || []), ...(shortResult?.blocked || [])]
    if (blocked.length) {
      Modal.warning({
        title: okCount ? `已完成 ${okCount} 条，其余无法完成` : '无法完成采购单',
        content: blocked.join('\n'),
        okText: '知道了',
      })
    } else if (okCount) {
      message.success(`已完成 ${okCount} 条采购单`)
    }
    selectedRowKeys.value = []
  }

  const normalResult = normalTargets.length ? runComplete(normalTargets, false) : null

  if (shortCloseTargets.length) {
    Modal.confirm({
      title: '短结完成确认',
      content:
        `有 ${shortCloseTargets.length} 条采购单入库数量不足采购数量。短结后入库数量将锁定，不可再更改。确认短结完成吗？\n` +
        shortCloseTargets.map((o) => `· ${o.orderNo}`).join('\n'),
      okText: '确认短结',
      cancelText: '取消',
      onOk: () => {
        const shortResult = runComplete(shortCloseTargets, true)
        finishBatch(normalResult, shortResult)
      },
      onCancel: () => {
        if (normalResult) finishBatch(normalResult, null)
        else selectedRowKeys.value = []
      },
    })
    return
  }

  finishBatch(normalResult, null)
}

function handleTerminate() {
  if (!selectedRowKeys.value.length) {
    message.warning('请先选择要终结的采购单')
    return
  }
  const selected = selectedOrders()
  const targets = selected.filter(canTerminatePurchaseOrder)
  if (!targets.length) {
    const first = selected.find((o) => o.status === '进行中') || selected[0]
    const gate = first ? evaluatePurchaseOrderTerminate(first) : null
    if (gate?.code === 'HAS_UNFINISHED_RELATED') {
      Modal.warning({
        title: '无法终结采购单',
        content: gate.message,
        okText: '知道了',
      })
      return
    }
    message.warning(gate?.message || '所选采购单均不可终结（需进行中、数量未结清且无未结清关联单）')
    return
  }

  Modal.confirm({
    title: '终结确认',
    content:
      `终结后订单不再继续，入库数量锁定且不进入结算。确认终结以下 ${targets.length} 条采购单吗？\n` +
      targets.map((o) => `· ${o.orderNo}`).join('\n'),
    okText: '确认终结',
    okType: 'danger',
    cancelText: '取消',
    onOk: () => {
      let okCount = 0
      const blocked = []
      targets.forEach((o) => {
        const result = terminatePurchaseOrder(o.id, { confirmTerminate: true })
        if (result.ok) {
          okCount += 1
          return
        }
        blocked.push(`「${o.orderNo}」${result.message}`)
      })
      if (blocked.length) {
        Modal.warning({
          title: okCount ? `已终结 ${okCount} 条，其余无法终结` : '无法终结采购单',
          content: blocked.join('\n'),
          okText: '知道了',
        })
      } else {
        message.success(`已终结 ${okCount} 条采购单`)
      }
      selectedRowKeys.value = []
    },
  })
}

function onReceiptConfirmed() {
  selectedRowKeys.value = []
}

function onInboundSaved() {
  selectedRowKeys.value = []
}
</script>

<style lang="less" scoped>
.purchase-order-page {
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
}

.action-disabled {
  color: rgba(0, 0, 0, 0.25);
}

.table-pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 12px;
}
</style>

<style lang="less">
.purchase-default-view-popover {
  .ant-popover-title {
    font-weight: 600;
  }
}
</style>
