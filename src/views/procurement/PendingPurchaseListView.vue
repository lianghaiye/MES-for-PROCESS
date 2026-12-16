<template>
  <div class="pending-purchase-page list-page">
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
            <template #reqNo>
              <a-form-item label="申请单号">
                <a-input
                  v-model:value="filters.reqNo"
                  allow-clear
                  placeholder="请输入"
                  size="small"
                />
              </a-form-item>
            </template>
            <template #materialCode>
              <a-form-item label="物料编码">
                <a-input
                  v-model:value="filters.materialCode"
                  allow-clear
                  placeholder="请输入"
                  size="small"
                />
              </a-form-item>
            </template>
            <template #materialName>
              <a-form-item label="物料名称">
                <a-input
                  v-model:value="filters.materialName"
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

    <div class="toolbar-row">
      <a-space wrap :size="8">
        <a-button
          type="primary"
          size="small"
          :disabled="!selectedRows.length"
          @click="handleGeneratePo"
        >
          生成采购订单
        </a-button>
      </a-space>
      <a-space :size="4">
        <a-tooltip title="刷新">
          <a-button type="text" size="small" @click="refreshTick++">
            <ReloadOutlined />
          </a-button>
        </a-tooltip>
      </a-space>
    </div>

    <a-alert type="info" show-icon class="summary-bar">
      <template #message>
        <span>
          已选 <strong>{{ selectedRowKeys.length }}</strong> 行
          <a-button type="link" size="small" @click="selectedRowKeys = []">清空</a-button>
          ，共
          {{ filteredList.length }} 条物料（相同编码、相同单位合并；已指定供应商的按供应商拆开，{{
            filteredLines.length
          }}
          条未转采购明细）。不同供应商不能一起生成。
        </span>
      </template>
    </a-alert>

    <div class="table-card">
      <a-table
        :columns="columns"
        :data-source="filteredList"
        row-key="id"
        size="small"
        bordered
        :pagination="pagination"
        :row-selection="rowSelection"
        :scroll="{ x: 1680 }"
        @change="onTableChange"
      >
        <template #bodyCell="{ column, record, index }">
          <template v-if="column.key === 'index'">
            {{ (pagination.current - 1) * pagination.pageSize + index + 1 }}
          </template>
          <template v-else-if="column.key === 'stockQty'">
            {{ stockText(record) }}
          </template>
          <template v-else-if="column.key === 'urgency'">
            <a-tag v-if="record.urgency" :color="purchaseReqUrgencyColor(record.urgency)">
              {{ record.urgency }}
            </a-tag>
            <span v-else>—</span>
          </template>
          <template v-else-if="column.key === 'planPurchaseQty'">
            {{ formatQtyWithUnit(record.planPurchaseQty, record.unit) }}
          </template>
          <template v-else-if="column.key === 'docCount'">
            {{ record.docCount ?? '—' }}
          </template>
          <template v-else-if="column.key === 'reqNo'">
            <a v-if="record.reqId && record.reqNo" @click.prevent="openReq(record)">{{
              record.reqNo
            }}</a>
            <span v-else>—</span>
          </template>
          <template v-else-if="column.key === 'action'">
            <a-button type="link" size="small" @click="handleGeneratePo(record)">
              生成采购订单
            </a-button>
          </template>
          <template v-else>{{ text(record[column.dataIndex]) }}</template>
        </template>
      </a-table>
    </div>
  </div>
</template>

<script>
export default { name: 'PendingPurchaseListView' }
</script>

