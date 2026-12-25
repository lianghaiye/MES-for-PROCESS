<template>
  <FormCreateShell
    :page-mode="pageMode"
    :open="open"
    :title="shellTitle"
    width="1400px"
    class="purchase-req-form-modal"
    @cancel="handleCancel"
    @update:open="(val) => emit('update:open', val)"
  >
    <div class="form-layout">
      <div class="section-block modal-basic-card" :class="{ 'is-collapsed': basicInfoCollapsed }">
        <div class="section-title-row">
          <span class="section-title">基本信息</span>
          <a-button type="link" size="small" class="collapse-btn" @click="toggleBasicInfo">
            {{ basicInfoCollapsed ? '展开' : '收起' }}
            <DownOutlined v-if="basicInfoCollapsed" />
            <UpOutlined v-else />
          </a-button>
        </div>
        <a-form
          v-show="!basicInfoCollapsed"
          :model="form"
          layout="inline"
          class="header-form horizontal-form"
        >
          <a-row :gutter="[12, 12]" style="width: 100%">
            <a-col :span="6">
              <a-form-item label="申请单号">
                <a-input
                  v-model:value="form.reqNo"
                  placeholder="不填则系统自动生成"
                  allow-clear
                  size="small"
                  :disabled="isEdit"
                />
              </a-form-item>
            </a-col>
            <a-col :span="6">
              <a-form-item label="采购类型" required>
                <a-select
                  v-model:value="form.purchaseType"
                  size="small"
                  placeholder="请选择"
                  :options="purchaseTypeOpts"
                />
              </a-form-item>
            </a-col>
            <a-col :span="6">
              <a-form-item label="紧急度" required>
                <a-select v-model:value="form.urgency" size="small" :options="urgencyOpts" />
              </a-form-item>
            </a-col>
            <a-col :span="6">
              <a-form-item label="关联销售订单">
                <div class="sales-order-field">
                  <SalesOrderSearchSelect
                    :value="form.salesOrderNo"
                    @update:value="onSalesOrderNoChange"
                  />
                  <a-popover v-if="linkedSalesOrderSummary" trigger="click" placement="bottomLeft">
                    <template #content>
                      <div class="sales-order-summary-pop">
                        <div>订单号：{{ linkedSalesOrderSummary.orderNo }}</div>
                        <div>客户名称：{{ linkedSalesOrderSummary.customerName }}</div>
                        <div>交期：{{ linkedSalesOrderSummary.deliveryDate }}</div>
                        <div>业务员：{{ linkedSalesOrderSummary.salesperson }}</div>
                      </div>
                    </template>
                    <InfoCircleOutlined class="sales-order-summary-icon" />
                  </a-popover>
                </div>
              </a-form-item>
            </a-col>
            <a-col :span="6">
              <a-form-item label="期望到货日期" required>
                <a-date-picker
                  v-model:value="form.estimatedArrivalDate"
                  size="small"
                  style="width: 100%"
                  placeholder="请选择期望到货日期"
                />
              </a-form-item>
            </a-col>
            <a-col :span="6">
              <a-form-item label="收货位置">
                <a-select
                  v-model:value="form.receivingLocationType"
                  size="small"
                  :options="inboundLocationTypeOptions"
                  @change="onHeaderLocationTypeChange"
                />
              </a-form-item>
            </a-col>
            <a-col :span="6">
              <a-form-item label="收货仓库">
                <a-select
                  v-model:value="form.receivingWarehouse"
                  size="small"
                  allow-clear
                  show-search
                  :placeholder="receivingPlacePlaceholder(form.receivingLocationType)"
                  :options="headerLocationOpts"
                  :filter-option="filterWarehouseOption"
                  @change="onHeaderReceivingWarehouseChange"
                />
              </a-form-item>
            </a-col>
            <a-col :span="6">
              <a-form-item label="采购员">
                <a-select
                  v-model:value="form.salesperson"
                  size="small"
                  show-search
                  allow-clear
                  placeholder="请选择采购员"
                  :options="salespersonOpts"
                />
              </a-form-item>
            </a-col>
            <a-col :span="24">
              <a-form-item label="备注" class="remark-item">
                <a-textarea
                  v-model:value="form.remark"
                  :rows="2"
                  size="small"
                  :maxlength="500"
                  show-count
                  placeholder="请输入备注"
                />
              </a-form-item>
            </a-col>
          </a-row>
        </a-form>
      </div>

      <div class="section-block section-block--lines">
        <div class="section-title">采购清单</div>
        <div class="line-toolbar">
          <a-space>
            <a-button type="primary" size="small" :loading="addingItems" @click="openProductPicker">
              <PlusOutlined />
              添加物品
            </a-button>
            <a-button size="small" @click="convertToolOpen = true">换算工具</a-button>
            <TableColumnSettingButton @click="columnDrawerOpen = true" />
          </a-space>
        </div>

        <div
          ref="lineTablePanelRef"
          class="line-table-panel"
          :class="{ 'panel-scrolling': isLineTableScrolling }"
          :style="lineTablePanelStyle"
        >
          <div class="line-table-body" :class="{ 'is-scrolling': isLineTableScrolling }">
            <a-table
              :columns="displayColumns"
              :data-source="form.lineItems"
              row-key="id"
              size="small"
              bordered
              :pagination="false"
              :scroll="lineTableScroll"
            >
              <template #bodyCell="{ column, record, index }">
                <template v-if="column.key === 'index'">{{ index + 1 }}</template>
                <template v-else-if="column.key === 'productName'">
                  <ProductMaterialSelect
                    :model-value="record.productName"
                    placeholder="请选择产品"
                    enable-catalog-source
                    :default-catalog-source="pickerCatalogSource"
                    @select="(item) => onLineProductSelect(record, item)"
                  />
                </template>
                <template v-else-if="column.key === 'specModel'">
                  <a
                    v-if="isSpuLine(record)"
                    class="variant-field-link"
                    @click.prevent="openVariantConfig(record)"
                  >
                    {{ record.specModel || '点击配置' }}
                  </a>
                  <span v-else>{{ record.specModel || '—' }}</span>
                </template>
                <template v-else-if="column.key === 'variantAttr'">
                  <a
                    v-if="isSpuLine(record)"
                    class="variant-field-link"
                    @click.prevent="openVariantConfig(record)"
                  >
                    {{ lineVariantDisplay(record) || '—' }}
                  </a>
                  <span v-else>{{ lineVariantDisplay(record) || '—' }}</span>
                </template>
                <template v-else-if="column.key === 'stockQty'">
                  {{ formatQty(record.stockQty) }}
                </template>
                <template v-else-if="column.key === 'demandQty'">
                  <div class="qty-with-unit">
                    <span>{{ formatQty(record.demandQty) }}</span>
                    <span v-if="lineDemandUnit(record)" class="unit-suffix">{{
                      lineDemandUnit(record)
                    }}</span>
                  </div>
                </template>
                <template v-else-if="column.key === 'convertHint'">
                  {{ formatConvertHint(record) }}
                </template>
                <template v-else-if="column.key === 'planPurchaseQty'">
                  <div class="qty-with-unit-edit">
                    <a-input-number
                      v-model:value="record.planPurchaseQty"
                      size="small"
                      :min="0"
                      :precision="4"
                      :formatter="inputNumberFormatter"
                      :parser="inputNumberParser"
                      style="width: 100%"
                      @change="onQtyChange(record)"
                    />
                    <span v-if="record.unit || record.purchaseUnit" class="unit-suffix">{{
                      record.unit || record.purchaseUnit
                    }}</span>
                  </div>
                </template>
                <template v-else-if="column.key === 'settleQty'">
                  <div v-if="record.settleUnit" class="qty-with-unit-edit">
                    <a-input-number
                      v-model:value="record.settleQty"
                      size="small"
                      :min="0"
                      :precision="4"
                      :formatter="inputNumberFormatter"
                      :parser="inputNumberParser"
                      style="width: 100%"
                    />
                    <span class="unit-suffix">{{ record.settleUnit }}</span>
                  </div>
                  <span v-else>—</span>
                </template>
                <template v-else-if="column.key === 'designatedSupplier'">
                  <a-switch
                    v-model:checked="record.designatedSupplier"
                    size="small"
                    @change="(checked) => onDesignatedSupplierChange(record, checked)"
                  />
                </template>
                <template v-else-if="column.key === 'supplierName'">
                  <PlanSupplierSelect
                    v-if="record.designatedSupplier"
                    v-model:value="record.supplierName"
                    size="small"
                    :status="record.supplierName ? undefined : 'error'"
                    placeholder="请选择供应商"
                  />
                  <span v-else>—</span>
                </template>
                <template v-else-if="column.key === 'receivingLocationType'">
                  <a-select
                    v-model:value="record.receivingLocationType"
                    size="small"
                    :options="inboundLocationTypeOptions"
                    style="width: 100%"
                    @change="onLineLocationTypeChange(record)"
                  />
                </template>
                <template v-else-if="column.key === 'receivingWarehouse'">
                  <a-select
                    v-model:value="record.receivingWarehouse"
                    size="small"
                    allow-clear
                    show-search
                    :options="lineLocationOpts(record)"
                    :filter-option="filterWarehouseOption"
                    :placeholder="receivingPlacePlaceholder(record.receivingLocationType)"
                    style="width: 100%"
                  />
                </template>
                <template v-else-if="column.key === 'remark'">
                  <a-input
                    v-model:value="record.remark"
                    size="small"
                    allow-clear
                    placeholder="请输入备注"
                  />
                </template>
                <template v-else-if="column.key === 'actions'">
                  <a class="danger-link" @click="removeLine(record.id)">删除</a>
                </template>
                <template v-else>
                  {{ record[column.dataIndex] ?? '—' }}
                </template>
              </template>
              <template #emptyText>
                <div class="line-empty-placeholder">暂无数据</div>
              </template>
            </a-table>
          </div>
          <InventoryLineTableFooter
            :columns="displayColumns"
            :scroll-x="lineScrollX"
            @add-line="addBlankLine"
          >
            <template #cell="{ column }">
              <template v-if="column.key === 'index'">合计</template>
              <template v-else-if="column.key === 'productCode'">
                项数 {{ lineSummary.lineCount }}
              </template>
              <template v-else-if="column.key === 'planPurchaseQty'">
                {{ formatQty(lineSummary.qtyTotal) }}
              </template>
            </template>
          </InventoryLineTableFooter>
        </div>
      </div>
    </div>

    <template #footer>
      <a-button @click="handleCancel">取消</a-button>
      <a-button
        :type="showSubmitAudit ? 'default' : 'primary'"
        :loading="saving"
        @click="handleSave(false)"
      >
        保存
      </a-button>
      <a-button v-if="showSubmitAudit" type="primary" :loading="saving" @click="handleSave(true)">
        保存并提交审核
      </a-button>
    </template>
  </FormCreateShell>

  <SelectBomMaterialModal
    v-if="isActive"
    v-model:open="productPickerOpen"
    title="添加产品/物料"
    :multiple="true"
    :include-spu-templates="true"
    hide-material-drawing
    enable-catalog-source
    :default-catalog-source="pickerCatalogSource"
    @selected="onSalesProductsSelected"
  />

  <ConfigureSalesSpuVariantModal
    v-model:open="variantConfigOpen"
    :spu-id="variantConfigSpuId"
    :initial-variant-values="variantConfigInitialValues"
    confirm-text="确定"
    @confirm="onVariantConfigConfirm"
  />

  <TableColumnSettingDrawer
    v-model:open="columnDrawerOpen"
    v-model:settings="columnSettings"
    :default-settings="defaultColumnSettings"
    title="采购清单列设置"
  />

  <BomBlankSizeModal v-model:open="convertToolOpen" purpose="order" standalone />
