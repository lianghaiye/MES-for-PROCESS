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
            <template #auditStatus>
              <a-form-item label="状态">
                <a-select
                  v-model:value="filters.auditStatus"
                  allow-clear
                  size="small"
                  placeholder="全部"
                  style="width: 100%"
                  :options="SPARE_REQ_AUDIT_OPTIONS"
                />
              </a-form-item>
            </template>
            <template #outboundStatus>
              <a-form-item label="出库状态">
                <a-select
                  v-model:value="filters.outboundStatus"
                  allow-clear
                  size="small"
                  placeholder="全部"
                  style="width: 100%"
                  :options="outboundStatusOpts"
                />
              </a-form-item>
            </template>
            <template #reqNo>
              <a-form-item label="申请单号">
                <a-input
                  v-model:value="filters.reqNo"
                  allow-clear
                  size="small"
                  placeholder="模糊"
                />
              </a-form-item>
            </template>
            <template #applicant>
              <a-form-item label="申请人">
                <a-input
                  v-model:value="filters.applicant"
                  allow-clear
                  size="small"
                  placeholder="模糊"
                />
              </a-form-item>
            </template>
            <template #equipment>
              <a-form-item label="关联设备">
                <a-input
                  v-model:value="filters.equipment"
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
        <a-button type="primary" size="small" @click="openCreate">
          <PlusOutlined />
          申请备件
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
          <template v-else-if="column.key === 'auditStatus'">
            <a-tag :color="auditColor(record.auditStatus)">{{ record.auditStatus || '—' }}</a-tag>
          </template>
          <template v-else-if="column.key === 'reqNo'">
            <a class="link-code" @click.prevent="openDetail(record)">{{ record.reqNo || '—' }}</a>
          </template>
          <template v-else-if="column.key === 'equipment'">
            {{ equipmentText(record) }}
          </template>
          <template v-else-if="column.key === 'relatedOrders'">
            {{ relatedOrderText(record) }}
          </template>
          <template v-else-if="column.key === 'action'">
            <a-space :size="0">
              <a-button type="link" size="small" @click="openDetail(record)">详情</a-button>
              <template v-if="record.auditStatus === SPARE_REQ_AUDIT.PENDING">
                <a-button type="link" size="small" @click="onApprove(record)">通过</a-button>
                <a-button type="link" size="small" danger @click="onReject(record)">驳回</a-button>
              </template>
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
export default { name: 'SpareRequisitionManagementView' }
</script>

<script setup>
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
import { openCreateTab } from '@/utils/openCreateTab'
import {
  SPARE_REQ_AUDIT,
  SPARE_REQ_AUDIT_OPTIONS,
  approveSpareRequisition,
  listSpareRequisitions,
  rejectSpareRequisition,
  spareRequisitionState,
} from '@/store/spareRequisitionStore'

const LIST_PATH = '/equipment/spare-requisition'
const CREATE_PATH = '/equipment/spare-requisition/create'
const router = useRouter()
const { openTab } = useTabs()

const filters = reactive({
  auditStatus: undefined,
  outboundStatus: undefined,
  reqNo: '',
  applicant: '',
  equipment: '',
})

const outboundStatusOpts = [
  { label: '待出库', value: '待出库' },
  { label: '部分出库', value: '部分出库' },
  { label: '已出库', value: '已出库' },
  { label: '已拒绝', value: '已拒绝' },
]

const filterFieldDefs = [
  { key: 'auditStatus', label: '状态', defaultVisible: true, clearTo: undefined },
  { key: 'outboundStatus', label: '出库状态', defaultVisible: true, clearTo: undefined },
  { key: 'reqNo', label: '申请单号', defaultVisible: true, clearTo: '' },
  { key: 'applicant', label: '申请人', defaultVisible: true, clearTo: '' },
  { key: 'equipment', label: '关联设备', defaultVisible: true, clearTo: '' },
]

const {
  filterSettings,
  filterSettingOpen,
  defaultFilterSettings,
  visibleFilterKeys,
  visibleFilterCount,
  applyFilterSettings,
  openFilterSetting,
} = useListFilterSettings('equipment-spare-req-list-filter-v1', filterFieldDefs, { filters })

const applied = ref({ ...filters })
const tick = ref(0)

