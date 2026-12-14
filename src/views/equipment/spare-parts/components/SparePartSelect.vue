<template>
  <!-- 备件选择：默认多选；modeSingle 时单选；可开「选择更多」弹窗 -->
  <a-select
    :value="selectValue"
    :mode="modeSingle ? undefined : 'multiple'"
    allow-clear
    show-search
    :size="size"
    :placeholder="placeholder"
    :disabled="disabled"
    style="width: 100%"
    :filter-option="false"
    :options="displayOptions"
    :max-tag-count="maxTagCount"
    @search="onSearch"
    @dropdown-visible-change="onDropdownVisibleChange"
    @change="onSelectChange"
  >
    <template v-if="showMore && !disabled" #dropdownRender="{ menuNode: menu }">
      <div>
        <component :is="menu" />
        <a-divider style="margin: 4px 0" />
        <div class="search-more-row" @mousedown.prevent @click="openPicker">选择更多</div>
      </div>
    </template>
  </a-select>

  <SelectSparePartModal
    v-if="showMore"
    v-model:open="pickerOpen"
    :selected-ids="extraIds"
    :single="modeSingle"
    @confirm="onPickedFromModal"
  />
</template>

<script>
export default { name: 'SparePartSelect' }
</script>

<script setup>
import { computed, ref } from 'vue'
import {
  equipmentSparePartState,
  getEquipmentSparePartById,
  listEnabledSparePartOptions,
} from '@/store/equipmentSparePartStore'
import { formatSparePartLabel } from '@/mock/equipmentSpareParts'
import SelectSparePartModal from './SelectSparePartModal.vue'

const QUICK_LIMIT = 8
const SEARCH_LIMIT = 50

const props = defineProps({
  /** 多选：id[]；单选：仍建议传 id[]（0~1 项） */
  modelValue: { type: [Array, String], default: () => [] },
  placeholder: { type: String, default: '请选择备件' },
  size: { type: String, default: 'small' },
  disabled: { type: Boolean, default: false },
  /** true = 单选 */
  modeSingle: { type: Boolean, default: false },
  /** 下拉底部「选择更多」 */
  showMore: { type: Boolean, default: false },
  maxTagCount: { type: [Number, String], default: 2 },
})
const emit = defineEmits(['update:modelValue', 'change'])

const pickerOpen = ref(false)
const searchKeyword = ref('')

const extraIds = computed(() => {
  if (Array.isArray(props.modelValue)) return props.modelValue.filter(Boolean)
  return props.modelValue ? [props.modelValue] : []
})

const selectValue = computed(() => {
  if (props.modeSingle) {
    return extraIds.value[0] || undefined
  }
  return extraIds.value
})

const allOptions = computed(() => {
  void equipmentSparePartState.parts.length
  return listEnabledSparePartOptions(extraIds.value)
})

function optionMatches(opt, kw) {
  const part = opt.part
  const blob = [opt.label, part?.code, part?.name, part?.spec, part?.material, part?.category]
    .filter(Boolean)
    .join(' ')
    .toLowerCase()
  return blob.includes(kw)
}

const displayOptions = computed(() => {
  const kw = searchKeyword.value.trim().toLowerCase()
  let list = allOptions.value
  if (kw) list = list.filter((opt) => optionMatches(opt, kw))
  let sliced = list
  if (kw) sliced = list.slice(0, SEARCH_LIMIT)
  else if (props.showMore) sliced = list.slice(0, QUICK_LIMIT)
  const ensure = []
  extraIds.value.forEach((id) => {
    if (sliced.some((opt) => opt.value === id)) return
    const hit = allOptions.value.find((opt) => opt.value === id)
    if (hit) {
      ensure.push(hit)
      return
    }
    const part = getEquipmentSparePartById(id)
    if (part) ensure.push({ value: part.id, label: formatSparePartLabel(part), part })
  })
  return [...ensure, ...sliced]
})

function onSearch(keyword) {
  searchKeyword.value = keyword
}

function onDropdownVisibleChange(visible) {
  if (!visible) searchKeyword.value = ''
}

function emitIds(ids) {
  const next = Array.isArray(ids) ? ids.filter(Boolean) : []
  emit('update:modelValue', next)
  emit('change', next)
}

function onSelectChange(v) {
  if (props.modeSingle) {
    emitIds(v ? [v] : [])
    return
  }
  emitIds(v || [])
}

function openPicker() {
  if (props.disabled) return
  pickerOpen.value = true
}

function onPickedFromModal(ids) {
  if (props.modeSingle) {
    emitIds(ids?.length ? [ids[0]] : [])
    return
  }
  emitIds(ids || [])
}
</script>

<style lang="less" scoped>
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
