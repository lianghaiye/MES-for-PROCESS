<template>
  <FormCreateShell
    v-if="pageMode"
    page-mode
    :title="pageTitle"
    :list-path="listPath"
    @cancel="goBack"
  >
    <template #footer>
      <a-button @click="goBack">取消</a-button>
      <a-button type="primary" :loading="saving" :disabled="loading" @click="handleSave">
        保存
      </a-button>
    </template>
    <a-skeleton v-if="loading" active :paragraph="{ rows: 8 }" />
    <div v-else class="device-form-page">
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
      <DeviceAuxiliarySection
        :main-device-id="recordId"
        :main-code="form.code"
        :existing-ids="auxiliaryIds"
        :drafts="auxiliaryDrafts"
        @update:existing-ids="auxiliaryIds = $event"
        @update:drafts="auxiliaryDrafts = $event"
      />
    </div>
  </FormCreateShell>

  <a-modal
    v-else
    :open="open"
    :title="record?.id ? '编辑设备' : '新增设备'"
    :confirm-loading="saving"
    destroy-on-close
    width="720px"
    :mask-closable="false"
    @ok="handleSave"
    @cancel="emit('update:open', false)"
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
  </a-modal>
</template>

<script>
export default { name: 'DeviceFormModal' }
</script>

<script setup>
/**
 * 设备新增/编辑：支持弹窗与新标签页（page-mode，对齐新增备件）
 */
import { computed, reactive, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { message } from 'ant-design-vue'
import FormCreateShell from '@/components/FormCreateShell.vue'
import { useFormCreatePage } from '@/composables/useFormCreatePage'
import {
  EQUIPMENT_OCCUPY_STATUS,
  EQUIPMENT_STATUS,
  isVesselCategory,
  needsCapacityFields,
  validateVesselCapacity,
} from '@/mock/equipmentSeed'
import {
  getDeviceById,
  listCategorySelectOptions,
  saveDeviceWithAuxiliaries,
} from '@/store/equipmentStore'
import {
  formatWorkCenterLabel,
  listEnabledWorkCenters,
  workCenterState,
} from '@/store/workCenterStore'
import DeviceFormBody from './DeviceFormBody.vue'
import DeviceAuxiliarySection from './DeviceAuxiliarySection.vue'

const props = defineProps({
  open: { type: Boolean, default: false },
  record: { type: Object, default: null },
  pageMode: { type: Boolean, default: false },
  listPath: { type: String, default: '/equipment/devices' },
})
const emit = defineEmits(['update:open', 'saved'])

const route = useRoute()
const { goBack } = useFormCreatePage(() => props.listPath)

const bodyRef = ref(null)
const saving = ref(false)
const loading = ref(false)
const recordId = ref('')
const form = reactive(emptyForm())
const auxiliaryIds = ref([])
const auxiliaryDrafts = ref([])

const pageTitle = computed(() => (recordId.value ? '编辑设备' : '新增设备'))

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

function fillForm(row = {}) {
  Object.assign(form, emptyForm(), row || {})
  if (!form.workCenterId) form.workCenterId = undefined
  if (row?.id && !needsCapacityFields(form)) {
    clearCapacityFields()
  } else if (row?.id && !isVesselCategory(form.category)) {
    form.occupyStatus = ''
    form.occupiedBatchNo = ''
  }
  auxiliaryIds.value = Array.isArray(row?.auxiliaryDeviceIds) ? [...row.auxiliaryDeviceIds] : []
  auxiliaryDrafts.value = []
}

function isDeviceFormRoute(path = route.path) {
  const p = String(path || '')
  if (p === '/equipment/devices/new') return true
  return /^\/equipment\/devices\/[^/]+\/edit$/.test(p)
}

function loadPage() {
  if (!props.pageMode) return
  if (!isDeviceFormRoute()) return
  const id = String(route.params.id || route.query.id || '').trim()
  recordId.value = id
  if (!id) {
    fillForm({})
    loading.value = false
    return
  }
  loading.value = true
  const row = getDeviceById(id)
  if (!row) {
    message.error('设备不存在')
    loading.value = false
    goBack()
    return
  }
  if (row.archived) {
    message.warning('已归档的设备不可编辑，请先取消归档')
    loading.value = false
    goBack()
    return
  }
  fillForm(row)
  loading.value = false
}

watch(
  () => [props.open, props.record],
  ([open]) => {
    if (props.pageMode || !open) return
    recordId.value = props.record?.id || ''
    fillForm(props.record || {})
  },
)

watch(
  () => route.fullPath,
  () => {
    if (props.pageMode) loadPage()
  },
  { immediate: true },
)

watch(
  () => form.category,
  (category, prev) => {
    if (category === prev) return
    if (loading.value) return
    if (!props.pageMode && !props.open) return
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
    if (checked === prev) return
    if (loading.value) return
    if (!props.pageMode && !props.open) return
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
  const ok = await bodyRef.value?.validate?.()
  if (ok === false) return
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
      auxiliaryDeviceIds: [...auxiliaryIds.value],
    }
    const id = recordId.value || props.record?.id
    const res = saveDeviceWithAuxiliaries({
      id,
      payload,
      newAuxiliaries: auxiliaryDrafts.value,
    })
    if (!res.ok) {
      message.warning(res.message || '保存失败')
      return
    }
    if (res.device?.asStockLocation && res.device.inventoryLocationId) {
      message.success(`保存成功，已挂接库存位置 ${res.device.inventoryLocationId}`)
    } else {
      message.success('保存成功')
    }
    if (props.pageMode) {
      goBack()
      return
    }
    emit('update:open', false)
    emit('saved')
  } finally {
    saving.value = false
  }
}
</script>

<style scoped>
.device-form-page {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
</style>
