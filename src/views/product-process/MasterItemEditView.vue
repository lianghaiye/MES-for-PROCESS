<template>
  <FormComponent :page-mode="true" :list-path="listPath" :edit-record="editRecord" />
</template>

<script setup>
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import FormComponent from './components/MasterItemFormModal.vue'
import { productInfoState } from '@/store/productInfoStore'
import { materialInfoState } from '@/store/materialInfoStore'
import { resolveMasterItemEditRecord } from '@/utils/masterItemSave'

defineOptions({ name: 'MasterItemEditView' })

const route = useRoute()
const listPath = '/product-process/products'

function findById(list, id) {
  const sid = String(id ?? '')
  if (!sid) return null
  return (list || []).find((row) => String(row.id) === sid) || null
}

const editRecord = computed(() => {
  const id = route.params.id
  if (!id) return null
  // 依赖 store，保证种子/本地回填后能触发重算
  void productInfoState.products
  void materialInfoState.materials
  const product = findById(productInfoState.products, id)
  const material = findById(materialInfoState.materials, id)
  const raw = product || material
  return raw ? resolveMasterItemEditRecord(raw) : null
})
</script>
