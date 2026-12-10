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
            <template #category>
              <a-form-item label="适用分类">
                <a-select
                  v-model:value="filters.category"
                  allow-clear
                  size="small"
                  placeholder="全部"
                  :options="categoryOptions"
                  style="width: 100%"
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
        <a-button type="primary" size="small" @click="openCreate">
          <PlusOutlined />
          新建保养方案
        </a-button>
        <a-button size="small" :loading="genLoading" @click="handleGenerate"
          >按方案生成工单</a-button
        >
      </a-space>
    </div>

    <div class="table-card">
      <a-table
        :columns="columns"
        :data-source="list"
        row-key="id"
        size="small"
        bordered
        :pagination="{ pageSize: 10, size: 'small', showTotal: (t) => `共 ${t} 条` }"
      >
        <template #bodyCell="{ column, record, index }">
          <template v-if="column.key === 'index'">{{ index + 1 }}</template>
          <template v-else-if="column.key === 'cycle'">每 {{ record.cycleDays }} 天</template>
          <template v-else-if="column.key === 'itemCount'">
            {{ (record.itemIds || []).length }}
          </template>
          <template v-else-if="column.key === 'needStop'">
            {{ record.needStop ? '是' : '否' }}
          </template>
          <template v-else-if="column.key === 'enabled'">
            <a-tag :color="record.enabled ? 'success' : 'default'">
              {{ record.enabled ? '启用' : '停用' }}
            </a-tag>
          </template>
          <template v-else-if="column.key === 'action'">
            <a-space :size="0">
              <a-button type="link" size="small" @click="openEdit(record)">编辑</a-button>
              <a-button type="link" size="small" danger @click="handleDelete(record)"
                >删除</a-button
              >
            </a-space>
          </template>
          <template v-else>
            {{ cell(record, column) }}
          </template>
        </template>
      </a-table>
    </div>

    <MaintainPlanFormModal v-model:open="modalOpen" :record="editRecord" @saved="tick++" />
  </div>
</template>

<script setup>
import { computed, reactive, ref } from 'vue'
import { Modal, message } from 'ant-design-vue'
import { PlusOutlined } from '@ant-design/icons-vue'
import ListFilterBar from '@/components/ListFilterBar.vue'
import ListFilterFields from '@/components/ListFilterFields.vue'
import ListFilterSettingModal from '@/components/ListFilterSettingModal.vue'
import { useListFilterSettings } from '@/composables/useListFilterSettings'
import {
  deleteMaintainPlan,
  equipmentState,
  generateMaintainOrdersFromPlans,
  listCategorySelectOptions,
  listMaintainPlans,
} from '@/store/equipmentStore'
import MaintainPlanFormModal from './components/MaintainPlanFormModal.vue'

const filters = reactive({ keyword: '', category: undefined })

/** 保养方案列表搜索条件元数据 */
const filterFieldDefs = [
  { key: 'keyword', label: '关键字', defaultVisible: true, clearTo: '' },
  { key: 'category', label: '适用分类', defaultVisible: true, clearTo: undefined },
]

const {
  filterSettings,
  filterSettingOpen,
  defaultFilterSettings,
  visibleFilterKeys,
  visibleFilterCount,
  applyFilterSettings,
  openFilterSetting,
} = useListFilterSettings('equipment-maintain-plan-list-filter-v1', filterFieldDefs, { filters })

const applied = ref({ ...filters })
const tick = ref(0)
const modalOpen = ref(false)
const editRecord = ref(null)
const genLoading = ref(false)

const categoryOptions = computed(() => listCategorySelectOptions())

const columns = [
  { title: '序号', key: 'index', width: 56, align: 'center' },
  { title: '方案编码', dataIndex: 'code', width: 120 },
  { title: '方案名称', dataIndex: 'name', width: 180 },
  { title: '适用分类', dataIndex: 'category', width: 120 },
  { title: '周期', key: 'cycle', width: 100 },
  { title: '提前天数', dataIndex: 'leadDays', width: 90, align: 'right' },
  { title: '保养项数', key: 'itemCount', width: 90, align: 'center' },
  { title: '需停机', key: 'needStop', width: 80 },
  { title: '状态', key: 'enabled', width: 80 },
  { title: '操作', key: 'action', width: 120 },
]

const list = computed(() => {
  void tick.value
  void equipmentState.maintainPlans.length
  return listMaintainPlans(applied.value)
})

function cell(record, column) {
  const v = record[column.dataIndex]
  return v != null && String(v).trim() !== '' ? v : '—'
}

function handleSearch() {
  applied.value = { ...filters }
}
function handleReset() {
  filters.keyword = ''
  filters.category = undefined
  handleSearch()
}
function openCreate() {
  editRecord.value = null
  modalOpen.value = true
}
function openEdit(record) {
  editRecord.value = { ...record }
  modalOpen.value = true
}
function handleDelete(record) {
  Modal.confirm({
    title: '确认删除该保养方案？',
    content: `${record.code} ${record.name}`,
    okText: '删除',
    okType: 'danger',
    onOk() {
      const res = deleteMaintainPlan(record.id)
      if (!res.ok) {
        message.warning(res.message)
        return
      }
      message.success('已删除')
      tick.value += 1
    },
  })
}

function handleGenerate() {
  genLoading.value = true
  try {
    const res = generateMaintainOrdersFromPlans()
    message.success(`已生成 ${res.created || 0} 张保养工单（${res.lineCreated || 0} 台设备）`)
    tick.value += 1
  } finally {
    genLoading.value = false
  }
}
</script>

<style lang="less" scoped>
@import './equipment-page.less';
</style>
