import { reactive, watch } from 'vue'
import dayjs from 'dayjs'
import { persistJson } from '@/utils/safeStorage'
import { MOCK_POSITIONS } from '@/mock/processConfigSeed'

const STORAGE_KEY = 'i_doms_positions_v1'

export const POSITION_STATUS = {
  ENABLED: '启用',
  DISABLED: '停用',
}

const SEED_REMARKS = {
  配料岗: '投料、配料确认',
  反应岗: '反应、调 pH、保温',
  分离岗: '压滤、洗涤、分离',
  灌装岗: '灌装、包装',
  储运岗: '领料、转运、入库交接',
  质检岗: '过程检、放行取样',
}

function nowDate() {
  return dayjs().format('YYYY-MM-DD')
}

function seedRows() {
  const now = nowDate()
  const names = [...new Set([...(MOCK_POSITIONS || []), '班组长'].filter(Boolean))]
  return names.map((name, index) => ({
    id: `pos-${index + 1}`,
    code: `POS${String(index + 1).padStart(3, '0')}`,
    name,
    status: POSITION_STATUS.ENABLED,
    remark: SEED_REMARKS[name] || '',
    sort: (index + 1) * 10,
    createdAt: now,
    updatedAt: now,
  }))
}

function load() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return seedRows()
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed) || !parsed.length) return seedRows()
    return parsed
  } catch {
    return seedRows()
  }
}

export const positionState = reactive({
  positions: load(),
})

watch(
  () => positionState.positions,
  () => persistJson(STORAGE_KEY, positionState.positions),
  { deep: true },
)

export function listPositions() {
  return [...positionState.positions].sort(
    (a, b) => (a.sort || 0) - (b.sort || 0) || String(a.code).localeCompare(String(b.code)),
  )
}

export function getPositionById(id) {
  return positionState.positions.find((row) => row.id === id) || null
}

export function getPositionByName(name) {
  const key = String(name || '').trim()
  if (!key) return null
  return positionState.positions.find((row) => row.name === key) || null
}

/** 启用中的岗位名称；选择器、下拉用这个 */
export function listEnabledPositionNames() {
  return listPositions()
    .filter((row) => row.status === POSITION_STATUS.ENABLED)
    .map((row) => row.name)
}

/** 主数据里全部岗位名称（含停用），保存校验用 */
export function listAllPositionNames() {
  return listPositions().map((row) => row.name)
}

export function listEnabledPositionOptions(extraNames = []) {
  const names = [...listEnabledPositionNames()]
  ;(extraNames || []).forEach((name) => {
    const text = String(name || '').trim()
    if (text && !names.includes(text)) names.push(text)
  })
  return names.map((name) => ({ label: name, value: name }))
}

function nextCode() {
  const nums = positionState.positions.map((row) => {
    const matched = String(row.code || '').match(/(\d+)$/)
    return matched ? Number(matched[1]) : 0
  })
  const next = Math.max(0, ...nums) + 1
  return `POS${String(next).padStart(3, '0')}`
}

function peerStores() {
  // 运行时再取，避免与工序 / 产线 / 班组 store 循环依赖
  // eslint-disable-next-line global-require
  const processConfig = require('@/store/processConfigStore')
  // eslint-disable-next-line global-require
  const productionLine = require('@/store/productionLineStore')
  // eslint-disable-next-line global-require
  const employeeGroup = require('@/store/employeeGroupStore')
  return { processConfig, productionLine, employeeGroup }
}

export function listPositionUsages(name) {
  const key = String(name || '').trim()
  if (!key) return []
  const hits = []
  try {
    const { processConfig, productionLine, employeeGroup } = peerStores()
    ;(processConfig.processConfigState?.processes || []).forEach((proc) => {
      const names = [...(proc.defaultExecutors || []), proc.position, proc.responsibleName]
        .map((item) => String(item || '').trim())
        .filter(Boolean)
      if (names.includes(key)) hits.push(`工序「${proc.name || proc.code}」`)
    })
    ;(productionLine.productionLineState?.lines || []).forEach((line) => {
      ;(line.stations || []).forEach((station) => {
        if ((station.positionNames || []).includes(key)) {
          hits.push(`产线「${line.name || line.code}」工段「${station.name}」`)
        }
      })
    })
    ;(employeeGroup.employeeGroupState?.groups || []).forEach((group) => {
      if (String(group.position || '').trim() === key) hits.push(`员工组别「${group.name}」`)
      ;(group.workers || []).forEach((worker) => {
        if (String(worker.position || '').trim() === key) {
          hits.push(`员工组别「${group.name}」成员「${worker.name}」`)
        }
      })
    })
  } catch {
    /* 启动阶段其它 store 尚未就绪时跳过引用扫描 */
  }
  return [...new Set(hits)]
}

