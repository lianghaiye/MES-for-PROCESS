import { factoryQcLineBatchNo } from '@/store/factoryQcStore'
import { formatContentPctText } from '@/utils/batchContent'
import { formatOutboundIssuedBatchText } from '@/utils/outboundLineHelpers'

/** 质检任务 → 明细行（一行物料一条） */
export function flattenQcTaskLineRows(tasks = []) {
  const rows = []
  ;(tasks || []).forEach((task) => {
    if (!task) return
    const lines = Array.isArray(task.lineItems) ? task.lineItems : []
    if (!lines.length) {
      rows.push(buildQcTaskLineRow(task, null, 0))
      return
    }
    lines.forEach((line, index) => {
      rows.push(buildQcTaskLineRow(task, line, index))
    })
  })
  return rows
}

function buildQcTaskLineRow(task, line, index) {
  const lineId = line?.id || `${task.id}__line-${index}`
  return {
    id: lineId,
    taskId: task.id,
    qcNo: task.qcNo,
    qcStatus: task.qcStatus,
    qcResult: task.qcResult,
    lineQcResult: line?.lineQcResult || '',
    bizScope: task.bizScope,
    supplier: task.supplier,
    sourceDocNo: task.sourceDocNo,
    inboundOrderNo: task.inboundOrderNo,
    inboundStatus: task.inboundStatus,
    inspector: task.inspector,
    inspectedAt: task.inspectedAt,
    creator: task.creator,
    createdAt: task.createdAt,
    assayType: task.assayType,
    hardGate: task.hardGate,
    processName: task.processName || line?.processName,
    sampleLocation: task.sampleLocation || line?.sampleLocation,
    scheduleBatchNo: task.scheduleBatchNo,
    scheduleBatchId: task.scheduleBatchId,
    workOrderNo: task.workOrderNo,
    workOrderId: task.workOrderId,
    sourceDocId: task.sourceDocId,
    sourceType: task.sourceType,
    itemCode: line?.itemCode || task.itemCode || '',
    itemName: line?.itemName || task.itemName || '',
    specModel: line?.specModel || '',
    unit: line?.unit || task.unit || '',
    receiptQty: line?.receiptQty,
    inspectQty: line?.inspectQty,
    shipQty: line?.shipQty,
    templateName: line?.templateName || task.templateName || '',
    treatmentPlan: line?.treatmentPlan || task.treatmentPlan || '',
    entryChannel: task.entryChannel,
    _task: task,
  }
}

/** 出厂质检 → 明细行 */
export function flattenFactoryQcLineRows(records = []) {
  const rows = []
  ;(records || []).forEach((record) => {
    if (!record) return
    const lines = Array.isArray(record.lineItems) ? record.lineItems : []
    if (!lines.length) {
      rows.push(buildFactoryLineRow(record, null, 0))
      return
    }
    lines.forEach((line, index) => {
      rows.push(buildFactoryLineRow(record, line, index))
    })
  })
  return rows
}

function buildFactoryLineRow(record, line, index) {
  const lineId = line?.id || `${record.id}__line-${index}`
  const batchText =
    formatOutboundIssuedBatchText(line || {}) || factoryQcLineBatchNo(line || {}) || ''
  const contentRaw = line?.content ?? line?.batchAttrs?.content
  return {
    id: lineId,
    taskId: record.id,
    qcNo: record.qcNo,
    qcStatus: record.qcStatus,
    qcResult: record.qcResult,
    lineQcResult: line?.lineQcResult || '',
    salesOrderNo: record.salesOrderNo,
    customerName: record.customerName,
    sourceOrderNo: record.outboundDocNo || record.sourceOrderNo,
    outboundDocNo: record.outboundDocNo,
    source: record.source,
    inspector: record.inspector,
    inspectedAt: record.inspectedAt,
    creator: record.creator,
    createdAt: record.createdAt,
    itemCode: line?.itemCode || '',
    itemName: line?.itemName || '',
    specModel: line?.specModel || '',
    unit: line?.unit || '',
    shipQty: line?.shipQty,
    inspectQty: line?.inspectQty,
    shipWarehouse: line?.shipWarehouse || '',
    batchNo: batchText,
    contentText: formatContentPctText(contentRaw),
    templateName: line?.templateName || record.templateName || '',
    inspectMethod: line?.inspectMethod || record.inspectMethod || '',
    treatmentPlan: line?.treatmentPlan || '',
    _record: record,
  }
}

/** 明细勾选 → 去重后的质检单/任务 id */
export function resolveSelectedDocIds(selectedKeys, lineRows) {
  const keys = new Set(selectedKeys || [])
  const ids = new Set()
  ;(lineRows || []).forEach((row) => {
    if (keys.has(row.id) && row.taskId) ids.add(row.taskId)
  })
  return [...ids]
}
