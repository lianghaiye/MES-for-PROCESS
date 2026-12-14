import { reactive, watch } from 'vue'
import { persistJson } from '@/utils/safeStorage'
import { getFormula } from '@/store/processFormulaStore'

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
]

function hydrate(row) {
  return {
    ...row,
    stages: (row.stages || []).map((item) => ({ ...item })),
    links: (row.links || []).map((item) => ({ ...item })),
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
    if (index >= 0) productionRouteState.routes.splice(index, 1, next)
    else productionRouteState.routes.push(next)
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
    Object.assign(row, draft)
    return row
  }
  const row = { id: `pr-${Date.now()}`, ...draft }
  productionRouteState.routes.unshift(row)
  return row
}

export { productionRouteState }
