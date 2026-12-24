/**
 * 收集可打印的批次标签：待入库预占批次 + 已在库库存批 + 流程批。
 */
import { getInboundOrderById, inboundOrderState } from '@/store/inboundOrderStore'
import { listBatches } from '@/store/stockBatchStore'
import {
  BATCH_STATUS_LABEL,
  findProcessItem,
  listMaterialBatches,
  listTanks,
} from '@/store/materialBatchStore'
import { isTransferInbound } from '@/utils/inboundRelatedDocs'
import { coerceReceivingLocationType, inboundLocationTypeLabel } from '@/utils/inboundBatchDisplay'
import { inboundPartnerName, inboundWorkCenterName } from '@/utils/inboundPartnerDisplay'

function lineQty(line) {
  // 详情页 enrich 会把 stockQty 改写成仓库现存，打印数量必须用入库行自身数量
  if (line?.warehouseStockQty != null && line.warehouseStockQty !== '') {
    const qty = Number(line?.qty)
    return Number.isFinite(qty) ? qty : 0
  }
  const stock = Number(line?.stockQty)
  if (Number.isFinite(stock) && stock > 0) return stock
  const qty = Number(line?.qty)
  return Number.isFinite(qty) ? qty : 0
}

function pendingStatuses() {
  return new Set(['待入库', '部分入库', '待审核'])
}

function dash(value) {
  const text = String(value || '').trim()
  return text || ''
}

function findInboundByDocNo(docNo) {
  const no = String(docNo || '').trim()
  if (!no) return null
  return inboundOrderState.orders.find((order) => order.docNo === no) || null
}

function findInboundItemByBatchNo(batchNo) {
  const no = String(batchNo || '').trim()
  if (!no) return null
  for (const order of inboundOrderState.orders) {
    if (isTransferInbound(order)) continue
    if (!pendingStatuses().has(order.status) && order.status !== '已入库') continue
    const hit = collectInboundBatchLabelItems(order).find((item) => item.batchNo === no)
    if (hit) return { order, item: hit }
  }
  return null
}

function inboundBatchQty(batchNo, fallback) {
  const hit = findInboundItemByBatchNo(batchNo)
  if (hit) return Number(hit.item.qty) || 0
  const n = Number(fallback)
  return Number.isFinite(n) ? n : 0
}

function inboundTimeOf(order) {
  if (!order) return ''
  return dash(order.confirmedAt) || dash(order.inboundDate)
}

function locationFields(locationName, locationType) {
  const name = dash(locationName)
  const type = coerceReceivingLocationType(locationType, name)
  return {
    locationTypeText: name ? inboundLocationTypeLabel(type) : '',
    inboundLocation: name,
  }
}

function inboundMeta(order, line) {
  const locationName = dash(line?.warehouse) || dash(order?.warehouse)
  return {
    inboundType: dash(order?.inboundType),
    partnerName: inboundPartnerName(order),
    supplierName: dash(order?.supplier),
    workCenterName: inboundWorkCenterName(order),
    inboundTime: inboundTimeOf(order),
    warehouseKeeper: dash(order?.warehouseKeeper) || dash(order?.confirmer) || dash(order?.handler),
    ...locationFields(locationName, line?.locationType || order?.locationType),
  }
}

function remainQtyOf(batchNo) {
  const no = String(batchNo || '').trim()
  if (!no) return null
  const stock = listBatches().find((row) => String(row.batchNo || '') === no)
  if (stock) {
    const qty = Number(stock.currentLength)
    return Number.isFinite(qty) ? qty : 0
  }
  const process = listMaterialBatches().find((row) => String(row.batchNo || '') === no)
  if (process) {
    const qty = Number(process.qty)
    return Number.isFinite(qty) ? qty : 0
  }
  return null
}

function unifyInboundStatus(statusText) {
  const text = String(statusText || '').trim()
  if (text === '已入库' || text === 'released') return '在库'
  return text
}

function fillInboundMeta(row, order, line) {
  if (!order) return row
  const meta = inboundMeta(order, line)
  row.inboundType = row.inboundType || meta.inboundType
  row.partnerName = row.partnerName || meta.partnerName
  row.supplierName = row.supplierName || meta.supplierName
  row.workCenterName = row.workCenterName || meta.workCenterName
  row.inboundTime = row.inboundTime || meta.inboundTime
  row.warehouseKeeper = row.warehouseKeeper || meta.warehouseKeeper
  row.locationTypeText = row.locationTypeText || meta.locationTypeText
  if (!row.expiryDate) row.expiryDate = dash(line?.expiryDate)
  row.inboundLocation = row.inboundLocation || meta.inboundLocation
  if (!row.inboundDocNo) row.inboundDocNo = order.docNo || ''
  return row
}

