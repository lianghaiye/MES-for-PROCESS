import { reactive, watch } from 'vue'
import dayjs from 'dayjs'
import {
  cloneProcessPurchaseReturns,
  createPurchaseReturn,
  createPurchaseReturnOutboundLine,
  createPurchaseReturnOutboundOrder,
  deriveHeaderOutboundStatus,
  flattenReturnOutboundLines,
  generatePurchaseReturnNo,
} from '@/mock/purchaseReturns'
import { persistJson, safeSetItem } from '@/utils/safeStorage'
import {
  hasUninboundReturn,
  needsOutbound,
  normalizeReturnLineQty,
} from '@/utils/purchaseReturnStock'

const STORAGE_KEY = 'i_doms_purchase_returns'
const SEED_VERSION_KEY = 'i_doms_purchase_returns_seed_v'
/** v8：清空离散制造演示采购退货单 */
const CURRENT_SEED_VERSION = '8'

function loadFromStorage() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw)
      if (Array.isArray(parsed.returns)) return parsed.returns.map(normalizeReturn)
    }
  } catch {
    /* ignore */
  }
  return null
}

function shouldReseed() {
  return localStorage.getItem(SEED_VERSION_KEY) !== CURRENT_SEED_VERSION
}

function persist() {
  persistJson(STORAGE_KEY, { returns: purchaseReturnState.returns })
  safeSetItem(SEED_VERSION_KEY, CURRENT_SEED_VERSION)
}

/**
 * 未入库退货确认即完成（无需出库）；已入库退货以出库完成为准
 */
export function deriveReturnDocStatus(row, preferredStatus) {
  if (preferredStatus === '作废' || row?.status === '作废') return '作废'
  if (!needsOutbound(row) && !hasReturnOutboundOrder(row)) {
    if (preferredStatus === '已完成' || row?.status === '已完成') return '已完成'
    return '新建'
  }
  const outboundStatus = row?.outboundStatus || '待出库'
  if (outboundStatus === '已出库') return '已完成'
  if (hasReturnOutboundOrder(row) || outboundStatus === '出库中' || outboundStatus === '部分出库') {
    return '进行中'
  }
  if (preferredStatus === '进行中' || preferredStatus === '新建') return preferredStatus
  return '新建'
}

export function hasReturnOutboundOrder(row) {
  if (!row) return false
  if (Array.isArray(row.outboundOrders) && row.outboundOrders.length) return true
  if (String(row.outboundOrderNo || '').trim()) return true
  if (String(row.outboundOrderId || '').trim()) return true
  return false
}

function migrateLegacyOutboundOrders(row) {
  if (Array.isArray(row.outboundOrders) && row.outboundOrders.length) {
    return row.outboundOrders.map((o) =>
      createPurchaseReturnOutboundOrder({
        ...o,
        lineItems: (o.lineItems || []).map((l) => createPurchaseReturnOutboundLine(l)),
      }),
    )
  }
  const no = String(row.outboundOrderNo || '').trim()
  // 无单号或逗号拼接的旧数据且无 outboundOrders 时无法还原，保持空
  if (!no || no.includes(',')) return []
  return [
    createPurchaseReturnOutboundOrder({
      id: row.outboundOrderId || `out-legacy-${row.id}`,
      outboundOrderNo: no,
      shipWarehouse: row.shipWarehouse || '',
      outboundStatus: row.outboundStatus || '待出库',
      creator: row.updater || row.creator || 'admin1',
      createdAt: row.updatedAt || row.createdAt,
      lineItems: (row.lineItems || []).map((l) =>
        createPurchaseReturnOutboundLine({
          returnLineId: l.id,
          productName: l.productName,
          productCode: l.productCode,
          specModel: l.specModel,
          material: l.material,
          applyQty: Number(l.returnQty) || 0,
          actualQty: row.outboundStatus === '已出库' ? Number(l.returnQty) || 0 : 0,
          unit: l.unit,
        }),
      ),
    }),
  ]
}

function syncOutboundHeaderFields(row) {
  const orders = row.outboundOrders || []
  row.outboundStatus = deriveHeaderOutboundStatus(orders)
  row.outboundOrderNo = orders
    .map((o) => o.outboundOrderNo)
    .filter(Boolean)
    .join(',')
  row.outboundOrderId = orders[0]?.id || ''
  const whs = [...new Set(orders.map((o) => o.shipWarehouse).filter(Boolean))]
  if (whs.length) row.shipWarehouse = whs[0]
}

