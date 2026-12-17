<template>
  <div class="delivery-management-page">
    <DeliveryStatsPanel />

    <div class="filter-card">
      <a-form :model="filters" layout="inline" class="filter-form horizontal-form">
        <ListFilterBar
          storage-key="delivery-management-filter-v1"
          :field-defs="filterFieldDefs"
          :filters="filters"
          search-text="搜索"
          reset-text="清空"
          @search="handleSearch"
          @reset="handleReset"
        >
          <template #deliveryCode>
            <a-form-item label="发货单号">
              <a-input
                v-model:value="filters.deliveryCode"
                allow-clear
                placeholder="请输入"
                size="small"
              />
            </a-form-item>
          </template>
          <template #sourceOrderNo>
            <a-form-item label="源单号">
              <a-input
                v-model:value="filters.sourceOrderNo"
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
          <template #deliveryStatus>
            <a-form-item label="发货状态">
              <a-select
                v-model:value="filters.deliveryStatus"
                allow-clear
                placeholder="请选择"
                size="small"
                :options="deliveryStatusOpts"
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
          <template #documentDateRange>
            <a-form-item label="单据日期">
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
      <a-space wrap>
        <a-button type="primary" size="small" @click="openCreate">
          <PlusOutlined />
          新增
        </a-button>
        <a-dropdown>
          <a-button size="small">
            批量打印
            <DownOutlined />
          </a-button>
          <template #overlay>
            <a-menu @click="onPrintMenuClick">
              <a-menu-item key="打印发货单">打印发货单明细</a-menu-item>
            </a-menu>
          </template>
        </a-dropdown>
        <a-button size="small" :disabled="!canGenerateOutbound" @click="handleGenerateOutbound">
          生成出库单
        </a-button>
        <a-dropdown>
          <a-button size="small">
            批量操作
            <DownOutlined />
          </a-button>
          <template #overlay>
            <a-menu @click="onBatchMenu">
              <a-menu-item key="export">导出 Excel</a-menu-item>
            </a-menu>
          </template>
        </a-dropdown>
        <a-button size="small" @click="handleRefresh">
          <ReloadOutlined />
          刷新
        </a-button>
      </a-space>
      <a-space :size="8" class="toolbar-icons">
        <a-radio-group v-model:value="listViewMode" size="small" button-style="solid">
          <a-radio-button value="order">单据视图</a-radio-button>
          <a-radio-button value="line">明细视图</a-radio-button>
        </a-radio-group>
        <a-popover
          v-model:open="defaultViewPopoverOpen"
          trigger="click"
          placement="bottomRight"
          overlay-class-name="delivery-default-view-popover"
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
        <TableColumnSettingButton @click="activeColumnDrawerOpen = true" />
      </a-space>
    </div>

    <a-alert type="info" show-icon class="selection-bar" :banner="false">
      <template #message>
        <span v-if="listViewMode === 'order'">
          当前表格已选择 <strong>{{ selectedRowKeys.length }}</strong> 项
          <a-button type="link" size="small" @click="selectedRowKeys = []">清空</a-button>
          共计 {{ filteredList.length }} 条发货单。
        </span>
        <span v-else>
          当前表格已选择 <strong>{{ selectedDeliveryIds.length }}</strong> 张发货单（含
          {{ selectedRowKeys.length }} 条明细）
          <a-button type="link" size="small" @click="selectedRowKeys = []">清空</a-button>
          共计 {{ filteredLineRows.length }} 条明细，发货数量合计：{{
            formatOutboundQtyInt(lineSummary.shipQty)
          }}。
        </span>
      </template>
    </a-alert>

    <!-- 单据视图 -->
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
          <template v-else-if="column.key === 'deliveryStatus'">
            <a-tag :color="deliveryStatusColor(record.deliveryStatus)">
              {{ record.deliveryStatus }}
            </a-tag>
          </template>
          <template v-else-if="column.key === 'deliveryCode'">
            <a class="link-code" @click="openDetail(record)">{{ record.deliveryCode }}</a>
          </template>
          <template v-else-if="column.key === 'outboundOrderNo'">
            <a
              v-if="resolveOutboundOrderId(record)"
              class="link-code"
              @click="openOutboundDetail(record)"
            >
              {{ resolveOutboundOrderNo(record) }}
            </a>
            <span v-else>{{ resolveOutboundOrderNo(record) || '—' }}</span>
          </template>
          <template v-else-if="column.key === 'applyShipQty'">
            {{ formatOutboundQtyInt(record.applyShipQty) }}
          </template>
          <template v-else-if="column.key === 'actualOutboundQty'">
            {{ formatOutboundQtyInt(record.actualOutboundQty) }}
          </template>
          <template v-else-if="column.key === 'shipWeight'">
            {{ formatShipWeight(record.shipWeight) }}
          </template>
          <template v-else-if="column.key === 'freightAmount'">
            {{ formatAmountExTax(record.freightAmount) }}
          </template>
          <template v-else-if="column.key === 'totalAmountInTax'">
            {{ formatAmountExTax(record.totalAmountInTax) }}
          </template>
          <template v-else-if="column.key === 'totalAmountExTax'">
            {{ formatAmountExTax(record.totalAmountExTax) }}
          </template>
          <template v-else-if="column.key === 'action'">
            <a-space :size="0">
              <a-button
                v-if="canGenerateOutboundForRow(record)"
                type="link"
                size="small"
                @click="handleGenerateOutboundForRow(record)"
              >
                生成出库单
              </a-button>
              <a-button
                v-if="canEditDeliveryOrder(record)"
                type="link"
                size="small"
                @click="openEdit(record)"
              >
                编辑
              </a-button>
              <a-button
                v-if="canDeleteDeliveryOrder(record)"
                type="link"
                size="small"
                danger
                @click="confirmDelete(record)"
              >
                删除
              </a-button>
              <a-button
                v-if="canUploadReturnReceipt(record)"
                type="link"
                size="small"
                @click="openReturnReceipt(record)"
              >
                上传回货单
              </a-button>
              <span
                v-if="
                  !canGenerateOutboundForRow(record) &&
                  !canEditDeliveryOrder(record) &&
                  !canDeleteDeliveryOrder(record) &&
                  !canUploadReturnReceipt(record)
                "
                class="action-muted"
              >
                —
              </span>
            </a-space>
          </template>
          <template v-else>
            {{ record[column.dataIndex] ?? '—' }}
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

    <!-- 明细视图 -->
    <div v-else class="table-card">
      <a-table
        :columns="mergedLineDisplayColumns"
        :data-source="pagedLineRows"
        row-key="id"
        size="small"
        bordered
        :scroll="{ x: lineTableScrollX }"
        :pagination="false"
        :row-selection="rowSelection"
      >
        <template #bodyCell="{ column, record, index }">
          <template v-if="column.key === 'index'">{{ rowIndex(index) }}</template>
          <template v-else-if="column.key === 'deliveryStatus'">
            <a-tag :color="deliveryStatusColor(record.deliveryStatus)">
              {{ record.deliveryStatus || '—' }}
            </a-tag>
          </template>
          <template v-else-if="column.key === 'lineShipStatus'">
            <a-space :size="4" wrap>
              <a-tag :color="deliveryStatusColor(record.lineShipStatus)">
                {{ record.lineShipStatus || '未发货' }}
              </a-tag>
              <a-tag :color="salesOutboundStatusColor(record.lineOutboundStatus)">
                {{ record.lineOutboundStatus || '未出库' }}
              </a-tag>
            </a-space>
          </template>
          <template v-else-if="column.key === 'deliveryCode'">
            <a class="link-code" @click="openDetailFromLine(record)">{{ record.deliveryCode }}</a>
          </template>
          <template v-else-if="column.key === 'outboundOrderNo'">
            <a
              v-if="resolveOutboundOrderId(record)"
              class="link-code"
              @click="openOutboundDetail(record)"
            >
              {{ resolveOutboundOrderNo(record) }}
            </a>
            <span v-else>{{ resolveOutboundOrderNo(record) || '—' }}</span>
          </template>
          <template v-else-if="column.key === 'pricingMode'">
            <a-tag
              :color="
                record.pricingMode === 'content'
                  ? 'purple'
                  : record.pricingMode === 'manual'
                    ? 'blue'
                    : 'default'
              "
            >
              {{ pricingModeLabel(record) }}
            </a-tag>
          </template>
          <template v-else-if="column.key === 'priceTier'">
            <span :title="priceTierOrContentText(record) || undefined">{{
              priceTierOrContentText(record) || '—'
            }}</span>
          </template>
          <template v-else-if="column.key === 'packSpec'">
            {{ record.packSpecText || record.packSpecName || '散装' }}
          </template>
          <template v-else-if="column.key === 'orderQty'">
            {{ formatDeliveryShipQtyWithUnit(record.orderQty, record.unit) }}
          </template>
          <template v-else-if="column.key === 'shipQty'">
            {{ formatDeliveryShipQtyWithUnit(record.shipQty, record.unit) }}
          </template>
          <template v-else-if="column.key === 'unitPriceExTax'">
            {{ formatDeliveryLineMoney(record.unitPriceExTax) }}
          </template>
          <template v-else-if="column.key === 'unitPriceInTax'">
            {{ formatDeliveryLineMoney(record.unitPriceInTax) }}
          </template>
          <template v-else-if="column.key === 'deliveryAmountExTax'">
            {{ formatDeliveryLineMoney(record.deliveryAmountExTax) }}
          </template>
          <template v-else-if="column.key === 'deliveryAmountInTax'">
            {{ formatDeliveryLineMoney(record.deliveryAmountInTax) }}
          </template>
          <template v-else-if="column.key === 'applyShipQty'">
            {{ formatOutboundQtyInt(record.applyShipQty) }}
          </template>
          <template v-else-if="column.key === 'actualOutboundQty'">
            {{ formatOutboundQtyInt(record.actualOutboundQty) }}
          </template>
          <template v-else-if="column.key === 'shipWeight'">
            {{ formatShipWeight(record.shipWeight) }}
          </template>
          <template v-else-if="column.key === 'freightAmount'">
            {{ formatAmountExTax(record.freightAmount) }}
          </template>
          <template v-else-if="column.key === 'totalAmountInTax'">
            {{ formatAmountExTax(record.totalAmountInTax) }}
          </template>
          <template v-else-if="column.key === 'totalAmountExTax'">
            {{ formatAmountExTax(record.totalAmountExTax) }}
          </template>
          <template v-else-if="column.key === 'action'">
            <template v-if="resolveDeliveryFromLine(record)">
              <a-space :size="0">
                <a-button
                  v-if="canGenerateOutboundForRow(resolveDeliveryFromLine(record))"
                  type="link"
                  size="small"
                  @click="handleGenerateOutboundForRow(resolveDeliveryFromLine(record))"
                >
                  生成出库单
                </a-button>
                <a-button
                  v-if="canEditDeliveryOrder(resolveDeliveryFromLine(record))"
                  type="link"
                  size="small"
                  @click="openEdit(resolveDeliveryFromLine(record))"
                >
                  编辑
                </a-button>
                <a-button
                  v-if="canDeleteDeliveryOrder(resolveDeliveryFromLine(record))"
                  type="link"
                  size="small"
                  danger
                  @click="confirmDelete(resolveDeliveryFromLine(record))"
                >
                  删除
                </a-button>
                <a-button
                  v-if="canUploadReturnReceipt(resolveDeliveryFromLine(record))"
                  type="link"
                  size="small"
                  @click="openReturnReceipt(resolveDeliveryFromLine(record))"
                >
                  上传回货单
                </a-button>
                <span
                  v-if="
                    !canGenerateOutboundForRow(resolveDeliveryFromLine(record)) &&
                    !canEditDeliveryOrder(resolveDeliveryFromLine(record)) &&
                    !canDeleteDeliveryOrder(resolveDeliveryFromLine(record)) &&
                    !canUploadReturnReceipt(resolveDeliveryFromLine(record))
                  "
                  class="action-muted"
                >
                  —
                </span>
              </a-space>
            </template>
            <span v-else class="action-muted">—</span>
          </template>
          <template v-else>
            {{ displayLineCell(record, column) }}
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

    <ExportExcelModal
      v-model:open="exportModalOpen"
      v-model:settings="activeExportFieldSettings"
      :default-settings="activeDefaultExportFieldSettings"
      :filtered-count="activeExportFilteredCount"
      :selected-count="activeExportSelectedCount"
      @export="doActiveExport"
    />

    <DeliveryOrderPrintModal v-model:open="printModalOpen" :delivery-orders="printOrders" />
    <DeliveryReturnReceiptModal v-model:open="returnReceiptOpen" :order="returnReceiptTarget" />
  </div>
