<template>
  <a-modal
    :open="open"
    :title="title"
    :width="720"
    :mask-closable="false"
    destroy-on-close
    :confirm-loading="saving"
    ok-text="保存"
    cancel-text="取消"
    @cancel="emit('update:open', false)"
    @ok="handleOk"
  >
    <div class="modal-basic-card">
      <div class="section-title">基本信息</div>
      <a-form layout="inline" class="horizontal-form" :model="form">
        <a-row :gutter="[12, 8]" style="width: 100%">
          <a-col :span="12">
            <a-form-item label="类型" required>
              <a-select
                v-model:value="form.lightType"
                size="small"
                :disabled="lockedType || isEdit"
                :options="typeOptions"
                @change="onTypeChange"
              />
            </a-form-item>
          </a-col>
          <a-col v-if="form.lightType === 'toll'" :span="12">
            <a-form-item label="销售订单" required>
              <a-select
                v-model:value="form.salesOrderId"
                size="small"
                show-search
                option-filter-prop="label"
                placeholder="请选择"
                :disabled="lockedOrder || isEdit"
                :options="orderOptions"
                @change="onOrderChange"
              />
            </a-form-item>
          </a-col>
          <a-col v-if="form.lightType === 'toll'" :span="12">
            <a-form-item label="订单行" required>
              <a-select
                v-model:value="form.salesOrderLineId"
                size="small"
                placeholder="请选择"
                :disabled="lockedLine || isEdit || !form.salesOrderId"
                :options="lineOptions"
                @change="onLineChange"
              />
            </a-form-item>
          </a-col>
          <a-col v-if="form.lightType === 'toll'" :span="12">
            <a-form-item label="客户">
              <a-input :value="form.customerName || '—'" size="small" disabled />
            </a-form-item>
          </a-col>
          <a-col :span="12">
            <a-form-item label="成品" required>
              <a-select
                v-if="form.lightType === 'self'"
                v-model:value="form.itemId"
                size="small"
                show-search
                option-filter-prop="label"
                placeholder="请选择"
                :disabled="isEdit"
                :options="productOptions"
              />
              <a-input v-else :value="productText" size="small" disabled />
            </a-form-item>
          </a-col>
          <a-col :span="12">
            <a-form-item label="工作中心" required>
              <a-select
                v-model:value="form.workCenterId"
                size="small"
                show-search
                option-filter-prop="label"
                placeholder="请选择"
                :options="centerOptions"
              />
            </a-form-item>
          </a-col>
        </a-row>
        <a-row :gutter="[12, 8]" style="width: 100%">
          <a-col :span="24">
            <a-form-item label="计划数量" required class="plan-qty-item">
              <div class="plan-qty-line">
                <a-radio-group
                  v-model:value="form.planQtyBasis"
                  size="small"
                  button-style="solid"
                  @change="onBasisChange"
                >
                  <a-radio-button
                    v-for="item in planQtyOptions"
                    :key="item.value"
                    :value="item.value"
                  >
                    {{ item.label }}
                  </a-radio-button>
                </a-radio-group>
                <a-input-number
                  v-if="qtyFieldLabel"
                  v-model:value="activeQty"
                  size="small"
                  :min="0"
                  class="plan-qty-input"
                  :placeholder="qtyFieldLabel"
                />
              </div>
            </a-form-item>
          </a-col>
        </a-row>
        <a-row :gutter="[12, 8]" style="width: 100%">
          <a-col :span="24">
            <a-form-item label="备注" class="remark-item">
              <a-textarea
                v-model:value="form.remark"
                :rows="2"
                size="small"
                placeholder="可写纸质工艺卡名称，不参与下发"
              />
            </a-form-item>
          </a-col>
        </a-row>
      </a-form>
      <div v-if="formulaHint" class="form-hint">{{ formulaHint }}</div>
      <div v-if="qtyHint" class="form-hint">{{ qtyHint }}</div>
    </div>
  </a-modal>
</template>

