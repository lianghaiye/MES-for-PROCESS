<template>
  <span v-if="nos.length" class="qc-doc-links">
    <a v-for="no in nos" :key="no" class="qc-doc-link" @click.prevent.stop="openNo(no)">
      {{ no }}
    </a>
  </span>
  <span v-else>—</span>
</template>

<script setup>
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import { useTabs } from '@/composables/useTabs'
import { openQcDocDetail, splitQcDocNos } from '@/utils/openQcDocDetail'

const props = defineProps({
  qcNo: { type: [String, Number], default: '' },
  taskId: { type: [String, Number], default: '' },
  bizScope: { type: String, default: '' },
})

const router = useRouter()
const { openTab } = useTabs()

const nos = computed(() => splitQcDocNos(props.qcNo))

function openNo(no) {
  openQcDocDetail(
    {
      taskId: nos.value.length === 1 ? props.taskId : '',
      qcNo: no,
      bizScope: props.bizScope,
    },
    { router, openTab },
  )
}
</script>

<script>
export default { name: 'QcDocNoLink' }
</script>

<style scoped>
.qc-doc-links {
  display: inline-flex;
  flex-wrap: wrap;
  gap: 0 8px;
}
.qc-doc-link {
  color: #307068;
  cursor: pointer;
}
.qc-doc-link:hover {
  color: #307068;
}
</style>