</template>

<script setup>
import { formatQty, inputNumberFormatter, inputNumberParser } from '@/utils/numberFormat'
import { computed, reactive, ref, watch, nextTick } from 'vue'
import { useRoute } from 'vue-router'
import { Modal, message } from 'ant-design-vue'
import dayjs from 'dayjs'
import { warehouseState } from '@/store/warehouseStore'
import {
  INBOUND_LOCATION_TYPE,
  inboundLocationTypeOptions,
  clearLocationIfTypeMismatch,
  coerceReceivingLocationType,
  locationOptionsForType,
  receivingPlacePlaceholder,
} from '@/utils/inboundBatchDisplay'
import { resolveDefaultWarehouseByMaterialCode } from '@/utils/warehouseResolver'
import { PlusOutlined, UpOutlined, DownOutlined, InfoCircleOutlined } from '@ant-design/icons-vue'
import {
  PURCHASE_REQ_TYPE_OPTIONS,
  PURCHASE_REQ_URGENCY_OPTIONS,
  normalizePurchaseReqUrgency,
} from '@/constants/purchaseRequisition'
import { salespersonOptions } from '@/mock/salesOrderOptions'
import { mockInventory } from '@/mock/inventory'
import { createLineItem } from '@/mock/purchaseRequisitions'
import {
  addPurchaseRequisition,
  generateReqNo,
  updatePurchaseRequisition,
} from '@/store/purchaseRequisitionStore'
import SalesOrderSearchSelect from './SalesOrderSearchSelect.vue'
import { findSalesOrderByOrderNo } from '@/store/salesOrderStore'
import { materialInfoState } from '@/store/materialInfoStore'
import {
  convertStockDemandToPurchase,
  purchaseQtyToStockQty,
  resolveLinePurchaseConvertRate,
} from '@/utils/purchaseUomConvert'
import { applySettleFieldsFromMaterial } from '@/utils/settleUnit'
import { purchaseReqNeedsApproval } from '@/constants/purchaseRequisition'
import { AUTO_APPROVE_TYPES, isAutoApproveEnabled } from '@/store/functionParamStore'
import { appendDocumentOperationLog } from '@/utils/documentOperationLog'
import SelectBomMaterialModal from '@/views/product-process/components/SelectBomMaterialModal.vue'
import ProductMaterialSelect from '@/views/production/components/ProductMaterialSelect.vue'
import { PICKER_CATALOG_SOURCE } from '@/utils/bomSubItemPicker'
import { getEquipmentSparePartByCode } from '@/store/equipmentSparePartStore'
import { loadSpareAlertPurchaseDraft } from '@/utils/spareAlertPurchaseDraft'
import BomBlankSizeModal from '@/views/product-process/components/BomBlankSizeModal.vue'
import ConfigureSalesSpuVariantModal from '@/views/sales/components/ConfigureSalesSpuVariantModal.vue'
import PlanSupplierSelect from '@/views/planning/components/PlanSupplierSelect.vue'
import InventoryLineTableFooter from '@/views/inventory/components/InventoryLineTableFooter.vue'
import FormCreateShell from '@/components/FormCreateShell.vue'
import TableColumnSettingDrawer from '@/components/TableColumnSettingDrawer.vue'
import TableColumnSettingButton from '@/components/TableColumnSettingButton.vue'
import { useFormCreateModal } from '@/composables/useFormCreateModal.js'
import { useSpuVariantConfig } from '@/composables/useSpuVariantConfig'
import {
  createSpuLineDraft,
  isSpuLine,
  lineVariantSummary,
  applyResolvedSkuToProcurementLine,
  validateLinesSkuResolved,
} from '@/utils/spuLineResolve'
import { useInventoryLineTableScroll } from '@/composables/useInventoryLineTableScroll'
import { useTableColumnSettings } from '@/composables/useTableColumnSettings'
import { purchaseRequisitionFormLineColumns } from '@/utils/purchaseRequisitionLineColumns'

