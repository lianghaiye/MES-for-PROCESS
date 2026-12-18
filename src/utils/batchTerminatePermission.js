import { getUser } from '@/utils/auth'

/** 批次指令「终止」：仅全权限 / 管理员（Web 演示账号） */
export function canTerminateBatchOrders(user = getUser()) {
  if (!user) return false
  if (user.seeAll || user.fullAccess) return true
  const name = String(user.username || user.displayName || '').toLowerCase()
  return name.includes('admin') || name.includes('管理员')
}
