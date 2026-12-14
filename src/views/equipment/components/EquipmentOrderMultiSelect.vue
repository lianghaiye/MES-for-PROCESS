<template>
  <div class="eq-order-multi" :class="{ 'is-compact': compact }">
    <a-select
      :value="modelValue"
      mode="multiple"
      show-search
      allow-clear
      :size="size"
      :placeholder="placeholder"
      :disabled="disabled"
      class="eq-order-multi-select"
      style="width: 100%"
      :filter-option="false"
      :options="displayOptions"
      :max-tag-count="0"
      :max-tag-placeholder="countPlaceholder"
      @search="onSearch"
      @dropdown-visible-change="onDropdownVisibleChange"
      @change="onSelectChange"
    >
      <template #dropdownRender="{ menuNode: menu }">
        <div>
          <component :is="menu" />
          <template v-if="!disabled">
            <a-divider style="margin: 4px 0" />
            <div class="search-more-row" @mousedown.prevent @click="openPicker">选择更多</div>
          </template>
        </div>
      </template>
    </a-select>

    <div v-if="selectedOptions.length" class="selected-tags">
      <a-tag
        v-for="opt in selectedOptions"
        :key="opt.value"
        class="selected-tag"
        :closable="!disabled"
        @close.prevent="removeOne(opt.value)"
      >
        <span class="tag-text" :title="opt.label">{{ opt.shortLabel || opt.label }}</span>
      </a-tag>
    </div>
  </div>

  <SelectEquipmentOrderModal
    v-model:open="pickerOpen"
    :selected-keys="modelValue"
    @confirm="onPickedFromModal"
  />
</template>

<script>
export default { name: 'EquipmentOrderMultiSelect' }
</script>

<script setup>
/**
 * 关联工单多选：维修+保养，下拉边搜边选 + 「选择更多」
 * 已选结果展示在选择器下方（小标签，可点叉删除）
 */
import { computed, ref } from 'vue'
import {
  getEquipmentOrderOptionByKey,
  listEquipmentOrderOptions,
} from '@/utils/equipmentOrderOptions'
import SelectEquipmentOrderModal from './SelectEquipmentOrderModal.vue'

const QUICK_LIMIT = 8
const SEARCH_LIMIT = 50

const props = defineProps({
  modelValue: { type: Array, default: () => [] },
  placeholder: { type: String, default: '搜索工单号/设备，可多选' },
  size: { type: String, default: 'small' },
  disabled: { type: Boolean, default: false },
  compact: { type: Boolean, default: false },
  /** 有已选项时，选择框内显示「已选 N 单」 */
  countUnit: { type: String, default: '' },
  maxTagCount: { type: [Number, String], default: 2 },
})

const emit = defineEmits(['update:modelValue', 'change'])

function countPlaceholder() {
  const n = (props.modelValue || []).length
  if (!props.countUnit || !n) return ''
  return `已选 ${n} ${props.countUnit}`
}

const pickerOpen = ref(false)
const searchKeyword = ref('')

const allOptions = computed(() => listEquipmentOrderOptions())

const selectedOptions = computed(() =>
  (props.modelValue || [])
    .map((key) => {
      const hit =
        allOptions.value.find((opt) => opt.value === key) || getEquipmentOrderOptionByKey(key)
      if (!hit) return null
      return {
        value: hit.value,
        label: hit.label,
        shortLabel: `${hit.orderTypeLabel} ${hit.orderNo}`.trim(),
      }
    })
    .filter(Boolean),
)

const displayOptions = computed(() => {
  const kw = searchKeyword.value.trim().toLowerCase()
  let list = allOptions.value
  if (kw) {
    list = list.filter((opt) => {
      const hay = `${opt.label} ${opt.orderNo} ${opt.deviceText}`.toLowerCase()
      return hay.includes(kw)
    })
  }
  const sliced = kw ? list.slice(0, SEARCH_LIMIT) : list.slice(0, QUICK_LIMIT)
  const selected = props.modelValue || []
  const ensure = []
  selected.forEach((key) => {
    if (sliced.some((opt) => opt.value === key)) return
    const hit =
      allOptions.value.find((opt) => opt.value === key) || getEquipmentOrderOptionByKey(key)
    if (hit) ensure.push(hit)
  })
  return [...ensure, ...sliced].map((opt) => ({ label: opt.label, value: opt.value }))
})

function emitKeys(keys) {
  const next = Array.isArray(keys) ? keys.filter(Boolean) : []
  emit('update:modelValue', next)
  emit('change', next)
}

function onSearch(keyword) {
  searchKeyword.value = keyword
}

function onDropdownVisibleChange(visible) {
  if (!visible) searchKeyword.value = ''
}

function onSelectChange(nextValue) {
  emitKeys(nextValue)
}

function removeOne(key) {
  emitKeys((props.modelValue || []).filter((x) => x !== key))
}

function openPicker() {
  if (props.disabled) return
  pickerOpen.value = true
}

function onPickedFromModal(keys) {
  emitKeys(keys)
}
</script>

<style lang="less" scoped>
.eq-order-multi {
  width: 100%;
}

.eq-order-multi-select {
  width: 100%;

  :deep(.ant-select-selector) {
    height: 32px !important;
    min-height: 32px !important;
    padding-top: 0 !important;
    padding-bottom: 0 !important;
    align-items: center;
    overflow: hidden;
  }

  :deep(.ant-select-selection-overflow) {
    flex-wrap: nowrap;
    overflow: hidden;
  }

  :deep(.ant-select-selection-item) {
    display: none;
  }

  :deep(.ant-select-selection-placeholder),
  :deep(.ant-select-selection-search) {
    line-height: 30px;
  }
}

.selected-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 6px;
}

.selected-tag {
  display: inline-flex;
  align-items: center;
  max-width: 100%;
  margin: 0;
  padding: 0 6px;
  line-height: 22px;
  border-radius: 4px;
  background: #f5f5f5;
  border-color: #e5e6eb;
  color: #1f2329;

  .tag-text {
    display: inline-block;
    max-width: 220px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    vertical-align: bottom;
  }

  :deep(.anticon-close) {
    margin-inline-start: 4px;
    color: #86909c;

    &:hover {
      color: #1f2329;
    }
  }
}

.search-more-row {
  padding: 8px 12px;
  text-align: center;
  color: #1677ff;
  cursor: pointer;
  font-size: 13px;

  &:hover {
    background: #f5f5f5;
  }
}
</style>