const props = defineProps({
  open: { type: Boolean, default: false },
  pageMode: { type: Boolean, default: false },
  listPath: { type: String, default: '' },
  editRecord: { type: Object, default: null },
})

const emit = defineEmits(['update:open', 'saved'])
const route = useRoute()

const isEdit = computed(() => Boolean(props.editRecord?.id))
const { isActive, shellTitle, handleCancel, closeAfterSave } = useFormCreateModal(props, emit, {
  listPath: '/procurement/purchase-req',
  getTitle: () => (isEdit.value ? '编辑采购申请单' : '新增采购申请单'),
})

const saving = ref(false)
const addingItems = ref(false)
const basicInfoCollapsed = ref(false)
const productPickerOpen = ref(false)
const convertToolOpen = ref(false)
const {
  variantConfigOpen,
  variantConfigSpuId,
  variantConfigInitialValues,
  variantConfigTargetLine,
  openVariantConfig,
  lineVariantDisplay,
} = useSpuVariantConfig()

const purchaseTypeOpts = PURCHASE_REQ_TYPE_OPTIONS
const urgencyOpts = PURCHASE_REQ_URGENCY_OPTIONS
const salespersonOpts = salespersonOptions.map((v) => ({ label: v, value: v }))
const CURRENT_USER = 'admin1'

