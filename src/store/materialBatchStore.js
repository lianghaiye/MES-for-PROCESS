import { reactive, watch } from 'vue'
import dayjs from 'dayjs'
import { compareExpiry, isIssueAllowedBatch, round3 } from '@/utils/processBatchMath'
import { buildProcessInventoryLots, PROCESS_TANKS } from '@/mock/processInventorySeed'
import { qtyToCapacityMeasure } from '@/utils/tankCapacity'
import { findMasterItemByCode } from '@/utils/stockAlertDisplay'

const STORAGE_KEY = 'i-doms-material-batch-v1'
const SEED_VERSION_KEY = 'i-doms-material-batch-seed-v'
/** v4：演示批带检验结论，便于投料展示 */
/** v7：流程物料补 allowRecycle；批次状态含待合并入库（已去掉 allowWorkshopStaging） */
/** v9：树脂液/回收稀料多含量批次，配合按含量计价演示 */
/** v11：酸浸/沉锂投料物料补齐可扣库存（吨制） */
const CURRENT_SEED_VERSION = '11'

export const PROCESS_ITEMS = [
  {
    id: 'pi-resin',
    code: 'RM-RESIN',
    name: '醇酸树脂',
    unit: 'kg',
    content: 1,
    kind: 'raw',
    isKeyMaterial: true,
    isAuxiliary: false,
    allowRecycle: false,
  },
  {
    id: 'pi-solvent',
    code: 'RM-SOLVENT',
    name: '溶剂',
    unit: 'kg',
    content: 0.8,
    kind: 'raw',
    isKeyMaterial: false,
    isAuxiliary: false,
    allowRecycle: false,
  },
  {
    id: 'pi-alkyd-base',
    code: 'SF-ALKYD',
    name: '醇酸树脂液',
    unit: 'kg',
    content: 0.5,
    kind: 'fg',
    isKeyMaterial: true,
    isAuxiliary: false,
    allowRecycle: false,
  },
  {
    id: 'pi-pigment',
    code: 'RM-TIO2',
    name: '钛白粉',
    unit: 'kg',
    content: 1,
    kind: 'raw',
    isKeyMaterial: true,
    isAuxiliary: false,
    allowRecycle: false,
  },
  {
    id: 'pi-drier',
    code: 'RM-DRIER',
    name: '催干剂',
    unit: 'g',
    content: 0.06,
    kind: 'raw',
    isKeyMaterial: false,
    isAuxiliary: true,
    allowRecycle: false,
  },
  {
    id: 'pi-paint',
    code: 'FG-PAINT',
    name: '醇酸面漆',
    unit: 'kg',
    content: 0.55,
    kind: 'fg',
    allowRecycle: false,
  },
  {
    id: 'pi-custom-paint',
    code: 'FG-PAINT-CUS',
    name: '客户指定色漆',
    unit: 'kg',
    content: 0.5,
    kind: 'fg',
    allowRecycle: false,
  },
  {
    id: 'pi-residue',
    code: 'WS-RESIDUE',
    name: '蒸馏残渣',
    unit: 'kg',
    content: 1,
    kind: 'by',
    allowRecycle: false,
  },
  {
    id: 'pi-thinner',
    code: 'BP-THINNER',
    name: '回收稀料',
    unit: 'kg',
    content: 0.7,
    kind: 'by',
    allowRecycle: true,
  },
  {
    id: 'pi-black-powder',
    code: 'RM-LI-BLACK',
    name: '含锂黑粉',
    unit: 't',
    content: 0.015,
    kind: 'raw',
    isKeyMaterial: true,
    isAuxiliary: false,
  },
  {
    id: 'pi-sulfuric',
    code: 'RM-H2SO4',
    name: '硫酸',
    unit: 't',
    content: 0.98,
    kind: 'raw',
    isKeyMaterial: false,
    isAuxiliary: true,
  },
  {
    id: 'pi-defluor',
    code: 'RM-DEFLUOR',
    name: '除氟剂',
    unit: 't',
    content: 1,
    kind: 'raw',
    isKeyMaterial: false,
    isAuxiliary: true,
  },
  {
    id: 'pi-soda',
    code: 'RM-SODA',
    name: '纯碱',
    unit: 't',
    content: 0.99,
    kind: 'raw',
    isKeyMaterial: true,
    isAuxiliary: false,
  },
  {
    id: 'pi-caustic',
    code: 'RM-NAOH',
    name: '片碱',
    unit: 't',
    content: 0.99,
    kind: 'raw',
    isKeyMaterial: false,
    isAuxiliary: true,
  },
  {
    id: 'pi-pfs',
    code: 'RM-PFS',
    name: '聚合硫酸铁',
    unit: 't',
    content: 1,
    kind: 'raw',
    isKeyMaterial: false,
    isAuxiliary: true,
  },
  {
    id: 'pi-licarbon',
    code: 'FG-LIC-IND',
    name: '工业级碳酸锂',
    unit: 't',
    content: 0.985,
    kind: 'fg',
  },
  {
    id: 'pi-acid-brine',
    code: 'IM-BRINE-ACID',
    name: '酸浸卤水',
    unit: 't',
    content: 0.02,
    kind: 'by',
  },
  {
    id: 'pi-acid-slag',
    code: 'BP-ACID-SLAG',
    name: '酸浸渣',
    unit: 't',
    content: 0.003,
    kind: 'by',
  },
  {
    id: 'pi-f-slag',
    code: 'WS-F-SLAG',
    name: '氟钙镁渣',
    unit: 't',
    content: 0.005,
    kind: 'by',
  },
  {
    id: 'pi-wash-water',
    code: 'RC-WASH-WATER',
    name: '洗渣水',
    unit: 't',
    content: 0.004,
    kind: 'by',
  },
  {
    id: 'pi-mother-liquor',
    code: 'RC-MOTHER-LIQ',
    name: '沉锂母液',
    unit: 't',
    content: 0.01,
    kind: 'by',
  },
]

/**
 * 物料批次库存状态（内部）。
 * 产出追溯界面主展示改为「处理状态 / 检单状态」；released 表示仓管已确认入库后的可用库存，不再叫「成品放行」。
 */
export const BATCH_STATUS_LABEL = {
  pending: '待检',
  await_inbound: '待入库',
  await_decide: '留位待判',
  await_staging: '待合并入库',
  await_hold_feed: '下游待投',
  await_reuse: '待回用',
  await_reextract: '待再提',
  released: '已入库',
  rejected: '已废弃',
  expired: '过期',
}

/** 流程物料默认：回收稀料类默认可回流；待合并入库不再依赖物料开关 */
function defaultItemFlags(item) {
  const seededRecycle = item?.allowRecycle
  return {
    allowRecycle: typeof seededRecycle === 'boolean' ? seededRecycle : false,
  }
}

export function getMaterialBatchByNo(batchNo) {
  const no = String(batchNo || '').trim()
  if (!no) return null
  return materialBatchState.batches.find((row) => row.batchNo === no) || null
}

function today() {
  return dayjs().format('YYYY-MM-DD')
}

