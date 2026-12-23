import { reactive, watch } from 'vue'
import dayjs from 'dayjs'
import { createInboundLine, createInboundOrder } from '@/mock/inboundOrders'
import { buildProcessDemoInboundOrders } from '@/mock/processIoDemoSeed'
import {
  purchaseOrderState,
  syncPurchaseOrderInboundStatus,
  explainCannotGenerateReceiptOrInbound,
} from '@/store/purchaseOrderStore'
import { calcPoLineRemainInboundQty } from '@/utils/purchaseLineInbound'
import { resolveDefaultWarehouseByMaterialCode } from '@/utils/warehouseResolver'
import { coerceReceivingLocationType } from '@/utils/inboundBatchDisplay'
import { estimateSettleQty } from '@/utils/settleUnit'
import { persistJson, safeSetItem } from '@/utils/safeStorage'
import { warehouseState } from '@/store/warehouseStore'
import { applyInboundToStock } from '@/store/stockStore'
import {
  applyInboundToSalesAllocation,
  takeRepayInboundSegments,
} from '@/store/salesStockAllocationStore'
import {
  applyInboundBatchesFromRoots,
  generateBatchNo,
  setBatchNoOccupiedProvider,
} from '@/store/stockBatchStore'
import { buildLineUomConvert } from '@/utils/batchUomConvert'
import { generateCodeByBusiness } from '@/store/codingRuleStore'
import {
  isOneItemOneCodeBarcode,
  sumPieceValues,
  validateVariableLengthInboundLine,
} from '@/utils/variableLengthMaterial'
import { usesInboundPieceEntry } from '@/utils/inboundLineHelpers'
import { materialInfoState } from '@/store/materialInfoStore'
import {
  findSalesOrderByNoOrId,
  splitInboundPieceValuesForSalesOrder,
  resolveWorkOrderNoFromInbound,
} from '@/utils/salesOrderDedicatedStock'
import {
  appendInboundOperationLog,
  backfillInboundOperationLogs,
  summarizeInboundLines,
} from '@/utils/inboundOperationLog'
import {
  normalizeInboundStatus,
  resolveInboundSourceChannel,
  INBOUND_SOURCE,
} from '@/mock/inboundOptions'

function isFinishedOrSemiInbound(order) {
  const t = order?.inboundType || ''
  return t === '成品入库' || t === '半成品入库'
}

/** 入库行 → 批次实际成本（每库存单位） */
function resolveInboundLineUnitCost(line) {
  if (!line) return null
  const stockQty = Number(line.stockQty) || Number(line.qty) || 0
  const total = line.totalPrice ?? line.totalValue
  if (total != null && total !== '' && stockQty > 0) {
    return Math.round((Number(total) / stockQty) * 10000) / 10000
  }
  const p = line.unitPriceExTax ?? line.unitPrice ?? line.unitPriceInTax
  if (p == null || p === '') return null
  const n = Number(p)
  return Number.isFinite(n) ? Math.round(n * 10000) / 10000 : null
}

function resolveInboundSalesOrder(order) {
  return findSalesOrderByNoOrId({
    salesOrderId: order.salesOrderId,
    salesOrderNo: order.salesOrderNo || order.sourceOrderNo,
  })
}

const STORAGE_KEY = 'i_doms_inbound_orders'
const SEED_VERSION_KEY = 'i_doms_inbound_orders_seed_v'
/** v15：清空采购对账回灌的演示入库单 */
const CURRENT_SEED_VERSION = '15'

function loadFromStorage() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw)
      if (Array.isArray(parsed.orders)) return parsed.orders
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
  persistJson(STORAGE_KEY, { orders: inboundOrderState.orders })
  safeSetItem(SEED_VERSION_KEY, CURRENT_SEED_VERSION)
}

function normalizeLegacyOrder(order) {
  const row = { ...order }
  if (!row.inboundDate)
    row.inboundDate = row.createdAt?.slice(0, 10) || dayjs().format('YYYY-MM-DD')
  if (!row.itemType) row.itemType = '物料'
  if (!row.handler) row.handler = row.creator || 'admin1'
  if (!row.invoiceNo) row.invoiceNo = ''
  if (!row.sourceWorkshop) row.sourceWorkshop = ''
  if (!row.confirmer) row.confirmer = ''
  if (!row.confirmedAt) row.confirmedAt = ''
  if (!row.approver) row.approver = ''
  if (!row.approvedAt) row.approvedAt = ''
  if (!row.miniProgramTaskId) row.miniProgramTaskId = ''
  if (!row.purchaseOrderId) row.purchaseOrderId = ''
  if (!row.refuseReason) row.refuseReason = ''
  if (!Array.isArray(row.workOrders)) row.workOrders = []
  if (row.inboundType === '生产退库') row.inboundType = '半成品入库'
  row.status = normalizeInboundStatus(row.status)
  row.sourceChannel = resolveInboundSourceChannel(row)
  if (!Array.isArray(row.lineItems)) row.lineItems = []
  if (!Array.isArray(row.operationLogs)) row.operationLogs = []
  backfillInboundOperationLogs(row)
  return row
}

function initOrders() {
  if (shouldReseed()) return []
  return (loadFromStorage() || []).map(normalizeLegacyOrder)
}

export function generateInboundNo() {
  const coded = generateCodeByBusiness('inbound_order')
  if (coded) return coded
  const ymd = dayjs().format('YYYYMMDD')
  const prefix = `1-${ymd}-`
  const max = inboundOrderState.orders.reduce((m, o) => {
    const str = String(o.docNo || '')
    if (!str.startsWith(prefix)) return m
    const seq = Number(str.slice(prefix.length)) || 0
    return Math.max(m, seq)
  }, 0)
  return `${prefix}${String(max + 1).padStart(5, '0')}`
}

export const inboundOrderState = reactive({
  orders: initOrders(),
})

/**
 * 流程演示入库单：按固定 id 幂等写入/刷新字段，覆盖待入/部分/已入/已拒等场景。
 * @returns {number} 本次写入条数
 */
export function ensureDemoProcessInboundOrders() {
  const obsoleteIds = new Set(['ib-demo-settle-pending'])
  if (obsoleteIds.size) {
    inboundOrderState.orders = inboundOrderState.orders.filter((o) => !obsoleteIds.has(o.id))
  }
  const seeds = buildProcessDemoInboundOrders().map(normalizeLegacyOrder)
  let count = 0
  seeds.forEach((seed) => {
    const idx = inboundOrderState.orders.findIndex((o) => o.id === seed.id)
    if (idx >= 0) {
      inboundOrderState.orders[idx] = { ...inboundOrderState.orders[idx], ...seed }
    } else {
      inboundOrderState.orders.unshift(seed)
    }
    count += 1
  })
  return count
}

ensureDemoProcessInboundOrders()
setBatchNoOccupiedProvider(() => listReservedInboundBatchNos())
inboundOrderState.orders.forEach((order) => reserveInboundBatchNos(order))

persist()

watch(
  () => inboundOrderState.orders,
  () => persist(),
  { deep: true },
)

export function getInboundOrderById(id) {
  return inboundOrderState.orders.find((o) => o.id === id) || null
}

export function getInboundOrdersBySource(sourceOrderNo) {
  return inboundOrderState.orders.filter((o) => o.sourceOrderNo === sourceOrderNo)
}

/** 查询采购单关联的入库单 */
export function getInboundOrdersByPurchaseOrder(purchaseOrder) {
  if (!purchaseOrder) return []
  const id = purchaseOrder.id
  const orderNo = purchaseOrder.orderNo
  return inboundOrderState.orders.filter((order) => {
    if (id && order.purchaseOrderId === id) return true
    if (!orderNo) return false
    const isPurchaseSource =
      order.sourceType === '采购订单' ||
      order.sourceType === '采购单' ||
      order.inboundType === '采购入库'
    return isPurchaseSource && order.sourceOrderNo === orderNo
  })
}

/** 查询外协订单关联的入库单 */
export function getInboundOrdersByOutsourcingOrder(wxOrder) {
  if (!wxOrder) return []
  const id = wxOrder.id
  const orderNo = wxOrder.orderNo
  return inboundOrderState.orders.filter((order) => {
    if (id && (order.outsourcingOrderId === id || order.purchaseOrderId === id)) return true
    if (!orderNo) return false
    const isWxSource =
      order.sourceType === '外协订单' ||
      order.sourceType === '外协单' ||
      order.inboundType === '外协入库'
    return isWxSource && (order.sourceOrderNo === orderNo || order.outsourcingOrderNo === orderNo)
  })
}

/** 查询收货单关联的入库单 */
export function getInboundOrdersByReceipt(receipt) {
  if (!receipt) return []
  const idSet = new Set((receipt.inboundOrderIds || []).filter(Boolean))
  const noSet = new Set()
  if (receipt.inboundOrderNo) noSet.add(String(receipt.inboundOrderNo).trim())
  if (!idSet.size && !noSet.size) return []
  return inboundOrderState.orders.filter(
    (order) => idSet.has(order.id) || noSet.has(String(order.docNo || '').trim()),
  )
}

function fieldHasOrderNo(field, orderNo) {
  if (!orderNo) return false
  return String(field || '')
    .split(/[,，]/)
    .map((s) => s.trim())
    .filter(Boolean)
    .includes(orderNo)
}

