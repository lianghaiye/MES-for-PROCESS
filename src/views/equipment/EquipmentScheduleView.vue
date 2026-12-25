<template>
  <div class="eq-page">
    <div class="toolbar-row">
      <a-space :size="8">
        <a-button type="primary" size="small" @click="openCreate">
          <PlusOutlined />
          添加定时任务
        </a-button>
        <a-button size="small" @click="policyOpen = true">日历规则设置</a-button>
      </a-space>
      <TableColumnSettingButton @click="columnDrawerOpen = true" />
    </div>

    <div class="table-card">
      <div class="section-head">生产日历</div>
      <div class="cal-nav">
        <a-button size="small" @click="shiftMonth(-1)">上月</a-button>
        <b>{{ monthLabel }}</b>
        <a-button size="small" @click="shiftMonth(1)">下月</a-button>
      </div>
      <div class="cal-weekhd">
        <span v-for="w in weekNames" :key="w">{{ w }}</span>
      </div>
      <div class="cal-grid">
        <button
          v-for="cell in monthCells"
          :key="cell.key"
          type="button"
          class="cal-cell"
          :class="[cell.typeClass, { muted: !cell.inMonth, today: cell.isToday }]"
          :disabled="!cell.inMonth"
          :title="cell.tip"
          @click="onCycleDay(cell.date)"
        >
          <span class="d">{{ cell.day }}</span>
          <span class="t">{{ cell.typeLabel }}</span>
          <div v-if="cell.items.length" class="cal-tags">
            <span
              v-for="row in cell.items"
              :key="`${row.kind}-${row.status}`"
              class="tag"
              :class="[kindStyleClass(row.kind), statusColorClass(row.status)]"
              :title="itemTip(row)"
            >
              {{ row.label }}
            </span>
          </div>
        </button>
      </div>
    </div>

    <div class="table-card">
      <div class="section-head">规则列表</div>
      <a-form :model="filters" layout="inline" class="filter-form horizontal-form schedule-filter">
        <ListFilterBar
          storage-key="equipment-schedule-filter-v1"
          :field-defs="filterFieldDefs"
          :filters="filters"
          @search="handleSearch"
          @reset="handleReset"
        >
          <template #keyword>
            <a-form-item label="规则名称/编码" class="keyword-item">
              <a-input
                v-model:value="filters.keyword"
                allow-clear
                size="small"
                placeholder="名称/编码"
                @press-enter="handleSearch"
              />
            </a-form-item>
          </template>
          <template #kind>
            <a-form-item label="类型">
              <a-select
                v-model:value="filters.kind"
                allow-clear
                size="small"
                placeholder="全部"
                :options="SCHEDULE_KIND_OPTIONS"
              />
            </a-form-item>
          </template>
          <template #enabled>
            <a-form-item label="状态">
              <a-select
                v-model:value="filters.enabled"
                allow-clear
                size="small"
                placeholder="全部"
                :options="enabledOpts"
              />
            </a-form-item>
          </template>
        </ListFilterBar>
      </a-form>
      <a-table
        :columns="displayColumns"
        :data-source="list"
        row-key="id"
        size="small"
        bordered
        :pagination="false"
        :scroll="{ x: tableScrollX }"
      >
        <template #bodyCell="{ column, record, index }">
          <template v-if="column.key === 'index'">{{ index + 1 }}</template>
          <template v-else-if="column.key === 'kind'">
            <a-tag>{{ record.kind }}</a-tag>
          </template>
          <template v-else-if="column.key === 'freq'">
            {{ formatScheduleFreq(record) }}
          </template>
          <template v-else-if="column.key === 'assignee'">
            <span :title="formatScheduleAssignee(record)">{{
              formatScheduleAssignee(record)
            }}</span>
          </template>
          <template v-else-if="column.key === 'generateRules'">
            {{ formatScheduleGenerateRules(record) }}
          </template>
          <template v-else-if="column.key === 'period'">
            {{ periodText(record) }}
          </template>
          <template v-else-if="column.key === 'routeName'">
            {{ record.kind === SCHEDULE_KIND.PATROL ? record.routeName || '—' : '—' }}
          </template>
          <template v-else-if="column.key === 'devices'">
            <span :title="deviceBindText(record)">{{ deviceBindText(record) }}</span>
          </template>
          <template v-else-if="column.key === 'enabled'">
            <a-switch
              size="small"
              :checked="record.enabled"
              @change="(v) => toggleEnabled(record, v)"
            />
          </template>
          <template v-else-if="column.key === 'action'">
            <a-space :size="0">
              <a-button type="link" size="small" @click="runNow(record)">立即执行</a-button>
              <a-button type="link" size="small" @click="openEdit(record)">编辑</a-button>
              <a-button type="link" size="small" danger @click="handleDelete(record)"
                >删除</a-button
              >
            </a-space>
          </template>
          <template v-else>
            {{ cell(record, column) }}
          </template>
        </template>
      </a-table>
    </div>

    <div class="table-card">
      <div class="section-head">最近执行日志</div>
      <a-table
        :columns="logColumns"
        :data-source="logs"
        row-key="id"
        size="small"
        bordered
        :pagination="{ pageSize: 8, size: 'small' }"
      >
        <template #bodyCell="{ column, record }">
          <template v-if="column.dataIndex">
            {{ record[column.dataIndex] || '—' }}
          </template>
        </template>
      </a-table>
    </div>

    <CalendarPolicyModal v-model:open="policyOpen" :month="monthCursor" @saved="tick++" />
    <TableColumnSettingDrawer
      v-model:open="columnDrawerOpen"
      v-model:settings="columnSettings"
      :default-settings="defaultColumnSettings"
    />
  </div>