<script setup>
import { computed, reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import { message } from 'ant-design-vue'
import { ReloadOutlined } from '@ant-design/icons-vue'
import ListFilterBar from '@/components/ListFilterBar.vue'
import ListFilterFields from '@/components/ListFilterFields.vue'
import ListFilterSettingModal from '@/components/ListFilterSettingModal.vue'
import { useListFilterSettings } from '@/composables/useListFilterSettings'
import { purchaseRequisitionState } from '@/store/purchaseRequisitionStore'
import {
  canMergePendingPurchaseLines,
  groupPendingPurchaseByMaterial,
  listPendingPurchaseLines,
  uniqueReqIdsFromPendingLines,
} from '@/utils/pendingPurchaseList'
import { purchaseReqUrgencyColor } from '@/constants/purchaseRequisition'
import { formatQtyWithUnit } from '@/utils/numberFormat'
import { stockState } from '@/store/stockStore'
import { useTabs } from '@/composables/useTabs'
import { openCreateTab } from '@/utils/openCreateTab'

const router = useRouter()
const { openTab } = useTabs()
const refreshTick = ref(0)
const selectedRowKeys = ref([])
const filters = reactive({
  reqNo: '',
  materialCode: '',
  materialName: '',
  salesOrderNo: '',
})

const filterFieldDefs = [
  { key: 'reqNo', label: '申请单号', clearTo: '' },
  { key: 'materialCode', label: '物料编码', clearTo: '' },
  { key: 'materialName', label: '物料名称', clearTo: '' },
  { key: 'salesOrderNo', label: '销售单号', clearTo: '' },
]

const {
  filterSettings,
  filterSettingOpen,
  defaultFilterSettings,
  visibleFilterKeys,
  visibleFilterCount,
  applyFilterSettings,
  openFilterSetting,
} = useListFilterSettings('pending-purchase-filter-v2', filterFieldDefs, { filters })

const applied = ref({ ...filters })
const pagination = reactive({
  current: 1,
  pageSize: 20,
  showSizeChanger: true,
  showTotal: (t) => `共 ${t} 条`,
})

const allLines = computed(() => {
  void refreshTick.value
  void purchaseRequisitionState.requisitions
  return listPendingPurchaseLines()
})

const filteredLines = computed(() => {
  const f = applied.value
  return allLines.value.filter((row) => {
    if (f.reqNo && !String(row.reqNo || '').includes(f.reqNo.trim())) return false
    if (f.materialCode && !String(row.materialCode || '').includes(f.materialCode.trim()))
      return false
    if (f.materialName && !String(row.materialName || '').includes(f.materialName.trim()))
      return false
    if (f.salesOrderNo && !String(row.salesOrderNo || '').includes(f.salesOrderNo.trim()))
      return false
    return true
  })
})

const filteredList = computed(() => groupPendingPurchaseByMaterial(filteredLines.value))

const selectedRows = computed(() =>
  filteredList.value.filter((r) => selectedRowKeys.value.includes(r.id)),
)

const selectedSourceLines = computed(() => selectedRows.value.flatMap((row) => row.sources || []))

const rowSelection = computed(() => ({
  selectedRowKeys: selectedRowKeys.value,
  onChange: (keys) => {
    selectedRowKeys.value = keys
  },
}))

const columns = [
  { title: '#', key: 'index', width: 48, align: 'center', fixed: 'left' },
  { title: '物料编码', key: 'materialCode', dataIndex: 'materialCode', width: 130, ellipsis: true },
  { title: '物料名称', dataIndex: 'materialName', width: 160, ellipsis: true },
  { title: '规格型号', dataIndex: 'specModel', width: 140, ellipsis: true },
  { title: '库存数量', key: 'stockQty', width: 120, align: 'right' },
  { title: '紧急度', key: 'urgency', dataIndex: 'urgency', width: 80 },
  { title: '计划采购量', key: 'planPurchaseQty', width: 130, align: 'right' },
  { title: '申请单数', key: 'docCount', width: 90, align: 'right' },
  { title: '申请单号', key: 'reqNo', dataIndex: 'reqNo', width: 150 },
  { title: '销售单号', key: 'salesOrderNo', dataIndex: 'salesOrderNo', width: 150, ellipsis: true },
  { title: '供应商', key: 'supplierName', dataIndex: 'supplierName', width: 140, ellipsis: true },
  { title: '来源', key: 'source', dataIndex: 'source', width: 110, ellipsis: true },
  { title: '操作', key: 'action', width: 120, align: 'center', fixed: 'right' },
]

function text(value) {
  const s = String(value ?? '').trim()
  return s || '—'
}

function stockText(record) {
  void stockState.records
  const code = String(record?.materialCode || '').trim()
  if (!code) return '—'
  const qty = stockState.records
    .filter((row) => row.itemCode === code)
    .reduce((sum, row) => sum + (Number(row.qty) || 0), 0)
  return formatQtyWithUnit(qty, record?.unit)
}

function handleSearch() {
  applied.value = { ...filters }
  pagination.current = 1
  selectedRowKeys.value = []
}

function handleReset() {
  filters.reqNo = ''
  filters.materialCode = ''
  filters.materialName = ''
  filters.salesOrderNo = ''
  handleSearch()
}

function onTableChange(pag) {
  pagination.current = pag.current
  pagination.pageSize = pag.pageSize
}

function openReq(record) {
  if (!record?.reqId) return
  const path = `/procurement/purchase-req/${record.reqId}`
  openTab(path, record.reqNo || '采购申请详情')
  router.push(path)
}

function handleGeneratePo(record) {
  const rows = record?.sources?.length ? record.sources : selectedSourceLines.value
  if (!rows.length) {
    message.warning('请先勾选待采购物料')
    return
  }
  if (!canMergePendingPurchaseLines(rows)) {
    message.warning('不同供应商的物料不能合并生成采购订单')
    return
  }
  const ids = uniqueReqIdsFromPendingLines(rows)
  const lineIds = [...new Set(rows.map((line) => line.lineId).filter(Boolean))]
  if (!ids.length || !lineIds.length) {
    message.warning('未找到对应采购申请明细')
    return
  }
  openCreateTab(router, openTab, {
    path: '/procurement/purchase-orders/new',
    title: '新增采购单',
    query: {
      ids: ids.join(','),
      lineIds: lineIds.join(','),
    },
  })
}
</script>

<style scoped>
.horizontal-form {
  width: 100%;
}
.horizontal-form :deep(.ant-form-item) {
  width: 100%;
  margin-bottom: 0;
}
.horizontal-form :deep(.ant-form-item-row) {
  flex-wrap: nowrap;
  align-items: center;
}
</style>
