<template>
  <div class="list-page pending-disposition-page">
    <div class="filter-card">
      <a-form :model="filters" layout="inline" class="filter-form horizontal-form">
        <ListFilterBar
          storage-key="pending-output-disposition-filter-v1"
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
                allow-clear
                size="small"
                placeholder="全部"
                :options="statusFilterOptions"
              />
            </a-form-item>
          </template>
          <template #orderNo>
            <a-form-item label="批次指令">
              <a-input
                v-model:value="filters.orderNo"
                allow-clear
                size="small"
                placeholder="请输入批次指令"
                @press-enter="handleSearch"
              />
            </a-form-item>
          </template>
          <template #batchNo>
            <a-form-item label="产出批次">
              <a-input
                v-model:value="filters.batchNo"
                allow-clear
                size="small"
                placeholder="请输入产出批次"
                @press-enter="handleSearch"
              />
            </a-form-item>
          </template>
          <template #itemKeyword>
            <a-form-item label="物料">
              <a-input
                v-model:value="filters.itemKeyword"
                allow-clear
                size="small"
                placeholder="编码 / 名称"
                @press-enter="handleSearch"
              />
            </a-form-item>
          </template>
          <template #disposition>
            <a-form-item label="处理方式">
              <a-select
                v-model:value="filters.disposition"
                allow-clear
                size="small"
                placeholder="全部"
                :options="OUTPUT_DISPOSITION_OPTIONS"
              />
            </a-form-item>
          </template>
          <template #locationId>
            <a-form-item label="位置">
              <a-select
                v-model:value="filters.locationId"
                allow-clear
                show-search
                option-filter-prop="label"
                size="small"
                placeholder="全部"
                :options="locationFilterOptions"
              />
            </a-form-item>
          </template>
        </ListFilterBar>
      </a-form>
    </div>

    <div class="toolbar-row">
      <a-space>
        <a-button
          type="primary"
          size="small"
          :disabled="!selectedStagingKeys.length"
          @click="openMerge"
        >
          合并入库（{{ selectedStagingKeys.length }}）
        </a-button>
        <span class="selection-count">已选 {{ selectedStagingKeys.length }} 项</span>
        <a-button
          type="link"
          size="small"
          :disabled="!selectedRowKeys.length"
          @click="clearSelection"
        >
          清空
        </a-button>
      </a-space>
    </div>

    <a-alert type="info" show-icon class="summary-bar" :message="pageHint" />

    <div class="table-card">
      <a-table
        :columns="columns"
        :data-source="rows"
        row-key="key"
        size="small"
        :row-selection="rowSelection"
        :pagination="{
          pageSize: 20,
          size: 'small',
          showSizeChanger: true,
          showTotal: (n) => `共 ${n} 条`,
        }"
        :scroll="{ x: 1720 }"
        :locale="{ emptyText: tableEmptyText }"
      >
        <template #bodyCell="{ column, record }">
          <template v-if="column.key === 'index'">
            <span class="seq-no">{{ record.seqNo }}</span>
          </template>
          <template v-else-if="column.key === 'status'">
            <a-tag :color="statusColor(record.status)">{{
              BATCH_STATUS_LABEL[record.status] || record.status
            }}</a-tag>
          </template>
          <template v-else-if="column.key === 'orderNo'">
            <a class="plan-no-link" @click="goOrder(record)">{{ record.orderNo || '—' }}</a>
          </template>
          <template v-else-if="column.key === 'item'">{{
            itemLabel(record.itemId) || '—'
          }}</template>
          <template v-else-if="column.key === 'role'">{{
            OUTPUT_ROLE_LABEL[record.role] || record.role || '—'
          }}</template>
          <template v-else-if="column.key === 'disposition'">{{
            OUTPUT_DISPOSITION_LABEL[record.disposition] || '—'
          }}</template>
          <template v-else-if="column.key === 'location'">{{
            formatOutputDestinationText({
              locationId: record.locationId,
              equipmentId: record.equipmentId,
              holdStepNo: record.holdStepNo,
              order: getBatchOrder(record.orderId),
            })
          }}</template>
          <template v-else-if="column.key === 'content'">
            {{ formatContentPctText(record.content) }}
          </template>
          <template v-else-if="column.key === 'qcAttrs'">
            {{ batchAttrText(record) || '—' }}
          </template>
          <template v-else-if="column.key === 'qty'">{{
            formatQtyWithUnit(record.qty, record.unit)
          }}</template>
          <template v-else-if="column.key === 'action'">
            <a-button
              v-if="record.status === 'await_decide'"
              type="link"
              size="small"
              :disabled="record.decideDisabled"
              :title="record.decideDisabledReason"
              @click="openDecide(record)"
              >确认去向</a-button
            >
            <a-button
              v-if="record.status === 'await_reextract'"
              type="link"
              size="small"
              @click="doReextract(record)"
              >开再提指令</a-button
            >
          </template>
        </template>
      </a-table>
    </div>

    <a-modal
      :open="decideOpen"
      title="确认产出去向"
      :width="520"
      :mask-closable="false"
      destroy-on-close
      :confirm-loading="decideSaving"
      @cancel="closeDecide"
      @ok="saveDecide"
    >
      <div class="modal-basic-card">
        <div class="section-title">基本信息</div>
        <a-form layout="inline" class="horizontal-form">
          <a-row :gutter="[12, 8]" style="width: 100%">
            <a-col :span="24">
              <a-form-item label="产出">
                <span>{{ decideForm.itemLabel || '—' }}</span>
              </a-form-item>
            </a-col>
            <a-col :span="24">
              <a-form-item label="批次号">
                <span>{{ decideForm.batchNo || '—' }}</span>
              </a-form-item>
            </a-col>
            <a-col :span="24">
              <a-form-item label="检验结论">
                <a-tag
                  v-if="decideForm.inspectConclusion && decideForm.inspectConclusion !== '—'"
                  :color="inspectConclusionColor(decideForm.inspectConclusion)"
                  >{{ decideForm.inspectConclusion }}</a-tag
                >
                <span v-else>—</span>
              </a-form-item>
            </a-col>
            <a-col :span="24">
              <a-form-item label="最终去向" required>
                <a-select
                  v-model:value="decideForm.disposition"
                  size="small"
                  style="width: 100%"
                  :options="decideDispositionOptions"
                  placeholder="下游待投 / 留位待判 / 回用 / 再提 / 入库 / 废弃"
                  @change="onDecideDispositionChange"
                />
              </a-form-item>
            </a-col>
            <a-col :span="24">
              <a-form-item
                label="库位"
                :required="outputDestinationRequiresLocation(decideForm.disposition)"
              >
                <a-select
                  v-model:value="decideForm.locationId"
                  size="small"
                  allow-clear
                  show-search
                  option-filter-prop="label"
                  style="width: 100%"
                  :options="locationOptionsFor(decideForm.disposition)"
                  :placeholder="locationPlaceholder(decideForm.disposition)"
                />
              </a-form-item>
            </a-col>
          </a-row>
        </a-form>
        <p class="section-hint">
          留位待判在此确认最终去向；仅入库类须选库位，其余可空。「下游待投」不进回流料池；「回用」进回流料池。待合并入库须勾选后「合并入库」。
        </p>
      </div>
    </a-modal>

    <a-modal
      :open="mergeOpen"
      title="合并入库"
      :width="560"
      :mask-closable="false"
      destroy-on-close
      :confirm-loading="mergeSaving"
      @cancel="closeMerge"
      @ok="saveMerge"
    >
      <div class="modal-basic-card">
        <div class="section-title">基本信息</div>
        <a-form layout="inline" class="horizontal-form">
          <a-row :gutter="[12, 8]" style="width: 100%">
            <a-col :span="24">
              <a-form-item label="物料">
                <span>{{ mergeSummary.itemLabel }}</span>
              </a-form-item>
            </a-col>
            <a-col :span="12">
              <a-form-item :label="contentBasisLabel()">
                <span>{{ mergeSummary.contentText }}</span>
              </a-form-item>
            </a-col>
            <a-col :span="12">
              <a-form-item label="合计数量">
                <span>{{ mergeSummary.qtyText }}</span>
              </a-form-item>
            </a-col>
            <a-col :span="24">
              <a-form-item label="来源批令">
                <span>{{ mergeSummary.orderNos }}</span>
              </a-form-item>
            </a-col>
            <a-col :span="24">
              <a-form-item label="位置类型" required>
                <a-select
                  v-model:value="mergeForm.locationKind"
                  size="small"
                  style="width: 100%"
                  :options="formalLocationKindOptions"
                  placeholder="先选仓库或储罐"
                  @change="onMergeLocationKindChange"
                />
              </a-form-item>
            </a-col>
            <a-col :span="24">
              <a-form-item label="正式入库位置" required>
                <a-select
                  v-model:value="mergeForm.locationId"
                  size="small"
                  show-search
                  option-filter-prop="label"
                  style="width: 100%"
                  :disabled="!mergeForm.locationKind"
                  :options="formalLocationOptions"
                  :placeholder="mergeForm.locationKind ? '选择位置' : '请先选择位置类型'"
                />
              </a-form-item>
            </a-col>
          </a-row>
        </a-form>
        <p class="section-hint">
          须同物料；含量按功能参数「待合并入库含量」。可跨批令与当前所在仓/罐。确认后生成待入库的生产入库单。
        </p>
      </div>
    </a-modal>

    <BatchLabelPrintModal v-model:open="batchLabelPrintOpen" :items="batchLabelItems" />
  </div>
