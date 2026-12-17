<template>
  <FormCreateShell
    :page-mode="pageMode"
    :open="open"
    :title="shellTitle"
    width="1100px"
    class="transfer-form-modal"
    @cancel="onShellCancel"
    @update:open="(val) => emit('update:open', val)"
  >
    <div class="form-layout">
      <div class="section-block">
        <div class="section-title">基本信息</div>
        <a-form :model="form" layout="inline" class="header-form horizontal-form">
          <a-row :gutter="[12, 12]" style="width: 100%">
            <a-col :span="8">
              <a-form-item label="调拨单号">
                <a-input
                  v-model:value="form.docNo"
                  size="small"
                  placeholder="不填则自动生成"
                  :disabled="isEdit"
                />
              </a-form-item>
            </a-col>
            <a-col :span="8">
              <a-form-item label="调出位置类型" required>
                <a-select
                  v-model:value="form.fromLocationType"
                  size="small"
                  :options="inboundLocationTypeOptions"
                  @change="onFromLocationTypeChange"
                />
              </a-form-item>
            </a-col>
            <a-col :span="8">
              <a-form-item label="调出位置" required>
                <a-select
                  v-model:value="form.fromWarehouse"
                  size="small"
                  allow-clear
                  show-search
                  option-filter-prop="label"
                  :placeholder="form.fromLocationType === 'tank' ? '请选择储罐' : '请选择仓库'"
                  :options="fromLocationOpts"
                  @change="onFromWarehouseChange"
                />
              </a-form-item>
            </a-col>
            <a-col :span="8">
              <a-form-item label="调入位置类型" required>
                <a-select
                  v-model:value="form.toLocationType"
                  size="small"
                  :options="inboundLocationTypeOptions"
                  @change="onToLocationTypeChange"
                />
              </a-form-item>
            </a-col>
            <a-col :span="8">
              <a-form-item label="调入位置" required>
                <a-select
                  v-model:value="form.toWarehouse"
                  size="small"
                  allow-clear
                  show-search
                  option-filter-prop="label"
                  :placeholder="form.toLocationType === 'tank' ? '请选择储罐' : '请选择仓库'"
                  :options="toLocationOpts"
                />
              </a-form-item>
            </a-col>
            <a-col :span="8">
              <a-form-item label="调拨日期">
                <a-date-picker
                  v-model:value="form.transferDate"
                  size="small"
                  value-format="YYYY-MM-DD"
                  style="width: 100%"
                />
              </a-form-item>
            </a-col>
            <a-col :span="8">
              <a-form-item label="创建人">
                <a-input v-model:value="form.creator" size="small" />
              </a-form-item>
            </a-col>
            <a-col :span="24">
              <a-form-item label="备注" class="remark-item">
                <a-input v-model:value="form.remark" size="small" />
              </a-form-item>
            </a-col>
          </a-row>
        </a-form>
      </div>

      <div class="section-block section-block--lines">
        <div class="section-title">调拨清单</div>
        <div class="line-toolbar">
          <a-space>
            <a-button
              type="primary"
              size="small"
              :disabled="!form.fromWarehouse"
              @click="openPicker"
            >
              <PlusOutlined />
              从库存添加
            </a-button>
            <span class="hint">从调出位置库存中添加明细</span>
          </a-space>
        </div>
        <a-table
          :columns="displayColumns"
          :data-source="displayLines"
          row-key="id"
          size="small"
          bordered
          :pagination="false"
          :scroll="{ x: 1280 }"
        >
          <template #bodyCell="{ column, record, index }">
            <template v-if="column.key === 'index'">{{ index + 1 }}</template>
            <template v-else-if="column.key === 'stockQty'">
              {{ formatStockQty(record) }}
            </template>
            <template v-else-if="column.key === 'qty'">
              <div class="qty-with-unit">
                <a-input-number
                  v-model:value="record.qty"
                  :min="0.001"
                  :formatter="inputNumberFormatter"
                  :parser="inputNumberParser"
                  size="small"
                  class="qty-input"
                />
                <span v-if="record.unit" class="qty-unit">{{ record.unit }}</span>
              </div>
            </template>
            <template v-else-if="column.key === 'action'">
              <a class="danger-link" @click="removeLine(record.id)">删除</a>
            </template>
            <template v-else>
              {{ displayCell(record[column.dataIndex]) }}
            </template>
          </template>
        </a-table>
      </div>
    </div>

    <template #footer>
      <a-button @click="onShellCancel">取消</a-button>
      <a-button :loading="saving" @click="handleSave">保存</a-button>
      <a-button type="primary" :loading="saving" @click="handleSaveAndConfirm">
        <CheckOutlined />
        保存并确认
      </a-button>
    </template>
  </FormCreateShell>

  <TransferStockPickModal
    v-model:open="pickerOpen"
    :warehouse="form.fromWarehouse"
    @confirm="onPickerConfirm"
  />
