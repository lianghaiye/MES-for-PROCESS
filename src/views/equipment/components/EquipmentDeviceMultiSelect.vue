<template>
  <div class="eq-device-multi" :class="{ 'is-compact': compact }">
    <a-select
      :value="modelValue"
      mode="multiple"
      show-search
      allow-clear
      :size="size"
      :placeholder="placeholder"
      :disabled="disabled"
      class="eq-device-multi-select"
      style="width: 100%"
      :filter-option="false"
      :options="displayOptions"
      :max-tag-count="0"
      :max-tag-placeholder="countPlaceholder"
      option-filter-prop="label"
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
        <span class="tag-text" :title="opt.label">{{ opt.label }}</span>
      </a-tag>
    </div>
  </div>

  <SelectEquipmentDeviceModal
    v-model:open="pickerOpen"
    :title="pickerTitle"
    :selected-ids="modelValue"
    :exclude-scrapped="excludeScrapped"
    @confirm="onPickedFromModal"
  />
</template>

<script>
export default { name: 'EquipmentDeviceMultiSelect' }
</script>

<script setup>
/**
 * 适用设备多选：下拉边搜边选 + 「选择更多」弹窗
 * 已选结果展示在选择器下方（小标签，可点叉删除），避免撑高表单行
 */
import { computed, ref } from 'vue'
import { EQUIPMENT_STATUS } from '@/mock/equipmentSeed'
import { equipmentState, getDeviceById } from '@/store/equipmentStore'
import SelectEquipmentDeviceModal from './SelectEquipmentDeviceModal.vue'

const QUICK_LIMIT = 8
const SEARCH_LIMIT = 50

const props = defineProps({
  modelValue: { type: Array, default: () => [] },
  placeholder: { type: String, default: '搜索编码/名称，可多选；空=全部设备匹配方案' },
  size: { type: String, default: 'small' },
  disabled: { type: Boolean, default: false },
  /** 兼容旧用法；已选一律在下方标签展示 */
  compact: { type: Boolean, default: false },
  /** 有已选项时，选择框内显示「已选 N 台」 */
  countUnit: { type: String, default: '' },
  maxTagCount: { type: [Number, String], default: 3 },
  excludeScrapped: { type: Boolean, default: true },
  pickerTitle: { type: String, default: '选择适用设备' },
})

const emit = defineEmits(['update:modelValue', 'change'])

function countPlaceholder() {
  const n = (props.modelValue || []).length
  if (!props.countUnit || !n) return ''
  return `已选 ${n} ${props.countUnit}`
}

const pickerOpen = ref(false)
const searchKeyword = ref('')

const allOptions = computed(() => {
  void equipmentState.devices.length
  const selected = new Set(props.modelValue || [])
  return (equipmentState.devices || [])
    .filter((d) => {
      if (d.archived && !selected.has(d.id)) return false
      if (!props.excludeScrapped) return true
      if (d.status !== EQUIPMENT_STATUS.SCRAPPED) return true
      return selected.has(d.id)
    })
    .map((d) => ({
      value: d.id,
      label: `${d.code || ''} ${d.name || ''}`.trim() || d.id,
      code: d.code || '',
      name: d.name || '',
      category: d.category || '',
      status: d.status || '',
    }))
})

const selectedOptions = computed(() => {
  const map = new Map(allOptions.value.map((o) => [o.value, o]))
  return (props.modelValue || [])
    .map((id) => {
      if (map.has(id)) return map.get(id)
      const d = getDeviceById(id)
      if (!d) return null
      return {
        value: d.id,
        label: `${d.code || ''} ${d.name || ''}`.trim() || d.id,
      }
    })
    .filter(Boolean)
})

const displayOptions = computed(() => {
  const kw = searchKeyword.value.trim().toLowerCase()
  let list = allOptions.value
  if (kw) {
    list = list.filter((opt) => {
      const hay = `${opt.label} ${opt.code} ${opt.name} ${opt.category}`.toLowerCase()
      return hay.includes(kw)
    })
  }
  const sliced = kw ? list.slice(0, SEARCH_LIMIT) : list.slice(0, QUICK_LIMIT)
  const selected = props.modelValue || []
  const ensure = []
  selected.forEach((id) => {
    if (sliced.some((opt) => opt.value === id)) return
    const hit = allOptions.value.find((opt) => opt.value === id)
    if (hit) ensure.push(hit)
  })
  return [...ensure, ...sliced].map((opt) => ({ label: opt.label, value: opt.value }))
})

function emitIds(ids) {
  const next = Array.isArray(ids) ? ids.filter(Boolean) : []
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
  emitIds(nextValue)
}

function removeOne(id) {
  emitIds((props.modelValue || []).filter((x) => x !== id))
}

function openPicker() {
  if (props.disabled) return
  pickerOpen.value = true
}

function onPickedFromModal(ids) {
  emitIds(ids)
}
</script>

<style lang="less" scoped>
.eq-device-multi {
  width: 100%;
}

.eq-device-multi-select {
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