function normalizeReturn(row) {
  const r = { ...row }
  if (!Array.isArray(r.lineItems)) r.lineItems = []
  r.lineItems = r.lineItems.map((l) => normalizeReturnLineQty(l))
  r.outboundOrders = migrateLegacyOutboundOrders(r)
  r.applyOutbound = hasReturnOutboundOrder(r) || Boolean(r.applyOutbound)
  if (r.outboundOrders.length) {
    syncOutboundHeaderFields(r)
  } else if (!needsOutbound(r)) {
    r.outboundStatus = '无需出库'
    r.outboundOrderNo = ''
    r.outboundOrderId = ''
  } else if (!r.outboundStatus || r.outboundStatus === '无需出库') {
    r.outboundStatus = '待出库'
  }
  if (!r.creator) r.creator = r.purchaser || 'admin1'
  if (!r.updater) r.updater = r.creator
  if (!r.updatedAt) r.updatedAt = r.createdAt || dayjs().format('YYYY-MM-DD HH:mm:ss')
  if (r.createdAt && String(r.createdAt).length === 10) {
    r.createdAt = `${r.createdAt} 00:00:00`
  }
  if (r.status !== '作废') {
    r.status = deriveReturnDocStatus(r, r.status === '已完成' ? '已完成' : undefined)
  }
  if (!r.shipWarehouse) {
    const fromLines = [...new Set(r.lineItems.map((l) => l.shipWarehouse).filter(Boolean))]
    r.shipWarehouse = fromLines[0] || ''
  }
  return r
}

function missingProcessDemoReturns(list) {
  const existing = new Set((list || []).map((row) => row.returnNo))
  return cloneProcessPurchaseReturns().filter((row) => !existing.has(row.returnNo))
}

/** 列表进入时补齐从采购订单生成的多明细演示退货单。已有单号不重复插入。 */
export function ensureProcessDemoPurchaseReturns() {
  const missing = missingProcessDemoReturns(purchaseReturnState.returns)
  if (!missing.length) return
  purchaseReturnState.returns.unshift(...missing.map(normalizeReturn))
}

function initReturns() {
  const list = shouldReseed() ? [] : loadFromStorage() || []
  return [...missingProcessDemoReturns(list), ...list].map(normalizeReturn)
}

export const purchaseReturnState = reactive({
  returns: initReturns(),
})

persist()

watch(
  () => purchaseReturnState.returns,
  () => persist(),
  { deep: true },
)

function nowText() {
  return dayjs().format('YYYY-MM-DD HH:mm:ss')
}

export function getPurchaseReturnById(id) {
  return purchaseReturnState.returns.find((r) => r.id === id) || null
}

export function canEditPurchaseReturn(row) {
  return row?.status === '新建'
}

export function canVoidPurchaseReturn(row) {
  return row?.status === '新建'
}

export function canGeneratePurchaseReturnOutbound(row) {
  return row?.status === '新建' && needsOutbound(row)
}

export function canConfirmUninboundPurchaseReturn(row) {
  return row?.status === '新建' && !needsOutbound(row) && hasUninboundReturn(row)
}

export function addPurchaseReturn(partial = {}) {
  const returnNo =
    String(partial.returnNo || '').trim() || generatePurchaseReturnNo(purchaseReturnState.returns)
  const row = createPurchaseReturn({
    ...partial,
    returnNo,
    status: '新建',
    outboundOrders: [],
    createdAt: nowText(),
    updatedAt: nowText(),
  })
  const normalized = normalizeReturn(row)
  purchaseReturnState.returns.unshift(normalized)
  return normalized
}

export function updatePurchaseReturn(id, patch = {}) {
  const idx = purchaseReturnState.returns.findIndex((r) => r.id === id)
  if (idx < 0) return null
  const current = purchaseReturnState.returns[idx]
  if (current.status === '新建') {
    Object.assign(current, patch, {
      status: '新建',
      updater: patch.updater || 'admin1',
      updatedAt: nowText(),
    })
  } else {
    const allowed = [
      'status',
      'outboundStatus',
      'outboundOrderNo',
      'outboundOrderId',
      'outboundOrders',
      'updater',
      'updatedAt',
    ]
    const safePatch = {}
    allowed.forEach((k) => {
      if (k in patch) safePatch[k] = patch[k]
    })
    Object.assign(current, safePatch, { updater: patch.updater || 'admin1', updatedAt: nowText() })
  }
  purchaseReturnState.returns[idx] = normalizeReturn(current)
  return purchaseReturnState.returns[idx]
}

