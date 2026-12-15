<template>
  <div class="so-approve-page">
    <a-spin :spinning="!record">
      <template v-if="record">
        <div class="page-header">
          <div class="header-left">
            <a-button type="text" size="small" class="back-btn" @click="goBack">
              <ArrowLeftOutlined />
            </a-button>
            <span class="page-title">审核销售订单</span>
            <a-tag :color="salesOrderStatusColor(record.progressStatus)">
              {{ record.progressStatus }}
            </a-tag>
            <a-tag :color="salesDeliveryStatusColor(record.deliveryStatus)">
              {{ record.deliveryStatus || '未发货' }}
            </a-tag>
          </div>
        </div>

        <div class="section-card">
          <div class="section-title">基本信息</div>
          <SalesOrderBasicInfoSection :order="record" />
        </div>

        <div class="section-card">
          <div class="section-title">销售明细</div>
          <a-table
            :columns="lineColumns"
            :data-source="record.lineItems || []"
            row-key="id"
            size="small"
            bordered
            :pagination="false"
            :scroll="{ x: lineTableScrollX }"
            :locale="{ emptyText: '暂无销售明细' }"
          >
            <template #bodyCell="{ column, record: line, index }">
              <template v-if="column.key === 'index'">{{ index + 1 }}</template>
              <template v-else-if="column.key === 'salesQty'">
                {{ formatQty(line.salesQty ?? line.qty) }}
              </template>
              <template v-else-if="column.key === 'businessType'">
                {{ line.businessType || '—' }}
              </template>
              <template v-else-if="column.key === 'pricingMode'">
                <a-tag
                  :color="
                    line.pricingMode === 'content'
                      ? 'purple'
                      : line.pricingMode === 'manual'
                        ? 'blue'
                        : 'default'
                  "
                >
                  {{ pricingModeLabel(line) }}
                </a-tag>
              </template>
              <template v-else-if="column.key === 'priceTierContent'">
                <span :title="priceTierOrContentText(line) || undefined">{{
                  priceTierOrContentText(line) || '—'
                }}</span>
              </template>
              <template v-else-if="column.key === 'inventoryQty'">
                {{ formatInventoryQtyCell(line) }}
              </template>
              <template v-else-if="column.key === 'packSpec'">
                {{ line.packSpecText || line.packSpecName || '散装' }}
              </template>
              <template v-else-if="column.key === 'stockTakeQty'">
                {{ previewTakeQty(line) }}
              </template>
              <template v-else-if="column.key === 'planProduceQty'">
                {{ previewPlanQty(line) }}
              </template>
              <template v-else-if="column.key === 'needIndustrialLabel'">
                {{ line.needIndustrialLabel ? '是' : '否' }}
              </template>
              <template v-else-if="moneyKeys.has(column.key)">
                {{ formatMoney(line[column.dataIndex]) }}
              </template>
              <template v-else-if="column.key === 'lineDiscountRate'">
                {{
                  line.lineDiscountRate == null
                    ? '—'
                    : `${(Number(line.lineDiscountRate) * 100).toFixed(0)}%`
                }}
              </template>
              <template v-else>
                {{ displayCell(line, column) }}
              </template>
            </template>
          </a-table>
          <div class="summary-row">
            <span class="summary-label">总计</span>
            <span class="summary-item">数量：{{ formatQty(summary.totalQty) }}</span>
            <span class="summary-item"
              >本单占用量：{{ formatQty(fulfillmentSummary.stockTake) }}</span
            >
            <span class="summary-item"
              >计划入池量：{{ formatQty(fulfillmentSummary.planQty) }}</span
            >
            <span class="summary-item">不含税：{{ formatMoney(summary.amountExTax) }}</span>
            <span class="summary-item">含税：{{ formatMoney(summary.amountInTax) }}</span>
          </div>
        </div>

        <div class="section-card">
          <div class="section-title">库存提醒</div>
          <p class="stock-remind-tip">
            按「有货现货、无货入池」预估：本单占用量审核后占用自由备货；计划入池量为缺口，自制缺口进入销售需求池，由计划合并排产（不按一单建生产计划）。生效配方在需求池转计划时再选择。
          </p>
          <SalesOrderStockRemindPanel :order="record" />
        </div>

        <div v-if="canApprove" class="section-card">
          <div class="section-title">您的审批意见</div>
          <a-textarea
            v-model:value="opinion"
            :rows="4"
            placeholder="填写审批意见（可选） 如：客户需求明确，同意按计划交付"
          />
          <div class="action-row">
            <a-button danger @click="handleReject">驳回</a-button>
            <a-button type="primary" @click="handleApprove">通过</a-button>
          </div>
        </div>

        <div class="section-card">
          <div class="section-title">审批记录</div>
          <a-timeline v-if="historyRecords.length" class="appr-timeline">
            <a-timeline-item
              v-for="(item, idx) in historyRecords"
              :key="idx"
              :color="approvalTimelineColor(item.result)"
            >
              <div class="appr-node">
                <div class="history-head">
                  <a-tag :color="approvalResultColor(item.result)" size="small">
                    {{ item.result }}
                  </a-tag>
                  <span class="history-user">{{ item.step || item.role }}</span>
                  <span class="history-role">{{ item.displayName || item.name }}</span>
                  <span class="history-time">{{ item.time }}</span>
                </div>
                <div v-if="item.opinion" class="history-opinion">意见：{{ item.opinion }}</div>
              </div>
            </a-timeline-item>
          </a-timeline>
          <a-empty v-else :image="false" description="暂无审批记录" />
        </div>
      </template>
      <a-empty v-else description="未找到该销售订单" />
    </a-spin>
  </div>
