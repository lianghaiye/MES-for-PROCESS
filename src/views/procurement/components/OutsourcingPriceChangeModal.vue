<template>
  <!-- 弹窗 / 整页双模式：pageMode 时用于外协变更管理发起与审核；contentOnly 嵌入详情页 -->
  <component
    :is="contentOnly ? 'div' : FormCreateShell"
    v-bind="shellBind"
    @cancel="handleCancel"
    @update:open="(val) => emit('update:open', val)"
  >
    <div class="price-change-body">
      <!-- 整页新建：未带订单且非编辑待审单时，先选外协订单 -->
      <div v-if="needPickOrder" class="pick-order-block">
        <div class="section-title">选择外协订单</div>
        <a-form layout="inline" class="horizontal-form">
          <a-form-item label="外协订单" required>
            <a-select
              v-model:value="pickedOrderId"
              show-search
              allow-clear
              placeholder="请选择外协订单"
              :options="orderSelectOptions"
              option-filter-prop="label"
              style="min-width: 420px"
              size="small"
              @change="onPickOrder"
            />
          </a-form-item>
        </a-form>
        <div class="field-tip">仅可对「进行中 / 已完成」且无待审变更单的外协订单发起变更。</div>
      </div>

      <template v-if="activeOrder">
        <a-alert
          v-if="isReview"
          type="warning"
          show-icon
          class="pending-alert"
          message="待审核：通过后将回写外协订单；已回货入库数量仍按当时入库单价，未回货部分按新单价执行。通过前不可收货/入库/结算。"
        />
        <a-alert
          v-else-if="readOnly && pendingChange"
          type="info"
          show-icon
          class="pending-alert"
          :message="`变更单状态：${pendingChange.status || '—'}；关联外协单 ${pendingChange.outsourcingOrderNo || '—'}。`"
        />

        <div class="modal-basic-card">
          <div class="section-title">基本信息</div>
          <a-form layout="inline" class="horizontal-form header-form">
            <a-row :gutter="[12, 8]" style="width: 100%">
              <a-col :span="8">
                <a-form-item label="外协单号">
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
                    :options="OUTSOURCING_PRICE_CHANGE_REASON_OPTIONS"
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
            <a-button
              v-if="!isLocked"
              type="primary"
              size="small"
              :disabled="!activeOrder"
              @click="openProductPicker"
            >
              选择产品
            </a-button>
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
          row-key="ooLineId"
          class="price-change-table"
          :columns="visibleColumns"
          :data-source="form.lines"
          :pagination="false"
          :row-class-name="lineRowClassName"
          :scroll="tableScroll"
        >
          <template #bodyCell="{ column, record }">
            <template v-if="column.key === 'productName'">
              <span>{{ record.productName || '—' }}</span>
              <a-tag v-if="record.isNewLine" color="blue" class="cancelled-tag">新增</a-tag>
              <a-tag v-if="record.cancelled" color="default" class="cancelled-tag">已取消</a-tag>
            </template>
            <template v-else-if="column.key === 'oldQty'">
              {{ formatNumber(record.oldQty) }}
            </template>
            <template v-else-if="column.key === 'newQty'">
              <a-tooltip
                v-if="!isLocked && !record.cancelled && isQtyLockedByFullReceipt(record)"
                title="已收/已入已等于外协数量，不可再改数量"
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
            <template v-else-if="column.key === 'oldPlanEndDate'">
              {{ record.oldPlanEndDate || '—' }}
            </template>
            <template v-else-if="column.key === 'newPlanEndDate'">
              <a-date-picker
                v-if="!isLocked && !record.cancelled"
                v-model:value="record.newPlanEndDate"
                value-format="YYYY-MM-DD"
                size="small"
                style="width: 100%"
              />
              <span v-else>{{ record.newPlanEndDate || '—' }}</span>
            </template>
            <template v-else-if="column.key === 'oldSourceProcessName'">
              {{ record.oldSourceProcessName || record.oldSourceProcessCode || '—' }}
            </template>
            <template v-else-if="column.key === 'newSourceProcessName'">
              <a-select
                v-if="!isLocked && !record.cancelled"
                v-model:value="record.newSourceProcessId"
                size="small"
                style="width: 100%"
                :options="processOpts"
                placeholder="工序"
                @change="(v) => onProcessChange(record, v)"
              />
              <span v-else>{{ record.newSourceProcessName || '—' }}</span>
            </template>
            <template v-else-if="isMoneyKey(column.key)">
              {{ formatOutsourcingPriceChangeAbsMoney(record[column.key]) }}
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
                size="small"
                @change="() => onPriceChange(record)"
              />
              <span v-else>{{
                formatOutsourcingPriceChangeAbsMoney(record.newUnitPriceExTax)
              }}</span>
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
                size="small"
                @change="() => onPriceChange(record)"
              />
              <span v-else>{{
                formatOutsourcingPriceChangeAbsMoney(record.newUnitPriceInTax)
              }}</span>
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
            <template v-else-if="column.key === 'billingMethod'">
              <a-select
                v-if="!isLocked && !record.cancelled"
                v-model:value="record.billingMethod"
                size="small"
                style="width: 100%"
                :options="billingOpts"
                placeholder="请选择"
                @change="() => onPriceChange(record)"
              />
              <span v-else>{{ record.billingMethod || '—' }}</span>
            </template>
            <template v-else-if="column.key === 'taxRate'">
              {{
                record.taxRate != null && record.taxRate !== '' ? formatNumber(record.taxRate) : '—'
              }}
            </template>
            <template v-else-if="column.key === 'action'">
              <template v-if="isLocked">
                <a-tag v-if="record.isNewLine" color="blue">新增</a-tag>
                <a-tag v-else-if="record.cancelled" color="default">已取消</a-tag>
                <span v-else>—</span>
              </template>
              <a-space v-else :size="0">
                <a-button
                  type="link"
                  size="small"
                  :disabled="record.cancelled"
                  @click="copyLine(record)"
                >
                  复制
                </a-button>
                <a-button
                  v-if="record.isNewLine"
                  type="link"
                  size="small"
                  danger
                  @click="removeNewLine(record)"
                >
                  删除
                </a-button>
                <a-button
                  v-else-if="record.cancelled"
                  type="link"
                  size="small"
                  @click="toggleCancelLine(record)"
                >
                  恢复
                </a-button>
                <a-tooltip
                  v-else-if="!canCancelOutsourcingPriceChangeLine(record)"
                  title="该明细已生成收货单或入库单，无法取消行"
                >
                  <a-button type="link" size="small" disabled>取消行</a-button>
                </a-tooltip>
                <a-button v-else type="link" size="small" danger @click="toggleCancelLine(record)">
                  取消行
                </a-button>
              </a-space>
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
              {{ formatOutsourcingPriceChangeAbsMoney(summary.oldAmountExTax) }}</span
            >
          </template>
          <template v-if="showInTaxColumns">
            <span
              >原行金额（含税）
              {{ formatOutsourcingPriceChangeAbsMoney(summary.oldAmountInTax) }}</span
            >
          </template>
          <template v-if="showExTaxColumns">
            <span
              >变更后（不含税）
              {{ formatOutsourcingPriceChangeAbsMoney(summary.newAmountExTax) }}</span
            >
          </template>
          <template v-if="showInTaxColumns">
            <span
              >变更后（含税）
              {{ formatOutsourcingPriceChangeAbsMoney(summary.newAmountInTax) }}</span
            >
          </template>
          <span v-if="showExTaxColumns" :class="deltaClass(summary.deltaAmountExTax)">
            差额（不含税） {{ formatOutsourcingPriceChangeMoney(summary.deltaAmountExTax) }}
          </span>
          <span v-if="showInTaxColumns" :class="deltaClass(summary.deltaAmountInTax)">
            差额（含税） {{ formatOutsourcingPriceChangeMoney(summary.deltaAmountInTax) }}
          </span>
          <span>已改 {{ summary.changedCount }} 行</span>
          <span v-if="supplierChangedPreview">已换供应商</span>
        </div>
        <p class="hint">
          可「选择产品」新增明细，或「复制」已有行再改数量、交期、单价、工序和计价方式。新增行可直接删除。「取消行」保留履历。新数量须
          ≥
          已收/已入；已收/已入已等于外协数量时新数量置灰不可改。整单换供应商须无任何收货/入库。通过后头部计划完成日
          = 未取消行最晚交期。
        </p>
      </template>
    </div>

    <SelectBomMaterialModal
      v-model:open="productPickerOpen"
      title="添加产品"
      :multiple="true"
      picker-default-item-type="产品"
      :include-spu-templates="false"
      hide-material-drawing
      @selected="onProductsSelected"
    />

    <template v-if="!contentOnly" #footer>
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
  </component>