/** 库存位置（储罐 / 料仓）。储罐可挂接设备台账。 */
export function normalizeStockLocation(row = {}) {
  const kind = row.kind === 'tank' ? 'tank' : 'silo'
  return {
    id: String(row.id || '').trim(),
    name: String(row.name || '').trim(),
    kind,
    capacity: Number(row.capacity) > 0 ? Number(row.capacity) : 0,
    /** 罐容单位：L / m³ / kg；与设备公称容积单位同步 */
    capacityUnit: String(row.capacityUnit || (kind === 'tank' ? 'L' : '')).trim(),
    equipmentId: String(row.equipmentId || '').trim(),
    code: String(row.code || '').trim(),
    /** 仓管员/管理员，与仓库 managerName 同语义；入库单取仓管员时会读这里 */
    managerName: String(row.managerName || '').trim(),
    /** mixed=混罐看液位；batch=保住批次身份 */
    stockMode:
      row.stockMode === 'mixed' || row.stockMode === 'batch'
        ? row.stockMode
        : kind === 'tank'
          ? 'batch'
          : 'mixed',
  }
}

/** 按名称或编码找库存位置（入库选储罐时 warehouse 字段存的是位置名）。 */
export function findStockLocationByNameOrCode(nameOrCode) {
  const key = String(nameOrCode || '').trim()
  if (!key) return null
  const upper = key.toUpperCase()
  return (
    materialBatchState.tanks.find((row) => String(row.name || '').trim() === key) ||
    materialBatchState.tanks.find(
      (row) =>
        String(row.code || '')
          .trim()
          .toUpperCase() === upper,
    ) ||
    null
  )
}

function seed() {
  return {
    tanks: PROCESS_TANKS.map((tank) => normalizeStockLocation(tank)),
    batches: buildProcessInventoryLots().map((lot) =>
      batchRow({
        id: lot.id,
        batchNo: lot.batchNo,
        itemId: lot.itemId,
        status: lot.status,
        qty: lot.qty,
        unit: lot.unit,
        supplierBatchNo: lot.supplierBatchNo,
        productionDate: lot.productionDate,
        expiryDate: lot.expiryDate,
        content: lot.content,
        locationId: lot.locationId,
        sourceType: lot.sourceType,
        qcNo: lot.qcNo,
        qcResult: lot.qcResult || '',
        receivedAt: lot.receivedAt,
      }),
    ),
    movements: [],
    /** 流程物料开关覆盖：{ [itemId]: { allowRecycle } } */
    itemFlags: {},
  }
}

function batchRow(partial) {
  const item = PROCESS_ITEMS.find((i) => i.id === partial.itemId)
  return {
    unit: item?.unit || 'kg',
    content: null,
    supplierBatchNo: '',
    productionDate: '',
    expiryDate: '',
    sourceType: 'purchase',
    sourceId: '',
    previousBatchId: '',
    qcNo: '',
    qcResult: '',
    receivedAt: '',
    ...partial,
    negativeBalance: Boolean(partial.negativeBalance),
  }
}

/** 库存位置关联的仓库主数据（与投料选位弹窗同一套匹配规则）。 */
export function resolveWarehouseForStockLocation(locationId) {
  const tank = materialBatchState.tanks.find((row) => row.id === locationId) || null
  if (!tank) return null
  try {
    const { warehouseState } = require('@/store/warehouseStore')
    const warehouses = warehouseState.warehouses || []
    return (
      warehouses.find((w) => w.id === locationId) ||
      warehouses.find((w) => w.name === tank.name) ||
      warehouses.find((w) => tank.code && w.code === tank.code) ||
      null
    )
  } catch {
    return null
  }
}

export function isNegativeInventoryAllowed(locationId) {
  const wh = resolveWarehouseForStockLocation(locationId)
  return Boolean(wh?.allowNegativeInventory)
}

/** 某物料在库位上的结存（含负数批次）。 */
export function netQtyAtLocation(itemId, locationId) {
  const loc = String(locationId || '').trim()
  if (!loc) return 0
  return round3(
    listMaterialBatches()
      .filter((batch) => {
        if (itemId && batch.itemId !== itemId) return false
        if (String(batch.locationId || '').trim() !== loc) return false
        if (batch.status === 'await_inbound') return false
        return true
      })
      .reduce((sum, batch) => sum + Number(batch.qty || 0), 0),
  )
}

function findNegativeBalanceBatch(itemId, locationId) {
  const loc = String(locationId || '').trim()
  if (!itemId || !loc) return null
  return (
    listMaterialBatches().find(
      (batch) =>
        batch.itemId === itemId &&
        String(batch.locationId || '').trim() === loc &&
        batch.negativeBalance &&
        batch.status === 'released',
    ) || null
  )
}

function getOrCreateNegativeBalanceBatch(itemId, locationId) {
  const existing = findNegativeBalanceBatch(itemId, locationId)
  if (existing) return existing
  const item = findProcessItem(itemId)
  const day = dayjs()
  const row = batchRow({
    id: `mb-neg-${locationId}-${itemId}`,
    batchNo: `B-NEG-${day.format('YYMMDD')}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`,
    itemId,
    locationId,
    status: 'released',
    qty: 0,
    unit: item?.unit || 'kg',
    negativeBalance: true,
    sourceType: 'negative_adjust',
    supplierBatchNo: '负库存',
    productionDate: day.format('YYYY-MM-DD'),
    expiryDate: '',
    receivedAt: day.format('YYYY-MM-DD HH:mm'),
    qcResult: '—',
  })
  materialBatchState.batches.unshift(row)
  return row
}

/**
 * 入库/放行前先冲抵同库位负数批次；返回冲抵后仍应记入新批的数量。
 */
export function offsetNegativeBalanceBeforeInbound(itemId, locationId, qtyIn) {
  let left = round3(qtyIn)
  if (!(left > 0) || !itemId || !locationId) return left
  const negatives = listMaterialBatches()
    .filter(
      (batch) =>
        batch.itemId === itemId &&
        String(batch.locationId || '').trim() === String(locationId).trim() &&
        batch.negativeBalance &&
        Number(batch.qty) < -1e-9,
    )
    .sort((a, b) => String(a.receivedAt || '').localeCompare(String(b.receivedAt || '')))
  negatives.forEach((batch) => {
    if (left <= 1e-9) return
    const owe = round3(-Number(batch.qty))
    const cover = round3(Math.min(owe, left))
    batch.qty = round3(Number(batch.qty) + cover)
    left = round3(left - cover)
    pushMovement({
      type: '负库存冲抵',
      batchId: batch.id,
      batchNo: batch.batchNo,
      qty: cover,
      itemId,
      locationId,
    })
    if (!(Number(batch.qty) < -1e-9)) {
      const idx = materialBatchState.batches.findIndex((row) => row.id === batch.id)
      if (idx >= 0) materialBatchState.batches.splice(idx, 1)
    }
  })
  return left
}

function load() {
  try {
    if (localStorage.getItem(SEED_VERSION_KEY) !== CURRENT_SEED_VERSION) return null
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed.batches) || !Array.isArray(parsed.tanks)) return null
    return parsed
  } catch {
    return null
  }
}

const loaded = load()
export const materialBatchState = reactive(
  loaded
    ? {
        ...loaded,
        tanks: (loaded.tanks || []).map(normalizeStockLocation),
        itemFlags: loaded.itemFlags && typeof loaded.itemFlags === 'object' ? loaded.itemFlags : {},
      }
    : seed(),
)

watch(
  materialBatchState,
  () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(materialBatchState))
    localStorage.setItem(SEED_VERSION_KEY, CURRENT_SEED_VERSION)
  },
  { deep: true },
)

/**
 * 精卤水没有可扣批次时，投料库位下拉是空的。交接罐补一只库存位置；
 * 库里完全没有这种料时，放一批已放行的演示库存，才能选到库位。
 * 已有数量（含待入库）则不另造。
 */
