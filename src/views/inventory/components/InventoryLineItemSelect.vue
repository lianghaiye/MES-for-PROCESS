<template>
  <a-select
    :value="value || undefined"
    show-search
    allow-clear
    size="small"
    :placeholder="placeholder"
    style="width: 100%"
    :filter-option="false"
    :options="displayOptions"
    :dropdown-match-select-width="360"
    @search="onSearch"
    @dropdown-visible-change="onDropdownVisibleChange"
    @change="onSelectChange"
  >
    <template #dropdownRender="{ menuNode: menu }">
      <div>
        <component :is="menu" />
        <a-divider style="margin: 4px 0" />
        <div class="search-more-row" @mousedown.prevent @click="openPicker">选择更多</div>
      </div>
    </template>
  </a-select>

  <SelectBomMaterialModal
    v-model:open="pickerOpen"
    title="选择产品"
    :multiple="true"
    hide-add-material
    :include-spu-templates="true"
    :spu-can-sell-only="false"
    @selected="onPicked"
  />
</template>

<script setup>
import { computed, ref } from 'vue'
import { buildBomSubItemPickerRows, filterBomSubItemPickerRows } from '@/utils/bomSubItemPicker'
import SelectBomMaterialModal from '@/views/product-process/components/SelectBomMaterialModal.vue'

const props = defineProps({
  value: { type: String, default: '' },
  fallbackName: { type: String, default: '' },
  placeholder: { type: String, default: '搜索编码/名称' },
})

const emit = defineEmits(['select', 'clear'])

const pickerOpen = ref(false)
const searchKeyword = ref('')
const DROPDOWN_LIMIT = 8

const allRows = computed(() =>
  buildBomSubItemPickerRows({
    skipSubItemCount: true,
    includeSpuTemplates: true,
    spuCanSellOnly: false,
  }),
)

const displayOptions = computed(() => {
  const kw = searchKeyword.value.trim()
  const filtered = filterBomSubItemPickerRows(allRows.value, kw)
  const sliced = kw ? filtered.slice(0, 50) : filtered.slice(0, DROPDOWN_LIMIT)
  const options = sliced.map((row) => ({
    label: `[${row.code}] ${row.name}`,
    value: row.code,
    item: row,
  }))
  if (
    props.value &&
    !options.some((o) => o.value === props.value) &&
    (props.fallbackName || props.value)
  ) {
    const hit = allRows.value.find((r) => r.code === props.value)
    options.unshift({
      label: hit ? `[${hit.code}] ${hit.name}` : props.fallbackName || props.value,
      value: props.value,
      item: hit || null,
    })
  }
  return options
})

function onSearch(keyword) {
  searchKeyword.value = keyword
}

function onDropdownVisibleChange(open) {
  if (!open) searchKeyword.value = ''
}

function onSelectChange(code) {
  if (!code) {
    emit('clear')
    return
  }
  const hit = allRows.value.find((r) => r.code === code)
  if (hit) emit('select', [hit])
}

function openPicker() {
  pickerOpen.value = true
}

function resolvePickerItem(payload) {
  if (!payload) return null
  if (payload.pickType === 'spu' || payload.isSpuTemplate) return payload
  return (
    allRows.value.find(
      (r) => r.itemType === payload.itemType && String(r.itemId) === String(payload.id),
    ) ||
    allRows.value.find((r) => r.code === payload.code) ||
    payload
  )
}

/** 弹窗多选：始终以数组回传，父级拆成多行明细 */
function onPicked(items) {
  const list = (Array.isArray(items) ? items : [items]).map(resolvePickerItem).filter(Boolean)
  if (!list.length) return
  emit('select', list)
}
</script>

<script>
export default { name: 'InventoryLineItemSelect' }
</script>

<style scoped>
.search-more-row {
  padding: 6px 12px;
  cursor: pointer;
  color: #307068;
  font-size: 13px;
}

.search-more-row:hover {
  background: #f5f5f5;
}
</style>
