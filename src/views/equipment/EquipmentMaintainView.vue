<template>
  <div class="eq-page">
    <div class="filter-card">
      <a-form :model="filters" layout="inline" class="filter-form horizontal-form">
        <ListFilterBar
          :field-count="visibleFilterCount"
          show-filter-setting
          @search="handleSearch"
          @reset="handleReset"
          @open-filter-setting="openFilterSetting"
        >
          <ListFilterFields :keys="visibleFilterKeys">
            <template #keyword>
              <a-form-item label="关键字">
                <a-input
                  v-model:value="filters.keyword"
                  allow-clear
                  size="small"
                  placeholder="单号/设备/派工/创建人"
                />
              </a-form-item>
            </template>
            <template #status>
              <a-form-item label="状态">
                <a-select
                  v-model:value="filters.status"
                  allow-clear
                  size="small"
                  placeholder="工单状态"
                  :options="orderStatusOpts"
                  style="width: 100%"
                />
              </a-form-item>
            </template>
            <template #lineStatus>
              <a-form-item label="执行状态">
                <a-select
                  v-model:value="filters.lineStatus"
                  allow-clear
                  size="small"
                  placeholder="全部"
                  :options="lineStatusOpts"
                  style="width: 100%"
                />
              </a-form-item>
            </template>
            <template #maintainType>
              <a-form-item label="保养类型">
                <a-select
                  v-model:value="filters.maintainType"
                  allow-clear
                  size="small"
                  placeholder="全部"
                  :options="MAINTAIN_TYPE_OPTIONS"
                  style="width: 100%"
                />
              </a-form-item>
            </template>
            <template #sheetConclusion>
              <a-form-item label="保养结论">
                <a-select
                  v-model:value="filters.sheetConclusion"
                  allow-clear
                  size="small"
                  placeholder="全部"
                  :options="conclusionOpts"
                  style="width: 100%"
                />
              </a-form-item>
            </template>
            <template #planDate>
              <a-form-item label="计划日期">
                <a-date-picker
                  v-model:value="filters.planDate"
                  value-format="YYYY-MM-DD"
                  size="small"
                  style="width: 100%"
                  allow-clear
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
      <a-space :size="8">
        <a-button type="primary" size="small" @click="createOpen = true">
          <PlusOutlined />
          新建保养工单
        </a-button>
        <a-button size="small" @click="scheduleOpen = true">添加定时任务</a-button>
        <a-button danger size="small" :disabled="!selectedOrderIds.length" @click="handleBatchVoid">
          作废{{ selectedOrderIds.length ? ` (${selectedOrderIds.length})` : '' }}
        </a-button>
      </a-space>
      <TableColumnSettingButton @click="columnDrawerOpen = true" />
    </div>

    <div class="table-card">
      <a-table
        :columns="mergedColumns"
        :data-source="pagedList"
        row-key="id"
        size="small"
        bordered
        :row-selection="detailRowSelection"
        :scroll="{ x: tableScrollX }"
        :pagination="false"
      >
        <template #bodyCell="{ column, record, index }">
          <template v-if="column.key === 'index'">
            {{ (pagination.current - 1) * pagination.pageSize + index + 1 }}
          </template>
          <template v-else-if="column.key === 'orderStatus'">
            <a-tag :color="orderStatusColor(record.orderStatus)">{{
              displayOrderStatus(record.orderStatus)
            }}</a-tag>
          </template>
          <template v-else-if="column.key === 'orderNo'">
            <a-button type="link" size="small" class="link-code" @click="openOrderDetail(record)">
              {{ record.orderNo || '—' }}
            </a-button>
          </template>
          <template v-else-if="column.key === 'lineStatus'">
            <a-tag :color="lineStatusColor(record.lineStatus)">{{
              record.lineStatus || '—'
            }}</a-tag>
          </template>
          <template v-else-if="column.key === 'sheetConclusion'">
            <template v-if="conclusionText(record) === '—'">—</template>
            <a-tag v-else :color="conclusionColor(record)">{{ conclusionText(record) }}</a-tag>
          </template>
          <template v-else-if="column.key === 'disposition'">
            {{ dispositionText(record) }}
          </template>
          <template v-else-if="column.key === 'repairOrderNo'">
            <template v-if="repairNoOf(record) === '—'">—</template>
            <a-button v-else type="link" size="small" class="link-code" @click="openRepair(record)">
              {{ repairNoOf(record) }}
            </a-button>
          </template>
          <template v-else-if="column.key === 'action'">
            <a-space :size="0">
              <a-button
                v-if="canEditOrder(record)"
                type="link"
                size="small"
                @click="openEditOrder(record)"
              >
                编辑
              </a-button>
              <a-button
                v-if="record.lineStatus === MAINTAIN_ORDER_STATUS.PENDING"
                type="link"
                size="small"
                @click="openExecute(record)"
              >
                执行
              </a-button>
              <a-button
                v-if="record.lineStatus === MAINTAIN_ORDER_STATUS.PENDING"
                type="link"
                size="small"
                @click="handleVoidLine(record)"
              >
                {{ canEditOrder(record) ? '整单作废' : '作废' }}
              </a-button>
              <a-button
                v-if="
                  record.lineStatus === MAINTAIN_ORDER_STATUS.ABNORMAL && repairNoOf(record) === '—'
                "
                type="link"
                size="small"
                @click="handleCreateRepair(record)"
              >
                转报修
              </a-button>
              <span
                v-if="
                  !canEditOrder(record) &&
                  record.lineStatus !== MAINTAIN_ORDER_STATUS.PENDING &&
                  !(
                    record.lineStatus === MAINTAIN_ORDER_STATUS.ABNORMAL &&
                    repairNoOf(record) === '—'
                  )
                "
                class="action-empty"
              >
                —
              </span>
            </a-space>
          </template>
          <template v-else>
            {{ cell(record, column) }}
          </template>
        </template>
      </a-table>
      <div class="table-pagination">
        <a-pagination
          v-model:current="pagination.current"
          v-model:page-size="pagination.pageSize"
          :total="sortedList.length"
          size="small"
          show-size-changer
          :show-total="(t) => `共 ${t} 条`"
          :page-size-options="['10', '20', '50']"
        />
      </div>
    </div>

    <MaintainOrderFormModal v-model:open="createOpen" @saved="onSaved" />
    <ScheduleFormModal
      v-model:open="scheduleOpen"
      :default-kind="SCHEDULE_KIND.MAINTAIN"
      @saved="onScheduleSaved"
    />
    <EquipmentOrderHeaderEditModal
      v-model:open="editOpen"
      kind="maintain"
      :order-id="editOrderId"
      @saved="onEditSaved"
    />
    <TableColumnSettingDrawer
      v-model:open="columnDrawerOpen"
      v-model:settings="columnSettings"
      :default-settings="defaultColumnSettings"
    />
  </div>
