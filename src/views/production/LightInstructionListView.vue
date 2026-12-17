<template>
  <div class="list-page">
    <div class="filter-card">
      <a-form layout="inline" class="filter-form horizontal-form">
        <ListFilterBar
          storage-key="light-instruction-list-filter-v1"
          :field-defs="filterFieldDefs"
          :filters="filters"
          search-text="查询"
          reset-text="重置"
          @search="applySearch"
          @reset="resetSearch"
        >
          <template #keyword>
            <a-form-item label="指令号">
              <a-input
                v-model:value="filters.keyword"
                size="small"
                allow-clear
                placeholder="指令号 / 成品"
                @press-enter="applySearch"
              />
            </a-form-item>
          </template>
          <template #lightType>
            <a-form-item label="类型">
              <a-select
                v-model:value="filters.lightType"
                size="small"
                allow-clear
                placeholder="全部"
                style="width: 100%"
                :options="typeOptions"
              />
            </a-form-item>
          </template>
          <template #status>
            <a-form-item label="状态">
              <a-select
                v-model:value="filters.status"
                size="small"
                allow-clear
                placeholder="全部"
                style="width: 100%"
                :options="statusOptions"
              />
            </a-form-item>
          </template>
          <template #customer>
            <a-form-item label="客户">
              <a-input
                v-model:value="filters.customer"
                size="small"
                allow-clear
                placeholder="客户"
                @press-enter="applySearch"
              />
            </a-form-item>
          </template>
          <template #salesOrder>
            <a-form-item label="销售订单">
              <a-input
                v-model:value="filters.salesOrder"
                size="small"
                allow-clear
                placeholder="订单号"
                @press-enter="applySearch"
              />
            </a-form-item>
          </template>
          <template #workCenterId>
            <a-form-item label="工作中心">
              <a-select
                v-model:value="filters.workCenterId"
                size="small"
                allow-clear
                show-search
                option-filter-prop="label"
                placeholder="全部"
                style="width: 100%"
                :options="centerOptions"
              />
            </a-form-item>
          </template>
          <template #createdRange>
            <a-form-item label="创建时间">
              <a-range-picker
                v-model:value="filters.createdRange"
                size="small"
                style="width: 100%"
              />
            </a-form-item>
          </template>
        </ListFilterBar>
      </a-form>
    </div>

    <div class="toolbar-row">
      <a-space>
        <a-button type="primary" size="small" @click="openCreate">新增</a-button>
        <a-button size="small" danger :disabled="!terminableSelection.length" @click="voidSelected">
          作废
        </a-button>
        <span class="selection-count">已选 {{ selectedRowKeys.length }} 项</span>
        <a-button
          type="link"
          size="small"
          :disabled="!selectedRowKeys.length"
          @click="selectedRowKeys = []"
        >
          清空
        </a-button>
      </a-space>
      <a-space :size="4" class="toolbar-icons">
        <TableColumnSettingButton @click="columnDrawerOpen = true" />
      </a-space>
    </div>

    <a-alert type="info" show-icon class="summary-bar" :message="pageHint" />

    <div class="table-card">
      <a-table
        :columns="displayColumns"
        :data-source="rows"
        row-key="id"
        size="small"
        :pagination="{
          pageSize: 20,
          size: 'small',
          showSizeChanger: true,
          showTotal: (n) => `共 ${n} 条`,
        }"
        :row-selection="rowSelection"
        :scroll="{ x: tableScrollX }"
      >
        <template #bodyCell="{ column, record }">
          <template v-if="column.key === 'status'">
            <a-tag :color="statusColor(record.status)">{{ statusLabel(record.status) }}</a-tag>
          </template>
          <template v-else-if="column.key === 'batchNo'">
            <a class="plan-no-link" @click="openDetail(record)">{{ record.batchNo || '—' }}</a>
          </template>
          <template v-else-if="column.key === 'lightType'">
            <a-tag>{{ record.typeText }}</a-tag>
          </template>
          <template v-else-if="column.key === 'action'">
            <a-space :size="8">
              <a v-if="record.status === 'pending_release'" @click="issue(record)">下发</a>
              <a v-if="record.status === 'pending_release'" @click="edit(record)">编辑</a>
              <a v-if="record.status === 'pending_release'" @click="remove(record)">删除</a>
              <a v-if="record.status === 'running'" @click="finish(record)">完成</a>
            </a-space>
          </template>
          <template v-else>{{ record[column.dataIndex] ?? '—' }}</template>
        </template>
      </a-table>
    </div>

    <TableColumnSettingDrawer
      v-model:open="columnDrawerOpen"
      v-model:settings="columnSettings"
      :default-settings="defaultColumnSettings"
    />
    <LightInstructionFormModal v-model:open="formOpen" :order-id="editId" @saved="onSaved" />
  </div>
</template>