/** 查询销售订单关联的入库单（直连销售单号 / 关联采购单 / 关联工单） */
export function getInboundOrdersBySalesOrder(salesOrder, extra = {}) {
  if (!salesOrder) return []
  const id = salesOrder.id
  const orderNo = String(salesOrder.orderNo || '').trim()
  const poIds = new Set((extra.purchaseOrders || []).map((po) => po.id).filter(Boolean))
  const poNos = new Set(
    (extra.purchaseOrders || []).map((po) => String(po.orderNo || '').trim()).filter(Boolean),
  )
  const woNos = new Set(
    [...(extra.workOrders || []), ...(extra.assemblyWorkOrders || [])]
      .flatMap((wo) => [wo.code, wo.orderNo, wo.id])
      .map((v) => String(v || '').trim())
      .filter(Boolean),
  )

  const seen = new Set()
  const result = []
  inboundOrderState.orders.forEach((order) => {
    if (!order?.id || seen.has(order.id)) return
    const hitDirect =
      (id && (order.salesOrderId === id || order.sourceSalesOrderId === id)) ||
      fieldHasOrderNo(order.salesOrderNo, orderNo) ||
      fieldHasOrderNo(order.sourceSalesOrderNo, orderNo) ||
      fieldHasOrderNo(order.sourceOrderNo, orderNo)
    const hitPo =
      (order.purchaseOrderId && poIds.has(order.purchaseOrderId)) ||
      [...poNos].some((no) => fieldHasOrderNo(order.sourceOrderNo, no))
    const srcNo = String(order.sourceOrderNo || '').trim()
    const hitWo =
      (srcNo && woNos.has(srcNo)) ||
      (order.workOrders || []).some((w) =>
        woNos.has(String(w.code || w.orderNo || w.id || '').trim()),
      )
    if (!hitDirect && !hitPo && !hitWo) return
    seen.add(order.id)
    result.push(order)
  })
  return result
}

/**
 * 按「仓库名或库存位置名」解析仓管员。
 * 先查仓库主数据 managerName，再查库存位置（储罐/料仓）managerName。
 */
export function resolveWarehouseKeeper(warehouseName) {
  const name = String(warehouseName || '').trim()
  if (!name) return ''
  const wh = warehouseState.warehouses.find((w) => w.name === name)
  if (wh?.managerName) return String(wh.managerName).trim()
  // 入储罐：warehouse 字段存的是位置名称，从库存位置取仓管员
  // eslint-disable-next-line global-require
  const { findStockLocationByNameOrCode } = require('@/store/materialBatchStore')
  const loc = findStockLocationByNameOrCode(name)
  return String(loc?.managerName || '').trim()
}

function canDeleteInbound(order) {
  if (!order) return false
  if (resolveInboundSourceChannel(order) === INBOUND_SOURCE.BUSINESS) return false
  const status = normalizeInboundStatus(order.status)
  return status === '待入库' || status === '部分入库'
}

function canEditInbound(order) {
  const status = normalizeInboundStatus(order?.status)
  return status === '待入库' || status === '部分入库'
}

function canConfirmInbound(order) {
  const status = normalizeInboundStatus(order?.status)
  return status === '待入库' || status === '部分入库'
}

function canApproveInbound(order) {
  // 历史「待审批」已归一为「待入库」，审批入口自然关闭
  return (
    order?.status === '待审批' &&
    (order?.inboundType === '成品入库' || order?.inboundType === '半成品入库')
  )
}

/** 待入库可整单拒绝入库（未实际入账前） */
export function canRefuseInbound(order) {
  if (!order || normalizeInboundStatus(order.status) !== '待入库') return false
  const lines = order.lineItems || []
  if (!lines.length) return true
  return lines.every((l) => {
    const st = l.lineStatus || '待入库'
    return st !== '已入库'
  })
}

/** 明细行是否可拒绝入库 */
export function canRefuseInboundLine(order, line) {
  if (!order || !line) return false
  const head = normalizeInboundStatus(order.status)
  if (head !== '待入库' && head !== '部分入库') return false
  const st = line.lineStatus || '待入库'
  return st !== '已入库' && st !== '已拒绝'
}

export function recomputeInboundOrderStatus(order, operator = 'admin1') {
  if (!order) return
  const lines = order.lineItems || []
  if (!lines.length) {
    if (order.status === '部分入库') order.status = '待入库'
    return
  }
  const received = lines.filter((l) => (l.lineStatus || '待入库') === '已入库').length
  const refused = lines.filter((l) => (l.lineStatus || '待入库') === '已拒绝').length
  const pending = lines.length - received - refused

  if (received === 0 && pending === 0) {
    order.status = '已拒绝'
    order.confirmedAt = ''
    return
  }
  if (received === 0 && pending > 0) {
    if (
      order.status === '部分入库' ||
      order.status === '已完成' ||
      order.status === '已入库' ||
      order.status === '已拒绝'
    ) {
      order.status = '待入库'
    } else {
      order.status = normalizeInboundStatus(order.status)
    }
    return
  }
  if (pending === 0 && received === lines.length) {
    order.status = '已入库'
    order.confirmer = order.confirmer || operator
    order.confirmedAt = order.confirmedAt || dayjs().format('YYYY-MM-DD HH:mm:ss')
    return
  }
  // 有已入库行，且仍有待入或有拒绝行
  order.status = '部分入库'
  order.confirmedAt = ''
}

function buildInboundLineItems(payload, headerWarehouse = '') {
  return (payload.lineItems || []).map((line) =>
    createInboundLine({
      ...line,
      warehouse: line.warehouse || headerWarehouse || payload.warehouse || '',
    }),
  )
}

export function listReservedInboundBatchNos() {
  const nos = []
  inboundOrderState.orders.forEach((order) => {
    ;(order.lineItems || []).forEach((line) => {
      const reserved = String(line.barcodeBatchNo || '').trim()
      if (reserved) nos.push(reserved)
      ;(line.batchNos || []).forEach((no) => {
        if (no) nos.push(String(no))
      })
    })
  })
  return nos
}

/** 待入库阶段预占批次号，供未确认入库预打标签；确认入库时沿用该号建批。 */
function reserveInboundBatchNos(order) {
  if (
    !order ||
    order.inboundType === '调拨入库' ||
    order.transferOrderId ||
    order.transferSoftReceive
  ) {
    return
  }
  const occupied = listReservedInboundBatchNos()
  try {
    const { listMaterialBatches } = require('@/store/materialBatchStore')
    listMaterialBatches().forEach((batch) => {
      if (batch?.batchNo) occupied.push(String(batch.batchNo))
    })
  } catch {
    /* 流程批尚未就绪时仍按入库预占号与库存批占号 */
  }
  ;(order.lineItems || []).forEach((line) => {
    if (String(line.barcodeBatchNo || '').trim()) return
    if ((line.batchNos || []).length) {
      line.barcodeBatchNo = String(line.batchNos[0])
      return
    }
    const next = generateBatchNo(new Date(), occupied)
    line.barcodeBatchNo = next
    occupied.push(next)
  })
}

export function addInboundOrder(payload) {
  const docNo = String(payload.docNo || '').trim() || generateInboundNo()
  const lineItems = buildInboundLineItems(payload, payload.warehouse || '')
  const headerWarehouse =
    payload.warehouse || lineItems.find((line) => line.warehouse)?.warehouse || ''
  const whKeeper = resolveWarehouseKeeper(headerWarehouse)
  const sourceChannel = resolveInboundSourceChannel(payload)
  const row = normalizeLegacyOrder(
    createInboundOrder({
      ...payload,
      id: payload.id || `ib-${Date.now()}`,
      docNo,
      warehouse: headerWarehouse || undefined,
      lineItems,
      warehouseKeeper: payload.warehouseKeeper || whKeeper,
      status: normalizeInboundStatus(payload.status) || '待入库',
      sourceChannel,
      createdAt: payload.createdAt || dayjs().format('YYYY-MM-DD HH:mm:ss'),
      operationLogs: Array.isArray(payload.operationLogs) ? payload.operationLogs : [],
    }),
  )
  if (!row.operationLogs.length) {
    appendInboundOperationLog(row, {
      action: '创建',
      operator: row.creator || 'admin1',
      operatedAt: row.createdAt,
      remark: `创建入库单 ${row.docNo}，类型 ${row.inboundType || '—'}`,
    })
  }
  inboundOrderState.orders.unshift(row)
  reserveInboundBatchNos(row)
  return row
}

export function updateInboundOrder(id, patch) {
  const idx = inboundOrderState.orders.findIndex((o) => o.id === id)
  if (idx === -1) return { ok: false, message: '入库单不存在' }
  const row = inboundOrderState.orders[idx]
  if (!canEditInbound(row)) return { ok: false, message: '当前状态不可编辑' }
  const headerWarehouse = patch.warehouse ?? row.warehouse
  if (patch.lineItems) {
    patch.lineItems = buildInboundLineItems(
      { ...patch, warehouse: headerWarehouse },
      headerWarehouse,
    )
  }
  if (patch.warehouse !== undefined) {
    patch.warehouse = headerWarehouse || undefined
    patch.warehouseKeeper = resolveWarehouseKeeper(headerWarehouse)
  }
  if (patch.docNo !== undefined) {
    patch.docNo = String(patch.docNo || '').trim() || row.docNo
  }
  Object.assign(row, patch)
  reserveInboundBatchNos(row)
  appendInboundOperationLog(row, {
    action: '编辑',
    operator: patch.handler || patch.creator || row.creator || 'admin1',
    remark: `保存入库单，明细 ${(row.lineItems || []).length} 行`,
  })
  return { ok: true, order: row }
}

