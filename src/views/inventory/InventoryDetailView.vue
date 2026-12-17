<template>
  <div class="inventory-detail-page list-page">
    <div class="view-tabs-bar">
      <a-tabs v-model:activeKey="viewTab" class="view-tabs" :tab-bar-style="{ margin: 0 }">
        <a-tab-pane key="ledger" tab="库存台账" />
        <a-tab-pane key="batches" tab="按批次查询" />
      </a-tabs>
    </div>

    <template v-if="viewTab === 'ledger'">
      <div class="filter-card">
        <a-form :model="filters" layout="inline" class="filter-form horizontal-form">
          <ListFilterBar
            storage-key="inventory-detail-ledger-filter-v2"
            :field-defs="ledgerFilterFieldDefs"
            :filters="filters"
            search-text="搜索"
            reset-text="清空"
            @search="handleSearch"
            @reset="handleReset"
          >
            <template #locationType>
              <a-form-item label="位置类型">
                <a-select
                  v-model:value="filters.locationType"
                  allow-clear
                  placeholder="请选择"
                  size="small"
                  :options="locationTypeOpts"
                  @change="onLedgerLocationTypeChange"
                />
              </a-form-item>
            </template>
            <template #warehouse>
              <a-form-item label="位置">
                <a-select
                  v-model:value="filters.warehouse"
                  allow-clear
                  show-search
                  option-filter-prop="label"
                  :placeholder="filters.locationType === 'tank' ? '请选择储罐' : '请选择位置'"
                  size="small"
                  :options="ledgerLocationOpts"
                />
              </a-form-item>
            </template>
            <template #materialType>
              <a-form-item label="类型">
                <a-select
                  v-model:value="filters.materialType"
                  allow-clear
                  placeholder="请选择"
                  size="small"
                  :options="materialTypeOpts"
                />
              </a-form-item>
            </template>
            <template #itemCode>
              <a-form-item label="产品编码">
                <a-input
                  v-model:value="filters.itemCode"
                  allow-clear
                  placeholder="编码 / SKU / 产品族"
                  size="small"
                />
              </a-form-item>
            </template>
            <template #itemName>
              <a-form-item label="产品名称">
                <a-input
                  v-model:value="filters.itemName"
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
            <template #stockQtyMin>
              <a-form-item label="库存数量">
                <a-space :size="4">
                  <a-input-number
                    v-model:value="filters.stockQtyMin"
                    size="small"
                    placeholder="最小值"
                    :min="0"
                    style="width: 100px"
                  />
                  <span>—</span>
                  <a-input-number
                    v-model:value="filters.stockQtyMax"
                    size="small"
                    placeholder="最大值"
                    :min="0"
                    style="width: 100px"
                  />
                </a-space>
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
            <template v-else-if="column.key === 'materialType'">
              {{ record.materialType || '—' }}
            </template>
            <template v-else-if="column.key === 'variantSummary'">
              {{ record.variantSummary || '—' }}
            </template>
            <template v-else-if="column.key === 'drawingNo'">
              {{ record.drawingNo || '—' }}
            </template>
            <template v-else-if="column.key === 'stockQty'">
              {{ formatInventoryQtyWithUnit(record.stockQty, record.unit) }}
            </template>
            <template v-else-if="column.key === 'softAllocated'">
              {{ formatInventoryQtyWithUnit(record.softAllocated, record.unit) }}
            </template>
            <template v-else-if="column.key === 'availableQty'">
              {{ formatInventoryQtyWithUnit(record.availableQty, record.unit) }}
            </template>
            <template v-else-if="column.key === 'unitPrice'">
              {{ formatInventoryMoney(record.unitPrice) }}
            </template>
            <template v-else-if="column.key === 'totalAmount'">
              {{ formatInventoryMoney(record.totalAmount) }}
            </template>
            <template v-else-if="column.key === 'action'">
              <a @click="openBatchDrawer(record)">查看批次</a>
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
    </template>

    <template v-else>
      <div class="filter-card">
        <a-form :model="batchFilters" layout="inline" class="filter-form horizontal-form">
          <ListFilterBar
            storage-key="inventory-detail-batch-filter-v2"
            :field-defs="batchFilterFieldDefs"
            :filters="batchFilters"
            search-text="搜索"
            reset-text="清空"
            @search="handleBatchSearch"
            @reset="handleBatchReset"
          >
            <template #locationType>
              <a-form-item label="位置类型">
                <a-select
                  v-model:value="batchFilters.locationType"
                  allow-clear
                  placeholder="请选择"
                  size="small"
                  :options="locationTypeOpts"
                  @change="onBatchLocationTypeChange"
                />
              </a-form-item>
            </template>
            <template #salesOrderNo>
              <a-form-item label="销售订单号">
                <a-input
                  v-model:value="batchFilters.salesOrderNo"
                  allow-clear
                  placeholder="按销售单号筛选"
                  size="small"
                />
              </a-form-item>
            </template>
            <template #batchNo>
              <a-form-item label="批次号">
                <a-input
                  v-model:value="batchFilters.batchNo"
                  allow-clear
                  placeholder="批次号"
                  size="small"
                />
              </a-form-item>
            </template>
            <template #itemCode>
              <a-form-item label="产品编码">
                <a-input
                  v-model:value="batchFilters.itemCode"
                  allow-clear
                  placeholder="产品编码"
                  size="small"
                />
              </a-form-item>
            </template>
            <template #itemName>
              <a-form-item label="产品名称">
                <a-input
                  v-model:value="batchFilters.itemName"
                  allow-clear
                  placeholder="产品名称"
                  size="small"
                />
              </a-form-item>
            </template>
            <template #specModel>
              <a-form-item label="规格型号">
                <a-input
                  v-model:value="batchFilters.specModel"
                  allow-clear
                  placeholder="规格型号"
                  size="small"
                />
              </a-form-item>
            </template>
            <template #warehouse>
              <a-form-item label="位置">
                <a-select
                  v-model:value="batchFilters.warehouse"
                  allow-clear
                  show-search
                  option-filter-prop="label"
                  :placeholder="batchFilters.locationType === 'tank' ? '请选择储罐' : '请选择位置'"
                  size="small"
                  :options="batchLocationOpts"
                />
              </a-form-item>
            </template>
          </ListFilterBar>
        </a-form>
      </div>
      <div class="table-card">
        <a-table
          :columns="batchQueryColumns"
          :data-source="filteredBatchRows"
          row-key="id"
          size="small"
          bordered
          :scroll="{ x: 1200 }"
          :pagination="{ pageSize: 15 }"
        >
          <template #bodyCell="{ column, record }">
            <template v-if="column.key === 'createdAt'">
              {{ formatBatchTime(record.createdAt) }}
            </template>
            <template v-else-if="column.key === 'currentLength'">
              {{ formatInventoryQty(record.currentLength) }}
            </template>
            <template v-else-if="column.key === 'content'">
              {{ formatBatchContent(record) }}
            </template>
            <template v-else-if="column.key === 'qcAttrs'">
              {{ formatBatchQcAttrs(record) || '—' }}
            </template>
            <template v-else-if="column.key === 'unitCost'">
              {{ formatInventoryMoney(record.unitCost) }}
            </template>
          </template>
        </a-table>
      </div>
    </template>

    <a-drawer
      v-model:open="batchDrawerOpen"
      :title="batchDrawerTitle"
      v-bind="batchDrawerBind"
      :width="batchDrawerWidth"
      root-class-name="batch-view-drawer"
      destroy-on-close
      @close="softAllocDetailOpen = false"
    >
      <div v-if="batchDrawerRow" class="batch-soft-summary">
        <span
          >在库合计
          <b>{{ formatInventoryQtyWithUnit(drawerBatchStockTotal, batchDrawerRow.unit) }}</b></span
        >
        <span class="soft-sep">|</span>
        <span>
          软占用（物料级）
          <a v-if="drawerItemSoftAllocated > 0" class="soft-link" @click="openSoftAllocDetail">
            {{ formatInventoryQtyWithUnit(drawerItemSoftAllocated, batchDrawerRow.unit) }}
          </a>
          <b v-else>{{ formatInventoryQtyWithUnit(0, batchDrawerRow.unit) }}</b>
          <a-button
            v-if="drawerItemSoftAllocated > 0"
            type="link"
            size="small"
            class="soft-detail-btn"
            @click="openSoftAllocDetail"
          >
            查看占用明细
          </a-button>
        </span>
        <span class="soft-sep">|</span>
        <span
          >可用约
          <b>{{
            formatInventoryQtyWithUnit(drawerItemAvailableApprox, batchDrawerRow.unit)
          }}</b></span
        >
      </div>

      <div v-if="batchDrawerRow" class="batch-item-meta">
        <span
          >产品名称：<b>{{ drawerItemMeta.itemName }}</b></span
        >
        <span
          >规格型号：<b>{{ drawerItemMeta.specModel }}</b></span
        >
      </div>

      <a-tabs v-model:activeKey="drawerInnerTab" size="small" class="batch-drawer-tabs">
        <a-tab-pane key="batches" tab="批次明细">
          <div class="batch-drawer-toolbar">
            <a-radio-group v-model:value="drawerBatchScope" size="small" button-style="solid">
              <a-radio-button value="inStock">仅在库</a-radio-button>
              <a-radio-button value="all">含已出库</a-radio-button>
            </a-radio-group>
            <span class="fifo-hint">排序：{{ drawerIssueRuleLabel }}</span>
          </div>
          <a-alert type="info" show-icon class="batch-soft-tip" :message="drawerBatchTip" />
          <a-table
            :columns="drawerBatchColumns"
            :data-source="drawerBatches"
            row-key="id"
            size="small"
            bordered
            :pagination="false"
            :scroll="{ x: drawerBatchTableScrollX }"
            :expandable="drawerBatchExpandable"
          >
            <template #expandColumnTitle></template>
            <template #headerCell="{ column }">
              <template v-if="isExpandHeaderColumn(column)" />
              <template v-else-if="column.key === 'fifoIndex'">
                <span class="col-title-with-tip">
                  FEFO序
                  <a-tooltip :title="BATCH_ISSUE_ORDER_TIP">
                    <InfoCircleOutlined class="col-tip-icon" />
                  </a-tooltip>
                </span>
              </template>
              <template v-else-if="column.key === 'currentLength'">
                <span class="col-title-with-tip">
                  在库数量
                  <a-tooltip :title="BATCH_ON_HAND_QTY_TIP">
                    <InfoCircleOutlined class="col-tip-icon" />
                  </a-tooltip>
                </span>
              </template>
              <template v-else-if="column.key === 'inboundQty'">
                <span class="col-title-with-tip">
                  {{ drawerInboundQtyTitle }}
                  <a-tooltip :title="drawerInboundQtyTip">
                    <InfoCircleOutlined class="col-tip-icon" />
                  </a-tooltip>
                </span>
              </template>
              <template v-else-if="typeof column.title === 'string'">{{ column.title }}</template>
            </template>
            <template #bodyCell="{ column, record, index }">
              <template v-if="column.key === 'fifoIndex'">
                {{ index + 1 }}
              </template>
              <template v-else-if="column.key === 'createdAt'">
                {{ formatBatchTime(record.createdAt) }}
              </template>
              <template v-else-if="column.key === 'expiryDate'">
                {{ formatBatchExpiryDate(record) }}
              </template>
              <template v-else-if="column.key === 'sourceDocNo'">
                <span class="ellipsis-cell" :title="record.sourceDocNo || ''">{{
                  record.sourceDocNo || '—'
                }}</span>
              </template>
              <template v-else-if="column.key === 'pieceManage'">
                <template v-if="isPieceManagedBatch(record)">
                  <a-tag color="purple">{{ record.attrs?.barcodeType || '按件' }}</a-tag>
                  <span class="piece-count">{{ pieceCountOf(record) }} 件</span>
                </template>
                <span v-else class="muted">—</span>
              </template>
              <template v-else-if="column.key === 'inboundQty'">
                {{ formatDrawerInboundQty(record) }}
              </template>
              <template v-else-if="column.key === 'inboundStockQty'">
                {{ formatDrawerInboundStockQty(record) }}
              </template>
              <template v-else-if="column.key === 'currentLength'">
                {{
                  formatInventoryQtyWithUnit(
                    record.currentLength,
                    record.unit || batchDrawerRow?.unit,
                  )
                }}
              </template>
              <template v-else-if="column.key === 'content'">
                {{ formatBatchContent(record) }}
              </template>
              <template v-else-if="column.key === 'qcAttrs'">
                {{ formatBatchQcAttrs(record) || '—' }}
              </template>
              <template v-else-if="column.key === 'unitCost'">
                {{ formatInventoryMoney(record.unitCost) }}
              </template>
              <template v-else-if="column.key === 'convertSettleQty'">
                {{ formatConvertSettleQty(record) }}
              </template>
              <template v-else-if="column.key === 'convertActualUnitWeight'">
                {{ formatConvertActualUnitWeight(record) }}
              </template>
              <template v-else-if="column.key === 'status'">
                <a-tag :color="record.status === '在库' ? 'green' : 'default'">
                  {{ record.status || '—' }}
                </a-tag>
              </template>
            </template>
            <!-- 无按件批次时不挂展开槽，避免空「+」与表头 [""] -->
            <template v-if="drawerHasPieceManagedBatch" #expandedRowRender="{ record }">
              <div v-if="isPieceManagedBatch(record)" class="batch-expand">
                <div class="expand-title">在库件码（FIFO 件序）</div>
                <a-table
                  v-if="inStockPiecesOfBatch(record).length"
                  size="small"
                  bordered
                  row-key="id"
                  :pagination="false"
                  :columns="drawerPieceColumns"
                  :data-source="inStockPiecesOfBatch(record)"
                >
                  <template #bodyCell="{ column, record: piece }">
                    <template v-if="column.key === 'pieceQty'">
                      {{ formatInventoryQtyWithUnit(piece.pieceQty, piece.unit || record.unit) }}
                    </template>
                    <template v-else-if="column.key === 'createdAt'">
                      {{ formatBatchTime(piece.createdAt) }}
                    </template>
                  </template>
                </a-table>
                <div v-else class="expand-empty">暂无在库件码</div>
              </div>
            </template>
          </a-table>
        </a-tab-pane>

        <a-tab-pane key="flow" tab="物料流水">
          <div class="batch-drawer-toolbar">
            <a-input
              v-model:value="drawerFlowBatchNo"
              allow-clear
              size="small"
              placeholder="按批次号筛选"
              style="width: 180px"
            />
            <a-select
              v-model:value="drawerFlowType"
              allow-clear
              size="small"
              placeholder="流水类型"
              style="width: 120px"
              :options="drawerFlowTypeOpts"
            />
            <span class="fifo-hint">按时间倒序，含入库建批与出库扣减</span>
          </div>
          <a-alert
            type="info"
            show-icon
            class="batch-soft-tip"
            message="本页为 FIFO 相关物料流水：入库来自批次建档，出库来自出库单批次分配；件码出库痕迹一并列出。"
          />
          <a-table
            :columns="drawerFlowColumns"
            :data-source="drawerFlowRows"
            row-key="id"
            size="small"
            bordered
            table-layout="fixed"
            :pagination="{ pageSize: 15, size: 'small' }"
            :locale="{ emptyText: '暂无流水记录' }"
          >
            <template #bodyCell="{ column, record }">
              <template v-if="column.key === 'flowType'">
                <a-tag :color="record.flowType === 'inbound' ? 'cyan' : 'orange'">
                  {{ record.flowType === 'inbound' ? '入库' : '出库' }}
                </a-tag>
              </template>
              <template v-else-if="column.key === 'occurredAt'">
                {{ formatBatchTime(record.occurredAt) }}
              </template>
              <template v-else-if="column.key === 'qty'">
                {{ formatInventoryQtyWithUnit(record.qty, record.unit || batchDrawerRow?.unit) }}
              </template>
              <template v-else-if="column.key === 'docNo'">
                <a
                  v-if="record.flowType === 'outbound' && record.orderId"
                  @click="goOutboundDetail(record.orderId)"
                >
                  {{ record.docNo || '—' }}
                </a>
                <span v-else>{{ record.docNo || '—' }}</span>
              </template>
            </template>
          </a-table>
        </a-tab-pane>
      </a-tabs>
    </a-drawer>

    <a-modal
      v-model:open="softAllocDetailOpen"
      :title="softAllocDetailTitle"
      :footer="null"
      width="860px"
      destroy-on-close
    >
      <a-table
        :columns="softAllocDetailColumns"
        :data-source="softAllocDetailRows"
        row-key="id"
        size="small"
        bordered
        :pagination="false"
      >
        <template #bodyCell="{ column, record }">
          <template v-if="column.key === 'salesOrderNo'">
            <a v-if="record.salesOrderId" @click="goSalesOrderDetail(record.salesOrderId)">
              {{ record.salesOrderNo || record.salesOrderId }}
            </a>
            <span v-else>{{ record.salesOrderNo || '—' }}</span>
          </template>
          <template v-else-if="column.key === 'qty'">
            {{ formatInventoryQtyWithUnit(record.qty, batchDrawerRow?.unit) }}
          </template>
        </template>
      </a-table>
      <a-empty v-if="!softAllocDetailRows.length" description="暂无软占用记录" />
    </a-modal>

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
export default { name: 'InventoryDetailView' }
</script>