<script setup>
import { computed, reactive, ref, watch } from 'vue'
import { Modal, message } from 'ant-design-vue'
import { salesOrderState } from '@/store/salesOrderStore'
import { productInfoState } from '@/store/productInfoStore'
import { listEnabledWorkCenters } from '@/store/workCenterStore'
import { listProcessItems } from '@/store/materialBatchStore'
import { getBatchOrder } from '@/store/batchInstructionStore'
import {
  createLightOrder,
  createTollOrderFromSalesLine,
  plannedQtyOfSalesLine,
  updateLightOrder,
} from '@/store/lightInstructionStore'
import { SALES_ORDER_STATUS, normalizeSalesOrderProgressStatus } from '@/utils/salesOrderStatus'
import {
  LIGHT_TYPE,
  PLAN_QTY_BASIS,
  PLAN_QTY_BASIS_OPTIONS,
  catalogItemLabel,
  productHasActiveFormula,
  resolveSalesLineProductId,
  salesLineQty,
} from '@/utils/lightInstruction'

const props = defineProps({
  open: { type: Boolean, default: false },
  orderId: { type: String, default: '' },
  presetType: { type: String, default: '' },
  presetSalesOrderId: { type: String, default: '' },
  presetLineId: { type: String, default: '' },
})
const emit = defineEmits(['update:open', 'saved'])

const typeOptions = [
  { value: LIGHT_TYPE.SELF, label: '自制' },
  { value: LIGHT_TYPE.TOLL, label: '代工' },
]
const planQtyOptions = PLAN_QTY_BASIS_OPTIONS
const saving = ref(false)
const form = reactive({
  lightType: LIGHT_TYPE.SELF,
  salesOrderId: undefined,
  salesOrderLineId: undefined,
  customerName: '',
  customerId: '',
  salesOrderNo: '',
  itemId: undefined,
  planQtyBasis: undefined,
  plannedFeedQty: null,
  plannedOutputQty: null,
  batchQty: null,
  workCenterId: undefined,
  remark: '',
  batchNo: '',
})

const isEdit = computed(() => Boolean(props.orderId))
const lockedType = computed(() => Boolean(props.presetType))
const lockedOrder = computed(() => Boolean(props.presetSalesOrderId))
const lockedLine = computed(() => Boolean(props.presetLineId))
const title = computed(() => (isEdit.value ? '编辑轻量指令' : '新增轻量指令'))

