<template>
  <div class="price-change-history">
    <a-table
      size="small"
      bordered
      row-key="id"
      :columns="columns"
      :data-source="records"
      :pagination="false"
      :locale="{ emptyText: '暂无订单变更记录' }"
      :scroll="{ x: 1440 }"
    >
      <template #bodyCell="{ column, record }">
        <template v-if="column.key === 'status'">
          <a-tag :color="outsourcingPriceChangeStatusColor(record.status)">{{
            record.status
          }}</a-tag>
        </template>
        <template v-else-if="column.key === 'supplierChange'">
          {{ formatSupplierChange(record) }}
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
        <template v-else-if="column.key === 'newAmountExTax'">
          {{ formatOutsourcingPriceChangeAbsMoney(record.newAmountExTax) }}
        </template>
        <template v-else-if="column.key === 'newAmountInTax'">
          {{ formatOutsourcingPriceChangeAbsMoney(record.newAmountInTax) }}
        </template>
        <template v-else>
          {{ record[column.dataIndex] || '—' }}
        </template>
      </template>
      <template #expandedRowRender="{ record }">
        <a-table
          size="small"
          bordered
          row-key="ooLineId"
          :columns="lineColumns"
          :data-source="record.lines || []"
          :pagination="false"
          :scroll="{ x: 1560 }"
        >
          <template #bodyCell="{ column, record: line }">
            <template v-if="column.key === 'productName'">
              <span>{{ line.productName || '—' }}</span>
              <a-tag v-if="line.cancelled" color="default" class="cancelled-tag">已取消</a-tag>
            </template>
            <template v-else-if="column.key === 'qtyChange'">
              {{ formatQtyChange(line) }}
            </template>
            <template v-else-if="column.key === 'planEndChange'">
              {{ formatPlanEndChange(line) }}
            </template>
            <template v-else-if="column.key === 'processChange'">
              {{ formatProcessChange(line) }}
            </template>
            <template v-else-if="isLineMoney(column.key)">
              {{ formatOutsourcingPriceChangeAbsMoney(line[column.key]) }}
            </template>
            <template v-else-if="column.key === 'deltaAmountExTax'">
              <span :class="deltaClass(line.deltaAmountExTax)">
                {{ formatOutsourcingPriceChangeMoney(line.deltaAmountExTax) }}
              </span>
            </template>
            <template v-else-if="column.key === 'deltaAmountInTax'">
              <span :class="deltaClass(line.deltaAmountInTax)">
                {{ formatOutsourcingPriceChangeMoney(line.deltaAmountInTax) }}
              </span>
            </template>
            <template v-else>
              {{ line[column.dataIndex] ?? '—' }}
            </template>
          </template>
        </a-table>
      </template>
    </a-table>
  </div>
</template>

<script>
export default { name: 'OutsourcingPriceChangeHistoryPanel' }
</script>

<script setup>
import { computed } from 'vue'
import { formatNumber } from '@/utils/numberFormat'
import {
  listOutsourcingPriceChangesByOrderId,
  outsourcingPriceChangeState,
} from '@/store/outsourcingPriceChangeStore'
import {
  formatOutsourcingPriceChangeAbsMoney,
  formatOutsourcingPriceChangeMoney,
  isOutsourcingPriceChangeSupplierChanged,
  normalizeOutsourcingPriceChangeRecord,
  outsourcingPriceChangeStatusColor,
} from '@/utils/outsourcingPriceChange'

const props = defineProps({
  order: { type: Object, required: true },
})

const records = computed(() => {
  void outsourcingPriceChangeState.orders
  return listOutsourcingPriceChangesByOrderId(props.order?.id).map((row) =>
    normalizeOutsourcingPriceChangeRecord(row),
  )
})