const { columnSettings, columnDrawerOpen, displayColumns, tableScrollX, defaultColumnSettings } =
  useTableColumnSettings('purchase-req-form-lines-v10', purchaseRequisitionFormLineColumns, {
    minScrollX: 1560,
    pinEdgeColumns: false,
    pinIndexColumn: true,
    pinActionColumn: true,
  })

const lineScrollX = tableScrollX

const headerLocationOpts = computed(() => {
  void warehouseState.warehouses
  return locationOptionsForType(form.receivingLocationType)
})

function lineLocationOpts(line) {
  void warehouseState.warehouses
  return locationOptionsForType(line?.receivingLocationType)
}

const form = reactive({
  reqNo: '',
  salesOrderNo: '',
  purchaseType: '生产采购',
  urgency: '正常',
  deliveryDate: null,
  estimatedArrivalDate: null,
  receivingLocationType: INBOUND_LOCATION_TYPE.WAREHOUSE,
  receivingWarehouse: undefined,
  salesperson: CURRENT_USER,
  remark: '',
  lineItems: [],
})

const prevHeaderReceivingWarehouse = ref(undefined)
const pickerCatalogSource = computed(() =>
  form.purchaseType === '备件采购' ? PICKER_CATALOG_SOURCE.SPARE : PICKER_CATALOG_SOURCE.PRODUCT,
)

const lineSummary = computed(() => {
  const lines = form.lineItems.filter((line) => lineItemCode(line))
  const qtyTotal = lines.reduce((sum, line) => sum + (Number(line.planPurchaseQty) || 0), 0)
  return {
    lineCount: lines.length,
    qtyTotal: Math.round(qtyTotal * 100) / 100,
  }
})

const {
  panelRef: lineTablePanelRef,
  panelStyle: lineTablePanelStyle,
  tableScroll: lineTableScroll,
  isScrolling: isLineTableScrolling,
  updateScrollY,
} = useInventoryLineTableScroll({
  scrollX: lineScrollX,
  getRowCount: () => form.lineItems.length,
})

watch(
  () => isActive.value,
  (visible) => {
    if (visible) nextTick(updateScrollY)
  },
)

function spareAlertDraftLines() {
  const draft = loadSpareAlertPurchaseDraft(route.query.spareAlertKey)
  if (draft) return draft.lines
  const code = String(route.query.spareCode || '').trim()
  if (!code) return []
  return [{ code, qty: Number(route.query.qty), warehouse: '' }]
}

function applySpareAlertPrefill() {
  const draftLines = spareAlertDraftLines()
  if (!draftLines.length) return
  const lines = []
  draftLines.forEach((item) => {
    const part = getEquipmentSparePartByCode(item.code)
    if (!part) return
    const line = mapPickerToLineItem({
      code: part.code,
      name: part.name,
      itemType: '备件',
      itemId: part.id,
      specModel: part.spec || '',
      material: part.material || '',
    })
    const qty = Number(item.qty)
    if (Number.isFinite(qty) && qty > 0) {
      line.planPurchaseQty = qty
      line.demandQty = qty
    }
    const warehouse = item.warehouse || part.defaultWarehouseName || ''
    if (warehouse) {
      line.receivingLocationType = INBOUND_LOCATION_TYPE.WAREHOUSE
      line.receivingWarehouse = warehouse
    }
    lines.push(line)
  })
  if (!lines.length) return
  form.purchaseType = '备件采购'
  form.remark = '备件预警补货'
  const warehouses = [...new Set(lines.map((line) => line.receivingWarehouse).filter(Boolean))]
  if (warehouses.length === 1) {
    form.receivingLocationType = INBOUND_LOCATION_TYPE.WAREHOUSE
    form.receivingWarehouse = warehouses[0]
    prevHeaderReceivingWarehouse.value = warehouses[0]
  }
  form.lineItems = lines
}

watch(
  () => [
    isActive.value,
    props.editRecord?.id,
    route.query.spareCode,
    route.query.qty,
    route.query.spareAlertKey,
  ],
  ([visible]) => {
    if (!visible) return
    basicInfoCollapsed.value = false
    if (props.editRecord) loadEditForm(props.editRecord)
    else {
      resetForm()
      applySpareAlertPrefill()
    }
    nextTick(() => {
      updateScrollY()
      setTimeout(updateScrollY, 120)
    })
  },
  { immediate: true },
)

function toggleBasicInfo() {
  basicInfoCollapsed.value = !basicInfoCollapsed.value
  nextTick(() => {
    updateScrollY()
    setTimeout(updateScrollY, 120)
  })
}

function normalizeLineItems(items) {
  return items.map((line) => ({
    ...line,
    productName: line.productName || line.inventoryName || '',
    productCode: line.productCode || line.inventoryCode || '',
    inventoryName: line.inventoryName || line.productName || '',
    inventoryCode: line.inventoryCode || line.productCode || '',
    drawingNo: line.drawingNo || '',
    remark: line.remark || '',
    designatedSupplier: Boolean(line.designatedSupplier),
    receivingLocationType: coerceReceivingLocationType(
      line.receivingLocationType,
      line.receivingWarehouse,
    ),
  }))
}

