<template>
  <a-modal
    :open="open"
    :title="modalTitle"
    :width="modalWidth"
    :mask-closable="false"
    :confirm-loading="submitting"
    destroy-on-close
    wrap-class-name="payment-register-modal-wrap"
    @cancel="handleCancel"
  >
    <div class="modal-basic-card">
      <div class="section-title">基本信息</div>
      <a-form layout="inline" class="header-form horizontal-form">
        <a-row :gutter="[12, 8]" style="width: 100%">
          <a-col :span="8">
            <a-form-item label="挂接对象" required>
              <a-radio-group
                v-model:value="form.linkType"
                :options="paymentLinkTypeOptions"
                :disabled="targetLocked"
                size="small"
                @change="onLinkTypeChange"
              />
            </a-form-item>
          </a-col>
          <a-col :span="8">
            <a-form-item v-if="form.linkType === PAYMENT_LINK_TYPE.CONTRACT" label="合同" required>
              <a-select
                v-model:value="form.contractNo"
                show-search
                :options="contractOpts"
                placeholder="选择合同"
                size="small"
                style="width: 100%"
                :disabled="targetLocked"
                @change="onContractChange"
              />
            </a-form-item>
            <a-form-item v-else label="销售订单" required>
              <a-select
                v-model:value="form.salesOrderNo"
                show-search
                :options="orderOpts"
                placeholder="选择销售订单"
                size="small"
                style="width: 100%"
                :disabled="targetLocked"
                @change="onOrderChange"
              />
            </a-form-item>
          </a-col>
          <a-col :span="8">
            <a-form-item label="回款节点" :required="form.linkType === PAYMENT_LINK_TYPE.CONTRACT">
              <a-select
                v-model:value="form.nodeName"
                allow-clear
                :options="nodeOpts"
                :placeholder="
                  form.linkType === PAYMENT_LINK_TYPE.SALES_ORDER
                    ? '选填，可不指定节点'
                    : '请选择节点'
                "
                size="small"
                style="width: 100%"
                :disabled="nodeLocked"
                @change="onNodeChange"
              />
            </a-form-item>
          </a-col>
        </a-row>
      </a-form>
    </div>

    <div v-if="summaryCards" class="node-summary">
      <div class="node-summary-item">
        <div class="node-summary-label">计划节点</div>
        <div class="node-summary-value">{{ summaryCards.nodeLabel }}</div>
      </div>
      <div class="node-summary-item">
        <div class="node-summary-label">计划金额</div>
        <div class="node-summary-value">¥ {{ formatMoney(summaryCards.planAmount) }}</div>
      </div>
      <div class="node-summary-item">
        <div class="node-summary-label">已回</div>
        <div class="node-summary-value">¥ {{ formatMoney(summaryCards.paid) }}</div>
      </div>
      <div class="node-summary-item">
        <div class="node-summary-label">待收</div>
        <div class="node-summary-value accent">¥ {{ formatMoney(summaryCards.unpaid) }}</div>
      </div>
      <div class="node-summary-item">
        <div class="node-summary-label">已开票</div>
        <div class="node-summary-value">¥ {{ formatMoney(summaryCards.invoiced) }}</div>
      </div>
      <div class="node-summary-item">
        <div class="node-summary-label">待开票</div>
        <div class="node-summary-value accent">¥ {{ formatMoney(summaryCards.remainInvoice) }}</div>
      </div>
    </div>

    <a-form layout="inline" class="header-form horizontal-form register-content-form">
      <a-row :gutter="[12, 8]" style="width: 100%">
        <a-col :span="10">
          <a-form-item label="登记内容" required>
            <a-checkbox :checked="includePayment" @change="onTogglePayment">登记回款</a-checkbox>
            <a-checkbox :checked="includeInvoice" @change="onToggleInvoice">登记开票</a-checkbox>
          </a-form-item>
        </a-col>
        <a-col v-if="showHangMode" :span="14">
          <a-form-item label="回款挂接" required>
            <a-radio-group
              v-if="form.linkType === PAYMENT_LINK_TYPE.CONTRACT"
              v-model:value="form.contractAllocMode"
              size="small"
              @change="onContractAllocModeChange"
            >
              <a-radio value="contract">挂合同</a-radio>
              <a-radio value="order">挂销售订单</a-radio>
              <a-radio value="delivery">挂发货单</a-radio>
            </a-radio-group>
            <a-radio-group
              v-else
              v-model:value="form.contractAllocMode"
              size="small"
              @change="onContractAllocModeChange"
            >
              <a-radio value="order">挂订单</a-radio>
              <a-radio value="delivery">挂发货单</a-radio>
            </a-radio-group>
          </a-form-item>
        </a-col>
      </a-row>
    </a-form>

    <div v-if="showContractPaymentFields" class="modal-basic-card">
      <div class="section-title">回款</div>
      <a-form layout="inline" class="header-form horizontal-form">
        <a-row :gutter="[12, 8]" style="width: 100%">
          <a-col :span="8">
            <a-form-item label="回款金额" required>
              <a-input-number
                v-model:value="form.amount"
                :min="0.01"
                :precision="2"
                size="small"
                style="width: 100%"
              />
            </a-form-item>
          </a-col>
          <a-col :span="8">
            <a-form-item label="回款方式">
              <a-select
                v-model:value="form.paymentMethod"
                allow-clear
                placeholder="请选择"
                :options="paymentMethodOptions"
                size="small"
                style="width: 100%"
              />
            </a-form-item>
          </a-col>
          <a-col :span="8">
            <a-form-item label="到账日期">
              <a-date-picker v-model:value="form.receivedAt" size="small" style="width: 100%" />
            </a-form-item>
          </a-col>
          <a-col :span="24">
            <a-form-item label="备注" class="remark-item">
              <a-input
                v-model:value="form.paymentRemark"
                allow-clear
                placeholder="选填"
                size="small"
              />
            </a-form-item>
          </a-col>
        </a-row>
      </a-form>
    </div>

    <div
      v-if="
        (includePayment || includeInvoice) &&
        form.linkType === PAYMENT_LINK_TYPE.CONTRACT &&
        form.contractNo &&
        form.contractAllocMode !== 'contract'
      "
      class="order-alloc-wrap modal-basic-card"
    >
      <PaymentLinkedOrderAllocPanel
        v-if="form.contractAllocMode === 'order' || form.contractAllocMode === 'delivery'"
        v-model="form.orderAllocs"
        :contract-no="form.contractNo"
        :payment-amount="form.contractAllocMode === 'order' ? null : form.amount"
        :preferred-customer-name="registerContractCustomer"
        :show-alloc="includePayment && form.contractAllocMode !== 'delivery'"
      />
      <PaymentContractDeliveryPanel
        v-if="form.contractAllocMode === 'delivery'"
        v-model="form.deliveryAllocs"
        :orders="form.orderAllocs"
        :customer-name="registerContractCustomer"
        :show-alloc="includePayment"
        @ensure-orders="onEnsureOrdersFromDeliveries"
      />
    </div>

    <div
      v-if="
        (includePayment || includeInvoice) &&
        form.linkType === PAYMENT_LINK_TYPE.SALES_ORDER &&
        form.salesOrderNo &&
        form.contractAllocMode === 'delivery'
      "
      class="order-alloc-wrap modal-basic-card"
    >
      <PaymentOrderDeliveryPanel
        v-model="form.deliveryAllocs"
        :sales-order-no="form.salesOrderNo"
        :customer-name="planSummary?.customerName || ''"
        :show-alloc="includePayment"
      />
    </div>

    <div v-if="includeInvoice" class="invoice-list">
      <div v-for="(inv, index) in form.invoices" :key="inv.key" class="modal-basic-card">
        <div class="invoice-card-head">
          <div class="section-title">
            {{ form.invoices.length > 1 ? `开票 ${index + 1}` : '开票' }}
          </div>
          <a-button
            v-if="form.invoices.length > 1"
            type="link"
            size="small"
            @click="removeInvoice(index)"
          >
            删除
          </a-button>
        </div>
        <a-form layout="inline" class="header-form horizontal-form">
          <a-row :gutter="[12, 8]" style="width: 100%">
            <a-col :span="8">
              <a-form-item label="开票金额">
                <a-input-number
                  v-model:value="inv.amount"
                  :min="0"
                  :precision="2"
                  size="small"
                  style="width: 100%"
                  placeholder="金额或发票号至少填一项"
                  @change="() => onInvoiceAmountOrRateChange(inv)"
                />
              </a-form-item>
            </a-col>
            <a-col :span="8">
              <a-form-item label="发票号码">
                <a-input
                  v-model:value="inv.invoiceNo"
                  allow-clear
                  placeholder="请输入发票号码"
                  size="small"
                />
              </a-form-item>
            </a-col>
            <a-col :span="8">
              <a-form-item label="开票日期">
                <a-date-picker v-model:value="inv.invoiceDate" size="small" style="width: 100%" />
              </a-form-item>
            </a-col>
            <a-col :span="8">
              <a-form-item label="税率">
                <a-input-number
                  v-model:value="inv.taxRate"
                  :min="0"
                  :max="100"
                  :precision="2"
                  size="small"
                  style="width: 100%"
                  placeholder="选填"
                  addon-after="%"
                  @change="() => onInvoiceAmountOrRateChange(inv)"
                />
              </a-form-item>
            </a-col>
            <a-col :span="8">
              <a-form-item label="税额">
                <a-input-number
                  v-model:value="inv.taxAmount"
                  :min="0"
                  :precision="2"
                  size="small"
                  style="width: 100%"
                  placeholder="选填"
                  @change="inv.taxEdited = true"
                />
              </a-form-item>
            </a-col>
            <a-col v-if="showInvoiceOrderCover" :span="12">
              <a-form-item label="覆盖订单">
                <a-select
                  v-model:value="inv.salesOrderNos"
                  class="cover-select"
                  mode="multiple"
                  allow-clear
                  size="small"
                  style="width: 100%"
                  placeholder="选择销售订单"
                  option-label-prop="value"
                  :max-tag-count="2"
                  :max-tag-placeholder="coverTagPlaceholder"
                  :options="invoiceOrderOptions"
                  @change="() => onInvoiceOrdersChange(inv)"
                >
                  <template #option="{ label }">
                    <span :title="label">{{ label }}</span>
                  </template>
                </a-select>
              </a-form-item>
            </a-col>
            <a-col v-if="showInvoiceDeliveryCover" :span="12">
              <a-form-item label="覆盖发货单">
                <a-select
                  v-model:value="inv.deliveryCodes"
                  class="cover-select"
                  mode="multiple"
                  allow-clear
                  size="small"
                  style="width: 100%"
                  placeholder="选择发货单"
                  option-label-prop="value"
                  :max-tag-count="2"
                  :max-tag-placeholder="coverTagPlaceholder"
                  :options="invoiceDeliveryOptions(inv)"
                >
                  <template #option="{ label }">
                    <span :title="label">{{ label }}</span>
                  </template>
                </a-select>
              </a-form-item>
            </a-col>
            <a-col :span="24">
              <a-form-item label="备注" class="remark-item">
                <a-input v-model:value="inv.remark" allow-clear placeholder="选填" size="small" />
              </a-form-item>
            </a-col>
          </a-row>
        </a-form>
      </div>
      <a-button type="link" size="small" class="add-invoice-btn" @click="addInvoice">
        再加一张发票
      </a-button>
    </div>

    <template #footer>
      <a-button @click="handleCancel">取消</a-button>
      <a-button type="primary" :loading="submitting" @click="handleOk">登记</a-button>
    </template>
  </a-modal>
