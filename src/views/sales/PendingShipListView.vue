<template>
  <div class="pending-ship-page list-page">
    <!-- 四卡：点卡切到对应 Tab；数字随搜索条件变、不随 Tab 变 -->
    <div class="io-stat-row">
      <div
        class="io-stat-card"
        role="button"
        tabindex="0"
        @click="switchTab('order')"
        @keyup.enter="switchTab('order')"
      >
        <div class="io-stat-label">订单待发项数</div>
        <div class="io-stat-value">{{ stats.orderItemCount }}</div>
        <div class="io-stat-extra">明细行数 · 点击切换 Tab</div>
      </div>
      <div
        class="io-stat-card"
        role="button"
        tabindex="0"
        @click="switchTab('order')"
        @keyup.enter="switchTab('order')"
      >
        <div class="io-stat-label">订单待发总数</div>
        <div class="io-stat-value">{{ formatQty(stats.orderQtyTotal) }}</div>
        <div class="io-stat-extra">数量合计 · 不区分单位</div>
      </div>
      <div
        class="io-stat-card"
        role="button"
        tabindex="0"
        @click="switchTab('delivery')"
        @keyup.enter="switchTab('delivery')"
      >
        <div class="io-stat-label">发货待出项数</div>
        <div class="io-stat-value">{{ stats.deliveryItemCount }}</div>
        <div class="io-stat-extra">明细行数 · 点击切换 Tab</div>
      </div>
      <div
        class="io-stat-card"
        role="button"
        tabindex="0"
        @click="switchTab('delivery')"
        @keyup.enter="switchTab('delivery')"
      >
        <div class="io-stat-label">发货待出总数</div>
        <div class="io-stat-value">{{ formatQty(stats.deliveryQtyTotal) }}</div>
        <div class="io-stat-extra">数量合计 · 不区分单位</div>
      </div>
    </div>

    <div class="io-tabs-wrap">
      <a-tabs
        v-model:activeKey="activeTab"
        class="detail-tabs detail-tabs-pill detail-tabs-pill--nav-only"
        @change="onTabChange"
      >
        <a-tab-pane key="order" :tab="`订单待发 (${stats.orderItemCount})`" />
        <a-tab-pane key="delivery" :tab="`发货待出 (${stats.deliveryItemCount})`" />
      </a-tabs>
    </div>

    <div class="filter-card">
      <a-form :model="filters" layout="inline" class="filter-form horizontal-form">
        <ListFilterBar
          :field-count="visibleFilterCount"
          show-filter-setting
          search-text="搜索"
          reset-text="清空"
          @search="handleSearch"
          @reset="handleReset"
          @open-filter-setting="openFilterSetting"
        >
          <ListFilterFields :keys="visibleFilterKeys">
            <template #orderNo>
              <a-form-item label="销售单号">
                <a-input
                  v-model:value="filters.orderNo"
                  allow-clear
                  placeholder="请输入"
                  size="small"
                />
              </a-form-item>
            </template>
            <template #customerName>
              <a-form-item label="客户名称">
                <a-select
                  v-model:value="filters.customerName"
                  allow-clear
                  placeholder="请选择"
                  size="small"
                  :options="customerOpts"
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
            <template #salesperson>
              <a-form-item label="业务员">
                <a-select
                  v-model:value="filters.salesperson"
                  allow-clear
                  show-search
                  placeholder="请选择"
                  size="small"
                  :options="salespersonOpts"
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
          </ListFilterFields>
        </ListFilterBar>
      </a-form>
      <ListFilterSettingModal
        v-model:open="filterSettingOpen"
        :settings="filterSettings"
        :default-settings="defaultFilterSettings"
        @apply="applyFilterSettings"
      />
    </div>

    <div class="toolbar-row list-action-card">
      <span class="toolbar-hint">{{ listHint }}</span>
      <a-space :size="4" class="toolbar-icons">
        <a-tooltip title="刷新">
          <a-button type="text" size="small" @click="handleSearch">
            <ReloadOutlined />
          </a-button>
        </a-tooltip>
        <TableColumnSettingButton @click="openColumnDrawer" />
      </a-space>
    </div>

    <div class="table-card">
      <a-table
        :columns="mergedDisplayColumns"
        :data-source="pagedRows"
        row-key="id"
        size="small"
        bordered
        :scroll="{ x: tableScrollX }"
        :pagination="false"
      >
        <template #bodyCell="{ column, record, index }">
          <template v-if="column.key === 'index'">
            {{ (pagination.current - 1) * pagination.pageSize + index + 1 }}
          </template>
          <template v-else-if="column.key === 'overdueStatus'">
            <a-tag :color="salesOrderOverdueStatusColor(record.overdueStatus)">{{
              record.overdueStatus || '未逾期'
            }}</a-tag>
          </template>
          <template v-else-if="column.key === 'inventoryStatus'">
            <a-tag :color="inventoryStatusColor(record.inventoryStatus)">
              {{ record.inventoryStatus || '—' }}
            </a-tag>
          </template>
          <template v-else-if="column.key === 'orderNo'">
            <a v-if="record.orderId" class="link-code" @click.prevent="openSalesOrder(record)">
              {{ record.orderNo || '—' }}
            </a>
            <span v-else>{{ record.orderNo || '—' }}</span>
          </template>
          <template v-else-if="column.key === 'deliveryCode'">
            <!-- 发货单号前挂发货状态 Tag（同单合并） -->
            <span class="delivery-code-cell">
              <a-tag
                v-if="record.deliveryStatus"
                :color="deliveryStatusColor(record.deliveryStatus)"
              >
                {{ record.deliveryStatus }}
              </a-tag>
              <a v-if="record.deliveryId" class="link-code" @click.prevent="openDelivery(record)">
                {{ record.deliveryCode || '—' }}
              </a>
              <span v-else>—</span>
            </span>
          </template>
          <template v-else-if="column.key === 'outboundOrderNo'">
            <template v-if="record.outboundLinks?.length">
              <a
                v-for="(link, i) in record.outboundLinks"
                :key="link.id || link.docNo"
                class="link-code"
                @click.prevent="openOutbound(link)"
              >
                {{ link.docNo }}<template v-if="i < record.outboundLinks.length - 1">、</template>
              </a>
            </template>
            <span v-else>—</span>
          </template>
          <template v-else-if="column.key === 'salesQty'">
            {{ formatQty(record.salesQty) }}
          </template>
          <template v-else-if="column.key === 'pendingQty'">
            {{ formatQtyWithUnit(record.pendingQty, record.unit) }}
          </template>
          <template v-else-if="column.key === 'pendingWeight'">
            {{ formatPendingShipWeight(record.pendingWeight) }}
          </template>
          <template v-else-if="column.key === 'amountInTax'">
            {{ formatPendingShipMoney(record.amountInTax) }}
          </template>
          <template v-else-if="column.key === 'amountExTax'">
            {{ formatPendingShipMoney(record.amountExTax) }}
          </template>
          <template v-else-if="column.key === 'freightAmount'">
            {{ formatPendingShipMoney(record.freightAmount) }}
          </template>
          <template v-else-if="column.key === 'deliveryDate'">
            {{ record.deliveryDate || '—' }}
          </template>
          <template v-else-if="column.key === 'action'">
            <a-button
              v-if="record.orderId"
              type="link"
              size="small"
              @click="goApplyDelivery(record)"
            >
              去发货
            </a-button>
            <span v-else class="action-disabled">—</span>
          </template>
          <template v-else>
            {{ displayCell(record, column) }}
          </template>
        </template>
      </a-table>

      <div class="table-pagination">
        <a-pagination
          v-model:current="pagination.current"
          v-model:page-size="pagination.pageSize"
          :total="tabRows.length"
          size="small"
          show-size-changer
          :page-size-options="['10', '20', '50', '100']"
          :show-total="(t) => `共 ${t} 条`"
          show-quick-jumper
        />
      </div>
    </div>

    <!-- 两套列显隐：按当前 Tab 打开对应抽屉 -->
    <TableColumnSettingDrawer
      v-model:open="orderColumnDrawerOpen"
      v-model:settings="orderColumnSettings"
      :default-settings="orderDefaultColumnSettings"
    />
    <TableColumnSettingDrawer
      v-model:open="deliveryColumnDrawerOpen"
      v-model:settings="deliveryColumnSettings"
      :default-settings="deliveryDefaultColumnSettings"
    />
  </div>
