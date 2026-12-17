/**
 * 流程行业重量估算（纯前端）
 * 按容器几何体积 × 物料密度估算 kg。
 * 体积按 mm 统一换算；密度 g/cm³（液体数值约等于 kg/L）；结果 kg。
 */
import { roundNumber } from '@/utils/numberFormat'
import { DEFAULT_BLANK_SIZE_UNIT, normalizeBlankSize, toMillimeters } from '@/utils/bomBlankSize'

/** 常用流程物料密度预设（g/cm³ ≈ kg/L），用户可改自定义 */
export const METAL_DENSITY_PRESETS = [
  { key: 'water', label: '水 / 稀水溶液', density: 1.0 },
  { key: 'sulfuric', label: '浓硫酸（约 98%）', density: 1.84 },
  { key: 'alkyd', label: '醇酸树脂液', density: 0.98 },
  { key: 'solvent', label: '溶剂 / 稀料', density: 0.84 },
  { key: 'paint', label: '醇酸面漆 / 涂料', density: 1.15 },
  { key: 'brine', label: '酸浸卤水', density: 1.2 },
  { key: 'caustic', label: '液碱（约 30%）', density: 1.33 },
  { key: 'licarbon', label: '碳酸锂粉（堆积）', density: 0.55 },
  { key: 'custom', label: '自定义', density: null },
]

/** 容器 / 几何类型（沿用 METAL_PROFILE 导出名，兼容旧引用） */
export const METAL_PROFILE = {
  /** 立式圆罐 / 圆槽：直径 × 液位高 */
  CYLINDER_TANK: 'cylinder_tank',
  /** 矩形槽 / 方池：长 × 宽 × 液位高 */
  RECT_TANK: 'rect_tank',
  /** 铁桶 / 圆桶：直径 × 装液高 */
  DRUM: 'drum',
  /** 吨袋 / IBC 近似：长 × 宽 × 高 */
  TON_BAG: 'ton_bag',
  /** 球罐：内径（球直径） */
  SPHERE_TANK: 'sphere_tank',
  // —— 旧离散枚举别名（读旧数据时仍可识别）——
  PLATE: 'plate',
  ROUND_BAR: 'round_bar',
  ROUND_PIPE: 'round_pipe',
  SQUARE_BAR: 'square_bar',
  SQUARE_PIPE: 'square_pipe',
  FLAT_BAR: 'flat_bar',
  HEX_BAR: 'hex_bar',
}

/**
 * 容器定义：fields 对应尺寸字段；volumeCm3 用毫米尺寸算体积 cm³
 */
export const METAL_PROFILE_OPTIONS = [
  {
    value: METAL_PROFILE.CYLINDER_TANK,
    label: '立式圆罐 / 圆槽',
    hint: '内径 × 液位高度',
    fields: [
      { key: 'outerDiameter', label: '内径', required: true },
      { key: 'length', label: '液位高', required: true },
    ],
    suggestedBlankMode: 'generic',
    volumeCm3(mm) {
      const r = mm.outerDiameter / 2
      return (Math.PI * r * r * mm.length) / 1000
    },
  },
  {
    value: METAL_PROFILE.RECT_TANK,
    label: '矩形槽 / 方池',
    hint: '长 × 宽 × 液位高度',
    fields: [
      { key: 'length', label: '长', required: true },
      { key: 'width', label: '宽', required: true },
      { key: 'height', label: '液位高', required: true },
    ],
    suggestedBlankMode: 'generic',
    volumeCm3(mm) {
      return (mm.length * mm.width * mm.height) / 1000
    },
  },
  {
    value: METAL_PROFILE.DRUM,
    label: '铁桶 / 圆桶',
    hint: '内径 × 装液高度',
    fields: [
      { key: 'outerDiameter', label: '内径', required: true },
      { key: 'length', label: '装液高', required: true },
    ],
    suggestedBlankMode: 'generic',
    volumeCm3(mm) {
      const r = mm.outerDiameter / 2
      return (Math.PI * r * r * mm.length) / 1000
    },
  },
  {
    value: METAL_PROFILE.TON_BAG,
    label: '吨袋 / IBC 近似',
    hint: '长 × 宽 × 高（按长方体近似）',
    fields: [
      { key: 'length', label: '长', required: true },
      { key: 'width', label: '宽', required: true },
      { key: 'height', label: '高', required: true },
    ],
    suggestedBlankMode: 'generic',
    volumeCm3(mm) {
      return (mm.length * mm.width * mm.height) / 1000
    },
  },
  {
    value: METAL_PROFILE.SPHERE_TANK,
    label: '球罐',
    hint: '球内径（按满球估算）',
    fields: [{ key: 'outerDiameter', label: '球内径', required: true }],
    suggestedBlankMode: 'generic',
    volumeCm3(mm) {
      const r = mm.outerDiameter / 2
      return ((4 / 3) * Math.PI * r * r * r) / 1000
    },
  },
]

