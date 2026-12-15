<template>
  <DetailSectionCard :title="`操作日志（${logs.length}）`">
    <a-table
      :columns="DOCUMENT_OPERATION_LOG_COLUMNS"
      :data-source="logs"
      row-key="id"
      size="small"
      bordered
      :pagination="logs.length > 10 ? { pageSize: 10, size: 'small' } : false"
      :locale="{ emptyText: '暂无操作日志' }"
      :scroll="{ x: 720 }"
    />
  </DetailSectionCard>
</template>

<script>
export default { name: 'DetailOperationLogTab' }
</script>

<script setup>
import { computed } from 'vue'
import DetailSectionCard from '@/components/DetailSectionCard.vue'
import {
  DOCUMENT_OPERATION_LOG_COLUMNS,
  ensureDocumentOperationLogs,
} from '@/utils/documentOperationLog'

const props = defineProps({
  record: { type: Object, default: null },
  /** 回填创建日志时的单据名称，如「销售订单」「维修工单」 */
  docLabel: { type: String, default: '单据' },
})

const logs = computed(() => ensureDocumentOperationLogs(props.record, { docLabel: props.docLabel }))
</script>
