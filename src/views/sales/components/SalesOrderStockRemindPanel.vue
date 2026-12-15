<template>
  <div class="stock-remind">
    <a-table
      size="small"
      bordered
      row-key="lineId"
      :columns="columns"
      :data-source="rows"
      :pagination="false"
      :scroll="{ x: 1280 }"
      :row-class-name="rowClassName"
      :locale="{ emptyText: '暂无销售明细或随货配件，添加后将按现存量预览现货占用与计划入池' }"
    >
      <template #headerCell="{ column }">
        <template v-if="column.key === 'mtsWip'">
          <span class="col-title-with-tip">
            在途/在制
            <a-tooltip :title="MTS_WIP_COLUMN_TIP">
              <QuestionCircleOutlined class="col-tip-icon" />
            </a-tooltip>
          </span>
        </template>
        <template v-else-if="column.key === 'stockTake'">
          <span class="col-title-with-tip">
            本单占用量
            <a-tooltip :title="STOCK_TAKE_TIP">
              <QuestionCircleOutlined class="col-tip-icon" />
            </a-tooltip>
          </span>
        </template>
        <template v-else-if="column.key === 'planPoolQty'">
          <span class="col-title-with-tip">
            计划入池量
            <a-tooltip :title="PLAN_POOL_TIP">
              <QuestionCircleOutlined class="col-tip-icon" />
            </a-tooltip>
          </span>
        </template>
        <template v-else>{{ column.title }}</template>
      </template>
      <template #bodyCell="{ column, record }">
        <template v-if="column.key === 'status'">
          <a-tag :color="statusColor(record.status)">{{ record.status }}</a-tag>
        </template>
        <template v-else-if="column.key === 'mtsWip'">
          <span v-if="record.isMts">{{ record.mtsWipText || '—' }}</span>
          <span v-else class="muted">—</span>
        </template>
        <template v-else-if="column.key === 'source'">
          <a-tag :color="record.source === '随货配件' ? 'blue' : 'default'">{{
            record.source
          }}</a-tag>
        </template>
        <template v-else-if="column.key === 'specModel'">
          {{ record.specModel || '—' }}
        </template>
        <template v-else-if="numericKeys.has(column.key)">
          {{ formatQtyWithUnit(record[column.key], resolveRowUnit(record)) }}
        </template>
      </template>
    </a-table>
  </div>
</template>

<script setup>
import { computed } from 'vue'
import { QuestionCircleOutlined } from '@ant-design/icons-vue'
import {
  buildLineStockReminder,
  getLineAllocatedQty,
  salesStockAllocationState,
} from '@/store/salesStockAllocationStore'
import { getMtsFreeStockWipByItemCode } from '@/utils/mtsFreeStockWip'
import { workOrderState } from '@/store/workOrderStore'
import { assemblyWorkOrderState } from '@/store/assemblyWorkOrderStore'
import { productionPlanState } from '@/store/productionPlanStore'
import { functionParamState, isShipAttachmentDecidedAtOrder } from '@/store/functionParamStore'
import {
  STOCK_FULFILLMENT_MODE,
  buildLineStockFulfillmentPlan,
} from '@/utils/salesStockFulfillment'
import { salesLineInventoryNeed } from '@/utils/packSpec'
import { formatQtyWithUnit } from '@/utils/numberFormat'

const MTS_WIP_COLUMN_TIP =
  '当前仅展示自由备货相关数量，即计划策略为「按库存MTS」的在途/在制（待下发/执行中）。不含按销售订单排产的在制。'
const STOCK_TAKE_TIP =
  '按「有货现货」预估：审核通过后将从自由备货占用的数量（草稿单为预估，已审核单含已占用）。'
const PLAN_POOL_TIP =
  '按「无货入池」预估：需求扣减本单占用量后的缺口；自制缺口审核后进入销售需求池，由计划合并排产。生效配方在需求池转计划时再选择。'

const numericKeys = new Set(['onHand', 'need', 'availableQty', 'stockTake', 'planPoolQty'])

const props = defineProps({
  order: { type: Object, required: true },
  /** 高亮指定销售明细行 */
  focusLineId: { type: String, default: '' },
})

const columns = [
  { title: '来源', key: 'source', dataIndex: 'source', width: 96 },
  { title: '编码', dataIndex: 'itemCode', width: 110 },
  { title: '名称', dataIndex: 'productName', ellipsis: true, width: 140 },
  { title: '规格', key: 'specModel', dataIndex: 'specModel', ellipsis: true, width: 100 },
  { title: '现存总量', key: 'onHand', dataIndex: 'onHand', width: 110, align: 'right' },
  { title: '需求量', key: 'need', dataIndex: 'need', width: 100, align: 'right' },
  { title: '可用量', key: 'availableQty', dataIndex: 'availableQty', width: 100, align: 'right' },
  { title: '在途/在制', key: 'mtsWip', width: 120, align: 'right' },
  { title: '本单占用量', key: 'stockTake', dataIndex: 'stockTake', width: 120, align: 'right' },
  { title: '计划入池量', key: 'planPoolQty', dataIndex: 'planPoolQty', width: 120, align: 'right' },
  { title: '库存状态', key: 'status', width: 100 },
]

