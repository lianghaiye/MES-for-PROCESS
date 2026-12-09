<template>
  <a-modal
    :open="open"
    title="选择配方"
    :width="modalWidth"
    :mask-closable="false"
    destroy-on-close
    wrap-class-name="formula-select-modal-wrap"
    @cancel="handleCancel"
  >
    <div class="filter-card">
      <a-form layout="inline" class="filter-form horizontal-form" @submit.prevent="handleSearch">
        <ListFilterBar
          :field-count="4"
          search-text="搜索"
          reset-text="重置"
          @search="handleSearch"
          @reset="handleReset"
        >
          <a-form-item label="配方编号">
            <a-input
              v-model:value="filters.formulaNo"
              allow-clear
              size="small"
              placeholder="请输入"
              @press-enter="handleSearch"
            />
          </a-form-item>
          <a-form-item label="配方名称">
            <a-input
              v-model:value="filters.name"
              allow-clear
              size="small"
              placeholder="请输入"
              @press-enter="handleSearch"
            />
          </a-form-item>
          <a-form-item label="主产品名称">
            <a-input
              v-model:value="filters.itemName"
              allow-clear
              size="small"
              placeholder="请输入"
              @press-enter="handleSearch"
            />
          </a-form-item>
          <a-form-item label="产品编码">
            <a-input
              v-model:value="filters.itemCode"
              allow-clear
              size="small"
              placeholder="请输入"
              @press-enter="handleSearch"
            />
          </a-form-item>
        </ListFilterBar>
      </a-form>
    </div>

    <div class="picker-body">
      <div class="table-panel">
        <a-table
          :columns="columns"
          :data-source="pagedList"
          row-key="id"
          size="small"
          bordered
          :pagination="false"
          :row-selection="rowSelection"
          :scroll="{ x: 1280, y: 360 }"
          :custom-row="customRow"
          :locale="{ emptyText: emptyText }"
        >
          <template #bodyCell="{ column, record, index }">
            <template v-if="column.key === 'index'">
              {{ rowIndex(index) }}
            </template>
            <template v-else-if="column.key === 'status'">
              <a-tag :color="statusColor(record.status)">{{ statusLabel(record.status) }}</a-tag>
            </template>
            <template v-else-if="column.key === 'formulaType'">
              {{ FORMULA_TYPE_LABEL[record.formulaType] || '—' }}
            </template>
            <template v-else-if="column.key === 'item'">
              {{ itemLabel(record.itemId) || '—' }}
            </template>
            <template v-else-if="column.key === 'itemCode'">
              {{ itemCodeText(record.itemId) }}
            </template>
            <template v-else-if="column.key === 'route'">
              {{ routeLabel(record.routeId) }}
            </template>
            <template v-else-if="column.key === 'base'">
              {{ formatQty(record.baseBatchQty) }}
            </template>
            <template v-else-if="column.key === 'yield'">
              {{
                record.theoreticalYield != null && record.theoreticalYield !== ''
                  ? record.theoreticalYield
                  : '—'
              }}
            </template>
            <template v-else-if="column.key === 'version'">
              {{ record.version || '—' }}
            </template>
            <template v-else-if="column.key === 'formulaNo'">
              <span>
                {{ record.formulaNo || '—' }}
                <span v-if="record.isDefault" class="default-mark">（默认）</span>
              </span>
            </template>
          </template>
        </a-table>
        <div class="table-pagination">
          <a-pagination
            v-model:current="pagination.current"
            v-model:page-size="pagination.pageSize"
            size="small"
            :total="filteredList.length"
            :show-total="(total) => `共 ${total} 条`"
            :page-size-options="['10', '20', '50']"
            show-size-changer
          />
        </div>
      </div>

      <div class="selected-panel">
        <div class="selected-head">
          <span class="selected-title">已选 {{ selectedRows.length }} 项</span>
          <a-button
            v-if="selectedRows.length"
            type="link"
            size="small"
            class="clear-btn"
            @click="clearSelection"
          >
            清空
          </a-button>
        </div>
        <div v-if="selectedRows.length" class="selected-list">
          <div v-for="row in selectedRows" :key="row.id" class="selected-item">
            <div class="selected-item-main">
              <span class="selected-code">{{ row.formulaNo || row.id }}</span>
              <span class="selected-name" :title="row.name">{{ row.name || '—' }}</span>
              <span class="selected-meta" :title="itemLabel(row.itemId)">
                {{ itemLabel(row.itemId) || '—' }}
              </span>
            </div>
            <a-button type="text" size="small" class="remove-btn" @click="removeSelected(row.id)">
              <CloseOutlined />
            </a-button>
          </div>
        </div>
        <a-empty v-else :image="false" description="请从左侧选择" class="selected-empty" />
      </div>
    </div>

    <template #footer>
      <a-button @click="handleCancel">取消</a-button>
      <a-button type="primary" :disabled="!selectedRows.length" @click="handleConfirm">
        确定
      </a-button>
    </template>
  </a-modal>
