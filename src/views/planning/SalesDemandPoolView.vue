<template>
  <div class="list-page demand-pool-page">
    <div class="filter-card">
      <a-form :model="filters" layout="inline" class="filter-form horizontal-form">
        <ListFilterBar
          storage-key="sales-demand-pool-filter-v1"
          :field-defs="filterFieldDefs"
          :filters="filters"
          search-text="查询"
          reset-text="重置"
          @search="applySearch"
          @reset="resetSearch"
        >
          <template #bucket>
            <a-form-item label="汇总">
              <a-radio-group v-model:value="bucket" size="small" button-style="solid">
                <a-radio-button value="week">按周</a-radio-button>
                <a-radio-button value="month">按月</a-radio-button>
              </a-radio-group>
            </a-form-item>
          </template>
          <template #status>
            <a-form-item label="状态">
              <a-select
                v-model:value="filters.status"
                allow-clear
                size="small"
                :options="statusOptions"
                placeholder="全部状态"
              />
            </a-form-item>
          </template>
          <template #salesOrderNo>
            <a-form-item label="销售订单">
              <a-input
                v-model:value="filters.salesOrderNo"
                allow-clear
                size="small"
                placeholder="销售订单号"
              />
            </a-form-item>
          </template>
          <template #productName>
            <a-form-item label="产品名称">
              <a-input
                v-model:value="filters.productName"
                allow-clear
                size="small"
                placeholder="产品名称"
              />
            </a-form-item>
          </template>
          <template #productCode>
            <a-form-item label="产品编码">
              <a-input
                v-model:value="filters.productCode"
                allow-clear
                size="small"
                placeholder="产品编码"
              />
            </a-form-item>
          </template>
          <template #createdAtRange>
            <a-form-item label="入池时间">
              <a-range-picker
                v-model:value="filters.createdAtRange"
                size="small"
                style="width: 100%"
                value-format="YYYY-MM-DD"
              />
            </a-form-item>
          </template>
        </ListFilterBar>
      </a-form>
    </div>

    <div class="toolbar-row">
      <a-space>
        <a-button
          type="primary"
          size="small"
          :disabled="!selectedRowKeys.length"
          @click="openMerge"
        >
          合并排产 ({{ selectedRowKeys.length }})
        </a-button>
        <a-button size="small" :disabled="!hasActiveSelection" @click="clearSelection">
          清空选择
        </a-button>
      </a-space>
      <a-space :size="4" class="toolbar-icons">
        <a-tooltip title="刷新列表">
          <a-button type="text" size="small" @click="refreshList">
            <ReloadOutlined />
          </a-button>
        </a-tooltip>
      </a-space>
    </div>

    <div class="summary-panel">
      <div class="summary-hint">
        <InfoCircleOutlined class="summary-hint-icon" />
        <span class="summary-hint-text">{{ summaryText }}</span>
        <a-button
          v-if="periodSummaries.length > SUMMARY_CARD_LIMIT"
          type="link"
          size="small"
          class="summary-toggle"
          @click="summaryExpanded = !summaryExpanded"
        >
          {{ summaryExpanded ? '收起 ▴' : `展开全部 (${periodSummaries.length}) ▾` }}
        </a-button>
      </div>
      <template v-if="periodSummaries.length">
        <div class="summary-cards">
          <div
            v-for="row in visibleSummaries"
            :key="row.key"
            class="summary-card"
            :class="{ active: activeBucketKey === row.key }"
            @click="selectBucket(row)"
          >
            <div class="summary-name">{{ row.productCode }} {{ row.productName }}</div>
            <div class="summary-period">{{ row.periodLabel }}</div>
            <div class="summary-qty">
              待排 {{ formatQty(row.remainingQty) }} {{ row.unit }} · {{ row.lineCount }} 行
            </div>
          </div>
        </div>
      </template>
      <a-empty v-else :image="false" description="暂无待排汇总" />
    </div>

    <a-tabs v-model:activeKey="listTab" size="small" class="list-status-tabs" @change="onTabChange">
      <a-tab-pane key="pending" :tab="`待排 (${pendingCount})`" />
      <a-tab-pane key="all" :tab="`全部 (${allCount})`" />
    </a-tabs>

    <div class="table-card">
      <a-table
        :columns="columns"
        :data-source="rows"
        row-key="id"
        size="small"
        :row-selection="rowSelection"
        :pagination="pagination"
        :scroll="{ x: 1480 }"
        @change="onTableChange"
      >
        <template #bodyCell="{ column, record, index }">
          <template v-if="column.key === 'index'">
            {{ (pagination.current - 1) * pagination.pageSize + index + 1 }}
          </template>
          <template v-else-if="column.key === 'status'">
            <a-tag :color="statusColor[record.status] || 'default'">
              {{ statusLabel[record.status] || '—' }}
            </a-tag>
          </template>
          <template v-else-if="column.key === 'formula'">
            <template v-if="record.hasActiveFormula">
              <span :title="record.formulaText">{{ record.formulaText || '—' }}</span>
            </template>
            <a-tag v-else color="warning">无配方</a-tag>
          </template>
          <template v-else-if="column.key === 'qty'">
            {{ formatQtyWithUnit(record.qty, record.unit) }}
          </template>
          <template v-else-if="column.key === 'allocatedQty'">
            {{ formatQtyWithUnit(record.allocatedQty, record.unit) }}
          </template>
          <template v-else-if="column.key === 'remainingQty'">
            {{ formatQtyWithUnit(record.remainingQty, record.unit) }}
          </template>
          <template v-else-if="column.key === 'period'">
            {{ deliveryBucketLabel(record.deliveryDate, bucket) }}
          </template>
          <template v-else-if="column.key === 'plans'">
            <template v-if="record.planLinks?.length">
              <a
                v-for="link in record.planLinks"
                :key="link.feedPlanId + link.at"
                class="link"
                @click="goPlan(link.feedPlanId)"
              >
                {{ link.planNo }}({{ formatQty(link.qty) }})
              </a>
            </template>
            <span v-else>—</span>
          </template>
          <template v-else-if="column.key === 'salesOrderNo'">
            <a class="link" @click="goSalesOrder(record.salesOrderId)">{{
              record.salesOrderNo || '—'
            }}</a>
          </template>
          <template v-else-if="column.key === 'action'">
            <a-button
              v-if="canSkipDemand(record)"
              type="link"
              size="small"
              class="action-link"
              @click="handleSkip(record)"
            >
              不排产
            </a-button>
            <span v-else>—</span>
          </template>
        </template>
      </a-table>
    </div>

    <MergeSalesDemandModal
      v-model:open="mergeOpen"
      :demand-ids="selectedRowKeys"
      @success="onMergeSuccess"
    />
  </div>
