<template>
  <div class="transfer-page list-page">
    <div class="filter-card">
      <a-form layout="inline" :model="filters" class="filter-form horizontal-form">
        <ListFilterBar
          storage-key="transfer-management-filter-v2"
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
                size="small"
                allow-clear
                placeholder="请选择 状态"
                :options="statusOpts"
              />
            </a-form-item>
          </template>
          <template #docNo>
            <a-form-item label="调拨单号">
              <a-input
                v-model:value="filters.docNo"
                size="small"
                allow-clear
                placeholder="请输入 调拨单号"
              />
            </a-form-item>
          </template>
          <template #fromLocationType>
            <a-form-item label="调出位置类型">
              <a-select
                v-model:value="filters.fromLocationType"
                size="small"
                allow-clear
                placeholder="请选择"
                :options="locationTypeOpts"
                @change="onFromLocationTypeChange"
              />
            </a-form-item>
          </template>
          <template #fromWarehouse>
            <a-form-item label="调出位置">
              <a-select
                v-model:value="filters.fromWarehouse"
                size="small"
                allow-clear
                show-search
                option-filter-prop="label"
                :placeholder="filters.fromLocationType === 'tank' ? '请选择储罐' : '请选择调出位置'"
                :options="fromLocationOpts"
              />
            </a-form-item>
          </template>
          <template #toLocationType>
            <a-form-item label="调入位置类型">
              <a-select
                v-model:value="filters.toLocationType"
                size="small"
                allow-clear
                placeholder="请选择"
                :options="locationTypeOpts"
                @change="onToLocationTypeChange"
              />
            </a-form-item>
          </template>
          <template #toWarehouse>
            <a-form-item label="调入位置">
              <a-select
                v-model:value="filters.toWarehouse"
                size="small"
                allow-clear
                show-search
                option-filter-prop="label"
                :placeholder="filters.toLocationType === 'tank' ? '请选择储罐' : '请选择调入位置'"
                :options="toLocationOpts"
              />
            </a-form-item>
          </template>
        </ListFilterBar>
      </a-form>
    </div>

    <div class="toolbar-row">
      <a-space wrap :size="8">
        <a-button type="primary" size="small" @click="openCreate">
          <PlusOutlined />
          新增
        </a-button>
        <a-button size="small" @click="handleConfirmSelected">
          <CheckOutlined />
          确认调拨
        </a-button>
        <a-button size="small" danger @click="handleVoidSelected">
          <StopOutlined />
          作废
        </a-button>
        <a-button size="small" @click="handleBatchDelete">
          <DeleteOutlined />
          删除
        </a-button>
      </a-space>
    </div>

    <a-alert type="info" show-icon class="summary-bar" :banner="false">
      <template #message>
        <span>
          当前表格已选择 <strong>{{ selectedRowKeys.length }}</strong> 项
          <a-button type="link" size="small" @click="selectedRowKeys = []">清空</a-button>
        </span>
      </template>
    </a-alert>

    <div class="table-card">
      <a-table
        :columns="columns"
        :data-source="pagedList"
        row-key="id"
        size="small"
        bordered
        :pagination="false"
        :row-selection="rowSelection"
        :scroll="{ x: 1900 }"
      >
        <template #bodyCell="{ column, record, index }">
          <template v-if="column.key === 'index'">{{ rowIndex(index) }}</template>
          <template v-else-if="column.key === 'docNo'">
            <a class="link-code" @click="goDetail(record)">{{ record.docNo }}</a>
          </template>
          <template v-else-if="column.key === 'status'">
            <a-tag :color="transferStatusColor(record.status)">{{ record.status }}</a-tag>
          </template>
          <template v-else-if="column.key === 'sourceChannel'">
            {{ transferSourceLabel(record.sourceChannel) }}
          </template>
          <template v-else-if="column.key === 'fromLocationType'">
            {{ locationTypeLabel(record.fromWarehouse) }}
          </template>
          <template v-else-if="column.key === 'toLocationType'">
            {{ locationTypeLabel(record.toWarehouse) }}
          </template>
          <template v-else-if="column.key === 'transferQty'">
            <a-tooltip title="已签收数量 / 全部数量">
              {{ formatTransferQtyRatio(record) }}
            </a-tooltip>
          </template>
          <template v-else-if="column.key === 'creator'">
            {{ record.creator || record.applicant || '—' }}
          </template>
          <template v-else-if="column.key === 'action'">
            <a-space :size="0" wrap>
              <a-button
                v-if="canEditTransfer(record)"
                type="link"
                size="small"
                @click="openEdit(record)"
              >
                编辑
              </a-button>
              <a-button
                v-if="canConfirmTransfer(record)"
                type="link"
                size="small"
                @click="handleConfirmOne(record)"
              >
                确认调拨
              </a-button>
              <a-button
                v-if="canVoidTransfer(record)"
                type="link"
                size="small"
                danger
                @click="openVoid([record])"
              >
                作废
              </a-button>
              <a-button
                v-if="canDeleteTransfer(record)"
                type="link"
                size="small"
                danger
                @click="confirmDelete(record)"
              >
                删除
              </a-button>
            </a-space>
          </template>
        </template>
      </a-table>
      <div class="table-pagination">
        <a-pagination
          v-model:current="pagination.current"
          v-model:page-size="pagination.pageSize"
          :total="filteredList.length"
          show-size-changer
          :show-total="(t) => `共 ${t} 条`"
        />
      </div>
    </div>

    <InventoryDocRefuseModal
      v-model:open="voidModalOpen"
      action-type="void"
      doc-label="调拨"
      :doc-nos="voidDocNos"
      @confirm="onVoidConfirm"
    />
  </div>
