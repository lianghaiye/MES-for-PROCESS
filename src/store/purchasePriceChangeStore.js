/**
 * 采购订单变更：申请 / 审核 / 回写订单；支持草稿、供应商、数量/交期
 */
import { reactive, watch } from 'vue'
import dayjs from 'dayjs'
import { getPurchaseOrderById, recalcPoLine } from '@/store/purchaseOrderStore'
import { createPoLineItem, recalcPurchaseOrderTotals } from '@/mock/purchaseOrders'
import { AUTO_APPROVE_TYPES, isAutoApproveEnabled } from '@/store/functionParamStore'
import { hasSettleUnit } from '@/utils/settleUnit'
import { poLineHasReceiptOrInboundDoc } from '@/utils/purchaseLineInbound'
import {
  PURCHASE_PRICE_CHANGE_NO_PREFIX,
  PURCHASE_PRICE_CHANGE_STATUS,
  isNewPurchasePriceChangeLine,
  isPurchaseOrderChangeHeaderChanged,
  isPurchasePriceChangeLineChanged,
  isPurchasePriceChangeSupplierChanged,
  normalizePurchasePriceChangeRecord,
  purchaseOrderHasAnyReceiptOrInbound,
  PURCHASE_ORDER_CHANGE_HEADER_KEYS,
  snapshotPurchaseOrderChangeHeader,
  recalcPurchasePriceChangeLine,
  resolveLatestDeliveryDateFromLines,
  resolvePurchasePriceChangeSupplierFields,
  summarizePurchasePriceChangeLines,
} from '@/utils/purchasePriceChange'

const STORAGE_KEY = 'i_doms_purchase_price_changes'
/** 存储版本 +1：扩展供应商/数量/交期字段后旧缓存作废 */
const DATA_VERSION = 2

function loadFromStorage() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    if (!parsed || !Array.isArray(parsed.orders)) return null
    if (parsed.version !== DATA_VERSION) return null
    return parsed.orders.map((record) => normalizePurchasePriceChangeRecord(record))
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
      orders: purchasePriceChangeState.orders,
    }),
  )
}

function buildSeed() {
  const supplierFields = resolvePurchasePriceChangeSupplierFields({
    supplier: '多功能供应商01',
  })
  return [
    normalizePurchasePriceChangeRecord({
      id: 'ppc-seed-1',
      changeNo: 'CGJGBG20260810001',
      purchaseOrderId: 'po-3',
      purchaseOrderNo: 'CG20260803001',
      ...supplierFields,
      status: PURCHASE_PRICE_CHANGE_STATUS.APPROVED,
      reasonType: '供应商调价',
      reason: '钢管原料涨价，未入库部分按新单价执行。',
      taxModeExcluding: true,
      lines: [
        {
          poLineId: 'po-line-seed-pipe50',
          productCode: 'MAT-PIPE-50',
          productName: '无缝钢管',
          specModel: 'φ50×5',
          material: '20#',
          unit: '根',
          qty: 80,
          taxRate: 13,
          oldUnitPriceExTax: 120,
          oldUnitPriceInTax: 135.6,
          newUnitPriceExTax: 128,
          newUnitPriceInTax: 144.64,
        },
      ],
      creator: '采购员A',
      createdAt: '2026-08-10 10:20',
      submitter: '采购员A',
      submittedAt: '2026-08-10 10:20',
      approver: 'admin1',
      approvedAt: '2026-08-10 15:05',
      opinion: '同意按供应商调价',
    }),
  ]
}

const stored = loadFromStorage()

export const purchasePriceChangeState = reactive({
  orders: stored || buildSeed(),
})

watch(() => purchasePriceChangeState.orders, persist, { deep: true })

function nextChangeNo() {
  const prefix = `${PURCHASE_PRICE_CHANGE_NO_PREFIX}${dayjs().format('YYYYMMDD')}`
  const seq =
    purchasePriceChangeState.orders.filter((o) => String(o.changeNo || '').startsWith(prefix))
      .length + 1
  return `${prefix}${String(seq).padStart(3, '0')}`
}

export function listPurchasePriceChangesByOrderId(purchaseOrderId) {
  return (purchasePriceChangeState.orders || [])
    .filter((o) => o.purchaseOrderId === purchaseOrderId)
    .slice()
    .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')))
}