function ensureRefinedBrineFeedStock() {
  const locId = 'loc-eq-handoff-refined'
  if (
    !materialBatchState.tanks.some(
      (row) => row.id === locId || row.equipmentId === 'eq-handoff-refined',
    )
  ) {
    materialBatchState.tanks.push(
      normalizeStockLocation({
        id: locId,
        name: '精卤水槽',
        kind: 'tank',
        capacity: 2000000,
        equipmentId: 'eq-handoff-refined',
        code: 'TK-AL-REFINED',
        managerName: '酸浸班长',
      }),
    )
  }
  const itemId = 'pi-al-refined-brine'
  const hasQty = materialBatchState.batches.some(
    (row) => row.itemId === itemId && Number(row.qty) > 0,
  )
  if (hasQty || materialBatchState.batches.some((row) => row.id === 'mb-demo-refined-brine')) return
  const tank =
    materialBatchState.tanks.find((row) => row.id === locId) ||
    materialBatchState.tanks.find((row) => row.equipmentId === 'eq-handoff-refined')
  const day = dayjs()
  materialBatchState.batches.unshift(
    batchRow({
      id: 'mb-demo-refined-brine',
      batchNo: 'B-REFINED-DEMO-001',
      itemId,
      status: 'released',
      qty: 250,
      unit: 't',
      content: 0.02,
      locationId: tank?.id || locId,
      sourceType: 'output',
      qcResult: '合格',
      productionDate: day.format('YYYY-MM-DD'),
      expiryDate: day.add(365, 'day').format('YYYY-MM-DD'),
      receivedAt: day.format('YYYY-MM-DD HH:mm'),
      supplierBatchNo: '精卤水槽演示库存',
    }),
  )
}

ensureRefinedBrineFeedStock()

/**
 * 低酸水没有可扣批次时，浆化投料选不到库位。
 * 脱硫 6# 储液罐补一只库存位置；库里完全没有这种料时，放一批已放行的演示库存。
 * 已有数量则不另造。
 */
function ensureLowAcidFeedStock() {
  const locId = 'loc-desulfur-6'
  if (!materialBatchState.tanks.some((row) => row.id === locId)) {
    materialBatchState.tanks.push(
      normalizeStockLocation({
        id: locId,
        name: '脱硫6#储液罐',
        kind: 'tank',
        capacity: 2000000,
        code: 'TK-DESULFUR-6',
        managerName: '酸浸班长',
      }),
    )
  }
  const itemId = 'pi-al-low-acid'
  const hasQty = materialBatchState.batches.some(
    (row) => row.itemId === itemId && Number(row.qty) > 0,
  )
  if (hasQty || materialBatchState.batches.some((row) => row.id === 'mb-demo-low-acid')) return
  const day = dayjs()
  materialBatchState.batches.unshift(
    batchRow({
      id: 'mb-demo-low-acid',
      batchNo: 'B-LOW-ACID-DEMO-001',
      itemId,
      status: 'released',
      qty: 400,
      unit: 't',
      content: 0.02,
      locationId: locId,
      sourceType: 'output',
      qcResult: '合格',
      productionDate: day.format('YYYY-MM-DD'),
      expiryDate: day.add(365, 'day').format('YYYY-MM-DD'),
      receivedAt: day.format('YYYY-MM-DD HH:mm'),
      supplierBatchNo: '脱硫6#储液罐演示库存',
    }),
  )
}

ensureLowAcidFeedStock()

function refreshExpiry() {
  const day = today()
  materialBatchState.batches.forEach((b) => {
    if (b.status === 'released' && b.expiryDate && b.expiryDate < day) b.status = 'expired'
  })
}

/** 合并种子与本地覆盖后的流程物料开关 */
export function getProcessItemFlags(itemId) {
  const item = PROCESS_ITEMS.find((i) => i.id === itemId)
  const base = defaultItemFlags(item || {})
  const override = materialBatchState.itemFlags?.[itemId] || {}
  return {
    allowRecycle:
      typeof override.allowRecycle === 'boolean' ? override.allowRecycle : base.allowRecycle,
  }
}

/** 优先读产品/物料主数据同编码字段，没有再回落流程物料开关 */
function resolveMasterProcessFlags(itemId) {
  const item = PROCESS_ITEMS.find((i) => i.id === itemId)
  const code = String(item?.code || '').trim()
  if (code) {
    try {
      const hit = findMasterItemByCode(code)?.item
      if (hit && typeof hit.allowRecycle === 'boolean') {
        return { allowRecycle: hit.allowRecycle }
      }
    } catch {
      /* ignore */
    }
  }
  return getProcessItemFlags(itemId)
}

export function isProcessItemAllowRecycle(itemId) {
  return resolveMasterProcessFlags(itemId).allowRecycle
}

/** 更新流程物料「允许回流」 */
export function setProcessItemFlags(itemId, patch = {}) {
  if (!itemId || !PROCESS_ITEMS.some((i) => i.id === itemId)) {
    return { ok: false, message: '物料不存在' }
  }
  const prev = getProcessItemFlags(itemId)
  materialBatchState.itemFlags[itemId] = {
    allowRecycle: typeof patch.allowRecycle === 'boolean' ? patch.allowRecycle : prev.allowRecycle,
  }
  return { ok: true }
}

export function listProcessItems() {
  return PROCESS_ITEMS.map((item) => ({ ...item, ...getProcessItemFlags(item.id) }))
}

export function findProcessItem(id) {
  const item = PROCESS_ITEMS.find((i) => i.id === id)
  if (!item) return null
  return { ...item, ...getProcessItemFlags(item.id) }
}

export function listTanks() {
  return materialBatchState.tanks
}

export function getStockLocation(id) {
  if (!id) return null
  const tank = materialBatchState.tanks.find((row) => row.id === id)
  if (tank) return tank
  try {
    const { warehouseState } = require('@/store/warehouseStore')
    const warehouse = (warehouseState.warehouses || []).find(
      (row) => row.id === id || row.name === id,
    )
    if (!warehouse) return null
    return {
      id: warehouse.id,
      name: warehouse.name,
      code: warehouse.code || '',
      kind: 'silo',
      managerName: warehouse.managerName || '',
    }
  } catch {
    return null
  }
}

export function getStockLocationByEquipmentId(equipmentId) {
  if (!equipmentId) return null
  return materialBatchState.tanks.find((row) => row.equipmentId === equipmentId) || null
}

/**
 * 设备台账勾选「作为库存存放点」后同步库存位置：同码/已关联则更新，否则新建。
 * 罐容取公称容积；液位仍由罐内批次汇总，本函数不改结存。
 */
export function upsertTankLocationFromEquipment(device) {
  // 与设备类型解耦：仅 asStockLocation(作为库存存放点) 为真时才同步
  if (!device || !device.asStockLocation) return null
  const deviceId = String(device.id || '').trim()
  if (!deviceId) return null
  const code = String(device.code || '').trim()
  const capacity = Number(device.nominalCapacity) > 0 ? Number(device.nominalCapacity) : 0
  const capacityUnit = String(device.capacityUnit || 'L').trim() || 'L'
  // 库存责任人优先；未填时回落设备责任人，保证入罐单也能带出仓管员
  const managerName = String(device.stockKeeperName || device.responsible || '').trim()
  let tank =
    materialBatchState.tanks.find((row) => row.equipmentId === deviceId) ||
    (device.inventoryLocationId
      ? materialBatchState.tanks.find((row) => row.id === device.inventoryLocationId)
      : null) ||
    (code
      ? materialBatchState.tanks.find(
          (row) =>
            row.kind === 'tank' && String(row.code || '').toUpperCase() === code.toUpperCase(),
        )
      : null)

  if (!tank) {
    tank = normalizeStockLocation({
      id: `loc-${deviceId}`,
      name: device.name || code || '储罐',
      kind: 'tank',
      capacity: capacity || 1,
      capacityUnit,
      equipmentId: deviceId,
      code,
      managerName,
      stockMode: 'batch',
    })
    materialBatchState.tanks.push(tank)
  } else {
    Object.assign(
      tank,
      normalizeStockLocation({
        ...tank,
        name: device.name || tank.name,
        kind: 'tank',
        capacity: capacity > 0 ? capacity : tank.capacity,
        capacityUnit: capacityUnit || tank.capacityUnit,
        equipmentId: deviceId,
        code: code || tank.code,
        managerName,
        stockMode: tank.stockMode || 'batch',
      }),
    )
  }
  return tank
}

