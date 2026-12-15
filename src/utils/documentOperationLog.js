import dayjs from 'dayjs'

function formatTime(value) {
  if (!value) return dayjs().format('YYYY-MM-DD HH:mm:ss')
  const d = dayjs(value)
  if (!d.isValid()) return String(value)
  return String(value).length <= 10 ? `${value} 00:00:00` : d.format('YYYY-MM-DD HH:mm:ss')
}

function resolveDocNo(record = {}) {
  return (
    record.orderNo ||
    record.docNo ||
    record.reqNo ||
    record.taskNo ||
    record.settleNo ||
    record.changeNo ||
    record.ecnNo ||
    record.code ||
    ''
  )
}

/**
 * @param {{ action?: string, remark?: string, operator?: string, operatedAt?: string }} payload
 */
export function createDocumentOperationLog(payload = {}) {
  return {
    id: `doc-log-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    operatedAt: formatTime(payload.operatedAt),
    operator: payload.operator || '系统',
    action: payload.action || '操作',
    remark: payload.remark || '',
  }
}

export function appendDocumentOperationLog(record, payload = {}) {
  if (!record) return null
  if (!Array.isArray(record.operationLogs)) record.operationLogs = []
  const row = createDocumentOperationLog(payload)
  record.operationLogs.unshift(row)
  return row
}

/**
 * 读取操作日志；若为空则按创建/更新字段回填演示日志（写回 record.operationLogs）
 * @param {object|null} record
 * @param {{ docLabel?: string }} [opts]
 */
export function ensureDocumentOperationLogs(record, opts = {}) {
  if (!record) return []
  if (Array.isArray(record.operationLogs) && record.operationLogs.length) {
    return record.operationLogs
  }

  const docLabel = opts.docLabel || '单据'
  const docNo = resolveDocNo(record)
  const logs = []

  const creator =
    record.creator ||
    record.reporter ||
    record.applicant ||
    record.handler ||
    record.executor ||
    '系统'
  const createdAt = record.createdAt || record.reportedAt || record.appliedAt || record.planDate
  if (createdAt || creator) {
    logs.push(
      createDocumentOperationLog({
        action: '创建',
        operator: creator,
        operatedAt: createdAt,
        remark: `创建${docLabel}${docNo ? ` ${docNo}` : ''}`,
      }),
    )
  }

  const updater = record.updater || record.auditor || record.confirmer || ''
  const updatedAt = record.updatedAt || record.auditDate || record.confirmedAt || record.finishedAt
  if (updater && updatedAt && String(updatedAt) !== String(createdAt || '')) {
    logs.push(
      createDocumentOperationLog({
        action: '更新',
        operator: updater,
        operatedAt: updatedAt,
        remark: record.status ? `状态：${record.status}` : '更新单据',
      }),
    )
  }

  record.operationLogs = logs
  return record.operationLogs
}

export const DOCUMENT_OPERATION_LOG_COLUMNS = [
  { title: '操作时间', dataIndex: 'operatedAt', width: 170 },
  { title: '操作', dataIndex: 'action', width: 140 },
  { title: '操作人', dataIndex: 'operator', width: 100 },
  { title: '备注', dataIndex: 'remark', ellipsis: true },
]

/** 列表/查询页无单一单据时，用页级记录承载操作日志（进程内缓存） */
const pageLogRecords = new Map()

/**
 * @param {string} pageKey
 * @param {{ docLabel?: string, creator?: string }} [opts]
 */
export function getPageOperationLogRecord(pageKey, opts = {}) {
  const key = String(pageKey || 'page')
  let record = pageLogRecords.get(key)
  if (!record) {
    record = {
      code: key,
      creator: opts.creator || '系统',
      createdAt: dayjs().format('YYYY-MM-DD HH:mm:ss'),
      operationLogs: [],
    }
    pageLogRecords.set(key, record)
  }
  ensureDocumentOperationLogs(record, { docLabel: opts.docLabel || '页面' })
  return record
}
