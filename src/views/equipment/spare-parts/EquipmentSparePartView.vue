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
            <template #status>
              <a-form-item label="状态">
                <a-select
                  v-model:value="filters.status"
                  allow-clear
                  size="small"
                  placeholder="全部"
                  style="width: 100%"
                  :options="statusOpts"
                />
              </a-form-item>
            </template>
            <template #code>
              <a-form-item label="备件编码">
                <a-input v-model:value="filters.code" allow-clear size="small" placeholder="模糊" />
              </a-form-item>
            </template>
            <template #name>
              <a-form-item label="备件名称">
                <a-input v-model:value="filters.name" allow-clear size="small" placeholder="模糊" />
              </a-form-item>
            </template>
            <template #category>
              <a-form-item label="备件类型">
                <a-input
                  v-model:value="filters.category"
                  allow-clear
                  size="small"
                  placeholder="模糊"
                />
              </a-form-item>
            </template>
            <template #spec>
              <a-form-item label="规格型号">
                <a-input v-model:value="filters.spec" allow-clear size="small" placeholder="模糊" />
              </a-form-item>
            </template>
            <template #material>
              <a-form-item label="材质">
                <a-input
                  v-model:value="filters.material"
                  allow-clear
                  size="small"
                  placeholder="模糊"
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
          新增备件
        </a-button>
      </a-space>
      <TableColumnSettingButton @click="columnDrawerOpen = true" />
    </div>

    <a-tabs v-model:active-key="listTab" size="small" class="list-status-tabs">
      <a-tab-pane key="active" tab="全部" />
      <a-tab-pane key="archived" tab="已归档" />
    </a-tabs>

    <div class="table-card">
      <a-table
        :columns="displayColumns"
        :data-source="list"
        row-key="id"
        size="small"
        bordered
        :pagination="{ pageSize: 20, size: 'small', showTotal: (t) => `共 ${t} 条` }"
        :scroll="{ x: tableScrollX }"
      >
        <template #bodyCell="{ column, record, index }">
          <template v-if="column.key === 'index'">{{ index + 1 }}</template>
          <template v-else-if="column.key === 'status'">
            <a-tag :color="record.status === '启用' ? 'success' : 'default'">
              {{ record.status || '—' }}
            </a-tag>
          </template>
          <template v-else-if="column.key === 'code'">
            <a class="link-code" @click.prevent="openDetail(record)">{{ record.code || '—' }}</a>
          </template>
          <template v-else-if="column.key === 'stockAlert'">
            <template v-if="record.stockAlertEnabled">
              {{ displayQty(record.minStockQty != null ? record.minStockQty : record.safeQty) }}
              ~
              {{ displayQty(record.maxStockQty) }}
            </template>
            <template v-else>—</template>
          </template>
          <template v-else-if="column.key === 'action'">
            <a-space :size="0">
              <a-button v-if="!record.archived" type="link" size="small" @click="openEdit(record)">
                编辑
              </a-button>
              <a-button
                v-if="!record.archived"
                type="link"
                size="small"
                @click="handleToggle(record)"
              >
                {{ record.status === '启用' ? '停用' : '启用' }}
              </a-button>
              <a-button
                v-if="!record.archived"
                type="link"
                size="small"
                @click="confirmArchive(record)"
              >
                归档
              </a-button>
              <a-button v-else type="link" size="small" @click="confirmUnarchive(record)">
                取消归档
              </a-button>
            </a-space>
          </template>
          <template v-else>
            {{ cell(record, column) }}
          </template>
        </template>
      </a-table>
    </div>

    <TableColumnSettingDrawer
      v-model:open="columnDrawerOpen"
      v-model:settings="columnSettings"
      :default-settings="defaultColumnSettings"
    />
  </div>
</template>

<script>
export default { name: 'EquipmentSparePartView' }
</script>

<script setup>
/**
 * 设备备件台账列表
 */
