<template>
  <div class="production-route-page">
    <div class="filter-card">
      <a-form :model="filters" layout="inline" class="filter-form horizontal-form">
        <ListFilterBar
          :key="listTab"
          storage-key="production-route-filter-v1"
          :field-defs="filterFieldDefs"
          :filters="filters"
          search-text="搜索"
          reset-text="清空"
          @search="applySearch"
          @reset="resetSearch"
        >
          <template #code>
            <a-form-item label="编码">
              <a-input v-model:value="filters.code" size="small" allow-clear placeholder="请输入" />
            </a-form-item>
          </template>
          <template #name>
            <a-form-item label="名称">
              <a-input v-model:value="filters.name" size="small" allow-clear placeholder="请输入" />
            </a-form-item>
          </template>
          <template v-if="listTab !== 'archived'" #status>
            <a-form-item label="状态">
              <a-select
                v-model:value="filters.status"
                size="small"
                allow-clear
                placeholder="全部"
                :options="statusOptions"
              />
            </a-form-item>
          </template>
        </ListFilterBar>
      </a-form>
    </div>

    <div class="toolbar-row">
      <a-space>
        <a-button type="primary" size="small" @click="openCreate">
          <PlusOutlined />
          新增
        </a-button>
      </a-space>
    </div>

    <a-tabs v-model:active-key="listTab" size="small" class="list-status-tabs">
      <a-tab-pane key="current" tab="全部" />
      <a-tab-pane key="archived" tab="已归档" />
    </a-tabs>

    <div class="table-card">
      <a-table
        :columns="columns"
        :data-source="rows"
        row-key="id"
        size="small"
        :scroll="{ x: 1600 }"
        :pagination="false"
      >
        <template #bodyCell="{ column, record, index }">
          <template v-if="column.key === 'index'">{{ index + 1 }}</template>
          <template v-else-if="column.key === 'code'">
            <a class="link-code" @click="goDetail(record)">{{ record.code }}</a>
          </template>
          <template v-else-if="column.key === 'flow'">
            <span class="flow-text" :title="record.flow || record.remark || ''">
              {{ record.flow || record.remark || '—' }}
            </span>
          </template>
          <template v-else-if="column.key === 'status'">
            <a-tag :color="productionRouteStatusColor(record.status)">
              {{ productionRouteStatusLabel(record.status) }}
            </a-tag>
          </template>
          <template v-else-if="column.key === 'action'">
            <a-button type="link" size="small" @click="goDetail(record)">详情</a-button>
            <a-button
              v-if="record.status !== 'archived'"
              type="link"
              size="small"
              @click="openEdit(record)"
            >
              编辑
            </a-button>
            <a-button
              v-if="record.status !== 'archived'"
              type="link"
              size="small"
              @click="confirmArchive(record)"
            >
              归档
            </a-button>
            <a-button v-else type="link" size="small" @click="confirmUnarchive(record)">
              取消归档
            </a-button>
          </template>
        </template>
      </a-table>
    </div>
  </div>
</template>