</template>

<script setup>
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { Modal, message } from 'ant-design-vue'
import { InfoCircleOutlined, ReloadOutlined } from '@ant-design/icons-vue'
import dayjs from 'dayjs'
import ListFilterBar from '@/components/ListFilterBar.vue'
import { useTabs } from '@/composables/useTabs'
import MergeSalesDemandModal from '@/views/planning/MergeSalesDemandModal.vue'
import {
  DEMAND_STATUS,
  DEMAND_STATUS_COLOR,
  DEMAND_STATUS_LABEL,
  deliveryBucketLabel,
  formatDemandFormulaText,
  listSalesDemands,
  resolveDemandActiveFormula,
  salesDemandPoolState,
  skipDemandFromScheduling,
  summarizeOpenDemandsByProductPeriod,
} from '@/store/salesDemandPoolStore'
import { formulaState } from '@/store/processFormulaStore'
import { formatQty, formatQtyWithUnit } from '@/utils/numberFormat'

const SUMMARY_CARD_LIMIT = 6

const route = useRoute()
const router = useRouter()
const { openTab } = useTabs()

const listTab = ref('pending')
const filters = reactive({
  status: undefined,
  salesOrderNo: '',
  productName: '',
  productCode: '',
  createdAtRange: null,
  salesOrderId: '',
})
const filterFieldDefs = [
  { key: 'bucket', label: '汇总', skipClear: true },
  { key: 'status', label: '状态', clearTo: undefined },
  { key: 'salesOrderNo', label: '销售订单', clearTo: '' },
  { key: 'productName', label: '产品名称', clearTo: '' },
  { key: 'productCode', label: '产品编码', clearTo: '' },
  { key: 'createdAtRange', label: '入池时间', clearTo: null },
]
const applied = reactive({
  status: '',
  salesOrderNo: '',
  productName: '',
  productCode: '',
  createdAtFrom: '',
  createdAtTo: '',
  salesOrderId: '',
})
const bucket = ref('week')
const activeBucketKey = ref('')
const selectedRowKeys = ref([])
const mergeOpen = ref(false)
const autoMergeOnce = ref(false)
const summaryExpanded = ref(false)
const listTick = ref(0)
const pagination = reactive({
  current: 1,
  pageSize: 20,
  size: 'small',
  showSizeChanger: true,
  showTotal: (n) => `共 ${n} 条`,
})