<script setup>
import { computed, h, reactive, ref, watch } from 'vue'
import { withContentBasisTitles } from '@/utils/qcBatchWriteback'
import { formatBatchQcAttrs } from '@/utils/qcBatchWriteback'
import { useRoute, useRouter } from 'vue-router'
import dayjs from 'dayjs'
import { ReloadOutlined, DownOutlined, InfoCircleOutlined } from '@ant-design/icons-vue'
import { stockState } from '@/store/stockStore'
import {
  listBatches,
  stockBatchState,
  BATCH_STATUS,
  sumOnHandBatchCost,
} from '@/store/stockBatchStore'
import { isPieceManagedBatch, listStockPieces, stockPieceState } from '@/store/stockPieceStore'
import { outboundState } from '@/store/outboundStore'
import { getOutboundIssueRule, OUTBOUND_ISSUE_RULE_OPTIONS } from '@/store/functionParamStore'
import { sortBatchesByIssueRule, resolveStockBatchExpiryDate } from '@/utils/outboundBatchAllocate'
import { productInfoState } from '@/store/productInfoStore'
import { materialInfoState } from '@/store/materialInfoStore'
import {
  getSoftAllocatedQtyByItemCode,
  listSoftAllocationsByItemCode,
  salesStockAllocationState,
} from '@/store/salesStockAllocationStore'
import { warehouseOptions } from '@/mock/purchaseOrderOptions'
import {
  INBOUND_LOCATION_TYPE,
  inboundLocationTypeOptions,
  getInboundLocationSelectOptions,
  resolveInboundLocationType,
  clearLocationIfTypeMismatch,
} from '@/utils/inboundBatchDisplay'
import ListFilterBar from '@/components/ListFilterBar.vue'
import TableColumnSettingDrawer from '@/components/TableColumnSettingDrawer.vue'
import TableColumnSettingButton from '@/components/TableColumnSettingButton.vue'
import ExportExcelModal from '@/components/ExportExcelModal.vue'
import { useTableColumnSettings } from '@/composables/useTableColumnSettings'
import { useListExport } from '@/composables/useListExport'
import { useDrawerWidth } from '@/composables/useDrawerWidth'
import { lineVariantSummary } from '@/utils/spuLineResolve'
import { inventoryDetailExportFields } from '@/utils/exportFields/inventoryDetailExport'
import {
  buildInventoryDetailLines,
  filterInventoryDetailLines,
  formatInventoryMoney,
  formatInventoryQty,
  formatInventoryQtyWithUnit,
  inventoryMaterialTypeOptions,
} from '@/utils/inventoryDetailLines'
import {
  INVENTORY_PRODUCT_MERGE_KEYS,
  buildInventoryGroupRowSpans,
  inventoryGroupKey,
} from '@/utils/inventoryLineMerge'
import { hasBatchUomConvert } from '@/utils/batchUomConvert'
import { hasSettleUnit } from '@/utils/settleUnit'
import { formatQtyWithUnit, formatQty } from '@/utils/numberFormat'

