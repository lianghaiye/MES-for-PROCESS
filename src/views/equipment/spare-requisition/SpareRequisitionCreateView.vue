<template>
  <FormCreateShell page-mode title="申请备件" :list-path="LIST_PATH" @cancel="goBack">
    <template #footer>
      <a-button @click="goBack">取消</a-button>
      <a-button type="primary" :loading="submitting" @click="handleSubmit">提交申领</a-button>
    </template>

    <a-alert
      v-if="autoApproveEnabled"
      type="info"
      show-icon
      class="auto-approve-tip"
      message="已开启「备件申领」自动审批：提交后将直接审核通过并生成备件出库单。"
    />

    <div class="modal-basic-card section-block">
      <div class="section-title">基本信息</div>
      <a-form layout="inline" class="header-form horizontal-form" :model="form">
        <a-row :gutter="[12, 12]" style="width: 100%">
          <a-col :span="12">
            <a-form-item label="申请部门">
              <a-input v-model:value="form.dept" size="small" placeholder="如：设备部" />
            </a-form-item>
          </a-col>
          <a-col :span="12">
            <a-form-item label="发货仓库">
              <a-select
                v-model:value="form.warehouse"
                allow-clear
                size="small"
                show-search
                option-filter-prop="label"
                :options="warehouseOpts"
                placeholder="请选择发货仓库"
                style="width: 100%"
                @change="onHeaderWarehouseChange"
              />
            </a-form-item>
          </a-col>
          <a-col :span="12">
            <a-form-item label="关联设备">
              <EquipmentDeviceMultiSelect
                v-model="form.equipmentIds"
                compact
                count-unit="台"
                picker-title="选择关联设备"
                placeholder="选择设备"
              />
            </a-form-item>
          </a-col>
          <a-col :span="12">
            <a-form-item label="关联工单">
              <EquipmentOrderMultiSelect
                v-model="form.relatedOrderKeys"
                compact
                count-unit="单"
                placeholder="选择工单"
              />
            </a-form-item>
          </a-col>
          <a-col :span="24">
            <a-form-item label="备注" class="remark-item">
              <a-textarea v-model:value="form.remark" :rows="2" size="small" allow-clear />
            </a-form-item>
          </a-col>
        </a-row>
      </a-form>
    </div>

    <div class="section-block">
      <div class="section-title">申领明细</div>
      <a-table
        :columns="columns"
        :data-source="form.lines"
        row-key="id"
        size="small"
        bordered
        :pagination="false"
        :locale="{ emptyText: '请添加备件明细' }"
      >
        <template #bodyCell="{ column, record, index }">
          <template v-if="column.key === 'index'">{{ index + 1 }}</template>
          <template v-else-if="column.key === 'spare'">
            <SparePartSelect
              :model-value="record.sparePartId ? [record.sparePartId] : []"
              show-more
              placeholder="选择备件，可多选拆行"
              @update:model-value="(ids) => onSpareChange(record, ids)"
            />
          </template>
          <template v-else-if="column.key === 'spec'">{{ record.specModel || '—' }}</template>
          <template v-else-if="column.key === 'unit'">{{ record.unit || '—' }}</template>
          <template v-else-if="column.key === 'stock'">
            {{ formatStock(record) }}
          </template>
          <template v-else-if="column.key === 'qty'">
            <a-input-number
              v-model:value="record.shipQty"
              size="small"
              :min="0.001"
              :precision="3"
              style="width: 100%"
            />
          </template>
          <template v-else-if="column.key === 'warehouse'">
            <a-select
              v-model:value="record.shipWarehouse"
              allow-clear
              size="small"
              show-search
              option-filter-prop="label"
              :options="warehouseOpts"
              placeholder="请选择"
              style="width: 100%"
              @change="() => refreshLineStock(record)"
            />
          </template>
          <template v-else-if="column.key === 'action'">
            <a-button type="link" size="small" danger @click="removeLine(record)">删除</a-button>
          </template>
        </template>
      </a-table>
      <a class="add-line-link" @click.prevent="addLine">添加明细行</a>
    </div>
  </FormCreateShell>
</template>

<script>
export default { name: 'SpareRequisitionCreateView' }
</script>

