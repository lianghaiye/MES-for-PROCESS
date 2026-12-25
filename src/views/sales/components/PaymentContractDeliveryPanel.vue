<template>
  <div class="order-delivery-panel">
    <div class="order-delivery-head">
      <div class="order-delivery-title">关联发货申请</div>
      <a-button size="small" type="link" @click="pickerOpen = true">添加发货单</a-button>
    </div>
    <div v-if="!rows.length" class="panel-empty">
      暂无发货单，可添加销售订单带出，或点击「添加发货单」
    </div>
    <a-table
      v-else
      size="small"
      bordered
      :pagination="false"
      :columns="columns"
      :data-source="rows"
      :row-key="rowKey"
      :scroll="{ x: 1100 }"
    >
      <template #bodyCell="{ column, record }">
        <template v-if="column.key === 'salesOrderNo'">
          {{ record.salesOrderNo || '—' }}
        </template>
        <template v-else-if="column.key === 'status'">
          <a-tag :color="deliveryStatusColor(record.status)">{{ record.status || '—' }}</a-tag>
        </template>
        <template v-else-if="column.key === 'qty'">
          {{ formatOutboundQtyInt(record.qty) }}
        </template>
        <template v-else-if="column.key === 'amount'">
          ¥ {{ formatMoney(record.amount) }}
        </template>
        <template v-else-if="column.key === 'paidAmount'">
          ¥ {{ formatMoney(record.paidAmount) }}
        </template>
        <template v-else-if="column.key === 'allocAmount'">
          <a-input-number
            v-if="showAlloc"
            :value="record.allocAmount"
            :min="0"
            :precision="2"
            style="width: 100%"
            placeholder="选填"
            @update:value="(v) => onAllocChange(record, v)"
          />
          <span v-else>—</span>
        </template>
        <template v-else-if="column.key === 'deliveryDate'">
          {{ record.deliveryDate || '—' }}
        </template>
        <template v-else-if="column.key === 'deliveryCode'">
          {{ record.deliveryCode || '—' }}
        </template>
        <template v-else-if="column.key === 'action'">
          <a @click="removeRow(record)">移除</a>
        </template>
      </template>
    </a-table>
    <div v-if="rows.length" class="order-delivery-footer">
      <span>发货数量合计：{{ formatOutboundQtyInt(qtyTotal) }}</span>
      <span>发货金额合计：¥ {{ formatMoney(amountTotal) }}</span>
      <span>已回款合计：¥ {{ formatMoney(paidTotal) }}</span>
      <span v-if="showAlloc">本次回款合计：¥ {{ formatMoney(allocTotal) }}</span>
    </div>

    <DeliveryOrderSelectModal
      v-model:open="pickerOpen"
      :preferred-customer-name="customerName"
      :exclude-ids="excludeIds"
      @confirm="onPickDeliveries"
    />
  </div>
</template>

<script setup>
import { computed, ref, watch } from 'vue'
import { message } from 'ant-design-vue'
import { deliveryOrderState } from '@/store/deliveryOrderStore'
import { salesOrderState } from '@/store/salesOrderStore'
import { salesPaymentState } from '@/store/salesPaymentStore'
import { deliveryStatusColor, formatOutboundQtyInt } from '@/utils/deliveryOrder'
import {
  buildDeliveryAllocRowsForSalesOrder,
  normalizePaymentDeliveryRow,
  refreshDeliveryAllocMetrics,
  sumDeliveryAllocAmounts,
} from '@/utils/paymentDeliveryAlloc'
import DeliveryOrderSelectModal from './DeliveryOrderSelectModal.vue'

defineOptions({ name: 'PaymentContractDeliveryPanel' })

const props = defineProps({
  /** 当前关联销售订单 [{ orderNo }] */
  orders: { type: Array, default: () => [] },
  /** [{ id, salesOrderNo, deliveryCode, ..., paidAmount, allocAmount, manual }] */
  modelValue: { type: Array, default: () => [] },
  customerName: { type: String, default: '' },
  showAlloc: { type: Boolean, default: true },
})

const emit = defineEmits(['update:modelValue', 'ensure-orders'])

const pickerOpen = ref(false)
const dismissedKeys = ref(new Set())

const rows = computed(() => (Array.isArray(props.modelValue) ? props.modelValue : []))

const orderNos = computed(() =>
  (props.orders || []).map((row) => String(row?.orderNo || '').trim()).filter(Boolean),
)

const orderNoKey = computed(() => orderNos.value.join('|'))

const columns = computed(() => {
  const cols = [
    { title: '销售订单', key: 'salesOrderNo', width: 150, ellipsis: true },
    { title: '发货单号', key: 'deliveryCode', width: 140, ellipsis: true },
    { title: '状态', key: 'status', width: 88 },
    { title: '发货日期', key: 'deliveryDate', width: 110 },
    { title: '发货数量', key: 'qty', width: 90, align: 'right' },
    { title: '发货金额', key: 'amount', width: 110, align: 'right' },
    { title: '已回款', key: 'paidAmount', width: 110, align: 'right' },
  ]
  if (props.showAlloc) cols.push({ title: '本次回款', key: 'allocAmount', width: 130 })
  cols.push({ title: '操作', key: 'action', width: 72, fixed: 'right' })
  return cols
})

