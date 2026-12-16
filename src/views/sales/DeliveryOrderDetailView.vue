<template>
  <div class="delivery-order-detail-page">
    <a-spin :spinning="loading">
      <template v-if="record">
        <div class="detail-sticky-bar">
          <div class="page-header">
            <div class="header-left">
              <span class="order-no">{{ record.deliveryCode }}</span>
              <a-tag :color="deliveryStatusColor(record.deliveryStatus)">{{
                record.deliveryStatus
              }}</a-tag>
            </div>
            <a-space :size="8">
              <a-button size="small" @click="openPrint">打印</a-button>
              <a-button size="small" @click="handleBack">返回列表</a-button>
            </a-space>
          </div>

          <div class="detail-tabs-wrap">
            <a-tabs
              v-model:active-key="activeTab"
              class="detail-tabs detail-tabs-pill detail-tabs-pill--nav-only"
            >
              <a-tab-pane key="basic" tab="基本信息" />
              <a-tab-pane key="returnReceipt" :tab="`回货信息 (${returnReceiptCount})`" />
              <a-tab-pane key="factoryQc" :tab="`出厂质检 (${factoryQcList.length})`" />
              <a-tab-pane key="outbound" :tab="`出库信息 (${outboundList.length})`" />
              <a-tab-pane key="operationLog" :tab="`操作日志 (${operationLogCount})`" />
            </a-tabs>
          </div>
        </div>

        <div class="tab-body">
          <template v-if="activeTab === 'basic'">
            <DetailSectionCard title="基本信息">
              <DeliveryOrderBasicInfoSection :order="record" @go-sales="goSalesOrder" />
            </DetailSectionCard>

            <DetailSectionCard v-if="deliveryLineRows.length" title="发货清单">
              <a-table
                class="delivery-line-table"
                :columns="lineColumns"
                :data-source="deliveryLineRows"
                row-key="id"
                size="small"
                bordered
                :pagination="false"
                :scroll="{ x: lineTableScrollX }"
              >
                <template #headerCell="{ column }">
                  <template v-if="column.key === 'shipProgress'">
                    <span class="th-nowrap">
                      发货进度
                      <a-tooltip :title="SHIP_PROGRESS_TOOLTIP">
                        <QuestionCircleOutlined class="th-tip-icon" />
                      </a-tooltip>
                    </span>
                  </template>
                  <template v-else>
                    <span class="th-nowrap">{{ column.title }}</span>
                  </template>
                </template>
                <template #bodyCell="{ column, record: line, index }">
                  <template v-if="column.key === 'index'">{{ index + 1 }}</template>
                  <template v-else-if="column.key === 'lineShipStatus'">
                    <a-tag :color="lineShipStatusColor(line.lineShipStatus)">
                      {{ line.lineShipStatus || '—' }}
                    </a-tag>
                  </template>
                  <template v-else-if="column.key === 'shipProgress'">
                    {{
                      formatShipProgress(
                        line.confirmedOutboundQty ?? line.shippedQty,
                        line.appliedShipQty ?? line.shippedQty,
                        line.orderQty,
                      )
                    }}
                  </template>
                  <template v-else-if="column.key === 'pricingMode'">
                    <a-tag :color="isContentPricing(line) ? 'purple' : 'default'">
                      {{ pricingModeLabel(line) }}
                    </a-tag>
                  </template>
                  <template v-else-if="column.key === 'priceTier'">
                    <span :title="priceTierOrContentText(line) || undefined">{{
                      priceTierOrContentText(line) || '—'
                    }}</span>
                  </template>
                  <template v-else-if="column.key === 'packSpec'">
                    {{ line.packSpecText || line.packSpecName || '散装' }}
                  </template>
                  <template v-else-if="column.key === 'orderQty'">
                    {{ formatOrderQtyWithUnit(line) }}
                  </template>
                  <template v-else-if="column.key === 'unitPriceExTax'">
                    {{
                      formatDeliveryPrice(
                        isContentPricing(line)
                          ? (line.baseUnitPriceExTax ?? line.unitPriceExTax)
                          : line.unitPriceExTax,
                      )
                    }}
                  </template>
                  <template v-else-if="column.key === 'unitPriceInTax'">
                    {{
                      formatDeliveryPrice(
                        isContentPricing(line)
                          ? (line.baseUnitPriceInTax ?? line.unitPriceInTax)
                          : line.unitPriceInTax,
                      )
                    }}
                  </template>
                  <template v-else-if="column.key === 'shipQty'">
                    {{
                      formatOrderQtyWithUnit({
                        ...line,
                        orderQty: line.applyShipQty ?? line.shipQty,
                      })
                    }}
                  </template>
                  <template v-else-if="column.key === 'actualShipQty'">
                    {{
                      formatOrderQtyWithUnit({
                        ...line,
                        orderQty: line.actualShipQty,
                      })
                    }}
                  </template>
                  <template v-else-if="column.key === 'deliveryAmountExTax'">
                    {{ formatDeliveryPrice(line.deliveryAmountExTax) }}
                  </template>
                  <template v-else-if="column.key === 'deliveryAmountInTax'">
                    {{ formatDeliveryPrice(line.deliveryAmountInTax) }}
                  </template>
                  <template v-else>
                    {{ displayLineCell(line, column) }}
                  </template>
                </template>
              </a-table>
            </DetailSectionCard>

            <DetailSectionCard v-if="contentSettlementRows.length" title="含量结算明细">
              <a-table
                class="delivery-line-table"
                :columns="contentSettlementColumns"
                :data-source="contentSettlementRows"
                row-key="id"
                size="small"
                bordered
                :pagination="false"
                :scroll="{ x: 1100 }"
              >
                <template #bodyCell="{ column, record: row, index }">
                  <template v-if="column.key === 'index'">{{ index + 1 }}</template>
                  <template v-else-if="column.key === 'content'">
                    {{ row.content != null ? `${row.content}%` : '—' }}
                  </template>
                  <template v-else-if="column.key === 'weighQty'">
                    {{ formatQtyWithUnit(row.weighQty, row.unit) }}
                  </template>
                  <template v-else-if="column.key === 'settleQty'">
                    {{ formatQtyWithUnit(row.settleQty, row.unit) }}
                  </template>
                  <template v-else-if="column.key === 'unitPriceExTax'">
                    {{ formatDeliveryPrice(row.unitPriceExTax) }}
                  </template>
                  <template v-else-if="column.key === 'unitPriceInTax'">
                    {{ formatDeliveryPrice(row.unitPriceInTax) }}
                  </template>
                  <template v-else-if="column.key === 'amountExTax'">
                    {{ formatDeliveryPrice(row.amountExTax) }}
                  </template>
                  <template v-else-if="column.key === 'amountInTax'">
                    {{ formatDeliveryPrice(row.amountInTax) }}
                  </template>
                  <template v-else>
                    {{ row[column.dataIndex] || '—' }}
                  </template>
                </template>
              </a-table>
            </DetailSectionCard>

            <DetailSectionCard v-if="record.shipAttachments?.length" title="发货附件">
              <a-table
                :columns="shipAttachmentColumns"
                :data-source="record.shipAttachments"
                row-key="id"
                size="small"
                bordered
                :pagination="false"
              >
                <template #headerCell="{ column }">
                  <template v-if="column.key === 'shipProgress'">
                    <span class="th-nowrap">
                      发货进度
                      <a-tooltip
                        title="已出库数量 / 待发货（待出库申请占用） / 计划数量（订单套数×单位用量）"
                      >
                        <QuestionCircleOutlined class="th-tip-icon" />
                      </a-tooltip>
                    </span>
                  </template>
                  <template v-else>
                    <span class="th-nowrap">{{ column.title }}</span>
                  </template>
                </template>
                <template #bodyCell="{ column, record: line, index }">
                  <template v-if="column.key === 'index'">{{ index + 1 }}</template>
                  <template v-else-if="column.key === 'source'">
                    <a-tag :color="line.source === 'BOM' ? 'blue' : 'default'">
                      {{ line.source || '手工' }}
                    </a-tag>
                  </template>
                  <template v-else-if="column.key === 'shipStatus'">
                    <a-tag :color="attachmentShipStatusColor(line.shipStatus)">
                      {{ line.shipStatus || '未发货' }}
                    </a-tag>
                  </template>
                  <template v-else-if="column.key === 'shipProgress'">
                    {{
                      formatAttachmentShipProgress(line.shippedQty, line.appliedQty, line.planQty)
                    }}
                  </template>
                  <template v-else-if="column.key === 'shipQty'">
                    {{ formatQtyWithUnit(line.shipQty, line.unit) }}
                  </template>
                  <template v-else-if="column.key === 'selected'">
                    {{ line.selected === false ? '否' : '是' }}
                  </template>
                  <template v-else>
                    {{ line[column.dataIndex] ?? '—' }}
                  </template>
                </template>
              </a-table>
            </DetailSectionCard>
            <a-empty
              v-if="!deliveryLineRows.length && !record.shipAttachments?.length"
              description="无发货明细"
            />
          </template>

          <template v-else-if="activeTab === 'returnReceipt'">
            <DetailSectionCard title="回货信息">
              <DeliveryReturnReceiptSection :order="record" />
            </DetailSectionCard>
          </template>

          <template v-else-if="activeTab === 'factoryQc'">
            <DetailSectionCard title="出厂质检">
              <a-table
                :columns="factoryQcColumns"
                :data-source="factoryQcList"
                row-key="id"
                size="small"
                bordered
                :pagination="false"
                :locale="{ emptyText: '暂无出厂质检单（由关联销售出库生成）' }"
                :scroll="{ x: 1400 }"
              >
                <template #bodyCell="{ column, record: row, index }">
                  <template v-if="column.key === 'index'">{{ index + 1 }}</template>
                  <template v-else-if="column.key === 'qcNo'">
                    <a class="link-code" @click.prevent="goFactoryQc(row)">{{ row.qcNo || '—' }}</a>
                  </template>
                  <template v-else-if="column.key === 'qcStatus'">
                    <a-tag :color="factoryQcStatusColor(row.qcStatus)">{{
                      row.qcStatus || '—'
                    }}</a-tag>
                  </template>
                  <template v-else-if="column.key === 'qcResult'">
                    {{ row.qcResult || '—' }}
                  </template>
                  <template v-else-if="column.key === 'batchNo'">
                    {{ formatFactoryQcBatchNos(row) || '—' }}
                  </template>
                  <template v-else-if="column.key === 'inspectQty'">
                    {{ formatFactoryQcQty(row) }}
                  </template>
                  <template v-else>
                    {{ row[column.dataIndex] || '—' }}
                  </template>
                </template>
              </a-table>
            </DetailSectionCard>
          </template>

          <template v-else-if="activeTab === 'operationLog'">
            <DetailSectionCard title="操作日志">
              <DeliveryOperationLogTab :order="record" />
            </DetailSectionCard>
          </template>

          <template v-else-if="activeTab === 'outbound'">
            <DetailSectionCard title="出库信息">
              <a-table
                :columns="outboundColumns"
                :data-source="outboundRows"
                row-key="id"
                size="small"
                bordered
                :pagination="false"
                :scroll="{ x: outboundTableScrollX }"
                :locale="{ emptyText: '暂无出库信息' }"
              >
                <template #bodyCell="{ column, record: row, index }">
                  <template v-if="column.key === 'index'">{{ index + 1 }}</template>
                  <template v-else-if="column.key === 'outboundOrderNo'">
                    <a
                      v-if="row.outboundId || row.outboundOrderNo"
                      class="link-code"
                      @click="goOutboundDetail(row)"
                    >
                      {{ row.outboundOrderNo || '—' }}
                    </a>
                    <span v-else>—</span>
                  </template>
                  <template v-else-if="column.key === 'applyQty'">
                    <span v-if="(row.applyQtyRowSpan ?? 1) > 0">
                      {{ formatQtyWithUnit(row.applyQty, row.unit || row.inventoryUnit) }}
                    </span>
                  </template>
                  <template v-else-if="column.key === 'actualQty'">
                    {{ formatQtyWithUnit(row.actualQty, row.unit || row.inventoryUnit) }}
                  </template>
                  <template v-else-if="column.key === 'content'">
                    {{ row.contentText || '—' }}
                  </template>
                  <template v-else-if="column.key === 'batchAttrs'">
                    {{ row.batchAttrsText || '—' }}
                  </template>
                  <template v-else>
                    {{ row[column.dataIndex] || '—' }}
                  </template>
                </template>
              </a-table>
            </DetailSectionCard>
          </template>
        </div>
      </template>
      <a-empty v-else-if="!loading" description="未找到该发货单" />
    </a-spin>

    <DeliveryOrderPrintModal v-model:open="printModalOpen" :delivery-order="record" />
  </div>