</template>

<script>
export default { name: 'SalesOrderApproveView' }
</script>

<script setup>
import { computed, h, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { Modal, message } from 'ant-design-vue'
import { ArrowLeftOutlined } from '@ant-design/icons-vue'
import { formatQty } from '@/utils/numberFormat'
import {
  getSalesOrderById,
  canApproveSalesOrder,
  approveSalesOrder,
  rejectSalesOrder,
} from '@/store/salesOrderStore'
import {
  approvalResultColor,
  approvalTimelineColor,
  buildSalesOrderApprovalTimeline,
} from '@/utils/salesApprovalDisplay'
import { salesOrderDetailLineColumns } from '@/utils/salesOrderLineColumns'
import {
  formatPriceTierOrContentCell,
  SALES_PRICING_MODE_OPTIONS,
} from '@/utils/salesContentPricing'
import {
  functionParamState,
  isSalesOrderDiscountEnabled,
  isShipAttachmentFeatureEnabled,
} from '@/store/functionParamStore'
import { filterColumnsBySalesOrderDiscount } from '@/utils/salesOrderPricing'
import { salesOrderStatusColor, salesDeliveryStatusColor } from '@/utils/salesOrderStatus'
import SalesOrderBasicInfoSection from './components/SalesOrderBasicInfoSection.vue'
import SalesOrderStockRemindPanel from './components/SalesOrderStockRemindPanel.vue'
import {
  STOCK_FULFILLMENT_MODE,
  buildLineStockFulfillmentPlan,
  listStockOnlyShortfalls,
} from '@/utils/salesStockFulfillment'
import { formatInventoryQtyCell } from '@/utils/packSpec'
import {
  ensureStockTransferDemoMocksForOrder,
  getLineAllocatedQty,
  salesStockAllocationState,
} from '@/store/salesStockAllocationStore'
import { productInfoState } from '@/store/productInfoStore'
import { isSelfMadeBusinessType, resolveLineBusinessType } from '@/utils/salesOrderBusiness'
import {
  BOM_FULFILLMENT_PATH,
  normalizeBomFulfillmentPath,
} from '@/constants/salesOrderFulfillment'

const route = useRoute()
const router = useRouter()
const opinion = ref('')
const listPath = '/sales/orders'

const moneyKeys = new Set([
  'unitPriceExTax',
  'unitPriceInTax',
  'totalPriceExTax',
  'totalPriceInTax',
  'lineDiscountAmount',
])

function pricingModeLabel(line) {
  const mode = line?.pricingMode
  return SALES_PRICING_MODE_OPTIONS.find((o) => o.value === mode)?.label || '按档次一口价'
}

function priceTierOrContentText(line) {
  const text = formatPriceTierOrContentCell(line)
  return text && text !== '—' ? text : ''
}

const record = computed(() => getSalesOrderById(route.params.id))
const canApprove = computed(() => record.value && canApproveSalesOrder(record.value))
const historyRecords = computed(() => buildSalesOrderApprovalTimeline(record.value))

watch(
  record,
  (order) => {
    if (order) ensureStockTransferDemoMocksForOrder(order)
  },
  { immediate: true },
)

/** 审核页只需是否勾选工业标识；申请结果在详情「工业标识」Tab 查看 */
const APPROVE_HIDDEN_LINE_KEYS = new Set(['industrialLabelStatus', 'industrialLabelSuccessCount'])

const lineColumns = computed(() => {
  void functionParamState.params.shipAttachmentDecideStage
  void functionParamState.params.enableSalesOrderDiscount
  return filterColumnsBySalesOrderDiscount(
    salesOrderDetailLineColumns.filter((col) => {
      if (APPROVE_HIDDEN_LINE_KEYS.has(col.key)) return false
      if (col.key === 'shipAccessories' && !isShipAttachmentFeatureEnabled()) return false
      return true
    }),
    isSalesOrderDiscountEnabled(),
  )
})

const lineTableScrollX = computed(() =>
  lineColumns.value.reduce((sum, col) => sum + (col.width || 100), 0),
)

const summary = computed(() => {
  const lines = record.value?.lineItems || []
  return {
    totalQty: lines.reduce((s, l) => s + (Number(l.salesQty ?? l.qty) || 0), 0),
    amountExTax:
      record.value?.amountExTax ?? lines.reduce((s, l) => s + (Number(l.totalPriceExTax) || 0), 0),
    amountInTax:
      record.value?.amountInTax ?? lines.reduce((s, l) => s + (Number(l.totalPriceInTax) || 0), 0),
  }
})

const selfMadeLinesForPreview = computed(() =>
  (record.value?.lineItems || []).filter((line) =>
    isSelfMadeBusinessType(resolveLineBusinessType(line, record.value)),
  ),
)

const designLineIds = computed(() => {
  const ids = new Set()
  for (const line of selfMadeLinesForPreview.value) {
    const path = normalizeBomFulfillmentPath(line.bomFulfillmentPath)
    if (path === BOM_FULFILLMENT_PATH.DESIGN_REQUIRED) ids.add(line.id)
  }
  return ids
})

const fulfillmentPreviewRows = computed(() => {
  void salesStockAllocationState.allocations
  void productInfoState.products
  // 流程口径：审核拆分固定按有货现货 / 无货入池（与库存提醒一致）
  const lines = selfMadeLinesForPreview.value.map((line) => ({
    ...line,
    stockFulfillmentMode: STOCK_FULFILLMENT_MODE.PREFER_STOCK,
  }))
  return buildLineStockFulfillmentPlan(lines, {
    forceFullPlanLineIds: designLineIds.value,
    getAllocatedQty: (line) =>
      record.value?.id ? getLineAllocatedQty(record.value.id, line.id) : 0,
  })
})

const fulfillmentByLineId = computed(() => {
  const map = new Map()
  for (const row of fulfillmentPreviewRows.value) map.set(row.lineId, row)
  return map
})

const fulfillmentSummary = computed(() => {
  const rows = fulfillmentPreviewRows.value
  return {
    stockTake: rows.reduce((s, r) => s + (Number(r.stockTake) || 0), 0),
    planQty: rows.reduce((s, r) => s + (Number(r.planQty) || 0), 0),
  }
})

function isSelfMadeLine(line) {
  return isSelfMadeBusinessType(resolveLineBusinessType(line, record.value))
}

function previewTakeQty(line) {
  if (!isSelfMadeLine(line)) return '—'
  const row = fulfillmentByLineId.value.get(line.id)
  if (!row) return '—'
  return formatQty(row.stockTake)
}

function previewPlanQty(line) {
  if (!isSelfMadeLine(line)) return '—'
  const row = fulfillmentByLineId.value.get(line.id)
  if (!row) return '—'
  return formatQty(row.planQty)
}

function displayCell(line, column) {
  const val = line[column.dataIndex]
  return val !== undefined && val !== null && val !== '' ? val : '—'
}

function formatMoney(val) {
  if (val == null || val === '') return '—'
  return Number(val).toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })
}

