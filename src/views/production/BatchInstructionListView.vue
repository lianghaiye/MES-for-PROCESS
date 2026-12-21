<template>
  <div class="list-page batch-instruction-page">
    <div class="filter-card">
      <a-form layout="inline" class="filter-form horizontal-form">
        <ListFilterBar
          storage-key="batch-instruction-list-filter-v1"
          :field-defs="filterFieldDefs"
          :filters="filters"
          search-text="查询"
          reset-text="重置"
          @search="applySearch"
          @reset="resetSearch"
        >
          <template #keyword>
            <a-form-item label="批次号">
              <a-input
                v-model:value="filters.keyword"
                size="small"
                allow-clear
                placeholder="批次号"
                @press-enter="applySearch"
              />
            </a-form-item>
          </template>
          <template #status>
            <a-form-item label="状态">
              <a-select
                v-model:value="filters.status"
                size="small"
                allow-clear
                placeholder="全部"
                style="width: 100%"
                :options="statusOptions"
              />
            </a-form-item>
          </template>
          <template #instructionType>
            <a-form-item label="指令类型">
              <a-select
                v-model:value="filters.instructionType"
                size="small"
                allow-clear
                placeholder="全部"
                style="width: 100%"
                :options="instructionTypeOptions"
              />
            </a-form-item>
          </template>
          <template #itemId>
            <a-form-item label="主产品">
              <a-select
                v-model:value="filters.itemId"
                size="small"
                allow-clear
                show-search
                option-filter-prop="label"
                placeholder="全部"
                style="width: 100%"
                :options="productOptions"
              />
            </a-form-item>
          </template>
          <template #formulaId>
            <a-form-item label="配方">
              <a-select
                v-model:value="filters.formulaId"
                size="small"
                allow-clear
                show-search
                option-filter-prop="label"
                placeholder="全部"
                style="width: 100%"
                :options="formulaOptions"
              />
            </a-form-item>
          </template>
          <template #sourceType>
            <a-form-item label="来源">
              <a-select
                v-model:value="filters.sourceType"
                size="small"
                allow-clear
                placeholder="全部"
                style="width: 100%"
                :options="BATCH_ORDER_SOURCE_OPTIONS"
              />
            </a-form-item>
          </template>
          <template #sourcePlan>
            <a-form-item label="来源计划">
              <a-input
                v-model:value="filters.sourcePlan"
                size="small"
                allow-clear
                placeholder="计划号 / 来源文案，模糊搜索"
                @press-enter="applySearch"
              />
            </a-form-item>
          </template>
          <template #workCenterId>
            <a-form-item label="工作中心">
              <a-select
                v-model:value="filters.workCenterId"
                size="small"
                allow-clear
                show-search
                option-filter-prop="label"
                placeholder="全部"
                style="width: 100%"
                :options="workCenterOptions"
              />
            </a-form-item>
          </template>
          <template #createdRange>
            <a-form-item label="创建时间">
              <a-range-picker
                v-model:value="filters.createdRange"
                size="small"
                style="width: 100%"
                :placeholder="['开始日期', '结束日期']"
              />
            </a-form-item>
          </template>
        </ListFilterBar>
      </a-form>
    </div>

    <div class="toolbar-row">
      <a-space>
        <a-button type="primary" size="small" @click="open = true">生成批次指令</a-button>
        <a-button size="small" :disabled="!releasableSelection.length" @click="handleBatchRelease">
          批量下发
        </a-button>
        <a-button
          size="small"
          danger
          :disabled="!deletableSelection.length"
          @click="handleBatchDelete"
        >
          批量删除
        </a-button>
        <a-button
          size="small"
          danger
          :disabled="!terminableSelection.length || !canTerminatePermission"
          :title="canTerminatePermission ? '' : '仅全权限账号可终止'"
          @click="handleTerminateSelected"
        >
          终止
        </a-button>
        <span class="selection-count">已选 {{ selectedRowKeys.length }} 项</span>
        <a-button
          type="link"
          size="small"
          :disabled="!selectedRowKeys.length"
          @click="clearSelection"
        >
          清空
        </a-button>
        <a-button type="link" size="small" @click="openLineBoard">看产线</a-button>
      </a-space>
      <a-space :size="4" class="toolbar-icons">
        <TableColumnSettingButton @click="columnDrawerOpen = true" />
      </a-space>
    </div>

    <a-alert type="info" show-icon class="summary-bar" :message="pageHint" />

    <div class="table-card">
      <a-table
        :columns="displayColumns"
        :data-source="rows"
        row-key="id"
        size="small"
        :pagination="{
          pageSize: 20,
          size: 'small',
          showSizeChanger: true,
          showTotal: (n) => `共 ${n} 条`,
        }"
        :row-selection="rowSelection"
        :scroll="{ x: tableScrollX }"
      >
        <template #headerCell="{ column }">
          <template v-if="column.key === 'seq'">
            <span class="th-with-tip">
              批序
              <a-tooltip :title="seqTip">
                <QuestionCircleOutlined class="th-tip-icon" />
              </a-tooltip>
            </span>
          </template>
          <template v-else>{{ column.title }}</template>
        </template>
        <template #bodyCell="{ column, record }">
          <template v-if="column.key === 'index'">
            <span class="seq-no">{{ record.seqNo }}</span>
          </template>
          <template v-else-if="column.key === 'batchNo'">
            <a class="plan-no-link" @click="openDetail(record)">{{ record.batchNo || '—' }}</a>
          </template>
          <template v-else-if="column.key === 'instructionRole'">
            <a-tag :color="record.roleText === '多配方' ? 'cyan' : 'blue'">
              {{ record.roleText }}
            </a-tag>
          </template>
          <template v-else-if="column.key === 'route'">{{ record.routeText }}</template>
          <template v-else-if="column.key === 'status'">
            <a-tag :color="statusColor(record.status)">
              {{ ORDER_STATUS_LABEL[record.status] || '—' }}
            </a-tag>
          </template>
          <template v-else-if="column.key === 'stage'">{{ record.stageText }}</template>
          <template v-else-if="column.key === 'item'">{{ record.productText }}</template>
          <template v-else-if="column.key === 'formula'">{{ record.formulaText }}</template>
          <template v-else-if="column.key === 'workCenter'">{{ record.workCenterText }}</template>
          <template v-else-if="column.key === 'owners'">{{ record.ownersText }}</template>
          <template v-else-if="column.key === 'seq'">{{ record.seqText }}</template>
          <template v-else-if="column.key === 'qty'">{{ record.qtyText }}</template>
          <template v-else-if="column.key === 'feed'">{{ record.feedText }}</template>
          <template v-else-if="column.key === 'output'">{{ record.outputText }}</template>
          <template v-else-if="column.key === 'gap'">{{ record.gapText }}</template>
          <template v-else-if="column.key === 'sourceType'">
            <a-tag>{{ record.sourceTypeLabel }}</a-tag>
          </template>
          <template v-else-if="column.key === 'source'">{{ record.sourceText }}</template>
          <template v-else-if="column.key === 'createdBy'">{{ record.createdBy || '—' }}</template>
          <template v-else-if="column.key === 'createdAt'">{{ record.createdAt || '—' }}</template>
          <template v-else-if="column.key === 'updatedBy'">{{ record.updatedBy || '—' }}</template>
          <template v-else-if="column.key === 'updatedAt'">{{ record.updatedAt || '—' }}</template>
          <template v-else-if="column.key === 'action'">
            <a-button
              v-if="record.releasableCount"
              type="link"
              size="small"
              @click="handleRelease(record)"
            >
              下发
            </a-button>
            <a-button
              v-if="record.releasableCount"
              type="link"
              size="small"
              @click="openConfirmRelease(record)"
            >
              指定下发
            </a-button>
            <a-button
              v-if="record.pendingCount === 1"
              type="link"
              size="small"
              @click="openEdit(record)"
            >
              编辑
            </a-button>
            <a-button
              v-if="record.pendingCount"
              type="link"
              size="small"
              danger
              @click="handleDelete(record)"
            >
              删除
            </a-button>
            <a-button
              v-if="record.runningCount && !record.pendingCount"
              type="link"
              size="small"
              @click="handleComplete(record)"
            >
              完成
            </a-button>
          </template>
        </template>
      </a-table>
    </div>

    <TableColumnSettingDrawer
      v-model:open="columnDrawerOpen"
      v-model:settings="columnSettings"
      :default-settings="defaultColumnSettings"
    />
    <GenerateBatchInstructionModal v-model:open="open" />
    <ConfirmReleaseBatchModal v-model:open="confirmOpen" :order-id="confirmOrderId" />
    <PendingBatchEditModal v-model:open="editOpen" :order-id="editOrderId" />
  </div>
