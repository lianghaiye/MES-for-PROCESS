<template>
  <div
    class="list-filter-bar"
    :class="{
      'is-collapsed': !expanded && collapsible,
      'is-compact': collapsible && effectiveCount < 10,
    }"
  >
    <div ref="fieldsEl" class="list-filter-fields">
      <slot />
      <div class="list-filter-actions-cell">
        <a-button type="primary" size="small" @click="emit('search')">
          <SearchOutlined />
          {{ searchText }}
        </a-button>
        <a-button size="small" @click="emit('reset')">
          <ReloadOutlined />
          {{ resetText }}
        </a-button>
        <!-- 条件设置：弹窗内自定义显隐/排序，入口固定在查询/重置旁 -->
        <a-button
          v-if="showFilterSetting"
          type="link"
          size="small"
          class="list-filter-setting"
          title="条件设置"
          @click="emit('open-filter-setting')"
        >
          <SettingOutlined />
        </a-button>
        <a-button
          v-if="collapsible"
          type="link"
          size="small"
          class="list-filter-toggle"
          @click="expanded = !expanded"
        >
          {{ expanded ? '收起' : '展开' }}
          <UpOutlined v-if="expanded" />
          <DownOutlined v-else />
        </a-button>
      </div>
    </div>
    <div v-if="$slots.toolbar" class="list-filter-toolbar">
      <slot name="toolbar" />
    </div>
  </div>
</template>

<script>
export default { name: 'ListFilterBar' }
</script>

<script setup>
import { computed, nextTick, onMounted, onUpdated, ref } from 'vue'
import {
  SearchOutlined,
  ReloadOutlined,
  UpOutlined,
  DownOutlined,
  SettingOutlined,
} from '@ant-design/icons-vue'

const props = defineProps({
  /**
   * 条件数 ≥ 该值时显示展开/收起。
   * 默认 5：收起态最多展示 4 个，第 5 个起默认隐藏；≥10 时收起态最多展示 9 个。
   */
  collapseCount: { type: Number, default: 5 },
  searchText: { type: String, default: '查询' },
  resetText: { type: String, default: '重置' },
  /** 若已知字段数可传入，避免依赖 DOM 计数；自定义条件时传「可见条件数」 */
  fieldCount: { type: Number, default: null },
  /** 是否显示「条件设置」入口（弹窗自定义显隐/排序） */
  showFilterSetting: { type: Boolean, default: false },
})

const emit = defineEmits(['search', 'reset', 'open-filter-setting'])

const fieldsEl = ref(null)
const measuredCount = ref(0)
const expanded = ref(false)

function measureFields() {
  const root = fieldsEl.value
  if (!root) return
  // ListFilterFields 使用 display:contents 时，条件在 .list-filter-fields-inner 内
  const nodes = Array.from(
    root.querySelectorAll(
      ':scope > .ant-form-item, :scope > .list-filter-item, :scope > .list-filter-fields-inner > .ant-form-item, :scope > .list-filter-fields-inner > .list-filter-item',
    ),
  )
  measuredCount.value = nodes.length
}

onMounted(() => nextTick(measureFields))
onUpdated(() => nextTick(measureFields))

const effectiveCount = computed(() =>
  props.fieldCount != null ? props.fieldCount : measuredCount.value,
)
/** ≥ collapseCount（默认 5）才出现展开/收起；默认收起 */
const collapsible = computed(() => effectiveCount.value >= props.collapseCount)
</script>

<style lang="less">
/* 全局：列表筛选一行 5 个；按钮固定第二行末尾并右对齐 */
/* 条件节点：直挂 或 ListFilterFields(display:contents) 内层 */
@filter-field: ~'> .ant-form-item, > .list-filter-item, > .list-filter-fields-inner > .ant-form-item, > .list-filter-fields-inner > .list-filter-item';

.list-filter-bar {
  width: 100%;
}