</template>

<script>
export default { name: 'OutsourcingPriceChangeModal' }
</script>

<script setup>
import { computed, reactive, ref, watch } from 'vue'
import { message } from 'ant-design-vue'
import { formatNumber, inputNumberFormatter, inputNumberParser } from '@/utils/numberFormat'
import FormCreateShell from '@/components/FormCreateShell.vue'
import { useFormCreateModal } from '@/composables/useFormCreateModal'
import SelectBomMaterialModal from '@/views/product-process/components/SelectBomMaterialModal.vue'
import { resolveReturnUnitDefaults } from '@/utils/purchaseReturnLine'
import { getAllSupplierOptions } from '@/utils/supplierSelect'
import {
  OUTSOURCING_PRICE_CHANGE_REASON_OPTIONS,
  OUTSOURCING_PRICE_CHANGE_STATUS,
  buildOutsourcingPriceChangeDraftLines,
  buildOutsourcingPriceChangeNewLine,
  canCancelOutsourcingPriceChangeLine,
  copyOutsourcingPriceChangeDraftLine,
  formatOutsourcingPriceChangeAbsMoney,
  formatOutsourcingPriceChangeMoney,
  isOutsourcingPriceChangeSupplierChanged,
  normalizeOutsourcingPriceChangeLine,
  outsourcingOrderHasAnyReceiptOrInbound,
  recalcOutsourcingPriceChangeLine,
  resolveOutsourcingPriceChangeSupplierFields,
  summarizeOutsourcingPriceChangeLines,
} from '@/utils/outsourcingPriceChange'
import {
  approveOutsourcingPriceChange,
  canApplyOutsourcingPriceChange,
  getBlockingOutsourcingPriceChange,
  rejectOutsourcingPriceChange,
  resolveOutsourcingOrderChangeStatus,
  submitExistingOutsourcingPriceChange,
  submitOutsourcingPriceChange,
  updateOutsourcingPriceChange,
} from '@/store/outsourcingPriceChangeStore'
import { getOutsourcingOrderById, outsourcingOrderState } from '@/store/outsourcingOrderStore'
import { outsourcingBillingMethodOptions } from '@/mock/outsourcingOrders'

