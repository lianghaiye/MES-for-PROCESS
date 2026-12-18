import { listTanks } from '@/store/materialBatchStore'
import { deviceLabelById, listDevices } from '@/store/equipmentStore'
import { getProcessById } from '@/store/processConfigStore'
import {
  createsOutputBatchDisposition,
  isStockOutputDisposition,
  locationKindForDisposition,
} from '@/store/processFormulaStore'

/** 登记去向类型（界面）；持久化仍写 equipmentId / locationId / holdStepNo */
export const OUTPUT_DESTINATION_KIND = {
  STEP_WIP: 'step_wip',
  OTHER_EQUIP: 'other_equip',
  ORDER_STEP: 'order_step',
  /** @deprecated 兼容旧草稿；展示拆成仓库 / 储罐 */
  STOCK: 'stock',
  STOCK_WAREHOUSE: 'stock_warehouse',
  STOCK_TANK: 'stock_tank',
}

export const OUTPUT_DESTINATION_KIND_LABEL = {
  [OUTPUT_DESTINATION_KIND.STEP_WIP]: '本步设备在制',
  [OUTPUT_DESTINATION_KIND.OTHER_EQUIP]: '其他设备',
  /** 回用回填目标工序（按工序去重，不列阶段）；多配方可选主令内任意配方段 */
  [OUTPUT_DESTINATION_KIND.ORDER_STEP]: '回填工序',
  [OUTPUT_DESTINATION_KIND.STOCK]: '仓库/储罐',
  [OUTPUT_DESTINATION_KIND.STOCK_WAREHOUSE]: '仓库',
  [OUTPUT_DESTINATION_KIND.STOCK_TANK]: '储罐',
}

/** 是否库存类去向（仓或罐） */
export function isStockDestinationKind(kind) {
  const value = String(kind || '').trim()
  return (
    value === OUTPUT_DESTINATION_KIND.STOCK ||
    value === OUTPUT_DESTINATION_KIND.STOCK_WAREHOUSE ||
    value === OUTPUT_DESTINATION_KIND.STOCK_TANK
  )
}

function stockKindFilterFromDestinationKind(kind) {
  if (kind === OUTPUT_DESTINATION_KIND.STOCK_WAREHOUSE) return 'silo'
  if (kind === OUTPUT_DESTINATION_KIND.STOCK_TANK) return 'tank'
  return ''
}

/** 登记产出时：仅入库类必须库位 */
export function outputDestinationRequiresLocation(disposition) {
  return isStockOutputDisposition(String(disposition || '').trim())
}

/** 确认去向 / 合并入库等：目标为入库类时必须库位 */
export function outputDestinationRequiresLocationForDisposition(disposition) {
  return outputDestinationRequiresLocation(disposition)
}

export function resolveStepExecutionEquipmentId(order, stepNo) {
  const step = (order?.routeSnapshot || []).find((row) => Number(row.stepNo) === Number(stepNo))
  return String(step?.equipmentId || '').trim()
}

export function stepEquipmentOption(order, stepNo) {
  const id = resolveStepExecutionEquipmentId(order, stepNo)
  if (!id) return null
  return {
    value: id,
    label: deviceLabelById(id) || id,
  }
}

export function listOutputEquipmentOptions() {
  return listDevices().map((row) => ({
    value: row.id,
    label: row.code ? `${row.name}（${row.code}）` : row.name || row.id,
  }))
}

/**
 * @param {string} disposition
 * @param {{ destinationKind?: string }} [opts] 按去向类型再收窄仓/罐
 */
export function listOutputLocationOptions(disposition, opts = {}) {
  const byDisp = locationKindForDisposition(disposition)
  const byKind = stockKindFilterFromDestinationKind(opts.destinationKind)
  const kind = byKind || byDisp
  return listTanks()
    .filter((row) => {
      if (!kind) return true
      const rowKind = row.kind === 'tank' ? 'tank' : 'silo'
      return rowKind === kind
    })
    .map((row) => {
      const rowKind = row.kind === 'tank' ? 'tank' : 'silo'
      const prefix = rowKind === 'tank' ? '储罐' : '仓库'
      const name = row.name || row.id
      return {
        value: row.id,
        label: kind ? name : `${prefix} · ${name}`,
      }
    })
}

