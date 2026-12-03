/** 界面密度三档（大 / 中 / 小）；默认小 ≈ 浏览器 80% 观感 */

export const TABLE_DENSITY_LEVELS = ['large', 'medium', 'small']

export const TABLE_DENSITY_LABELS = {
  large: '大号',
  medium: '中号',
  small: '小号',
}

/**
 * 整站密度 token（含字号角色；表格字段与历史兼容）
 * @typedef {{
 *   fontSize: number,
 *   logoSize: number,
 *   pageTitleSize: number,
 *   sectionSize: number,
 *   navSize: number,
 *   auxSize: number,
 *   tagSize: number,
 *   controlHeight: number,
 *   bodySize: number,
 *   bodyLineHeight: number,
 *   rowHeight: number,
 *   headSize: number,
 *   headerHeight: number,
 *   contentPadding: number,
 *   filterPaddingY: number,
 *   filterPaddingX: number,
 *   tableCardPaddingY: number,
 *   tableCardPaddingX: number,
 *   orderCardPaddingY: number,
 *   orderCardPaddingX: number,
 *   orderCardGap: number,
 * }} UiDensityTokens
 */

/** @type {Record<string, UiDensityTokens>} */
export const UI_DENSITY_TOKENS = {
  large: {
    fontSize: 14,
    logoSize: 20,
    pageTitleSize: 20,
    sectionSize: 16,
    navSize: 16,
    auxSize: 12,
    tagSize: 12,
    controlHeight: 32,
    bodySize: 14,
    bodyLineHeight: 22,
    rowHeight: 48,
    headSize: 13,
    headerHeight: 56,
    contentPadding: 12,
    filterPaddingY: 12,
    filterPaddingX: 16,
    tableCardPaddingY: 8,
    tableCardPaddingX: 12,
    orderCardPaddingY: 10,
    orderCardPaddingX: 12,
    orderCardGap: 8,
  },
  medium: {
    fontSize: 13,
    logoSize: 18,
    pageTitleSize: 18,
    sectionSize: 15,
    navSize: 15,
    auxSize: 12,
    tagSize: 12,
    controlHeight: 30,
    bodySize: 13,
    bodyLineHeight: 20,
    rowHeight: 44,
    headSize: 12.5,
    headerHeight: 52,
    contentPadding: 10,
    filterPaddingY: 10,
    filterPaddingX: 12,
    tableCardPaddingY: 6,
    tableCardPaddingX: 10,
    orderCardPaddingY: 8,
    orderCardPaddingX: 10,
    orderCardGap: 6,
  },
  small: {
    fontSize: 12,
    logoSize: 16,
    pageTitleSize: 16,
    sectionSize: 14,
    navSize: 14,
    auxSize: 11,
    tagSize: 11,
    controlHeight: 28,
    bodySize: 12,
    bodyLineHeight: 18,
    rowHeight: 40,
    headSize: 12,
    headerHeight: 48,
    contentPadding: 8,
    filterPaddingY: 8,
    filterPaddingX: 12,
    tableCardPaddingY: 6,
    tableCardPaddingX: 8,
    orderCardPaddingY: 6,
    orderCardPaddingX: 8,
    orderCardGap: 4,
  },
}

/** @deprecated 使用 UI_DENSITY_TOKENS；保留别名兼容旧引用 */
export const TABLE_DENSITY_TOKENS = UI_DENSITY_TOKENS

export const TABLE_DENSITY_STORAGE_PREFIX = 'i_doms_table_density_'

export const DEFAULT_UI_DENSITY = 'small'

export function normalizeDensity(value, fallback = DEFAULT_UI_DENSITY) {
  return TABLE_DENSITY_LEVELS.includes(value) ? value : fallback
}

export function getUiDensityTokens(density) {
  const key = normalizeDensity(density, DEFAULT_UI_DENSITY)
  return UI_DENSITY_TOKENS[key] || UI_DENSITY_TOKENS[DEFAULT_UI_DENSITY]
}

/**
 * @param {string} pageKey 页面/表格唯一 key（与 useTableColumnSettings 的 storageKey 对齐）
 * @param {string} [userScope] 用户标识，用于隔离偏好
 */
export function buildTableDensityStorageKey(pageKey, userScope = 'guest') {
  return `${TABLE_DENSITY_STORAGE_PREFIX}${userScope}_${pageKey}`
}

export function readTableDensity(storageKey, fallback = DEFAULT_UI_DENSITY) {
  try {
    const raw = localStorage.getItem(storageKey)
    if (raw) return normalizeDensity(JSON.parse(raw), fallback)
  } catch {
    /* ignore */
  }
  return fallback
}

export function writeTableDensity(storageKey, density) {
  localStorage.setItem(storageKey, JSON.stringify(normalizeDensity(density)))
}
