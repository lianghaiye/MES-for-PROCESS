<template>
  <a-modal
    :open="open"
    title="申请发货"
    width="96%"
    :mask-closable="false"
    destroy-on-close
    class="apply-delivery-modal"
    @cancel="handleCancel"
  >
    <div class="section-block">
      <div class="section-title">发货信息</div>
      <a-divider class="section-divider" />
      <a-form layout="inline" class="horizontal-form">
        <a-row :gutter="[12, 8]" style="width: 100%">
          <a-col :span="8">
            <a-form-item label="发货编码" required>
              <a-input-group compact>
                <a-input
                  v-model:value="form.deliveryCode"
                  size="small"
                  style="width: calc(100% - 80px)"
                />
                <a-button size="small" @click="form.deliveryCode = generateDeliveryCode()">
                  生成编码
                </a-button>
              </a-input-group>
            </a-form-item>
          </a-col>
          <a-col :span="8">
            <a-form-item label="销售单号">
              <a-input :value="form.salesOrderNo" disabled size="small" />
            </a-form-item>
          </a-col>
          <a-col :span="8">
            <a-form-item label="客户名称" required>
              <a-select
                v-model:value="form.customerName"
                size="small"
                placeholder="请选择 客户名称"
                :options="customerOpts"
              />
            </a-form-item>
          </a-col>
          <a-col :span="8">
            <a-form-item label="发货方式" required>
              <a-select
                v-model:value="form.shipmentMethod"
                size="small"
                placeholder="请选择 发货方式"
                :options="shipmentMethodOpts"
              />
            </a-form-item>
          </a-col>
          <a-col :span="8">
            <a-form-item label="物流单号">
              <a-input
                v-model:value="form.logisticsNo"
                size="small"
                placeholder="请输入 物流单号"
              />
            </a-form-item>
          </a-col>
          <a-col :span="8">
            <a-form-item label="客户联系人">
              <a-select
                v-model:value="form.contactPerson"
                allow-clear
                size="small"
                placeholder="请选择 客户联系人"
                :options="contactOpts"
                @change="onContactChange"
              />
            </a-form-item>
          </a-col>
          <a-col :span="8">
            <a-form-item label="客户联系方式">
              <a-input v-model:value="form.contactPhone" size="small" placeholder="请输入" />
            </a-form-item>
          </a-col>
          <a-col :span="8">
            <a-form-item label="交货日期">
              <a-date-picker
                v-model:value="form.deliveryDate"
                size="small"
                style="width: 100%"
                placeholder="请选择 交货日期"
              />
            </a-form-item>
          </a-col>
          <a-col :span="8">
            <a-form-item label="交货地址">
              <a-input
                v-model:value="form.deliveryAddress"
                size="small"
                placeholder="请输入 交货地址"
              />
            </a-form-item>
          </a-col>
          <a-col :span="8">
            <a-form-item label="申请出库">
              <a-switch v-model:checked="form.applyOutbound" size="small" />
            </a-form-item>
          </a-col>
          <a-col :span="8">
            <a-form-item label="出库仓库">
              <a-select
                v-model:value="form.outboundWarehouse"
                allow-clear
                size="small"
                placeholder="请选择 出库仓库"
                :options="warehouseOpts"
              />
            </a-form-item>
          </a-col>
          <a-col :span="8">
            <a-form-item label="司机姓名">
              <a-input v-model:value="form.driverName" size="small" placeholder="请输入 司机姓名" />
            </a-form-item>
          </a-col>
          <a-col :span="8">
            <a-form-item label="司机联系方式">
              <a-input
                v-model:value="form.driverPhone"
                size="small"
                placeholder="请输入 司机联系方式"
              />
            </a-form-item>
          </a-col>
          <a-col :span="8">
            <a-form-item label="车牌号">
              <a-input v-model:value="form.plateNo" size="small" placeholder="请输入 车牌号" />
            </a-form-item>
          </a-col>
          <a-col :span="24">
            <a-form-item label="备注" class="remark-item">
              <a-textarea
                v-model:value="form.remark"
                :rows="2"
                :maxlength="200"
                show-count
                placeholder="请输入 备注"
              />
            </a-form-item>
          </a-col>
        </a-row>
      </a-form>
    </div>

    <div v-if="form.lineItems.length" class="section-block">
      <div class="section-title">发货清单</div>
      <a-divider class="section-divider" />
      <a-table
        :columns="lineColumns"
        :data-source="form.lineItems"
        row-key="id"
        size="small"
        bordered
        :pagination="false"
        :scroll="{ x: 1600 }"
      >
        <template #bodyCell="{ column, record, index }">
          <template v-if="column.key === 'index'">{{ index + 1 }}</template>
          <template v-else-if="column.key === 'lineShipStatus'">
            <a-tag :color="lineShipStatusColor(record.lineShipStatus)">
              {{ record.lineShipStatus }}
            </a-tag>
          </template>
          <template v-else-if="column.key === 'shipProgress'">
            {{
              formatShipProgress(
                record.confirmedOutboundQty ?? record.shippedQty,
                record.appliedShipQty ?? record.shippedQty,
                record.orderQty,
              )
            }}
          </template>
          <template v-else-if="column.key === 'pricingMode'">
            <a-tag :color="isContentPricing(record) ? 'purple' : 'default'">
              {{ pricingModeLabel(record) }}
            </a-tag>
          </template>
          <template v-else-if="column.key === 'priceTier'">
            <span :title="priceTierOrContentText(record) || undefined">{{
              priceTierOrContentText(record) || '—'
            }}</span>
          </template>
          <template v-else-if="column.key === 'packSpec'">
            {{ record.packSpecText || record.packSpecName || '散装' }}
          </template>
          <template v-else-if="column.key === 'orderQty'">
            {{ formatOrderQtyWithUnit(record) }}
          </template>
          <template v-else-if="column.key === 'unitPriceExTax'">
            {{ formatDeliveryPrice(record.unitPriceExTax) }}
          </template>
          <template v-else-if="column.key === 'unitPriceInTax'">
            {{ formatDeliveryPrice(record.unitPriceInTax) }}
          </template>
          <template v-else-if="column.key === 'shipQty'">
            <a-input-number
              v-model:value="record.shipQty"
              size="small"
              :min="0"
              :precision="3"
              style="width: 100%"
              :addon-after="record.unit || undefined"
              @change="onLineCalc(record)"
            />
          </template>
          <template v-else-if="column.key === 'deliveryAmountExTax'">
            {{ formatDeliveryPrice(record.deliveryAmountExTax) }}
          </template>
          <template v-else-if="column.key === 'deliveryAmountInTax'">
            {{ formatDeliveryPrice(record.deliveryAmountInTax) }}
          </template>
          <template v-else-if="column.key === 'lineRemark'">
            <a-input v-model:value="record.lineRemark" size="small" placeholder="请输入" />
          </template>
          <template v-else-if="column.key === 'action'">
            <a-button type="link" size="small" @click="openLineEdit(record)">编辑</a-button>
            <a-button type="link" size="small" danger @click="form.lineItems.splice(index, 1)">
              删除
            </a-button>
          </template>
          <template v-else>{{ displayCell(record, column) }}</template>
        </template>
      </a-table>
    </div>

    <DeliveryLineEditModal
      v-model:open="lineEditOpen"
      :line="lineEditTarget"
      @saved="onLineEditSaved"
    />

    <template #footer>
      <a-button @click="handleCancel">取消</a-button>
      <a-button type="primary" @click="handleConfirm">确定</a-button>
    </template>
  </a-modal>