export function deleteInboundOrder(id) {
  const idx = inboundOrderState.orders.findIndex((o) => o.id === id)
  if (idx === -1) return false
  if (!canDeleteInbound(inboundOrderState.orders[idx])) return false
  inboundOrderState.orders.splice(idx, 1)
  return true
}

function prepareAndApplyInboundLine(order, line) {
  const mat = materialInfoState.materials.find((m) => m.code === line.itemCode)
  // 双单位无固定换算率：按件展开；有固定换算率则按库存数量直接入账
  if (usesInboundPieceEntry(line, mat) || line.isVariableLength) {
    line.isVariableLength = true
    line.unit = mat?.stockUnit || mat?.inventoryUnit || line.unit || '米'
    line.stockUnit = line.unit
    if (mat?.purchaseUnit) line.purchaseUnit = mat.purchaseUnit

    if (
      (!line.pieceValues || !line.pieceValues.length) &&
      (!line.pieceLengths || !line.pieceLengths.length) &&
      (!line.pieceWeights || !line.pieceWeights.length) &&
      Number(line.purchaseQty) > 0 &&
      (Number(line.uniformValue) > 0 ||
        Number(line.uniformLength) > 0 ||
        Number(line.uniformWeight) > 0) &&
      !line.inboundEntryMode
    ) {
      const n = Number(line.purchaseQty)
      const per = Number(line.uniformValue ?? line.uniformLength ?? line.uniformWeight)
      line.pieceValues = Array.from({ length: n }, () => per)
      line.pieceLengths = line.pieceValues
      line.inboundEntryMode = 'uniform'
    }

    const check = validateVariableLengthInboundLine(line, line.unit)
    if (!check.ok) {
      return { ok: false, message: `${line.itemName || line.itemCode}：${check.message}` }
    }
    const vlPieces = line.pieceValues?.length
      ? line.pieceValues
      : line.pieceWeights?.length
        ? line.pieceWeights
        : line.pieceLengths
    line.stockQty = sumPieceValues(vlPieces)
    line.qty = line.stockQty
  } else if (mat?.purchaseUnit && mat?.inventoryUnit && mat.purchaseUnit !== mat.inventoryUnit) {
    line.purchaseUnit = mat.purchaseUnit
    line.stockUnit = mat.stockUnit || mat.inventoryUnit
    line.unit = line.stockUnit
    line.isVariableLength = false
    line.inboundEntryMode = undefined
  }

  const warehouse = line.warehouse || order.warehouse
  const barcodeType = line.barcodeType || mat?.barcodeType || '一批一码'
  line.barcodeType = barcodeType

  let pieceValues
  if (line.isVariableLength) {
    pieceValues = line.pieceValues?.length
      ? line.pieceValues
      : line.pieceWeights?.length
        ? line.pieceWeights
        : line.pieceLengths
  } else {
    const qty = Number(line.qty ?? line.shipQty) || 0
    if (!(qty > 0)) return { ok: true, skipped: true }
    line.stockQty = qty
    line.qty = qty
    if (isOneItemOneCodeBarcode(barcodeType)) {
      const n = Math.max(1, Math.round(qty))
      pieceValues = Array.from({ length: n }, () => 1)
    } else {
      pieceValues = [qty]
    }
  }
  if (!pieceValues?.length) return { ok: true, skipped: true }

  const basePayload = {
    warehouse,
    itemCode: line.itemCode,
    itemName: line.itemName,
    sourceType: order.inboundType || '采购入库',
    sourceDocNo: order.docNo,
    batchNo: String(line.barcodeBatchNo || '').trim() || undefined,
    unit: line.unit || (line.isVariableLength ? '米' : '件'),
    barcodeType,
    inboundEntryMode: line.inboundEntryMode,
    isVariableLength: Boolean(line.isVariableLength),
    purchaseUnit: line.purchaseUnit,
    stockUnit: line.stockUnit || line.unit,
    purchaseQty: Number(line.purchaseQty) || 0,
    lineStockQty: Number(line.stockQty) || Number(line.qty) || 0,
    /** 批次实际成本：优先行总价÷库存数量，否则取不含税/行单价 */
    unitCost: resolveInboundLineUnitCost(line),
    workOrderNo: resolveWorkOrderNoFromInbound(order) || line.workOrderNo || '',
    attrs: {
      material: line.material,
      inboundEntryMode: line.inboundEntryMode,
      barcodeType: barcodeType || undefined,
      specModel: line.specModel || undefined,
      content:
        line.content != null && line.content !== '' && Number(line.content) > 0
          ? Math.abs(Number(line.content)) <= 1
            ? Number(line.content)
            : Number(line.content) / 100
          : undefined,
      /** 入库行手填的生产/失效日期，写入库存批次 attrs 供 FEFO / 效期预警使用 */
      productionDate: line.productionDate || undefined,
      expiryDate: line.expiryDate || undefined,
    },
  }
  const lineUomConvert = buildLineUomConvert(line)

  const allBatches = []
  const allPieces = []
  let manageByPiece = false
  let reservedLeft = Boolean(basePayload.batchNo)
  const applyRoots = (payload) => {
    const res = applyInboundBatchesFromRoots({
      ...payload,
      batchNo: reservedLeft ? basePayload.batchNo : undefined,
    })
    reservedLeft = false
    return res
  }

  // 成品/半成品且已挂销售订单：按销售行未满足数量切开打单 vs 自由备货。
  // 工单成品检未挂销售订单时，整批按自由备货入库，不在生成弹窗里再选销售订单。
  const salesOrder = isFinishedOrSemiInbound(order) ? resolveInboundSalesOrder(order) : null
  if (salesOrder) {
    const repay = takeRepayInboundSegments({
      debtorOrderId: salesOrder.id,
      itemCode: line.itemCode,
      pieceValues,
      itemName: line.itemName || line.productName || '',
    })
    for (const seg of repay.segments) {
      const res = applyRoots({
        ...basePayload,
        pieceValues: seg.pieceValues,
        pieceLengths: seg.pieceValues,
        salesOrderId: seg.salesOrderId,
        salesOrderNo: seg.salesOrderNo,
        salesLineId: seg.salesLineId,
        uomConvert: lineUomConvert,
      })
      if (!res.ok) return { ok: false, message: res.message }
      allBatches.push(...(res.batches || []))
      allPieces.push(...(res.pieces || []))
      if (res.manageByPiece) manageByPiece = true
    }
    const split = splitInboundPieceValuesForSalesOrder({
      salesOrder,
      itemCode: line.itemCode,
      pieceValues: repay.restPieceValues,
      preferredSalesLineId: line.salesLineId || '',
    })
    line.dedicatedInboundQty = split.dedicatedTotal
    line.freeInboundQty = split.freeTotal
    line.salesOrderNo = salesOrder.orderNo
    line.salesOrderId = salesOrder.id

    for (const seg of split.segments) {
      const res = applyRoots({
        ...basePayload,
        pieceValues: seg.pieceValues,
        pieceLengths: seg.pieceValues,
        salesOrderId: seg.salesOrderId,
        salesOrderNo: seg.salesOrderNo,
        salesLineId: seg.salesLineId,
        uomConvert: lineUomConvert,
      })
      if (!res.ok) return { ok: false, message: res.message }
      allBatches.push(...(res.batches || []))
      allPieces.push(...(res.pieces || []))
      if (res.manageByPiece) manageByPiece = true
      if (!line.salesLineId) line.salesLineId = seg.salesLineId
    }
    if (split.freePieceValues.length) {
      const res = applyRoots({
        ...basePayload,
        pieceValues: split.freePieceValues,
        pieceLengths: split.freePieceValues,
        salesOrderId: '',
        salesOrderNo: '',
        salesLineId: '',
        uomConvert: lineUomConvert,
      })
      if (!res.ok) return { ok: false, message: res.message }
      allBatches.push(...(res.batches || []))
      allPieces.push(...(res.pieces || []))
      if (res.manageByPiece) manageByPiece = true
    }
  } else {
    const res = applyRoots({
      ...basePayload,
      pieceValues,
      pieceLengths: pieceValues,
      salesOrderId: line.salesOrderId || order.salesOrderId || '',
      salesOrderNo: line.salesOrderNo || order.salesOrderNo || '',
      salesLineId: line.salesLineId || '',
      uomConvert: lineUomConvert,
    })
    if (!res.ok) return { ok: false, message: res.message }
    allBatches.push(...(res.batches || []))
    allPieces.push(...(res.pieces || []))
    manageByPiece = Boolean(res.manageByPiece)
  }

  line.batchNos = allBatches.map((b) => b.batchNo)
  line.pieceSerialNos = allPieces.map((p) => p.serialNo)
  if (manageByPiece) line.manageByPiece = true
  return { ok: true }
}

