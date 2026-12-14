/**
 * 备件申领：申请 → 审批 → 生成「备件出库」→ 确认出库真扣库存
 */
import { reactive, watch } from 'vue'
import dayjs from 'dayjs'
import {
  SPARE_DEFAULT_WAREHOUSE,
  SPARE_REQ_AUDIT,
  SPARE_REQ_AUDIT_OPTIONS,
  createSpareRequisitionSeed,
} from '@/mock/spareRequisitionSeed'
import {
  appendOutboundOrder,
  getOutboundOrderById,
  resolveOutboundInitialStatus,
} from '@/store/outboundStore'
import { OUTBOUND_SOURCE } from '@/mock/outboundOptions'
import { AUTO_APPROVE_TYPES, isAutoApproveEnabled } from '@/store/functionParamStore'
import { getStockQty } from '@/store/stockStore'
import { getEquipmentSparePartById } from '@/store/equipmentSparePartStore'
import {
  appendEquipmentTemplateOperationLog,
  seedEquipmentCreateLog,
} from '@/utils/equipmentTemplateOperationLog'

function logOp(record, action, remark, operator) {
  if (!record) return null
  if (action !== '创建') seedEquipmentCreateLog(record)
  return appendEquipmentTemplateOperationLog(record, {
    operator: operator || record.updater || record.creator || record.applicant || 'admin1',
    action,
    remark: remark || '',
  })
}

export { SPARE_REQ_AUDIT, SPARE_REQ_AUDIT_OPTIONS, SPARE_DEFAULT_WAREHOUSE }

const STORAGE_KEY = 'i_doms_spare_requisitions'
const SEED_VERSION_KEY = 'i_doms_spare_requisitions_seed_v'
const CURRENT_SEED_VERSION = '1'

function formatNow() {
  return dayjs().format('YYYY-MM-DD HH:mm:ss')
}

function loadItems() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    if (Array.isArray(parsed?.items)) return parsed.items
  } catch {
    /* ignore */
  }
  return null
}

function persist() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify({ items: spareRequisitionState.items }))
  localStorage.setItem(SEED_VERSION_KEY, CURRENT_SEED_VERSION)
}

function normalizeReq(row = {}) {
  return {
    ...row,
    auditStatus: row.auditStatus || SPARE_REQ_AUDIT.PENDING,
    rejectReason: row.rejectReason || '',
    outboundOrders: Array.isArray(row.outboundOrders) ? row.outboundOrders : [],
    lines: Array.isArray(row.lines) ? row.lines : [],
  }
}

function listOutboundRefs(row) {
  const refs = []
  ;(row.outboundOrders || []).forEach((r) => {
    if (r?.id || r?.docNo) refs.push({ id: r.id || '', docNo: r.docNo || '' })
  })
  if (row.outboundId || row.outboundDocNo) {
    const exists = refs.some(
      (r) =>
        (row.outboundId && r.id === row.outboundId) ||
        (row.outboundDocNo && r.docNo === row.outboundDocNo),
    )
    if (!exists) refs.push({ id: row.outboundId || '', docNo: row.outboundDocNo || '' })
  }
  return refs
}

function applyOutboundRefsToRecord(record, orders = []) {
  const refs = (orders || []).map((o) => ({ id: o.id, docNo: o.docNo }))
  record.outboundOrders = refs
  record.outboundId = refs[0]?.id || ''
  record.outboundDocNo = refs
    .map((r) => r.docNo)
    .filter(Boolean)
    .join('、')
  const statuses = (orders || []).map((o) => o.status).filter(Boolean)
  record.outboundStatus = statuses.length ? [...new Set(statuses)].join('/') : '待出库'
}

function enrich(row) {
  const r = normalizeReq(row)
  const refs = listOutboundRefs(r)
  let outboundStatus = r.outboundStatus || '—'
  if (refs.length) {
    const statuses = refs
      .map((ref) => {
        const order = ref.id ? getOutboundOrderById(ref.id) : null
        return order?.status || null
      })
      .filter(Boolean)
    if (statuses.length) outboundStatus = [...new Set(statuses)].join('/')
  }
  return {
    ...r,
    outboundStatus,
    outboundRefCount: refs.length,
  }
}