</template>

<script setup>
import { computed, reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import dayjs from 'dayjs'
import { Modal, message } from 'ant-design-vue'
import { PlusOutlined } from '@ant-design/icons-vue'
import { useTabs } from '@/composables/useTabs'
import { openCreateTab } from '@/utils/openCreateTab'
import ListFilterBar from '@/components/ListFilterBar.vue'
import TableColumnSettingButton from '@/components/TableColumnSettingButton.vue'
import TableColumnSettingDrawer from '@/components/TableColumnSettingDrawer.vue'
import { useTableColumnSettings } from '@/composables/useTableColumnSettings'
import {
  CALENDAR_DAY_TYPE,
  CALENDAR_TASK_STATUS,
  SCHEDULE_KIND,
  SCHEDULE_KIND_OPTIONS,
  formatScheduleAssignee,
  formatScheduleFreq,
  formatScheduleGenerateRules,
  isScheduleDueOnDate,
} from '@/mock/equipmentSeed'
import {
  cycleCalendarDay,
  deleteSchedule,
  equipmentState,
  filterSchedules,
  getCalendarDayType,
  getMonthCalendarTaskOverlay,
  isPostponedCatchUpDue,
  listScheduleLogs,
  runScheduleNow,
  updateSchedule,
} from '@/store/equipmentStore'
import CalendarPolicyModal from './components/CalendarPolicyModal.vue'

const router = useRouter()
const { openTab } = useTabs()
const tick = ref(0)
const policyOpen = ref(false)
const monthCursor = ref(dayjs().startOf('month'))
const weekNames = ['一', '二', '三', '四', '五', '六', '日']

const filters = reactive({
  keyword: '',
  kind: undefined,
  enabled: undefined,
})
const filterFieldDefs = [
  { key: 'keyword', label: '规则名称/编码', clearTo: '' },
  { key: 'kind', label: '类型', clearTo: undefined },
  { key: 'enabled', label: '状态', clearTo: undefined },
]
const applied = ref({ ...filters })
const enabledOpts = [
  { label: '启用', value: 'true' },
  { label: '停用', value: 'false' },
]

const monthLabel = computed(() => monthCursor.value.format('YYYY年MM月'))

const monthOverlay = computed(() => {
  void tick.value
  void equipmentState.schedules.length
  void equipmentState.inspectionTasks.length
  void equipmentState.maintainOrders.length
  void equipmentState.repairOrders.length
  void Object.keys(equipmentState.calendarDays).length
  void equipmentState.calendarPolicy
  return getMonthCalendarTaskOverlay(monthCursor.value)
})

const monthCells = computed(() => {
  void tick.value
  void Object.keys(equipmentState.calendarDays).length
  void equipmentState.calendarPolicy
  const overlay = monthOverlay.value
  const start = monthCursor.value.startOf('month')
  const end = monthCursor.value.endOf('month')
  // dayjs: 0=周日；网格从周一开始
  const pad = (start.day() + 6) % 7
  const cells = []
  for (let i = 0; i < pad; i += 1) {
    cells.push({
      key: `pad-${i}`,
      inMonth: false,
      day: '',
      date: '',
      typeLabel: '',
      typeClass: '',
      isToday: false,
      items: [],
      tip: '',
    })
  }
  let cur = start
  while (cur.isBefore(end) || cur.isSame(end, 'day')) {
    const date = cur.format('YYYY-MM-DD')
    const type = getCalendarDayType(date)
    const items = overlay[date]?.items || []
    const tipParts = items.map((row) => {
      if (row.orderCount) {
        return `${row.label}（工单${row.orderCount}，明细 ${row.doneCount}/${row.lineCount}）`
      }
      return row.label
    })
    cells.push({
      key: date,
      inMonth: true,
      day: cur.date(),
      date,
      typeLabel: type,
      typeClass:
        type === CALENDAR_DAY_TYPE.REST
          ? 'rest'
          : type === CALENDAR_DAY_TYPE.STOP
            ? 'stop'
            : 'work',
      isToday: date === dayjs().format('YYYY-MM-DD'),
      items,
      tip: tipParts.join('\n'),
    })
    cur = cur.add(1, 'day')
  }
  return cells
})

/** 点检虚线 / 巡检实心 / 保养实线 */
function kindStyleClass(kind) {
  if (kind === SCHEDULE_KIND.PATROL) return 'style-fill'
  if (kind === SCHEDULE_KIND.MAINTAIN) return 'style-solid'
  return 'style-dash'
}

function statusColorClass(status) {
  const map = {
    [CALENDAR_TASK_STATUS.WAIT_GENERATE]: 'st-wait-generate',
    [CALENDAR_TASK_STATUS.WAIT_START]: 'st-wait-start',
    [CALENDAR_TASK_STATUS.DOING]: 'st-doing',
    [CALENDAR_TASK_STATUS.DONE]: 'st-done',
    [CALENDAR_TASK_STATUS.VOIDED]: 'st-voided',
    [CALENDAR_TASK_STATUS.REPAIR_WAIT]: 'st-repair-wait',
    [CALENDAR_TASK_STATUS.REPAIR_DOING]: 'st-repair-doing',
    [CALENDAR_TASK_STATUS.REPAIR_DONE]: 'st-repair-done',
  }
  return map[status] || 'st-wait-generate'
}

function itemTip(row) {
  if (row.orderCount) {
    return `${row.label}：工单 ${row.orderCount}，明细进度 ${row.doneCount}/${row.lineCount}`
  }
  return `${row.label}（启用规则预览，尚未生成工单）`
}

function shiftMonth(delta) {
  monthCursor.value = monthCursor.value.add(delta, 'month')
}

function onCycleDay(date) {
  if (!date) return
  cycleCalendarDay(date)
  tick.value += 1
}

const baseColumns = [
  { title: '序号', key: 'index', width: 56, align: 'center' },
  { title: '规则名称', dataIndex: 'name', width: 150 },
  { title: '类型', key: 'kind', width: 72 },
  { title: '执行计划', key: 'freq', width: 140 },
  { title: '派工', key: 'assignee', width: 130, ellipsis: true },
  { title: '生成规则', key: 'generateRules', width: 220, ellipsis: true },
  { title: '生效期', key: 'period', width: 130, ellipsis: true },
  { title: '巡检路线', key: 'routeName', width: 140, ellipsis: true },
  { title: '适用设备', key: 'devices', width: 130, ellipsis: true },
  { title: '启用', key: 'enabled', width: 72 },
  { title: '上次执行', dataIndex: 'lastRunAt', width: 140 },
  { title: '结果', dataIndex: 'lastResult', width: 120, ellipsis: true },
  { title: '创建人', dataIndex: 'creator', width: 100 },
  { title: '创建时间', dataIndex: 'createdAt', width: 160 },
  { title: '更新人', dataIndex: 'updater', width: 100 },
  { title: '更新时间', dataIndex: 'updatedAt', width: 160 },
  { title: '操作', key: 'action', width: 200, fixed: 'right' },
]

const { columnSettings, columnDrawerOpen, displayColumns, tableScrollX, defaultColumnSettings } =
  useTableColumnSettings('equipment-schedule-list-cols-v4', baseColumns, { minScrollX: 2060 })

/** 空=全部设备各自匹配方案；否则拼设备编码/名称；巡检绑路线时显示路线站点摘要 */
function deviceBindText(record) {
  if (record.kind === SCHEDULE_KIND.PATROL && record.routeId) {
    return record.routeName ? `路线：${record.routeName}` : '已绑路线'
  }
  const ids = Array.isArray(record.deviceIds) ? record.deviceIds.filter(Boolean) : []
  if (!ids.length) return '全部设备匹配方案'
  const map = new Map((equipmentState.devices || []).map((d) => [d.id, d]))
  const names = ids.map((id) => {
    const d = map.get(id)
    return d ? `${d.code || ''} ${d.name || ''}`.trim() : id
  })
  return names.join('、') || '全部设备匹配方案'
}

function periodText(record) {
  const s = record.startDate || ''
  const e = record.endDate || ''
  if (!s && !e) return '长期'
  if (s && e) return `${s} ~ ${e}`
  if (s) return `${s} 起`
  return `至 ${e}`
}

const logColumns = [
  { title: '时间', dataIndex: 'time', width: 160 },
  { title: '类型', dataIndex: 'kind', width: 80 },
  { title: '规则名称', dataIndex: 'scheduleName', width: 180, ellipsis: true },
  { title: '生成数', dataIndex: 'count', width: 80 },
  { title: '触发', dataIndex: 'by', width: 100 },
  { title: '状态', dataIndex: 'status', width: 80 },
]

const list = computed(() => {
  void tick.value
  void equipmentState.schedules.length
  return filterSchedules(applied.value)
})

const logs = computed(() => {
  void tick.value
  void equipmentState.scheduleLogs.length
  void equipmentState.schedules.length
  return listScheduleLogs()
})

function handleSearch() {
  applied.value = { ...filters }
}

function handleReset() {
  filters.keyword = ''
  filters.kind = undefined
  filters.enabled = undefined
  handleSearch()
}

function cell(record, column) {
  const v = record[column.dataIndex]
  return v != null && String(v).trim() !== '' ? v : '—'
}

function openCreate() {
  openCreateTab(router, openTab, { path: '/equipment/schedules/new', title: '新增定时任务' })
}
function openEdit(record) {
  if (!record?.id) return
  openCreateTab(router, openTab, {
    path: `/equipment/schedules/${record.id}/edit`,
    title: `编辑定时任务 ${record.name || record.code || ''}`.trim(),
  })
}

function toggleEnabled(record, v) {
  updateSchedule(record.id, { enabled: v })
  tick.value += 1
}

function runNow(record) {
  const due = isScheduleDueOnDate(record, dayjs()) || isPostponedCatchUpDue(record, dayjs())
  const doRun = () => {
    const res = runScheduleNow(record.id)
    if (!res.ok) {
      message.warning(res.message)
      return
    }
    message.success(res.message || '执行完成')
    tick.value += 1
  }
  if (due) {
    doRun()
    return
  }
  Modal.confirm({
    title: '今日不在执行计划内',
    content: `当前规则为「${formatScheduleFreq(record)}」，仍要立即生成任务吗？`,
    okText: '仍要执行',
    onOk: doRun,
  })
}

function handleDelete(record) {
  Modal.confirm({
    title: '确认删除该规则？',
    content: record.name,
    okText: '删除',
    okType: 'danger',
    onOk() {
      const res = deleteSchedule(record.id)
      if (!res.ok) {
        message.warning(res.message)
        return
      }
      message.success('已删除')
      tick.value += 1
    },
  })
}
</script>

<style lang="less" scoped>
@import './equipment-page.less';
.section-head {
  font-size: 14px;
  font-weight: 600;
  margin-bottom: 8px;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}
.schedule-filter {
  margin-bottom: 8px;
}
.cal-nav {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 10px;
}
.cal-weekhd {
  display: grid;
  grid-template-columns: repeat(7, 1fr);
  gap: 6px;
  margin-bottom: 6px;
  span {
    text-align: center;
    font-size: 12px;
    color: #8b95a7;
  }
}
.cal-grid {
  display: grid;
  grid-template-columns: repeat(7, 1fr);
  gap: 6px;
}
.cal-cell {
  border: 1px solid #f0f0f0;
  border-radius: 6px;
  background: #fff;
  min-height: 96px;
  padding: 4px 6px;
  cursor: pointer;
  text-align: left;
  font-family: inherit;
  &.muted {
    visibility: hidden;
    pointer-events: none;
  }
  &.today {
    border-color: #1677ff;
  }
  &.work {
    background: #e6f4ff;
  }
  &.rest {
    background: #f5f5f5;
  }
  &.stop {
    background: #fff7e6;
  }
  .d {
    display: block;
    font-weight: 600;
    font-size: 13px;
  }
  .t {
    font-size: 11px;
    color: #4e5969;
  }
  .cal-tags {
    display: flex;
    flex-direction: column;
    align-items: stretch;
    gap: 3px;
    margin-top: 4px;
  }
  .tag {
    font-size: 11px;
    line-height: 18px;
    padding: 0 5px;
    border-radius: 3px;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    max-width: 100%;
  }
}
/* 标签样式：形态区分类型，颜色区分状态 */
.tag.style-dash {
  background: #fff;
  border-width: 1px;
  border-style: dashed;
}
.tag.style-solid {
  background: #fff;
  border-width: 1px;
  border-style: solid;
}
.tag.style-fill {
  border-width: 1px;
  border-style: solid;
  color: #fff;
}
.tag.style-dash.st-wait-generate,
.tag.style-solid.st-wait-generate {
  border-color: #8c8c8c;
  color: #8c8c8c;
}
.tag.style-fill.st-wait-generate {
  background: #8c8c8c;
  border-color: #8c8c8c;
  color: #fff;
}
.tag.style-dash.st-wait-start,
.tag.style-solid.st-wait-start {
  border-color: #1677ff;
  color: #1677ff;
}
.tag.style-fill.st-wait-start {
  background: #1677ff;
  border-color: #1677ff;
  color: #fff;
}
.tag.style-dash.st-doing,
.tag.style-solid.st-doing {
  border-color: #fa8c16;
  color: #fa8c16;
}
.tag.style-fill.st-doing {
  background: #fa8c16;
  border-color: #fa8c16;
  color: #fff;
}
.tag.style-dash.st-done,
.tag.style-solid.st-done {
  border-color: #52c41a;
  color: #52c41a;
}
.tag.style-fill.st-done {
  background: #52c41a;
  border-color: #52c41a;
  color: #fff;
}
.tag.style-dash.st-voided,
.tag.style-solid.st-voided {
  border-color: #c9cdd4;
  color: #86909c;
}
.tag.style-fill.st-voided {
  background: #c9cdd4;
  border-color: #c9cdd4;
  color: #fff;
}
.tag.style-dash.st-repair-wait,
.tag.style-solid.st-repair-wait {
  border-color: #eb2f96;
  color: #eb2f96;
}
.tag.style-fill.st-repair-wait {
  background: #eb2f96;
  border-color: #eb2f96;
  color: #fff;
}
.tag.style-dash.st-repair-doing,
.tag.style-solid.st-repair-doing {
  border-color: #722ed1;
  color: #722ed1;
}
.tag.style-fill.st-repair-doing {
  background: #722ed1;
  border-color: #722ed1;
  color: #fff;
}
.tag.style-dash.st-repair-done,
.tag.style-solid.st-repair-done {
  border-color: #13c2c2;
  color: #13c2c2;
}
.tag.style-fill.st-repair-done {
  background: #13c2c2;
  border-color: #13c2c2;
  color: #fff;
}
</style>