const statusLabel = {
  ...DEMAND_STATUS_LABEL,
  [DEMAND_STATUS.CANCELLED]: '不排产',
}
const statusColor = DEMAND_STATUS_COLOR
const statusOptions = computed(() => {
  const base = [
    { value: DEMAND_STATUS.OPEN, label: DEMAND_STATUS_LABEL[DEMAND_STATUS.OPEN] },
    { value: DEMAND_STATUS.PARTIAL, label: DEMAND_STATUS_LABEL[DEMAND_STATUS.PARTIAL] },
  ]
  if (listTab.value === 'all') {
    return [
      ...base,
      { value: DEMAND_STATUS.CLOSED, label: DEMAND_STATUS_LABEL[DEMAND_STATUS.CLOSED] },
      { value: DEMAND_STATUS.CANCELLED, label: '不排产' },
    ]
  }
  return base
})

const columns = [
  { title: '序号', key: 'index', width: 56, align: 'center', fixed: 'left' },
  { title: '状态', key: 'status', width: 100, fixed: 'left' },
  { title: '销售订单', key: 'salesOrderNo', dataIndex: 'salesOrderNo', width: 140 },
  { title: '产品编码', dataIndex: 'productCode', key: 'productCode', width: 120 },
  { title: '产品名称', dataIndex: 'productName', key: 'productName', width: 140 },
  { title: '配方', key: 'formula', width: 160, ellipsis: true },
  { title: '交期', dataIndex: 'deliveryDate', key: 'deliveryDate', width: 110 },
  { title: '交期桶', key: 'period', width: 160 },
  { title: '需求量', key: 'qty', width: 120, align: 'right' },
  { title: '已纳入', key: 'allocatedQty', width: 120, align: 'right' },
  { title: '待排', key: 'remainingQty', width: 120, align: 'right' },
  { title: '关联计划', key: 'plans', width: 180 },
  { title: '入池时间', dataIndex: 'createdAt', key: 'createdAt', width: 140 },
  { title: '操作', key: 'action', width: 88, fixed: 'right' },
]

function enrichDemandRow(row) {
  void formulaState.formulas
  const formula = resolveDemandActiveFormula(row.itemId)
  return {
    ...row,
    hasActiveFormula: Boolean(formula),
    formulaText: formatDemandFormulaText(row.itemId),
  }
}

function matchListTab(row) {
  if (listTab.value === 'pending') {
    return row.status === DEMAND_STATUS.OPEN || row.status === DEMAND_STATUS.PARTIAL
  }
  return true
}

