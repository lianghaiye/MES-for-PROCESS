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
            <template #sheetConclusion>
              <a-form-item label="任务结论">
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
            <template #taskSource>
              <a-form-item label="任务来源">
                <a-select
                  v-model:value="filters.taskSource"
                  allow-clear
                  size="small"
                  placeholder="全部"
                  :options="sourceOpts"
                  style="width: 100%"
                />
              </a-form-item>
            </template>
            <template #creator>
              <a-form-item label="创建人">
                <a-input
                  v-model:value="filters.creator"
                  allow-clear
                  size="small"
                  placeholder="模糊"
                />
              </a-form-item>
            </template>
            <template #createdAtRange>
              <a-form-item label="创建时间">
                <a-range-picker
                  v-model:value="filters.createdAtRange"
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
        <a-button type="primary" size="small" @click="handleCreate">
          <PlusOutlined />
          新增任务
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
            <a-tag :color="orderStatusColor(record.orderStatus)">
              {{ displayOrderStatus(record.orderStatus) }}
            </a-tag>
          </template>
          <template v-else-if="column.key === 'orderNo'">
            <a-button type="link" size="small" class="link-code" @click="openOrderDetail(record)">
              {{ record.orderNo || '—' }}
            </a-button>
          </template>
          <template v-else-if="column.key === 'lineStatus'">
            <a-tag :color="lineStatusColor(record.lineStatus)">
              {{ displayLineStatus(record.lineStatus) }}
            </a-tag>
          </template>
          <template v-else-if="column.key === 'sheetConclusion'">
            <template v-if="sheetConclusionText(record) === '—'">—</template>
            <a-tag v-else class="conclusion-tag" :color="sheetConclusionColor(record)">{{
              sheetConclusionText(record)
            }}</a-tag>
          </template>
          <template v-else-if="column.key === 'deviceStatus'">
            <a-tag v-if="record.deviceStatus" :color="deviceStatusColor(record.deviceStatus)">
              {{ record.deviceStatus }}
            </a-tag>
            <template v-else>—</template>
          </template>
          <template v-else-if="column.key === 'routeStop'">
            <template v-if="record.routeStopSeq">
              {{ record.routeStopSeq }}/{{ record.routeStopCount || '—' }}
            </template>
            <template v-else>—</template>
          </template>
          <template v-else-if="column.key === 'stopMode'">
            <template v-if="!record.routeId">—</template>
            <a-tag v-else-if="record.requireCheckItems" color="blue">填表</a-tag>
            <a-tag v-else color="default">打卡</a-tag>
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
                v-if="record.lineStatus === INSPECTION_TASK_STATUS.PENDING"
                type="link"
                size="small"
                @click="openExecute(record)"
              >
                执行
              </a-button>
              <a-button
                v-if="record.lineStatus === INSPECTION_TASK_STATUS.PENDING"
                type="link"
                size="small"
                @click="handleVoidLine(record)"
              >
                {{ canEditOrder(record) ? '整单作废' : '作废' }}
              </a-button>
              <a-button
                v-if="
                  record.lineStatus === INSPECTION_TASK_STATUS.ABNORMAL &&
                  repairNoOf(record) === '—'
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
                  record.lineStatus !== INSPECTION_TASK_STATUS.PENDING &&
                  !(
                    record.lineStatus === INSPECTION_TASK_STATUS.ABNORMAL &&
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

    <ScheduleFormModal
      v-model:open="scheduleOpen"
      :default-kind="scheduleDefaultKind"
      @saved="onScheduleSaved"
    />
    <EquipmentOrderHeaderEditModal
      v-model:open="editOpen"
      kind="check"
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
import { findCreatePageByListPath } from '@/config/createPages'
import { openCreateTab } from '@/utils/openCreateTab'
import {
  CHECK_ITEM_CONCLUSION,
  CHECK_LINE_EXEC_STATUS_OPTIONS,
  CHECK_ORDER_SOURCE,
  CHECK_SHEET_CONCLUSION,
  CHECK_SHEET_CONCLUSION_FILTER_OPTIONS,
  EQUIPMENT_ORDER_STATUS,
  EQUIPMENT_ORDER_STATUS_FILTER_OPTIONS,
  EQUIPMENT_STATUS,
  INSPECTION_TASK_STATUS,
  SCHEDULE_KIND,
  displayCheckLineExecStatus,
  displayEquipmentOrderStatus,
} from '@/mock/equipmentSeed'
import {
  createRepairFromCheckLine,
  equipmentState,
  listInspectionTaskLines,
  listPatrolTaskLines,
  voidCheckOrder,
  voidCheckOrderLine,
} from '@/store/equipmentStore'
import ScheduleFormModal from './ScheduleFormModal.vue'
import EquipmentOrderHeaderEditModal from './EquipmentOrderHeaderEditModal.vue'

const props = defineProps({
  /** 点检 | 巡检 */
  bizLabel: { type: String, default: '点检' },
  filterKey: { type: String, required: true },
})

const route = useRoute()
const router = useRouter()
const { openTab } = useTabs()
const isPatrol = computed(() => props.bizLabel === '巡检')
const listPath = computed(() =>
  isPatrol.value ? '/equipment/patrol-tasks' : '/equipment/inspection-tasks',
)
const editOpen = ref(false)
const editOrderId = ref('')
const selectedRowKeys = ref([])

const filters = reactive({
  keyword: '',
  status: undefined,
  lineStatus: undefined,
  sheetConclusion: undefined,
  planDate: undefined,
  taskSource: undefined,
  creator: '',
  createdAtRange: undefined,
})

const filterFieldDefs = [
  { key: 'keyword', label: '关键字', defaultVisible: true, clearTo: '' },
  { key: 'status', label: '状态', defaultVisible: true, clearTo: undefined },
  { key: 'lineStatus', label: '执行状态', defaultVisible: true, clearTo: undefined },
  { key: 'sheetConclusion', label: '任务结论', defaultVisible: true, clearTo: undefined },
  { key: 'planDate', label: '计划日期', defaultVisible: true, clearTo: undefined },
  { key: 'taskSource', label: '任务来源', defaultVisible: true, clearTo: undefined },
  { key: 'creator', label: '创建人', defaultVisible: true, clearTo: '' },
  { key: 'createdAtRange', label: '创建时间', defaultVisible: true, clearTo: undefined },
]

const {
  filterSettings,
  filterSettingOpen,
  defaultFilterSettings,
  visibleFilterKeys,
  visibleFilterCount,
  applyFilterSettings,
  openFilterSetting,
} = useListFilterSettings(props.filterKey, filterFieldDefs, { filters })

const applied = ref({ ...filters })
const tick = ref(0)
const scheduleOpen = ref(false)
const pagination = reactive({ current: 1, pageSize: 10 })

const scheduleDefaultKind = computed(() =>
  isPatrol.value ? SCHEDULE_KIND.PATROL : SCHEDULE_KIND.INSPECTION,
)

const orderStatusOpts = EQUIPMENT_ORDER_STATUS_FILTER_OPTIONS
const lineStatusOpts = CHECK_LINE_EXEC_STATUS_OPTIONS
const conclusionOpts = CHECK_SHEET_CONCLUSION_FILTER_OPTIONS
const sourceOpts = Object.values(CHECK_ORDER_SOURCE).map((v) => ({ label: v, value: v }))

/** 同工单头字段合并 */
const ORDER_MERGE_KEYS = new Set([
  'orderStatus',
  'orderNo',
  'planDate',
  'assignText',
  'taskSource',
  'creator',
  'createdAt',
])

const baseColumns = [
  { title: '序号', key: 'index', width: 56, align: 'center', fixed: 'left' },
  { title: '状态', key: 'orderStatus', width: 96 },
  { title: '工单号', key: 'orderNo', width: 150 },
  { title: '计划日期', key: 'planDate', dataIndex: 'planDate', width: 110 },
  { title: '派工', key: 'assignText', dataIndex: 'assignText', width: 110, ellipsis: true },
  ...(props.bizLabel === '巡检'
    ? [
        { title: '巡检路线', key: 'routeName', dataIndex: 'routeName', width: 140, ellipsis: true },
        { title: '站点', key: 'routeStop', width: 88 },
        { title: '站点方式', key: 'stopMode', width: 100 },
      ]
    : []),
  { title: '执行状态', key: 'lineStatus', width: 96 },
  {
    title: '点巡结论',
    key: 'sheetConclusion',
    width: 180,
    customCell: () => ({ class: 'conclusion-cell' }),
  },
  { title: '设备名称', dataIndex: 'deviceName', width: 130, ellipsis: true },
  { title: '设备编码', dataIndex: 'deviceCode', width: 120 },
  { title: '设备类别', dataIndex: 'deviceCategory', width: 110, ellipsis: true },
  { title: '规格型号', dataIndex: 'deviceModel', width: 110, ellipsis: true },
  { title: '设备状态', key: 'deviceStatus', width: 96 },
  { title: '工作中心', dataIndex: 'deviceWorkshop', width: 110, ellipsis: true },
  { title: '异常处置', key: 'disposition', width: 140, ellipsis: true },
  { title: '维修工单号', key: 'repairOrderNo', width: 140 },
  { title: '任务来源', key: 'taskSource', dataIndex: 'taskSource', width: 96 },
  { title: '创建人', key: 'creator', dataIndex: 'creator', width: 100 },
  { title: '创建时间', key: 'createdAt', dataIndex: 'createdAt', width: 160 },
  { title: '操作', key: 'action', width: 200, fixed: 'right' },
]

const columnStorageKey =
  props.bizLabel === '巡检' ? 'equipment-patrol-task-cols-v2' : 'equipment-inspection-task-cols-v1'
const { columnSettings, columnDrawerOpen, displayColumns, tableScrollX, defaultColumnSettings } =
  useTableColumnSettings(columnStorageKey, baseColumns, { minScrollX: 2220 })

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
  void equipmentState.inspectionTasks.length
  void equipmentState.devices.length
  void equipmentState.repairOrders.length
  const rows = isPatrol.value
    ? listPatrolTaskLines(applied.value)
    : listInspectionTaskLines(applied.value)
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

/** 已选待执行工单头 id（去重） */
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

function displayOrderStatus(status) {
  return displayEquipmentOrderStatus(status)
}

function displayLineStatus(status) {
  return displayCheckLineExecStatus(status)
}

function sheetConclusionText(record) {
  if (record.lineStatus === INSPECTION_TASK_STATUS.PENDING) return '—'
  if (record.sheetConclusion) return record.sheetConclusion
  if (record.disposition === 'repair' || repairNoOf(record) !== '—') {
    if (record.affectProduction) return CHECK_SHEET_CONCLUSION.REPAIR_AFFECT
    if (record.severeAbnormal) return CHECK_SHEET_CONCLUSION.REPAIR_SEVERE
    return CHECK_SHEET_CONCLUSION.REPAIR
  }
  if (record.markAsWatch || record.disposition === 'watch') return CHECK_SHEET_CONCLUSION.WATCH
  if (record.lineStatus === INSPECTION_TASK_STATUS.ABNORMAL) return CHECK_SHEET_CONCLUSION.ABNORMAL
  if (record.lineStatus === INSPECTION_TASK_STATUS.WATCH) return CHECK_SHEET_CONCLUSION.WATCH
  if (record.lineStatus === INSPECTION_TASK_STATUS.DONE) return CHECK_SHEET_CONCLUSION.OK
  return '—'
}

function sheetConclusionColor(record) {
  const c = sheetConclusionText(record)
  if (c === CHECK_SHEET_CONCLUSION.ABNORMAL) return 'error'
  if (c === CHECK_SHEET_CONCLUSION.WATCH) return 'warning'
  if (c === CHECK_SHEET_CONCLUSION.OK) return 'success'
  if (String(c).startsWith('维修')) return 'error'
  if (c === CHECK_ITEM_CONCLUSION.ABNORMAL) return 'error'
  return 'default'
}

function dispositionText(record) {
  if (record.lineStatus === INSPECTION_TASK_STATUS.PENDING) return '—'
  if (record.markAsWatch || record.disposition === 'watch') return '待观察'
  const parts = []
  if (record.disposition === 'repair' || repairNoOf(record) !== '—') {
    parts.push('生成维修工单')
  }
  if (record.affectProduction) parts.push('影响生产')
  if (record.severeAbnormal) parts.push('严重异常')
  if (parts.length) return parts.join('；')
  if (record.lineStatus === INSPECTION_TASK_STATUS.WATCH) return '待观察'
  if (record.lineStatus === INSPECTION_TASK_STATUS.ABNORMAL) return '异常（未转维修）'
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
  if (s === EQUIPMENT_ORDER_STATUS.PARTIAL) return 'warning'
  return 'processing'
}

function lineStatusColor(status) {
  const s = displayCheckLineExecStatus(status)
  if (s === '作废') return 'default'
  if (s === '已完成') return 'success'
  return 'processing'
}

function deviceStatusColor(status) {
  if (status === EQUIPMENT_STATUS.IN_USE) return 'success'
  if (status === EQUIPMENT_STATUS.IDLE) return 'default'
  if (status === EQUIPMENT_STATUS.FAULT) return 'error'
  if (status === EQUIPMENT_STATUS.SCRAPPED) return 'default'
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
  filters.sheetConclusion = undefined
  filters.planDate = undefined
  filters.taskSource = undefined
  filters.creator = ''
  filters.createdAtRange = undefined
  handleSearch()
}

function handleBatchVoid() {
  const orderIds = selectedOrderIds.value
  if (!orderIds.length) {
    message.warning('请先勾选待执行工单')
    return
  }
  Modal.confirm({
    title: `整单作废选中的 ${orderIds.length} 张${props.bizLabel}工单？`,
    content: '将作废所选工单的全部待执行明细，作废后不可再执行。',
    okText: '作废',
    okType: 'danger',
    cancelText: '取消',
    onOk() {
      let okCount = 0
      let failMsg = ''
      orderIds.forEach((id) => {
        const res = voidCheckOrder(id)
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
  const lineStatus = String(route.query.lineStatus || '').trim()
  const status = String(route.query.status || '').trim()
  let changed = false
  if (planDate && filters.planDate !== planDate) {
    filters.planDate = planDate
    changed = true
  }
  if (lineStatus && filters.lineStatus !== lineStatus) {
    filters.lineStatus = lineStatus
    changed = true
  }
  if (status && filters.status !== status) {
    filters.status = status
    changed = true
  }
  if (changed) handleSearch()
}

watch(
  () => [route.query.planDate, route.query.lineStatus, route.query.status],
  () => applyFiltersFromRouteQuery(),
  { immediate: true },
)

function handleCreate() {
  const page = findCreatePageByListPath(listPath.value)
  if (!page) {
    message.warning('未配置新增任务页')
    return
  }
  openCreateTab(router, openTab, { path: page.newPath, title: page.title })
}

function openOrderDetail(record) {
  if (!record?.orderId) return
  const path = isPatrol.value
    ? `/equipment/patrol-tasks/${record.orderId}`
    : `/equipment/inspection-tasks/${record.orderId}`
  openTab(path, `${props.bizLabel}详情 ${record.orderNo || ''}`.trim())
  router.push(path)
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

function openExecute(record) {
  const base = isPatrol.value
    ? `/equipment/patrol-tasks/execute/${record.id}`
    : `/equipment/inspection-tasks/execute/${record.id}`
  const title =
    record.lineStatus === INSPECTION_TASK_STATUS.PENDING
      ? `执行${props.bizLabel}`
      : `查看${props.bizLabel}`
  openTab(base, title)
  router.push(base)
}

function canEditOrder(record) {
  return (
    record?.orderStatus === EQUIPMENT_ORDER_STATUS.PENDING &&
    record?.lineStatus === INSPECTION_TASK_STATUS.PENDING &&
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

function handleCreateRepair(record) {
  const res = createRepairFromCheckLine(record.id)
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
    title: wholeOrder ? `作废整单${props.bizLabel}？` : `作废该${props.bizLabel}明细？`,
    content: wholeOrder
      ? '将作废本单全部待执行明细，作废后不可再执行。'
      : '作废后不可再执行，确认作废？',
    okText: '作废',
    okType: 'danger',
    cancelText: '取消',
    onOk() {
      const res = wholeOrder ? voidCheckOrder(record.orderId) : voidCheckOrderLine(record.id)
      if (!res.ok) {
        message.warning(res.message || '作废失败')
        return Promise.reject()
      }
      message.success(wholeOrder ? `已整单作废（${res.voidedCount || 0} 项）` : '已作废')
      tick.value += 1
    },
  })
}

function onScheduleSaved() {
  message.success('定时任务已保存')
  tick.value += 1
}
</script>

<style lang="less" scoped>
@import '../equipment-page.less';
.link-code {
  padding: 0;
  height: auto;
}
:deep(td.conclusion-cell) {
  overflow: hidden;
}
.conclusion-tag {
  max-width: 100%;
  height: auto;
  margin-inline-end: 0;
  white-space: normal;
  line-height: 20px;
  vertical-align: top;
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