</template>

<script setup>
import { computed, reactive, ref, watch } from 'vue'
import dayjs from 'dayjs'
import { Modal, message } from 'ant-design-vue'
import {
  CONTRACT_CASH_DIRECTION,
  CONTRACT_STATUS,
  CONTRACT_TYPE,
  PAYMENT_LINK_TYPE,
  paymentLinkTypeOptions,
  paymentMethodOptions,
} from '@/constants/salesContract'
import {
  buildContractPaymentSummary,
  buildSalesOrderPaymentSummary,
  salesPaymentState,
} from '@/store/salesPaymentStore'
import {
  getOrdersLinkedToContract,
  getSalesContractByNo,
  salesContractState,
} from '@/store/salesContractStore'
import { findSalesOrderByOrderNo, salesOrderState } from '@/store/salesOrderStore'
import { getPresetPaymentNodes } from '@/store/contractPaymentNodePresetStore'
import { getOrderPresetPaymentNodes } from '@/store/salesOrderPaymentNodePresetStore'
import PaymentLinkedOrderAllocPanel from './PaymentLinkedOrderAllocPanel.vue'
import PaymentContractDeliveryPanel from './PaymentContractDeliveryPanel.vue'
import PaymentOrderDeliveryPanel from './PaymentOrderDeliveryPanel.vue'
import { savePaymentAndInvoice } from '@/utils/paymentRegisterSave'
import { buildPaymentOrderAllocRow, sumAllocAmounts } from '@/utils/paymentOrderAlloc'
import {
  buildDeliveryAllocRowsForSalesOrder,
  sumDeliveryAllocAmounts,
} from '@/utils/paymentDeliveryAlloc'