export function listOutputDestinationKindOptions(disposition) {
  const disp = String(disposition || '').trim()
  if (disp === 'warehouse') {
    return [
      {
        value: OUTPUT_DESTINATION_KIND.STOCK_WAREHOUSE,
        label: OUTPUT_DESTINATION_KIND_LABEL[OUTPUT_DESTINATION_KIND.STOCK_WAREHOUSE],
      },
    ]
  }
  if (disp === 'tank') {
    return [
      {
        value: OUTPUT_DESTINATION_KIND.STOCK_TANK,
        label: OUTPUT_DESTINATION_KIND_LABEL[OUTPUT_DESTINATION_KIND.STOCK_TANK],
      },
    ]
  }
  if (outputDestinationRequiresLocation(disp)) {
    // 其它强制库位的入库类：两种都可选
    return [
      {
        value: OUTPUT_DESTINATION_KIND.STOCK_WAREHOUSE,
        label: OUTPUT_DESTINATION_KIND_LABEL[OUTPUT_DESTINATION_KIND.STOCK_WAREHOUSE],
      },
      {
        value: OUTPUT_DESTINATION_KIND.STOCK_TANK,
        label: OUTPUT_DESTINATION_KIND_LABEL[OUTPUT_DESTINATION_KIND.STOCK_TANK],
      },
    ]
  }
  const options = [
    {
      value: OUTPUT_DESTINATION_KIND.STEP_WIP,
      label: OUTPUT_DESTINATION_KIND_LABEL[OUTPUT_DESTINATION_KIND.STEP_WIP],
    },
    {
      value: OUTPUT_DESTINATION_KIND.OTHER_EQUIP,
      label: OUTPUT_DESTINATION_KIND_LABEL[OUTPUT_DESTINATION_KIND.OTHER_EQUIP],
    },
    {
      value: OUTPUT_DESTINATION_KIND.STOCK_WAREHOUSE,
      label: OUTPUT_DESTINATION_KIND_LABEL[OUTPUT_DESTINATION_KIND.STOCK_WAREHOUSE],
    },
    {
      value: OUTPUT_DESTINATION_KIND.STOCK_TANK,
      label: OUTPUT_DESTINATION_KIND_LABEL[OUTPUT_DESTINATION_KIND.STOCK_TANK],
    },
  ]
  if (disp === 'reuse') {
    options.splice(2, 0, {
      value: OUTPUT_DESTINATION_KIND.ORDER_STEP,
      label: OUTPUT_DESTINATION_KIND_LABEL[OUTPUT_DESTINATION_KIND.ORDER_STEP],
    })
  }
  return options
}

export function defaultOutputDestinationKind(disposition) {
  const disp = String(disposition || '').trim()
  if (disp === 'warehouse') return OUTPUT_DESTINATION_KIND.STOCK_WAREHOUSE
  if (disp === 'tank') return OUTPUT_DESTINATION_KIND.STOCK_TANK
  if (outputDestinationRequiresLocation(disp)) return OUTPUT_DESTINATION_KIND.STOCK_WAREHOUSE
  return OUTPUT_DESTINATION_KIND.STEP_WIP
}