function matchAppliedFilters(row) {
  if (applied.status && row.status !== applied.status) return false
  if (applied.salesOrderId && row.salesOrderId !== applied.salesOrderId) return false
  if (applied.salesOrderNo) {
    const kw = applied.salesOrderNo.toLowerCase()
    if (
      !String(row.salesOrderNo || '')
        .toLowerCase()
        .includes(kw)
    )
      return false
  }
  if (applied.productName) {
    const kw = applied.productName.toLowerCase()
    if (
      !String(row.productName || '')
        .toLowerCase()
        .includes(kw)
    )
      return false
  }
  if (applied.productCode) {
    const kw = applied.productCode.toLowerCase()
    if (
      !String(row.productCode || '')
        .toLowerCase()
        .includes(kw)
    )
      return false
  }
  if (applied.createdAtFrom || applied.createdAtTo) {
    const created = dayjs(row.createdAt)
    if (!created.isValid()) return false
    if (applied.createdAtFrom && created.isBefore(dayjs(applied.createdAtFrom).startOf('day'))) {
      return false
    }
    if (applied.createdAtTo && created.isAfter(dayjs(applied.createdAtTo).endOf('day'))) {
      return false
    }
  }
  return true
}

const allFilteredRows = computed(() => {
  void salesDemandPoolState.demands
  void listTick.value
  return listSalesDemands({}).filter(matchAppliedFilters)
})

const pendingCount = computed(
  () =>
    allFilteredRows.value.filter(
      (row) => row.status === DEMAND_STATUS.OPEN || row.status === DEMAND_STATUS.PARTIAL,
    ).length,
)
const allCount = computed(() => allFilteredRows.value.length)

const rows = computed(() => {
  void formulaState.formulas
  let list = allFilteredRows.value.filter(matchListTab)
  if (activeBucketKey.value) {
    const hit = periodSummaries.value.find((row) => row.key === activeBucketKey.value)
    if (hit) {
      const idSet = new Set(hit.demandIds)
      list = list.filter((row) => idSet.has(row.id))
    }
  }
  return list.map(enrichDemandRow)
})

const periodSummaries = computed(() => {
  void salesDemandPoolState.demands
  void bucket.value
  void listTick.value
  let list = summarizeOpenDemandsByProductPeriod(bucket.value)
  const visibleIds = new Set(
    allFilteredRows.value
      .filter((row) => row.status === DEMAND_STATUS.OPEN || row.status === DEMAND_STATUS.PARTIAL)
      .map((row) => row.id),
  )
  list = list
    .map((row) => ({
      ...row,
      demandIds: row.demandIds.filter((id) => visibleIds.has(id)),
    }))
    .filter((row) => row.demandIds.length)
    .map((row) => {
      const lines = row.demandIds
        .map((id) => salesDemandPoolState.demands.find((d) => d.id === id))
        .filter(Boolean)
      return {
        ...row,
        lineCount: lines.length,
        remainingQty: lines.reduce((s, d) => s + (Number(d.remainingQty) || 0), 0),
      }
    })
  return list
})

const visibleSummaries = computed(() => {
  if (summaryExpanded.value || periodSummaries.value.length <= SUMMARY_CARD_LIMIT) {
    return periodSummaries.value
  }
  return periodSummaries.value.slice(0, SUMMARY_CARD_LIMIT)
})

const summaryText = computed(() => {
  const openQty = periodSummaries.value.reduce((s, row) => s + (Number(row.remainingQty) || 0), 0)
  return `按产品+交期${bucket.value === 'month' ? '月' : '周'}汇总：${periodSummaries.value.length} 组，待排合计 ${formatQty(openQty)}。「待排」Tab 只看待排；「全部」可查已纳入 / 不排产历史。`
})

const rowSelection = computed(() => ({
  selectedRowKeys: selectedRowKeys.value,
  onChange: (keys) => {
    selectedRowKeys.value = keys
  },
  getCheckboxProps: (record) => ({
    disabled: !(Number(record.remainingQty) > 0) || !record.hasActiveFormula,
  }),
}))

function canSkipDemand(record) {
  return (
    record?.status !== DEMAND_STATUS.CANCELLED &&
    record?.status !== DEMAND_STATUS.CLOSED &&
    Number(record?.remainingQty) > 0
  )
}

