/**
 * 设备维保配置（方案 / 指标 / 巡检路线）操作日志
 */
import dayjs from 'dayjs'

function nowText() {
  return dayjs().format('YYYY-MM-DD HH:mm:ss')
}

export function createEquipmentTemplateOperationLog({ operatedAt, operator, action, remark } = {}) {
  return {
    id: `eq-tpl-log-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    operatedAt: operatedAt || nowText(),
    operator: operator || '—',
    action: action || '—',
    remark: remark || '',
  }
}

export function appendEquipmentTemplateOperationLog(record, payload = {}) {
  if (!record) return null
  if (!Array.isArray(record.operationLogs)) record.operationLogs = []
  const row = createEquipmentTemplateOperationLog(payload)
  record.operationLogs.unshift(row)
  return row
}

function auditOperator(record) {
  return record?.creator || record?.applicant || record?.reporter || record?.updater || '—'
}

/** 尚无日志时只补一条「创建」，避免和随后的真实操作叠成两条「更新」 */
export function seedEquipmentCreateLog(record) {
  if (!record) return
  if (Array.isArray(record.operationLogs) && record.operationLogs.length) return
  if (!(record.createdAt || record.creator || record.applicant || record.reporter)) return
  record.operationLogs = [
    createEquipmentTemplateOperationLog({
      operatedAt: record.createdAt,
      operator: auditOperator(record),
      action: '创建',
      remark: '新建',
    }),
  ]
}

/** 无日志时按创建/更新审计字段回填（兼容旧种子） */
export function ensureEquipmentTemplateOperationLogs(record) {
  if (!record) return []
  if (Array.isArray(record.operationLogs) && record.operationLogs.length) {
    return record.operationLogs
  }
  const logs = []
  if (record.createdAt || record.creator) {
    logs.push(
      createEquipmentTemplateOperationLog({
        operatedAt: record.createdAt || record.updatedAt,
        operator: auditOperator(record),
        action: '创建',
        remark: '新建',
      }),
    )
  }
  if (
    record.updatedAt &&
    record.updatedAt !== record.createdAt &&
    (record.updater || record.creator)
  ) {
    logs.push(
      createEquipmentTemplateOperationLog({
        operatedAt: record.updatedAt,
        operator: record.updater || auditOperator(record),
        action: '更新',
        remark: '保存修改',
      }),
    )
  }
  record.operationLogs = logs.slice().reverse()
  return record.operationLogs
}

export const EQUIPMENT_TEMPLATE_LOG_COLUMNS = [
  { title: '操作时间', dataIndex: 'operatedAt', width: 180 },
  { title: '操作人', dataIndex: 'operator', width: 120 },
  { title: '操作', dataIndex: 'action', width: 120 },
  { title: '说明', dataIndex: 'remark', ellipsis: true },
]