const baseColumns = [
  { title: '序号', key: 'index', width: 56, align: 'center', fixed: 'left' },
  { title: '状态', key: 'auditStatus', width: 100, fixed: 'left' },
  { title: '申请单号', key: 'reqNo', dataIndex: 'reqNo', width: 160 },
  { title: '出库状态', dataIndex: 'outboundStatus', width: 110 },
  { title: '出库单号', dataIndex: 'outboundDocNo', width: 160, ellipsis: true },
  { title: '关联设备', key: 'equipment', width: 160, ellipsis: true },
  { title: '关联工单', key: 'relatedOrders', width: 180, ellipsis: true },
  { title: '明细数', dataIndex: 'lineCount', width: 80, align: 'right' },
  { title: '申领总量', dataIndex: 'totalQty', width: 96, align: 'right' },
  { title: '申请人', dataIndex: 'applicant', width: 100 },
  { title: '申请时间', dataIndex: 'createdAt', width: 160 },
  { title: '审核人', dataIndex: 'auditor', width: 100 },
  { title: '审核时间', dataIndex: 'auditedAt', width: 160 },
  { title: '操作', key: 'action', width: 160, fixed: 'right' },
]

const { columnSettings, columnDrawerOpen, displayColumns, tableScrollX, defaultColumnSettings } =
  useTableColumnSettings('equipment-spare-req-cols-v2', baseColumns, { minScrollX: 1500 })

const list = computed(() => {
  void tick.value
  void spareRequisitionState.items.length
  return listSpareRequisitions(applied.value)
})

function cell(record, column) {
  const v = record[column.dataIndex]
  return v != null && String(v).trim() !== '' ? v : '—'
}

function equipmentText(record) {
  if (Array.isArray(record.equipments) && record.equipments.length) {
    return (
      record.equipments
        .map((d) => `${d.code || ''} ${d.name || ''}`.trim())
        .filter(Boolean)
        .join('；') || '—'
    )
  }
  const text = `${record.equipmentCode || ''} ${record.equipmentName || ''}`.trim()
  return text || '—'
}

function relatedOrderText(record) {
  if (Array.isArray(record.relatedOrders) && record.relatedOrders.length) {
    return (
      record.relatedOrders
        .map((o) => o.label || o.orderNo)
        .filter(Boolean)
        .join('；') || '—'
    )
  }
  const parts = []
  if (record.repairOrderNo) parts.push(`维修 ${record.repairOrderNo}`)
  if (record.maintainOrderNo) parts.push(`保养 ${record.maintainOrderNo}`)
  return parts.join('；') || '—'
}

function auditColor(status) {
  if (status === SPARE_REQ_AUDIT.APPROVED) return 'success'
  if (status === SPARE_REQ_AUDIT.REJECTED) return 'error'
  return 'processing'
}

function handleSearch() {
  applied.value = { ...filters }
}

function handleReset() {
  filters.auditStatus = undefined
  filters.outboundStatus = undefined
  filters.reqNo = ''
  filters.applicant = ''
  filters.equipment = ''
  handleSearch()
}

function openCreate() {
  openCreateTab(router, openTab, {
    path: CREATE_PATH,
    title: '申请备件',
  })
}

function openDetail(record) {
  if (!record?.id) return
  const path = `${LIST_PATH}/${record.id}`
  openTab(path, `备件申领 ${record.reqNo || ''}`.trim())
  router.push({ name: 'equipment-spare-requisition-detail', params: { id: record.id } })
}

function onApprove(record) {
  Modal.confirm({
    title: '审核通过',
    content: `确认通过申请单 ${record.reqNo}？通过后将生成备件出库单。`,
    okText: '审核通过',
    onOk() {
      const res = approveSpareRequisition(record.id)
      if (!res.ok) {
        message.warning(res.message)
        return
      }
      const nos = res.record.outboundDocNo || ''
      message.success(nos ? `已通过，出库单 ${nos}` : '已通过')
      tick.value += 1
    },
  })
}

function onReject(record) {
  Modal.confirm({
    title: '审核驳回',
    content: `确认驳回申请单 ${record.reqNo}？`,
    okText: '驳回',
    okType: 'danger',
    onOk() {
      const res = rejectSpareRequisition(record.id, '')
      if (!res.ok) {
        message.warning(res.message)
        return
      }
      message.success('已驳回')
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