function renamePositionUsages(fromName, toName) {
  const from = String(fromName || '').trim()
  const to = String(toName || '').trim()
  if (!from || !to || from === to) return
  try {
    const { processConfig, productionLine, employeeGroup } = peerStores()
    ;(processConfig.processConfigState?.processes || []).forEach((proc) => {
      if (Array.isArray(proc.defaultExecutors)) {
        proc.defaultExecutors = proc.defaultExecutors.map((name) => (name === from ? to : name))
      }
      if (proc.position === from) proc.position = to
      if (proc.responsibleName === from) proc.responsibleName = to
    })
    ;(productionLine.productionLineState?.lines || []).forEach((line) => {
      ;(line.stations || []).forEach((station) => {
        if (!Array.isArray(station.positionNames)) return
        station.positionNames = station.positionNames.map((name) => (name === from ? to : name))
      })
    })
    ;(employeeGroup.employeeGroupState?.groups || []).forEach((group) => {
      if (group.position === from) group.position = to
      ;(group.workers || []).forEach((worker) => {
        if (worker.position === from) worker.position = to
      })
    })
  } catch {
    /* ignore */
  }
}

export function savePosition(payload, id) {
  const name = String(payload.name || '').trim()
  const remark = String(payload.remark || '').trim()
  const status =
    payload.status === POSITION_STATUS.DISABLED ? POSITION_STATUS.DISABLED : POSITION_STATUS.ENABLED
  if (!name) return { ok: false, message: '请填写岗位名称' }
  const duplicated = positionState.positions.find((row) => row.id !== id && row.name === name)
  if (duplicated) return { ok: false, message: `岗位「${name}」已存在` }

  const now = nowDate()
  if (!id) {
    const code = String(payload.code || '').trim() || nextCode()
    if (positionState.positions.some((row) => row.code === code)) {
      return { ok: false, message: `编码「${code}」已存在` }
    }
    const row = {
      id: `pos-${Date.now()}`,
      code,
      name,
      status,
      remark,
      sort: (positionState.positions.length + 1) * 10,
      createdAt: now,
      updatedAt: now,
    }
    positionState.positions.push(row)
    return { ok: true, row }
  }

  const current = getPositionById(id)
  if (!current) return { ok: false, message: '岗位不存在' }
  const code = String(payload.code || '').trim() || current.code
  if (positionState.positions.some((row) => row.id !== id && row.code === code)) {
    return { ok: false, message: `编码「${code}」已存在` }
  }
  const oldName = current.name
  current.code = code
  current.name = name
  current.status = status
  current.remark = remark
  current.updatedAt = now
  if (oldName !== name) renamePositionUsages(oldName, name)
  return { ok: true, row: current }
}

export function setPositionStatus(id, status) {
  const current = getPositionById(id)
  if (!current) return { ok: false, message: '岗位不存在' }
  current.status =
    status === POSITION_STATUS.DISABLED ? POSITION_STATUS.DISABLED : POSITION_STATUS.ENABLED
  current.updatedAt = nowDate()
  return { ok: true }
}

export function deletePosition(id) {
  const index = positionState.positions.findIndex((row) => row.id === id)
  if (index < 0) return { ok: false, message: '岗位不存在' }
  const current = positionState.positions[index]
  const usages = listPositionUsages(current.name)
  if (usages.length) {
    return { ok: false, message: `「${current.name}」已被引用，不能删除：${usages[0]}` }
  }
  positionState.positions.splice(index, 1)
  return { ok: true }
}
