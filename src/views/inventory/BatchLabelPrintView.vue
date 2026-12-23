<template>
  <div class="process-batch-page list-page">
    <div class="filter-card">
      <a-form :model="filters" layout="inline" class="horizontal-form filter-form">
        <ListFilterBar
          storage-key="batch-label-filter-v2"
          :field-defs="filterFieldDefs"
          :filters="filters"
          search-text="搜索"
          reset-text="清空"
          @search="onFilterSearch"
          @reset="onFilterReset"
        >
          <template #batchNo>
            <a-form-item label="批次号">
              <a-input
                v-model:value="filters.batchNo"
                size="small"
                allow-clear
                placeholder="请输入批次号"
              />
            </a-form-item>
          </template>
          <template #docNo>
            <a-form-item label="单号">
              <a-input
                v-model:value="filters.docNo"
                size="small"
                allow-clear
                placeholder="入库单号 / 化验单号"
              />
            </a-form-item>
          </template>
          <template #itemName>
            <a-form-item label="物料名称">
              <a-input
                v-model:value="filters.itemName"
                size="small"
                allow-clear
                placeholder="请输入物料名称"
              />
            </a-form-item>
          </template>
          <template #itemCode>
            <a-form-item label="物料编号">
              <a-input
                v-model:value="filters.itemCode"
                size="small"
                allow-clear
                placeholder="请输入物料编号"
              />
            </a-form-item>
          </template>
          <template #source>
            <a-form-item label="来源">
              <a-select
                v-model:value="filters.source"
                size="small"
                allow-clear
                placeholder="请选择"
                :options="sourceOpts"
              />
            </a-form-item>
          </template>
          <template #locationType>
            <a-form-item label="位置类型">
              <a-select
                v-model:value="filters.locationType"
                size="small"
                allow-clear
                placeholder="请选择"
                :options="locationTypeOpts"
              />
            </a-form-item>
          </template>
          <template #inboundLocation>
            <a-form-item label="入库位置">
              <a-input
                v-model:value="filters.inboundLocation"
                size="small"
                allow-clear
                placeholder="请输入入库位置"
              />
            </a-form-item>
          </template>
          <template #inboundType>
            <a-form-item label="入库类型">
              <a-select
                v-model:value="filters.inboundType"
                size="small"
                allow-clear
                placeholder="请选择"
                :options="inboundTypeOpts"
              />
            </a-form-item>
          </template>
          <template #workCenter>
            <a-form-item label="工作中心">
              <a-select
                v-model:value="filters.workCenter"
                size="small"
                allow-clear
                show-search
                option-filter-prop="label"
                placeholder="请选择"
                :options="workCenterOpts"
              />
            </a-form-item>
          </template>
          <template #supplier>
            <a-form-item label="供应商">
              <a-input
                v-model:value="filters.supplier"
                size="small"
                allow-clear
                placeholder="请输入供应商"
              />
            </a-form-item>
          </template>
          <template #inboundTime>
            <a-form-item label="入库时间">
              <a-range-picker
                v-model:value="filters.inboundTime"
                size="small"
                style="width: 100%"
                :placeholder="['开始日期', '结束日期']"
              />
            </a-form-item>
          </template>
        </ListFilterBar>
      </a-form>
    </div>
    <a-tabs v-model:activeKey="listTab" size="small" class="list-status-tabs" @change="onTabChange">
      <a-tab-pane key="pending" :tab="`待打印 (${pendingCount})`" />
      <a-tab-pane key="printed" :tab="`已打印 (${printedCount})`" />
    </a-tabs>
    <div class="table-card">
      <div class="toolbar">
        <a-space>
          <a-button
            type="primary"
            size="small"
            :disabled="!selectedRowKeys.length"
            @click="openPrint"
          >
            打印标签{{ selectedRowKeys.length ? ` (${selectedRowKeys.length})` : '' }}
          </a-button>
          <a-button
            v-if="listTab === 'pending'"
            size="small"
            :disabled="!selectedRowKeys.length"
            @click="markSelectedPrinted"
          >
            标记已打印
          </a-button>
          <span class="hint"
            >支持未确认入库预打、在库补打、勾选后统一打印。二维码含批次号与批次数量。标签上的含量与批次属性取打印时已完成的关联化验。</span
          >
        </a-space>
      </div>
      <a-table
        :columns="columns"
        :data-source="pagedRows"
        row-key="batchNo"
        size="small"
        bordered
        :pagination="false"
        :row-selection="{ selectedRowKeys, onChange: onSelectChange }"
        :scroll="{ x: tableScrollX }"
        :locale="{ emptyText: listTab === 'printed' ? '暂无已打印批次' : '暂无待打印批次' }"
      >
        <template #bodyCell="{ column, record, index }">
          <template v-if="column.key === 'index'">{{ rowIndex(index) }}</template>
          <template v-else-if="column.key === 'qty'">{{
            formatQtyWithUnit(record.qty, record.unit)
          }}</template>
          <template v-else-if="column.key === 'remainQty'">{{
            record.remainQty == null ? '—' : formatQtyWithUnit(record.remainQty, record.unit)
          }}</template>
          <template v-else-if="column.key === 'statusText'">
            <a-tag :color="batchStatusColor(record.statusText)">{{
              record.statusText || '—'
            }}</a-tag>
          </template>
          <template v-else-if="column.key === 'printStatus'">
            <a-tag :color="record.printStatus === '已打印' ? 'success' : 'warning'">
              {{ record.printStatus || '未打印' }}
            </a-tag>
          </template>
          <template v-else-if="column.key === 'specModel'">{{ record.specModel || '—' }}</template>
          <template v-else-if="column.key === 'locationTypeText'">{{
            record.locationTypeText || '—'
          }}</template>
          <template v-else-if="column.key === 'inboundLocation'">{{
            record.inboundLocation || '—'
          }}</template>
          <template v-else-if="column.key === 'inboundDocNo'">{{
            record.inboundDocNo || '—'
          }}</template>
          <template v-else-if="column.key === 'inboundType'">{{
            record.inboundType || '—'
          }}</template>
          <template v-else-if="column.key === 'partnerName'">{{
            record.partnerName || '—'
          }}</template>
          <template v-else-if="column.key === 'inboundTime'">{{
            record.inboundTime || '—'
          }}</template>
          <template v-else-if="column.key === 'qcNo'">
            <QcDocNoLink
              :qc-no="record.qcNo"
              :task-id="record.qcTaskId"
              :biz-scope="record.bizScope"
            />
          </template>
          <template v-else-if="column.key === 'contentText'">{{
            record.contentText || '—'
          }}</template>
          <template v-else-if="column.key === 'qcAttrText'">{{
            record.qcAttrText || '—'
          }}</template>
          <template v-else-if="column.key === 'warehouseKeeper'">{{
            record.warehouseKeeper || '—'
          }}</template>
          <template v-else-if="column.key === 'inspectedAt'">{{
            record.inspectedAt || '—'
          }}</template>
          <template v-else-if="column.key === 'inspector'">{{ record.inspector || '—' }}</template>
          <template v-else-if="column.key === 'action'">
            <a-button type="link" size="small" @click="printOne(record)">
              {{ record.printStatus === '已打印' ? '再次打印' : '打印' }}
            </a-button>
            <a-button
              v-if="record.printStatus !== '已打印'"
              type="link"
              size="small"
              @click="markOnePrinted(record)"
            >
              标记已打印
            </a-button>
          </template>
        </template>
      </a-table>
      <div class="table-pagination">
        <a-pagination
          v-model:current="pagination.current"
          v-model:page-size="pagination.pageSize"
          :total="filteredRows.length"
          size="small"
          show-size-changer
          :page-size-options="['10', '20', '50', '100']"
          :show-total="(t) => `共 ${t} 条`"
          show-quick-jumper
        />
      </div>
    </div>
    <BatchLabelPrintModal v-model:open="printOpen" :items="printItems" />
  </div>