function resetForm() {
  form.reqNo = ''
  form.salesOrderNo = ''
  form.purchaseType = '生产采购'
  form.urgency = '正常'
  form.deliveryDate = null
  form.estimatedArrivalDate = null
  form.receivingLocationType = INBOUND_LOCATION_TYPE.WAREHOUSE
  form.receivingWarehouse = undefined
  form.salesperson = CURRENT_USER
  form.remark = ''
  form.lineItems = []
  prevHeaderReceivingWarehouse.value = undefined
  addBlankLine()
}

function loadEditForm(record) {
  form.reqNo = record.reqNo
  form.salesOrderNo = record.salesOrderNo || ''
  form.purchaseType = record.purchaseType || '生产采购'
  form.urgency = normalizePurchaseReqUrgency(record.urgency)
  form.deliveryDate = record.deliveryDate ? dayjs(record.deliveryDate) : null
  form.estimatedArrivalDate = record.estimatedArrivalDate
    ? dayjs(record.estimatedArrivalDate)
    : null
  form.receivingLocationType = coerceReceivingLocationType(
    record.receivingLocationType,
    record.receivingWarehouse,
  )
  form.receivingWarehouse = record.receivingWarehouse || undefined
  form.salesperson = record.salesperson || CURRENT_USER
  form.remark = record.remark || ''
  form.lineItems = normalizeLineItems(record.lineItems || [])
  prevHeaderReceivingWarehouse.value = form.receivingWarehouse
}

function displaySummary(val) {
  const text = String(val ?? '').trim()
  return text || '—'
}

function resolveSalesOrderDeliveryDate(order) {
  if (!order) return ''
  const header = String(order.deliveryDate || '').slice(0, 10)
  if (header) return header
  const dates = (order.lineItems || [])
    .map((line) => String(line.deliveryDate || '').slice(0, 10))
    .filter(Boolean)
    .sort()
  return dates[0] || String(order.reminderDate || '').slice(0, 10)
}

const linkedSalesOrderSummary = computed(() => {
  const orderNo = String(form.salesOrderNo || '').trim()
  if (!orderNo) return null
  const order = findSalesOrderByOrderNo(orderNo)
  return {
    orderNo,
    customerName: displaySummary(order?.customerName),
    deliveryDate: displaySummary(resolveSalesOrderDeliveryDate(order)),
    salesperson: displaySummary(order?.salesperson),
  }
})

function filterWarehouseOption(input, option) {
  return (option?.label || '').toLowerCase().includes(String(input || '').toLowerCase())
}

function onSalesOrderNoChange(orderNo) {
  const prev = form.salesOrderNo
  const next = orderNo || ''
  form.salesOrderNo = next
  form.lineItems.forEach((line) => {
    if (!String(line.salesOrderNo || '').trim() || line.salesOrderNo === prev) {
      line.salesOrderNo = next
    }
  })
}

function syncLineReceivingWarehouses(warehouse) {
  form.lineItems.forEach((line) => {
    line.receivingLocationType = form.receivingLocationType
    line.receivingWarehouse = warehouse || ''
  })
}

function onHeaderLocationTypeChange() {
  const next = clearLocationIfTypeMismatch(form.receivingWarehouse, form.receivingLocationType)
  form.receivingWarehouse = next
  prevHeaderReceivingWarehouse.value = next
  if (!form.lineItems.length) return
  Modal.confirm({
    title: '收货位置已修改，是否同步修改明细收货位置？',
    okText: '是',
    cancelText: '否',
    onOk: () => {
      form.lineItems.forEach((line) => {
        line.receivingLocationType = form.receivingLocationType
        const kept = clearLocationIfTypeMismatch(
          line.receivingWarehouse,
          form.receivingLocationType,
        )
        line.receivingWarehouse = kept || form.receivingWarehouse || ''
      })
    },
  })
}

function onLineLocationTypeChange(line) {
  if (!line) return
  line.receivingWarehouse =
    clearLocationIfTypeMismatch(line.receivingWarehouse, line.receivingLocationType) || ''
}

function onHeaderReceivingWarehouseChange(newVal) {
  const oldVal = prevHeaderReceivingWarehouse.value
  const changed = newVal !== oldVal
  prevHeaderReceivingWarehouse.value = newVal

  if (!changed || !form.lineItems.length) return

  if (!oldVal && newVal) {
    form.lineItems.forEach((line) => {
      if (!line.receivingWarehouse) {
        line.receivingLocationType = form.receivingLocationType
        line.receivingWarehouse = newVal
      }
    })
    return
  }

  if (!newVal) return

  Modal.confirm({
    title: '收货仓库已修改，是否同步修改明细收货仓库？',
    okText: '是',
    cancelText: '否',
    onOk: () => syncLineReceivingWarehouses(newVal),
  })
}

function resolveLineWarehouse(code) {
  if (form.receivingWarehouse) return form.receivingWarehouse
  if (form.receivingLocationType === INBOUND_LOCATION_TYPE.TANK) return ''
  return resolveDefaultWarehouseByMaterialCode(code) || ''
}

function resolveStockQty(code) {
  const inv = mockInventory.find((m) => m.code === code)
  return inv?.stockQty ?? 0
}

function lineItemCode(line) {
  return line.productCode || line.inventoryCode || ''
}

function openProductPicker() {
  productPickerOpen.value = true
}

