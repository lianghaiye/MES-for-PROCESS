<template>
  <div class="list-page demand-pool-page">
    <div class="filter-card">
      <a-form layout="inline" class="filter-form horizontal-form">
        <a-row :gutter="[12, 8]" style="width: 100%">
          <a-col :xs="24" :sm="12" :md="8" :lg="6">
            <a-form-item label="关键词">
              <a-input
                v-model:value="filters.keyword"
                allow-clear
                size="small"
                placeholder="订单号 / 产品"
              />
            </a-form-item>
          </a-col>
          <a-col :xs="24" :sm="12" :md="8" :lg="6">
            <a-form-item label="状态">
              <a-select
                v-model:value="filters.status"
                allow-clear
                size="small"
                placeholder="全部"
                :options="statusOptions"
              />
            </a-form-item>
          </a-col>
          <a-col :xs="24" :sm="12" :md="8" :lg="6">
            <a-form-item label="汇总">
              <a-radio-group v-model:value="bucket" size="small" button-style="solid">
                <a-radio-button value="week">按周</a-radio-button>
                <a-radio-button value="month">按月</a-radio-button>
              </a-radio-group>
            </a-form-item>
          </a-col>
          <a-col :xs="24" :sm="12" :md="8" :lg="6">
            <a-form-item class="filter-actions-item">
              <a-space>
                <a-button type="primary" size="small" @click="applySearch">查询</a-button>
                <a-button size="small" @click="resetSearch">重置</a-button>
              </a-space>
            </a-form-item>
          </a-col>
        </a-row>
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
        <a-button size="small" :disabled="!selectedRowKeys.length" @click="clearSelection">
          清空选择
        </a-button>
      </a-space>
    </div>

    <a-alert type="info" show-icon class="summary-bar" :message="summaryText" />

    <div v-if="periodSummaries.length" class="summary-cards">
      <div
        v-for="row in periodSummaries"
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

    <div class="table-card">
      <a-table
        :columns="columns"
        :data-source="rows"
        row-key="id"
        size="small"
        :row-selection="rowSelection"
        :pagination="{
          pageSize: 20,
          size: 'small',
          showSizeChanger: true,
          showTotal: (n) => `共 ${n} 条`,
        }"
        :scroll="{ x: 1280 }"
      >
        <template #bodyCell="{ column, record }">
          <template v-if="column.key === 'status'">
            <a-tag :color="statusColor[record.status] || 'default'">
              {{ statusLabel[record.status] || '—' }}
            </a-tag>
          </template>
          <template v-else-if="column.key === 'qty'">
            {{ formatQty(record.qty) }}
          </template>
          <template v-else-if="column.key === 'allocatedQty'">
            {{ formatQty(record.allocatedQty) }}
          </template>
          <template v-else-if="column.key === 'remainingQty'">
            {{ formatQty(record.remainingQty) }}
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
import { message } from 'ant-design-vue'
import { useTabs } from '@/composables/useTabs'
import MergeSalesDemandModal from '@/views/planning/MergeSalesDemandModal.vue'
import {
  DEMAND_STATUS,
  DEMAND_STATUS_COLOR,
  DEMAND_STATUS_LABEL,
  deliveryBucketLabel,
  listSalesDemands,
  salesDemandPoolState,
  summarizeOpenDemandsByProductPeriod,
} from '@/store/salesDemandPoolStore'
import { formatQty } from '@/utils/numberFormat'

const route = useRoute()
const router = useRouter()
const { openTab } = useTabs()

const filters = reactive({
  keyword: '',
  status: undefined,
  salesOrderId: '',
})
const applied = reactive({
  keyword: '',
  status: '',
  salesOrderId: '',
})
const bucket = ref('week')
const activeBucketKey = ref('')
const selectedRowKeys = ref([])
const mergeOpen = ref(false)
const autoMergeOnce = ref(false)

const statusLabel = DEMAND_STATUS_LABEL
const statusColor = DEMAND_STATUS_COLOR
const statusOptions = Object.entries(DEMAND_STATUS_LABEL).map(([value, label]) => ({
  value,
  label,
}))

