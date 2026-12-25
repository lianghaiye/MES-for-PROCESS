<template>
  <div class="list-page shift-energy-page">
    <div class="filter-card">
      <a-form :model="filters" layout="inline" class="filter-form horizontal-form">
        <ListFilterBar
          storage-key="shift-energy-report-filter-v1"
          :field-defs="filterFieldDefs"
          :filters="filters"
          search-text="查询"
          reset-text="重置"
          @search="applySearch"
          @reset="resetSearch"
        >
          <template #dateRange>
            <a-form-item label="日期">
              <a-range-picker v-model:value="filters.dateRange" size="small" style="width: 100%" />
            </a-form-item>
          </template>
          <template #workCenterId>
            <a-form-item label="工作中心">
              <a-select
                v-model:value="filters.workCenterId"
                allow-clear
                size="small"
                placeholder="全部"
                show-search
                option-filter-prop="label"
                :options="workCenterOptions"
              />
            </a-form-item>
          </template>
          <template #shift>
            <a-form-item label="班次">
              <a-select
                v-model:value="filters.shift"
                allow-clear
                size="small"
                placeholder="全部"
                :options="shiftOptions"
              />
            </a-form-item>
          </template>
          <template #status>
            <a-form-item label="状态">
              <a-select
                v-model:value="filters.status"
                allow-clear
                size="small"
                placeholder="全部"
                :options="statusOptions"
              />
            </a-form-item>
          </template>
        </ListFilterBar>
      </a-form>
    </div>

    <div class="toolbar-row">
      <a-button type="primary" size="small" @click="openCreate">交班填报</a-button>
      <span class="toolbar-hint">按工作中心 + 班次记账并交接。提交后由接班人确认。</span>
    </div>

    <a-alert
      type="info"
      show-icon
      class="summary-bar"
      message="投料、产出、化验按本班时段自动汇总；能耗、停时、工况和遗留事项由班长填写。保存后可复制发群，提交后等待接班确认。"
    />

    <div class="table-card">
      <a-table
        :columns="columns"
        :data-source="rows"
        row-key="id"
        size="small"
        :pagination="{
          pageSize: 20,
          size: 'small',
          showSizeChanger: true,
          showTotal: (n) => `共 ${n} 条`,
        }"
        :scroll="{ x: 1480 }"
      >
        <template #bodyCell="{ column, record }">
          <template v-if="column.key === 'workCenter'">
            {{ record.workCenterName || '—' }}
          </template>
          <template v-else-if="column.key === 'shift'">
            <a-tag>{{ shiftLabel[record.shift] || '—' }}</a-tag>
          </template>
          <template v-else-if="column.key === 'status'">
            <a-tag :color="statusColor[record.status] || 'default'">
              {{ statusLabel[record.status] || '—' }}
            </a-tag>
          </template>
          <template v-else-if="column.key === 'attendance'">
            {{ formatAttendance(record) }}
          </template>
          <template v-else-if="column.key === 'feedTotal'">
            {{ formatNum(record.feedTotalTon, 1) }}
          </template>
          <template v-else-if="column.key === 'outputTotal'">
            {{ formatNum(record.outputTotalTon, 1) }}
          </template>
          <template v-else-if="column.key === 'assayCount'">
            {{ (record.assayRows || []).length || '—' }}
          </template>
          <template v-else-if="column.key === 'electricityKwh'">
            {{ formatNum(record.electricityKwh, 2) }}
          </template>
          <template v-else-if="column.key === 'downtimeHours'">
            {{ formatNum(record.downtimeHours, 2) }}
          </template>
          <template v-else-if="column.key === 'leftover'">
            {{ openLeftoverCount(record) }}
          </template>
          <template v-else-if="column.key === 'action'">
            <a-space :size="8">
              <a class="link" @click="openDetail(record)">详情</a>
              <a class="link" @click="openShare(record)">发群</a>
              <a
                v-if="record.status === 'draft' || record.status === 'rejected'"
                class="link"
                @click="openEdit(record)"
              >
                编辑
              </a>
              <a
                v-if="record.status === 'draft' || record.status === 'rejected'"
                class="link danger"
                @click="handleDelete(record)"
              >
                删除
              </a>
            </a-space>
          </template>
        </template>
      </a-table>
    </div>

    <a-drawer
      v-model:open="shareOpen"
      title="发群预览"
      placement="right"
      :width="520"
      destroy-on-close
    >
      <ShiftReportSharePanel :record="shareRecord" />
    </a-drawer>
  </div>
</template>

