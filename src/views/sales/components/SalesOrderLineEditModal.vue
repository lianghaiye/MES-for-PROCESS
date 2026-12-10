<template>
  <a-modal
    v-model:open="visible"
    title="编辑销售明细"
    width="90vw"
    :mask-closable="false"
    destroy-on-close
    class="inventory-line-edit-modal sales-order-line-edit-modal"
    wrap-class-name="sales-order-line-edit-modal-wrap"
    @cancel="handleCancel"
  >
    <a-form
      layout="horizontal"
      class="edit-form line-edit-form"
      :label-col="{ flex: '0 0 118px' }"
      :wrapper-col="{ flex: '1 1 0' }"
    >
      <div class="preview-block">
        <div class="preview-block-title">产品信息</div>
        <div class="item-preview">
          <div class="preview-grid">
            <div class="preview-row">
              <span class="preview-label">产品编码</span>
              <span>{{ draft.productCode || '—' }}</span>
            </div>
            <div class="preview-row">
              <span class="preview-label">产品名称</span>
              <span>{{ draft.productName || '—' }}</span>
            </div>
            <div class="preview-row">
              <span class="preview-label">规格</span>
              <span>{{ draft.specModel || '—' }}</span>
            </div>
            <div class="preview-row">
              <span class="preview-label">变体属性</span>
              <span>{{ draft.variantSummary || '—' }}</span>
            </div>
          </div>
        </div>
      </div>

      <a-row :gutter="[16, 8]">
        <a-col :span="8">
          <a-form-item label="业务类型" required>
            <a-select
              v-model:value="draft.businessType"
              size="small"
              :options="businessTypeOpts"
              placeholder="请选择业务类型"
              @change="onBusinessTypeChange"
            />
          </a-form-item>
        </a-col>

        <template v-if="draft.isManualLine">
          <a-col :span="8">
            <a-form-item label="产品名称" required>
              <a-input
                v-model:value="draft.productName"
                size="small"
                placeholder="请输入产品名称"
              />
            </a-form-item>
          </a-col>
          <a-col :span="8">
            <a-form-item label="产品编码" required>
              <a-input
                v-model:value="draft.productCode"
                size="small"
                placeholder="请输入产品编码"
              />
            </a-form-item>
          </a-col>
          <a-col :span="8">
            <a-form-item label="规格">
              <a-input v-model:value="draft.specModel" size="small" placeholder="请输入规格" />
            </a-form-item>
          </a-col>
        </template>

        <a-col :span="8">
          <a-form-item label="销售数量" required>
            <a-input-number
              v-model:value="draft.salesQty"
              size="small"
              :min="0"
              :precision="4"
              :formatter="inputNumberFormatter"
              :parser="inputNumberParser"
              style="width: 100%"
              @change="onSalesQtyChange"
            />
          </a-form-item>
        </a-col>
        <a-col :span="8">
          <a-form-item label="单位" required>
            <a-input :value="draft.unit" size="small" disabled />
          </a-form-item>
        </a-col>
        <a-col :span="8">
          <a-form-item label="包装规格">
            <a-select
              :value="packSpecSelectValue"
              size="small"
              placeholder="散装"
              :options="packSpecOptions"
              @change="onPackSpecChange"
            />
          </a-form-item>
        </a-col>
        <a-col :span="8">
          <a-form-item label="折合库存数量">
            <span class="readonly-text">{{ inventoryQtyText }}</span>
          </a-form-item>
        </a-col>
        <a-col :span="8">
          <a-form-item label="交货日期" required>
            <a-date-picker
              :value="deliveryDateValue"
              size="small"
              style="width: 100%"
              @change="onDeliveryDateChange"
            />
          </a-form-item>
        </a-col>
        <a-col v-if="showFulfillmentPath" :span="8">
          <a-form-item :label="BOM_FULFILLMENT_FIELD_LABEL" required>
            <a-select
              v-model:value="draft.bomFulfillmentPath"
              size="small"
              :options="fulfillmentPathOpts"
              :placeholder="`请选择${BOM_FULFILLMENT_FIELD_LABEL}`"
              @change="onFulfillmentPathChange"
            />
          </a-form-item>
        </a-col>
        <a-col :span="8">
          <a-form-item label="计价方式" required>
            <a-select
              v-model:value="draft.pricingMode"
              size="small"
              :options="pricingModeOptions"
              @change="onPricingModeChange"
            />
          </a-form-item>
        </a-col>
        <a-col v-if="showFlatPriceTierSelect" :span="8">
          <a-form-item label="价档/含量" required>
            <a-select
              v-model:value="draft.priceTierId"
              size="small"
              :options="flatPriceTierOptions"
              placeholder="请选择价档"
              :disabled="contractPriceLocked"
              @change="onPriceTierChange"
            />
          </a-form-item>
        </a-col>
        <a-col v-if="manualPricing" :span="8">
          <a-form-item label="价档/含量">
            <a-input-number
              v-model:value="draft.declaredContent"
              size="small"
              :min="0"
              :max="100"
              :precision="4"
              placeholder="可选含量%，不参与计价"
              style="width: 100%"
            />
          </a-form-item>
        </a-col>
        <a-col v-if="contentPricing" :span="8">
          <a-form-item label="基准含量(%)" required>
            <a-input-number
              v-model:value="draft.baseContent"
              size="small"
              :min="0"
              :max="100"
              :precision="4"
              placeholder="如 98.5"
              style="width: 100%"
            />
          </a-form-item>
        </a-col>
        <a-col v-if="contentPricing" :span="8">
          <a-form-item label="档距(%)" required>
            <a-input-number
              v-model:value="draft.contentStep"
              size="small"
              :min="0"
              :precision="4"
              placeholder="如 0.1"
              style="width: 100%"
            />
          </a-form-item>
        </a-col>
        <a-col v-if="contentPricing" :span="8">
          <a-form-item label="每高一档加" required>
            <a-input-number
              v-model:value="draft.priceStepUp"
              size="small"
              :min="0"
              :precision="4"
              placeholder="不含税"
              style="width: 100%"
            />
          </a-form-item>
        </a-col>
        <a-col v-if="contentPricing" :span="8">
          <a-form-item label="每低一档减" required>
            <a-input-number
              v-model:value="draft.priceStepDown"
              size="small"
              :min="0"
              :precision="4"
              placeholder="不含税"
              style="width: 100%"
            />
          </a-form-item>
        </a-col>
        <a-col v-if="contentPricing" :span="24">
          <div class="field-hint">
            订单金额按基准{{ contentBasisLabel('含量') }}估算。选批、实测{{
              contentBasisLabel('含量')
            }}与过磅在出库单填写，确认后返写发货单并给出建议结算价；发货单价可事后手改，已手改的不被出库覆盖。加减价按不含税。
          </div>
        </a-col>
        <a-col :span="8">
          <a-form-item :label="exPriceLabel" required>
            <a-input-number
              v-model:value="draft.unitPriceExTax"
              size="small"
              :min="0"
              :precision="4"
              :formatter="inputNumberFormatter"
              :parser="inputNumberParser"
              :disabled="!props.taxModeExcluding || contractPriceLocked"
              style="width: 100%"
              @change="onUnitPriceExTaxEdit"
            />
            <div v-if="contractPriceLocked" class="field-hint">合同协议价不可改</div>
          </a-form-item>
        </a-col>
        <a-col :span="8">
          <a-form-item :label="inPriceLabel" required>
            <a-input-number
              v-model:value="draft.unitPriceInTax"
              size="small"
              :min="0"
              :precision="4"
              :formatter="inputNumberFormatter"
              :parser="inputNumberParser"
              :disabled="props.taxModeExcluding || contractPriceLocked"
              style="width: 100%"
              @change="onUnitPriceInTaxEdit"
            />
          </a-form-item>
        </a-col>
        <a-col :span="8">
          <a-form-item label="税率(%)" required>
            <a-input-number
              v-model:value="draft.taxRate"
              size="small"
              :min="0"
              :max="100"
              :precision="2"
              style="width: 100%"
              @change="onTaxRateEdit"
            />
          </a-form-item>
        </a-col>
        <a-col :span="8">
          <a-form-item :label="exTotalLabel">
            <a-input
              :value="formatMoney(linePricingPreview.totalPriceExTax)"
              size="small"
              disabled
            />
          </a-form-item>
        </a-col>
        <a-col :span="8">
          <a-form-item :label="inTotalLabel">
            <a-input
              :value="formatMoney(linePricingPreview.totalPriceInTax)"
              size="small"
              disabled
            />
          </a-form-item>
        </a-col>
        <a-col v-if="showLineDiscountFields" :span="8">
          <a-form-item label="行折扣(%)" required>
            <a-input-number
              v-model:value="draft.lineDiscountPercent"
              size="small"
              :min="1"
              :max="100"
              :precision="2"
              :disabled="lineDiscountReadOnly"
              style="width: 100%"
              @change="onDiscountPercentEdit"
            />
          </a-form-item>
        </a-col>
        <a-col v-if="showLineDiscountFields" :span="8">
          <a-form-item label="行优惠金额">
            <a-input
              :value="formatMoney(linePricingPreview.lineDiscountAmount)"
              size="small"
              disabled
            />
          </a-form-item>
        </a-col>
        <a-col :span="8">
          <a-form-item label="外部工号">
            <a-input
              v-model:value="draft.externalJobNo"
              size="small"
              allow-clear
              placeholder="选填"
              :maxlength="100"
            />
          </a-form-item>
        </a-col>
        <a-col :span="24">
          <a-form-item label="补充说明">
            <a-textarea v-model:value="draft.supplementDesc" :rows="2" placeholder="补充说明" />
          </a-form-item>
        </a-col>
        <a-col :span="24">
          <a-form-item label="明细附件">
            <a-upload
              class="line-attachment-upload"
              :file-list="lineUploadFileList"
              :before-upload="beforeLineUpload"
              multiple
              @remove="onLineFileRemove"
            >
              <a-button type="primary" size="small">
                <UploadOutlined />
                上传附件
              </a-button>
            </a-upload>
            <div class="field-hint">支持各类型文件，单文件不超过 200MB</div>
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
import { computed, reactive, ref, watch } from 'vue'
import { contentBasisLabel } from '@/utils/qcBatchWriteback'
import { message, Upload } from 'ant-design-vue'
import { UploadOutlined } from '@ant-design/icons-vue'
import dayjs from 'dayjs'
import { inputNumberFormatter, inputNumberParser } from '@/utils/numberFormat'