/** 旧离散型材 → 流程容器，便于打开历史草稿 */
const LEGACY_PROFILE_ALIAS = {
  [METAL_PROFILE.PLATE]: METAL_PROFILE.RECT_TANK,
  [METAL_PROFILE.SQUARE_BAR]: METAL_PROFILE.RECT_TANK,
  [METAL_PROFILE.SQUARE_PIPE]: METAL_PROFILE.RECT_TANK,
  [METAL_PROFILE.FLAT_BAR]: METAL_PROFILE.RECT_TANK,
  [METAL_PROFILE.ROUND_BAR]: METAL_PROFILE.CYLINDER_TANK,
  [METAL_PROFILE.ROUND_PIPE]: METAL_PROFILE.CYLINDER_TANK,
  [METAL_PROFILE.HEX_BAR]: METAL_PROFILE.CYLINDER_TANK,
}

const LEGACY_DENSITY_ALIAS = {
  carbon: 'water',
  stainless: 'water',
  cast: 'water',
  aluminum: 'alkyd',
  copper: 'sulfuric',
  brass: 'brine',
  titanium: 'solvent',
}

export function resolveProfileValue(profileValue) {
  const raw = String(profileValue || '').trim()
  if (!raw) return METAL_PROFILE.CYLINDER_TANK
  if (METAL_PROFILE_OPTIONS.some((p) => p.value === raw)) return raw
  return LEGACY_PROFILE_ALIAS[raw] || METAL_PROFILE.CYLINDER_TANK
}

export function getMetalProfile(profileValue) {
  const value = resolveProfileValue(profileValue)
  return METAL_PROFILE_OPTIONS.find((p) => p.value === value) || METAL_PROFILE_OPTIONS[0]
}

export function emptyWeightCalcDraft(profileValue = METAL_PROFILE.CYLINDER_TANK) {
  const profile = getMetalProfile(profileValue)
  const draft = {
    profile: profile.value,
    densityPreset: 'water',
    density: 1.0,
    qty: 1,
    values: {},
    units: {},
  }
  for (const f of profile.fields) {
    draft.values[f.key] = null
    draft.units[f.key] = DEFAULT_BLANK_SIZE_UNIT
  }
  return draft
}

/** 尺寸对象 → 毫米 */
export function toMmMap(values = {}, units = {}, fieldKeys = []) {
  const mm = {}
  for (const key of fieldKeys) {
    const n = toMillimeters(values[key], units[key] || DEFAULT_BLANK_SIZE_UNIT)
    mm[key] = n != null && n > 0 ? n : 0
  }
  return mm
}

/**
 * 仅按容器尺寸算体积（不需密度）
 * @returns {{ ok: boolean, volumeCm3?: number, volumeL?: number, volumeM3?: number, pieceVolumeL?: number, message?: string }}
 */
export function calcMetalVolume({ profile, qty, values, units }) {
  const def = getMetalProfile(profile)
  if (!def) return { ok: false, message: '请选择容器类型' }

  for (const f of def.fields) {
    if (!f.required) continue
    if (!(Number(values?.[f.key]) > 0)) {
      return { ok: false, message: `请填写「${f.label}」` }
    }
  }

  const fieldKeys = def.fields.map((f) => f.key)
  const mm = toMmMap(values, units, fieldKeys)
  const pieceVolumeCm3 = def.volumeCm3(mm)
  if (pieceVolumeCm3 == null || !(pieceVolumeCm3 > 0)) {
    return { ok: false, message: '尺寸无效，请检查填写' }
  }

  const pieceVolumeL = roundNumber(pieceVolumeCm3 / 1000, 4)
  const n = Number(qty)
  const count = Number.isFinite(n) && n > 0 ? n : 1
  const volumeL = roundNumber(pieceVolumeL * count, 4)
  const volumeM3 = roundNumber(volumeL / 1000, 6)

  return {
    ok: true,
    /** 单件体积 cm³（兼容重量计算） */
    volumeCm3: roundNumber(pieceVolumeCm3, 4),
    pieceVolumeL,
    volumeL,
    volumeM3,
  }
}

/**
 * @returns {{ ok: boolean, weightKg?: number, pieceWeightKg?: number, volumeCm3?: number, message?: string }}
 */
export function calcMetalWeight({ profile, density, qty, values, units }) {
  const vol = calcMetalVolume({ profile, qty, values, units })
  if (!vol.ok) return vol

  const dens = Number(density)
  if (!(dens > 0)) return { ok: false, message: '请填写有效密度（g/cm³，液体约等于 kg/L）' }

  const pieceWeightKg = roundNumber(vol.pieceVolumeL * dens, 4)
  const n = Number(qty)
  const count = Number.isFinite(n) && n > 0 ? n : 1

  return {
    ok: true,
    weightKg: roundNumber(pieceWeightKg * count, 4),
    pieceWeightKg,
    volumeCm3: vol.volumeCm3,
  }
}