<script setup>
import { computed, reactive, ref } from 'vue'
import { Modal, message } from 'ant-design-vue'
import FormCreateShell from '@/components/FormCreateShell.vue'
import { useFormCreatePage } from '@/composables/useFormCreatePage'
import { getWarehouseSelectOptions, warehouseState } from '@/store/warehouseStore'
import { getStockQty } from '@/store/stockStore'
import { getEquipmentSparePartById } from '@/store/equipmentSparePartStore'
import { getDeviceById } from '@/store/equipmentStore'
import { AUTO_APPROVE_TYPES, isAutoApproveEnabled } from '@/store/functionParamStore'
import { SPARE_DEFAULT_WAREHOUSE, submitSpareRequisition } from '@/store/spareRequisitionStore'
import { resolveRelatedOrdersFromKeys } from '@/utils/equipmentOrderOptions'
import EquipmentDeviceMultiSelect from '@/views/equipment/components/EquipmentDeviceMultiSelect.vue'
import EquipmentOrderMultiSelect from '@/views/equipment/components/EquipmentOrderMultiSelect.vue'
import SparePartSelect from '@/views/equipment/spare-parts/components/SparePartSelect.vue'

const LIST_PATH = '/equipment/spare-requisition'
const { goBack } = useFormCreatePage(() => LIST_PATH)

const submitting = ref(false)
const form = reactive({
  dept: '设备部',
  warehouse: SPARE_DEFAULT_WAREHOUSE,
  equipmentIds: [],
  relatedOrderKeys: [],
  remark: '',
  lines: [],
})
/** 表头发货仓变更前值，用于同步明细确认（对齐出库单） */
const prevHeaderWarehouse = ref(form.warehouse)

const autoApproveEnabled = computed(() =>
  isAutoApproveEnabled(AUTO_APPROVE_TYPES.SPARE_REQUISITION),
)

const warehouseOpts = computed(() => {
  void warehouseState.warehouses
  return getWarehouseSelectOptions()
})

const columns = [
  { title: '序号', key: 'index', width: 56, align: 'center' },
  { title: '备件', key: 'spare', width: 240 },
  { title: '规格型号', key: 'spec', width: 120 },
  { title: '单位', key: 'unit', width: 72 },
  { title: '可用库存', key: 'stock', width: 110, align: 'right' },
  { title: '申领数量', key: 'qty', width: 120 },
  { title: '发货仓库', key: 'warehouse', width: 160 },
  { title: '操作', key: 'action', width: 72 },
]

let lineSeq = 0
/** 新建明细默认带入表头发货仓（对齐出库单） */
function resolveDefaultLineWarehouse() {
  return form.warehouse || ''
}

function createEmptyLine() {
  lineSeq += 1
  return {
    id: `tmp-${Date.now()}-${lineSeq}`,
    sparePartId: '',
    itemCode: '',
    itemName: '',
    specModel: '',
    unit: '个',
    shipQty: null,
    shipWarehouse: resolveDefaultLineWarehouse(),
    warehouseStockQty: null,
  }
}

function addLine() {
  form.lines.push(createEmptyLine())
}

addLine()

function removeLine(record) {
  const idx = form.lines.findIndex((l) => l.id === record.id)
  if (idx >= 0) form.lines.splice(idx, 1)
}

function fillLineFromPart(line, part) {
  if (!part) {
    line.sparePartId = ''
    line.itemCode = ''
    line.itemName = ''
    line.specModel = ''
    line.unit = '个'
    line.warehouseStockQty = null
    return
  }
  line.sparePartId = part.id
  line.itemCode = part.code
  line.itemName = part.name
  line.specModel = part.spec || ''
  line.unit = part.unit || '个'
  // 明细仓库优先沿用当前行/表头；表头为空时再回退备件默认仓
  if (!line.shipWarehouse) {
    line.shipWarehouse =
      resolveDefaultLineWarehouse() || part.defaultWarehouseName || SPARE_DEFAULT_WAREHOUSE
  }
  refreshLineStock(line)
}