export function inferOutputDestinationKind({
  disposition,
  locationId,
  equipmentId,
  holdStepNo,
  order,
  stepNo,
}) {
  const disp = String(disposition || '').trim()
  if (disp === 'warehouse') return OUTPUT_DESTINATION_KIND.STOCK_WAREHOUSE
  if (disp === 'tank') return OUTPUT_DESTINATION_KIND.STOCK_TANK
  const loc = String(locationId || '').trim()
  const equip = String(equipmentId || '').trim()
  if (disp === 'reuse' && holdStepNo != null && holdStepNo !== '' && Number(holdStepNo) > 0) {
    return OUTPUT_DESTINATION_KIND.ORDER_STEP
  }
  if (loc && !equip) {
    const tank = listTanks().find((row) => row.id === loc)
    return tank?.kind === 'tank'
      ? OUTPUT_DESTINATION_KIND.STOCK_TANK
      : OUTPUT_DESTINATION_KIND.STOCK_WAREHOUSE
  }
  const stepEquip = resolveStepExecutionEquipmentId(order, stepNo)
  if (equip) {
    if (stepEquip && equip === stepEquip) return OUTPUT_DESTINATION_KIND.STEP_WIP
    return OUTPUT_DESTINATION_KIND.OTHER_EQUIP
  }
  if (loc) {
    const tank = listTanks().find((row) => row.id === loc)
    return tank?.kind === 'tank'
      ? OUTPUT_DESTINATION_KIND.STOCK_TANK
      : OUTPUT_DESTINATION_KIND.STOCK_WAREHOUSE
  }
  if (outputDestinationRequiresLocation(disp)) return OUTPUT_DESTINATION_KIND.STOCK_WAREHOUSE
  return OUTPUT_DESTINATION_KIND.STEP_WIP
}

/** 切换去向类型时同步 equipmentId / locationId / holdStepNo（互斥） */
export function applyOutputDestinationKind(record, order) {
  if (!record) return
  const kind = record.destinationKind
  const stepNo = record.stepNo
  const stepEquip = resolveStepExecutionEquipmentId(order, stepNo)
  if (kind === OUTPUT_DESTINATION_KIND.STEP_WIP) {
    record.equipmentId = stepEquip
    record.locationId = ''
    record.holdStepNo = null
    record.holdOrderId = ''
  } else if (kind === OUTPUT_DESTINATION_KIND.OTHER_EQUIP) {
    record.locationId = ''
    record.holdStepNo = null
    record.holdOrderId = ''
    if (!record.destinationEquipTouched) record.equipmentId = ''
  } else if (kind === OUTPUT_DESTINATION_KIND.ORDER_STEP) {
    record.locationId = ''
    if (record.holdStepNo != null && record.holdStepNo !== '') {
      const target =
        record.holdOrder && typeof record.holdOrder === 'object' ? record.holdOrder : order
      const step = stepsOfOrder(target).find(
        (row) => Number(row.stepNo) === Number(record.holdStepNo),
      )
      const eq = String(step?.equipmentId || step?.equipmentIds?.[0] || '').trim()
      if (eq && !record.destinationEquipTouched) record.equipmentId = eq
    } else if (!record.destinationEquipTouched) {
      record.equipmentId = ''
    }
  } else if (isStockDestinationKind(kind)) {
    record.equipmentId = ''
    record.holdStepNo = null
    record.holdOrderId = ''
    // 切换仓/罐类型时，若当前库位不在新类型列表则清空
    const loc = String(record.locationId || '').trim()
    if (loc) {
      const allowed = new Set(
        listOutputLocationOptions(record.disposition, { destinationKind: kind }).map(
          (opt) => opt.value,
        ),
      )
      if (!allowed.has(loc)) record.locationId = ''
    }
  }
}

export function initOutputDestinationDraft({ order, stepNo, disposition, itemId, role }) {
  const destinationKind = defaultOutputDestinationKind(disposition)
  const draft = {
    destinationKind,
    equipmentId: '',
    locationId: '',
    holdStepNo: null,
    holdOrderId: '',
    destinationTouched: false,
    destinationEquipTouched: false,
  }
  const row = { ...draft, stepNo, disposition }
  if (isStockDestinationKind(destinationKind)) {
    draft.locationId = suggestDefaultOutputDestination({
      order,
      stepNo,
      disposition,
      itemId,
      role,
    }).locationId
  } else {
    applyOutputDestinationKind(row, order)
    draft.equipmentId = row.equipmentId
    draft.locationId = row.locationId
    draft.holdStepNo = row.holdStepNo
  }
  return draft
}