/** 取消「作为库存存放点」时，只解除挂接，不删位置（罐内可能仍有批次）。 */
export function detachTankLocationFromEquipment(equipmentId) {
  const tank = getStockLocationByEquipmentId(equipmentId)
  if (!tank) return null
  tank.equipmentId = ''
  return tank
}

function resolveItemDensity(itemId) {
  const item = findProcessItem(itemId)
  const master = findMasterItemByCode(item?.code)?.item
  const d = Number(master?.density ?? item?.density)
  return d > 0 ? d : null
}

function resolveBatchQtyUnit(batch) {
  return batch?.unit || findProcessItem(batch?.itemId)?.unit || 'kg'
}

/** 单笔数量换到罐容量纲；失败抛业务文案 */
function measureForCapacity(tank, qty, qtyUnit, itemId) {
  const result = qtyToCapacityMeasure(
    qty,
    qtyUnit,
    tank.capacityUnit || 'L',
    resolveItemDensity(itemId),
  )
  if (!result.ok) throw new Error(result.message)
  return result.value
}

/** 当前液位（罐容单位）。缺密度的批次不计入，详见 tankLevelDetail。 */
export function tankLevel(locationId) {
  return tankLevelDetail(locationId).level
}

/** 液位详情：数值 + 是否缺密度未计入 */
export function tankLevelDetail(locationId) {
  refreshExpiry()
  const tank = materialBatchState.tanks.find((t) => t.id === locationId)
  const capUnit = tank?.capacityUnit || 'L'
  let sum = 0
  let missingDensity = false
  materialBatchState.batches
    .filter((b) => b.locationId === locationId && Number(b.qty) > 0)
    .forEach((b) => {
      const result = qtyToCapacityMeasure(
        Number(b.qty),
        resolveBatchQtyUnit(b),
        capUnit,
        resolveItemDensity(b.itemId),
      )
      if (!result.ok) {
        if (result.code === 'NEED_DENSITY') missingDensity = true
        return
      }
      sum += result.value
    })
  return {
    level: round3(sum),
    capacity: Number(tank?.capacity) || 0,
    capacityUnit: capUnit,
    missingDensity,
  }
}

export function tankFree(locationId) {
  const tank = materialBatchState.tanks.find((t) => t.id === locationId)
  if (!tank) return 0
  return round3(Number(tank.capacity) - tankLevel(locationId))
}

function assertCapacity(locationId, addQty, meta = {}) {
  const tank = materialBatchState.tanks.find((t) => t.id === locationId)
  if (!tank) throw new Error('请选择储罐或料仓')
  const unit = meta.unit || findProcessItem(meta.itemId)?.unit || 'kg'
  const addMeasure = measureForCapacity(tank, addQty, unit, meta.itemId)
  const level = tankLevel(locationId)
  if (level + addMeasure - 1e-9 > Number(tank.capacity)) {
    const u = tank.capacityUnit || ''
    throw new Error(
      `${tank.name} 罐容 ${tank.capacity}${u}，当前液位 ${level}${u}，装不下（折合 ${round3(addMeasure)}${u}）`,
    )
  }
}

export function listMaterialBatches() {
  refreshExpiry()
  return materialBatchState.batches
}

export function getMaterialBatch(id) {
  refreshExpiry()
  return materialBatchState.batches.find((b) => b.id === id) || null
}

/**
 * 待处置产出演示批次：按固定 id 幂等写入，覆盖待判定/待合并入库/待回用/待再提。
 * @returns {Array<object>} 本次保证存在的批次行
 */
export function ensureDemoPendingDispositionBatches() {
  const day = today()
  const defs = [
    {
      id: 'mb-demo-decide-1',
      batchNo: 'BO-DISPOSE-DECIDE-1',
      itemId: 'pi-paint',
      status: 'await_decide',
      disposition: 'pending_decide',
      qty: 120,
      content: 0.55,
      locationId: 'tank-paint',
      sourceType: 'pending_decide',
    },
    {
      // 硬门禁待判定：列表上「确认去向」应禁用，直到化验合格
      id: 'mb-demo-decide-gate',
      batchNo: 'BO-DISPOSE-DECIDE-GATE',
      itemId: 'pi-alkyd-base',
      status: 'await_decide',
      disposition: 'pending_decide',
      qty: 80,
      content: 0.5,
      locationId: 'tank-alkyd',
      sourceType: 'pending_decide',
    },
    {
      id: 'mb-demo-staging-a',
      batchNo: 'BO-DISPOSE-STG-A',
      itemId: 'pi-paint',
      status: 'await_staging',
      disposition: 'staging',
      qty: 60,
      content: 0.55,
      locationId: 'tank-paint',
      sourceType: 'staging',
    },
    {
      // 同物料同含量、不同所在仓/罐 → 可与 A 勾选合并
      id: 'mb-demo-staging-b',
      batchNo: 'BO-DISPOSE-STG-B',
      itemId: 'pi-paint',
      status: 'await_staging',
      disposition: 'staging',
      qty: 40,
      content: 0.55,
      locationId: 'wh-licarbon',
      sourceType: 'staging',
    },
    {
      // 同物料不同含量 → 不能与 A/B 合并
      id: 'mb-demo-staging-c',
      batchNo: 'BO-DISPOSE-STG-C',
      itemId: 'pi-paint',
      status: 'await_staging',
      disposition: 'staging',
      qty: 30,
      content: 0.5,
      locationId: 'tank-paint',
      sourceType: 'staging',
    },
    {
      id: 'mb-demo-staging-d',
      batchNo: 'BO-DISPOSE-STG-D',
      itemId: 'pi-alkyd-base',
      status: 'await_staging',
      disposition: 'staging',
      qty: 50,
      content: 0.5,
      locationId: 'tank-alkyd',
      sourceType: 'staging',
    },
    {
      // 与 D 同物料同含量，可勾选合并
      id: 'mb-demo-staging-e',
      batchNo: 'BO-DISPOSE-STG-E',
      itemId: 'pi-alkyd-base',
      status: 'await_staging',
      disposition: 'staging',
      qty: 35,
      content: 0.5,
      locationId: 'wh-licarbon',
      sourceType: 'staging',
    },
    {
      id: 'mb-demo-staging-f',
      batchNo: 'BO-DISPOSE-STG-F',
      itemId: 'pi-custom-paint',
      status: 'await_staging',
      disposition: 'staging',
      qty: 22,
      content: 0.55,
      locationId: 'tank-paint',
      sourceType: 'staging',
    },
    {
      id: 'mb-demo-inbound-wh',
      batchNo: 'BO-DISPOSE-IN-WH',
      itemId: 'pi-paint',
      status: 'await_inbound',
      disposition: 'warehouse',
      qty: 18,
      content: 0.55,
      locationId: 'wh-licarbon',
      sourceType: 'output',
    },
    {
      id: 'mb-demo-inbound-tank',
      batchNo: 'BO-DISPOSE-IN-TANK',
      itemId: 'pi-paint',
      status: 'await_inbound',
      disposition: 'tank',
      qty: 16,
      content: 0.55,
      locationId: 'tank-paint',
      sourceType: 'output',
    },
    {
      id: 'mb-demo-reuse-1',
      batchNo: 'BO-DISPOSE-REUSE-1',
      itemId: 'pi-thinner',
      status: 'await_reuse',
      disposition: 'reuse',
      qty: 25,
      content: 0.7,
      locationId: 'tank-recycle',
      sourceType: 'reuse',
    },
    {
      id: 'mb-demo-reextract-1',
      batchNo: 'BO-DISPOSE-REX-1',
      itemId: 'pi-residue',
      status: 'await_reextract',
      disposition: 'reextract',
      qty: 15,
      content: 1,
      locationId: 'yard-waste',
      sourceType: 'reextract',
    },
  ]

  const ensured = []
  defs.forEach((def) => {
    let row = materialBatchState.batches.find((b) => b.id === def.id)
    if (!row) {
      row = batchRow({
        ...def,
        unit: findProcessItem(def.itemId)?.unit || 'kg',
        productionDate: day,
        expiryDate: dayjs().add(180, 'day').format('YYYY-MM-DD'),
        sourceId: 'bo-demo-dispose',
        supplierBatchNo: '',
        qcNo: '',
        qcResult: '',
        receivedAt: dayjs().format('YYYY-MM-DD HH:mm'),
      })
      materialBatchState.batches.unshift(row)
    } else {
      // 已存在则把演示状态/数量拉回，避免被本地操作改没后列表缺场景
      Object.assign(row, {
        status: def.status,
        disposition: def.disposition,
        qty: def.qty,
        content: def.content,
        locationId: def.locationId,
        sourceType: def.sourceType,
        sourceId: 'bo-demo-dispose',
        itemId: def.itemId,
        batchNo: def.batchNo,
      })
    }
    ensured.push(row)
  })
  return ensured
}

