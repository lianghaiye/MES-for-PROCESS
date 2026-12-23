/**
 * 产出入库后的批次标签：仅「入库--仓库 / 入库--储罐」可打。
 * 主令产出表会把 batchNo 改成槽次指令号，打印必须用产出批次号。
 */
import { isStockOutputDisposition } from '@/store/processFormulaStore'
import { findProcessItem } from '@/store/materialBatchStore'

export function outputLabelBatchNo(record) {
  const candidates = [record?.outputBatchNo, record?.barcodeBatchNo, record?.batchNo]
  for (const raw of candidates) {
    const no = String(raw || '').trim()
    if (no && no !== '—') return no
  }
  return ''
}

export function canPrintOutputBatchLabel(record) {
  return Boolean(outputLabelBatchNo(record)) && isStockOutputDisposition(record?.disposition)
}

export function toOutputBatchLabelItem(record) {
  const batchNo = outputLabelBatchNo(record)
  if (!batchNo) return null
  const item = record?.itemId ? findProcessItem(record.itemId) : null
  const qty = record?.qty ?? record?.remainQty
  return {
    batchNo,
    qty,
    unit: record?.unit || item?.unit || '',
    itemName: record?.itemName || item?.name || record?.itemLabel || '',
    itemCode: record?.itemCode || item?.code || '',
    statusText: record?.handleStatusLabel || record?.statusText || '待入库',
  }
}

export function collectOutputBatchLabelItems(records) {
  return (records || []).map(toOutputBatchLabelItem).filter(Boolean)
}
