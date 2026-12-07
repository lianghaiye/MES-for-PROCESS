<template>
  <div ref="rootRef" class="master-detail-split">
    <div class="master-pane" :style="paneStyle">
      <slot name="master" />
    </div>
    <div
      class="split-resizer"
      :class="{ 'is-dragging': dragging }"
      role="separator"
      aria-orientation="vertical"
      title="拖拽调整宽度"
      @mousedown="onMouseDown"
    />
    <div class="detail-pane">
      <slot name="detail" />
    </div>
  </div>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'

const props = defineProps({
  storageKey: { type: String, required: true },
  defaultWidth: { type: Number, default: 260 },
  minWidth: { type: Number, default: 220 },
  minDetailWidth: { type: Number, default: 420 },
})

const rootRef = ref(null)
const width = ref(props.defaultWidth)
const dragging = ref(false)

const paneStyle = computed(() => ({
  width: `${width.value}px`,
  flexBasis: `${width.value}px`,
}))

function storageName() {
  return `master-detail-width:${props.storageKey}`
}

function readWidth() {
  try {
    const n = Number(localStorage.getItem(storageName()))
    if (Number.isFinite(n) && n >= props.minWidth) return n
  } catch {
    /* ignore */
  }
  return props.defaultWidth
}

function clamp(next) {
  const rectW = rootRef.value?.getBoundingClientRect().width || 0
  const max =
    rectW > 0 ? Math.max(props.minWidth, rectW - props.minDetailWidth - 8) : props.defaultWidth
  return Math.round(Math.min(max, Math.max(props.minWidth, next)))
}

function onMouseMove(e) {
  if (!dragging.value || !rootRef.value) return
  const left = rootRef.value.getBoundingClientRect().left
  width.value = clamp(e.clientX - left)
}

function onMouseUp() {
  if (!dragging.value) return
  dragging.value = false
  document.body.style.cursor = ''
  document.body.style.userSelect = ''
  try {
    localStorage.setItem(storageName(), String(width.value))
  } catch {
    /* ignore */
  }
}

function onMouseDown(e) {
  if (e.button !== 0) return
  dragging.value = true
  document.body.style.cursor = 'col-resize'
  document.body.style.userSelect = 'none'
  e.preventDefault()
}

onMounted(() => {
  width.value = clamp(readWidth())
  document.addEventListener('mousemove', onMouseMove)
  document.addEventListener('mouseup', onMouseUp)
})

onBeforeUnmount(() => {
  document.removeEventListener('mousemove', onMouseMove)
  document.removeEventListener('mouseup', onMouseUp)
  document.body.style.cursor = ''
  document.body.style.userSelect = ''
})
</script>

<script>
export default { name: 'MasterDetailSplit' }
</script>

<style lang="less" scoped>
.master-detail-split {
  display: flex;
  align-items: stretch;
  gap: 0 !important;
  min-width: 0;
}

.master-pane {
  flex: 0 0 auto;
  min-width: 0;
  height: 100%;
  display: flex;
  flex-direction: column;
}

.split-resizer {
  flex: 0 0 8px;
  cursor: col-resize;
  position: relative;
  z-index: 2;

  &::before {
    content: '';
    position: absolute;
    top: 8px;
    bottom: 8px;
    left: 3px;
    width: 2px;
    border-radius: 1px;
    background: transparent;
    transition: background 0.15s;
  }

  &:hover::before,
  &.is-dragging::before {
    background: #307068;
  }
}

.detail-pane {
  flex: 1;
  min-width: 0;
  height: 100%;
  display: flex;
  flex-direction: column;
}

@media (max-width: 960px) {
  .master-detail-split {
    flex-direction: column;
    height: auto !important;
  }

  .split-resizer {
    display: none;
  }

  .master-pane {
    width: 100% !important;
    flex-basis: auto !important;
    height: auto;
    max-height: 360px;
  }

  .detail-pane {
    height: auto;
  }
}
</style>
