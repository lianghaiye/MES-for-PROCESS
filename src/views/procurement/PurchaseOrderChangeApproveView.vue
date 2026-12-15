<template>
  <PurchasePriceChangeModal
    page-mode
    list-path="/procurement/order-changes"
    :purchase-order="purchaseOrder"
    :pending-change="pendingChange"
  />
</template>

<script setup>
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import {
  getPurchasePriceChangeById,
  purchasePriceChangeState,
} from '@/store/purchasePriceChangeStore'
import { getPurchaseOrderById } from '@/store/purchaseOrderStore'
import PurchasePriceChangeModal from './components/PurchasePriceChangeModal.vue'

defineOptions({ name: 'PurchaseOrderChangeApproveView' })

const route = useRoute()

const pendingChange = computed(() => {
  void purchasePriceChangeState.orders
  return getPurchasePriceChangeById(route.params.id)
})

const purchaseOrder = computed(() => getPurchaseOrderById(pendingChange.value?.purchaseOrderId))
</script>
