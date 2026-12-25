<template>
  <div class="salary-summary-page">
    <div class="filter-card">
      <a-form :model="filters" layout="inline" class="filter-form horizontal-form">
        <ListFilterBar
          storage-key="salary-summary-filter-v1"
          :field-defs="filterFieldDefs"
          :filters="filters"
          search-text="搜索"
          reset-text="清空"
          @search="handleSearch"
          @reset="handleReset"
        >
          <template #dateRange>
            <a-form-item label="统计时间">
              <a-range-picker
                v-model:value="dateRangeValue"
                size="small"
                style="width: 100%"
                :placeholder="['开始日期', '结束日期']"
              />
            </a-form-item>
          </template>
          <template #employeeName>
            <a-form-item label="员工姓名">
              <a-select
                v-model:value="filters.employeeName"
                allow-clear
                show-search
                size="small"
                placeholder="请选择 员工姓名"
                :options="employeeOptions"
                :filter-option="filterEmployee"
              />
            </a-form-item>
          </template>
        </ListFilterBar>
      </a-form>
    </div>

    <div class="toolbar-row">
      <a-button type="primary" size="small" @click="openExportModal">批量导出</a-button>
      <a-space :size="4">
        <a-tooltip title="刷新">
          <a-button type="text" size="small" @click="handleSearch">
            <ReloadOutlined />
          </a-button>
        </a-tooltip>
      </a-space>
    </div>

    <a-table
      :columns="columns"
      :data-source="pagedList"
      row-key="id"
      size="small"
      bordered
      :scroll="{ x: 1580 }"
      :pagination="false"
    >
      <template #bodyCell="{ column, record }">
        <template v-if="column.key === 'positions'">
          <span class="positions-text" :title="record.positions">{{
            record.positions || '—'
          }}</span>
        </template>
        <template v-else-if="TEXT_KEYS.has(column.dataIndex)">
          {{ formatText(record[column.dataIndex]) }}
        </template>
        <template
          v-else-if="
            column.key === 'salaryAmount' ||
            column.key === 'subsidyAmount' ||
            column.key === 'qualityDeduction'
          "
        >
          {{ formatMoney(record[column.dataIndex]) }}
        </template>
        <template v-else-if="column.key === 'action'">
          <a-button type="link" size="small" @click="openDetail(record)">详情</a-button>
        </template>
        <template v-else-if="NUM_KEYS.has(column.dataIndex)">
          {{ formatNum(record[column.dataIndex]) }}
        </template>
        <template v-else-if="column.dataIndex">
          {{ formatText(record[column.dataIndex]) }}
        </template>
      </template>
      <template #summary>
        <a-table-summary>
          <a-table-summary-row>
            <a-table-summary-cell
              v-for="cell in summaryCells"
              :key="cell.index"
              :index="cell.index"
              :align="cell.align"
              :class="{ 'summary-label-cell': cell.index === 0 }"
            >
              {{ cell.content }}
            </a-table-summary-cell>
          </a-table-summary-row>
        </a-table-summary>
      </template>
    </a-table>

    <div class="table-pagination">
      <a-pagination
        v-model:current="pagination.current"
        v-model:page-size="pagination.pageSize"
        :total="tableData.length"
        size="small"
        show-size-changer
        :show-total="(t) => `共 ${t} 条`"
        :page-size-options="['10', '20', '50']"
      />
    </div>

    <ExportExcelModal
      v-model:open="exportModalOpen"
      v-model:settings="exportFieldSettings"
      :default-settings="defaultExportFieldSettings"
      :filtered-count="tableData.length"
      :selected-count="0"
      @export="doExport"
    />
  </div>
</template>

<script>
export default { name: 'SalarySummaryView' }
</script>