/**
 * 生产计划「主令+下游子令」演示：氟渣产出批，挂碳酸锂主令，供子令预填投料。
 */
export function ensureDemoPlanBranchBatches() {
  const day = today()
  const def = {
    id: 'mb-demo-plan-fslag',
    batchNo: 'BO-PLAN-FSLAG-001',
    itemId: 'pi-f-slag',
    status: 'await_hold_feed',
    disposition: 'hold_feed',
    qty: 2.8,
    content: 1,
    locationId: 'wh-licarbon',
    sourceType: 'output',
    sourceId: 'bo-demo-plan-lic',
  }
  let row = materialBatchState.batches.find((b) => b.id === def.id)
  if (!row) {
    row = batchRow({
      ...def,
      unit: findProcessItem(def.itemId)?.unit || 'kg',
      productionDate: day,
      expiryDate: dayjs().add(180, 'day').format('YYYY-MM-DD'),
      supplierBatchNo: '',
      qcNo: '',
      qcResult: '',
      receivedAt: dayjs().format('YYYY-MM-DD HH:mm'),
    })
    materialBatchState.batches.unshift(row)
  } else {
    Object.assign(row, {
      status: def.status,
      disposition: def.disposition,
      qty: def.qty,
      content: def.content,
      locationId: def.locationId,
      sourceType: def.sourceType,
      sourceId: def.sourceId,
      itemId: def.itemId,
      batchNo: def.batchNo,
    })
  }
  return [row]
}

export function listIssueableBatches(itemId) {
  const day = today()
  return listMaterialBatches()
    .filter(
      (b) => (!itemId || b.itemId === itemId) && Number(b.qty) > 0 && isIssueAllowedBatch(b, day),
    )
    .sort(compareExpiry)
}

/**
 * 回流料硬门禁：有产出化验要求且未完成/不合格时，不进入可选列表。
 * 无硬门禁则确认回用后即可选。
 */
function recycleBatchPassesAssayGate(batch) {
  if (!batch?.sourceId) return true
  try {
    const {
      getBatchOrder,
      assertSideOutputAssayAllowsUse,
    } = require('@/store/batchInstructionStore')
    const origin = getBatchOrder(batch.sourceId)
    const output = (origin?.outputs || []).find((row) => row.batchId === batch.id)
    if (!origin || !output) return true
    assertSideOutputAssayAllowsUse(origin, output, { action: '回流投料' })
    return true
  } catch {
    return false
  }
}

/**
 * 投料可选批次。
 * @param {string} [itemId]
 * @param {object} [order]
 * @param {{ source?: 'fresh'|'recycle'|'hold_feed' }} [options]
 *   fresh 线边新料（可用库存；多配方不含产出·下游待投）
 *   hold_feed 产出·下游待投（多配方路线或单配方产出；同物料可扣）
 *   recycle 回流料（待回用；有硬门禁则须化验通过才出现）
 *   再提指令仅允许本单对应的待再提批次
 */
export function listFeedableBatches(itemId, order, options = {}) {
  const day = today()
  const reextractId = order?.reextractOfBatchId || ''
  const source = options.source || (reextractId ? 'reextract' : 'fresh')
  const locationId = String(options.locationId || '').trim()
  return listMaterialBatches()
    .filter((b) => {
      if (itemId && b.itemId !== itemId) return false
      if (locationId && !batchMatchesFeedLocation(b, locationId)) return false
      if (!(Number(b.qty) > 0)) return false
      if (b.expiryDate && String(b.expiryDate) < day) return false
      if (reextractId) {
        return b.id === reextractId && b.status === 'await_reextract'
      }
      if (b.status === 'await_hold_feed') {
        if (source === 'recycle') return false
        let routeHold = false
        let sameOrderHold = false
        try {
          const {
            canConsumeRouteHoldBatch,
            canConsumeSingleFormulaHoldBatch,
          } = require('@/store/batchInstructionStore')
          routeHold = canConsumeRouteHoldBatch(b, order)
          sameOrderHold = canConsumeSingleFormulaHoldBatch(b, order)
        } catch {
          routeHold = false
          sameOrderHold = false
        }
        const allowed =
          (isPreferredSourceBatch(b, order) || routeHold || sameOrderHold) &&
          recycleBatchPassesAssayGate(b)
        if (source === 'hold_feed') return allowed
        if (order?.productionRouteId) return false
        return isPreferredSourceBatch(b, order) && recycleBatchPassesAssayGate(b)
      }
      if (source === 'hold_feed') return false
      if (source === 'recycle') {
        // 待回用；或「允许回流」物料的待合并入库批次（不含留位待投）
        if (b.status === 'await_reuse') return recycleBatchPassesAssayGate(b)
        if (b.status === 'await_staging' && isProcessItemAllowRecycle(b.itemId)) {
          return recycleBatchPassesAssayGate(b)
        }
        return false
      }
      if (
        b.status === 'await_reuse' ||
        b.status === 'await_reextract' ||
        b.status === 'await_decide' ||
        b.status === 'await_staging' ||
        b.status === 'await_inbound'
      ) {
        return false
      }
      if (!isIssueAllowedBatch(b, day)) return false
      if (source === 'fresh') {
        try {
          const { isFreshFeedBatchAllowed } = require('@/utils/feedDirectDeduct')
          if (!isFreshFeedBatchAllowed(b, order)) return false
        } catch {
          /* 直扣规则未就绪时不额外拦截 */
        }
      }
      return true
    })
    .sort((a, b) => {
      const ka = feedableBatchSortKey(a, order)
      const kb = feedableBatchSortKey(b, order)
      if (ka !== kb) return ka - kb
      return compareExpiry(a, b)
    })
}

