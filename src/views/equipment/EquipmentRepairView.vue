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
                  placeholder="维修单号/来源单号/设备/故障"
                />
              </a-form-item>
            </template>
            <template #source>
              <a-form-item label="来源类型">
                <a-select
                  v-model:value="filters.source"
                  allow-clear
                  size="small"
                  placeholder="全部"
                  :options="REPAIR_SOURCE_OPTIONS"
                  style="width: 100%"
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
                  :options="statusOpts"
                  style="width: 100%"
                />
              </a-form-item>
            </template>
            <template #handler>
              <a-form-item label="维修人">
                <a-input
                  v-model:value="filters.handler"
                  allow-clear
                  size="small"
                  placeholder="模糊"
                />
              </a-form-item>
            </template>
            <template #finishedAtRange>
              <a-form-item label="维修时间">
                <a-range-picker
                  v-model:value="filters.finishedAtRange"
                  value-format="YYYY-MM-DD"
                  size="small"
                  style="width: 100%"
                  allow-clear
                />
              </a-form-item>
            </template>
            <template #reporter>
              <a-form-item label="报修人">
                <a-input
                  v-model:value="filters.reporter"
                  allow-clear
                  size="small"
                  placeholder="模糊"
                />
              </a-form-item>
            </template>
            <template #reportedAtRange>
              <a-form-item label="报修时间">
                <a-range-picker
                  v-model:value="filters.reportedAtRange"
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
      <a-button type="primary" size="small" @click="openCreate">
        <PlusOutlined />
        报修
      </a-button>
      <TableColumnSettingButton @click="columnDrawerOpen = true" />
    </div>

    <div class="table-card">
      <a-table
        :columns="displayColumns"
        :data-source="list"
        row-key="id"
        size="small"
        bordered
        :scroll="{ x: tableScrollX }"
        :pagination="{ pageSize: 10, size: 'small', showTotal: (t) => `共 ${t} 条` }"
      >
        <template #bodyCell="{ column, record, index }">
          <template v-if="column.key === 'index'">{{ index + 1 }}</template>
          <template v-else-if="column.key === 'status'">
            <a-tag :color="statusColor(record.status)">{{ record.status }}</a-tag>
          </template>
          <template v-else-if="column.key === 'orderNo'">
            <a-button type="link" size="small" class="link-code" @click="openDetail(record)">
              {{ record.orderNo || '—' }}
            </a-button>
          </template>
          <template v-else-if="column.key === 'deviceModel'">
            {{ record.deviceModel || '—' }}
          </template>
          <template v-else-if="column.key === 'source'">
            <a-tag>{{ record.source || '—' }}</a-tag>
          </template>
          <template v-else-if="column.key === 'sourceOrderNo'">
            {{ record.sourceOrderNo || '—' }}
          </template>
          <template v-else-if="column.key === 'faultDesc'">
            <span :title="record.faultDesc">{{ record.faultDesc || '—' }}</span>
          </template>
          <template v-else-if="column.key === 'handler'">
            {{ record.handler || '—' }}
          </template>
          <template v-else-if="column.key === 'finishedAt'">
            {{ record.finishedAt || '—' }}
          </template>
          <template v-else-if="column.key === 'reporter'">
            {{ record.reporter || '—' }}
          </template>
          <template v-else-if="column.key === 'reportedAt'">
            {{ record.reportedAt || '—' }}
          </template>
          <template v-else-if="column.key === 'action'">
            <a-space :size="0">
              <a-button
                v-if="record.status === REPAIR_STATUS.PENDING"
                type="link"
                size="small"
                @click="openHandle(record, 'dispatch')"
              >
                派工
              </a-button>
              <a-button
                v-if="record.status === REPAIR_STATUS.DOING"
                type="link"
                size="small"
                @click="openHandle(record, 'finish')"
              >
                完工
              </a-button>
              <a-button
                v-if="record.status === REPAIR_STATUS.ACCEPT"
                type="link"
                size="small"
                @click="openHandle(record, 'accept')"
              >
                验收
              </a-button>
              <span v-if="record.status === REPAIR_STATUS.CLOSED" class="muted">已完成</span>
            </a-space>
          </template>
          <template v-else>{{ record[column.dataIndex] || '—' }}</template>
        </template>
      </a-table>
    </div>

    <RepairHandleModal
      v-model:open="handleOpen"
      :order="current"
      :mode="handleMode"
      @saved="tick++"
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
import { PlusOutlined } from '@ant-design/icons-vue'
import ListFilterBar from '@/components/ListFilterBar.vue'
import ListFilterFields from '@/components/ListFilterFields.vue'
import ListFilterSettingModal from '@/components/ListFilterSettingModal.vue'
import TableColumnSettingButton from '@/components/TableColumnSettingButton.vue'
import TableColumnSettingDrawer from '@/components/TableColumnSettingDrawer.vue'
import { useListFilterSettings } from '@/composables/useListFilterSettings'
import { useTableColumnSettings } from '@/composables/useTableColumnSettings'
import { useTabs } from '@/composables/useTabs'
import { REPAIR_SOURCE_OPTIONS, REPAIR_STATUS } from '@/mock/equipmentSeed'
import { openCreateTab } from '@/utils/openCreateTab'
import { equipmentState, listRepairOrders } from '@/store/equipmentStore'
import RepairHandleModal from './components/RepairHandleModal.vue'

