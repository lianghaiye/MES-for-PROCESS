import { reactive, watch } from 'vue'
import { persistJson } from '@/utils/safeStorage'
import { getFormula } from '@/store/processFormulaStore'
import { currentOperator, nowText } from '@/utils/operationLog'

const STORAGE_KEY = 'i_doms_production_routes_v1'

function link(fromStageId, toStageId, itemId, drive = true) {
  return { id: `${fromStageId}->${toStageId}`, fromStageId, toStageId, itemId, drive }
}

function stage(id, formulaId) {
  return { id, formulaId }
}

const SEEDS = [
  {
    id: 'pr-acid-leach',
    code: 'SCLX-AL',
    name: '酸浸到精卤水',
    status: 'active',
    flow: '浆化 → 一次酸浸 → 二次酸浸 → 一次洗涤 → 二次洗涤；粗卤水分到中和 → 黄渣洗涤',
    remark:
      '按酸浸作业指导书。滤液去中和，滤渣去二次酸浸再洗涤后入库。二次酸浸滤液进高酸储槽，跨槽回用，不进本路线。中和滤液进精卤水槽，和沉锂之间靠罐存衔接。',
    creator: '系统管理员',
    createdAt: '2026-12-11 09:30',
    updater: '系统管理员',
    updatedAt: '2026-12-11 09:30',
    operationLogs: [
      {
        id: 'prlog-al-create',
        operatedAt: '2026-12-11 09:30',
        action: '创建',
        operator: '系统管理员',
        remark: '初始化演示路线',
      },
    ],
    stages: [
      stage('al-slurry', 'formula-al-slurry'),
      stage('al-leach1', 'formula-al-leach1'),
      stage('al-leach2', 'formula-al-leach2'),
      stage('al-wash1', 'formula-al-wash1'),
      stage('al-wash2', 'formula-al-wash2'),
      stage('al-neut', 'formula-al-neut'),
      stage('al-yellow', 'formula-al-yellow'),
    ],
    links: [
      link('al-slurry', 'al-leach1', 'pi-al-slurry'),
      link('al-leach1', 'al-leach2', 'pi-al-leach1-slag'),
      link('al-leach2', 'al-wash1', 'pi-al-leach2-slag'),
      link('al-wash1', 'al-wash2', 'pi-al-wash1-slag'),
      link('al-leach1', 'al-neut', 'pi-al-crude-brine'),
      link('al-neut', 'al-yellow', 'pi-al-yellow-slag'),
    ],
  },
  {
    id: 'pr-lithium-precip',
    code: 'SCLX-LP',
    name: '沉锂到母液',
    status: 'active',
    flow: '一次净化 → 二次净化 → 沉锂 → 脱碳 → 除磷 → MVR；氟渣、钙镁渣洗涤的洗液汇入脱碳罐',
    remark:
      '按沉锂作业指导书。一次净化滤液进二次净化，渣去氟渣洗涤；二次净化滤液进沉锂，渣去钙镁渣洗涤。两路洗液和沉锂尾水都进脱碳罐，脱碳开槽只按尾水一槽定。浆洗、离心、包装在沉锂配方里。母液跨槽回一次净化，不在本路线里绕回去。',
    receiveTankId: 'eq-handoff-refined',
    creator: '系统管理员',
    createdAt: '2026-12-11 11:00',
    updater: '系统管理员',
    updatedAt: '2026-12-11 11:00',
    operationLogs: [
      {
        id: 'prlog-lp-create',
        operatedAt: '2026-12-11 11:00',
        action: '创建',
        operator: '系统管理员',
        remark: '初始化演示路线',
      },
    ],
    stages: [
      stage('lp-pur1', 'formula-lp-pur1'),
      stage('lp-fwash', 'formula-lp-fwash'),
      stage('lp-pur2', 'formula-lp-pur2'),
      stage('lp-camg', 'formula-lp-camg'),
      stage('lp-precip', 'formula-lp-precip'),
      stage('lp-decarb', 'formula-lp-decarb'),
      stage('lp-dephos', 'formula-lp-dephos'),
      stage('lp-mvr', 'formula-lp-mvr'),
    ],
    links: [
      link('lp-pur1', 'lp-pur2', 'pi-lp-pur1'),
      link('lp-pur1', 'lp-fwash', 'pi-lp-f-slag'),
      link('lp-pur2', 'lp-precip', 'pi-lp-pur2'),
      link('lp-pur2', 'lp-camg', 'pi-lp-camg-slag'),
      link('lp-precip', 'lp-decarb', 'pi-lp-tail'),
      link('lp-fwash', 'lp-decarb', 'pi-wash-water', false),
      link('lp-camg', 'lp-decarb', 'pi-wash-water', false),
      link('lp-decarb', 'lp-dephos', 'pi-lp-decarb'),
      link('lp-dephos', 'lp-mvr', 'pi-lp-dephos'),
    ],
  },
  {
    id: 'pr-lithium-phosphate',
    code: 'SCLX-LP-FG',
    name: '净化到磷酸锂',
    status: 'active',
    flow: '一次净化 → 二次净化 → 沉锂（末段磷酸锂成品）',
    remark:
      '销售需求池「多配方合并排产」演示路线：末段主产品为磷酸锂（FG-LP-LI3PO4），可按产出反推。侧线洗涤不纳入本路线，与完整「沉锂到母液」区分。',
    creator: '系统管理员',
    createdAt: '2026-12-15 10:00',
    updater: '系统管理员',
    updatedAt: '2026-12-15 10:00',
    operationLogs: [
      {
        id: 'prlog-lpf-create',
        operatedAt: '2026-12-15 10:00',
        action: '创建',
        operator: '系统管理员',
        remark: '销售多配方排产演示路线',
      },
    ],
    stages: [
      stage('lpf-pur1', 'formula-lp-pur1'),
      stage('lpf-pur2', 'formula-lp-pur2'),
      stage('lpf-precip', 'formula-lp-precip'),
    ],
    links: [
      link('lpf-pur1', 'lpf-pur2', 'pi-lp-pur1'),
      link('lpf-pur2', 'lpf-precip', 'pi-lp-pur2'),
    ],
  },
]