const MAX_LINE_FILE_SIZE = 200 * 1024 * 1024
import { materialInfoState } from '@/store/materialInfoStore'
import {
  PACK_SPEC_NONE_LABEL,
  PACK_SPEC_NONE_VALUE,
  applyPackSpecToSalesLine,
  buildPackSpecSelectOptions,
  formatInventoryQtyCell,
} from '@/utils/packSpec'
import { resolveSalesListPrice } from '@/utils/tradePrice'
import { normalizeStockFulfillmentMode } from '@/utils/salesStockFulfillment'
import { productInfoState } from '@/store/productInfoStore'
import { getOwnActiveBomForItem } from '@/store/productBomStore'
import {
  CUSTOM_SALES_BUSINESS_TYPE,
  MAINTENANCE_SERVICE_BUSINESS_TYPE,
  isSelfMadeBusinessType,
} from '@/utils/salesOrderBusiness'
import {
  BOM_FULFILLMENT_FIELD_LABEL,
  BOM_FULFILLMENT_PATH,
  getFulfillmentPathOptions,
  normalizeBomFulfillmentPath,
  suggestDefaultFulfillmentPath,
  validateFulfillmentPathForApprove,
} from '@/constants/salesOrderFulfillment'
import { isSalesOrderDiscountEnabled } from '@/store/functionParamStore'
import {
  DISCOUNT_STRATEGIES,
  isLineDiscountDisabled,
  normalizeDiscountRate,
  recalcSalesLinePricing,
  round2,
} from '@/utils/salesOrderPricing'
import { isSpuLine, validateSalesLinesSkuResolved } from '@/utils/spuLineResolve'
import {
  SALES_PRICING_MODE,
  SALES_PRICING_MODE_OPTIONS,
  applyFlatPriceTierToLine,
  applyProductContentPricingToLine,
  flatPriceTierSelectOptions,
  hasMultiFlatPriceTiers,
  isContentPricing,
  isFlatPricing,
  isManualPricing,
  normalizeSalesPricingMode,
  toContentPercent,
} from '@/utils/salesContentPricing'