</template>

<script setup>
import { computed, reactive, ref, watch } from 'vue'
import { message } from 'ant-design-vue'
import {
  customerOptions,
  shipmentMethodOptions,
  outboundWarehouseOptions,
} from '@/mock/salesOrderOptions'
import { generateDeliveryCode } from '@/store/salesOrderStore'
import { getPendingPriceChangeDeliveryBlock } from '@/store/salesPriceChangeStore'
import {
  mapSalesLineToDeliveryLine,
  recalcDeliveryLine,
  formatDeliveryQty,
  formatDeliveryPrice,
  formatShipProgress,
  lineShipStatusColor,
} from '@/utils/deliveryLine'
import {
  formatPriceTierOrContentCell,
  isContentPricing,
  PRICE_TIER_CONTENT_COLUMN_TITLE,
  SALES_PRICING_MODE_OPTIONS,
} from '@/utils/salesContentPricing'
import DeliveryLineEditModal from './DeliveryLineEditModal.vue'
import { isSalesOutboundByOrder } from '@/store/functionParamStore'
import {
  formatAllocationsBarcode,
  preallocateDeliveryBatches,
} from '@/utils/salesOrderDedicatedStock'

const props = defineProps({
  open: { type: Boolean, default: false },
  salesOrder: { type: Object, default: null },
})

