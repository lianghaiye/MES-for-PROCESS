<template>
  <a-modal
    :open="open"
    title="选择备件"
    :width="modalWidth"
    :mask-closable="false"
    destroy-on-close
    class="select-spare-part-modal"
    @cancel="handleCancel"
  >
    <a-form :model="filters" layout="inline" class="filter-form horizontal-form">
      <a-row :gutter="[12, 8]" :wrap="false" align="middle" class="filter-row">
        <a-col :flex="'1 1 0'">
          <a-form-item label="关键词">
            <a-input
              v-model:value="filters.keyword"
              allow-clear
              size="small"
              placeholder="编码 / 名称 / 规格"
              @press-enter="handleSearch"
            />
          </a-form-item>
        </a-col>
        <a-col :flex="'1 1 0'">
          <a-form-item label="分类">
            <a-select
              v-model:value="filters.categoryId"
              allow-clear
              size="small"
              placeholder="全部"
              show-search
              option-filter-prop="label"
              :options="categoryOpts"
            />
          </a-form-item>
        </a-col>
        <a-col flex="none">
          <a-form-item class="filter-actions-item" :colon="false">
            <a-space>
              <a-button type="primary" size="small" @click="handleSearch">搜索</a-button>
              <a-button size="small" @click="handleReset">清空</a-button>
            </a-space>
          </a-form-item>
        </a-col>
      </a-row>
    </a-form>

    <div class="picker-body">
      <div class="table-panel">
        <a-table
          :columns="columns"
          :data-source="pagedList"
          row-key="id"
          size="small"
          bordered
          :pagination="false"
          :scroll="{ y: 360 }"
          :row-selection="rowSelection"
          :custom-row="customRow"
        >
          <template #bodyCell="{ column, record, index }">
            <template v-if="column.key === 'index'">{{ rowIndex(index) }}</template>
            <template v-else>{{ cell(record, column) }}</template>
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
          />
        </div>
      </div>

      <div class="selected-panel">
        <div class="selected-head">
          <span class="selected-title">已选 {{ selectedRows.length }} 项</span>
          <a-button
            v-if="selectedRows.length"
            type="link"
            size="small"
            class="clear-btn"
            @click="clearSelection"
          >
            清空
          </a-button>
        </div>
        <div v-if="selectedRows.length" class="selected-list">
          <div v-for="item in selectedRows" :key="item.id" class="selected-item">
            <div class="selected-item-main">
              <span class="selected-code">{{ item.code || '—' }}</span>
              <span class="selected-name" :title="item.name">{{ item.name || '—' }}</span>
            </div>
            <a-button type="text" size="small" class="remove-btn" @click="removeSelected(item.id)">
              <CloseOutlined />
            </a-button>
          </div>
        </div>
        <a-empty v-else :image="false" description="请从左侧选择" class="selected-empty" />
      </div>
    </div>

    <template #footer>
      <a-button @click="handleCancel">取消</a-button>
      <a-button type="primary" @click="handleConfirm">确定 ({{ selectedRows.length }})</a-button>
    </template>
  </a-modal>
</template>

<script>
export default { name: 'SelectSparePartModal' }
</script>

<script setup>
import { computed, reactive, ref, watch } from 'vue'
import { Modal } from 'ant-design-vue'
import { CloseOutlined } from '@ant-design/icons-vue'
import {
  equipmentSparePartState,
  getEquipmentSparePartById,
  listEquipmentSpareParts,
} from '@/store/equipmentSparePartStore'
import { listSpareCategorySelectOptions } from '@/store/equipmentSpareCategoryStore'

const props = defineProps({
  open: { type: Boolean, default: false },
  selectedIds: { type: Array, default: () => [] },
  /** 单选：一行消耗只选一个备件 */
  single: { type: Boolean, default: false },
})

const emit = defineEmits(['update:open', 'confirm'])

const modalWidth = 'min(1200px, 90vw)'
const filters = reactive({ keyword: '', categoryId: undefined })
const applied = ref({ keyword: '', categoryId: undefined })
const pagination = reactive({ current: 1, pageSize: 20 })
const selectedRowKeys = ref([])
const selectedRows = ref([])
const openedSnapshot = ref([])

const categoryOpts = computed(() => listSpareCategorySelectOptions())

const columns = [
  { title: '序号', key: 'index', width: 56, align: 'center' },
  { title: '备件编码', dataIndex: 'code', width: 110 },
  { title: '备件名称', dataIndex: 'name', ellipsis: true },
  { title: '规格型号', dataIndex: 'spec', width: 120, ellipsis: true },
  { title: '材质', dataIndex: 'material', width: 100, ellipsis: true },
  { title: '单位', dataIndex: 'unit', width: 72 },
  { title: '分类', dataIndex: 'category', width: 120 },
]

const filteredList = computed(() => {
  void equipmentSparePartState.parts.length
  const kw = String(applied.value.keyword || '')
    .trim()
    .toLowerCase()
  const categoryId = applied.value.categoryId
  return listEquipmentSpareParts({ status: '启用' }).filter((p) => {
    if (categoryId && p.categoryId !== categoryId) return false
    if (!kw) return true
    return `${p.code || ''} ${p.name || ''} ${p.spec || ''} ${p.material || ''} ${p.category || ''}`
      .toLowerCase()
      .includes(kw)
  })
})