</template>

<script setup>
import { computed, reactive, ref, watch } from 'vue'
import { message } from 'ant-design-vue'
import { CloseOutlined } from '@ant-design/icons-vue'
import ListFilterBar from '@/components/ListFilterBar.vue'
import {
  FORMULA_STATUS_LABEL,
  FORMULA_TYPE_LABEL,
  formulaState,
  getFormula,
  itemLabel,
  itemMasterCard,
  listFormulas,
} from '@/store/processFormulaStore'
import { getProcessRouteById } from '@/store/processRouteStore'
import { formatNumber } from '@/utils/numberFormat'

const props = defineProps({
  open: { type: Boolean, default: false },
  selectedId: { type: String, default: '' },
  /** 限定主产品；为空则展示全部可选项 */
  itemId: { type: String, default: '' },
  /** 仅生效配方（投料计划 / 生成指令场景） */
  activeOnly: { type: Boolean, default: true },
  /** 额外可展示的 id（如当前已选但已非 active） */
  includeIds: { type: Array, default: () => [] },
})

const emit = defineEmits(['update:open', 'confirm'])

const modalWidth = 'min(90vw, 1200px)'

const filters = reactive({
  formulaNo: '',
  name: '',
  itemName: '',
  itemCode: '',
})
const applied = reactive({
  formulaNo: '',
  name: '',
  itemName: '',
  itemCode: '',
})
const selectedKeys = ref([])
const pagination = reactive({ current: 1, pageSize: 10 })

const columns = [
  { title: '序号', key: 'index', width: 64, fixed: 'left' },
  { title: '状态', key: 'status', width: 90 },
  { title: '配方编号', key: 'formulaNo', dataIndex: 'formulaNo', width: 160 },
  { title: '配方名称', dataIndex: 'name', key: 'name', width: 180, ellipsis: true },
  { title: '配方类型', key: 'formulaType', width: 100 },
  { title: '主产品', key: 'item', width: 140, ellipsis: true },
  { title: '产品编码', key: 'itemCode', width: 120 },
  { title: '工艺路线', key: 'route', width: 160, ellipsis: true },
  { title: '基准批量', key: 'base', width: 100, align: 'right' },
  { title: '理论得率', key: 'yield', width: 90, align: 'right' },
  { title: '版本', key: 'version', width: 80 },
]

const emptyText = '没有可选配方'

const pool = computed(() => {
  void formulaState.formulas
  const keep = new Set(
    [props.selectedId, ...(props.includeIds || []), ...selectedKeys.value].filter(Boolean),
  )
  // 不按已选主产品硬过滤：可清空「主产品名称」后按其它条件跨产品搜索
  const rows = listFormulas().filter((row) => {
    if (!row?.id) return false
    if (props.activeOnly && row.status !== 'active' && !keep.has(row.id)) return false
    return true
  })
  return rows.slice().sort((a, b) => {
    const d = Number(Boolean(b.isDefault)) - Number(Boolean(a.isDefault))
    if (d !== 0) return d
    return String(a.formulaNo || '').localeCompare(String(b.formulaNo || ''), 'zh')
  })
})

const filteredList = computed(() => {
  const formulaNo = applied.formulaNo.trim().toLowerCase()
  const name = applied.name.trim().toLowerCase()
  const itemName = applied.itemName.trim().toLowerCase()
  const itemCode = applied.itemCode.trim().toLowerCase()
  return pool.value.filter((row) => {
    if (
      formulaNo &&
      !String(row.formulaNo || '')
        .toLowerCase()
        .includes(formulaNo)
    ) {
      return false
    }
    if (
      name &&
      !String(row.name || '')
        .toLowerCase()
        .includes(name)
    ) {
      return false
    }
    if (itemName) {
      const card = itemMasterCard(row.itemId)
      const productName = String(card?.name || '').toLowerCase()
      if (!productName.includes(itemName)) return false
    }
    if (
      itemCode &&
      !String(itemCodeText(row.itemId) || '')
        .toLowerCase()
        .includes(itemCode)
    ) {
      return false
    }
    return true
  })
})

const pagedList = computed(() => {
  const start = (pagination.current - 1) * pagination.pageSize
  return filteredList.value.slice(start, start + pagination.pageSize)
})

const selectedRows = computed(() =>
  selectedKeys.value
    .map((id) => pool.value.find((row) => row.id === id) || getFormula(id))
    .filter(Boolean),
)

