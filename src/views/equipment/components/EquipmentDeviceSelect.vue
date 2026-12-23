<template>
  <a-select
    :value="modelValue || undefined"
    allow-clear
    show-search
    size="small"
    :placeholder="placeholder"
    :disabled="disabled"
    style="width: 100%"
    :filter-option="false"
    :options="displayOptions"
    @search="onSearch"
    @dropdown-visible-change="onDropdownVisibleChange"
    @change="onSelectChange"
  >
    <template v-if="!disabled" #dropdownRender="{ menuNode: menu }">
      <div>
        <component :is="menu" />
        <a-divider style="margin: 4px 0" />
        <div class="search-more-row" @mousedown.prevent @click="openPicker">选择更多</div>
      </div>
    </template>
  </a-select>

  <SelectEquipmentDeviceModal
    v-model:open="pickerOpen"
    :title="pickerTitle"
    :selected-ids="selectedIds"
    :exclude-ids="excludeIds"
    single
    @confirm="onPickedFromModal"
  />
</template>

<script>
export default { name: 'EquipmentDeviceSelect' }
</script>

<script setup>
/**
 * 设备单选：下拉边搜边选 + 「选择更多」弹窗
 */
import { computed, ref } from 'vue'
import { EQUIPMENT_STATUS } from '@/mock/equipmentSeed'
import { equipmentState, getDeviceById } from '@/store/equipmentStore'
import SelectEquipmentDeviceModal from './SelectEquipmentDeviceModal.vue'

const QUICK_LIMIT = 8
const SEARCH_LIMIT = 50

const props = defineProps({
  modelValue: { type: String, default: undefined },
  placeholder: { type: String, default: '搜索编码/名称，或点选择更多' },
  disabled: { type: Boolean, default: false },
  excludeIds: { type: Array, default: () => [] },
  pickerTitle: { type: String, default: '选择设备' },
})

const emit = defineEmits(['update:modelValue', 'change'])

const pickerOpen = ref(false)
const searchKeyword = ref('')

const selectedIds = computed(() => {
  const id = String(props.modelValue || '').trim()
  return id ? [id] : []
})

const allOptions = computed(() => {
  void equipmentState.devices.length
  const selected = new Set(selectedIds.value)
  const exclude = new Set((props.excludeIds || []).filter(Boolean))
  return (equipmentState.devices || [])
    .filter((d) => {
      if (exclude.has(d.id) && !selected.has(d.id)) return false
      if (d.archived && !selected.has(d.id)) return false
      if (d.status === EQUIPMENT_STATUS.SCRAPPED && !selected.has(d.id)) return false
      return true
    })
    .map((d) => ({
      value: d.id,
      label: `${d.code || ''} ${d.name || ''}`.trim() || d.id,
      code: d.code || '',
      name: d.name || '',
      category: d.category || '',
    }))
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
  const current = String(props.modelValue || '').trim()
  if (current && !sliced.some((opt) => opt.value === current)) {
    const hit = allOptions.value.find((opt) => opt.value === current)
    if (hit) return [{ label: hit.label, value: hit.value }, ...sliced].map(toOption)
    const device = getDeviceById(current)
    if (device) {
      return [
        {
          value: device.id,
          label: `${device.code || ''} ${device.name || ''}`.trim() || device.id,
        },
        ...sliced.map(toOption),
      ]
    }
  }
  return sliced.map(toOption)
})

function toOption(opt) {
  return { label: opt.label, value: opt.value }
}

function emitValue(id) {
  const next = String(id || '').trim() || undefined
  emit('update:modelValue', next)
  emit('change', next)
}

function onSearch(keyword) {
  searchKeyword.value = keyword
}

function onDropdownVisibleChange(visible) {
  if (!visible) searchKeyword.value = ''
}

function onSelectChange(value) {
  emitValue(value)
}

function openPicker() {
  if (props.disabled) return
  pickerOpen.value = true
}

function onPickedFromModal(ids) {
  emitValue(Array.isArray(ids) && ids.length ? ids[0] : '')
}
</script>

<style lang="less" scoped>
.search-more-row {
  padding: 8px 12px;
  text-align: center;
  color: #1677ff;
  cursor: pointer;
  font-size: var(--fs-body, 14px);

  &:hover {
    background: #f5f5f5;
  }
}
</style>