defineOptions({ name: 'PaymentRegisterModal' })

const props = defineProps({
  open: { type: Boolean, default: false },
  summary: { type: Object, default: null },
  node: { type: Object, default: null },
  preferOrderTab: { type: Boolean, default: false },
  lockTarget: { type: Boolean, default: false },
  /** 用于默认节点：payment 优先未回节点，invoice 优先待开票节点 */
  intent: { type: String, default: 'payment' },
})

const emit = defineEmits(['update:open', 'saved'])

const DEFAULT_TAX_RATE = 13
const modalWidth = '90vw'

const includePayment = ref(true)
const includeInvoice = ref(true)
const submitting = ref(false)
const baseline = ref('')

const form = reactive({
  linkType: PAYMENT_LINK_TYPE.CONTRACT,
  contractNo: undefined,
  salesOrderNo: undefined,
  nodeName: undefined,
  amount: null,
  paymentMethod: undefined,
  receivedAt: dayjs(),
  paymentRemark: '',
  orderAllocs: [],
  deliveryAllocs: [],
  contractAllocMode: 'contract',
  invoices: [],
})

const showHangMode = computed(() => {
  if (form.linkType === PAYMENT_LINK_TYPE.CONTRACT) return Boolean(form.contractNo)
  return Boolean(form.salesOrderNo)
})