const props = defineProps({
  open: { type: Boolean, default: false },
  line: { type: Object, default: null },
  taxModeExcluding: { type: Boolean, default: true },
  discountStrategy: { type: String, default: DISCOUNT_STRATEGIES.LINE },
  customerName: { type: String, default: '' },
  contractNo: { type: String, default: '' },
})

const emit = defineEmits(['update:open', 'saved'])

const visible = computed({
  get: () => props.open,
  set: (val) => emit('update:open', val),
})

const catalogBusinessTypeOpts = ['自产销售', '外购销售'].map((v) => ({
  label: v,
  value: v,
}))
const manualBusinessTypeOpts = [
  '外协销售',
  '质检服务',
  MAINTENANCE_SERVICE_BUSINESS_TYPE,
  CUSTOM_SALES_BUSINESS_TYPE,
].map((v) => ({ label: v, value: v }))

const draft = reactive(createDraft())

const lineMaster = computed(() => {
  const id = draft.productId
  if (!id) return null
  return (
    productInfoState.products.find((item) => item.id === id) ||
    materialInfoState.materials.find((item) => item.id === id) ||
    null
  )
})

const packSpecOptions = computed(() => {
  const inventoryUnit = lineMaster.value?.inventoryUnit || draft.inventoryUnit || 'kg'
  return buildPackSpecSelectOptions(lineMaster.value, inventoryUnit)
})

const packSpecSelectValue = computed(() =>
  draft.packSpecId ? draft.packSpecId : PACK_SPEC_NONE_VALUE,
)

const inventoryQtyText = computed(() => formatInventoryQtyCell(draft))

function syncDraftPackFields({ updatePrice = false } = {}) {
  const master = lineMaster.value || { inventoryUnit: draft.inventoryUnit || draft.unit || 'kg' }
  const packId = packSpecSelectValue.value
  let inventoryListPrice
  if (updatePrice && !contractPriceLocked.value) {
    inventoryListPrice = resolveSalesListPrice(master, {
      packSpecId: packId === PACK_SPEC_NONE_VALUE ? '' : packId,
      priceTierId: draft.priceTierId || '',
    }).price
  }
  applyPackSpecToSalesLine(draft, master, packId, {
    updatePrice: updatePrice && !contractPriceLocked.value,
    inventoryListPrice,
  })
}

function onPackSpecChange(id) {
  draft.packSpecId = !id || id === PACK_SPEC_NONE_VALUE ? '' : id
  syncDraftPackFields({ updatePrice: true })
  if (!contractPriceLocked.value && Number(draft.listUnitPriceExTax) > 0) {
    draft.unitPriceExTax = draft.listUnitPriceExTax
    priceEditMode.value = 'unitPriceExTax'
    onUnitPriceExTaxEdit()
  }
}