</template>

<script>
export default { name: 'PendingShipListView' }
</script>

<script setup>
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { message } from 'ant-design-vue'
import { ReloadOutlined } from '@ant-design/icons-vue'
import ListFilterBar from '@/components/ListFilterBar.vue'
import ListFilterFields from '@/components/ListFilterFields.vue'
import ListFilterSettingModal from '@/components/ListFilterSettingModal.vue'
import TableColumnSettingButton from '@/components/TableColumnSettingButton.vue'
import TableColumnSettingDrawer from '@/components/TableColumnSettingDrawer.vue'
import { useListFilterSettings } from '@/composables/useListFilterSettings'
import { buildDetailRowSpans } from '@/composables/useMergedDetailSelection'
import { useTableColumnSettings } from '@/composables/useTableColumnSettings'
import { useTabs } from '@/composables/useTabs'
import { customerOptions, salespersonOptions } from '@/mock/salesOrderOptions'
import { salesOrderState } from '@/store/salesOrderStore'
import { deliveryOrderState, syncFromSalesOrders } from '@/store/deliveryOrderStore'
import { outboundState } from '@/store/outboundStore'
import { getPendingPriceChangeDeliveryBlock } from '@/store/salesPriceChangeStore'
import { salesStockAllocationState } from '@/store/salesStockAllocationStore'
import { formatQty, formatQtyWithUnit } from '@/utils/numberFormat'
import { openCreateTab } from '@/utils/openCreateTab'
import { normalizeSalesOrderProgressStatus, SALES_ORDER_STATUS } from '@/utils/salesOrderStatus'
import { salesOrderOverdueStatusColor } from '@/utils/salesOrderLineList'
import { deliveryStatusColor } from '@/utils/deliveryOrder'
import {
  PENDING_SHIP_TYPE,
  buildPendingShipRows,
  filterPendingShipRows,
  summarizePendingShipRows,
  sortOrderPendingRows,
  sortDeliveryPendingRows,
  formatPendingShipMoney,
  formatPendingShipWeight,
} from '@/utils/salesPendingShip'