export function confirmInboundOrders(ids, operator = 'admin1') {
  let count = 0
  const blocked = []
  ids.forEach((id) => {
    const order = inboundOrderState.orders.find((o) => o.id === id)
    if (!canConfirmInbound(order)) {
      blocked.push({ docNo: order?.docNo || id, message: '仅待入库/部分入库状态可确认入库' })
      return
    }

    const pendingLines = (order.lineItems || []).filter((l) => {
      const st = l.lineStatus || '待入库'
      return st !== '已入库' && st !== '已拒绝'
    })
    if (!pendingLines.length) {
      recomputeInboundOrderStatus(order, operator)
      appendInboundOperationLog(order, {
        action: '整单确认入库',
        operator,
        remark: '无待入库明细',
      })
      count += 1
      return
    }

    // 调拨入库：软签收迁仓，不走普通入库建批
    if (order.transferOrderId || order.transferSoftReceive || order.inboundType === '调拨入库') {
      const {
        applyTransferInboundReceive,
        syncTransferOrderFromInbound,
      } = require('@/utils/transferConfirm')
      const { getTransferOrderById } = require('@/store/transferOrderStore')
      const transferOrder = getTransferOrderById(order.transferOrderId)
      const res = applyTransferInboundReceive(transferOrder, order, pendingLines, { operator })
      if (!res.ok) {
        blocked.push({ docNo: order.docNo, message: res.message || '调拨签收失败' })
        return
      }
      recomputeInboundOrderStatus(order, operator)
      syncTransferOrderFromInbound(order, { operator })
      try {
        const { recordKeyPartArrivalsFromInbound } = require('@/store/keyPartArrivalStore')
        recordKeyPartArrivalsFromInbound(order, pendingLines, { operator })
      } catch {
        /* ignore */
      }
      appendInboundConfirmLog(order, operator, pendingLines)
      count += 1
      return
    }

    const isProcessBatchInbound =
      order.sourceType === '批次指令' || order.inboundType === '生产入库'

    if (isProcessBatchInbound) {
      // 流程产出：批次已在批令过账时写入 materialBatchStore，确认后放行为可用
      try {
        const {
          markProcessOutputBatchesAvailableByInbound,
        } = require('@/store/batchInstructionStore')
        markProcessOutputBatchesAvailableByInbound(order, pendingLines)
      } catch {
        /* ignore */
      }
    }

    // 无流程批次可挂靠的明细（手工新增生产入库等）仍走库存建批，避免批次详情空白
    let stockLines = pendingLines
    if (isProcessBatchInbound) {
      try {
        const { getMaterialBatchByNo } = require('@/store/materialBatchStore')
        stockLines = pendingLines.filter((line) => !getMaterialBatchByNo(line.barcodeBatchNo))
      } catch {
        stockLines = pendingLines
      }
    }

    if (stockLines.length) {
      for (const line of stockLines) {
        const prep = prepareAndApplyInboundLine(order, line)
        if (!prep.ok) {
          blocked.push({ docNo: order.docNo, message: prep.message })
          return
        }
      }
      const stockRes = applyInboundToStock(order, { lineIds: stockLines.map((l) => l.id) })
      if (!stockRes.ok) {
        blocked.push({ docNo: order.docNo, message: stockRes.message })
        return
      }
      syncSalesAllocationAfterInbound(order, stockLines)
    }

    pendingLines.forEach((line) => {
      line.lineStatus = '已入库'
    })
    recomputeInboundOrderStatus(order, operator)
    try {
      const { syncPurchaseReceiptAfterInboundConfirm } = require('@/utils/purchaseReceiptSettle')
      syncPurchaseReceiptAfterInboundConfirm(order)
    } catch {
      /* ignore */
    }
    try {
      if (order.purchaseOrderId) {
        syncPurchaseOrderInboundStatus(
          purchaseOrderState.orders.find((o) => o.id === order.purchaseOrderId),
        )
      }
    } catch {
      /* ignore */
    }
    try {
      const { recordKeyPartArrivalsFromInbound } = require('@/store/keyPartArrivalStore')
      recordKeyPartArrivalsFromInbound(order, pendingLines, { operator })
    } catch {
      /* ignore */
    }
    appendInboundConfirmLog(order, operator, pendingLines)
    count += 1
  })
  return { count, blocked }
}

function appendInboundConfirmLog(order, operator, lines) {
  const action = order.status === '部分入库' ? '部分确认入库' : '整单确认入库'
  appendInboundOperationLog(order, {
    action,
    operator,
    remark:
      action === '部分确认入库'
        ? `部分确认 ${lines.length} 行：${summarizeInboundLines(lines)}`
        : `整单确认入库，本次 ${lines.length} 行`,
  })
}

/** 按明细确认入库 */
export function confirmInboundLine(orderId, lineId, operator = 'admin1') {
  const order = inboundOrderState.orders.find((o) => o.id === orderId)
  if (!canConfirmInbound(order)) {
    return { ok: false, message: '仅待入库/部分入库状态可确认入库' }
  }
  const line = (order.lineItems || []).find((l) => l.id === lineId)
  if (!line) return { ok: false, message: '明细不存在' }
  if ((line.lineStatus || '待入库') === '已入库') {
    return { ok: false, message: '该明细已入库' }
  }
  if ((line.lineStatus || '待入库') === '已拒绝') {
    return { ok: false, message: '该明细已拒绝入库' }
  }

  if (order.transferOrderId || order.transferSoftReceive || order.inboundType === '调拨入库') {
    const {
      applyTransferInboundReceive,
      syncTransferOrderFromInbound,
    } = require('@/utils/transferConfirm')
    const { getTransferOrderById } = require('@/store/transferOrderStore')
    const transferOrder = getTransferOrderById(order.transferOrderId)
    const res = applyTransferInboundReceive(transferOrder, order, [line], { operator })
    if (!res.ok) return res
    recomputeInboundOrderStatus(order, operator)
    syncTransferOrderFromInbound(order, { operator })
    try {
      const { recordKeyPartArrivalsFromInbound } = require('@/store/keyPartArrivalStore')
      recordKeyPartArrivalsFromInbound(order, [line], { operator })
    } catch {
      /* ignore */
    }
    appendInboundConfirmLog(order, operator, [line])
    return { ok: true, order, line }
  }

  const isProcessBatchInbound = order.sourceType === '批次指令' || order.inboundType === '生产入库'
  if (isProcessBatchInbound) {
    try {
      const {
        markProcessOutputBatchesAvailableByInbound,
      } = require('@/store/batchInstructionStore')
      markProcessOutputBatchesAvailableByInbound(order, [line])
    } catch {
      /* ignore */
    }
  }

  let needStockBatch = true
  if (isProcessBatchInbound) {
    try {
      const { getMaterialBatchByNo } = require('@/store/materialBatchStore')
      needStockBatch = !getMaterialBatchByNo(line.barcodeBatchNo)
    } catch {
      needStockBatch = true
    }
  }

  if (needStockBatch) {
    const prep = prepareAndApplyInboundLine(order, line)
    if (!prep.ok) return prep
    const stockRes = applyInboundToStock(order, { lineIds: [lineId] })
    if (!stockRes.ok) return stockRes
    syncSalesAllocationAfterInbound(order, [line])
  }

  line.lineStatus = '已入库'
  recomputeInboundOrderStatus(order, operator)
  try {
    const { syncPurchaseReceiptAfterInboundConfirm } = require('@/utils/purchaseReceiptSettle')
    syncPurchaseReceiptAfterInboundConfirm(order)
  } catch {
    /* ignore */
  }
  try {
    if (order.purchaseOrderId) {
      syncPurchaseOrderInboundStatus(
        purchaseOrderState.orders.find((o) => o.id === order.purchaseOrderId),
      )
    }
  } catch {
    /* ignore */
  }
  try {
    const { recordKeyPartArrivalsFromInbound } = require('@/store/keyPartArrivalStore')
    recordKeyPartArrivalsFromInbound(order, [line], { operator })
  } catch {
    /* ignore */
  }
  appendInboundConfirmLog(order, operator, [line])
  return { ok: true, order, line }
}

/** 入库后：偿还调拨欠量，并按来源销售单补软占用 */
function syncSalesAllocationAfterInbound(order, lines) {
  const sourceOrderNo = order.sourceOrderNo || order.salesOrderNo || ''
  // eslint-disable-next-line global-require
  const { salesOrderState } = require('@/store/salesOrderStore')
  const salesOrder = sourceOrderNo
    ? salesOrderState.orders.find((o) => o.orderNo === sourceOrderNo)
    : null

  for (const line of lines) {
    const code = String(line.itemCode || line.productCode || '').trim()
    const qty =
      line.dedicatedInboundQty != null
        ? Number(line.dedicatedInboundQty) || 0
        : Number(line.qty) || 0
    if (!code || qty <= 0) continue

    let sourceSalesLineId = line.salesLineId || ''
    if (!sourceSalesLineId && salesOrder?.lineItems?.length) {
      const hit =
        salesOrder.lineItems.find((l) => l.productCode === code) || salesOrder.lineItems[0]
      sourceSalesLineId = hit?.id || ''
    }

    applyInboundToSalesAllocation({
      itemCode: code,
      qty,
      sourceSalesOrderId: salesOrder?.id || '',
      sourceSalesOrderNo: sourceOrderNo,
      sourceSalesLineId,
      itemName: line.itemName || line.productName || '',
    })
  }
}