const route = useRoute()
const router = useRouter()
const viewTab = ref('ledger')
const filters = reactive({
  locationType: undefined,
  warehouse: undefined,
  materialType: undefined,
  itemCode: '',
  itemName: '',
  specModel: '',
  stockQtyMin: undefined,
  stockQtyMax: undefined,
})
const ledgerFilterFieldDefs = [
  { key: 'locationType', label: '位置类型', clearTo: undefined },
  { key: 'warehouse', label: '位置', clearTo: undefined },
  { key: 'materialType', label: '类型', clearTo: undefined },
  { key: 'itemCode', label: '产品编码', clearTo: '' },
  { key: 'itemName', label: '产品名称', clearTo: '' },
  { key: 'specModel', label: '规格型号', clearTo: '' },
  { key: 'stockQtyMin', label: '库存数量', clearTo: undefined },
]
const appliedFilters = ref({ ...filters })
const selectedRowKeys = ref([])
const pagination = reactive({ current: 1, pageSize: 10 })

const materialTypeOpts = inventoryMaterialTypeOptions.map((v) => ({ label: v, value: v }))
const locationTypeOpts = inboundLocationTypeOptions

const batchFilters = reactive({
  locationType: undefined,
  salesOrderNo: '',
  batchNo: '',
  itemCode: '',
  itemName: '',
  specModel: '',
  warehouse: undefined,
})
const batchFilterFieldDefs = [
  { key: 'locationType', label: '位置类型', clearTo: undefined },
  { key: 'salesOrderNo', label: '销售订单号', clearTo: '' },
  { key: 'batchNo', label: '批次号', clearTo: '' },
  { key: 'itemCode', label: '产品编码', clearTo: '' },
  { key: 'itemName', label: '产品名称', clearTo: '' },
  { key: 'specModel', label: '规格型号', clearTo: '' },
  { key: 'warehouse', label: '位置', clearTo: undefined },
]
const appliedBatchFilters = ref({ ...batchFilters })