const rowSelection = computed(() => ({
  type: 'radio',
  selectedRowKeys: selectedKeys.value,
  onChange: (keys) => {
    selectedKeys.value = keys[0] ? [keys[0]] : []
  },
}))

watch(
  () => props.open,
  (visible) => {
    if (!visible) return
    selectedKeys.value = props.selectedId ? [props.selectedId] : []
    pagination.current = 1
    initFilters()
  },
)

watch(
  () => filteredList.value.length,
  () => {
    const maxPage = Math.max(1, Math.ceil(filteredList.value.length / pagination.pageSize) || 1)
    if (pagination.current > maxPage) pagination.current = maxPage
  },
)

function statusLabel(value) {
  return FORMULA_STATUS_LABEL[value] || '—'
}

function statusColor(value) {
  if (value === 'active') return 'success'
  if (value === 'archived') return 'default'
  return 'warning'
}

function itemCodeText(itemId) {
  return itemMasterCard(itemId)?.code || '—'
}

function routeLabel(routeId) {
  if (!routeId) return '—'
  const route = getProcessRouteById(routeId)
  if (!route) return '—'
  return `${route.code || ''} ${route.name || ''}`.trim() || '—'
}

function formatQty(value) {
  return formatNumber(value, 3, { empty: '—' })
}

function rowIndex(index) {
  return (pagination.current - 1) * pagination.pageSize + index + 1
}

function defaultItemName() {
  if (!props.itemId) return ''
  return itemMasterCard(props.itemId)?.name || ''
}

function initFilters() {
  filters.formulaNo = ''
  filters.name = ''
  filters.itemCode = ''
  // 打开时默认带入已选主产品名称；用户可清空后按其它条件搜索
  filters.itemName = defaultItemName()
  Object.assign(applied, {
    formulaNo: filters.formulaNo,
    name: filters.name,
    itemName: filters.itemName,
    itemCode: filters.itemCode,
  })
  pagination.current = 1
}

function handleSearch() {
  Object.assign(applied, {
    formulaNo: filters.formulaNo,
    name: filters.name,
    itemName: filters.itemName,
    itemCode: filters.itemCode,
  })
  pagination.current = 1
}

function handleReset() {
  initFilters()
}

function clearSelection() {
  selectedKeys.value = []
}

function removeSelected(id) {
  selectedKeys.value = selectedKeys.value.filter((key) => key !== id)
}

function customRow(record) {
  return {
    onClick: () => {
      selectedKeys.value = [record.id]
    },
  }
}

function handleCancel() {
  emit('update:open', false)
}

function handleConfirm() {
  if (!selectedRows.value.length) {
    message.warning('请选择配方')
    return
  }
  emit('confirm', selectedRows.value[0])
  emit('update:open', false)
}
</script>

<script>
export default { name: 'FormulaSelectModal' }
</script>

<style lang="less" scoped>
.filter-card {
  margin-bottom: 12px;
  padding: 12px 16px;
  background: #fff;
  border: 1px solid #e5e6eb;
  border-radius: 8px;
}

.picker-body {
  display: flex;
  gap: 12px;
  min-height: 420px;
}

.table-panel {
  flex: 1;
  min-width: 0;
}

.table-pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 8px;
}

.selected-panel {
  width: 240px;
  flex-shrink: 0;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  background: #fafafa;
  border: 1px solid #f0f0f0;
  border-radius: 8px;
}

.selected-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 10px 12px;
  background: #fff;
  border-bottom: 1px solid #f0f0f0;
}

.selected-title {
  font-size: 13px;
  font-weight: 600;
}

.clear-btn {
  height: auto;
  padding: 0;
}

.selected-list {
  padding: 8px;
  overflow: auto;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.selected-item {
  display: flex;
  gap: 4px;
  padding: 8px;
  background: #fff;
  border: 1px solid #f0f0f0;
  border-radius: 4px;
}

.selected-item-main {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.selected-code {
  font-size: 13px;
  font-weight: 600;
}

.selected-name,
.selected-meta {
  overflow: hidden;
  font-size: 12px;
  color: rgba(0, 0, 0, 0.65);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.remove-btn {
  color: rgba(0, 0, 0, 0.45);

  &:hover {
    color: #ff4d4f;
  }
}

.selected-empty {
  display: flex;
  flex: 1;
  align-items: center;
  justify-content: center;
}

.default-mark {
  color: #307068;
  font-size: 12px;
}

:deep(.ant-table-tbody > tr) {
  cursor: pointer;
}
</style>

<style lang="less">
.formula-select-modal-wrap {
  .ant-modal {
    max-width: 1200px;
    padding-bottom: 0;
  }

  .ant-modal-body {
    max-height: calc(90vh - 120px);
    overflow: auto;
  }
}
</style>