/** 入库单（含未确认）可打印标签 */
export function collectInboundBatchLabelItems(order) {
  if (!order) return []
  const raw = order.id ? getInboundOrderById(order.id) || order : order
  order = raw
  const pending = pendingStatuses().has(order.status)
  const items = []
  const seen = new Set()
  ;(order.lineItems || []).forEach((line) => {
    if (line.lineStatus === '已拒绝') return
    const nos = []
    if (line.barcodeBatchNo) nos.push(String(line.barcodeBatchNo))
    ;(line.batchNos || []).forEach((no) => {
      if (no) nos.push(String(no))
    })
    const unique = [...new Set(nos.filter(Boolean))]
    unique.forEach((batchNo) => {
      if (seen.has(batchNo)) return
      seen.add(batchNo)
      items.push({
        id: `${order.id}-${batchNo}`,
        batchNo,
        qty: lineQty(line),
        unit: line.stockUnit || line.unit || '',
        itemCode: line.itemCode || '',
        itemName: line.itemName || '',
        specModel: line.specModel || line.specAttr || '',
        inboundDocNo: order.docNo || '',
        statusText: pending
          ? '待入库'
          : unifyInboundStatus(line.lineStatus || order.status || '在库'),
        productionDate: line.productionDate || '',
        expiryDate: line.expiryDate || '',
        ...inboundMeta(order, line),
      })
    })
  })
  return items
}

export function collectInboundOrdersBatchLabelItems(orders = []) {
  const items = []
  const seen = new Set()
  ;(orders || []).forEach((order) => {
    collectInboundBatchLabelItems(order).forEach((item) => {
      if (seen.has(item.batchNo)) return
      seen.add(item.batchNo)
      items.push(item)
    })
  })
  return items
}

/** 补打清单：待入库预占 + 在库库存批 + 流程批 */
export function listBatchLabelCatalog() {
  const rows = []
  const seen = new Set()

  inboundOrderState.orders.forEach((order) => {
    if (isTransferInbound(order)) return
    if (!pendingStatuses().has(order.status) && order.status !== '已入库') return
    collectInboundBatchLabelItems(order).forEach((item) => {
      if (seen.has(item.batchNo)) return
      seen.add(item.batchNo)
      rows.push({
        ...item,
        source: pendingStatuses().has(order.status) ? '待入库预打' : '入库批次',
      })
    })
  })

  listBatches({ inStockOnly: true }).forEach((batch) => {
    const batchNo = String(batch.batchNo || '')
    if (!batchNo) return
    const inboundHit = findInboundItemByBatchNo(batchNo)
    const inbound = inboundHit?.order || findInboundByDocNo(batch.sourceDocNo)
    const qty = inboundHit
      ? Number(inboundHit.item.qty) || 0
      : inboundBatchQty(
          batchNo,
          batch.inboundQty != null && batch.inboundQty !== ''
            ? batch.inboundQty
            : batch.currentLength,
        )
    if (seen.has(batchNo)) {
      const hit = rows.find((r) => r.batchNo === batchNo)
      if (hit) {
        hit.unit = batch.unit || hit.unit
        hit.statusText = batch.status || '在库'
        hit.source = '在库批次'
        if (batch.warehouse) {
          Object.assign(hit, locationFields(batch.warehouse, hit.locationType))
        }
        fillInboundMeta(hit, inbound)
        if (!hit.expiryDate) hit.expiryDate = batch.attrs?.expiryDate || ''
        hit.statusText = unifyInboundStatus(hit.statusText) || '在库'
      }
      return
    }
    seen.add(batchNo)
    const row = {
      id: batch.id,
      batchNo,
      qty,
      unit: batch.unit || '',
      itemCode: batch.itemCode || '',
      itemName: batch.itemName || '',
      specModel: batch.attrs?.specModel || '',
      inboundDocNo: batch.sourceDocNo || '',
      statusText: unifyInboundStatus(batch.status) || '在库',
      productionDate: batch.attrs?.productionDate || '',
      expiryDate: batch.attrs?.expiryDate || '',
      source: '在库批次',
      ...locationFields(batch.warehouse),
    }
    rows.push(fillInboundMeta(row, inbound))
  })

  listMaterialBatches().forEach((batch) => {
    const batchNo = String(batch.batchNo || '')
    if (!batchNo || !(Number(batch.qty) > 0)) return
    const item = findProcessItem(batch.itemId)
    const loc = listTanks().find((t) => t.id === batch.locationId)
    const inboundHit = findInboundItemByBatchNo(batchNo)
    const inbound = inboundHit?.order || findInboundByDocNo(batch.sourceDocNo)
    if (seen.has(batchNo)) {
      const hit = rows.find((r) => r.batchNo === batchNo)
      if (hit && inboundHit) hit.qty = Number(inboundHit.item.qty) || 0
      if (hit && loc?.name && !hit.inboundLocation) {
        Object.assign(hit, locationFields(loc.name, loc.kind === 'tank' ? 'tank' : 'warehouse'))
      }
      if (hit) {
        fillInboundMeta(hit, inbound)
        if (!hit.expiryDate) hit.expiryDate = batch.expiryDate || ''
      }
      return
    }
    seen.add(batchNo)
    const row = {
      id: batch.id,
      batchNo,
      qty: inboundHit ? Number(inboundHit.item.qty) || 0 : Number(batch.qty) || 0,
      unit: batch.unit || item?.unit || '',
      itemCode: item?.code || '',
      itemName: item?.name || '',
      specModel: item?.specModel || '',
      inboundDocNo: batch.sourceDocNo || '',
      statusText: unifyInboundStatus(BATCH_STATUS_LABEL[batch.status] || batch.status || ''),
      productionDate: batch.productionDate || '',
      expiryDate: batch.expiryDate || '',
      locationName: loc?.name || '',
      source: '流程批次',
      ...locationFields(loc?.name, loc?.kind === 'tank' ? 'tank' : 'warehouse'),
    }
    rows.push(fillInboundMeta(row, inbound))
  })

  return rows.map((row) => ({
    ...row,
    statusText: unifyInboundStatus(row.statusText) || row.statusText || '',
    remainQty: remainQtyOf(row.batchNo),
    supplierName: row.supplierName || '',
    workCenterName: row.workCenterName || '',
  }))
}

