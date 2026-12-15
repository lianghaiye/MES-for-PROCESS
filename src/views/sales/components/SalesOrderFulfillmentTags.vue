<template>
  <a-space :size="4" wrap class="fulfillment-tags">
    <a-tag v-for="part in parts" :key="part" :color="salesFulfillmentPartColor(part)">
      {{ part }}
    </a-tag>
  </a-space>
</template>

<script setup>
import { computed } from 'vue'
import {
  resolveSalesOrderFulfillmentParts,
  resolveSalesLineFulfillmentParts,
  salesFulfillmentPartColor,
} from '@/utils/salesOrderFulfillmentStatus'

const props = defineProps({
  order: { type: Object, default: null },
  /** 传入销售行时按「行发货状态 + 行出库状态」合并；不传则整单合并 */
  line: { type: Object, default: null },
})

/** 整单：未发货/已签收或 部分发货|已发货 + 出库段；行级：行发货段 + 该行出库段 */
const parts = computed(() => {
  void props.order
  if (props.line) return resolveSalesLineFulfillmentParts(props.order, props.line)
  return resolveSalesOrderFulfillmentParts(props.order)
})
</script>

<style scoped>
.fulfillment-tags {
  row-gap: 4px;
}
</style>