function createInitial() {
  const version = localStorage.getItem(SEED_VERSION_KEY)
  const cached = loadItems()
  if (version !== CURRENT_SEED_VERSION || !cached?.length) {
    const seeded = createSpareRequisitionSeed().map(normalizeReq)
    localStorage.setItem(SEED_VERSION_KEY, CURRENT_SEED_VERSION)
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ items: seeded }))
    return seeded
  }
  return cached.map(normalizeReq)
}

export const spareRequisitionState = reactive({
  items: createInitial(),
})

watch(
  () => spareRequisitionState.items,
  () => persist(),
  { deep: true },
)

/** 种子中已审批但尚未建出库的单据，启动时补建一次 */
function ensureSeedOutbounds() {
  spareRequisitionState.items.forEach((row) => {
    if (!row._needOutboundOnLoad) return
    if (listOutboundRefs(row).length) {
      delete row._needOutboundOnLoad
      return
    }
    if (row.auditStatus !== SPARE_REQ_AUDIT.APPROVED) return
    const result = createOutboundForSpareReq(row)
    if (result.ok) {
      applyOutboundRefsToRecord(row, result.orders || [])
      delete row._needOutboundOnLoad
    }
  })
}
ensureSeedOutbounds()

export function generateSpareReqNo(items = spareRequisitionState.items) {
  const ymd = dayjs().format('YYYYMMDD')
  const prefix = `BJSL${ymd}`
  const max = (items || []).reduce((m, r) => {
    const no = String(r.reqNo || '')
    if (!no.startsWith(prefix)) return m
    const seq = Number(no.slice(prefix.length)) || 0
    return Math.max(m, seq)
  }, 0)
  return `${prefix}${String(max + 1).padStart(4, '0')}`
}

export function listSpareRequisitions(filters = {}) {
  const auditStatus = filters.auditStatus
  const outboundStatus = String(filters.outboundStatus || '').trim()
  const reqNo = String(filters.reqNo || '').trim()
  const applicant = String(filters.applicant || '').trim()
  const equipment = String(filters.equipment || '').trim()
  return spareRequisitionState.items
    .map(enrich)
    .filter((row) => {
      if (auditStatus && row.auditStatus !== auditStatus) return false
      if (
        outboundStatus &&
        outboundStatus !== '—' &&
        !(row.outboundStatus || '').includes(outboundStatus)
      ) {
        return false
      }
      if (reqNo && !(row.reqNo || '').includes(reqNo)) return false
      if (applicant && !(row.applicant || '').includes(applicant)) return false
      if (
        equipment &&
        !`${row.equipmentCode || ''}${row.equipmentName || ''}`.includes(equipment)
      ) {
        return false
      }
      return true
    })
    .slice()
    .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')))
}

export function getSpareRequisitionById(id) {
  const row = spareRequisitionState.items.find((r) => r.id === id)
  return row ? enrich(row) : null
}

function normalizeLines(lines = [], defaultWarehouse = SPARE_DEFAULT_WAREHOUSE) {
  return (lines || [])
    .map((line, idx) => {
      const part = line.sparePartId ? getEquipmentSparePartById(line.sparePartId) : null
      const itemCode = String(line.itemCode || part?.code || '').trim()
      const itemName = String(line.itemName || part?.name || '').trim()
      const shipWarehouse =
        String(line.shipWarehouse || defaultWarehouse || SPARE_DEFAULT_WAREHOUSE).trim() ||
        SPARE_DEFAULT_WAREHOUSE
      const shipQty = Number(line.shipQty)
      return {
        id: line.id || `srl-${Date.now()}-${idx}`,
        sparePartId: line.sparePartId || part?.id || '',
        itemCode,
        itemName,
        itemType: '物料',
        specModel: line.specModel || part?.spec || '',
        material: line.material || part?.material || '',
        shipQty,
        unit: line.unit || part?.unit || '个',
        shipWarehouse,
        warehouseStockQty: getStockQty(shipWarehouse, itemCode),
      }
    })
    .filter((l) => l.itemCode && l.itemName)
}

/**
 * 按发货仓拆单生成「备件出库」
 * @returns {{ ok: boolean, orders?: object[], order?: object, message?: string }}
 */