/** 全量变更单（采购变更管理列表） */
export function listAllPurchasePriceChanges() {
  return (purchasePriceChangeState.orders || [])
    .slice()
    .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')))
}

export function getPurchasePriceChangeById(id) {
  return (purchasePriceChangeState.orders || []).find((o) => o.id === id) || null
}

export function getPendingPurchasePriceChange(purchaseOrderId) {
  return (
    (purchasePriceChangeState.orders || []).find(
      (o) =>
        o.purchaseOrderId === purchaseOrderId && o.status === PURCHASE_PRICE_CHANGE_STATUS.PENDING,
    ) || null
  )
}

/** 草稿或待审均占用，同一采购订单不可再开新变更 */
export function getBlockingPurchasePriceChange(purchaseOrderId) {
  return (
    (purchasePriceChangeState.orders || []).find(
      (o) =>
        o.purchaseOrderId === purchaseOrderId &&
        (o.status === PURCHASE_PRICE_CHANGE_STATUS.PENDING ||
          o.status === PURCHASE_PRICE_CHANGE_STATUS.DRAFT),
    ) || null
  )
}

/**
 * 订单变更状态（变更单相关页用）：
 * 未发起 → `-`；待审核 → `变更中`；草稿 → `变更草稿`；最近一次已审结 → `已通过` / `变更已拒绝`
 */
export function resolvePurchaseOrderChangeStatus(purchaseOrderId) {
  if (!purchaseOrderId) return '-'
  if (getPendingPurchasePriceChange(purchaseOrderId)) return '变更中'
  const draft = (purchasePriceChangeState.orders || []).find(
    (o) => o.purchaseOrderId === purchaseOrderId && o.status === PURCHASE_PRICE_CHANGE_STATUS.DRAFT,
  )
  if (draft) return '变更草稿'
  const latest = listPurchasePriceChangesByOrderId(purchaseOrderId)[0]
  if (!latest) return '-'
  if (latest.status === PURCHASE_PRICE_CHANGE_STATUS.APPROVED) return '已通过'
  if (latest.status === PURCHASE_PRICE_CHANGE_STATUS.REJECTED) return '变更已拒绝'
  return '-'
}

/**
 * 单据状态展示（列表/详情）：变更中 / 变更草稿 / 变更已拒绝 叠加在订单状态上；
 * 变更通过后恢复为「进行中」或「已完成」等原状态。
 * @param {object|string} orderOrId 采购订单或订单 id
 */
export function resolvePurchaseOrderDisplayStatus(orderOrId) {
  const order =
    orderOrId && typeof orderOrId === 'object' ? orderOrId : getPurchaseOrderById(orderOrId) || null
  const base = String(order?.status || '').trim() || '—'
  const purchaseOrderId = order?.id || (typeof orderOrId === 'string' ? orderOrId : '')
  if (!purchaseOrderId) return base
  if (getPendingPurchasePriceChange(purchaseOrderId)) return '变更中'
  const draft = (purchasePriceChangeState.orders || []).find(
    (o) => o.purchaseOrderId === purchaseOrderId && o.status === PURCHASE_PRICE_CHANGE_STATUS.DRAFT,
  )
  if (draft) return '变更草稿'
  const latest = listPurchasePriceChangesByOrderId(purchaseOrderId)[0]
  if (latest?.status === PURCHASE_PRICE_CHANGE_STATUS.REJECTED) return '变更已拒绝'
  return base
}

/** 待审价格变更时阻断收货 / 入库 / 结算 */
export function getPendingPurchasePriceChangeBlock(purchaseOrderId, actionLabel = '继续操作') {
  const pending = getPendingPurchasePriceChange(purchaseOrderId)
  if (!pending) return ''
  return `存在待审核的订单变更「${pending.changeNo}」，请先完成审核后再${actionLabel}`
}

export function canApplyPurchasePriceChange(order) {
  const status = String(order?.status || '').trim()
  return status === '进行中' || status === '已完成'
}

/** 组装并校验采购变更；失败返回 { ok: false } */
function supplierFieldsFromHeaders(headerOld, headerNew) {
  const oldName = String(headerOld?.supplier || '').trim()
  const newName = String(headerNew?.supplier || '').trim()
  const changed = Boolean(newName) && newName !== oldName
  return {
    supplierName: oldName,
    oldSupplierId: oldName,
    oldSupplierName: oldName,
    newSupplierId: changed ? newName : '',
    newSupplierName: changed ? newName : '',
  }
}

