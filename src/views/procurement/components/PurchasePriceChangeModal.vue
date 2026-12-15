<template>
  <!-- 弹窗 / 整页双模式：pageMode 时用于采购变更管理发起与审核 -->
  <FormCreateShell
    :page-mode="pageMode"
    :open="open"
    :title="shellTitle"
    width="96%"
    :mask-closable="false"
    destroy-on-close
    class="price-change-form-shell"
    @cancel="handleCancel"
    @update:open="(val) => emit('update:open', val)"
  >
    <div class="price-change-body">
      <div v-if="needPickOrder" class="pick-order-block">
        <div class="section-title">选择采购订单</div>
        <a-form layout="inline" class="horizontal-form">
          <a-form-item label="采购订单" required>
            <a-select
              v-model:value="pickedOrderId"
              show-search
              allow-clear
              placeholder="请选择采购订单"
              :options="orderSelectOptions"
              option-filter-prop="label"
              style="min-width: 420px"
              size="small"
              @change="onPickOrder"
            />
          </a-form-item>
        </a-form>
        <div class="field-tip">仅可对「进行中 / 已完成」且无待审变更单的采购订单发起变更。</div>
      </div>

      <template v-if="activeOrder">
        <a-alert
          v-if="isReview"
          type="warning"
          show-icon
          class="pending-alert"
          message="待审核：通过后将回写采购订单；已入库数量仍按当时入库单价，未入库部分按新单价执行。通过前不可收货/入库/结算。"
        />
        <a-alert
          v-else-if="readOnly && pendingChange"
          type="info"
          show-icon
          class="pending-alert"
          :message="`变更单状态：${pendingChange.status || '—'}；关联采购单 ${pendingChange.purchaseOrderNo || '—'}。`"
        />

        <div class="modal-basic-card">
          <div class="section-title">基本信息</div>
          <a-form layout="inline" class="horizontal-form header-form">
            <a-row :gutter="[12, 8]" style="width: 100%">
              <a-col :span="8">
                <a-form-item label="采购单号">
                  <span class="info-value">{{ activeOrder.orderNo || '—' }}</span>
                </a-form-item>
              </a-col>
              <a-col :span="8">
                <a-form-item label="原供应商">
                  <span class="info-value">{{ supplierSnapshot.oldSupplierName || '—' }}</span>
                </a-form-item>
              </a-col>
              <a-col :span="8">
                <a-form-item label="新供应商">
                  <a-select
                    v-model:value="form.newSupplierId"
                    allow-clear
                    show-search
                    placeholder="不选则不换供应商"
                    :options="supplierOpts"
                    option-filter-prop="label"
                    :disabled="isLocked || supplierChangeBlocked"
                    size="small"
                    style="width: 100%"
                  />
                  <!-- 提示贴在新供应商控件下方，避免独占整行顶到左侧 -->
                  <div v-if="supplierChangeBlocked" class="field-tip warn">
                    已有收货/入库，不可更换供应商
                  </div>
                </a-form-item>
              </a-col>
              <a-col :span="8">
                <a-form-item label="变更原因" required>
                  <a-select
                    v-model:value="form.reasonType"
                    :options="PURCHASE_PRICE_CHANGE_REASON_OPTIONS"
                    placeholder="请选择变更原因"
                    :disabled="isLocked"
                    size="small"
                    style="width: 100%"
                  />
                </a-form-item>
              </a-col>
              <a-col :span="16">
                <a-form-item label="变更说明" class="remark-item">
                  <a-input
                    v-model:value="form.reason"
                    :disabled="isLocked"
                    size="small"
                    placeholder="如：供应商调价 / 交期调整（选填）"
                  />
                </a-form-item>
              </a-col>
            </a-row>
          </a-form>
        </div>

        <div class="table-toolbar">
          <div class="toolbar-left">
            <a-button class="tax-toggle-btn" size="small" @click="toggleTaxMode">
              切换为：{{ taxModeExcluding ? '计算含税' : '计算不含税' }}
            </a-button>
            <span class="tax-hint">{{ taxModeHint }}</span>
          </div>
          <a-radio-group v-model:value="columnDisplayMode" button-style="solid" size="small">
            <a-radio-button value="all">展示全部</a-radio-button>
            <a-radio-button value="inTax">仅展示含税</a-radio-button>
            <a-radio-button value="exTax">仅展示不含税</a-radio-button>
          </a-radio-group>
        </div>

        <a-table
          size="small"
          bordered
          row-key="poLineId"
          class="price-change-table"
          :columns="visibleColumns"
          :data-source="form.lines"
          :pagination="false"
          :row-class-name="lineRowClassName"
          :scroll="{ x: tableScrollX, y: pageMode ? 'calc(100vh - 360px)' : 'calc(100vh - 420px)' }"
        >
          <template #bodyCell="{ column, record }">
            <template v-if="column.key === 'productName'">
              <span>{{ record.productName || '—' }}</span>
              <a-tag v-if="record.cancelled" color="default" class="cancelled-tag">已取消</a-tag>
            </template>
            <template v-else-if="isMoneyKey(column.key)">
              {{ formatPurchasePriceChangeAbsMoney(record[column.key]) }}
            </template>
            <template v-else-if="column.key === 'newUnitPriceExTax'">
              <a-input-number
                v-if="!isLocked && taxModeExcluding && !record.cancelled"
                v-model:value="record.newUnitPriceExTax"
                :min="0"
                :precision="4"
                :formatter="inputNumberFormatter"
                :parser="inputNumberParser"
                style="width: 100%"
                @change="() => onPriceChange(record)"
              />
              <span v-else>{{ formatPurchasePriceChangeAbsMoney(record.newUnitPriceExTax) }}</span>
            </template>
            <template v-else-if="column.key === 'newUnitPriceInTax'">
              <a-input-number
                v-if="!isLocked && !taxModeExcluding && !record.cancelled"
                v-model:value="record.newUnitPriceInTax"
                :min="0"
                :precision="4"
                :formatter="inputNumberFormatter"
                :parser="inputNumberParser"
                style="width: 100%"
                @change="() => onPriceChange(record)"
              />
              <span v-else>{{ formatPurchasePriceChangeAbsMoney(record.newUnitPriceInTax) }}</span>
            </template>
            <template v-else-if="column.key === 'deltaAmountExTax'">
              <span :class="deltaClass(record.deltaAmountExTax)">
                {{ formatPurchasePriceChangeMoney(record.deltaAmountExTax) }}
              </span>
            </template>
            <template v-else-if="column.key === 'deltaAmountInTax'">
              <span :class="deltaClass(record.deltaAmountInTax)">
                {{ formatPurchasePriceChangeMoney(record.deltaAmountInTax) }}
              </span>
            </template>
            <template v-else-if="column.key === 'taxRate'">
              {{
                record.taxRate != null && record.taxRate !== '' ? formatNumber(record.taxRate) : '—'
              }}
            </template>
            <template v-else-if="column.key === 'oldQty'">
              {{ formatNumber(record.oldQty) }}
            </template>
            <template v-else-if="column.key === 'newQty'">
              <a-tooltip
                v-if="!isLocked && !record.cancelled && isQtyLockedByFullReceipt(record)"
                title="已收/已入已等于采购数量，不可再改数量"
              >
                <a-input-number
                  :value="record.newQty"
                  disabled
                  :precision="4"
                  size="small"
                  style="width: 100%"
                />
              </a-tooltip>
              <a-input-number
                v-else-if="!isLocked && !record.cancelled"
                v-model:value="record.newQty"
                :min="Number(record.receivedOrInboundQty) || 0"
                :precision="4"
                size="small"
                :status="qtyInputStatus(record)"
                style="width: 100%"
                @blur="() => onQtyBlur(record)"
                @change="() => onQtyChange(record)"
              />
              <span v-else>{{ formatNumber(record.newQty) }}</span>
            </template>
            <template v-else-if="column.key === 'receivedOrInboundQty'">
              {{ formatNumber(record.receivedOrInboundQty) }}
            </template>
            <template v-else-if="column.key === 'oldDeliveryDate'">
              {{ record.oldDeliveryDate || '—' }}
            </template>
            <template v-else-if="column.key === 'newDeliveryDate'">
              <a-date-picker
                v-if="!isLocked && !record.cancelled"
                v-model:value="record.newDeliveryDate"
                value-format="YYYY-MM-DD"
                size="small"
                style="width: 100%"
              />
              <span v-else>{{ record.newDeliveryDate || '—' }}</span>
            </template>
            <template v-else-if="column.key === 'action'">
              <template v-if="isLocked">
                <a-tag v-if="record.cancelled" color="default">已取消</a-tag>
                <span v-else>—</span>
              </template>
              <a-button
                v-else-if="record.cancelled"
                type="link"
                size="small"
                @click="toggleCancelLine(record)"
              >
                恢复
              </a-button>
              <a-tooltip
                v-else-if="!canCancelPurchasePriceChangeLine(record)"
                title="该明细已生成收货单或入库单，无法取消行"
              >
                <a-button type="link" size="small" disabled>取消行</a-button>
              </a-tooltip>
              <a-button v-else type="link" size="small" danger @click="toggleCancelLine(record)">
                取消行
              </a-button>
            </template>
            <template v-else>
              {{ record[column.dataIndex] || '—' }}
            </template>
          </template>
        </a-table>

        <div class="summary-bar">
          <template v-if="showExTaxColumns">
            <span
              >原行金额（不含税）
              {{ formatPurchasePriceChangeAbsMoney(summary.oldAmountExTax) }}</span
            >
          </template>
          <template v-if="showInTaxColumns">
            <span
              >原行金额（含税）
              {{ formatPurchasePriceChangeAbsMoney(summary.oldAmountInTax) }}</span
            >
          </template>
          <template v-if="showExTaxColumns">
            <span
              >变更后（不含税）
              {{ formatPurchasePriceChangeAbsMoney(summary.newAmountExTax) }}</span
            >
          </template>
          <template v-if="showInTaxColumns">
            <span
              >变更后（含税） {{ formatPurchasePriceChangeAbsMoney(summary.newAmountInTax) }}</span
            >
          </template>
          <span v-if="showExTaxColumns" :class="deltaClass(summary.deltaAmountExTax)">
            差额（不含税） {{ formatPurchasePriceChangeMoney(summary.deltaAmountExTax) }}
          </span>
          <span v-if="showInTaxColumns" :class="deltaClass(summary.deltaAmountInTax)">
            差额（含税） {{ formatPurchasePriceChangeMoney(summary.deltaAmountInTax) }}
          </span>
          <span>已改 {{ summary.changedCount }} 行</span>
          <span v-if="supplierChangedPreview">已换供应商</span>
        </div>
        <p class="hint">
          新数量须 ≥
          已收/已入；已收/已入已等于采购数量时新数量置灰不可改。「取消行」保留履历；整单换供应商须无任何收货/入库。通过后头部交期
          = 未取消行最晚交期。
        </p>
      </template>
    </div>

    <template #footer>
      <a-button @click="handleCancel">{{ readOnly ? '返回' : '取消' }}</a-button>
      <template v-if="isReview">
        <a-button danger @click="handleReject">驳回</a-button>
        <a-button type="primary" @click="handleApprove">通过</a-button>
      </template>
      <template v-else-if="!readOnly">
        <a-button :disabled="!activeOrder" @click="handleSaveDraft">
          {{ isEditableExisting ? '保存' : '暂存' }}
        </a-button>
        <a-button type="primary" :disabled="!activeOrder" @click="handleSubmit">
          {{ isRejectedExisting ? '再次提交' : '提交审核' }}
        </a-button>
      </template>
    </template>
  </FormCreateShell>
