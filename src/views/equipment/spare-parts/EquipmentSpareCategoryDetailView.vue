<template>
  <div class="eq-spare-category-detail-page">
    <a-spin :spinning="loading">
      <a-empty v-if="!loading && !record" description="分类不存在或已删除" />
      <template v-else-if="record">
        <div class="detail-sticky-bar">
          <div class="page-header">
            <div class="header-left">
              <a-button type="text" size="small" @click="handleBack">
                <ArrowLeftOutlined />
              </a-button>
              <span class="order-no">{{ record.code || '—' }}</span>
              <span v-if="record.name" class="category-name">{{ record.name }}</span>
              <a-tag>{{ levelLabel }}</a-tag>
            </div>
            <a-space :size="8">
              <a-button v-if="record.level === 1" size="small" @click="openCreateChild">
                子分类
              </a-button>
              <a-button type="primary" size="small" @click="openEdit">编辑</a-button>
              <a-button size="small" @click="handleBack">返回列表</a-button>
            </a-space>
          </div>
          <div class="detail-tabs-wrap">
            <a-tabs
              v-model:active-key="activeTab"
              class="detail-tabs detail-tabs-pill detail-tabs-pill--nav-only"
            >
              <a-tab-pane key="basic" tab="基本信息" />
              <a-tab-pane key="logs" :tab="`操作日志 (${operationLogCount})`" />
            </a-tabs>
          </div>
        </div>

        <div class="tab-body">
          <template v-if="activeTab === 'basic'">
            <DetailSectionCard title="基本信息">
              <DetailInfoGrid :meta-items="metaItems" :fields="basicFields" flush />
            </DetailSectionCard>

            <DetailSectionCard v-if="record.level === 1" :title="`子分类 (${children.length})`">
              <a-table
                class="detail-sub-table"
                :columns="childColumns"
                :data-source="children"
                row-key="id"
                size="small"
                bordered
                :pagination="false"
                :locale="{ emptyText: '暂无子分类' }"
              >
                <template #bodyCell="{ column, record: row, index }">
                  <template v-if="column.key === 'index'">{{ index + 1 }}</template>
                  <template v-else-if="column.key === 'code'">
                    <a class="link-code" @click.prevent="openChildDetail(row)">{{
                      row.code || '—'
                    }}</a>
                  </template>
                  <template v-else-if="column.key === 'partCount'">
                    {{ countSparePartsByCategoryName(row.name) }}
                  </template>
                  <template v-else>
                    {{ display(row[column.dataIndex]) }}
                  </template>
                </template>
              </a-table>
            </DetailSectionCard>
          </template>
          <EquipmentOperationLogCard v-else :record="record" title="操作日志" />
        </div>
      </template>
    </a-spin>

    <SpareCategoryFormModal
      v-model:open="editOpen"
      :record="editRecord"
      :default-parent-id="defaultParentId"
      @saved="onSaved"
    />
  </div>
</template>

<script>
export default { name: 'EquipmentSpareCategoryDetailView' }
</script>

<script setup>
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ArrowLeftOutlined } from '@ant-design/icons-vue'
import DetailSectionCard from '@/components/DetailSectionCard.vue'
import DetailInfoGrid from '@/views/product-process/components/DetailInfoGrid.vue'
import EquipmentOperationLogCard from '@/views/equipment/components/EquipmentOperationLogCard.vue'
import { ensureEquipmentTemplateOperationLogs } from '@/utils/equipmentTemplateOperationLog'
import { useTabs } from '@/composables/useTabs'
import {
  countSparePartsByCategoryName,
  equipmentSpareCategoryState,
  getSpareCategoryById,
  listChildSpareCategories,
} from '@/store/equipmentSpareCategoryStore'
import SpareCategoryFormModal from './components/SpareCategoryFormModal.vue'

const LIST_PATH = '/equipment/spare-categories'
const route = useRoute()
const router = useRouter()
const { openTab, closeTab } = useTabs()

const loading = ref(false)
const activeTab = ref('basic')
const operationLogCount = computed(() => ensureEquipmentTemplateOperationLogs(record.value).length)
const record = ref(null)
const editOpen = ref(false)
const editRecord = ref(null)
const defaultParentId = ref('')
const tick = ref(0)

const levelLabel = computed(() => (record.value?.level === 2 ? '二级分类' : '一级分类'))

