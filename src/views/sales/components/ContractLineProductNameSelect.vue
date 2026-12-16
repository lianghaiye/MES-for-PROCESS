<template>
  <a-auto-complete
    v-model:value="nameDraft"
    :options="displayOptions"
    allow-clear
    size="small"
    placeholder="输入编码/名称搜索"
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
    title="选择产品"
    :multiple="true"
    picker-default-item-type="产品"
    @selected="onPicked"
  />
</template>

<script setup>
import { computed, nextTick, ref, watch } from 'vue'
import { message } from 'ant-design-vue'
import {
  buildBomSubItemPickerRows,
  filterBomSubItemPickerRows,
  toBomSubItemPayload,
} from '@/utils/bomSubItemPicker'
import SelectBomMaterialModal from '@/views/product-process/components/SelectBomMaterialModal.vue'

const props = defineProps({
  name: { type: String, default: '' },
  /** 主数据行：未选中下拉项时恢复原名称，避免改成自由文本 */
  locked: { type: Boolean, default: false },
})

const emit = defineEmits(['select', 'rename'])

const pickerOpen = ref(false)
const searchKeyword = ref('')
const nameDraft = ref(props.name || '')
const selecting = ref(false)
const DROPDOWN_LIMIT = 8

watch(
  () => props.name,
  (val) => {
    if (selecting.value) return
    nameDraft.value = val || ''
  },
)

const catalogRows = computed(() =>
  buildBomSubItemPickerRows({ includeSpuTemplates: false, dedupeProductMaterial: true }).filter(
    (row) => !row.isSpuTemplate,
  ),
)

const displayOptions = computed(() => {
  const kw = searchKeyword.value.trim()
  const filtered = filterBomSubItemPickerRows(catalogRows.value, kw)
  const sliced = kw ? filtered.slice(0, 50) : filtered.slice(0, DROPDOWN_LIMIT)
  return sliced.map((row) => ({
    value: row.rowKey,
    label: `[${row.code}] ${row.name}`,
    row,
  }))
})

function getPopupContainer() {
  return document.body
}

function onSearch(keyword) {
  searchKeyword.value = keyword ?? ''
}

function onDropdownVisibleChange(open) {
  if (!open && props.locked && !selecting.value) {
    nameDraft.value = props.name || ''
  }
  searchKeyword.value = ''
}

function onChange(val) {
  if (selecting.value) return
  const text = val ?? ''
  if (displayOptions.value.some((option) => option.value === text)) return
  nameDraft.value = text
  if (!props.locked) emit('rename', text)
}

function emitRows(rows) {
  const payloads = rows
    .filter((row) => row && !row.isSpuTemplate && row.pickType !== 'spu')
    .map((row) => {
      if (row.code && row.name && row.pickType) {
        return { ...row, variantSummary: row.variantSummary || '' }
      }
      return { ...toBomSubItemPayload(row), variantSummary: row.variantSummary || '' }
    })
  if (!payloads.length) {
    message.warning('请选择产品 SKU（合同明细暂不支持直接加产品族）')
    return
  }
  selecting.value = true
  emit('select', payloads)
  nextTick(() => {
    nameDraft.value = payloads[0].name || props.name || ''
    selecting.value = false
  })
}

function onSelectOption(_rowKey, option) {
  const row = option?.row
  if (!row) return
  emitRows([row])
}

function openPicker() {
  pickerOpen.value = true
}

function onPicked(items) {
  const list = Array.isArray(items) ? items : [items]
  const rows = catalogRows.value
  const payloads = list.filter(Boolean).map((item) => {
    const row = rows.find((entry) => entry.itemId === item.id && entry.itemType === item.itemType)
    return { ...item, variantSummary: row?.variantSummary || item.variantSummary || '' }
  })
  emitRows(payloads)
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