</template>

<script>
export default { name: 'PurchasePriceChangeModal' }
</script>

<script setup>
import { computed, reactive, ref, watch } from 'vue'
import { message } from 'ant-design-vue'
import { formatNumber, inputNumberFormatter, inputNumberParser } from '@/utils/numberFormat'
import FormCreateShell from '@/components/FormCreateShell.vue'
import { useFormCreateModal } from '@/composables/useFormCreateModal'
import { getAllSupplierOptions } from '@/utils/supplierSelect'
import {
  PURCHASE_PRICE_CHANGE_REASON_OPTIONS,
  PURCHASE_PRICE_CHANGE_STATUS,
  buildPurchasePriceChangeDraftLines,
  canCancelPurchasePriceChangeLine,
  formatPurchasePriceChangeAbsMoney,
  formatPurchasePriceChangeMoney,
  isPurchasePriceChangeSupplierChanged,
  normalizePurchasePriceChangeLine,
  purchaseOrderHasAnyReceiptOrInbound,
  recalcPurchasePriceChangeLine,
  resolvePurchasePriceChangeSupplierFields,
  summarizePurchasePriceChangeLines,
} from '@/utils/purchasePriceChange'
import {
  approvePurchasePriceChange,
  canApplyPurchasePriceChange,
  getBlockingPurchasePriceChange,
  rejectPurchasePriceChange,
  resolvePurchaseOrderChangeStatus,
  submitExistingPurchasePriceChange,
  submitPurchasePriceChange,
  updatePurchasePriceChange,
} from '@/store/purchasePriceChangeStore'
import { getPurchaseOrderById, purchaseOrderState } from '@/store/purchaseOrderStore'