function applySearch() {
  applied.status = filters.status || ''
  applied.salesOrderNo = String(filters.salesOrderNo || '').trim()
  applied.productName = String(filters.productName || '').trim()
  applied.productCode = String(filters.productCode || '').trim()
  applied.salesOrderId = filters.salesOrderId || ''
  const range = filters.createdAtRange
  applied.createdAtFrom = Array.isArray(range) && range[0] ? String(range[0]) : ''
  applied.createdAtTo = Array.isArray(range) && range[1] ? String(range[1]) : ''
  activeBucketKey.value = ''
  pagination.current = 1
}

function resetSearch() {
  filters.status = undefined
  filters.salesOrderNo = ''
  filters.productName = ''
  filters.productCode = ''
  filters.createdAtRange = null
  filters.salesOrderId = ''
  applied.status = ''
  applied.salesOrderNo = ''
  applied.productName = ''
  applied.productCode = ''
  applied.createdAtFrom = ''
  applied.createdAtTo = ''
  applied.salesOrderId = ''
  activeBucketKey.value = ''
  selectedRowKeys.value = []
  pagination.current = 1
}

function onTabChange() {
  // 切到待排时，若状态筛的是历史态则清空
  if (
    listTab.value === 'pending' &&
    (filters.status === DEMAND_STATUS.CLOSED || filters.status === DEMAND_STATUS.CANCELLED)
  ) {
    filters.status = undefined
    applied.status = ''
  }
  selectedRowKeys.value = []
  pagination.current = 1
}

const hasActiveSelection = computed(
  () => selectedRowKeys.value.length > 0 || Boolean(activeBucketKey.value),
)

function clearSelection() {
  selectedRowKeys.value = []
  // 汇总卡筛选也一并清掉，恢复完整待排/全部列表
  activeBucketKey.value = ''
}

function refreshList() {
  listTick.value += 1
  selectedRowKeys.value = []
  activeBucketKey.value = ''
  pagination.current = 1
  message.success('列表已刷新')
}

function selectBucket(row) {
  // 再点同一张卡 = 取消筛选
  if (activeBucketKey.value === row.key) {
    clearSelection()
    return
  }
  activeBucketKey.value = row.key
  const selectable = rows.value
    .filter((d) => row.demandIds.includes(d.id) && d.hasActiveFormula && Number(d.remainingQty) > 0)
    .map((d) => d.id)
  selectedRowKeys.value = selectable
  const skipped = row.demandIds.length - selectable.length
  if (skipped > 0) {
    message.info(`已自动跳过 ${skipped} 行无配方或不可排产需求`)
  }
}

function openMerge() {
  if (!selectedRowKeys.value.length) {
    message.warning('请先勾选待排需求')
    return
  }
  const selected = rows.value.filter((row) => selectedRowKeys.value.includes(row.id))
  const source =
    selected.length > 0
      ? selected
      : selectedRowKeys.value
          .map((id) => salesDemandPoolState.demands.find((d) => d.id === id))
          .filter(Boolean)
          .map(enrichDemandRow)
  const noFormula = source.filter((row) => !row.hasActiveFormula)
  if (noFormula.length) {
    message.warning(
      `以下产品无生效配方，不可排产：${[...new Set(noFormula.map((r) => r.productName || r.productCode))].join('、')}`,
    )
    return
  }
  const itemIds = [...new Set(source.map((row) => row.itemId))]
  if (itemIds.length > 1) {
    message.warning('一次只能合并同一产品的需求')
    return
  }
  mergeOpen.value = true
}

function handleSkip(record) {
  Modal.confirm({
    title: '确认不排产',
    content: `将「${record.salesOrderNo || '—'} · ${record.productName || record.productCode || '—'}」待排量移出需求池，不再参与合并排产。已纳入计划的数量会保留。`,
    okText: '不排产',
    okType: 'danger',
    onOk: () => {
      const res = skipDemandFromScheduling(record.id)
      if (!res.ok) {
        message.warning(res.message)
        return
      }
      message.success(res.message)
      selectedRowKeys.value = selectedRowKeys.value.filter((id) => id !== record.id)
    },
  })
}

