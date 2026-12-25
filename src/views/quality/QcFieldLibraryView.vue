<template>
  <div class="qc-field-library-page">
    <div class="filter-card">
      <a-form :model="filters" layout="inline" class="filter-form horizontal-form">
        <ListFilterBar
          storage-key="qc-field-library-filter-v1"
          :field-defs="filterFieldDefs"
          :filters="filters"
          search-text="搜索"
          reset-text="清空"
          @search="handleSearch"
          @reset="handleReset"
        >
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
          <template #type>
            <a-form-item label="指标类型">
              <a-select
                v-model:value="filters.type"
                allow-clear
                size="small"
                placeholder="请选择"
                :options="typeOpts"
              />
            </a-form-item>
          </template>
          <template #code>
            <a-form-item label="指标编码">
              <a-input v-model:value="filters.code" allow-clear size="small" placeholder="请输入" />
            </a-form-item>
          </template>
          <template #name>
            <a-form-item label="名称">
              <a-input v-model:value="filters.name" allow-clear size="small" placeholder="请输入" />
            </a-form-item>
          </template>
        </ListFilterBar>
      </a-form>
    </div>

    <div class="toolbar-row">
      <a-space wrap :size="8">
        <a-button type="primary" size="small" @click="handleCreate">
          <PlusOutlined />
          新增检验项
        </a-button>
        <a-button size="small" @click="basisSettingOpen = true">取值检验项设置</a-button>
        <span v-if="basisSourceLabel" class="basis-source-hint">
          当前：{{ basisSourceLabel }}
        </span>
      </a-space>
      <a-space :size="4" class="toolbar-icons">
        <a-tooltip title="刷新">
          <a-button type="text" size="small" @click="handleSearch">
            <ReloadOutlined />
          </a-button>
        </a-tooltip>
      </a-space>
    </div>

    <div class="table-card">
      <a-table
        :columns="columns"
        :data-source="pagedList"
        row-key="id"
        size="small"
        bordered
        :pagination="false"
        :scroll="{ x: 1100 }"
        children-column-name="__noTreeChildren__"
      >
        <template #bodyCell="{ column, record, index }">
          <template v-if="column.key === 'index'">{{ rowIndex(index) }}</template>
          <template v-else-if="column.key === 'status'">
            <span class="status-tags">
              <a-tag :color="record.status === '启用' ? 'success' : 'default'">
                {{ record.status || '—' }}
              </a-tag>
              <a-tag v-if="record.isSystem" color="blue">系统</a-tag>
            </span>
          </template>
          <template v-else-if="column.dataIndex === 'code'">
            <a class="code-link" @click.prevent="openDetail(record)">{{ record.code || '—' }}</a>
          </template>
          <template v-else-if="column.dataIndex === 'name'">
            {{ record.name || '—' }}
          </template>
          <template v-else-if="column.key === 'type'">
            <a-tag :color="fieldTypeTagColor(record.type)">
              {{ qcFieldTypeLabel(record.type) }}
            </a-tag>
          </template>
          <template v-else-if="column.key === 'required'">
            <a-tag :color="record.required ? 'blue' : 'default'">
              {{ record.required ? '必填' : '非必填' }}
            </a-tag>
          </template>
          <template v-else-if="column.key === 'unit'">
            {{ displayUnit(record) }}
          </template>
          <template v-else-if="column.key === 'standard'">
            {{ buildStandardText(record) || '—' }}
          </template>
          <template v-else-if="column.key === 'writeBack'">
            <a-tag v-if="isBasisSourceField(record)" color="processing">取值检验项</a-tag>
            <template v-else-if="record.writeBackToBatch || record.asContentBasis">回写</template>
            <template v-else>—</template>
          </template>
          <template v-else-if="column.key === 'createdAt'">
            {{ formatDateTimeMinute(record.createdAt) }}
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

    <QcFieldLibraryDetailDrawer v-model:open="detailOpen" :record="detailRecord" />
    <BasisSourceFieldSettingModal v-model:open="basisSettingOpen" />
  </div>
</template>

<script>
export default { name: 'QcFieldLibraryView' }
</script>

