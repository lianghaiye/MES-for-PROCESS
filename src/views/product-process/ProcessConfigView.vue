<template>
  <div class="process-config-page">
    <div class="filter-card">
      <a-form :model="filters" layout="inline" class="filter-form horizontal-form">
        <a-row :gutter="[12, 8]" style="width: 100%">
          <a-col :xs="24" :sm="12" :md="6">
            <a-form-item label="工序名称">
              <a-input
                v-model:value="filters.name"
                allow-clear
                size="small"
                placeholder="请输入 工序名称"
              />
            </a-form-item>
          </a-col>
          <a-col :xs="24" :sm="12" :md="6">
            <a-form-item label="工序分类">
              <a-select
                v-model:value="filters.category"
                allow-clear
                size="small"
                placeholder="请选择 工序分类"
                :options="categoryOpts"
              />
            </a-form-item>
          </a-col>
          <a-col :xs="24" :sm="12" :md="6">
            <a-form-item label="状态">
              <a-select
                v-model:value="filters.status"
                allow-clear
                size="small"
                placeholder="请选择 状态"
                :options="statusOpts"
              />
            </a-form-item>
          </a-col>
          <a-col :xs="24" :sm="12" :md="8">
            <a-form-item class="filter-actions-item">
              <a-space>
                <a-button type="primary" size="small" @click="handleSearch">
                  <SearchOutlined />
                  搜索
                </a-button>
                <a-button size="small" @click="handleReset">
                  <DeleteOutlined />
                  清空
                </a-button>
              </a-space>
            </a-form-item>
          </a-col>
        </a-row>
      </a-form>
    </div>

    <div class="toolbar-row">
      <a-space wrap :size="8">
        <a-button type="primary" size="small" @click="openCreate">
          <PlusOutlined />
          新增
        </a-button>
        <a-button
          size="small"
          danger
          :disabled="!selectedRowKeys.length"
          @click="handleBatchDelete"
        >
          删除
        </a-button>
        <a-button
          v-if="listTab === 'active'"
          size="small"
          :disabled="!selectedRowKeys.length"
          @click="handleBatchArchive"
        >
          归档
        </a-button>
        <a-button
          v-else
          size="small"
          :disabled="!selectedRowKeys.length"
          @click="handleBatchUnarchive"
        >
          取消归档
        </a-button>
        <span v-if="selectedRowKeys.length" class="selection-count"
          >已选 {{ selectedRowKeys.length }} 项</span
        >
        <a-button size="small" @click="importOpen = true">导入</a-button>
        <a-button size="small" @click="historyOpen = true">导入导出历史</a-button>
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

    <a-tabs v-model:activeKey="listTab" size="small" class="list-status-tabs" @change="onTabChange">
      <a-tab-pane key="active" tab="使用中" />
      <a-tab-pane key="archived" tab="已归档" />
    </a-tabs>

    <div class="table-card">
      <a-table
        :columns="displayColumns"
        :data-source="filteredList"
        row-key="id"
        size="small"
        bordered
        :scroll="{ x: tableScrollX }"
        :row-selection="rowSelection"
        :pagination="{
          pageSize: 10,
          size: 'small',
          showSizeChanger: true,
          showTotal: (t) => `共 ${t} 条`,
        }"
      >
        <template #bodyCell="{ column, record, index }">
          <template v-if="column.key === 'index'">{{ index + 1 }}</template>
          <template v-else-if="column.key === 'status'">
            <a-tag :color="statusColor(record.status)">{{ record.status || '—' }}</a-tag>
          </template>
          <template v-else-if="column.key === 'code'">
            <a class="link-code" @click="goDetail(record)">{{ record.code || '—' }}</a>
          </template>
          <template v-else-if="column.key === 'name'">
            {{ record.name || '—' }}
          </template>
          <template v-else-if="column.key === 'category'">
            {{ record.category || '—' }}
          </template>
          <template v-else-if="column.key === 'resourceType'">
            {{ record.resourceType || '岗位' }}
          </template>
          <template v-else-if="column.key === 'responsible'">
            <span v-if="formatProcessResponsible(record)">{{
              formatProcessResponsible(record)
            }}</span>
            <span v-else class="muted">—</span>
          </template>
          <template v-else-if="column.key === 'equipment'">
            <span v-if="formatProcessEquipment(record)" :title="formatProcessEquipment(record)">{{
              formatProcessEquipment(record)
            }}</span>
            <span v-else class="muted">—</span>
          </template>
          <template v-else-if="column.key === 'params'">
            <span v-if="formatProcessParams(record)" :title="formatProcessParams(record)">{{
              formatProcessParams(record)
            }}</span>
            <span v-else class="muted">—</span>
          </template>
          <template v-else-if="column.key === 'formTemplate'">
            <span v-if="formTemplateText(record)" :title="formTemplateText(record)">{{
              formTemplateText(record)
            }}</span>
            <span v-else class="muted">—</span>
          </template>
          <template v-else-if="column.key === 'assay'">
            <span v-if="assaySchemeText(record)" :title="assaySchemeText(record)">{{
              assaySchemeText(record)
            }}</span>
            <span v-else class="muted">—</span>
          </template>
          <template v-else-if="column.key === 'gate'">
            <a-tag :color="record.gateMode === 'hard' ? 'warning' : 'default'">{{
              formatProcessGate(record.gateMode)
            }}</a-tag>
          </template>
          <template v-else-if="column.key === 'transfer'">
            <span v-if="record.transferCondition" :title="record.transferCondition">{{
              record.transferCondition
            }}</span>
            <span v-else class="muted">—</span>
          </template>
          <template v-else-if="column.key === 'refCount'">
            {{ countRoutesReferencingProcess(record.id) }}
          </template>
          <template v-else-if="column.key === 'creator'">
            {{ record.creator || '—' }}
          </template>
          <template v-else-if="column.key === 'createdAt'">
            {{ record.createdAt || '—' }}
          </template>
          <template v-else-if="column.key === 'updater'">
            {{ record.updater || '—' }}
          </template>
          <template v-else-if="column.key === 'updatedAt'">
            {{ record.updatedAt || '—' }}
          </template>
          <template v-else-if="column.key === 'actions'">
            <a-space :size="8">
              <a v-if="record.status !== '已归档'" @click="openEdit(record)">编辑</a>
              <a v-if="record.status !== '已归档'" @click="confirmArchive(record)">归档</a>
              <a v-else @click="confirmUnarchive(record)">取消归档</a>
              <a class="danger-link" @click="confirmDelete(record)">删除</a>
            </a-space>
          </template>
        </template>
      </a-table>
    </div>

    <TableColumnSettingDrawer
      v-model:open="columnDrawerOpen"
      v-model:settings="columnSettings"
      :default-settings="defaultColumnSettings"
    />

    <ImportExcelModal
      v-model:open="importOpen"
      :import-def="processRouteBundleImportDef"
      @done="handleSearch"
    />
    <ImportExportHistoryModal v-model:open="historyOpen" />
  </div>