const showContractPaymentFields = computed(() => {
  if (!includePayment.value) return false
  if (form.linkType === PAYMENT_LINK_TYPE.SALES_ORDER) return form.contractAllocMode !== 'delivery'
  if (form.linkType !== PAYMENT_LINK_TYPE.CONTRACT) return true
  return form.contractAllocMode === 'contract'
})

const showInvoiceOrderCover = computed(
  () =>
    form.linkType === PAYMENT_LINK_TYPE.CONTRACT &&
    (form.contractAllocMode === 'order' || form.contractAllocMode === 'delivery'),
)

const showInvoiceDeliveryCover = computed(() => form.contractAllocMode === 'delivery')

function coverTagPlaceholder(omitted) {
  return `+${(omitted || []).length}`
}

const invoiceOrderOptions = computed(() => {
  const nos = new Set()
  if (form.linkType === PAYMENT_LINK_TYPE.SALES_ORDER && form.salesOrderNo) {
    nos.add(form.salesOrderNo)
  }
  if (form.contractNo) {
    getOrdersLinkedToContract(form.contractNo).forEach((order) => {
      if (order?.orderNo) nos.add(order.orderNo)
    })
  }
  ;(form.orderAllocs || []).forEach((row) => {
    if (row?.orderNo) nos.add(row.orderNo)
  })
  return [...nos].map((orderNo) => {
    const order = findSalesOrderByOrderNo(orderNo)
    return {
      label: order?.customerName ? `${orderNo} · ${order.customerName}` : orderNo,
      value: orderNo,
    }
  })
})

const targetLocked = computed(() => Boolean(props.lockTarget && props.summary))
const nodeLocked = computed(() => Boolean(props.node?.name))

const modalTitle = computed(() => {
  if (includePayment.value && includeInvoice.value) return '登记回款与开票'
  if (includeInvoice.value) return '登记开票'
  return '登记回款'
})

const contractOpts = computed(() =>
  salesContractState.contracts
    .filter((c) => c.status === CONTRACT_STATUS.ACTIVE || c.status === CONTRACT_STATUS.COMPLETED)
    .map((c) => ({
      label: `${c.contractNo} · ${c.customerName || ''}`,
      value: c.contractNo,
    })),
)

const orderOpts = computed(() =>
  salesOrderState.orders.map((o) => ({
    label: `${o.orderNo} · ${o.customerName || ''}`,
    value: o.orderNo,
  })),
)

const registerContractCustomer = computed(() => {
  if (!form.contractNo) return ''
  return getSalesContractByNo(form.contractNo)?.customerName || ''
})

const planSummary = computed(() => {
  void salesPaymentState.payments
  void salesPaymentState.plans
  void salesPaymentState.invoices
  if (props.summary?.planRows?.length && targetLocked.value) return props.summary
  if (form.linkType === PAYMENT_LINK_TYPE.CONTRACT && form.contractNo) {
    const c = getSalesContractByNo(form.contractNo)
    return c ? buildContractPaymentSummary(c) : props.summary
  }
  if (form.linkType === PAYMENT_LINK_TYPE.SALES_ORDER && form.salesOrderNo) {
    const o = findSalesOrderByOrderNo(form.salesOrderNo)
    return o ? buildSalesOrderPaymentSummary(o) : props.summary
  }
  return props.summary
})

const activeNode = computed(() => {
  if (props.node) return props.node
  const rows = planSummary.value?.planRows || []
  return rows.find((n) => n.name === form.nodeName) || null
})

function nodeSelectOptions(nodes = []) {
  const seen = new Set()
  return (nodes || [])
    .map((n) => String(n?.name || n || '').trim())
    .filter((name) => {
      if (!name || seen.has(name)) return false
      seen.add(name)
      return true
    })
    .map((name) => ({ label: name, value: name }))
}

function presetIncomeNodeOptions(contractType) {
  return nodeSelectOptions(
    getPresetPaymentNodes(contractType || CONTRACT_TYPE.STANDARD, CONTRACT_CASH_DIRECTION.INCOME),
  )
}

const nodeOpts = computed(() => {
  if (props.summary?.planRows?.length) return nodeSelectOptions(props.summary.planRows)
  if (form.linkType === PAYMENT_LINK_TYPE.CONTRACT && form.contractNo) {
    const contract = getSalesContractByNo(form.contractNo)
    const fromContract = nodeSelectOptions(contract?.paymentNodes)
    if (fromContract.length) return fromContract
    return presetIncomeNodeOptions(contract?.contractType)
  }
  const order = form.salesOrderNo ? findSalesOrderByOrderNo(form.salesOrderNo) : null
  const contract = order?.contractNo ? getSalesContractByNo(order.contractNo) : null
  if (contract) {
    const fromContract = nodeSelectOptions(contract?.paymentNodes)
    if (fromContract.length) return fromContract
    return presetIncomeNodeOptions(contract?.contractType)
  }
  return nodeSelectOptions(getOrderPresetPaymentNodes())
})

