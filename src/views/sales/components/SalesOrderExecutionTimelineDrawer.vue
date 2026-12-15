<template>
  <a-drawer
    :open="open"
    title="履约进度"
    placement="right"
    :width="drawerWidth"
    destroy-on-close
    :mask-style="{ backgroundColor: 'rgba(0, 0, 0, 0.45)' }"
    @close="emit('close')"
  >
    <template v-if="snapshot">
      <div class="drawer-body-density">
        <!-- 头部元信息：浅底条，不加重框卡片 -->
        <div class="meta-bar">
          <div class="meta-item">
            <span class="info-label">合同编号</span>
            <span class="info-value">{{ contractNo || '—' }}</span>
          </div>
          <div class="meta-item">
            <span class="info-label">客户名称</span>
            <span class="info-value">{{ snapshot.customerName || '—' }}</span>
          </div>
          <div class="meta-item meta-item-order">
            <span class="info-label">销售订单</span>
            <a-select
              v-if="orderOptions.length > 1"
              v-model:value="innerOrderId"
              size="small"
              class="order-select"
              :options="orderOptions"
              @change="onOrderChange"
            />
            <a v-else class="link-code" @click.prevent="openOrderDetail">{{ snapshot.orderNo }}</a>
          </div>
          <!-- 多产品时切换明细：交期/卡点按产品算；阶段状态仍按订单汇总 -->
          <div v-if="lineOptions.length" class="meta-item meta-item-line">
            <span class="info-label">销售明细（产品）</span>
            <a-select
              v-model:value="innerLineId"
              size="small"
              class="order-select"
              :options="lineOptions"
              :disabled="lineOptions.length <= 1"
            />
          </div>
        </div>
        <div v-if="selectedLine" class="line-chip-row">
          <span class="line-chip">{{ selectedLine.productName || '—' }}</span>
          <span class="line-chip muted">{{ selectedLine.productCode || '—' }}</span>
          <span class="line-chip muted">交期 {{ selectedLine.deliveryDate || '—' }}</span>
          <template v-if="selectedLineDocs.length">
            <span
              v-for="doc in selectedLineDocs"
              :key="`${doc.kind}-${doc.docNo}`"
              class="line-chip muted"
              >{{ doc.kindLabel }} {{ doc.docNo }} · {{ doc.status }}</span
            >
          </template>
          <span class="line-hint">大阶段按订单汇总；交期对比/卡点/关联单按所选产品</span>
        </div>

        <!-- 大阶段：用 Steps 替代手搓时间轴 -->
        <div class="stage-panel">
          <a-steps
            type="navigation"
            size="small"
            :current="currentStepIndex"
            class="stage-steps"
            @change="onStepChange"
          >
            <a-step
              v-for="node in displayNodes"
              :key="node.key"
              :title="node.label"
              :status="stepStatus(node)"
              :description="node.status"
            />
          </a-steps>
        </div>

        <div v-if="selectedNode" class="node-panel">
          <div class="panel-head">
            <span class="section-title">{{ selectedNode.label }}</span>
            <a-tag size="small" :color="execNodeStatusColor(selectedNode.status)">{{
              selectedNode.status
            }}</a-tag>
            <a-tag
              v-if="selectedNode.blockReason && selectedNode.blockReason !== '—'"
              size="small"
              color="error"
              >有卡点</a-tag
            >
          </div>

          <!-- 卡点：阻塞原因 / 逾期天数 -->
          <a-alert
            v-if="selectedNode.blockReason && selectedNode.blockReason !== '—'"
            type="warning"
            show-icon
            class="block-alert"
            :message="selectedNode.blockReason"
            :description="`逾期天数：${selectedNode.overdueDaysText || '—'}`"
          />

          <div class="kv-grid">
            <div class="kv-cell">
              <span class="info-label">负责人</span>
              <span class="info-value">{{ selectedNode.owner || '—' }}</span>
            </div>
            <div class="kv-cell">
              <span class="info-label">工作中心</span>
              <span class="info-value">{{ selectedNode.workCenter || '—' }}</span>
            </div>
            <div class="kv-cell">
              <span class="info-label">计划日期</span>
              <span class="info-value">{{ selectedNode.planDate || '—' }}</span>
            </div>
            <div class="kv-cell">
              <span class="info-label">实际日期</span>
              <span class="info-value">{{ selectedNode.actualDate || '—' }}</span>
            </div>
            <div class="kv-cell">
              <span class="info-label">阻塞原因</span>
              <span
                class="info-value"
                :class="{ 'is-risk': selectedNode.blockReason && selectedNode.blockReason !== '—' }"
                >{{ selectedNode.blockReason || '—' }}</span
              >
            </div>
            <div class="kv-cell">
              <span class="info-label">逾期天数</span>
              <span class="info-value" :class="{ 'is-risk': selectedNode.overdueDays != null }">{{
                selectedNode.overdueDaysText || '—'
              }}</span>
            </div>
            <div class="kv-cell">
              <span class="info-label">交期 vs 计划</span>
              <span class="info-value">{{ selectedNode.scheduleCompareText || '—' }}</span>
            </div>
            <div class="kv-cell">
              <span class="info-label">能否赶上</span>
              <span class="info-value" :class="scheduleHintClass(selectedNode.scheduleHint)">{{
                selectedNode.scheduleHint || '—'
              }}</span>
            </div>
          </div>

          <template v-if="selectedNode.children?.length">
            <div class="section-title sub">包含环节</div>
            <a-table
              size="small"
              bordered
              class="density-table"
              :pagination="false"
              row-key="key"
              :columns="childColumns"
              :data-source="selectedNode.children"
            >
              <template #bodyCell="{ column, record }">
                <template v-if="column.dataIndex === 'status'">
                  <a-tag size="small" :color="execNodeStatusColor(record.status)">{{
                    record.status || '—'
                  }}</a-tag>
                </template>
                <template v-else>
                  {{ displayCell(record[column.dataIndex]) }}
                </template>
              </template>
            </a-table>
          </template>

          <template v-if="machiningProcesses?.length">
            <div class="section-title sub">生产加工 · 工艺工序</div>
            <a-table
              size="small"
              bordered
              class="density-table"
              :pagination="false"
              row-key="code"
              :columns="processColumns"
              :data-source="machiningProcesses"
            >
              <template #bodyCell="{ column, record }">
                <template v-if="column.key === 'status'">
                  <a-tag size="small" :color="execNodeStatusColor(record.status)">{{
                    record.status
                  }}</a-tag>
                </template>
              </template>
            </a-table>
          </template>
        </div>
      </div>
    </template>
    <a-empty v-else description="暂无跟踪数据" />
  </a-drawer>
