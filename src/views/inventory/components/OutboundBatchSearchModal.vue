<template>
  <a-modal
    :open="open"
    title="自主选批"
    width="min(1200px, 90vw)"
    :mask-closable="false"
    destroy-on-close
    class="outbound-batch-search-modal"
    @cancel="handleCancel"
  >
    <div class="filter-card">
      <a-form layout="inline" class="filter-form horizontal-form">
        <ListFilterBar
          :field-count="3"
          search-text="搜索"
          reset-text="清空"
          @search="handleSearch"
          @reset="handleClear"
        >
          <a-form-item label="物料名称">
            <a-input
              v-model:value="draftFilters.itemName"
              allow-clear
              size="small"
              placeholder="请输入"
              style="width: 160px"
              @press-enter="handleSearch"
            />
          </a-form-item>
          <a-form-item label="物料编号">
            <a-input
              v-model:value="draftFilters.itemCode"
              allow-clear
              size="small"
              placeholder="请输入"
              style="width: 160px"
              @press-enter="handleSearch"
            />
          </a-form-item>
          <a-form-item label="入库时间">
            <a-range-picker
              v-model:value="draftFilters.dateRange"
              show-time
              size="small"
              format="YYYY-MM-DD HH:mm"
              style="width: 340px"
              allow-clear
            />
          </a-form-item>
        </ListFilterBar>
      </a-form>
    </div>

    <div class="picker-body">
      <div class="table-panel">
        <div class="table-wrap">
          <a-table
            size="small"
            bordered
            row-key="id"
            :columns="columns"
            :data-source="pagedRows"
            :pagination="false"
            :row-selection="rowSelection"
            :scroll="{ x: 900, y: 360 }"
          >
            <template #bodyCell="{ column, record, index }">
              <template v-if="column.key === 'index'">
                {{ (page - 1) * pageSize + index + 1 }}
              </template>
              <template v-else-if="column.key === 'itemName'">
                {{ record.itemName || '—' }}
              </template>
              <template v-else-if="column.key === 'itemCode'">
                {{ record.itemCode || '—' }}
              </template>
              <template v-else-if="column.key === 'content'">
                {{ formatContentPctText(record.attrs?.content ?? record.content) }}
              </template>
              <template v-else-if="column.key === 'qcAttrs'">
                {{ formatBatchQcAttrs(record) || '—' }}
              </template>
              <template v-else-if="column.key === 'currentLength'">
                {{ formatQty(record.currentLength) }}{{ record.unit || unitLabel }}
              </template>
              <template v-else-if="column.key === 'createdAt'">
                {{ formatTime(record.createdAt) }}
              </template>
            </template>
          </a-table>
        </div>
        <div class="table-pager">
          <a-pagination
            v-model:current="page"
            v-model:page-size="pageSize"
            size="small"
            :total="filteredRows.length"
            show-size-changer
            :page-size-options="['10', '20', '50']"
            :show-total="(total) => `共 ${total} 条`"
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
          <div v-for="item in selectedRows" :key="item.id" class="selected-item">
            <div class="selected-item-main">
              <span class="selected-code">{{ item.batchNo || '—' }}</span>
              <span class="selected-name" :title="selectedItemTip(item)">
                {{ selectedItemSub(item) }}
              </span>
            </div>
            <a-button type="text" size="small" class="remove-btn" @click="removeSelected(item.id)">
              <CloseOutlined />
            </a-button>
          </div>
        </div>
        <a-empty v-else :image="false" description="请从左侧选择" class="selected-empty" />
      </div>
    </div>

    <template #footer>
      <a-button @click="handleCancel">取消</a-button>
      <a-button type="primary" :disabled="!selectedRowKeys.length" @click="handleOk">
        确定 ({{ selectedRowKeys.length }})
      </a-button>
    </template>
  </a-modal>
</template>

<script>
export default { name: 'OutboundBatchSearchModal' }
</script>

