import { ref } from 'vue'
import { message } from 'ant-design-vue'

/**
 * 列表页默认视图：当前切换与下次进入默认分开存。
 * @param {string} storageKey localStorage key
 * @param {{ modes?: string[], labels?: Record<string, string>, fallback?: string }} [options]
 */
export function useListDefaultView(storageKey, options = {}) {
  const modes = options.modes || ['split', 'table']
  const labels = options.labels || {
    split: '主从视图',
    table: '列表视图',
  }
  const fallback =
    options.fallback && modes.includes(options.fallback) ? options.fallback : modes[0]

  function normalizeMode(mode) {
    return modes.includes(mode) ? mode : fallback
  }

  function loadDefaultMode() {
    try {
      const raw = localStorage.getItem(storageKey)
      if (raw && modes.includes(raw)) return raw
    } catch {
      /* ignore */
    }
    return fallback
  }

  const defaultMode = ref(loadDefaultMode())
  const currentMode = ref(defaultMode.value)
  const popoverOpen = ref(false)

  function setCurrentMode(mode) {
    const next = normalizeMode(mode)
    if (currentMode.value === next) return
    currentMode.value = next
  }

  function setDefaultMode(mode) {
    const next = normalizeMode(mode)
    defaultMode.value = next
    try {
      localStorage.setItem(storageKey, next)
    } catch {
      /* ignore */
    }
    message.success(`已设默认：${labels[next] || next}`)
    popoverOpen.value = false
  }

  function onDefaultChange(e) {
    setDefaultMode(e?.target?.value ?? e)
  }

  return {
    modes,
    labels,
    currentMode,
    defaultMode,
    popoverOpen,
    setCurrentMode,
    setDefaultMode,
    onDefaultChange,
    normalizeMode,
  }
}