</template>

<script>
export default { name: 'SalesOrderExecutionTimelineDrawer' }
</script>

<script setup>
import { computed, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useTabs } from '@/composables/useTabs'
import {
  applyLineContextToMajorNodes,
  execNodeStatusColor,
  resolveSalesLineDownstreamDocs,
} from '@/utils/salesOrderExecutionTracking'

/** 比规范 L(720) 略宽，便于铺开五阶段 + 环节表 */
const DRAWER_WIDTH_DESKTOP = 900
const DRAWER_NARROW_BP = 768

const props = defineProps({
  open: { type: Boolean, default: false },
  /** 合同展示名 */
  contractNo: { type: String, default: '' },
  /** 合同下全部销售单快照 */
  orderSnapshots: { type: Array, default: () => [] },
  /** 默认选中的销售订单 id */
  initialOrderId: { type: String, default: '' },
  /** 默认选中的销售明细 id（多产品时从列表行带入） */
  initialLineId: { type: String, default: '' },
})

const emit = defineEmits(['close', 'update:orderId'])

const router = useRouter()
const { openTab } = useTabs()

const drawerWidth = ref(DRAWER_WIDTH_DESKTOP)
const innerOrderId = ref('')
const innerLineId = ref('')
const selectedKey = ref('')

function updateDrawerWidth() {
  if (typeof window === 'undefined') return
  drawerWidth.value = window.innerWidth <= DRAWER_NARROW_BP ? '100%' : DRAWER_WIDTH_DESKTOP
}

const orderOptions = computed(() =>
  (props.orderSnapshots || []).map((s) => ({
    label: s.orderNo,
    value: s.orderId,
  })),
)

const snapshot = computed(
  () =>
    (props.orderSnapshots || []).find((s) => s.orderId === innerOrderId.value) ||
    props.orderSnapshots?.[0] ||
    null,
)

/** 当前订单下的销售明细选项 */
const lineOptions = computed(() => {
  const lines = snapshot.value?.order?.lineItems || []
  return lines.map((l, idx) => ({
    value: String(l.id || idx),
    label: `${l.productName || l.productCode || '明细'}${l.productCode ? `（${l.productCode}）` : ''}`,
  }))
})

