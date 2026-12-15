/** 采购申请单头：采购类型、紧急度（仅本单据，不跟全系统紧急度字典） */

export const PURCHASE_REQ_TYPES = ['生产采购', '日常采购', '备件采购']

export const PURCHASE_REQ_TYPE_OPTIONS = PURCHASE_REQ_TYPES.map((value) => ({
  label: value,
  value,
}))

export const PURCHASE_REQ_URGENCIES = ['特急', '紧急', '正常']

export const PURCHASE_REQ_URGENCY_OPTIONS = PURCHASE_REQ_URGENCIES.map((value) => ({
  label: value,
  value,
}))

/** 申请单紧急度：特急 / 紧急 / 正常；旧值加急归入特急 */
export function normalizePurchaseReqUrgency(value) {
  const text = String(value || '').trim()
  if (text === '特急' || text === '加急') return '特急'
  if (text === '紧急') return '紧急'
  return '正常'
}

export function purchaseReqUrgencyColor(value) {
  const text = normalizePurchaseReqUrgency(value)
  if (text === '特急') return 'error'
  if (text === '紧急') return 'warning'
  return 'default'
}

export function normalizePurchaseReqType(value, source) {
  const text = String(value || '').trim()
  if (PURCHASE_REQ_TYPES.includes(text)) return text
  if (source === '生产计划' || source === '销售订单') return '生产采购'
  return ''
}

/** 只有手工新增要审核。补货、销售订单及其它来源保存后即可处理。 */
export function purchaseReqNeedsApproval(record) {
  const source = String(record?.source || '').trim()
  return !source || source === '新增'
}

export function canApprovePurchaseRequisition(record) {
  return Boolean(
    record &&
    !record.isGeneratePoDraft &&
    purchaseReqNeedsApproval(record) &&
    record.docStatus === '待审核',
  )
}