.list-filter-fields {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 8px 12px;
  width: 100%;

  @{filter-field} {
    width: 100%;
    max-width: 100%;
    min-width: 0;
    margin-bottom: 0;
    margin-inline-end: 0;
    box-sizing: border-box;
    overflow: hidden;
  }

  @{filter-field} {
    .ant-form-item-row {
      width: 100%;
      max-width: 100%;
      flex-wrap: nowrap;
    }

    /* 四字标签在 14px 密度约需 80px，过窄会溢出盖住相邻控件 */
    .ant-form-item-label {
      flex: 0 0 80px !important;
      width: 80px !important;
      max-width: 80px !important;
      text-align: right !important;
      padding-inline-end: 0 !important;
      overflow: hidden;

      > label {
        justify-content: flex-end !important;
        width: 100%;
        overflow: hidden;
        text-overflow: ellipsis;

        &::after {
          margin-inline: 2px 4px !important;
        }
      }
    }

    .ant-form-item-control {
      flex: 1 1 0 !important;
      min-width: 0 !important;
      max-width: none !important;
    }

    .ant-form-item-control-input,
    .ant-form-item-control-input-content {
      width: 100%;
      max-width: 100%;
    }

    .ant-input,
    .ant-input-affix-wrapper,
    .ant-select,
    .ant-picker,
    .ant-input-number,
    .ant-input-group {
      width: 100% !important;
      max-width: 100% !important;
    }
  }

  > .list-filter-actions-cell {
    grid-column: 5;
    grid-row: auto;
    display: flex;
    align-items: center;
    justify-content: flex-end;
    flex-wrap: nowrap;
    gap: 8px;
    align-self: end;
    min-height: 32px;
    width: 100%;
  }
}

/* ≥10 收起：按钮在第二行末尾 */
.list-filter-bar.is-collapsed:not(.is-compact) .list-filter-fields > .list-filter-actions-cell {
  grid-row: 2;
}

/* 5～9 收起：按钮在第一行末尾 */
.list-filter-bar.is-collapsed.is-compact .list-filter-fields > .list-filter-actions-cell {
  grid-row: 1;
}

.list-filter-bar.is-collapsed:not(.is-compact) .list-filter-fields {
  > .ant-form-item:nth-child(n + 10),
  > .list-filter-item:nth-child(n + 10),
  > .list-filter-fields-inner > .ant-form-item:nth-child(n + 10),
  > .list-filter-fields-inner > .list-filter-item:nth-child(n + 10) {
    display: none !important;
  }
}

.list-filter-bar.is-collapsed.is-compact .list-filter-fields {
  > .ant-form-item:nth-child(n + 5),
  > .list-filter-item:nth-child(n + 5),
  > .list-filter-fields-inner > .ant-form-item:nth-child(n + 5),
  > .list-filter-fields-inner > .list-filter-item:nth-child(n + 5) {
    display: none !important;
  }
}

.list-filter-toolbar {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 8px;
}

.list-filter-toggle,
.list-filter-setting {
  padding-inline: 4px !important;
  height: auto !important;
  line-height: 1.2 !important;
  display: inline-flex !important;
  align-items: center;
  gap: 2px;
}

@media (max-width: 1199px) {
  .list-filter-fields {
    grid-template-columns: repeat(3, minmax(0, 1fr));

    > .list-filter-actions-cell {
      grid-column: 3;
      grid-row: auto;
    }
  }

  .list-filter-bar.is-collapsed .list-filter-fields > .list-filter-actions-cell,
  .list-filter-bar.is-collapsed.is-compact .list-filter-fields > .list-filter-actions-cell {
    grid-row: 2;
  }

  .list-filter-bar.is-collapsed .list-filter-fields {
    > .ant-form-item:nth-child(n + 6),
    > .list-filter-item:nth-child(n + 6),
    > .list-filter-fields-inner > .ant-form-item:nth-child(n + 6),
    > .list-filter-fields-inner > .list-filter-item:nth-child(n + 6) {
      display: none !important;
    }
  }
}

@media (max-width: 767px) {
  .list-filter-fields {
    grid-template-columns: repeat(1, minmax(0, 1fr));

    > .list-filter-actions-cell {
      grid-column: 1;
      grid-row: auto;
      justify-content: flex-end;
    }
  }
}
</style>
