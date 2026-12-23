import { message } from 'ant-design-vue'
import { resolveQcTask } from '@/store/qcTaskStore'
import { factoryQcState, getFactoryQcById } from '@/store/factoryQcStore'
import { getQcTaskRouteBundle } from '@/utils/qcTaskRoutes'

const FACTORY_SCOPE = '出厂质检'

function text(value) {
  const raw = String(value || '').trim()
  return !raw || raw === '—' ? '' : raw
}

export function splitQcDocNos(value) {
  return text(value)
    .split(/[、,，;；\s]+/)
    .map((part) => part.trim())
    .filter((part) => part && part !== '—')
}

function findFactoryQc(taskId, qcNo) {
  const byId = getFactoryQcById(text(taskId))
  if (byId) return byId
  const no = text(qcNo)
  if (!no) return null
  return (factoryQcState.records || []).find((row) => text(row.qcNo) === no) || null
}

/** 按任务 id 或单号解析化验/质检单，含出厂质检 */
export function resolveQcDoc(taskId, qcNo) {
  const qc = resolveQcTask(text(taskId), text(qcNo))
  if (qc?.id) return qc
  const factory = findFactoryQc(taskId, qcNo)
  if (!factory?.id) return null
  return { ...factory, bizScope: factory.bizScope || FACTORY_SCOPE }
}

/**
 * 在新标签页打开化验/质检单详情。
 * @returns {boolean}
 */
export function openQcDocDetail(target = {}, { router, openTab } = {}) {
  if (!router || !openTab) return false
  const qcNo = text(target.qcNo)
  const task = resolveQcDoc(target.taskId || target.id || target.qcTaskId, qcNo)
  if (!task?.id) {
    message.info(qcNo ? `未找到质检单「${qcNo}」` : '未找到质检单')
    return false
  }
  const bundle = getQcTaskRouteBundle(task.bizScope || target.bizScope)
  const path = `${bundle.listPath}/${task.id}`
  openTab(path, task.qcNo || qcNo || bundle.detailTitle)
  router.push({ name: bundle.detailName, params: { id: task.id } }).catch(() => {
    router.push(path)
  })
  return true
}