function buildPurchasePriceChangePayload({
  purchaseOrder,
  lines,
  reasonType,
  reason,
  taxModeExcluding = true,
  newSupplierId,
  headerOld,
  headerNew,
}) {
  if (!canApplyPurchasePriceChange(purchaseOrder)) {
    return { ok: false, message: '仅「进行中 / 已完成」的采购订单可申请订单变更' }
  }
  const originHeader = snapshotPurchaseOrderChangeHeader(headerOld || purchaseOrder)
  const nextHeader = snapshotPurchaseOrderChangeHeader({
    ...(headerNew || originHeader),
    supplier:
      headerNew?.supplier != null && headerNew?.supplier !== ''
        ? headerNew.supplier
        : newSupplierId || originHeader.supplier,
  })
  if (!String(nextHeader.supplier || '').trim()) {
    return { ok: false, message: '请选择供应商' }
  }
  const supplierFields = supplierFieldsFromHeaders(originHeader, nextHeader)
  if (isPurchasePriceChangeSupplierChanged(supplierFields)) {
    if (purchaseOrderHasAnyReceiptOrInbound(purchaseOrder)) {
      return { ok: false, message: '订单已有收货/入库，不可更换供应商' }
    }
  }
  const prepared = (lines || []).map((row) =>
    recalcPurchasePriceChangeLine({ ...row }, { taxModeExcluding: taxModeExcluding !== false }),
  )
  for (const row of prepared) {
    if (!row.cancelled || row.oldCancelled) continue
    const line = findPoLineForPriceChange(purchaseOrder, row)
    if (line && poLineHasReceiptOrInboundDoc(purchaseOrder, line)) {
      return {
        ok: false,
        message: `明细「${row.productName || row.productCode || row.poLineId}」已生成收货单或入库单，无法取消行`,
      }
    }
  }
  for (const row of prepared) {
    if (row.cancelled) continue
    if (
      isNewPurchasePriceChangeLine(row) &&
      hasSettleUnit(row) &&
      !(Number(row.newPurchaseQty) > 0)
    ) {
      return {
        ok: false,
        message: `新增明细「${row.productName || row.productCode || '未命名'}」请填写采购数量`,
      }
    }
    if (isNewPurchasePriceChangeLine(row) && !(Number(row.newQty) > 0)) {
      return {
        ok: false,
        message: `新增明细「${row.productName || row.productCode || '未命名'}」请填写${hasSettleUnit(row) ? '结算数量' : '采购数量'}`,
      }
    }
    const minQty = Number(row.receivedOrInboundQty) || 0
    const nextQty = Number(row.newQty) || 0
    if (nextQty + 1e-9 < minQty) {
      const qtyName = hasSettleUnit(row) ? '新结算数量' : '新采购数量'
      return {
        ok: false,
        message: `明细「${row.productName || row.productCode || row.poLineId}」${qtyName}不能小于已收/已入数量 ${minQty}`,
      }
    }
  }
  const summary = summarizePurchasePriceChangeLines(prepared)
  const headerChanged = isPurchaseOrderChangeHeaderChanged(originHeader, nextHeader)
  if (!summary.changedCount && !headerChanged) {
    return { ok: false, message: '请至少修改一项订单信息或一行明细' }
  }
  if (!reasonType) {
    return { ok: false, message: '请选择变更原因' }
  }
  return {
    ok: true,
    prepared,
    summary,
    supplierFields,
    headerOld: originHeader,
    headerNew: nextHeader,
    reasonType,
    reasonText: String(reason || '').trim(),
    taxModeExcluding: taxModeExcluding !== false,
  }
}

/**
 * 新建采购订单变更；asDraft=true 暂存草稿，否则直接进待审核
 */
