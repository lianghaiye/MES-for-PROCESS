/**
 * 出库信息列表：一物料一行（字段对齐外协订单「发料信息」/ 领料申请「出库信息」）
 */

import { withContentBasisTitles } from '@/utils/qcBatchWriteback'
import {
  formatOutboundLineAttrText,
  formatOutboundLineContentText,
} from '@/utils/outboundLineHelpers'
import { formatBatchAttrsText } from '@/utils/outboundLineColumns'

/** 出入库系统已匹配的条码号/批次号（多批用顿号拼接） */
export function formatLineBarcodeBatchNo(line) {
  if (!line) return ''
  const issued = String(line.issuedBatchNo || '').trim()
  if (issued) return issued
  const barcode = String(line.barcodeBatchNo || '').trim()
  if (barcode) return barcode
  const fromNos = (Array.isArray(line.batchNos) ? line.batchNos : [])
    .map((n) => String(n || '').trim())
    .filter(Boolean)
  if (fromNos.length) return [...new Set(fromNos)].join('、')
  const fromAlloc = (Array.isArray(line.batchAllocations) ? line.batchAllocations : [])
    .map((a) => String(a?.batchNo || '').trim())
    .filter(Boolean)
  if (fromAlloc.length) return [...new Set(fromAlloc)].join('、')
  return String(line.pickedBatchNo || '').trim()
}

function isOutboundCompleted(order) {
  const status = order?.status || ''
  return status === '已出库' || status === '已完成'
}

export const BARCODE_BATCH_NO_COLUMN = {
  title: '条码号/批次号',
  key: 'barcodeBatchNo',
  dataIndex: 'barcodeBatchNo',
  width: 168,
  ellipsis: true,
}

/** 与领料申请「出库信息」一致的表格列（每次返回新数组，避免多表共享 mutation） */
export function createOutboundIssueLineColumns() {
  // 有效含量列头随业务规格「核算方式」变为水分/浓度/有效含量
  return withContentBasisTitles([
    { title: '序号', key: 'index', width: 56, align: 'center' },
    { title: '出库状态', dataIndex: 'outboundStatus', width: 90 },
    { title: '出库单号', key: 'outboundOrderNo', dataIndex: 'outboundOrderNo', width: 150 },
    { title: '物料名称', dataIndex: 'productName', width: 140, ellipsis: true },
    { title: '编号', dataIndex: 'productCode', width: 120, ellipsis: true },
    { title: '规格型号', dataIndex: 'specModel', width: 110, ellipsis: true },
    { title: '申请出库数量', key: 'applyQty', width: 110, align: 'right' },
    { title: '实际出库数量', key: 'actualQty', width: 110, align: 'right' },
    { ...BARCODE_BATCH_NO_COLUMN },
    { title: '有效含量', key: 'content', width: 100, align: 'right' },
    { title: '批次属性', key: 'batchAttrs', width: 180, ellipsis: true },
    { title: '出库仓库', dataIndex: 'shipWarehouse', width: 110, ellipsis: true },
    { title: '出库时间', dataIndex: 'confirmedAt', width: 160 },
    { title: '确认人', dataIndex: 'confirmer', width: 90 },
    { title: '创建时间', dataIndex: 'createdAt', width: 160 },
    { title: '创建人', dataIndex: 'creator', width: 90 },
  ])
}

/** @deprecated 请用 createOutboundIssueLineColumns()，保留别名避免漏改 */
export const OUTBOUND_ISSUE_LINE_COLUMNS = createOutboundIssueLineColumns()

export function getOutboundIssueLineScrollX(columns = OUTBOUND_ISSUE_LINE_COLUMNS) {
  return (columns || []).reduce((sum, col) => sum + (col.width || 100), 0)
}

export const OUTBOUND_ISSUE_LINE_SCROLL_X = getOutboundIssueLineScrollX()

function resolveShipWarehouse(order, line) {
  return (
    line?.shipWarehouse ||
    line?.warehouse ||
    order?.warehouse ||
    order?.shipWarehouse ||
    order?.outboundWarehouse ||
    ''
  )
}

/**
 * @param {object[]} orders 出库单列表
 * @returns {Array<object>}
 */