</template>

<script setup>
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { contentBasisLabel, withContentBasisTitles } from '@/utils/qcBatchWriteback'
import { useRouter } from 'vue-router'
import { message } from 'ant-design-vue'
import { useTabs } from '@/composables/useTabs'
import ListFilterBar from '@/components/ListFilterBar.vue'
import { formatQtyWithUnit } from '@/utils/numberFormat'
import { formatContentPctText } from '@/utils/batchContent'
import { resolveStagingMergeContent } from '@/utils/stagingMergeContent'
import { formatBatchQcAttrs } from '@/utils/qcBatchWriteback'
import {
  formatOutputDestinationText,
  listOutputLocationOptions,
  outputDestinationRequiresLocation,
  suggestDefaultOutputDestination,
} from '@/utils/outputDestination'
import { displayInspectConclusion, inspectConclusionColor } from '@/utils/inspectConclusion'
import { resolveBatchInspectInfo } from '@/utils/resolveBatchInspect'
import {
  OUTPUT_DISPOSITION_LABEL,
  OUTPUT_DISPOSITION_OPTIONS,
  OUTPUT_ROLE_LABEL,
  isPendingDecideDisposition,
  isStockOutputDisposition,
  itemLabel,
} from '@/store/processFormulaStore'
import BatchLabelPrintModal from '@/views/inventory/components/BatchLabelPrintModal.vue'
import { collectOutputBatchLabelItems } from '@/utils/outputBatchLabelPrint'
import {
  BATCH_STATUS_LABEL,
  getMaterialBatch,
  listTanks,
  materialBatchState,
} from '@/store/materialBatchStore'
import { getQcTaskById } from '@/store/qcTaskStore'
import {
  confirmOutputDisposition,
  createReextract,
  ensureDemoPendingDispositionOutputs,
  getBatchOrder,
  isOutputAssayHardGate,
  listPendingDispositionOutputs,
  mergeStagingBatchesToInbound,
} from '@/store/batchInstructionStore'

