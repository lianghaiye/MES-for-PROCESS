<template>
  <PurchasePriceChangeModal
    page-mode
    list-path="/procurement/order-changes"
    :initial-purchase-order-id="initialPurchaseOrderId"
  />
</template>

<script setup>
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import PurchasePriceChangeModal from './components/PurchasePriceChangeModal.vue'

defineOptions({ name: 'PurchaseOrderChangeCreateView' })

const route = useRoute()
const initialPurchaseOrderId = computed(() => String(route.query.purchaseOrderId || '').trim())
</script>