</template>

<script setup>
import { computed, reactive, ref, watch } from 'vue'
import { message } from 'ant-design-vue'
import dayjs from 'dayjs'
import { CheckOutlined, PlusOutlined } from '@ant-design/icons-vue'
import FormCreateShell from '@/components/FormCreateShell.vue'
import TransferStockPickModal from '@/views/inventory/components/TransferStockPickModal.vue'
import { useFormCreateModal } from '@/composables/useFormCreateModal'
import { materialBatchState } from '@/store/materialBatchStore'
import { warehouseState } from '@/store/warehouseStore'
import {
  INBOUND_LOCATION_TYPE,
  inboundLocationTypeOptions,
  getInboundLocationSelectOptions,
  resolveInboundLocationType,
  clearLocationIfTypeMismatch,
} from '@/utils/inboundBatchDisplay'
import { createTransferLine } from '@/mock/transferOrders'
import {
  addTransferOrder,
  updateTransferOrder,
  saveAndConfirmTransfer,
} from '@/store/transferOrderStore'
import { formatQtyWithUnit, inputNumberFormatter, inputNumberParser } from '@/utils/numberFormat'
import {
  sortInventoryLinesByItemCode,
  buildItemCodeRowSpans,
  withProductMergeColumns,
} from '@/utils/inventoryLineMerge'

const props = defineProps({
  open: { type: Boolean, default: false },
  pageMode: { type: Boolean, default: false },
  listPath: { type: String, default: '' },
  editRecord: { type: Object, default: null },
})

const emit = defineEmits(['update:open', 'saved'])

const isEdit = computed(() => Boolean(props.editRecord?.id))

const {
  isActive,
  shellTitle,
  handleCancel: onShellCancel,
  closeAfterSave,
} = useFormCreateModal(props, emit, {
  listPath: '/inventory/transfer',
  getTitle: () => (isEdit.value ? '编辑调拨单' : '新增调拨单'),
})

const saving = ref(false)
const pickerOpen = ref(false)

const form = reactive({
  docNo: '',
  fromLocationType: INBOUND_LOCATION_TYPE.WAREHOUSE,
  toLocationType: INBOUND_LOCATION_TYPE.WAREHOUSE,
  fromWarehouse: undefined,
  toWarehouse: undefined,
  transferDate: dayjs().format('YYYY-MM-DD'),
  creator: 'admin1',
  remark: '',
  lineItems: [],
})

const fromLocationOpts = computed(() => {
  void warehouseState.warehouses
  void materialBatchState.tanks
  return getInboundLocationSelectOptions(form.fromLocationType || INBOUND_LOCATION_TYPE.WAREHOUSE)
})
const toLocationOpts = computed(() => {
  void warehouseState.warehouses
  void materialBatchState.tanks
  return getInboundLocationSelectOptions(form.toLocationType || INBOUND_LOCATION_TYPE.WAREHOUSE)
})

const lineColumns = [
  { title: '序号', key: 'index', width: 56, align: 'center', fixed: 'left' },
  { title: '产品名称', key: 'itemName', dataIndex: 'itemName', width: 140, ellipsis: true },
  { title: '编码', key: 'itemCode', dataIndex: 'itemCode', width: 130, ellipsis: true },
  { title: '规格型号', key: 'specModel', dataIndex: 'specModel', width: 110, ellipsis: true },
  { title: '当前库存数量', key: 'stockQty', width: 120, align: 'right' },
  { title: '调拨数量', key: 'qty', width: 150 },
  { title: '操作', key: 'action', width: 72, fixed: 'right' },
]

const displayLines = computed(() => sortInventoryLinesByItemCode(form.lineItems))
const lineRowSpans = computed(() => buildItemCodeRowSpans(displayLines.value))
const displayColumns = computed(() => withProductMergeColumns(lineColumns, lineRowSpans.value))

function displayCell(val) {
  const t = String(val ?? '').trim()
  return t || '—'
}

function formatStockQty(record) {
  return formatQtyWithUnit(record?.bookQty, record?.unit)
}

function resetForm() {
  Object.assign(form, {
    docNo: '',
    fromLocationType: INBOUND_LOCATION_TYPE.WAREHOUSE,
    toLocationType: INBOUND_LOCATION_TYPE.WAREHOUSE,
    fromWarehouse: undefined,
    toWarehouse: undefined,
    transferDate: dayjs().format('YYYY-MM-DD'),
    creator: 'admin1',
    remark: '',
    lineItems: [],
  })
}