</template>

<script setup>
import { computed, reactive, ref, watch } from 'vue'
import dayjs from 'dayjs'
import { message } from 'ant-design-vue'
import ListFilterBar from '@/components/ListFilterBar.vue'
import BatchLabelPrintModal from '@/views/inventory/components/BatchLabelPrintModal.vue'
import QcDocNoLink from '@/components/QcDocNoLink.vue'
import { listBatchLabelCatalog } from '@/utils/batchLabelItems'
import { resolveBatchAssayDisplay } from '@/utils/batchAssayDisplay'
import { formatQtyWithUnit } from '@/utils/numberFormat'
import { inboundTypeOptions } from '@/mock/inboundOptions'
import { listWorkCenterNames } from '@/store/workCenterStore'
import {
  batchLabelPrintState,
  batchLabelPrintStatus,
  markBatchLabelsPrinted,
} from '@/store/batchLabelPrintStore'
import '@/styles/process-batch-page.less'

const filters = reactive({
  batchNo: '',
  docNo: '',
  itemName: '',
  itemCode: '',
  source: undefined,
  locationType: undefined,
  inboundLocation: '',
  inboundType: undefined,
  workCenter: undefined,
  supplier: '',
  inboundTime: null,
})
const applied = reactive({ ...filters })
const pagination = reactive({ current: 1, pageSize: 20 })
const selectedRowKeys = ref([])
const printOpen = ref(false)
const printItems = ref([])
const listTab = ref('pending')