</template>

<script>
export default { name: 'DeliveryManagementView' }
</script>

<script setup>
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { Modal, message } from 'ant-design-vue'
import { ReloadOutlined, PlusOutlined, DownOutlined, PushpinOutlined } from '@ant-design/icons-vue'
import ListFilterBar from '@/components/ListFilterBar.vue'
import { useTabs } from '@/composables/useTabs'
import { customerOptions, salespersonOptions } from '@/mock/salesOrderOptions'
import {
  deliveryOrderState,
  syncFromSalesOrders,
  refreshOutboundQtyAll,
  deleteDeliveryOrder,
  generateOutboundForDelivery,
  canEditDeliveryOrder,
  canDeleteDeliveryOrder,
  canUploadReturnReceipt,
} from '@/store/deliveryOrderStore'
import { hasLinkedSalesOutbound, listLinkedSalesOutbounds } from '@/utils/deliveryOutbound'
import { outboundState } from '@/store/outboundStore'
import {
  filterDeliveryOrders,
  deliveryStatusColor,
  formatOutboundQtyInt,
  formatShipWeight,
  formatAmountExTax,
  DELIVERY_STATUS_OPTIONS,
} from '@/utils/deliveryOrder'
import {
  flattenDeliveryOrderLines,
  filterDeliveryOrderLines,
  compareDeliveryOrderLinesDefault,
  buildDeliveryOrderLineRowSpans,
  DELIVERY_LINE_ORDER_MERGE_KEYS,
  formatDeliveryShipQtyWithUnit,
  formatDeliveryLineMoney,
} from '@/utils/deliveryOrderLineList'
import {
  formatPriceTierOrContentCell,
  PRICE_TIER_CONTENT_COLUMN_TITLE,
  SALES_PRICING_MODE_OPTIONS,
} from '@/utils/salesContentPricing'
import { salesOutboundStatusColor } from '@/utils/salesOrderLineList'
import DeliveryStatsPanel from './components/DeliveryStatsPanel.vue'
import DeliveryOrderPrintModal from './components/DeliveryOrderPrintModal.vue'
import DeliveryReturnReceiptModal from './components/DeliveryReturnReceiptModal.vue'
import TableColumnSettingDrawer from '@/components/TableColumnSettingDrawer.vue'
import TableColumnSettingButton from '@/components/TableColumnSettingButton.vue'
import ExportExcelModal from '@/components/ExportExcelModal.vue'
import { useTableColumnSettings } from '@/composables/useTableColumnSettings'
import { useListExport } from '@/composables/useListExport'
import { deliveryExportFields } from '@/utils/exportFields/deliveryExport'
import { deliveryLineExportFields } from '@/utils/exportFields/deliveryLineExport'
import { openCreateTab } from '@/utils/openCreateTab'
import { findCreatePageByListPath } from '@/config/createPages'

