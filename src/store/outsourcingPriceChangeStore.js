/**
 * 外协订单变更：申请 / 审核 / 回写订单；支持草稿、供应商、数量/交期/工序
 */
import { reactive, watch } from 'vue'
import dayjs from 'dayjs'
import { getOutsourcingOrderById } from '@/store/outsourcingOrderStore'
import {
  createOutsourcingLine,
  recalcOutsourcingLine,
  recalcOutsourcingTotals,
} from '@/mock/outsourcingOrders'
import { AUTO_APPROVE_TYPES, isAutoApproveEnabled } from '@/store/functionParamStore'
import { wxLineHasReceiptOrInboundDoc } from '@/utils/outsourcingInbound'
import {
  OUTSOURCING_PRICE_CHANGE_NO_PREFIX,
  OUTSOURCING_PRICE_CHANGE_STATUS,
  isNewOutsourcingPriceChangeLine,
  isOutsourcingPriceChangeLineChanged,
  isOutsourcingPriceChangeSupplierChanged,
  normalizeOutsourcingPriceChangeRecord,
  outsourcingOrderHasAnyReceiptOrInbound,
  recalcOutsourcingPriceChangeLine,
  resolveLatestPlanEndDateFromLines,
  resolveOutsourcingPriceChangeSupplierFields,
  summarizeOutsourcingPriceChangeLines,
} from '@/utils/outsourcingPriceChange'

const STORAGE_KEY = 'i_doms_outsourcing_price_changes'
/** 存储版本 +1：扩展供应商/数量/交期/工序字段后旧缓存作废 */
const DATA_VERSION = 2

function loadFromStorage() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    if (!parsed || !Array.isArray(parsed.orders)) return null
    if (parsed.version !== DATA_VERSION) return null
    return parsed.orders.map((record) => normalizeOutsourcingPriceChangeRecord(record))
  } catch {
    /* ignore */
  }
  return null
}

function persist() {
  localStorage.setItem(
    STORAGE_KEY,
    JSON.stringify({
      version: DATA_VERSION,
      orders: outsourcingPriceChangeState.orders,
    }),
  )
}

function buildSeed() {
  const supplierFields = resolveOutsourcingPriceChangeSupplierFields({
    supplier: '多功能供应商01',
  })
  return [
    normalizeOutsourcingPriceChangeRecord({
      id: 'opc-seed-1',
      changeNo: 'WXJGBG20260810001',
      outsourcingOrderId: 'wx-2',
      outsourcingOrderNo: 'WX-260807001',
      ...supplierFields,
      status: OUTSOURCING_PRICE_CHANGE_STATUS.APPROVED,
      reasonType: '供应商调价',
      reason: '外协加工费上调，未回货部分按新单价执行。',
      taxModeExcluding: true,
      lines: [
        {
          ooLineId: 'wx-2-line-1',
          productCode: 'MAT-BRG-SLEEVE',
          productName: '轴承套',
          specModel: 'φ50',
          material: '45#',
          unit: '件',
          qty: 30,
          taxRate: 13,
          oldBillingMethod: '按件数',
          billingMethod: '按件数',
          oldUnitPriceExTax: 22,
          oldUnitPriceInTax: 24.86,
          newUnitPriceExTax: 24,
          newUnitPriceInTax: 27.12,
        },
      ],
      creator: '采购员A',
      createdAt: '2026-08-10 11:20',
      submitter: '采购员A',
      submittedAt: '2026-08-10 11:20',
      approver: 'admin1',
      approvedAt: '2026-08-10 16:05',
      opinion: '同意按供应商调价',
    }),
  ]
}

const stored = loadFromStorage()

export const outsourcingPriceChangeState = reactive({
  orders: stored || buildSeed(),
})

watch(() => outsourcingPriceChangeState.orders, persist, { deep: true })

function nextChangeNo() {
  const prefix = `${OUTSOURCING_PRICE_CHANGE_NO_PREFIX}${dayjs().format('YYYYMMDD')}`
  const seq =
    outsourcingPriceChangeState.orders.filter((o) => String(o.changeNo || '').startsWith(prefix))
      .length + 1
  return `${prefix}${String(seq).padStart(3, '0')}`
}

export function listOutsourcingPriceChangesByOrderId(outsourcingOrderId) {
  return (outsourcingPriceChangeState.orders || [])
    .filter((o) => o.outsourcingOrderId === outsourcingOrderId)
    .slice()
    .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')))
}