</template>

<script setup>
import { computed, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { Modal, message } from 'ant-design-vue'
import { PlusOutlined } from '@ant-design/icons-vue'
import ListFilterBar from '@/components/ListFilterBar.vue'
import ListFilterFields from '@/components/ListFilterFields.vue'
import ListFilterSettingModal from '@/components/ListFilterSettingModal.vue'
import TableColumnSettingButton from '@/components/TableColumnSettingButton.vue'
import TableColumnSettingDrawer from '@/components/TableColumnSettingDrawer.vue'
import { useListFilterSettings } from '@/composables/useListFilterSettings'
import { useTableColumnSettings } from '@/composables/useTableColumnSettings'
import {
  buildDetailRowSpans,
  useMergedDetailSelection,
} from '@/composables/useMergedDetailSelection'
import { useTabs } from '@/composables/useTabs'
import {
  EQUIPMENT_ORDER_STATUS,
  EQUIPMENT_ORDER_STATUS_FILTER_OPTIONS,
  MAINTAIN_CONCLUSION_FILTER_OPTIONS,
  MAINTAIN_ORDER_STATUS,
  MAINTAIN_TYPE_OPTIONS,
  SCHEDULE_KIND,
  displayEquipmentOrderStatus,
} from '@/mock/equipmentSeed'
import {
  createRepairFromMaintainLine,
  equipmentState,
  filterMaintainOrderLines,
  voidMaintainOrder,
  voidMaintainOrderLine,
} from '@/store/equipmentStore'
import MaintainOrderFormModal from './components/MaintainOrderFormModal.vue'
import ScheduleFormModal from './components/ScheduleFormModal.vue'
import EquipmentOrderHeaderEditModal from './components/EquipmentOrderHeaderEditModal.vue'

const route = useRoute()
const router = useRouter()
const { openTab } = useTabs()

const editOpen = ref(false)
const editOrderId = ref('')
const selectedRowKeys = ref([])

const filters = reactive({
  keyword: '',
  status: undefined,
  lineStatus: undefined,
  maintainType: undefined,
  sheetConclusion: undefined,
  planDate: undefined,
})

const filterFieldDefs = [
  { key: 'keyword', label: '关键字', defaultVisible: true, clearTo: '' },
  { key: 'status', label: '状态', defaultVisible: true, clearTo: undefined },
  { key: 'lineStatus', label: '执行状态', defaultVisible: true, clearTo: undefined },
  { key: 'maintainType', label: '保养类型', defaultVisible: true, clearTo: undefined },
  { key: 'sheetConclusion', label: '保养结论', defaultVisible: true, clearTo: undefined },
  { key: 'planDate', label: '计划日期', defaultVisible: true, clearTo: undefined },
]

const {
  filterSettings,
  filterSettingOpen,
  defaultFilterSettings,
  visibleFilterKeys,
  visibleFilterCount,
  applyFilterSettings,
  openFilterSetting,
} = useListFilterSettings('equipment-maintain-line-filter-v2', filterFieldDefs, { filters })

const applied = ref({ ...filters })
const tick = ref(0)
const createOpen = ref(false)
const scheduleOpen = ref(false)
const pagination = reactive({ current: 1, pageSize: 10 })

const orderStatusOpts = EQUIPMENT_ORDER_STATUS_FILTER_OPTIONS
const lineStatusOpts = [
  { label: MAINTAIN_ORDER_STATUS.PENDING, value: MAINTAIN_ORDER_STATUS.PENDING },
  { label: MAINTAIN_ORDER_STATUS.DONE, value: MAINTAIN_ORDER_STATUS.DONE },
  { label: MAINTAIN_ORDER_STATUS.ABNORMAL, value: MAINTAIN_ORDER_STATUS.ABNORMAL },
  { label: MAINTAIN_ORDER_STATUS.VOIDED, value: MAINTAIN_ORDER_STATUS.VOIDED },
]
const conclusionOpts = MAINTAIN_CONCLUSION_FILTER_OPTIONS

const ORDER_MERGE_KEYS = new Set([
  'orderStatus',
  'orderNo',
  'planDate',
  'assignText',
  'creator',
  'createdAt',
])

const baseColumns = [
  { title: '序号', key: 'index', width: 56, align: 'center', fixed: 'left' },
  { title: '状态', key: 'orderStatus', width: 96 },
  { title: '工单号', key: 'orderNo', width: 150 },
  { title: '计划日期', key: 'planDate', dataIndex: 'planDate', width: 110 },
  { title: '派工', key: 'assignText', dataIndex: 'assignText', width: 110, ellipsis: true },
  { title: '执行状态', key: 'lineStatus', width: 96 },
  { title: '保养结论', key: 'sheetConclusion', width: 96 },
  { title: '设备名称', dataIndex: 'deviceName', width: 130, ellipsis: true },
  { title: '设备编码', dataIndex: 'deviceCode', width: 120 },
  { title: '设备类别', dataIndex: 'deviceCategory', width: 110, ellipsis: true },
  { title: '规格型号', dataIndex: 'deviceModel', width: 110, ellipsis: true },
  { title: '工作中心', dataIndex: 'deviceWorkshop', width: 110, ellipsis: true },
  { title: '保养类型', dataIndex: 'maintainType', width: 100 },
  { title: '方案', dataIndex: 'planName', width: 140, ellipsis: true },
  { title: '异常处置', key: 'disposition', width: 140, ellipsis: true },
  { title: '维修工单号', key: 'repairOrderNo', width: 140 },
  { title: '创建人', key: 'creator', dataIndex: 'creator', width: 100 },
  { title: '创建时间', key: 'createdAt', dataIndex: 'createdAt', width: 160 },
  { title: '操作', key: 'action', width: 200, fixed: 'right' },
]

const { columnSettings, columnDrawerOpen, displayColumns, tableScrollX, defaultColumnSettings } =
  useTableColumnSettings('equipment-maintain-list-cols-v1', baseColumns, { minScrollX: 2100 })

const repairByLineId = computed(() => {
  void tick.value
  void equipmentState.repairOrders.length
  const map = new Map()
  ;(equipmentState.repairOrders || []).forEach((r) => {
    if (r.checkLineId) map.set(r.checkLineId, r)
  })
  return map
})

const sortedList = computed(() => {
  void tick.value
  void equipmentState.maintainOrders.length
  void equipmentState.devices.length
  void equipmentState.repairOrders.length
  const rows = filterMaintainOrderLines(applied.value)
  return [...rows].sort((a, b) => {
    // 默认创建时间倒序；同工单明细保持相邻以便合并单元格
    const ca = String(a.createdAt || '')
    const cb = String(b.createdAt || '')
    if (ca !== cb) return cb.localeCompare(ca)
    const oa = String(a.orderId || '')
    const ob = String(b.orderId || '')
    if (oa !== ob) return ob.localeCompare(oa)
    return String(a.deviceCode || '').localeCompare(String(b.deviceCode || ''))
  })
})

const pagedList = computed(() => {
  const start = (pagination.current - 1) * pagination.pageSize
  return sortedList.value.slice(start, start + pagination.pageSize)
})

const pageOrderRowSpans = computed(() =>
  buildDetailRowSpans(pagedList.value, (row) => String(row.orderId || '')),
)

const { detailRowSelection } = useMergedDetailSelection({
  selectedKeysRef: selectedRowKeys,
  pagedRows: pagedList,
  allRows: sortedList,
  getGroupId: (row) => String(row.orderId || ''),
  getRowKey: (row) => row.id,
  getCheckboxProps: (record) => ({
    disabled: record.orderStatus !== EQUIPMENT_ORDER_STATUS.PENDING,
  }),
})

const selectedOrderIds = computed(() => {
  const ids = new Set()
  selectedRowKeys.value.forEach((key) => {
    const row = sortedList.value.find((r) => r.id === key)
    if (row?.orderId && row.orderStatus === EQUIPMENT_ORDER_STATUS.PENDING) {
      ids.add(row.orderId)
    }
  })
  return [...ids]
})

const mergedColumns = computed(() =>
  displayColumns.value.map((col) => {
    if (!ORDER_MERGE_KEYS.has(col.key)) return col
    return {
      ...col,
      customCell: (_record, index) => ({
        rowSpan: pageOrderRowSpans.value[index] ?? 1,
        style: { verticalAlign: 'middle' },
      }),
    }
  }),
)

watch(
  () => sortedList.value.length,
  () => {
    const maxPage = Math.max(1, Math.ceil(sortedList.value.length / pagination.pageSize) || 1)
    if (pagination.current > maxPage) pagination.current = maxPage
  },
)

function cell(record, column) {
  if (!column.dataIndex) return '—'
  const v = record[column.dataIndex]
  return v != null && String(v).trim() !== '' ? v : '—'
}

function conclusionText(record) {
  if (record.lineStatus === MAINTAIN_ORDER_STATUS.PENDING) return '—'
  if (record.lineStatus === MAINTAIN_ORDER_STATUS.VOIDED) return '作废'
  if (record.lineStatus === MAINTAIN_ORDER_STATUS.ABNORMAL) return '异常'
  if (record.lineStatus === MAINTAIN_ORDER_STATUS.DONE) return '已完成'
  return '—'
}

function conclusionColor(record) {
  const c = conclusionText(record)
  if (c === '异常') return 'error'
  if (c === '已完成') return 'success'
  return 'default'
}

function dispositionText(record) {
  if (record.lineStatus === MAINTAIN_ORDER_STATUS.PENDING) return '—'
  if (record.disposition === 'repair' || repairNoOf(record) !== '—') return '生成维修工单'
  if (record.lineStatus === MAINTAIN_ORDER_STATUS.ABNORMAL) return '异常（未转维修）'
  return '—'
}

function repairNoOf(record) {
  if (record.repairOrderNo) return record.repairOrderNo
  const hit = repairByLineId.value.get(record.id)
  return hit?.orderNo || '—'
}

function orderStatusColor(status) {
  const s = displayEquipmentOrderStatus(status)
  if (s === EQUIPMENT_ORDER_STATUS.VOIDED) return 'default'
  if (s === EQUIPMENT_ORDER_STATUS.DONE) return 'success'
  if (s === EQUIPMENT_ORDER_STATUS.ABNORMAL) return 'error'
  if (s === EQUIPMENT_ORDER_STATUS.PARTIAL) return 'warning'
  return 'processing'
}

function lineStatusColor(status) {
  if (status === MAINTAIN_ORDER_STATUS.VOIDED) return 'default'
  if (status === MAINTAIN_ORDER_STATUS.DONE) return 'success'
  if (status === MAINTAIN_ORDER_STATUS.ABNORMAL) return 'error'
  if (status === MAINTAIN_ORDER_STATUS.OVERDUE) return 'warning'
  return 'processing'
}

function handleSearch() {
  applied.value = { ...filters }
  pagination.current = 1
  selectedRowKeys.value = []
}

function handleReset() {
  filters.keyword = ''
  filters.status = undefined
  filters.lineStatus = undefined
  filters.maintainType = undefined
  filters.sheetConclusion = undefined
  filters.planDate = undefined
  handleSearch()
}

function handleBatchVoid() {
  const orderIds = selectedOrderIds.value
  if (!orderIds.length) {
    message.warning('请先勾选待执行工单')
    return
  }
  Modal.confirm({
    title: `整单作废选中的 ${orderIds.length} 张保养工单？`,
    content: '将作废所选工单的全部待执行明细，作废后不可再执行。',
    okText: '作废',
    okType: 'danger',
    cancelText: '取消',
    onOk() {
      let okCount = 0
      let failMsg = ''
      orderIds.forEach((id) => {
        const res = voidMaintainOrder(id)
        if (res.ok) okCount += 1
        else if (!failMsg) failMsg = res.message || '作废失败'
      })
      selectedRowKeys.value = []
      tick.value += 1
      if (okCount) message.success(`已整单作废 ${okCount} 张工单`)
      if (failMsg && okCount < orderIds.length) message.warning(failMsg)
      if (!okCount) return Promise.reject()
    },
  })
}

function applyFiltersFromRouteQuery() {
  const planDate = String(route.query.planDate || '').trim()
  const status = String(route.query.status || '').trim()
  let changed = false
  if (planDate && filters.planDate !== planDate) {
    filters.planDate = planDate
    changed = true
  }
  if (status && filters.status !== status) {
    filters.status = status
    changed = true
  }
  if (changed) handleSearch()
}

watch(
  () => [route.query.planDate, route.query.status],
  () => applyFiltersFromRouteQuery(),
  { immediate: true },
)

function displayOrderStatus(status) {
  return displayEquipmentOrderStatus(status)
}

function openOrderDetail(record) {
  if (!record?.orderId) return
  const path = `/equipment/maintain-orders/${record.orderId}`
  openTab(path, `保养详情 ${record.orderNo || ''}`.trim())
  router.push(path)
}

function openExecute(record) {
  const path = `/equipment/maintain-orders/execute/${record.id}`
  const title = record.lineStatus === MAINTAIN_ORDER_STATUS.PENDING ? '执行保养' : '查看保养'
  openTab(path, title)
  router.push(path)
}

function canEditOrder(record) {
  return (
    record?.orderStatus === EQUIPMENT_ORDER_STATUS.PENDING &&
    record?.lineStatus === MAINTAIN_ORDER_STATUS.PENDING &&
    !!record?.orderId
  )
}

function openEditOrder(record) {
  if (!canEditOrder(record)) return
  editOrderId.value = record.orderId
  editOpen.value = true
}

function onEditSaved() {
  tick.value += 1
}

function openRepair(record) {
  const hit = repairByLineId.value.get(record.id)
  const id = hit?.id || record.repairOrderId
  if (id) {
    const path = `/equipment/repair-orders/${id}`
    openTab(path, `维修详情 ${hit?.orderNo || record.repairOrderNo || ''}`.trim())
    router.push(path)
    return
  }
  const no = repairNoOf(record)
  if (!no || no === '—') return
  const path = `/equipment/repair-orders?keyword=${encodeURIComponent(no)}`
  openTab(path, '维修工单')
  router.push(path)
}

function handleCreateRepair(record) {
  const res = createRepairFromMaintainLine(record.id)
  if (!res.ok) {
    message.warning(res.message || '转报修失败')
    return
  }
  if (res.existed) {
    message.info(`已有未关闭维修单 ${res.order?.orderNo || ''}`)
  } else {
    message.success(`已生成维修单 ${res.order?.orderNo || ''}`)
  }
  tick.value += 1
}

function handleVoidLine(record) {
  const wholeOrder = canEditOrder(record)
  Modal.confirm({
    title: wholeOrder ? '作废整单保养？' : '作废该保养明细？',
    content: wholeOrder
      ? '将作废本单全部待执行明细，作废后不可再执行。'
      : '作废后不可再执行，确认作废？',
    okText: '作废',
    okType: 'danger',
    cancelText: '取消',
    onOk() {
      const res = wholeOrder ? voidMaintainOrder(record.orderId) : voidMaintainOrderLine(record.id)
      if (!res.ok) {
        message.warning(res.message || '作废失败')
        return Promise.reject()
      }
      message.success(wholeOrder ? `已整单作废（${res.voidedCount || 0} 项）` : '已作废')
      tick.value += 1
    },
  })
}

function onSaved() {
  tick.value += 1
}

function onScheduleSaved() {
  message.success('定时任务已保存')
  tick.value += 1
}
</script>

<style lang="less" scoped>
@import './equipment-page.less';
.link-code {
  padding: 0;
  height: auto;
}
.action-empty {
  color: #c9cdd4;
}
.table-pagination {
  display: flex;
  justify-content: flex-end;
  padding: 8px 0 0;
}
</style>