const approvedOrders = computed(() =>
  (salesOrderState.orders || []).filter(
    (row) =>
      normalizeSalesOrderProgressStatus(row.progressStatus) === SALES_ORDER_STATUS.IN_PROGRESS,
  ),
)
const orderOptions = computed(() =>
  approvedOrders.value.map((row) => ({
    value: row.id,
    label: `${row.orderNo || row.id} ${row.customerName || ''}`.trim(),
  })),
)
const selectedOrder = computed(
  () => approvedOrders.value.find((row) => row.id === form.salesOrderId) || null,
)
const lineOptions = computed(() =>
  (selectedOrder.value?.lineItems || [])
    .filter((line) => !line.cancelled)
    .map((line) => ({
      value: line.id,
      label: `${line.productName || line.productCode || line.id} ${salesLineQty(line)}${line.unit || ''}`,
    })),
)
const selectedLine = computed(
  () =>
    (selectedOrder.value?.lineItems || []).find((line) => line.id === form.salesOrderLineId) ||
    null,
)
const productOptions = computed(() => {
  const map = new Map()
  ;(productInfoState.products || []).forEach((row) => {
    if (!row?.id) return
    map.set(row.id, { value: row.id, label: `${row.code || ''} ${row.name || ''}`.trim() })
  })
  listProcessItems()
    .filter((row) => row.kind === 'fg')
    .forEach((row) => {
      if (!map.has(row.id)) {
        map.set(row.id, { value: row.id, label: `${row.code || ''} ${row.name || ''}`.trim() })
      }
    })
  return [...map.values()]
})
const centerOptions = computed(() =>
  listEnabledWorkCenters().map((row) => ({
    value: row.id,
    label: row.name || row.code || row.id,
  })),
)
const productText = computed(() => (form.itemId ? catalogItemLabel(form.itemId) : '—'))
const formulaHint = computed(() =>
  form.lightType === LIGHT_TYPE.SELF && form.itemId && productHasActiveFormula(form.itemId)
    ? '该产品已有配方，仍按轻量指令生产。'
    : '',
)
const qtyFieldLabel = computed(
  () => planQtyOptions.find((item) => item.value === form.planQtyBasis)?.field || '',
)
const activeQty = computed({
  get() {
    if (form.planQtyBasis === PLAN_QTY_BASIS.FEED) return form.plannedFeedQty
    if (form.planQtyBasis === PLAN_QTY_BASIS.OUTPUT) return form.plannedOutputQty
    if (form.planQtyBasis === PLAN_QTY_BASIS.BATCH) return form.batchQty
    return null
  },
  set(value) {
    form.plannedFeedQty = form.planQtyBasis === PLAN_QTY_BASIS.FEED ? value : null
    form.plannedOutputQty = form.planQtyBasis === PLAN_QTY_BASIS.OUTPUT ? value : null
    form.batchQty = form.planQtyBasis === PLAN_QTY_BASIS.BATCH ? value : null
  },
})
const qtyHint = computed(() => {
  if (form.lightType !== LIGHT_TYPE.TOLL || form.planQtyBasis !== PLAN_QTY_BASIS.OUTPUT) return ''
  if (!selectedLine.value) return ''
  const lineQty = salesLineQty(selectedLine.value)
  const used = plannedQtyOfSalesLine(selectedLine.value.id, props.orderId)
  const next = Number(form.plannedOutputQty) || 0
  if (used + next > lineQty + 1e-9) {
    return `本行计划产出合计 ${used + next}，超过订单数量 ${lineQty}。可以保存。`
  }
  return ''
})

function resetFromPreset() {
  form.lightType = props.presetType || LIGHT_TYPE.SELF
  form.salesOrderId = props.presetSalesOrderId || undefined
  form.salesOrderLineId = props.presetLineId || undefined
  form.customerName = ''
  form.customerId = ''
  form.salesOrderNo = ''
  form.itemId = undefined
  form.planQtyBasis = undefined
  form.plannedFeedQty = null
  form.plannedOutputQty = null
  form.batchQty = null
  form.workCenterId = undefined
  form.remark = ''
  form.batchNo = ''
  if (form.salesOrderId) onOrderChange()
  if (form.salesOrderLineId) onLineChange()
}

function fillEdit() {
  const order = getBatchOrder(props.orderId)
  if (!order) return
  form.lightType = order.lightType
  form.salesOrderId = order.salesOrderId || undefined
  form.salesOrderLineId = order.salesOrderLineId || undefined
  form.customerName = order.customerName || ''
  form.customerId = order.customerId || ''
  form.salesOrderNo = order.salesOrderNo || ''
  form.itemId = order.itemId
  form.planQtyBasis = order.planQtyBasis || undefined
  form.plannedFeedQty =
    order.planQtyBasis === PLAN_QTY_BASIS.FEED ? (order.plannedFeedQty ?? null) : null
  form.plannedOutputQty =
    order.planQtyBasis === PLAN_QTY_BASIS.OUTPUT ? (order.plannedOutputQty ?? null) : null
  form.batchQty =
    order.planQtyBasis === PLAN_QTY_BASIS.BATCH ? (order.batchQty ?? order.qty ?? null) : null
  form.workCenterId = order.workCenterId
  form.remark = order.remark || ''
  form.batchNo = order.batchNo
}

watch(
  () => props.open,
  (open) => {
    if (!open) return
    if (props.orderId) fillEdit()
    else resetFromPreset()
  },
)