</template>

<script>
export default { name: 'ProcessConfigView' }
</script>

<script setup>
import { computed, reactive, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { Modal, message } from 'ant-design-vue'
import { DeleteOutlined, PlusOutlined, ReloadOutlined, SearchOutlined } from '@ant-design/icons-vue'
import TableColumnSettingDrawer from '@/components/TableColumnSettingDrawer.vue'
import TableColumnSettingButton from '@/components/TableColumnSettingButton.vue'
import { useTableColumnSettings } from '@/composables/useTableColumnSettings'
import { useTabs } from '@/composables/useTabs'
import { openCreateTab } from '@/utils/openCreateTab'
import { findCreatePageByListPath } from '@/config/createPages'
import {
  processConfigState,
  filterProcessConfig,
  deleteProcessConfig,
  archiveProcessConfig,
  unarchiveProcessConfig,
  PROCESS_STATUS,
  formatProcessResponsible,
  formatProcessEquipment,
  formatProcessGate,
  formatProcessParams,
} from '@/store/processConfigStore'
import { countRoutesReferencingProcess } from '@/store/processRouteStore'
import { getActiveCategoryOptions } from '@/store/processCategoryStore'
import { getProcessFormTemplateById } from '@/store/processFormTemplateStore'
import { assayTypeLabel, normalizeProcessQcConfigs } from '@/utils/qcProcessConfig'
import ImportExcelModal from '@/components/ImportExcelModal.vue'
import ImportExportHistoryModal from '@/components/ImportExportHistoryModal.vue'
import { processRouteBundleImportDef } from '@/utils/importDefs/processRouteBundleImport'

const router = useRouter()
const { openTab } = useTabs()
const processConfigCreatePage = findCreatePageByListPath('/product-process/process-config')
const importOpen = ref(false)
const historyOpen = ref(false)
const listTab = ref('active')
const selectedRowKeys = ref([])

const rowSelection = computed(() => ({
  selectedRowKeys: selectedRowKeys.value,
  onChange: (keys) => {
    selectedRowKeys.value = keys
  },
}))
const filters = reactive({
  name: '',
  category: undefined,
  status: undefined,
})
const applied = reactive({
  name: '',
  category: undefined,
  status: undefined,
})

const categoryOpts = computed(() => getActiveCategoryOptions())
const statusOpts = computed(() =>
  PROCESS_STATUS.filter((v) =>
    listTab.value === 'archived' ? v === '已归档' : v !== '已归档',
  ).map((v) => ({ label: v, value: v })),
)

const allBaseColumns = [
  { title: '序号', key: 'index', width: 56, align: 'center', fixed: 'left' },
  { title: '状态', key: 'status', width: 88, fixed: 'left' },
  { title: '工序编码', key: 'code', width: 130, fixed: 'left' },
  { title: '工序名称', key: 'name', dataIndex: 'name', width: 110 },
  { title: '工序分类', key: 'category', dataIndex: 'category', width: 100 },
  { title: '资源类型', key: 'resourceType', width: 90 },
  { title: '默认执行', key: 'responsible', width: 100 },
  { title: '关联设备', key: 'equipment', width: 180, ellipsis: true },
  { title: '工艺参数', key: 'params', width: 160, ellipsis: true },
  { title: '过程记录', key: 'formTemplate', width: 140, ellipsis: true },
  { title: '化验方案', key: 'assay', width: 160, ellipsis: true },
  { title: '门禁', key: 'gate', width: 150 },
  { title: '转移条件', key: 'transfer', width: 160, ellipsis: true },
  { title: '被引用数', key: 'refCount', width: 90, align: 'right' },
  { title: '创建人', key: 'creator', dataIndex: 'creator', width: 100 },
  { title: '创建时间', key: 'createdAt', dataIndex: 'createdAt', width: 150 },
  { title: '更新人', key: 'updater', dataIndex: 'updater', width: 100 },
  { title: '更新时间', key: 'updatedAt', dataIndex: 'updatedAt', width: 150 },
  { title: '操作', key: 'actions', width: 180, fixed: 'right' },
]

const { columnSettings, columnDrawerOpen, displayColumns, tableScrollX, defaultColumnSettings } =
  useTableColumnSettings('process-config-list-v12', allBaseColumns)

function formTemplateText(record) {
  const id = record?.formTemplateId
  if (!id) return ''
  const tpl = getProcessFormTemplateById(id)
  if (!tpl) return id
  return tpl.name || tpl.code || id
}

function assaySchemeText(record) {
  const list = normalizeProcessQcConfigs(record?.qcConfigs || [])
  if (!list.length) return ''
  return list
    .map((row) => row.name || assayTypeLabel(row.assayType, row.bizScope))
    .filter(Boolean)
    .join('、')
}

const filteredList = computed(() => {
  const list = filterProcessConfig(processConfigState.processes, applied)
  if (listTab.value === 'archived') return list.filter((row) => row.status === '已归档')
  return list.filter((row) => row.status !== '已归档')
})

function statusColor(status) {
  if (status === '使用中') return 'processing'
  if (status === '已归档') return 'warning'
  return 'default'
}

function onTabChange() {
  selectedRowKeys.value = []
  filters.status = undefined
  applied.status = undefined
}

watch(filteredList, (list) => {
  const visible = new Set(list.map((row) => row.id))
  selectedRowKeys.value = selectedRowKeys.value.filter((id) => visible.has(id))
})

function handleSearch() {
  applied.name = filters.name.trim()
  applied.category = filters.category
  applied.status = filters.status
}

function handleReset() {
  filters.name = ''
  filters.category = undefined
  filters.status = undefined
  handleSearch()
}

function openCreate() {
  openCreateTab(router, openTab, {
    path: processConfigCreatePage.newPath,
    title: processConfigCreatePage.title,
  })
}

function openEdit(record) {
  if (!record?.id) return
  if (record.status === '已归档') {
    message.warning('已归档的工序不可编辑，请先取消归档')
    return
  }
  openCreateTab(router, openTab, {
    path: `/product-process/process-config/${record.id}/edit`,
    title: `编辑工序 ${record.code || record.name || ''}`.trim(),
  })
}

function goDetail(record) {
  router.push(`/product-process/process-config/${record.id}`)
}

function selectedRows() {
  const ids = new Set(selectedRowKeys.value)
  return filteredList.value.filter((row) => ids.has(row.id))
}

function confirmDelete(record) {
  Modal.confirm({
    title: '确认删除',
    content: `确定删除工序「${record.name}」吗？`,
    okText: '删除',
    okType: 'danger',
    onOk: () => {
      const res = deleteProcessConfig(record.id)
      if (!res.ok) {
        message.warning(res.message)
        return
      }
      selectedRowKeys.value = selectedRowKeys.value.filter((id) => id !== record.id)
      message.success('已删除')
    },
  })
}

function confirmArchive(record) {
  Modal.confirm({
    title: '确认归档',
    content: `确定归档工序「${record.name}」吗？归档后不能编辑，也不会出现在新配方、新路线的工序选择里。`,
    okText: '归档',
    onOk: () => {
      const res = archiveProcessConfig(record.id)
      if (!res.ok) {
        message.warning(res.message)
        return
      }
      selectedRowKeys.value = selectedRowKeys.value.filter((id) => id !== record.id)
      message.success('已归档')
    },
  })
}

function confirmUnarchive(record) {
  Modal.confirm({
    title: '取消归档',
    content: `确定取消归档工序「${record.name}」吗？`,
    okText: '取消归档',
    onOk: () => {
      const res = unarchiveProcessConfig(record.id)
      if (!res.ok) {
        message.warning(res.message)
        return
      }
      selectedRowKeys.value = selectedRowKeys.value.filter((id) => id !== record.id)
      message.success('已取消归档')
    },
  })
}

function handleBatchDelete() {
  const rows = selectedRows()
  if (!rows.length) {
    message.warning('请先勾选要删除的工序')
    return
  }
  Modal.confirm({
    title: '批量删除',
    content: `确定删除选中的 ${rows.length} 条工序吗？已被工艺路线或配方引用的工序会跳过，可改归档。`,
    okText: '删除',
    okType: 'danger',
    onOk: () => {
      let ok = 0
      const skipped = []
      rows.forEach((row) => {
        const res = deleteProcessConfig(row.id)
        if (res.ok) ok += 1
        else skipped.push(`${row.name}：${res.message}`)
      })
      selectedRowKeys.value = []
      if (ok) message.success(`已删除 ${ok} 条`)
      if (skipped.length) {
        message.warning(skipped[0] + (skipped.length > 1 ? ` 等 ${skipped.length} 条未删除` : ''))
      }
    },
  })
}

function handleBatchArchive() {
  const rows = selectedRows().filter((row) => row.status !== '已归档')
  if (!selectedRowKeys.value.length) {
    message.warning('请先勾选要归档的工序')
    return
  }
  if (!rows.length) {
    message.warning('所选工序均已归档')
    return
  }
  Modal.confirm({
    title: '批量归档',
    content: `确定归档选中的 ${rows.length} 条工序吗？归档后不能编辑，也不会出现在新配方、新路线的工序选择里。`,
    okText: '归档',
    onOk: () => {
      let ok = 0
      rows.forEach((row) => {
        if (archiveProcessConfig(row.id).ok) ok += 1
      })
      selectedRowKeys.value = []
      message.success(`已归档 ${ok} 条`)
    },
  })
}

function handleBatchUnarchive() {
  const rows = selectedRows().filter((row) => row.status === '已归档')
  if (!selectedRowKeys.value.length) {
    message.warning('请先勾选要取消归档的工序')
    return
  }
  if (!rows.length) {
    message.warning('所选工序均未归档')
    return
  }
  Modal.confirm({
    title: '批量取消归档',
    content: `确定取消归档选中的 ${rows.length} 条工序吗？`,
    okText: '取消归档',
    onOk: () => {
      let ok = 0
      rows.forEach((row) => {
        if (unarchiveProcessConfig(row.id).ok) ok += 1
      })
      selectedRowKeys.value = []
      message.success(`已取消归档 ${ok} 条`)
    },
  })
}
</script>

<style lang="less" scoped>
.process-config-page {
  .filter-card,
  .table-card {
    background: #fff;
    border-radius: 4px;
    padding: 12px;
    margin-bottom: 8px;
  }

  .toolbar-row {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 8px;
  }

  .selection-count {
    color: #4e5969;
    font-size: 13px;
  }

  .list-status-tabs {
    margin-bottom: 0;
    background: #fff;
    border: 1px solid var(--divider, #e5e6eb);
    border-bottom: none;
    border-radius: 6px 6px 0 0;
    padding: 0 12px;

    :deep(.ant-tabs-nav) {
      margin: 0;
    }
  }

  .list-status-tabs + .table-card {
    border-radius: 0 0 4px 4px;
  }

  .link-code {
    color: #307068;
    cursor: pointer;
  }

  .danger-link {
    color: #ff4d4f;
  }

  .thumb {
    width: 36px;
    height: 36px;
    border-radius: 4px;
    object-fit: cover;
  }

  .thumb-placeholder {
    color: #bbb;
  }

  .executor-tags {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
  }

  .executor-tag {
    margin: 0;
  }

  .muted {
    color: #bbb;
  }
}
</style>