</template>

<script setup>
import { computed, reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import { Modal, message } from 'ant-design-vue'
import { PlusOutlined, CheckOutlined, StopOutlined, DeleteOutlined } from '@ant-design/icons-vue'
import { warehouseState } from '@/store/warehouseStore'
import { materialBatchState } from '@/store/materialBatchStore'
import {
  INBOUND_LOCATION_TYPE,
  inboundLocationTypeOptions,
  getInboundLocationSelectOptions,
  resolveInboundLocationType,
  clearLocationIfTypeMismatch,
  inboundLocationTypeLabel,
} from '@/utils/inboundBatchDisplay'
import {
  transferStatusColor,
  transferSourceLabel,
  transferStatusOptions,
  formatTransferQtyRatio,
} from '@/mock/transferOptions'
import {
  transferOrderState,
  filterTransferOrders,
  canEditTransfer,
  canDeleteTransfer,
  canConfirmTransfer,
  canVoidTransfer,
  confirmTransfer,
  voidTransfer,
  deleteTransferOrder,
} from '@/store/transferOrderStore'
import { findCreatePageByListPath } from '@/config/createPages'
import { openCreateTab } from '@/utils/openCreateTab'
import { useTabs } from '@/composables/useTabs'
import ListFilterBar from '@/components/ListFilterBar.vue'
import InventoryDocRefuseModal from './components/InventoryDocRefuseModal.vue'

defineOptions({ name: 'TransferManagementView' })

const router = useRouter()
const { openTab } = useTabs()

const filters = reactive({
  status: undefined,
  docNo: '',
  fromLocationType: undefined,
  fromWarehouse: undefined,
  toLocationType: undefined,
  toWarehouse: undefined,
})
const filterFieldDefs = [
  { key: 'status', label: '状态', clearTo: undefined },
  { key: 'docNo', label: '调拨单号', clearTo: '' },
  { key: 'fromLocationType', label: '调出位置类型', clearTo: undefined },
  { key: 'fromWarehouse', label: '调出位置', clearTo: undefined },
  { key: 'toLocationType', label: '调入位置类型', clearTo: undefined },
  { key: 'toWarehouse', label: '调入位置', clearTo: undefined },
]
const appliedFilters = ref({ ...filters })
const selectedRowKeys = ref([])
const pagination = reactive({ current: 1, pageSize: 10 })
const voidModalOpen = ref(false)
const voidTargets = ref([])

const locationTypeOpts = inboundLocationTypeOptions
const fromLocationOpts = computed(() => {
  void warehouseState.warehouses
  void materialBatchState.tanks
  if (filters.fromLocationType) {
    return getInboundLocationSelectOptions(filters.fromLocationType)
  }
  return [
    ...getInboundLocationSelectOptions(INBOUND_LOCATION_TYPE.WAREHOUSE),
    ...getInboundLocationSelectOptions(INBOUND_LOCATION_TYPE.TANK),
  ]
})
const toLocationOpts = computed(() => {
  void warehouseState.warehouses
  void materialBatchState.tanks
  if (filters.toLocationType) {
    return getInboundLocationSelectOptions(filters.toLocationType)
  }
  return [
    ...getInboundLocationSelectOptions(INBOUND_LOCATION_TYPE.WAREHOUSE),
    ...getInboundLocationSelectOptions(INBOUND_LOCATION_TYPE.TANK),
  ]
})
const statusOpts = transferStatusOptions.map((v) => ({ label: v, value: v }))
const voidDocNos = computed(() => voidTargets.value.map((o) => o.docNo || o.id))

const columns = [
  { title: '#', key: 'index', width: 52, align: 'center', fixed: 'left' },
  { title: '调拨单号', key: 'docNo', width: 160, fixed: 'left' },
  { title: '状态', key: 'status', width: 100 },
  { title: '来源', key: 'sourceChannel', width: 72 },
  { title: '调出位置类型', key: 'fromLocationType', width: 110 },
  { title: '调出位置', dataIndex: 'fromWarehouse', width: 110 },
  { title: '调入位置类型', key: 'toLocationType', width: 110 },
  { title: '调入位置', dataIndex: 'toWarehouse', width: 110 },
  { title: '调拨数量', key: 'transferQty', width: 130, align: 'right' },
  { title: '调拨日期', dataIndex: 'transferDate', width: 110 },
  { title: '创建人', key: 'creator', width: 90 },
  { title: '创建时间', dataIndex: 'createdAt', width: 160 },
  { title: '确认人', dataIndex: 'confirmer', width: 90 },
  { title: '确认时间', dataIndex: 'confirmedAt', width: 160 },
  { title: '入库方确认人', dataIndex: 'inboundConfirmer', width: 110 },
  { title: '入库方确认时间', dataIndex: 'inboundConfirmedAt', width: 160 },
  { title: '操作', key: 'action', width: 200, fixed: 'right' },
]

const filteredList = computed(() => {
  void transferOrderState.orders
  return filterTransferOrders(transferOrderState.orders, appliedFilters.value)
})

const pagedList = computed(() => {
  const start = (pagination.current - 1) * pagination.pageSize
  return filteredList.value.slice(start, start + pagination.pageSize)
})

const rowSelection = computed(() => ({
  selectedRowKeys: selectedRowKeys.value,
  onChange: (keys) => {
    selectedRowKeys.value = keys
  },
}))

function rowIndex(index) {
  return (pagination.current - 1) * pagination.pageSize + index + 1
}

function locationTypeLabel(locationName) {
  return inboundLocationTypeLabel(resolveInboundLocationType(locationName))
}

function onFromLocationTypeChange() {
  filters.fromWarehouse = clearLocationIfTypeMismatch(
    filters.fromWarehouse,
    filters.fromLocationType || INBOUND_LOCATION_TYPE.WAREHOUSE,
  )
  if (!filters.fromLocationType) filters.fromWarehouse = undefined
}

function onToLocationTypeChange() {
  filters.toWarehouse = clearLocationIfTypeMismatch(
    filters.toWarehouse,
    filters.toLocationType || INBOUND_LOCATION_TYPE.WAREHOUSE,
  )
  if (!filters.toLocationType) filters.toWarehouse = undefined
}

function handleSearch() {
  appliedFilters.value = { ...filters }
  pagination.current = 1
}

function handleReset() {
  filterFieldDefs.forEach((def) => {
    filters[def.key] = def.clearTo
  })
  handleSearch()
}

function openCreate() {
  const page = findCreatePageByListPath('/inventory/transfer')
  if (!page) return
  openCreateTab(router, openTab, { path: page.newPath, title: page.title })
}

function openEdit(record) {
  openCreateTab(router, openTab, {
    path: `/inventory/transfer/${record.id}/edit`,
    title: `编辑调拨单 ${record.docNo || ''}`.trim(),
  })
}

function goDetail(record) {
  const path = `/inventory/transfer/${record.id}`
  openTab(path, record.docNo || '调拨单详情')
  router.push(path)
}

function handleConfirmOne(record) {
  Modal.confirm({
    title: `确认调拨 ${record.docNo}？`,
    content: '将软锁定调出仓库存并生成调拨出库；按配置决定是否需入库方签收。',
    okText: '确认',
    cancelText: '取消',
    onOk: () => {
      const { count, blocked } = confirmTransfer([record.id])
      if (blocked?.length) message.warning(blocked.map((b) => b.message).join('；'))
      if (count) message.success('已确认调拨')
    },
  })
}

function handleConfirmSelected() {
  if (!selectedRowKeys.value.length) {
    message.warning('请先选择调拨单')
    return
  }
  Modal.confirm({
    title: '确认所选调拨单？',
    okText: '确认',
    cancelText: '取消',
    onOk: () => {
      const { count, blocked } = confirmTransfer(selectedRowKeys.value)
      if (blocked?.length)
        message.warning(blocked.map((b) => `${b.docNo}: ${b.message}`).join('；'))
      if (count) {
        message.success(`已确认调拨 ${count} 条`)
        selectedRowKeys.value = []
      }
    },
  })
}

function openVoid(records) {
  voidTargets.value = records || []
  voidModalOpen.value = true
}

function handleVoidSelected() {
  const rows = transferOrderState.orders.filter((o) => selectedRowKeys.value.includes(o.id))
  if (!rows.length) {
    message.warning('请先选择调拨单')
    return
  }
  openVoid(rows)
}

function onVoidConfirm(reason) {
  const ids = voidTargets.value.map((o) => o.id)
  const { count, blocked } = voidTransfer(ids, { reason })
  if (blocked?.length) message.warning(blocked.map((b) => b.message).join('；'))
  if (count) {
    message.success(count === 1 ? '已作废' : `已作废 ${count} 条`)
    voidModalOpen.value = false
    selectedRowKeys.value = []
  }
}

function confirmDelete(record) {
  Modal.confirm({
    title: `确认删除调拨单 ${record.docNo}？`,
    okText: '删除',
    okType: 'danger',
    cancelText: '取消',
    onOk: () => {
      if (deleteTransferOrder(record.id)) message.success('已删除')
      else message.warning('当前单据不可删除')
    },
  })
}

function handleBatchDelete() {
  if (!selectedRowKeys.value.length) {
    message.warning('请先选择要删除的调拨单')
    return
  }
  Modal.confirm({
    title: '确认删除所选调拨单？',
    okText: '删除',
    okType: 'danger',
    cancelText: '取消',
    onOk: () => {
      let n = 0
      selectedRowKeys.value.forEach((id) => {
        if (deleteTransferOrder(id)) n += 1
      })
      message.success(n ? `已删除 ${n} 条` : '没有可删除的单据')
      selectedRowKeys.value = []
    },
  })
}
</script>

<style lang="less" scoped>
.transfer-page {
  margin: -12px;
  padding: 12px;
  background: var(--page-bg, #f0f2f5);
  min-height: calc(100vh - 112px);
}

.filter-card,
.table-card {
  background: #fff;
  border-radius: 6px;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.05);
}

.filter-card {
  padding: 12px 16px;
  margin-bottom: 8px;
}

.toolbar-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 8px;
}

.summary-bar {
  margin-top: 0;
  margin-bottom: 8px;
  padding: 6px 12px;

  :deep(.ant-alert-message) {
    font-size: 13px;
  }
}

.table-card {
  padding: 8px 12px 12px;

  :deep(.ant-table-thead > tr > th) {
    background: #fafafa;
    font-weight: 500;
    padding: 8px;
    font-size: 13px;
  }

  :deep(.ant-table-tbody > tr > td) {
    padding: 6px 8px;
    font-size: 13px;
  }

  :deep(.ant-table-cell-fix-left),
  :deep(.ant-table-cell-fix-right) {
    background: #fff;
  }
}

.table-pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 12px;
  padding: 0 8px 8px;
}

.link-code {
  color: #307068;
  cursor: pointer;
}

:deep(.ant-table-wrapper .ant-btn-link) {
  padding: 0 4px;
  height: auto;
}

.horizontal-form {
  width: 100%;

  :deep(.ant-form-item) {
    width: 100%;
    margin-bottom: 0;
    margin-inline-end: 0;
  }

  .filter-actions-item :deep(.ant-form-item-control-input-content) {
    display: flex;
    justify-content: flex-end;
  }
}
</style>