</template>

<script>
export default { name: 'DeliveryOrderDetailView' }
</script>

<script setup>
import DetailSectionCard from '@/components/DetailSectionCard.vue'
import { QuestionCircleOutlined } from '@ant-design/icons-vue'
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { tabStore, useTabs } from '@/composables/useTabs'
import { listLinkedSalesOutbounds } from '@/utils/deliveryOutbound'
import { listFactoryQcForDelivery, calcFactoryQcInspectQty } from '@/utils/outboundRelatedDocs'
import { factoryQcState, formatFactoryQcBatchNos } from '@/store/factoryQcStore'
import {
  flattenOutboundOrdersToIssueLines,
  createOutboundIssueLineColumns,
  getOutboundIssueLineScrollX,
  withDeliveryApplyQtyMerge,
} from '@/utils/outboundIssueLines'
import { getDeliveryOrderById, refreshOutboundQtyAll } from '@/store/deliveryOrderStore'
import { getSalesOrderById, salesOrderState } from '@/store/salesOrderStore'
import { productInfoState } from '@/store/productInfoStore'
import { outboundState } from '@/store/outboundStore'
import { businessRuleState } from '@/store/businessRuleStore'
import { deliveryStatusColor } from '@/utils/deliveryOrder'
import {
  enrichDeliveryLineForDisplay,
  formatDeliveryQty,
  formatDeliveryPrice,
  formatShipProgress,
  SHIP_PROGRESS_TOOLTIP,
  lineShipStatusColor,
  recalcDeliveryLine,
} from '@/utils/deliveryLine'
import {
  formatPriceTierOrContentCell,
  isContentPricing,
  PRICE_TIER_CONTENT_COLUMN_TITLE,
  settleContentLots,
  SALES_PRICING_MODE_OPTIONS,
} from '@/utils/salesContentPricing'
import { attachmentShipStatusColor, formatAttachmentShipProgress } from '@/utils/shipBomAttachments'
import DeliveryOrderPrintModal from './components/DeliveryOrderPrintModal.vue'
import DeliveryOrderBasicInfoSection from './components/DeliveryOrderBasicInfoSection.vue'
import DeliveryReturnReceiptSection from './components/DeliveryReturnReceiptSection.vue'
import DeliveryOperationLogTab from './components/DeliveryOperationLogTab.vue'
import { ensureDeliveryOperationLogs } from '@/utils/deliveryOrderOperationLog'