function resolveRowUnit(record) {
  return String(record?.inventoryUnit || record?.unit || '').trim()
}

function resolveProcessStatus(stockTake, planPoolQty, need) {
  const take = Number(stockTake) || 0
  const pool = Number(planPoolQty) || 0
  const req = Number(need) || 0
  if (req <= 0) return '充足'
  if (pool <= 0) return '充足'
  if (take > 0) return '部分入池'
  return '待入池'
}

function statusColor(status) {
  if (status === '待入池' || status === '缺货') return 'error'
  if (status === '部分入池' || status === '部分缺货') return 'warning'
  return 'success'
}

const rows = computed(() => {
  void salesStockAllocationState.allocations
  void workOrderState.orders
  void assemblyWorkOrderState.orders
  void productionPlanState.orders
  const order = props.order

  const salesLines = (order?.lineItems || []).filter((l) => l.productCode)
  // 流程口径固定按「有货现货、无货入池」预估，不沿用离散强制按单等策略
  const planLines = salesLines.map((line) => ({
    ...line,
    stockFulfillmentMode: STOCK_FULFILLMENT_MODE.PREFER_STOCK,
  }))
  const planRows = buildLineStockFulfillmentPlan(planLines, {
    getAllocatedQty: (line) => (order?.id ? getLineAllocatedQty(order.id, line.id) : 0),
  })
  const planById = new Map(planRows.map((r) => [r.lineId, r]))

  const salesRows = salesLines.map((line) => {
    const r = buildLineStockReminder(line, order)
    const plan = planById.get(line.id)
    const stockTake = Number(plan?.stockTake) || 0
    const planPoolQty = Number(plan?.planQty) || 0
    const mtsWip = getMtsFreeStockWipByItemCode(r.itemCode)
    const availableQty = Math.max(0, (Number(r.onHand) || 0) - (Number(r.otherQty) || 0))
    return {
      ...r,
      lineId: line.id,
      source: '销售明细',
      productName: line.productName || '',
      specModel: line.specModel || '',
      unit: line.inventoryUnit || line.unit || '',
      inventoryUnit: line.inventoryUnit || line.unit || '',
      availableQty,
      stockTake,
      planPoolQty,
      status: resolveProcessStatus(stockTake, planPoolQty, r.need),
      mtsWipQty: mtsWip.mtsWipQty,
      mtsWipText: mtsWip.mtsWipText,
      isMts: mtsWip.isMts,
    }
  })

  void functionParamState.params.shipAttachmentDecideStage
  const accessoryRows = isShipAttachmentDecidedAtOrder()
    ? (() => {
        const accLines = (order?.shipAccessories || [])
          .filter((row) => row.materialCode || row.itemCode)
          .map((row) => {
            const code = row.materialCode || row.itemCode
            return {
              id: row.id,
              productCode: code,
              productName: row.materialName || '',
              specModel: row.specModel || '',
              salesQty: Number(row.shipQty ?? row.planQty) || 0,
              stockFulfillmentMode: STOCK_FULFILLMENT_MODE.PREFER_STOCK,
              _raw: row,
            }
          })
        const accPlan = buildLineStockFulfillmentPlan(accLines, {
          getAllocatedQty: () => 0,
        })
        const accPlanById = new Map(accPlan.map((r) => [r.lineId, r]))
        return accLines.map((line) => {
          const row = line._raw
          const code = line.productCode
          const r = buildLineStockReminder(
            {
              id: line.id,
              productCode: code,
              productName: line.productName,
              salesQty: line.salesQty,
            },
            order,
          )
          const plan = accPlanById.get(line.id)
          const stockTake = Number(plan?.stockTake) || 0
          const planPoolQty = Number(plan?.planQty) || 0
          const mtsWip = getMtsFreeStockWipByItemCode(code)
          const need = Number(salesLineInventoryNeed(line)) || Number(r.need) || 0
          return {
            ...r,
            lineId: `acc-${row.id}`,
            source: '随货配件',
            productName: row.materialName || '',
            specModel: row.specModel || '',
            unit: row.unit || row.inventoryUnit || '',
            inventoryUnit: row.inventoryUnit || row.unit || '',
            need,
            availableQty: Math.max(0, (Number(r.onHand) || 0) - (Number(r.otherQty) || 0)),
            stockTake,
            planPoolQty,
            status: resolveProcessStatus(stockTake, planPoolQty, need),
            mtsWipQty: mtsWip.mtsWipQty,
            mtsWipText: mtsWip.mtsWipText,
            isMts: mtsWip.isMts,
          }
        })
      })()
    : []

  return [...salesRows, ...accessoryRows]
})

function rowClassName(record) {
  return props.focusLineId && String(record.lineId) === String(props.focusLineId)
    ? 'stock-remind-row-focus'
    : ''
}
</script>

<style lang="less" scoped>
.stock-remind {
  :deep(.ant-table-body) {
    overflow-y: visible !important;
    max-height: none !important;
  }

  :deep(.stock-remind-row-focus) > td {
    background: #e7f2f0 !important;
  }
}

.muted {
  color: rgba(0, 0, 0, 0.45);
  font-size: 12px;
}

.col-title-with-tip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.col-tip-icon {
  color: rgba(0, 0, 0, 0.45);
  font-size: 12px;
  cursor: help;
}
</style>