export function approveInboundOrder(id, operator = 'admin1') {
  const order = inboundOrderState.orders.find((o) => o.id === id)
  if (!canApproveInbound(order)) {
    return { ok: false, message: '仅成品/半成品入库待审批单据可审批' }
  }
  order.status = '待入库'
  order.approver = operator
  order.approvedAt = dayjs().format('YYYY-MM-DD HH:mm:ss')
  appendInboundOperationLog(order, {
    action: '审批通过',
    operator,
    remark: '审批通过，状态变为待入库',
  })
  return { ok: true, order }
}

export function rejectInboundOrder(id, operator = 'admin1') {
  const order = inboundOrderState.orders.find((o) => o.id === id)
  if (!canApproveInbound(order)) {
    return { ok: false, message: '仅成品/半成品入库待审批单据可拒绝' }
  }
  order.status = '已拒绝'
  order.approver = operator
  order.approvedAt = dayjs().format('YYYY-MM-DD HH:mm:ss')
  resetMiniProgramInboundTask(order.miniProgramTaskId)
  appendInboundOperationLog(order, {
    action: '审批拒绝',
    operator,
    remark: '审批拒绝',
  })
  return { ok: true, order }
}

/** 拒绝入库：未入账单据置为已拒绝 */
export function refuseInbound(ids, { reason = '', operator = 'admin1' } = {}) {
  const blocked = []
  const refused = []
  let count = 0
  ;(ids || []).forEach((id) => {
    const order = inboundOrderState.orders.find((o) => o.id === id)
    if (!canRefuseInbound(order)) {
      blocked.push({
        docNo: order?.docNo || id,
        message: '当前状态不可拒绝入库',
      })
      return
    }
    const reasonText = String(reason || '').trim()
    if (!reasonText) {
      blocked.push({
        docNo: order?.docNo || id,
        message: '请填写拒绝理由',
      })
      return
    }

    const pendingLines = (order.lineItems || []).filter((l) => {
      const st = l.lineStatus || '待入库'
      return st !== '已入库' && st !== '已拒绝'
    })

    if (order.transferOrderId || order.transferSoftReceive || order.inboundType === '调拨入库') {
      const {
        applyTransferInboundRefuse,
        syncTransferOrderFromInbound,
      } = require('@/utils/transferConfirm')
      const { getTransferOrderById } = require('@/store/transferOrderStore')
      const transferOrder = getTransferOrderById(order.transferOrderId)
      applyTransferInboundRefuse(transferOrder, order, pendingLines, { reason: reasonText })
      order.status =
        pendingLines.length === (order.lineItems || []).length ? '已拒绝' : order.status
      order.refuseReason = reasonText
      order.refusedBy = operator
      order.refusedAt = dayjs().format('YYYY-MM-DD HH:mm:ss')
      recomputeInboundOrderStatus(order, operator)
      syncTransferOrderFromInbound(order, { operator })
      appendInboundOperationLog(order, {
        action: '拒绝入库',
        operator,
        remark: `拒绝理由：${reasonText}`,
      })
      refused.push(order)
      count += 1
      return
    }

    order.status = '已拒绝'
    order.refuseReason = reasonText
    order.refusedBy = operator
    order.refusedAt = dayjs().format('YYYY-MM-DD HH:mm:ss')
    ;(order.lineItems || []).forEach((line) => {
      const st = line.lineStatus || '待入库'
      if (st !== '已入库') {
        line.lineStatus = '已拒绝'
        line.refuseReason = reasonText
        line.refusedBy = operator
        line.refusedAt = order.refusedAt
      }
    })
    if (order.miniProgramTaskId) resetMiniProgramInboundTask(order.miniProgramTaskId)
    appendInboundOperationLog(order, {
      action: '拒绝入库',
      operator,
      remark: `拒绝理由：${reasonText}`,
    })
    refused.push(order)
    count += 1
  })
  return { count, blocked, refused }
}

/**
 * 按明细拒绝入库（未入账行）；已入库行不可拒
 */
export function refuseInboundLine(orderId, lineId, { reason = '', operator = 'admin1' } = {}) {
  const order = inboundOrderState.orders.find((o) => o.id === orderId)
  const line = (order?.lineItems || []).find((l) => l.id === lineId)
  if (!canRefuseInboundLine(order, line)) {
    return { ok: false, message: '当前明细不可拒绝入库' }
  }
  const reasonText = String(reason || '').trim()
  if (!reasonText) return { ok: false, message: '请填写拒绝理由' }

  if (order.transferOrderId || order.transferSoftReceive || order.inboundType === '调拨入库') {
    const {
      applyTransferInboundRefuse,
      syncTransferOrderFromInbound,
    } = require('@/utils/transferConfirm')
    const { getTransferOrderById } = require('@/store/transferOrderStore')
    const transferOrder = getTransferOrderById(order.transferOrderId)
    applyTransferInboundRefuse(transferOrder, order, [line], { reason: reasonText })
    recomputeInboundOrderStatus(order, operator)
    order.refuseReason = reasonText
    order.refusedBy = operator
    order.refusedAt = dayjs().format('YYYY-MM-DD HH:mm:ss')
    syncTransferOrderFromInbound(order, { operator })
    appendInboundOperationLog(order, {
      action: '拒绝明细',
      operator,
      remark: `拒绝明细：${summarizeInboundLines([line])}；理由：${reasonText}`,
    })
    return { ok: true, order, line }
  }

  line.lineStatus = '已拒绝'
  line.refuseReason = reasonText
  line.refusedBy = operator
  line.refusedAt = dayjs().format('YYYY-MM-DD HH:mm:ss')

  recomputeInboundOrderStatus(order, operator)
  order.refuseReason = reasonText
  order.refusedBy = operator
  order.refusedAt = line.refusedAt
  appendInboundOperationLog(order, {
    action: '拒绝明细',
    operator,
    remark: `拒绝明细：${summarizeInboundLines([line])}；理由：${reasonText}`,
  })
  return { ok: true, order, line }
}

/** 拒绝后小程序入库任务恢复为待开始（占位，后续对接小程序） */
export function resetMiniProgramInboundTask(taskId) {
  if (!taskId) return
  try {
    const key = 'i_doms_mp_inbound_tasks'
    const raw = localStorage.getItem(key)
    const tasks = raw ? JSON.parse(raw) : []
    const idx = tasks.findIndex((t) => t.id === taskId)
    if (idx >= 0) {
      tasks[idx].status = '待开始'
      localStorage.setItem(key, JSON.stringify(tasks))
    }
  } catch {
    /* ignore */
  }
}

/** 采购订单生成采购入库单（待入库）——按剩余可申请量校验，支持多次入库 */
export function createInboundFromPurchaseOrder(purchaseOrderId, payload = {}) {
  const po = purchaseOrderState.orders.find((o) => o.id === purchaseOrderId)
  if (!po) return { ok: false, message: '采购单不存在' }
  const block = explainCannotGenerateReceiptOrInbound(po, '入库')
  if (block) return { ok: false, message: block }

  const lines = payload.lineItems || []
  if (!lines.length) return { ok: false, message: '请至少添加一条入库明细' }

  const invalid = lines.find((line) => !line.warehouse || !line.qty || Number(line.qty) <= 0)
  if (invalid) {
    return { ok: false, message: '请完善入库仓库和点收数量' }
  }
  const settleInvalid = lines.find(
    (line) => String(line.settleUnit || '').trim() && !(Number(line.settleQty) > 0),
  )
  if (settleInvalid) {
    return {
      ok: false,
      message: `「${settleInvalid.itemName || settleInvalid.itemCode || '明细'}」已启用结算单位，请填写结算数量`,
    }
  }

  for (const line of lines) {
    const poLine = (po.lineItems || []).find((l) => l.id === line.poLineId)
    if (!poLine) return { ok: false, message: '存在无效的采购明细行' }
    const remain = calcPoLineRemainInboundQty(po, poLine)
    if (Number(line.qty) > remain + 1e-9) {
      return {
        ok: false,
        message: `物料「${poLine.productName || poLine.itemName || poLine.productCode}」可入库数量不足（剩余 ${remain}）`,
      }
    }
  }

  const itemTypes = [...new Set(lines.map((line) => line.itemType).filter(Boolean))]
  const itemType = itemTypes.length === 1 ? itemTypes[0] : '物料'

  const groups = new Map()
  lines.forEach((line) => {
    const wh = String(line.warehouse || '').trim()
    if (!groups.has(wh)) groups.set(wh, [])
    groups.get(wh).push(line)
  })

  const created = []
  let index = 0
  for (const [warehouse, groupLines] of groups) {
    index += 1
    const lineItems = groupLines.map((line) =>
      createInboundLine({
        poLineId: line.poLineId || '',
        itemCode: line.itemCode,
        itemName: line.itemName,
        itemType: line.itemType || '',
        specModel: line.specModel || '',
        specAttr: line.specAttr || '',
        material: line.material || '',
        drawingNo: line.drawingNo || '',
        barcodeType: line.barcodeType || '',
        variantSummary: line.variantSummary || '',
        locationNo: line.locationNo || '',
        unit: line.unit || '个',
        stockUnit: line.stockUnit,
        purchaseUnit: line.purchaseUnit,
        unitPrice: line.unitPrice ?? null,
        locationType: coerceReceivingLocationType(line.locationType, line.warehouse),
        warehouse: line.warehouse,
        qty: Number(line.qty),
        purchaseQty: line.purchaseQty,
        totalValue: line.totalValue,
        inboundEntryMode: line.inboundEntryMode,
        isVariableLength: Boolean(line.isVariableLength),
        settleUnit: line.settleUnit || '',
        settleQty: line.settleQty,
        standardUnitWeight: line.standardUnitWeight,
        settledSettleQty: Number(line.settledSettleQty) || 0,
        totalPrice: line.totalPrice ?? null,
      }),
    )
    const remarkBase = payload.remark || `采购单 ${po.orderNo} 生成`
    const order = addInboundOrder({
      id: `ib-po-${Date.now()}-${index}`,
      inboundType: '采购入库',
      status: '待入库',
      locationType: coerceReceivingLocationType(
        groupLines[0]?.locationType || payload.locationType,
        warehouse,
      ),
      warehouse,
      warehouseKeeper: resolveWarehouseKeeper(warehouse),
      inboundDate: payload.inboundDate || dayjs().format('YYYY-MM-DD'),
      deliveryDate: payload.deliveryDate || dayjs().format('YYYY-MM-DD'),
      itemType,
      supplier: po.supplier,
      sourceOrderNo: po.orderNo,
      sourceType: '采购订单',
      purchaseOrderId: po.id,
      purchaseReceiptId: payload.purchaseReceiptId || '',
      invoiceNo: payload.invoiceNo || '',
      remark: groups.size > 1 ? `${remarkBase}（仓库：${warehouse}）` : remarkBase,
      handler: payload.handler || 'admin1',
      creator: payload.creator || 'admin1',
      lineItems,
    })
    created.push(order)
  }

  syncPurchaseOrderInboundStatus(po)

  return { ok: true, order: created[0] || null, orders: created }
}

