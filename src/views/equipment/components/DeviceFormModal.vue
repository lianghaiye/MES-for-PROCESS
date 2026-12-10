<template>
  <a-modal
    :open="open"
    :title="record?.id ? '编辑设备' : '新增设备'"
    :confirm-loading="saving"
    destroy-on-close
    width="720px"
    :mask-closable="false"
    @ok="handleSave"
    @cancel="emit('update:open', false)"
  >
    <div class="modal-basic-card">
      <div class="section-title">基本信息</div>
      <a-form
        ref="formRef"
        :model="form"
        :rules="rules"
        layout="inline"
        class="header-form horizontal-form"
      >
        <a-row :gutter="[12, 8]" style="width: 100%">
          <a-col :span="8">
            <a-form-item label="设备编码" name="code">
              <a-input
                v-model:value="form.code"
                size="small"
                allow-clear
                placeholder="空则自动生成"
              />
            </a-form-item>
          </a-col>
          <a-col :span="8">
            <a-form-item label="设备名称" name="name">
              <a-input
                v-model:value="form.name"
                size="small"
                allow-clear
                placeholder="请输入设备名称"
              />
            </a-form-item>
          </a-col>
          <a-col :span="8">
            <a-form-item label="设备类型" name="category">
              <a-select
                v-model:value="form.category"
                size="small"
                :options="categoryOptions"
                placeholder="请选择"
              />
            </a-form-item>
          </a-col>
          <a-col :span="8">
            <a-form-item label="设备序列号" name="serialNo">
              <a-input
                v-model:value="form.serialNo"
                size="small"
                allow-clear
                placeholder="选填，厂家序列号"
              />
            </a-form-item>
          </a-col>
          <a-col :span="8">
            <a-form-item label="规格型号" name="model">
              <a-input v-model:value="form.model" size="small" allow-clear placeholder="选填" />
            </a-form-item>
          </a-col>
          <a-col :span="8">
            <a-form-item label="所属工作中心" name="workCenterId">
              <a-select
                v-model:value="form.workCenterId"
                size="small"
                :options="workCenterOptions"
                allow-clear
                show-search
                option-filter-prop="label"
                placeholder="请选择工作中心"
              />
            </a-form-item>
          </a-col>
          <a-col :span="8">
            <a-form-item label="安装位置" name="location">
              <a-input
                v-model:value="form.location"
                size="small"
                allow-clear
                placeholder="如：A区-01"
              />
            </a-form-item>
          </a-col>
          <a-col :span="8">
            <a-form-item label="设备状态" name="status">
              <a-select
                v-model:value="form.status"
                size="small"
                :options="EQUIPMENT_STATUS_OPTIONS"
                placeholder="请选择"
              />
            </a-form-item>
          </a-col>
          <a-col :span="8">
            <a-form-item label="库存存放点" name="asStockLocation">
              <a-checkbox v-model:checked="form.asStockLocation">作为库存存放点</a-checkbox>
            </a-form-item>
          </a-col>
          <a-col v-if="form.asStockLocation" :span="24">
            <p class="vessel-hint">
              勾选后保存会同步生成或更新库存「储罐位置」（同码挂接），供产出/投料选去向；罐容取公称容积；库存责任人同步为位置仓管员。
            </p>
          </a-col>
          <a-col v-if="form.asStockLocation" :span="8">
            <a-form-item label="库存责任人" name="stockKeeperName">
              <a-input
                v-model:value="form.stockKeeperName"
                size="small"
                allow-clear
                placeholder="同步到库存位置仓管员"
              />
            </a-form-item>
          </a-col>
          <template v-if="showCapacity">
            <a-col :span="8">
              <a-form-item label="公称容积" name="nominalCapacity">
                <a-input-number
                  v-model:value="form.nominalCapacity"
                  size="small"
                  :min="0.001"
                  :precision="3"
                  style="width: 100%"
                  placeholder="设计容积"
                />
              </a-form-item>
            </a-col>
            <a-col :span="8">
              <a-form-item label="工作容积" name="workingCapacity" extra="留空则只按公称容积限制">
                <a-input-number
                  v-model:value="form.workingCapacity"
                  size="small"
                  :min="0.001"
                  :precision="3"
                  style="width: 100%"
                  placeholder="运行上限，不超过公称容积"
                />
              </a-form-item>
            </a-col>
            <a-col :span="8">
              <a-form-item label="容积单位" name="capacityUnit">
                <a-select
                  v-model:value="form.capacityUnit"
                  size="small"
                  :options="CAPACITY_UNIT_OPTIONS"
                  placeholder="请选择"
                />
              </a-form-item>
            </a-col>
            <template v-if="vessel">
              <a-col :span="8">
                <a-form-item label="占釜状态" name="occupyStatus">
                  <a-select
                    v-model:value="form.occupyStatus"
                    size="small"
                    :options="EQUIPMENT_OCCUPY_STATUS_OPTIONS"
                    placeholder="请选择"
                  />
                </a-form-item>
              </a-col>
              <a-col v-if="holdsBatch" :span="8">
                <a-form-item label="占用批次" name="occupiedBatchNo">
                  <a-input
                    v-model:value="form.occupiedBatchNo"
                    size="small"
                    allow-clear
                    placeholder="当前占用的批次号，可空"
                  />
                </a-form-item>
              </a-col>
            </template>
          </template>
          <a-col :span="8">
            <a-form-item label="责任人" name="responsible">
              <a-input
                v-model:value="form.responsible"
                size="small"
                allow-clear
                placeholder="选填"
              />
            </a-form-item>
          </a-col>
          <a-col :span="8">
            <a-form-item label="生产厂家" name="manufacturer">
              <a-input
                v-model:value="form.manufacturer"
                size="small"
                allow-clear
                placeholder="选填"
              />
            </a-form-item>
          </a-col>
          <a-col :span="8">
            <a-form-item label="投用日期" name="installDate">
              <a-date-picker
                v-model:value="installDateValue"
                size="small"
                value-format="YYYY-MM-DD"
                style="width: 100%"
                allow-clear
              />
            </a-form-item>
          </a-col>
          <a-col :span="24">
            <a-form-item label="备注" name="remark" class="remark-item">
              <a-textarea
                v-model:value="form.remark"
                :rows="2"
                size="small"
                allow-clear
                placeholder="选填"
              />
            </a-form-item>
          </a-col>
        </a-row>
      </a-form>
    </div>
  </a-modal>