const router = useRouter()
const { openTab } = useTabs()

/** order=订单待发，delivery=发货待出 */
const activeTab = ref('order')

const filters = reactive({
  orderNo: '',
  customerName: undefined,
  productName: '',
  productCode: '',
  salesperson: undefined,
  deliveryDateRange: null,
})

const filterFieldDefs = [
  { key: 'orderNo', label: '销售单号', clearTo: '' },
  { key: 'customerName', label: '客户名称', clearTo: undefined },
  { key: 'productName', label: '产品名称', clearTo: '' },
  { key: 'productCode', label: '产品编码', clearTo: '' },
  { key: 'salesperson', label: '业务员', clearTo: undefined },
  { key: 'deliveryDateRange', label: '交货日期', clearTo: null },
]

const {
  filterSettings,
  filterSettingOpen,
  defaultFilterSettings,
  visibleFilterKeys,
  visibleFilterCount,
  applyFilterSettings,
  openFilterSetting,
} = useListFilterSettings('sales-pending-ship-filter-v2', filterFieldDefs, { filters })

const appliedFilters = ref({ ...filters })
const pagination = reactive({ current: 1, pageSize: 10 })

const customerOpts = customerOptions.map((c) => ({ label: c.label, value: c.value }))
const salespersonOpts = salespersonOptions.map((v) => ({ label: v, value: v }))

/**
 * 订单待发列：销售单前逾期+库存状态；材质后计价方式+交货方式；无发货状态/出库单号
 */
