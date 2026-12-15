<template>
  <div class="exec-tracking-page list-page">
    <div class="io-stat-row">
      <div class="io-stat-card" @click="applyScope('open')">
        <div class="io-stat-label">未完成合同</div>
        <div class="io-stat-value">{{ summary.unfinishedContracts }}</div>
        <div class="io-stat-extra">当前大阶段未到「已完成」</div>
      </div>
      <div class="io-stat-card" @click="applyScope('overdue')">
        <div class="io-stat-label">逾期合同</div>
        <div class="io-stat-value warn">{{ summary.overdueContracts }}</div>
        <div class="io-stat-extra">交期已过仍未发齐</div>
      </div>
      <div class="io-stat-card" @click="filterByMajor('design')">
        <div class="io-stat-label">设计未完</div>
        <div class="io-stat-value">{{ summary.designPending }}</div>
        <div class="io-stat-extra">停在「设计」大阶段</div>
      </div>
      <div class="io-stat-card" @click="filterByMajor('produce')">
        <div class="io-stat-label">生产中</div>
        <div class="io-stat-value">{{ summary.producing }}</div>
        <div class="io-stat-extra">停在「生产」大阶段</div>
      </div>
      <div class="io-stat-card" @click="filterByMajor('ship')">
        <div class="io-stat-label">可发未发</div>
        <div class="io-stat-value">{{ summary.shipPending }}</div>
        <div class="io-stat-extra">停在「发运」大阶段</div>
      </div>
    </div>

    <!-- 订单阶段数量：按销售单去重；不受当前阶段筛选影响；右侧放刷新与列显隐 -->
    <div class="stage-summary-bar">
      <div class="stage-summary-chips">
        <span class="stage-summary-label">订单阶段</span>
        <button
          v-for="item in stageSummary"
          :key="item.key"
          type="button"
          class="stage-chip"
          :class="{ active: applied.currentMajorKey === item.key }"
          @click="filterByMajor(item.key)"
        >
          <span class="stage-chip-name">{{ item.label }}</span>
          <span class="stage-chip-count">{{ item.count }}</span>
        </button>
        <button
          v-if="applied.currentMajorKey"
          type="button"
          class="stage-chip clear"
          @click="clearStageFilter"
        >
          清除阶段
        </button>
      </div>
      <a-space class="stage-summary-actions" :size="8">
        <a-button size="small" @click="handleRefresh">
          <ReloadOutlined />
          刷新
        </a-button>
        <TableColumnSettingButton @click="columnDrawerOpen = true" />
      </a-space>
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
            <template #contractNo>
              <a-form-item label="合同编号">
                <a-input
                  v-model:value="filters.contractNo"
                  allow-clear
                  placeholder="请输入"
                  size="small"
                />
              </a-form-item>
            </template>
            <template #salesOrderNo>
              <a-form-item label="销售单号">
                <a-input
                  v-model:value="filters.salesOrderNo"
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
                  placeholder="请选择"
                  size="small"
                  :options="salespersonOpts"
                />
              </a-form-item>
            </template>
            <template #currentMajorKey>
              <a-form-item label="当前阶段">
                <a-select
                  v-model:value="filters.currentMajorKey"
                  allow-clear
                  placeholder="请选择"
                  size="small"
                  :options="majorStageOpts"
                />
              </a-form-item>
            </template>
            <template #deliveryDateRange>
              <a-form-item label="交货日期">
                <a-range-picker
                  v-model:value="filters.deliveryDateRange"
                  size="small"
                  value-format="YYYY-MM-DD"
                />
              </a-form-item>
            </template>
            <template #overdueOnly>
              <a-form-item label="仅逾期">
                <a-checkbox v-model:checked="filters.overdueOnly">只看逾期</a-checkbox>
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

    <div class="table-card">
      <a-table
        :columns="mergedColumns"
        :data-source="pagedRows"
        row-key="rowKey"
        size="small"
        bordered
        :scroll="{ x: tableScrollX }"
        :pagination="false"
      >
        <template #bodyCell="{ column, record, index }">
          <template v-if="column.key === 'index'">
            {{ (pagination.current - 1) * pagination.pageSize + index + 1 }}
          </template>
          <template v-else-if="column.key === 'contractNo'">
            <a
              v-if="record.contractKey !== NO_CONTRACT_KEY && record.contractNo"
              class="link-code"
              @click.prevent="openContract(record)"
              >{{ record.contractNo }}</a
            >
            <span v-else>{{ displayCell(record.contractNo) }}</span>
          </template>
          <template v-else-if="column.key === 'orderMajor'">
            <a-tag :color="majorTagColor(record.orderMajorKey)">{{ record.orderMajorLabel }}</a-tag>
          </template>
          <template v-else-if="column.key === 'orderOverdue'">
            <a-tag :color="salesOrderOverdueStatusColor(record.orderOverdueStatus)">{{
              record.orderOverdueStatus
            }}</a-tag>
          </template>
          <template v-else-if="column.key === 'orderNo'">
            <a class="link-code" @click.prevent="openSalesOrder(record)">{{
              record.orderNo || '—'
            }}</a>
          </template>
          <template v-else-if="column.key === 'salesQty'">
            {{ record.salesQty == null ? '—' : formatQtyWithUnit(record.salesQty, record.unit) }}
          </template>
          <!-- 产品行关联单据：按业务类型展示采购/外协/工单（主产品本层） -->
          <template v-else-if="column.key === 'relatedDocs'">
            <div v-if="record.relatedDocs?.length" class="related-docs">
              <div
                v-for="doc in record.relatedDocs"
                :key="`${doc.kind}-${doc.docNo}`"
                class="related-doc-row"
              >
                <span class="related-doc-kind">{{ doc.kindLabel }}</span>
                <span class="related-doc-no">{{ doc.docNo }}</span>
                <a-tag size="small" :color="downstreamDocStatusColor(doc.status)">{{
                  doc.status
                }}</a-tag>
              </div>
            </div>
            <span v-else>—</span>
          </template>
          <template v-else-if="column.key === 'action'">
            <a-button type="link" size="small" @click="openTimeline(record)">履约进度</a-button>
          </template>
          <template v-else-if="column.dataIndex">
            {{ displayCell(record[column.dataIndex]) }}
          </template>
        </template>
      </a-table>

      <div class="table-pagination">
        <a-pagination
          v-model:current="pagination.current"
          v-model:page-size="pagination.pageSize"
          :total="filteredRows.length"
          :show-size-changer="true"
          :page-size-options="['10', '20', '50']"
          show-quick-jumper
          :show-total="(t) => `共 ${t} 条`"
        />
      </div>
    </div>

    <TableColumnSettingDrawer
      v-model:open="columnDrawerOpen"
      v-model:settings="columnSettings"
      :default-settings="defaultColumnSettings"
    />

    <SalesOrderExecutionTimelineDrawer
      :open="timelineOpen"
      :contract-no="timelineContractNo"
      :order-snapshots="timelineSnapshots"
      :initial-order-id="timelineOrderId"
      :initial-line-id="timelineLineId"
      @close="timelineOpen = false"
    />
  </div>