const selectedLine = computed(() => {
  const lines = snapshot.value?.order?.lineItems || []
  if (!lines.length) return null
  return lines.find((l, idx) => String(l.id || idx) === String(innerLineId.value)) || lines[0]
})

/** 所选产品关联单据（工单/采购/外协） */
const selectedLineDocs = computed(() => {
  if (!snapshot.value?.order || !selectedLine.value) return []
  return resolveSalesLineDownstreamDocs(snapshot.value.order, selectedLine.value)
})

/**
 * 大阶段节点：状态按订单汇总；交期/阻塞按所选产品重算
 */
const displayNodes = computed(() => {
  const snap = snapshot.value
  if (!snap?.majorNodes?.length) return []
  return applyLineContextToMajorNodes(
    snap.majorNodes,
    snap.order,
    selectedLine.value,
    !!snap.overdue,
  )
})

const selectedNode = computed(() => displayNodes.value.find((n) => n.key === selectedKey.value))

const currentStepIndex = computed(() => {
  const idx = displayNodes.value.findIndex((n) => n.key === selectedKey.value)
  return idx >= 0 ? idx : 0
})

/** 选中「生产」大阶段时展示工艺工序 */
const machiningProcesses = computed(() => {
  const snap = snapshot.value
  if (!snap || selectedKey.value !== 'produce') return null
  const machining = snap.detailNodes?.find((n) => n.key === 'machining')
  return machining?.processes || null
})

const childColumns = [
  { title: '环节', dataIndex: 'label', width: 110 },
  { title: '状态', dataIndex: 'status', width: 96 },
  { title: '负责人', dataIndex: 'owner', width: 110, ellipsis: true },
  { title: '工作中心', dataIndex: 'workCenter', width: 110, ellipsis: true },
  { title: '计划', dataIndex: 'planDate', width: 110 },
  { title: '实际', dataIndex: 'actualDate', width: 110 },
]

const processColumns = [
  { title: '工序', dataIndex: 'name', width: 90 },
  { title: '编码', dataIndex: 'code', width: 72 },
  { title: '状态', key: 'status', width: 96 },
  { title: '负责人', dataIndex: 'owner', width: 100, ellipsis: true },
  { title: '工作中心', dataIndex: 'workCenter', width: 100, ellipsis: true },
  { title: '计划完工', dataIndex: 'planEnd', width: 110 },
  { title: '实际完工', dataIndex: 'actualEnd', width: 110 },
]

function displayCell(val) {
  if (val == null || val === '') return '—'
  return val
}

/** 赶工判断文案着色 */
function scheduleHintClass(hint) {
  const s = String(hint || '')
  if (!s || s === '—') return ''
  if (s.includes('赶不上') || s.includes('已过交期')) return 'is-risk'
  if (s.includes('偏紧')) return 'is-warn'
  if (s.includes('可赶上')) return 'is-ok'
  return ''
}

/** 节点业务状态 → Steps 状态 */
function stepStatus(node) {
  if (node?.status === '已完成') return 'finish'
  if (node?.status === '进行中') return 'process'
  if (node?.status === '阻塞/逾期') return 'error'
  if (node?.status === '不适用') return 'wait'
  return 'wait'
}

function selectNode(node) {
  selectedKey.value = node.key
}

/** Steps 点击切换选中大阶段 */
function onStepChange(index) {
  const node = displayNodes.value[index]
  if (node) selectNode(node)
}

function onOrderChange() {
  emit('update:orderId', innerOrderId.value)
  syncDefaultLine()
  syncDefaultSelected()
}

/** 切换订单后默认选中第一条明细（或外部传入的 lineId） */
function syncDefaultLine() {
  const lines = snapshot.value?.order?.lineItems || []
  if (!lines.length) {
    innerLineId.value = ''
    return
  }
  const prefer = props.initialLineId
  const hit = prefer && lines.some((l, idx) => String(l.id || idx) === String(prefer))
  innerLineId.value = hit ? String(prefer) : String(lines[0].id || 0)
}

function openOrderDetail() {
  if (!snapshot.value?.orderId) return
  const path = `/sales/orders/${snapshot.value.orderId}`
  openTab(path, `销售订单 ${snapshot.value.orderNo}`)
  router.push(path)
}