/** 按剩余可入库量构造默认入库明细（批量一键用） */
export function buildDefaultPurchaseInboundLines(order) {
  if (!order) return []
  return (order.lineItems || [])
    .filter((line) => (Number(line.purchaseQty) || 0) > 0)
    .map((line) => {
      const remaining = calcPoLineRemainInboundQty(order, line)
      if (remaining <= 1e-9) return null
      const purchaseUnit = line.unit || '个'
      const warehouse =
        line.receivingWarehouse ||
        resolveDefaultWarehouseByMaterialCode(line.itemCode || line.productCode) ||
        ''
      const settleUnit = String(line.settleUnit || '').trim()
      const unitPrice = line.unitPriceInTax ?? line.unitPriceExTax ?? null
      const settleQty = settleUnit
        ? Number(line.settleQty) > 0
          ? Number(line.settleQty)
          : estimateSettleQty(line, remaining)
        : undefined
      return {
        poLineId: line.id,
        itemCode: line.itemCode || line.productCode || '',
        itemName: line.itemName || line.productName || '',
        itemType: line.itemType || '物料',
        specModel: line.specModel || '',
        specAttr: line.specAttr || '',
        material: line.material || '',
        drawingNo: line.drawingNo || '',
        barcodeType: line.barcodeType || '',
        variantSummary: line.variantSummary || '',
        unit: purchaseUnit,
        stockUnit: purchaseUnit,
        purchaseUnit,
        unitPrice,
        totalPrice:
          unitPrice != null ? Math.round(Number(unitPrice) * remaining * 100) / 100 : null,
        warehouse,
        qty: remaining,
        settleUnit: settleUnit || '',
        settleQty,
        standardUnitWeight: line.standardUnitWeight,
        settledSettleQty: 0,
      }
    })
    .filter(Boolean)
}

/** 批量从采购订单生成入库单：按剩余可入库数量 + 默认仓库一键生成 */
export function batchCreateInboundFromPurchaseOrders(ids = []) {
  let ok = 0
  const errors = []
  const orders = []
  for (const id of ids) {
    const po = purchaseOrderState.orders.find((o) => o.id === id)
    if (!po) {
      errors.push('存在无效采购单')
      continue
    }
    const lines = buildDefaultPurchaseInboundLines(po)
    if (!lines.length) {
      errors.push(`「${po.orderNo}」没有可入库明细`)
      continue
    }
    const missingWh = lines.find((l) => !String(l.warehouse || '').trim())
    if (missingWh) {
      errors.push(
        `「${po.orderNo}」明细「${missingWh.itemName || missingWh.itemCode}」缺少入库仓库`,
      )
      continue
    }
    const settleInvalid = lines.find(
      (l) => String(l.settleUnit || '').trim() && !(Number(l.settleQty) > 0),
    )
    if (settleInvalid) {
      errors.push(
        `「${po.orderNo}」明细「${settleInvalid.itemName || settleInvalid.itemCode}」缺少结算数量`,
      )
      continue
    }
    const result = createInboundFromPurchaseOrder(po.id, {
      remark: `批量生成（采购单 ${po.orderNo}）`,
      lineItems: lines,
    })
    if (result.ok) {
      ok += 1
      const created = result.orders?.length ? result.orders : result.order ? [result.order] : []
      orders.push(...created)
    } else {
      errors.push(result.message || `「${po.orderNo}」生成入库单失败`)
    }
  }
  return { ok, fail: errors.length, errors, orders }
}

export function createInboundFromScrap(scrap, partial = {}) {
  const inboundType =
    partial.inboundType === '生产退库' ? '半成品入库' : partial.inboundType || '报废入库'
  const order = addInboundOrder({
    inboundType,
    status: '待入库',
    warehouse: partial.warehouse || scrap.warehouse || '半成品仓',
    sourceOrderNo: scrap.scrapNo,
    sourceType: '报废单',
    itemType: '物料',
    handler: partial.creator || '管理员',
    creator: partial.creator || '管理员',
    remark: partial.remark || `报废单 ${scrap.scrapNo}`,
    inboundDate: dayjs().format('YYYY-MM-DD'),
    lineItems: [
      {
        id: `ib-line-${Date.now()}`,
        itemName: scrap.itemName,
        itemCode: scrap.itemCode,
        specModel: scrap.specModel,
        material: scrap.material,
        qty: scrap.qty || 1,
        unit: scrap.unit || '件',
      },
    ],
    ...partial,
  })
  return order
}

function resolveProductionQcInboundLineQty(line, override = {}) {
  if (override.qty != null && override.qty !== '') {
    const n = Number(override.qty)
    return Number.isFinite(n) && n > 0 ? n : 0
  }
  // eslint-disable-next-line global-require
  const { resolveInboundableQty } = require('@/utils/qcTreatmentPlan')
  const inboundable = resolveInboundableQty(line)
  if (inboundable > 0) return inboundable
  // 历史单据未填多桶处置时，回落质检/排产数量
  return (
    Number(line.acceptInboundQty) ||
    Number(line.inspectQty) ||
    Number(line.receiptQty) ||
    Number(line.scheduleQty) ||
    0
  )
}

function taskHasProductionInboundableQty(task) {
  // eslint-disable-next-line global-require
  const { resolveInboundableQty } = require('@/utils/qcTreatmentPlan')
  return (task?.lineItems || []).some((line) => {
    if (resolveInboundableQty(line) > 0) return true
    // 无处置桶时允许用历史合格入库数回落（不含纯质检数量，避免不通过整批误入）
    return Number(line.acceptInboundQty) > 0
  })
}

/**
 * 成品检 → 生成成品入库单（数量优先：可入库存数 + 偏差可入数）
 * @param {object} task 成品检质检单
 */