const emit = defineEmits(['update:open', 'confirmed'])

const lineEditOpen = ref(false)
const lineEditTarget = ref(null)

const lineColumns = [
  { title: '序号', key: 'index', width: 52, align: 'center', fixed: 'left' },
  { title: '产品名称', dataIndex: 'productName', width: 140, ellipsis: true, fixed: 'left' },
  { title: '发货状态', key: 'lineShipStatus', width: 88, align: 'center' },
  { title: '发货进度', key: 'shipProgress', width: 110, align: 'right' },
  { title: '编码', dataIndex: 'productCode', width: 120, ellipsis: true },
  { title: '规格型号', dataIndex: 'specModel', width: 100, ellipsis: true },
  { title: '变体属性', dataIndex: 'specAttr', width: 88 },
  { title: '计价方式', key: 'pricingMode', width: 110, align: 'center' },
  {
    title: PRICE_TIER_CONTENT_COLUMN_TITLE,
    key: 'priceTier',
    width: 220,
    ellipsis: true,
  },
  { title: '包装规格', key: 'packSpec', dataIndex: 'packSpecText', width: 120, ellipsis: true },
  { title: '订单数量', key: 'orderQty', width: 110, align: 'right' },
  { title: '本次发货数量', key: 'shipQty', width: 140, align: 'right' },
  { title: '本次发货单价（不含税）', key: 'unitPriceExTax', width: 148, align: 'right' },
  { title: '本次发货单价（含税）', key: 'unitPriceInTax', width: 136, align: 'right' },
  { title: '发货总额（不含税）', key: 'deliveryAmountExTax', width: 148, align: 'right' },
  { title: '发货总额（含税）', key: 'deliveryAmountInTax', width: 124, align: 'right' },
  { title: '备注', key: 'lineRemark', width: 120 },
  { title: '操作', key: 'action', width: 140, fixed: 'right' },
]

const form = reactive({
  deliveryCode: '',
  salesOrderNo: '',
  customerName: undefined,
  shipmentMethod: '送货',
  logisticsNo: '',
  contactPerson: undefined,
  contactPhone: '',
  deliveryDate: null,
  deliveryAddress: '',
  applyOutbound: true,
  outboundWarehouse: undefined,
  driverName: '',
  driverPhone: '',
  plateNo: '',
  remark: '',
  lineItems: [],
  scatterShipments: [],
})

const customerOpts = customerOptions.map((c) => ({ label: c.label, value: c.value }))
const shipmentMethodOpts = shipmentMethodOptions.map((v) => ({ label: v, value: v }))
const warehouseOpts = outboundWarehouseOptions.map((v) => ({ label: v, value: v }))

const contactOpts = computed(() => {
  const customer = customerOptions.find((c) => c.value === form.customerName)
  return (customer?.contacts || []).map((c) => ({ label: c.name, value: c.name, phone: c.phone }))
})

watch(
  () => props.open,
  (val) => {
    if (!val || !props.salesOrder) return
    const so = props.salesOrder
    form.deliveryCode = generateDeliveryCode()
    form.salesOrderNo = so.orderNo
    form.customerName = so.customerName
    form.contactPerson = so.contactPerson
    form.contactPhone = so.contactPhone || ''
    form.deliveryAddress = so.deliveryAddress || ''
    form.shipmentMethod = so.deliveryMethod || '送货'
    form.deliveryDate = null
    form.applyOutbound = true
    form.outboundWarehouse = undefined
    form.driverName = ''
    form.driverPhone = ''
    form.plateNo = ''
    form.remark = ''
    form.lineItems = (so.lineItems || [])
      .map((line) => mapSalesLineToDeliveryLine(line, so))
      .filter(Boolean)
    form.scatterShipments = []
  },
)

function formatOrderQtyWithUnit(record) {
  const qty = formatDeliveryQty(record.orderQty)
  if (qty === '-') return qty
  const unit = String(record.unit || '').trim()
  return unit ? `${qty} ${unit}` : qty
}

function pricingModeLabel(record) {
  const mode = record?.pricingMode
  return SALES_PRICING_MODE_OPTIONS.find((o) => o.value === mode)?.label || '按档次一口价'
}

function priceTierOrContentText(record) {
  const text = formatPriceTierOrContentCell(record)
  return text && text !== '—' ? text : ''
}

