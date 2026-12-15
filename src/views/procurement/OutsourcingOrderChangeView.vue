<template>
  <div class="order-change-page list-page">
    <div class="filter-card">
      <a-form :model="filters" layout="inline" class="filter-form horizontal-form">
        <ListFilterBar
          :field-count="visibleFilterCount"
          show-filter-setting
          search-text="搜索"
          reset-text="清空"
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
                  placeholder="请选择"
                  size="small"
                  :options="outsourcingPriceChangeStatusOptions"
                />
              </a-form-item>
            </template>
            <template #changeNo>
              <a-form-item label="变更单号">
                <a-input
                  v-model:value="filters.changeNo"
                  allow-clear
                  placeholder="请输入"
                  size="small"
                />
              </a-form-item>
            </template>
            <template #supplierName>
              <a-form-item label="供应商">
                <a-input
                  v-model:value="filters.supplierName"
                  allow-clear
                  placeholder="请输入"
                  size="small"
                />
              </a-form-item>
            </template>
            <template #outsourcingOrderNo>
              <a-form-item label="外协单号">
                <a-input
                  v-model:value="filters.outsourcingOrderNo"
                  allow-clear
                  placeholder="请输入"
                  size="small"
                />
              </a-form-item>
            </template>
            <template #creator>
              <a-form-item label="发起人">
                <a-input
                  v-model:value="filters.creator"
                  allow-clear
                  placeholder="请输入"
                  size="small"
                />
              </a-form-item>
            </template>
            <template #createdRange>
              <a-form-item label="发起时间">
                <a-range-picker
                  v-model:value="filters.createdRange"
                  size="small"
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
      <a-space wrap :size="8">
        <a-button type="primary" size="small" @click="openInitiateChange">
          <PlusOutlined />
          发起变更
        </a-button>
        <a-button size="small" @click="openToolbarApprove">
          <CheckOutlined />
          审核
        </a-button>
      </a-space>
      <a-space :size="4" class="toolbar-icons">
        <a-tooltip title="刷新">
          <a-button type="text" size="small" @click="handleSearch">
            <ReloadOutlined />
          </a-button>
        </a-tooltip>
      </a-space>
    </div>

    <a-alert type="info" show-icon class="summary-bar" :banner="false">
      <template #message>
        <span>
          当前表格已选择 <strong>{{ selectedRowKeys.length }}</strong> 项
          <a-button type="link" size="small" @click="selectedRowKeys = []">清空</a-button>
          共计 {{ filteredList.length }} 条变更单。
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
        :row-selection="rowSelection"
        :pagination="false"
        :scroll="{ x: 1680 }"
      >
        <template #bodyCell="{ column, record, index }">
          <template v-if="column.key === 'index'">
            {{ (pagination.current - 1) * pagination.pageSize + index + 1 }}
          </template>
          <template v-else-if="column.key === 'status'">
            <a-tag :color="outsourcingPriceChangeStatusColor(record.status)">{{
              record.status
            }}</a-tag>
          </template>
          <template v-else-if="column.key === 'changeNo'">
            <a class="link-code" @click="openChange(record)">{{ record.changeNo }}</a>
          </template>
          <template v-else-if="column.key === 'outsourcingOrderNo'">
            <a class="link-code" @click="openOrderDetail(record)">{{
              record.outsourcingOrderNo || '—'
            }}</a>
          </template>
          <template v-else-if="column.key === 'supplier'">
            {{ supplierDisplay(record) }}
          </template>
          <template v-else-if="column.key === 'reasonType'">
            {{ formatOutsourcingPriceChangeReason(record.reasonType) }}
          </template>
          <template v-else-if="column.key === 'deltaAmountExTax'">
            <span :class="deltaClass(record.deltaAmountExTax)">
              {{ formatOutsourcingPriceChangeMoney(record.deltaAmountExTax) }}
            </span>
          </template>
          <template v-else-if="column.key === 'deltaAmountInTax'">
            <span :class="deltaClass(record.deltaAmountInTax)">
              {{ formatOutsourcingPriceChangeMoney(record.deltaAmountInTax) }}
            </span>
          </template>
          <template v-else-if="column.key === 'creator'">
            {{ record.creator || record.submitter || '—' }}
          </template>
          <template v-else-if="column.key === 'createdAt'">
            {{ record.submittedAt || record.createdAt || '—' }}
          </template>
          <template v-else-if="column.key === 'approver'">
            {{ record.approver || '—' }}
          </template>
          <template v-else-if="column.key === 'approvedAt'">
            {{ record.approvedAt || '—' }}
          </template>
          <template v-else-if="column.key === 'actions'">
            <a-space :size="8" wrap>
              <!-- 草稿/已驳回另加作废；待审核：撤消审核、审核、驳回；已通过/已作废无按钮 -->
              <a v-if="canEdit(record)" @click="openEdit(record)">编辑</a>
              <a v-if="canSubmitDraft(record)" @click="handleSubmit(record)">提交审核</a>
              <a v-if="canResubmit(record)" @click="handleSubmit(record)">再次提交</a>
              <a v-if="canWithdraw(record)" @click="handleWithdraw(record)">撤消审核</a>
              <a v-if="canApprove(record)" @click="openApprove(record)">审核</a>
              <a v-if="canReject(record)" class="danger-link" @click="handleReject(record)">驳回</a>
              <a v-if="canCancel(record)" class="danger-link" @click="handleCancel(record)">作废</a>
            </a-space>
          </template>
        </template>
      </a-table>
      <div class="table-pagination">
        <a-pagination
          v-model:current="pagination.current"
          v-model:page-size="pagination.pageSize"
          size="small"
          show-size-changer
          :total="filteredList.length"
          :show-total="(total) => `共 ${total} 条`"
        />
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed, reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import dayjs from 'dayjs'
import { Modal, message } from 'ant-design-vue'
import { CheckOutlined, PlusOutlined, ReloadOutlined } from '@ant-design/icons-vue'
import {
  cancelOutsourcingPriceChange,
  getOutsourcingPriceChangeById,
  listAllOutsourcingPriceChanges,
  outsourcingPriceChangeState,
  rejectOutsourcingPriceChange,
  submitExistingOutsourcingPriceChange,
  withdrawOutsourcingPriceChange,
} from '@/store/outsourcingPriceChangeStore'
import { getOutsourcingOrderById } from '@/store/outsourcingOrderStore'
import {
  formatOutsourcingPriceChangeMoney,
  formatOutsourcingPriceChangeReason,
  OUTSOURCING_PRICE_CHANGE_STATUS,
  outsourcingPriceChangeStatusColor,
  outsourcingPriceChangeStatusOptions,
} from '@/utils/outsourcingPriceChange'
import { openCreateTab } from '@/utils/openCreateTab'
import { useTabs } from '@/composables/useTabs'
import ListFilterBar from '@/components/ListFilterBar.vue'
import ListFilterFields from '@/components/ListFilterFields.vue'
import ListFilterSettingModal from '@/components/ListFilterSettingModal.vue'
import { useListFilterSettings } from '@/composables/useListFilterSettings'