function mapPickerToLineItem(payload) {
  const code = payload.code || ''
  const name = payload.name || ''
  const spare = payload.itemType === '备件' ? getEquipmentSparePartByCode(code) : null
  const master =
    materialInfoState.materials.find((m) => m.code === code) ||
    (spare
      ? {
          inventoryUnit: spare.unit,
          unit: spare.unit,
          inputTaxRate: spare.inputTaxRate,
        }
      : null) ||
    payload
  const converted = convertStockDemandToPurchase(1, master)
  return createLineItem({
    productId: payload.itemId || payload.id || '',
    productName: name,
    productCode: code,
    inventoryName: name,
    inventoryCode: code,
    specModel: payload.specModel || '',
    material: payload.material || '',
    drawingNo: payload.drawingNo || '',
    materialType: payload.materialType || '零部件',
    supplyType: payload.supplyForm || '',
    unit: converted.purchaseUnit,
    inventoryUnit: converted.inventoryUnit,
    purchaseUnit: converted.purchaseUnit,
    packageContent: converted.purchaseConvertRate,
    purchaseConvertRate: converted.purchaseConvertRate,
    convertHint: converted.convertHint,
    stockQty: resolveStockQty(code),
    demandQty: converted.demandStockQty,
    planPurchaseQty: Math.max(converted.planPurchaseQty, 1),
    supplierName: payload.defaultSupplier || '',
    designatedSupplier: Boolean(payload.defaultSupplier),
    receivingLocationType: form.receivingLocationType,
    receivingWarehouse: resolveLineWarehouse(code),
    salesOrderNo: form.salesOrderNo || '',
    remark: '',
    isSpuLine: false,
    spuId: payload.spuId || '',
    spuName: payload.spuName || '',
    variantValues: payload.variantValues ? { ...payload.variantValues } : {},
    variantSummary: payload.variantSummary || '',
  })
}

function onSalesProductsSelected(rows) {
  const list = Array.isArray(rows) ? rows : [rows]
  const skuRows = list.filter((r) => r.pickType !== 'spu')
  const spuRows = list.filter((r) => r.pickType === 'spu')
  if (skuRows.length) onProductsSelected(skuRows)
  if (spuRows.length) onSpuDraftSelected(spuRows)
}

function onSpuDraftSelected(rows) {
  let added = 0
  rows.forEach((payload) => {
    const spuId = payload.spuId || payload.id
    if (!spuId) return
    const dup = form.lineItems.some(
      (line) => isSpuLine(line) && line.spuId === spuId && !line.productId,
    )
    if (dup) return
    const draft = createSpuLineDraft(payload)
    form.lineItems.push(
      createLineItem({
        ...draft,
        inventoryName: draft.productName,
        inventoryCode: '',
        planPurchaseQty: 1,
        demandQty: 1,
        stockQty: 0,
        receivingLocationType: form.receivingLocationType,
        receivingWarehouse: form.receivingWarehouse || '',
        salesOrderNo: form.salesOrderNo || '',
        remark: '',
      }),
    )
    added += 1
  })
  if (!added) {
    message.info('所选产品族已在明细中（待配置变体），未重复添加')
    return
  }
  message.success(`已添加 ${added} 个产品族，请点击规格型号 / 变体属性完成配置`)
}

function onVariantConfigConfirm(payload) {
  const { resolved, variantValues } = payload || {}
  if (!resolved?.sku) {
    message.warning('未匹配到 SKU')
    return
  }
  const target = variantConfigTargetLine.value
  if (!target) {
    message.warning('未找到待配置的明细行')
    return
  }
  const dupSku = form.lineItems.some(
    (line) => line.id !== target.id && lineItemCode(line) === resolved.productCode,
  )
  if (dupSku) {
    message.warning(`产品编码「${resolved.productCode}」已在明细中`)
    return
  }
  applyResolvedSkuToProcurementLine(target, resolved)
  target.variantValues = { ...(variantValues || resolved.variantValues || {}) }
  target.variantSummary = lineVariantSummary(target)
  target.stockQty = resolveStockQty(resolved.productCode)
  message.success('变体已配置')
}

function onLineProductSelect(record, item) {
  if (!item) {
    record.productName = ''
    record.productCode = ''
    record.inventoryName = ''
    record.inventoryCode = ''
    return
  }
  const code = item.code || ''
  if (code && form.lineItems.some((line) => line.id !== record.id && lineItemCode(line) === code)) {
    message.warning(`产品编码「${code}」已在明细中`)
    return
  }
  const mapped = mapPickerToLineItem(item)
  const keepQty =
    Number(record.planPurchaseQty) > 0 ? record.planPurchaseQty : mapped.planPurchaseQty
  Object.assign(record, mapped, { id: record.id, planPurchaseQty: keepQty })
  const master = materialInfoState.materials.find((row) => row.code === code)
  applySettleFieldsFromMaterial(record, master)
}

function onProductsSelected(rows) {
  const list = Array.isArray(rows) ? rows : [rows]
  if (!list.length) {
    message.warning('未选择物品')
    return
  }
  addingItems.value = true
  productPickerOpen.value = false
  nextTick(() => {
    try {
      const before = form.lineItems.length
      list.forEach((payload) => {
        const code = payload.code || ''
        if (!code) return
        if (form.lineItems.some((l) => lineItemCode(l) === code)) return
        form.lineItems.push(mapPickerToLineItem(payload))
      })
      const added = form.lineItems.length - before
      if (added > 0) message.success(`已添加 ${added} 条明细`)
      else message.info('所选物品已在明细中')
    } finally {
      addingItems.value = false
    }
  })
}

function addBlankLine() {
  form.lineItems.push(
    createLineItem({
      productName: '',
      productCode: '',
      inventoryName: '',
      inventoryCode: '',
      planPurchaseQty: 1,
      receivingLocationType: form.receivingLocationType,
      receivingWarehouse: form.receivingWarehouse || '',
      salesOrderNo: form.salesOrderNo || '',
    }),
  )
}

function onDesignatedSupplierChange(record, checked) {
  record.designatedSupplier = Boolean(checked)
}