const batchDrawerOpen = ref(false)
const batchDrawerRow = ref(null)
/** batches | flow */
const drawerInnerTab = ref('batches')
/** inStock | all */
const drawerBatchScope = ref('inStock')
const drawerFlowBatchNo = ref('')
const drawerFlowType = ref(undefined)
const drawerFlowTypeOpts = [
  { label: '入库', value: 'inbound' },
  { label: '出库', value: 'outbound' },
]

const warehouseOpts = warehouseOptions.map((w) => ({ label: w.label, value: w.value }))

const ledgerLocationOpts = computed(() => {
  if (filters.locationType) {
    return getInboundLocationSelectOptions(filters.locationType)
  }
  return [
    ...getInboundLocationSelectOptions(INBOUND_LOCATION_TYPE.WAREHOUSE),
    ...getInboundLocationSelectOptions(INBOUND_LOCATION_TYPE.TANK),
  ]
})

const batchLocationOpts = computed(() => {
  if (batchFilters.locationType) {
    return getInboundLocationSelectOptions(batchFilters.locationType)
  }
  return [
    ...getInboundLocationSelectOptions(INBOUND_LOCATION_TYPE.WAREHOUSE),
    ...getInboundLocationSelectOptions(INBOUND_LOCATION_TYPE.TANK),
  ]
})

const allLines = computed(() => {
  void stockBatchState.batches
  const base = buildInventoryDetailLines({
    stockRecords: stockState.records,
    products: productInfoState.products,
    materials: materialInfoState.materials,
    spus: [],
    warehouses: warehouseOptions.map((w) => w.value),
  })
  const rows = base.map((row) => {
    const softAllocated = getSoftAllocatedQtyByItemCode(row.itemCode)
    const stockQty = Number(row.stockQty) || 0
    const batchCost = sumOnHandBatchCost({ warehouse: row.warehouse, itemCode: row.itemCode })
    return {
      ...row,
      softAllocated,
      availableQty: Math.max(0, stockQty - softAllocated),
      // 批次实际成本：有批成本则用加权平均单价与金额；否则不展示标准单价冒充库存金额
      unitPrice: batchCost.unitCost,
      totalAmount: batchCost.totalAmount,
    }
  })
  // 演示料置顶：结算按批次覆盖（铸件）优先，便于不搜索即可验收
  return rows.sort((a, b) => {
    const wh = String(a.warehouse || '').localeCompare(String(b.warehouse || ''), 'zh')
    if (wh !== 0) return wh
    return String(a.itemCode || '').localeCompare(String(b.itemCode || ''), 'zh')
  })
})

const filteredList = computed(() =>
  filterInventoryDetailLines(allLines.value, appliedFilters.value),
)

const filteredBatchRows = computed(() => {
  void stockBatchState.batches
  void productInfoState.products
  void materialInfoState.materials
  const f = appliedBatchFilters.value
  const nameKw = String(f.itemName || '')
    .trim()
    .toLowerCase()
  const specKw = String(f.specModel || '')
    .trim()
    .toLowerCase()
  return listBatches({ inStockOnly: false }).filter((b) => {
    if (b.status !== BATCH_STATUS.IN_STOCK) return false
    if (f.salesOrderNo && !String(b.salesOrderNo || '').includes(String(f.salesOrderNo).trim())) {
      return false
    }
    if (f.batchNo && !String(b.batchNo || '').includes(String(f.batchNo).trim())) return false
    if (f.itemCode && !String(b.itemCode || '').includes(String(f.itemCode).trim())) return false
    if (
      nameKw &&
      !String(b.itemName || '')
        .toLowerCase()
        .includes(nameKw)
    )
      return false
    if (specKw) {
      const meta = resolveBatchSpecMaterial(b)
      if (
        !String(meta.specModel || '')
          .toLowerCase()
          .includes(specKw)
      )
        return false
    }
    if (f.warehouse && b.warehouse !== f.warehouse) return false
    if (f.locationType && resolveInboundLocationType(b.warehouse) !== f.locationType) {
      return false
    }
    return true
  })
})

function resolveBatchSpecMaterial(batch) {
  const attrs = batch?.attrs || {}
  let specModel = attrs.specModel || attrs.spec || ''
  let material = attrs.material || ''
  if (specModel && material) return { specModel, material }
  const code = batch?.itemCode
  if (!code) return { specModel, material }
  const product = productInfoState.products.find((p) => p.code === code)
  const mat = materialInfoState.materials.find((m) => m.code === code)
  const master = product || mat
  if (!specModel) specModel = master?.specModel || master?.spec || ''
  if (!material) material = master?.material || ''
  return { specModel, material }
}

const batchQueryColumns = computed(() =>
  withContentBasisTitles([
    { title: '批次号', dataIndex: 'batchNo', key: 'batchNo', width: 140 },
    { title: '入库时间', key: 'createdAt', dataIndex: 'createdAt', width: 150 },
    { title: '销售订单号', dataIndex: 'salesOrderNo', key: 'salesOrderNo', width: 130 },
    { title: '仓库', dataIndex: 'warehouse', key: 'warehouse', width: 100 },
    { title: '产品编码', dataIndex: 'itemCode', key: 'itemCode', width: 130 },
    { title: '产品名称', dataIndex: 'itemName', key: 'itemName', width: 140, ellipsis: true },
    { title: '单位', dataIndex: 'unit', key: 'unit', width: 64 },
    { title: '有效含量', key: 'content', width: 80, align: 'right' },
    { title: '批次属性', key: 'qcAttrs', width: 180, ellipsis: true },
    { title: '在库数量', key: 'currentLength', width: 100, align: 'right' },
    { title: '批次成本', key: 'unitCost', width: 100, align: 'right' },
    { title: '状态', dataIndex: 'status', key: 'status', width: 80 },
    { title: '来源类型', dataIndex: 'sourceType', key: 'sourceType', width: 100 },
    { title: '来源单号', dataIndex: 'sourceDocNo', key: 'sourceDocNo', width: 140 },
  ]),
)

const drawerBatches = computed(() => {
  const r = batchDrawerRow.value
  if (!r) return []
  void stockBatchState.batches
  const list = listBatches({
    warehouse: r.warehouse,
    itemCode: r.itemCode,
    inStockOnly: drawerBatchScope.value === 'inStock',
  })
  return sortBatchesByIssueRule(list, getOutboundIssueRule())
})

const drawerHasSalesOrder = computed(() =>
  drawerBatches.value.some((b) => b.salesOrderNo || b.salesOrderId),
)

/** 点收/采购双单位仅适用于采购类来源；产出/生产入库不套采购单位 */
function isPurchaseReceiveSource(sourceType) {
  const t = String(sourceType || '')
  return (
    t.includes('采购') ||
    t.includes('外协') ||
    t.includes('客供') ||
    t.includes('调拨入') ||
    t === 'inbound' ||
    t === 'purchase'
  )
}

