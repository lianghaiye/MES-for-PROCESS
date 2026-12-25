<template>
  <div class="stock-replenish-panel">
    <div class="filter-card">
      <a-form :model="filters" layout="inline" class="filter-form horizontal-form">
        <ListFilterBar
          storage-key="stock-replenish-filter-v1"
          :field-defs="filterFieldDefs"
          :filters="filters"
          search-text="搜索"
          reset-text="清空"
          @search="applyFilters"
          @reset="resetFilters"
        >
          <template #alertSource>
            <a-form-item label="来源">
              <a-select
                v-model:value="filters.alertSource"
                allow-clear
                placeholder="全部"
                size="small"
                style="width: 100%"
                :options="sourceFilterOpts"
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
            <a-form-item label="编码">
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
        </ListFilterBar>
      </a-form>
    </div>

    <div class="toolbar-row">
      <a-space wrap :size="8">
        <a-button size="small" @click="refreshRows">
          <ReloadOutlined />
          刷新预警
        </a-button>
        <a-tooltip :title="batchDisabledTip">
          <span class="batch-btn-wrap">
            <a-button
              type="primary"
              size="small"
              :disabled="batchExecuteDisabled"
              @click="handleConfirm()"
            >
              批量执行（{{ selectedKeys.length }}）
            </a-button>
          </span>
        </a-tooltip>
      </a-space>
      <a-space :size="4" class="toolbar-icons">
        <TableColumnSettingButton @click="columnDrawerOpen = true" />
      </a-space>
    </div>

    <a-tabs
      v-model:active-key="kindTab"
      size="small"
      class="list-status-tabs"
      @change="onKindTabChange"
    >
      <a-tab-pane :key="STOCK_ALERT_KIND.BELOW_MIN" :tab="`超低 (${belowMinCount})`" />
      <a-tab-pane :key="STOCK_ALERT_KIND.ABOVE_MAX" :tab="`超高 (${aboveMaxCount})`" />
    </a-tabs>

    <div class="table-card">
      <a-table
        size="small"
        row-key="key"
        bordered
        :columns="displayColumns"
        :data-source="pagedRows"
        :pagination="false"
        :row-selection="rowSelection"
        :scroll="{ y: tableScrollY, x: tableScrollX }"
        class="replenish-table"
      >
        <template #bodyCell="{ column, record, index }">
          <template v-if="column.key === 'index'">
            {{ rowIndex(index) }}
          </template>
          <template v-else-if="column.key === 'source'">
            <a-tag
              v-if="record.alertSource === 'production-plan' || record.fromProductionPlan"
              color="purple"
            >
              生产计划
            </a-tag>
            <a-tag v-else color="cyan">预警</a-tag>
          </template>
          <template v-else-if="column.key === 'planNos'">
            <template v-if="(record.planNos || []).length">
              <a
                v-for="(no, idx) in record.planNos"
                :key="`${record.key}-${no}`"
                class="plan-link"
                @click.prevent="goProductionPlan(record, no)"
              >
                {{ no }}<template v-if="idx < record.planNos.length - 1">、</template>
              </a>
            </template>
            <span v-else class="muted">—</span>
          </template>
          <template v-else-if="column.key === 'availableStock'">
            {{ formatQtyWithUnit(record.availableStock, record.unit) }}
          </template>
          <template v-else-if="column.key === 'inTransit'">
            <a-tooltip v-if="record.inTransitTip" :title="record.inTransitTip">
              <span>{{ record.inTransitText || '—' }}</span>
            </a-tooltip>
            <span v-else>{{ record.inTransitText || '—' }}</span>
          </template>
          <template v-else-if="column.key === 'planQty'">
            <a-input-number
              v-model:value="record.planQty"
              size="small"
              :min="0"
              :precision="2"
              :disabled="!canExecuteReplenish(record)"
              style="width: 100%"
            />
          </template>
          <template v-else-if="column.key === 'actionSelect'">
            <a-select
              v-model:value="record.action"
              size="small"
              style="width: 100%"
              :options="actionOpts"
              :disabled="!canExecuteReplenish(record)"
            />
          </template>
          <template v-else-if="column.key === 'bomLabel'">
            {{ record.bomLabel || '-' }}
          </template>
          <template v-else-if="column.key === 'action'">
            <a-tooltip :title="replenishDisabledTip(record)">
              <span class="action-btn-wrap">
                <a-button
                  type="link"
                  size="small"
                  :disabled="!canExecuteReplenish(record)"
                  @click="handleConfirm([record.key])"
                >
                  执行补货
                </a-button>
              </span>
            </a-tooltip>
          </template>
        </template>
      </a-table>
      <div class="table-pagination">
        <a-pagination
          v-model:current="pagination.current"
          v-model:page-size="pagination.pageSize"
          :total="filteredRows.length"
          size="small"
          show-size-changer
          :page-size-options="['10', '20', '50', '100']"
          :show-total="(t) => `共 ${t} 条`"
          show-quick-jumper
        />
      </div>
    </div>

    <GeneratePurchaseRequisitionModal
      v-model:open="purchaseModalOpen"
      column-mode="replenish"
      :order="modalOrder"
      :materials="modalMaterials"
      @saved="(req) => onPurchaseSaved(req, afterExecuteCleanup)"
    />

    <GenerateWorkOrderModal
      v-model:open="workOrderModalOpen"
      :order="modalOrder"
      :materials="modalMaterials"
      @save="(saved) => onWorkOrderSaved(saved, afterExecuteCleanup)"
    />

    <GenerateOutsourceWorkOrderModal
      v-model:open="outsourceModalOpen"
      column-mode="replenish"
      :order="modalOrder"
      :materials="modalMaterials"
      @save="(saved) => onOutsourceSaved(saved, afterExecuteCleanup)"
    />

    <TableColumnSettingDrawer
      v-model:open="columnDrawerOpen"
      v-model:settings="columnSettings"
      :default-settings="defaultColumnSettings"
      title="列显隐"
    />
  </div>