<script setup>
import { computed, onMounted, reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import { Modal, message } from 'ant-design-vue'
import { PlusOutlined, ReloadOutlined } from '@ant-design/icons-vue'
import ListFilterBar from '@/components/ListFilterBar.vue'
import {
  fieldTypeTagColor,
  qcFieldLibraryStatusOptions,
  qcFieldLibraryTypeOptions,
  qcFieldTypeLabel,
} from '@/mock/qcFieldLibrary'
import {
  deleteQcLibraryField,
  ensureQcLibraryDemoSeed,
  listQcLibraryFields,
  qcFieldLibraryState,
  toggleQcLibraryFieldStatus,
} from '@/store/qcFieldLibraryStore'
import { businessRuleState, getBasisSourceFieldCode } from '@/store/businessRuleStore'
import { formatDateTimeMinute } from '@/utils/dateTimeDisplay'
import { buildStandardText } from '@/utils/qcFieldStandard'
import { findCreatePageByListPath } from '@/config/createPages'
import { openCreateTab } from '@/utils/openCreateTab'
import { useTabs } from '@/composables/useTabs'
import QcFieldLibraryDetailDrawer from './components/QcFieldLibraryDetailDrawer.vue'
import BasisSourceFieldSettingModal from './components/BasisSourceFieldSettingModal.vue'

onMounted(() => {
  ensureQcLibraryDemoSeed()
})

const router = useRouter()
const { openTab } = useTabs()
const createPage = findCreatePageByListPath('/quality/qc-field-library')

const filters = reactive({
  status: undefined,
  type: undefined,
  code: '',
  name: '',
})
const filterFieldDefs = [
  { key: 'status', label: '状态', clearTo: undefined },
  { key: 'type', label: '指标类型', clearTo: undefined },
  { key: 'code', label: '指标编码', clearTo: '' },
  { key: 'name', label: '名称', clearTo: '' },
]
const appliedFilters = ref({ ...filters })
const pagination = reactive({ current: 1, pageSize: 10 })
const detailOpen = ref(false)
const detailRecord = ref(null)
const basisSettingOpen = ref(false)

const basisSourceCode = computed(() => {
  void businessRuleState.rules.basisSourceFieldCode
  return getBasisSourceFieldCode()
})

const basisSourceLabel = computed(() => {
  const code = basisSourceCode.value
  if (!code) return ''
  void qcFieldLibraryState.fields.length
  const hit = listQcLibraryFields().find((field) => field.code === code)
  return hit?.name ? `${hit.name}（${hit.code}）` : code
})

function isBasisSourceField(record) {
  return Boolean(record?.code) && record.code === basisSourceCode.value
}

const statusOpts = qcFieldLibraryStatusOptions.map((v) => ({ label: v, value: v }))
const typeOpts = qcFieldLibraryTypeOptions

const columns = [
  { title: '序号', key: 'index', width: 56, align: 'center', fixed: 'left' },
  { title: '状态', key: 'status', width: 148, fixed: 'left' },
  { title: '指标编码', dataIndex: 'code', width: 140, fixed: 'left' },
  { title: '名称', dataIndex: 'name', width: 140, ellipsis: true },
  { title: '字段类型', key: 'type', width: 110 },
  { title: '必填', key: 'required', width: 80, align: 'center' },
  { title: '单位', key: 'unit', width: 96 },
  { title: '合格标准', key: 'standard', width: 160, ellipsis: true },
  { title: '回写批次', key: 'writeBack', width: 120 },
  { title: '创建人', dataIndex: 'creator', width: 90 },
  { title: '创建时间', key: 'createdAt', dataIndex: 'createdAt', width: 150 },
  { title: '操作', key: 'action', width: 160, fixed: 'right' },
]

const filteredList = computed(() => {
  void qcFieldLibraryState.fields.length
  return listQcLibraryFields(appliedFilters.value)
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

function displayUnit(record) {
  if (!record?.withUnit && !record?.unit) return '—'
  const unit = String(record.unit || '').trim()
  if (!unit) return '—'
  return record.unitPosition === 'prefix' ? `${unit}（前）` : `${unit}（后）`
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
  filters.type = undefined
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
    title: `编辑检验项 ${record.code || record.name || ''}`.trim(),
    query: { id: record.id },
  })
}

function handleToggle(record) {
  const next = record.status === '启用' ? '停用' : '启用'
  Modal.confirm({
    title: '操作确认',
    content: `确定要${next}检验项「${record.name}」吗？`,
    onOk: () => {
      const res = toggleQcLibraryFieldStatus(record.id)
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
    content: `确定删除检验项「${record.name}」吗？已被模板引用的项无法删除。`,
    okType: 'danger',
    onOk: () => {
      const res = deleteQcLibraryField(record.id)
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
.qc-field-library-page {
  margin: -12px;
  padding: 12px;
  background: var(--page-bg, #f0f2f5);
  min-height: calc(100vh - 112px);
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
  color: #307068;
  cursor: pointer;
}

.code-link:hover {
  color: #4e8a82;
}

.status-tags {
  display: inline-flex;
  flex-wrap: nowrap;
  align-items: center;
  gap: 4px;
  white-space: nowrap;
}

.status-tags :deep(.ant-tag) {
  margin-inline-end: 0;
}

.basis-source-hint {
  color: #4e5969;
  font-size: 13px;
}
</style>