function onLineCalc(record) {
  recalcDeliveryLine(record)
  refreshLineBatchPreview(record)
}

function openLineEdit(record) {
  lineEditTarget.value = record
  lineEditOpen.value = true
}

function onLineEditSaved(updated) {
  const idx = form.lineItems.findIndex((line) => line.id === updated.id)
  if (idx === -1) return
  Object.assign(form.lineItems[idx], updated)
  recalcDeliveryLine(form.lineItems[idx])
}

/** 申请发货不因缺货拦截；有货时仅软预览批次，真正卡库存在出库确认 */
function refreshLineBatchPreview(line) {
  const so = props.salesOrder
  const shipQty = Number(line.shipQty) || 0
  if (!(shipQty > 0) || !so) {
    line.batchAllocations = []
    line.barcodeBatchNo = ''
    line.manualBatchPick = false
    return { ok: true }
  }
  if (!isSalesOutboundByOrder()) {
    line.batchAllocations = []
    line.barcodeBatchNo = ''
    line.manualBatchPick = false
    return { ok: true }
  }
  const salesLine = (so.lineItems || []).find((l) => l.id === line.salesLineId || l.id === line.id)
  const res = preallocateDeliveryBatches({
    salesOrder: so,
    salesLine,
    itemCode: line.productCode,
    warehouse: form.outboundWarehouse || line.shipWarehouse || undefined,
    shipQty,
    stockFulfillmentMode: salesLine?.stockFulfillmentMode,
  })
  if (!res.ok) {
    line.batchAllocations = []
    line.barcodeBatchNo = ''
    line.manualBatchPick = false
    return { ok: true }
  }
  line.batchAllocations = res.allocations
  line.barcodeBatchNo = formatAllocationsBarcode(res.allocations)
  line.manualBatchPick = true
  return { ok: true }
}

function displayCell(record, column) {
  const val = record[column.dataIndex]
  return val !== undefined && val !== null && val !== '' ? val : '-'
}

function onContactChange(name) {
  const contact = contactOpts.value.find((c) => c.value === name)
  if (contact?.phone) form.contactPhone = contact.phone
}

function handleCancel() {
  emit('update:open', false)
}

function validateDeliveryLines() {
  for (const line of form.lineItems) {
    const shipQty = Number(line.shipQty)
    if (!shipQty && shipQty !== 0) {
      message.warning(`「${line.productName}」请填写本次发货数量`)
      return false
    }
    if (shipQty <= 0) {
      message.warning(`「${line.productName}」本次发货数量须大于 0`)
      return false
    }
    const maxQty = Number(line.orderQty) - Number(line.shippedQty)
    if (shipQty > maxQty + 1e-9) {
      message.warning(
        `「${line.productName}」本次发货数量不能超过可发数量 ${formatDeliveryQty(maxQty)}${
          line.unit ? ` ${line.unit}` : ''
        }`,
      )
      return false
    }
    refreshLineBatchPreview(line)
  }
  return true
}

function handleConfirm() {
  if (!form.deliveryCode?.trim()) {
    message.warning('请生成发货编码')
    return
  }
  const block = getPendingPriceChangeDeliveryBlock(props.salesOrder?.id)
  if (block) {
    message.warning(block)
    return
  }
  if (!form.customerName) {
    message.warning('请选择客户名称')
    return
  }
  if (!form.shipmentMethod) {
    message.warning('请选择发货方式')
    return
  }

  if (!form.lineItems.length) {
    message.warning('本单无可发运明细')
    return
  }

  if (!validateDeliveryLines()) return

  form.lineItems.forEach(recalcDeliveryLine)

  emit('confirmed', {
    ...JSON.parse(JSON.stringify(form)),
    deliveryDate: form.deliveryDate ? form.deliveryDate.format('YYYY-MM-DD') : '',
    salesOrderId: props.salesOrder?.id,
    scatterShipments: [],
  })
  message.success('发货申请已提交')
  emit('update:open', false)
}
</script>

<style lang="less" scoped>
.section-block {
  margin-bottom: 12px;

  &:last-child {
    margin-bottom: 0;
  }
}

.section-title {
  font-weight: 600;
  font-size: 14px;
  color: rgba(0, 0, 0, 0.88);
}

.section-divider {
  margin: 8px 0 12px;
}

:deep(.ant-table-cell) {
  .ant-input-number {
    width: 100%;
  }
}
</style>