export function createInboundFromFinishedQc(task, partial = {}) {
  if (!task) return { ok: false, message: '质检单不存在' }
  if (task.bizScope !== '成品检') return { ok: false, message: '仅成品检可生成成品入库单' }
  if (task.qcStatus !== '已完成') return { ok: false, message: '仅已完成的成品检可生成入库单' }
  if (task.qcResult === '质检不通过' && !taskHasProductionInboundableQty(task)) {
    return { ok: false, message: '质检不通过且无可入库数量（可入库存数/偏差可入数）' }
  }
  if (String(task.inboundOrderNo || '').trim()) {
    return { ok: false, message: `已关联入库单「${task.inboundOrderNo}」` }
  }

  const overrides =
    partial.lineOverrides && typeof partial.lineOverrides === 'object' ? partial.lineOverrides : {}

  const lineItems = (task.lineItems || [])
    .map((line, idx) => {
      const override = overrides[line.id] || overrides[String(line.id)] || {}
      const qty = resolveProductionQcInboundLineQty(line, override)
      if (!(qty > 0)) return null
      const warehouse =
        override.warehouse || partial.warehouse || line.receivingWarehouse || '成品仓'
      return createInboundLine({
        id: `ib-fqc-${task.id}-${line.id || idx}`,
        itemCode: line.itemCode || task.itemCode || '',
        itemName: line.itemName || task.itemName || '',
        specModel: line.specModel || task.specModel || '',
        material: line.material || task.material || '',
        qty,
        unit: line.unit || task.unit || '件',
        warehouse,
        lineSource: '生产',
        salesOrderNo: partial.salesOrderNo || '',
        salesOrderId: partial.salesOrderId || '',
        salesLineId: override.salesLineId || '',
      })
    })
    .filter(Boolean)

  if (!lineItems.length) {
    return { ok: false, message: '无可入库数量（请检查可入库存数/偏差可入数）' }
  }

  const workOrderNo = task.workOrderNo || task.sourceDocNo || ''
  const order = addInboundOrder({
    inboundType: '成品入库',
    status: '待入库',
    warehouse: partial.warehouse || lineItems[0].warehouse || '成品仓',
    itemType: '产品',
    sourceOrderNo: workOrderNo,
    sourceType: '成品检',
    salesOrderNo: partial.salesOrderNo || '',
    salesOrderId: partial.salesOrderId || '',
    customerName: partial.customerName || '',
    handler: partial.handler || partial.creator || task.inspector || '管理员',
    creator: partial.creator || '管理员',
    remark: partial.remark || `来自成品检 ${task.qcNo || ''}`.trim(),
    inboundDate: partial.inboundDate || dayjs().format('YYYY-MM-DD'),
    workOrders: workOrderNo
      ? [{ workOrderNo, workOrderId: task.workOrderId || '', qty: lineItems[0].qty }]
      : [],
    lineItems,
  })

  // eslint-disable-next-line global-require
  const { attachQcTaskInboundOrder } = require('@/store/qcTaskStore')
  attachQcTaskInboundOrder(task.id, {
    inboundOrderNo: order.docNo,
    inboundOrderId: order.id,
  })

  return { ok: true, order, message: `已生成成品入库单「${order.docNo}」` }
}

/**
 * 生产过程检 → 生成半成品入库单（数量优先：放行数 + 偏差放行数）
 * @param {object} task 生产过程检质检单
 */
export function createInboundFromProcessQc(task, partial = {}) {
  if (!task) return { ok: false, message: '质检单不存在' }
  if (task.bizScope !== '生产过程检') {
    return { ok: false, message: '仅生产过程检可生成半成品入库单' }
  }
  if (task.qcStatus !== '已完成') return { ok: false, message: '仅已完成的生产过程检可生成入库单' }
  if (task.qcResult === '质检不通过' && !taskHasProductionInboundableQty(task)) {
    return { ok: false, message: '质检不通过且无可入库数量（放行数/偏差放行数）' }
  }
  if (String(task.inboundOrderNo || '').trim()) {
    return { ok: false, message: `已关联入库单「${task.inboundOrderNo}」` }
  }

  const overrides =
    partial.lineOverrides && typeof partial.lineOverrides === 'object' ? partial.lineOverrides : {}

  const lineItems = (task.lineItems || [])
    .map((line, idx) => {
      const override = overrides[line.id] || overrides[String(line.id)] || {}
      const qty = resolveProductionQcInboundLineQty(line, override)
      if (!(qty > 0)) return null
      const warehouse =
        override.warehouse || partial.warehouse || line.receivingWarehouse || '半成品仓'
      return createInboundLine({
        id: `ib-pqc-${task.id}-${line.id || idx}`,
        itemCode: line.itemCode || task.itemCode || '',
        itemName: line.itemName || task.itemName || '',
        specModel: line.specModel || task.specModel || '',
        material: line.material || task.material || '',
        qty,
        unit: line.unit || task.unit || '件',
        warehouse,
        lineSource: '生产',
        salesOrderNo: partial.salesOrderNo || '',
        salesOrderId: partial.salesOrderId || '',
        salesLineId: override.salesLineId || '',
      })
    })
    .filter(Boolean)

  if (!lineItems.length) {
    return { ok: false, message: '无可入库数量（请检查放行数/偏差放行数）' }
  }

  const workOrderNo = task.workOrderNo || task.sourceDocNo || ''
  const order = addInboundOrder({
    inboundType: '半成品入库',
    status: '待入库',
    warehouse: partial.warehouse || lineItems[0].warehouse || '半成品仓',
    itemType: '产品',
    sourceOrderNo: workOrderNo,
    sourceType: '生产过程检',
    salesOrderNo: partial.salesOrderNo || '',
    salesOrderId: partial.salesOrderId || '',
    customerName: partial.customerName || '',
    handler: partial.handler || partial.creator || task.inspector || '管理员',
    creator: partial.creator || '管理员',
    remark: partial.remark || `来自生产过程检 ${task.qcNo || ''}`.trim(),
    inboundDate: partial.inboundDate || dayjs().format('YYYY-MM-DD'),
    workOrders: workOrderNo
      ? [{ workOrderNo, workOrderId: task.workOrderId || '', qty: lineItems[0].qty }]
      : [],
    lineItems,
  })

  // eslint-disable-next-line global-require
  const { attachQcTaskInboundOrder } = require('@/store/qcTaskStore')
  attachQcTaskInboundOrder(task.id, {
    inboundOrderNo: order.docNo,
    inboundOrderId: order.id,
  })

  return { ok: true, order, message: `已生成半成品入库单「${order.docNo}」` }
}

/**
 * 过程检 / 成品检完成后一键生成待入库单（与 createInboundFromIncomingQc 返回结构对齐）
 */
export function createInboundFromProductionQc(task) {
  if (!task) return { ok: false, skipped: true, message: '质检单不存在' }
  const scope = String(task.bizScope || '')
  if (scope !== '成品检' && scope !== '生产过程检') {
    return { ok: false, skipped: true, message: '仅生产过程检/成品检支持完成后生成入库单' }
  }
  if (String(task.inboundOrderNo || '').trim()) {
    return {
      ok: false,
      skipped: true,
      message: `已关联入库单「${task.inboundOrderNo}」`,
    }
  }
  const result =
    scope === '成品检' ? createInboundFromFinishedQc(task) : createInboundFromProcessQc(task)
  if (result.ok) {
    return {
      ok: true,
      orders: result.order ? [result.order] : [],
      message: result.message,
    }
  }
  return { ok: false, skipped: false, message: result.message || '未生成入库单' }
}

/**
 * 来料质检 / 外协回货检完成后：按合格入库 + 让步入库数量一键生成「待入库」入库单
 * @param {object} task 已完成的质检单
 */
export function createInboundFromIncomingQc(task) {
  if (!task) return { ok: false, skipped: true, message: '质检单不存在' }
  const bizScope = String(task.bizScope || '')
  const isWx = bizScope === '外协回货检' || task.sourceType === 'outsourcing_receipt'
  const isIncoming = bizScope === '来料质检' || task.sourceType === 'purchase_receipt' || !bizScope
  if (!isWx && !isIncoming) {
    return { ok: false, skipped: true, message: '仅来料质检/外协回货检支持完成后生成入库单' }
  }
  if (String(task.inboundOrderNo || '').trim()) {
    return {
      ok: false,
      skipped: true,
      message: `已关联入库单「${task.inboundOrderNo}」`,
    }
  }

  // eslint-disable-next-line global-require
  const {
    evaluateQcInboundGate,
    resolveSourceReceiptForQcTask,
    buildQcAcceptInboundQtyHints,
  } = require('@/utils/qcInboundFromReceipt')
  const gate = evaluateQcInboundGate(task)
  if (!gate.ok) {
    return { ok: false, skipped: false, message: gate.message || '当前质检结果不可生成入库单' }
  }
  const qtyHints = gate.qtyHints || buildQcAcceptInboundQtyHints(task)
  const hasQty = qtyHints && Object.values(qtyHints).some((q) => Number(q) > 0)
  if (!hasQty && gate.enforceQtyCap) {
    return { ok: false, skipped: false, message: '合格入库与让步入库数量均为 0，未生成入库单' }
  }

  const receipt = resolveSourceReceiptForQcTask(task)
  if (!receipt) {
    return { ok: false, skipped: false, message: '未找到关联收货单' }
  }
  if (receipt.receiptStatus === '作废' || receipt.receiptStatus === '已完成') {
    return { ok: false, skipped: false, message: '关联收货单已完成或作废' }
  }
  if (receipt.inboundStatus === '已入库') {
    return { ok: false, skipped: false, message: '关联收货单已入库完成' }
  }

  if (isWx) {
    return createOutsourcingInboundFromQcTask(task, receipt, qtyHints, gate.enforceQtyCap)
  }
  return createPurchaseInboundFromQcTask(task, receipt, qtyHints, gate.enforceQtyCap)
}

function matchPoLineForReceiptLine(order, receiptLine) {
  const lines = order?.lineItems || []
  if (receiptLine?.poLineId) {
    const hit = lines.find((l) => l.id === receiptLine.poLineId)
    if (hit) return hit
  }
  if (receiptLine?.sourceLineId) {
    const hit = lines.find((l) => l.id === receiptLine.sourceLineId)
    if (hit) return hit
  }
  const code = String(receiptLine?.itemCode || receiptLine?.productCode || '').trim()
  if (!code) return null
  return lines.find((l) => String(l.itemCode || l.productCode || '').trim() === code) || null
}