const filterFieldDefs = [
  { key: 'batchNo', label: '批次号', clearTo: '' },
  { key: 'docNo', label: '单号', clearTo: '' },
  { key: 'itemName', label: '物料名称', clearTo: '' },
  { key: 'itemCode', label: '物料编号', clearTo: '' },
  { key: 'source', label: '来源', clearTo: undefined },
  { key: 'locationType', label: '位置类型', clearTo: undefined },
  { key: 'inboundLocation', label: '入库位置', clearTo: '' },
  { key: 'inboundType', label: '入库类型', clearTo: undefined },
  { key: 'workCenter', label: '工作中心', clearTo: undefined },
  { key: 'supplier', label: '供应商', clearTo: '' },
  { key: 'inboundTime', label: '入库时间', clearTo: null },
]
const locationTypeOpts = [
  { label: '仓库', value: '仓库' },
  { label: '储罐', value: '储罐' },
]
const inboundTypeOpts = inboundTypeOptions.map((value) => ({ label: value, value }))
const workCenterOpts = listWorkCenterNames().map((value) => ({ label: value, value }))
const sourceOpts = [
  { label: '待入库预打', value: '待入库预打' },
  { label: '在库批次', value: '在库批次' },
  { label: '流程批次', value: '流程批次' },
  { label: '入库批次', value: '入库批次' },
]
const columns = [
  { title: '序号', key: 'index', width: 64, align: 'center', fixed: 'left' },
  { title: '打印状态', key: 'printStatus', width: 100, fixed: 'left' },
  { title: '状态', key: 'statusText', width: 100, fixed: 'left' },
  { title: '批次号', dataIndex: 'batchNo', width: 160 },
  { title: '物料名称', dataIndex: 'itemName', width: 140, ellipsis: true },
  { title: '物料编码', dataIndex: 'itemCode', width: 120, ellipsis: true },
  { title: '规格', key: 'specModel', dataIndex: 'specModel', width: 120, ellipsis: true },
  { title: '位置类型', key: 'locationTypeText', width: 90 },
  { title: '入库位置', key: 'inboundLocation', width: 120, ellipsis: true },
  { title: '批次数量', key: 'qty', width: 120, align: 'right' },
  { title: '剩余数量', key: 'remainQty', width: 120, align: 'right' },
  { title: '化验单号', key: 'qcNo', width: 160, ellipsis: true },
  { title: '含量', key: 'contentText', width: 90, align: 'right' },
  { title: '批次属性', key: 'qcAttrText', width: 180, ellipsis: true },
  { title: '来源', dataIndex: 'source', width: 110 },
  { title: '入库单号', key: 'inboundDocNo', dataIndex: 'inboundDocNo', width: 150, ellipsis: true },
  { title: '入库类型', key: 'inboundType', width: 110 },
  { title: '工作中心/供应商', key: 'partnerName', width: 150, ellipsis: true },
  { title: '入库时间', key: 'inboundTime', width: 160 },
  { title: '仓库员', key: 'warehouseKeeper', width: 100 },
  { title: '化验时间', key: 'inspectedAt', width: 160 },
  { title: '化验人', key: 'inspector', width: 100 },
  { title: '操作', key: 'action', width: 160, fixed: 'right' },
]
const tableScrollX = columns.reduce((sum, col) => sum + (Number(col.width) || 100), 0)

const catalog = computed(() => {
  void batchLabelPrintState.printed
  return listBatchLabelCatalog().map((row) => {
    const assay = resolveBatchAssayDisplay(row.batchNo)
    return {
      ...row,
      printStatus: batchLabelPrintStatus(row.batchNo),
      qcNo: assay.qcNo,
      qcTaskId: assay.qcTaskId,
      bizScope: assay.bizScope,
      contentText: assay.contentText,
      qcAttrText: assay.qcAttrText,
      inspectedAt: assay.completed ? assay.inspectedAt : '',
      inspector: assay.completed ? assay.inspector : '',
    }
  })
})

function includesKw(value, keyword) {
  const kw = String(keyword || '')
    .trim()
    .toLowerCase()
  if (!kw) return true
  return String(value || '')
    .toLowerCase()
    .includes(kw)
}