import { computed, reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import { Modal, message } from 'ant-design-vue'
import { PlusOutlined } from '@ant-design/icons-vue'
import ListFilterBar from '@/components/ListFilterBar.vue'
import ListFilterFields from '@/components/ListFilterFields.vue'
import ListFilterSettingModal from '@/components/ListFilterSettingModal.vue'
import TableColumnSettingButton from '@/components/TableColumnSettingButton.vue'
import TableColumnSettingDrawer from '@/components/TableColumnSettingDrawer.vue'
import { useListFilterSettings } from '@/composables/useListFilterSettings'
import { useTableColumnSettings } from '@/composables/useTableColumnSettings'
import { findCreatePageByListPath } from '@/config/createPages'
import { openCreateTab } from '@/utils/openCreateTab'
import { useTabs } from '@/composables/useTabs'
import {
  archiveEquipmentSparePart,
  equipmentSparePartState,
  listEquipmentSpareParts,
  setEquipmentSparePartStatus,
  unarchiveEquipmentSparePart,
} from '@/store/equipmentSparePartStore'

const LIST_PATH = '/equipment/spare-parts'
const router = useRouter()
const { openTab } = useTabs()
const createPage = findCreatePageByListPath(LIST_PATH)

const filters = reactive({
  status: undefined,
  code: '',
  name: '',
  category: '',
  spec: '',
  material: '',
})
const statusOpts = [
  { label: '启用', value: '启用' },
  { label: '停用', value: '停用' },
]

const filterFieldDefs = [
  { key: 'status', label: '状态', defaultVisible: true, clearTo: undefined },
  { key: 'code', label: '备件编码', defaultVisible: true, clearTo: '' },
  { key: 'name', label: '备件名称', defaultVisible: true, clearTo: '' },
  { key: 'category', label: '备件类型', defaultVisible: true, clearTo: '' },
  { key: 'spec', label: '规格型号', defaultVisible: true, clearTo: '' },
  { key: 'material', label: '材质', defaultVisible: true, clearTo: '' },
]

const {
  filterSettings,
  filterSettingOpen,
  defaultFilterSettings,
  visibleFilterKeys,
  visibleFilterCount,
  applyFilterSettings,
  openFilterSetting,
} = useListFilterSettings('equipment-spare-part-list-filter-v4', filterFieldDefs, { filters })

const applied = ref({ ...filters })
const tick = ref(0)

const baseColumns = [
  { title: '序号', key: 'index', width: 56, align: 'center', fixed: 'left' },
  { title: '状态', key: 'status', width: 80, fixed: 'left' },
  { title: '备件编码', key: 'code', dataIndex: 'code', width: 110 },
  { title: '备件名称', dataIndex: 'name', width: 140 },
  { title: '备件类型', dataIndex: 'category', width: 120 },
  { title: '规格型号', dataIndex: 'spec', width: 120, ellipsis: true },
  { title: '材质', dataIndex: 'material', width: 100, ellipsis: true },
  { title: '单位', dataIndex: 'unit', width: 72 },
  { title: '默认仓库', dataIndex: 'defaultWarehouseName', width: 120, ellipsis: true },
  { title: '库存预警', key: 'stockAlert', width: 120, align: 'right' },
  { title: '备注', dataIndex: 'remark', ellipsis: true },
  { title: '创建人', dataIndex: 'creator', width: 90 },
  { title: '创建时间', dataIndex: 'createdAt', width: 160 },
  { title: '更新人', dataIndex: 'updater', width: 90 },
  { title: '更新时间', dataIndex: 'updatedAt', width: 160 },
  { title: '操作', key: 'action', width: 220, fixed: 'right' },
]

const { columnSettings, columnDrawerOpen, displayColumns, tableScrollX, defaultColumnSettings } =
  useTableColumnSettings('equipment-spare-part-cols-v4', baseColumns, { minScrollX: 1600 })

const listTab = ref('active')

const list = computed(() => {
  void tick.value
  void equipmentSparePartState.parts.length
  return listEquipmentSpareParts({
    ...applied.value,
    archiveScope: listTab.value === 'archived' ? 'archived' : 'active',
  })
})

function cell(record, column) {
  const v = record[column.dataIndex]
  return v != null && String(v).trim() !== '' ? v : '—'
}

function displayQty(v) {
  if (v == null || v === '' || Number.isNaN(Number(v))) return '—'
  return String(v)
}

function handleSearch() {
  applied.value = { ...filters }
}

function handleReset() {
  filters.status = undefined
  filters.code = ''
  filters.name = ''
  filters.category = ''
  filters.spec = ''
  filters.material = ''
  handleSearch()
}

function openCreate() {
  if (!createPage) {
    message.warning('未配置新增备件页面')
    return
  }
  openCreateTab(router, openTab, {
    path: createPage.newPath,
    title: createPage.title,
  })
}

function openEdit(record) {
  if (!record?.id) return
  openCreateTab(router, openTab, {
    path: `/equipment/spare-parts/${record.id}/edit`,
    title: `编辑备件 ${record.code || record.name || ''}`.trim(),
  })
}

function openDetail(record) {
  if (!record?.id) return
  const path = `/equipment/spare-parts/${record.id}`
  openTab(path, `备件 ${record.code || record.name || ''}`.trim())
  router.push({ name: 'equipment-spare-parts-detail', params: { id: record.id } })
}

function confirmArchive(record) {
  Modal.confirm({
    title: '归档',
    content: `确定归档「${record.code || ''} ${record.name || ''}」吗？归档后不能再被申领或选用。已有申领和出库记录仍保留。`,
    okText: '归档',
    cancelText: '取消',
    onOk() {
      const res = archiveEquipmentSparePart(record.id)
      if (!res.ok) {
        message.warning(res.message)
        return
      }
      message.success('已归档')
      tick.value += 1
    },
  })
}

function confirmUnarchive(record) {
  Modal.confirm({
    title: '取消归档',
    content: `确定取消归档「${record.code || ''} ${record.name || ''}」吗？取消后可再次选用。`,
    okText: '取消归档',
    cancelText: '取消',
    onOk() {
      const res = unarchiveEquipmentSparePart(record.id)
      if (!res.ok) {
        message.warning(res.message)
        return
      }
      message.success('已取消归档')
      tick.value += 1
    },
  })
}

function handleToggle(record) {
  const next = record.status === '启用' ? '停用' : '启用'
  const isDisable = next === '停用'
  Modal.confirm({
    title: isDisable ? '确认停用该备件？' : '确认启用该备件？',
    content: `${record.code} ${record.name}`,
    okText: isDisable ? '停用' : '启用',
    okType: isDisable ? 'danger' : 'primary',
    onOk() {
      const res = setEquipmentSparePartStatus(record.id, next)
      if (!res.ok) {
        message.warning(res.message)
        return
      }
      message.success(isDisable ? '已停用' : '已启用')
      tick.value += 1
    },
  })
}
</script>

<style lang="less" scoped>
@import '../equipment-page.less';

.link-code {
  color: #1677ff;
  cursor: pointer;
}
</style>