const orderBaseColumns = [
  { title: '序号', key: 'index', width: 56, align: 'center', fixed: 'left' },
  // 与销售订单「逾期状态」同口径、同展示（逾期 / 未逾期）
  { title: '逾期状态', key: 'overdueStatus', width: 90, fixed: 'left' },
  { title: '库存状态', key: 'inventoryStatus', width: 90, fixed: 'left' },
  { title: '销售单号', key: 'orderNo', width: 140, fixed: 'left' },
  { title: '客户名称', key: 'customerName', dataIndex: 'customerName', width: 140, ellipsis: true },
  { title: '产品名称', key: 'productName', dataIndex: 'productName', width: 150, ellipsis: true },
  { title: '产品编码', key: 'productCode', dataIndex: 'productCode', width: 130, ellipsis: true },
  { title: '规格型号', key: 'specModel', dataIndex: 'specModel', width: 120, ellipsis: true },
  { title: '材质', key: 'material', dataIndex: 'material', width: 90, ellipsis: true },
  { title: '交货方式', key: 'deliveryMethod', dataIndex: 'deliveryMethod', width: 90 },
  { title: '销售数量', key: 'salesQty', width: 90, align: 'right' },
  { title: '待发数量', key: 'pendingQty', width: 110, align: 'right' },
  { title: '交付方式', key: 'deliveryMode', dataIndex: 'deliveryMode', width: 90 },
  { title: '交货日期', key: 'deliveryDate', width: 110 },
  { title: '业务员', key: 'salesperson', dataIndex: 'salesperson', width: 90 },
  { title: '操作', key: 'action', width: 88, fixed: 'right' },
]

/**
 * 发货待出列（同发货单头字段合并单元格）
 * 两个「联系方式」：客户 contactPhone / 司机 driverPhone
 */
const deliveryBaseColumns = [
  { title: '序号', key: 'index', width: 56, align: 'center', fixed: 'left' },
  // 单元格内：状态 Tag + 发货单号蓝链
  { title: '发货单号', key: 'deliveryCode', width: 200, fixed: 'left' },
  { title: '客户名称', key: 'customerName', dataIndex: 'customerName', width: 140, ellipsis: true },
  { title: '销售单号', key: 'orderNo', width: 140 },
  { title: '产品名称', key: 'productName', dataIndex: 'productName', width: 150, ellipsis: true },
  { title: '产品编码', key: 'productCode', dataIndex: 'productCode', width: 130, ellipsis: true },
  { title: '规格型号', key: 'specModel', dataIndex: 'specModel', width: 120, ellipsis: true },
  { title: '材质', key: 'material', dataIndex: 'material', width: 90, ellipsis: true },
  { title: '销售数量', key: 'salesQty', width: 90, align: 'right' },
  { title: '待出数量', key: 'pendingQty', width: 110, align: 'right' },
  { title: '待出重量', key: 'pendingWeight', width: 100, align: 'right' },
  { title: '出库单号', key: 'outboundOrderNo', width: 140, ellipsis: true },
  { title: '交付方式', key: 'deliveryMode', dataIndex: 'deliveryMode', width: 90 },
  { title: '发货金额（含税）', key: 'amountInTax', width: 130, align: 'right' },
  { title: '发货金额（不含税）', key: 'amountExTax', width: 140, align: 'right' },
  { title: '交货方式', key: 'shipmentMethod', dataIndex: 'shipmentMethod', width: 90 },
  { title: '物流单号', key: 'logisticsNo', dataIndex: 'logisticsNo', width: 130, ellipsis: true },
  { title: '运费', key: 'freightAmount', width: 96, align: 'right' },
  { title: '客户联系人', key: 'contactPerson', dataIndex: 'contactPerson', width: 100 },
  { title: '联系方式', key: 'contactPhone', dataIndex: 'contactPhone', width: 120 },
  { title: '司机姓名', key: 'driverName', dataIndex: 'driverName', width: 90 },
  { title: '联系方式', key: 'driverPhone', dataIndex: 'driverPhone', width: 120 },
  { title: '车牌号', key: 'plateNo', dataIndex: 'plateNo', width: 100 },
  { title: '创建人', key: 'creator', dataIndex: 'creator', width: 90 },
  { title: '创建时间', key: 'createdAt', dataIndex: 'createdAt', width: 150 },
]

const {
  columnSettings: orderColumnSettings,
  columnDrawerOpen: orderColumnDrawerOpen,
  displayColumns: orderDisplayColumns,
  tableScrollX: orderTableScrollX,
  defaultColumnSettings: orderDefaultColumnSettings,
} = useTableColumnSettings('sales-pending-ship-order-v5', orderBaseColumns, { minScrollX: 2100 })

const {
  columnSettings: deliveryColumnSettings,
  columnDrawerOpen: deliveryColumnDrawerOpen,
  displayColumns: deliveryDisplayColumns,
  tableScrollX: deliveryTableScrollX,
  defaultColumnSettings: deliveryDefaultColumnSettings,
} = useTableColumnSettings('sales-pending-ship-delivery-v5', deliveryBaseColumns, {
  minScrollX: 3660,
})

