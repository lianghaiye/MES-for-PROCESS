import { computed, ref, watch } from 'vue'
import {
  createDefaultFilterSettings,
  mergeFilterSettings,
  getVisibleFilterKeys,
  clearHiddenFilterValues,
} from '@/utils/listFilterSettings'

const STORAGE_PREFIX = 'i_doms_list_filter_'

/**
 * 列表搜索条件显隐/排序（原型：localStorage）。
 * @param {string} storageKey 页面唯一键，双视图共用同一 key
 * @param {Array|{value:Array}} fieldDefsOrRef 字段元数据（可传 ref/computed）
 * @param {object} [options]
 * @param {object} [options.filters] 筛选项对象；应用配置时自动清空隐藏字段
 */
export function useListFilterSettings(storageKey, fieldDefsOrRef, options = {}) {
  const persistEnabled =
    typeof storageKey === 'string' && !!storageKey && !storageKey.endsWith('-unused')

  function resolveDefs() {
    const raw =
      fieldDefsOrRef && typeof fieldDefsOrRef === 'object' && 'value' in fieldDefsOrRef
        ? fieldDefsOrRef.value
        : fieldDefsOrRef
    return Array.isArray(raw) ? raw : []
  }

  function resolveFilters() {
    return typeof options.getFilters === 'function' ? options.getFilters() : options.filters
  }

  function buildDefaults() {
    return createDefaultFilterSettings(resolveDefs())
  }

  function loadSettings() {
    const defaults = buildDefaults()
    if (!persistEnabled) return JSON.parse(JSON.stringify(defaults))
    try {
      const raw = localStorage.getItem(STORAGE_PREFIX + storageKey)
      if (raw) {
        return mergeFilterSettings(defaults, JSON.parse(raw))
      }
    } catch {
      /* 损坏则回退默认 */
    }
    return JSON.parse(JSON.stringify(defaults))
  }

  const filterSettings = ref(loadSettings())
  const filterSettingOpen = ref(false)
  const defaultFilterSettings = computed(() => buildDefaults())

  const visibleFilterKeys = computed(() => getVisibleFilterKeys(filterSettings.value))
  const visibleFilterCount = computed(() => visibleFilterKeys.value.length)

  // 元数据变更时重新合并（例如异步字典导致 defs 后到）
  watch(
    () =>
      resolveDefs()
        .map((f) => `${f.key}:${f.defaultVisible === false ? 0 : 1}`)
        .join('|'),
    () => {
      filterSettings.value = mergeFilterSettings(buildDefaults(), filterSettings.value)
    },
  )

  watch(
    filterSettings,
    (value) => {
      if (!persistEnabled) return
      try {
        localStorage.setItem(STORAGE_PREFIX + storageKey, JSON.stringify(value))
      } catch {
        /* ignore quota */
      }
    },
    { deep: true },
  )

  /** 弹窗确定：写入设置并清空隐藏字段值 */
  function applyFilterSettings(next) {
    filterSettings.value = mergeFilterSettings(buildDefaults(), next)
    const filters = resolveFilters()
    if (filters) {
      clearHiddenFilterValues(filters, filterSettings.value, resolveDefs())
    }
  }

  function openFilterSetting() {
    filterSettingOpen.value = true
  }

  return {
    filterSettings,
    filterSettingOpen,
    defaultFilterSettings,
    visibleFilterKeys,
    visibleFilterCount,
    applyFilterSettings,
    openFilterSetting,
  }
}