</template>

<script>
export default { name: 'SalesOrderExecutionTrackingView' }
</script>

<script setup>
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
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
import { getSalesContractByNo } from '@/store/salesContractStore'
import { salesOrderState } from '@/store/salesOrderStore'
import { formatQtyWithUnit } from '@/utils/numberFormat'
import { salesOrderOverdueStatusColor } from '@/utils/salesOrderLineList'
import {
  EXEC_MAJOR_STAGE_OPTIONS,
  NO_CONTRACT_KEY,
  findContractRowBySalesOrderNo,
  flattenExecutionLineRows,
  filterExecutionLineRows,
  summarizeExecutionLineRows,
} from '@/utils/salesOrderExecutionTracking'
import SalesOrderExecutionTimelineDrawer from './components/SalesOrderExecutionTimelineDrawer.vue'

const route = useRoute()
const router = useRouter()
const { openTab } = useTabs()

const filters = reactive({
  contractNo: '',
  salesOrderNo: '',
  customerName: undefined,
  salesperson: undefined,
  currentMajorKey: undefined,
  deliveryDateRange: null,
  overdueOnly: false,
  scope: '',
})

const applied = ref({ ...filters })

const filterFieldDefs = [
  { key: 'contractNo', label: '合同编号' },
  { key: 'salesOrderNo', label: '销售单号' },
  { key: 'customerName', label: '客户名称' },
  { key: 'salesperson', label: '业务员' },
  { key: 'currentMajorKey', label: '当前阶段' },
  { key: 'deliveryDateRange', label: '交货日期' },
  { key: 'overdueOnly', label: '仅逾期' },
]

const {
  filterSettingOpen,
  filterSettings,
  defaultFilterSettings,
  visibleFilterKeys,
  visibleFilterCount,
  openFilterSetting,
  applyFilterSettings,
} = useListFilterSettings('sales-order-exec-tracking-filter-v1', filterFieldDefs, { filters })