function goBack() {
  router.push(listPath)
}

function buildApproveConfirmContent() {
  const rows = fulfillmentPreviewRows.value
  const stockTake = fulfillmentSummary.value.stockTake
  const planQty = fulfillmentSummary.value.planQty
  const stockItemCnt = rows.filter((r) => (Number(r.stockTake) || 0) > 0).length
  const planItemCnt = rows.filter((r) => (Number(r.planQty) || 0) > 0).length
  const shortfalls = listStockOnlyShortfalls(rows)

  const lines = [
    '通过后按「有货现货、无货入池」拆分（折合库存数量）：',
    `现货占用：${stockItemCnt} 项，共 ${formatQty(stockTake)}（审核后占用自由备货）。`,
    planItemCnt > 0
      ? `计划入池：${planItemCnt} 项，合计 ${formatQty(planQty)}，进入销售需求池由计划合并排产（不按一单建生产计划）。`
      : '计划入池：无缺口，无需进入需求池。',
  ]
  if (shortfalls.length) {
    lines.push(
      '',
      '以下行自由备货不足，仍可审核通过（按现有量占用，缺口记缺货，不进需求池）：',
      ...shortfalls.map((r) => `· ${r.productName || r.productCode}：缺 ${formatQty(r.shortfall)}`),
    )
  }

  return h(
    'div',
    { style: 'line-height: 1.7; white-space: pre-line; color: rgba(0,0,0,0.88)' },
    lines.join('\n'),
  )
}

