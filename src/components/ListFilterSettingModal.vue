<template>
  <a-modal
    :open="open"
    :title="title"
    :width="520"
    :mask-closable="false"
    destroy-on-close
    @cancel="handleCancel"
  >
    <a-alert v-if="hint" type="info" :message="hint" show-icon class="setting-hint" />
    <a-table
      class="setting-drag-table"
      :columns="columns"
      :data-source="localSettings"
      :custom-row="customRow"
      row-key="key"
      size="small"
      :pagination="false"
    >
      <template #bodyCell="{ column, record }">
        <template v-if="column.key === 'visible'">
          <a-checkbox
            :checked="!record.hidden"
            @update:checked="(checked) => onVisibleChange(record, checked)"
          />
        </template>
        <template v-else-if="column.key === 'sort'">
          <!-- 整行可拖；把手仅作视觉提示 -->
          <span class="drag-handle" title="拖拽排序">
            <HolderOutlined />
          </span>
        </template>
      </template>
    </a-table>
    <template #footer>
      <a-space>
        <a-button @click="resetDefault">恢复默认</a-button>
        <a-button @click="handleCancel">取消</a-button>
        <a-button type="primary" @click="apply">确定</a-button>
      </a-space>
    </template>
  </a-modal>
</template>

<script setup>
import { ref, watch } from 'vue'
import { message } from 'ant-design-vue'
import { HolderOutlined } from '@ant-design/icons-vue'
import { useTableRowDragSort } from '@/composables/useTableRowDragSort'

const props = defineProps({
  open: Boolean,
  /** 当前已生效的配置 */
  settings: { type: Array, default: () => [] },
  /** 恢复默认用的元数据默认配置 */
  defaultSettings: { type: Array, default: () => [] },
  title: { type: String, default: '条件设置' },
  hint: {
    type: String,
    default: '可勾选显示条件，拖拽行调整顺序；确定后生效。至少保留 1 个可见条件。',
  },
})

const emit = defineEmits(['update:open', 'apply'])

const localSettings = ref([])
const { customRow } = useTableRowDragSort(localSettings)

const columns = [
  { title: '拖拽', key: 'sort', width: 56, align: 'center' },
  { title: '条件名称', dataIndex: 'title', ellipsis: true },
  { title: '显示', key: 'visible', width: 72, align: 'center' },
]

watch(
  () => props.open,
  (visible) => {
    if (visible) {
      localSettings.value = JSON.parse(JSON.stringify(props.settings || [])).sort(
        (a, b) => a.order - b.order,
      )
    }
  },
)

function onVisibleChange(record, checked) {
  record.hidden = !checked
}

function resetDefault() {
  localSettings.value = JSON.parse(JSON.stringify(props.defaultSettings || []))
}

function handleCancel() {
  emit('update:open', false)
}

/** 确定：至少 1 个可见，再回传给页面写入 */
function apply() {
  const visibleCount = localSettings.value.filter((s) => !s.hidden).length
  if (visibleCount < 1) {
    message.warning('至少保留 1 个可见条件')
    return
  }
  localSettings.value.forEach((c, i) => {
    c.order = i
  })
  emit('apply', JSON.parse(JSON.stringify(localSettings.value)))
  emit('update:open', false)
}
</script>

<style scoped>
.setting-hint {
  margin-bottom: 12px;
}

.drag-handle {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: rgba(0, 0, 0, 0.45);
  cursor: grab;
  user-select: none;
}

.drag-handle:active {
  cursor: grabbing;
}

.setting-drag-table :deep(.setting-row-dragging) {
  opacity: 0.55;
}

.setting-drag-table :deep(.setting-row-drag-over) > td {
  background: #e6f4ff !important;
}

.setting-drag-table :deep(tr[draggable='true']) {
  cursor: grab;
}
</style>