function onSalesQtyChange() {
  syncDraftPackFields({ updatePrice: false })
  onTaxRateEdit()
}

const isSpuDraft = computed(() => isSpuLine(draft))

const businessTypeOpts = computed(() => {
  const base = draft.isManualLine ? manualBusinessTypeOpts : catalogBusinessTypeOpts
  if (
    draft.isManualLine &&
    draft.businessType &&
    !base.some((opt) => opt.value === draft.businessType)
  ) {
    return [{ label: draft.businessType, value: draft.businessType }, ...base]
  }
  return base
})

const deliveryDateValue = computed(() => (draft.deliveryDate ? dayjs(draft.deliveryDate) : null))

const showFulfillmentPath = computed(() => isSelfMadeBusinessType(draft.businessType))

const fulfillmentPathOpts = computed(() =>
  getFulfillmentPathOptions(draft, { businessType: draft.businessType }),
)

const contractPriceLocked = computed(() => draft.priceSource === 'contract')
const showLineDiscountFields = computed(() => isSalesOrderDiscountEnabled())
const lineDiscountReadOnly = computed(
  () =>
    !showLineDiscountFields.value ||
    isLineDiscountDisabled(props.discountStrategy) ||
    contractPriceLocked.value,
)

const pricingModeOptions = SALES_PRICING_MODE_OPTIONS
const contentPricing = computed(() => isContentPricing(draft))
const manualPricing = computed(() => isManualPricing(draft))
const showFlatPriceTierSelect = computed(
  () =>
    isFlatPricing(draft) &&
    (hasMultiFlatPriceTiers(lineMaster.value) || hasMultiFlatPriceTiers(draft)),
)
const flatPriceTierOptions = computed(() =>
  flatPriceTierSelectOptions(
    lineMaster.value?.salesFlatPriceTiers?.length ? lineMaster.value : draft,
  ),
)
const exPriceLabel = computed(() =>
  contentPricing.value ? '基准单价（不含税）' : '单价（不含税）',
)
const inPriceLabel = computed(() => (contentPricing.value ? '基准单价（含税）' : '单价（含税）'))
const exTotalLabel = computed(() =>
  contentPricing.value ? '估算总价（不含税）' : '总价（不含税）',
)
const inTotalLabel = computed(() => (contentPricing.value ? '估算总价（含税）' : '总价（含税）'))

const priceEditMode = ref('unitPriceInTax') // unitPriceExTax | unitPriceInTax | discount

const linePricingPreview = computed(() => {
  const editMode = priceEditMode.value === 'discount' ? 'discount' : 'unitPrice'
  const taxModeExcluding = priceEditMode.value === 'unitPriceExTax'
  const line = {
    listUnitPriceExTax: Number(draft.listUnitPriceExTax) || 0,
    lineDiscountRate: lineDiscountReadOnly.value
      ? 1
      : normalizeDiscountRate((Number(draft.lineDiscountPercent) || 100) / 100, 1),
    salesQty: Number(draft.salesQty) || 0,
    qty: Number(draft.salesQty) || 0,
    taxRate: Number(draft.taxRate) || 0,
    unitPriceExTax: Number(draft.unitPriceExTax) || 0,
    unitPriceInTax: Number(draft.unitPriceInTax) || 0,
  }
  return recalcSalesLinePricing(line, {
    taxModeExcluding,
    editMode,
  })
})

function onUnitPriceExTaxEdit() {
  priceEditMode.value = 'unitPriceExTax'
  const preview = linePricingPreview.value
  draft.unitPriceInTax = preview.unitPriceInTax
  draft.unitPriceExTax = preview.unitPriceExTax
  draft.lineDiscountPercent = round2(normalizeDiscountRate(preview.lineDiscountRate, 1) * 100)
  if (!(Number(draft.listUnitPriceExTax) > 0) && Number(preview.listUnitPriceExTax) > 0) {
    draft.listUnitPriceExTax = preview.listUnitPriceExTax
  }
}

function onUnitPriceInTaxEdit() {
  priceEditMode.value = 'unitPriceInTax'
  const preview = linePricingPreview.value
  draft.unitPriceExTax = preview.unitPriceExTax
  draft.unitPriceInTax = preview.unitPriceInTax
  draft.lineDiscountPercent = round2(normalizeDiscountRate(preview.lineDiscountRate, 1) * 100)
  if (!(Number(draft.listUnitPriceExTax) > 0) && Number(preview.listUnitPriceExTax) > 0) {
    draft.listUnitPriceExTax = preview.listUnitPriceExTax
  }
}

function onDiscountPercentEdit() {
  if (lineDiscountReadOnly.value) return
  priceEditMode.value = 'discount'
  const preview = linePricingPreview.value
  draft.unitPriceExTax = preview.unitPriceExTax
  draft.unitPriceInTax = preview.unitPriceInTax
  if (!(Number(draft.listUnitPriceExTax) > 0) && Number(preview.listUnitPriceExTax) > 0) {
    draft.listUnitPriceExTax = preview.listUnitPriceExTax
  }
}