function batchMatchesFeedLocation(batch, locationId) {
  const want = String(locationId || '').trim()
  if (!want) return true
  const got = String(batch?.locationId || '').trim()
  if (got === want) return true
  const wantLoc = getStockLocation(want)
  const gotLoc = getStockLocation(got)
  if (wantLoc?.name && gotLoc?.name && wantLoc.name === gotLoc.name) return true
  if (
    wantLoc?.name &&
    String(batch?.locationName || batch?.warehouse || '').trim() === wantLoc.name
  ) {
    return true
  }
  return false
}

function qtyAtFeedLocation(itemId, locationId, locationName = '') {
  const ids = new Set([String(locationId || '').trim()].filter(Boolean))
  const name = String(locationName || '').trim()
  if (name) {
    listTanks().forEach((tank) => {
      if (tank.name === name) ids.add(tank.id)
    })
  }
  return round3(
    listMaterialBatches()
      .filter((batch) => {
        if (itemId && batch.itemId !== itemId) return false
        if (batch.status === 'await_inbound') return false
        const loc = String(batch.locationId || '').trim()
        if (ids.has(loc)) return true
        if (name && String(batch.locationName || batch.warehouse || '').trim() === name) return true
        return false
      })
      .reduce((sum, batch) => sum + Number(batch.qty || 0), 0),
  )
}

/** 某物料当前可按库位 FEFO 扣减的来源库位（仓/罐），带可扣量。 */
export function listFeedSourceLocations(itemId, order, options = {}) {
  const source = options.source || 'fresh'
  const item = findProcessItem(itemId)
  const unit = item?.unit || 'kg'
  const tankRows = listTanks().map((tank) => {
    const net = qtyAtFeedLocation(itemId, tank.id, tank.name)
    const kindLabel = tank.kind === 'tank' ? '储罐' : '仓库'
    const qtyLabel = net < -1e-9 ? `欠 ${round3(-net)}` : `可扣 ${net > 0 ? net : 0}`
    return {
      value: tank.id,
      name: tank.name,
      label: `${tank.name}（${kindLabel} · ${qtyLabel}${unit}）`,
      kind: tank.kind === 'tank' ? 'tank' : 'silo',
      qty: net,
      disabled: false,
    }
  })
  let extraWarehouses = []
  if (source !== 'recycle') {
    try {
      const {
        listFreshFeedWarehouses,
        isFreshFeedLocationAllowed,
      } = require('@/utils/feedDirectDeduct')
      const seenNames = new Set(tankRows.map((row) => row.name))
      const seenIds = new Set(tankRows.map((row) => row.value))
      extraWarehouses = listFreshFeedWarehouses(order)
        .filter((wh) => !seenIds.has(wh.id) && !seenNames.has(wh.name))
        .map((wh) => {
          const net = qtyAtFeedLocation(itemId, wh.id, wh.name)
          const qtyLabel = net < -1e-9 ? `欠 ${round3(-net)}` : `可扣 ${net > 0 ? net : 0}`
          return {
            value: wh.id,
            name: wh.name,
            label: `${wh.name}（仓库 · ${qtyLabel}${unit}）`,
            kind: 'silo',
            qty: net,
            disabled: false,
          }
        })
      extraWarehouses = extraWarehouses.filter((row) =>
        isFreshFeedLocationAllowed(row.value, order, row.name),
      )
    } catch {
      extraWarehouses = []
    }
  }
  const ready = [...tankRows, ...extraWarehouses].filter((row) => {
    if (source === 'recycle' || row.kind === 'tank') return true
    try {
      const { isFreshFeedLocationAllowed } = require('@/utils/feedDirectDeduct')
      return isFreshFeedLocationAllowed(row.value, order, row.name)
    } catch {
      return true
    }
  })
  const readyIds = new Set(ready.map((row) => row.value))
  const pendingQty = new Map()
  listMaterialBatches().forEach((batch) => {
    if (itemId && batch.itemId !== itemId) return
    if (batch.status !== 'await_inbound') return
    if (!(Number(batch.qty) > 0)) return
    const id = String(batch.locationId || '').trim()
    if (!id || readyIds.has(id)) return
    pendingQty.set(id, round3((pendingQty.get(id) || 0) + Number(batch.qty || 0)))
  })
  const pending = [
    ...listTanks(),
    ...extraWarehouses.map((row) => ({ id: row.value, name: row.name, kind: 'silo' })),
  ]
    .filter((tank) => pendingQty.has(tank.id))
    .map((tank) => {
      const qty = pendingQty.get(tank.id) || 0
      const kindLabel = tank.kind === 'tank' ? '储罐' : '仓库'
      return {
        value: tank.id,
        label: `${tank.name}（${kindLabel} · 待入库确认 ${qty}${unit}）`,
        kind: tank.kind === 'tank' ? 'tank' : 'silo',
        qty,
        disabled: true,
      }
    })
  return [...ready, ...pending]
}

/**
 * 按库位近效先出（FEFO）拆分投料量：候选批已按失效日期升序；过期批不参与。
 * options.locationId 有值时仅在该库位/罐内扣减。
 */
export function planFeedFifoAllocations(itemId, qty, order, options = {}) {
  const need = round3(qty)
  if (!(need > 0)) return []
  const source = options.source || 'fresh'
  const locationId = String(options.locationId || '').trim()
  if (source === 'fresh' && locationId) {
    try {
      const { isFreshFeedLocationAllowed } = require('@/utils/feedDirectDeduct')
      if (!isFreshFeedLocationAllowed(locationId, order)) {
        throw new Error('未开启仓库直扣时，线边新料只能从本工作中心绑定的线边仓或储罐扣减')
      }
    } catch (error) {
      if (error?.message?.includes('仓库直扣') || error?.message?.includes('线边新料')) throw error
    }
  }
  const batches = listFeedableBatches(itemId, order, { source, locationId })
  const item = findProcessItem(itemId)
  const name = item?.name || itemId || '物料'
  const locName = locationId ? getStockLocation(locationId)?.name || locationId : ''
  let left = need
  const rows = []
  for (const batch of batches) {
    if (left <= 1e-9) break
    const available = round3(Number(batch.qty) || 0)
    if (!(available > 0)) continue
    const take = round3(Math.min(available, left))
    rows.push({
      batchId: batch.id,
      batchNo: batch.batchNo,
      qty: take,
      content: batch.content,
      locationId: batch.locationId,
    })
    left = round3(left - take)
  }
  if (left > 1e-9) {
    if (!locationId || !isNegativeInventoryAllowed(locationId)) {
      const have = round3(need - left)
      const where = locName ? `在「${locName}」` : '线边'
      throw new Error(`${name} ${where}可扣量不足（可扣 ${have}，本次 ${need}，还差 ${left}）`)
    }
    const neg = getOrCreateNegativeBalanceBatch(itemId, locationId)
    rows.push({
      batchId: neg.id,
      batchNo: neg.batchNo,
      qty: left,
      content: null,
      locationId,
      negativeBalance: true,
    })
  }
  return rows
}