const customerOpts = customerOptions.map((c) => ({ label: c.label, value: c.value }))
const salespersonOpts = salespersonOptions.map((v) => ({ label: v, value: v }))
const majorStageOpts = [...EXEC_MAJOR_STAGE_OPTIONS, { label: '已完成', value: 'done' }]

/** 阶段胶囊固定顺序，含数量为 0 的阶段 */
const STAGE_CHIPS = majorStageOpts.map((s) => ({ key: s.value, label: s.label }))

/**
 * 明细视图列顺序：合同 → 订单 → 产品 → 关联单据 → 预计完成时间 → 行发货进度
 */
const baseColumns = [
  { title: '序号', key: 'index', width: 56, align: 'center' },
  { title: '合同编号', key: 'contractNo', dataIndex: 'contractNo', width: 140 },
  { title: '客户名称', key: 'customerName', dataIndex: 'customerName', width: 130, ellipsis: true },
  { title: '销售单号', key: 'orderNo', width: 140 },
  { title: '订单阶段', key: 'orderMajor', width: 96 },
  { title: '预计可发', key: 'expectedShipDate', dataIndex: 'expectedShipDate', width: 110 },
  { title: '阻塞提示', key: 'blockHint', dataIndex: 'blockHint', width: 120, ellipsis: true },
  { title: '订单逾期', key: 'orderOverdue', width: 88 },
  { title: '业务员', key: 'salesperson', dataIndex: 'salesperson', width: 90 },
  { title: '产品名称', key: 'productName', dataIndex: 'productName', width: 150, ellipsis: true },
  { title: '产品编码', key: 'productCode', dataIndex: 'productCode', width: 120, ellipsis: true },
  { title: '规格型号', key: 'specModel', dataIndex: 'specModel', width: 110, ellipsis: true },
  { title: '材质', key: 'material', dataIndex: 'material', width: 90, ellipsis: true },
  { title: '销售数量', key: 'salesQty', width: 100, align: 'right' },
  { title: '交货日期', key: 'lineDeliveryDate', dataIndex: 'lineDeliveryDate', width: 110 },
  { title: '关联单据', key: 'relatedDocs', width: 200 },
  {
    title: '预计完成时间',
    key: 'expectedCompleteDate',
    dataIndex: 'expectedCompleteDate',
    width: 120,
  },
  {
    title: '发货进度',
    key: 'shipProgressText',
    dataIndex: 'shipProgressText',
    width: 140,
    align: 'right',
  },
  { title: '操作', key: 'action', width: 88, fixed: 'right' },
]

const { columnSettings, columnDrawerOpen, displayColumns, tableScrollX, defaultColumnSettings } =
  useTableColumnSettings('sales-order-exec-tracking-v5', baseColumns, { minScrollX: 2700 })

const pagination = reactive({ current: 1, pageSize: 20 })
const tick = ref(0)

const allRows = computed(() => {
  void tick.value
  void salesOrderState.orders
  return flattenExecutionLineRows(salesOrderState.orders)
})

const filteredRows = computed(() =>
  filterExecutionLineRows(allRows.value, {
    ...applied.value,
    deliveryDateRange:
      applied.value.deliveryDateRange?.length === 2 ? applied.value.deliveryDateRange : null,
  }),
)

/** 阶段汇总基数：其它筛选仍生效，去掉当前阶段，避免点选后胶囊塌缩 */
const stageSummaryBaseRows = computed(() =>
  filterExecutionLineRows(allRows.value, {
    ...applied.value,
    currentMajorKey: undefined,
    deliveryDateRange:
      applied.value.deliveryDateRange?.length === 2 ? applied.value.deliveryDateRange : null,
  }),
)

const stageSummary = computed(() => {
  const seen = new Set()
  const counts = Object.fromEntries(STAGE_CHIPS.map((s) => [s.key, 0]))
  for (const row of stageSummaryBaseRows.value) {
    const id = String(row.orderId || '')
    if (!id || seen.has(id)) continue
    seen.add(id)
    if (counts[row.orderMajorKey] != null) counts[row.orderMajorKey] += 1
  }
  return STAGE_CHIPS.map((s) => ({ ...s, count: counts[s.key] }))
})

const summary = computed(() => summarizeExecutionLineRows(filteredRows.value))

