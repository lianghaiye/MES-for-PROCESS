<template>
  <div class="eq-page spare-consumption-page">
    <div class="filter-card">
      <a-alert type="info" show-icon class="tip">
        <template #message>
          仓库现存量来自库存模块（备件申领确认出库后已扣减）；「已申领出库」为申领关联出库已确认量；「维修登记消耗」来自维修完工填写，不扣库存。
        </template>
      </a-alert>
      <a-form :model="filters" layout="inline" class="filter-form horizontal-form">
        <ListFilterBar
          storage-key="equipment-spare-consumption-filter-v1"
          :field-defs="filterFieldDefs"
          :filters="filters"
          @search="handleSearch"
          @reset="handleReset"
        >
          <template #keyword>
            <a-form-item label="关键字">
              <a-input
                v-model:value="filters.keyword"
                allow-clear
                size="small"
                placeholder="备件编码/名称/规格/维修单号"
                @press-enter="handleSearch"
              />
            </a-form-item>
          </template>
        </ListFilterBar>
      </a-form>
    </div>

    <div class="table-card">
      <a-tabs v-model:active-key="activeTab" class="inner-tabs" @change="onTabChange">
        <a-tab-pane key="summary" tab="备件库存与消耗汇总" />
        <a-tab-pane key="detail" tab="维修消耗明细" />
      </a-tabs>

      <a-table
        v-if="activeTab === 'summary'"
        :columns="summaryColumns"
        :data-source="pagedSummary"
        row-key="id"
        size="small"
        :pagination="false"
        :scroll="{ x: 1280 }"
        :locale="{ emptyText: '暂无数据' }"
      >
        <template #bodyCell="{ column, record, index }">
          <template v-if="column.key === 'index'">{{ rowIndex(index) }}</template>
          <template v-else-if="column.key === 'onHand'">{{ displayQty(record.onHand) }}</template>
          <template v-else-if="column.key === 'spareTotal'">{{
            displayQty(record.spareTotal)
          }}</template>
          <template v-else-if="column.key === 'issuedQty'">{{
            displayQty(record.issuedQty)
          }}</template>
          <template v-else-if="column.key === 'pendingQty'">{{
            displayQty(record.pendingQty)
          }}</template>
          <template v-else-if="column.key === 'repairQty'">{{
            displayQty(record.repairQty)
          }}</template>
          <template v-else-if="column.key === 'action'">
            <a-button type="link" size="small" @click="openSpare(record)">备件详情</a-button>
            <a-button type="link" size="small" @click="openStock(record)">库存明细</a-button>
          </template>
          <template v-else>{{ displayText(record[column.dataIndex]) }}</template>
        </template>
      </a-table>

      <a-table
        v-else
        :columns="detailColumns"
        :data-source="pagedDetail"
        row-key="id"
        size="small"
        :pagination="false"
        :scroll="{ x: 1400 }"
        :locale="{ emptyText: '暂无数据' }"
      >
        <template #bodyCell="{ column, record, index }">
          <template v-if="column.key === 'index'">{{ rowIndex(index) }}</template>
          <template v-else-if="column.key === 'orderNo'">
            <a-button type="link" size="small" @click="openRepair(record)">{{
              record.orderNo || '—'
            }}</a-button>
          </template>
          <template v-else-if="column.key === 'status'">
            <a-tag v-if="record.status" :color="statusColor(record.status)">{{
              record.status
            }}</a-tag>
            <span v-else>—</span>
          </template>
          <template v-else-if="column.key === 'qty'">{{ displayQty(record.qty) }}</template>
          <template v-else>{{ displayText(record[column.dataIndex]) }}</template>
        </template>
      </a-table>

      <div class="table-pagination">
        <a-pagination
          v-model:current="pagination.current"
          v-model:page-size="pagination.pageSize"
          size="small"
          :total="activeTotal"
          :show-total="(total) => `共 ${total} 条`"
          show-size-changer
          :page-size-options="['10', '20', '50']"
        />
      </div>
    </div>
  </div>
</template>

<script>
export default { name: 'EquipmentSpareConsumptionView' }
</script>