</template>

<script setup>
/**
 * 流程设备台账：分类主数据 + 工作中心 + 库存存放点/容积占釜 + 序列号
 */
import { computed, reactive, ref, watch } from 'vue'
import { message } from 'ant-design-vue'
import {
  CAPACITY_UNIT_OPTIONS,
  EQUIPMENT_OCCUPY_STATUS,
  EQUIPMENT_OCCUPY_STATUS_OPTIONS,
  EQUIPMENT_STATUS,
  EQUIPMENT_STATUS_OPTIONS,
  isVesselCategory,
  needsCapacityFields,
  validateVesselCapacity,
} from '@/mock/equipmentSeed'
import { addDevice, listCategorySelectOptions, updateDevice } from '@/store/equipmentStore'
import {
  formatWorkCenterLabel,
  listEnabledWorkCenters,
  workCenterState,
} from '@/store/workCenterStore'

const props = defineProps({
  open: { type: Boolean, default: false },
  record: { type: Object, default: null },
})
const emit = defineEmits(['update:open', 'saved'])

const formRef = ref(null)
const saving = ref(false)
const form = reactive(emptyForm())

const categoryOptions = computed(() => {
  const rows = listCategorySelectOptions()
  return rows.length ? rows : []
})

const workCenterOptions = computed(() => {
  void workCenterState.centers
  const rows = listEnabledWorkCenters().map((row) => ({
    value: row.id,
    label: `${row.code || ''} ${row.name || ''}`.trim(),
  }))
  const currentId = String(form.workCenterId || '').trim()
  if (currentId && !rows.some((row) => row.value === currentId)) {
    rows.unshift({ value: currentId, label: formatWorkCenterLabel(currentId) })
  }
  return rows
})

const installDateValue = computed({
  get: () => form.installDate || undefined,
  set: (v) => {
    form.installDate = v || ''
  },
})