</template>

<script setup>
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { message } from 'ant-design-vue'
import { ReloadOutlined } from '@ant-design/icons-vue'
import ListFilterBar from '@/components/ListFilterBar.vue'
import { useRoute, useRouter } from 'vue-router'
import { useTabs } from '@/composables/useTabs'
import { useReplenishExecute } from '@/composables/useReplenishExecute'
import {
  STOCK_ALERT_KIND,
  STOCK_ALERT_SOURCE,
  STOCK_ALERT_SOURCE_OPTIONS,
  STOCK_REPLENISH_ACTION_OPTIONS,
  listStockReplenishSuggestions,
  resolveRowAlertKind,
} from '@/utils/stockReplenish'
import { formatQtyWithUnit } from '@/utils/numberFormat'
import GeneratePurchaseRequisitionModal from './GeneratePurchaseRequisitionModal.vue'
import GenerateWorkOrderModal from './GenerateWorkOrderModal.vue'
import GenerateOutsourceWorkOrderModal from './GenerateOutsourceWorkOrderModal.vue'
import TableColumnSettingDrawer from '@/components/TableColumnSettingDrawer.vue'
import TableColumnSettingButton from '@/components/TableColumnSettingButton.vue'
import { useTableColumnSettings } from '@/composables/useTableColumnSettings'

defineProps({
  tableScrollY: { type: [Number, String], default: 'calc(100vh - 300px)' },
})

const emit = defineEmits(['created'])

const route = useRoute()
const router = useRouter()
const { openTab } = useTabs()

const rows = ref([])
const selectedKeys = ref([])

const {
  purchaseModalOpen,
  workOrderModalOpen,
  outsourceModalOpen,
  modalOrder,
  modalMaterials,
  dispatchExecute,
  onPurchaseSaved,
  onWorkOrderSaved,
  onOutsourceSaved,
} = useReplenishExecute({
  remarkTag: '库存预警',
  successStayLabel: '留在库存预警',
  onExecuted: (payload) => emit('created', payload),
})

const filters = reactive({
  alertSource: undefined,
  productName: '',
  productCode: '',
  specModel: '',
})
const filterFieldDefs = [
  { key: 'alertSource', label: '来源', clearTo: undefined },
  { key: 'productName', label: '产品名称', clearTo: '' },
  { key: 'productCode', label: '编码', clearTo: '' },
  { key: 'specModel', label: '规格型号', clearTo: '' },
]
const kindTab = ref(STOCK_ALERT_KIND.BELOW_MIN)
const appliedFilters = reactive({ ...filters })
const pagination = reactive({
  current: 1,
  pageSize: 10,
})

const actionOpts = STOCK_REPLENISH_ACTION_OPTIONS
const sourceFilterOpts = STOCK_ALERT_SOURCE_OPTIONS