function syncDefaultSelected() {
  const nodes = displayNodes.value
  if (!nodes.length) {
    selectedKey.value = ''
    return
  }
  const current =
    nodes.find((n) => n.status === '进行中' || n.status === '阻塞/逾期') ||
    nodes.find((n) => n.status !== '已完成') ||
    nodes[nodes.length - 1]
  selectedKey.value = current.key
}

watch(
  () => [props.open, props.initialOrderId, props.initialLineId, props.orderSnapshots],
  () => {
    if (!props.open) return
    updateDrawerWidth()
    const prefer = props.initialOrderId || props.orderSnapshots?.[0]?.orderId || ''
    innerOrderId.value = prefer
    syncDefaultLine()
    syncDefaultSelected()
  },
  { immediate: true, deep: true },
)

watch(
  () => props.open,
  (open) => {
    if (typeof window === 'undefined') return
    if (open) {
      updateDrawerWidth()
      window.addEventListener('resize', updateDrawerWidth, { passive: true })
    } else {
      window.removeEventListener('resize', updateDrawerWidth)
    }
  },
)
</script>

<style lang="less" scoped>
.drawer-body-density {
  font-size: var(--td-body-size, 14px);
  line-height: var(--td-body-lh, 22px);
  color: var(--td-text-1, #1f2329);
}

.info-label {
  display: block;
  margin-bottom: 2px;
  font-size: 12px;
  line-height: 18px;
  color: var(--td-text-3, #86909c);
}

.info-value {
  font-size: inherit;
  line-height: inherit;
  color: var(--td-text-1, #1f2329);
  word-break: break-all;
}

.meta-bar {
  display: flex;
  flex-wrap: wrap;
  gap: 12px 24px;
  margin-bottom: 12px;
  padding: 10px 14px;
  background: #f7f8fa;
  border-radius: 8px;
}

.meta-item {
  min-width: 140px;
}

.meta-item-order,
.meta-item-line {
  flex: 1;
  min-width: 220px;
}

.order-select {
  width: 100%;
  max-width: 320px;
}

.line-chip-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  margin: -4px 0 12px;
}

.line-chip {
  display: inline-flex;
  align-items: center;
  padding: 2px 8px;
  background: #e6f4ff;
  border-radius: 4px;
  color: #1677ff;
  font-size: 12px;
  line-height: 18px;

  &.muted {
    background: #f5f5f5;
    color: var(--td-text-2, #4e5969);
  }
}

.line-hint {
  font-size: 12px;
  color: var(--td-text-3, #86909c);
}

.stage-panel {
  margin-bottom: 12px;
  padding: 8px 4px 4px;
  background: #fff;
  border: 1px solid #e5e6eb;
  border-radius: 8px;
}

.stage-steps {
  :deep(.ant-steps-item) {
    cursor: pointer;
    padding-inline: 8px !important;
  }
  :deep(.ant-steps-item-title) {
    font-size: var(--td-body-size, 14px) !important;
    line-height: var(--td-body-lh, 22px) !important;
  }
  :deep(.ant-steps-item-description) {
    font-size: 12px !important;
    max-width: none !important;
  }
}

.node-panel {
  padding: 12px 14px 14px;
  background: #fff;
  border: 1px solid #e5e6eb;
  border-radius: 8px;
}

.panel-head {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 10px;
}

.section-title {
  font-size: inherit;
  font-weight: 600;
  line-height: inherit;
  color: var(--td-text-1, #1f2329);

  &.sub {
    margin: 14px 0 8px;
  }
}

.block-alert {
  margin-bottom: 10px;
}

.kv-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 10px 16px;
  padding: 10px 12px;
  background: #fafbfc;
  border-radius: 6px;
}

.is-risk {
  color: #f5222d;
}
.is-warn {
  color: #fa8c16;
}
.is-ok {
  color: #389e0d;
}

.link-code {
  color: #1677ff;
  cursor: pointer;
  font-size: inherit;
  &:hover {
    color: #4096ff;
  }
}

.density-table {
  :deep(.ant-table-thead > tr > th) {
    font-size: var(--td-head-size, 13px);
    line-height: var(--td-body-lh, 22px);
    padding: 6px 8px;
    background: #f7f8fa !important;
  }
  :deep(.ant-table-tbody > tr > td) {
    font-size: var(--td-body-size, 14px);
    line-height: var(--td-body-lh, 22px);
    padding: 6px 8px;
  }
}

@media (max-width: 900px) {
  .kv-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
</style>