const columns = [
  { title: '销售订单', key: 'salesOrderNo', dataIndex: 'salesOrderNo', width: 140 },
  { title: '产品编码', dataIndex: 'productCode', key: 'productCode', width: 120 },
  { title: '产品名称', dataIndex: 'productName', key: 'productName', width: 140 },
  { title: '交期', dataIndex: 'deliveryDate', key: 'deliveryDate', width: 110 },
  { title: '交期桶', key: 'period', width: 160 },
  { title: '需求量', key: 'qty', width: 90, align: 'right' },
  { title: '已纳入', key: 'allocatedQty', width: 90, align: 'right' },
  { title: '待排', key: 'remainingQty', width: 90, align: 'right' },
  { title: '状态', key: 'status', width: 100 },
  { title: '关联计划', key: 'plans', width: 180 },
  { title: '入池时间', dataIndex: 'createdAt', key: 'createdAt', width: 140 },
]

const rows = computed(() => {
  void salesDemandPoolState.demands
  let list = listSalesDemands({
    keyword: applied.keyword || undefined,
    status: applied.status || undefined,
    salesOrderId: applied.salesOrderId || undefined,
  }).filter((row) => row.status !== DEMAND_STATUS.CANCELLED)
  if (activeBucketKey.value) {
    const hit = periodSummaries.value.find((row) => row.key === activeBucketKey.value)
    if (hit) {
      const idSet = new Set(hit.demandIds)
      list = list.filter((row) => idSet.has(row.id))
    }
  }
  return list
})

const periodSummaries = computed(() => {
  void salesDemandPoolState.demands
  void bucket.value
  let list = summarizeOpenDemandsByProductPeriod(bucket.value)
  if (applied.salesOrderId) {
    const orderIds = new Set(
      listSalesDemands({ salesOrderId: applied.salesOrderId, openOnly: true }).map((r) => r.id),
    )
    list = list
      .map((row) => ({
        ...row,
        demandIds: row.demandIds.filter((id) => orderIds.has(id)),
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
  }
  if (applied.keyword) {
    const kw = applied.keyword.toLowerCase()
    list = list.filter((row) => `${row.productCode} ${row.productName}`.toLowerCase().includes(kw))
  }
  return list
})

const summaryText = computed(() => {
  const openQty = periodSummaries.value.reduce((s, row) => s + (Number(row.remainingQty) || 0), 0)
  return `按产品+交期${bucket.value === 'month' ? '月' : '周'}汇总：${periodSummaries.value.length} 组，待排合计 ${formatQty(openQty)}。点汇总卡可筛选，勾选后合并排产；本次纳入量可拆到多张计划。`
})

const rowSelection = computed(() => ({
  selectedRowKeys: selectedRowKeys.value,
  onChange: (keys) => {
    selectedRowKeys.value = keys
  },
  getCheckboxProps: (record) => ({
    disabled: !(Number(record.remainingQty) > 0),
  }),
}))

function applySearch() {
  applied.keyword = filters.keyword || ''
  applied.status = filters.status || ''
  applied.salesOrderId = filters.salesOrderId || ''
  activeBucketKey.value = ''
}

function resetSearch() {
  filters.keyword = ''
  filters.status = undefined
  filters.salesOrderId = ''
  applied.keyword = ''
  applied.status = ''
  applied.salesOrderId = ''
  activeBucketKey.value = ''
  selectedRowKeys.value = []
}

function clearSelection() {
  selectedRowKeys.value = []
}

function selectBucket(row) {
  activeBucketKey.value = row.key
  selectedRowKeys.value = [...row.demandIds]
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
  const itemIds = [...new Set(source.map((row) => row.itemId))]
  if (itemIds.length > 1) {
    message.warning('一次只能合并同一产品的需求')
    return
  }
  mergeOpen.value = true
}

function onMergeSuccess() {
  selectedRowKeys.value = []
  activeBucketKey.value = ''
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
}

.filter-card,
.toolbar-row,
.summary-bar,
.table-card,
.summary-cards {
  background: #fff;
  border-radius: 8px;
}

.filter-card,
.toolbar-row,
.summary-bar,
.table-card {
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

.summary-cards {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  padding: 12px;
}

.summary-card {
  min-width: 220px;
  padding: 12px 16px;
  border: 1px solid #e5e6eb;
  border-radius: 8px;
  cursor: pointer;
  transition: border-color 0.15s;
  &:hover,
  &.active {
    border-color: #1677ff;
    background: #e6f4ff;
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
  color: #1677ff;
}

.link {
  color: #1677ff;
  cursor: pointer;
  margin-right: 8px;
}
</style>