const baseColumns = [
  { title: '序号', key: 'index', width: 56, fixed: 'left' },
  { title: '来源', key: 'source', width: 88, fixed: 'left' },
  { title: '计划单号', key: 'planNos', width: 160, ellipsis: true, fixed: 'left' },
  { title: '编码', key: 'productCode', dataIndex: 'productCode', width: 110 },
  { title: '名称', key: 'productName', dataIndex: 'productName', ellipsis: true, width: 140 },
  { title: '规格型号', key: 'specModel', dataIndex: 'specModel', width: 100, ellipsis: true },
  {
    title: '变体属性',
    key: 'variantSummary',
    dataIndex: 'variantSummary',
    width: 120,
    ellipsis: true,
  },
  {
    title: '当前库存',
    key: 'availableStock',
    width: 110,
    align: 'right',
  },
  { title: '在途/在制', key: 'inTransit', width: 110, ellipsis: true },
  { title: '最低', key: 'minStockQty', dataIndex: 'minStockQty', width: 64, align: 'right' },
  { title: '最高', key: 'maxStockQty', dataIndex: 'maxStockQty', width: 64, align: 'right' },
  { title: '建议', key: 'suggestQty', dataIndex: 'suggestQty', width: 72, align: 'right' },
  { title: '数量', key: 'planQty', width: 100 },
  { title: '动作', key: 'actionSelect', width: 110 },
  { title: 'BOM', key: 'bomLabel', width: 140, ellipsis: true },
  { title: '操作', key: 'action', width: 96, fixed: 'right' },
]

const { columnSettings, columnDrawerOpen, displayColumns, tableScrollX, defaultColumnSettings } =
  useTableColumnSettings('planning-stock-replenish-v4', baseColumns)

function resolveRowSource(row) {
  if (row.alertSource === STOCK_ALERT_SOURCE.PRODUCTION_PLAN || row.fromProductionPlan) {
    return STOCK_ALERT_SOURCE.PRODUCTION_PLAN
  }
  return STOCK_ALERT_SOURCE.ALERT
}

function isAboveMaxAlert(row) {
  return resolveRowAlertKind(row) === STOCK_ALERT_KIND.ABOVE_MAX
}

function canExecuteReplenish(row) {
  if (!row || isAboveMaxAlert(row)) return false
  return Number(row.planQty) > 0
}

function replenishDisabledTip(row) {
  if (isAboveMaxAlert(row)) return '库存高于最高水位，仅预警不可执行补货'
  if (!(Number(row?.planQty) > 0)) return '请先填写大于 0 的补货数量'
  return ''
}

function matchesSearch(row) {
  const name = String(appliedFilters.productName || '')
    .trim()
    .toLowerCase()
  const code = String(appliedFilters.productCode || '')
    .trim()
    .toLowerCase()
  const spec = String(appliedFilters.specModel || '')
    .trim()
    .toLowerCase()
  const source = appliedFilters.alertSource
  if (source && resolveRowSource(row) !== source) return false
  if (
    name &&
    !String(row.productName || '')
      .toLowerCase()
      .includes(name)
  )
    return false
  if (
    code &&
    !String(row.productCode || '')
      .toLowerCase()
      .includes(code)
  )
    return false
  if (
    spec &&
    !String(row.specModel || '')
      .toLowerCase()
      .includes(spec)
  )
    return false
  return true
}

const searchedRows = computed(() => rows.value.filter(matchesSearch))

const belowMinCount = computed(
  () =>
    searchedRows.value.filter((r) => resolveRowAlertKind(r) === STOCK_ALERT_KIND.BELOW_MIN).length,
)

const aboveMaxCount = computed(
  () =>
    searchedRows.value.filter((r) => resolveRowAlertKind(r) === STOCK_ALERT_KIND.ABOVE_MAX).length,
)

const filteredRows = computed(() =>
  searchedRows.value.filter((r) => resolveRowAlertKind(r) === kindTab.value),
)

const pagedRows = computed(() => {
  const start = (pagination.current - 1) * pagination.pageSize
  return filteredRows.value.slice(start, start + pagination.pageSize)
})

function rowIndex(index) {
  return (pagination.current - 1) * pagination.pageSize + index + 1
}

const selectedRows = computed(() =>
  rows.value.filter((r) => selectedKeys.value.includes(r.key) && canExecuteReplenish(r)),
)

const selectedActionKinds = computed(() => {
  const set = new Set(selectedRows.value.map((r) => r.action))
  return [...set]
})

const hasMixedActions = computed(
  () => selectedKeys.value.length > 0 && selectedActionKinds.value.length > 1,
)

const batchExecuteDisabled = computed(() => !selectedRows.value.length || hasMixedActions.value)

