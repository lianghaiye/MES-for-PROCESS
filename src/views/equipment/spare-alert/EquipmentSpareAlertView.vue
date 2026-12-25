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
            <template #alertKind>
              <a-form-item label="预警">
                <a-select
                  v-model:value="filters.alertKind"
                  allow-clear
                  size="small"
                  placeholder="全部"
                  style="width: 100%"
                  :options="kindOpts"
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
            <template #spec>
              <a-form-item label="规格型号">
                <a-input v-model:value="filters.spec" allow-clear size="small" placeholder="模糊" />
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
        <a-tooltip :title="selectedKeys.length ? '' : '请先勾选超低备件'">
          <span>
            <a-button
              type="primary"
              size="small"
              :disabled="!selectedKeys.length"
              @click="openBatchPurchase"
            >
              批量采购（{{ selectedKeys.length }}）
            </a-button>
          </span>
        </a-tooltip>
        <span class="toolbar-hint"
          >只列出已开预警且超低或超高的启用备件。超低可勾选后生成采购申请或采购订单。</span
        >
      </a-space>
      <TableColumnSettingButton @click="columnDrawerOpen = true" />
    </div>

    <div class="table-card">
      <a-table
        :columns="displayColumns"
        :data-source="pagedRows"
        row-key="id"
        size="small"
        bordered
        :pagination="false"
        :row-selection="rowSelection"
        :scroll="{ x: tableScrollX }"
        :locale="{ emptyText: '当前没有超限的备件' }"
      >
        <template #bodyCell="{ column, record, index }">
          <template v-if="column.key === 'index'">{{ rowIndex(index) }}</template>
          <template v-else-if="column.key === 'alertKind'">
            <a-tag v-if="record.alertKind === SPARE_ALERT_KIND.ABOVE_MAX" color="error">超高</a-tag>
            <a-tag v-else color="warning">超低</a-tag>
          </template>
          <template v-else-if="column.key === 'code'">
            <a class="link-code" @click.prevent="openDetail(record)">{{ record.code || '—' }}</a>
          </template>
          <template v-else-if="column.key === 'onHand'">
            {{ formatQtyWithUnit(record.onHand, record.unit) }}
          </template>
          <template v-else-if="column.key === 'minStockQty'">
            {{ displayQty(record.minStockQty) }}
          </template>
          <template v-else-if="column.key === 'maxStockQty'">
            {{ displayQty(record.maxStockQty) }}
          </template>
          <template v-else-if="column.key === 'action'">
            <a-button
              v-if="record.alertKind === SPARE_ALERT_KIND.BELOW_MIN"
              type="link"
              size="small"
              @click="openPurchase([record])"
            >
              备件采购
            </a-button>
            <span v-else>—</span>
          </template>
          <template v-else>{{ cell(record, column) }}</template>
        </template>
      </a-table>
      <div class="table-pagination">
        <a-pagination
          v-model:current="pagination.current"
          v-model:page-size="pagination.pageSize"
          :total="rows.length"
          size="small"
          show-size-changer
          :page-size-options="['10', '20', '50', '100']"
          :show-total="(t) => `共 ${t} 条`"
        />
      </div>
    </div>

    <TableColumnSettingDrawer
      v-model:open="columnDrawerOpen"
      v-model:settings="columnSettings"
      :default-settings="defaultColumnSettings"
    />

    <a-modal
      v-model:open="purchaseOpen"
      title="生成采购"
      :width="520"
      :mask-closable="false"
      destroy-on-close
      @cancel="purchaseOpen = false"
    >
      <div class="modal-basic-card">
        <div class="section-title">基本信息</div>
        <a-form layout="inline" class="header-form horizontal-form">
          <a-row :gutter="[12, 8]" style="width: 100%">
            <a-col :span="24">
              <a-form-item label="已选备件">
                <span>{{ purchaseRows.length }} 项</span>
              </a-form-item>
            </a-col>
            <a-col :span="24">
              <a-form-item label="生成单据" required>
                <a-radio-group v-model:value="purchaseDocType" size="small">
                  <a-radio value="requisition">采购申请</a-radio>
                  <a-radio value="order">采购订单</a-radio>
                </a-radio-group>
              </a-form-item>
            </a-col>
          </a-row>
        </a-form>
      </div>
      <template #footer>
        <a-button @click="purchaseOpen = false">取消</a-button>
        <a-button type="primary" @click="confirmPurchase">确定</a-button>
      </template>
    </a-modal>
  </div>
</template>

<script>
export default { name: 'EquipmentSpareAlertView' }
</script>