function onTaxRateEdit() {
  if (priceEditMode.value === 'discount') {
    onDiscountPercentEdit()
  } else if (priceEditMode.value === 'unitPriceExTax') {
    onUnitPriceExTaxEdit()
  } else {
    onUnitPriceInTaxEdit()
  }
}

watch(
  () => props.open,
  (open) => {
    if (!open || !props.line) return
    Object.assign(draft, createDraft(props.line))
    priceEditMode.value = props.taxModeExcluding ? 'unitPriceExTax' : 'unitPriceInTax'
    draft.bomFulfillmentPath = normalizeBomFulfillmentPath(draft.bomFulfillmentPath)
    if (lineDiscountReadOnly.value) {
      draft.lineDiscountPercent = 100
    }
    if (!draft.isManualLine && draft.businessType === CUSTOM_SALES_BUSINESS_TYPE) {
      draft.businessType = '自产销售'
    }
    syncFieldsFromProduct()
    syncDraftPackFields({ updatePrice: false })
  },
)

function syncFieldsFromProduct() {
  if (draft.isManualLine || !draft.productId) return
  const product = productInfoState.products.find((p) => p.id === draft.productId)
  if (product?.drawingNo) {
    draft.drawingNo = product.drawingNo
  }
  if (draft.needIndustrialLabel == null && product?.production?.needIndustrialLabel != null) {
    draft.needIndustrialLabel = Boolean(product.production.needIndustrialLabel)
  }
  syncCatalogBomFromProduct()
}

function syncCatalogBomFromProduct() {
  if (draft.isManualLine || !draft.productId || !showFulfillmentPath.value) return
  const bom = getOwnActiveBomForItem('product', draft.productId)
  if (!draft.bomFulfillmentPath) {
    draft.bomFulfillmentPath = suggestDefaultFulfillmentPath(draft, {
      businessType: draft.businessType,
    })
  }
  if (draft.bomFulfillmentPath === BOM_FULFILLMENT_PATH.USE_CATALOG_BOM && bom) {
    draft.bomId = bom.id
    draft.bomName = bom.bomName
    draft.bomVersion = bom.version
  } else if (draft.bomFulfillmentPath === BOM_FULFILLMENT_PATH.DESIGN_REQUIRED) {
    draft.bomId = ''
    draft.bomName = ''
    draft.bomVersion = ''
  }
}

function createDraft(line = {}) {
  return {
    businessType: line.businessType || '自产销售',
    productName: line.productName || '',
    productCode: line.productCode || '',
    specModel: line.specModel || '',
    material: line.material || '',
    unit: line.unit || 'kg',
    inventoryUnit: line.inventoryUnit || '',
    packSpecId: line.packSpecId || '',
    packSpecName: line.packSpecName || PACK_SPEC_NONE_LABEL,
    packSpecText: line.packSpecText || PACK_SPEC_NONE_LABEL,
    packConvertText: line.packConvertText || '—',
    packContentQty: line.packContentQty ?? null,
    inventoryQty: line.inventoryQty ?? null,
    externalJobNo: line.externalJobNo || '',
    salesQty: line.salesQty ?? line.qty ?? 1,
    deliveryMode: line.deliveryMode || '整件',
    stockFulfillmentMode: normalizeStockFulfillmentMode(line.stockFulfillmentMode),
    preferStockTakeQty: null,
    deliveryDate: line.deliveryDate || '',
    needIndustrialLabel: Boolean(line.needIndustrialLabel),
    listUnitPriceExTax: line.listUnitPriceExTax ?? line.unitPriceExTax ?? 0,
    lineDiscountPercent: round2(normalizeDiscountRate(line.lineDiscountRate, 1) * 100),
    unitPriceExTax: line.unitPriceExTax ?? 0,
    unitPriceInTax: line.unitPriceInTax ?? 0,
    pricingMode: normalizeSalesPricingMode(line.pricingMode) || SALES_PRICING_MODE.MANUAL,
    priceTierId: line.priceTierId || '',
    priceTierName: line.priceTierName || '',
    salesFlatPriceTiers: Array.isArray(line.salesFlatPriceTiers)
      ? line.salesFlatPriceTiers.map((row) => ({ ...row }))
      : [],
    baseContent: line.baseContent ?? null,
    contentStep: line.contentStep ?? null,
    priceStepUp: line.priceStepUp ?? null,
    priceStepDown: line.priceStepDown ?? null,
    declaredContent: line.declaredContent ?? null,
    taxRate: line.taxRate ?? 13,
    drawingNo: line.drawingNo || '',
    techParams: line.techParams || '',
    matchingRequirements: line.matchingRequirements || '',
    packagingForm: line.packagingForm || '',
    supplementDesc: line.supplementDesc || '',
    isManualLine: Boolean(line.isManualLine),
    isSpuLine: Boolean(line.isSpuLine),
    spuId: line.spuId || '',
    spuName: line.spuName || '',
    variantValues: line.variantValues ? { ...line.variantValues } : {},
    variantSummary: line.variantSummary || '',
    materialGradeId: line.materialGradeId || '',
    productId: line.productId || '',
    productAttr: line.productAttr || '',
    bomId: line.bomId || '',
    bomName: line.bomName || '',
    bomVersion: line.bomVersion || '',
    priceSource: line.priceSource || 'product',
    bomFulfillmentPath: line.bomFulfillmentPath || '',
    lineAttachments: Array.isArray(line.lineAttachments)
      ? line.lineAttachments.map((f) => ({ ...f }))
      : line.attachment
        ? [
            {
              uid: `legacy-${line.id || 'line'}`,
              name: line.attachment,
              type: '明细附件',
              uploadedAt: '',
            },
          ]
        : [],
    attachment: line.attachment || '',
  }
}