const displayColumns = computed(() =>
  activeTab.value === 'delivery' ? deliveryDisplayColumns.value : orderDisplayColumns.value,
)
const tableScrollX = computed(() =>
  activeTab.value === 'delivery' ? deliveryTableScrollX.value : orderTableScrollX.value,
)

/** 同单/同发货单合并的列（产品明细列不合并） */
const ORDER_MERGE_KEYS = new Set([
  'overdueStatus',
  'inventoryStatus',
  'orderNo',
  'customerName',
  'deliveryMethod',
  'salesperson',
  'action',
])

const DELIVERY_MERGE_KEYS = new Set([
  'deliveryCode',
  'customerName',
  'orderNo',
  'outboundOrderNo',
  'amountInTax',
  'amountExTax',
  'logisticsNo',
  'freightAmount',
  'shipmentMethod',
  'contactPerson',
  'contactPhone',
  'driverName',
  'driverPhone',
  'plateNo',
  'creator',
  'createdAt',
])

/** 依赖销售单 / 发货单 / 出库单 / 库存占用，确认出库后列表能刷新 */
const allRows = computed(() => {
  void salesOrderState.orders
  void deliveryOrderState.orders
  void outboundState.orders
  void salesStockAllocationState.allocations
  return buildPendingShipRows(salesOrderState.orders, deliveryOrderState.orders)
})

/** 搜索条件作用到两类（不含 Tab）；四卡数字看这个 */
const filteredRows = computed(() => {
  const f = { ...appliedFilters.value }
  if (f.deliveryDateRange?.length === 2) {
    f.deliveryDateRange = [
      f.deliveryDateRange[0].format('YYYY-MM-DD'),
      f.deliveryDateRange[1].format('YYYY-MM-DD'),
    ]
  } else {
    f.deliveryDateRange = null
  }
  return filterPendingShipRows(allRows.value, f)
})

const stats = computed(() => summarizePendingShipRows(filteredRows.value))

/** 当前 Tab 明细（已按同单连续排序，便于 rowspan） */
const tabRows = computed(() => {
  if (activeTab.value === 'delivery') {
    return sortDeliveryPendingRows(
      filteredRows.value.filter((r) => r.typeLabel === PENDING_SHIP_TYPE.DELIVERY),
    )
  }
  return sortOrderPendingRows(
    filteredRows.value.filter((r) => r.typeLabel === PENDING_SHIP_TYPE.ORDER),
  )
})

const pagedRows = computed(() => {
  const start = (pagination.current - 1) * pagination.pageSize
  return tabRows.value.slice(start, start + pagination.pageSize)
})

/** 当前页合并跨度 */
const pageRowSpans = computed(() => {
  const getGroupId =
    activeTab.value === 'delivery'
      ? (row) => String(row.deliveryId || row.deliveryCode || '')
      : (row) => String(row.orderId || row.orderNo || '')
  return buildDetailRowSpans(pagedRows.value, getGroupId)
})

const mergeKeySet = computed(() =>
  activeTab.value === 'delivery' ? DELIVERY_MERGE_KEYS : ORDER_MERGE_KEYS,
)

const mergedDisplayColumns = computed(() =>
  displayColumns.value.map((col) => {
    if (!mergeKeySet.value.has(col.key)) return col
    return {
      ...col,
      customCell: (_record, index) => ({
        rowSpan: pageRowSpans.value[index] ?? 1,
        style: { verticalAlign: 'middle' },
      }),
    }
  }),
)

const listHint = computed(() => {
  const name = activeTab.value === 'delivery' ? '发货待出' : '订单待发'
  const mergeHint = activeTab.value === 'delivery' ? '同发货单头字段合并' : '同销售单头字段合并'
  return `${name} · ${mergeHint} · 共 ${tabRows.value.length} 条`
})

watch(activeTab, () => {
  pagination.current = 1
})

function openColumnDrawer() {
  if (activeTab.value === 'delivery') {
    deliveryColumnDrawerOpen.value = true
  } else {
    orderColumnDrawerOpen.value = true
  }
}

function inventoryStatusColor(status) {
  if (status === '缺货') return 'error'
  if (status === '部分缺货') return 'warning'
  return 'success'
}