<script setup>
import { computed, reactive, ref, watch } from 'vue'
import { Modal } from 'ant-design-vue'
import { CloseOutlined } from '@ant-design/icons-vue'
import dayjs from 'dayjs'
import ListFilterBar from '@/components/ListFilterBar.vue'
import { formatContentPctText } from '@/utils/batchContent'
import { formatBatchQcAttrs } from '@/utils/qcBatchWriteback'
import { getBatchById, listBatches, stockBatchState } from '@/store/stockBatchStore'
import { formatQty } from '@/utils/numberFormat'

const props = defineProps({
  open: { type: Boolean, default: false },
  warehouse: { type: String, default: '' },
  itemCode: { type: String, default: '' },
  itemName: { type: String, default: '' },
  unitLabel: { type: String, default: '' },
  selectedIds: { type: Array, default: () => [] },
})

const emit = defineEmits(['update:open', 'confirm'])

function emptyDraft() {
  return {
    itemName: '',
    itemCode: '',
    dateRange: [],
  }
}

const draftFilters = reactive(emptyDraft())
const appliedFilters = reactive(emptyDraft())
const selectedRowKeys = ref([])
const page = ref(1)
const pageSize = ref(20)

const columns = [
  { title: '序号', key: 'index', width: 56, align: 'center' },
  { title: '物料名称', dataIndex: 'itemName', key: 'itemName', ellipsis: true, width: 130 },
  { title: '物料编号', dataIndex: 'itemCode', key: 'itemCode', ellipsis: true, width: 120 },
  { title: '批次号', dataIndex: 'batchNo', key: 'batchNo', width: 140 },
  { title: '有效含量', key: 'content', width: 90, align: 'right' },
  { title: '批次属性', key: 'qcAttrs', width: 160, ellipsis: true },
  { title: '当前仓库数量', key: 'currentLength', width: 120 },
  { title: '入库时间', key: 'createdAt', width: 150 },
]

const allRows = computed(() => {
  void stockBatchState.batches
  if (!props.itemCode) return []
  const warehouse = String(props.warehouse || '').trim()
  // 未选仓时按物料查全部仓库在库批；选批后由出库行回填仓库
  return listBatches({
    warehouse: warehouse || undefined,
    itemCode: props.itemCode,
    inStockOnly: true,
  })
    .slice()
    .sort((a, b) => {
      const ta = new Date(a.createdAt || 0).getTime()
      const tb = new Date(b.createdAt || 0).getTime()
      if (ta !== tb) return tb - ta
      return (Number(a.currentLength) || 0) - (Number(b.currentLength) || 0)
    })
})

const filteredRows = computed(() => {
  let list = allRows.value
  const nameKw = String(appliedFilters.itemName || '')
    .trim()
    .toLowerCase()
  if (nameKw) {
    list = list.filter((b) =>
      String(b.itemName || '')
        .toLowerCase()
        .includes(nameKw),
    )
  }
  const codeKw = String(appliedFilters.itemCode || '')
    .trim()
    .toLowerCase()
  if (codeKw) {
    list = list.filter((b) =>
      String(b.itemCode || '')
        .toLowerCase()
        .includes(codeKw),
    )
  }
  const range = appliedFilters.dateRange
  if (Array.isArray(range) && range[0] && range[1]) {
    const start = dayjs(range[0]).valueOf()
    const end = dayjs(range[1]).valueOf()
    list = list.filter((b) => {
      const t = dayjs(b.createdAt).valueOf()
      return t >= start && t <= end
    })
  }
  return list
})

const pagedRows = computed(() => {
  const start = (page.value - 1) * pageSize.value
  return filteredRows.value.slice(start, start + pageSize.value)
})

const selectedRows = computed(() => {
  const map = new Map(allRows.value.map((b) => [b.id, b]))
  return selectedRowKeys.value.map((id) => map.get(id) || getBatchById(id)).filter(Boolean)
})

const rowSelection = computed(() => ({
  selectedRowKeys: selectedRowKeys.value,
  preserveSelectedRowKeys: true,
  onChange: (keys) => {
    selectedRowKeys.value = keys
  },
}))

watch(
  () => props.open,
  (visible) => {
    if (!visible) return
    selectedRowKeys.value = [...(props.selectedIds || [])]
    Object.assign(draftFilters, emptyDraft())
    Object.assign(appliedFilters, emptyDraft())
    page.value = 1
  },
)