function appendRouteLog(row, action, remark = '') {
  if (!Array.isArray(row.operationLogs)) row.operationLogs = []
  const who = currentOperator()
  const at = nowText()
  row.operationLogs.unshift({
    id: `prlog-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    operatedAt: at,
    action: String(action || '').trim() || '操作',
    operator: who,
    remark: String(remark || '').trim(),
  })
  row.updater = who
  row.updatedAt = at
  return row
}

function hydrate(row) {
  return {
    ...row,
    creator: row.creator || '',
    createdAt: row.createdAt || '',
    updater: row.updater || '',
    updatedAt: row.updatedAt || '',
    stages: (row.stages || []).map((item) => ({ ...item })),
    links: (row.links || []).map((item) => ({ ...item })),
    operationLogs: (row.operationLogs || []).map((item) => ({ ...item })),
  }
}

const productionRouteState = reactive({
  routes: [],
})

function load() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    const parsed = raw ? JSON.parse(raw) : []
    productionRouteState.routes = Array.isArray(parsed) ? parsed.map(hydrate) : []
  } catch {
    productionRouteState.routes = []
  }
  SEEDS.forEach((seed) => {
    if (!seed.stages.every((item) => getFormula(item.formulaId))) return
    const next = hydrate(seed)
    const index = productionRouteState.routes.findIndex((row) => row.id === seed.id)
    if (index >= 0) {
      const prev = productionRouteState.routes[index]
      const keptStatus = ['active', 'inactive', 'archived'].includes(prev.status)
        ? prev.status
        : next.status
      productionRouteState.routes.splice(index, 1, {
        ...next,
        status: keptStatus,
        statusBeforeArchive: prev.statusBeforeArchive || '',
        creator: prev.creator || next.creator,
        createdAt: prev.createdAt || next.createdAt,
        updater: prev.updater || next.updater,
        updatedAt: prev.updatedAt || next.updatedAt,
        receiveTankId: String(prev.receiveTankId || '').trim() || next.receiveTankId || '',
        deliverTankId: prev.deliverTankId ?? next.deliverTankId,
        operationLogs: prev.operationLogs?.length ? prev.operationLogs : next.operationLogs,
      })
    } else productionRouteState.routes.push(next)
  })
}

load()

watch(productionRouteState, () => persistJson(STORAGE_KEY, productionRouteState.routes), {
  deep: true,
})

export function listProductionRoutes() {
  return productionRouteState.routes
}

export function getProductionRoute(id) {
  return productionRouteState.routes.find((row) => row.id === id) || null
}

export function productionRouteStatusLabel(status) {
  if (status === 'inactive') return '停用'
  if (status === 'archived') return '已归档'
  return '生效'
}

export function productionRouteStatusColor(status) {
  if (status === 'active') return 'success'
  if (status === 'archived') return 'warning'
  return 'default'
}

export function archiveProductionRoute(id) {
  const row = getProductionRoute(id)
  if (!row) throw new Error('路线不存在')
  if (row.status === 'archived') throw new Error('该路线已归档')
  row.statusBeforeArchive = row.status === 'inactive' ? 'inactive' : 'active'
  row.status = 'archived'
  appendRouteLog(row, '归档', '归档后不能用于新的生产计划和批次指令')
  return row
}

export function unarchiveProductionRoute(id) {
  const row = getProductionRoute(id)
  if (!row) throw new Error('路线不存在')
  if (row.status !== 'archived') throw new Error('仅已归档的路线可取消归档')
  const next = row.statusBeforeArchive === 'inactive' ? 'inactive' : 'active'
  row.status = next
  row.statusBeforeArchive = ''
  appendRouteLog(row, '取消归档', `恢复为${productionRouteStatusLabel(next)}`)
  return row
}

export function saveProductionRoute(payload, id) {
  const name = String(payload.name || '').trim()
  const code = String(payload.code || '').trim()
  if (!name) throw new Error('请填写路线名称')
  if (!code) throw new Error('请填写路线编码')
  const stages = (payload.stages || []).filter((row) => row.formulaId)
  if (stages.length < 2) throw new Error('至少两段配方')
  const stageIds = new Set(stages.map((row) => row.id))
  const links = (payload.links || []).filter(
    (row) => stageIds.has(row.fromStageId) && stageIds.has(row.toStageId) && row.itemId,
  )
  if (!links.length) throw new Error('请至少加一条交接')
  const clash = productionRouteState.routes.find((row) => row.id !== id && row.code === code)
  if (clash) throw new Error('路线编码已存在')
  const draft = {
    code,
    name,
    status: payload.status === 'inactive' ? 'inactive' : 'active',
    remark: String(payload.remark || '').trim(),
    receiveTankId: String(payload.receiveTankId || '').trim(),
    deliverTankId: String(payload.deliverTankId || '').trim(),
    stages: stages.map((row) => ({ id: row.id, formulaId: row.formulaId })),
    links: links.map((row) => ({
      id: row.id || `${row.fromStageId}->${row.toStageId}`,
      fromStageId: row.fromStageId,
      toStageId: row.toStageId,
      itemId: row.itemId,
      drive: row.drive !== false,
    })),
  }
  if (id) {
    const row = getProductionRoute(id)
    if (!row) throw new Error('路线不存在')
    if (row.status === 'archived') throw new Error('已归档的生产路线不可编辑，请先取消归档')
    const logs = Array.isArray(row.operationLogs)
      ? row.operationLogs.map((item) => ({ ...item }))
      : []
    Object.assign(row, draft, {
      creator: row.creator || '',
      createdAt: row.createdAt || '',
      operationLogs: logs,
    })
    appendRouteLog(row, '保存', '编辑生产路线')
    return row
  }
  const at = nowText()
  const who = currentOperator()
  const row = {
    id: `pr-${Date.now()}`,
    ...draft,
    creator: who,
    createdAt: at,
    updater: who,
    updatedAt: at,
    operationLogs: [],
  }
  appendRouteLog(row, '创建', '新增生产路线')
  productionRouteState.routes.unshift(row)
  return row
}

export { productionRouteState }