<script setup>
import { computed, reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import dayjs from 'dayjs'
import { Modal, message } from 'ant-design-vue'
import ListFilterBar from '@/components/ListFilterBar.vue'
import {
  SHIFT_LABEL,
  SHIFT_OPTIONS,
  SHIFT_REPORT_STATUS_COLOR,
  SHIFT_REPORT_STATUS_LABEL,
  deleteShiftEnergyReport,
  listShiftEnergyReports,
  shiftEnergyReportState,
} from '@/store/shiftEnergyReportStore'
import { listEnabledWorkCenters, workCenterState } from '@/store/workCenterStore'
import { useTabs } from '@/composables/useTabs'
import { openCreateTab } from '@/utils/openCreateTab'
import ShiftReportSharePanel from './components/ShiftReportSharePanel.vue'

const router = useRouter()
const { openTab } = useTabs()
const shiftOptions = SHIFT_OPTIONS
const shiftLabel = SHIFT_LABEL
const statusLabel = SHIFT_REPORT_STATUS_LABEL
const statusColor = SHIFT_REPORT_STATUS_COLOR
const statusOptions = Object.entries(SHIFT_REPORT_STATUS_LABEL).map(([value, label]) => ({
  value,
  label,
}))

const filters = reactive({
  dateRange: null,
  workCenterId: undefined,
  shift: undefined,
  status: undefined,
})
const filterFieldDefs = [
  { key: 'dateRange', label: '日期', clearTo: null },
  { key: 'workCenterId', label: '工作中心', clearTo: undefined },
  { key: 'shift', label: '班次', clearTo: undefined },
  { key: 'status', label: '状态', clearTo: undefined },
]
const applied = reactive({
  dateFrom: '',
  dateTo: '',
  workCenterId: '',
  shift: '',
  status: '',
})

const shareOpen = ref(false)
const shareRecord = ref(null)

const workCenterOptions = computed(() => {
  void workCenterState.centers
  return listEnabledWorkCenters()
    .filter((row) => row.orgType === 'workshop')
    .map((row) => ({ value: row.id, label: `${row.name}（${row.code}）` }))
})

const columns = [
  { title: '日期', dataIndex: 'date', key: 'date', width: 110 },
  { title: '班次', key: 'shift', width: 80 },
  { title: '工作中心', key: 'workCenter', width: 140 },
  { title: '状态', key: 'status', width: 90 },
  { title: '出勤', key: 'attendance', width: 100 },
  { title: '投料(t)', key: 'feedTotal', width: 90, align: 'right' },
  { title: '产出', key: 'outputTotal', width: 90, align: 'right' },
  { title: '化验单', key: 'assayCount', width: 80, align: 'right' },
  { title: '用电(kWh)', key: 'electricityKwh', width: 100, align: 'right' },
  { title: '停时(h)', key: 'downtimeHours', width: 90, align: 'right' },
  { title: '未关闭遗留', key: 'leftover', width: 110, align: 'right' },
  { title: '填报人', dataIndex: 'reporter', key: 'reporter', width: 90 },
  { title: '操作', key: 'action', width: 200, fixed: 'right' },
]

const rows = computed(() => {
  void shiftEnergyReportState.reports
  return listShiftEnergyReports({
    dateFrom: applied.dateFrom || undefined,
    dateTo: applied.dateTo || undefined,
    workCenterId: applied.workCenterId || undefined,
    shift: applied.shift || undefined,
    status: applied.status || undefined,
  })
})

function formatNum(val, decimals) {
  const n = Number(val)
  if (!Number.isFinite(n) || n === 0) return '—'
  return n.toFixed(decimals)
}

function formatAttendance(record) {
  if (record.plannedCount == null && record.actualCount == null) return '—'
  return `应${record.plannedCount ?? '—'} / 实${record.actualCount ?? '—'}`
}

function openLeftoverCount(record) {
  return (record.leftovers || []).filter((row) => row.status !== 'closed').length
}

function applySearch() {
  const range = filters.dateRange
  applied.dateFrom = range?.[0] ? dayjs(range[0]).format('YYYY-MM-DD') : ''
  applied.dateTo = range?.[1] ? dayjs(range[1]).format('YYYY-MM-DD') : ''
  applied.workCenterId = filters.workCenterId || ''
  applied.shift = filters.shift || ''
  applied.status = filters.status || ''
}

function resetSearch() {
  filters.dateRange = null
  filters.workCenterId = undefined
  filters.shift = undefined
  filters.status = undefined
  applySearch()
}

function openCreate() {
  openCreateTab(router, openTab, {
    path: '/shift/reports/new',
    title: '新增班组交班',
  })
}

function openDetail(record) {
  const path = `/shift/reports/${record.id}`
  openTab(path, `${record.date} ${shiftLabel[record.shift] || ''} 班组交班`)
  router.push(path)
}

function openEdit(record) {
  openCreateTab(router, openTab, {
    path: `/shift/reports/${record.id}/edit`,
    title: `编辑班组交班 ${record.date || ''}`.trim(),
  })
}

function openShare(record) {
  shareRecord.value = record
  shareOpen.value = true
}

function handleDelete(record) {
  Modal.confirm({
    title: '确认删除该交班填报？',
    content: `${record.date} ${shiftLabel[record.shift] || ''} · ${record.workCenterName || '—'}`,
    okText: '删除',
    okType: 'danger',
    onOk: () => {
      try {
        deleteShiftEnergyReport(record.id)
        message.success('已删除')
      } catch (err) {
        message.error(err?.message || '删除失败')
      }
    },
  })
}

applySearch()
</script>

<style scoped lang="less">
.shift-energy-page {
  margin: -12px;
  padding: 12px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.filter-card,
.toolbar-row,
.summary-bar,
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
}
.toolbar-hint {
  color: var(--text-2, #4e5969);
}
.link {
  color: #1677ff;
  cursor: pointer;
  &.danger {
    color: #ff4d4f;
  }
}
</style>