const pagedRows = computed(() => {
  const start = (pagination.current - 1) * pagination.pageSize
  return filteredRows.value.slice(start, start + pagination.pageSize)
})

/** 合同列合并 */
const contractSpans = computed(() =>
  buildDetailRowSpans(pagedRows.value, (row) => String(row.contractKey || '')),
)
/** 订单列合并（同页内按 orderId 连续合并） */
const orderSpans = computed(() =>
  buildDetailRowSpans(pagedRows.value, (row) => String(row.orderId || '')),
)

const CONTRACT_MERGE_KEYS = new Set(['contractNo', 'customerName'])
const ORDER_MERGE_KEYS = new Set([
  'orderNo',
  'orderMajor',
  'expectedShipDate',
  'blockHint',
  'orderOverdue',
  'salesperson',
  'action',
])

const mergedColumns = computed(() =>
  displayColumns.value.map((col) => {
    if (CONTRACT_MERGE_KEYS.has(col.key)) {
      return {
        ...col,
        customCell: (_record, index) => ({
          rowSpan: contractSpans.value[index] ?? 1,
          style: { verticalAlign: 'middle' },
        }),
      }
    }
    if (ORDER_MERGE_KEYS.has(col.key)) {
      return {
        ...col,
        customCell: (_record, index) => ({
          rowSpan: orderSpans.value[index] ?? 1,
          style: { verticalAlign: 'middle' },
        }),
      }
    }
    return col
  }),
)

const timelineOpen = ref(false)
const timelineContractNo = ref('')
const timelineSnapshots = ref([])
const timelineOrderId = ref('')
const timelineLineId = ref('')

function displayCell(val) {
  if (val == null || val === '') return '—'
  return val
}

function majorTagColor(key) {
  if (key === 'done') return 'success'
  if (key === 'ship') return 'warning'
  if (key === 'produce') return 'processing'
  if (key === 'design') return 'default'
  return 'blue'
}

/** 下游工单/采购/外协状态色 */
function downstreamDocStatusColor(status) {
  const s = String(status || '')
  if (['已完成', '完成', '已关闭', '已入库'].includes(s)) return 'success'
  if (['执行中', '进行中', '已下发', '部分到货', '部分入库'].includes(s)) return 'processing'
  if (['待下发', '待审核', '待提交', '新建'].includes(s)) return 'warning'
  if (['终止', '已拒绝', '已取消', '暂停'].includes(s)) return 'error'
  return 'default'
}

function handleSearch() {
  applied.value = {
    ...filters,
    deliveryDateRange: filters.deliveryDateRange ? [...filters.deliveryDateRange] : null,
  }
  pagination.current = 1
}

function handleReset() {
  filters.contractNo = ''
  filters.salesOrderNo = ''
  filters.customerName = undefined
  filters.salesperson = undefined
  filters.currentMajorKey = undefined
  filters.deliveryDateRange = null
  filters.overdueOnly = false
  filters.scope = ''
  handleSearch()
}

function applyScope(scope) {
  filters.scope = scope
  filters.overdueOnly = scope === 'overdue'
  filters.currentMajorKey = undefined
  handleSearch()
}

function filterByMajor(key) {
  filters.scope = ''
  filters.overdueOnly = false
  filters.currentMajorKey = key
  handleSearch()
}

function clearStageFilter() {
  filters.currentMajorKey = undefined
  handleSearch()
}

function handleRefresh() {
  tick.value += 1
}

function openTimeline(record) {
  const pack = findContractRowBySalesOrderNo(filteredRows.value, record.orderNo)
  timelineContractNo.value = record.contractNo
  timelineSnapshots.value = pack?.children || [record.orderSnapshot].filter(Boolean)
  timelineOrderId.value = record.orderId || ''
  // 带入当前产品行，抽屉内可切换同单其它明细
  timelineLineId.value = record.lineId ? String(record.lineId) : ''
  timelineOpen.value = true
}

function openSalesOrder(record) {
  const path = `/sales/orders/${record.orderId}`
  openTab(path, `销售订单 ${record.orderNo}`)
  router.push(path)
}

/** 合同编号跳转合同详情 */
function openContract(record) {
  const no = String(record.contractNo || '').trim()
  if (!no || record.contractKey === NO_CONTRACT_KEY) return
  const contract = getSalesContractByNo(no)
  if (!contract?.id) {
    message.info('未找到对应合同')
    return
  }
  const path = `/contracts/${contract.id}`
  openTab(path, `合同 ${contract.contractNo || no}`)
  router.push(path)
}