const props = defineProps({
  open: { type: Boolean, default: false },
  pageMode: { type: Boolean, default: false },
  listPath: { type: String, default: '/procurement/order-changes' },
  purchaseOrder: { type: Object, default: null },
  pendingChange: { type: Object, default: null },
  /** 新建页预选采购订单 id */
  initialPurchaseOrderId: { type: String, default: '' },
  /** 变更单独立详情：只读，不跳采购订单 */
  readOnly: { type: Boolean, default: false },
})

const emit = defineEmits(['update:open', 'done'])

const supplierOpts = getAllSupplierOptions()

const pickedOrderId = ref(undefined)
const pickedOrder = ref(null)

const activeOrder = computed(() => props.purchaseOrder || pickedOrder.value)
const activePending = computed(() => props.pendingChange || null)
const isReview = computed(
  () => !props.readOnly && activePending.value?.status === PURCHASE_PRICE_CHANGE_STATUS.PENDING,
)
/** 审核页或详情页：字段不可编辑 */
const isLocked = computed(() => props.readOnly || isReview.value)
const isEditableExisting = computed(
  () =>
    !props.readOnly &&
    (activePending.value?.status === PURCHASE_PRICE_CHANGE_STATUS.DRAFT ||
      activePending.value?.status === PURCHASE_PRICE_CHANGE_STATUS.REJECTED),
)
const isRejectedExisting = computed(
  () => activePending.value?.status === PURCHASE_PRICE_CHANGE_STATUS.REJECTED,
)
const needPickOrder = computed(
  () => props.pageMode && !props.pendingChange && !activeOrder.value && !props.readOnly,
)

