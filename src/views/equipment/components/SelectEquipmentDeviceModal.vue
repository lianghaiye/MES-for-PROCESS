<template>
  <a-modal
    :open="open"
    :title="title"
    :width="modalWidth"
    :mask-closable="false"
    destroy-on-close
    class="select-equipment-device-modal"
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
              placeholder="编码 / 名称"
              @press-enter="handleSearch"
            />
          </a-form-item>
        </a-col>
        <a-col :flex="'1 1 0'">
          <a-form-item label="分类">
            <a-select
              v-model:value="filters.category"
              allow-clear
              size="small"
              placeholder="全部"
              show-search
              option-filter-prop="label"
              :options="categoryOpts"
            />
          </a-form-item>
        </a-col>
        <a-col :flex="'1 1 0'">
          <a-form-item label="状态">
            <a-select
              v-model:value="filters.status"
              allow-clear
              size="small"
              placeholder="全部"
              :options="statusOpts"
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
            <template v-else-if="column.key === 'status'">
              <a-tag>{{ record.status || '—' }}</a-tag>
            </template>
            <template v-else>
              {{ cell(record, column) }}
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
export default { name: 'SelectEquipmentDeviceModal' }
</script>

<script setup>
/**
 * 设备多选弹窗：搜索 + 左表右已选（对齐选择器弹窗规范）
 */
import { computed, reactive, ref, watch } from 'vue'
import { Modal } from 'ant-design-vue'
import { CloseOutlined } from '@ant-design/icons-vue'
import { EQUIPMENT_STATUS, EQUIPMENT_STATUS_OPTIONS } from '@/mock/equipmentSeed'
import { equipmentState, getDeviceById, listCategorySelectOptions } from '@/store/equipmentStore'

const props = defineProps({
  open: { type: Boolean, default: false },
  title: { type: String, default: '选择适用设备' },
  /** 已选设备 id */
  selectedIds: { type: Array, default: () => [] },
  /** 是否排除报废（默认排除；已选报废仍可回显） */
  excludeScrapped: { type: Boolean, default: true },
  /** 不出现在可选列表中的设备，例如当前主设备 */
  excludeIds: { type: Array, default: () => [] },
  /** 单选：站点只选一台设备 */
  single: { type: Boolean, default: false },
})

const emit = defineEmits(['update:open', 'confirm'])

const modalWidth = 'min(1200px, 90vw)'
const filters = reactive({ keyword: '', category: undefined, status: undefined })
const applied = ref({ keyword: '', category: undefined, status: undefined })
const pagination = reactive({ current: 1, pageSize: 20 })
const selectedRowKeys = ref([])
const selectedRows = ref([])
const openedSnapshot = ref([])

const categoryOpts = computed(() => listCategorySelectOptions())
const statusOpts = EQUIPMENT_STATUS_OPTIONS

const columns = [
  { title: '序号', key: 'index', width: 56, align: 'center' },
  { title: '设备编码', dataIndex: 'code', width: 120 },
  { title: '设备名称', dataIndex: 'name', ellipsis: true },
  { title: '分类', dataIndex: 'category', width: 120, ellipsis: true },
  { title: '状态', key: 'status', width: 88 },
]

const filteredList = computed(() => {
  void equipmentState.devices.length
  const kw = String(applied.value.keyword || '')
    .trim()
    .toLowerCase()
  const category = applied.value.category
  const status = applied.value.status
  const selectedSet = new Set(selectedRowKeys.value)
  const excludeSet = new Set((props.excludeIds || []).filter(Boolean))
  return (equipmentState.devices || []).filter((d) => {
    if (excludeSet.has(d.id) && !selectedSet.has(d.id)) return false
    if (d.archived && !selectedSet.has(d.id)) return false
    if (props.excludeScrapped && d.status === EQUIPMENT_STATUS.SCRAPPED && !selectedSet.has(d.id)) {
      return false
    }
    if (category && d.category !== category) return false
    if (status && d.status !== status) return false
    if (kw) {
      const hay = `${d.code || ''} ${d.name || ''} ${d.serialNo || ''}`.toLowerCase()
      if (!hay.includes(kw)) return false
    }
    return true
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
      const hit = getDeviceById(id)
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
  getCheckboxProps: (record) => ({
    disabled:
      Boolean(record.archived) ||
      (props.excludeScrapped && record.status === EQUIPMENT_STATUS.SCRAPPED),
  }),
}))

function rowLocked(record) {
  return (
    Boolean(record?.archived) ||
    (props.excludeScrapped && record.status === EQUIPMENT_STATUS.SCRAPPED)
  )
}

function toggleRow(record) {
  if (rowLocked(record)) return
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
  const disabled = rowLocked(record)
  return {
    style: { cursor: disabled ? 'not-allowed' : 'pointer' },
    onClick: (e) => {
      const target = e.target
      if (
        target?.closest?.('.ant-checkbox-wrapper') ||
        target?.closest?.('.ant-checkbox') ||
        target?.closest?.('.ant-radio-wrapper') ||
        target?.closest?.('.ant-radio')
      )
        return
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
  filters.category = undefined
  filters.status = undefined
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
    const ids = (props.selectedIds || []).filter(Boolean).slice(0, props.single ? 1 : undefined)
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
  margin-inline-end: 0;

  :deep(.ant-form-item-control-input-content) {
    display: flex;
  }
}

.picker-body {
  display: flex;
  gap: 12px;
  height: 480px;
  max-height: calc(80vh - 200px);
  min-height: 400px;
}

.table-panel {
  flex: 1;
  min-width: 0;
  min-height: 0;
  display: flex;
  flex-direction: column;
}

.table-pagination {
  margin-top: 12px;
  display: flex;
  justify-content: flex-end;
  flex-shrink: 0;
}

.selected-panel {
  width: 26%;
  min-width: 200px;
  max-width: 280px;
  flex-shrink: 0;
  height: 100%;
  min-height: 0;
  border: 1px solid #f0f0f0;
  border-radius: 4px;
  display: flex;
  flex-direction: column;
  background: #fafafa;
  overflow: hidden;
}

.selected-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 10px 12px;
  border-bottom: 1px solid #f0f0f0;
  background: #fff;
  flex-shrink: 0;
}

.selected-title {
  font-weight: 600;
  font-size: 13px;
  color: #333;
}

.clear-btn {
  padding: 0;
  height: auto;
}

.selected-list {
  flex: 1;
  min-height: 0;
  overflow-x: hidden;
  overflow-y: auto;
  padding: 8px;
}

.selected-item {
  display: flex;
  align-items: flex-start;
  gap: 4px;
  padding: 6px 8px;
  margin-bottom: 6px;
  background: #fff;
  border: 1px solid #f0f0f0;
  border-radius: 4px;
}

.selected-item-main {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.selected-code {
  font-size: 12px;
  color: rgba(0, 0, 0, 0.45);
}

.selected-name {
  font-size: 13px;
  color: rgba(0, 0, 0, 0.88);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.remove-btn {
  flex-shrink: 0;
  color: rgba(0, 0, 0, 0.45);
}

.selected-empty {
  margin-top: 48px;
}
</style>
