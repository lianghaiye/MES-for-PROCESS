<template>
  <a-auto-complete
    v-model:value="nameDraft"
    :options="displayOptions"
    allow-clear
    size="small"
    :placeholder="placeholder"
    style="width: 100%"
    :filter-option="false"
    :dropdown-match-select-width="320"
    :get-popup-container="getPopupContainer"
    @search="onSearch"
    @select="onSelectOption"
    @change="onChange"
    @dropdown-visible-change="onDropdownVisibleChange"
  >
    <template #dropdownRender="{ menuNode: menu }">
      <div>
        <component :is="menu" />
        <a-divider style="margin: 4px 0" />
        <div class="search-more-row" @mousedown.prevent @click="openPicker">选择更多</div>
      </div>
    </template>
  </a-auto-complete>

  <SelectBomMaterialModal
    v-model:open="pickerOpen"
    :include-spu-templates="true"
    :multiple="multiple"
    :spu-can-sell-only="false"
    @selected="onPicked"
  />
</template>

<script setup>
import { computed, nextTick, ref, watch } from 'vue'
import { materialInfoState } from '@/store/materialInfoStore'
import { filterBomPickableMaterials, getBomPickableMaterials } from '@/utils/bomMaterialPicker'
import SelectBomMaterialModal from './SelectBomMaterialModal.vue'

const props = defineProps({
  value: { type: String, default: '' },
  fallbackName: { type: String, default: '' },
  placeholder: { type: String, default: '搜索编码/名称' },
  /** 行内「选择更多」是否允许多选；替代件等场景传 false */
  multiple: { type: Boolean, default: true },
})

const emit = defineEmits(['select', 'clear', 'rename'])

const pickerOpen = ref(false)
const searchKeyword = ref('')
const nameDraft = ref(props.fallbackName || '')
const selecting = ref(false)
const DROPDOWN_LIMIT = 8

watch(
  () => props.fallbackName,
  (val) => {
    if (selecting.value) return
    nameDraft.value = val || ''
  },
)

const displayOptions = computed(() => {
  void materialInfoState.materials
  const kw = searchKeyword.value.trim()
  const filtered = filterBomPickableMaterials(null, kw)
  const sliced = kw ? filtered.slice(0, 50) : filtered.slice(0, DROPDOWN_LIMIT)
  const options = sliced.map((m) => ({
    value: m.code,
    label: `[${m.code}] ${m.name}`,
    material: m,
  }))
  if (
    props.value &&
    !options.some((o) => o.value === props.value) &&
    (props.fallbackName || props.value)
  ) {
    const hit = getBomPickableMaterials().find((m) => m.code === props.value)
    options.unshift({
      value: props.value,
      label: hit ? `[${hit.code}] ${hit.name}` : props.fallbackName || props.value,
      material: hit || null,
    })
  }
  return options
})

function getPopupContainer() {
  return document.body
}

function onSearch(keyword) {
  searchKeyword.value = keyword ?? ''
}

function onDropdownVisibleChange(open) {
  if (open) {
    nextTick(() => {
      searchKeyword.value = ''
    })
  } else {
    searchKeyword.value = ''
  }
}

function onSelectOption(code, option) {
  selecting.value = true
  const hit = option?.material || getBomPickableMaterials().find((m) => m.code === code) || null
  if (hit) {
    emit('select', [hit])
    nextTick(() => {
      nameDraft.value = hit.name || ''
      selecting.value = false
    })
    return
  }
  selecting.value = false
}

function onChange(val) {
  if (selecting.value) return
  const next = val ?? ''
  nameDraft.value = next
  emit('rename', next)
  if (!String(next).trim()) emit('clear')
}

function openPicker() {
  pickerOpen.value = true
}

function resolvePicked(payload) {
  if (!payload) return null
  if (payload.pickType === 'spu' || payload.isSpuTemplate) return payload
  return (
    getBomPickableMaterials().find((m) => m.code === payload.code) ||
    getBomPickableMaterials().find((m) => String(m.id) === String(payload.id || payload.itemId)) ||
    payload
  )
}

/** 弹窗确认：始终数组回传，父级首条填当前行、其余拆新行 */
function onPicked(items) {
  const list = (Array.isArray(items) ? items : [items]).map(resolvePicked).filter(Boolean)
  if (!list.length) return
  selecting.value = true
  emit('select', list)
  nextTick(() => {
    nameDraft.value = list[0].name || ''
    selecting.value = false
  })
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