export function voidPurchaseReturn(id) {
  const row = getPurchaseReturnById(id)
  if (!row) return { ok: false, message: '退货单不存在' }
  if (!canVoidPurchaseReturn(row)) {
    return { ok: false, message: '仅「新建」状态的退货单可作废' }
  }
  row.status = '作废'
  row.updater = 'admin1'
  row.updatedAt = nowText()
  return { ok: true, message: '已作废' }
}

function trySyncPoInbound(normalized) {
  if (
    normalized.status !== '已完成' ||
    !(normalized.purchaseOrderId || normalized.purchaseOrderNo)
  ) {
    return
  }
  try {
    // eslint-disable-next-line global-require
    const {
      purchaseOrderState,
      syncPurchaseOrderInboundStatus,
    } = require('@/store/purchaseOrderStore')
    const po =
      (normalized.purchaseOrderId &&
        purchaseOrderState.orders.find((o) => o.id === normalized.purchaseOrderId)) ||
      (normalized.purchaseOrderNo &&
        purchaseOrderState.orders.find((o) => o.orderNo === normalized.purchaseOrderNo)) ||
      null
    if (po) syncPurchaseOrderInboundStatus(po)
  } catch {
    /* ignore */
  }
}

/** 仅未入库退货：确认后单据完成，不出库 */
export function confirmUninboundPurchaseReturn(id) {
  const row = getPurchaseReturnById(id)
  if (!row) return { ok: false, message: '退货单不存在' }
  if (!canConfirmUninboundPurchaseReturn(row)) {
    if (row.status !== '新建') return { ok: false, message: '仅「新建」状态的退货单可确认' }
    if (needsOutbound(row)) {
      return { ok: false, message: '存在已入库退货，请申请出库后再完成' }
    }
    return { ok: false, message: '请先填写未入库退货数量' }
  }
  row.status = '已完成'
  row.outboundStatus = '无需出库'
  row.updater = 'admin1'
  row.updatedAt = nowText()
  const normalized = normalizeReturn(row)
  const idx = purchaseReturnState.returns.findIndex((r) => r.id === id)
  if (idx >= 0) purchaseReturnState.returns[idx] = normalized
  trySyncPoInbound(normalized)
  return { ok: true, message: '已确认，退货完成（无需出库）' }
}

function nextOutboundSeq(existingNos = []) {
  let max = 0
  existingNos.forEach((no) => {
    const m = String(no || '').match(/-(\d{3})$/)
    if (m) max = Math.max(max, Number(m[1]) || 0)
  })
  return max
}

/**
 * 按出货仓库拆分生成退货出库单：新建 → 进行中
 * @param {string} id
 * @param {Array|{lineId,issueQty,shipWarehouse,...}|null} lines 弹窗提交明细；空则按退货清单全量出库
 * @param {{ shipDate?: string, remark?: string }} extra
 */
