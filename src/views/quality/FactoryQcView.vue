<template>
  <div class="factory-qc-page">
    <div class="filter-card">
      <a-form :model="filters" layout="inline" class="filter-form horizontal-form">
        <ListFilterBar
          storage-key="factory-qc-filter-v1"
          :field-defs="filterFieldDefs"
          :filters="filters"
          search-text="搜索"
          reset-text="清空"
          @search="handleSearch"
          @reset="handleReset"
        >
          <template #qcStatus>
            <a-form-item label="质检状态">
              <a-select
                v-model:value="filters.qcStatus"
                allow-clear
                placeholder="请选择"
                size="small"
                :options="statusOpts"
              />
            </a-form-item>
          </template>
          <template #qcResult>
            <a-form-item label="质检结果">
              <a-select
                v-model:value="filters.qcResult"
                allow-clear
                placeholder="请选择"
                size="small"
                :options="resultOpts"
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
          <template #customerName>
            <a-form-item label="客户名称">
              <a-input
                v-model:value="filters.customerName"
                allow-clear
                placeholder="请输入"
                size="small"
              />
            </a-form-item>
          </template>
        </ListFilterBar>
      </a-form>
    </div>

    <div class="toolbar-row">
      <a-space wrap :size="8">
        <a-button type="primary" size="small" @click="openCreate">
          <PlusOutlined />
          新增
        </a-button>
        <a-button size="small" :disabled="!selectedDocIds.length" @click="openPrintSelected">
          打印质检单
        </a-button>
        <a-button size="small" :disabled="!selectedDocIds.length" @click="handleTerminate">
          <StopOutlined />
          终止
        </a-button>
      </a-space>
      <a-space :size="8" class="toolbar-icons">
        <a-radio-group v-model:value="listViewMode" size="small" button-style="solid">
          <a-radio-button value="order">单据视图</a-radio-button>
          <a-radio-button value="line">明细视图</a-radio-button>
        </a-radio-group>
        <a-popover v-model:open="defaultViewPopoverOpen" trigger="click" placement="bottomRight">
          <template #title>默认视图设置</template>
          <template #content>
            <div class="default-view-setting">
              <div class="default-view-hint">下次进入本页时默认展示：</div>
              <a-radio-group
                :value="defaultListViewMode"
                size="small"
                @change="onDefaultListViewChange"
              >
                <a-radio value="order">单据视图</a-radio>
                <a-radio value="line">明细视图</a-radio>
              </a-radio-group>
            </div>
          </template>
          <a-tooltip :title="defaultViewPopoverOpen ? '' : '设置默认视图'">
            <a-button
              type="text"
              size="small"
              class="default-view-pin-btn"
              :class="{ 'is-pinned': defaultListViewMode === listViewMode }"
            >
              <PushpinOutlined />
            </a-button>
          </a-tooltip>
        </a-popover>
        <a-tooltip title="刷新">
          <a-button type="text" size="small" @click="handleSearch">
            <ReloadOutlined />
          </a-button>
        </a-tooltip>
        <TableColumnSettingButton @click="activeColumnDrawerOpen = true" />
      </a-space>
    </div>

    <a-alert type="info" show-icon class="summary-bar" :banner="false">
      <template #message>
        <span v-if="listViewMode === 'order'">
          当前表格已选择 <strong>{{ selectedRowKeys.length }}</strong> 项
          <a-button type="link" size="small" @click="selectedRowKeys = []">清空</a-button>
          共计 {{ filteredList.length }} 条质检单。
        </span>
        <span v-else>
          当前表格已选择 <strong>{{ selectedRowKeys.length }}</strong> 项（对应
          {{ selectedDocIds.length }} 张质检单）
          <a-button type="link" size="small" @click="selectedRowKeys = []">清空</a-button>
          共计 {{ filteredLineRows.length }} 条明细。
        </span>
      </template>
    </a-alert>

    <!-- 单据视图 -->
    <div v-if="listViewMode === 'order'" class="table-card">
      <a-table
        class="factory-qc-table factory-qc-table--nowrap"
        :columns="displayColumns"
        :data-source="pagedList"
        row-key="id"
        size="small"
        bordered
        :scroll="{ x: tableScrollX }"
        :pagination="false"
        :row-selection="rowSelection"
      >
        <template #bodyCell="{ column, record, index }">
          <template v-if="column.key === 'index'">{{ rowIndex(index) }}</template>
          <template v-else-if="column.key === 'qcStatus'">
            <a-tag :color="statusColor(record.qcStatus)">{{ record.qcStatus }}</a-tag>
          </template>
          <template v-else-if="column.key === 'qcResult'">
            <a-tag v-if="record.qcResult" :color="resultColor(record.qcResult)">{{
              record.qcResult
            }}</a-tag>
            <span v-else>-</span>
          </template>
          <template v-else-if="column.key === 'qcNo'">
            <a v-if="record.qcNo" class="link-qc-no" @click.prevent="openDetail(record)">{{
              record.qcNo
            }}</a>
            <span v-else>-</span>
          </template>
          <template v-else-if="column.key === 'sourceOrderNo'">
            {{ record.outboundDocNo || record.sourceOrderNo || '—' }}
          </template>
          <template v-else-if="column.key === 'shipQty'">
            {{ formatShipQty(record) }}
          </template>
          <template v-else-if="column.key === 'batchNo'">
            {{ formatBatchNos(record) }}
          </template>
          <template v-else-if="column.key === 'content'">
            {{ formatContents(record) }}
          </template>
          <template v-else-if="column.key === 'inspectedAt'">
            {{ formatDateTimeMinute(record.inspectedAt) || '—' }}
          </template>
          <template v-else-if="column.key === 'createdAt'">
            {{ formatDateTimeMinute(record.createdAt) || '—' }}
          </template>
          <template v-else-if="column.key === 'action'">
            <a-space :size="0">
              <a-button
                v-if="canInspect(record)"
                type="link"
                size="small"
                @click="openInspect(record)"
              >
                质检
              </a-button>
              <a-button type="link" size="small" @click="openPrint(record)">打印</a-button>
            </a-space>
          </template>
        </template>
      </a-table>

      <div class="table-pagination">
        <a-pagination
          v-model:current="pagination.current"
          v-model:page-size="pagination.pageSize"
          :total="filteredList.length"
          size="small"
          show-size-changer
          :page-size-options="['10', '20', '50']"
          :show-total="(t) => `共 ${t} 条`"
          show-quick-jumper
        />
      </div>
    </div>

    <!-- 明细视图 -->
    <div v-else class="table-card">
      <a-table
        class="factory-qc-table factory-qc-table--nowrap"
        :columns="lineDisplayColumns"
        :data-source="pagedLineRows"
        row-key="id"
        size="small"
        bordered
        :scroll="{ x: lineTableScrollX }"
        :pagination="false"
        :row-selection="rowSelection"
      >
        <template #bodyCell="{ column, record, index }">
          <template v-if="column.key === 'index'">{{ rowIndex(index) }}</template>
          <template v-else-if="column.key === 'qcStatus'">
            <a-tag :color="statusColor(record.qcStatus)">{{ record.qcStatus }}</a-tag>
          </template>
          <template v-else-if="column.key === 'qcResult'">
            <a-tag v-if="record.qcResult" :color="resultColor(record.qcResult)">{{
              record.qcResult
            }}</a-tag>
            <span v-else>—</span>
          </template>
          <template v-else-if="column.key === 'lineQcResult'">
            <a-tag v-if="record.lineQcResult" :color="lineResultColor(record.lineQcResult)">{{
              record.lineQcResult
            }}</a-tag>
            <span v-else>—</span>
          </template>
          <template v-else-if="column.key === 'qcNo'">
            <a
              v-if="record.qcNo"
              class="link-qc-no"
              @click.prevent="openDetail(resolveFactoryRecord(record))"
              >{{ record.qcNo }}</a
            >
            <span v-else>—</span>
          </template>
          <template v-else-if="column.key === 'sourceOrderNo'">
            {{ record.sourceOrderNo || '—' }}
          </template>
          <template v-else-if="column.key === 'shipQty'">
            {{ record.shipQty != null ? record.shipQty : '—' }}
          </template>
          <template v-else-if="column.key === 'inspectQty'">
            {{ record.inspectQty != null ? record.inspectQty : '—' }}
          </template>
          <template v-else-if="column.key === 'batchNo'">
            {{ record.batchNo || '—' }}
          </template>
          <template v-else-if="column.key === 'content'">
            {{ record.contentText || '—' }}
          </template>
          <template v-else-if="column.key === 'inspectedAt'">
            {{ formatDateTimeMinute(record.inspectedAt) || '—' }}
          </template>
          <template v-else-if="column.key === 'createdAt'">
            {{ formatDateTimeMinute(record.createdAt) || '—' }}
          </template>
          <template v-else-if="column.key === 'action'">
            <a-space :size="0">
              <a-button
                v-if="canInspect(resolveFactoryRecord(record))"
                type="link"
                size="small"
                @click="openInspect(resolveFactoryRecord(record))"
              >
                质检
              </a-button>
              <a-button type="link" size="small" @click="openPrint(resolveFactoryRecord(record))">
                打印
              </a-button>
            </a-space>
          </template>
          <template v-else>
            {{ record[column.dataIndex] ?? '—' }}
          </template>
        </template>
      </a-table>

      <div class="table-pagination">
        <a-pagination
          v-model:current="pagination.current"
          v-model:page-size="pagination.pageSize"
          :total="filteredLineRows.length"
          size="small"
          show-size-changer
          :page-size-options="['10', '20', '50']"
          :show-total="(t) => `共 ${t} 条`"
          show-quick-jumper
        />
      </div>
    </div>

    <QcTaskPrintModal v-model:open="printModalOpen" :factory-records="printFactoryRecords" />

    <TableColumnSettingDrawer
      v-if="listViewMode === 'order'"
      v-model:open="columnDrawerOpen"
      v-model:settings="columnSettings"
      :default-settings="defaultColumnSettings"
    />
    <TableColumnSettingDrawer
      v-else
      v-model:open="lineColumnDrawerOpen"
      v-model:settings="lineColumnSettings"
      :default-settings="lineDefaultColumnSettings"
    />
  </div>