const parentName = computed(() => {
  const parentId = record.value?.parentId
  if (!parentId) return '—'
  const p = equipmentSpareCategoryState.categories.find((c) => c.id === parentId)
  return p?.name || '—'
})

const children = computed(() => {
  void tick.value
  if (!record.value?.id || record.value.level !== 1) return []
  return listChildSpareCategories(record.value.id)
})

const metaItems = computed(() => {
  const row = record.value
  if (!row) return []
  return [
    { key: 'creator', label: '创建人', value: display(row.creator) },
    { key: 'createdAt', label: '创建时间', value: display(row.createdAt) },
    { key: 'updater', label: '更新人', value: display(row.updater) },
    { key: 'updatedAt', label: '更新时间', value: display(row.updatedAt) },
  ]
})

const basicFields = computed(() => {
  const row = record.value
  if (!row) return []
  return [
    { key: 'code', label: '分类编码', value: display(row.code) },
    { key: 'name', label: '分类名称', value: display(row.name) },
    { key: 'level', label: '层级', value: levelLabel.value },
    { key: 'parent', label: '上级分类', value: parentName.value },
    {
      key: 'partCount',
      label: '备件数',
      value: String(countSparePartsByCategoryName(row.name)),
    },
    { key: 'remark', label: '备注', value: display(row.remark), fullRow: true },
  ]
})

const childColumns = [
  { title: '序号', key: 'index', width: 56, align: 'center' },
  { title: '分类编码', key: 'code', dataIndex: 'code', width: 120 },
  { title: '分类名称', dataIndex: 'name', width: 160 },
  { title: '备件数', key: 'partCount', width: 90, align: 'center' },
  { title: '备注', dataIndex: 'remark', ellipsis: true },
]

function display(v) {
  return v != null && String(v).trim() !== '' ? String(v) : '—'
}

function loadRecord() {
  if (route.name !== 'equipment-spare-categories-detail') return
  loading.value = true
  try {
    const id = String(route.params.id || '').trim()
    record.value = id ? getSpareCategoryById(id) : null
    tick.value += 1
  } finally {
    loading.value = false
  }
}

function handleBack() {
  closeTab?.(route.fullPath)
  router.push(LIST_PATH)
}

function openEdit() {
  if (!record.value?.id) return
  editRecord.value = { ...record.value }
  defaultParentId.value = ''
  editOpen.value = true
}

function openCreateChild() {
  if (!record.value?.id) return
  editRecord.value = null
  defaultParentId.value = record.value.id
  editOpen.value = true
}

function openChildDetail(row) {
  if (!row?.id) return
  const path = `/equipment/spare-categories/${row.id}`
  openTab(path, `备件分类 ${row.code || row.name || ''}`.trim())
  router.push({ name: 'equipment-spare-categories-detail', params: { id: row.id } })
}

function onSaved() {
  loadRecord()
}

onMounted(loadRecord)
watch(
  () => [route.name, route.params.id],
  () => loadRecord(),
)
</script>

<style lang="less" scoped>
.eq-spare-category-detail-page {
  margin: -12px;
  padding: 12px;
  height: calc(var(--vh-z, 100vh) - 112px);
  max-height: calc(var(--vh-z, 100vh) - 112px);
  min-height: 0;
  background: var(--page-bg, #f0f2f5);
  display: flex;
  flex-direction: column;
  overflow: hidden;
  box-sizing: border-box;

  :deep(.ant-spin-nested-loading),
  :deep(.ant-spin-container) {
    flex: 1;
    min-height: 0;
    height: 100%;
    display: flex;
    flex-direction: column;
  }
}

.detail-sticky-bar {
  flex-shrink: 0;
  position: sticky;
  top: 0;
  z-index: 30;
  background: var(--page-bg, #f0f2f5);
}

.page-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  height: 48px;
  min-height: 48px;
  padding: 0 16px;
  box-sizing: border-box;
  background: #fff;
  border-bottom: 1px solid #f0f0f0;
}

.header-left {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.order-no {
  font-size: 16px;
  font-weight: 600;
  color: rgba(0, 0, 0, 0.88);
}

.category-name {
  font-size: 14px;
  color: rgba(0, 0, 0, 0.65);
}

.tab-body {
  flex: 1;
  min-height: 0;
  padding: 8px 12px 16px;
  overflow: auto;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.detail-sub-table {
  margin-top: 4px;
}

.link-code {
  color: #1677ff;
  cursor: pointer;
}
</style>