try {
  ensureDemoPendingDispositionOutputs()
} catch (error) {
  console.warn('[pending-output] 待合并入库演示数据写入失败', error)
}

onMounted(() => {
  try {
    ensureDemoPendingDispositionOutputs()
  } catch (error) {
    console.warn('[pending-output] 待合并入库演示数据写入失败', error)
  }
})

const router = useRouter()
const { openTab } = useTabs()

/** 与批次指令列表同壳：提示条文案 */
const pageHint =
  '汇总留位待判、待合并入库、下游待投、待回用、待再提。用途未定可选留位待判，后再确认去向；本页也可合并入库。确认去向为入库--仓库或入库--储罐后，以及合并入库后，可打印批次标签。硬门禁须化验合格后才能确认最终处置或回流/下游投（废弃除外）。下游待投不进回流料池。'

/** 列序对齐批次指令：序号 → 状态 → 业务列；状态不再叫「放行状态」 */
const columns = computed(() =>
  withContentBasisTitles([
    { title: '序号', key: 'index', width: 72, fixed: 'left' },
    { title: '状态', key: 'status', width: 100, fixed: 'left' },
    { title: '批次指令', key: 'orderNo', dataIndex: 'orderNo', width: 150, fixed: 'left' },
    { title: '产出批次', dataIndex: 'batchNo', width: 160 },
    { title: '角色', key: 'role', width: 90 },
    { title: '物料', key: 'item', width: 160, ellipsis: true },
    { title: '处理方式', key: 'disposition', width: 90 },
    { title: '当前去向', key: 'location', width: 168 },
    { title: '有效含量', key: 'content', width: 90, align: 'right' },
    { title: '批次属性', key: 'qcAttrs', width: 180, ellipsis: true },
    { title: '剩余', key: 'qty', width: 120, align: 'right' },
    { title: '登记时间', dataIndex: 'at', width: 150 },
    { title: '操作', key: 'action', width: 200, fixed: 'right' },
  ]),
)

