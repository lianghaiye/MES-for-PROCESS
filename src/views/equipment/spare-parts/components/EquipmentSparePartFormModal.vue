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
      <a-button type="primary" :loading="saving" @click="handleSave">保存</a-button>
    </template>
    <a-skeleton v-if="loading" active :paragraph="{ rows: 8 }" />
    <div v-else class="spare-form-page">
      <SparePartFormBody
        ref="bodyRef"
        :form="form"
        :is-edit="!!recordId"
        :category-opts="categoryOpts"
        :warehouse-opts="warehouseOpts"
      />
    </div>
  </FormCreateShell>

  <a-modal
    v-else
    :open="open"
    :title="record?.id ? '编辑备件' : '新增备件'"
    :confirm-loading="saving"
    destroy-on-close
    :width="'90vw'"
    :style="{ maxWidth: '1100px' }"
    :mask-closable="false"
    @ok="handleSave"
    @cancel="emit('update:open', false)"
  >
    <SparePartFormBody
      ref="bodyRef"
      :form="form"
      :is-edit="!!record?.id"
      :category-opts="categoryOpts"
      :warehouse-opts="warehouseOpts"
    />
  </a-modal>
</template>

<script>
export default { name: 'EquipmentSparePartFormModal' }
</script>

<script setup>
/**
 * 备件新增/编辑：支持弹窗与新标签页（page-mode）
 */
import { computed, reactive, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { message } from 'ant-design-vue'
import FormCreateShell from '@/components/FormCreateShell.vue'
import {
  addEquipmentSparePart,
  getEquipmentSparePartById,
  updateEquipmentSparePart,
} from '@/store/equipmentSparePartStore'
import { listSpareCategorySelectOptions } from '@/store/equipmentSpareCategoryStore'
import { getWarehouseSelectOptions, warehouseState } from '@/store/warehouseStore'
import { useFormCreatePage } from '@/composables/useFormCreatePage'
import SparePartFormBody from './SparePartFormBody.vue'

const props = defineProps({
  open: { type: Boolean, default: false },
  record: { type: Object, default: null },
  pageMode: { type: Boolean, default: false },
  listPath: { type: String, default: '/equipment/spare-parts' },
})
const emit = defineEmits(['update:open', 'saved'])

const route = useRoute()
const { goBack } = useFormCreatePage(() => props.listPath)

const bodyRef = ref(null)
const saving = ref(false)
const loading = ref(false)
const recordId = ref('')

const form = reactive(emptyForm())

const pageTitle = computed(() => (recordId.value ? '编辑备件' : '新增备件'))

const categoryOpts = computed(() => listSpareCategorySelectOptions())

const warehouseOpts = computed(() => {
  void warehouseState.warehouses
  return getWarehouseSelectOptions()
})

function emptyForm() {
  return {
    code: '',
    name: '',
    spec: '',
    material: '',
    unit: '个',
    categoryId: undefined,
    defaultWarehouseId: undefined,
    remark: '',
    inputTaxRate: undefined,
    purchaseControlStrategy: '订购数量',
    purchaseSuppliers: [],
    stockAlertEnabled: false,
    maxStockQty: null,
    minStockQty: null,
  }
}

function fillForm(row) {
  Object.assign(form, emptyForm(), {
    code: row.code || '',
    name: row.name || '',
    spec: row.spec || '',
    material: row.material || '',
    unit: row.unit || '个',
    categoryId: row.categoryId || undefined,
    defaultWarehouseId: row.defaultWarehouseId || undefined,
    remark: row.remark || '',
    inputTaxRate: row.inputTaxRate,
    purchaseControlStrategy: row.purchaseControlStrategy || '订购数量',
    purchaseSuppliers: Array.isArray(row.purchaseSuppliers)
      ? row.purchaseSuppliers.map((s) => ({ ...s }))
      : [],
    stockAlertEnabled: !!row.stockAlertEnabled,
    maxStockQty: row.maxStockQty != null ? Number(row.maxStockQty) : null,
    minStockQty:
      row.minStockQty != null
        ? Number(row.minStockQty)
        : row.safeQty != null
          ? Number(row.safeQty)
          : null,
  })
}

/** keep-alive 下切到其它带 :id 的路由（如设备详情）时，禁止误用对方 id 查备件 */
function isSparePartFormRoute(path = route.path) {
  const p = String(path || '')
  if (p === '/equipment/spare-parts/new') return true
  return /^\/equipment\/spare-parts\/[^/]+\/edit$/.test(p)
}

function loadPage() {
  if (!props.pageMode) return
  if (!isSparePartFormRoute()) return
  const id = String(route.params.id || route.query.id || '').trim()
  recordId.value = id
  if (!id) {
    fillForm({})
    loading.value = false
    return
  }
  loading.value = true
  const row = getEquipmentSparePartById(id)
  if (!row) {
    message.error('备件不存在')
    loading.value = false
    goBack()
    return
  }
  if (row.archived) {
    message.warning('已归档的备件不可编辑，请先取消归档')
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

async function handleSave() {
  const ok = await bodyRef.value?.validate?.()
  if (ok === false) return
  saving.value = true
  try {
    const cat = categoryOpts.value.find((c) => c.value === form.categoryId)
    const wh = warehouseOpts.value.find((w) => w.value === form.defaultWarehouseId)
    const payload = {
      code: form.code,
      name: form.name,
      spec: form.spec,
      material: form.material,
      unit: form.unit,
      categoryId: form.categoryId || '',
      category: cat?.name || cat?.label || '',
      defaultWarehouseId: form.defaultWarehouseId || '',
      defaultWarehouseName: wh?.label || '',
      remark: form.remark,
      inputTaxRate: form.inputTaxRate,
      purchaseControlStrategy: form.purchaseControlStrategy,
      purchaseSuppliers: form.purchaseSuppliers,
      stockAlertEnabled: !!form.stockAlertEnabled,
      maxStockQty: form.stockAlertEnabled ? form.maxStockQty : null,
      minStockQty: form.stockAlertEnabled ? form.minStockQty : null,
      safeQty: form.stockAlertEnabled ? form.minStockQty : null,
    }
    const id = recordId.value || props.record?.id
    const res = id ? updateEquipmentSparePart(id, payload) : addEquipmentSparePart(payload)
    if (!res.ok) {
      message.warning(res.message)
      return
    }
    message.success('保存成功')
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

<style lang="less" scoped>
.spare-form-page {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
</style>
