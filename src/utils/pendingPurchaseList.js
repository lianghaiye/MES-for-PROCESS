/**
 * 待采购清单：采购申请未转完的可采明细（工作台视角）
 * 来源：离散仓库 i-doms-web origin/main
 */
import { purchaseRequisitionState } from '@/store/purchaseRequisitionStore'
import { resolvePrLineSalesOrderNo } from '@/utils/purchaseMerge'
import { normalizePurchaseReqUrgency } from '@/constants/purchaseRequisition'
import { groupLinesByMaterial } from '@/utils/pendingIoSummary'

function isLinePendingPo(line) {
  return (line?.poGenStatus || '未生成采购') !== '已生成采购'
}

function isOpenRequisition(req) {
  if (!req || req.isGeneratePoDraft) return false
  const st = req.docStatus || ''
  if (st === '已作废' || st === '处理完成') return false
  return true
}

/** 未转采购申请行扁平列表 */
export function listPendingPurchaseLines() {
  const rows = []
  ;(purchaseRequisitionState.requisitions || []).forEach((req) => {
    if (!isOpenRequisition(req)) return
    ;(req.lineItems || []).forEach((line) => {
      if (!isLinePendingPo(line)) return
      const qty = Number(line.planPurchaseQty) || 0
      if (qty <= 0) return
      const lineId = line.id || `${req.id}-${line.inventoryCode}`
      const designatedSupplier = Boolean(line.designatedSupplier)
      const supplierName = designatedSupplier ? String(line.supplierName || '').trim() : ''
      rows.push({
        id: `${req.id}::${lineId}`,
        reqId: req.id,
        reqNo: req.reqNo || '',
        lineId,
        designatedSupplier,
        supplierName,
        supplierKey: designatedSupplier ? `s:${supplierName}` : '',
        materialCode: line.inventoryCode || line.productCode || '',
        materialName: line.inventoryName || line.productName || '',
        specModel: line.specModel || '',
        purchaseType: req.purchaseType || '生产采购',
        planPurchaseQty: qty,
        unit: line.unit || line.purchaseUnit || '件',
        salesOrderNo: resolvePrLineSalesOrderNo(line, req),
        deliveryDate: line.deliveryDate || req.deliveryDate || '',
        urgency: normalizePurchaseReqUrgency(line.urgency || req.urgency),
        source: req.source || '',
        receivingWarehouse: line.receivingWarehouse || req.receivingWarehouse || '',
      })
    })
  })
  return rows.sort((a, b) => {
    const s = String(a.supplierName || '未指定').localeCompare(
      String(b.supplierName || '未指定'),
      'zh',
    )
    if (s !== 0) return s
    return String(b.reqNo || '').localeCompare(String(a.reqNo || ''))
  })
}

export function countPendingPurchaseLines() {
  return listPendingPurchaseLines().length
}

function uniqueTexts(list, key) {
  const seen = new Set()
  const out = []
  for (const row of list || []) {
    const text = String(row?.[key] ?? '').trim()
    if (!text || seen.has(text)) continue
    seen.add(text)
    out.push(text)
  }
  return out
}

function joinBrief(list) {
  if (!list.length) return ''
  if (list.length <= 2) return list.join('、')
  return `${list.slice(0, 2).join('、')} 等`
}

const URGENCY_RANK = { 正常: 1, 紧急: 2, 特急: 3 }

function highestUrgency(lines) {
  return (lines || []).reduce((best, line) => {
    const urgency = normalizePurchaseReqUrgency(line?.urgency)
    return (URGENCY_RANK[urgency] || 0) > (URGENCY_RANK[best] || 0) ? urgency : best
  }, '正常')
}

/** 勾选行是否属于同一指定供应商。未指定的可以互相合并，不能和已指定供应商的合在一起。 */
export function canMergePendingPurchaseLines(lines = []) {
  const keys = new Set(
    (lines || []).map((line) =>
      line?.designatedSupplier ? `s:${String(line.supplierName || '').trim()}` : '',
    ),
  )
  return keys.size <= 1
}

/**
 * 与待入待出「按物料」相同：同一物料编码且单位相同合成一行，数量相加。
 * 编码为空不合并；单位不同不合并。已指定供应商时再按供应商拆开。
 * @param {Array} [lines] 不传则取全部未转采购明细
 */
export function groupPendingPurchaseByMaterial(lines) {
  const source = lines || listPendingPurchaseLines()
  const mapped = source.map((line) => ({
    ...line,
    itemCode: line.materialCode,
    itemName: line.materialName,
    docNo: line.reqNo,
    qty: line.planPurchaseQty,
  }))
  return groupLinesByMaterial(mapped, 'qty', 'supplierKey').map((row) => {
    const sources = row.sources || []
    const reqIds = [...new Set(sources.map((line) => line.reqId).filter(Boolean))]
    const designatedSupplier = Boolean(sources[0]?.designatedSupplier)
    return {
      ...row,
      materialCode: row.itemCode,
      materialName: row.itemName,
      planPurchaseQty: row.qty,
      reqIds,
      reqId: reqIds.length === 1 ? reqIds[0] : '',
      reqNo: row.docNo,
      designatedSupplier,
      supplierName: designatedSupplier ? sources[0]?.supplierName || '' : '',
      urgency: highestUrgency(sources),
      salesOrderNo: joinBrief(uniqueTexts(sources, 'salesOrderNo')),
      source: joinBrief(uniqueTexts(sources, 'source')),
    }
  })
}

/** 从勾选的待采购行得到去重后的申请单 id */
export function uniqueReqIdsFromPendingLines(lines = []) {
  return [...new Set((lines || []).map((l) => l.reqId).filter(Boolean))]
}