function displayCell(record, column) {
  const key = column.dataIndex || column.key
  const val = record?.[key]
  if (val == null || val === '') return '—'
  return val
}

function handleSearch() {
  appliedFilters.value = { ...filters }
  pagination.current = 1
}

function handleReset() {
  filters.orderNo = ''
  filters.customerName = undefined
  filters.productName = ''
  filters.productCode = ''
  filters.salesperson = undefined
  filters.deliveryDateRange = null
  handleSearch()
}

/** 点统计卡切 Tab */
function switchTab(tab) {
  activeTab.value = tab
  pagination.current = 1
}

function onTabChange() {
  pagination.current = 1
}

function openSalesOrder(record) {
  if (!record?.orderId) return
  const path = `/sales/orders/${record.orderId}`
  openTab(path, `销售订单 ${record.orderNo || ''}`.trim())
  router.push({ name: 'sales-orders-detail', params: { id: record.orderId } })
}

function openDelivery(record) {
  if (!record?.deliveryId) return
  const path = `/sales/delivery/${record.deliveryId}`
  openTab(path, `发货单 ${record.deliveryCode || ''}`.trim())
  router.push({ name: 'sales-delivery-detail', params: { id: record.deliveryId } })
}

/** 出库单号蓝链 → 出库单详情 */
function openOutbound(link) {
  const id = link?.id
  if (!id) return
  const path = `/inventory/outbound/${id}`
  openTab(path, link.docNo ? `出库单 ${link.docNo}` : '出库单详情')
  router.push({ name: 'inventory-outbound-detail', params: { id } })
}

/** 带入销售订单打开申请发货表单（与销售订单列表「发货」同口径） */
function goApplyDelivery(record) {
  if (!record?.orderId) {
    message.warning('未找到关联销售订单')
    return
  }
  const order = salesOrderState.orders.find((o) => o.id === record.orderId)
  if (!order) {
    message.warning('未找到关联销售订单')
    return
  }
  if (normalizeSalesOrderProgressStatus(order.progressStatus) !== SALES_ORDER_STATUS.IN_PROGRESS) {
    message.warning('仅「进行中」的销售订单可申请发货')
    return
  }
  const block = getPendingPriceChangeDeliveryBlock(order.id)
  if (block) {
    message.warning(block)
    return
  }
  openCreateTab(router, openTab, {
    path: '/sales/delivery/new',
    title: `新增发货单 ${order.orderNo || ''}`.trim(),
    query: { salesOrderId: order.id },
  })
}

onMounted(() => {
  // 确保销售订单上的发货申请已同步进发货台账
  syncFromSalesOrders()
})
</script>

<style lang="less" scoped>
.pending-ship-page {
  margin: -12px;
  padding: 12px;
  background: var(--page-bg, #f0f2f5);
  min-height: calc(var(--vh-z, 100vh) - 112px);
}

.io-stat-row {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 8px;
}

.io-stat-card {
  flex: 1 1 180px;
  min-width: 160px;
  padding: 16px 20px;
  background: var(--card-bg, #fff);
  border: 1px solid var(--divider, #e5e6eb);
  border-radius: 6px;
  cursor: pointer;
  transition: transform 0.15s ease;
}

.io-stat-card:hover {
  transform: translateY(-1px);
}

.io-stat-label,
.io-stat-extra {
  font-size: 12px;
  color: var(--text-3, #86909c);
}

.io-stat-value {
  margin: 4px 0;
  font-size: 20px;
  font-weight: 600;
  line-height: 28px;
  color: var(--primary, #1677ff);
}

.io-tabs-wrap {
  margin-bottom: 8px;
}

.filter-card,
.table-card {
  background: #fff;
  border-radius: 6px;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.05);
}

.filter-card {
  padding: 12px 16px;
  margin-bottom: 8px;
}

.toolbar-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 8px;
  flex-wrap: wrap;
  gap: 8px;
}

.toolbar-hint {
  font-size: 12px;
  color: var(--text-3, #86909c);
}

.table-card {
  padding: 8px 12px 12px;
}

.link-code {
  color: #1677ff;
  cursor: pointer;

  &:hover {
    color: #4096ff;
  }
}

/* 发货状态 Tag 与单号同一行 */
.delivery-code-cell {
  display: inline-flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 4px;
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
