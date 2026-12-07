import { isRef, ref, unref, watch } from 'vue'
import { message } from 'ant-design-vue'

/**
 * 单据视图 / 明细视图切换（对齐发货、销售订单列表）
 * @param {string|import('vue').Ref<string>|import('vue').ComputedRef<string>} storageKey
 * @param {'order'|'line'} [defaultMode='order']
 */
export function useDocLineListView(storageKey, defaultMode = 'order') {
  function resolveKey() {
    return String(unref(storageKey) || '')
  }

  function normalize(mode) {
    return mode === 'line' || mode === 'order' ? mode : defaultMode
  }

  function loadDefault(key = resolveKey()) {
    if (!key) return defaultMode
    try {
      const raw = localStorage.getItem(key)
      if (raw === 'order' || raw === 'line') return raw
    } catch {
      /* ignore */
    }
    return defaultMode
  }

  const defaultListViewMode = ref(loadDefault())
  const listViewMode = ref(defaultListViewMode.value)
  const defaultViewPopoverOpen = ref(false)

  if (isRef(storageKey)) {
    watch(
      storageKey,
      (key) => {
        const mode = loadDefault(String(key || ''))
        defaultListViewMode.value = mode
        listViewMode.value = mode
      },
      { flush: 'sync' },
    )
  }

  function onDefaultListViewChange(e) {
    const mode = normalize(e?.target?.value)
    defaultListViewMode.value = mode
    const key = resolveKey()
    if (key) {
      try {
        localStorage.setItem(key, mode)
      } catch {
        /* ignore */
      }
    }
    message.success(mode === 'line' ? '已设默认：明细视图' : '已设默认：单据视图')
    defaultViewPopoverOpen.value = false
  }

  function bindResetOnModeChange(onChange) {
    watch(listViewMode, () => {
      onChange?.(listViewMode.value)
    })
  }

  return {
    listViewMode,
    defaultListViewMode,
    defaultViewPopoverOpen,
    onDefaultListViewChange,
    bindResetOnModeChange,
  }
}