<script setup>
import { computed, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import ListFilterBar from '@/components/ListFilterBar.vue'
import { useTabs } from '@/composables/useTabs'
import { REPAIR_STATUS } from '@/mock/equipmentSeed'
import {
  listRepairSpareUsageLines,
  listSpareConsumptionSummary,
  matchSpareConsumptionKeyword,
} from '@/utils/spareConsumptionQuery'

const route = useRoute()
const router = useRouter()
const { openTab } = useTabs()

const filters = reactive({ keyword: '' })
const filterFieldDefs = [{ key: 'keyword', label: '关键字', clearTo: '' }]
const keyword = ref('')
const activeTab = ref('summary')
const pagination = reactive({ current: 1, pageSize: 10 })

const summaryColumns = [
  { title: '序号', key: 'index', width: 64, align: 'center' },
  { title: '备件编码', dataIndex: 'code', width: 110 },
  { title: '备件名称', dataIndex: 'name', width: 120 },
  { title: '规格型号', dataIndex: 'spec', width: 120 },
  { title: '单位', dataIndex: 'unit', width: 72 },
  { title: '默认仓库', dataIndex: 'warehouse', width: 110 },
  { title: '仓库现存量', key: 'onHand', width: 110, align: 'right' },
  { title: '备仓合计', key: 'spareTotal', width: 100, align: 'right' },
  { title: '已申领出库', key: 'issuedQty', width: 110, align: 'right' },
  { title: '申领待出库', key: 'pendingQty', width: 110, align: 'right' },
  { title: '维修登记消耗', key: 'repairQty', width: 120, align: 'right' },
  { title: '操作', key: 'action', width: 160, fixed: 'right' },
]

const detailColumns = [
  { title: '序号', key: 'index', width: 64, align: 'center' },
  { title: '维修单号', key: 'orderNo', dataIndex: 'orderNo', width: 160 },
  { title: '设备编码', dataIndex: 'deviceCode', width: 120 },
  { title: '设备名称', dataIndex: 'deviceName', width: 140 },
  { title: '工单状态', key: 'status', width: 100 },
  { title: '维修人', dataIndex: 'handler', width: 100 },
  { title: '备件编码', dataIndex: 'code', width: 110 },
  { title: '备件名称', dataIndex: 'name', width: 120 },
  { title: '消耗数量', key: 'qty', width: 100, align: 'right' },
  { title: '单位', dataIndex: 'unit', width: 72 },
  { title: '完工时间', dataIndex: 'finishedAt', width: 160 },
  { title: '来源', dataIndex: 'source', width: 120 },
]

const usageLines = computed(() => listRepairSpareUsageLines())
const summaryRows = computed(() => listSpareConsumptionSummary())

const filteredSummary = computed(() => {
  const kw = keyword.value
  return summaryRows.value.filter((row) => {
    if (matchSpareConsumptionKeyword(row, kw, ['code', 'name', 'spec'])) return true
    if (!String(kw || '').trim()) return true
    return usageLines.value.some(
      (line) =>
        line.code === row.code &&
        matchSpareConsumptionKeyword(line, kw, ['orderNo', 'deviceCode', 'deviceName']),
    )
  })
})

const filteredDetail = computed(() =>
  usageLines.value.filter((row) =>
    matchSpareConsumptionKeyword(row, keyword.value, [
      'orderNo',
      'deviceCode',
      'deviceName',
      'handler',
      'code',
      'name',
      'spec',
      'source',
    ]),
  ),
)

const activeTotal = computed(() =>
  activeTab.value === 'summary' ? filteredSummary.value.length : filteredDetail.value.length,
)

const pagedSummary = computed(() => pageOf(filteredSummary.value))
const pagedDetail = computed(() => pageOf(filteredDetail.value))

function pageOf(list) {
  const start = (pagination.current - 1) * pagination.pageSize
  return list.slice(start, start + pagination.pageSize)
}

function rowIndex(index) {
  return (pagination.current - 1) * pagination.pageSize + index + 1
}

function displayText(v) {
  return v != null && String(v).trim() !== '' ? String(v) : '—'
}

function displayQty(v) {
  const n = Number(v)
  if (!Number.isFinite(n)) return '—'
  return Number.isInteger(n) ? String(n) : String(Number(n.toFixed(3)))
}

function statusColor(status) {
  if (status === REPAIR_STATUS.CLOSED) return 'success'
  if (status === REPAIR_STATUS.PENDING) return 'warning'
  if (status === REPAIR_STATUS.DOING) return 'processing'
  if (status === REPAIR_STATUS.ACCEPT) return 'blue'
  return 'default'
}

function handleSearch() {
  keyword.value = String(filters.keyword || '').trim()
  pagination.current = 1
}

function handleReset() {
  filters.keyword = ''
  keyword.value = ''
  pagination.current = 1
}

function onTabChange() {
  pagination.current = 1
}

function openSpare(row) {
  const path = `/equipment/spare-parts/${row.id}`
  openTab(path, `备件 ${row.code || ''}`.trim())
  router.push(path)
}

function openStock(row) {
  const query = new URLSearchParams({
    itemCode: row.code || '',
    warehouse: row.warehouse || '备件仓',
  })
  const path = `/inventory/stock-detail?${query.toString()}`
  openTab(path, '库存明细')
  router.push(path)
}

function openRepair(row) {
  if (!row.orderId) return
  const path = `/equipment/repair-orders/${row.orderId}`
  openTab(path, row.orderNo || '维修工单')
  router.push(path)
}

function applyRouteQuery() {
  const kw = route.query.keyword
  const tab = route.query.tab
  filters.keyword = kw != null ? String(kw) : filters.keyword
  if (kw != null) keyword.value = String(kw).trim()
  if (tab === 'detail' || tab === 'summary') activeTab.value = String(tab)
  if (kw != null || tab != null) pagination.current = 1
}

watch(() => [route.query.keyword, route.query.tab], applyRouteQuery, { immediate: true })
</script>

<style scoped>
@import '../equipment-page.less';

.tip {
  margin-bottom: 12px;
}
.inner-tabs {
  margin-bottom: 8px;
}
.inner-tabs :deep(.ant-tabs-nav) {
  margin-bottom: 8px;
}
</style>