<script setup>
import { computed, reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import { Modal, message } from 'ant-design-vue'
import { PlusOutlined } from '@ant-design/icons-vue'
import ListFilterBar from '@/components/ListFilterBar.vue'
import { useTabs } from '@/composables/useTabs'
import { findCreatePageByListPath } from '@/config/createPages'
import {
  archiveProductionRoute,
  listProductionRoutes,
  productionRouteStatusColor,
  productionRouteStatusLabel,
  unarchiveProductionRoute,
} from '@/store/productionRouteStore'
import { openCreateTab } from '@/utils/openCreateTab'

const router = useRouter()
const { openTab } = useTabs()
const createPage = findCreatePageByListPath('/product-process/production-route')
const listTab = ref('current')

const statusOptions = [
  { value: 'active', label: '生效' },
  { value: 'inactive', label: '停用' },
]
const columns = [
  { title: '序号', key: 'index', width: 64, align: 'center' },
  { title: '状态', key: 'status', width: 88 },
  { title: '编码', key: 'code', dataIndex: 'code', width: 120 },
  { title: '名称', dataIndex: 'name', width: 140, ellipsis: true },
  { title: '流向', key: 'flow', width: 280, ellipsis: true },
  { title: '段数', key: 'stageCount', dataIndex: 'stageCount', width: 72, align: 'right' },
  { title: '创建人', dataIndex: 'creatorText', width: 100, ellipsis: true },
  { title: '创建时间', dataIndex: 'createdAtText', width: 160 },
  { title: '更新人', dataIndex: 'updaterText', width: 100, ellipsis: true },
  { title: '更新时间', dataIndex: 'updatedAtText', width: 160 },
  { title: '操作', key: 'action', width: 188, fixed: 'right' },
]
const filters = reactive({ code: '', name: '', status: undefined })
const applied = reactive({ code: '', name: '', status: undefined })
const filterFieldDefs = computed(() => {
  const defs = [
    { key: 'code', label: '编码', clearTo: '' },
    { key: 'name', label: '名称', clearTo: '' },
  ]
  if (listTab.value !== 'archived') {
    defs.push({ key: 'status', label: '状态', clearTo: undefined })
  }
  return defs
})

function textOrDash(val) {
  return val !== undefined && val !== null && String(val).trim() !== '' ? String(val) : '—'
}

function applySearch() {
  applied.code = filters.code
  applied.name = filters.name
  applied.status = filters.status
}

function resetSearch() {
  filters.code = ''
  filters.name = ''
  filters.status = undefined
  applySearch()
}

const rows = computed(() =>
  listProductionRoutes()
    .filter((row) => {
      const code = applied.code.trim()
      const name = applied.name.trim()
      if (code && !String(row.code || '').includes(code)) return false
      if (name && !String(row.name || '').includes(name)) return false
      if (listTab.value === 'archived') {
        if (row.status !== 'archived') return false
      } else if (row.status === 'archived') return false
      if (listTab.value !== 'archived' && applied.status && row.status !== applied.status)
        return false
      return true
    })
    .map((row) => ({
      ...row,
      stageCount: (row.stages || []).length,
      creatorText: textOrDash(row.creator),
      createdAtText: textOrDash(row.createdAt),
      updaterText: textOrDash(row.updater),
      updatedAtText: textOrDash(row.updatedAt),
    })),
)

function openCreate() {
  openCreateTab(router, openTab, {
    path: createPage.newPath,
    title: createPage.title,
  })
}

function goDetail(record) {
  const path = `/product-process/production-route/${record.id}`
  openTab(path, record.name || record.code || '生产路线详情')
  router.push(path)
}

function confirmArchive(record) {
  Modal.confirm({
    title: '归档',
    content: `确定归档「${record.name || record.code}」吗？归档后不能用于新的生产计划和批次指令。已经保存的计划仍按当时的路线执行。`,
    okText: '归档',
    cancelText: '取消',
    onOk: () => {
      try {
        archiveProductionRoute(record.id)
        message.success('已归档')
      } catch (error) {
        message.warning(error.message || '归档失败')
      }
    },
  })
}

function confirmUnarchive(record) {
  const next = record.statusBeforeArchive === 'inactive' ? '停用' : '生效'
  Modal.confirm({
    title: '取消归档',
    content: `确定取消归档「${record.name || record.code}」吗？取消后恢复为${next}。`,
    okText: '取消归档',
    cancelText: '取消',
    onOk: () => {
      try {
        unarchiveProductionRoute(record.id)
        message.success('已取消归档')
      } catch (error) {
        message.warning(error.message || '取消归档失败')
      }
    },
  })
}

function openEdit(record) {
  if (record.status === 'archived') {
    message.warning('已归档的生产路线不可编辑，请先取消归档')
    return
  }
  openCreateTab(router, openTab, {
    path: `/product-process/production-route/${record.id}/edit`,
    title: `编辑生产路线 ${record.code || record.name || ''}`.trim(),
  })
}
</script>

<style scoped>
.production-route-page {
  padding: 0;
}

.filter-card,
.table-card {
  background: #fff;
  border: 1px solid var(--divider, #e5e6eb);
  border-radius: 8px;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.05);
}

.filter-card {
  padding: 12px 16px;
  margin-bottom: 8px;
}

.list-status-tabs {
  margin-bottom: 0;
  background: #fff;
  border: 1px solid var(--divider, #e5e6eb);
  border-bottom: none;
  border-radius: 6px 6px 0 0;
  padding: 0 12px;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.05);
}

.list-status-tabs :deep(.ant-tabs-nav) {
  margin: 0;
}

.list-status-tabs + .table-card {
  border-radius: 0 0 8px 8px;
}

.table-card {
  padding: 8px 12px;
}

.link-code {
  color: #307068;
  cursor: pointer;
}

.flow-text {
  display: block;
  overflow: hidden;
  color: #4e5969;
  white-space: nowrap;
  text-overflow: ellipsis;
}
</style>