<script setup>
import { computed, reactive, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { message } from 'ant-design-vue'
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
import { formatQty, formatQtyWithUnit } from '@/utils/numberFormat'
import { saveSpareAlertPurchaseDraft } from '@/utils/spareAlertPurchaseDraft'
import {
  listSpareStockAlerts,
  SPARE_ALERT_KIND,
  SPARE_ALERT_KIND_OPTIONS,
} from '@/utils/spareStockAlert'

const router = useRouter()
const { openTab } = useTabs()
const purchaseReqPage = findCreatePageByListPath('/procurement/purchase-req')
const purchaseOrderPage = findCreatePageByListPath('/procurement/purchase-orders')
const selectedKeys = ref([])
const purchaseOpen = ref(false)
const purchaseDocType = ref('requisition')
const purchaseRows = ref([])

const filters = reactive({
  alertKind: undefined,
  code: '',
  name: '',
  spec: '',
})
const kindOpts = SPARE_ALERT_KIND_OPTIONS
const filterFieldDefs = [
  { key: 'alertKind', label: '预警', defaultVisible: true, clearTo: undefined },
  { key: 'code', label: '备件编码', defaultVisible: true, clearTo: '' },
  { key: 'name', label: '备件名称', defaultVisible: true, clearTo: '' },
  { key: 'spec', label: '规格型号', defaultVisible: true, clearTo: '' },
]
const {
  filterSettings,
  filterSettingOpen,
  defaultFilterSettings,
  visibleFilterKeys,
  visibleFilterCount,
  applyFilterSettings,
  openFilterSetting,
} = useListFilterSettings('equipment-spare-alert-filter-v1', filterFieldDefs, { filters })

const applied = ref({ ...filters })
const pagination = reactive({ current: 1, pageSize: 10 })

const baseColumns = [
  { title: '序号', key: 'index', width: 56, align: 'center' },
  { title: '预警', key: 'alertKind', width: 80 },
  { title: '备件编码', key: 'code', dataIndex: 'code', width: 110 },
  { title: '备件名称', dataIndex: 'name', width: 140 },
  { title: '规格型号', dataIndex: 'spec', width: 120, ellipsis: true },
  { title: '当前库存', key: 'onHand', width: 140, align: 'right' },
  { title: '最低库存', key: 'minStockQty', width: 100, align: 'right' },
  { title: '最高库存', key: 'maxStockQty', width: 100, align: 'right' },
  { title: '默认仓库', dataIndex: 'warehouse', width: 120, ellipsis: true },
  { title: '操作', key: 'action', width: 100, fixed: 'right' },
]
const { columnSettings, columnDrawerOpen, displayColumns, tableScrollX, defaultColumnSettings } =
  useTableColumnSettings('equipment-spare-alert-cols-v1', baseColumns, { minScrollX: 1100 })

const rows = computed(() => listSpareStockAlerts(applied.value))
const pagedRows = computed(() => {
  const start = (pagination.current - 1) * pagination.pageSize
  return rows.value.slice(start, start + pagination.pageSize)
})
const rowSelection = computed(() => ({
  selectedRowKeys: selectedKeys.value,
  onChange: (keys) => {
    selectedKeys.value = keys
  },
  getCheckboxProps: (record) => ({
    disabled: record.alertKind !== SPARE_ALERT_KIND.BELOW_MIN,
  }),
}))

watch(rows, (list) => {
  const maxPage = Math.max(1, Math.ceil(list.length / pagination.pageSize) || 1)
  if (pagination.current > maxPage) pagination.current = maxPage
  const allowed = new Set(
    list.filter((row) => row.alertKind === SPARE_ALERT_KIND.BELOW_MIN).map((row) => row.id),
  )
  selectedKeys.value = selectedKeys.value.filter((id) => allowed.has(id))
})

function rowIndex(index) {
  return (pagination.current - 1) * pagination.pageSize + index + 1
}

function cell(record, column) {
  const value = record[column.dataIndex]
  return value != null && String(value).trim() !== '' ? value : '—'
}

function displayQty(value) {
  return formatQty(value)
}

function handleSearch() {
  applied.value = { ...filters }
  pagination.current = 1
}

function handleReset() {
  filters.alertKind = undefined
  filters.code = ''
  filters.name = ''
  filters.spec = ''
  handleSearch()
}

function openDetail(record) {
  if (!record?.id) return
  const path = `/equipment/spare-parts/${record.id}`
  openTab(path, `备件 ${record.code || record.name || ''}`.trim())
  router.push({ name: 'equipment-spare-parts-detail', params: { id: record.id } })
}

function openPurchase(list) {
  const picked = (list || []).filter((row) => row.alertKind === SPARE_ALERT_KIND.BELOW_MIN)
  if (!picked.length) {
    message.warning('请先勾选超低备件')
    return
  }
  purchaseRows.value = picked
  purchaseDocType.value = 'requisition'
  purchaseOpen.value = true
}

function openBatchPurchase() {
  const picked = rows.value.filter((row) => selectedKeys.value.includes(row.id))
  openPurchase(picked)
}

function confirmPurchase() {
  const lines = purchaseRows.value.map((row) => ({
    code: row.code,
    qty: row.purchaseQty || 1,
    warehouse: row.warehouse,
  }))
  if (!lines.length) {
    message.warning('请先勾选超低备件')
    return
  }
  const key = saveSpareAlertPurchaseDraft(lines)
  const isOrder = purchaseDocType.value === 'order'
  const page = isOrder ? purchaseOrderPage : purchaseReqPage
  if (!page) {
    message.warning(isOrder ? '未配置新增采购订单页面' : '未配置新增采购申请页面')
    return
  }
  purchaseOpen.value = false
  openCreateTab(router, openTab, {
    path: page.newPath,
    title: isOrder ? '新增采购单' : '新增采购申请',
    query: { spareAlertKey: key },
  })
}
</script>

<style lang="less" scoped>
@import '../equipment-page.less';

.toolbar-hint {
  color: var(--text-3, #86909c);
  font-size: var(--fs-aux, 12px);
  line-height: 32px;
}

.link-code {
  color: var(--link, #307068);
  cursor: pointer;
}
</style>
