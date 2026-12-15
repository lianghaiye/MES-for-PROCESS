<template>
  <OutsourcingPriceChangeModal
    page-mode
    list-path="/procurement/outsourcing-order-changes"
    :initial-outsourcing-order-id="initialOutsourcingOrderId"
  />
</template>

<script setup>
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import OutsourcingPriceChangeModal from './components/OutsourcingPriceChangeModal.vue'

defineOptions({ name: 'OutsourcingOrderChangeCreateView' })

const route = useRoute()
const initialOutsourcingOrderId = computed(() =>
  String(route.query.outsourcingOrderId || '').trim(),
)
</script>