</template>

<script>
export default { name: 'FactoryQcView' }
</script>

<script setup>
import { computed, reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import { message } from 'ant-design-vue'
import { PlusOutlined, ReloadOutlined, StopOutlined, PushpinOutlined } from '@ant-design/icons-vue'
import ListFilterBar from '@/components/ListFilterBar.vue'
import { filterFactoryQcRecords } from '@/mock/factoryQcRecords'
import {
  FACTORY_QC_BIZ_SCOPE,
  factoryQcState,
  canInspect,
  canTerminate,
  terminateFactoryQc,
  formatFactoryQcBatchNos,
  formatFactoryQcContents,
  getFactoryQcById,
} from '@/store/factoryQcStore'
import { qcStatusOptions, qcResultOptions } from '@/mock/factoryQcOptions'
import { findCreatePageByListPath } from '@/config/createPages'
import { openCreateTab } from '@/utils/openCreateTab'
import QcTaskPrintModal from './components/QcTaskPrintModal.vue'
import { useTabs } from '@/composables/useTabs'
import { useDocLineListView } from '@/composables/useDocLineListView'
import { formatDateTimeMinute } from '@/utils/dateTimeDisplay'
import { contentBasisLabel } from '@/utils/qcBatchWriteback'
import { inspectQtyFieldName } from '@/utils/qcConclusionField'
import { flattenFactoryQcLineRows, resolveSelectedDocIds } from '@/utils/qcListLineRows'
import TableColumnSettingDrawer from '@/components/TableColumnSettingDrawer.vue'
import TableColumnSettingButton from '@/components/TableColumnSettingButton.vue'
import { useTableColumnSettings } from '@/composables/useTableColumnSettings'
import { getQcTaskRouteBundle } from '@/utils/qcTaskRoutes'

const router = useRouter()
const { openTab } = useTabs()
const {
  listViewMode,
  defaultListViewMode,
  defaultViewPopoverOpen,
  onDefaultListViewChange,
  bindResetOnModeChange,
} = useDocLineListView('i_doms_factory_qc_list_view_default', 'order')

const filters = reactive({
  qcStatus: undefined,
  qcResult: undefined,
  salesOrderNo: '',
  customerName: '',
})
const filterFieldDefs = [
  { key: 'qcStatus', label: '质检状态', clearTo: undefined },
  { key: 'qcResult', label: '质检结果', clearTo: undefined },
  { key: 'salesOrderNo', label: '销售单号', clearTo: '' },
  { key: 'customerName', label: '客户名称', clearTo: '' },
]
const appliedFilters = ref({ ...filters })
const selectedRowKeys = ref([])
const printModalOpen = ref(false)
const printFactoryRecords = ref([])
const pagination = reactive({ current: 1, pageSize: 10 })

const statusOpts = qcStatusOptions.map((v) => ({ label: v, value: v }))
const resultOpts = qcResultOptions.map((v) => ({ label: v, value: v }))

const baseColumns = [
  { title: '序号', key: 'index', width: 56, align: 'center', fixed: 'left' },
  { title: '质检单号', key: 'qcNo', width: 150, fixed: 'left' },
  { title: '质检状态', key: 'qcStatus', width: 90 },
  { title: '质检结果', key: 'qcResult', width: 100 },
  {
    title: '源单号',
    key: 'sourceOrderNo',
    width: 140,
  },
  { title: '客户名称', dataIndex: 'customerName', width: 140, ellipsis: true },
  { title: '销售单号', dataIndex: 'salesOrderNo', width: 140 },
  { title: '批次号', key: 'batchNo', width: 140, ellipsis: true },
  { title: contentBasisLabel(), key: 'content', width: 100, align: 'right' },
  { title: '发货数量', key: 'shipQty', width: 90, align: 'right' },
  { title: '来源', dataIndex: 'source', width: 90 },
  { title: '质检模板', dataIndex: 'templateName', width: 140, ellipsis: true },
  { title: '质检人', dataIndex: 'inspector', width: 90 },
  { title: '质检时间', key: 'inspectedAt', width: 150 },
  { title: '创建人', dataIndex: 'creator', width: 90 },
  { title: '创建时间', key: 'createdAt', width: 150 },
  { title: '操作', key: 'action', width: 100, fixed: 'right' },
]

const lineBaseColumns = [
  { title: '序号', key: 'index', width: 56, align: 'center', fixed: 'left' },
  { title: '质检单号', key: 'qcNo', width: 150, fixed: 'left' },
  { title: '质检状态', key: 'qcStatus', width: 90 },
  { title: '质检结果', key: 'qcResult', width: 100 },
  { title: '行结果', key: 'lineQcResult', width: 90 },
  { title: '源单号', key: 'sourceOrderNo', width: 140 },
  { title: '客户名称', dataIndex: 'customerName', width: 130, ellipsis: true },
  { title: '销售单号', dataIndex: 'salesOrderNo', width: 130 },
  { title: '物料编码', dataIndex: 'itemCode', width: 120 },
  { title: '物料名称', dataIndex: 'itemName', width: 140, ellipsis: true },
  { title: '批次号', key: 'batchNo', width: 160, ellipsis: true },
  { title: contentBasisLabel(), key: 'content', width: 100, align: 'right' },
  { title: '发货数量', key: 'shipQty', width: 90, align: 'right' },
  {
    title: inspectQtyFieldName(FACTORY_QC_BIZ_SCOPE),
    key: 'inspectQty',
    width: 90,
    align: 'right',
  },
  { title: '单位', dataIndex: 'unit', width: 56 },
  { title: '发货仓库', dataIndex: 'shipWarehouse', width: 100 },
  { title: '质检模板', dataIndex: 'templateName', width: 140, ellipsis: true },
  { title: '质检人', dataIndex: 'inspector', width: 90 },
  { title: '质检时间', key: 'inspectedAt', width: 150 },
  { title: '操作', key: 'action', width: 100, fixed: 'right' },
]

const { columnSettings, columnDrawerOpen, displayColumns, tableScrollX, defaultColumnSettings } =
  useTableColumnSettings('factory-qc-list-v4', baseColumns)

const {
  columnSettings: lineColumnSettings,
  columnDrawerOpen: lineColumnDrawerOpen,
  displayColumns: lineDisplayColumns,
  tableScrollX: lineTableScrollX,
  defaultColumnSettings: lineDefaultColumnSettings,
} = useTableColumnSettings('factory-qc-line-list-v1', lineBaseColumns)

const activeColumnDrawerOpen = computed({
  get: () => (listViewMode.value === 'order' ? columnDrawerOpen.value : lineColumnDrawerOpen.value),
  set: (open) => {
    if (listViewMode.value === 'order') columnDrawerOpen.value = open
    else lineColumnDrawerOpen.value = open
  },
})

const filteredList = computed(() =>
  filterFactoryQcRecords(factoryQcState.records, appliedFilters.value),
)

const filteredLineRows = computed(() => flattenFactoryQcLineRows(filteredList.value))

const pagedList = computed(() => {
  const start = (pagination.current - 1) * pagination.pageSize
  return filteredList.value.slice(start, start + pagination.pageSize)
})

const pagedLineRows = computed(() => {
  const start = (pagination.current - 1) * pagination.pageSize
  return filteredLineRows.value.slice(start, start + pagination.pageSize)
})

const selectedDocIds = computed(() => {
  if (listViewMode.value === 'order') return selectedRowKeys.value
  return resolveSelectedDocIds(selectedRowKeys.value, filteredLineRows.value)
})

const rowSelection = computed(() => ({
  fixed: true,
  selectedRowKeys: selectedRowKeys.value,
  onChange: (keys) => {
    selectedRowKeys.value = keys
  },
}))

bindResetOnModeChange(() => {
  selectedRowKeys.value = []
  pagination.current = 1
})

function rowIndex(index) {
  return (pagination.current - 1) * pagination.pageSize + index + 1
}

function statusColor(status) {
  const map = { 待质检: 'processing', 已完成: 'success', 已终止: 'default' }
  return map[status] || 'default'
}

function resultColor(result) {
  const map = { 质检通过: 'success', 质检不通过: 'error', 部分通过: 'warning' }
  return map[result] || 'default'
}

function lineResultColor(result) {
  if (result === '合格') return 'success'
  if (result === '不合格') return 'error'
  return resultColor(result)
}

function resolveFactoryRecord(row) {
  if (!row) return null
  if (row._record) return row._record
  if (row.taskId) return getFactoryQcById(row.taskId) || row
  return row
}

function openCreate() {
  const page = findCreatePageByListPath('/quality/factory-qc')
  if (!page) return
  openCreateTab(router, openTab, { path: page.newPath, title: page.title })
}

function openDetail(record) {
  const resolved = router.resolve({
    name: 'quality-factory-qc-detail',
    params: { id: record.id },
  })
  openTab(resolved.path, record.qcNo || '出厂质检详情')
  router.push(resolved)
}

function handleSearch() {
  appliedFilters.value = { ...filters }
  pagination.current = 1
}

function handleReset() {
  filters.qcStatus = undefined
  filters.qcResult = undefined
  filters.salesOrderNo = ''
  filters.customerName = ''
  appliedFilters.value = { ...filters }
  pagination.current = 1
}

function openInspect(record) {
  if (!canInspect(record)) {
    message.warning('当前状态不可质检')
    return
  }
  const bundle = getQcTaskRouteBundle('出厂质检')
  const path = `${bundle.listPath}/${record.id}/inspect`
  openTab(path, `质检 ${record.qcNo || ''}`.trim())
  router.push({ name: bundle.inspectName, params: { id: record.id } })
}

function formatShipQty(record) {
  const total = (record?.lineItems || []).reduce((s, l) => s + (Number(l.shipQty) || 0), 0)
  return total > 0 ? total : '—'
}

function formatBatchNos(record) {
  return formatFactoryQcBatchNos(record) || '—'
}

function formatContents(record) {
  return formatFactoryQcContents(record) || '—'
}

function openPrint(record) {
  if (!record) return
  printFactoryRecords.value = [record]
  printModalOpen.value = true
}

function openPrintSelected() {
  if (!selectedDocIds.value.length) {
    message.warning('请勾选要打印的质检单')
    return
  }
  const list = factoryQcState.records.filter((r) => selectedDocIds.value.includes(r.id))
  if (!list.length) {
    message.warning('未找到可打印的质检单')
    return
  }
  printFactoryRecords.value = list
  printModalOpen.value = true
}

function handleTerminate() {
  if (!selectedDocIds.value.length) {
    message.warning('请先选择要终止的质检任务')
    return
  }
  const targets = factoryQcState.records.filter(
    (r) => selectedDocIds.value.includes(r.id) && canTerminate(r),
  )
  if (!targets.length) {
    message.warning('仅待质检任务可终止')
    return
  }
  targets.forEach((r) => terminateFactoryQc(r.id))
  message.success(`已终止 ${targets.length} 条任务`)
  selectedRowKeys.value = []
}
</script>

<style lang="less" scoped>
.factory-qc-page {
  margin: -12px;
  padding: 12px;
  background: var(--page-bg, #f0f2f5);
  min-height: calc(100vh - 112px);
}

.filter-card,
.table-card {
  background: #fff;
  border-radius: 6px;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.05);
}

.filter-card {
  padding: 10px 12px 6px;
  margin-bottom: 8px;
}

.horizontal-form {
  width: 100%;

  :deep(.ant-form-item) {
    width: 100%;
    margin-bottom: 0;
  }

  :deep(.ant-form-item-row) {
    flex-wrap: nowrap;
    align-items: center;
  }

  :deep(.ant-form-item-label > label) {
    height: 24px;
    line-height: 24px;
    font-size: 13px;
  }

  .filter-actions-item {
    :deep(.ant-form-item-label) {
      display: none;
    }
  }
}

.toolbar-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 8px;
  flex-wrap: wrap;
  gap: 8px;
}

.default-view-setting {
  min-width: 200px;
}

.default-view-hint {
  margin-bottom: 8px;
  color: rgba(0, 0, 0, 0.45);
  font-size: 12px;
}

.default-view-pin-btn.is-pinned {
  color: #307068;
}

.summary-bar {
  margin-bottom: 8px;
  padding: 6px 12px;
}

.table-card {
  padding: 8px 12px 12px;

  :deep(.ant-table-thead > tr > th) {
    background: #fafafa;
    font-size: 13px;
  }
}

.factory-qc-table--nowrap {
  :deep(.ant-table-thead > tr > th),
  :deep(.ant-table-tbody > tr > td) {
    white-space: nowrap;
  }
}

.action-disabled {
  color: rgba(0, 0, 0, 0.25);
}

.link-qc-no {
  color: #307068;
  cursor: pointer;

  &:hover {
    color: #4e8a82;
  }
}

.table-pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 12px;
}
</style>