const route = useRoute()
const router = useRouter()
const { openTab } = useTabs()

const loading = ref(false)
const record = ref(null)
const activeTab = ref('basic')
const printModalOpen = ref(false)

const returnReceiptCount = computed(() => record.value?.returnReceipts?.length || 0)
const operationLogCount = computed(() => ensureDeliveryOperationLogs(record.value).length)

const lineColumns = [
  { title: '序号', key: 'index', width: 56, align: 'center', fixed: 'left' },
  {
    title: '产品名称',
    dataIndex: 'productName',
    width: 140,
    ellipsis: true,
    fixed: 'left',
  },
  { title: '发货状态', key: 'lineShipStatus', width: 88, align: 'center' },
  { title: '发货进度', key: 'shipProgress', width: 160, align: 'right' },
  { title: '产品编码', dataIndex: 'productCode', width: 120, ellipsis: true },
  { title: '规格型号', dataIndex: 'specModel', width: 100, ellipsis: true },
  { title: '变体属性', dataIndex: 'variantAttr', width: 140, ellipsis: true },
  { title: '计价方式', key: 'pricingMode', width: 110, align: 'center' },
  {
    title: PRICE_TIER_CONTENT_COLUMN_TITLE,
    key: 'priceTier',
    width: 220,
    ellipsis: true,
  },
  { title: '包装规格', key: 'packSpec', dataIndex: 'packSpecText', width: 120, ellipsis: true },
  { title: '订单数量', key: 'orderQty', width: 110, align: 'right' },
  { title: '出库仓库', dataIndex: 'shipWarehouse', width: 120 },
  { title: '本次发货数量', key: 'shipQty', width: 120, align: 'right' },
  { title: '实际出库数量', key: 'actualShipQty', width: 120, align: 'right' },
  { title: '本次发货单价（不含税）', key: 'unitPriceExTax', width: 148, align: 'right' },
  { title: '本次发货单价（含税）', key: 'unitPriceInTax', width: 136, align: 'right' },
  { title: '发货总额（不含税）', key: 'deliveryAmountExTax', width: 148, align: 'right' },
  {
    title: '发货总额（含税）',
    key: 'deliveryAmountInTax',
    width: 148,
    align: 'right',
    customHeaderCell: () => ({ style: { whiteSpace: 'nowrap' } }),
  },
  { title: '备注', dataIndex: 'lineRemark', width: 120, ellipsis: true },
]