/** 全量变更单（外协变更管理列表） */
export function listAllOutsourcingPriceChanges() {
  return (outsourcingPriceChangeState.orders || [])
    .slice()
    .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')))
}

export function getOutsourcingPriceChangeById(id) {
  return (outsourcingPriceChangeState.orders || []).find((o) => o.id === id) || null
}

export function getPendingOutsourcingPriceChange(outsourcingOrderId) {
  return (
    (outsourcingPriceChangeState.orders || []).find(
      (o) =>
        o.outsourcingOrderId === outsourcingOrderId &&
        o.status === OUTSOURCING_PRICE_CHANGE_STATUS.PENDING,
    ) || null
  )
}

/** 草稿或待审均占用，同一外协订单不可再开新变更 */
export function getBlockingOutsourcingPriceChange(outsourcingOrderId) {
  return (
    (outsourcingPriceChangeState.orders || []).find(
      (o) =>
        o.outsourcingOrderId === outsourcingOrderId &&
        (o.status === OUTSOURCING_PRICE_CHANGE_STATUS.PENDING ||
          o.status === OUTSOURCING_PRICE_CHANGE_STATUS.DRAFT),
    ) || null
  )
}

/**
 * 订单变更状态（列表用）：
 * 未发起 → `-`；草稿 → `变更草稿`；待审核 → `变更审核中`；最近一次已审结 → `已通过` / `已拒绝`
 */
export function resolveOutsourcingOrderChangeStatus(outsourcingOrderId) {
  if (!outsourcingOrderId) return '-'
  if (getPendingOutsourcingPriceChange(outsourcingOrderId)) return '变更审核中'
  const draft = (outsourcingPriceChangeState.orders || []).find(
    (o) =>
      o.outsourcingOrderId === outsourcingOrderId &&
      o.status === OUTSOURCING_PRICE_CHANGE_STATUS.DRAFT,
  )
  if (draft) return '变更草稿'
  const latest = listOutsourcingPriceChangesByOrderId(outsourcingOrderId)[0]
  if (!latest) return '-'
  if (latest.status === OUTSOURCING_PRICE_CHANGE_STATUS.APPROVED) return '已通过'
  if (latest.status === OUTSOURCING_PRICE_CHANGE_STATUS.REJECTED) return '已拒绝'
  return '-'
}

/** 待审订单变更时阻断收货 / 入库 / 结算 */
export function getPendingOutsourcingPriceChangeBlock(
  outsourcingOrderId,
  actionLabel = '继续操作',
) {
  const pending = getPendingOutsourcingPriceChange(outsourcingOrderId)
  if (!pending) return ''
  return `存在待审核的订单变更「${pending.changeNo}」，请先完成审核后再${actionLabel}`
}

export function canApplyOutsourcingPriceChange(order) {
  const status = String(order?.status || '').trim()
  return status === '进行中' || status === '已完成'
}

function findOoLineForPriceChange(order, row) {
  if (isNewOutsourcingPriceChangeLine(row)) return null
  const lines = order?.lineItems || []
  if (row?.ooLineId) {
    const byId = lines.find((l) => l.id === row.ooLineId)
    if (byId) return byId
  }
  const code = String(row?.productCode || '').trim()
  if (!code) return null
  const hits = lines.filter((l) => String(l.productCode || l.itemCode || '').trim() === code)
  return hits.length === 1 ? hits[0] : null
}

function normalizeSupplierPayload(outsourcingOrder, newSupplierId) {
  const base = resolveOutsourcingPriceChangeSupplierFields(outsourcingOrder)
  const nextId = String(newSupplierId || '').trim()
  return {
    ...base,
    newSupplierId: nextId,
    newSupplierName: nextId,
  }
}

