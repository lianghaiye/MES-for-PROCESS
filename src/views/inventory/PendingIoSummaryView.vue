<template>
  <div class="pending-io-summary-page list-page">
    <div class="io-stat-row">
      <div
        class="io-stat-card"
        role="button"
        tabindex="0"
        @click="goPendingList('in')"
        @keyup.enter="goPendingList('in')"
      >
        <div class="io-stat-label">待入库项数</div>
        <div class="io-stat-value">{{ inboundStats.itemCount }}</div>
        <div class="io-stat-extra">明细行数 · 点击查看列表</div>
      </div>
      <div
        class="io-stat-card"
        role="button"
        tabindex="0"
        @click="goPendingList('in')"
        @keyup.enter="goPendingList('in')"
      >
        <div class="io-stat-label">待入库总数</div>
        <div class="io-stat-value">{{ qtyText(inboundStats.qtyTotal) }}</div>
        <div class="io-stat-extra">数量合计 · 不区分单位</div>
      </div>
      <div
        class="io-stat-card"
        role="button"
        tabindex="0"
        @click="goPendingList('out')"
        @keyup.enter="goPendingList('out')"
      >
        <div class="io-stat-label">待出库项数</div>
        <div class="io-stat-value">{{ outboundStats.itemCount }}</div>
        <div class="io-stat-extra">明细行数 · 点击查看列表</div>
      </div>
      <div
        class="io-stat-card"
        role="button"
        tabindex="0"
        @click="goPendingList('out')"
        @keyup.enter="goPendingList('out')"
      >
        <div class="io-stat-label">待出库总数</div>
        <div class="io-stat-value">{{ qtyText(outboundStats.qtyTotal) }}</div>
        <div class="io-stat-extra">数量合计 · 不区分单位</div>
      </div>
    </div>

    <div class="io-tabs-wrap">
      <a-tabs
        v-model:activeKey="activeTab"
        class="detail-tabs detail-tabs-pill detail-tabs-pill--nav-only"
      >
        <a-tab-pane key="in" tab="待入库物料明细" />
        <a-tab-pane key="out" tab="待出库物料明细" />
      </a-tabs>
    </div>

    <div class="filter-card">
      <a-form :model="filters" layout="inline" class="filter-form horizontal-form">
        <ListFilterBar
          storage-key="pending-io-summary-filter-v1"
          :field-defs="filterFieldDefs"
          :filters="filters"
          search-text="搜索"
          reset-text="清空"
          @search="handleSearch"
          @reset="handleReset"
        >
          <template #itemCode>
            <a-form-item label="物品编码">
              <a-input
                v-model:value="filters.itemCode"
                allow-clear
                size="small"
                placeholder="请输入"
                @press-enter="handleSearch"
              />
            </a-form-item>
          </template>
          <template #itemName>
            <a-form-item label="物品名称">
              <a-input
                v-model:value="filters.itemName"
                allow-clear
                size="small"
                placeholder="请输入"
                @press-enter="handleSearch"
              />
            </a-form-item>
          </template>
          <template #warehouse>
            <a-form-item label="仓库">
              <a-select
                v-model:value="filters.warehouse"
                allow-clear
                size="small"
                placeholder="请选择"
                :options="warehouseOpts"
              />
            </a-form-item>
          </template>
        </ListFilterBar>
      </a-form>
    </div>

    <div class="table-card">
      <div class="io-list-bar">
        <a-radio-group v-model:value="groupMode" button-style="solid" size="small">
          <a-radio-button value="item">按物料</a-radio-button>
          <a-radio-button value="doc">按单据</a-radio-button>
        </a-radio-group>
        <span class="io-list-hint">{{ listHint }}</span>
      </div>
      <a-table
        :columns="columns"
        :data-source="pagedRows"
        row-key="id"
        size="small"
        :pagination="false"
        :scroll="{ x: groupMode === 'doc' ? 1280 : 1180 }"
      >
        <template #bodyCell="{ column, record, index }">
          <template v-if="column.key === 'index'">{{ rowNo(index) }}</template>
          <template v-else-if="column.key === 'status'">
            <a-tag :color="statusColor(record.status)">{{ record.status || '—' }}</a-tag>
          </template>
          <template v-else-if="column.key === 'docNo'">
            <a class="link-code" @click="goPendingList(activeTab, { docNo: record.docNo })">
              {{ text(record.docNo) }}
            </a>
          </template>
          <template v-else-if="column.key === 'itemCode'">
            <a
              v-if="record.itemCode"
              class="link-code"
              @click="goPendingList(activeTab, { itemCode: record.itemCode })"
            >
              {{ record.itemCode }}
            </a>
            <span v-else>—</span>
          </template>
          <template v-else-if="column.key === 'qty'">{{ qtyWithUnit(record) }}</template>
          <template v-else-if="column.key === 'stockQty'">{{ stockText(record) }}</template>
          <template v-else-if="column.key === 'docCount'">{{ record.docCount ?? '—' }}</template>
          <template v-else-if="column.key === 'action'">
            <a-button
              type="link"
              size="small"
              :disabled="!listQuery(record)"
              @click="goPendingList(activeTab, listQuery(record))"
            >
              查看列表
            </a-button>
          </template>
          <template v-else>{{ text(record[column.dataIndex]) }}</template>
        </template>
      </a-table>
      <div class="table-pagination">
        <a-pagination
          v-model:current="pager.current"
          v-model:page-size="pager.pageSize"
          :total="displayRows.length"
          size="small"
          show-size-changer
          :page-size-options="['10', '20', '50']"
          :show-total="(t) => `共 ${t} 条`"
          show-quick-jumper
        />
      </div>
    </div>
  </div>
