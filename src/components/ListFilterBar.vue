<template>
  <div
    class="list-filter-bar"
    :class="{
      'is-collapsed': !expanded && collapsible,
    }"
  >
    <div ref="fieldsEl" class="list-filter-fields">
      <template v-if="hasConfigurableFilters">
        <ListFilterFields :keys="visibleFilterKeys">
          <template v-for="key in fieldDefKeys" :key="key" #[key]>
            <slot :name="key" />
          </template>
        </ListFilterFields>
      </template>
      <slot v-else />
      <div class="list-filter-actions-cell">
        <a-button type="primary" size="small" @click="emit('search')">
          <SearchOutlined />
          {{ searchText }}
        </a-button>
        <a-button size="small" @click="emit('reset')">
          <ReloadOutlined />
          {{ resetText }}
        </a-button>
        <a-button
          v-if="effectiveShowFilterSetting"
          type="link"
          size="small"
          class="list-filter-setting"
          title="条件设置"
          @click="onOpenFilterSetting"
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
    <ListFilterSettingModal
      v-if="hasConfigurableFilters"
      v-model:open="filterSettingOpen"
      :settings="filterSettings"
      :default-settings="defaultFilterSettings"
      @apply="applyFilterSettings"
    />
  </div>
</template>

<script>
export default { name: 'ListFilterBar' }
</script>

<script setup>
import { computed, nextTick, onMounted, onUpdated, ref, useSlots } from 'vue'
import {
  SearchOutlined,
  ReloadOutlined,
  UpOutlined,
  DownOutlined,
  SettingOutlined,
} from '@ant-design/icons-vue'
import ListFilterFields from '@/components/ListFilterFields.vue'
import ListFilterSettingModal from '@/components/ListFilterSettingModal.vue'
import { useListFilterSettings } from '@/composables/useListFilterSettings'

const props = defineProps({
  /**
   * 条件数 > 该值时显示展开/收起。
   * 默认 4：收起态最多展示 4 个；展开后全显。
   */
  collapseCount: { type: Number, default: 4 },
  searchText: { type: String, default: '查询' },
  resetText: { type: String, default: '重置' },
  /** 若已知字段数可传入，避免依赖 DOM 计数；自定义条件时传「可见条件数」 */
  fieldCount: { type: Number, default: null },
  /** 是否显示「条件设置」入口（弹窗自定义显隐/排序） */
  showFilterSetting: { type: Boolean, default: false },
  /**
   * 传入后启用内置条件设置：按 fieldDefs + 同名插槽渲染，并挂载设置弹窗。
   * 例：storage-key="sales-order-list-filter-v1"
   */
  storageKey: { type: String, default: '' },
  /** 与 storageKey 配套：[{ key, label, clearTo? }] */
  fieldDefs: { type: Array, default: () => [] },
  /** 与 storageKey 配套：筛选项对象，隐藏条件时自动清空 */
  filters: { type: Object, default: null },
})

const emit = defineEmits(['search', 'reset', 'open-filter-setting'])

const slots = useSlots()
const fieldsEl = ref(null)
const measuredCount = ref(0)
const expanded = ref(false)

const hasConfigurableFilters = computed(
  () => !!(props.storageKey && Array.isArray(props.fieldDefs) && props.fieldDefs.length),
)

const fieldDefKeys = computed(() =>
  hasConfigurableFilters.value ? props.fieldDefs.map((d) => d.key).filter(Boolean) : [],
)

const fieldDefsRef = computed(() => props.fieldDefs || [])

const {
  filterSettings,
  filterSettingOpen,
  defaultFilterSettings,
  visibleFilterKeys,
  visibleFilterCount,
  applyFilterSettings,
  openFilterSetting,
} = useListFilterSettings(props.storageKey || 'list-filter-bar-unused', fieldDefsRef, {
  getFilters: () => props.filters || undefined,
})

const effectiveShowFilterSetting = computed(
  () => props.showFilterSetting || hasConfigurableFilters.value,
)

function onOpenFilterSetting() {
  if (hasConfigurableFilters.value) {
    openFilterSetting()
    return
  }
  emit('open-filter-setting')
}

function measureFields() {
  const root = fieldsEl.value
  if (!root) return
  const nodes = Array.from(
    root.querySelectorAll(
      ':scope > .ant-form-item, :scope > .list-filter-item, :scope > .list-filter-fields-inner > .ant-form-item, :scope > .list-filter-fields-inner > .list-filter-item',
    ),
  )
  measuredCount.value = nodes.length
}

onMounted(() => nextTick(measureFields))
onUpdated(() => nextTick(measureFields))

const effectiveCount = computed(() => {
  if (hasConfigurableFilters.value) return visibleFilterCount.value
  if (props.fieldCount != null) return props.fieldCount
  return measuredCount.value
})

/** 条件数超过收起上限才出现展开/收起；默认收起 */
const collapsible = computed(() => effectiveCount.value > props.collapseCount)

// 避免 unused（部分构建会提示 slots 未读）
void slots
</script>

<style lang="less">
/* 全局：列表筛选一行 5 个；收起默认只显 4 个，按钮钉在第一行末尾 */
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

    .ant-form-item-label {
      /* 6 字标签（如「调出位置类型」）需约 96px，避免首字被裁切 */
      flex: 0 0 96px !important;
      width: 96px !important;
      max-width: 96px !important;
      text-align: right !important;
      padding-inline-end: 0 !important;
      overflow: visible;

      > label {
        justify-content: flex-end !important;
        width: 100%;
        overflow: visible;
        white-space: nowrap;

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

.list-filter-bar.is-collapsed .list-filter-fields > .list-filter-actions-cell {
  grid-row: 1;
}

.list-filter-bar.is-collapsed .list-filter-fields {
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

  .list-filter-bar.is-collapsed .list-filter-fields > .list-filter-actions-cell {
    grid-row: 2;
  }

  .list-filter-bar.is-collapsed .list-filter-fields {
    > .ant-form-item:nth-child(n + 4),
    > .list-filter-item:nth-child(n + 4),
    > .list-filter-fields-inner > .ant-form-item:nth-child(n + 4),
    > .list-filter-fields-inner > .list-filter-item:nth-child(n + 4) {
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