/** 本页会出现的批次状态，供状态下拉。 */
const statusFilterOptions = [
  'await_decide',
  'await_staging',
  'await_hold_feed',
  'await_reuse',
  'await_reextract',
].map((value) => ({ value, label: BATCH_STATUS_LABEL[value] }))

const emptyFilters = () => ({
  orderNo: '',
  batchNo: '',
  status: undefined,
  itemKeyword: '',
  disposition: undefined,
  locationId: undefined,
})

const filters = reactive(emptyFilters())

const filterFieldDefs = [
  { key: 'status', label: '状态', clearTo: undefined },
  { key: 'orderNo', label: '批次指令', clearTo: '' },
  { key: 'batchNo', label: '产出批次', clearTo: '' },
  { key: 'itemKeyword', label: '物料', clearTo: '' },
  { key: 'disposition', label: '处理方式', clearTo: undefined },
  { key: 'locationId', label: '位置', clearTo: undefined },
]

/** 点查询后才生效，避免输入过程中表格跟着跳。 */
const appliedFilters = ref(emptyFilters())

const locationFilterOptions = computed(() =>
  listTanks().map((row) => ({ value: row.id, label: row.name })),
)

function handleSearch() {
  appliedFilters.value = {
    orderNo: String(filters.orderNo || '').trim(),
    batchNo: String(filters.batchNo || '').trim(),
    status: filters.status,
    itemKeyword: String(filters.itemKeyword || '').trim(),
    disposition: filters.disposition,
    locationId: filters.locationId,
  }
}

function handleReset() {
  filterFieldDefs.forEach((def) => {
    filters[def.key] = def.clearTo
  })
  appliedFilters.value = emptyFilters()
}

function includesText(source, keyword) {
  const key = String(keyword || '')
    .trim()
    .toLowerCase()
  if (!key) return true
  return String(source || '')
    .toLowerCase()
    .includes(key)
}

/** 已生效条件是否命中这一行。空条件不参与。 */
function matchPendingRow(row, query) {
  if (!includesText(row.orderNo, query.orderNo)) return false
  if (!includesText(row.batchNo, query.batchNo)) return false
  if (query.status && row.status !== query.status) return false
  if (query.itemKeyword && !includesText(itemLabel(row.itemId), query.itemKeyword)) return false
  if (query.disposition && row.disposition !== query.disposition) return false
  if (query.locationId && row.locationId !== query.locationId) return false
  return true
}