const columns = [
  { title: '变更单号', dataIndex: 'changeNo', width: 160 },
  { title: '状态', key: 'status', width: 88 },
  { title: '供应商', key: 'supplierChange', width: 160, ellipsis: true },
  { title: '原因', dataIndex: 'reasonType', width: 100 },
  { title: '说明', dataIndex: 'reason', ellipsis: true },
  { title: '变更后（不含税）', key: 'newAmountExTax', width: 148, align: 'right' },
  { title: '变更后（含税）', key: 'newAmountInTax', width: 136, align: 'right' },
  { title: '差额（不含税）', key: 'deltaAmountExTax', width: 136, align: 'right' },
  { title: '差额（含税）', key: 'deltaAmountInTax', width: 124, align: 'right' },
  { title: '申请人', dataIndex: 'creator', width: 88 },
  { title: '申请时间', dataIndex: 'createdAt', width: 148 },
  { title: '审核人', dataIndex: 'approver', width: 88 },
  { title: '审核时间', dataIndex: 'approvedAt', width: 148 },
]

const lineMoneyKeys = new Set([
  'oldUnitPriceExTax',
  'oldUnitPriceInTax',
  'newUnitPriceExTax',
  'newUnitPriceInTax',
])

function isLineMoney(key) {
  return lineMoneyKeys.has(key)
}

const lineColumns = [
  { title: '物料名称', key: 'productName', dataIndex: 'productName', width: 160, ellipsis: true },
  { title: '物料编码', dataIndex: 'productCode', width: 116, ellipsis: true },
  { title: '数量', key: 'qtyChange', width: 120 },
  { title: '交期', key: 'planEndChange', width: 180, ellipsis: true },
  { title: '工序', key: 'processChange', width: 160, ellipsis: true },
  { title: '计费方式', dataIndex: 'billingMethod', width: 96 },
  { title: '原单价（不含税）', key: 'oldUnitPriceExTax', width: 118, align: 'right' },
  { title: '新单价（不含税）', key: 'newUnitPriceExTax', width: 118, align: 'right' },
  { title: '原单价（含税）', key: 'oldUnitPriceInTax', width: 108, align: 'right' },
  { title: '新单价（含税）', key: 'newUnitPriceInTax', width: 108, align: 'right' },
  { title: '差额（不含税）', key: 'deltaAmountExTax', width: 112, align: 'right' },
  { title: '差额（含税）', key: 'deltaAmountInTax', width: 104, align: 'right' },
]

/** 头供应商变更摘要 */
function formatSupplierChange(record) {
  if (!isOutsourcingPriceChangeSupplierChanged(record)) {
    return record.oldSupplierName || record.supplierName || '—'
  }
  const from = record.oldSupplierName || record.supplierName || '—'
  const to = record.newSupplierName || record.newSupplierId || '—'
  return `${from} → ${to}`
}

function formatQtyChange(line) {
  if (line.cancelled && !line.oldCancelled) return '取消行'
  const oldQ = formatNumber(line.oldQty)
  const newQ = formatNumber(line.newQty)
  if (oldQ === newQ) return oldQ || '—'
  return `${oldQ} → ${newQ}`
}

function formatPlanEndChange(line) {
  const oldD = line.oldPlanEndDate || '—'
  const newD = line.newPlanEndDate || '—'
  if (oldD === newD) return oldD
  return `${oldD} → ${newD}`
}

function formatProcessChange(line) {
  const oldP = line.oldSourceProcessName || line.oldSourceProcessCode || '—'
  const newP = line.newSourceProcessName || line.newSourceProcessCode || '—'
  if (oldP === newP) return oldP
  return `${oldP} → ${newP}`
}

function deltaClass(val) {
  const n = Number(val) || 0
  if (n > 0) return 'delta-up'
  if (n < 0) return 'delta-down'
  return ''
}
</script>

<style lang="less" scoped>
.price-change-history {
  :deep(.ant-table-thead > tr > th) {
    white-space: nowrap;
  }
}

.delta-up {
  color: #cf1322;
}

.delta-down {
  color: #389e0d;
}

.cancelled-tag {
  margin-left: 6px;
}
</style>
