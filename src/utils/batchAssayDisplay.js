/**
 * 批次标签 / 扫码用的化验结果：只认该批次已关联且已完成的化验单。
 * 未关联、未完成、或完成后仍无含量与批次属性时，两项都为空。
 */
import { inboundOrderState } from '@/store/inboundOrderStore'
import { listBatches } from '@/store/stockBatchStore'
import { getMaterialBatchByNo } from '@/store/materialBatchStore'
import { listQcTasks } from '@/store/qcTaskStore'
import {
  factoryQcLineBatchNo,
  factoryQcState,
  toFactoryQcInspectTask,
} from '@/store/factoryQcStore'
import { formatContentPctText } from '@/utils/batchContent'
import { formatBatchQcAttrs, parseQcTaskBatchWriteback } from '@/utils/qcBatchWriteback'

const CANCELLED = '已终止'
const COMPLETED = '已完成'

function text(value) {
  return String(value || '').trim()
}

function splitBatchNos(value) {
  return text(value)
    .split(/[、,，;；\s]+/)
    .map((part) => part.trim())
    .filter(Boolean)
}

function lineBatchNos(line) {
  const nos = [
    line?.batchNo,
    line?.stockBatchNo,
    line?.supplierBatchNo,
    line?.lotNo,
    line?.outputBatchNo,
    line?.barcodeBatchNo,
    line?.issuedBatchNo,
    line?.pickedBatchNo,
    factoryQcLineBatchNo(line || {}),
  ]
  ;(line?.batchNos || []).forEach((no) => nos.push(no))
  ;(line?.batchAllocations || []).forEach((row) => nos.push(row?.batchNo))
  return [...new Set(nos.flatMap((no) => splitBatchNos(no)))]
}

function inboundOrdersOfBatch(batchNo) {
  return (inboundOrderState.orders || []).filter((order) =>
    (order.lineItems || []).some((line) => {
      if (text(line.barcodeBatchNo) === batchNo) return true
      return (line.batchNos || []).some((no) => text(no) === batchNo)
    }),
  )
}

function inboundLineOfBatch(batchNo) {
  for (const order of inboundOrdersOfBatch(batchNo)) {
    const line = (order.lineItems || []).find((row) => {
      if (text(row.barcodeBatchNo) === batchNo) return true
      return (row.batchNos || []).some((no) => text(no) === batchNo)
    })
    if (line) return { order, line }
  }
  return null
}

function stockBatchOf(batchNo) {
  return listBatches().find((row) => text(row.batchNo) === batchNo) || null
}

function taskTime(task) {
  return text(task?.inspectedAt) || text(task?.updatedAt) || text(task?.createdAt)
}

function taskLinksBatch(task, batchNo, ctx) {
  if (!task || text(task.qcStatus) === CANCELLED) return false
  if (ctx.qcNos.has(text(task.qcNo))) return true
  if (text(task.outputBatchNo) === batchNo) return true
  // 过程检单头常挂批次指令号，只认明细上的物料批次号
  if (text(task.bizScope) !== '生产过程检' && text(task.batchNo) === batchNo) return true
  if ((task.lineItems || []).some((line) => lineBatchNos(line).includes(batchNo))) return true
  const inboundNos = splitBatchNos(task.inboundOrderNo)
  if (inboundNos.some((no) => ctx.inboundDocNos.has(no))) return true
  const inboundIds = [task.inboundOrderId, ...(task.inboundOrderIds || [])]
    .map(text)
    .filter(Boolean)
  return inboundIds.some((id) => ctx.inboundIds.has(id))
}