export function submitPurchasePriceChange({
  purchaseOrder,
  lines,
  reasonType,
  reason,
  taxModeExcluding = true,
  operator = 'admin1',
  asDraft = false,
  newSupplierId,
  headerOld,
  headerNew,
}) {
  if (getBlockingPurchasePriceChange(purchaseOrder.id)) {
    return { ok: false, message: '已有草稿或待审核的订单变更，请先处理后再发起' }
  }
  const built = buildPurchasePriceChangePayload({
    purchaseOrder,
    lines,
    reasonType,
    reason,
    taxModeExcluding,
    newSupplierId,
    headerOld,
    headerNew,
  })
  if (!built.ok) return built

  const now = dayjs().format('YYYY-MM-DD HH:mm')
  const record = {
    id: `ppc-${Date.now()}`,
    changeNo: nextChangeNo(),
    purchaseOrderId: purchaseOrder.id,
    purchaseOrderNo: purchaseOrder.orderNo,
    ...built.supplierFields,
    headerOld: built.headerOld,
    headerNew: built.headerNew,
    status: asDraft ? PURCHASE_PRICE_CHANGE_STATUS.DRAFT : PURCHASE_PRICE_CHANGE_STATUS.PENDING,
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
  purchasePriceChangeState.orders.unshift(record)
  persist()

  if (asDraft) {
    return { ok: true, record, message: '已暂存为草稿' }
  }

  if (isAutoApproveEnabled(AUTO_APPROVE_TYPES.PURCHASE_ORDER_PRICE_CHANGE)) {
    const approved = approvePurchasePriceChange(record.id, operator, '系统自动审批通过', {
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

/** 更新草稿/已驳回采购变更内容 */
export function updatePurchasePriceChange(
  id,
  {
    purchaseOrder,
    lines,
    reasonType,
    reason,
    taxModeExcluding = true,
    newSupplierId,
    headerOld,
    headerNew,
  },
) {
  const change = purchasePriceChangeState.orders.find((o) => o.id === id)
  if (!change) return { ok: false, message: '订单变更单不存在' }
  if (
    change.status !== PURCHASE_PRICE_CHANGE_STATUS.DRAFT &&
    change.status !== PURCHASE_PRICE_CHANGE_STATUS.REJECTED
  ) {
    return { ok: false, message: '仅草稿或已驳回可编辑' }
  }
  const order = purchaseOrder || getPurchaseOrderById(change.purchaseOrderId)
  if (!order) return { ok: false, message: '采购订单不存在' }
  const built = buildPurchasePriceChangePayload({
    purchaseOrder: order,
    lines,
    reasonType,
    reason,
    taxModeExcluding,
    newSupplierId,
    headerOld,
    headerNew,
  })
  if (!built.ok) return built
  Object.assign(change, built.supplierFields)
  change.headerOld = built.headerOld
  change.headerNew = built.headerNew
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
export function submitExistingPurchasePriceChange(id, operator = 'admin1') {
  const change = purchasePriceChangeState.orders.find((o) => o.id === id)
  if (!change) return { ok: false, message: '订单变更单不存在' }
  if (
    change.status !== PURCHASE_PRICE_CHANGE_STATUS.DRAFT &&
    change.status !== PURCHASE_PRICE_CHANGE_STATUS.REJECTED
  ) {
    return { ok: false, message: '仅草稿或已驳回可提交审核' }
  }
  const order = getPurchaseOrderById(change.purchaseOrderId)
  if (!order) return { ok: false, message: '采购订单不存在' }
  const built = buildPurchasePriceChangePayload({
    purchaseOrder: order,
    lines: change.lines,
    reasonType: change.reasonType,
    reason: change.reason,
    taxModeExcluding: change.taxModeExcluding,
    newSupplierId: change.newSupplierId,
  })
  if (!built.ok) return built

  const now = dayjs().format('YYYY-MM-DD HH:mm')
  change.status = PURCHASE_PRICE_CHANGE_STATUS.PENDING
  change.submitter = operator
  change.submittedAt = now
  change.approver = ''
  change.approvedAt = ''
  change.opinion = ''
  change.autoApproved = false
  change.lines = built.prepared
  persist()

  if (isAutoApproveEnabled(AUTO_APPROVE_TYPES.PURCHASE_ORDER_PRICE_CHANGE)) {
    const approved = approvePurchasePriceChange(change.id, operator, '系统自动审批通过', {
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
export function withdrawPurchasePriceChange(id) {
  const change = purchasePriceChangeState.orders.find((o) => o.id === id)
  if (!change) return { ok: false, message: '订单变更单不存在' }
  if (change.status !== PURCHASE_PRICE_CHANGE_STATUS.PENDING) {
    return { ok: false, message: '仅待审核单据可撤消审核' }
  }
  change.status = PURCHASE_PRICE_CHANGE_STATUS.DRAFT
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
export function cancelPurchasePriceChange(id) {
  const change = purchasePriceChangeState.orders.find((o) => o.id === id)
  if (!change) return { ok: false, message: '订单变更单不存在' }
  if (
    change.status !== PURCHASE_PRICE_CHANGE_STATUS.DRAFT &&
    change.status !== PURCHASE_PRICE_CHANGE_STATUS.REJECTED
  ) {
    return { ok: false, message: '待审变更单请先撤消审核后再作废' }
  }
  change.status = PURCHASE_PRICE_CHANGE_STATUS.CANCELLED
  persist()
  return { ok: true, change, message: '已作废' }
}

function findPoLineForPriceChange(order, row) {
  if (isNewPurchasePriceChangeLine(row)) return null
  const lines = order?.lineItems || []
  if (row?.poLineId) {
    const byId = lines.find((l) => l.id === row.poLineId)
    if (byId) return byId
  }
  const code = String(row?.productCode || '').trim()
  if (!code) return null
  const hits = lines.filter((l) => String(l.productCode || l.itemCode || '').trim() === code)
  return hits.length === 1 ? hits[0] : null
}

function applySupplierHeader(order, change) {
  if (!isPurchasePriceChangeSupplierChanged(change)) return false
  const name = String(change.newSupplierName || change.newSupplierId || '').trim()
  if (!name) return false
  order.supplier = name
  for (const line of order.lineItems || []) {
    if (line.supplier != null) line.supplier = name
  }
  return true
}

/** 未取消行行交期最晚值回写订单头 deliveryDate */
function syncPurchaseOrderHeaderDeliveryDate(order, changeLines) {
  const latest = resolveLatestDeliveryDateFromLines(changeLines)
  if (!latest) return
  order.deliveryDate = latest
}

function applyApprovedHeader(order, change) {
  const headerNew = change.headerNew
  if (!headerNew) {
    const supplierApplied = applySupplierHeader(order, change)
    syncPurchaseOrderHeaderDeliveryDate(order, change.lines || [])
    return supplierApplied
  }
  PURCHASE_ORDER_CHANGE_HEADER_KEYS.forEach((key) => {
    if (headerNew[key] === undefined) return
    if (key === 'leadTimeDays') {
      order.leadTimeDays = headerNew[key] === '' ? null : Number(headerNew[key])
      return
    }
    order[key] = headerNew[key]
  })
  const oldName = String(change.headerOld?.supplier || change.oldSupplierName || '').trim()
  const newName = String(headerNew.supplier || '').trim()
  if (newName && newName !== oldName) {
    for (const line of order.lineItems || []) {
      if (line.supplier != null) line.supplier = newName
    }
  }
  return isPurchaseOrderChangeHeaderChanged(change.headerOld || {}, headerNew)
}

function applyApprovedPrices(change) {
  const order = getPurchaseOrderById(change.purchaseOrderId)
  if (!order) return { ok: false, message: '采购订单不存在' }
  const taxModeExcluding = change.taxModeExcluding !== false
  let appliedCount = 0

  if (applyApprovedHeader(order, change)) {
    appliedCount += 1
  }

  for (const row of change.lines || []) {
    if (!isPurchasePriceChangeLineChanged(row)) continue
    if (isNewPurchasePriceChangeLine(row)) {
      const purchaseQty = Number(row.newPurchaseQty ?? row.newQty) || 0
      const line = createPoLineItem({
        id: row.poLineId,
        productId: row.productId || '',
        productName: row.productName || '',
        productCode: row.productCode || '',
        itemName: row.productName || '',
        itemCode: row.productCode || '',
        itemType: row.itemType || '物料',
        category: row.category || '',
        specModel: row.specModel || '',
        material: row.material || '',
        variantSummary: row.variantSummary || '',
        unit: row.purchaseUnit || row.unit || '个',
        purchaseQty,
        settleUnit: row.settleUnit || '',
        settleQty: row.settleUnit ? Number(row.newQty) || 0 : undefined,
        standardUnitWeight: row.standardUnitWeight,
        taxRate: Number(row.taxRate) || 13,
        unitPriceExTax: Number(row.newUnitPriceExTax) || 0,
        unitPriceInTax: Number(row.newUnitPriceInTax) || 0,
        deliveryDate: String(row.newDeliveryDate || '').trim(),
        receivingLocationType: row.receivingLocationType || order.receivingLocationType || '',
        receivingWarehouse: row.receivingWarehouse || order.receivingWarehouse || '',
        supplier: order.supplier || '',
        urgency: '正常',
      })
      recalcPoLine(line)
      if (!Array.isArray(order.lineItems)) order.lineItems = []
      order.lineItems.push(line)
      row.poLineId = line.id
      appliedCount += 1
      continue
    }
    const line = findPoLineForPriceChange(order, row)
    if (!line) continue

    line.cancelled = Boolean(row.cancelled)
    if (row.cancelled) {
      line.purchaseQty = 0
      if (line.settleQty != null) line.settleQty = 0
    } else if (hasSettleUnit(line)) {
      line.settleQty = Number(row.newQty) || 0
      line.purchaseQty = Number(row.newPurchaseQty) || 0
    } else if (row.newQty != null && Number.isFinite(Number(row.newQty))) {
      line.purchaseQty = Number(row.newQty) || 0
    } else if (row.newPurchaseQty != null && Number.isFinite(Number(row.newPurchaseQty))) {
      line.purchaseQty = Number(row.newPurchaseQty) || 0
    }

    const delivery = String(row.newDeliveryDate || '').trim()
    if (!row.cancelled && delivery) {
      line.deliveryDate = delivery
    }

    const priceChanged =
      Math.abs((Number(row.newUnitPriceExTax) || 0) - (Number(row.oldUnitPriceExTax) || 0)) >
        1e-9 ||
      Math.abs((Number(row.newUnitPriceInTax) || 0) - (Number(row.oldUnitPriceInTax) || 0)) > 1e-9

    if (priceChanged && !row.cancelled) {
      if (taxModeExcluding) {
        const newEx = Number(row.newUnitPriceExTax)
        if (Number.isFinite(newEx)) line.unitPriceExTax = newEx
      } else {
        const rate = Number(line.taxRate) || 0
        const newIn = Number(row.newUnitPriceInTax)
        const inTax = Number.isFinite(newIn) ? newIn : Number(line.unitPriceInTax) || 0
        line.unitPriceInTax = inTax
        line.unitPriceExTax = rate >= 0 ? Math.round((inTax / (1 + rate / 100)) * 100) / 100 : inTax
      }
    }

    recalcPoLine(line)
    row.poLineId = line.id
    appliedCount += 1
  }

  syncPurchaseOrderHeaderDeliveryDate(order, change.lines || [])

  if (!appliedCount) {
    return { ok: false, message: '未能回写订单（未匹配到采购明细行），请重新发起订单变更' }
  }
  recalcPurchaseOrderTotals(order)
  order.updater = change.approver || change.submitter || order.updater || 'admin1'
  order.updatedAt = dayjs().format('YYYY-MM-DD HH:mm:ss')
  // 触发明细表与汇总刷新
  order.lineItems = [...(order.lineItems || [])]
  return { ok: true, order, appliedCount }
}

export function approvePurchasePriceChange(id, operator = 'admin1', opinion = '', extra = {}) {
  const change = purchasePriceChangeState.orders.find((o) => o.id === id)
  if (!change) return { ok: false, message: '订单变更单不存在' }
  if (change.status !== PURCHASE_PRICE_CHANGE_STATUS.PENDING) {
    return { ok: false, message: '仅待审核单据可通过' }
  }
  const applied = applyApprovedPrices(change)
  if (!applied.ok) return applied
  change.status = PURCHASE_PRICE_CHANGE_STATUS.APPROVED
  change.approver = operator
  change.approvedAt = dayjs().format('YYYY-MM-DD HH:mm')
  change.opinion = opinion || '同意'
  change.autoApproved = Boolean(extra.autoApproved)
  persist()
  return { ok: true, change, message: '订单变更已通过，订单信息已更新' }
}

export function rejectPurchasePriceChange(id, operator = 'admin1', opinion = '') {
  const change = purchasePriceChangeState.orders.find((o) => o.id === id)
  if (!change) return { ok: false, message: '订单变更单不存在' }
  if (change.status !== PURCHASE_PRICE_CHANGE_STATUS.PENDING) {
    return { ok: false, message: '仅待审核单据可驳回' }
  }
  change.status = PURCHASE_PRICE_CHANGE_STATUS.REJECTED
  change.approver = operator
  change.approvedAt = dayjs().format('YYYY-MM-DD HH:mm')
  change.opinion = opinion || '驳回'
  persist()
  return { ok: true, change, message: '订单变更已驳回' }
}