const route = useRoute()
const router = useRouter()
const { openTab } = useTabs()

const filters = reactive({
  keyword: '',
  source: undefined,
  status: undefined,
  handler: '',
  finishedAtRange: undefined,
  reporter: '',
  reportedAtRange: undefined,
  openOnly: false,
})

/** 维修工单列表搜索条件元数据 */
const filterFieldDefs = [
  { key: 'keyword', label: '关键字', defaultVisible: true, clearTo: '' },
  { key: 'source', label: '来源类型', defaultVisible: true, clearTo: undefined },
  { key: 'status', label: '状态', defaultVisible: true, clearTo: undefined },
  { key: 'handler', label: '维修人', defaultVisible: true, clearTo: '' },
  { key: 'finishedAtRange', label: '维修时间', defaultVisible: true, clearTo: undefined },
  { key: 'reporter', label: '报修人', defaultVisible: true, clearTo: '' },
  { key: 'reportedAtRange', label: '报修时间', defaultVisible: true, clearTo: undefined },
]

const {
  filterSettings,
  filterSettingOpen,
  defaultFilterSettings,
  visibleFilterKeys,
  visibleFilterCount,
  applyFilterSettings,
  openFilterSetting,
} = useListFilterSettings('equipment-repair-filter-v3', filterFieldDefs, { filters })

const applied = ref({ ...filters })
const tick = ref(0)
const handleOpen = ref(false)
const handleMode = ref('dispatch')
const current = ref(null)

const statusOpts = Object.values(REPAIR_STATUS).map((v) => ({ label: v, value: v }))

const baseColumns = [
  { title: '序号', key: 'index', width: 56, align: 'center', fixed: 'left' },
  { title: '状态', key: 'status', width: 90, fixed: 'left' },
  { title: '维修单号', key: 'orderNo', dataIndex: 'orderNo', width: 140, fixed: 'left' },
  { title: '设备名称', dataIndex: 'deviceName', width: 160, ellipsis: true },
  { title: '设备编码', dataIndex: 'deviceCode', width: 160, ellipsis: true },
  { title: '规格型号', key: 'deviceModel', width: 120 },
  { title: '来源类型', key: 'source', width: 100 },
  { title: '来源单号', key: 'sourceOrderNo', dataIndex: 'sourceOrderNo', width: 150 },
  { title: '故障描述', key: 'faultDesc', width: 220, ellipsis: true },
  { title: '维修人', key: 'handler', dataIndex: 'handler', width: 90 },
  { title: '维修时间', key: 'finishedAt', width: 160 },
  { title: '报修人', key: 'reporter', dataIndex: 'reporter', width: 90 },
  { title: '报修时间', key: 'reportedAt', dataIndex: 'reportedAt', width: 160 },
  { title: '操作', key: 'action', width: 120, fixed: 'right' },
]

const { columnSettings, columnDrawerOpen, displayColumns, tableScrollX, defaultColumnSettings } =
  useTableColumnSettings('equipment-repair-list-cols-v1', baseColumns, { minScrollX: 1680 })

const list = computed(() => {
  void tick.value
  void equipmentState.repairOrders.length
  return listRepairOrders(applied.value)
})

function openCreate() {
  openCreateTab(router, openTab, { path: '/equipment/repair-orders/new', title: '新增报修单' })
}

function statusColor(status) {
  if (status === REPAIR_STATUS.CLOSED) return 'success'
  if (status === REPAIR_STATUS.PENDING) return 'warning'
  if (status === REPAIR_STATUS.DOING) return 'processing'
  if (status === REPAIR_STATUS.ACCEPT) return 'blue'
  return 'default'
}

function handleSearch() {
  applied.value = { ...filters }
}

function handleReset() {
  filters.keyword = ''
  filters.source = undefined
  filters.status = undefined
  filters.handler = ''
  filters.finishedAtRange = undefined
  filters.reporter = ''
  filters.reportedAtRange = undefined
  filters.openOnly = false
  handleSearch()
}

function applyFiltersFromRouteQuery() {
  const open = String(route.query.open || '') === '1'
  const status = String(route.query.status || '').trim()
  let changed = false
  if (open !== Boolean(filters.openOnly)) {
    filters.openOnly = open
    if (open) filters.status = undefined
    changed = true
  }
  if (!open && status && filters.status !== status) {
    filters.status = status
    changed = true
  }
  if (changed) handleSearch()
}

watch(
  () => [route.query.open, route.query.status],
  () => applyFiltersFromRouteQuery(),
  { immediate: true },
)

function openHandle(record, mode) {
  current.value = record
  handleMode.value = mode
  handleOpen.value = true
}

function openDetail(record) {
  if (!record?.id) return
  const path = `/equipment/repair-orders/${record.id}`
  openTab(path, `维修详情 ${record.orderNo || ''}`.trim())
  router.push(path)
}
</script>

<style lang="less" scoped>
@import './equipment-page.less';
.muted {
  color: rgba(0, 0, 0, 0.25);
  font-size: 13px;
}
.link-code {
  padding: 0;
  height: auto;
}
</style>