const lineTableScrollX = lineColumns.reduce((sum, col) => sum + (col.width || 100), 0)

const contentSettlementColumns = [
  { title: '序号', key: 'index', width: 56, align: 'center' },
  { title: '产品名称', dataIndex: 'productName', width: 140, ellipsis: true },
  { title: '产品编码', dataIndex: 'productCode', width: 120, ellipsis: true },
  { title: '批次号', dataIndex: 'batchNo', width: 140, ellipsis: true },
  { title: '含量', key: 'content', width: 88, align: 'right' },
  { title: '出库数量', key: 'weighQty', width: 110, align: 'right' },
  { title: '结算数量', key: 'settleQty', width: 110, align: 'right' },
  { title: '结算单价（不含税）', key: 'unitPriceExTax', width: 140, align: 'right' },
  { title: '结算单价（含税）', key: 'unitPriceInTax', width: 130, align: 'right' },
  { title: '结算金额（不含税）', key: 'amountExTax', width: 140, align: 'right' },
  { title: '结算金额（含税）', key: 'amountInTax', width: 130, align: 'right' },
]

const shipAttachmentColumns = [
  { title: '#', key: 'index', width: 48 },
  { title: '发货状态', key: 'shipStatus', width: 88 },
  { title: '发货进度', key: 'shipProgress', width: 140, align: 'right' },
  { title: '来源', key: 'source', width: 72 },
  { title: '物料编码', dataIndex: 'materialCode', width: 120 },
  { title: '物料名称', dataIndex: 'materialName', ellipsis: true },
  { title: '规格型号', dataIndex: 'specModel', width: 110, ellipsis: true },
  { title: '关联产品', dataIndex: 'productName', width: 120, ellipsis: true },
  { title: '发运数量', dataIndex: 'shipQty', width: 90, align: 'right' },
  { title: '单位', dataIndex: 'unit', width: 56 },
  { title: '纳入本单', key: 'selected', width: 80 },
]

