<template>
  <div class="equipment-metric-library-page">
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
            <template #status>
              <a-form-item label="状态">
                <a-select
                  v-model:value="filters.status"
                  allow-clear
                  size="small"
                  placeholder="请选择"
                  :options="statusOpts"
                />
              </a-form-item>
            </template>
            <template #scene>
              <a-form-item label="指标类型">
                <a-select
                  v-model:value="filters.scene"
                  allow-clear
                  size="small"
                  placeholder="全部"
                  :options="sceneOpts"
                />
              </a-form-item>
            </template>
            <template #code>
              <a-form-item label="指标编码">
                <a-input
                  v-model:value="filters.code"
                  allow-clear
                  size="small"
                  placeholder="请输入"
                />
              </a-form-item>
            </template>
            <template #name>
              <a-form-item label="指标名称">
                <a-input
                  v-model:value="filters.name"
                  allow-clear
                  size="small"
                  placeholder="请输入"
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
        <a-button type="primary" size="small" @click="handleCreate">
          <PlusOutlined />
          新增指标
        </a-button>
      </a-space>
      <a-space :size="4" class="toolbar-icons">
        <a-tooltip title="刷新">
          <a-button type="text" size="small" @click="handleSearch">
            <ReloadOutlined />
          </a-button>
        </a-tooltip>
        <TableColumnSettingButton @click="columnDrawerOpen = true" />
      </a-space>
    </div>

    <div class="table-card">
      <a-table
        :columns="displayColumns"
        :data-source="pagedList"
        row-key="id"
        size="small"
        bordered
        :pagination="false"
        :scroll="{ x: tableScrollX }"
        children-column-name="__noTreeChildren__"
      >
        <template #bodyCell="{ column, record, index }">
          <template v-if="column.key === 'index'">{{ rowIndex(index) }}</template>
          <template v-else-if="column.key === 'status'">
            <!-- 启用/系统标签同一行，禁止换行撑高行高 -->
            <div class="status-tags">
              <a-tag :color="record.status === '启用' ? 'success' : 'default'">
                {{ record.status || '—' }}
              </a-tag>
              <a-tag v-if="record.isSystem" color="blue">系统</a-tag>
            </div>
          </template>
          <template v-else-if="column.dataIndex === 'code'">
            <a class="code-link" @click.prevent="openDetail(record)">{{ record.code || '—' }}</a>
          </template>
          <template v-else-if="column.dataIndex === 'name'">
            {{ record.name || '—' }}
          </template>
          <template v-else-if="column.key === 'scene'">
            <a-tag :color="primaryScene(record) === '保养' ? 'purple' : 'blue'">
              {{ primaryScene(record) === '保养' ? '保养指标' : '点巡检指标' }}
            </a-tag>
          </template>
          <template v-else-if="column.key === 'type'">
            <template v-if="primaryScene(record) === '保养'">
              {{ inputModeText(record) }}
            </template>
            <a-tag v-else :color="equipmentMetricTypeTagColor(record.type)">
              {{ equipmentMetricTypeLabel(record.type) }}
            </a-tag>
          </template>
          <template v-else-if="column.key === 'standard'">
            {{ record.standardText || buildStandardText(record) || '—' }}
          </template>
          <template v-else-if="column.key === 'createdAt'">
            {{ formatDateTimeMinute(record.createdAt) }}
          </template>
          <template v-else-if="column.key === 'updatedAt'">
            {{ formatDateTimeMinute(record.updatedAt) }}
          </template>
          <template v-else-if="column.key === 'action'">
            <a-space :size="0">
              <a-button type="link" size="small" @click="handleToggle(record)">
                {{ record.status === '启用' ? '停用' : '启用' }}
              </a-button>
              <a-button type="link" size="small" @click="handleEdit(record)">编辑</a-button>
              <a-button
                v-if="!record.isSystem"
                type="link"
                size="small"
                danger
                @click="handleDelete(record)"
              >
                删除
              </a-button>
            </a-space>
          </template>
          <template v-else>
            {{ displayCell(record, column) }}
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
          :page-size-options="['10', '20', '50', '100']"
          :show-total="(t) => `共 ${t} 条`"
          show-quick-jumper
        />
      </div>
    </div>

    <EquipmentMetricLibraryDetailDrawer v-model:open="detailOpen" :record="detailRecord" />
    <TableColumnSettingDrawer
      v-model:open="columnDrawerOpen"
      v-model:settings="columnSettings"
      :default-settings="defaultColumnSettings"
    />
  </div>