const billingOpts = outsourcingBillingMethodOptions.map((v) => ({ label: v, value: v }))
const supplierOpts = getAllSupplierOptions()

/** 工序下拉候选项（演示 + 行上已有工序） */
const DEMO_PROCESS_OPTS = [
  { id: 'route-machining-step-3', code: 'OP-JG-03', name: '机加工' },
  { id: 'route-weld-step-2', code: 'OP-HJ-02', name: '焊接' },
  { id: 'route-assembly-step-5', code: 'OP-ZP-05', name: '装配' },
]

const props = defineProps({
  open: { type: Boolean, default: false },
  /** 整页模式：外协变更管理四页复用 */
  pageMode: { type: Boolean, default: false },
  /** 详情 Tab 内嵌：不重复页头 */
  contentOnly: { type: Boolean, default: false },
  listPath: { type: String, default: '/procurement/outsourcing-order-changes' },
  outsourcingOrder: { type: Object, default: null },
  pendingChange: { type: Object, default: null },
  /** 新建页预选外协订单 id */
  initialOutsourcingOrderId: { type: String, default: '' },
  /** 变更单独立详情：只读，不跳外协订单 */
  readOnly: { type: Boolean, default: false },
})

const emit = defineEmits(['update:open', 'done'])

const pickedOrderId = ref(undefined)
const pickedOrder = ref(null)