watch(filteredRows, () => {
  const maxPage = Math.max(1, Math.ceil(filteredRows.value.length / pageSize.value) || 1)
  if (page.value > maxPage) page.value = maxPage
})

function formatTime(val) {
  if (!val) return '—'
  return dayjs(val).format('YYYY-MM-DD HH:mm')
}

function selectedItemSub(item) {
  const content = formatContentPctText(item?.attrs?.content ?? item?.content)
  const qty = `${formatQty(item?.currentLength)}${item?.unit || props.unitLabel || ''}`
  const parts = []
  if (content !== '—') parts.push(content)
  parts.push(qty)
  return parts.join(' · ')
}

function selectedItemTip(item) {
  const attr = formatBatchQcAttrs(item)
  const base = selectedItemSub(item)
  return attr ? `${base} · ${attr}` : base
}

function handleSearch() {
  appliedFilters.itemName = draftFilters.itemName
  appliedFilters.itemCode = draftFilters.itemCode
  appliedFilters.dateRange = Array.isArray(draftFilters.dateRange)
    ? [...draftFilters.dateRange]
    : []
  page.value = 1
}

function handleClear() {
  Object.assign(draftFilters, emptyDraft())
  Object.assign(appliedFilters, emptyDraft())
  page.value = 1
}

function clearSelection() {
  selectedRowKeys.value = []
}

function removeSelected(id) {
  selectedRowKeys.value = selectedRowKeys.value.filter((key) => key !== id)
}

function closeModal() {
  emit('update:open', false)
}

function handleCancel() {
  const n = selectedRowKeys.value.length
  if (n > 0) {
    Modal.confirm({
      title: '确认离开？',
      content: `已选择 ${n} 项，确认放弃？`,
      okText: '放弃',
      cancelText: '继续选择',
      onOk: () => closeModal(),
    })
    return
  }
  closeModal()
}

function handleOk() {
  emit('confirm', [...selectedRowKeys.value])
  closeModal()
}
</script>

<style lang="less" scoped>
.filter-card {
  margin-bottom: 12px;
}

.filter-form {
  width: 100%;
}

.picker-body {
  display: flex;
  gap: 12px;
  align-items: stretch;
  min-height: 420px;
  height: 480px;
  max-height: calc(90vh - 220px);
}

.table-panel {
  flex: 1;
  min-width: 0;
  min-height: 0;
  display: flex;
  flex-direction: column;
}

.table-wrap {
  flex: 1;
  min-height: 0;
  overflow: hidden;
}

.table-pager {
  display: flex;
  justify-content: flex-end;
  flex-shrink: 0;
  margin-top: 12px;
  padding-top: 4px;
}

.selected-panel {
  width: 260px;
  flex-shrink: 0;
  align-self: stretch;
  min-height: 0;
  overflow: hidden;
  border: 1px solid #f0f0f0;
  border-radius: 4px;
  display: flex;
  flex-direction: column;
  background: #fafafa;
}

.selected-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 10px 12px;
  border-bottom: 1px solid #f0f0f0;
  background: #fff;
  flex-shrink: 0;
}

.selected-title {
  font-weight: 600;
  font-size: 13px;
  color: #333;
}

.clear-btn {
  padding: 0;
  height: auto;
}

.selected-list {
  flex: 1;
  min-height: 0;
  overflow-x: hidden;
  overflow-y: auto;
  padding: 8px;
}

.selected-item {
  display: flex;
  align-items: flex-start;
  gap: 4px;
  padding: 6px 8px;
  margin-bottom: 6px;
  background: #fff;
  border: 1px solid #f0f0f0;
  border-radius: 4px;
}

.selected-item-main {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.selected-code {
  font-size: 13px;
  font-weight: 500;
  color: #1f2329;
  word-break: break-all;
}

.selected-name {
  font-size: 12px;
  color: #86909c;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.remove-btn {
  flex-shrink: 0;
  color: rgba(0, 0, 0, 0.45);
}

.selected-empty {
  margin: 24px 0;
  :deep(.ant-empty-description) {
    font-size: 12px;
    color: rgba(0, 0, 0, 0.45);
  }
}
</style>