const router = useRouter()
const { openTab } = useTabs()

const LIST_VIEW_STORAGE_KEY = 'i_doms_delivery_list_view_default'

function normalizeListViewMode(mode) {
  if (mode === 'order' || mode === 'line') return mode
  return 'line'
}

function loadDefaultListViewMode() {
  try {
    const raw = localStorage.getItem(LIST_VIEW_STORAGE_KEY)
    if (raw === 'order' || raw === 'line') return raw
  } catch {
    /* ignore */
  }
  return 'line'
}

const defaultListViewMode = ref(loadDefaultListViewMode())
const listViewMode = ref(defaultListViewMode.value)
const defaultViewPopoverOpen = ref(false)

const deliveryStatusOpts = DELIVERY_STATUS_OPTIONS.map((v) => ({ label: v, value: v }))

const filters = reactive({
  deliveryCode: '',
  sourceOrderNo: '',
  customerName: undefined,
  salesperson: undefined,
  deliveryStatus: undefined,
  productName: '',
  productCode: '',
  documentDateRange: null,
})

const filterFieldDefs = [
  { key: 'deliveryCode', label: '发货单号', clearTo: '' },
  { key: 'sourceOrderNo', label: '源单号', clearTo: '' },
  { key: 'customerName', label: '客户名称', clearTo: undefined },
  { key: 'salesperson', label: '业务员', clearTo: undefined },
  { key: 'deliveryStatus', label: '发货状态', clearTo: undefined },
  { key: 'productName', label: '产品名称', clearTo: '' },
  { key: 'productCode', label: '产品编码', clearTo: '' },
  { key: 'documentDateRange', label: '单据日期', clearTo: null },
]