defineOptions({ name: 'OutsourcingOrderChangeView' })

const router = useRouter()
const { openTab } = useTabs()

const filters = reactive({
  status: undefined,
  changeNo: '',
  supplierName: '',
  outsourcingOrderNo: '',
  creator: '',
  createdRange: null,
})

const filterFieldDefs = [
  { key: 'status', label: '状态', defaultVisible: true, clearTo: undefined },
  { key: 'changeNo', label: '变更单号', defaultVisible: true, clearTo: '' },
  { key: 'supplierName', label: '供应商', defaultVisible: true, clearTo: '' },
  { key: 'outsourcingOrderNo', label: '外协单号', defaultVisible: true, clearTo: '' },
  { key: 'creator', label: '发起人', defaultVisible: true, clearTo: '' },
  { key: 'createdRange', label: '发起时间', defaultVisible: true, clearTo: null },
]

const {
  filterSettings,
  filterSettingOpen,
  defaultFilterSettings,
  visibleFilterKeys,
  visibleFilterCount,
  applyFilterSettings,
  openFilterSetting,
} = useListFilterSettings('outsourcing-order-change-filter-v1', filterFieldDefs, { filters })

const appliedFilters = ref({ ...filters, createdRange: null })
const pagination = reactive({ current: 1, pageSize: 10 })
const selectedRowKeys = ref([])
const tick = ref(0)

const rowSelection = computed(() => ({
  selectedRowKeys: selectedRowKeys.value,
  onChange: (keys) => {
    selectedRowKeys.value = keys
  },
}))

