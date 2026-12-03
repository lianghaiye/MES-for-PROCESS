import { computed, reactive } from 'vue'
import { getUser } from '@/utils/auth'
import {
  DEFAULT_UI_DENSITY,
  getUiDensityTokens,
  normalizeDensity,
  TABLE_DENSITY_LEVELS,
} from '@/utils/tableDensity'

export const THEME_OPTIONS = [
  { value: 'light', label: '浅色' },
  { value: 'dark', label: '深色' },
  { value: 'system', label: '跟随系统' },
]

/** 外观「界面密度」选项（存储字段仍为 tableDensity） */
export const FONT_SIZE_OPTIONS = [
  { value: 'large', label: '大号' },
  { value: 'medium', label: '中号' },
  { value: 'small', label: '小号' },
]

const STORAGE_PREFIX = 'i_doms_ui_appearance_'

function resolveUserScope() {
  const user = getUser()
  return String(user?.id || user?.username || user?.displayName || 'guest')
}

function storageKey() {
  return `${STORAGE_PREFIX}${resolveUserScope()}`
}

function readStored() {
  try {
    const raw = localStorage.getItem(storageKey())
    if (!raw) return null
    return JSON.parse(raw)
  } catch {
    return null
  }
}

function writeStored(payload) {
  localStorage.setItem(storageKey(), JSON.stringify(payload))
}

function normalizeTheme(value) {
  return THEME_OPTIONS.some((o) => o.value === value) ? value : 'light'
}

function systemPrefersDark() {
  return window.matchMedia?.('(prefers-color-scheme: dark)')?.matches === true
}

/** @type {{ theme: 'light'|'dark'|'system', tableDensity: 'large'|'medium'|'small' }} */
const state = reactive({
  theme: 'light',
  tableDensity: DEFAULT_UI_DENSITY,
})

let mediaQuery = null
let mediaHandler = null

function resolveEffectiveTheme() {
  if (state.theme === 'system') return systemPrefersDark() ? 'dark' : 'light'
  return state.theme === 'dark' ? 'dark' : 'light'
}

function applyDensityCssVars(root, density) {
  const tokens = getUiDensityTokens(density)
  const px = (n) => `${n}px`
  /* 字号角色（typography.mdc）：nav === body */
  root.style.setProperty('--fs-logo', px(tokens.logoSize))
  root.style.setProperty('--fs-page-title', px(tokens.pageTitleSize))
  root.style.setProperty('--fs-section', px(tokens.sectionSize))
  root.style.setProperty('--fs-body', px(tokens.fontSize))
  root.style.setProperty('--fs-nav', px(tokens.navSize))
  root.style.setProperty('--fs-table-head', px(tokens.headSize))
  root.style.setProperty('--fs-aux', px(tokens.auxSize))
  root.style.setProperty('--fs-tag', px(tokens.tagSize))
  root.style.setProperty('--font-size-base', px(tokens.fontSize))
  root.style.setProperty('--control-height', px(tokens.controlHeight))
  root.style.setProperty('--control-height-inner', px(tokens.controlHeight - 2))
  root.style.setProperty('--header-height', px(tokens.headerHeight))
  root.style.setProperty('--page-content-pad', px(tokens.contentPadding))
  root.style.setProperty('--page-tabs-margin', px(tokens.contentPadding * 2))
  root.style.setProperty('--filter-pad-y', px(tokens.filterPaddingY))
  root.style.setProperty('--filter-pad-x', px(tokens.filterPaddingX))
  root.style.setProperty('--table-card-pad-y', px(tokens.tableCardPaddingY))
  root.style.setProperty('--table-card-pad-x', px(tokens.tableCardPaddingX))
  root.style.setProperty('--order-card-pad-y', px(tokens.orderCardPaddingY))
  root.style.setProperty('--order-card-pad-x', px(tokens.orderCardPaddingX))
  root.style.setProperty('--order-card-gap', px(tokens.orderCardGap))
  root.style.setProperty('--td-body-size', px(tokens.bodySize))
  root.style.setProperty('--td-body-lh', px(tokens.bodyLineHeight))
  root.style.setProperty('--td-row-height', px(tokens.rowHeight))
  root.style.setProperty('--td-head-size', px(tokens.headSize))
}

function applyToDocument() {
  if (typeof document === 'undefined') return
  const root = document.documentElement
  const effective = resolveEffectiveTheme()
  const density = normalizeDensity(state.tableDensity, DEFAULT_UI_DENSITY)
  root.setAttribute('data-theme', effective)
  root.setAttribute('data-ui-density', density)
  /* 过渡期双写，兼容仍读 data-table-density 的样式 */
  root.setAttribute('data-table-density', density)
  root.classList.toggle('theme-dark', effective === 'dark')
  applyDensityCssVars(root, density)
}

function persist() {
  writeStored({
    theme: state.theme,
    tableDensity: state.tableDensity,
  })
}

function bindSystemThemeListener() {
  if (typeof window === 'undefined' || !window.matchMedia) return
  mediaQuery?.removeEventListener?.('change', mediaHandler)
  mediaQuery = window.matchMedia('(prefers-color-scheme: dark)')
  mediaHandler = () => {
    if (state.theme === 'system') applyToDocument()
  }
  mediaQuery.addEventListener('change', mediaHandler)
}

export function initUiAppearance() {
  const stored = readStored()
  if (stored) {
    state.theme = normalizeTheme(stored.theme)
    state.tableDensity = normalizeDensity(stored.tableDensity, DEFAULT_UI_DENSITY)
  } else {
    state.tableDensity = DEFAULT_UI_DENSITY
  }
  bindSystemThemeListener()
  applyToDocument()
}

export function setTheme(theme) {
  state.theme = normalizeTheme(theme)
  persist()
  applyToDocument()
}

export function setTableDensity(density) {
  state.tableDensity = normalizeDensity(density, DEFAULT_UI_DENSITY)
  persist()
  applyToDocument()
}

export const uiAppearanceState = state

export const effectiveTheme = computed(() => resolveEffectiveTheme())

export const isDarkTheme = computed(() => resolveEffectiveTheme() === 'dark')

export const uiDensityTokens = computed(() =>
  getUiDensityTokens(normalizeDensity(state.tableDensity, DEFAULT_UI_DENSITY)),
)

export const tableDensityClass = computed(
  () => `table-density--${normalizeDensity(state.tableDensity, DEFAULT_UI_DENSITY)}`,
)

export { TABLE_DENSITY_LEVELS, DEFAULT_UI_DENSITY }
