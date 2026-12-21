<template>
  <div class="list-page position-page">
    <div class="filter-card">
      <a-form :model="filters" layout="inline" class="filter-form horizontal-form">
        <ListFilterBar
          storage-key="position-filter-v1"
          :field-defs="filterFieldDefs"
          :filters="filters"
          @search="handleSearch"
          @reset="handleReset"
        >
          <template #keyword>
            <a-form-item label="关键词">
              <a-input
                v-model:value="filters.keyword"
                allow-clear
                size="small"
                placeholder="编码/名称"
              />
            </a-form-item>
          </template>
          <template #status>
            <a-form-item label="状态">
              <a-select
                v-model:value="filters.status"
                allow-clear
                size="small"
                placeholder="全部"
                :options="statusOptions"
              />
            </a-form-item>
          </template>
        </ListFilterBar>
      </a-form>
    </div>

    <div class="toolbar-row">
      <a-button type="primary" size="small" @click="openCreate">新增岗位</a-button>
      <span class="hint">工序默认执行、产线工段、指令下发都从这里取启用中的岗位</span>
    </div>

    <div class="table-card">
      <a-table
        :columns="columns"
        :data-source="filteredList"
        row-key="id"
        size="small"
        :pagination="{
          pageSize: 20,
          size: 'small',
          showSizeChanger: true,
          showTotal: (n) => `共 ${n} 条`,
        }"
        :scroll="{ x: 880 }"
      >
        <template #bodyCell="{ column, record, index }">
          <template v-if="column.key === 'index'">{{ index + 1 }}</template>
          <template v-else-if="column.key === 'remark'">{{ record.remark || '—' }}</template>
          <template v-else-if="column.key === 'status'">
            <a-tag :color="record.status === '启用' ? 'success' : 'default'">{{
              record.status
            }}</a-tag>
          </template>
          <template v-else-if="column.key === 'action'">
            <a-space :size="8">
              <a class="link" @click="openEdit(record)">编辑</a>
              <a class="link" @click="toggleStatus(record)">
                {{ record.status === '启用' ? '停用' : '启用' }}
              </a>
              <a class="link danger" @click="handleDelete(record)">删除</a>
            </a-space>
          </template>
        </template>
      </a-table>
    </div>

    <PositionFormModal v-model:open="modalOpen" :record="editRecord" />
  </div>
</template>

<script setup>
import { computed, reactive, ref } from 'vue'
import { Modal, message } from 'ant-design-vue'
import ListFilterBar from '@/components/ListFilterBar.vue'
import PositionFormModal from './components/PositionFormModal.vue'
import {
  POSITION_STATUS,
  deletePosition,
  listPositions,
  positionState,
  setPositionStatus,
} from '@/store/positionStore'

const filters = reactive({ keyword: '', status: undefined })
const filterFieldDefs = [
  { key: 'keyword', label: '关键词', clearTo: '' },
  { key: 'status', label: '状态', clearTo: undefined },
]
const applied = reactive({ keyword: '', status: undefined })
const modalOpen = ref(false)
const editRecord = ref(null)
const statusOptions = [
  { label: '启用', value: POSITION_STATUS.ENABLED },
  { label: '停用', value: POSITION_STATUS.DISABLED },
]
const columns = [
  { title: '序号', key: 'index', width: 64, align: 'center' },
  { title: '编码', dataIndex: 'code', width: 110 },
  { title: '岗位名称', dataIndex: 'name', width: 140 },
  { title: '备注', key: 'remark', dataIndex: 'remark' },
  { title: '状态', key: 'status', width: 90 },
  { title: '更新', dataIndex: 'updatedAt', width: 110 },
  { title: '操作', key: 'action', width: 180, fixed: 'right' },
]

const filteredList = computed(() => {
  void positionState.positions
  const keyword = applied.keyword.trim().toLowerCase()
  return listPositions().filter((row) => {
    if (keyword && !`${row.name} ${row.code}`.toLowerCase().includes(keyword)) return false
    if (applied.status && row.status !== applied.status) return false
    return true
  })
})

function handleSearch() {
  applied.keyword = filters.keyword
  applied.status = filters.status
}

function handleReset() {
  filters.keyword = ''
  filters.status = undefined
  handleSearch()
}

function openCreate() {
  editRecord.value = null
  modalOpen.value = true
}

function openEdit(record) {
  editRecord.value = record
  modalOpen.value = true
}

function toggleStatus(record) {
  const next =
    record.status === POSITION_STATUS.ENABLED ? POSITION_STATUS.DISABLED : POSITION_STATUS.ENABLED
  const result = setPositionStatus(record.id, next)
  if (!result.ok) {
    message.warning(result.message)
    return
  }
  message.success(`已${next}`)
}

function handleDelete(record) {
  Modal.confirm({
    title: '删除岗位',
    content: `删除「${record.name}」后，新的工序、产线、指令不能再选它。已被引用的岗位不能删除，可先停用。`,
    okText: '删除',
    okType: 'danger',
    cancelText: '取消',
    onOk() {
      const result = deletePosition(record.id)
      if (!result.ok) {
        message.warning(result.message)
        return Promise.reject(new Error(result.message))
      }
      message.success('已删除')
      return undefined
    },
  })
}
</script>

<style scoped lang="less">
.position-page {
  margin: -12px;
  padding: 12px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.filter-card,
.toolbar-row,
.table-card {
  background: #fff;
  border-radius: 8px;
  padding: 12px;
}
.toolbar-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  min-height: 48px;
}
.hint {
  font-size: 13px;
  color: #86909c;
}
.link {
  color: #1677ff;
  cursor: pointer;
  &.danger {
    color: #ff4d4f;
  }
}
</style>
