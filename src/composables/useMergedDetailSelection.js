import { computed } from 'vue'

/**
 * 计算当前页「同组连续行」的 rowSpan：首行 = 组内行数，其余为 0。
 * @param {Array} pagedRows 当前页明细行
 * @param {(row: object) => string} getGroupId 单据分组 id（如 reqId / orderId）
 */
export function buildDetailRowSpans(pagedRows, getGroupId) {
  const list = pagedRows || []
  const spans = new Array(list.length).fill(1)
  let i = 0
  while (i < list.length) {
    let j = i + 1
    while (j < list.length && getGroupId(list[j]) === getGroupId(list[i])) j += 1
    spans[i] = j - i
    for (let k = i + 1; k < j; k += 1) spans[k] = 0
    i = j
  }
  return spans
}

/**
 * 明细视图勾选：同单据多行合并为一个勾选框，勾选/取消整组联动。
 *
 * @param {object} options
 * @param {import('vue').Ref<string[]>} options.selectedKeysRef 勾选的明细 rowKey 列表
 * @param {import('vue').ComputedRef|import('vue').Ref} options.pagedRows 当前页行
 * @param {import('vue').ComputedRef|import('vue').Ref} options.allRows 全量明细行（用于跨页组内 key 展开）
 * @param {(row: object) => string} options.getGroupId
 * @param {(row: object) => string} [options.getRowKey]
 * @param {(row: object) => object} [options.getCheckboxProps]
 */
export function useMergedDetailSelection({
  selectedKeysRef,
  pagedRows,
  allRows,
  getGroupId,
  getRowKey = (row) => row.rowKey,
  getCheckboxProps,
}) {
  const detailRowSpans = computed(() => buildDetailRowSpans(pagedRows.value || [], getGroupId))

  /** 某单据下全部明细 rowKey */
  function groupKeysOf(groupId) {
    const id = String(groupId ?? '')
    return (allRows.value || [])
      .filter((row) => String(getGroupId(row) ?? '') === id)
      .map((row) => getRowKey(row))
  }

  function findRowByKey(key) {
    return (allRows.value || []).find((row) => getRowKey(row) === key)
  }

  /**
   * 将 onChange 得到的 keys 按「整组联动」校正：
   * 新增任一行 → 勾上同组全部；取消任一行 → 取消同组全部。
   */
  function syncGroupKeys(incomingKeys) {
    const prev = new Set(selectedKeysRef.value || [])
    const incoming = Array.isArray(incomingKeys) ? incomingKeys : []
    const incomingSet = new Set(incoming)
    const added = incoming.filter((k) => !prev.has(k))
    const removed = [...prev].filter((k) => !incomingSet.has(k))
    const result = new Set(incoming)
    added.forEach((k) => {
      const row = findRowByKey(k)
      if (!row) return
      groupKeysOf(getGroupId(row)).forEach((gk) => result.add(gk))
    })
    removed.forEach((k) => {
      const row = findRowByKey(k)
      if (!row) return
      groupKeysOf(getGroupId(row)).forEach((gk) => result.delete(gk))
    })
    selectedKeysRef.value = [...result]
  }

  const detailRowSelection = computed(() => ({
    fixed: true,
    selectedRowKeys: selectedKeysRef.value,
    onChange: (keys) => {
      syncGroupKeys(keys)
    },
    // 勾选列与单据级字段一样合并单元格：多明细只显示一个勾选框
    renderCell: (checked, record, index, originNode) => {
      const span = detailRowSpans.value[index] ?? 1
      if (span === 0) {
        return { props: { rowSpan: 0 }, children: null }
      }
      return {
        props: { rowSpan: span, style: { verticalAlign: 'middle' } },
        children: originNode,
      }
    },
    getCheckboxProps: typeof getCheckboxProps === 'function' ? getCheckboxProps : undefined,
  }))

  return { detailRowSpans, detailRowSelection }
}
