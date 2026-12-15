<template>
  <OutsourcingPriceChangeModal
    page-mode
    list-path="/procurement/outsourcing-order-changes"
    :outsourcing-order="outsourcingOrder"
    :pending-change="pendingChange"
  />
</template>

<script setup>
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import {
  getOutsourcingPriceChangeById,
  outsourcingPriceChangeState,
} from '@/store/outsourcingPriceChangeStore'
import { getOutsourcingOrderById } from '@/store/outsourcingOrderStore'
import OutsourcingPriceChangeModal from './components/OutsourcingPriceChangeModal.vue'

defineOptions({ name: 'OutsourcingOrderChangeApproveView' })

const route = useRoute()

const pendingChange = computed(() => {
  void outsourcingPriceChangeState.orders
  return getOutsourcingPriceChangeById(route.params.id)
})

const outsourcingOrder = computed(() =>
  getOutsourcingOrderById(pendingChange.value?.outsourcingOrderId),
)
</script>