/** 组装并校验外协变更；失败返回 { ok: false } */
function buildOutsourcingPriceChangePayload({
  outsourcingOrder,
  lines,
  reasonType,
  reason,
  taxModeExcluding = true,
  newSupplierId,
}) {
  if (!canApplyOutsourcingPriceChange(outsourcingOrder)) {
    return { ok: false, message: '仅「进行中 / 已完成」的外协订单可申请订单变更' }
  }
  const supplierFields = normalizeSupplierPayload(outsourcingOrder, newSupplierId)
  if (isOutsourcingPriceChangeSupplierChanged(supplierFields)) {
    if (outsourcingOrderHasAnyReceiptOrInbound(outsourcingOrder)) {
      return { ok: false, message: '订单已有收货/入库，不可更换供应商' }
    }
  }
  const prepared = (lines || []).map((row) =>
    recalcOutsourcingPriceChangeLine({ ...row }, { taxModeExcluding: taxModeExcluding !== false }),
  )
  for (const row of prepared) {
    if (!row.cancelled || row.oldCancelled) continue
    const line = findOoLineForPriceChange(outsourcingOrder, row)
    if (line && wxLineHasReceiptOrInboundDoc(outsourcingOrder, line)) {
      return {
        ok: false,
        message: `明细「${row.productName || row.productCode || row.ooLineId}」已生成收货单或入库单，无法取消行`,
      }
    }
  }
  for (const row of prepared) {
    if (row.cancelled) continue
    if (isNewOutsourcingPriceChangeLine(row) && !(Number(row.newQty) > 0)) {
      return {
        ok: false,
        message: `新增明细「${row.productName || row.productCode || '未命名'}」请填写数量`,
      }
    }
    const minQty = Number(row.receivedOrInboundQty) || 0
    const nextQty = Number(row.newQty) || 0
    if (nextQty + 1e-9 < minQty) {
      return {
        ok: false,
        message: `明细「${row.productName || row.productCode || row.ooLineId}」新数量不能小于已收/已入数量 ${minQty}`,
      }
    }
  }
  const summary = summarizeOutsourcingPriceChangeLines(prepared)
  const supplierChanged = isOutsourcingPriceChangeSupplierChanged(supplierFields)
  if (!summary.changedCount && !supplierChanged) {
    return { ok: false, message: '请至少修改一行明细或更换供应商' }
  }
  if (!reasonType) {
    return { ok: false, message: '请选择变更原因' }
  }
  return {
    ok: true,
    prepared,
    summary,
    supplierFields,
    reasonType,
    reasonText: String(reason || '').trim(),
    taxModeExcluding: taxModeExcluding !== false,
  }
}

function applySupplierHeader(order, change) {
  if (!isOutsourcingPriceChangeSupplierChanged(change)) return false
  const name = String(change.newSupplierName || change.newSupplierId || '').trim()
  if (!name) return false
  order.supplier = name
  for (const line of order.lineItems || []) {
    if (line.supplier != null) line.supplier = name
  }
  return true
}

/** 未取消行计划完成日期的最晚值回写订单头 planEndDate / planDate */
function syncOutsourcingOrderHeaderPlanEnd(order, changeLines) {
  const latest = resolveLatestPlanEndDateFromLines(changeLines)
  if (!latest) return
  order.planEndDate = latest
  order.planDate = latest
}

/**
 * 新建外协订单变更；asDraft=true 暂存草稿，否则直接进待审核
 */
export function submitOutsourcingPriceChange({
  outsourcingOrder,
  lines,
  reasonType,
  reason,
  taxModeExcluding = true,
  operator = 'admin1',
  asDraft = false,
  newSupplierId,
}) {
  if (getBlockingOutsourcingPriceChange(outsourcingOrder.id)) {
    return { ok: false, message: '已有草稿或待审核的订单变更，请先处理后再发起' }
  }
  const built = buildOutsourcingPriceChangePayload({
    outsourcingOrder,
    lines,
    reasonType,
    reason,
    taxModeExcluding,
    newSupplierId,
  })
  if (!built.ok) return built

  const now = dayjs().format('YYYY-MM-DD HH:mm')
  const record = {
    id: `opc-${Date.now()}`,
    changeNo: nextChangeNo(),
    outsourcingOrderId: outsourcingOrder.id,
    outsourcingOrderNo: outsourcingOrder.orderNo,
    ...built.supplierFields,
    status: asDraft
      ? OUTSOURCING_PRICE_CHANGE_STATUS.DRAFT
      : OUTSOURCING_PRICE_CHANGE_STATUS.PENDING,
    reasonType: built.reasonType,
    reason: built.reasonText,
    taxModeExcluding: built.taxModeExcluding,
    lines: built.prepared,
    oldAmountExTax: built.summary.oldAmountExTax,
    newAmountExTax: built.summary.newAmountExTax,
    deltaAmountExTax: built.summary.deltaAmountExTax,
    oldAmountInTax: built.summary.oldAmountInTax,
    newAmountInTax: built.summary.newAmountInTax,
    deltaAmountInTax: built.summary.deltaAmountInTax,
    creator: operator,
    createdAt: now,
    submitter: asDraft ? '' : operator,
    submittedAt: asDraft ? '' : now,
    approver: '',
    approvedAt: '',
    opinion: '',
    autoApproved: false,
  }
  outsourcingPriceChangeState.orders.unshift(record)
  persist()

  if (asDraft) {
    return { ok: true, record, message: '已暂存为草稿' }
  }

  if (isAutoApproveEnabled(AUTO_APPROVE_TYPES.OUTSOURCING_ORDER_PRICE_CHANGE)) {
    const approved = approveOutsourcingPriceChange(record.id, operator, '系统自动审批通过', {
      autoApproved: true,
    })
    if (!approved.ok) return approved
    return {
      ok: true,
      record: approved.change,
      autoApproved: true,
      message: '订单变更已自动审批通过，订单信息已更新',
    }
  }

  return { ok: true, record, message: '订单变更已提交审核' }
}