/** 抽屉物料口径：有采购类批次且采购≠库存才拆两列；有结算单位才出结算列 */
const drawerItemUnits = computed(() => {
  const row = batchDrawerRow.value
  if (!row) {
    return {
      stockUnit: '',
      purchaseUnit: '',
      settleUnit: '',
      hasPurchaseSplit: false,
      hasSettle: false,
    }
  }
  const code = row.itemCode
  const mat = materialInfoState.materials.find((m) => m.code === code)
  const product = productInfoState.products.find((p) => p.code === code)
  const master = mat || product || {}
  const stockUnit = String(row.unit || master.inventoryUnit || master.stockUnit || '').trim()
  const purchaseUnit = String(master.purchaseUnit || '').trim()
  const settleUnit = String(master.settleUnit || '').trim()
  const hasPurchaseBatch = drawerBatches.value.some((b) => isPurchaseReceiveSource(b.sourceType))
  const hasPurchaseSplit = Boolean(
    hasPurchaseBatch && purchaseUnit && stockUnit && purchaseUnit !== stockUnit,
  )
  const hasSettleOnBatches = drawerBatches.value.some((b) => hasBatchUomConvert(b))
  return {
    stockUnit,
    purchaseUnit,
    settleUnit,
    hasPurchaseSplit,
    hasSettle: hasSettleUnit(master) || hasSettleOnBatches,
  }
})

const BATCH_ON_HAND_QTY_TIP =
  '本批当前还剩多少，按库存单位计。入库建批后出库会扣减本列；顶栏「在库合计」为本列在库批次之和。'
const BATCH_ISSUE_ORDER_TIP =
  '近效先出（FEFO）优先序：失效日期近的在前，同效期再按批次号；不是按入库时间先后编号。'

const drawerInboundQtyTitle = computed(() =>
  drawerItemUnits.value.hasPurchaseSplit ? '点收数量' : '建账数量',
)

const drawerInboundQtyTip = computed(() =>
  drawerItemUnits.value.hasPurchaseSplit
    ? '本批建账时的采购单位点数，出库不扣。采购≠库存时另列「入库数量」为折成库存单位的建账量。'
    : '本批建账时的入账数量（库存单位），出库不扣。产出/生产入库不按采购单位点收。',
)

const drawerBatchTip = computed(() => {
  const base =
    '本页为批次快照：入库建批 + 出库扣减后的本批余量。在库数量是当前还剩多少（库存单位）。'
  const qtyPart = drawerItemUnits.value.hasPurchaseSplit
    ? '点收数量是采购单位点数；采购≠库存时另显示入库数量（建账时折成库存单位的量）。'
    : '建账数量是本批建账时的入账量（库存单位）；产出/生产入库不展示采购点收。'
  const settlePart = drawerItemUnits.value.hasSettle ? '有结算单位时另显示结算数量、批次单量。' : ''
  return `${base}${qtyPart}${settlePart}出入库痕迹请看「物料流水」。`
})

const drawerBatchColumns = computed(() => {
  const cols = [
    {
      title: 'FEFO序',
      key: 'fifoIndex',
      width: 96,
      align: 'center',
      className: 'col-nowrap',
    },
    { title: '批次号', dataIndex: 'batchNo', key: 'batchNo', width: 140 },
    { title: '入库时间', key: 'createdAt', width: 150 },
    { title: '失效日期', key: 'expiryDate', width: 110 },
  ]
  if (drawerHasSalesOrder.value) {
    cols.push({
      title: '销售订单号',
      dataIndex: 'salesOrderNo',
      key: 'salesOrderNo',
      width: 130,
      ellipsis: true,
    })
  }
  cols.push(
    { title: '来源类型', dataIndex: 'sourceType', key: 'sourceType', width: 100 },
    { title: '来源单号', dataIndex: 'sourceDocNo', key: 'sourceDocNo', width: 132, ellipsis: true },
    { title: '在库数量', key: 'currentLength', width: 110, align: 'right' },
    { title: '有效含量', key: 'content', width: 80, align: 'right' },
    { title: '批次属性', key: 'qcAttrs', width: 180, ellipsis: true },
    { title: '批次成本', key: 'unitCost', width: 100, align: 'right' },
    { title: drawerInboundQtyTitle.value, key: 'inboundQty', width: 110, align: 'right' },
  )
  if (drawerItemUnits.value.hasPurchaseSplit) {
    cols.push({ title: '入库数量', key: 'inboundStockQty', width: 118, align: 'right' })
  }
  if (drawerItemUnits.value.hasSettle) {
    cols.push(
      { title: '结算数量', key: 'convertSettleQty', width: 110, align: 'right' },
      { title: '批次单量', key: 'convertActualUnitWeight', width: 120, align: 'right' },
    )
  }
  cols.push(
    { title: '件码', key: 'pieceManage', width: 120 },
    { title: '状态', key: 'status', width: 72 },
  )
  return withContentBasisTitles(cols)
})

const drawerBatchTableScrollX = computed(() =>
  drawerBatchColumns.value.reduce((sum, col) => sum + (Number(col.width) || 100), 48),
)

const drawerPieceColumns = [
  { title: '件码', dataIndex: 'serialNo', key: 'serialNo', width: 160 },
  { title: '数量', key: 'pieceQty', width: 100, align: 'right' },
  { title: '入库时间', key: 'createdAt', width: 150 },
]

const drawerFlowColumns = [
  { title: '类型', key: 'flowType', width: 72 },
  { title: '发生时间', key: 'occurredAt', width: 150 },
  { title: '批次号', dataIndex: 'batchNo', key: 'batchNo', width: 140 },
  { title: '数量', key: 'qty', width: 100, align: 'right' },
  { title: '件码', dataIndex: 'pieceSerialNos', key: 'pieceSerialNos', width: 180, ellipsis: true },
  { title: '单据类型', dataIndex: 'docType', key: 'docType', width: 100 },
  { title: '单据号', key: 'docNo', width: 140 },
  { title: '备注', dataIndex: 'remark', key: 'remark', width: 160, ellipsis: true },
]

const softAllocDetailColumns = [
  { title: '销售订单号', key: 'salesOrderNo', dataIndex: 'salesOrderNo', width: 150 },
  { title: '客户', dataIndex: 'customerName', key: 'customerName', width: 140, ellipsis: true },
  { title: '销售行', dataIndex: 'salesLineId', key: 'salesLineId', width: 160, ellipsis: true },
  { title: '占用数量', key: 'qty', width: 100, align: 'right' },
  { title: '交期', dataIndex: 'deliveryDate', key: 'deliveryDate', width: 120 },
  { title: '占用时间', dataIndex: 'updatedAt', key: 'updatedAt', width: 150 },
]

const batchDrawerTitle = computed(() => {
  const r = batchDrawerRow.value
  if (!r) return '批次明细'
  return `批次 · ${r.warehouse || ''} / ${r.itemCode || ''}`
})

function dashText(value) {
  const text = String(value ?? '').trim()
  return text || '—'
}

const { drawerBind: batchDrawerBind, isNarrowViewport } = useDrawerWidth('l')
/** 约页面 2/3 宽，左侧仍能对照库存列表 */
const batchDrawerWidth = computed(() => (isNarrowViewport.value ? '100%' : '66vw'))

const drawerItemMeta = computed(() => {
  const row = batchDrawerRow.value
  if (!row) {
    return { itemName: '—', specModel: '—', material: '—', variantSummary: '—' }
  }
  const code = row.itemCode
  const product = productInfoState.products.find((p) => p.code === code)
  const mat = materialInfoState.materials.find((m) => m.code === code)
  const master = product || mat
  const specMeta = resolveBatchSpecMaterial({
    itemCode: code,
    attrs: {
      specModel: row.specModel || row.spec,
      spec: row.spec,
      material: row.material,
    },
  })
  const variantSummary =
    row.variantSummary ||
    lineVariantSummary({
      spuId: master?.spuId || row.spuId,
      variantValues: master?.variantValues || row.variantValues || {},
    }) ||
    master?.variantSummary ||
    ''
  return {
    itemName: dashText(row.itemName || master?.name),
    specModel: dashText(specMeta.specModel || master?.specModel),
    material: dashText(specMeta.material || master?.material),
    variantSummary: dashText(variantSummary),
  }
})

