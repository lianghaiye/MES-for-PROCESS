<template>
  <a-modal
    v-model:open="visible"
    title="编辑发货明细"
    width="960px"
    :mask-closable="false"
    destroy-on-close
    class="inventory-line-edit-modal"
    @cancel="handleCancel"
  >
    <a-form layout="vertical" class="edit-form">
      <a-form-item>
        <template #label>
          <span class="field-label">
            <FileTextOutlined />
            产品信息
          </span>
        </template>
        <a-input :value="lockedProductLabel" disabled />
        <div class="item-preview">
          <div class="preview-grid">
            <div class="preview-row">
              <span class="preview-label">产品编号</span>
              <span>{{ draft.productCode || '—' }}</span>
            </div>
            <div class="preview-row">
              <span class="preview-label">产品名称</span>
              <span>{{ draft.productName || '—' }}</span>
            </div>
            <div class="preview-row">
              <span class="preview-label">规格型号</span>
              <span>{{ draft.specModel || '—' }}</span>
            </div>
            <div class="preview-row">
              <span class="preview-label">价档/含量</span>
              <span>{{ priceTierOrContentText || '—' }}</span>
            </div>
            <div class="preview-row">
              <span class="preview-label">包装规格</span>
              <span>{{ draft.packSpecText || draft.packSpecName || '散装' }}</span>
            </div>
            <div class="preview-row">
              <span class="preview-label">变体属性</span>
              <span>{{ draft.variantAttr || '—' }}</span>
            </div>
          </div>
          <div class="preview-bottom">
            <div class="preview-rest">
              <div class="preview-row">
                <span class="preview-label">订单数量</span>
                <span>{{ formatDeliveryQty(draft.orderQty) }} {{ draft.unit || '件' }}</span>
              </div>
              <div class="preview-row">
                <span class="preview-label">库存数</span>
                <span>{{ formatDeliveryQty(draft.stockQty) }} {{ draft.unit || '件' }}</span>
              </div>
              <div class="preview-row">
                <span class="preview-label">发货进度</span>
                <span>{{ progressDisplay }}</span>
              </div>
              <div class="preview-row">
                <span class="preview-label">发货总额（不含税）</span>
                <span>{{ formatDeliveryPrice(draft.deliveryAmountExTax) }}</span>
              </div>
              <div class="preview-row">
                <span class="preview-label">发货总额（含税）</span>
                <span>{{ formatDeliveryPrice(draft.deliveryAmountInTax) }}</span>
              </div>
            </div>
            <div class="preview-stock-box">
              <div class="stock-value">{{ formatDeliveryQty(draft.warehouseStockQty) }}</div>
              <div class="stock-label">当前仓库数量({{ draft.unit || '件' }})</div>
            </div>
          </div>
        </div>
      </a-form-item>

      <div class="field-hint settle-flat">
        <template v-if="contentPricing">
          {{
            pricingRuleText
          }}。选批、实测含量与过磅请在销售出库单填写；出库确认后返写本单，并可带出建议结算价（已手改单价不被覆盖）。
        </template>
        <template v-else-if="draft.pricingMode === 'manual'">
          手工定价：发货单价可改；订单可选含量不参与计价，出库不因含量返写价格。
        </template>
        <template v-else>
          按档次一口价：选批与过磅在出库单完成并返写数量；单价沿用订单价档，也可在此手改。
        </template>
        <span v-if="settlementLotsHint" class="settle-synced">{{ settlementLotsHint }}</span>
      </div>

      <a-row :gutter="12">
        <a-col :span="8">
          <a-form-item>
            <template #label>
              <span class="field-label">
                <HomeOutlined />
                出库位置
              </span>
            </template>
            <a-select
              v-model:value="draft.shipLocationType"
              placeholder="请选择出库位置"
              :options="inboundLocationTypeOptions"
              @change="onLocationTypeChange"
            />
          </a-form-item>
        </a-col>
        <a-col :span="8">
          <a-form-item>
            <template #label>
              <span class="field-label">
                <HomeOutlined />
                出库仓库
              </span>
            </template>
            <a-select
              v-model:value="draft.shipWarehouse"
              allow-clear
              show-search
              :placeholder="
                draft.shipLocationType === INBOUND_LOCATION_TYPE.TANK
                  ? '请选择出库储罐'
                  : '请选择出库仓库'
              "
              :options="warehouseOpts"
              @change="onWarehouseChange"
            />
          </a-form-item>
        </a-col>
        <a-col v-if="showShipQty" :span="8">
          <a-form-item required>
            <template #label>
              <span class="field-label">
                <UnorderedListOutlined />
                本次发货数量
              </span>
            </template>
            <a-input-number
              v-model:value="draft.shipQty"
              :min="0"
              :precision="4"
              :formatter="deliveryDecimalFormatter"
              :parser="deliveryDecimalParser"
              style="width: 100%"
              :addon-after="draft.unit || undefined"
              placeholder="请输入"
              @change="recalcPreview"
            />
          </a-form-item>
        </a-col>
        <a-col :span="8">
          <a-form-item label="本次发货单价（不含税）">
            <span>{{ formatDeliveryPrice(draft.unitPriceExTax) }}</span>
          </a-form-item>
        </a-col>
        <a-col :span="8">
          <a-form-item label="本次发货单价（含税）">
            <span>{{ formatDeliveryPrice(draft.unitPriceInTax) }}</span>
          </a-form-item>
        </a-col>
        <a-col :span="24">
          <a-form-item>
            <template #label>
              <span class="field-label">
                <FileTextOutlined />
                备注
              </span>
            </template>
            <a-textarea v-model:value="draft.lineRemark" :rows="2" placeholder="请输入备注" />
          </a-form-item>
        </a-col>
      </a-row>
    </a-form>

    <template #footer>
      <a-button @click="handleCancel">取消</a-button>
      <a-button type="primary" @click="handleSave">确定</a-button>
    </template>
  </a-modal>