function createOutboundForSpareReq(record) {
  const userName = record.applicant || '管理员'
  const remarkBase = record.remark
    ? `备件申领：${record.remark}`
    : `备件申领 ${record.reqNo || ''}`.trim()
  const outboundStatus = resolveOutboundInitialStatus('备件出库')
  const mappedLines = (record.lines || []).map((line) => ({
    itemCode: line.itemCode,
    itemName: line.itemName,
    itemType: '物料',
    specModel: line.specModel || '',
    material: line.material || '',
    shipQty: line.shipQty,
    unit: line.unit || '个',
    shipWarehouse:
      String(line.shipWarehouse || record.warehouse || SPARE_DEFAULT_WAREHOUSE).trim() ||
      SPARE_DEFAULT_WAREHOUSE,
    stockQty: line.warehouseStockQty ?? null,
    warehouseStockQty: line.warehouseStockQty ?? null,
    lineSource: '备件申领',
    sourceDocNo: record.reqNo || '',
    itemId: line.sparePartId || '',
  }))

  if (!mappedLines.length) {
    return { ok: false, message: '请至少添加一条备件明细' }
  }

  const groups = new Map()
  mappedLines.forEach((line) => {
    const wh = line.shipWarehouse
    if (!groups.has(wh)) groups.set(wh, [])
    groups.get(wh).push(line)
  })

  const orders = []
  let index = 0
  for (const [warehouse, lineItems] of groups) {
    index += 1
    const remark = groups.size > 1 ? `${remarkBase}（仓库：${warehouse}）` : remarkBase
    const result = appendOutboundOrder({
      id: `ob-sr-${Date.now()}-${index}-${Math.random().toString(36).slice(2, 5)}`,
      outboundType: '备件出库',
      status: outboundStatus,
      handler: userName,
      creator: userName,
      warehouseKeeper: userName,
      workshop: record.dept || '设备部',
      requisitionDept: record.dept || '设备部',
      sourceOrderNo:
        record.repairOrderNo ||
        record.maintainOrderNo ||
        (Array.isArray(record.relatedOrders) && record.relatedOrders[0]?.orderNo) ||
        record.reqNo ||
        '',
      spareReqId: record.id || '',
      spareReqNo: record.reqNo || '',
      materialReqId: record.id || '',
      materialReqNo: record.reqNo || '',
      warehouse,
      remark,
      sourceChannel: OUTBOUND_SOURCE.BUSINESS,
      lineItems,
    })
    if (!result.ok) {
      return { ok: false, message: result.message || `仓库「${warehouse}」生成出库单失败` }
    }
    orders.push(result.order)
  }
  return { ok: true, orders, order: orders[0] || null }
}

/** 提交备件申领；若开启自动审批则直接生成备件出库 */
export function submitSpareRequisition(payload = {}, operator = 'admin1') {
  const warehouse =
    String(payload.warehouse || SPARE_DEFAULT_WAREHOUSE).trim() || SPARE_DEFAULT_WAREHOUSE
  const lines = normalizeLines(payload.lines || [], warehouse)
  if (!lines.length) return { ok: false, message: '请至少添加一条备件明细' }
  for (const line of lines) {
    if (!Number(line.shipQty) || Number(line.shipQty) <= 0) {
      return { ok: false, message: `「${line.itemName || line.itemCode}」申领数量须大于 0` }
    }
    const part = line.sparePartId ? getEquipmentSparePartById(line.sparePartId) : null
    if (part?.archived) {
      return { ok: false, message: `「${part.name || part.code}」已归档，不能申领` }
    }
  }

  const autoApprove = isAutoApproveEnabled(AUTO_APPROVE_TYPES.SPARE_REQUISITION)
  const auditStatus = autoApprove ? SPARE_REQ_AUDIT.APPROVED : SPARE_REQ_AUDIT.PENDING
  const reqNo = generateSpareReqNo()
  const record = {
    id: `sr-${Date.now()}`,
    reqNo,
    auditStatus,
    rejectReason: '',
    applicant: payload.applicant || operator,
    dept: payload.dept || '设备部',
    warehouse,
    equipmentIds: Array.isArray(payload.equipmentIds) ? payload.equipmentIds.filter(Boolean) : [],
    equipments: Array.isArray(payload.equipments) ? payload.equipments : [],
    equipmentCode: payload.equipmentCode || '',
    equipmentName: payload.equipmentName || '',
    relatedOrderKeys: Array.isArray(payload.relatedOrderKeys)
      ? payload.relatedOrderKeys.filter(Boolean)
      : [],
    relatedOrders: Array.isArray(payload.relatedOrders) ? payload.relatedOrders : [],
    repairOrderNo: payload.repairOrderNo || '',
    maintainOrderNo: payload.maintainOrderNo || '',
    remark: payload.remark || '',
    lineCount: lines.length,
    totalQty: lines.reduce((s, l) => s + (Number(l.shipQty) || 0), 0),
    lines,
    outboundId: '',
    outboundDocNo: '',
    outboundStatus: '—',
    outboundOrders: [],
    auditor: '',
    auditedAt: '',
    createdAt: formatNow(),
  }

  let orders = []
  let order = null
  if (auditStatus === SPARE_REQ_AUDIT.APPROVED) {
    const outboundResult = createOutboundForSpareReq(record)
    if (!outboundResult.ok) return outboundResult
    orders = outboundResult.orders || []
    order = orders[0] || null
    applyOutboundRefsToRecord(record, orders)
    record.auditor = '系统自动审批'
    record.auditedAt = formatNow()
  }

  spareRequisitionState.items.unshift(record)
  logOp(
    record,
    auditStatus === SPARE_REQ_AUDIT.APPROVED ? '提交并审批' : '提交',
    record.reqNo || '',
    operator,
  )
  return { ok: true, record: enrich(record), order, orders }
}