const appliedFilters = ref({ ...filters })
const pagination = reactive({ current: 1, pageSize: 10 })
const selectedRowKeys = ref([])
const printModalOpen = ref(false)
const printOrders = ref([])
const returnReceiptOpen = ref(false)
const returnReceiptTarget = ref(null)

watch(listViewMode, () => {
  selectedRowKeys.value = []
  pagination.current = 1
})

function onDefaultListViewChange(e) {
  const mode = normalizeListViewMode(e?.target?.value)
  defaultListViewMode.value = mode
  try {
    localStorage.setItem(LIST_VIEW_STORAGE_KEY, mode)
  } catch {
    /* ignore */
  }
  message.success(mode === 'line' ? '已设默认：明细视图' : '已设默认：单据视图')
  defaultViewPopoverOpen.value = false
}

const customerOpts = customerOptions.map((c) => ({ label: c.label, value: c.value }))
const salespersonOpts = salespersonOptions.map((v) => ({ label: v, value: v }))

const baseColumns = [
  { title: '序号', key: 'index', width: 56, fixed: 'left' },
  { title: '发货状态', key: 'deliveryStatus', width: 96, fixed: 'left' },
  { title: '发货单号', key: 'deliveryCode', dataIndex: 'deliveryCode', width: 140, fixed: 'left' },
  { title: '源单号', dataIndex: 'sourceOrderNo', width: 140, ellipsis: true },
  {
    title: '出库单号',
    key: 'outboundOrderNo',
    dataIndex: 'outboundOrderNo',
    width: 140,
    ellipsis: true,
  },
  { title: '客户', dataIndex: 'customerName', width: 140, ellipsis: true },
  { title: '申请发货数量', key: 'applyShipQty', width: 110, align: 'right' },
  { title: '实际出库数量', key: 'actualOutboundQty', width: 110, align: 'right' },
  { title: '发货重量', key: 'shipWeight', width: 96, align: 'right' },
  { title: '发货总额（含税）', key: 'totalAmountInTax', width: 124, align: 'right' },
  { title: '发货总额（不含税）', key: 'totalAmountExTax', width: 140, align: 'right' },
  { title: '交货方式', dataIndex: 'shipmentMethod', width: 88 },
  { title: '物流单号', dataIndex: 'logisticsNo', width: 130, ellipsis: true },
  { title: '运费', key: 'freightAmount', width: 96, align: 'right' },
  { title: '客户联系人', dataIndex: 'contactPerson', width: 100 },
  { title: '联系方式', dataIndex: 'contactPhone', width: 120 },
  { title: '交货地址', dataIndex: 'deliveryAddress', width: 180, ellipsis: true },
  { title: '司机姓名', dataIndex: 'driverName', width: 90 },
  { title: '司机联系方式', dataIndex: 'driverPhone', width: 120 },
  { title: '车牌号', dataIndex: 'plateNo', width: 100 },
  { title: '创建人', dataIndex: 'creator', width: 90 },
  { title: '创建时间', dataIndex: 'createdAt', width: 150 },
  { title: '操作人', dataIndex: 'operator', width: 90 },
  { title: '操作时间', dataIndex: 'operatedAt', width: 150 },
  { title: '操作', key: 'action', width: 260, fixed: 'right' },
]

