<template>
  <a-select
    v-model:value="innerValue"
    :mode="multiple ? 'multiple' : undefined"
    show-search
    allow-clear
    option-filter-prop="label"
    :placeholder="placeholder"
    :size="size"
    :disabled="disabled"
    :options="selectOptions"
    :max-tag-count="multiple ? 3 : undefined"
    :dropdown-match-select-width="true"
    style="width: 100%"
  >
    <template #dropdownRender="{ menuNode: menu }">
      <div>
        <component :is="menu" />
        <a-divider style="margin: 4px 0" />
        <div class="more-row" @mousedown.prevent @click="openPicker">
          <SearchOutlined />
          {{ props.moreText }}
        </div>
      </div>
    </template>
  </a-select>

  <SelectPersonModal
    v-model:open="pickerOpen"
    :selected="presetNames"
    :multiple="multiple"
    @confirm="onPicked"
  />
</template>

<script setup>
import { computed, ref } from 'vue'
import { SearchOutlined } from '@ant-design/icons-vue'
import { mockEmployees } from '@/mock/workOrderMaster'
import SelectPersonModal from './SelectPersonModal.vue'

const props = defineProps({
  modelValue: { type: [String, Array], default: '' },
  /** 确认本步等场景可多选操作人；落库仍用顿号拼接字符串 */
  multiple: { type: Boolean, default: false },
  placeholder: { type: String, default: '请选择创建人' },
  size: { type: String, default: 'small' },
  moreText: { type: String, default: '选择更多' },
  disabled: { type: Boolean, default: false },
})

const emit = defineEmits(['update:modelValue', 'select'])

const pickerOpen = ref(false)

function splitNames(value) {
  if (Array.isArray(value)) {
    return value.map((item) => String(item || '').trim()).filter(Boolean)
  }
  return String(value || '')
    .split(/[、,，]/)
    .map((item) => item.trim())
    .filter(Boolean)
}

function joinNames(names) {
  return [...new Set((names || []).map((item) => String(item || '').trim()).filter(Boolean))].join(
    '、',
  )
}

const selectOptions = computed(() => {
  const opts = mockEmployees.map((emp) => ({
    label: emp.name,
    value: emp.name,
  }))
  splitNames(props.modelValue).forEach((name) => {
    if (name && !opts.some((o) => o.value === name)) {
      opts.unshift({ label: name, value: name })
    }
  })
  return opts
})

const innerValue = computed({
  get() {
    if (props.multiple) return splitNames(props.modelValue)
    return props.modelValue || undefined
  },
  set(value) {
    if (props.multiple) {
      const names = Array.isArray(value) ? splitNames(value) : splitNames(value)
      const joined = joinNames(names)
      emit('update:modelValue', joined)
      emit('select', names)
      return
    }
    if (!value) {
      emit('update:modelValue', '')
      emit('select', null)
      return
    }
    emit('update:modelValue', value)
    emit('select', value)
  },
})

const presetNames = computed(() => splitNames(props.modelValue))

function openPicker() {
  pickerOpen.value = true
}

function onPicked(names) {
  const list = Array.isArray(names) ? names.map((n) => String(n || '').trim()).filter(Boolean) : []
  if (props.multiple) {
    emit('update:modelValue', joinNames(list))
    emit('select', list)
    return
  }
  const name = list[0]
  if (!name) return
  emit('update:modelValue', name)
  emit('select', name)
}
</script>

<script>
export default { name: 'WorkOrderOwnerSelect' }
</script>

<style lang="less" scoped>
.more-row {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  padding: 8px 12px;
  color: #307068;
  cursor: pointer;
  font-size: 13px;

  &:hover {
    background: #f5f5f5;
  }
}
</style>