const {
  shellTitle,
  handleCancel: shellCancel,
  closeAfterSave,
} = useFormCreateModal(props, emit, {
  listPath: props.listPath,
  getTitle: () => {
    if (props.readOnly && activePending.value?.changeNo) {
      return `变更单详情 · ${activePending.value.changeNo}`
    }
    if (isReview.value && activePending.value?.changeNo) {
      return `审核订单变更 · ${activePending.value.changeNo}`
    }
    if (isEditableExisting.value && activePending.value?.changeNo) {
      return `编辑订单变更 · ${activePending.value.changeNo}`
    }
    if (activeOrder.value?.orderNo) return `订单变更 · ${activeOrder.value.orderNo}`
    return '发起订单变更'
  },
})

/** 可选采购单：进行中/已完成；有草稿/待审则 disabled */
const orderSelectOptions = computed(() => {
  void purchaseOrderState.orders
  return (purchaseOrderState.orders || [])
    .filter((o) => canApplyPurchasePriceChange(o))
    .map((o) => {
      const changeStatus = resolvePurchaseOrderChangeStatus(o.id)
      const blocked = Boolean(getBlockingPurchasePriceChange(o.id))
      const statusText = changeStatus === '-' ? '无变更' : changeStatus
      return {
        label: `${o.orderNo || o.id} · ${o.supplier || '—'} · ${statusText}`,
        value: o.id,
        disabled: blocked,
      }
    })
})

const taxModeExcluding = ref(true)
const columnDisplayMode = ref('all')
const exTaxColumnKeys = new Set([
  'oldUnitPriceExTax',
  'oldAmountExTax',
  'newUnitPriceExTax',
  'newAmountExTax',
  'deltaAmountExTax',
])
const inTaxColumnKeys = new Set([
  'oldUnitPriceInTax',
  'oldAmountInTax',
  'newUnitPriceInTax',
  'newAmountInTax',
  'deltaAmountInTax',
])