const columns = [
  { title: '序号', key: 'index', width: 56, align: 'center', fixed: 'left' },
  { title: '状态', key: 'status', width: 90, fixed: 'left' },
  { title: '变更单号', key: 'changeNo', width: 160, fixed: 'left' },
  { title: '外协单号', key: 'outsourcingOrderNo', width: 150 },
  { title: '供应商', key: 'supplier', width: 160, ellipsis: true },
  { title: '变更原因', key: 'reasonType', width: 140, ellipsis: true },
  { title: '差额（不含税）', key: 'deltaAmountExTax', width: 130, align: 'right' },
  { title: '差额（含税）', key: 'deltaAmountInTax', width: 120, align: 'right' },
  { title: '发起人', key: 'creator', width: 90 },
  { title: '发起时间', key: 'createdAt', width: 140 },
  { title: '审核人', key: 'approver', width: 90 },
  { title: '审核时间', key: 'approvedAt', width: 140 },
  { title: '操作', key: 'actions', width: 300, fixed: 'right' },
]

function inCreatedRange(createdAt, range) {
  if (!range || !range[0] || !range[1]) return true
  const t = dayjs(createdAt)
  if (!t.isValid()) return false
  const start = dayjs(range[0]).startOf('day')
  const end = dayjs(range[1]).endOf('day')
  return (t.isAfter(start) || t.isSame(start)) && (t.isBefore(end) || t.isSame(end))
}

/** 供应商：变更单落库优先，否则从外协订单反查 */
function supplierDisplay(record) {
  const fromChange = String(record.supplierName || '').trim()
  if (fromChange) return fromChange
  const order = getOutsourcingOrderById(record.outsourcingOrderId)
  return String(order?.supplier || '').trim() || '—'
}

function deltaClass(val) {
  const n = Number(val)
  if (!Number.isFinite(n) || n === 0) return ''
  return n > 0 ? 'delta-up' : 'delta-down'
}

const filteredList = computed(() => {
  void outsourcingPriceChangeState.orders
  void tick.value
  const f = appliedFilters.value
  const changeNo = String(f.changeNo || '')
    .trim()
    .toLowerCase()
  const supplier = String(f.supplierName || '')
    .trim()
    .toLowerCase()
  const outsourcingOrderNo = String(f.outsourcingOrderNo || '')
    .trim()
    .toLowerCase()
  const creator = String(f.creator || '')
    .trim()
    .toLowerCase()
  return listAllOutsourcingPriceChanges().filter((item) => {
    if (f.status && item.status !== f.status) return false
    if (
      changeNo &&
      !String(item.changeNo || '')
        .toLowerCase()
        .includes(changeNo)
    )
      return false
    if (supplier && !supplierDisplay(item).toLowerCase().includes(supplier)) return false
    if (
      outsourcingOrderNo &&
      !String(item.outsourcingOrderNo || '')
        .toLowerCase()
        .includes(outsourcingOrderNo)
    )
      return false
    if (
      creator &&
      !String(item.creator || item.submitter || '')
        .toLowerCase()
        .includes(creator)
    )
      return false
    if (!inCreatedRange(item.submittedAt || item.createdAt, f.createdRange)) return false
    return true
  })
})

const pagedList = computed(() => {
  const start = (pagination.current - 1) * pagination.pageSize
  return filteredList.value.slice(start, start + pagination.pageSize)
})

function handleSearch() {
  appliedFilters.value = {
    ...filters,
    createdRange: filters.createdRange ? [...filters.createdRange] : null,
  }
  pagination.current = 1
  tick.value += 1
}

function handleReset() {
  filters.status = undefined
  filters.changeNo = ''
  filters.supplierName = ''
  filters.outsourcingOrderNo = ''
  filters.creator = ''
  filters.createdRange = null
  handleSearch()
}

function getSelectedChange() {
  if (selectedRowKeys.value.length !== 1) return null
  return getOutsourcingPriceChangeById(selectedRowKeys.value[0])
}

function canEdit(record) {
  return (
    record?.status === OUTSOURCING_PRICE_CHANGE_STATUS.DRAFT ||
    record?.status === OUTSOURCING_PRICE_CHANGE_STATUS.REJECTED
  )
}

function canSubmitDraft(record) {
  return record?.status === OUTSOURCING_PRICE_CHANGE_STATUS.DRAFT
}

function canResubmit(record) {
  return record?.status === OUTSOURCING_PRICE_CHANGE_STATUS.REJECTED
}

function canApprove(record) {
  return record?.status === OUTSOURCING_PRICE_CHANGE_STATUS.PENDING
}

function canWithdraw(record) {
  return record?.status === OUTSOURCING_PRICE_CHANGE_STATUS.PENDING
}