<script setup>
import { computed, reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import { Modal, message } from 'ant-design-vue'
import dayjs from 'dayjs'
import ListFilterBar from '@/components/ListFilterBar.vue'
import TableColumnSettingButton from '@/components/TableColumnSettingButton.vue'
import TableColumnSettingDrawer from '@/components/TableColumnSettingDrawer.vue'
import { useTableColumnSettings } from '@/composables/useTableColumnSettings'
import { useTabs } from '@/composables/useTabs'
import { ORDER_STATUS_LABEL, batchInstructionState } from '@/store/batchInstructionStore'
import {
  finishLightOrder,
  issueLightOrder,
  removeLightOrder,
  voidLightOrder,
} from '@/store/lightInstructionStore'
import { formatWorkCenterLabel, listEnabledWorkCenters } from '@/store/workCenterStore'
import { formatQty } from '@/utils/numberFormat'
import {
  LIGHT_TYPE_LABEL,
  catalogItemLabel,
  isLightOrder,
  lightPlanQty,
  lightTypeLabel,
} from '@/utils/lightInstruction'
import LightInstructionFormModal from '@/views/production/components/LightInstructionFormModal.vue'

const router = useRouter()
const { openTab } = useTabs()
const formOpen = ref(false)
const editId = ref('')
const selectedRowKeys = ref([])

const filterFieldDefs = [
  { key: 'keyword', label: '指令号', clearTo: '' },
  { key: 'lightType', label: '类型', clearTo: undefined },
  { key: 'status', label: '状态', clearTo: undefined },
  { key: 'customer', label: '客户', clearTo: '' },
  { key: 'salesOrder', label: '销售订单', clearTo: '' },
  { key: 'workCenterId', label: '工作中心', clearTo: undefined },
  { key: 'createdRange', label: '创建时间', clearTo: null },
]

const filters = reactive({
  keyword: '',
  lightType: undefined,
  status: undefined,
  customer: '',
  salesOrder: '',
  workCenterId: undefined,
  createdRange: null,
})
const applied = reactive({
  keyword: '',
  lightType: undefined,
  status: undefined,
  customer: '',
  salesOrder: '',
  workCenterId: undefined,
  createdFrom: '',
  createdTo: '',
})

const pageHint = '轻量指令不走配方。计划数量三选一：按投料、按产出或按批次。下发后只记实投和实产。'

const typeOptions = Object.entries(LIGHT_TYPE_LABEL).map(([value, label]) => ({ value, label }))
const statusOptions = Object.entries(ORDER_STATUS_LABEL).map(([value, label]) => ({ value, label }))
const centerOptions = computed(() =>
  listEnabledWorkCenters().map((row) => ({ value: row.id, label: row.name || row.id })),
)

const baseColumns = [
  { title: '状态', key: 'status', dataIndex: 'statusText', width: 90 },
  { title: '指令号', key: 'batchNo', dataIndex: 'batchNo', width: 160 },
  { title: '类型', key: 'lightType', dataIndex: 'typeText', width: 80 },
  { title: '客户', key: 'customer', dataIndex: 'customerText', width: 140 },
  { title: '销售订单', key: 'salesOrder', dataIndex: 'salesOrderText', width: 160 },
  { title: '成品', key: 'product', dataIndex: 'productText', width: 180 },
  { title: '计划数量', key: 'planQty', dataIndex: 'planQtyText', width: 160, align: 'right' },
  { title: '实投', key: 'feed', dataIndex: 'feedText', width: 120, align: 'right' },
  { title: '实际产出', key: 'output', dataIndex: 'outputText', width: 120, align: 'right' },
  { title: '工作中心', key: 'workCenter', dataIndex: 'workCenterText', width: 140 },
  { title: '创建人', key: 'createdBy', dataIndex: 'createdBy', width: 100 },
  { title: '创建时间', key: 'createdAt', dataIndex: 'createdAt', width: 160 },
  { title: '操作', key: 'action', width: 160, fixed: 'right' },
]
const { columnSettings, columnDrawerOpen, displayColumns, tableScrollX, defaultColumnSettings } =
  useTableColumnSettings('light-instruction-list-v3', baseColumns)

function statusLabel(status) {
  return ORDER_STATUS_LABEL[status] || '—'
}
function statusColor(status) {
  if (status === 'running') return 'processing'
  if (status === 'done') return 'success'
  if (status === 'cancelled') return 'default'
  return 'blue'
}
function sumQty(rows) {
  return (rows || []).reduce((sum, row) => sum + (Number(row.qty) || 0), 0)
}
function qtyWithUnit(qty, unit) {
  if (!(Number(qty) > 0)) return '—'
  return `${formatQty(qty)} ${unit || ''}`.trim()
}
function planQtyText(order) {
  const plan = lightPlanQty(order)
  if (!plan.basis || !(plan.qty > 0)) return '—'
  return `${plan.label} ${qtyWithUnit(plan.qty, order.unit)}`
}

const rows = computed(() => {
  void batchInstructionState.orders
  const keyword = applied.keyword.trim().toLowerCase()
  return batchInstructionState.orders
    .filter((order) => isLightOrder(order))
    .filter((order) => {
      if (applied.lightType && order.lightType !== applied.lightType) return false
      if (applied.status && order.status !== applied.status) return false
      if (applied.workCenterId && order.workCenterId !== applied.workCenterId) return false
      if (applied.customer && !String(order.customerName || '').includes(applied.customer.trim())) {
        return false
      }
      if (
        applied.salesOrder &&
        !String(order.salesOrderNo || '')
          .toLowerCase()
          .includes(applied.salesOrder.trim().toLowerCase())
      ) {
        return false
      }
      if (applied.createdFrom || applied.createdTo) {
        const at = dayjs(order.createdAt)
        if (!at.isValid()) return false
        if (applied.createdFrom && at.isBefore(dayjs(applied.createdFrom).startOf('day')))
          return false
        if (applied.createdTo && at.isAfter(dayjs(applied.createdTo).endOf('day'))) return false
      }
      if (!keyword) return true
      const product = catalogItemLabel(order.itemId).toLowerCase()
      return `${order.batchNo || ''} ${product}`.includes(keyword)
    })
    .map((order) => ({
      ...order,
      statusText: statusLabel(order.status),
      typeText: lightTypeLabel(order),
      customerText: order.customerName || '—',
      salesOrderText: order.salesOrderNo || '—',
      productText: catalogItemLabel(order.itemId),
      planQtyText: planQtyText(order),
      feedText: qtyWithUnit(sumQty(order.feeds), order.unit),
      outputText: qtyWithUnit(order.actualOutput, order.unit),
      workCenterText: order.workCenterId ? formatWorkCenterLabel(order.workCenterId) || '—' : '—',
      createdBy: order.createdBy || '—',
      createdAt: order.createdAt || '—',
    }))
})

const rowSelection = computed(() => ({
  selectedRowKeys: selectedRowKeys.value,
  onChange: (keys) => {
    selectedRowKeys.value = keys
  },
}))
const terminableSelection = computed(() =>
  selectedRowKeys.value.filter((id) => {
    const order = batchInstructionState.orders.find((row) => row.id === id)
    return order && (order.status === 'pending_release' || order.status === 'running')
  }),
)

function applySearch() {
  applied.keyword = filters.keyword
  applied.lightType = filters.lightType
  applied.status = filters.status
  applied.customer = filters.customer
  applied.salesOrder = filters.salesOrder
  applied.workCenterId = filters.workCenterId
  applied.createdFrom = filters.createdRange?.[0]
    ? dayjs(filters.createdRange[0]).format('YYYY-MM-DD')
    : ''
  applied.createdTo = filters.createdRange?.[1]
    ? dayjs(filters.createdRange[1]).format('YYYY-MM-DD')
    : ''
}
function resetSearch() {
  filters.keyword = ''
  filters.lightType = undefined
  filters.status = undefined
  filters.customer = ''
  filters.salesOrder = ''
  filters.workCenterId = undefined
  filters.createdRange = null
  applySearch()
}
function openCreate() {
  editId.value = ''
  formOpen.value = true
}
function edit(record) {
  editId.value = record.id
  formOpen.value = true
}
function openDetail(record) {
  const path = `/production/light-orders/${record.id}`
  openTab(path, record.batchNo || '轻量指令')
  router.push(path)
}
function onSaved(order) {
  if (order?.id) openDetail(order)
}
function issue(record) {
  try {
    issueLightOrder(record.id)
    message.success('已下发')
  } catch (error) {
    message.error(error?.message || '下发失败')
  }
}
function remove(record) {
  Modal.confirm({
    title: '删除这条轻量指令？',
    okText: '删除',
    okType: 'danger',
    cancelText: '取消',
    onOk: () => {
      try {
        removeLightOrder(record.id)
        message.success('已删除')
      } catch (error) {
        message.error(error?.message || '删除失败')
      }
    },
  })
}
function finish(record) {
  try {
    finishLightOrder(record.id)
    message.success('已完成')
  } catch (error) {
    message.error(error?.message || '完成失败')
  }
}
function voidSelected() {
  const targets = terminableSelection.value
    .map((id) => batchInstructionState.orders.find((row) => row.id === id))
    .filter(Boolean)
  if (!targets.length) return
  const posted = targets.some((order) => (order.feeds || []).length || (order.outputs || []).length)
  Modal.confirm({
    title: posted
      ? '所选含已过账单，确认作废？过账记录会保留。'
      : `作废选中的 ${targets.length} 条轻量指令？`,
    okText: '作废',
    okType: 'danger',
    cancelText: '取消',
    onOk: () => {
      try {
        targets.forEach((order) => voidLightOrder(order.id))
        selectedRowKeys.value = []
        message.success('已作废')
      } catch (error) {
        message.error(error?.message || '作废失败')
      }
    },
  })
}
</script>

<style scoped>
.plan-no-link {
  color: var(--primary, #307068);
  cursor: pointer;
}
.selection-count {
  color: #4e5969;
  font-size: 14px;
}
</style>