function pushMovement(row) {
  materialBatchState.movements.unshift({
    id: `mv-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    at: dayjs().format('YYYY-MM-DD HH:mm'),
    ...row,
  })
}

export function receiveMaterialBatch(payload) {
  const item = findProcessItem(payload.itemId)
  if (!item) throw new Error('请选择物料')
  const qty = round3(payload.qty)
  if (!(qty > 0)) throw new Error('收货数量必须大于 0')
  if (!payload.supplierBatchNo?.trim()) throw new Error('请填写供应商批号')
  if (!payload.productionDate) throw new Error('请填写生产日期')
  if (!payload.expiryDate) throw new Error('请填写失效日期')
  assertCapacity(payload.locationId, qty, { itemId: item.id, unit: item.unit })
  const row = batchRow({
    id: `mb-${Date.now()}`,
    batchNo: `RB${dayjs().format('YYYYMMDDHHmmss')}`,
    itemId: item.id,
    status: 'pending',
    qty,
    unit: item.unit,
    supplierBatchNo: payload.supplierBatchNo.trim(),
    productionDate: payload.productionDate,
    expiryDate: payload.expiryDate,
    content: payload.content != null && payload.content !== '' ? Number(payload.content) : null,
    locationId: payload.locationId,
    sourceType: 'purchase',
  })
  materialBatchState.batches.unshift(row)
  return row
}

export function setBatchStatus(id, status) {
  const row = getMaterialBatch(id)
  if (!row) throw new Error('批次不存在')
  if (status === 'released' && row.expiryDate && row.expiryDate < today()) {
    row.status = 'expired'
    throw new Error('该批次已过期，不能放行')
  }
  if (
    status === 'released' &&
    !row.negativeBalance &&
    Number(row.qty) > 0 &&
    row.itemId &&
    row.locationId
  ) {
    const remainder = offsetNegativeBalanceBeforeInbound(row.itemId, row.locationId, row.qty)
    row.qty = remainder
    if (!(remainder > 0)) {
      row.status = 'released'
      pushMovement({
        type: '入库冲抵负库存',
        batchId: row.id,
        batchNo: row.batchNo,
        qty: 0,
        itemId: row.itemId,
        locationId: row.locationId,
      })
      const idx = materialBatchState.batches.findIndex((b) => b.id === row.id)
      if (idx >= 0) materialBatchState.batches.splice(idx, 1)
      return row
    }
  }
  row.status = status
  return row
}

/**
 * 选批/库存列表用：来源类型稳定键（筛选用）。
 */
export function resolveBatchSourceTypeKey(batch) {
  if (!batch) return ''
  const status = String(batch.status || '').trim()
  if (status === 'released') {
    const st = String(batch.sourceType || 'output').trim() || 'output'
    return `released:${st}`
  }
  if (status) return status
  return String(batch.sourceType || batch.disposition || '').trim()
}

/**
 * 选批/库存列表用：来源类型中文（区分采购入库、生产入库、产出待投/回用等）。
 */
export function resolveBatchSourceTypeLabel(batch) {
  if (!batch) return '—'
  const status = String(batch.status || '').trim()
  if (status === 'await_hold_feed') return '产出·下游待投'
  if (status === 'await_reuse') return '产出·回用'
  if (status === 'await_reextract') return '产出·再提'
  if (status === 'await_staging') return '产出·待合并'
  if (status === 'await_decide') return '产出·留位待判'
  if (status === 'await_inbound') return '待入库确认'
  if (status === 'released') {
    const st = String(batch.sourceType || '').trim()
    if (st === 'purchase') return '采购入库'
    if (st === 'output' || !st) return '生产入库'
    if (st === 'scrap') return '废弃'
    return st
  }
  const st = String(batch.sourceType || batch.disposition || '').trim()
  if (st === 'purchase') return '采购入库'
  if (st === 'output') return '生产入库'
  if (st === 'hold_feed') return '产出·下游待投'
  if (st === 'reuse') return '产出·回用'
  if (st === 'reextract') return '产出·再提'
  if (st === 'staging') return '产出·待合并'
  if (st === 'hold_decide' || st === 'pending_decide') return '产出·留位待判'
  return BATCH_STATUS_LABEL[status] || st || '—'
}

/**
 * 批次入账时间：采购/入库用 receivedAt；产出过账等用 movement 或生产日期回落。
 * 列表展示统一称「入账时间」（库存账上该批次的形成时刻）。
 */
export function resolveBatchLedgerAt(batch) {
  if (!batch) return ''
  const received = String(batch.receivedAt || '').trim()
  if (received) return received
  const mov = (materialBatchState.movements || []).find((row) => row.batchId === batch.id)
  if (mov?.at) return String(mov.at).trim()
  const prod = String(batch.productionDate || '').trim()
  if (!prod) return ''
  return prod.length <= 10 ? `${prod} 00:00` : prod
}

function feedableBatchSortKey(batch, order) {
  let key = 0
  if (isPreferredSourceBatch(batch, order)) key -= 1000
  if (batch.status === 'await_hold_feed' && order?.feedPlanId) {
    try {
      const { getBatchOrder } = require('@/store/batchInstructionStore')
      const source = getBatchOrder(batch.sourceId)
      if (source?.feedPlanId === order.feedPlanId) key -= 100
    } catch {
      /* ignore */
    }
  }
  return key
}

/** 是否下游指令预填的源批（留位待投只允许被这类订单扣） */
function isPreferredSourceBatch(batch, order) {
  if (!batch?.id || !order) return false
  if ((order.branchSourceBatchIds || []).includes(batch.id)) return true
  return (order.theoreticalFeeds || []).some((line) => {
    if (line.preferredBatchId === batch.id) return true
    return (line.preferredBatches || []).some((row) => row.batchId === batch.id)
  })
}

export function canConsumeBatchForFeed(batch, order, source) {
  if (!batch) return false
  if (batch.negativeBalance) return batch.status === 'released'
  const day = today()
  if (batch.expiryDate && String(batch.expiryDate) < day) return false
  if (!(Number(batch.qty) > 0)) return false
  if (
    order?.reextractOfBatchId &&
    batch.id === order.reextractOfBatchId &&
    batch.status === 'await_reextract'
  ) {
    return true
  }
  if (batch.status === 'await_hold_feed') {
    let routeHold = false
    let sameOrderHold = false
    try {
      const {
        canConsumeRouteHoldBatch,
        canConsumeSingleFormulaHoldBatch,
      } = require('@/store/batchInstructionStore')
      routeHold = canConsumeRouteHoldBatch(batch, order)
      sameOrderHold = canConsumeSingleFormulaHoldBatch(batch, order)
    } catch {
      routeHold = false
      sameOrderHold = false
    }
    const allowed =
      (isPreferredSourceBatch(batch, order) || routeHold || sameOrderHold) &&
      recycleBatchPassesAssayGate(batch)
    if (source === 'hold_feed') return allowed
    if (order?.productionRouteId) return false
    return isPreferredSourceBatch(batch, order) && recycleBatchPassesAssayGate(batch)
  }
  const mode = source || (batch.status === 'await_reuse' ? 'recycle' : 'fresh')
  if (mode === 'hold_feed') return false
  if (mode === 'recycle') {
    return batch.status === 'await_reuse' && recycleBatchPassesAssayGate(batch)
  }
  if (
    batch.status === 'await_reuse' ||
    batch.status === 'await_reextract' ||
    batch.status === 'await_decide' ||
    batch.status === 'await_inbound'
  ) {
    return false
  }
  if (!isIssueAllowedBatch(batch, day)) return false
  if (mode === 'fresh') {
    try {
      const { isFreshFeedBatchAllowed } = require('@/utils/feedDirectDeduct')
      if (!isFreshFeedBatchAllowed(batch, order)) return false
    } catch {
      /* 直扣规则未就绪时不额外拦截 */
    }
  }
  // 流程产出：入库确认后还须过硬门禁检单（如有）
  if (batch.sourceType && batch.sourceType !== 'purchase') {
    try {
      const { isProcessOutputBatchUsable } = require('@/store/batchInstructionStore')
      return isProcessOutputBatchUsable(batch)
    } catch {
      return true
    }
  }
  return true
}

export function consumeBatchQty(id, qty, movement, order, source) {
  const row = getMaterialBatch(id)
  const take = round3(qty)
  if (!row) throw new Error('批次不存在')
  if (!canConsumeBatchForFeed(row, order, source)) {
    throw new Error(
      '线边新料须可用；回流料须已确认回用且通过化验硬门禁（如有）；上游产出请选投料来源「上游产出」并指定批次；再提只可用本单待再提批次',
    )
  }
  if (row.negativeBalance) {
    row.qty = round3(Number(row.qty) - take)
    pushMovement({
      type: '负库存扣减',
      batchId: row.id,
      batchNo: row.batchNo,
      qty: take,
      ...movement,
    })
    return row
  }
  if (take > Number(row.qty) + 1e-9) {
    const loc = String(row.locationId || '').trim()
    if (loc && isNegativeInventoryAllowed(loc)) {
      const fromPositive = round3(Math.max(0, Number(row.qty)))
      if (fromPositive > 0) {
        row.qty = 0
        pushMovement({
          type: '投料消耗',
          batchId: row.id,
          batchNo: row.batchNo,
          qty: fromPositive,
          ...movement,
        })
      }
      const extra = round3(take - fromPositive)
      const neg = getOrCreateNegativeBalanceBatch(row.itemId, loc)
      neg.qty = round3(Number(neg.qty) - extra)
      pushMovement({
        type: '负库存扣减',
        batchId: neg.id,
        batchNo: neg.batchNo,
        qty: extra,
        ...movement,
      })
      return row
    }
    throw new Error(`批次 ${row.batchNo} 剩余 ${row.qty}，不够扣 ${take}`)
  }
  row.qty = round3(Number(row.qty) - take)
  pushMovement({ type: '投料消耗', batchId: row.id, batchNo: row.batchNo, qty: take, ...movement })
  return row
}

/** 撤销投料时把数量回补到原料批次（不做罐容校验，允许回到扣减前液位）。 */
export function restoreBatchQty(id, qty, movement = {}) {
  const row = getMaterialBatch(id)
  const add = round3(qty)
  if (!row) throw new Error('批次不存在')
  if (!(add > 0)) throw new Error('回补数量须大于 0')
  row.qty = round3(Number(row.qty) + add)
  pushMovement({
    type: movement.type || '投料撤销回补',
    batchId: row.id,
    batchNo: row.batchNo,
    qty: add,
    ...movement,
  })
  return row
}

/**
 * 作废产出批次：仅当剩余量仍等于登记量（未被下游/投料消耗）时可删。
 * 将数量清零并从列表移除，避免脏批继续被选中。
 */
export function voidOutputBatch(id, expectedQty) {
  const row = getMaterialBatch(id)
  if (!row) return null
  const expect = round3(expectedQty)
  const remain = round3(Number(row.qty) || 0)
  if (expect > 0 && remain + 1e-9 < expect) {
    throw new Error(`产出批次 ${row.batchNo} 已有消耗（剩余 ${remain}），不能删除登记`)
  }
  pushMovement({
    type: '产出登记撤销',
    batchId: row.id,
    batchNo: row.batchNo,
    qty: remain,
    locationId: row.locationId,
    orderId: row.sourceId,
  })
  const idx = materialBatchState.batches.findIndex((b) => b.id === id)
  if (idx >= 0) materialBatchState.batches.splice(idx, 1)
  return row
}

export function addOutputBatch(payload) {
  const qty = round3(payload.qty)
  if (!(qty > 0)) throw new Error('产出数量必须大于 0')
  const locationId = String(payload.locationId || '').trim()
  const tank = locationId ? materialBatchState.tanks.find((row) => row.id === locationId) : null
  if (locationId && !tank) throw new Error('请选择储罐或料仓')
  const item = findProcessItem(payload.itemId)
  let remainder = qty
  if (locationId) {
    remainder = offsetNegativeBalanceBeforeInbound(payload.itemId, locationId, qty)
    if (!(remainder > 0)) {
      return findNegativeBalanceBatch(payload.itemId, locationId)
    }
  }
  const status = payload.status || 'pending'
  const row = batchRow({
    id: `mb-out-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    batchNo: payload.batchNo,
    itemId: payload.itemId,
    status,
    qty: remainder,
    unit: item?.unit || 'kg',
    content: payload.content != null && payload.content !== '' ? Number(payload.content) : null,
    productionDate: today(),
    expiryDate: payload.expiryDate || dayjs().add(180, 'day').format('YYYY-MM-DD'),
    locationId: locationId || '',
    equipmentId: String(payload.equipmentId || '').trim(),
    holdStepNo:
      payload.holdStepNo != null && payload.holdStepNo !== '' ? Number(payload.holdStepNo) : null,
    holdOrderId: String(payload.holdOrderId || '').trim(),
    sourceType: payload.sourceType || 'output',
    sourceId: payload.sourceId || '',
    previousBatchId: payload.previousBatchId || '',
    disposition: payload.disposition || '',
    supplierBatchNo: '',
    receivedAt: dayjs().format('YYYY-MM-DD HH:mm'),
  })
  materialBatchState.batches.unshift(row)
  pushMovement({
    type: payload.movementType || '产出入库',
    batchId: row.id,
    batchNo: row.batchNo,
    qty: remainder,
    locationId: locationId || '',
    orderId: payload.sourceId,
  })
  return row
}