const tableEmptyText = computed(() => {
  const query = appliedFilters.value
  const active = Boolean(
    query.orderNo ||
    query.batchNo ||
    query.status ||
    query.itemKeyword ||
    query.disposition ||
    query.locationId,
  )
  return active ? '无匹配产出' : '暂无待处置产出'
})

const batchLabelPrintOpen = ref(false)
const batchLabelItems = ref([])

function printOutputBatchLabel(records) {
  const items = collectOutputBatchLabelItems(
    (records || []).filter((row) => isStockOutputDisposition(row.disposition)),
  )
  if (!items.length) {
    message.warning('没有可打印的批次标签')
    return
  }
  batchLabelItems.value = items
  batchLabelPrintOpen.value = true
}

const selectedRowKeys = ref([])
const selectedStagingKeys = computed(() =>
  selectedRowKeys.value.filter((key) => {
    const row = rows.value.find((r) => r.key === key)
    return row?.status === 'await_staging'
  }),
)

const rowSelection = computed(() => ({
  selectedRowKeys: selectedRowKeys.value,
  columnWidth: 48,
  fixed: true,
  onChange: (keys) => {
    selectedRowKeys.value = keys
  },
  getCheckboxProps: (record) => ({
    // 仅待合并入库可勾选合并；其它行保留但不参与合并
    disabled: record.status !== 'await_staging',
  }),
}))

function clearSelection() {
  selectedRowKeys.value = []
}

const decideOpen = ref(false)
const decideSaving = ref(false)
const decideForm = reactive({
  orderId: '',
  outputId: '',
  batchId: '',
  itemLabel: '',
  batchNo: '',
  inspectConclusion: '—',
  disposition: undefined,
  locationId: '',
  itemId: '',
  role: '',
  stepNo: null,
})

const decideDispositionOptions = computed(() =>
  OUTPUT_DISPOSITION_OPTIONS.filter((item) => !isPendingDecideDisposition(item.value)),
)

const rows = computed(() => {
  void materialBatchState.batches
  const query = appliedFilters.value
  return listPendingDispositionOutputs()
    .map((row) => ({ ...row, ...decideGate(row) }))
    .filter((row) => matchPendingRow(row, query))
    .map((row, index) => ({ ...row, seqNo: String(index + 1) }))
})

/** 筛选变化后清掉已不可见行的勾选 */
watch(rows, (list) => {
  const visible = new Set(list.map((row) => row.key))
  selectedRowKeys.value = selectedRowKeys.value.filter((key) => visible.has(key))
})

/** 与批次指令页一致：硬门禁且无合格/让步结论时，确认去向不可点。 */
function decideGate(row) {
  const order = getBatchOrder(row.orderId)
  const output = findOutput(order, row)
  const inspectConclusion = inspectConclusionOf(order, output, row)
  const assayPass = inspectConclusion === '合格' || inspectConclusion === '让步'
  const hardGate = output ? isOutputAssayHardGate(order, output) : Boolean(row.assayHardGate)
  const decideDisabled = hardGate && !assayPass
  return {
    inspectConclusion,
    decideDisabled,
    decideDisabledReason: decideDisabled
      ? '已挂产出化验硬门禁，须检验合格（或让步）后才能确认去向'
      : '',
  }
}

function findOutput(order, row) {
  const outputs = order?.outputs || []
  return (
    outputs.find((item) => item.id && item.id === row.outputId) ||
    outputs.find((item) => item.batchId && item.batchId === row.batchId) ||
    null
  )
}

function inspectConclusionOf(order, output, row) {
  const fromLink = (order?.outputQcRecords || [])
    .filter((qc) => {
      if (!output) return false
      if (qc.itemId !== output.itemId) return false
      if (output.role && qc.role && qc.role !== output.role) return false
      if (output.stepNo && qc.stepNo && Number(qc.stepNo) !== Number(output.stepNo)) return false
      return Boolean(qc.taskId || qc.qcNo)
    })
    .map((qc) => {
      const task = qc.taskId ? getQcTaskById(qc.taskId) : null
      return displayInspectConclusion(task?.qcResult || qc.qcResult)
    })
    .find((text) => text && text !== '—')
  if (fromLink) return fromLink
  const batch = getMaterialBatch(row.batchId)
  return resolveBatchInspectInfo(batch).qcResult || '—'
}