function createPurchaseInboundFromQcTask(task, receipt, qtyHints, enforceQtyCap) {
  // eslint-disable-next-line global-require
  const {
    getPurchaseOrderById,
    canGenerateInbound,
    explainCannotGenerateReceiptOrInbound,
  } = require('@/store/purchaseOrderStore')
  const po = getPurchaseOrderById(receipt.purchaseOrderId)
  if (!po || !canGenerateInbound(po)) {
    return {
      ok: false,
      skipped: false,
      message: explainCannotGenerateReceiptOrInbound(po, '入库') || '关联采购单不可生成入库单',
    }
  }

  const lineItems = []
  const remainingHints = qtyHints ? { ...qtyHints } : null
  ;(receipt.lineItems || []).forEach((rLine) => {
    const receiptQty = Number(rLine.receiptQty) || 0
    if (receiptQty <= 0) return
    const poLine = matchPoLineForReceiptLine(po, rLine)
    if (!poLine) return
    const code = String(
      rLine.itemCode || rLine.productCode || poLine.itemCode || poLine.productCode || '',
    ).trim()
    const remain = calcPoLineRemainInboundQty(po, poLine)
    const cap = Math.min(remain, receiptQty)
    let qty = cap
    if (remainingHints && code in remainingHints) {
      qty = Math.min(Number(remainingHints[code]) || 0, cap)
      remainingHints[code] = Math.max(0, (Number(remainingHints[code]) || 0) - qty)
    } else if (enforceQtyCap) {
      qty = 0
    }
    if (!(qty > 0)) return
    const warehouse =
      rLine.receivingWarehouse ||
      poLine.receivingWarehouse ||
      resolveDefaultWarehouseByMaterialCode(code) ||
      ''
    if (!warehouse) return
    const purchaseUnit = poLine.unit || rLine.unit || '个'
    const settleUnit = String(poLine.settleUnit || rLine.settleUnit || '').trim()
    const unitPrice = poLine.unitPriceInTax ?? poLine.unitPriceExTax ?? null
    const settleQty = settleUnit
      ? Number(rLine.settleQty) > 0
        ? Number(rLine.settleQty)
        : estimateSettleQty({ ...poLine, ...rLine }, qty)
      : undefined
    lineItems.push({
      poLineId: poLine.id,
      itemCode: code,
      itemName: rLine.itemName || rLine.productName || poLine.itemName || poLine.productName || '',
      itemType: poLine.itemType || '物料',
      specModel: rLine.specModel || poLine.specModel || '',
      material: rLine.material || poLine.material || '',
      drawingNo: rLine.drawingNo || poLine.drawingNo || '',
      unit: purchaseUnit,
      stockUnit: purchaseUnit,
      purchaseUnit,
      unitPrice,
      totalPrice: unitPrice != null ? Math.round(Number(unitPrice) * qty * 100) / 100 : null,
      warehouse,
      qty,
      settleUnit: settleUnit || '',
      settleQty,
      standardUnitWeight: poLine.standardUnitWeight,
      settledSettleQty: 0,
    })
  })

  if (!lineItems.length) {
    return { ok: false, skipped: false, message: '无可入库数量（合格入库/让步入库）' }
  }

  const result = createInboundFromPurchaseOrder(po.id, {
    purchaseReceiptId: receipt.id,
    remark: `质检单 ${task.qcNo || ''} 完成后自动生成`.trim(),
    handler: task.inspector || 'admin1',
    creator: task.inspector || 'admin1',
    lineItems,
  })
  if (!result.ok) return { ok: false, skipped: false, message: result.message }

  const created = result.orders?.length ? result.orders : result.order ? [result.order] : []
  // eslint-disable-next-line global-require
  const { attachReceiptInboundOrder } = require('@/store/purchaseReceiptStore')
  // eslint-disable-next-line global-require
  const { attachQcTaskInboundOrder } = require('@/store/qcTaskStore')
  const nos = created.map((o) => o.docNo).filter(Boolean)
  created.forEach((o) => {
    attachReceiptInboundOrder(receipt.id, {
      inboundOrderNo: o.docNo,
      inboundOrderId: o.id,
      inboundStatus: '入库中',
    })
  })
  attachQcTaskInboundOrder(task.id, {
    inboundOrderNo: nos.join('、'),
    inboundOrderId: created[0]?.id,
  })

  return {
    ok: true,
    order: created[0] || null,
    orders: created,
    message: `已生成入库单「${nos.join('、')}」`,
  }
}

function matchWxLineForReceiptLine(order, receiptLine) {
  const lines = order?.lineItems || []
  if (receiptLine?.wxLineId) {
    const hit = lines.find((l) => l.id === receiptLine.wxLineId)
    if (hit) return hit
  }
  if (receiptLine?.poLineId) {
    const hit = lines.find((l) => l.id === receiptLine.poLineId)
    if (hit) return hit
  }
  const code = String(receiptLine?.itemCode || receiptLine?.productCode || '').trim()
  if (!code) return null
  return lines.find((l) => String(l.productCode || l.itemCode || '').trim() === code) || null
}

function createOutsourcingInboundFromQcTask(task, receipt, qtyHints, enforceQtyCap) {
  // eslint-disable-next-line global-require
  const {
    getOutsourcingOrderById,
    canGenerateOutsourcingInbound,
  } = require('@/store/outsourcingOrderStore')
  // eslint-disable-next-line global-require
  const { calcWxLineRemainInboundQty } = require('@/utils/outsourcingInbound')
  const order = getOutsourcingOrderById(receipt.outsourcingOrderId || receipt.purchaseOrderId)
  if (!order || !canGenerateOutsourcingInbound(order)) {
    return {
      ok: false,
      skipped: false,
      message: '关联外协订单不可生成入库单（需进行中且仍有可回货数量）',
    }
  }

  const lineItems = []
  const remainingHints = qtyHints ? { ...qtyHints } : null
  ;(receipt.lineItems || []).forEach((rLine) => {
    const receiptQty = Number(rLine.receiptQty) || 0
    if (receiptQty <= 0) return
    const wxLine = matchWxLineForReceiptLine(order, rLine)
    if (!wxLine) return
    const code = String(
      rLine.itemCode || rLine.productCode || wxLine.productCode || wxLine.itemCode || '',
    ).trim()
    const remain = calcWxLineRemainInboundQty(order, wxLine)
    const cap = Math.min(remain, receiptQty)
    let qty = cap
    if (remainingHints && code in remainingHints) {
      qty = Math.min(Number(remainingHints[code]) || 0, cap)
      remainingHints[code] = Math.max(0, (Number(remainingHints[code]) || 0) - qty)
    } else if (enforceQtyCap) {
      qty = 0
    }
    if (!(qty > 0)) return
    const warehouse =
      rLine.receivingWarehouse ||
      wxLine.receivingWarehouse ||
      resolveDefaultWarehouseByMaterialCode(code) ||
      ''
    if (!warehouse) return
    lineItems.push(
      createInboundLine({
        poLineId: wxLine.id,
        itemCode: code,
        itemName:
          rLine.itemName || rLine.productName || wxLine.productName || wxLine.itemName || '',
        itemType: '物料',
        specModel: rLine.specModel || wxLine.specModel || '',
        material: rLine.material || wxLine.material || '',
        qty,
        unit: rLine.unit || wxLine.unit || '件',
        warehouse,
        settleUnit: String(rLine.settleUnit || wxLine.settleUnit || '').trim(),
        settleQty: Number(rLine.settleQty) > 0 ? Number(rLine.settleQty) : undefined,
        lineSource: '外协',
      }),
    )
  })

  if (!lineItems.length) {
    return { ok: false, skipped: false, message: '无可入库数量（合格入库/让步入库）' }
  }

  const warehouse = lineItems[0].warehouse
  const inbound = addInboundOrder({
    inboundType: '外协入库',
    status: '待入库',
    warehouse,
    warehouseKeeper: resolveWarehouseKeeper(warehouse),
    inboundDate: dayjs().format('YYYY-MM-DD'),
    deliveryDate: dayjs().format('YYYY-MM-DD'),
    itemType: '物料',
    supplier: order.supplier || receipt.supplier || '',
    sourceOrderNo: order.orderNo,
    sourceType: '外协订单',
    purchaseOrderId: order.id,
    outsourcingOrderId: order.id,
    outsourcingOrderNo: order.orderNo,
    purchaseReceiptId: receipt.id,
    remark: `质检单 ${task.qcNo || ''} 完成后自动生成`.trim(),
    handler: task.inspector || 'admin1',
    creator: task.inspector || 'admin1',
    lineItems,
  })

  // eslint-disable-next-line global-require
  const { attachReceiptInboundOrder } = require('@/store/outsourcingReceiptStore')
  // eslint-disable-next-line global-require
  const { attachQcTaskInboundOrder } = require('@/store/qcTaskStore')
  attachReceiptInboundOrder(receipt.id, {
    inboundOrderNo: inbound.docNo,
    inboundOrderId: inbound.id,
    inboundStatus: '入库中',
  })
  attachQcTaskInboundOrder(task.id, {
    inboundOrderNo: inbound.docNo,
    inboundOrderId: inbound.id,
  })

  return {
    ok: true,
    order: inbound,
    orders: [inbound],
    message: `已生成入库单「${inbound.docNo}」`,
  }
}

export { canDeleteInbound, canEditInbound, canConfirmInbound, canApproveInbound }