/** 多选备件：当前行填第一项，其余自动拆成新明细行（去重已有备件） */
function onSpareChange(record, ids) {
  const selected = Array.isArray(ids) ? ids.filter(Boolean) : []
  if (!selected.length) {
    fillLineFromPart(record, null)
    return
  }

  const usedElsewhere = new Set(
    form.lines.filter((l) => l.id !== record.id && l.sparePartId).map((l) => l.sparePartId),
  )
  const unique = []
  selected.forEach((id) => {
    if (usedElsewhere.has(id) || unique.includes(id)) return
    unique.push(id)
  })
  if (!unique.length) {
    message.warning('所选备件已在其他明细行中')
    fillLineFromPart(record, null)
    return
  }

  const [firstId, ...restIds] = unique
  fillLineFromPart(record, getEquipmentSparePartById(firstId))

  const insertAt = form.lines.findIndex((l) => l.id === record.id)
  restIds.forEach((id, offset) => {
    const line = createEmptyLine()
    fillLineFromPart(line, getEquipmentSparePartById(id))
    form.lines.splice(insertAt + 1 + offset, 0, line)
  })
}

function refreshLineStock(record) {
  if (!record.itemCode || !record.shipWarehouse) {
    record.warehouseStockQty = null
    return
  }
  record.warehouseStockQty = getStockQty(record.shipWarehouse, record.itemCode)
}

function formatStock(record) {
  if (record.warehouseStockQty == null || record.warehouseStockQty === '') return '—'
  const unit = record.unit || ''
  return `${record.warehouseStockQty}${unit}`
}

/** 表头发货仓变更：有明细时确认是否同步（对齐出库单） */
function onHeaderWarehouseChange(newVal) {
  const oldVal = prevHeaderWarehouse.value
  const changed = newVal !== oldVal
  prevHeaderWarehouse.value = newVal

  if (!changed || !newVal || !form.lines.length) return

  Modal.confirm({
    title: '发货仓库已修改，是否同步修改明细仓库？',
    okText: '是',
    cancelText: '否',
    onOk: () => {
      form.lines.forEach((line) => {
        line.shipWarehouse = newVal
        refreshLineStock(line)
      })
    },
  })
}

function buildEquipmentSnapshot() {
  const devices = (form.equipmentIds || []).map((id) => getDeviceById(id)).filter(Boolean)
  return {
    equipmentIds: devices.map((d) => d.id),
    equipmentCode: devices
      .map((d) => d.code)
      .filter(Boolean)
      .join('、'),
    equipmentName: devices
      .map((d) => d.name)
      .filter(Boolean)
      .join('、'),
    equipments: devices.map((d) => ({
      id: d.id,
      code: d.code || '',
      name: d.name || '',
    })),
  }
}

function buildRelatedOrderSnapshot() {
  const relatedOrders = resolveRelatedOrdersFromKeys(form.relatedOrderKeys || [])
  const repairNos = relatedOrders
    .filter((o) => o.orderType === 'repair')
    .map((o) => o.orderNo)
    .filter(Boolean)
  const maintainNos = relatedOrders
    .filter((o) => o.orderType === 'maintain')
    .map((o) => o.orderNo)
    .filter(Boolean)
  return {
    relatedOrderKeys: relatedOrders.map((o) => o.key),
    relatedOrders,
    repairOrderNo: repairNos.join('、'),
    maintainOrderNo: maintainNos.join('、'),
  }
}

async function handleSubmit() {
  const lines = form.lines.filter((l) => l.sparePartId || l.itemCode)
  if (!lines.length) {
    message.warning('请至少添加一条备件明细')
    return
  }
  for (const line of lines) {
    if (!String(line.shipWarehouse || '').trim()) {
      message.warning(`「${line.itemName || line.itemCode}」请选择发货仓库`)
      return
    }
  }
  submitting.value = true
  try {
    const payload = {
      dept: form.dept,
      warehouse: form.warehouse || lines[0]?.shipWarehouse || '',
      remark: form.remark,
      lines,
      ...buildEquipmentSnapshot(),
      ...buildRelatedOrderSnapshot(),
    }
    const res = submitSpareRequisition(payload)
    if (!res.ok) {
      message.warning(res.message)
      return
    }
    const nos = res.record?.outboundDocNo
    message.success(nos ? `提交成功，已生成出库单 ${nos}` : '提交成功，待审核')
    goBack()
  } finally {
    submitting.value = false
  }
}

addLine()
</script>

<style lang="less" scoped>
.auto-approve-tip {
  margin-bottom: 8px;
}

.section-block {
  margin-bottom: 8px;
}

.section-title {
  margin-bottom: 8px;
  font-size: 14px;
  font-weight: 600;
  color: #1f2329;
}

.add-line-link {
  display: inline-block;
  margin-top: 8px;
  color: #1677ff;
  cursor: pointer;
}
</style>