function batchAttrText(record) {
  return formatBatchQcAttrs(getMaterialBatch(record.batchId))
}

function locationOptionsFor(disposition) {
  return listOutputLocationOptions(disposition)
}

/** 正式入库先选类型：仓库=料仓 silo，储罐=tank。 */
const formalLocationKindOptions = [
  { value: 'silo', label: '仓库' },
  { value: 'tank', label: '储罐' },
]

const formalLocationOptions = computed(() => {
  const kind = mergeForm.locationKind
  if (!kind) return []
  return listTanks()
    .filter((row) => (row.kind === 'tank' ? 'tank' : 'silo') === kind)
    .map((row) => ({ value: row.id, label: row.name }))
})

function locationPlaceholder(disposition) {
  if (outputDestinationRequiresLocation(disposition)) {
    if (disposition === 'tank') return '请选择储罐（必填）'
    return '请选择仓库/料仓（必填）'
  }
  return '可选：挂库存点时选择'
}

function statusColor(status) {
  if (status === 'await_decide') return 'default'
  if (status === 'await_staging') return 'cyan'
  if (status === 'await_hold_feed') return 'cyan'
  if (status === 'await_reuse') return 'processing'
  if (status === 'await_reextract') return 'warning'
  return 'default'
}

/** 点批次指令号：新标签打开详情（与批次指令列表一致） */
function goOrder(record) {
  const path = `/production/work-orders/${record.orderId}`
  openTab(path, `批次指令 ${record.orderNo || ''}`.trim())
  router.push(path)
}

function openDecide(record) {
  if (record?.decideDisabled) {
    message.warning(record.decideDisabledReason || '硬门禁未合格，不能确认去向')
    return
  }
  decideForm.orderId = record.orderId || ''
  decideForm.outputId = record.outputId || ''
  decideForm.batchId = record.batchId || ''
  decideForm.itemLabel = itemLabel(record.itemId) || '—'
  decideForm.batchNo = record.batchNo || ''
  decideForm.inspectConclusion = record.inspectConclusion || '—'
  decideForm.itemId = record.itemId || ''
  decideForm.role = record.role || ''
  decideForm.stepNo = record.stepNo || null
  decideForm.disposition = undefined
  decideForm.locationId = record.locationId || ''
  decideOpen.value = true
}

function onDecideDispositionChange() {
  const options = locationOptionsFor(decideForm.disposition)
  if (decideForm.locationId && !options.some((opt) => opt.value === decideForm.locationId)) {
    decideForm.locationId = ''
  }
  if (!decideForm.locationId && decideForm.disposition) {
    decideForm.locationId = suggestDefaultOutputDestination({
      order: getBatchOrder(decideForm.orderId),
      stepNo: decideForm.stepNo,
      disposition: decideForm.disposition,
      itemId: decideForm.itemId,
      role: decideForm.role,
    }).locationId
  }
}

function closeDecide() {
  decideOpen.value = false
}

function saveDecide() {
  if (!decideForm.disposition) {
    message.warning('请选择最终去向')
    return
  }
  if (outputDestinationRequiresLocation(decideForm.disposition) && !decideForm.locationId) {
    message.warning('入库去向请选择库位')
    return
  }
  decideSaving.value = true
  try {
    const result = confirmOutputDisposition(decideForm.orderId, {
      outputId: decideForm.outputId,
      batchId: decideForm.batchId || decideForm.batchNo,
      disposition: decideForm.disposition,
      locationId: decideForm.locationId,
    })
    const inboundNo = result?.inbound?.docNo
    message.success(inboundNo ? `已确认产出去向，入库单 ${inboundNo}` : '已确认产出去向')
    decideOpen.value = false
    if (isStockOutputDisposition(decideForm.disposition)) {
      printOutputBatchLabel([
        {
          batchNo: result?.batch?.batchNo || decideForm.batchNo,
          qty: result?.batch?.qty,
          unit: result?.batch?.unit,
          itemId: result?.batch?.itemId || decideForm.itemId,
          disposition: decideForm.disposition,
          statusText: '待入库',
        },
      ])
    }
  } catch (error) {
    message.error(error.message)
  } finally {
    decideSaving.value = false
  }
}

