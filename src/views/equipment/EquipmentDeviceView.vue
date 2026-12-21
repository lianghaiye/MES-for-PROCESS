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
                  :options="EQUIPMENT_STATUS_OPTIONS"
                  style="width: 100%"
                />
              </a-form-item>
            </template>
            <template #code>
              <a-form-item label="设备编码">
                <a-input
                  v-model:value="filters.code"
                  allow-clear
                  size="small"
                  placeholder="请输入"
                />
              </a-form-item>
            </template>
            <template #name>
              <a-form-item label="设备名称">
                <a-input
                  v-model:value="filters.name"
                  allow-clear
                  size="small"
                  placeholder="请输入"
                />
              </a-form-item>
            </template>
            <template #category>
              <a-form-item label="设备类别">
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
            <template #model>
              <a-form-item label="规格型号">
                <a-input
                  v-model:value="filters.model"
                  allow-clear
                  size="small"
                  placeholder="模糊"
                />
              </a-form-item>
            </template>
            <template #responsible>
              <a-form-item label="责任人">
                <a-input
                  v-model:value="filters.responsible"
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
          新增设备
        </a-button>
        <a-button size="small" @click="importOpen = true">导入</a-button>
        <a-button size="small" @click="openQrPrint">
          <PrinterOutlined />
          打印二维码{{ selectedRowKeys.length ? ` (${selectedRowKeys.length})` : '' }}
        </a-button>
      </a-space>
      <a-space :size="4">
        <a-button type="text" size="small" @click="handleSearch">
          <ReloadOutlined />
        </a-button>
        <TableColumnSettingButton @click="columnDrawerOpen = true" />
      </a-space>
    </div>

    <a-tabs v-model:active-key="listTab" size="small" class="list-status-tabs">
      <a-tab-pane key="active" tab="全部" />
      <a-tab-pane key="archived" tab="已归档" />
    </a-tabs>

    <div class="table-card">
      <a-table
        :columns="displayColumns"
        :data-source="pagedList"
        row-key="id"
        size="small"
        bordered
        :pagination="false"
        :scroll="{ x: tableScrollX }"
        :row-selection="rowSelection"
      >
        <template #bodyCell="{ column, record, index }">
          <template v-if="column.key === 'index'">{{ rowIndex(index) }}</template>
          <template v-else-if="column.key === 'code'">
            <a class="link-code" @click.prevent="openDetail(record)">{{ record.code || '—' }}</a>
          </template>
          <template v-else-if="column.key === 'status'">
            <a-tag :color="statusColor(record.status)">{{ record.status }}</a-tag>
          </template>
          <template v-else-if="column.key === 'category'">
            <a-tag>{{ record.category }}</a-tag>
          </template>
          <template v-else-if="column.key === 'workCenterId'">
            {{ formatWorkCenterLabel(record.workCenterId) || '—' }}
          </template>
          <template v-else-if="column.key === 'asStockLocation'">
            <a-tag v-if="record.asStockLocation" color="processing">是</a-tag>
            <span v-else>—</span>
          </template>
          <template v-else-if="column.key === 'auxiliaryDevices'">
            {{ relatedDeviceText(listAuxiliaryDevices(record.id)) }}
          </template>
          <template v-else-if="column.key === 'parentDevices'">
            {{ relatedDeviceText(listParentDevices(record.id)) }}
          </template>
          <template v-else-if="column.key === 'action'">
            <a-space :size="0">
              <a-button v-if="!record.archived" type="link" size="small" @click="openEdit(record)">
                编辑
              </a-button>
              <a-button type="link" size="small" @click="openQr(record)">二维码</a-button>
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
      <div class="table-pagination">
        <a-pagination
          v-model:current="pagination.current"
          v-model:page-size="pagination.pageSize"
          :total="filteredList.length"
          size="small"
          show-size-changer
          :show-total="(t) => `共 ${t} 条`"
        />
      </div>
    </div>

    <DeviceQrModal v-model:open="qrOpen" :device="qrDevice" />
    <DeviceQrPrintModal v-model:open="qrPrintOpen" :items="qrPrintItems" />
    <EquipmentImportModal v-model:open="importOpen" kind="devices" @imported="tick++" />
    <TableColumnSettingDrawer
      v-model:open="columnDrawerOpen"
      v-model:settings="columnSettings"
      :default-settings="defaultColumnSettings"
    />
  </div>
</template>