const taxModeHint = computed(() =>
  taxModeExcluding.value
    ? '当前：按不含税单价录入，系统自动反算含税价'
    : '当前：按含税单价录入，系统自动反算不含税价',
)

const form = reactive({
  reasonType: undefined,
  reason: '',
  newSupplierId: undefined,
  lines: [],
})

const supplierSnapshot = computed(() => {
  if (activePending.value) {
    return {
      oldSupplierId: activePending.value.oldSupplierId,
      oldSupplierName: activePending.value.oldSupplierName || activePending.value.supplierName,
    }
  }
  return resolvePurchasePriceChangeSupplierFields(activeOrder.value || {})
})

const supplierChangeBlocked = computed(() =>
  purchaseOrderHasAnyReceiptOrInbound(activeOrder.value || {}),
)

const supplierChangedPreview = computed(() =>
  isPurchasePriceChangeSupplierChanged({
    oldSupplierId: supplierSnapshot.value.oldSupplierId,
    newSupplierId: form.newSupplierId,
  }),
)

const moneyKeys = new Set([
  'oldUnitPriceExTax',
  'oldUnitPriceInTax',
  'oldAmountExTax',
  'oldAmountInTax',
  'newAmountExTax',
  'newAmountInTax',
])

function isMoneyKey(key) {
  return moneyKeys.has(key)
}

const allColumns = [
  {
    title: '物料名称',
    key: 'productName',
    dataIndex: 'productName',
    width: 168,
    ellipsis: true,
    fixed: 'left',
  },
  { title: '物料编码', dataIndex: 'productCode', width: 120, ellipsis: true },
  { title: '规格型号', dataIndex: 'specModel', width: 120, ellipsis: true },
  { title: '原数量', key: 'oldQty', width: 80, align: 'right' },
  { title: '新数量', key: 'newQty', width: 96, align: 'right' },
  { title: '已收/已入', key: 'receivedOrInboundQty', width: 88, align: 'right' },
  { title: '原交期', key: 'oldDeliveryDate', width: 104 },
  { title: '新交期', key: 'newDeliveryDate', width: 124 },
  { title: '单位', dataIndex: 'unit', width: 64 },
  { title: '税率(%)', key: 'taxRate', width: 72, align: 'right' },
  { title: '原单价（不含税）', key: 'oldUnitPriceExTax', width: 122, align: 'right' },
  { title: '原单价（含税）', key: 'oldUnitPriceInTax', width: 110, align: 'right' },
  { title: '原金额（不含税）', key: 'oldAmountExTax', width: 122, align: 'right' },
  { title: '原金额（含税）', key: 'oldAmountInTax', width: 110, align: 'right' },
  { title: '新单价（不含税）', key: 'newUnitPriceExTax', width: 130, align: 'right' },
  { title: '新单价（含税）', key: 'newUnitPriceInTax', width: 120, align: 'right' },
  { title: '新金额（不含税）', key: 'newAmountExTax', width: 122, align: 'right' },
  { title: '新金额（含税）', key: 'newAmountInTax', width: 110, align: 'right' },
  { title: '差额（不含税）', key: 'deltaAmountExTax', width: 118, align: 'right' },
  { title: '差额（含税）', key: 'deltaAmountInTax', width: 110, align: 'right' },
  { title: '操作', key: 'action', width: 88, align: 'center', fixed: 'right' },
]

const showExTaxColumns = computed(() => columnDisplayMode.value !== 'inTax')
const showInTaxColumns = computed(() => columnDisplayMode.value !== 'exTax')

const visibleColumns = computed(() =>
  allColumns.filter((col) => {
    if (!showExTaxColumns.value && exTaxColumnKeys.has(col.key)) return false
    if (!showInTaxColumns.value && inTaxColumnKeys.has(col.key)) return false
    return true
  }),
)

const tableScrollX = computed(() =>
  visibleColumns.value.reduce((sum, col) => sum + (Number(col.width) || 100), 0),
)