const vessel = computed(() => isVesselCategory(form.category))
const showCapacity = computed(() => needsCapacityFields(form))
const holdsBatch = computed(
  () =>
    form.occupyStatus === EQUIPMENT_OCCUPY_STATUS.OCCUPIED ||
    form.occupyStatus === EQUIPMENT_OCCUPY_STATUS.WAIT_DISCHARGE,
)

const rules = computed(() => {
  const base = {
    name: [{ required: true, message: '请输入设备名称', trigger: 'blur' }],
    category: [{ required: true, message: '请选择设备类型', trigger: 'change' }],
    status: [{ required: true, message: '请选择设备状态', trigger: 'change' }],
  }
  const next = { ...base }
  if (form.asStockLocation) {
    next.stockKeeperName = [{ required: true, message: '请填写库存责任人', trigger: 'blur' }]
  }
  return next
})

function emptyForm() {
  return {
    code: '',
    name: '',
    category: '公用工程',
    serialNo: '',
    asStockLocation: false,
    stockKeeperName: '',
    model: '',
    workCenterId: undefined,
    location: '',
    status: EQUIPMENT_STATUS.IN_USE,
    nominalCapacity: null,
    workingCapacity: null,
    capacityUnit: 'L',
    occupyStatus: EQUIPMENT_OCCUPY_STATUS.CLEAN,
    occupiedBatchNo: '',
    responsible: '',
    manufacturer: '',
    installDate: '',
    remark: '',
  }
}

function clearCapacityFields({ clearOccupy = true } = {}) {
  form.nominalCapacity = null
  form.workingCapacity = null
  form.capacityUnit = ''
  if (clearOccupy) {
    form.occupyStatus = ''
    form.occupiedBatchNo = ''
  }
}

watch(
  () => [props.open, props.record],
  ([open]) => {
    if (!open) return
    const r = props.record
    Object.assign(form, emptyForm(), r ? { ...r } : {})
    if (!form.workCenterId) form.workCenterId = undefined
    if (r && !needsCapacityFields(form)) {
      clearCapacityFields()
    } else if (r && !isVesselCategory(form.category)) {
      form.occupyStatus = ''
      form.occupiedBatchNo = ''
    }
  },
)

watch(
  () => form.category,
  (category, prev) => {
    if (!props.open || category === prev) return
    if (isVesselCategory(category)) {
      if (!form.capacityUnit) form.capacityUnit = 'L'
      if (!form.occupyStatus) form.occupyStatus = EQUIPMENT_OCCUPY_STATUS.CLEAN
      return
    }
    form.occupyStatus = ''
    form.occupiedBatchNo = ''
    if (!form.asStockLocation) clearCapacityFields({ clearOccupy: false })
  },
)

watch(
  () => form.asStockLocation,
  (checked, prev) => {
    if (!props.open || checked === prev) return
    if (checked) {
      if (!form.capacityUnit) form.capacityUnit = 'L'
      if (!form.stockKeeperName && form.responsible) form.stockKeeperName = form.responsible
      return
    }
    form.stockKeeperName = ''
    if (!isVesselCategory(form.category)) clearCapacityFields()
  },
)

async function handleSave() {
  try {
    await formRef.value?.validate()
  } catch {
    return
  }
  const capacityCheck = validateVesselCapacity(form)
  if (!capacityCheck.ok) {
    message.warning(capacityCheck.message)
    return
  }
  saving.value = true
  try {
    const payload = {
      ...form,
      serialNo: String(form.serialNo || '').trim(),
      inspPlanId: '',
      mainPlanId: '',
    }
    const res = props.record?.id ? updateDevice(props.record.id, payload) : addDevice(payload)
    if (!res.ok) {
      message.warning(res.message || '保存失败')
      return
    }
    if (res.device?.asStockLocation && res.device.inventoryLocationId) {
      message.success(`保存成功，已挂接库存位置 ${res.device.inventoryLocationId}`)
    } else {
      message.success('保存成功')
    }
    emit('update:open', false)
    emit('saved')
  } finally {
    saving.value = false
  }
}
</script>

<style scoped>
.section-title {
  margin-bottom: 8px;
  font-size: 14px;
  font-weight: 600;
  color: #1f2329;
}
.vessel-hint {
  margin: 0 0 4px;
  padding: 8px 12px;
  font-size: 13px;
  line-height: 1.5;
  color: #307068;
  background: #e7f3f1;
  border-radius: 6px;
}
</style>