function lineDemandUnit(record = {}) {
  return String(record.inventoryUnit || record.stockUnit || record.unit || '').trim()
}

function formatConvertHint(record = {}) {
  const hint = String(record.convertHint || '').trim()
  if (hint) return hint
  const purchaseUnit = String(record.unit || record.purchaseUnit || '').trim()
  const inventoryUnit = String(record.inventoryUnit || record.stockUnit || '').trim()
  if (purchaseUnit && inventoryUnit && purchaseUnit === inventoryUnit) return '无需换算'
  if (purchaseUnit && inventoryUnit && purchaseUnit !== inventoryUnit) return '未配置换算率'
  return '—'
}

function resolveLineMaster(record) {
  const code = record?.productCode || record?.inventoryCode || record?.itemCode || ''
  if (!code) return null
  return materialInfoState.materials.find((m) => m.code === code) || null
}

function onQtyChange(record) {
  const master = resolveLineMaster(record)
  const content = resolveLinePurchaseConvertRate(record, master) ?? 1
  record.packageContent = content
  record.purchaseConvertRate = content
  const purchaseUnit = record.unit || record.purchaseUnit
  if (purchaseUnit && record.inventoryUnit && purchaseUnit !== record.inventoryUnit) {
    record.demandQty = purchaseQtyToStockQty(record.planPurchaseQty, content)
  } else {
    record.demandQty = record.planPurchaseQty
  }
}

function removeLine(id) {
  form.lineItems = form.lineItems.filter((line) => line.id !== id)
}

const showSubmitAudit = computed(() => {
  const source = props.editRecord?.source || '新增'
  if (!purchaseReqNeedsApproval({ source })) return false
  if (!isEdit.value) return true
  return ['草稿', '已驳回', '待审核'].includes(props.editRecord?.docStatus)
})

function resolveSaveDocStatus(submit) {
  const source = props.editRecord?.source || '新增'
  if (!purchaseReqNeedsApproval({ source })) return props.editRecord?.docStatus || '待处理'
  if (!submit) {
    if (isEdit.value && ['待处理', '处理中'].includes(props.editRecord?.docStatus)) {
      return props.editRecord.docStatus
    }
    return '草稿'
  }
  if (isAutoApproveEnabled(AUTO_APPROVE_TYPES.PURCHASE_REQUISITION)) return '待处理'
  return '待审核'
}

function handleSave(submit = false) {
  if (!form.purchaseType) {
    message.warning('请选择采购类型')
    return
  }
  if (!form.urgency) {
    message.warning('请选择紧急度')
    return
  }
  if (!form.estimatedArrivalDate) {
    message.warning('请选择期望到货日期')
    return
  }

  const skuCheck = validateLinesSkuResolved(form.lineItems)
  if (!skuCheck.ok) {
    message.warning(skuCheck.message)
    return
  }

  const validLines = form.lineItems.filter((line) => lineItemCode(line))
  if (!validLines.length) {
    message.warning('请至少添加一条有效明细')
    return
  }

  const missingSupplier = validLines.find(
    (line) => line.designatedSupplier && !String(line.supplierName || '').trim(),
  )
  if (missingSupplier) {
    message.warning(
      `「${missingSupplier.productName || missingSupplier.inventoryName || '明细'}」已指定供应商，请填写供应商`,
    )
    return
  }

  const missingQty = validLines.find(
    (line) => line.planPurchaseQty == null || Number(line.planPurchaseQty) <= 0,
  )
  if (missingQty) {
    message.warning(
      `请填写「${missingQty.productName || missingQty.inventoryName || '明细'}」的计划采购数`,
    )
    return
  }

  saving.value = true
  const reqNo = form.reqNo?.trim() || generateReqNo()
  const deliveryDate = form.deliveryDate ? form.deliveryDate.format('YYYY-MM-DD') : ''
  const estimatedArrivalDate = form.estimatedArrivalDate.format('YYYY-MM-DD')

  const lineItems = validLines.map((line) => {
    const next = { ...line }
    const master = resolveLineMaster(next)
    const content = resolveLinePurchaseConvertRate(next, master) ?? 1
    next.packageContent = content
    next.purchaseConvertRate = content
    if (next.purchaseUnit && next.inventoryUnit && next.purchaseUnit !== next.inventoryUnit) {
      next.demandQty = purchaseQtyToStockQty(next.planPurchaseQty, content)
    } else if (next.demandQty == null) {
      next.demandQty = next.planPurchaseQty
    }
    next.deliveryDate = deliveryDate
    next.expectedArrivalDate = estimatedArrivalDate
    next.receivingLocationType =
      next.receivingLocationType || form.receivingLocationType || INBOUND_LOCATION_TYPE.WAREHOUSE
    next.receivingWarehouse = next.receivingWarehouse || form.receivingWarehouse || ''
    next.productName = next.productName || next.inventoryName || ''
    next.productCode = next.productCode || next.inventoryCode || ''
    next.inventoryName = next.productName
    next.inventoryCode = next.productCode
    next.purchaseUnit = next.unit || next.purchaseUnit || ''
    next.designatedSupplier = Boolean(next.designatedSupplier)
    if (!next.designatedSupplier) next.supplierName = ''
    return next
  })

  const payload = {
    reqNo,
    purchaseType: form.purchaseType,
    urgency: form.urgency,
    deliveryDate,
    estimatedArrivalDate,
    receivingLocationType: form.receivingLocationType || INBOUND_LOCATION_TYPE.WAREHOUSE,
    receivingWarehouse: form.receivingWarehouse || '',
    salesperson: form.salesperson || CURRENT_USER,
    remark: form.remark?.trim() || '',
    lineItems,
    orderDate: props.editRecord?.orderDate || dayjs().format('YYYY-MM-DD'),
    source: props.editRecord?.source || '新增',
    sourceOrderNo: form.salesOrderNo || props.editRecord?.sourceOrderNo || '',
    docStatus: resolveSaveDocStatus(submit),
    approvedBy:
      submit && isAutoApproveEnabled(AUTO_APPROVE_TYPES.PURCHASE_REQUISITION)
        ? '系统自动审批'
        : props.editRecord?.approvedBy || '',
    approvedAt:
      submit && isAutoApproveEnabled(AUTO_APPROVE_TYPES.PURCHASE_REQUISITION)
        ? dayjs().format('YYYY-MM-DD HH:mm')
        : props.editRecord?.approvedAt || '',
    overdueStatus: '未逾期',
    salesOrderNo: form.salesOrderNo || '',
    purchaseOrderNo: props.editRecord?.purchaseOrderNo || '',
    operator: '管理员',
    creator: props.editRecord?.creator || '管理员',
    createdAt: props.editRecord?.createdAt || dayjs().format('YYYY-MM-DD HH:mm'),
    updatedAt: dayjs().format('YYYY-MM-DD HH:mm'),
  }

  let saved = null
  if (props.pageMode) {
    if (isEdit.value) {
      saved = updatePurchaseRequisition(props.editRecord.id, payload)
    } else {
      saved = addPurchaseRequisition({ ...payload, id: `pr-${Date.now()}` })
    }
  } else {
    emit('saved', { isEdit: isEdit.value, id: props.editRecord?.id, data: payload })
  }

  if (saved) {
    const auto =
      submit &&
      purchaseReqNeedsApproval(saved) &&
      isAutoApproveEnabled(AUTO_APPROVE_TYPES.PURCHASE_REQUISITION)
    if (!submit) {
      appendDocumentOperationLog(saved, {
        action: saved.docStatus === '草稿' ? '保存草稿' : '保存',
        operator: '管理员',
      })
    } else if (auto) {
      appendDocumentOperationLog(saved, {
        action: '提交审核',
        operator: '管理员',
        remark: '已开启自动审核',
      })
      appendDocumentOperationLog(saved, {
        action: '审核通过',
        operator: '系统自动审批',
        remark: '自动审核通过',
      })
    } else {
      appendDocumentOperationLog(saved, { action: '提交审核', operator: '管理员' })
    }
  }

  saving.value = false
  if (submit && isAutoApproveEnabled(AUTO_APPROVE_TYPES.PURCHASE_REQUISITION)) {
    message.success('已提交并自动审核通过')
  } else if (submit) {
    message.success('已提交审核')
  } else {
    message.success(payload.docStatus === '草稿' ? '已保存草稿' : '保存成功')
  }
  closeAfterSave()
}
</script>