export function flattenOutboundOrdersToIssueLines(orders = []) {
  const rows = []
  ;(orders || []).forEach((order) => {
    if (!order) return
    const outboundOrderNo = order.docNo || order.issueOrderNo || order.outboundOrderNo || ''
    const outboundId = order.id || ''
    const outboundStatus = order.status || order.outboundStatus || ''
    const completed = isOutboundCompleted(order) || outboundStatus === '已出库'
    const confirmedAt = completed
      ? order.completedAt || order.outboundTime || order.confirmedAt || ''
      : order.confirmedAt || ''
    const confirmer = completed
      ? order.confirmer || order.warehouseKeeper || order.handler || ''
      : order.confirmer || ''
    const createdAt = order.createdAt || ''
    const creator = order.creator || order.handler || ''
    const lines = order.lineItems || []

    if (!lines.length) {
      rows.push({
        id: `${outboundId || outboundOrderNo || 'empty'}-empty`,
        outboundId,
        outboundStatus,
        outboundOrderNo,
        productName: '',
        productCode: '',
        specModel: '',
        material: '',
        applyQty: null,
        actualQty: null,
        barcodeBatchNo: '',
        contentText: '—',
        batchAttrsText: '',
        unit: '',
        shipWarehouse: resolveShipWarehouse(order, null),
        confirmedAt,
        confirmer,
        createdAt,
        creator,
      })
      return
    }

    lines.forEach((line, idx) => {
      const applyQty =
        line.applyQty != null
          ? Number(line.applyQty)
          : line.issueQty != null
            ? Number(line.issueQty)
            : Number(line.shipQty) || null
      const actualQty = completed
        ? Number(line.actualQty ?? line.shippedQty ?? line.shipQty) || 0
        : line.actualQty != null
          ? Number(line.actualQty)
          : null
      const contentText = formatOutboundLineContentText(line)
      const batchAttrsText =
        String(line.batchAttrsText || '').trim() ||
        formatOutboundLineAttrText(line) ||
        formatBatchAttrsText(line.batchAttrs) ||
        ''
      rows.push({
        id: line.id || `${outboundId}-${idx}`,
        outboundId,
        outboundStatus,
        outboundOrderNo,
        deliveryLineId: line.deliveryLineId || '',
        productName: line.itemName || line.productName || '',
        productCode: line.itemCode || line.productCode || '',
        specModel: line.specModel || '',
        material: line.material || '',
        applyQty,
        actualQty,
        barcodeBatchNo: formatLineBarcodeBatchNo(line),
        contentText,
        batchAttrsText,
        unit: line.unit || '',
        shipWarehouse: resolveShipWarehouse(order, line),
        confirmedAt,
        confirmer,
        createdAt,
        creator,
      })
    })
  })
  return rows
}

/**
 * 发货详情「出库信息」：同发货行/同物料拆批时，申请出库数量合并展示（rowSpan）
 * @param {object[]} rows flattenOutboundOrdersToIssueLines 结果
 * @param {object} [delivery] 发货单（用发货行 shipQty/applyShipQty 校正申请量）
 */
export function withDeliveryApplyQtyMerge(rows = [], delivery = null) {
  const list = (rows || []).map((row) => ({ ...row, applyQtyRowSpan: 1 }))
  const deliveryLineMap = new Map((delivery?.lineItems || []).map((li) => [li.id, li]))

  const groupKeyOf = (row) => {
    if (row.deliveryLineId) return `dl:${row.outboundId || ''}:${row.deliveryLineId}`
    return `pc:${row.outboundId || ''}:${row.productCode || ''}:${row.productName || ''}`
  }

  let i = 0
  while (i < list.length) {
    const key = groupKeyOf(list[i])
    let j = i + 1
    while (j < list.length && groupKeyOf(list[j]) === key) j += 1
    const span = j - i
    const dl = list[i].deliveryLineId ? deliveryLineMap.get(list[i].deliveryLineId) : null
    const mergedApply =
      dl != null ? Number(dl.applyShipQty ?? dl.shipQty) || list[i].applyQty : list[i].applyQty
    for (let k = i; k < j; k += 1) {
      list[k].applyQty = mergedApply
      list[k].applyQtyRowSpan = k === i ? span : 0
    }
    i = j
  }
  return list
}