function workCenterNameOfBatchOrder(orderId) {
  const id = dash(orderId)
  if (!id) return ''
  try {
    const { getBatchOrder } = require('@/store/batchInstructionStore')
    const { getWorkCenterById } = require('@/store/workCenterStore')
    const order = getBatchOrder(id)
    return dash(getWorkCenterById(order?.workCenterId)?.name)
  } catch {
    return ''
  }
}

/**
 * 标签来源：采购入库打供应商，生产入库打工作中心。
 * 还没有入库单的产出批，用来源批次指令的工作中心。
 */
export function resolveBatchLabelSource(batchNo, item = {}) {
  const no = dash(batchNo)
  const inboundHit = no ? findInboundItemByBatchNo(no) : null
  let inbound = inboundHit?.order || null
  if (!inbound) {
    inbound = findInboundByDocNo(item?.inboundDocNo || item?.sourceDocNo)
  }
  if (!inbound && no) {
    const stock = listBatches().find((row) => String(row.batchNo || '') === no)
    inbound = findInboundByDocNo(stock?.sourceDocNo)
  }
  if (inbound) return inboundPartnerName(inbound)
  const passed = dash(item?.partnerName) || dash(item?.sourceName)
  if (passed) return passed
  const process = no ? listMaterialBatches().find((row) => String(row.batchNo || '') === no) : null
  return workCenterNameOfBatchOrder(process?.sourceId || process?.orderId)
}

/** 打印标签用的入库时间与效期。效期优先入库行，其次库存批、流程批。 */
export function resolveBatchLabelDates(batchNo) {
  const no = String(batchNo || '').trim()
  if (!no) return { inboundTime: '', expiryDate: '' }
  const inboundHit = findInboundItemByBatchNo(no)
  const stock = listBatches().find((row) => String(row.batchNo || '') === no)
  const process = listMaterialBatches().find((row) => String(row.batchNo || '') === no)
  return {
    inboundTime: inboundTimeOf(inboundHit?.order) || '',
    expiryDate:
      dash(inboundHit?.item?.expiryDate) ||
      dash(stock?.attrs?.expiryDate) ||
      dash(process?.expiryDate) ||
      '',
  }
}