const batchDisabledTip = computed(() => {
  if (!selectedKeys.value.length) return '请先勾选要执行的行'
  if (!selectedRows.value.length) return '勾选行均为超高水位预警，不可执行补货'
  if (hasMixedActions.value) return '勾选行包含不同动作，请只勾选同一动作后再批量执行'
  return ''
})

const rowSelection = computed(() => ({
  selectedRowKeys: selectedKeys.value,
  onChange: (keys) => {
    selectedKeys.value = keys
  },
  getCheckboxProps: (record) => ({
    disabled: !canExecuteReplenish(record),
  }),
}))

function onKindTabChange() {
  pagination.current = 1
  selectedKeys.value = []
}

function applyFilters() {
  Object.assign(appliedFilters, { ...filters })
  pagination.current = 1
}

function applyFiltersFromRouteQuery() {
  const productCode = String(route.query.productCode || route.query.itemCode || '').trim()
  const productName = String(route.query.productName || route.query.keyword || '').trim()
  if (!productCode && !productName) return
  if (productCode) filters.productCode = productCode
  if (productName && !productCode) filters.productName = productName
  applyFilters()
}

watch(
  () => [
    route.query.productCode,
    route.query.itemCode,
    route.query.productName,
    route.query.keyword,
  ],
  () => applyFiltersFromRouteQuery(),
  { immediate: true },
)

function resetFilters() {
  filters.alertSource = undefined
  filters.productName = ''
  filters.productCode = ''
  filters.specModel = ''
  Object.assign(appliedFilters, { ...filters })
  pagination.current = 1
}

function refreshRows() {
  rows.value = listStockReplenishSuggestions()
  selectedKeys.value = selectedKeys.value.filter((key) =>
    rows.value.some((r) => r.key === key && canExecuteReplenish(r)),
  )
}

function goProductionPlan(record, planNo) {
  const hit = (record.productionPlans || []).find((p) => p.planNo === planNo)
  if (hit?.id) {
    const path = `/planning/production-plan/${hit.id}`
    openTab(path, planNo || '生产计划详情')
    router.push(path)
    return
  }
  const path = '/planning/production-plan'
  openTab(path, '生产计划')
  router.push(path)
}

onMounted(() => {
  refreshRows()
})

function afterExecuteCleanup(keysToClear) {
  if (keysToClear?.length) {
    const clearSet = new Set(keysToClear)
    selectedKeys.value = selectedKeys.value.filter((k) => !clearSet.has(k))
  } else {
    selectedKeys.value = []
  }
  refreshRows()
}

/** @param {string[]=} onlyKeys 指定则只执行这些行；否则执行当前勾选 */
function handleConfirm(onlyKeys) {
  const keySet = Array.isArray(onlyKeys) && onlyKeys.length ? new Set(onlyKeys) : null
  const selected = rows.value.filter((r) => {
    if (!canExecuteReplenish(r)) return false
    if (keySet) return keySet.has(r.key)
    return selectedKeys.value.includes(r.key)
  })
  if (!selected.length) {
    const blocked = rows.value.some((r) => {
      if (!keySet && !selectedKeys.value.includes(r.key)) return false
      if (keySet && !keySet.has(r.key)) return false
      return isAboveMaxAlert(r)
    })
    message.warning(
      blocked ? '库存高于最高水位，仅预警不可执行补货' : '请先勾选要执行的行，并确认数量大于 0',
    )
    return
  }
  dispatchExecute(selected, afterExecuteCleanup)
}

defineExpose({ refreshRows })
</script>

<style lang="less" scoped>
.stock-replenish-panel {
  padding: 0;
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

.list-status-tabs {
  margin-bottom: 0;
  background: #fff;
  border: 1px solid #e5e6eb;
  border-bottom: none;
  border-radius: 8px 8px 0 0;
  padding: 0 12px;

  :deep(.ant-tabs-nav) {
    margin: 0;
  }
}

.list-status-tabs + .table-card {
  border-radius: 0 0 8px 8px;
}

.toolbar-row {
  margin-bottom: 8px;
}

.table-card {
  padding: 12px;
  border: 1px solid #e5e6eb;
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

.batch-btn-wrap,
.action-btn-wrap {
  display: inline-block;
}

.plan-link {
  color: #307068;
  cursor: pointer;
}

.muted {
  color: rgba(0, 0, 0, 0.25);
}

.table-pagination {
  display: flex;
  justify-content: flex-end;
  padding: 12px 4px 4px;
}
</style>