const summary = computed(() => summarizePurchasePriceChangeLines(form.lines))

function lineRowClassName(record) {
  return record.cancelled ? 'line-cancelled' : ''
}

function loadFromOrder(order) {
  form.reasonType = undefined
  form.reason = ''
  form.newSupplierId = undefined
  taxModeExcluding.value = true
  form.lines = buildPurchasePriceChangeDraftLines(order)
}

function loadFromPending(pending) {
  form.reasonType = pending.reasonType
  form.reason = pending.reason || ''
  form.newSupplierId = pending.newSupplierId || undefined
  taxModeExcluding.value = pending.taxModeExcluding !== false
  form.lines = (pending.lines || []).map((row) =>
    normalizePurchasePriceChangeLine(row, taxModeExcluding.value),
  )
}

function onPickOrder(id) {
  const order = getPurchaseOrderById(id)
  pickedOrder.value = order
  if (order) loadFromOrder(order)
  else {
    form.lines = []
    form.reasonType = undefined
    form.reason = ''
    form.newSupplierId = undefined
  }
}

watch(
  () => [
    props.open,
    props.pageMode,
    props.purchaseOrder?.id,
    props.pendingChange?.id,
    props.initialPurchaseOrderId,
  ],
  () => {
    if (!props.pageMode && !props.open) return
    columnDisplayMode.value = 'all'
    if (props.pendingChange) {
      pickedOrderId.value = props.pendingChange.purchaseOrderId
      pickedOrder.value = getPurchaseOrderById(props.pendingChange.purchaseOrderId)
      loadFromPending(props.pendingChange)
      return
    }
    if (!props.purchaseOrder && !props.pendingChange) {
      pickedOrder.value = null
      form.lines = []
      form.reasonType = undefined
      form.reason = ''
      if (props.initialPurchaseOrderId) {
        pickedOrderId.value = props.initialPurchaseOrderId
        onPickOrder(props.initialPurchaseOrderId)
      } else {
        pickedOrderId.value = undefined
      }
      return
    }
    if (props.purchaseOrder) {
      pickedOrderId.value = props.purchaseOrder.id
      pickedOrder.value = props.purchaseOrder
      loadFromOrder(props.purchaseOrder)
    }
  },
  { immediate: true },
)

/** 已收/已入已达原采购数量时，新数量锁定不可改 */
function isQtyLockedByFullReceipt(record) {
  const received = Number(record?.receivedOrInboundQty) || 0
  const oldQty = Number(record?.oldQty) || 0
  if (oldQty <= 1e-9) return false
  return received + 1e-9 >= oldQty
}

function qtyInputStatus(record) {
  const min = Number(record.receivedOrInboundQty) || 0
  const val = Number(record.newQty)
  if (!Number.isFinite(val)) return ''
  return val + 1e-9 < min ? 'error' : ''
}

function onPriceChange(record) {
  recalcPurchasePriceChangeLine(record, {
    taxModeExcluding: taxModeExcluding.value,
  })
}

function onQtyChange(record) {
  onPriceChange(record)
}

function onQtyBlur(record) {
  const min = Number(record.receivedOrInboundQty) || 0
  const val = Number(record.newQty) || 0
  if (val + 1e-9 < min) {
    message.warning(`新数量不能小于已收/已入数量 ${min}`)
    record.newQty = min
    onPriceChange(record)
  }
}

function toggleCancelLine(record) {
  if (record.cancelled) {
    record.cancelled = false
    if (!record.oldCancelled) {
      record.newQty = record.oldQty
      record.newPurchaseQty = record.oldPurchaseQty
    }
    onPriceChange(record)
    return
  }
  if (!canCancelPurchasePriceChangeLine(record)) {
    message.warning('该明细已生成收货单或入库单，无法取消行')
    return
  }
  record.cancelled = true
  onPriceChange(record)
  message.info('已标记取消行：该物料不再采购，明细仍保留在订单履历，审核通过后生效。')
}

watch(columnDisplayMode, (mode) => {
  if (mode === 'inTax') taxModeExcluding.value = false
  if (mode === 'exTax') taxModeExcluding.value = true
})

function toggleTaxMode() {
  taxModeExcluding.value = !taxModeExcluding.value
}