const lineUploadFileList = computed(() =>
  (draft.lineAttachments || []).map((file) => ({
    uid: file.uid,
    name: file.name,
    status: 'done',
  })),
)

function syncLineAttachmentSummary() {
  draft.attachment = (draft.lineAttachments || [])
    .map((f) => f.name)
    .filter(Boolean)
    .join('、')
}

function beforeLineUpload(file) {
  if (file.size > MAX_LINE_FILE_SIZE) {
    message.error('文件大小不能超过 200MB')
    return Upload.LIST_IGNORE
  }
  if (!draft.lineAttachments) draft.lineAttachments = []
  draft.lineAttachments.push({
    uid: file.uid || `line-${Date.now()}-${file.name}`,
    name: file.name,
    size: file.size,
    type: file.type || '明细附件',
    uploadedAt: dayjs().format('YYYY-MM-DD HH:mm'),
  })
  syncLineAttachmentSummary()
  return false
}

function onLineFileRemove(file) {
  draft.lineAttachments = (draft.lineAttachments || []).filter((item) => item.uid !== file.uid)
  syncLineAttachmentSummary()
}

function onFulfillmentPathChange() {
  const bom = draft.productId ? getOwnActiveBomForItem('product', draft.productId) : null
  if (draft.bomFulfillmentPath === 'use_catalog_bom' && bom) {
    draft.bomId = bom.id
    draft.bomName = bom.bomName
    draft.bomVersion = bom.version
  } else if (draft.bomFulfillmentPath === 'design_required') {
    draft.bomId = ''
    draft.bomName = ''
    draft.bomVersion = ''
  }
}

function onBusinessTypeChange(businessType) {
  if (businessType === MAINTENANCE_SERVICE_BUSINESS_TYPE) {
    draft.isManualLine = true
    draft.productId = ''
    draft.bomId = ''
    draft.bomName = ''
    draft.bomVersion = ''
    draft.productAttr = ''
    draft.bomFulfillmentPath = ''
    return
  }
  if (businessType === CUSTOM_SALES_BUSINESS_TYPE) {
    draft.productAttr = '定制产品'
    draft.bomId = ''
    draft.bomName = ''
    draft.bomVersion = ''
    draft.bomFulfillmentPath = suggestDefaultFulfillmentPath(draft, {
      businessType: draft.businessType,
    })
    return
  }
  if (draft.isManualLine) {
    draft.productAttr = ''
    draft.bomFulfillmentPath = ''
    return
  }
  const product = productInfoState.products.find((p) => p.id === draft.productId)
  if (product) {
    draft.productAttr = product.productAttribute || ''
  }
  if (businessType === '自产销售' || businessType === '外购销售') {
    const bom = getOwnActiveBomForItem('product', draft.productId)
    draft.bomId = bom?.id || ''
    draft.bomName = bom?.bomName || ''
    draft.bomVersion = bom?.version || ''
  }
  if (businessType === '自产销售') {
    draft.bomFulfillmentPath = suggestDefaultFulfillmentPath(draft, {
      businessType: draft.businessType,
    })
  } else {
    draft.bomFulfillmentPath = ''
  }
}

function onDeliveryDateChange(date) {
  draft.deliveryDate = date ? date.format('YYYY-MM-DD') : ''
}

function onPricingModeChange(mode) {
  draft.pricingMode = normalizeSalesPricingMode(mode) || SALES_PRICING_MODE.MANUAL
  if (draft.pricingMode === SALES_PRICING_MODE.CONTENT) {
    applyProductContentPricingToLine(draft, lineMaster.value, { force: false })
    if (!(Number(draft.contentStep) > 0)) draft.contentStep = 0.1
    draft.priceTierId = ''
    draft.priceTierName = ''
    draft.salesFlatPriceTiers = []
    draft.declaredContent = null
    return
  }
  draft.baseContent = null
  draft.contentStep = null
  draft.priceStepUp = null
  draft.priceStepDown = null
  if (draft.pricingMode === SALES_PRICING_MODE.MANUAL) {
    draft.priceTierId = ''
    draft.priceTierName = ''
    draft.salesFlatPriceTiers = []
    return
  }
  draft.declaredContent = null
  if (!contractPriceLocked.value) {
    applyFlatPriceTierToLine(draft, lineMaster.value, { force: true })
    if (Number(draft.listUnitPriceExTax) > 0) {
      draft.unitPriceExTax = draft.listUnitPriceExTax
      priceEditMode.value = 'unitPriceExTax'
      onUnitPriceExTaxEdit()
    }
  }
}