function handleApprove() {
  Modal.confirm({
    title: '确认审核通过？',
    content: buildApproveConfirmContent(),
    okText: '通过',
    cancelText: '取消',
    width: 480,
    onOk: () => {
      const res = approveSalesOrder(record.value.id, opinion.value)
      if (res.ok) {
        message.success(res.message)
        opinion.value = ''
        router.push(listPath)
      } else {
        message.warning(res.message)
        return Promise.reject()
      }
    },
  })
}

function handleReject() {
  if (!opinion.value.trim()) {
    message.warning('驳回时请填写审批意见')
    return
  }
  const res = rejectSalesOrder(record.value.id, opinion.value)
  if (res.ok) {
    message.success(res.message)
    router.push(listPath)
  } else {
    message.warning(res.message)
  }
}
</script>

<style lang="less" scoped>
.so-approve-page {
  margin: -12px;
  padding: 12px 12px 24px;
  background: var(--page-bg, #f0f2f5);
  min-height: calc(100vh - 112px);
}

.page-header {
  height: 48px;
  min-height: 48px;
  padding: 0 16px;
  box-sizing: border-box;
}

.header-left {
  display: flex;
  align-items: center;
  gap: 8px;
}

.back-btn {
  padding: 0 4px;
}

.page-title {
  font-size: 16px;
  font-weight: 600;
}

.section-card {
  background: #fff;
  border-radius: 6px;
  padding: 16px;
  margin-bottom: 8px;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.05);
}

.section-title {
  font-size: 14px;
  font-weight: 600;
  margin-bottom: 16px;
}

.summary-row {
  display: flex;
  align-items: center;
  gap: 16px;
  margin-top: 12px;
  padding-top: 10px;
  border-top: 1px solid #f0f0f0;
  font-size: 13px;
}

.summary-label {
  font-weight: 600;
}

.summary-item {
  color: #595959;
}

.stock-remind-tip {
  margin: -4px 0 10px;
  font-size: 12px;
  color: rgba(0, 0, 0, 0.45);
  line-height: 1.5;
}

.action-row {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  margin-top: 12px;
}

.appr-timeline {
  margin: 4px 0 0 4px;
  padding-top: 4px;
}

.history-item {
  padding: 8px 0;
  border-bottom: 1px solid #f0f0f0;

  &:last-child {
    border-bottom: none;
  }
}

.history-head {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.history-user {
  font-weight: 500;
}

.history-role {
  font-size: 12px;
  color: #8c8c8c;
}

.history-time {
  margin-left: auto;
  font-size: 12px;
  color: #8c8c8c;
}

.history-opinion {
  margin-top: 6px;
  font-size: 13px;
  color: #595959;
  line-height: 1.5;
  padding-left: 2px;
}
</style>