const summaryCards = computed(() => {
  const summary = planSummary.value
  if (!summary) return null
  const node = activeNode.value
  if (node) {
    const planAmount = Number(node.planAmount) || 0
    const invoiced = Number(node.invoiceAmount) || 0
    return {
      nodeLabel: node.name || '—',
      planAmount,
      paid: node.paid,
      unpaid: node.unpaid,
      invoiced,
      remainInvoice: Math.max(0, round2(planAmount - invoiced)),
    }
  }
  const nodeTotal = Number(summary.nodeTotal) || (summary.planRows || []).length || 0
  const planAmount = Number(summary.planTotal) || 0
  const invoiced = Number(summary.invoiceTotal ?? summary.invoicedTotal) || 0
  return {
    nodeLabel: nodeTotal > 0 ? `全部（${summary.nodeProgress || `${nodeTotal} 节点`}）` : '全部',
    planAmount,
    paid: summary.paidTotal,
    unpaid: summary.unpaidTotal,
    invoiced,
    remainInvoice: Math.max(0, round2(planAmount - invoiced)),
  }
})

function round2(n) {
  return Math.round((Number(n) || 0) * 100) / 100
}

function formatMoney(val) {
  const n = Number(val)
  if (!Number.isFinite(n)) return '0.00'
  return n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

function calcTax(amount, rate) {
  const a = Number(amount) || 0
  const r = Number(rate)
  if (!(a > 0) || !Number.isFinite(r) || r < 0) return null
  return round2((a * r) / (100 + r))
}

function remainingInvoice(node) {
  if (!node) return null
  const remain = round2((Number(node.planAmount) || 0) - (Number(node.invoiceAmount) || 0))
  return remain > 0 ? remain : null
}

function remainingPay(node) {
  if (!node) return null
  const remain = Number(node.unpaid)
  return remain > 0 ? remain : null
}

function snapshotForm() {
  return JSON.stringify({
    includePayment: includePayment.value,
    includeInvoice: includeInvoice.value,
    linkType: form.linkType,
    contractNo: form.contractNo || '',
    salesOrderNo: form.salesOrderNo || '',
    nodeName: form.nodeName || '',
    amount: form.amount,
    paymentMethod: form.paymentMethod || '',
    receivedAt: form.receivedAt ? form.receivedAt.format('YYYY-MM-DD') : '',
    paymentRemark: form.paymentRemark || '',
    contractAllocMode: form.contractAllocMode || 'contract',
    invoices: (form.invoices || []).map((inv) => ({
      amount: inv.amount,
      invoiceNo: inv.invoiceNo || '',
      invoiceDate: inv.invoiceDate ? inv.invoiceDate.format('YYYY-MM-DD') : '',
      taxRate: inv.taxRate,
      taxAmount: inv.taxAmount,
      remark: inv.remark || '',
      salesOrderNos: [...(inv.salesOrderNos || [])],
      deliveryCodes: [...(inv.deliveryCodes || [])],
    })),
  })
}

function isDirty() {
  return snapshotForm() !== baseline.value
}

function prefillAmounts(node) {
  if (includePayment.value) form.amount = remainingPay(node)
  if (includeInvoice.value) {
    const first = form.invoices[0]
    if (first) {
      first.amount = remainingInvoice(node)
      if (!first.taxEdited) first.taxAmount = calcTax(first.amount, first.taxRate)
    }
  }
}

function defaultInvoiceCover() {
  if (form.linkType === PAYMENT_LINK_TYPE.SALES_ORDER && form.salesOrderNo) {
    return {
      salesOrderNos: [form.salesOrderNo],
      deliveryCodes:
        form.contractAllocMode === 'delivery'
          ? (form.deliveryAllocs || [])
              .map((row) => String(row?.deliveryCode || '').trim())
              .filter(Boolean)
          : [],
    }
  }
  if (form.contractAllocMode === 'order' || form.contractAllocMode === 'delivery') {
    return {
      salesOrderNos: (form.orderAllocs || []).map((row) => row.orderNo).filter(Boolean),
      deliveryCodes:
        form.contractAllocMode === 'delivery'
          ? (form.deliveryAllocs || [])
              .map((row) => String(row?.deliveryCode || '').trim())
              .filter(Boolean)
          : [],
    }
  }
  return { salesOrderNos: [], deliveryCodes: [] }
}

function createInvoiceDraft(amount = null) {
  const cover = defaultInvoiceCover()
  return {
    key: `inv-${Date.now()}-${Math.random().toString(16).slice(2, 6)}`,
    amount,
    invoiceNo: '',
    invoiceDate: dayjs(),
    taxRate: DEFAULT_TAX_RATE,
    taxAmount: calcTax(amount, DEFAULT_TAX_RATE),
    remark: '',
    taxEdited: false,
    salesOrderNos: cover.salesOrderNos,
    deliveryCodes: cover.deliveryCodes,
  }
}

function invoiceDeliveryOptions(inv) {
  const orderNos = inv?.salesOrderNos?.length
    ? inv.salesOrderNos
    : defaultInvoiceCover().salesOrderNos
  const map = new Map()
  ;(form.deliveryAllocs || []).forEach((row) => {
    const code = String(row?.deliveryCode || '').trim()
    if (!code) return
    if (orderNos.length && row.salesOrderNo && !orderNos.includes(row.salesOrderNo)) return
    map.set(code, {
      label: row.salesOrderNo ? `${code} · ${row.salesOrderNo}` : code,
      value: code,
      salesOrderNo: row.salesOrderNo || '',
    })
  })
  orderNos.forEach((orderNo) => {
    buildDeliveryAllocRowsForSalesOrder(orderNo).forEach((row) => {
      const code = String(row?.deliveryCode || '').trim()
      if (!code || map.has(code)) return
      map.set(code, { label: `${code} · ${orderNo}`, value: code, salesOrderNo: orderNo })
    })
  })
  return [...map.values()]
}

function resetForm() {
  submitting.value = false
  includePayment.value = true
  includeInvoice.value = true
  const summary = props.summary
  const node = props.node
  const isOrder =
    summary?.linkType === PAYMENT_LINK_TYPE.SALES_ORDER ||
    (!summary?.contractNo && Boolean(summary?.salesOrderNo)) ||
    props.preferOrderTab
  form.linkType = isOrder ? PAYMENT_LINK_TYPE.SALES_ORDER : PAYMENT_LINK_TYPE.CONTRACT
  form.contractNo = isOrder ? undefined : summary?.contractNo || undefined
  form.salesOrderNo = isOrder ? summary?.salesOrderNo || undefined : undefined
  form.nodeName = node?.name || undefined
  form.amount = remainingPay(node)
  form.paymentMethod = undefined
  form.receivedAt = dayjs()
  form.paymentRemark = ''
  form.orderAllocs = []
  form.deliveryAllocs = []
  form.contractAllocMode = isOrder ? 'order' : 'contract'
  form.invoices = [createInvoiceDraft(remainingInvoice(node))]
  if (!node && summary?.planRows?.length) {
    const unpaidNode = summary.planRows.find((n) => remainingPay(n) > 0)
    const invoiceNode = summary.planRows.find((n) => remainingInvoice(n) > 0)
    const pick =
      props.intent === 'invoice'
        ? invoiceNode || summary.planRows[0]
        : unpaidNode || summary.planRows[0]
    form.nodeName = pick?.name
    prefillAmounts(pick)
  }
  baseline.value = snapshotForm()
}

watch(
  () => [props.open, props.summary, props.node, props.intent],
  () => {
    if (props.open) resetForm()
  },
  { immediate: true },
)

watch(
  () => [form.orderAllocs, form.deliveryAllocs, form.salesOrderNo, form.contractAllocMode],
  () => {
    if (!props.open) return
    const before = baseline.value
    const current = snapshotForm()
    syncInvoiceCoverDefaults()
    if (baseline.value && baseline.value === current) baseline.value = snapshotForm()
    else if (!before) baseline.value = snapshotForm()
  },
  { deep: true },
)

function onLinkTypeChange() {
  form.contractNo = undefined
  form.salesOrderNo = undefined
  form.nodeName = undefined
  form.amount = null
  form.orderAllocs = []
  form.deliveryAllocs = []
  form.contractAllocMode = form.linkType === PAYMENT_LINK_TYPE.SALES_ORDER ? 'order' : 'contract'
  form.invoices = [createInvoiceDraft(null)]
}

function onContractChange() {
  form.nodeName = undefined
  form.amount = null
  form.orderAllocs = []
  form.deliveryAllocs = []
  form.contractAllocMode = 'contract'
  form.invoices = [createInvoiceDraft(null)]
}

function onContractAllocModeChange() {
  form.deliveryAllocs = []
  if (form.linkType === PAYMENT_LINK_TYPE.SALES_ORDER) {
    if (form.contractAllocMode !== 'delivery') {
      ;(form.invoices || []).forEach((inv) => {
        inv.deliveryCodes = []
      })
    }
    syncInvoiceCoverDefaults()
    return
  }
  if (form.contractAllocMode === 'contract') {
    form.orderAllocs = []
    ;(form.invoices || []).forEach((inv) => {
      inv.salesOrderNos = []
      inv.deliveryCodes = []
    })
  } else {
    form.orderAllocs = (form.orderAllocs || []).map((row) => ({ ...row, allocAmount: null }))
    if (form.contractAllocMode !== 'delivery') {
      ;(form.invoices || []).forEach((inv) => {
        inv.deliveryCodes = []
      })
    }
  }
  syncInvoiceCoverDefaults()
}

function syncInvoiceCoverDefaults() {
  const cover = defaultInvoiceCover()
  ;(form.invoices || []).forEach((inv) => {
    if (!(inv.salesOrderNos || []).length) inv.salesOrderNos = [...cover.salesOrderNos]
    if (!(inv.deliveryCodes || []).length) inv.deliveryCodes = [...cover.deliveryCodes]
  })
}

function onInvoiceOrdersChange(inv) {
  const allowed = new Set(invoiceDeliveryOptions(inv).map((opt) => opt.value))
  inv.deliveryCodes = (inv.deliveryCodes || []).filter((code) => allowed.has(code))
}

function addInvoice() {
  form.invoices.push(createInvoiceDraft(null))
}

function removeInvoice(index) {
  if (form.invoices.length <= 1) return
  form.invoices.splice(index, 1)
}

function onEnsureOrdersFromDeliveries(orderNos) {
  const exist = new Set((form.orderAllocs || []).map((row) => row.orderNo))
  const next = (form.orderAllocs || []).slice()
  ;(orderNos || []).forEach((orderNo) => {
    const no = String(orderNo || '').trim()
    if (!no || exist.has(no)) return
    exist.add(no)
    next.push(buildPaymentOrderAllocRow(no, null))
  })
  form.orderAllocs = next
}

watch(
  () => [form.contractAllocMode, form.deliveryAllocs],
  () => {
    if (form.contractAllocMode !== 'delivery') return
    const sums = new Map()
    ;(form.deliveryAllocs || []).forEach((row) => {
      const amount = Number(row?.allocAmount)
      const orderNo = String(row?.salesOrderNo || '').trim()
      if (!orderNo || !(amount > 0)) return
      sums.set(orderNo, Math.round(((sums.get(orderNo) || 0) + amount) * 100) / 100)
    })
    form.orderAllocs = (form.orderAllocs || []).map((row) => ({
      ...row,
      allocAmount: sums.get(row.orderNo) || null,
    }))
  },
  { deep: true },
)

function onOrderChange() {
  form.nodeName = undefined
  form.amount = null
  form.deliveryAllocs = []
  form.contractAllocMode = 'order'
  form.invoices = [createInvoiceDraft(null)]
}

function onNodeChange() {
  prefillAmounts(activeNode.value)
}

function onInvoiceAmountOrRateChange(inv) {
  if (!inv || inv.taxEdited) return
  inv.taxAmount = calcTax(inv.amount, inv.taxRate)
}

function onTogglePayment(e) {
  const checked = Boolean(e?.target?.checked)
  if (!checked && !includeInvoice.value) {
    message.warning('请至少登记回款或开票中的一项')
    return
  }
  includePayment.value = checked
  if (checked && !(Number(form.amount) > 0)) prefillAmounts(activeNode.value)
}

function onToggleInvoice(e) {
  const checked = Boolean(e?.target?.checked)
  if (!checked && !includePayment.value) {
    message.warning('请至少登记回款或开票中的一项')
    return
  }
  includeInvoice.value = checked
  const first = form.invoices[0]
  if (checked && first && !(Number(first.amount) > 0) && !String(first.invoiceNo || '').trim()) {
    prefillAmounts(activeNode.value)
  }
}

function closeModal() {
  emit('update:open', false)
}

function handleCancel() {
  if (!isDirty()) {
    closeModal()
    return
  }
  Modal.confirm({
    title: '内容未保存，确认离开？',
    okText: '离开',
    cancelText: '继续编辑',
    onOk: () => closeModal(),
  })
}

function resolvePaymentAmount() {
  if (form.linkType === PAYMENT_LINK_TYPE.CONTRACT && form.contractAllocMode === 'order') {
    return sumAllocAmounts(form.orderAllocs)
  }
  if (form.contractAllocMode === 'delivery') {
    return sumDeliveryAllocAmounts(form.deliveryAllocs)
  }
  return form.amount
}

function handleOk() {
  if (!includePayment.value && !includeInvoice.value) {
    message.warning('请至少登记回款或开票中的一项')
    return
  }
  const isOrder = form.linkType === PAYMENT_LINK_TYPE.SALES_ORDER
  const contractNo = isOrder ? '' : props.summary?.contractNo || form.contractNo || ''
  const salesOrderNo = isOrder ? props.summary?.salesOrderNo || form.salesOrderNo || '' : ''
  const nodeName = props.node?.name || form.nodeName || ''
  if (!isOrder && !contractNo) {
    message.warning('请选择合同')
    return
  }
  if (isOrder && !salesOrderNo) {
    message.warning('请选择销售订单')
    return
  }
  if (!isOrder && !nodeName) {
    message.warning('请选择回款节点')
    return
  }

  submitting.value = true
  const node = props.node || activeNode.value
  const res = savePaymentAndInvoice({
    includePayment: includePayment.value,
    includeInvoice: includeInvoice.value,
    payment: {
      linkType: form.linkType,
      contractNo,
      salesOrderNo,
      nodeName,
      amount: resolvePaymentAmount(),
      paymentMethod: showContractPaymentFields.value ? form.paymentMethod || '' : '',
      receivedAt: form.receivedAt ? form.receivedAt.format('YYYY-MM-DD') : '',
      remark: showContractPaymentFields.value ? form.paymentRemark : '',
      orderAllocs: form.contractAllocMode === 'contract' ? [] : form.orderAllocs,
      deliveryAllocs: form.contractAllocMode === 'delivery' ? form.deliveryAllocs : [],
      contractAllocMode: form.contractAllocMode,
    },
    invoices: (form.invoices || []).map((inv) => ({
      planId: node?.id || '',
      node,
      linkType: isOrder ? PAYMENT_LINK_TYPE.SALES_ORDER : PAYMENT_LINK_TYPE.CONTRACT,
      contractNo,
      salesOrderNo: isOrder
        ? salesOrderNo
        : showInvoiceOrderCover.value
          ? (inv.salesOrderNos || [])[0] || ''
          : '',
      salesOrderNos: isOrder
        ? [salesOrderNo].filter(Boolean)
        : showInvoiceOrderCover.value
          ? inv.salesOrderNos || []
          : [],
      deliveryCodes: showInvoiceDeliveryCover.value ? inv.deliveryCodes || [] : [],
      requireOrders:
        !isOrder && (form.contractAllocMode === 'order' || form.contractAllocMode === 'delivery'),
      requireDeliveries: form.contractAllocMode === 'delivery',
      customerName: props.summary?.customerName || planSummary.value?.customerName || '',
      nodeName,
      amount: inv.amount,
      taxRate: inv.taxRate,
      taxAmount: inv.taxAmount,
      invoiceNo: inv.invoiceNo,
      invoiceDate: inv.invoiceDate ? inv.invoiceDate.format('YYYY-MM-DD') : '',
      remark: inv.remark,
    })),
  })
  submitting.value = false
  if (!res.ok) {
    message.warning(res.message)
    return
  }
  if (res.includePayment && res.includeInvoice) {
    message.success(
      res.splitCount
        ? `回款与开票已登记（回款按 ${res.splitCount} 张销售订单拆分）`
        : '回款与开票已登记',
    )
  } else if (res.includeInvoice) {
    message.success('开票已登记')
  } else if (res.splitCount) {
    message.success(`回款已登记（按 ${res.splitCount} 张销售订单拆分）`)
  } else {
    message.success('回款已登记')
  }
  emit('saved')
  closeModal()
}
</script>

<style lang="less" scoped>
.section-title {
  margin-bottom: 8px;
  font-size: var(--fs-section, 14px);
  font-weight: 600;
  line-height: var(--lh-section, 22px);
  color: var(--text-1, #1f2329);
}

.node-summary {
  display: flex;
  gap: 0;
  margin: 0 0 16px;
  padding: 12px 4px;
  background: #f7f9fc;
  border: 1px solid var(--divider, #e5e6eb);
  border-radius: 8px;
}

.node-summary-item {
  flex: 1;
  min-width: 0;
  padding: 0 12px;
  border-right: 1px solid var(--divider, #e5e6eb);

  &:last-child {
    border-right: none;
  }
}

.node-summary-label {
  margin-bottom: 4px;
  font-size: var(--fs-aux, 12px);
  line-height: var(--lh-aux, 18px);
  color: var(--text-3, rgba(0, 0, 0, 0.45));
}

.node-summary-value {
  font-size: var(--fs-body, 14px);
  font-weight: 600;
  line-height: var(--lh-body, 22px);
  color: var(--text-1, #1f2329);
  word-break: break-all;

  &.accent {
    color: #307068;
  }
}

.register-content-form {
  margin: 0 0 12px;

  :deep(.ant-checkbox-wrapper + .ant-checkbox-wrapper) {
    margin-inline-start: 16px;
  }
}

.order-alloc-wrap {
  margin: 0 0 16px;
}

.order-alloc-wrap.modal-basic-card {
  margin-bottom: 16px;
}

.invoice-list {
  margin: 0 0 8px;
}

.invoice-card-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.invoice-card-head .section-title {
  margin-bottom: 8px;
}

.add-invoice-btn {
  padding-left: 0;
  margin-bottom: 8px;
}

.cover-select {
  :deep(.ant-select-selector) {
    min-height: 32px;
    max-height: 32px;
    overflow: hidden;
  }

  :deep(.ant-select-selection-overflow) {
    flex-wrap: nowrap;
  }
}
</style>

<style lang="less">
.payment-register-modal-wrap {
  .ant-modal {
    max-width: 1320px;
    min-width: 960px;
    padding-bottom: 0;
  }

  .ant-modal-body {
    max-height: calc(90vh - 110px);
    overflow-y: auto;
  }
}
</style>