const lineBaseColumns = [
  { title: '序号', key: 'index', width: 56, align: 'center', fixed: 'left' },
  { title: '发货状态', key: 'deliveryStatus', width: 96, fixed: 'left' },
  { title: '发货单号', key: 'deliveryCode', dataIndex: 'deliveryCode', width: 140, fixed: 'left' },
  { title: '源单号', key: 'sourceOrderNo', dataIndex: 'sourceOrderNo', width: 140, ellipsis: true },
  {
    title: '出库单号',
    key: 'outboundOrderNo',
    dataIndex: 'outboundOrderNo',
    width: 140,
    ellipsis: true,
  },
  { title: '客户', key: 'customerName', dataIndex: 'customerName', width: 140, ellipsis: true },
  { title: '行发货状态', key: 'lineShipStatus', width: 168 },
  { title: '产品名称', key: 'productName', dataIndex: 'productName', width: 140, ellipsis: true },
  { title: '产品编码', key: 'productCode', dataIndex: 'productCode', width: 120, ellipsis: true },
  { title: '规格', key: 'specModel', dataIndex: 'specModel', width: 100, ellipsis: true },
  { title: '变体属性', key: 'variantAttr', dataIndex: 'variantAttr', width: 140, ellipsis: true },
  { title: '计价方式', key: 'pricingMode', width: 110, align: 'center' },
  {
    title: PRICE_TIER_CONTENT_COLUMN_TITLE,
    key: 'priceTier',
    width: 220,
    ellipsis: true,
  },
  { title: '包装规格', key: 'packSpec', dataIndex: 'packSpecText', width: 120, ellipsis: true },
  { title: '订单数量', key: 'orderQty', width: 110, align: 'right' },
  { title: '本次发货数量', key: 'shipQty', width: 120, align: 'right' },
  { title: '本次发货单价（不含税）', key: 'unitPriceExTax', width: 148, align: 'right' },
  { title: '本次发货单价（含税）', key: 'unitPriceInTax', width: 136, align: 'right' },
  { title: '出库仓库', key: 'shipWarehouse', dataIndex: 'shipWarehouse', width: 120 },
  { title: '发货总额（不含税）', key: 'deliveryAmountExTax', width: 148, align: 'right' },
  { title: '发货总额（含税）', key: 'deliveryAmountInTax', width: 148, align: 'right' },
  { title: '申请发货数量', key: 'applyShipQty', width: 110, align: 'right' },
  { title: '实际出库数量', key: 'actualOutboundQty', width: 110, align: 'right' },
  { title: '发货重量', key: 'shipWeight', width: 96, align: 'right' },
  { title: '单据发货总额（含税）', key: 'totalAmountInTax', width: 148, align: 'right' },
  { title: '单据发货总额（不含税）', key: 'totalAmountExTax', width: 160, align: 'right' },
  { title: '交货方式', key: 'shipmentMethod', dataIndex: 'shipmentMethod', width: 88 },
  { title: '物流单号', key: 'logisticsNo', dataIndex: 'logisticsNo', width: 130, ellipsis: true },
  { title: '运费', key: 'freightAmount', width: 96, align: 'right' },
  { title: '客户联系人', key: 'contactPerson', dataIndex: 'contactPerson', width: 100 },
  { title: '联系方式', key: 'contactPhone', dataIndex: 'contactPhone', width: 120 },
  {
    title: '交货地址',
    key: 'deliveryAddress',
    dataIndex: 'deliveryAddress',
    width: 180,
    ellipsis: true,
  },
  { title: '司机姓名', key: 'driverName', dataIndex: 'driverName', width: 90 },
  { title: '司机联系方式', key: 'driverPhone', dataIndex: 'driverPhone', width: 120 },
  { title: '车牌号', key: 'plateNo', dataIndex: 'plateNo', width: 100 },
  { title: '行备注', key: 'lineRemark', dataIndex: 'lineRemark', width: 120, ellipsis: true },
  { title: '业务员', key: 'salesperson', dataIndex: 'salesperson', width: 90 },
  { title: '创建人', key: 'creator', dataIndex: 'creator', width: 90 },
  { title: '创建时间', key: 'createdAt', dataIndex: 'createdAt', width: 150 },
  { title: '操作人', key: 'operator', dataIndex: 'operator', width: 90 },
  { title: '操作时间', key: 'operatedAt', dataIndex: 'operatedAt', width: 150 },
  { title: '操作', key: 'action', width: 260, fixed: 'right' },
]

const { columnSettings, columnDrawerOpen, displayColumns, tableScrollX, defaultColumnSettings } =
  useTableColumnSettings('delivery-list', baseColumns)