const outboundColumns = computed(() => {
  // 依赖核算方式，列头「有效含量/水分/浓度」随业务规格变化
  void businessRuleState.rules.basisCalcMode
  const cols = createOutboundIssueLineColumns()
  return cols.map((col) => {
    if (col.key !== 'applyQty') return col
    return {
      ...col,
      customCell: (record) => ({
        rowSpan: record.applyQtyRowSpan ?? 1,
        style: { verticalAlign: 'middle' },
      }),
    }
  })
})
const outboundTableScrollX = computed(() => getOutboundIssueLineScrollX(outboundColumns.value))

const factoryQcColumns = [
  { title: '序号', key: 'index', width: 56, align: 'center' },
  { title: '质检单号', key: 'qcNo', width: 150 },
  { title: '质检状态', key: 'qcStatus', width: 100 },
  { title: '质检结果', key: 'qcResult', width: 100 },
  { title: '客户名称', dataIndex: 'customerName', width: 120, ellipsis: true },
  { title: '销售单号', dataIndex: 'salesOrderNo', width: 140 },
  { title: '批次号', key: 'batchNo', width: 140, ellipsis: true },
  { title: '取样量', key: 'inspectQty', width: 100, align: 'right' },
  { title: '质检人', dataIndex: 'inspector', width: 90 },
  { title: '质检时间', dataIndex: 'inspectedAt', width: 160 },
  { title: '创建人', dataIndex: 'creator', width: 90 },
  { title: '创建时间', dataIndex: 'createdAt', width: 160 },
]