/**
 * 产出登记默认去向：非入库只默认本步设备；入库只默认库位。
 */
export function suggestDefaultOutputDestination({ order, stepNo, disposition, itemId, role }) {
  const disp = String(disposition || '').trim()
  const equipmentId = resolveStepExecutionEquipmentId(order, stepNo)
  let locationId = ''
  if (outputDestinationRequiresLocation(disp)) {
    locationId = defaultStockLocationId(order, itemId, role, disp, stepNo)
  }
  return {
    equipmentId: equipmentId || '',
    locationId: locationId || '',
    holdStepNo: null,
    holdOrderId: '',
  }
}

function defaultStockLocationId(order, itemId, role, disposition, stepNo) {
  void order
  void stepNo
  const kind = locationKindForDisposition(disposition)
  const tanks = listTanks().filter((row) => {
    if (!kind) return true
    const rowKind = row.kind === 'tank' ? 'tank' : 'silo'
    return rowKind === kind
  })
  const name = itemId || ''
  const byName = (keyword) =>
    tanks.find((tank) => String(tank.name || '').includes(keyword))?.id || ''
  if (disposition === 'tank' || disposition === 'reuse') {
    if (String(name).includes('漆')) return byName('成品漆') || byName('漆')
    return tanks[0]?.id || ''
  }
  if (role === 'main') return byName('工碳') || byName('成品') || tanks[0]?.id || ''
  return tanks[0]?.id || ''
}

export function validateOutputDestinationForPost({ disposition, locationId, equipmentId }) {
  void equipmentId
  const disp = String(disposition || '').trim()
  if (!createsOutputBatchDisposition(disp)) return { ok: true }
  if (outputDestinationRequiresLocation(disp)) {
    const loc = String(locationId || '').trim()
    if (!loc) {
      return {
        ok: false,
        message: disp === 'tank' ? '入库--储罐请选择储罐' : '入库--仓库请选择仓库或料仓',
      }
    }
    const tank = listTanks().find((item) => item.id === loc)
    if (!tank) return { ok: false, message: '去向库位不存在' }
    const needKind = locationKindForDisposition(disp)
    const actualKind = tank.kind === 'tank' ? 'tank' : 'silo'
    if (needKind && actualKind !== needKind) {
      return {
        ok: false,
        message: disp === 'tank' ? '入库--储罐请选择储罐' : '入库--仓库请选择仓库或料仓',
      }
    }
  }
  return { ok: true }
}

export function validateOutputDestinationForConfirm({ disposition, locationId }) {
  return validateOutputDestinationForPost({ disposition, locationId, equipmentId: '' })
}

/** 回填工序选项值：orderId::stepNo（避免多配方 stepNo 撞号） */
export function encodeHoldStepOptionValue(orderId, stepNo) {
  const oid = String(orderId || '').trim()
  const step = Number(stepNo)
  if (!oid || !(step > 0)) return ''
  return `${oid}::${step}`
}

export function parseHoldStepOptionValue(value) {
  const text = String(value ?? '').trim()
  if (!text) return { orderId: '', stepNo: null }
  const sep = text.lastIndexOf('::')
  if (sep <= 0) {
    const step = Number(text)
    return { orderId: '', stepNo: step > 0 ? step : null }
  }
  const orderId = text.slice(0, sep).trim()
  const step = Number(text.slice(sep + 2))
  return { orderId, stepNo: step > 0 ? step : null }
}

function stepsOfOrder(order) {
  if (Array.isArray(order?.routeSnapshot) && order.routeSnapshot.length) return order.routeSnapshot
  if (Array.isArray(order?.steps) && order.steps.length) return order.steps
  return []
}

function holdProcessLabelOfStep(step) {
  const pid = String(step?.processId || '').trim()
  if (pid) {
    const proc = getProcessById(pid)
    if (proc?.name) return String(proc.name).trim()
  }
  const processName = String(step?.processName || '').trim()
  if (processName) return processName
  return String(step?.name || `步骤${step?.stepNo || ''}`).trim()
}