function deltaClass(val) {
  const n = Number(val) || 0
  if (n > 0) return 'delta-up'
  if (n < 0) return 'delta-down'
  return ''
}

function handleCancel() {
  shellCancel()
}

function buildSubmitArgs() {
  return {
    purchaseOrder: activeOrder.value,
    lines: form.lines,
    reasonType: form.reasonType,
    reason: form.reason,
    taxModeExcluding: taxModeExcluding.value,
    newSupplierId: form.newSupplierId,
  }
}

/** 新建暂存草稿，或编辑态仅保存内容 */
function handleSaveDraft() {
  if (!activeOrder.value) {
    message.warning('请先选择采购订单')
    return
  }
  const args = buildSubmitArgs()
  let res
  if (isEditableExisting.value && activePending.value?.id) {
    res = updatePurchasePriceChange(activePending.value.id, args)
  } else {
    res = submitPurchasePriceChange({ ...args, asDraft: true })
  }
  if (!res.ok) {
    message.warning(res.message)
    return
  }
  message.success(res.message)
  emit('done')
  closeAfterSave()
}

function handleSubmit() {
  if (!activeOrder.value) {
    message.warning('请先选择采购订单')
    return
  }
  const args = buildSubmitArgs()
  let res
  if (isEditableExisting.value && activePending.value?.id) {
    const saved = updatePurchasePriceChange(activePending.value.id, args)
    if (!saved.ok) {
      message.warning(saved.message)
      return
    }
    res = submitExistingPurchasePriceChange(activePending.value.id)
  } else {
    res = submitPurchasePriceChange({ ...args, asDraft: false })
  }
  if (!res.ok) {
    message.warning(res.message)
    return
  }
  message.success(res.message)
  emit('done')
  closeAfterSave()
}

function handleApprove() {
  const pending = activePending.value
  if (!pending?.id) {
    message.warning('未找到待审变更单')
    return
  }
  const res = approvePurchasePriceChange(pending.id)
  if (!res.ok) {
    message.warning(res.message)
    return
  }
  message.success(res.message)
  emit('done')
  closeAfterSave()
}

function handleReject() {
  const pending = activePending.value
  if (!pending?.id) {
    message.warning('未找到待审变更单')
    return
  }
  const res = rejectPurchasePriceChange(pending.id)
  if (!res.ok) {
    message.warning(res.message)
    return
  }
  message.success(res.message)
  emit('done')
  closeAfterSave()
}
</script>

<style lang="less" scoped>
.price-change-body {
  min-height: 120px;
}

.pick-order-block {
  margin-bottom: 16px;
  padding: 12px 16px;
  background: #fff;
  border: 1px solid #e5e6eb;
  border-radius: 8px;
}

.section-title {
  margin-bottom: 8px;
  font-size: 14px;
  font-weight: 600;
  color: #1f2329;
}

.field-tip {
  margin-top: 8px;
  font-size: 12px;
  color: rgba(0, 0, 0, 0.45);
}

.pending-alert {
  margin-bottom: 12px;
}

.modal-basic-card {
  margin-bottom: 12px;
  padding: 12px 16px;
  background: #fff;
  border: 1px solid var(--divider, #e5e6eb);
  border-radius: 8px;
}

.info-value {
  color: #1f2329;
  font-size: 14px;
}

.field-tip.warn {
  color: #d46b08;
}

.horizontal-form {
  width: 100%;

  :deep(.ant-form-item) {
    margin-bottom: 0;
  }
}

.table-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 8px;
}

.toolbar-left {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
}

.tax-toggle-btn {
  color: #1677ff;
  border-color: #91caff;
  background: #e6f4ff;
}

.tax-hint {
  font-size: 12px;
  color: rgba(0, 0, 0, 0.45);
}

.summary-bar {
  display: flex;
  flex-wrap: wrap;
  gap: 16px;
  margin-top: 12px;
  font-size: 13px;
  color: rgba(0, 0, 0, 0.85);
}

.hint {
  margin: 8px 0 0;
  font-size: 12px;
  color: rgba(0, 0, 0, 0.45);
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

.price-change-table {
  :deep(tr.line-cancelled > td) {
    color: rgba(0, 0, 0, 0.35);
    background: #fafafa;
  }
}
</style>