</template>

<script setup>
import { computed, reactive, watch } from 'vue'
import { message } from 'ant-design-vue'
import { FileTextOutlined, HomeOutlined, UnorderedListOutlined } from '@ant-design/icons-vue'
import {
  formatDeliveryQty,
  formatDeliveryPrice,
  formatShipProgress,
  recalcDeliveryLine,
  deliveryDecimalFormatter,
  deliveryDecimalParser,
  roundDeliveryDecimal,
  refreshDeliveryLineStock,
  resolveDeliveryVariantAttr,
} from '@/utils/deliveryLine'
import { warehouseState } from '@/store/warehouseStore'
import { materialBatchState } from '@/store/materialBatchStore'
import {
  getInboundLocationSelectOptions,
  inboundLocationTypeOptions,
  INBOUND_LOCATION_TYPE,
  resolveInboundLocationType,
} from '@/utils/inboundBatchDisplay'
import {
  formatPriceTierOrContentCell,
  formatPricingRule,
  isContentPricing,
} from '@/utils/salesContentPricing'

const props = defineProps({
  open: { type: Boolean, default: false },
  line: { type: Object, default: null },
  showShipQty: { type: Boolean, default: true },
})

const emit = defineEmits(['update:open', 'saved'])

const visible = computed({
  get: () => props.open,
  set: (val) => emit('update:open', val),
})

const draft = reactive(createDraft())

const warehouseOpts = computed(() => {
  void warehouseState.warehouses
  void materialBatchState.tanks
  return getInboundLocationSelectOptions(draft.shipLocationType || INBOUND_LOCATION_TYPE.WAREHOUSE)
})

function onLocationTypeChange() {
  const allowed = new Set(warehouseOpts.value.map((o) => o.value))
  if (draft.shipWarehouse && !allowed.has(draft.shipWarehouse)) {
    draft.shipWarehouse = undefined
  }
  refreshPreviewStock()
}

function onWarehouseChange() {
  if (draft.shipWarehouse) {
    draft.shipLocationType = resolveInboundLocationType(draft.shipWarehouse)
  }
  refreshPreviewStock()
}

const lockedProductLabel = computed(() => {
  if (draft.productCode && draft.productName) return `[${draft.productCode}] ${draft.productName}`
  return draft.productName || draft.productCode || ''
})