const activeOrder = computed(() => props.outsourcingOrder || pickedOrder.value)
const activePending = computed(() => props.pendingChange || null)
const isReview = computed(
  () => !props.readOnly && activePending.value?.status === OUTSOURCING_PRICE_CHANGE_STATUS.PENDING,
)
/** 审核页或详情页：字段不可编辑 */
const isLocked = computed(() => props.readOnly || isReview.value)
const isEditableExisting = computed(
  () =>
    !props.readOnly &&
    (activePending.value?.status === OUTSOURCING_PRICE_CHANGE_STATUS.DRAFT ||
      activePending.value?.status === OUTSOURCING_PRICE_CHANGE_STATUS.REJECTED),
)
const isRejectedExisting = computed(
  () => activePending.value?.status === OUTSOURCING_PRICE_CHANGE_STATUS.REJECTED,
)
/** 整页发起变更且未带入订单、非编辑待审单时展示选单区 */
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

/** 详情内嵌用普通 div，避免再套一层整页壳 */
const shellBind = computed(() => {
  if (props.contentOnly) return { class: 'price-change-detail-embed' }
  return {
    pageMode: props.pageMode,
    open: props.open,
    title: shellTitle.value,
    width: '96%',
    maskClosable: false,
    destroyOnClose: true,
    class: 'price-change-form-shell',
  }
})

const productPickerOpen = ref(false)

