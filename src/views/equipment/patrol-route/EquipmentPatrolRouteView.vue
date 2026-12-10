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
            <template #enabled>
              <a-form-item label="状态">
                <a-select
                  v-model:value="filters.enabled"
                  allow-clear
                  size="small"
                  placeholder="全部"
                  style="width: 100%"
                  :options="enabledOpts"
                />
              </a-form-item>
            </template>
            <template #keyword>
              <a-form-item label="关键词">
                <a-input
                  v-model:value="filters.keyword"
                  allow-clear
                  size="small"
                  placeholder="编码 / 名称 / 车间"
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
          新增路线
        </a-button>
      </a-space>
      <TableColumnSettingButton @click="columnDrawerOpen = true" />
    </div>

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
          <template v-else-if="column.key === 'enabled'">
            <a-tag :color="record.enabled ? 'success' : 'default'">
              {{ record.enabled ? '启用' : '停用' }}
            </a-tag>
          </template>
          <template v-else-if="column.key === 'code'">
            <a-button type="link" size="small" class="link-btn" @click="openDetail(record)">
              {{ record.code || '—' }}
            </a-button>
          </template>
          <template v-else-if="column.key === 'stopCount'">
            {{ record.stopCount ?? (record.stops || []).length ?? 0 }}
          </template>
          <template v-else-if="column.key === 'stopsPreview'">
            {{ stopsPreview(record) }}
          </template>
          <template v-else-if="column.key === 'action'">
            <a-space :size="0">
              <a-button type="link" size="small" @click="openDetail(record)">详情</a-button>
              <a-button type="link" size="small" @click="openEdit(record)">编辑</a-button>
              <a-button type="link" size="small" @click="handleToggle(record)">
                {{ record.enabled ? '停用' : '启用' }}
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
export default { name: 'EquipmentPatrolRouteView' }
</script>

<script setup>
/**
 * 巡检路线：有序设备站点，供定时/手工生成巡检任务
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
import { useTabs } from '@/composables/useTabs'
import { findCreatePageByListPath } from '@/config/createPages'
import { openCreateTab } from '@/utils/openCreateTab'
import { equipmentState, listPatrolRoutes, setPatrolRouteEnabled } from '@/store/equipmentStore'

const router = useRouter()
const { openTab } = useTabs()
const createPage = findCreatePageByListPath('/equipment/patrol-routes')

const filters = reactive({ enabled: undefined, keyword: '' })
const enabledOpts = [
  { label: '启用', value: true },
  { label: '停用', value: false },
]

const filterFieldDefs = [
  { key: 'enabled', label: '状态', defaultVisible: true, clearTo: undefined },
  { key: 'keyword', label: '关键词', defaultVisible: true, clearTo: '' },
]

const {
  filterSettings,
  filterSettingOpen,
  defaultFilterSettings,
  visibleFilterKeys,
  visibleFilterCount,
  applyFilterSettings,
  openFilterSetting,
} = useListFilterSettings('equipment-patrol-route-filter-v1', filterFieldDefs, { filters })

const applied = ref({ ...filters })
const tick = ref(0)

const baseColumns = [
  { title: '序号', key: 'index', width: 56, align: 'center', fixed: 'left' },
  { title: '状态', key: 'enabled', width: 80, fixed: 'left' },
  { title: '路线编码', key: 'code', dataIndex: 'code', width: 120 },
  { title: '路线名称', dataIndex: 'name', width: 160 },
  { title: '车间', dataIndex: 'workshop', width: 110 },
  { title: '站点数', key: 'stopCount', width: 80, align: 'right' },
  { title: '站点顺序', key: 'stopsPreview', width: 280, ellipsis: true },
  { title: '备注', dataIndex: 'remark', ellipsis: true },
  { title: '创建人', dataIndex: 'creator', width: 90 },
  { title: '创建时间', dataIndex: 'createdAt', width: 160 },
  { title: '更新人', dataIndex: 'updater', width: 90 },
  { title: '更新时间', dataIndex: 'updatedAt', width: 160 },
  { title: '操作', key: 'action', width: 168, fixed: 'right' },
]

const { columnSettings, columnDrawerOpen, displayColumns, tableScrollX, defaultColumnSettings } =
  useTableColumnSettings('equipment-patrol-route-cols-v2', baseColumns, { minScrollX: 1400 })

const list = computed(() => {
  void tick.value
  void equipmentState.patrolRoutes?.length
  return listPatrolRoutes(applied.value)
})

function stopsPreview(record) {
  const stops = record.stops || []
  if (!stops.length) return '—'
  return stops.map((s) => `${s.seq}.${s.deviceCode || s.deviceName || '—'}`).join(' → ')
}

function cell(record, column) {
  const v = record[column.dataIndex]
  return v != null && String(v).trim() !== '' ? v : '—'
}

function handleSearch() {
  applied.value = { ...filters }
}

function handleReset() {
  filters.enabled = undefined
  filters.keyword = ''
  handleSearch()
}

function openCreate() {
  if (!createPage) {
    message.warning('未配置新增页')
    return
  }
  openCreateTab(router, openTab, {
    path: createPage.newPath,
    title: createPage.title,
  })
}

function openDetail(record) {
  if (!record?.id) return
  const path = `/equipment/patrol-routes/${record.id}`
  openTab(path, record.code || '巡检路线详情')
  router.push(path)
}

function openEdit(record) {
  if (!createPage || !record?.id) return
  openCreateTab(router, openTab, {
    path: createPage.newPath,
    title: `编辑巡检路线 ${record.code || record.name || ''}`.trim(),
    query: { id: record.id },
  })
}

function handleToggle(record) {
  const next = !record.enabled
  Modal.confirm({
    title: next ? '确认启用该路线？' : '确认停用该路线？',
    content: `${record.code} ${record.name}`,
    okText: next ? '启用' : '停用',
    okType: next ? 'primary' : 'danger',
    onOk() {
      const res = setPatrolRouteEnabled(record.id, next)
      if (!res.ok) {
        message.warning(res.message)
        return
      }
      message.success(next ? '已启用' : '已停用')
      tick.value += 1
    },
  })
}
</script>

<style lang="less" scoped>
@import '../equipment-page.less';

.link-btn {
  padding: 0;
  height: auto;
}
</style>
