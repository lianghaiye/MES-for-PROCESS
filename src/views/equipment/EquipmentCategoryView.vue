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
                  placeholder="编码/名称"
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
      <a-space>
        <a-button type="primary" size="small" @click="openCreate()">
          <PlusOutlined />
          新增分类
        </a-button>
        <a-button size="small" @click="importOpen = true">导入</a-button>
      </a-space>
    </div>

    <div class="table-card">
      <a-table
        :columns="columns"
        :data-source="list"
        row-key="id"
        size="small"
        bordered
        :pagination="{ pageSize: 20, size: 'small', showTotal: (t) => `共 ${t} 条` }"
      >
        <template #bodyCell="{ column, record, index }">
          <template v-if="column.key === 'index'">{{ index + 1 }}</template>
          <template v-else-if="column.key === 'code'">
            <a class="link-code" @click.prevent="openDetail(record)">{{ record.code || '—' }}</a>
          </template>
          <template v-else-if="column.key === 'name'">
            <a-space :size="6">
              <span>{{ record.name || '—' }}</span>
              <a-tag v-if="record.isSystem" color="blue">系统</a-tag>
            </a-space>
          </template>
          <template v-else-if="column.key === 'level'">
            {{ record.level === 1 ? '一级分类' : '二级分类' }}
          </template>
          <template v-else-if="column.key === 'parent'">
            {{ parentName(record.parentId) }}
          </template>
          <template v-else-if="column.key === 'deviceCount'">
            {{ countDevicesByCategoryName(record.name) }}
          </template>
          <template v-else-if="column.key === 'action'">
            <a-space :size="0">
              <a-button
                v-if="record.level === 1"
                type="link"
                size="small"
                @click="openCreate(record.id)"
              >
                子分类
              </a-button>
              <a-button v-if="!record.isSystem" type="link" size="small" @click="openEdit(record)">
                编辑
              </a-button>
              <a-button
                v-if="!record.isSystem"
                type="link"
                size="small"
                danger
                @click="handleDelete(record)"
              >
                删除
              </a-button>
              <span v-if="record.isSystem && record.level !== 1" class="action-muted">—</span>
            </a-space>
          </template>
          <template v-else>
            {{ cell(record, column) }}
          </template>
        </template>
      </a-table>
    </div>

    <CategoryFormModal
      v-model:open="modalOpen"
      :record="editRecord"
      :default-parent-id="defaultParentId"
      @saved="tick++"
    />
    <EquipmentImportModal v-model:open="importOpen" kind="categories" @imported="tick++" />
  </div>
</template>

<script setup>
import { computed, reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import { Modal, message } from 'ant-design-vue'
import { PlusOutlined } from '@ant-design/icons-vue'
import { useTabs } from '@/composables/useTabs'
import ListFilterBar from '@/components/ListFilterBar.vue'
import ListFilterFields from '@/components/ListFilterFields.vue'
import ListFilterSettingModal from '@/components/ListFilterSettingModal.vue'
import { useListFilterSettings } from '@/composables/useListFilterSettings'
import {
  countDevicesByCategoryName,
  deleteCategory,
  equipmentState,
  listCategories,
} from '@/store/equipmentStore'
import CategoryFormModal from './components/CategoryFormModal.vue'
import EquipmentImportModal from './components/EquipmentImportModal.vue'

const router = useRouter()
const { openTab } = useTabs()

const filters = reactive({ keyword: '' })

/** 设备分类列表搜索条件元数据 */
const filterFieldDefs = [{ key: 'keyword', label: '关键字', defaultVisible: true, clearTo: '' }]

const {
  filterSettings,
  filterSettingOpen,
  defaultFilterSettings,
  visibleFilterKeys,
  visibleFilterCount,
  applyFilterSettings,
  openFilterSetting,
} = useListFilterSettings('equipment-category-list-filter-v1', filterFieldDefs, { filters })

const applied = ref({ ...filters })
const tick = ref(0)
const modalOpen = ref(false)
const editRecord = ref(null)
const defaultParentId = ref('')
const importOpen = ref(false)

const columns = [
  { title: '序号', key: 'index', width: 56, align: 'center' },
  { title: '分类编码', dataIndex: 'code', key: 'code', width: 120 },
  { title: '分类名称', dataIndex: 'name', key: 'name', width: 160 },
  { title: '层级', key: 'level', width: 100 },
  { title: '上级', key: 'parent', width: 140 },
  { title: '设备数', key: 'deviceCount', width: 90, align: 'center' },
  { title: '备注', dataIndex: 'remark', ellipsis: true },
  { title: '创建人', dataIndex: 'creator', width: 90 },
  { title: '创建时间', dataIndex: 'createdAt', width: 160 },
  { title: '更新人', dataIndex: 'updater', width: 90 },
  { title: '更新时间', dataIndex: 'updatedAt', width: 160 },
  { title: '操作', key: 'action', width: 180, fixed: 'right' },
]

const list = computed(() => {
  void tick.value
  void equipmentState.categories.length
  return listCategories(applied.value)
})

function parentName(parentId) {
  if (!parentId) return '—'
  const p = equipmentState.categories.find((c) => c.id === parentId)
  return p?.name || '—'
}

function cell(record, column) {
  const v = record[column.dataIndex]
  return v != null && String(v).trim() !== '' ? v : '—'
}

function handleSearch() {
  applied.value = { ...filters }
}

function handleReset() {
  filters.keyword = ''
  handleSearch()
}

function openCreate(parentId = '') {
  editRecord.value = null
  defaultParentId.value = parentId || ''
  modalOpen.value = true
}

function openDetail(record) {
  if (!record?.id) return
  const path = `/equipment/categories/${record.id}`
  openTab(path, `分类 ${record.code || record.name || ''}`.trim())
  router.push({ name: 'equipment-categories-detail', params: { id: record.id } })
}

function openEdit(record) {
  if (record?.isSystem) {
    message.warning('系统分类不可修改')
    return
  }
  editRecord.value = { ...record }
  defaultParentId.value = ''
  modalOpen.value = true
}

function handleDelete(record) {
  if (record?.isSystem) {
    message.warning('系统分类不可删除')
    return
  }
  Modal.confirm({
    title: '确认删除该分类？',
    content: `${record.code} ${record.name}`,
    okText: '删除',
    okType: 'danger',
    onOk() {
      const res = deleteCategory(record.id)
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

.link-code {
  color: #1677ff;
  cursor: pointer;
}

.action-muted {
  color: #c9cdd4;
  font-size: 12px;
  padding: 0 8px;
}
</style>
