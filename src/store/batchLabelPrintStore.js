/**
 * 批次标签打印状态：按批次号记录是否已打印。
 * 点「打印」或手动标记后为已打印；预览不改状态。已打印仍可再打。
 */
import { reactive, watch } from 'vue'
import dayjs from 'dayjs'
import { persistJson } from '@/utils/safeStorage'

const STORAGE_KEY = 'i_doms_batch_label_print'

function loadPrintedMap() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw)
    if (parsed && typeof parsed.printed === 'object' && parsed.printed) return parsed.printed
  } catch {
    /* ignore */
  }
  return {}
}

export const batchLabelPrintState = reactive({
  printed: loadPrintedMap(),
})

function persist() {
  persistJson(STORAGE_KEY, { printed: batchLabelPrintState.printed })
}

watch(
  () => batchLabelPrintState.printed,
  () => persist(),
  { deep: true },
)

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (event) => {
    if (event.key !== STORAGE_KEY) return
    batchLabelPrintState.printed = loadPrintedMap()
  })
}

export function isBatchLabelPrinted(batchNo) {
  const no = String(batchNo || '').trim()
  return Boolean(no && batchLabelPrintState.printed[no])
}

export function batchLabelPrintStatus(batchNo) {
  return isBatchLabelPrinted(batchNo) ? '已打印' : '未打印'
}

export function markBatchLabelsPrinted(batchNos = [], operator = 'admin1') {
  const at = dayjs().format('YYYY-MM-DD HH:mm:ss')
  let count = 0
  ;(Array.isArray(batchNos) ? batchNos : [batchNos]).forEach((batchNo) => {
    const no = String(batchNo || '').trim()
    if (!no) return
    batchLabelPrintState.printed[no] = {
      printedAt: at,
      printedBy: operator || 'admin1',
    }
    count += 1
  })
  return count
}