export function transferTank({ batchId, toLocationId, qty }) {
  const src = getMaterialBatch(batchId)
  const take = round3(qty)
  if (!src) throw new Error('批次不存在')
  if (!(take > 0)) throw new Error('转移数量必须大于 0')
  if (take > Number(src.qty) + 1e-9) throw new Error('转移数量超过批次剩余重量')
  if (src.locationId === toLocationId) throw new Error('源罐和目标罐相同')
  const item = findProcessItem(src.itemId)
  assertCapacity(toLocationId, take, { itemId: src.itemId, unit: item?.unit || src.unit })
  src.qty = round3(Number(src.qty) - take)
  const row = batchRow({
    ...src,
    id: `mb-mv-${Date.now()}`,
    batchNo: `${src.batchNo}-T`,
    qty: take,
    locationId: toLocationId,
    unit: item?.unit || src.unit,
    previousBatchId: src.id,
  })
  materialBatchState.batches.unshift(row)
  pushMovement({
    type: '罐间转移',
    batchId: src.id,
    batchNo: src.batchNo,
    qty: take,
    toBatchId: row.id,
    toLocationId,
  })
  return row
}

/** 发货：只出合格且未过期，近效期先出。 */
export function shipByFefo(itemId, qty) {
  const need = round3(qty)
  if (!(need > 0)) throw new Error('发货数量必须大于 0')
  const pools = listIssueableBatches(itemId)
  const available = round3(pools.reduce((s, b) => s + Number(b.qty), 0))
  if (available + 1e-9 < need) throw new Error(`合格且未过期的可用量只有 ${available}`)
  let left = need
  const used = []
  pools.forEach((b) => {
    if (!(left > 0)) return
    const take = round3(Math.min(left, Number(b.qty)))
    b.qty = round3(Number(b.qty) - take)
    left = round3(left - take)
    used.push({ batchId: b.id, batchNo: b.batchNo, qty: take, expiryDate: b.expiryDate })
    pushMovement({ type: '发货', batchId: b.id, batchNo: b.batchNo, qty: take })
  })
  return used
}

export function listMovements() {
  return materialBatchState.movements
}