function onMergeSuccess() {
  selectedRowKeys.value = []
  activeBucketKey.value = ''
}

function onTableChange(pag) {
  if (pag?.current) pagination.current = pag.current
  if (pag?.pageSize) pagination.pageSize = pag.pageSize
}

function goPlan(id) {
  const path = `/planning/production-plan/${id}`
  openTab(path, '生产计划详情')
  router.push(path)
}

function goSalesOrder(id) {
  if (!id) return
  const path = `/sales/orders/${id}`
  openTab(path, '销售订单详情')
  router.push(path)
}

function applyRouteQuery() {
  const q = route.query || {}
  if (q.salesOrderId) {
    filters.salesOrderId = String(q.salesOrderId)
    applied.salesOrderId = String(q.salesOrderId)
  }
  if (q.demandIds) {
    const ids = String(q.demandIds)
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
    selectedRowKeys.value = ids
  }
  if (q.merge === '1' || q.merge === 'true') {
    autoMergeOnce.value = true
  }
}

onMounted(() => {
  applyRouteQuery()
  if (autoMergeOnce.value && selectedRowKeys.value.length) {
    autoMergeOnce.value = false
    openMerge()
  }
})

watch(
  () => route.query,
  () => applyRouteQuery(),
)
</script>

<style scoped lang="less">
.demand-pool-page {
  margin: -12px;
  padding: 12px;
  display: flex;
  flex-direction: column;
  gap: 8px;

  /* 统一 8px：覆盖 list-page 全局 margin-bottom，避免叠成 16px */
  .filter-card,
  .toolbar-row,
  .summary-panel,
  .table-card {
    margin-bottom: 0 !important;
  }
}

.filter-card,
.toolbar-row,
.summary-panel,
.table-card {
  background: #fff;
  border-radius: 8px;
  padding: 12px;
}

.toolbar-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  min-height: 48px;
  padding-top: 8px;
  padding-bottom: 8px;
}

.toolbar-icons {
  color: rgba(0, 0, 0, 0.65);
}

.summary-panel {
  border: 1px solid var(--divider, #e5e6eb);
}

.summary-hint {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 8px;
  font-size: 13px;
  line-height: 22px;
  color: var(--primary, #307068);
}

.summary-hint-icon {
  flex-shrink: 0;
  color: var(--primary, #307068);
}

.summary-hint-text {
  flex: 1;
  min-width: 0;
}

.summary-toggle {
  flex-shrink: 0;
  height: auto;
  padding: 0;
  line-height: 22px;
}

.list-status-tabs {
  margin-bottom: 0 !important;
  background: #fff;
  border: 1px solid var(--divider, #e5e6eb);
  border-bottom: none;
  border-radius: 8px 8px 0 0;
  padding: 0 12px;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.05);

  :deep(.ant-tabs-nav) {
    margin: 0;
  }

  :deep(.ant-tabs-nav::before) {
    border-bottom-color: #f0f0f0;
  }
}

.list-status-tabs + .table-card {
  border-radius: 0 0 8px 8px;
}

.summary-cards {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  padding: 0;
  background: transparent;
}

.summary-card {
  min-width: 220px;
  max-width: 280px;
  flex: 1 1 220px;
  padding: 12px 16px;
  border: 1px solid #e5e6eb;
  border-radius: 8px;
  cursor: pointer;
  transition:
    border-color 0.15s,
    background 0.15s;
  &:hover,
  &.active {
    border-color: var(--primary, #307068);
    background: var(--primary-bg, #e7f3f1);
  }
}

.summary-name {
  font-weight: 600;
  color: #1f2329;
  margin-bottom: 2px;
}

.summary-period {
  font-size: 12px;
  color: #4e5969;
  margin-bottom: 4px;
}

.summary-qty {
  font-size: 14px;
  color: var(--primary, #307068);
}

.link {
  color: #1677ff;
  cursor: pointer;
  margin-right: 8px;
}

.action-link {
  padding: 0;
  height: auto;
}
</style>