const progressDisplay = computed(() =>
  formatShipProgress(
    draft.confirmedOutboundQty ?? draft.shippedQty,
    draft.appliedShipQty ?? draft.shippedQty,
    draft.orderQty,
  ),
)

const maxShipQty = computed(() => {
  const orderQty = Number(draft.orderQty) || 0
  const applied = Number(draft.appliedShipQty ?? draft.shippedQty ?? 0)
  return Math.max(0, orderQty - applied)
})

const contentPricing = computed(() => isContentPricing(draft))
const pricingRuleText = computed(() => formatPricingRule(draft))
const priceTierOrContentText = computed(() => {
  const text = formatPriceTierOrContentCell(draft)
  return text && text !== '—' ? text : ''
})
const settlementLotsHint = computed(() => {
  const text = String(draft.settlementText || '').trim()
  return text ? `已出库返写：${text}` : ''
})

watch(
  () => props.open,
  (open) => {
    if (!open || !props.line) return
    Object.assign(draft, createDraft(props.line))
  },
)

function createDraft(line = {}) {
  const draftLine = {
    productName: line.productName || '',
    productCode: line.productCode || '',
    productId: line.productId || '',
    spuId: line.spuId || '',
    variantValues: line.variantValues || {},
    variantSummary: line.variantSummary || '',
    specAttr: line.specAttr || '',
    specModel: line.specModel || '',
    material: line.material || '',
    drawingNo: line.drawingNo || '',
    orderQty: roundDeliveryDecimal(line.orderQty ?? 0, 4),
    unitPriceExTax: roundDeliveryDecimal(line.unitPriceExTax ?? 0, 4),
    unitPriceInTax: roundDeliveryDecimal(line.unitPriceInTax ?? 0, 4),
    unit: line.unit || '',
    inventoryUnit: line.inventoryUnit || line.unit || '',
    shippedQty: roundDeliveryDecimal(line.shippedQty ?? 0, 4),
    confirmedOutboundQty: roundDeliveryDecimal(
      line.confirmedOutboundQty ?? line.shippedQty ?? 0,
      4,
    ),
    appliedShipQty: roundDeliveryDecimal(line.appliedShipQty ?? line.shippedQty ?? 0, 4),
    shipQty: roundDeliveryDecimal(line.shipQty ?? 0, 4),
    shipWeight: roundDeliveryDecimal(line.shipWeight ?? 0, 4),
    pricingMode: line.pricingMode || 'flat',
    priceTierId: line.priceTierId || '',
    priceTierName: line.priceTierName || '',
    baseContent: line.baseContent ?? null,
    contentStep: line.contentStep ?? null,
    priceStepUp: line.priceStepUp ?? null,
    priceStepDown: line.priceStepDown ?? null,
    declaredContent: line.declaredContent ?? null,
    taxRate: line.taxRate ?? 0,
    baseUnitPriceExTax: roundDeliveryDecimal(
      line.baseUnitPriceExTax ?? line.unitPriceExTax ?? 0,
      4,
    ),
    baseUnitPriceInTax: roundDeliveryDecimal(
      line.baseUnitPriceInTax ?? line.unitPriceInTax ?? 0,
      4,
    ),
    settlementLots: Array.isArray(line.settlementLots)
      ? line.settlementLots.map((lot) => ({ ...lot }))
      : [],
    settlementText: line.settlementText || '',
    priceManuallyEdited: Boolean(line.priceManuallyEdited),
    deliveryUnitPriceExTax: roundDeliveryDecimal(line.deliveryUnitPriceExTax ?? 0, 4),
    deliveryAmountExTax: roundDeliveryDecimal(line.deliveryAmountExTax ?? 0, 4),
    deliveryUnitPriceInTax: roundDeliveryDecimal(
      line.deliveryUnitPriceInTax ?? line.unitPriceInTax ?? 0,
      4,
    ),
    deliveryAmountInTax: roundDeliveryDecimal(line.deliveryAmountInTax ?? 0, 4),
    packagingForm: line.packagingForm || '',
    packSpecId: line.packSpecId || '',
    packSpecName: line.packSpecName || '',
    packSpecText: line.packSpecText || line.packSpecName || '散装',
    lineRemark: line.lineRemark || '',
    shipLocationType:
      line.shipLocationType ||
      resolveInboundLocationType(line.shipWarehouse) ||
      INBOUND_LOCATION_TYPE.WAREHOUSE,
    shipWarehouse: line.shipWarehouse || '',
    stockQty: line.stockQty ?? null,
    warehouseStockQty: line.warehouseStockQty ?? null,
    variantAttr: '',
  }
  draftLine.variantAttr = resolveDeliveryVariantAttr(draftLine)
  refreshDeliveryLineStock(draftLine)
  return draftLine
}