/** 更新草稿/已驳回外协变更内容 */
export function updateOutsourcingPriceChange(
  id,
  { outsourcingOrder, lines, reasonType, reason, taxModeExcluding = true, newSupplierId },
) {
  const change = outsourcingPriceChangeState.orders.find((o) => o.id === id)
  if (!change) return { ok: false, message: '订单变更单不存在' }
  if (
    change.status !== OUTSOURCING_PRICE_CHANGE_STATUS.DRAFT &&
    change.status !== OUTSOURCING_PRICE_CHANGE_STATUS.REJECTED
  ) {
    return { ok: false, message: '仅草稿或已驳回可编辑' }
  }
  const order = outsourcingOrder || getOutsourcingOrderById(change.outsourcingOrderId)
  if (!order) return { ok: false, message: '外协订单不存在' }
  const built = buildOutsourcingPriceChangePayload({
    outsourcingOrder: order,
    lines,
    reasonType,
    reason,
    taxModeExcluding,
    newSupplierId,
  })
  if (!built.ok) return built
  Object.assign(change, built.supplierFields)
  change.reasonType = built.reasonType
  change.reason = built.reasonText
  change.taxModeExcluding = built.taxModeExcluding
  change.lines = built.prepared
  change.oldAmountExTax = built.summary.oldAmountExTax
  change.newAmountExTax = built.summary.newAmountExTax
  change.deltaAmountExTax = built.summary.deltaAmountExTax
  change.oldAmountInTax = built.summary.oldAmountInTax
  change.newAmountInTax = built.summary.newAmountInTax
  change.deltaAmountInTax = built.summary.deltaAmountInTax
  persist()
  return { ok: true, change, message: '已保存' }
}

/** 草稿/已驳回 → 待审核 */
export function submitExistingOutsourcingPriceChange(id, operator = 'admin1') {
  const change = outsourcingPriceChangeState.orders.find((o) => o.id === id)
  if (!change) return { ok: false, message: '订单变更单不存在' }
  if (
    change.status !== OUTSOURCING_PRICE_CHANGE_STATUS.DRAFT &&
    change.status !== OUTSOURCING_PRICE_CHANGE_STATUS.REJECTED
  ) {
    return { ok: false, message: '仅草稿或已驳回可提交审核' }
  }
  const order = getOutsourcingOrderById(change.outsourcingOrderId)
  if (!order) return { ok: false, message: '外协订单不存在' }
  const built = buildOutsourcingPriceChangePayload({
    outsourcingOrder: order,
    lines: change.lines,
    reasonType: change.reasonType,
    reason: change.reason,
    taxModeExcluding: change.taxModeExcluding,
    newSupplierId: change.newSupplierId,
  })
  if (!built.ok) return built

  const now = dayjs().format('YYYY-MM-DD HH:mm')
  change.status = OUTSOURCING_PRICE_CHANGE_STATUS.PENDING
  change.submitter = operator
  change.submittedAt = now
  change.approver = ''
  change.approvedAt = ''
  change.opinion = ''
  change.autoApproved = false
  change.lines = built.prepared
  persist()

  if (isAutoApproveEnabled(AUTO_APPROVE_TYPES.OUTSOURCING_ORDER_PRICE_CHANGE)) {
    const approved = approveOutsourcingPriceChange(change.id, operator, '系统自动审批通过', {
      autoApproved: true,
    })
    if (!approved.ok) return approved
    return {
      ok: true,
      record: approved.change,
      autoApproved: true,
      message: '订单变更已自动审批通过，订单信息已更新',
    }
  }
  return { ok: true, record: change, message: '订单变更已提交审核' }
}

