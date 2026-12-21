<template>
  <a-modal
    :open="open"
    title="新增辅助设备"
    :width="modalWidth"
    :mask-closable="false"
    destroy-on-close
    @cancel="handleCancel"
  >
    <DeviceFormBody
      ref="bodyRef"
      :form="form"
      :rules="rules"
      :category-options="categoryOptions"
      :work-center-options="workCenterOptions"
      :show-capacity="showCapacity"
      :vessel="vessel"
      :holds-batch="holdsBatch"
    />
    <template #footer>
      <a-button @click="handleCancel">取消</a-button>
      <a-button type="primary" @click="handleOk">确定</a-button>
    </template>
  </a-modal>
</template>

<script>
export default { name: 'DeviceAuxiliaryCreateModal' }
</script>

<script setup>
import { computed, reactive, ref, watch } from 'vue'
import { Modal, message } from 'ant-design-vue'
import {
  EQUIPMENT_OCCUPY_STATUS,
  EQUIPMENT_STATUS,
  isVesselCategory,
  needsCapacityFields,
  validateVesselCapacity,
} from '@/mock/equipmentSeed'
import { equipmentState, listCategorySelectOptions } from '@/store/equipmentStore'
import {
  formatWorkCenterLabel,
  listEnabledWorkCenters,
  workCenterState,
} from '@/store/workCenterStore'
import DeviceFormBody from './DeviceFormBody.vue'

const props = defineProps({
  open: { type: Boolean, default: false },
  reservedCodes: { type: Array, default: () => [] },
})
const emit = defineEmits(['update:open', 'confirm'])

const modalWidth = 'min(1200px, 90vw)'
const bodyRef = ref(null)
const form = reactive(emptyForm())
const snapshot = ref('')

const categoryOptions = computed(() => listCategorySelectOptions())

const workCenterOptions = computed(() => {
  void workCenterState.centers
  return listEnabledWorkCenters().map((row) => ({
    value: row.id,
    label: `${row.code || ''} ${row.name || ''}`.trim() || formatWorkCenterLabel(row.id),
  }))
})

const vessel = computed(() => isVesselCategory(form.category))
const showCapacity = computed(() => needsCapacityFields(form))
const holdsBatch = computed(
  () =>
    form.occupyStatus === EQUIPMENT_OCCUPY_STATUS.OCCUPIED ||
    form.occupyStatus === EQUIPMENT_OCCUPY_STATUS.WAIT_DISCHARGE,
)

const rules = computed(() => {
  const next = {
    name: [{ required: true, message: '请输入设备名称', trigger: 'blur' }],
    category: [{ required: true, message: '请选择设备类型', trigger: 'change' }],
    status: [{ required: true, message: '请选择设备状态', trigger: 'change' }],
  }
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
    handoffTank: false,
    handoffItemId: undefined,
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

function formSignature() {
  return JSON.stringify(form)
}

watch(
  () => props.open,
  (open) => {
    if (!open) return
    Object.assign(form, emptyForm())
    snapshot.value = formSignature()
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

function closeModal() {
  emit('update:open', false)
}

function handleCancel() {
  if (formSignature() === snapshot.value) {
    closeModal()
    return
  }
  Modal.confirm({
    title: '内容未保存，确认离开？',
    okText: '离开',
    cancelText: '继续编辑',
    onOk: () => closeModal(),
  })
}

async function handleOk() {
  const ok = await bodyRef.value?.validate?.()
  if (ok === false) return
  const capacityCheck = validateVesselCapacity(form)
  if (!capacityCheck.ok) {
    message.warning(capacityCheck.message)
    return
  }
  const code = String(form.code || '').trim()
  const taken =
    code &&
    ((props.reservedCodes || []).includes(code) ||
      (equipmentState.devices || []).some((row) => row.code === code))
  if (taken) {
    message.warning(`设备编码「${code}」已存在`)
    return
  }
  emit('confirm', {
    ...form,
    code,
    name: String(form.name || '').trim(),
    serialNo: String(form.serialNo || '').trim(),
  })
  closeModal()
}
</script>
