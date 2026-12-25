const STORAGE_KEY = 'i_doms_spare_alert_purchase_draft'

/** 备件预警带入采购申请 / 采购订单的明细草稿，只在当前浏览器会话有效。 */
export function saveSpareAlertPurchaseDraft(lines) {
  const key = `sa-${Date.now()}`
  const payload = {
    key,
    lines: (lines || [])
      .map((line) => ({
        code: String(line.code || '').trim(),
        qty: Number(line.qty) > 0 ? Number(line.qty) : 1,
        warehouse: String(line.warehouse || '').trim(),
      }))
      .filter((line) => line.code),
  }
  sessionStorage.setItem(STORAGE_KEY, JSON.stringify(payload))
  return key
}

export function loadSpareAlertPurchaseDraft(key) {
  const id = String(key || '').trim()
  if (!id) return null
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY)
    const parsed = raw ? JSON.parse(raw) : null
    if (!parsed || parsed.key !== id || !Array.isArray(parsed.lines) || !parsed.lines.length) {
      return null
    }
    return parsed
  } catch {
    return null
  }
}