/** 体积单位互算：统一以升为中间量 */
export const VOLUME_UNIT_OPTIONS = [
  { value: 'mL', label: '毫升 (mL)' },
  { value: 'L', label: '升 (L)' },
  { value: 'm3', label: '立方米 (m³)' },
]

/** 任意体积单位 → 升 */
export function volumeToLiters(qty, unit) {
  const n = Number(qty)
  if (!(n >= 0) || !Number.isFinite(n)) return null
  if (unit === 'mL') return n / 1000
  if (unit === 'L') return n
  if (unit === 'm3') return n * 1000
  return null
}

/** 升 → 目标体积单位 */
export function litersToVolumeUnit(liters, unit) {
  const n = Number(liters)
  if (!(n >= 0) || !Number.isFinite(n)) return null
  if (unit === 'mL') return roundNumber(n * 1000, 6)
  if (unit === 'L') return roundNumber(n, 6)
  if (unit === 'm3') return roundNumber(n / 1000, 9)
  return null
}

export function convertVolumeUnits(qty, fromUnit, toUnit) {
  const liters = volumeToLiters(qty, fromUnit)
  if (liters == null) return null
  return litersToVolumeUnit(liters, toUnit)
}

/** 重量单位互算：统一以公斤为中间量 */
export const WEIGHT_UNIT_OPTIONS = [
  { value: 'g', label: '克 (g)' },
  { value: 'kg', label: '公斤 (kg)' },
  { value: 't', label: '吨 (t)' },
]

/** 任意重量单位 → 公斤 */
export function massToKg(qty, unit) {
  const n = Number(qty)
  if (!(n >= 0) || !Number.isFinite(n)) return null
  if (unit === 'g') return n / 1000
  if (unit === 'kg') return n
  if (unit === 't') return n * 1000
  return null
}

/** 公斤 → 目标重量单位 */
export function kgToMassUnit(kg, unit) {
  const n = Number(kg)
  if (!(n >= 0) || !Number.isFinite(n)) return null
  if (unit === 'g') return roundNumber(n * 1000, 6)
  if (unit === 'kg') return roundNumber(n, 6)
  if (unit === 't') return roundNumber(n / 1000, 9)
  return null
}

export function convertMassUnits(qty, fromUnit, toUnit) {
  const kg = massToKg(qty, fromUnit)
  if (kg == null) return null
  return kgToMassUnit(kg, toUnit)
}

/** 从下料尺寸 draft 灌入计算器 */
export function seedWeightCalcFromBlankSize(blankSize, profileValue) {
  const bs = normalizeBlankSize(blankSize)
  const draft = emptyWeightCalcDraft(profileValue)
  const def = getMetalProfile(draft.profile)
  for (const f of def.fields) {
    if (bs[f.key] != null) {
      draft.values[f.key] = bs[f.key]
      draft.units[f.key] = bs.units?.[f.key] || DEFAULT_BLANK_SIZE_UNIT
    }
  }
  return draft
}

/**
 * 计算器尺寸回填为下料 blankSize
 */
export function applyWeightCalcToBlankSize(calcDraft, existingBlankSize) {
  const base = normalizeBlankSize(existingBlankSize)
  const def = getMetalProfile(calcDraft.profile)
  for (const f of def.fields) {
    const v = Number(calcDraft.values?.[f.key])
    if (Number.isFinite(v) && v > 0) {
      const unit = calcDraft.units?.[f.key] || DEFAULT_BLANK_SIZE_UNIT
      base[f.key] = roundNumber(v, 4)
      base.units[f.key] = unit
    }
  }
  return base
}

export function suggestedBlankModeForProfile(profileValue) {
  return getMetalProfile(profileValue)?.suggestedBlankMode || 'generic'
}

/** 切换容器类型时保留同名字段数值与密度 */
export function switchWeightCalcProfile(prevDraft, nextProfile) {
  const next = emptyWeightCalcDraft(nextProfile)
  next.density = prevDraft?.density ?? next.density
  let preset = prevDraft?.densityPreset != null ? prevDraft.densityPreset : next.densityPreset
  if (LEGACY_DENSITY_ALIAS[preset]) preset = LEGACY_DENSITY_ALIAS[preset]
  next.densityPreset = preset
  next.qty = prevDraft?.qty ?? 1
  const def = getMetalProfile(nextProfile)
  for (const f of def.fields) {
    if (prevDraft?.values?.[f.key] != null) {
      next.values[f.key] = prevDraft.values[f.key]
      next.units[f.key] = prevDraft.units?.[f.key] || DEFAULT_BLANK_SIZE_UNIT
    }
  }
  return next
}

export function resolveDensityPresetKey(presetKey) {
  const raw = String(presetKey || '').trim()
  if (METAL_DENSITY_PRESETS.some((p) => p.key === raw)) return raw
  return LEGACY_DENSITY_ALIAS[raw] || 'water'
}
