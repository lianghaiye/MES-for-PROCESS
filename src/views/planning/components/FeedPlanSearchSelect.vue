<template>
  <a-select
    :value="modelValue || undefined"
    show-search
    allow-clear
    size="small"
    :placeholder="placeholder"
    :disabled="disabled"
    style="width: 100%"
    :filter-option="false"
    :options="displayOptions"
    :dropdown-match-select-width="280"
    :open="dropdownOpen"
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

  <FormulaSelectModal
    v-model:open="pickerOpen"
    :selected-id="modelValue"
    :item-id="itemId"
    :active-only="activeOnly"
    :include-ids="includeIds"
    @confirm="onPickerConfirm"
  />
</template>

<script setup>
import { computed, ref } from 'vue'
import FormulaSelectModal from '@/views/product-process/components/FormulaSelectModal.vue'

const props = defineProps({
  modelValue: { type: String, default: '' },
  options: { type: Array, default: () => [] },
  placeholder: { type: String, default: '请选择' },
  disabled: { type: Boolean, default: false },
  title: { type: String, default: '选择配方' },
  /** 限定主产品（弹窗列表过滤） */
  itemId: { type: String, default: '' },
  activeOnly: { type: Boolean, default: true },
  includeIds: { type: Array, default: () => [] },
})

const emit = defineEmits(['update:modelValue', 'change'])

const DROPDOWN_LIMIT = 8
const searchKeyword = ref('')
const dropdownOpen = ref(false)
const pickerOpen = ref(false)

const displayOptions = computed(() => {
  const keyword = searchKeyword.value.trim().toLowerCase()
  const matched = keyword
    ? props.options.filter((row) =>
        String(row.label || '')
          .toLowerCase()
          .includes(keyword),
      )
    : props.options
  const sliced = keyword ? matched.slice(0, 50) : matched.slice(0, DROPDOWN_LIMIT)
  const options = sliced.map((row) => ({ value: row.value, label: row.label }))
  if (props.modelValue && !options.some((row) => row.value === props.modelValue)) {
    const current = props.options.find((row) => row.value === props.modelValue)
    if (current) options.unshift({ value: current.value, label: current.label })
  }
  return options
})

function onSearch(keyword) {
  searchKeyword.value = keyword || ''
}

function onDropdownVisibleChange(open) {
  dropdownOpen.value = open
  if (!open) searchKeyword.value = ''
}

function onSelectChange(value) {
  emit('update:modelValue', value || '')
  emit('change', value || '')
}

function openPicker() {
  if (props.disabled) return
  dropdownOpen.value = false
  pickerOpen.value = true
}

function onPickerConfirm(row) {
  const id = row?.id || ''
  if (!id) return
  emit('update:modelValue', id)
  emit('change', id)
}
</script>

<style lang="less" scoped>
.search-more-row {
  padding: 8px 12px;
  text-align: center;
  color: #307068;
  cursor: pointer;
  font-size: 13px;

  &:hover {
    background: #f5f5f5;
  }
}
</style>