function listLinkedTasks(batchNo) {
  const processBatch = getMaterialBatchByNo(batchNo)
  const stockBatch = stockBatchOf(batchNo)
  const inboundHit = inboundLineOfBatch(batchNo)
  const inboundOrders = inboundOrdersOfBatch(batchNo)
  const ctx = {
    qcNos: new Set(
      [processBatch?.qcNo, stockBatch?.qcNo, stockBatch?.attrs?.qcNo, inboundHit?.order?.qcNo]
        .map(text)
        .filter(Boolean),
    ),
    inboundDocNos: new Set(inboundOrders.map((order) => text(order.docNo)).filter(Boolean)),
    inboundIds: new Set(inboundOrders.map((order) => text(order.id)).filter(Boolean)),
  }
  const tasks = [
    ...listQcTasks(),
    ...(factoryQcState.records || []).map((row) => toFactoryQcInspectTask(row)).filter(Boolean),
  ]
  return {
    tasks: tasks.filter((task) => taskLinksBatch(task, batchNo, ctx)),
    processBatch,
    stockBatch,
    inboundHit,
  }
}

function storedAssay(processBatch, stockBatch, inboundHit) {
  const content =
    processBatch?.content ??
    stockBatch?.attrs?.content ??
    stockBatch?.content ??
    inboundHit?.line?.content
  const qcAttrs =
    (Array.isArray(processBatch?.qcAttrs) && processBatch.qcAttrs.length && processBatch.qcAttrs) ||
    (Array.isArray(stockBatch?.qcAttrs) && stockBatch.qcAttrs.length && stockBatch.qcAttrs) ||
    (Array.isArray(stockBatch?.attrs?.qcAttrs) &&
      stockBatch.attrs.qcAttrs.length &&
      stockBatch.attrs.qcAttrs) ||
    (Array.isArray(inboundHit?.line?.qcAttrs) &&
      inboundHit.line.qcAttrs.length &&
      inboundHit.line.qcAttrs) ||
    []
  return {
    contentText: formatContentPctText(content) === '—' ? '' : formatContentPctText(content),
    qcAttrText: formatBatchQcAttrs({ qcAttrs }) || '',
  }
}

function assayFromTask(task) {
  const parsed = parseQcTaskBatchWriteback(task)
  const contentText =
    parsed.contentFraction == null ? '' : formatContentPctText(parsed.contentFraction)
  return {
    contentText: contentText === '—' ? '' : contentText,
    qcAttrText: formatBatchQcAttrs({ qcAttrs: parsed.attrs }) || '',
  }
}

function assayMeta(task) {
  return {
    qcNo: text(task?.qcNo),
    qcTaskId: text(task?.id),
    bizScope: text(task?.bizScope),
    inspector: text(task?.inspector),
    inspectedAt: text(task?.inspectedAt) || text(task?.updatedAt),
  }
}

/**
 * @returns {{ contentText: string, qcAttrText: string, qcNo: string, qcTaskId: string, bizScope: string, inspector: string, inspectedAt: string, linked: boolean, completed: boolean }}
 */
export function resolveBatchAssayDisplay(batchNo) {
  const no = text(batchNo)
  const empty = {
    contentText: '',
    qcAttrText: '',
    qcNo: '',
    qcTaskId: '',
    bizScope: '',
    inspector: '',
    inspectedAt: '',
    linked: false,
    completed: false,
  }
  if (!no) return empty
  const { tasks, processBatch, stockBatch, inboundHit } = listLinkedTasks(no)
  if (!tasks.length) return empty
  const completed = tasks
    .filter((task) => text(task.qcStatus) === COMPLETED)
    .sort((a, b) => taskTime(b).localeCompare(taskTime(a)))
  if (!completed.length) {
    const pending = [...tasks].sort((a, b) => taskTime(b).localeCompare(taskTime(a)))[0]
    return { ...empty, ...assayMeta(pending), inspector: '', inspectedAt: '', linked: true }
  }
  const latestTask = completed[0]
  const meta = assayMeta(latestTask)
  const latest = assayFromTask(latestTask)
  if (latest.contentText || latest.qcAttrText) {
    return { ...latest, ...meta, linked: true, completed: true }
  }
  const stored = storedAssay(processBatch, stockBatch, inboundHit)
  return { ...stored, ...meta, linked: true, completed: true }
}

export function batchAssayLabelText(batchNo) {
  const assay = resolveBatchAssayDisplay(batchNo)
  return {
    contentText: assay.contentText || '—',
    qcAttrText: assay.qcAttrText || '—',
  }
}