function round2(n) {
  return Math.round((Number(n) || 0) * 100) / 100
}

function formatMoney(val) {
  const n = Number(val)
  if (!Number.isFinite(n)) return '0.00'
  return n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

function rowKey(record) {
  return `${record.salesOrderNo || ''}::${record.id || record.deliveryCode || ''}`
}

function setRows(next) {
  emit('update:modelValue', next)
}

const excludeIds = computed(() => rows.value.map((r) => r.id))

const qtyTotal = computed(() => rows.value.reduce((s, r) => s + (Number(r.qty) || 0), 0))
const amountTotal = computed(() =>
  round2(rows.value.reduce((s, r) => s + (Number(r.amount) || 0), 0)),
)
const paidTotal = computed(() =>
  round2(rows.value.reduce((s, r) => s + (Number(r.paidAmount) || 0), 0)),
)
const allocTotal = computed(() => sumDeliveryAllocAmounts(rows.value))

function syncFromOrders(nos) {
  const keep = new Set(nos)
  dismissedKeys.value = new Set(
    [...dismissedKeys.value].filter((key) => keep.has(String(key).split('::')[0])),
  )
  const prev = rows.value.filter((row) => keep.has(String(row.salesOrderNo || '')))
  const seen = new Set(prev.map((row) => rowKey(row)))
  const next = prev.slice()
  nos.forEach((orderNo) => {
    buildDeliveryAllocRowsForSalesOrder(orderNo).forEach((row) => {
      const tagged = { ...row, salesOrderNo: orderNo, manual: false }
      const key = rowKey(tagged)
      if (seen.has(key) || dismissedKeys.value.has(key)) return
      next.push(tagged)
      seen.add(key)
    })
  })
  if (JSON.stringify(next) === JSON.stringify(rows.value)) return
  setRows(next)
}

watch(
  orderNoKey,
  () => {
    syncFromOrders(orderNos.value)
  },
  { immediate: true },
)

watch(
  () => [salesPaymentState.payments, deliveryOrderState.orders, salesOrderState.orders],
  () => {
    if (!rows.value.length) return
    const prevById = new Map(rows.value.map((row) => [String(row.id), row]))
    setRows(
      refreshDeliveryAllocMetrics(rows.value).map((row) => ({
        ...row,
        salesOrderNo: prevById.get(String(row.id))?.salesOrderNo || '',
      })),
    )
  },
  { deep: true },
)

function onAllocChange(record, value) {
  const key = rowKey(record)
  setRows(
    rows.value.map((row) =>
      rowKey(row) === key
        ? { ...row, allocAmount: value == null || value === '' ? null : Number(value) }
        : row,
    ),
  )
}

function removeRow(record) {
  const key = rowKey(record)
  dismissedKeys.value = new Set([...dismissedKeys.value, key])
  setRows(rows.value.filter((row) => rowKey(row) !== key))
}

function onPickDeliveries(picked) {
  const allowed = new Set(orderNos.value)
  const missingOrders = []
  const existing = new Set(rows.value.map((row) => rowKey(row)))
  const next = rows.value.slice()
  let skipped = 0
  ;(picked || []).forEach((item) => {
    const orderNo = String(item?.salesOrderNo || '').trim()
    if (!orderNo) {
      skipped += 1
      return
    }
    if (!allowed.has(orderNo) && !missingOrders.includes(orderNo)) missingOrders.push(orderNo)
    const row = {
      ...normalizePaymentDeliveryRow(item, null, { manual: true, allocAmount: null }),
      salesOrderNo: orderNo,
    }
    const key = rowKey(row)
    if (existing.has(key)) return
    dismissedKeys.value = new Set([...dismissedKeys.value].filter((item) => item !== key))
    next.push(row)
    existing.add(key)
  })
  if (missingOrders.length) emit('ensure-orders', missingOrders)
  if (skipped) {
    message.warning('所选发货单没有关联销售订单，无法带出')
  }
  setRows(next)
}
</script>

<style lang="less" scoped>
.order-delivery-panel {
  margin-top: 12px;
  margin-bottom: 4px;
}

.order-delivery-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 8px;
}

.order-delivery-title {
  font-size: var(--fs-body, 14px);
  color: rgba(0, 0, 0, 0.88);
}

.panel-empty {
  padding: 8px 0;
  font-size: var(--fs-aux, 12px);
  line-height: var(--lh-aux, 18px);
  color: var(--text-3, rgba(0, 0, 0, 0.45));
}

.order-delivery-footer {
  display: flex;
  flex-wrap: wrap;
  gap: 16px;
  margin-top: 8px;
  font-size: 13px;
  color: rgba(0, 0, 0, 0.65);
}
</style>