const outboundRows = computed(() => {
  void outboundState.orders
  if (!record.value) return []
  const obs = listLinkedSalesOutbounds(record.value)
  if (!obs.length) return []
  return withDeliveryApplyQtyMerge(flattenOutboundOrdersToIssueLines(obs), record.value)
})

const outboundList = outboundRows

/** 含量计价：按实发批次含量结算明细（基本信息区展示） */
const contentSettlementRows = computed(() => {
  const rows = []
  for (const line of deliveryLineRows.value || []) {
    if (!isContentPricing(line)) continue
    const lots = Array.isArray(line.settlementLots) ? line.settlementLots : []
    if (!lots.length) continue
    const settled = settleContentLots(line, lots)
    settled.rows.forEach((lot, idx) => {
      rows.push({
        id: `${line.id || line.productCode || 'line'}-lot-${idx}`,
        productName: line.productName || '',
        productCode: line.productCode || '',
        batchNo: lot.batchNo || '—',
        content: lot.content,
        weighQty: lot.weighQty,
        settleQty: lot.settleQty,
        unit: line.unit || '',
        unitPriceExTax: lot.unitPriceExTax,
        unitPriceInTax: lot.unitPriceInTax,
        amountExTax: lot.amountExTax,
        amountInTax: lot.amountInTax,
      })
    })
  }
  return rows
})

const factoryQcList = computed(() => {
  void outboundState.orders
  void factoryQcState.records
  return listFactoryQcForDelivery(record.value)
})

const sourceSalesOrder = computed(() => {
  if (!record.value?.salesOrderId) return null
  return getSalesOrderById(record.value.salesOrderId)
})

const deliveryLineRows = computed(() => {
  void salesOrderState.orders
  void productInfoState.products
  const order = record.value
  if (!order) return []
  const so = sourceSalesOrder.value
  const lines = [...(order.lineItems || [])]
  ;(order.scatterShipments || []).forEach((ship) => {
    const id = ship.salesLineId || ship.id
    if (id && lines.some((line) => (line.salesLineId || line.id) === id)) return
    const migrated = { ...ship }
    if (!(Number(migrated.shipQty) > 0) && Number(migrated.shipSets) > 0) {
      migrated.shipQty = Number(migrated.shipSets)
    }
    lines.push(migrated)
  })
  return lines.map((line) => {
    const row = enrichDeliveryLineForDisplay(line, so, {
      outboundWarehouse: order.outboundWarehouse,
    })
    recalcDeliveryLine(row)
    return row
  })
})

function formatQtyWithUnit(value, unit) {
  const qty = formatDeliveryQty(value)
  if (qty === '-' || qty === '—') return qty
  const u = String(unit || '').trim()
  return u ? `${qty} ${u}` : qty
}

function formatOrderQtyWithUnit(line) {
  return formatQtyWithUnit(line.orderQty, line.unit)
}

function pricingModeLabel(line) {
  const mode = line?.pricingMode
  return SALES_PRICING_MODE_OPTIONS.find((o) => o.value === mode)?.label || '按档次一口价'
}