function onPriceTierChange(tierId) {
  if (contractPriceLocked.value) return
  applyFlatPriceTierToLine(draft, lineMaster.value || draft, { force: true, tierId })
  if (Number(draft.listUnitPriceExTax) > 0) {
    draft.unitPriceExTax = draft.listUnitPriceExTax
    priceEditMode.value = 'unitPriceExTax'
    onUnitPriceExTaxEdit()
  }
}

function formatMoney(val) {
  return Number(val || 0).toFixed(2)
}

function validate() {
  if (!draft.businessType) {
    message.warning('请选择业务类型')
    return false
  }
  if (!draft.productName?.trim()) {
    message.warning('请填写产品名称')
    return false
  }
  if (draft.isManualLine && !draft.productCode?.trim()) {
    message.warning('请填写产品编码')
    return false
  }
  if (!draft.unit?.trim()) {
    message.warning('请填写单位')
    return false
  }
  if (!draft.salesQty || Number(draft.salesQty) <= 0) {
    message.warning('销售数量须大于 0')
    return false
  }
  if (!draft.deliveryDate) {
    message.warning('请选择交货日期')
    return false
  }
  if (draft.taxRate == null || draft.taxRate === '') {
    message.warning('请填写税率')
    return false
  }
  if (draft.unitPriceExTax == null || draft.unitPriceExTax === '') {
    message.warning(contentPricing.value ? '请填写基准单价（不含税）' : '请填写单价（不含税）')
    return false
  }
  if (draft.unitPriceInTax == null || draft.unitPriceInTax === '') {
    message.warning(contentPricing.value ? '请填写基准单价（含税）' : '请填写单价（含税）')
    return false
  }
  if (showFlatPriceTierSelect.value && !draft.priceTierId) {
    message.warning('请选择价档')
    return false
  }
  if (contentPricing.value) {
    if (toContentPercent(draft.baseContent) == null) {
      message.warning('请填写基准含量')
      return false
    }
    if (!(Number(draft.contentStep) > 0)) {
      message.warning('档距须大于 0')
      return false
    }
    if (draft.priceStepUp == null || draft.priceStepUp === '' || Number(draft.priceStepUp) < 0) {
      message.warning('请填写每高一档加价')
      return false
    }
    if (
      draft.priceStepDown == null ||
      draft.priceStepDown === '' ||
      Number(draft.priceStepDown) < 0
    ) {
      message.warning('请填写每低一档减价')
      return false
    }
  }
  if (draft.lineDiscountPercent == null || draft.lineDiscountPercent === '') {
    message.warning('请填写行折扣')
    return false
  }
  if (isSpuDraft.value) {
    const skuGuard = validateSalesLinesSkuResolved([draft])
    if (!skuGuard.ok) {
      message.warning(skuGuard.message)
      return false
    }
  }
  if (showFulfillmentPath.value) {
    const check = validateFulfillmentPathForApprove(draft, { businessType: draft.businessType })
    if (!check.ok) {
      message.warning(check.message)
      return false
    }
  }
  return true
}

function handleCancel() {
  visible.value = false
}