const pagedList = computed(() => {
  const start = (pagination.current - 1) * pagination.pageSize
  return filteredList.value.slice(start, start + pagination.pageSize)
})

function syncSelectionFromKeys(keys, rows = []) {
  const map = new Map()
  selectedRows.value.forEach((r) => {
    if (r?.id) map.set(r.id, r)
  })
  ;(rows || []).forEach((r) => {
    if (r?.id) map.set(r.id, r)
  })
  keys.forEach((id) => {
    if (!map.has(id)) {
      const hit = getEquipmentSparePartById(id)
      if (hit) map.set(id, hit)
    }
  })
  selectedRowKeys.value = keys.filter(Boolean)
  selectedRows.value = keys.map((id) => map.get(id)).filter(Boolean)
}

const rowSelection = computed(() => ({
  type: props.single ? 'radio' : 'checkbox',
  selectedRowKeys: selectedRowKeys.value,
  preserveSelectedRowKeys: true,
  onChange: (keys, rows) => {
    if (props.single) {
      const key = keys[keys.length - 1]
      syncSelectionFromKeys(key ? [key] : [], rows)
      return
    }
    syncSelectionFromKeys(keys, rows)
  },
}))

function toggleRow(record) {
  const key = record.id
  if (props.single) {
    syncSelectionFromKeys([key], [record])
    return
  }
  if (selectedRowKeys.value.includes(key)) {
    syncSelectionFromKeys(
      selectedRowKeys.value.filter((k) => k !== key),
      [],
    )
  } else {
    syncSelectionFromKeys([...selectedRowKeys.value, key], [record])
  }
}

function customRow(record) {
  return {
    style: { cursor: 'pointer' },
    onClick: (e) => {
      const target = e.target
      if (
        target?.closest?.('.ant-checkbox-wrapper') ||
        target?.closest?.('.ant-checkbox') ||
        target?.closest?.('.ant-radio-wrapper') ||
        target?.closest?.('.ant-radio')
      ) {
        return
      }
      toggleRow(record)
    },
  }
}

function rowIndex(index) {
  return (pagination.current - 1) * pagination.pageSize + index + 1
}

function cell(record, column) {
  const v = record[column.dataIndex]
  return v != null && String(v).trim() !== '' ? v : '—'
}

function removeSelected(id) {
  syncSelectionFromKeys(
    selectedRowKeys.value.filter((k) => k !== id),
    [],
  )
}

function clearSelection() {
  selectedRowKeys.value = []
  selectedRows.value = []
}

function handleSearch() {
  applied.value = { ...filters }
  pagination.current = 1
}

function handleReset() {
  filters.keyword = ''
  filters.categoryId = undefined
  handleSearch()
}

function sameIds(a = [], b = []) {
  if (a.length !== b.length) return false
  const set = new Set(a)
  return b.every((id) => set.has(id))
}

function closeModal() {
  emit('update:open', false)
}

function handleCancel() {
  if (sameIds(selectedRowKeys.value, openedSnapshot.value)) {
    closeModal()
    return
  }
  Modal.confirm({
    title: '放弃选择？',
    content: `已选择 ${selectedRowKeys.value.length} 项，确认放弃？`,
    onOk: () => closeModal(),
  })
}

function handleConfirm() {
  emit(
    'confirm',
    selectedRows.value.map((r) => r.id),
    selectedRows.value.slice(),
  )
  closeModal()
}

watch(
  () => props.open,
  (val) => {
    if (!val) return
    const ids = (props.selectedIds || []).filter(Boolean)
    openedSnapshot.value = [...ids]
    syncSelectionFromKeys(ids, [])
    handleReset()
  },
)
</script>

<style lang="less" scoped>
.filter-form {
  margin-bottom: 12px;
}

.filter-row {
  width: 100%;
  flex-wrap: nowrap;
}

.filter-actions-item {
  margin-bottom: 0;
  margin-inline-end: 0;
}

.picker-body {
  display: flex;
  gap: 12px;
  min-height: 420px;
}

.table-panel {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
}

.table-pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 8px;
}

.selected-panel {
  width: 260px;
  flex-shrink: 0;
  border: 1px solid #e5e6eb;
  border-radius: 8px;
  padding: 12px;
  background: #fff;
  display: flex;
  flex-direction: column;
}

.selected-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 8px;
}

.selected-title {
  font-weight: 600;
  color: #1f2329;
}

.clear-btn {
  padding: 0;
}

.selected-list {
  flex: 1;
  overflow: auto;
}

.selected-item {
  display: flex;
  align-items: flex-start;
  gap: 4px;
  padding: 8px 0;
  border-bottom: 1px solid #f0f0f0;
}

.selected-item-main {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.selected-code {
  font-weight: 600;
  color: #1f2329;
}

.selected-name {
  font-size: 12px;
  color: #4e5969;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.remove-btn {
  color: #86909c;
}

.selected-empty {
  margin-top: 48px;
}
</style>