</template>

<script setup>
import { computed, reactive, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { message, Modal } from 'ant-design-vue'
import { QuestionCircleOutlined } from '@ant-design/icons-vue'
import dayjs from 'dayjs'
import ListFilterBar from '@/components/ListFilterBar.vue'
import TableColumnSettingButton from '@/components/TableColumnSettingButton.vue'
import TableColumnSettingDrawer from '@/components/TableColumnSettingDrawer.vue'
import { useTableColumnSettings } from '@/composables/useTableColumnSettings'
import { useTabs } from '@/composables/useTabs'
import { getFormula, itemLabel } from '@/store/processFormulaStore'
import {
  ORDER_STATUS_LABEL,
  batchInstructionState,
  completeOrder,
  deletePendingOrder,
  isBatchOrderClosedStatus,
  listBatchTerminateBlockers,
  releaseOrder,
  terminateBatchOrder,
} from '@/store/batchInstructionStore'
import { canTerminateBatchOrders } from '@/utils/batchTerminatePermission'
import {
  formatWorkCenterLabel,
  listEnabledWorkCenters,
  normalizeOwnerNames,
  workCenterState,
} from '@/store/workCenterStore'
import { getFeedPlan } from '@/store/feedPlanStore'
import { currentProcessStep } from '@/utils/processRouteBoard'
import { formatQty } from '@/utils/numberFormat'
import {
  BATCH_ORDER_SOURCE_OPTIONS,
  batchOrderSourceLabel,
  isLightSourceType,
  resolveBatchOrderSourceType,
} from '@/utils/batchOrderSource'
import { isLightOrder, lightPlanQty } from '@/utils/lightInstruction'
import GenerateBatchInstructionModal from '@/views/production/components/GenerateBatchInstructionModal.vue'
import ConfirmReleaseBatchModal from '@/views/production/components/ConfirmReleaseBatchModal.vue'
import PendingBatchEditModal from '@/views/production/components/PendingBatchEditModal.vue'

const router = useRouter()
const { openTab } = useTabs()
const open = ref(false)
const confirmOpen = ref(false)
const confirmOrderId = ref('')
const editOpen = ref(false)
const editOrderId = ref('')
const selectedRowKeys = ref([])

const rowSelection = computed(() => ({
  selectedRowKeys: selectedRowKeys.value,
  columnWidth: 48,
  fixed: true,
  preserveSelectedRowKeys: true,
  onChange: (keys) => {
    selectedRowKeys.value = Array.isArray(keys) ? keys : []
  },
}))

const releasableSelection = computed(() =>
  selectedRowKeys.value.filter((id) => {
    const order = batchInstructionState.orders.find((row) => row.id === id)
    return order?.status === 'pending_release'
  }),
)

function pendingDeleteTargetsOf(order) {
  if (!order) return []
  return actionOrders(order).filter((row) => row.status === 'pending_release')
}

function deleteBlockReason(order) {
  if (!order) return '批次指令不存在'
  if (order.status !== 'pending_release') return '只有待下发指令可以删除'
  if ((order.feeds || []).length || (order.outputs || []).length) {
    return '已有投料或产出，不能删除'
  }
  return ''
}

/** 勾选行里的待下发槽次；多配方主令按下属待下发子令计 */
const deletableSelection = computed(() => {
  void batchInstructionState.orders
  const seen = new Set()
  const targets = []
  selectedRowKeys.value.forEach((id) => {
    const order = batchInstructionState.orders.find((row) => row.id === id)
    pendingDeleteTargetsOf(order).forEach((row) => {
      if (seen.has(row.id)) return
      seen.add(row.id)
      targets.push(row)
    })
  })
  return targets
})

const canTerminatePermission = computed(() => canTerminateBatchOrders())
/** 列表终止仅针对执行中（含多配方主令）；待下发走删除/作废 */
const terminableSelection = computed(() =>
  selectedRowKeys.value.filter((id) => {
    const order = batchInstructionState.orders.find((row) => row.id === id)
    if (!order) return false
    if (order.instructionRole === 'route') {
      return order.status === 'running' || displayStatus(order) === 'running'
    }
    return order.status === 'running'
  }),
)

function clearSelection() {
  selectedRowKeys.value = []
}

const pageHint =
  '一张批次指令对应一个槽次。批序只在按基准批量把一次需求拆成多张指令时出现，例如 2/5 表示 5 张里的第 2 张；从生产计划开启的槽次不拆批，批序为 —。'

const seqTip =
  '一次需求按配方基准批量拆成多张指令时的序号 / 总张数。连续线槽次单独开启，不占用批序。'

const statusOptions = Object.entries(ORDER_STATUS_LABEL).map(([value, label]) => ({
  value,
  label,
}))

const instructionTypeOptions = [
  { value: 'single', label: '单配方' },
  { value: 'multi', label: '多配方' },
]

const filterFieldDefs = [
  { key: 'keyword', label: '批次号', clearTo: '' },
  { key: 'status', label: '状态', clearTo: undefined },
  { key: 'instructionType', label: '指令类型', clearTo: undefined },
  { key: 'itemId', label: '主产品', clearTo: undefined },
  { key: 'formulaId', label: '配方', clearTo: undefined },
  { key: 'sourceType', label: '来源', clearTo: undefined },
  { key: 'sourcePlan', label: '来源计划', clearTo: '' },
  { key: 'workCenterId', label: '工作中心', clearTo: undefined },
  { key: 'createdRange', label: '创建时间', clearTo: null },
]

const filters = reactive({
  keyword: '',
  status: undefined,
  instructionType: undefined,
  itemId: undefined,
  formulaId: undefined,
  sourceType: undefined,
  sourcePlan: '',
  workCenterId: undefined,
  createdRange: null,
})
const applied = reactive({
  keyword: '',
  status: undefined,
  instructionType: undefined,
  itemId: undefined,
  formulaId: undefined,
  sourceType: undefined,
  sourcePlan: '',
  workCenterId: undefined,
  createdFrom: '',
  createdTo: '',
})

const baseColumns = [
  { title: '序号', key: 'index', dataIndex: 'seqNo', width: 72, fixed: 'left' },
  { title: '状态', key: 'status', dataIndex: 'status', width: 90, fixed: 'left' },
  { title: '批次号', key: 'batchNo', dataIndex: 'batchNo', width: 160, fixed: 'left' },
  { title: '指令类型', key: 'instructionRole', dataIndex: 'roleText', width: 100 },
  { title: '生产路线', key: 'route', dataIndex: 'routeText', width: 160, ellipsis: true },
  {
    title: '工艺阶段',
    key: 'stage',
    dataIndex: 'stageText',
    width: 180,
    ellipsis: true,
  },
  { title: '主产品', key: 'item', dataIndex: 'productText', width: 180, ellipsis: true },
  { title: '批序', key: 'seq', dataIndex: 'seqText', width: 88 },
  { title: '计划投料量', key: 'qty', dataIndex: 'qtyText', width: 120, align: 'right' },
  { title: '实投', key: 'feed', dataIndex: 'feedText', width: 110, align: 'right' },
  { title: '实际产出', key: 'output', dataIndex: 'outputText', width: 110, align: 'right' },
  { title: '得率差', key: 'gap', dataIndex: 'gapText', width: 90, align: 'right' },
  { title: '配方', key: 'formula', dataIndex: 'formulaText', width: 180, ellipsis: true },
  { title: '工作中心', key: 'workCenter', dataIndex: 'workCenterText', width: 140, ellipsis: true },
  { title: '负责人', key: 'owners', dataIndex: 'ownersText', width: 140, ellipsis: true },
  { title: '来源', key: 'sourceType', dataIndex: 'sourceTypeLabel', width: 100 },
  { title: '来源计划', key: 'source', dataIndex: 'sourceText', width: 180, ellipsis: true },
  { title: '创建人', key: 'createdBy', dataIndex: 'createdBy', width: 110 },
  { title: '创建时间', key: 'createdAt', dataIndex: 'createdAt', width: 150 },
  { title: '最近操作人', key: 'updatedBy', dataIndex: 'updatedBy', width: 120 },
  { title: '操作时间', key: 'updatedAt', dataIndex: 'updatedAt', width: 150 },
  { title: '操作', key: 'action', dataIndex: 'action', width: 280, fixed: 'right' },
]

const { columnSettings, columnDrawerOpen, displayColumns, tableScrollX, defaultColumnSettings } =
  useTableColumnSettings('batch-instruction-list-v6', baseColumns, {
    minScrollX: 2700,
    excludeKeys: ['index', 'action'],
  })

const workCenterOptions = computed(() => {
  void workCenterState.centers
  return listEnabledWorkCenters().map((row) => ({
    value: row.id,
    label: `${row.code || ''} ${row.name || ''}`.trim(),
  }))
})

/** 来源展示文案（计划号优先，否则 sourceLabel） */
function resolveSourceText(order) {
  const plan = order?.feedPlanId ? getFeedPlan(order.feedPlanId) : null
  return plan?.planNo || order?.sourceLabel || ''
}

/** 筛选项：现有指令里出现过的主产品 / 配方 / 来源 */
const productOptions = computed(() => {
  void batchInstructionState.orders
  const map = new Map()
  batchInstructionState.orders.forEach((order) => {
    const id = String(order.itemId || '').trim()
    if (!id || map.has(id)) return
    map.set(id, itemLabel(id) || id)
  })
  return [...map.entries()]
    .map(([value, label]) => ({ value, label }))
    .sort((a, b) => String(a.label).localeCompare(String(b.label), 'zh-CN'))
})

const formulaOptions = computed(() => {
  void batchInstructionState.orders
  const map = new Map()
  batchInstructionState.orders.forEach((order) => {
    const id = String(order.formulaId || '').trim()
    if (!id || map.has(id)) return
    const label = `${order.formulaName || ''} ${order.formulaVersion || ''}`.trim() || id
    map.set(id, label)
  })
  return [...map.entries()]
    .map(([value, label]) => ({ value, label }))
    .sort((a, b) => String(a.label).localeCompare(String(b.label), 'zh-CN'))
})

function statusColor(status) {
  if (status === 'done') return 'success'
  if (status === 'running') return 'processing'
  if (status === 'terminated') return 'error'
  if (status === 'cancelled') return 'default'
  return 'warning'
}

function qtyText(order) {
  if (isLightOrder(order)) {
    const plan = lightPlanQty(order)
    if (plan.basis !== 'feed' || !(plan.qty > 0)) return '—'
    return `${formatQty(plan.qty)} ${order.unit || ''}`.trim()
  }
  if (order.qtyConfirmed === false || order.qty == null || order.qty === '') return '待确认'
  return `${formatQty(order.qty)} ${order.unit || ''}`.trim()
}

function sumFeed(order) {
  return (order.feeds || []).reduce((sum, row) => sum + (Number(row.qty) || 0), 0)
}

/** 创建时间是否落在已生效的日期区间内 */
function matchCreatedRange(order) {
  if (!applied.createdFrom && !applied.createdTo) return true
  const at = dayjs(order.createdAt)
  if (!at.isValid()) return false
  if (applied.createdFrom && at.isBefore(dayjs(applied.createdFrom).startOf('day'))) return false
  if (applied.createdTo && at.isAfter(dayjs(applied.createdTo).endOf('day'))) return false
  return true
}

function isInstructionShell(order) {
  return order?.instructionRole === 'route' || order?.instructionRole === 'formula'
}

/** 列表「指令类型」：多配方主令 / 挂生产路线 → 多配方，其余单配方 */
function instructionTypeOf(order) {
  return order?.instructionRole === 'route' || order?.productionRouteId ? 'multi' : 'single'
}

function orderMatches(order, keyword, sourcePlanKw) {
  if (applied.itemId && order.itemId !== applied.itemId) return false
  if (applied.formulaId && order.formulaId !== applied.formulaId) return false
  if (applied.workCenterId && order.workCenterId !== applied.workCenterId) return false
  if (applied.sourceType && resolveBatchOrderSourceType(order) !== applied.sourceType) return false
  if (sourcePlanKw) {
    const sourceText = resolveSourceText(order) || ''
    if (!sourceText.toLowerCase().includes(sourcePlanKw)) return false
  }
  if (!matchCreatedRange(order)) return false
  if (!keyword) return true
  const product = itemLabel(order.itemId)
  const text = `${order.batchNo || ''} ${product} ${order.formulaName || ''} ${order.productionRouteName || ''} ${order.sourceLabel || ''}`
  return text.toLowerCase().includes(keyword)
}

function displayStatus(order) {
  if (!isInstructionShell(order)) return order.status
  if (order.status === 'terminated') return 'terminated'
  if (order.status === 'done') return 'done'
  const all = batchInstructionState.orders.filter((row) => {
    if (row.instructionRole !== 'charge') return false
    if (order.instructionRole === 'route') return row.routeInstructionId === order.id
    return row.formulaInstructionId === order.id
  })
  const charges = all.filter((row) => !isBatchOrderClosedStatus(row.status))
  if (!charges.length) {
    if (all.some((row) => row.status === 'terminated')) return 'terminated'
    if (all.length && all.every((row) => row.status === 'cancelled')) return 'cancelled'
    return order.status || 'pending_release'
  }
  if (charges.some((row) => row.status === 'running')) return 'running'
  if (charges.every((row) => row.status === 'done')) return 'done'
  if (charges.some((row) => row.status === 'done')) return 'running'
  return 'pending_release'
}

function actionOrders(order) {
  if (order.instructionRole === 'formula') {
    return batchInstructionState.orders.filter(
      (row) =>
        row.instructionRole === 'charge' &&
        row.formulaInstructionId === order.id &&
        !isBatchOrderClosedStatus(row.status),
    )
  }
  if (order.instructionRole === 'route') {
    return batchInstructionState.orders.filter(
      (row) =>
        row.instructionRole === 'charge' &&
        row.routeInstructionId === order.id &&
        !isBatchOrderClosedStatus(row.status),
    )
  }
  return [order]
}

function releaseTargets(order) {
  const pending = actionOrders(order).filter((row) => row.status === 'pending_release')
  // 等罐不拦下发；仅排除仍卡在等料（非等罐）的指令
  return pending.filter((row) => !row.feedHold || row.tankHold)
}

function designatedReleaseTarget(order) {
  const targets = releaseTargets(order)
  if (!targets.length) return null
  return [...targets].sort((a, b) => (Number(a.formulaSeq) || 0) - (Number(b.formulaSeq) || 0))[0]
}

function presentOrder(order) {
  const stage = currentProcessStep(order, getFormula)
  const feed = sumFeed(order)
  const split = Number(order.batchCount) > 1
  const sourceType = resolveBatchOrderSourceType(order)
  const main = order.routeInstructionId
    ? batchInstructionState.orders.find((row) => row.id === order.routeInstructionId)
    : null
  const roleText = instructionTypeOf(order) === 'multi' ? '多配方' : '单配方'
  const targets = actionOrders(order)
  const pending = targets.filter((row) => row.status === 'pending_release')
  const releasable = releaseTargets(order)
  const running = targets.filter((row) => row.status === 'running')
  return {
    ...order,
    status: displayStatus(order),
    pendingCount: pending.length,
    releasableCount: releasable.length,
    runningCount: running.length,
    actionOrderId: pending[0]?.id || running[0]?.id || targets[0]?.id || order.id,
    roleText,
    routeText: order.productionRouteName || main?.productionRouteName || '—',
    productText: itemLabel(order.itemId) || '—',
    formulaText:
      order.instructionRole === 'route'
        ? '—'
        : `${order.formulaName || '—'} ${order.formulaVersion || ''}`.trim(),
    workCenterText: order.workCenterId ? formatWorkCenterLabel(order.workCenterId) || '—' : '—',
    ownersText: normalizeOwnerNames(order.owners).join('、') || '—',
    stageText: isInstructionShell(order) ? '—' : stage?.text || '—',
    seqText: split ? `${order.seq}/${order.batchCount}` : '—',
    qtyText: qtyText(order),
    feedText: feed > 0 ? `${formatQty(feed)} ${order.unit || ''}`.trim() : '—',
    outputText:
      order.actualOutput == null || order.actualOutput === ''
        ? '—'
        : `${formatQty(order.actualOutput)} ${order.unit || ''}`.trim(),
    gapText: order.yieldGap == null || order.yieldGap === '' ? '—' : String(order.yieldGap),
    sourceType,
    sourceTypeLabel: batchOrderSourceLabel(sourceType),
    sourceText: resolveSourceText(order) || '—',
  }
}

const rows = computed(() => {
  void batchInstructionState.orders
  const keyword = String(applied.keyword || '')
    .trim()
    .toLowerCase()
  const sourcePlanKw = String(applied.sourcePlan || '')
    .trim()
    .toLowerCase()
  const orders = batchInstructionState.orders
  const matched = new Set(
    orders.filter((order) => orderMatches(order, keyword, sourcePlanKw)).map((order) => order.id),
  )
  orders.forEach((order) => {
    if (!matched.has(order.id)) return
    if (order.routeInstructionId) matched.add(order.routeInstructionId)
    if (order.formulaInstructionId) matched.add(order.formulaInstructionId)
  })
  const visible = orders.filter((order) => {
    if (isLightOrder(order)) return isLightSourceType(applied.sourceType) && matched.has(order.id)
    if (order.instructionRole === 'charge' || order.instructionRole === 'formula') return false
    return matched.has(order.id)
  })
  return visible
    .map((order) => presentOrder(order))
    .filter((row) => {
      if (applied.status && row.status !== applied.status) return false
      if (applied.instructionType && instructionTypeOf(row) !== applied.instructionType)
        return false
      return true
    })
    .map((row, index) => ({
      ...row,
      seqNo: String(index + 1),
    }))
})

function applySearch() {
  applied.keyword = filters.keyword
  applied.status = filters.status
  applied.instructionType = filters.instructionType
  applied.itemId = filters.itemId
  applied.formulaId = filters.formulaId
  applied.sourceType = filters.sourceType
  applied.sourcePlan = filters.sourcePlan
  applied.workCenterId = filters.workCenterId
  const range = filters.createdRange
  applied.createdFrom = range?.[0] ? dayjs(range[0]).format('YYYY-MM-DD') : ''
  applied.createdTo = range?.[1] ? dayjs(range[1]).format('YYYY-MM-DD') : ''
}

function resetSearch() {
  filters.keyword = ''
  filters.status = undefined
  filters.instructionType = undefined
  filters.itemId = undefined
  filters.formulaId = undefined
  filters.sourceType = undefined
  filters.sourcePlan = ''
  filters.workCenterId = undefined
  filters.createdRange = null
  applySearch()
}

function openDetail(record) {
  if (isLightOrder(record)) {
    const path = `/production/light-orders/${record.id}`
    openTab(path, record.batchNo || '轻量指令')
    router.push(path)
    return
  }
  if (record.instructionRole === 'formula' && record.routeInstructionId) {
    const path = `/production/work-orders/${record.routeInstructionId}`
    openTab(path, record.batchNo || '批次指令')
    router.push({ path, query: { formula: record.id } })
    return
  }
  const path = `/production/work-orders/${record.id}`
  openTab(path, record.batchNo || '批次指令')
  router.push(path)
}

function openLineBoard() {
  const path = '/production/line-board'
  openTab(path, '产线看板')
  router.push(path)
}

function openConfirmRelease(record) {
  const target = designatedReleaseTarget(record)
  if (!target) {
    message.warning(
      record.instructionRole === 'route'
        ? '没有待下发的配方'
        : '这张指令还在等料，交接物料凑够一槽后才能下发',
    )
    return
  }
  if (!target.parentOrderId) {
    target.feedHold = false
    target.tankHold = false
  }
  confirmOrderId.value = target.id
  confirmOpen.value = true
}

function openEdit(record) {
  editOrderId.value = record.actionOrderId
  editOpen.value = true
}

function handleDelete(record) {
  const targets = actionOrders(record).filter((row) => row.status === 'pending_release')
  const label =
    targets.length > 1
      ? `${targets.length} 张待下发槽次`
      : `「${targets[0]?.batchNo || record.batchNo}」`
  Modal.confirm({
    title: '删除批次指令',
    content: `删除${label}？只有待下发且尚未投料的指令可以删除。`,
    okText: '删除',
    okType: 'danger',
    cancelText: '取消',
    onOk() {
      try {
        targets.forEach((row) => deletePendingOrder(row.id))
        message.success(targets.length > 1 ? `已删除 ${targets.length} 张` : '已删除')
      } catch (error) {
        message.error(error.message || '删除失败')
      }
    },
  })
}

function handleRelease(record) {
  const targets = releaseTargets(record)
  if (!targets.length) {
    message.warning(
      record.instructionRole === 'route'
        ? '没有待下发的配方'
        : '这张指令还在等料，交接物料凑够一槽后才能下发',
    )
    return
  }
  try {
    targets.forEach((row) => {
      if (!row.parentOrderId) {
        row.feedHold = false
        row.tankHold = false
      }
      releaseOrder(row.id)
    })
    message.success(targets.length > 1 ? `已下发 ${targets.length} 张` : '已下发')
  } catch (error) {
    message.error(error.message || '下发失败')
  }
}

function handleComplete(record) {
  const targets = actionOrders(record).filter((row) => row.status === 'running')
  try {
    targets.forEach((row) => completeOrder(row.id))
    message.success(targets.length > 1 ? `已完成 ${targets.length} 张` : '批次指令已完成')
  } catch (error) {
    message.error(error.message || '完成失败')
  }
}

function handleBatchRelease() {
  const ids = releasableSelection.value
  if (!ids.length) return
  Modal.confirm({
    title: '批量下发',
    content: `下发选中的 ${ids.length} 张待下发指令？下发后进入执行中。`,
    okText: '下发',
    cancelText: '取消',
    onOk() {
      ids.forEach((id) => releaseOrder(id))
      message.success(`已下发 ${ids.length} 张`)
      clearSelection()
    },
  })
}

function handleBatchDelete() {
  const targets = deletableSelection.value
  if (!targets.length) return
  const blocked = []
  selectedRowKeys.value.forEach((id) => {
    const order = batchInstructionState.orders.find((row) => row.id === id)
    pendingDeleteTargetsOf(order).forEach((row) => {
      const reason = deleteBlockReason(row)
      if (reason) blocked.push(`${row.batchNo || row.id}：${reason}`)
    })
  })
  if (blocked.length) {
    Modal.warning({
      title: '无法删除',
      content: `存在不能删除的指令，请先处理：\n${blocked.slice(0, 8).join('\n')}${
        blocked.length > 8 ? `\n…共 ${blocked.length} 项` : ''
      }`,
    })
    return
  }
  const skippedRows = selectedRowKeys.value.filter((id) => {
    const order = batchInstructionState.orders.find((row) => row.id === id)
    return !pendingDeleteTargetsOf(order).length
  }).length
  const skipHint =
    skippedRows > 0
      ? `选中 ${selectedRowKeys.value.length} 项，其中 ${skippedRows} 项不是待下发，将跳过。`
      : ''
  Modal.confirm({
    title: '批量删除',
    content: `${skipHint}删除 ${targets.length} 张待下发指令？只有待下发且尚未投料的指令可以删除。`,
    okText: '删除',
    okType: 'danger',
    cancelText: '取消',
    onOk() {
      try {
        targets.forEach((row) => deletePendingOrder(row.id))
        message.success(`已删除 ${targets.length} 张`)
        clearSelection()
      } catch (error) {
        message.error(error.message || '删除失败')
      }
    },
  })
}

function handleTerminateSelected() {
  if (!canTerminatePermission.value) {
    message.warning('仅全权限账号可终止')
    return
  }
  const ids = terminableSelection.value
  if (!ids.length) return
  const blockerTips = []
  ids.forEach((id) => {
    const order = batchInstructionState.orders.find((row) => row.id === id)
    if (!order) return
    if (order.instructionRole === 'route') {
      const charges = (batchInstructionState.orders || []).filter(
        (row) =>
          row.routeInstructionId === id &&
          row.instructionRole === 'charge' &&
          row.status === 'running',
      )
      charges.forEach((charge) => {
        listBatchTerminateBlockers(charge.id).forEach((tip) => {
          blockerTips.push(`${charge.batchNo || charge.id}：${tip}`)
        })
      })
    } else {
      listBatchTerminateBlockers(id).forEach((tip) => {
        blockerTips.push(`${order.batchNo || id}：${tip}`)
      })
    }
  })
  if (blockerTips.length) {
    Modal.warning({
      title: '无法终止',
      content: `存在未结清项，请先处理：\n${blockerTips.slice(0, 8).join('\n')}${
        blockerTips.length > 8 ? `\n…共 ${blockerTips.length} 项` : ''
      }`,
    })
    return
  }
  Modal.confirm({
    title: '终止批次指令',
    content: `终止选中的 ${ids.length} 张执行中指令？终止后状态为「已终止」，不可恢复；已投料不冲回库存。`,
    okText: '终止',
    okType: 'danger',
    cancelText: '取消',
    onOk() {
      try {
        ids.forEach((id) => terminateBatchOrder(id))
        message.success(`已终止 ${ids.length} 张`)
        clearSelection()
      } catch (error) {
        message.error(error.message || '终止失败')
      }
    },
  })
}

watch(rows, (list) => {
  const visible = new Set(list.map((row) => row.id))
  selectedRowKeys.value = selectedRowKeys.value.filter((id) => visible.has(id))
})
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

.th-with-tip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.th-tip-icon {
  color: #86909c;
  font-size: 12px;
}

.selection-count {
  color: #4e5969;
  font-size: 14px;
}
</style>