function resolveBatchPurchaseUnit(batch) {
  const fromConvert = String(batch?.uomConvert?.purchaseUnit || '').trim()
  if (fromConvert) return fromConvert
  const code = batch?.itemCode
  const mat = materialInfoState.materials.find((m) => m.code === code)
  const product = productInfoState.products.find((p) => p.code === code)
  const master = mat || product
  const fromMaster = String(master?.purchaseUnit || '').trim()
  if (fromMaster) return fromMaster
  const stockU = String(batch?.uomConvert?.stockUnit || batch?.unit || '').trim()
  return stockU || '件'
}

function issuedQtyOfBatch(batch) {
  if (!batch) return 0
  void outboundState.orders
  let sum = 0
  for (const order of outboundState.orders || []) {
    for (const line of order.lineItems || []) {
      const allocs = Array.isArray(line.batchAllocations) ? line.batchAllocations : []
      for (const a of allocs) {
        const matchId = a.batchId && a.batchId === batch.id
        const matchNo = a.batchNo && a.batchNo === batch.batchNo
        if (!matchId && !matchNo) continue
        sum += Number(a.qty) || 0
      }
    }
  }
  return sum
}

/** 本批建账库存量（库存单位）；与在库余量不同，出库不扣 */
function resolveBatchInboundQty(batch) {
  const fromConvert = Number(batch?.uomConvert?.stockQty)
  if (Number.isFinite(fromConvert) && fromConvert > 0) return fromConvert
  const stored = Number(batch?.inboundQty)
  if (Number.isFinite(stored) && stored > 0) return stored
  const remain = Number(batch?.currentLength) || 0
  const issued = issuedQtyOfBatch(batch)
  return Math.round((remain + issued) * 10000) / 10000
}

/** 本批建账采购量（采购单位）；出库不扣 */
function resolveBatchInboundPurchaseQty(batch) {
  const stored = Number(batch?.inboundPurchaseQty)
  if (Number.isFinite(stored) && stored > 0) return stored
  const fromConvert = Number(batch?.uomConvert?.pieceCount)
  if (Number.isFinite(fromConvert) && fromConvert > 0) return fromConvert
  const fromAttrs = Number(batch?.attrs?.pieceCount)
  if (Number.isFinite(fromAttrs) && fromAttrs > 0) return fromAttrs
  if (isPieceManagedBatch(batch) && batch?.id) {
    const n = listStockPieces({ batchId: batch.id }).length
    if (n > 0) return n
  }
  return null
}

function formatDrawerInboundQty(batch) {
  const units = drawerItemUnits.value
  if (units.hasPurchaseSplit) {
    const qty = resolveBatchInboundPurchaseQty(batch)
    if (!(qty > 0)) return '—'
    return formatInventoryQtyWithUnit(qty, units.purchaseUnit || resolveBatchPurchaseUnit(batch))
  }
  return formatInventoryQtyWithUnit(
    resolveBatchInboundQty(batch),
    batch.unit || units.stockUnit || batchDrawerRow.value?.unit,
  )
}

function formatDrawerInboundStockQty(batch) {
  const units = drawerItemUnits.value
  return formatInventoryQtyWithUnit(
    resolveBatchInboundQty(batch),
    batch.unit || units.stockUnit || batchDrawerRow.value?.unit,
  )
}

function formatConvertSettleQty(batch) {
  if (!hasBatchUomConvert(batch)) return '—'
  return formatQtyWithUnit(batch.uomConvert.settleQty, batch.uomConvert.settleUnit)
}

function formatConvertActualUnitWeight(batch) {
  if (!hasBatchUomConvert(batch)) return '—'
  const u = batch.uomConvert.settleUnit
  const pieceU = resolveBatchPurchaseUnit(batch)
  return `${formatQty(batch.uomConvert.actualUnitWeight)} ${u}/${pieceU}`
}

const drawerBatchStockTotal = computed(() =>
  drawerBatches.value
    .filter((b) => b.status === BATCH_STATUS.IN_STOCK)
    .reduce((s, b) => s + (Number(b.currentLength) || 0), 0),
)

const drawerIssueRuleLabel = computed(() => {
  const rule = getOutboundIssueRule()
  const hit = OUTBOUND_ISSUE_RULE_OPTIONS.find((o) => o.value === rule)
  return hit?.label || '先进先出'
})

/** 展开列默认 title 为 ['']，自定义 headerCell 若直接插值会显示成 [""] */
function isExpandHeaderColumn(column) {
  if (!column) return false
  if (Array.isArray(column.title)) return true
  if (
    typeof column.title !== 'string' &&
    column.title != null &&
    !column.key &&
    !column.dataIndex
  ) {
    return true
  }
  return false
}

const drawerHasPieceManagedBatch = computed(() =>
  drawerBatches.value.some((b) => isPieceManagedBatch(b)),
)

const drawerBatchExpandable = computed(() => {
  if (!drawerHasPieceManagedBatch.value) return undefined
  return {
    columnTitle: '',
    rowExpandable: (record) => isPieceManagedBatch(record),
    expandIcon: ({ expanded, onExpand, record }) => {
      if (!isPieceManagedBatch(record)) return null
      return h('button', {
        type: 'button',
        class: [
          'ant-table-row-expand-icon',
          expanded ? 'ant-table-row-expand-icon-expanded' : 'ant-table-row-expand-icon-collapsed',
        ],
        'aria-label': expanded ? '关闭行' : '展开行',
        onClick: (e) => {
          e.stopPropagation()
          onExpand(record, e)
        },
      })
    },
  }
})

/** 本物料全部批次（含已出库），供流水拼装 */
const drawerAllBatchesForItem = computed(() => {
  const r = batchDrawerRow.value
  if (!r) return []
  void stockBatchState.batches
  return listBatches({
    warehouse: r.warehouse,
    itemCode: r.itemCode,
    inStockOnly: false,
  })
})