function inInboundRange(value, range) {
  if (!range?.[0] || !range?.[1]) return true
  if (!value) return false
  const at = dayjs(value)
  if (!at.isValid()) return false
  return !at.isBefore(dayjs(range[0]).startOf('day')) && !at.isAfter(dayjs(range[1]).endOf('day'))
}

const searchedRows = computed(() => {
  return catalog.value.filter((row) => {
    if (!includesKw(row.batchNo, applied.batchNo)) return false
    if (!includesKw(row.itemName, applied.itemName)) return false
    if (!includesKw(row.itemCode, applied.itemCode)) return false
    const docKw = String(applied.docNo || '')
      .trim()
      .toLowerCase()
    if (docKw) {
      const inboundHit = String(row.inboundDocNo || '')
        .toLowerCase()
        .includes(docKw)
      const qcHit = String(row.qcNo || '')
        .toLowerCase()
        .includes(docKw)
      if (!inboundHit && !qcHit) return false
    }
    if (applied.source && row.source !== applied.source) return false
    if (applied.locationType && row.locationTypeText !== applied.locationType) return false
    if (!includesKw(row.inboundLocation, applied.inboundLocation)) return false
    if (applied.inboundType && row.inboundType !== applied.inboundType) return false
    if (applied.workCenter && row.workCenterName !== applied.workCenter) return false
    if (!includesKw(row.supplierName, applied.supplier)) return false
    if (!inInboundRange(row.inboundTime, applied.inboundTime)) return false
    return true
  })
})

const pendingCount = computed(
  () => searchedRows.value.filter((row) => row.printStatus !== '已打印').length,
)
const printedCount = computed(
  () => searchedRows.value.filter((row) => row.printStatus === '已打印').length,
)

const filteredRows = computed(() =>
  searchedRows.value.filter((row) =>
    listTab.value === 'printed' ? row.printStatus === '已打印' : row.printStatus !== '已打印',
  ),
)

const pagedRows = computed(() => {
  const start = (pagination.current - 1) * pagination.pageSize
  return filteredRows.value.slice(start, start + pagination.pageSize)
})

watch(filteredRows, (rows) => {
  const maxPage = Math.max(1, Math.ceil(rows.length / pagination.pageSize) || 1)
  if (pagination.current > maxPage) pagination.current = maxPage
})

function rowIndex(index) {
  return (pagination.current - 1) * pagination.pageSize + index + 1
}

function batchStatusColor(status) {
  const text = String(status || '')
  if (['在库', '合格', 'released'].includes(text)) return 'success'
  if (['待入库', '部分入库'].includes(text)) return 'processing'
  if (['待检', '让步接收', '待合并入库', '留位待判'].includes(text)) return 'warning'
  if (['不合格', '已拒绝', '已废弃', '过期', 'rejected', 'expired'].includes(text)) return 'error'
  return 'default'
}

function onSelectChange(keys) {
  selectedRowKeys.value = keys
}

function onTabChange() {
  selectedRowKeys.value = []
  pagination.current = 1
}

function onFilterSearch() {
  Object.assign(applied, { ...filters })
  pagination.current = 1
}

function onFilterReset() {
  filterFieldDefs.forEach((def) => {
    filters[def.key] = def.clearTo
  })
  Object.assign(applied, { ...filters })
  pagination.current = 1
}

function openPrint() {
  printItems.value = catalog.value.filter((row) => selectedRowKeys.value.includes(row.batchNo))
  printOpen.value = true
}

function printOne(record) {
  printItems.value = [record]
  printOpen.value = true
}

function markSelectedPrinted() {
  const count = markBatchLabelsPrinted(selectedRowKeys.value)
  if (!count) {
    message.warning('请先选择批次')
    return
  }
  message.success(`已标记 ${count} 批为已打印`)
  selectedRowKeys.value = []
}

function markOnePrinted(record) {
  markBatchLabelsPrinted([record.batchNo])
  message.success('已标记为已打印')
}
</script>

<style scoped>
.hint {
  color: rgba(0, 0, 0, 0.45);
  font-size: 12px;
}
.table-pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 12px;
  padding: 0 8px 8px;
}
.list-status-tabs {
  margin-bottom: 0;
  background: #fff;
  border: 1px solid var(--divider, #e5e6eb);
  border-bottom: none;
  border-radius: 6px 6px 0 0;
  padding: 0 12px;
}
.list-status-tabs :deep(.ant-tabs-nav) {
  margin: 0;
}
.list-status-tabs + .table-card {
  border-radius: 0 0 6px 6px;
}
</style>
