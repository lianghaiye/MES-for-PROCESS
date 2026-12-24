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
    option-filter-prop="label"
    :options="displayOptions"
    :max-tag-count="maxTagCount"
    :dropdown-match-select-width="360"
    :open="dropdownOpen"
    :get-popup-container="getPopupContainer"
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
    title="选择化验物料"
    :multiple="true"
    hide-add-material
    :initial-selected-ids="selectValue"
    @selected="onPicked"
  />
</template>

<script setup>
import { computed, ref } from 'vue'
import { message } from 'ant-design-vue'
import { defaultOutputItemLabel } from '@/utils/processDefaultOutputs'
import SelectBomMaterialModal from '@/views/product-process/components/SelectBomMaterialModal.vue'

const props = defineProps({
  value: { type: Array, default: () => [] },
  options: { type: Array, default: () => [] },
  blockedIds: { type: Array, default: () => [] },
  placeholder: { type: String, default: '请选择化验物料' },
  disabled: { type: Boolean, default: false },
  maxTagCount: { type: Number, default: 2 },
})

const emit = defineEmits(['update:value', 'change'])

const pickerOpen = ref(false)
const dropdownOpen = ref(false)

const selectValue = computed(() => (Array.isArray(props.value) ? props.value.filter(Boolean) : []))

const displayOptions = computed(() => {
  const options = [...(props.options || [])]
  const seen = new Set(options.map((option) => option.value))
  selectValue.value.forEach((id) => {
    if (!id || seen.has(id)) return
    options.unshift({ value: id, label: defaultOutputItemLabel(id) })
    seen.add(id)
  })
  return options
})

function getPopupContainer() {
  return document.body
}

function emitValue(next) {
  const ids = Array.isArray(next) ? next.filter(Boolean) : []
  emit('update:value', ids)
  emit('change', ids)
}

function onDropdownVisibleChange(open) {
  dropdownOpen.value = open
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
  const blocked = new Set(
    (props.blockedIds || []).map((id) => String(id || '').trim()).filter(Boolean),
  )
  const current = new Set(selectValue.value)
  const rejected = []
  const next = []
  const seen = new Set()
  pickedIds.forEach((id) => {
    if (!id || seen.has(id)) return
    if (blocked.has(id) && !current.has(id)) {
      rejected.push(id)
      return
    }
    seen.add(id)
    next.push(id)
  })
  if (rejected.length) {
    message.warning('已通过或待检中的物料不可再选')
  }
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