function applyRouteQuery() {
  const q = route.query || {}
  if (q.salesOrderNo) filters.salesOrderNo = String(q.salesOrderNo)
  if (q.contractNo) filters.contractNo = String(q.contractNo)
  handleSearch()
  if (q.salesOrderNo) {
    const pack = findContractRowBySalesOrderNo(filteredRows.value, q.salesOrderNo)
    if (pack?.children?.length) {
      const snap = pack.children.find((c) => c.orderNo === q.salesOrderNo) || pack.children[0]
      timelineContractNo.value = pack.contractNo
      timelineSnapshots.value = pack.children
      timelineOrderId.value = snap.orderId
      timelineOpen.value = true
    }
  }
}

watch(
  () => [route.query.salesOrderNo, route.query.contractNo],
  () => applyRouteQuery(),
)

onMounted(() => {
  applyRouteQuery()
})
</script>

<style lang="less" scoped>
.exec-tracking-page {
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
  flex: 1 1 160px;
  min-width: 140px;
  padding: 16px 20px;
  background: linear-gradient(180deg, #e8f3ff 0%, #ffffff 70%);
  border: 1px solid #d6e4ff;
  border-radius: 8px;
  cursor: pointer;
  transition:
    box-shadow 0.2s,
    transform 0.2s;

  &:nth-child(2) {
    background: linear-gradient(180deg, #fff1f0 0%, #ffffff 70%);
    border-color: #ffd8d4;
  }

  &:nth-child(3) {
    background: linear-gradient(180deg, #f3eeff 0%, #ffffff 70%);
    border-color: #e4d9ff;
  }

  &:nth-child(4) {
    background: linear-gradient(180deg, #e8fff3 0%, #ffffff 70%);
    border-color: #c8f0dc;
  }

  &:nth-child(5) {
    background: linear-gradient(180deg, #fff7e8 0%, #ffffff 70%);
    border-color: #ffe4ba;
  }

  &:hover {
    box-shadow: 0 2px 8px rgba(0, 0, 0, 0.08);
    transform: translateY(-1px);
  }
}

.io-stat-label {
  font-size: 12px;
  color: var(--text-3, #86909c);
}

.io-stat-value {
  margin-top: 4px;
  font-size: 20px;
  font-weight: 600;
  color: var(--text-1, #1f2329);

  &.warn {
    color: #f5222d;
  }
}

.io-stat-extra {
  margin-top: 4px;
  font-size: 12px;
  color: var(--text-3, #86909c);
}

.stage-summary-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 8px;
  padding: 10px 12px;
  background: #fff;
  border-radius: 8px;
}

.stage-summary-chips {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  flex: 1;
  min-width: 0;
}

.stage-summary-actions {
  flex-shrink: 0;
  margin-left: auto;
}

.stage-summary-label {
  font-size: var(--fs-body, 12px);
  line-height: var(--lh-body, 18px);
  font-weight: 600;
  color: var(--text-2, #4e5969);
  margin-right: 4px;
}

.stage-chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 4px 10px;
  border: 1px solid #e5e6eb;
  border-radius: 16px;
  background: #f7f8fa;
  cursor: pointer;
  font-size: var(--fs-body, 12px);
  line-height: var(--lh-body, 18px);
  color: var(--text-1, #1f2329);

  &:hover {
    border-color: #91caff;
    background: #e6f4ff;
  }

  &.active {
    border-color: #1677ff;
    background: #e6f4ff;
    color: #1677ff;
  }

  &.clear {
    border-style: dashed;
    color: var(--text-3, #86909c);
  }
}

.stage-chip-count {
  min-width: 18px;
  padding: 0 6px;
  border-radius: 10px;
  background: #1677ff;
  color: #fff;
  font-weight: 600;
  text-align: center;
}

.filter-card {
  margin-bottom: 8px;
  padding: 12px;
  background: #fff;
  border-radius: 8px;
}

.table-card {
  padding: 8px 12px 12px;
  background: #fff;
  border-radius: 8px;
}

.link-code {
  color: #1677ff;
  cursor: pointer;
  &:hover {
    color: #4096ff;
  }
}

.related-docs {
  display: flex;
  flex-direction: column;
  gap: 4px;
  line-height: 1.4;
}

.related-doc-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 4px;
  font-size: 12px;
}

.related-doc-kind {
  color: var(--text-2, #4e5969);
}

.related-doc-no {
  color: var(--text-1, #1f2329);
}

.table-pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 12px;
}
</style>
