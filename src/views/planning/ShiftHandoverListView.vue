<template>
  <div class="list-page shift-handover-page">
    <div class="filter-card">
      <a-form :model="filters" layout="inline" class="filter-form horizontal-form">
        <ListFilterBar
          storage-key="shift-handover-filter-v1"
          :field-defs="filterFieldDefs"
          :filters="filters"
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
      <a-button type="primary" size="small" @click="openCreate">新增交接班</a-button>
      <span class="toolbar-hint">按工作中心 + 班次交接。班报仍在「班组交班」填写。</span>
    </div>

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
        :scroll="{ x: 1180 }"
      >
        <template #bodyCell="{ column, record }">
          <template v-if="column.key === 'docNo'">
            <a class="link" @click="openDetail(record)">{{ record.docNo }}</a>
          </template>
          <template v-else-if="column.key === 'shift'">
            <a-tag>{{ shiftLabel[record.shift] || '—' }}</a-tag>
          </template>
          <template v-else-if="column.key === 'status'">
            <a-tag :color="statusColor[record.status] || 'default'">
              {{ statusLabel[record.status] || '—' }}
            </a-tag>
          </template>
          <template v-else-if="column.key === 'leftover'">
            {{ openLeftoverCount(record) }}
          </template>
          <template v-else-if="column.key === 'action'">
            <a-space :size="8">
              <a class="link" @click="openDetail(record)">详情</a>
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
  </div>
</template>

<script setup>
import { computed, reactive } from 'vue'
import { useRouter } from 'vue-router'
import { Modal, message } from 'ant-design-vue'
import dayjs from 'dayjs'
import ListFilterBar from '@/components/ListFilterBar.vue'
import { useTabs } from '@/composables/useTabs'
import { openCreateTab } from '@/utils/openCreateTab'
import { SHIFT_LABEL, SHIFT_OPTIONS } from '@/store/shiftEnergyReportStore'
import { getWorkCenterSelectOptions } from '@/store/workCenterStore'
import {
  HANDOVER_STATUS_COLOR,
  HANDOVER_STATUS_LABEL,
  deleteShiftHandover,
  listShiftHandovers,
  shiftHandoverState,
} from '@/store/shiftHandoverStore'

const router = useRouter()
const { openTab } = useTabs()
const shiftOptions = SHIFT_OPTIONS
const shiftLabel = SHIFT_LABEL
const statusLabel = HANDOVER_STATUS_LABEL
const statusColor = HANDOVER_STATUS_COLOR
const workCenterOptions = computed(() => getWorkCenterSelectOptions())
const statusOptions = Object.entries(HANDOVER_STATUS_LABEL).map(([value, label]) => ({
  value,
  label,
}))

const filters = reactive({
  dateRange: null,
  workCenterId: undefined,
  shift: undefined,
  status: undefined,
})
const applied = reactive({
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

const columns = [
  { title: '交接班单号', key: 'docNo', dataIndex: 'docNo', width: 180 },
  { title: '日期', dataIndex: 'date', width: 120 },
  { title: '班次', key: 'shift', width: 80 },
  { title: '工作中心', dataIndex: 'workCenterName', width: 140 },
  { title: '状态', key: 'status', width: 100 },
  { title: '未关闭遗留', key: 'leftover', width: 110, align: 'right' },
  { title: '交班人', dataIndex: 'outgoingBy', width: 100 },
  { title: '接班人', dataIndex: 'incomingBy', width: 100 },
  { title: '操作', key: 'action', width: 160, fixed: 'right' },
]

const rows = computed(() => {
  void shiftHandoverState.docs
  const range = applied.dateRange
  return listShiftHandovers({
    dateFrom: range?.[0] ? dayjs(range[0]).format('YYYY-MM-DD') : '',
    dateTo: range?.[1] ? dayjs(range[1]).format('YYYY-MM-DD') : '',
    workCenterId: applied.workCenterId,
    shift: applied.shift,
    status: applied.status,
  }).map((row) => ({
    ...row,
    outgoingBy: row.outgoingBy || '—',
    incomingBy: row.incomingBy || '—',
  }))
})

function applySearch() {
  applied.dateRange = filters.dateRange
  applied.workCenterId = filters.workCenterId
  applied.shift = filters.shift
  applied.status = filters.status
}

function resetSearch() {
  filters.dateRange = null
  filters.workCenterId = undefined
  filters.shift = undefined
  filters.status = undefined
  applySearch()
}

function openLeftoverCount(record) {
  return (record.leftovers || []).filter((row) => row.status !== 'closed').length
}

function openCreate() {
  openCreateTab(router, openTab, {
    path: '/planning/shift-handover/new',
    title: '新增交接班',
  })
}

function openDetail(record) {
  const path = `/planning/shift-handover/${record.id}`
  openTab(path, record.docNo || '交接班详情')
  router.push(path)
}

function openEdit(record) {
  openCreateTab(router, openTab, {
    path: `/planning/shift-handover/${record.id}/edit`,
    title: `编辑交接班 ${record.docNo || ''}`.trim(),
  })
}

function handleDelete(record) {
  Modal.confirm({
    title: '确认删除该交接班单？',
    okText: '删除',
    okType: 'danger',
    cancelText: '取消',
    onOk() {
      try {
        deleteShiftHandover(record.id)
        message.success('已删除')
      } catch (error) {
        message.warning(error.message || '删除失败')
      }
    },
  })
}

applySearch()
</script>

<style scoped>
.toolbar-hint {
  margin-left: 12px;
  color: var(--text-2, #4e5969);
}
</style>