const {
  columnSettings: lineColumnSettings,
  columnDrawerOpen: lineColumnDrawerOpen,
  displayColumns: lineDisplayColumns,
  tableScrollX: lineTableScrollX,
  defaultColumnSettings: defaultLineColumnSettings,
} = useTableColumnSettings('delivery-list-line-v2', lineBaseColumns, {
  minScrollX: 3200,
  defaultHiddenKeys: [
    'variantAttr',
    'unitPriceExTax',
    'deliveryAmountExTax',
    'applyShipQty',
    'actualOutboundQty',
    'shipWeight',
    'totalAmountExTax',
    'contactPerson',
    'contactPhone',
    'deliveryAddress',
    'driverName',
    'driverPhone',
    'plateNo',
    'operator',
    'operatedAt',
  ],
})

const activeColumnDrawerOpen = computed({
  get: () => (listViewMode.value === 'order' ? columnDrawerOpen.value : lineColumnDrawerOpen.value),
  set: (open) => {
    if (listViewMode.value === 'order') columnDrawerOpen.value = open
    else lineColumnDrawerOpen.value = open
  },
})

const orderExport = useListExport({
  storageKey: 'delivery-list',
  fieldDefinitions: deliveryExportFields,
  getFilteredRows: () => filteredList.value,
  getSelectedRows: () =>
    deliveryOrderState.orders.filter((o) => selectedDeliveryIds.value.includes(o.id)),
  fileNamePrefix: '发货管理',
})

const lineExport = useListExport({
  storageKey: 'delivery-line-list',
  fieldDefinitions: deliveryLineExportFields,
  getFilteredRows: () => filteredLineRows.value,
  getSelectedRows: () =>
    filteredLineRows.value.filter((row) => selectedDeliveryIds.value.includes(row.deliveryId)),
  fileNamePrefix: '发货明细',
})

const exportModalOpen = computed({
  get: () =>
    listViewMode.value === 'order'
      ? orderExport.exportModalOpen.value
      : lineExport.exportModalOpen.value,
  set: (open) => {
    if (listViewMode.value === 'order') orderExport.exportModalOpen.value = open
    else lineExport.exportModalOpen.value = open
  },
})

const activeExportFieldSettings = computed({
  get: () =>
    listViewMode.value === 'order'
      ? orderExport.exportFieldSettings.value
      : lineExport.exportFieldSettings.value,
  set: (settings) => {
    if (listViewMode.value === 'order') orderExport.exportFieldSettings.value = settings
    else lineExport.exportFieldSettings.value = settings
  },
})

const activeDefaultExportFieldSettings = computed(() =>
  listViewMode.value === 'order'
    ? orderExport.defaultExportFieldSettings
    : lineExport.defaultExportFieldSettings,
)

const activeExportFilteredCount = computed(() =>
  listViewMode.value === 'order' ? filteredList.value.length : filteredLineRows.value.length,
)

const activeExportSelectedCount = computed(() => {
  if (listViewMode.value === 'order') return selectedDeliveryIds.value.length
  return filteredLineRows.value.filter((row) => selectedDeliveryIds.value.includes(row.deliveryId))
    .length
})

function openExportModal() {
  if (listViewMode.value === 'order') orderExport.openExportModal()
  else lineExport.openExportModal()
}

function doActiveExport(payload) {
  if (listViewMode.value === 'order') return orderExport.doExport(payload)
  return lineExport.doExport(payload)
}

function normalizeAppliedFilters() {
  const f = { ...appliedFilters.value }
  if (f.documentDateRange?.length === 2) {
    f.documentDateRange = [
      f.documentDateRange[0].format
        ? f.documentDateRange[0].format('YYYY-MM-DD')
        : f.documentDateRange[0],
      f.documentDateRange[1].format
        ? f.documentDateRange[1].format('YYYY-MM-DD')
        : f.documentDateRange[1],
    ]
  } else {
    f.documentDateRange = null
  }
  return f
}

const filteredList = computed(() => {
  void deliveryOrderState.orders
  void outboundState.orders
  return filterDeliveryOrders(deliveryOrderState.orders, normalizeAppliedFilters())
})

const pagedList = computed(() => {
  const start = (pagination.current - 1) * pagination.pageSize
  return filteredList.value.slice(start, start + pagination.pageSize)
})

const allLineRows = computed(() => {
  void deliveryOrderState.orders
  void outboundState.orders
  return flattenDeliveryOrderLines(deliveryOrderState.orders)
})

const filteredLineRows = computed(() => {
  return [...filterDeliveryOrderLines(allLineRows.value, normalizeAppliedFilters())].sort(
    compareDeliveryOrderLinesDefault,
  )
})

const pagedLineRows = computed(() => {
  const start = (pagination.current - 1) * pagination.pageSize
  return filteredLineRows.value.slice(start, start + pagination.pageSize)
})

const pageLineOrderRowSpans = computed(() => buildDeliveryOrderLineRowSpans(pagedLineRows.value))
const lineOrderMergeKeySet = new Set(DELIVERY_LINE_ORDER_MERGE_KEYS)