function handleSave() {
  if (!validate()) return
  const lineDraft = {
    ...props.line,
    businessType: draft.businessType,
    productName: draft.productName.trim(),
    productCode: draft.productCode?.trim() || props.line?.productCode || '',
    specModel: draft.specModel || '',
    material: draft.material || '',
    unit: draft.unit.trim(),
    inventoryUnit: draft.inventoryUnit || '',
    packSpecId: draft.packSpecId || '',
    packSpecName: draft.packSpecName || PACK_SPEC_NONE_LABEL,
    packSpecText: draft.packSpecText || PACK_SPEC_NONE_LABEL,
    packConvertText: draft.packConvertText || '—',
    packContentQty: draft.packContentQty ?? null,
    inventoryQty: draft.inventoryQty ?? null,
    externalJobNo: String(draft.externalJobNo || '').trim(),
    salesQty: Number(draft.salesQty),
    qty: Number(draft.salesQty),
    deliveryMode: draft.deliveryMode,
    stockFulfillmentMode: normalizeStockFulfillmentMode(draft.stockFulfillmentMode),
    preferStockTakeQty: null,
    deliveryDate: draft.deliveryDate,
    needIndustrialLabel: Boolean(draft.needIndustrialLabel),
    listUnitPriceExTax: Number(draft.listUnitPriceExTax) || 0,
    lineDiscountRate: lineDiscountReadOnly.value
      ? 1
      : normalizeDiscountRate((Number(draft.lineDiscountPercent) || 100) / 100, 1),
    unitPriceExTax: Number(draft.unitPriceExTax) || 0,
    unitPriceInTax: Number(draft.unitPriceInTax) || 0,
    pricingMode: normalizeSalesPricingMode(draft.pricingMode) || SALES_PRICING_MODE.MANUAL,
    priceTierId: draft.pricingMode === SALES_PRICING_MODE.FLAT ? draft.priceTierId || '' : '',
    priceTierName: draft.pricingMode === SALES_PRICING_MODE.FLAT ? draft.priceTierName || '' : '',
    salesFlatPriceTiers:
      draft.pricingMode === SALES_PRICING_MODE.FLAT && Array.isArray(draft.salesFlatPriceTiers)
        ? draft.salesFlatPriceTiers.map((row) => ({ ...row }))
        : [],
    baseContent: contentPricing.value ? toContentPercent(draft.baseContent) : null,
    contentStep: contentPricing.value ? Number(draft.contentStep) || null : null,
    priceStepUp: contentPricing.value ? Number(draft.priceStepUp) || 0 : null,
    priceStepDown: contentPricing.value ? Number(draft.priceStepDown) || 0 : null,
    declaredContent: manualPricing.value ? toContentPercent(draft.declaredContent) : null,
    taxRate: Number(draft.taxRate) || 0,
    drawingNo: draft.drawingNo || '',
    techParams: draft.techParams || '',
    matchingRequirements: draft.matchingRequirements || '',
    packagingForm: draft.packagingForm || '',
    supplementDesc: draft.supplementDesc || '',
    isManualLine: draft.isManualLine,
    isSpuLine: draft.isSpuLine,
    spuId: draft.spuId || '',
    spuName: draft.spuName || '',
    variantValues: draft.variantValues ? { ...draft.variantValues } : {},
    variantSummary: draft.variantSummary || '',
    materialGradeId: draft.materialGradeId || '',
    productId: draft.productId,
    productAttr: draft.productAttr,
    bomId: draft.bomId,
    bomName: draft.bomName,
    bomVersion: draft.bomVersion,
    bomFulfillmentPath: draft.bomFulfillmentPath || '',
    lineAttachments: (draft.lineAttachments || []).map((f) => ({ ...f })),
    attachment: draft.attachment || '',
    priceSource: draft.priceSource || props.line?.priceSource || 'product',
  }
  syncLineAttachmentSummary()
  lineDraft.attachment = draft.attachment
  lineDraft.lineAttachments = (draft.lineAttachments || []).map((f) => ({ ...f }))
  const editMode = priceEditMode.value === 'discount' ? 'discount' : 'unitPrice'
  recalcSalesLinePricing(lineDraft, {
    taxModeExcluding: priceEditMode.value === 'unitPriceExTax',
    editMode,
  })
  draft.listUnitPriceExTax = lineDraft.listUnitPriceExTax
  draft.unitPriceExTax = lineDraft.unitPriceExTax
  draft.unitPriceInTax = lineDraft.unitPriceInTax
  draft.lineDiscountPercent = round2(normalizeDiscountRate(lineDraft.lineDiscountRate, 1) * 100)
  emit('saved', lineDraft)
  visible.value = false
}
</script>

<style lang="less" scoped>
@import '../../inventory/components/inventoryLineEditModal.less';

.preview-block {
  margin-bottom: 16px;
}

.preview-block-title {
  margin-bottom: 8px;
  font-size: 14px;
  font-weight: 600;
  color: rgba(0, 0, 0, 0.88);
}

.line-edit-form :deep(.ant-form-item) {
  margin-bottom: 12px;
}

.line-edit-form :deep(.ant-form-item-row) {
  flex-wrap: nowrap;
  align-items: center;
}

.line-edit-form :deep(.ant-form-item-label) {
  flex: 0 0 118px !important;
  max-width: 118px;
  padding: 0 !important;
  text-align: right;

  > label {
    display: inline-flex;
    align-items: center;
    height: 32px !important;
    margin: 0 !important;
    white-space: nowrap;
    line-height: 32px;
  }
}

.line-edit-form :deep(.ant-form-item-control) {
  flex: 1 1 0 !important;
  min-width: 0;
}

.line-edit-form :deep(.ant-form-item-control-input) {
  min-height: 32px;
  align-items: center;
}

.line-edit-form :deep(.ant-form-item-control-input-content) {
  display: flex;
  align-items: center;
  min-height: 32px;
}

.line-edit-form :deep(.ant-checkbox-wrapper) {
  line-height: 32px;
}

/* 长文本：标签顶对齐 */
.line-edit-form :deep(.ant-col-24 .ant-form-item-row) {
  align-items: flex-start;
}

.line-edit-form :deep(.ant-col-24 .ant-form-item-label > label) {
  height: auto !important;
  line-height: 22px;
  padding-top: 5px;
}

.line-edit-form :deep(.ant-col-24 .ant-form-item-control-input-content) {
  display: block;
  min-height: auto;
}

.readonly-text {
  font-size: 13px;
  line-height: 32px;
  color: rgba(0, 0, 0, 0.88);
}

.field-hint {
  margin-top: 4px;
  font-size: 12px;
  color: rgba(0, 0, 0, 0.45);
  line-height: 1.4;
}

.line-attachment-upload {
  width: 100%;
}

.preview-row .preview-label {
  width: 5em;
}
</style>

<style lang="less">
.sales-order-line-edit-modal-wrap {
  .ant-modal {
    max-width: 1200px;
  }
}
</style>