/**
 * 回用「回填工序」选项：按工序主数据去重（同一工序多阶段只出一条）。
 * 落库仍写该工序首个阶段的 stepNo 作锚点（意图痕迹，不强制回流绑死）。
 * @param {object} order 当前登记指令
 * @param {object[]} [siblingOrders] 主令下各配方代表子令（每段一张即可）
 */
export function outputHoldStepOptions(order, siblingOrders = []) {
  const siblings = Array.isArray(siblingOrders) ? siblingOrders.filter(Boolean) : []
  let sources = []
  if (siblings.length) {
    const seen = new Set()
    siblings.forEach((row) => {
      const key = String(row.stageId || row.formulaId || row.id || '')
      if (!key || seen.has(key)) return
      seen.add(key)
      sources.push(row)
    })
  } else if (order) {
    sources = [order]
  }
  const multi = sources.length > 1
  return sources.flatMap((src) => {
    const formulaName = String(src.formulaName || '').trim() || '配方'
    const seenProcess = new Set()
    const opts = []
    stepsOfOrder(src).forEach((step) => {
      const stepNo = Number(step.stepNo)
      if (!(stepNo > 0)) return
      const processId = String(step.processId || '').trim()
      const dedupeKey = processId || `step:${stepNo}`
      if (seenProcess.has(dedupeKey)) return
      seenProcess.add(dedupeKey)
      const processLabel = holdProcessLabelOfStep(step)
      opts.push({
        value: encodeHoldStepOptionValue(src.id, stepNo),
        label: multi ? `${formulaName} · ${processLabel}` : processLabel,
        orderId: src.id,
        stepNo,
        processId,
        formulaName,
        equipmentId: String(step.equipmentId || step.equipmentIds?.[0] || '').trim(),
      })
    })
    return opts
  })
}

/** 已存 holdStepNo（可能是同工序任一阶段）映射到按工序汇总后的选项 value */
export function resolveHoldStepSelectValue({ options, orderId, holdStepNo, holdOrder }) {
  const oid = String(orderId || '').trim()
  const stepNo = Number(holdStepNo)
  if (!oid || !(stepNo > 0)) return undefined
  const list = Array.isArray(options) ? options : []
  const step = stepsOfOrder(holdOrder).find((row) => Number(row.stepNo) === stepNo)
  const processId = String(step?.processId || '').trim()
  if (processId) {
    const byProcess = list.find(
      (opt) => String(opt.orderId) === oid && String(opt.processId || '') === processId,
    )
    if (byProcess) return byProcess.value
  }
  const exact = list.find((opt) => String(opt.orderId) === oid && Number(opt.stepNo) === stepNo)
  if (exact) return exact.value
  return encodeHoldStepOptionValue(oid, stepNo) || undefined
}

/** 展示：罐/仓 > 设备 > 回填工序（工序名，不展示阶段名） */
export function formatOutputDestinationText({
  locationId,
  equipmentId,
  holdStepNo,
  holdOrderId,
  order,
  holdOrder,
}) {
  const parts = []
  if (locationId) {
    const tank = listTanks().find((row) => row.id === locationId)
    parts.push(tank?.name || locationId)
  }
  if (equipmentId) {
    parts.push(`设备 ${deviceLabelById(equipmentId) || equipmentId}`)
  }
  if (holdStepNo != null && holdStepNo !== '' && Number(holdStepNo) > 0) {
    const target = holdOrder || order
    const step = stepsOfOrder(target).find((row) => Number(row.stepNo) === Number(holdStepNo))
    const processText = step ? holdProcessLabelOfStep(step) : String(holdStepNo)
    const formulaName = String(target?.formulaName || '').trim()
    const cross =
      holdOrderId && order?.id && String(holdOrderId) !== String(order.id) && formulaName
    parts.push(cross ? `回填 ${formulaName} · ${processText}` : `回填 ${processText}`)
  }
  return parts.length ? parts.join(' · ') : '—'
}