const mergedLineDisplayColumns = computed(() =>
  lineDisplayColumns.value.map((col) => {
    if (!lineOrderMergeKeySet.has(col.key)) return col
    return {
      ...col,
      customCell: (_record, index) => ({
        rowSpan: pageLineOrderRowSpans.value[index] ?? 1,
        style: { verticalAlign: 'middle' },
      }),
    }
  }),
)

const lineSummary = computed(() => ({
  shipQty: filteredLineRows.value.reduce((s, r) => s + (Number(r.shipQty) || 0), 0),
}))

const selectedDeliveryIds = computed(() => {
  if (listViewMode.value === 'order') return selectedRowKeys.value
  const ids = []
  const seen = new Set()
  for (const key of selectedRowKeys.value) {
    const row = filteredLineRows.value.find((r) => r.id === key)
    const deliveryId = row?.deliveryId
    if (!deliveryId || seen.has(deliveryId)) continue
    seen.add(deliveryId)
    ids.push(deliveryId)
  }
  return ids
})

const selectedRecords = computed(() =>
  deliveryOrderState.orders.filter((o) => selectedDeliveryIds.value.includes(o.id)),
)

const canGenerateOutbound = computed(() => {
  if (selectedDeliveryIds.value.length !== 1) return false
  const row = selectedRecords.value[0]
  return row?.deliveryStatus === '待发货' && !hasLinkedSalesOutbound(row)
})

function lineIdsOfDelivery(deliveryId) {
  if (!deliveryId) return []
  return filteredLineRows.value.filter((r) => r.deliveryId === deliveryId).map((r) => r.id)
}

const rowSelection = computed(() => {
  if (listViewMode.value === 'order') {
    return {
      selectedRowKeys: selectedRowKeys.value,
      onChange: (keys) => {
        selectedRowKeys.value = keys
      },
    }
  }
  return {
    selectedRowKeys: selectedRowKeys.value,
    onSelect: (record, selected) => {
      const ids = lineIdsOfDelivery(record?.deliveryId)
      if (!ids.length) return
      if (selected) {
        selectedRowKeys.value = [...new Set([...selectedRowKeys.value, ...ids])]
      } else {
        const drop = new Set(ids)
        selectedRowKeys.value = selectedRowKeys.value.filter((k) => !drop.has(k))
      }
    },
    onSelectAll: (selected) => {
      const pageIds = pagedLineRows.value.map((r) => r.id)
      if (selected) {
        selectedRowKeys.value = [...new Set([...selectedRowKeys.value, ...pageIds])]
      } else {
        const drop = new Set(pageIds)
        selectedRowKeys.value = selectedRowKeys.value.filter((k) => !drop.has(k))
      }
    },
    renderCell: (_checked, _record, index, originNode) => ({
      children: originNode,
      props: {
        rowSpan: pageLineOrderRowSpans.value[index] ?? 1,
        style: { verticalAlign: 'middle' },
      },
    }),
  }
})

onMounted(() => {
  syncFromSalesOrders()
})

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
}

function handleRefresh() {
  syncFromSalesOrders()
  refreshOutboundQtyAll()
  message.success('已刷新')
}

function openCreate() {
  const page = findCreatePageByListPath('/sales/delivery')
  if (!page) return
  openCreateTab(router, openTab, { path: page.newPath, title: page.title })
}

function resolveDeliveryFromLine(record) {
  if (!record?.deliveryId) return null
  return deliveryOrderState.orders.find((o) => o.id === record.deliveryId) || null
}

function pricingModeLabel(record) {
  const mode = record?.pricingMode
  return SALES_PRICING_MODE_OPTIONS.find((o) => o.value === mode)?.label || '按档次一口价'
}

function priceTierOrContentText(record) {
  const text = formatPriceTierOrContentCell(record)
  return text && text !== '—' ? text : ''
}

function displayLineCell(record, column) {
  const val = column.dataIndex ? record[column.dataIndex] : record[column.key]
  return val !== undefined && val !== null && String(val).trim() !== '' ? val : '—'
}

function openEdit(record) {
  if (!canEditDeliveryOrder(record)) {
    message.warning('当前状态不可编辑')
    return
  }
  if (!record?.id) return
  openCreateTab(router, openTab, {
    path: `/sales/delivery/${record.id}/edit`,
    title: `编辑发货单 ${record.deliveryCode || ''}`.trim(),
  })
}

function openReturnReceipt(record) {
  if (!canUploadReturnReceipt(record)) {
    message.warning('仅已发货或已收货的发货单可上传回货单')
    return
  }
  returnReceiptTarget.value = record
  returnReceiptOpen.value = true
}

function canGenerateOutboundForRow(row) {
  return row?.deliveryStatus === '待发货' && !hasLinkedSalesOutbound(row)
}

function handleGenerateOutboundForRow(record) {
  if (!canGenerateOutboundForRow(record)) {
    message.warning('仅待发货且未关联出库单时可生成出库单')
    return
  }
  const res = generateOutboundForDelivery(record.id)
  if (!res.ok) {
    message.warning(res.message)
    return
  }
  const n = res.orders?.length || (res.outbound ? 1 : 0)
  message.success(n > 1 ? `已按仓库生成 ${n} 张销售出库单` : '已生成销售出库单')
  refreshOutboundQtyAll()
}