<style lang="less">
@import '@/views/inventory/components/inventoryLineTablePanel.less';
</style>

<style lang="less" scoped>
:deep(.form-create-page.purchase-req-form-modal) {
  height: auto;
  max-height: none;
  overflow: visible;

  .form-body {
    overflow: visible;
    display: flex;
    flex-direction: column;
    padding-bottom: 12px;
  }
}

.form-layout {
  min-width: 0;
  display: flex;
  flex-direction: column;
}

.section-block {
  background: #fff;
  border-radius: 6px;
  padding: 16px;
  margin-bottom: 8px;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.05);
  flex-shrink: 0;

  .section-title-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    margin-bottom: 12px;
  }

  .section-title {
    font-size: 14px;
    font-weight: 600;
    margin-bottom: 0;
    color: #1f1f1f;
  }

  .collapse-btn {
    padding-inline: 4px;
    height: auto;
    flex-shrink: 0;
  }

  &.is-collapsed {
    padding-top: 10px;
    padding-bottom: 10px;

    .section-title-row {
      margin-bottom: 0;
    }
  }

  &.section-block--lines {
    min-width: 0;
    display: flex;
    flex-direction: column;
    margin-bottom: 0;

    .section-title {
      margin-bottom: 12px;
    }
  }
}

.sales-order-field {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
  width: 100%;

  :deep(.ant-select) {
    flex: 1;
    min-width: 0;
    width: auto !important;
  }
}

.sales-order-summary-icon {
  flex: 0 0 auto;
  color: #8c8c8c;
  font-size: 14px;
  cursor: pointer;
}

.sales-order-summary-pop {
  min-width: 140px;
  font-size: 13px;
  line-height: 22px;
  color: var(--text-1, #1f2329);
}

.header-form {
  flex-shrink: 0;

  :deep(.ant-form-item) {
    margin-bottom: 0;
    width: 100%;
  }

  :deep(.remark-item .ant-form-item-label) {
    flex: 0 0 72px;
    align-self: flex-start;
  }
}

.line-toolbar {
  flex-shrink: 0;
  margin-bottom: 8px;
}

:deep(.ant-table-tbody > tr > td) {
  padding: 4px 8px !important;
}

.variant-field-link {
  color: #307068;
  cursor: pointer;
  word-break: break-word;

  &:hover {
    color: #4e8a82;
  }
}

.order-size-link {
  color: #307068;
  cursor: pointer;
  word-break: break-word;

  &:hover {
    color: #4e8a82;
  }
}

.qty-with-unit,
.qty-with-unit-edit {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 4px;
  width: 100%;

  .unit-suffix {
    flex-shrink: 0;
    color: rgba(0, 0, 0, 0.45);
    font-size: 12px;
  }
}

.qty-with-unit-edit {
  justify-content: flex-start;
}
</style>