export function approveSpareRequisition(id, auditor = '管理员') {
  const row = spareRequisitionState.items.find((r) => r.id === id)
  if (!row) return { ok: false, message: '申请单不存在' }
  if (normalizeReq(row).auditStatus !== SPARE_REQ_AUDIT.PENDING) {
    return { ok: false, message: '仅待审核申请可审核通过' }
  }
  if (!listOutboundRefs(row).length) {
    const outboundResult = createOutboundForSpareReq(row)
    if (!outboundResult.ok) return outboundResult
    applyOutboundRefsToRecord(row, outboundResult.orders || [])
  }
  row.auditStatus = SPARE_REQ_AUDIT.APPROVED
  row.rejectReason = ''
  row.auditor = auditor
  row.auditedAt = formatNow()
  logOp(row, '审核通过', row.outboundDocNo ? `生成出库 ${row.outboundDocNo}` : '审核通过', auditor)
  return { ok: true, record: enrich(row) }
}

export function rejectSpareRequisition(id, reason = '', auditor = '管理员') {
  const row = spareRequisitionState.items.find((r) => r.id === id)
  if (!row) return { ok: false, message: '申请单不存在' }
  if (normalizeReq(row).auditStatus !== SPARE_REQ_AUDIT.PENDING) {
    return { ok: false, message: '仅待审核申请可驳回' }
  }
  row.auditStatus = SPARE_REQ_AUDIT.REJECTED
  row.rejectReason = reason || ''
  row.auditor = auditor
  row.auditedAt = formatNow()
  logOp(row, '驳回', reason || '驳回', auditor)
  return { ok: true, record: enrich(row) }
}

/** 出库拒绝后回写备件申领出库状态 */
export function syncSpareReqOnOutboundRefuse(order) {
  if (!order) return null
  const id = order.id
  const docNo = order.docNo
  const reqId = order.spareReqId || order.materialReqId
  const reqNo = order.spareReqNo || order.materialReqNo
  const row = spareRequisitionState.items.find((r) => {
    if (reqId && r.id === reqId) return true
    if (reqNo && r.reqNo === reqNo) return true
    const refs = listOutboundRefs(r)
    if (id && refs.some((ref) => ref.id === id)) return true
    if (docNo && refs.some((ref) => ref.docNo === docNo)) return true
    return false
  })
  if (!row) return null
  const refs = listOutboundRefs(row)
  const statuses = refs
    .map((ref) => {
      if (ref.id === id || ref.docNo === docNo) return '已拒绝'
      const o = ref.id ? getOutboundOrderById(ref.id) : null
      return o?.status || null
    })
    .filter(Boolean)
  row.outboundStatus = statuses.length ? [...new Set(statuses)].join('/') : '已拒绝'
  logOp(row, '出库拒绝', docNo || '出库单已拒绝', order.updater || order.operator || 'admin1')
  return enrich(row)
}