function priceTierOrContentText(line) {
  const text = formatPriceTierOrContentCell(line)
  return text && text !== '—' ? text : ''
}

function displayLineCell(line, column) {
  const val = column.dataIndex ? line[column.dataIndex] : line[column.key]
  return val !== undefined && val !== null && String(val).trim() !== '' ? val : '—'
}

function goOutboundDetail(row) {
  const id = row?.outboundId
  if (!id) return
  const path = `/inventory/outbound/${id}`
  openTab(path, '出库单详情')
  router.push(path)
}

function goFactoryQc(row) {
  if (!row?.id) return
  const path = `/quality/factory-qc/${row.id}`
  const resolved = router.resolve(path)
  window.open(resolved.href, '_blank')
}

function factoryQcStatusColor(status) {
  if (status === '已完成') return 'success'
  if (status === '待质检') return 'processing'
  if (status === '已终止') return 'default'
  return 'warning'
}

function formatFactoryQcQty(row) {
  const qty = calcFactoryQcInspectQty(row)
  if (qty == null || qty === '') return '—'
  const lines = row?.lineItems || row?.items || []
  const unit = String(lines[0]?.unit || lines[0]?.inventoryUnit || row?.unit || '').trim()
  return formatQtyWithUnit(qty, unit)
}

function loadRecord() {
  loading.value = true
  refreshOutboundQtyAll()
  record.value = getDeliveryOrderById(route.params.id)
  loading.value = false
  if (record.value) {
    const tab = tabStore.tabs.find((t) => t.path === route.path)
    if (tab) tab.title = `发货单 ${record.value.deliveryCode}`
  }
}

watch(() => route.params.id, loadRecord, { immediate: true })

function openPrint() {
  printModalOpen.value = true
}

function handleBack() {
  router.push('/sales/delivery')
}

function goSalesOrder() {
  if (!record.value?.salesOrderId) return
  const path = `/sales/orders/${record.value.salesOrderId}`
  openTab(path, `销售订单 ${record.value.sourceOrderNo}`)
  router.push({ name: 'sales-orders-detail', params: { id: record.value.salesOrderId } })
}
</script>

<style lang="less" scoped>
.link-code {
  color: #307068;
  cursor: pointer;
}

.delivery-order-detail-page {
  margin: -12px;
  padding: 12px;
  height: calc(100vh - 112px);
  max-height: calc(100vh - 112px);
  min-height: 0;
  background: var(--page-bg, #f0f2f5);
  display: flex;
  flex-direction: column;
  overflow: hidden;

  :deep(.ant-spin-nested-loading),
  :deep(.ant-spin-container) {
    flex: 1;
    min-height: 0;
    height: 100%;
    display: flex;
    flex-direction: column;
  }
}

.detail-sticky-bar {
  flex-shrink: 0;
  position: sticky;
  top: 0;
  z-index: 30;
  background: var(--page-bg, #f0f2f5);
}

.page-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  height: 48px;
  min-height: 48px;
  padding: 0 16px;
  box-sizing: border-box;
  background: #fff;
  border-bottom: 1px solid #f0f0f0;
}

.header-left {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.order-no {
  font-size: 16px;
  font-weight: 600;
  color: rgba(0, 0, 0, 0.88);
}

.detail-sticky-bar .detail-tabs-wrap {
  flex-shrink: 0;
}

.tab-body {
  flex: 1;
  min-height: 0;
  padding: 8px 12px 16px;
  overflow: auto;
}

.section-card {
  background: #fff;
  border-radius: 6px;
  padding: 12px;
  margin-bottom: 8px;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.05);
}

.section-title {
  font-weight: 600;
  font-size: 14px;
  margin-bottom: 8px;
}

.delivery-line-table {
  :deep(.ant-table-thead > tr > th) {
    white-space: nowrap;
  }
}

.th-nowrap {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  white-space: nowrap;
}

.th-tip-icon {
  color: rgba(0, 0, 0, 0.45);
  font-size: 12px;
  cursor: help;
}
</style>