</template>

<script>
export default { name: 'EquipmentMetricLibraryView' }
</script>

<script setup>
import { computed, onMounted, reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import { Modal, message } from 'ant-design-vue'
import { PlusOutlined, ReloadOutlined } from '@ant-design/icons-vue'
import {
  equipmentMetricStatusOptions,
  equipmentMetricSceneOptions,
  equipmentMetricTypeLabel,
  equipmentMetricTypeTagColor,
  equipmentInputModeLabel,
  inferEquipmentInputMode,
  primaryEquipmentScene,
} from '@/mock/equipmentMetricLibrary'
import {
  deleteEquipmentMetricField,
  ensureEquipmentMetricDemoSeed,
  listEquipmentMetricFields,
  equipmentMetricLibraryState,
  toggleEquipmentMetricFieldStatus,
} from '@/store/equipmentMetricLibraryStore'
import { formatDateTimeMinute } from '@/utils/dateTimeDisplay'
import { buildStandardText } from '@/utils/qcFieldStandard'
import { findCreatePageByListPath } from '@/config/createPages'
import { openCreateTab } from '@/utils/openCreateTab'
import { useTabs } from '@/composables/useTabs'
import EquipmentMetricLibraryDetailDrawer from './components/EquipmentMetricLibraryDetailDrawer.vue'
import ListFilterBar from '@/components/ListFilterBar.vue'
import ListFilterFields from '@/components/ListFilterFields.vue'
import ListFilterSettingModal from '@/components/ListFilterSettingModal.vue'
import TableColumnSettingButton from '@/components/TableColumnSettingButton.vue'
import TableColumnSettingDrawer from '@/components/TableColumnSettingDrawer.vue'
import { useListFilterSettings } from '@/composables/useListFilterSettings'
import { useTableColumnSettings } from '@/composables/useTableColumnSettings'

onMounted(() => {
  ensureEquipmentMetricDemoSeed()
})

const router = useRouter()
const { openTab } = useTabs()
const createPage = findCreatePageByListPath('/equipment/metric-library')

const filters = reactive({
  status: undefined,
  scene: undefined,
  code: '',
  name: '',
})

const filterFieldDefs = [
  { key: 'status', label: '状态', clearTo: undefined },
  { key: 'scene', label: '指标类型', clearTo: undefined },
  { key: 'code', label: '指标编码', clearTo: '' },
  { key: 'name', label: '指标名称', clearTo: '' },
]

const {
  filterSettings,
  filterSettingOpen,
  defaultFilterSettings,
  visibleFilterKeys,
  visibleFilterCount,
  applyFilterSettings,
  openFilterSetting,
} = useListFilterSettings('equipment-item-library-filter-v2', filterFieldDefs, { filters })

const appliedFilters = ref({ ...filters })
const pagination = reactive({ current: 1, pageSize: 10 })
const detailOpen = ref(false)
const detailRecord = ref(null)

const statusOpts = equipmentMetricStatusOptions.map((v) => ({ label: v, value: v }))
const sceneOpts = equipmentMetricSceneOptions

// fixed 列必须从左连续：中间夹非固定列会导致横向拖动出现白影错位
const baseColumns = [
  { title: '序号', key: 'index', width: 56, align: 'center', fixed: 'left' },
  { title: '状态', key: 'status', width: 120, fixed: 'left' },
  { title: '指标编码', dataIndex: 'code', width: 120, fixed: 'left' },
  { title: '指标类型', key: 'scene', width: 100 },
  { title: '指标名称', dataIndex: 'name', width: 140, ellipsis: true },
  { title: '检查部位', dataIndex: 'part', width: 100, ellipsis: true },
  { title: '检查方法', dataIndex: 'method', width: 90 },
  { title: '字段类型', key: 'type', width: 120 },
  { title: '标准/保养内容', key: 'standard', width: 180, ellipsis: true },
  { title: '创建人', dataIndex: 'creator', width: 90 },
  { title: '创建时间', key: 'createdAt', dataIndex: 'createdAt', width: 150 },
  { title: '更新人', dataIndex: 'updater', width: 90 },
  { title: '更新时间', dataIndex: 'updatedAt', width: 150 },
  { title: '操作', key: 'action', width: 160, fixed: 'right' },
]

const { columnSettings, columnDrawerOpen, displayColumns, tableScrollX, defaultColumnSettings } =
  useTableColumnSettings('equipment-metric-library-cols-v2', baseColumns, { minScrollX: 1400 })

const filteredList = computed(() => {
  void equipmentMetricLibraryState.fields.length
  return listEquipmentMetricFields(appliedFilters.value)
})

const pagedList = computed(() => {
  const start = (pagination.current - 1) * pagination.pageSize
  return filteredList.value.slice(start, start + pagination.pageSize)
})

function rowIndex(index) {
  return (pagination.current - 1) * pagination.pageSize + index + 1
}

function displayCell(record, column) {
  const key = column.dataIndex || column.key
  const val = record[key]
  return val !== undefined && val !== null && String(val).trim() !== '' ? val : '—'
}

function primaryScene(record) {
  return primaryEquipmentScene(record)
}

function inputModeText(record) {
  return equipmentInputModeLabel(inferEquipmentInputMode(record))
}

function openDetail(record) {
  detailRecord.value = record
  detailOpen.value = true
}

function handleSearch() {
  appliedFilters.value = { ...filters }
  pagination.current = 1
}

function handleReset() {
  filters.status = undefined
  filters.scene = undefined
  filters.code = ''
  filters.name = ''
  handleSearch()
}

function handleCreate() {
  if (!createPage) {
    message.warning('未配置新增页')
    return
  }
  openCreateTab(router, openTab, {
    path: createPage.newPath,
    title: createPage.title,
  })
}

function handleEdit(record) {
  if (!createPage || !record?.id) return
  openCreateTab(router, openTab, {
    path: createPage.newPath,
    title: `编辑指标 ${record.code || record.name || ''}`.trim(),
    query: { id: record.id },
  })
}

function handleToggle(record) {
  const next = record.status === '启用' ? '停用' : '启用'
  Modal.confirm({
    title: '操作确认',
    content: `确定要${next}指标「${record.name}」吗？`,
    onOk: () => {
      const res = toggleEquipmentMetricFieldStatus(record.id)
      if (!res.ok) {
        message.warning(res.message || '操作失败')
        return
      }
      message.success(`已${next}`)
    },
  })
}

function handleDelete(record) {
  Modal.confirm({
    title: '删除确认',
    content: `确定删除指标「${record.name}」吗？已被方案引用的项无法删除。`,
    okType: 'danger',
    onOk: () => {
      const res = deleteEquipmentMetricField(record.id)
      if (!res.ok) {
        message.warning(res.message || '删除失败')
        return
      }
      message.success('已删除')
    },
  })
}
</script>

<style lang="less" scoped>
.equipment-metric-library-page {
  margin: -12px;
  padding: 12px;
  background: var(--page-bg, #f0f2f5);
  min-height: calc(var(--vh-z, 100vh) - 112px);
}

.filter-card {
  background: #fff;
  padding: 12px 16px;
  margin-bottom: 8px;
}

.table-card {
  background: #fff;
  padding: 8px 12px 12px;
  margin-bottom: 8px;
}

.toolbar-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 8px 12px;
  background: #fff;
  margin-bottom: 8px;
}

.table-pagination {
  margin-top: 12px;
  display: flex;
  justify-content: flex-end;
}

.filter-actions-item :deep(.ant-form-item-control-input-content) {
  display: flex;
}

.code-link {
  color: #1677ff;
  cursor: pointer;
}

.code-link:hover {
  color: #4096ff;
}

.status-tags {
  display: inline-flex;
  flex-wrap: nowrap;
  align-items: center;
  gap: 4px;
  white-space: nowrap;
}
</style>