function doReextract(record) {
  try {
    const created = createReextract({ sourceBatchId: record.batchId, qty: record.qty })
    message.success(`已生成再提指令 ${created.batchNo}`)
    const path = `/production/work-orders/${created.id}`
    openTab(path, `批次指令 ${created.batchNo}`)
    router.push(path)
  } catch (error) {
    message.error(error.message)
  }
}

const mergeOpen = ref(false)
const mergeSaving = ref(false)
const mergeForm = reactive({ locationKind: undefined, locationId: undefined })

const mergeSelectedRows = computed(() =>
  rows.value.filter((row) => selectedStagingKeys.value.includes(row.key)),
)

const mergeSummary = computed(() => {
  const list = mergeSelectedRows.value
  if (!list.length) {
    return { itemLabel: '—', contentText: '—', qtyText: '—', orderNos: '—' }
  }
  const unit = list[0].unit || 'kg'
  const qty = list.reduce((sum, row) => sum + (Number(row.qty) || 0), 0)
  const orderNos = [...new Set(list.map((row) => row.orderNo).filter(Boolean))].join('、')
  const merged = resolveStagingMergeContent(list)
  return {
    itemLabel: itemLabel(list[0].itemId) || '—',
    contentText: merged.ok
      ? formatContentPctText(merged.content)
      : formatContentPctText(list[0].content),
    qtyText: formatQtyWithUnit(qty, unit),
    orderNos: orderNos || '—',
  }
})

function openMerge() {
  const list = mergeSelectedRows.value
  if (!list.length) {
    message.warning('请勾选待合并入库产出')
    return
  }
  const itemId = list[0].itemId
  if (list.some((row) => row.itemId !== itemId)) {
    message.warning('只能合并同一物料的待合并入库批次')
    return
  }
  const merged = resolveStagingMergeContent(list)
  if (!merged.ok) {
    message.warning(merged.message || `${contentBasisLabel()}不一致，不能合并`)
    return
  }
  mergeForm.locationKind = undefined
  mergeForm.locationId = undefined
  mergeOpen.value = true
}

/** 换位置类型后，上一类型选过的位置不能留。 */
function onMergeLocationKindChange() {
  mergeForm.locationId = undefined
}

function closeMerge() {
  mergeOpen.value = false
}

function saveMerge() {
  if (!mergeForm.locationKind) {
    message.warning('请选择位置类型')
    return
  }
  if (!mergeForm.locationId) {
    message.warning(mergeForm.locationKind === 'tank' ? '请选择储罐' : '请选择仓库')
    return
  }
  mergeSaving.value = true
  try {
    const batchIds = mergeSelectedRows.value.map((row) => row.batchId)
    const result = mergeStagingBatchesToInbound({
      batchIds,
      locationId: mergeForm.locationId,
    })
    message.success(`已生成生产入库单 ${result.inbound?.docNo || ''}`)
    selectedRowKeys.value = []
    mergeOpen.value = false
    printOutputBatchLabel(
      (result.lines || []).map((row) => ({
        ...row,
        statusText: '待入库',
      })),
    )
  } catch (error) {
    message.error(error.message)
  } finally {
    mergeSaving.value = false
  }
}
</script>

<style scoped>
.seq-no {
  display: inline-block;
  white-space: nowrap;
}

.plan-no-link {
  color: var(--primary, #307068);
  cursor: pointer;
}

.selection-count {
  color: #4e5969;
  font-size: 14px;
}

.section-hint {
  margin: 8px 0 0;
  font-size: 12px;
  line-height: 20px;
  color: #86909c;
}
</style>