function handleGenerateOutbound() {
  const id = selectedDeliveryIds.value[0]
  const res = generateOutboundForDelivery(id)
  if (!res.ok) {
    message.warning(res.message)
    return
  }
  const n = res.orders?.length || (res.outbound ? 1 : 0)
  message.success(n > 1 ? `已按仓库生成 ${n} 张销售出库单` : '已生成销售出库单')
  refreshOutboundQtyAll()
}

function confirmDelete(record) {
  if (!canDeleteDeliveryOrder(record)) {
    message.warning('仅待发货状态可删除')
    return
  }
  Modal.confirm({
    title: '确认删除',
    content: `确定删除发货单「${record.deliveryCode}」吗？`,
    okType: 'danger',
    onOk: () => {
      deleteDeliveryOrder(record.id)
      selectedRowKeys.value = selectedRowKeys.value.filter((k) => {
        if (k === record.id) return false
        if (String(k).startsWith(`${record.id}__`)) return false
        return true
      })
      message.success('已删除')
    },
  })
}

function openDetail(record) {
  const path = `/sales/delivery/${record.id}`
  openTab(path, `发货单 ${record.deliveryCode}`)
  router.push({ name: 'sales-delivery-detail', params: { id: record.id } })
}

function openDetailFromLine(record) {
  const order = resolveDeliveryFromLine(record)
  if (!order) return
  openDetail(order)
}

function resolveOutboundMeta(record) {
  if (record?.outboundOrderNo || record?.outboundOrderId) {
    return {
      id: record.outboundOrderId || '',
      docNo: record.outboundOrderNo || '',
    }
  }
  const order = record?.deliveryId ? resolveDeliveryFromLine(record) : record
  const obs = listLinkedSalesOutbounds(order || record)
  return {
    id: obs[0]?.id || '',
    docNo: obs
      .map((o) => o.docNo || o.outboundNo || '')
      .filter(Boolean)
      .join('、'),
  }
}

function resolveOutboundOrderNo(record) {
  return resolveOutboundMeta(record).docNo
}

function resolveOutboundOrderId(record) {
  return resolveOutboundMeta(record).id
}

function openOutboundDetail(record) {
  const id = resolveOutboundOrderId(record)
  if (!id) return
  const no = resolveOutboundOrderNo(record)
  const path = `/inventory/outbound/${id}`
  openTab(path, no ? `出库单 ${no}` : '出库单详情')
  router.push({ name: 'inventory-outbound-detail', params: { id } })
}

function onPrintMenuClick({ key }) {
  if (key === '打印发货单') {
    openBatchPrint()
  }
}

function openBatchPrint() {
  if (!selectedDeliveryIds.value.length) {
    message.warning('请先勾选要打印的发货单')
    return
  }
  printOrders.value = deliveryOrderState.orders.filter((o) =>
    selectedDeliveryIds.value.includes(o.id),
  )
  if (!printOrders.value.length) {
    message.warning('未找到可打印的发货单')
    return
  }
  printModalOpen.value = true
}

function onBatchMenu({ key }) {
  if (key === 'export') {
    openExportModal()
    return
  }
  message.info('批量操作功能开发中')
}
</script>

<style lang="less" scoped>
.delivery-management-page {
  margin: -12px;
  padding: 12px;
  background: var(--page-bg, #f0f2f5);
  min-height: calc(100vh - 112px);
  box-sizing: border-box;
}

.filter-card,
.table-card {
  background: #fff;
  border-radius: 8px;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.05);
}

.filter-card {
  padding: 12px 16px;
  margin-bottom: 8px;
}

.selection-bar {
  margin: 0 0 8px;
}

.toolbar-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 8px;
  flex-wrap: wrap;
}

.toolbar-icons {
  margin-left: auto;
}

.table-card {
  margin-top: 0;
  padding: 12px;
  border: 1px solid #e5e6eb;
}

.table-pagination {
  display: flex;
  justify-content: flex-end;
  padding: 12px 4px 4px;
}

.link-code {
  color: #307068;
  cursor: pointer;
}

.action-muted {
  color: rgba(0, 0, 0, 0.25);
}

.default-view-pin-btn {
  color: rgba(0, 0, 0, 0.45);

  &.is-pinned {
    color: #307068;
  }
}

.default-view-setting {
  min-width: 200px;

  .default-view-hint {
    margin-bottom: 8px;
    color: #4e5969;
    font-size: var(--fs-aux, 11px);
    line-height: 20px;
  }

  :deep(.ant-radio-wrapper) {
    margin-inline-end: 16px;
  }
}

.horizontal-form {
  width: 100%;
  :deep(.ant-form-item) {
    width: 100%;
    margin-bottom: 0;
  }
}

.filter-actions-item {
  :deep(.ant-form-item-control) {
    display: flex;
    justify-content: flex-end;
  }
}
</style>

<style lang="less">
.delivery-default-view-popover {
  .ant-popover-title {
    font-weight: 600;
  }
}
</style>