const drawerFlowRows = computed(() => {
  const r = batchDrawerRow.value
  if (!r) return []
  void stockBatchState.batches
  void stockPieceState.pieces
  void outboundState.orders

  const batchNoFilter = String(drawerFlowBatchNo.value || '')
    .trim()
    .toLowerCase()
  const typeFilter = drawerFlowType.value
  const batches = drawerAllBatchesForItem.value
  const batchIdSet = new Set(batches.map((b) => b.id))
  const batchNoSet = new Set(batches.map((b) => String(b.batchNo || '')).filter(Boolean))
  const outQtyByBatchKey = new Map()
  const rows = []

  for (const order of outboundState.orders || []) {
    for (const line of order.lineItems || []) {
      const allocs = Array.isArray(line.batchAllocations) ? line.batchAllocations : []
      for (const a of allocs) {
        const matchId = a.batchId && batchIdSet.has(a.batchId)
        const matchNo = a.batchNo && batchNoSet.has(a.batchNo)
        if (!matchId && !matchNo) continue
        const key = a.batchId || a.batchNo
        outQtyByBatchKey.set(key, (outQtyByBatchKey.get(key) || 0) + (Number(a.qty) || 0))
        const serials = Array.isArray(a.pieceSerialNos)
          ? a.pieceSerialNos.join('、')
          : a.pieceSerialNos || line.issuedPieceSerialNos || ''
        rows.push({
          id: `out-${order.id}-${line.id || line.lineId || ''}-${a.batchId || a.batchNo}-${rows.length}`,
          flowType: 'outbound',
          occurredAt: order.outboundTime || order.confirmedAt || order.updatedAt || order.createdAt,
          batchNo: a.batchNo || '',
          qty: Number(a.qty) || 0,
          unit: a.unit || line.unit || r.unit || '',
          pieceSerialNos: serials || '—',
          docType: order.outboundType || '出库',
          docNo: order.docNo || order.outboundNo || '',
          orderId: order.id,
          remark: order.status ? `单据状态：${order.status}` : '',
        })
      }
    }
  }

  for (const batch of batches) {
    const outQty =
      (batch.id && outQtyByBatchKey.get(batch.id)) ||
      (batch.batchNo && outQtyByBatchKey.get(batch.batchNo)) ||
      0
    const remain = Number(batch.currentLength) || 0
    const inboundQty = Math.round((remain + Number(outQty) || 0) * 10000) / 10000 || remain
    rows.push({
      id: `in-batch-${batch.id}`,
      flowType: 'inbound',
      occurredAt: batch.createdAt,
      batchNo: batch.batchNo || '',
      qty: inboundQty,
      unit: batch.unit || r.unit || '',
      pieceSerialNos: '—',
      docType: batch.sourceType || '入库',
      docNo: batch.sourceDocNo || '',
      orderId: '',
      remark: '批次建档',
    })

    const issuedPieces = listStockPieces({ batchId: batch.id }).filter(
      (p) => p.status === '已出库' && p.issuedAt,
    )
    for (const p of issuedPieces) {
      const already = rows.some(
        (row) =>
          row.flowType === 'outbound' &&
          row.batchNo === batch.batchNo &&
          String(row.pieceSerialNos || '').includes(p.serialNo),
      )
      if (already) continue
      rows.push({
        id: `out-piece-${p.id}`,
        flowType: 'outbound',
        occurredAt: p.issuedAt,
        batchNo: batch.batchNo || '',
        qty: Number(p.pieceQty) || 0,
        unit: p.unit || batch.unit || r.unit || '',
        pieceSerialNos: p.serialNo || '—',
        docType: '件码出库',
        docNo: p.issueDocNo || '',
        orderId: '',
        remark: '',
      })
    }
  }

  return rows
    .filter((row) => {
      if (typeFilter && row.flowType !== typeFilter) return false
      if (
        batchNoFilter &&
        !String(row.batchNo || '')
          .toLowerCase()
          .includes(batchNoFilter)
      ) {
        return false
      }
      return true
    })
    .sort((a, b) => {
      const ta = dayjs(a.occurredAt || 0).valueOf()
      const tb = dayjs(b.occurredAt || 0).valueOf()
      return tb - ta
    })
})

const drawerItemSoftAllocated = computed(() => {
  const code = batchDrawerRow.value?.itemCode
  if (!code) return 0
  void salesStockAllocationState.allocations
  return getSoftAllocatedQtyByItemCode(code)
})

const drawerItemAvailableApprox = computed(() =>
  Math.max(0, drawerBatchStockTotal.value - drawerItemSoftAllocated.value),
)

const softAllocDetailTitle = computed(() => {
  const code = batchDrawerRow.value?.itemCode || ''
  return `软占用明细 · ${code}`
})

const softAllocDetailOpen = ref(false)

const softAllocDetailRows = computed(() => {
  const code = batchDrawerRow.value?.itemCode
  if (!code || !softAllocDetailOpen.value) return []
  void salesStockAllocationState.allocations
  return listSoftAllocationsByItemCode(code)
})

const {
  exportModalOpen,
  openExportModal,
  exportFieldSettings,
  defaultExportFieldSettings,
  doExport,
} = useListExport({
  storageKey: 'inventory-detail-list',
  fieldDefinitions: inventoryDetailExportFields,
  getFilteredRows: () => filteredList.value,
  getSelectedRows: () =>
    filteredList.value.filter((item) => selectedRowKeys.value.includes(item.id)),
  fileNamePrefix: '库存明细',
})

const pagedList = computed(() => {
  const start = (pagination.current - 1) * pagination.pageSize
  return filteredList.value.slice(start, start + pagination.pageSize)
})

const pageItemRowSpans = computed(() =>
  buildInventoryGroupRowSpans(pagedList.value, inventoryGroupKey),
)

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
  { title: '所属仓库', key: 'warehouse', dataIndex: 'warehouse', width: 100 },
  { title: '产品名称', key: 'itemName', dataIndex: 'itemName', width: 160, ellipsis: true },
  { title: '产品编码', key: 'itemCode', dataIndex: 'itemCode', width: 130, ellipsis: true },
  { title: '类型', key: 'materialType', width: 88, align: 'center' },
  { title: '规格型号', key: 'specModel', dataIndex: 'specModel', width: 120, ellipsis: true },
  { title: '数量', key: 'stockQty', width: 110, align: 'right' },
  { title: '软占用', key: 'softAllocated', width: 100, align: 'right' },
  { title: '可用', key: 'availableQty', width: 100, align: 'right' },
  { title: '库位', key: 'locationNo', dataIndex: 'locationNo', width: 100 },
  { title: '成本单价', key: 'unitPrice', width: 100, align: 'right' },
  { title: '库存总金额', key: 'totalAmount', width: 120, align: 'right' },
  { title: '操作', key: 'action', width: 100, fixed: 'right' },
]

const { columnSettings, columnDrawerOpen, displayColumns, tableScrollX, defaultColumnSettings } =
  useTableColumnSettings('inventory-detail-list-v10', baseColumns, { minScrollX: 1500 })

const mergedDisplayColumns = computed(() =>
  displayColumns.value.map((col) => {
    const mergeKey = col.key || col.dataIndex
    if (!INVENTORY_PRODUCT_MERGE_KEYS.has(mergeKey)) return col
    return {
      ...col,
      customCell: (_record, index) => ({
        rowSpan: pageItemRowSpans.value[index] ?? 1,
        style: { verticalAlign: 'middle' },
      }),
    }
  }),
)

function rowIndex(index) {
  return (pagination.current - 1) * pagination.pageSize + index + 1
}

function formatBatchContent(batch) {
  const raw = batch?.attrs?.content ?? batch?.content
  const n = Number(raw)
  if (!Number.isFinite(n)) return '—'
  const pct = Math.abs(n) <= 1 ? n * 100 : n
  return `${Number(pct.toFixed(4))}%`
}

function handleSearch() {
  appliedFilters.value = { ...filters }
  pagination.current = 1
}

function handleReset() {
  ledgerFilterFieldDefs.forEach((def) => {
    filters[def.key] = def.clearTo
  })
  filters.stockQtyMax = undefined
  appliedFilters.value = { ...filters }
  pagination.current = 1
  selectedRowKeys.value = []
}

function onLedgerLocationTypeChange() {
  filters.warehouse = clearLocationIfTypeMismatch(
    filters.warehouse,
    filters.locationType || INBOUND_LOCATION_TYPE.WAREHOUSE,
  )
  if (!filters.locationType) filters.warehouse = undefined
}

function handleBatchSearch() {
  appliedBatchFilters.value = { ...batchFilters }
}

function handleBatchReset() {
  batchFilterFieldDefs.forEach((def) => {
    batchFilters[def.key] = def.clearTo
  })
  appliedBatchFilters.value = { ...batchFilters }
}