/** 待审核 → 草稿（撤消审核） */
export function withdrawOutsourcingPriceChange(id) {
  const change = outsourcingPriceChangeState.orders.find((o) => o.id === id)
  if (!change) return { ok: false, message: '订单变更单不存在' }
  if (change.status !== OUTSOURCING_PRICE_CHANGE_STATUS.PENDING) {
    return { ok: false, message: '仅待审核单据可撤消审核' }
  }
  change.status = OUTSOURCING_PRICE_CHANGE_STATUS.DRAFT
  change.submitter = ''
  change.submittedAt = ''
  change.approver = ''
  change.approvedAt = ''
  change.opinion = ''
  change.autoApproved = false
  persist()
  return { ok: true, change, message: '已撤消为草稿' }
}

/** 仅草稿/已驳回可作废；待审须先撤消审核 */
export function cancelOutsourcingPriceChange(id) {
  const change = outsourcingPriceChangeState.orders.find((o) => o.id === id)
  if (!change) return { ok: false, message: '订单变更单不存在' }
  if (
    change.status !== OUTSOURCING_PRICE_CHANGE_STATUS.DRAFT &&
    change.status !== OUTSOURCING_PRICE_CHANGE_STATUS.REJECTED
  ) {
    return { ok: false, message: '待审变更单请先撤消审核后再作废' }
  }
  change.status = OUTSOURCING_PRICE_CHANGE_STATUS.CANCELLED
  persist()
  return { ok: true, change, message: '已作废' }
}

