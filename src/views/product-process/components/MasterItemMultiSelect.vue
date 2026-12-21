<template>
  <a-select
    :value="selectValue"
    mode="multiple"
    show-search
    allow-clear
    size="small"
    :placeholder="placeholder"
    :disabled="disabled"
    style="width: 100%"
    :filter-option="false"
    :options="displayOptions"
    :max-tag-count="maxTagCount"
    :dropdown-match-select-width="360"
    :open="dropdownOpen"
    :get-popup-container="getPopupContainer"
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

  <SelectBomMaterialModal
    v-model:open="pickerOpen"
    :title="modalTitle"
    :multiple="true"
    hide-add-material
    :initial-selected-ids="selectValue"
    @selected="onPicked"
  />
</template>

<script setup>
import { computed, ref } from 'vue'
import { listDefaultOutputSelectOptions } from '@/utils/processDefaultOutputs'
import { buildBomSubItemPickerRows } from '@/utils/bomSubItemPicker'
import { productInfoState } from '@/store/productInfoStore'
import { materialInfoState } from '@/store/materialInfoStore'
import SelectBomMaterialModal from './SelectBomMaterialModal.vue'

const props = defineProps({
  modelValue: { type: Array, default: () => [] },
  placeholder: { type: String, default: '搜索编码/名称，可多选；或点选择更多' },
  disabled: { type: Boolean, default: false },
  maxTagCount: { type: Number, default: 4 },
  modalTitle: { type: String, default: '选择默认产出' },
})

const emit = defineEmits(['update:modelValue', 'change'])

const pickerOpen = ref(false)
const dropdownOpen = ref(false)
const searchKeyword = ref('')
const DROPDOWN_LIMIT = 8

const selectValue = computed(() =>
  Array.isArray(props.modelValue) ? props.modelValue.filter(Boolean) : [],
)

const catalogOptions = computed(() => {
  void productInfoState.products
  void materialInfoState.materials
  return listDefaultOutputSelectOptions()
})

const displayOptions = computed(() => {
  const keyword = searchKeyword.value.trim().toLowerCase()
  const matched = keyword
    ? catalogOptions.value.filter((option) =>
        String(option.label || '')
          .toLowerCase()
          .includes(keyword),
      )
    : catalogOptions.value
  const sliced = keyword ? matched.slice(0, 50) : matched.slice(0, DROPDOWN_LIMIT)
  const options = [...sliced]
  const seen = new Set(options.map((option) => option.value))
  selectValue.value.forEach((id) => {
    if (!id || seen.has(id)) return
    const current = catalogOptions.value.find((option) => option.value === id)
    options.unshift(current || { value: id, label: id })
    seen.add(id)
  })
  return options
})

function getPopupContainer() {
  return document.body
}

function emitValue(next) {
  const ids = Array.isArray(next) ? next.filter(Boolean) : []
  emit('update:modelValue', ids)
  emit('change', ids)
}

function onSearch(keyword) {
  searchKeyword.value = keyword || ''
}

function onDropdownVisibleChange(open) {
  dropdownOpen.value = open
  if (!open) searchKeyword.value = ''
}

function onSelectChange(ids) {
  emitValue(ids)
}

function openPicker() {
  if (props.disabled) return
  dropdownOpen.value = false
  pickerOpen.value = true
}

function onPicked(items) {
  const payload = Array.isArray(items) ? items : []
  const pickedIds = payload.map((row) => String(row?.id || '').trim()).filter(Boolean)
  const modalIds = new Set(
    buildBomSubItemPickerRows({ skipSubItemCount: true }).map((row) => String(row.itemId || '')),
  )
  const kept = selectValue.value.filter((id) => id && !modalIds.has(id) && !pickedIds.includes(id))
  const seen = new Set()
  const next = []
  ;[...pickedIds, ...kept].forEach((id) => {
    if (!id || seen.has(id)) return
    seen.add(id)
    next.push(id)
  })
  emitValue(next)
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