</template>

<script>
export default { name: 'PendingIoSummaryView' }
</script>

<script setup>
import { computed, reactive, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import ListFilterBar from '@/components/ListFilterBar.vue'
import { inboundStatusColor } from '@/mock/inboundOptions'
import { outboundStatusColor } from '@/mock/outboundOptions'
import { inboundOrderState } from '@/store/inboundOrderStore'
import { outboundState } from '@/store/outboundStore'
import { getStockQty, stockState } from '@/store/stockStore'
import { getWarehouseSelectOptions, warehouseState } from '@/store/warehouseStore'
import { flattenPendingInboundLines } from '@/utils/pendingInboundLines'
import { flattenPendingOutboundLines } from '@/utils/pendingOutboundLines'
import {
  filterPendingSummaryLines,
  groupLinesByMaterial,
  sumLineQty,
} from '@/utils/pendingIoSummary'
import { formatQty, formatQtyWithUnit } from '@/utils/numberFormat'
import { useTabs } from '@/composables/useTabs'

const router = useRouter()
const { openTab } = useTabs()

/** in 待入库明细，out 待出库明细 */
const activeTab = ref('in')
/** doc 一行一单明细；item 同编码同单位合并 */
const groupMode = ref('doc')

const filters = reactive({
  itemCode: '',
  itemName: '',
  warehouse: undefined,
})

const filterFieldDefs = [
  { key: 'itemCode', label: '物品编码', clearTo: '' },
  { key: 'itemName', label: '物品名称', clearTo: '' },
  { key: 'warehouse', label: '仓库', clearTo: undefined },
]

/** 点搜索后同时作用到四个指标和当前列表 */
const appliedFilters = ref({ itemCode: '', itemName: '', warehouse: '' })
const pager = reactive({ current: 1, pageSize: 10 })

const docColumns = [
  { title: '#', key: 'index', width: 52, align: 'center' },
  { title: '状态', key: 'status', dataIndex: 'status', width: 100 },
  { title: '单号', key: 'docNo', dataIndex: 'docNo', width: 160 },
  { title: '物品编码', key: 'itemCode', dataIndex: 'itemCode', width: 140, ellipsis: true },
  { title: '物品名称', key: 'itemName', dataIndex: 'itemName', width: 160, ellipsis: true },
  { title: '规格型号', key: 'specModel', dataIndex: 'specModel', width: 140, ellipsis: true },
  { title: '待入/出数量合计', key: 'qty', width: 140, align: 'right' },
  { title: '仓库', key: 'warehouse', dataIndex: 'warehouse', width: 120, ellipsis: true },
  { title: '当前仓库数量', key: 'stockQty', width: 140, align: 'right' },
  { title: '操作', key: 'action', width: 88, align: 'right', fixed: 'right' },
]

const itemColumns = [
  { title: '#', key: 'index', width: 52, align: 'center' },
  { title: '物品编码', key: 'itemCode', dataIndex: 'itemCode', width: 140, ellipsis: true },
  { title: '物品名称', key: 'itemName', dataIndex: 'itemName', width: 160, ellipsis: true },
  { title: '规格型号', key: 'specModel', dataIndex: 'specModel', width: 160, ellipsis: true },
  { title: '待入/出数量合计', key: 'qty', width: 140, align: 'right' },
  { title: '仓库', key: 'warehouse', dataIndex: 'warehouse', width: 140, ellipsis: true },
  { title: '当前仓库数量', key: 'stockQty', width: 150, align: 'right' },
  { title: '单据数', key: 'docCount', width: 80, align: 'right' },
  { title: '操作', key: 'action', width: 88, align: 'right', fixed: 'right' },
]

/** 与待入库列表相同：单据状态为待入库、部分入库 */
const inboundLines = computed(() => flattenPendingInboundLines(inboundOrderState.orders))
/** 与待出库列表相同：单据状态为待出库、部分出库 */
const outboundLines = computed(() => flattenPendingOutboundLines(outboundState.orders))

const filteredInbound = computed(() =>
  filterPendingSummaryLines(inboundLines.value, appliedFilters.value),
)
const filteredOutbound = computed(() =>
  filterPendingSummaryLines(outboundLines.value, appliedFilters.value),
)

const inboundStats = computed(() => ({
  itemCount: filteredInbound.value.length,
  qtyTotal: sumLineQty(filteredInbound.value, 'qty'),
}))
const outboundStats = computed(() => ({
  itemCount: filteredOutbound.value.length,
  qtyTotal: sumLineQty(filteredOutbound.value, 'shipQty'),
}))

const activeLines = computed(() =>
  activeTab.value === 'in' ? filteredInbound.value : filteredOutbound.value,
)
const qtyKey = computed(() => (activeTab.value === 'in' ? 'qty' : 'shipQty'))

/** 按单据用原明细；按物料把同编码同单位加总 */
const displayRows = computed(() => {
  if (groupMode.value === 'item') return groupLinesByMaterial(activeLines.value, qtyKey.value)
  return activeLines.value
})

const columns = computed(() => (groupMode.value === 'item' ? itemColumns : docColumns))
const pagedRows = computed(() => slicePage(displayRows.value, pager))

const listHint = computed(() => {
  const total = `共 ${displayRows.value.length} 条`
  if (groupMode.value === 'item') return `相同编码、相同单位合并 · ${total}`
  return `一行一张单据明细 · ${total}`
})

const warehouseOpts = computed(() => {
  void warehouseState.warehouses
  const names = new Set()
  getWarehouseSelectOptions().forEach((opt) => {
    if (opt?.value) names.add(opt.value)
  })
  ;[...inboundLines.value, ...outboundLines.value].forEach((row) => {
    const name = String(row.warehouse || '').trim()
    if (name) names.add(name)
  })
  return [...names].map((value) => ({ label: value, value }))
})

watch([activeTab, groupMode], () => {
  pager.current = 1
})

/** 当前页切片 */
function slicePage(rows, page) {
  const start = (page.current - 1) * page.pageSize
  return rows.slice(start, start + page.pageSize)
}

/** 跨页连续序号 */
function rowNo(index) {
  return (pager.current - 1) * pager.pageSize + index + 1
}

/** 空值统一显示破折号 */
function text(value) {
  const s = String(value ?? '').trim()
  return s || '—'
}

/** 按单据读原行数量；按物料读合并后的 qty */
function displayQty(record) {
  if (groupMode.value === 'item') return record.qty
  return record[qtyKey.value]
}

/** 指标上的总数只显示数字，单位在明细里跟数量写在一起 */
function qtyText(value) {
  if (value === null || value === undefined || value === '') return '—'
  return formatQty(value)
}

/** 数量和单位写在一起，如「40 件」 */
function qtyWithUnit(record) {
  return formatQtyWithUnit(displayQty(record), record?.unit)
}

/**
 * 当前仓库里这颗物料的现存量，和库存明细同一本账。
 * 一行跨多个仓库时，按仓库顺序逐个写「数量 单位」。
 */
function stockText(record) {
  void stockState.records
  const code = String(record?.itemCode || '').trim()
  if (!code) return '—'
  const warehouses = (record?.warehouses?.length ? record.warehouses : [record?.warehouse])
    .map((name) => String(name || '').trim())
    .filter(Boolean)
  if (!warehouses.length) return '—'
  const parts = warehouses.map((name) => formatQtyWithUnit(getStockQty(name, code), record?.unit))
  if (parts.length <= 2) return parts.join('、')
  return `${parts.slice(0, 2).join('、')} 等`
}

/** 待入、待出用各自的状态色 */
function statusColor(status) {
  return activeTab.value === 'in' ? inboundStatusColor(status) : outboundStatusColor(status)
}

/**
 * 跳进列表时优先按物品编码，没有编码再按单号。
 * @returns {{ itemCode: string } | { docNo: string } | null}
 */
function listQuery(record) {
  const itemCode = String(record?.itemCode || '').trim()
  if (itemCode) return { itemCode }
  const docNo = String(record?.docNo || '').trim()
  return docNo ? { docNo } : null
}

/** 搜索同时收窄四个指标和两个 Tab 的明细 */
function handleSearch() {
  appliedFilters.value = {
    itemCode: filters.itemCode,
    itemName: filters.itemName,
    warehouse: filters.warehouse || '',
  }
  pager.current = 1
}

/** 清空搜索条件 */
function handleReset() {
  filterFieldDefs.forEach((def) => {
    filters[def.key] = def.clearTo
  })
  handleSearch()
}

/**
 * 打开现有待入/待出列表。
 * @param {'in'|'out'} kind
 * @param {{ itemCode?: string, docNo?: string }} [query]
 */
function goPendingList(kind, query) {
  const path = kind === 'in' ? '/inventory/pending-inbound' : '/inventory/pending-outbound'
  const title = kind === 'in' ? '待入库列表' : '待出库列表'
  const params = new URLSearchParams()
  const itemCode = String(query?.itemCode || '').trim()
  const docNo = String(query?.docNo || '').trim()
  if (itemCode) params.set('itemCode', itemCode)
  if (docNo) params.set('docNo', docNo)
  const qs = params.toString()
  openTab(qs ? `${path}?${qs}` : path, title)
  router.push(qs ? { path, query: Object.fromEntries(params) } : { path })
}
</script>

<style lang="less" scoped>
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

.io-list-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  min-height: 32px;
  margin-bottom: 8px;
}

.io-list-hint {
  font-size: 12px;
  color: var(--text-3, #86909c);
}

.link-code {
  color: #1677ff;
  cursor: pointer;
}
</style>