<script setup>
import { computed, onMounted, reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import dayjs from 'dayjs'
import { ReloadOutlined } from '@ant-design/icons-vue'
import ListFilterBar from '@/components/ListFilterBar.vue'
import { employeeNameOptions } from '@/utils/employeeProfileResolver'
import { querySalaryStats } from '@/utils/salaryStatsAggregate'
import { reloadProcessReports } from '@/store/processReportStore'
import { reloadQuickReports } from '@/store/quickReportStore'
import ExportExcelModal from '@/components/ExportExcelModal.vue'
import { useListExport } from '@/composables/useListExport'
import { salarySummaryExportFields } from '@/utils/exportFields/salarySummaryExport'
import { formatMoney as formatMoneySmart, formatNumber } from '@/utils/numberFormat'

const router = useRouter()

const TEXT_KEYS = new Set(['employeeNo', 'employeeName', 'workCenter'])
const NUM_KEYS = new Set(['taskCount', 'reportQty', 'workHours'])

function getCurrentMonthRange() {
  return {
    startDate: dayjs().startOf('month').format('YYYY-MM-DD'),
    endDate: dayjs().endOf('month').format('YYYY-MM-DD'),
  }
}

const defaultMonth = getCurrentMonthRange()

const filters = reactive({
  startDate: defaultMonth.startDate,
  endDate: defaultMonth.endDate,
  employeeName: undefined,
  dateRange: [defaultMonth.startDate, defaultMonth.endDate],
})
const filterFieldDefs = [
  { key: 'dateRange', label: '统计时间', clearTo: null },
  { key: 'employeeName', label: '员工姓名', clearTo: undefined },
]

const appliedFilters = ref({
  startDate: defaultMonth.startDate,
  endDate: defaultMonth.endDate,
  employeeName: '',
})
const pagination = reactive({ current: 1, pageSize: 10 })

const employeeOptions = employeeNameOptions()

const dateRangeValue = computed({
  get() {
    const range = filters.dateRange
    if (!range?.length) return null
    return [dayjs(range[0]), dayjs(range[1])]
  },
  set(val) {
    if (val?.length === 2) {
      const startDate = val[0].format('YYYY-MM-DD')
      const endDate = val[1].format('YYYY-MM-DD')
      filters.dateRange = [startDate, endDate]
      filters.startDate = startDate
      filters.endDate = endDate
    } else {
      filters.dateRange = null
      filters.startDate = ''
      filters.endDate = ''
    }
  },
})

const columns = [
  { title: '员工工号', dataIndex: 'employeeNo', width: 110 },
  { title: '员工姓名', dataIndex: 'employeeName', width: 100 },
  { title: '员工岗位', key: 'positions', dataIndex: 'positions', width: 220, ellipsis: true },
  { title: '工作中心', dataIndex: 'workCenter', width: 100 },
  { title: '完成任务数', dataIndex: 'taskCount', width: 110, align: 'right' },
  { title: '报工总数', dataIndex: 'reportQty', width: 100, align: 'right' },
  { title: '总工时', dataIndex: 'workHours', width: 100, align: 'right' },
  {
    title: '补贴金额',
    key: 'subsidyAmount',
    dataIndex: 'subsidyAmount',
    width: 110,
    align: 'right',
  },
  {
    title: '质量扣款',
    key: 'qualityDeduction',
    dataIndex: 'qualityDeduction',
    width: 100,
    align: 'right',
  },
  { title: '计薪(元)', key: 'salaryAmount', dataIndex: 'salaryAmount', width: 110, align: 'right' },
  { title: '操作', key: 'action', width: 80, fixed: 'right' },
]

const statsResult = ref({
  summaryRows: [],
  summaryTotals: {
    taskCount: 0,
    reportQty: 0,
    workHours: 0,
    subsidyReportQty: 0,
    subsidyHours: 0,
    subsidyAmount: 0,
    qualityDeduction: 0,
    salaryAmount: 0,
  },
})

const tableData = computed(() => statsResult.value.summaryRows)

const {
  exportModalOpen,
  openExportModal,
  exportFieldSettings,
  defaultExportFieldSettings,
  doExport,
} = useListExport({
  storageKey: 'salary-summary-list',
  fieldDefinitions: salarySummaryExportFields,
  getFilteredRows: () => tableData.value,
  getSelectedRows: () => [],
  fileNamePrefix: '工资核算',
})

const pagedList = computed(() => {
  const start = (pagination.current - 1) * pagination.pageSize
  return tableData.value.slice(start, start + pagination.pageSize)
})

const totals = computed(() => statsResult.value.summaryTotals)

const summaryCells = computed(() => {
  const cells = Array.from({ length: columns.length }, (_, index) => ({
    index,
    content: '',
    align: undefined,
  }))
  cells[0].content = '合计'
  cells[4].content = formatNum(totals.value.taskCount)
  cells[4].align = 'right'
  cells[5].content = formatNum(totals.value.reportQty)
  cells[5].align = 'right'
  cells[6].content = formatNum(totals.value.workHours)
  cells[6].align = 'right'
  cells[7].content = formatMoney(totals.value.subsidyAmount)
  cells[7].align = 'right'
  cells[8].content = formatMoney(totals.value.qualityDeduction)
  cells[8].align = 'right'
  cells[9].content = formatMoney(totals.value.salaryAmount)
  cells[9].align = 'right'
  return cells
})

function formatNum(val) {
  return formatNumber(val, 4, { empty: '—' })
}

function formatMoney(val) {
  return formatMoneySmart(val, 4, { empty: '—' })
}

function formatText(val) {
  if (val == null || val === '') return '—'
  return String(val)
}

function filterEmployee(input, option) {
  return (option?.label || '').toLowerCase().includes(input.toLowerCase())
}

function loadData() {
  reloadProcessReports()
  reloadQuickReports()
  // 极简模式：仅工序报工 / 登记产出
  statsResult.value = querySalaryStats(appliedFilters.value)
}

function handleSearch() {
  const range = filters.dateRange
  appliedFilters.value = {
    startDate: range?.[0] || '',
    endDate: range?.[1] || '',
    employeeName: filters.employeeName || '',
  }
  pagination.current = 1
  loadData()
}

function handleReset() {
  const month = getCurrentMonthRange()
  filters.startDate = month.startDate
  filters.endDate = month.endDate
  filters.dateRange = [month.startDate, month.endDate]
  filters.employeeName = undefined
  handleSearch()
}

function openDetail(record) {
  const query = {}
  if (appliedFilters.value.startDate) query.startDate = appliedFilters.value.startDate
  if (appliedFilters.value.endDate) query.endDate = appliedFilters.value.endDate
  if (record.employeeName && record.employeeName !== '—') {
    query.employee = record.employeeName
  }
  router.push({ path: '/report-management/salary-detail', query })
}

onMounted(() => {
  handleSearch()
})
</script>

<style lang="less" scoped>
.salary-summary-page {
  .filter-card {
    background: #fff;
    border: 1px solid #f0f0f0;
    border-radius: 8px;
    padding: 12px;
    margin-bottom: 8px;
  }

  .toolbar-row {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 8px;
  }

  .positions-text {
    display: inline-block;
    max-width: 100%;
  }

  .table-pagination {
    display: flex;
    justify-content: flex-end;
    margin-top: 12px;
  }

  :deep(.summary-label-cell) {
    font-weight: 600;
  }
}
</style>
