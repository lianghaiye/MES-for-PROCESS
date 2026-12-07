/** SPU（产品族/物料族）BOM 策略 */
export const SPU_BOM_STRATEGY = {
  INHERIT: 'inherit',
  INDEPENDENT: 'independent',
}

export const SPU_BOM_STRATEGY_LABELS = {
  [SPU_BOM_STRATEGY.INHERIT]: '继承族模板',
  [SPU_BOM_STRATEGY.INDEPENDENT]: '每 SKU 独立 BOM',
}

export const SPU_BOM_STRATEGY_HELPS = {
  [SPU_BOM_STRATEGY.INHERIT]:
    '族基准 BOM 可供设计任务、以及为族下 SKU 配置产品 BOM 时带入骨架；销售投产仍仅认 SKU 自有生效 BOM。结构共用时推荐；特殊 SKU 再建独立 BOM。',
  [SPU_BOM_STRATEGY.INDEPENDENT]: '不走族模板，每个 SKU 各自维护 BOM。',
}

/** 矩阵「BOM来源」展示文案 */
export const SPU_BOM_SOURCE_LABELS = {
  own: '自有BOM',
  inherit: '继承',
  independent: '独立',
  none: '未配置',
}

/** 流程型默认每 SKU 独立配方；历史 inherit/mixed 读写时仍可识别，新保存统一独立 */
export function normalizeBomStrategy(strategy) {
  if (strategy === SPU_BOM_STRATEGY.INHERIT || strategy === 'mixed') {
    return SPU_BOM_STRATEGY.INHERIT
  }
  return SPU_BOM_STRATEGY.INDEPENDENT
}

/** 变体轴数据来源 */
export const VARIANT_AXIS_SOURCE = {
  FREE_TEXT: 'freeText',
  ENUM: 'enum',
  MATERIAL_GRADE: 'materialGrade',
}

/** 系统固定变体轴：仅规格型号（流程型不再锁定材质牌号） */
export const DEFAULT_VARIANT_AXES = [
  {
    key: 'specModel',
    label: '规格型号',
    code: 'SPEC',
    required: true,
    locked: true,
    source: VARIANT_AXIS_SOURCE.ENUM,
    enumValues: [],
  },
]

/**
 * 历史本地模板（无启用「产品SKU编码」规则时回退）。
 * 正式生成已全接系统编码规则 business=product_sku。
 */
export const PRODUCT_SKU_CODE_PATTERN = '{SPU_CODE}-{SPEC}'

/** 合并系统固定轴：保证规格型号始终存在且 locked；历史「材质」轴降为可删自定义轴 */
export function ensureLockedVariantAxes(axes = []) {
  const list = Array.isArray(axes) ? axes.map((a) => ({ ...a })) : []
  const byKey = new Map(list.map((a) => [a.key, a]))

  const locked = DEFAULT_VARIANT_AXES.map((lockedAxis) => {
    const existing = byKey.get(lockedAxis.key)
    if (existing) {
      return {
        ...existing,
        key: lockedAxis.key,
        label: existing.label || lockedAxis.label,
        code: lockedAxis.code,
        required: true,
        locked: true,
        source: lockedAxis.source,
        enumValues: existing.enumValues || [],
      }
    }
    return JSON.parse(JSON.stringify(lockedAxis))
  })

  const lockedKeys = new Set(DEFAULT_VARIANT_AXES.map((a) => a.key))
  const rest = list
    .filter((a) => a.key && !lockedKeys.has(a.key))
    .map((a) => {
      // 原系统锁定的材质轴：保留数据但可删除、不再绑材质牌号库
      if (a.key === 'material' || a.source === VARIANT_AXIS_SOURCE.MATERIAL_GRADE) {
        return {
          ...a,
          locked: false,
          required: false,
          source: VARIANT_AXIS_SOURCE.ENUM,
        }
      }
      return a
    })
  return [...locked, ...rest]
}