export function generateOutboundFromReturn(id, lines = null, extra = {}) {
  const row = getPurchaseReturnById(id)
  if (!row) return { ok: false, message: '退货单不存在' }
  if (row.status === '作废') return { ok: false, message: '已作废的退货单不可生成出库单' }
  if (row.status !== '新建') {
    return { ok: false, message: '仅「新建」状态的退货单可生成出库单' }
  }
  if (!needsOutbound(row)) {
    return { ok: false, message: '本单无已入库退货，无需出库，请直接确认退货' }
  }
  const shipDate = String(extra.shipDate || '').trim()
  if (!shipDate) return { ok: false, message: '请选择出货日期' }

  const sourceLines = row.lineItems || []
  if (!sourceLines.length) {
    return { ok: false, message: '退货清单为空，无法生成出库单' }
  }

  const submitItems =
    Array.isArray(lines) && lines.length
      ? lines.filter((item) => (Number(item.issueQty) || 0) > 0)
      : sourceLines
          .filter((l) => (Number(l.inboundReturnQty) || 0) > 0)
          .map((l) => ({
            lineId: l.id,
            issueQty: Number(l.inboundReturnQty) || 0,
            shipWarehouse: l.shipWarehouse,
            remark: l.remark,
            unit: l.unit,
          }))

  if (!submitItems.length) return { ok: false, message: '请至少填写一行出库数量' }

  for (const item of submitItems) {
    const line = sourceLines.find((l) => l.id === item.lineId)
    if (!line) return { ok: false, message: '存在无效的退货明细行' }
    if (!String(item.shipWarehouse || '').trim()) {
      return {
        ok: false,
        message: `请为「${line.productName || line.productCode || '明细'}」选择出库仓库`,
      }
    }
    const qty = Number(item.issueQty) || 0
    const maxQty = Number(line.inboundReturnQty) || 0
    if (qty > maxQty + 1e-9) {
      return {
        ok: false,
        message: `物料「${line.productName || line.productCode}」出库数量不能超过已入库退货数量`,
      }
    }
  }

  const stamp = dayjs().format('YYMMDD')
  const groups = new Map()
  submitItems.forEach((item) => {
    const line = sourceLines.find((l) => l.id === item.lineId)
    if (!line) return
    if (item.shipWarehouse) line.shipWarehouse = item.shipWarehouse
    if (item.remark != null) line.remark = item.remark
    if (item.barcodeType != null) line.barcodeType = item.barcodeType
    if (item.blankSizeText != null) line.blankSizeText = item.blankSizeText
    const wh = String(item.shipWarehouse || '').trim()
    if (!groups.has(wh)) groups.set(wh, [])
    groups.get(wh).push({ line, issueQty: Number(item.issueQty) || 0 })
  })

  let seq = nextOutboundSeq(
    purchaseReturnState.returns.flatMap((r) =>
      (r.outboundOrders || []).map((o) => o.outboundOrderNo),
    ),
  )
  const now = nowText()
  const orders = []
  groups.forEach((groupLines, warehouse) => {
    seq += 1
    const outboundOrderNo = `CKTH-${stamp}-${String(seq).padStart(3, '0')}`
    orders.push(
      createPurchaseReturnOutboundOrder({
        id: `out-return-${row.id}-${seq}`,
        outboundOrderNo,
        shipWarehouse: warehouse,
        shipDate,
        remark: extra.remark || '',
        outboundStatus: '出库中',
        creator: 'admin1',
        createdAt: now,
        confirmer: '',
        confirmedAt: '',
        lineItems: groupLines.map(({ line, issueQty }) =>
          createPurchaseReturnOutboundLine({
            returnLineId: line.id,
            productName: line.productName,
            productCode: line.productCode,
            specModel: line.specModel,
            material: line.material,
            applyQty: issueQty,
            actualQty: 0,
            unit: line.unit,
          }),
        ),
      }),
    )
  })

  row.outboundOrders = orders
  syncOutboundHeaderFields(row)
  row.outboundStatus = '出库中'
  row.status = '进行中'
  if (extra.remark != null) row.remark = extra.remark
  row.updater = 'admin1'
  row.updatedAt = now

  const nos = orders.map((o) => o.outboundOrderNo).join('、')
  return {
    ok: true,
    message: `已按仓库生成 ${orders.length} 张出库单：${nos}`,
    count: orders.length,
    orders,
  }
}

/** 同步关联出库单状态（全部已出库 → 退货单已完成） */
export function syncReturnOutboundStatus(id, outboundOrderId, outboundStatus) {
  const row = getPurchaseReturnById(id)
  if (!row || row.status === '作废') return null
  const order = (row.outboundOrders || []).find((o) => o.id === outboundOrderId)
  if (order) {
    order.outboundStatus = outboundStatus
    if (outboundStatus === '已出库') {
      order.confirmedAt = order.confirmedAt || nowText()
      order.confirmer = order.confirmer || 'admin1'
      ;(order.lineItems || []).forEach((l) => {
        if (!(Number(l.actualQty) > 0)) l.actualQty = Number(l.applyQty) || 0
      })
    }
  } else {
    row.outboundStatus = outboundStatus
  }
  syncOutboundHeaderFields(row)
  if (row.outboundStatus === '已出库') {
    row.status = '已完成'
  } else if (hasReturnOutboundOrder(row)) {
    row.status = '进行中'
  }
  row.updater = 'admin1'
  row.updatedAt = nowText()
  const normalized = normalizeReturn(row)
  trySyncPoInbound(normalized)
  return normalized
}

export function listReturnOutboundLines(row) {
  return flattenReturnOutboundLines(row)
}

export function listReturnOperators() {
  const set = new Set()
  purchaseReturnState.returns.forEach((r) => {
    ;[r.creator, r.updater, r.purchaser].filter(Boolean).forEach((n) => set.add(n))
  })
  if (!set.size) {
    ;['admin1', '管理员', '张三', '李四'].forEach((n) => set.add(n))
  }
  return [...set].map((v) => ({ label: v, value: v }))
}