function loadEdit(record) {
  const fromType = resolveInboundLocationType(record.fromWarehouse)
  const toType = resolveInboundLocationType(record.toWarehouse)
  Object.assign(form, {
    docNo: record.docNo || '',
    fromLocationType: fromType,
    toLocationType: toType,
    fromWarehouse: record.fromWarehouse,
    toWarehouse: record.toWarehouse,
    transferDate: record.transferDate || dayjs().format('YYYY-MM-DD'),
    creator: record.creator || record.applicant || 'admin1',
    remark: record.remark || '',
    lineItems: (record.lineItems || []).map((l) => createTransferLine({ ...l })),
  })
}

watch(
  () => [isActive.value, props.editRecord?.id],
  () => {
    if (!isActive.value) return
    if (props.editRecord) loadEdit(props.editRecord)
    else resetForm()
  },
  { immediate: true },
)

function onFromLocationTypeChange() {
  form.fromWarehouse = clearLocationIfTypeMismatch(form.fromWarehouse, form.fromLocationType)
  form.lineItems = []
}

function onToLocationTypeChange() {
  form.toWarehouse = clearLocationIfTypeMismatch(form.toWarehouse, form.toLocationType)
}

function onFromWarehouseChange() {
  form.lineItems = []
}

function openPicker() {
  if (!form.fromWarehouse) {
    message.warning('请先选择调出位置')
    return
  }
  pickerOpen.value = true
}

function onPickerConfirm(rows) {
  ;(rows || []).forEach((row) => {
    const exists = form.lineItems.some(
      (l) => l.itemCode === row.itemCode && (l.batchId || '') === (row.batchId || ''),
    )
    if (exists) return
    form.lineItems.push(
      createTransferLine({
        itemCode: row.itemCode,
        itemName: row.itemName,
        itemType: row.itemType || '物料',
        specModel: row.specModel || '',
        material: row.material || '',
        variantSummary: row.variantSummary || '',
        unit: row.unit,
        bookQty: row.qty,
        qty: row.qty,
        batchId: row.batchId || '',
        batchNo: row.batchNo || '',
        salesOrderId: row.salesOrderId || '',
        salesOrderNo: row.salesOrderNo || '',
        salesLineId: row.salesLineId || '',
        locationNo: row.locationNo || '',
      }),
    )
  })
}

function removeLine(id) {
  form.lineItems = form.lineItems.filter((l) => l.id !== id)
}

function handleSave() {
  saving.value = true
  const payload = {
    docNo: form.docNo,
    fromWarehouse: form.fromWarehouse,
    toWarehouse: form.toWarehouse,
    transferDate: form.transferDate,
    creator: form.creator,
    applicant: form.creator,
    remark: form.remark,
    lineItems: form.lineItems,
  }
  const res = isEdit.value
    ? updateTransferOrder(props.editRecord.id, { ...payload, id: props.editRecord.id })
    : addTransferOrder(payload)
  saving.value = false
  if (!res.ok) {
    message.warning(res.message || '保存失败')
    return
  }
  message.success(isEdit.value ? '调拨单已更新' : '调拨单已创建')
  emit('saved')
  closeAfterSave()
}

function handleSaveAndConfirm() {
  saving.value = true
  const payload = {
    id: isEdit.value ? props.editRecord.id : undefined,
    docNo: form.docNo,
    fromWarehouse: form.fromWarehouse,
    toWarehouse: form.toWarehouse,
    transferDate: form.transferDate,
    creator: form.creator,
    applicant: form.creator,
    remark: form.remark,
    lineItems: form.lineItems,
  }
  const res = saveAndConfirmTransfer(payload)
  saving.value = false
  if (!res.ok) {
    message.warning(res.message || '保存并确认失败')
    return
  }
  message.success('已保存并确认调拨')
  emit('saved')
  closeAfterSave()
}
</script>

<style lang="less" scoped>
.form-layout {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.section-block {
  background: #fff;
  border-radius: 6px;
  padding: 16px;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.05);
}
.section-title {
  font-size: 14px;
  font-weight: 600;
  margin-bottom: 12px;
}
.line-toolbar {
  margin-bottom: 8px;
}
.hint {
  font-size: 12px;
  color: rgba(0, 0, 0, 0.45);
}
.danger-link {
  color: #ff4d4f;
}
.header-form :deep(.ant-form-item) {
  margin-bottom: 0;
  width: 100%;
}
.qty-with-unit {
  display: flex;
  align-items: center;
  gap: 6px;
  width: 100%;
}
.qty-input {
  flex: 1;
  min-width: 0;
}
.qty-unit {
  flex: 0 0 auto;
  color: rgba(0, 0, 0, 0.65);
  white-space: nowrap;
}
</style>