function onTypeChange() {
  if (form.lightType !== LIGHT_TYPE.TOLL) {
    form.salesOrderId = undefined
    form.salesOrderLineId = undefined
    form.customerName = ''
    form.itemId = undefined
  }
}

function onOrderChange() {
  const order = selectedOrder.value
  form.customerName = order?.customerName || ''
  form.customerId = order?.customerId || ''
  form.salesOrderNo = order?.orderNo || ''
  if (!props.presetLineId) {
    form.salesOrderLineId = undefined
    form.itemId = undefined
  }
}

function onBasisChange() {
  const kept =
    [form.plannedFeedQty, form.plannedOutputQty, form.batchQty].find(
      (value) => Number(value) > 0,
    ) ?? null
  form.plannedFeedQty = form.planQtyBasis === PLAN_QTY_BASIS.FEED ? kept : null
  form.plannedOutputQty = form.planQtyBasis === PLAN_QTY_BASIS.OUTPUT ? kept : null
  form.batchQty = form.planQtyBasis === PLAN_QTY_BASIS.BATCH ? kept : null
  if (form.planQtyBasis === PLAN_QTY_BASIS.OUTPUT && !form.plannedOutputQty && selectedLine.value) {
    form.plannedOutputQty = salesLineQty(selectedLine.value) || null
  }
}

function onLineChange() {
  const itemId = resolveSalesLineProductId(selectedLine.value)
  form.itemId = itemId || undefined
  if (form.planQtyBasis === PLAN_QTY_BASIS.OUTPUT && !form.plannedOutputQty && selectedLine.value) {
    form.plannedOutputQty = salesLineQty(selectedLine.value) || null
  }
}

function handleOk() {
  const run = () => {
    saving.value = true
    try {
      const saved = isEdit.value
        ? updateLightOrder(props.orderId, {
            batchNo: form.batchNo,
            planQtyBasis: form.planQtyBasis,
            plannedFeedQty: form.plannedFeedQty,
            plannedOutputQty: form.plannedOutputQty,
            batchQty: form.batchQty,
            workCenterId: form.workCenterId,
            remark: form.remark,
          })
        : form.lightType === LIGHT_TYPE.TOLL
          ? createTollOrderFromSalesLine(selectedOrder.value, selectedLine.value, {
              planQtyBasis: form.planQtyBasis,
              plannedFeedQty: form.plannedFeedQty,
              plannedOutputQty: form.plannedOutputQty,
              batchQty: form.batchQty,
              workCenterId: form.workCenterId,
              remark: form.remark,
            })
          : createLightOrder({
              lightType: LIGHT_TYPE.SELF,
              itemId: form.itemId,
              planQtyBasis: form.planQtyBasis,
              plannedFeedQty: form.plannedFeedQty,
              plannedOutputQty: form.plannedOutputQty,
              batchQty: form.batchQty,
              workCenterId: form.workCenterId,
              remark: form.remark,
            })
      if (qtyHint.value) message.warning(qtyHint.value)
      message.success('保存成功')
      emit('saved', saved)
      emit('update:open', false)
    } catch (error) {
      message.error(error?.message || '保存失败')
    } finally {
      saving.value = false
    }
  }
  if (!isEdit.value && formulaHint.value) {
    Modal.confirm({
      title: formulaHint.value,
      okText: '继续保存',
      cancelText: '取消',
      onOk: run,
    })
    return
  }
  run()
}
</script>

<style scoped>
.section-title {
  margin-bottom: 8px;
  font-size: var(--fs-section, 14px);
  font-weight: 600;
  line-height: var(--lh-section, 22px);
}
.form-hint {
  margin-top: 8px;
  color: var(--text-2, #4e5969);
  font-size: var(--fs-aux, 12px);
  line-height: var(--lh-aux, 18px);
}
.plan-qty-line {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  min-height: 32px;
}
.plan-qty-item :deep(.ant-radio-group) {
  display: inline-flex;
  width: auto;
}
.plan-qty-line :deep(.ant-input-number) {
  width: 160px;
}
</style>