/** 可选外协单：进行中/已完成；有草稿/待审占用则 disabled */
const orderSelectOptions = computed(() => {
  void outsourcingOrderState.orders
  return (outsourcingOrderState.orders || [])
    .filter((o) => canApplyOutsourcingPriceChange(o))
    .map((o) => {
      const changeStatus = resolveOutsourcingOrderChangeStatus(o.id)
      const blocked = Boolean(getBlockingOutsourcingPriceChange(o.id))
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
  return resolveOutsourcingPriceChangeSupplierFields(activeOrder.value || {})
})

const supplierChangeBlocked = computed(() =>
  outsourcingOrderHasAnyReceiptOrInbound(activeOrder.value || {}),
)

const supplierChangedPreview = computed(() =>
  isOutsourcingPriceChangeSupplierChanged({
    oldSupplierId: supplierSnapshot.value.oldSupplierId,
    newSupplierId: form.newSupplierId,
  }),
)

const processOpts = computed(() => {
  const map = new Map()
  DEMO_PROCESS_OPTS.forEach((p) => {
    map.set(p.id, { value: p.id, label: p.name, meta: p })
  })
  for (const row of form.lines) {
    for (const prefix of ['old', 'new']) {
      const id = row[`${prefix}SourceProcessId`]
      const name = row[`${prefix}SourceProcessName`]
      if (!id && !name) continue
      const key = id || name
      map.set(key, {
        value: id || name,
        label: name || id,
        meta: {
          id: id || '',
          code: row[`${prefix}SourceProcessCode`] || '',
          name: name || '',
        },
      })
    }
  }
  return [...map.values()]
})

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
    width: 160,
    ellipsis: true,
    fixed: 'left',
  },
  { title: '物料编码', dataIndex: 'productCode', width: 116, ellipsis: true },
  { title: '原数量', key: 'oldQty', width: 80, align: 'right' },
  { title: '新数量', key: 'newQty', width: 96, align: 'right' },
  { title: '已收/已入', key: 'receivedOrInboundQty', width: 88, align: 'right' },
  { title: '原交期', key: 'oldPlanEndDate', width: 104 },
  { title: '新交期', key: 'newPlanEndDate', width: 124 },
  { title: '原工序', key: 'oldSourceProcessName', width: 96, ellipsis: true },
  { title: '新工序', key: 'newSourceProcessName', width: 110 },
  { title: '计费方式', key: 'billingMethod', width: 100 },
  { title: '单位', dataIndex: 'unit', width: 60 },
  { title: '税率(%)', key: 'taxRate', width: 72, align: 'right' },
  { title: '原单价（不含税）', key: 'oldUnitPriceExTax', width: 118, align: 'right' },
  { title: '原单价（含税）', key: 'oldUnitPriceInTax', width: 108, align: 'right' },
  { title: '原金额（不含税）', key: 'oldAmountExTax', width: 118, align: 'right' },
  { title: '原金额（含税）', key: 'oldAmountInTax', width: 108, align: 'right' },
  { title: '新单价（不含税）', key: 'newUnitPriceExTax', width: 126, align: 'right' },
  { title: '新单价（含税）', key: 'newUnitPriceInTax', width: 116, align: 'right' },
  { title: '新金额（不含税）', key: 'newAmountExTax', width: 118, align: 'right' },
  { title: '新金额（含税）', key: 'newAmountInTax', width: 108, align: 'right' },
  { title: '差额（不含税）', key: 'deltaAmountExTax', width: 112, align: 'right' },
  { title: '差额（含税）', key: 'deltaAmountInTax', width: 104, align: 'right' },
  { title: '操作', key: 'action', width: 148, align: 'center', fixed: 'right' },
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

const tableScroll = computed(() => {
  if (props.contentOnly) return { x: tableScrollX.value }
  return {
    x: tableScrollX.value,
    y: props.pageMode ? 'calc(100vh - 360px)' : 'calc(100vh - 480px)',
  }
})

const summary = computed(() => summarizeOutsourcingPriceChangeLines(form.lines))

function normalizeFormLines(rows) {
  return (rows || []).map((row) => normalizeOutsourcingPriceChangeLine(row, taxModeExcluding.value))
}

function lineRowClassName(record) {
  return record.cancelled ? 'line-cancelled' : ''
}

/** 从外协订单初始化空白变更表单 */
function loadFromOrder(order) {
  form.reasonType = undefined
  form.reason = ''
  form.newSupplierId = undefined
  taxModeExcluding.value = true
  form.lines = normalizeFormLines(buildOutsourcingPriceChangeDraftLines(order))
}

/** 从草稿/待审/驳回单回填 */
function loadFromPending(pending) {
  form.reasonType = pending.reasonType
  form.reason = pending.reason || ''
  form.newSupplierId = pending.newSupplierId || undefined
  taxModeExcluding.value = pending.taxModeExcluding !== false
  form.lines = normalizeFormLines(pending.lines || [])
}

/** 选单后加载订单明细 */
function onPickOrder(id) {
  const order = getOutsourcingOrderById(id)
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
    props.outsourcingOrder?.id,
    props.pendingChange?.id,
    props.initialOutsourcingOrderId,
  ],
  () => {
    if (!props.pageMode && !props.open) return
    columnDisplayMode.value = 'all'
    if (props.pendingChange) {
      pickedOrderId.value = props.pendingChange.outsourcingOrderId
      pickedOrder.value = getOutsourcingOrderById(props.pendingChange.outsourcingOrderId)
      loadFromPending(props.pendingChange)
      return
    }
    if (!props.outsourcingOrder && !props.pendingChange) {
      pickedOrder.value = null
      form.lines = []
      form.reasonType = undefined
      form.reason = ''
      if (props.initialOutsourcingOrderId) {
        pickedOrderId.value = props.initialOutsourcingOrderId
        onPickOrder(props.initialOutsourcingOrderId)
      } else {
        pickedOrderId.value = undefined
      }
      return
    }
    if (props.outsourcingOrder) {
      pickedOrderId.value = props.outsourcingOrder.id
      pickedOrder.value = props.outsourcingOrder
      loadFromOrder(props.outsourcingOrder)
    }
  },
  { immediate: true },
)