function refreshPreviewStock() {
  refreshDeliveryLineStock(draft)
}

function recalcPreview() {
  recalcDeliveryLine(draft)
}

function handleCancel() {
  visible.value = false
}

function handleSave() {
  if (props.showShipQty) {
    const shipQty = Number(draft.shipQty)
    if (!shipQty && shipQty !== 0) {
      message.warning('请填写本次发货数量')
      return
    }
    if (shipQty <= 0) {
      message.warning('本次发货数量须大于 0')
      return
    }
    if (shipQty > maxShipQty.value + 1e-9) {
      message.warning(`本次发货数量不能超过可发数量 ${formatDeliveryQty(maxShipQty.value)}`)
      return
    }
  }

  recalcDeliveryLine(draft)
  refreshDeliveryLineStock(draft)
  emit('saved', {
    ...props.line,
    shipQty: roundDeliveryDecimal(draft.shipQty, 4),
    shipWeight: roundDeliveryDecimal(draft.shipWeight, 4),
    pricingMode: draft.pricingMode,
    priceTierId: draft.priceTierId || '',
    priceTierName: draft.priceTierName || '',
    baseContent: draft.baseContent,
    contentStep: draft.contentStep,
    priceStepUp: draft.priceStepUp,
    priceStepDown: draft.priceStepDown,
    declaredContent: draft.declaredContent,
    taxRate: draft.taxRate,
    baseUnitPriceExTax: roundDeliveryDecimal(draft.baseUnitPriceExTax, 4),
    baseUnitPriceInTax: roundDeliveryDecimal(draft.baseUnitPriceInTax, 4),
    settlementLots: (draft.settlementLots || []).map((lot) => ({ ...lot })),
    settlementText: draft.settlementText || '',
    priceManuallyEdited: Boolean(draft.priceManuallyEdited),
    unitPriceExTax: roundDeliveryDecimal(draft.unitPriceExTax, 4),
    unitPriceInTax: roundDeliveryDecimal(draft.unitPriceInTax, 4),
    deliveryUnitPriceExTax: roundDeliveryDecimal(draft.deliveryUnitPriceExTax, 4),
    deliveryAmountExTax: roundDeliveryDecimal(draft.deliveryAmountExTax, 4),
    deliveryUnitPriceInTax: roundDeliveryDecimal(draft.deliveryUnitPriceInTax, 4),
    deliveryAmountInTax: roundDeliveryDecimal(draft.deliveryAmountInTax, 4),
    packagingForm: draft.packagingForm || '',
    packSpecId: draft.packSpecId || '',
    packSpecName: draft.packSpecName || '',
    packSpecText: draft.packSpecText || draft.packSpecName || '散装',
    lineRemark: draft.lineRemark || '',
    shipLocationType:
      draft.shipLocationType ||
      resolveInboundLocationType(draft.shipWarehouse) ||
      INBOUND_LOCATION_TYPE.WAREHOUSE,
    shipWarehouse: draft.shipWarehouse || '',
    stockQty: draft.stockQty,
    warehouseStockQty: draft.warehouseStockQty,
    variantAttr: draft.variantAttr || '',
  })
  visible.value = false
}
</script>

<style lang="less" scoped>
@import '../../inventory/components/inventoryLineEditModal.less';

.settle-flat {
  margin: 0 0 12px;
  color: #4e5969;
  font-size: 13px;
  line-height: 1.5;
}

.settle-synced {
  display: block;
  margin-top: 4px;
  color: #1f2329;
}
</style>