function applyApprovedPrices(change) {
  const order = getOutsourcingOrderById(change.outsourcingOrderId)
  if (!order) return { ok: false, message: '外协订单不存在' }
  const taxModeExcluding = change.taxModeExcluding !== false
  let appliedCount = 0

  if (applySupplierHeader(order, change)) {
    appliedCount += 1
  }

  for (const row of change.lines || []) {
    if (!isOutsourcingPriceChangeLineChanged(row)) continue
    if (isNewOutsourcingPriceChangeLine(row)) {
      const line = createOutsourcingLine({
        id: row.ooLineId,
        productId: row.productId || '',
        productName: row.productName || '',
        productCode: row.productCode || '',
        itemName: row.productName || '',
        itemCode: row.productCode || '',
        specModel: row.specModel || '',
        material: row.material || '',
        unit: row.unit || '个',
        purchaseUnit: row.purchaseUnit || '',
        inventoryUnit: row.inventoryUnit || '',
        unitOptions: Array.isArray(row.unitOptions) ? [...row.unitOptions] : [],
        shipWarehouse: row.shipWarehouse || order.shipWarehouse || '',
        planQty: Number(row.newQty) || 0,
        billingMethod: row.billingMethod || '按件数',
        taxRate: Number(row.taxRate) || 13,
        unitPriceExTax: Number(row.newUnitPriceExTax) || 0,
        unitPriceInTax: Number(row.newUnitPriceInTax) || 0,
        planEndDate: String(row.newPlanEndDate || '').trim(),
        sourceProcessId: String(row.newSourceProcessId || '').trim(),
        sourceProcessCode: String(row.newSourceProcessCode || '').trim(),
        sourceProcessName: String(row.newSourceProcessName || '').trim(),
        processId: String(row.newSourceProcessId || '').trim(),
        processName: String(row.newSourceProcessName || '').trim(),
        supplier: order.supplier || '',
      })
      recalcOutsourcingLine(line, { fromInTax: !taxModeExcluding })
      if (!Array.isArray(order.lineItems)) order.lineItems = []
      order.lineItems.push(line)
      row.ooLineId = line.id
      appliedCount += 1
      continue
    }
    const line = findOoLineForPriceChange(order, row)
    if (!line) continue

    line.cancelled = Boolean(row.cancelled)
    if (row.cancelled) {
      line.planQty = 0
    } else if (row.newQty != null && Number.isFinite(Number(row.newQty))) {
      line.planQty = Number(row.newQty) || 0
    }

    const planEnd = String(row.newPlanEndDate || '').trim()
    if (!row.cancelled && planEnd) {
      line.planEndDate = planEnd
    }

    const priceChanged =
      Math.abs((Number(row.newUnitPriceExTax) || 0) - (Number(row.oldUnitPriceExTax) || 0)) >
        1e-9 ||
      Math.abs((Number(row.newUnitPriceInTax) || 0) - (Number(row.oldUnitPriceInTax) || 0)) > 1e-9
    const newBilling = String(row.billingMethod || '').trim()
    const oldBilling = String(row.oldBillingMethod || line.billingMethod || '').trim()
    const billingChanged = Boolean(newBilling) && newBilling !== oldBilling
    const processChanged =
      String(row.newSourceProcessId || '').trim() !== String(row.oldSourceProcessId || '').trim() ||
      String(row.newSourceProcessName || '').trim() !==
        String(row.oldSourceProcessName || '').trim()

    if (priceChanged && !row.cancelled) {
      if (taxModeExcluding) {
        const newEx = Number(row.newUnitPriceExTax)
        if (Number.isFinite(newEx)) {
          line.unitPriceExTax = newEx
          recalcOutsourcingLine(line, { fromInTax: false })
        }
      } else {
        const newIn = Number(row.newUnitPriceInTax)
        const inTax = Number.isFinite(newIn) ? newIn : Number(line.unitPriceInTax) || 0
        line.unitPriceInTax = inTax
        recalcOutsourcingLine(line, { fromInTax: true })
      }
    }
    if (billingChanged && !row.cancelled) {
      line.billingMethod = newBilling
    }
    if (processChanged && !row.cancelled) {
      line.sourceProcessId = String(row.newSourceProcessId || '').trim()
      line.sourceProcessCode = String(row.newSourceProcessCode || '').trim()
      line.sourceProcessName = String(row.newSourceProcessName || '').trim()
      line.processId = line.sourceProcessId
      line.processName = line.sourceProcessName
    }

    if (!priceChanged || row.cancelled) {
      recalcOutsourcingLine(line, { fromInTax: false })
    } else if (billingChanged || processChanged) {
      recalcOutsourcingLine(line, { fromInTax: taxModeExcluding ? false : true })
    }

    row.ooLineId = line.id
    appliedCount += 1
  }

  syncOutsourcingOrderHeaderPlanEnd(order, change.lines || [])

  if (!appliedCount) {
    return {
      ok: false,
      message: '未能回写订单（未匹配到外协明细行），请重新发起订单变更',
    }
  }
  recalcOutsourcingTotals(order)
  order.updater = change.approver || change.submitter || order.updater || 'admin1'
  order.updatedAt = dayjs().format('YYYY-MM-DD HH:mm:ss')
  order.lineItems = [...(order.lineItems || [])]
  return { ok: true, order, appliedCount }
}

export function approveOutsourcingPriceChange(id, operator = 'admin1', opinion = '', extra = {}) {
  const change = outsourcingPriceChangeState.orders.find((o) => o.id === id)
  if (!change) return { ok: false, message: '订单变更单不存在' }
  if (change.status !== OUTSOURCING_PRICE_CHANGE_STATUS.PENDING) {
    return { ok: false, message: '仅待审核单据可通过' }
  }
  const applied = applyApprovedPrices(change)
  if (!applied.ok) return applied
  change.status = OUTSOURCING_PRICE_CHANGE_STATUS.APPROVED
  change.approver = operator
  change.approvedAt = dayjs().format('YYYY-MM-DD HH:mm')
  change.opinion = opinion || '同意'
  change.autoApproved = Boolean(extra.autoApproved)
  persist()
  return { ok: true, change, message: '订单变更已通过，订单信息已更新' }
}

export function rejectOutsourcingPriceChange(id, operator = 'admin1', opinion = '') {
  const change = outsourcingPriceChangeState.orders.find((o) => o.id === id)
  if (!change) return { ok: false, message: '订单变更单不存在' }
  if (change.status !== OUTSOURCING_PRICE_CHANGE_STATUS.PENDING) {
    return { ok: false, message: '仅待审核单据可驳回' }
  }
  change.status = OUTSOURCING_PRICE_CHANGE_STATUS.REJECTED
  change.approver = operator
  change.approvedAt = dayjs().format('YYYY-MM-DD HH:mm')
  change.opinion = opinion || '驳回'
  persist()
  return { ok: true, change, message: '订单变更已驳回' }
}