/** 已收/已入已达原外协数量时，新数量锁定不可改 */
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
  recalcOutsourcingPriceChangeLine(record, {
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

function onProcessChange(record, processId) {
  const hit = processOpts.value.find((o) => o.value === processId)
  const meta = hit?.meta || {}
  record.newSourceProcessId = meta.id || processId || ''
  record.newSourceProcessCode = meta.code || ''
  record.newSourceProcessName = meta.name || hit?.label || ''
}

function toggleCancelLine(record) {
  if (record.cancelled) {
    record.cancelled = false
    if (!record.oldCancelled) {
      record.newQty = record.oldQty
      record.newPlanQty = record.oldPlanQty
    }
    onPriceChange(record)
    return
  }
  if (!canCancelOutsourcingPriceChangeLine(record)) {
    message.warning('该明细已生成收货单或入库单，无法取消行')
    return
  }
  record.cancelled = true
  onPriceChange(record)
  message.info('已标记取消行：该物料不再外协，明细仍保留在订单履历，审核通过后生效。')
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

function openProductPicker() {
  if (!activeOrder.value) {
    message.warning('请先选择外协订单')
    return
  }
  productPickerOpen.value = true
}

function mapPickerToChangeDraft(payload) {
  const order = activeOrder.value
  const code = payload.code || payload.productCode || ''
  const units = resolveReturnUnitDefaults(code, payload)
  return buildOutsourcingPriceChangeNewLine({
    productId: payload.id || '',
    productCode: code,
    productName: payload.name || payload.productName || '',
    specModel: payload.specModel || '',
    material: payload.material || '',
    unit: units.defaultUnit || '个',
    purchaseUnit: units.purchaseUnit || '',
    inventoryUnit: units.inventoryUnit || '',
    unitOptions: units.unitOptions || [],
    shipWarehouse: order?.shipWarehouse || '',
    taxRate: Number(payload.inputTaxRate ?? 13),
    newUnitPriceExTax: Number(payload.unitPrice) || 0,
    newQty: 1,
    billingMethod: '按件数',
    newPlanEndDate: String(order?.planEndDate || order?.planDate || '').slice(0, 10),
    newSourceProcessId: order?.sourceProcessId || '',
    newSourceProcessCode: order?.sourceProcessCode || '',
    newSourceProcessName: order?.sourceProcessName || '',
  })
}

function onProductsSelected(rows) {
  const list = (Array.isArray(rows) ? rows : [rows]).filter((row) => row && row.pickType !== 'spu')
  if (!list.length) {
    message.warning('请选择产品')
    return
  }
  let added = 0
  list.forEach((payload) => {
    const code = payload.code || ''
    if (!code) return
    if (form.lines.some((line) => line.isNewLine && line.productCode === code && !line.cancelled)) {
      return
    }
    form.lines.push(normalizeOutsourcingPriceChangeLine(mapPickerToChangeDraft(payload)))
    added += 1
  })
  if (!added) {
    message.info('所选产品已在本次变更的新增明细中，未重复添加')
    return
  }
  message.success(`已新增 ${added} 行明细`)
}

function copyLine(record) {
  if (!record || record.cancelled) return
  const draft = copyOutsourcingPriceChangeDraftLine(record)
  if (!draft) return
  const idx = form.lines.findIndex((row) => row.ooLineId === record.ooLineId)
  if (idx >= 0) form.lines.splice(idx + 1, 0, draft)
  else form.lines.push(draft)
  message.success(`已复制「${draft.productName || draft.productCode || '明细'}」为新增行`)
}

function removeNewLine(record) {
  if (!record?.isNewLine) return
  const idx = form.lines.findIndex((row) => row.ooLineId === record.ooLineId)
  if (idx >= 0) form.lines.splice(idx, 1)
}

function buildSubmitArgs() {
  return {
    outsourcingOrder: activeOrder.value,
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
    message.warning('请先选择外协订单')
    return
  }
  const args = buildSubmitArgs()
  let res
  if (isEditableExisting.value && activePending.value?.id) {
    res = updateOutsourcingPriceChange(activePending.value.id, args)
  } else {
    res = submitOutsourcingPriceChange({ ...args, asDraft: true })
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
    message.warning('请先选择外协订单')
    return
  }
  const args = buildSubmitArgs()
  let res
  if (isEditableExisting.value && activePending.value?.id) {
    const saved = updateOutsourcingPriceChange(activePending.value.id, args)
    if (!saved.ok) {
      message.warning(saved.message)
      return
    }
    res = submitExistingOutsourcingPriceChange(activePending.value.id)
  } else {
    res = submitOutsourcingPriceChange({ ...args, asDraft: false })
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
  const res = approveOutsourcingPriceChange(pending.id)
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
  const res = rejectOutsourcingPriceChange(pending.id)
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

  &.warn {
    color: #d46b08;
  }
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
