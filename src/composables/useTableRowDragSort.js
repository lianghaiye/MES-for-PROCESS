import { ref } from 'vue'

/**
 * a-table 行拖拽排序（HTML5 DnD，对齐质检模板字段表）。
 * @param {import('vue').Ref<Array>} listRef 可变的行数组 ref
 * @param {object} [options]
 * @param {(item: object, index: number) => void} [options.afterReorder] 重排后回调（如重写 order）
 */
export function useTableRowDragSort(listRef, options = {}) {
  const dragIndex = ref(null)
  const dragOverIndex = ref(null)

  function rewriteOrder() {
    const list = listRef.value
    if (!Array.isArray(list)) return
    list.forEach((item, i) => {
      if (item && typeof item === 'object') item.order = i
    })
    options.afterReorder?.(list)
  }

  function onDragStart(index, e) {
    dragIndex.value = index
    e.dataTransfer.effectAllowed = 'move'
    // 部分浏览器要求 setData 才能启动拖拽
    e.dataTransfer.setData('text/plain', String(index))
  }

  function onDragOver(index, e) {
    if (dragIndex.value == null) return
    e.preventDefault()
    e.dataTransfer.dropEffect = 'move'
    dragOverIndex.value = index
  }

  function onDragLeave(index) {
    if (dragOverIndex.value === index) dragOverIndex.value = null
  }

  function onDrop(index, e) {
    e.preventDefault()
    const from = dragIndex.value
    dragOverIndex.value = null
    dragIndex.value = null
    if (from == null || from === index) return
    const list = listRef.value
    if (!Array.isArray(list)) return
    const [item] = list.splice(from, 1)
    list.splice(index, 0, item)
    rewriteOrder()
  }

  function onDragEnd() {
    dragIndex.value = null
    dragOverIndex.value = null
  }

  /** 传给 a-table 的 customRow */
  function customRow(_record, index) {
    return {
      draggable: true,
      class: {
        'setting-row-dragging': dragIndex.value === index,
        'setting-row-drag-over': dragOverIndex.value === index && dragIndex.value !== index,
      },
      onDragstart: (e) => onDragStart(index, e),
      onDragover: (e) => onDragOver(index, e),
      onDragleave: () => onDragLeave(index),
      onDrop: (e) => onDrop(index, e),
      onDragend: onDragEnd,
    }
  }

  return {
    customRow,
    dragIndex,
    dragOverIndex,
  }
}
