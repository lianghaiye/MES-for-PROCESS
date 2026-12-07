<template>
  <div ref="footRef" class="line-table-foot">
    <div class="line-add-row">
      <a-button type="link" size="small" class="add-detail-link" @click="onAddLine">
        添加明细行
      </a-button>
    </div>
    <div class="line-summary-scroll">
      <table class="line-summary-table" :style="summaryTableStyle">
        <colgroup>
          <col v-for="col in columns" :key="col.key" :style="colWidthStyle(col)" />
        </colgroup>
        <tbody>
          <tr>
            <td
              v-for="(col, index) in columns"
              :key="col.key"
              :style="{ textAlign: col.align || 'left' }"
            >
              <slot name="cell" :column="col" :index="index" />
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>

<script setup>
import { computed, nextTick, ref } from 'vue'

const props = defineProps({
  columns: { type: Array, default: () => [] },
  scrollX: { type: Number, default: 900 },
})

const emit = defineEmits(['add-line'])

const footRef = ref(null)

const summaryTableStyle = computed(() => ({
  width: `${props.scrollX}px`,
  minWidth: `${props.scrollX}px`,
}))

function colWidthStyle(col) {
  if (col.width) return { width: `${col.width}px` }
  return {}
}

/** 优先真实纵向滚动层（编辑 Tab / 嵌入 body），勿误用未滚动的 .page-content */
function findScrollParent(el) {
  const preferred = el?.closest?.(
    '.edit-tab-body, .tab-scroll-body, .embedded-body, .ant-modal-body, .page-content',
  )
  if (preferred) {
    const style = getComputedStyle(preferred)
    if (
      /(auto|scroll|overlay)/.test(style.overflowY) ||
      preferred.scrollHeight > preferred.clientHeight
    ) {
      return preferred
    }
  }
  let node = el?.parentElement
  while (node && node !== document.body) {
    const style = getComputedStyle(node)
    const canScrollY = /(auto|scroll|overlay)/.test(style.overflowY)
    if (canScrollY && node.scrollHeight > node.clientHeight + 1) return node
    if (canScrollY) return node
    node = node.parentElement
  }
  return document.scrollingElement || document.documentElement
}

/**
 * 新增明细后：滚到最后一行 +「添加明细行」，保证新行落在可视区内
 */
function keepAddVisible() {
  const run = () => {
    const foot = footRef.value
    if (!foot) return
    const scroller = findScrollParent(foot)
    const panel = foot.previousElementSibling
    const lastRow = panel?.querySelector?.('.ant-table-tbody > tr:last-child')
    const target = lastRow || foot
    const sRect = scroller.getBoundingClientRect()
    const tRect = target.getBoundingClientRect()
    const fRect = foot.getBoundingClientRect()
    const bottomGap = 8
    // 保证页脚（含「添加明细行」）贴在滚动区底部内侧
    const needBottom = fRect.bottom - (sRect.bottom - bottomGap)
    // 若新行仍被裁在顶部以上（少见），再向下/上补偿
    const needTop = sRect.top + 8 - tRect.top
    let delta = 0
    if (needBottom > 1) delta = needBottom
    else if (needTop > 1) delta = -needTop
    else if (lastRow) {
      // sticky 页脚已贴底时，按行高继续跟滚，避免新行藏在吸底条后面
      const rowH = lastRow.getBoundingClientRect().height || 39
      const maxScroll = scroller.scrollHeight - scroller.clientHeight
      const remain = maxScroll - scroller.scrollTop
      if (remain > 2) delta = Math.min(rowH + 4, remain)
    }

    if (Math.abs(delta) > 1) {
      scroller.scrollBy({ top: delta, behavior: 'smooth' })
    }
  }
  nextTick(() => {
    requestAnimationFrame(() => {
      run()
      // 表格 DOM / sticky 重排后再跟一次
      setTimeout(run, 80)
      setTimeout(run, 200)
    })
  })
}

function onAddLine() {
  emit('add-line')
  keepAddVisible()
}

defineExpose({ keepAddVisible })
</script>

<script>
export default { name: 'InventoryLineTableFooter' }
</script>

<style lang="less" scoped>
.line-table-foot {
  /* 明细变长时吸底，滚动整页时「添加明细行」仍可见 */
  position: sticky;
  bottom: 0;
  z-index: 20;
  flex-shrink: 0;
  min-width: 0;
  width: 100%;
  border-top: 1px solid #f0f0f0;
  background: #fff;
  box-shadow: 0 -4px 12px rgba(0, 0, 0, 0.04);
}

.line-add-row {
  padding: 4px 12px;
  border-bottom: 1px dashed #f0f0f0;
  background: #fff;
}

.add-detail-link {
  padding: 0;
  height: auto;
}

.line-summary-scroll {
  width: 100%;
  min-width: 0;
  max-width: 100%;
  overflow-x: auto;
  overflow-y: hidden;
  background: #fafafa;
  -webkit-overflow-scrolling: touch;
  cursor: grab;
  touch-action: pan-x;

  &.is-dragging,
  &:active {
    cursor: grabbing;
  }
}

.line-summary-table {
  table-layout: fixed;
  border-collapse: collapse;
  font-size: 13px;
  font-weight: 600;

  td {
    padding: 8px 8px;
    border-right: 1px solid #f0f0f0;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;

    &:last-child {
      border-right: none;
    }
  }
}
</style>