function canReject(record) {
  return record?.status === OUTSOURCING_PRICE_CHANGE_STATUS.PENDING
}

/** 草稿 / 已驳回可作废（待审须先撤消） */
function canCancel(record) {
  return (
    record?.status === OUTSOURCING_PRICE_CHANGE_STATUS.DRAFT ||
    record?.status === OUTSOURCING_PRICE_CHANGE_STATUS.REJECTED
  )
}

function refresh() {
  tick.value += 1
}

function openOrderDetail(record) {
  const orderId = record?.outsourcingOrderId
  if (!orderId) {
    message.warning('未关联外协订单')
    return
  }
  const path = `/procurement/outsourcing-orders/${orderId}`
  openTab(path, `外协订单 ${record.outsourcingOrderNo || ''}`.trim())
  router.push(path)
}

function openEdit(record) {
  if (!canEdit(record)) {
    message.warning('仅草稿或已驳回可编辑')
    return
  }
  const path = `/procurement/outsourcing-order-changes/${record.id}/edit`
  openTab(path, `编辑订单变更 ${record.changeNo || ''}`.trim())
  router.push(path)
}

function openApprove(record) {
  if (!canApprove(record)) {
    message.warning('仅「待审核」的变更单可审核')
    return
  }
  const path = `/procurement/outsourcing-order-changes/${record.id}/approve`
  openTab(path, `审核订单变更 ${record.changeNo || ''}`.trim())
  router.push(path)
}

/** 变更单号进入变更单独立详情，不跳外协订单 */
function openChange(record) {
  if (!record?.id) return
  const path = `/procurement/outsourcing-order-changes/${record.id}`
  openTab(path, `变更单详情 ${record.changeNo || ''}`.trim())
  router.push(path)
}

function handleSubmit(record) {
  const res = submitExistingOutsourcingPriceChange(record.id)
  if (!res.ok) {
    message.warning(res.message)
    return
  }
  message.success(res.message || '已提交审核')
  refresh()
}

function handleWithdraw(record) {
  Modal.confirm({
    title: '撤消审核',
    content: `确认撤消「${record.changeNo}」的审核？撤消后变为草稿，可继续编辑。`,
    onOk: () => {
      const res = withdrawOutsourcingPriceChange(record.id)
      if (!res.ok) {
        message.warning(res.message)
        return
      }
      message.success(res.message || '已撤消为草稿')
      refresh()
    },
  })
}

function handleReject(record) {
  Modal.confirm({
    title: '驳回变更单',
    content: `确认驳回「${record.changeNo}」？`,
    okType: 'danger',
    okText: '驳回',
    onOk: () => {
      const res = rejectOutsourcingPriceChange(record.id)
      if (!res.ok) {
        message.warning(res.message)
        return
      }
      message.success(res.message || '已驳回')
      refresh()
    },
  })
}

function handleCancel(record) {
  Modal.confirm({
    title: '作废变更单',
    content: `确认作废「${record.changeNo}」？`,
    okType: 'danger',
    okText: '作废',
    onOk: () => {
      const res = cancelOutsourcingPriceChange(record.id)
      if (!res.ok) {
        message.warning(res.message)
        return
      }
      message.success(res.message || '已作废')
      selectedRowKeys.value = []
      refresh()
    },
  })
}

function openToolbarApprove() {
  const row = getSelectedChange()
  if (!row) {
    message.warning('请勾选一条待审变更单')
    return
  }
  if (!canApprove(row)) {
    message.warning('仅「待审核」的变更单可审核')
    return
  }
  openApprove(row)
}

function openInitiateChange() {
  openCreateTab(router, openTab, {
    path: '/procurement/outsourcing-order-changes/new',
    title: '发起订单变更',
  })
}
</script>

<style lang="less" scoped>
.order-change-page {
  .danger-link {
    color: #ff4d4f;
  }

  .link-code {
    color: #1677ff;
    cursor: pointer;
  }

  .delta-up {
    color: #cf1322;
  }

  .delta-down {
    color: #389e0d;
  }

  .horizontal-form {
    width: 100%;

    :deep(.ant-form-item) {
      width: 100%;
      margin-bottom: 0;
    }

    :deep(.ant-form-item-row) {
      flex-wrap: nowrap;
      align-items: center;
    }

    :deep(.ant-form-item-label > label) {
      height: 24px;
      line-height: 24px;
      font-size: 13px;
    }

    .filter-actions-item {
      :deep(.ant-form-item-label) {
        display: none;
      }
    }
  }
}
</style>