function onBatchLocationTypeChange() {
  batchFilters.warehouse = clearLocationIfTypeMismatch(
    batchFilters.warehouse,
    batchFilters.locationType || INBOUND_LOCATION_TYPE.WAREHOUSE,
  )
  if (!batchFilters.locationType) batchFilters.warehouse = undefined
}

function openBatchDrawer(record) {
  batchDrawerRow.value = { ...record }
  drawerInnerTab.value = 'batches'
  drawerBatchScope.value = 'inStock'
  drawerFlowBatchNo.value = ''
  drawerFlowType.value = undefined
  batchDrawerOpen.value = true
  softAllocDetailOpen.value = false
}

function formatBatchTime(val) {
  if (!val) return '—'
  const d = dayjs(val)
  return d.isValid() ? d.format('YYYY-MM-DD HH:mm') : String(val)
}

function formatBatchExpiryDate(batch) {
  const raw = resolveStockBatchExpiryDate(batch)
  if (!raw) return '—'
  const d = dayjs(raw)
  return d.isValid() ? d.format('YYYY-MM-DD') : raw
}

function pieceCountOf(batch) {
  void stockPieceState.pieces
  if (!batch?.id) return 0
  return listStockPieces({ batchId: batch.id, inStockOnly: true }).length
}

function inStockPiecesOfBatch(batch) {
  void stockPieceState.pieces
  if (!batch?.id) return []
  return listStockPieces({ batchId: batch.id, inStockOnly: true })
    .slice()
    .sort((a, b) => {
      const sa = String(a.serialNo || '')
      const sb = String(b.serialNo || '')
      if (sa !== sb) return sa < sb ? -1 : 1
      return (a.index || 0) - (b.index || 0)
    })
}

function goOutboundDetail(id) {
  if (!id) return
  batchDrawerOpen.value = false
  router.push(`/inventory/outbound/${id}`)
}

function openSoftAllocDetail() {
  if (!(drawerItemSoftAllocated.value > 0)) return
  softAllocDetailOpen.value = true
}

function goSalesOrderDetail(id) {
  if (!id) return
  softAllocDetailOpen.value = false
  router.push(`/sales/orders/${id}`)
}

function onBatchMenu({ key }) {
  if (key === 'export') openExportModal()
}

watch(
  () => route.query.salesOrderNo,
  (no) => {
    if (!no) return
    viewTab.value = 'batches'
    batchFilters.salesOrderNo = String(no)
    appliedBatchFilters.value = { ...batchFilters }
  },
  { immediate: true },
)

watch(
  () => [route.query.itemCode, route.query.itemName, route.query.warehouse],
  ([code, name, warehouse]) => {
    if (code == null && name == null && warehouse == null) return
    viewTab.value = 'ledger'
    if (code != null) filters.itemCode = String(code)
    if (name != null) filters.itemName = String(name)
    if (warehouse != null) {
      filters.warehouse = String(warehouse)
      if (!warehouseOpts.some((opt) => opt.value === filters.warehouse)) {
        warehouseOpts.push({ label: filters.warehouse, value: filters.warehouse })
      }
    }
    handleSearch()
  },
  { immediate: true },
)
</script>

<style scoped>
.inventory-detail-page {
  /* 壳层由全局 .list-page 提供 */
}

.view-tabs-bar {
  margin-bottom: 8px;
  background: #fff;
  border: 1px solid var(--divider, #e5e6eb);
  border-bottom: none;
  border-radius: 6px;
  padding: 0 16px;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.05);
}

.view-tabs-bar :deep(.view-tabs.ant-tabs) {
  margin: 0;
}

/* 去掉 Ant Tabs 默认下方空隙，让指示线贴白盒底边 */
.view-tabs-bar :deep(.ant-tabs-nav) {
  margin: 0 !important;
}

.view-tabs-bar :deep(.ant-tabs-nav::before) {
  left: -16px !important;
  right: -16px !important;
  border-bottom: 1px solid var(--divider, #e5e6eb) !important;
}

.view-tabs-bar :deep(.ant-tabs-tab) {
  padding: 14px 0 !important;
}

.view-tabs-bar :deep(.ant-tabs-tab-btn) {
  font-size: 15px !important;
  font-weight: 600 !important;
  line-height: 22px !important;
}

.view-tabs-bar :deep(.ant-tabs-tab-active .ant-tabs-tab-btn) {
  font-weight: 700 !important;
}

.view-tabs-bar :deep(.ant-tabs-ink-bar) {
  height: 3px !important;
  bottom: 0 !important;
}

.view-tabs-bar :deep(.ant-tabs-content-holder) {
  display: none !important;
}

.filter-card {
  /* 由 .list-page > .filter-card 兜底；此处保留兼容非直子场景 */
}

.toolbar-row {
  /* 由全局 .toolbar-row 白盒兜底 */
}

.summary-bar {
  margin-bottom: 8px;
  padding: 6px 12px;
}

.table-card {
  /* 由 .list-page > .table-card 兜底 */
}

.table-pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 12px;
}

.batch-soft-summary {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 8px;
  margin-bottom: 10px;
  padding: 10px 12px;
  background: #fafafa;
  border: 1px solid #f0f0f0;
  border-radius: 6px;
  font-size: 13px;
  color: #595959;
}

.batch-soft-summary b {
  color: #262626;
  font-weight: 600;
  margin-left: 4px;
}

.soft-sep {
  color: #d9d9d9;
  margin: 0 4px;
}

.soft-link {
  margin-left: 4px;
  font-weight: 600;
}

.batch-drawer-tabs {
  margin-top: 4px;
}

.batch-drawer-tabs :deep(.ant-tabs-nav) {
  margin-bottom: 12px;
}

.batch-item-meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 20px;
  margin-bottom: 12px;
  font-size: 13px;
  line-height: 22px;
  color: #4e5969;
}

.batch-item-meta b {
  color: #1f2329;
  font-weight: 700;
}

.batch-drawer-toolbar {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 10px;
}

.fifo-hint {
  margin-left: auto;
  font-size: 12px;
  color: rgba(0, 0, 0, 0.45);
}

.batch-expand {
  padding: 4px 8px 8px;
  background: #fafafa;
}

.expand-title {
  font-size: 13px;
  font-weight: 600;
  color: rgba(0, 0, 0, 0.85);
  margin-bottom: 8px;
}

.expand-empty {
  font-size: 12px;
  color: rgba(0, 0, 0, 0.45);
  padding: 4px 0;
}

.piece-count {
  margin-left: 4px;
  font-size: 12px;
  color: rgba(0, 0, 0, 0.45);
}

.muted {
  color: rgba(0, 0, 0, 0.25);
}

.ellipsis-cell {
  display: block;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.soft-detail-btn {
  padding-inline: 4px;
  height: auto;
}

.batch-soft-tip {
  margin-bottom: 12px;
}

.col-title-with-tip {
  display: inline-flex;
  align-items: center;
  flex-wrap: nowrap;
  gap: 4px;
  white-space: nowrap;
}

.col-tip-icon {
  color: rgba(0, 0, 0, 0.45);
  font-size: 12px;
  cursor: help;
  flex-shrink: 0;
}

:deep(th.col-nowrap),
:deep(td.col-nowrap) {
  white-space: nowrap;
}
</style>

<style>
.batch-view-drawer .ant-drawer-content-wrapper {
  max-width: 100%;
}
.batch-view-drawer .ant-drawer-body {
  padding: 16px 20px 20px;
  overflow-x: hidden;
}
.batch-view-drawer .ant-drawer-extra {
  margin-inline-end: 4px;
}
</style>
