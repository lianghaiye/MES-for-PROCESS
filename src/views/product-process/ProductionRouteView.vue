<template>
  <div class="production-route-page">
    <div class="filter-card">
      <a-form layout="inline" class="filter-form horizontal-form">
        <a-row :gutter="[12, 8]" style="width: 100%">
          <a-col :xs="24" :sm="12" :md="6">
            <a-form-item label="编码">
              <a-input v-model:value="filters.code" size="small" allow-clear placeholder="请输入" />
            </a-form-item>
          </a-col>
          <a-col :xs="24" :sm="12" :md="6">
            <a-form-item label="名称">
              <a-input v-model:value="filters.name" size="small" allow-clear placeholder="请输入" />
            </a-form-item>
          </a-col>
          <a-col :xs="24" :sm="12" :md="6">
            <a-form-item label="状态">
              <a-select
                v-model:value="filters.status"
                size="small"
                allow-clear
                placeholder="全部"
                :options="statusOptions"
              />
            </a-form-item>
          </a-col>
          <a-col :xs="24" :sm="12" :md="6">
            <a-form-item class="filter-actions-item">
              <a-space>
                <a-button type="primary" size="small" @click="applySearch">
                  <SearchOutlined />
                  搜索
                </a-button>
                <a-button size="small" @click="resetSearch">清空</a-button>
              </a-space>
            </a-form-item>
          </a-col>
        </a-row>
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

    <div class="table-card">
      <a-table
        :columns="columns"
        :data-source="rows"
        row-key="id"
        size="small"
        :scroll="{ x: 980 }"
        :pagination="false"
      >
        <template #bodyCell="{ column, record }">
          <template v-if="column.key === 'code'">
            <a class="link-code" @click="goDetail(record)">{{ record.code }}</a>
          </template>
          <template v-else-if="column.key === 'flow'">
            <span class="flow-text" :title="record.flow || record.remark || ''">
              {{ record.flow || record.remark || '—' }}
            </span>
          </template>
          <template v-else-if="column.key === 'status'">
            <a-tag :color="record.status === 'active' ? 'success' : 'default'">
              {{ record.status === 'active' ? '生效' : '停用' }}
            </a-tag>
          </template>
          <template v-else-if="column.key === 'action'">
            <a-button type="link" size="small" @click="goDetail(record)">详情</a-button>
            <a-button type="link" size="small" @click="openEdit(record)">编辑</a-button>
          </template>
        </template>
      </a-table>
    </div>
  </div>
</template>

<script setup>
import { computed, reactive } from 'vue'
import { useRouter } from 'vue-router'
import { PlusOutlined, SearchOutlined } from '@ant-design/icons-vue'
import { useTabs } from '@/composables/useTabs'
import { findCreatePageByListPath } from '@/config/createPages'
import { listProductionRoutes } from '@/store/productionRouteStore'
import { openCreateTab } from '@/utils/openCreateTab'

const router = useRouter()
const { openTab } = useTabs()
const createPage = findCreatePageByListPath('/product-process/production-route')

const statusOptions = [
  { value: 'active', label: '生效' },
  { value: 'inactive', label: '停用' },
]
const columns = [
  { title: '编码', key: 'code', dataIndex: 'code', width: 120 },
  { title: '名称', dataIndex: 'name', width: 140 },
  { title: '流向', key: 'flow', width: 460, ellipsis: true },
  { title: '段数', dataIndex: 'stageCount', width: 72, align: 'right' },
  { title: '状态', key: 'status', width: 88 },
  { title: '操作', key: 'action', width: 120 },
]
const filters = reactive({ code: '', name: '', status: undefined })
const applied = reactive({ code: '', name: '', status: undefined })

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
      if (applied.status && row.status !== applied.status) return false
      return true
    })
    .map((row) => ({ ...row, stageCount: row.stages.length })),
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

function openEdit(record) {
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