<script setup>
import { computed, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { Modal, message } from 'ant-design-vue'
import { PlusOutlined, PrinterOutlined, ReloadOutlined } from '@ant-design/icons-vue'
import { useTabs } from '@/composables/useTabs'
import ListFilterBar from '@/components/ListFilterBar.vue'
import ListFilterFields from '@/components/ListFilterFields.vue'
import ListFilterSettingModal from '@/components/ListFilterSettingModal.vue'
import TableColumnSettingButton from '@/components/TableColumnSettingButton.vue'
import TableColumnSettingDrawer from '@/components/TableColumnSettingDrawer.vue'
import { useListFilterSettings } from '@/composables/useListFilterSettings'
import { useTableColumnSettings } from '@/composables/useTableColumnSettings'
import { findCreatePageByListPath } from '@/config/createPages'
import { openCreateTab } from '@/utils/openCreateTab'
import { EQUIPMENT_STATUS, EQUIPMENT_STATUS_OPTIONS } from '@/mock/equipmentSeed'
import {
  archiveDevice,
  equipmentState,
  formatDeviceLabel,
  listAuxiliaryDevices,
  listCategorySelectOptions,
  listDevices,
  listParentDevices,
  unarchiveDevice,
} from '@/store/equipmentStore'
import { formatWorkCenterLabel } from '@/store/workCenterStore'
import DeviceQrModal from './components/DeviceQrModal.vue'
import DeviceQrPrintModal from './components/DeviceQrPrintModal.vue'
import EquipmentImportModal from './components/EquipmentImportModal.vue'

const LIST_PATH = '/equipment/devices'
const route = useRoute()
const router = useRouter()
const { openTab } = useTabs()
const createPage = findCreatePageByListPath(LIST_PATH)

const filters = reactive({
  status: undefined,
  code: '',
  name: '',
  category: undefined,
  model: '',
  responsible: '',
})

/** 设备台账列表搜索条件元数据：默认仅状态/编码/名称/类别 */
const filterFieldDefs = [
  { key: 'status', label: '状态', defaultVisible: true, clearTo: undefined },
  { key: 'code', label: '设备编码', defaultVisible: true, clearTo: '' },
  { key: 'name', label: '设备名称', defaultVisible: true, clearTo: '' },
  { key: 'category', label: '设备类别', defaultVisible: true, clearTo: undefined },
  { key: 'model', label: '规格型号', defaultVisible: false, clearTo: '' },
  { key: 'responsible', label: '责任人', defaultVisible: false, clearTo: '' },
]

const {
  filterSettings,
  filterSettingOpen,
  defaultFilterSettings,
  visibleFilterKeys,
  visibleFilterCount,
  applyFilterSettings,
  openFilterSetting,
} = useListFilterSettings('equipment-device-list-filter-v3', filterFieldDefs, { filters })

const applied = ref({ ...filters })
const pagination = reactive({ current: 1, pageSize: 20 })
const tick = ref(0)
const qrOpen = ref(false)
const qrDevice = ref(null)
const importOpen = ref(false)
const selectedRowKeys = ref([])
const qrPrintOpen = ref(false)
const qrPrintItems = ref([])

const categoryOptions = computed(() => listCategorySelectOptions())

/** 勾选设备，供批量打印二维码 */
const rowSelection = computed(() => ({
  selectedRowKeys: selectedRowKeys.value,
  onChange: (keys) => {
    selectedRowKeys.value = keys
  },
}))

const baseColumns = [
  { title: '序号', key: 'index', width: 56, align: 'center', fixed: 'left' },
  { title: '状态', key: 'status', width: 90, fixed: 'left' },
  { title: '设备编码', key: 'code', dataIndex: 'code', width: 130, fixed: 'left' },
  { title: '设备名称', dataIndex: 'name', width: 140, ellipsis: true },
  { title: '设备类别', key: 'category', width: 110 },
  { title: '设备序列号', dataIndex: 'serialNo', width: 140, ellipsis: true },
  { title: '规格型号', dataIndex: 'model', width: 110 },
  { title: '工作中心', key: 'workCenterId', width: 120, ellipsis: true },
  { title: '库存存放点', key: 'asStockLocation', width: 100, align: 'center' },
  { title: '辅助设备', key: 'auxiliaryDevices', width: 180, ellipsis: true },
  { title: '所属主设备', key: 'parentDevices', width: 180, ellipsis: true },
  { title: '位置', dataIndex: 'location', width: 100 },
  { title: '责任人', dataIndex: 'responsible', width: 90 },
  { title: '投用日期', dataIndex: 'installDate', width: 110 },
  { title: '创建人', key: 'creator', dataIndex: 'creator', width: 90 },
  { title: '创建时间', key: 'createdAt', dataIndex: 'createdAt', width: 160 },
  { title: '更新人', key: 'updater', dataIndex: 'updater', width: 90 },
  { title: '更新时间', key: 'updatedAt', dataIndex: 'updatedAt', width: 160 },
  { title: '操作', key: 'action', width: 180, fixed: 'right' },
]

const { columnSettings, columnDrawerOpen, displayColumns, tableScrollX, defaultColumnSettings } =
  useTableColumnSettings('equipment-device-list-cols-v5', baseColumns, {
    minScrollX: 1960,
  })

function openQr(record) {
  qrDevice.value = record
  qrOpen.value = true
}

/** 工具栏：勾选后打开打印选项（对齐产品「打印标签」） */
function openQrPrint() {
  const rows = selectedRowKeys.value.length
    ? filteredList.value.filter((d) => selectedRowKeys.value.includes(d.id))
    : []
  if (!rows.length) {
    message.warning('请先勾选要打印二维码的设备')
    return
  }
  qrPrintItems.value = rows
  qrPrintOpen.value = true
}

const listTab = ref('active')

const filteredList = computed(() => {
  void tick.value
  void equipmentState.devices.length
  return listDevices({
    ...applied.value,
    archiveScope: listTab.value === 'archived' ? 'archived' : 'active',
  })
})

watch(listTab, () => {
  pagination.current = 1
})

const pagedList = computed(() => {
  const start = (pagination.current - 1) * pagination.pageSize
  return filteredList.value.slice(start, start + pagination.pageSize)
})

function rowIndex(index) {
  return (pagination.current - 1) * pagination.pageSize + index + 1
}

function cell(record, column) {
  const v = record[column.dataIndex]
  return v != null && String(v).trim() !== '' ? v : '—'
}

function relatedDeviceText(rows) {
  const text = (rows || [])
    .map((row) => formatDeviceLabel(row))
    .filter(Boolean)
    .join('、')
  return text || '—'
}

function statusColor(status) {
  if (status === EQUIPMENT_STATUS.IN_USE) return 'success'
  if (status === EQUIPMENT_STATUS.REPAIRING) return 'error'
  if (status === EQUIPMENT_STATUS.FAULT) return 'magenta'
  if (status === EQUIPMENT_STATUS.IDLE) return 'warning'
  return 'default'
}

function handleSearch() {
  applied.value = { ...filters }
  pagination.current = 1
  selectedRowKeys.value = []
}

function handleReset() {
  filters.status = undefined
  filters.code = ''
  filters.name = ''
  filters.category = undefined
  filters.model = ''
  filters.responsible = ''
  handleSearch()
}

function applyFiltersFromRouteQuery() {
  const status = String(route.query.status || '').trim()
  if (!status) return
  filters.status = status
  handleSearch()
}

watch(
  () => route.query.status,
  () => applyFiltersFromRouteQuery(),
  { immediate: true },
)

function openCreate() {
  if (!createPage) {
    message.warning('未配置新增设备页面')
    return
  }
  openCreateTab(router, openTab, {
    path: createPage.newPath,
    title: createPage.title,
  })
}

function openDetail(record) {
  if (!record?.id) return
  const path = `/equipment/devices/${record.id}`
  openTab(path, `设备 ${record.code || record.name || ''}`.trim())
  router.push({ name: 'equipment-devices-detail', params: { id: record.id } })
}

function openEdit(record) {
  if (!record?.id) return
  openCreateTab(router, openTab, {
    path: `/equipment/devices/${record.id}/edit`,
    title: `编辑设备 ${record.code || record.name || ''}`.trim(),
  })
}

function confirmArchive(record) {
  Modal.confirm({
    title: '归档',
    content: `确定归档「${record.code || ''} ${record.name || ''}」吗？归档后不能用于新的点检、保养、维修和工艺选设备。已有任务仍保留。`,
    okText: '归档',
    cancelText: '取消',
    onOk() {
      const res = archiveDevice(record.id)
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
      const res = unarchiveDevice(record.id)
      if (!res.ok) {
        message.warning(res.message)
        return
      }
      message.success('已取消归档')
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
</style>
