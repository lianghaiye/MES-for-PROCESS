<template>
  <a-popover
    v-model:open="openProxy"
    trigger="click"
    placement="bottomRight"
    overlay-class-name="list-default-view-popover"
  >
    <template #title>默认视图设置</template>
    <template #content>
      <div class="default-view-setting">
        <div class="default-view-hint">下次进入本页时默认展示：</div>
        <a-radio-group :value="defaultMode" size="small" @change="onChange">
          <a-radio v-for="opt in options" :key="opt.value" :value="opt.value">
            {{ opt.label }}
          </a-radio>
        </a-radio-group>
      </div>
    </template>
    <a-tooltip :title="openProxy ? '' : '设置默认视图'">
      <a-button
        type="text"
        size="small"
        class="default-view-pin-btn"
        :class="{ 'is-pinned': defaultMode === currentMode }"
      >
        <PushpinOutlined />
      </a-button>
    </a-tooltip>
  </a-popover>
</template>

<script>
export default { name: 'ListDefaultViewPin' }
</script>

<script setup>
import { computed } from 'vue'
import { PushpinOutlined } from '@ant-design/icons-vue'

const props = defineProps({
  open: { type: Boolean, default: false },
  currentMode: { type: String, required: true },
  defaultMode: { type: String, required: true },
  /** @type {{ value: string, label: string }[]} */
  options: {
    type: Array,
    default: () => [
      { value: 'split', label: '主从视图' },
      { value: 'table', label: '列表视图' },
    ],
  },
})

const emit = defineEmits(['update:open', 'change'])

const openProxy = computed({
  get: () => props.open,
  set: (v) => emit('update:open', v),
})

function onChange(e) {
  emit('change', e)
}
</script>

<style lang="less" scoped>
.default-view-pin-btn {
  color: rgba(0, 0, 0, 0.45);

  &.is-pinned {
    color: #307068;
  }
}

.default-view-setting {
  min-width: 200px;

  .default-view-hint {
    margin-bottom: 8px;
    color: #4e5969;
    font-size: var(--fs-aux, 11px);
    line-height: 20px;
  }

  :deep(.ant-radio-wrapper) {
    margin-inline-end: 16px;
  }
}
</style>

<style lang="less">
.list-default-view-popover {
  .ant-popover-title {
    font-weight: 600;
  }
}
</style>
