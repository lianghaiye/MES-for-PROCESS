<template>
  <DetailSectionCard :title="sectionTitle">
    <a-table
      :columns="EQUIPMENT_TEMPLATE_LOG_COLUMNS"
      :data-source="logs"
      row-key="id"
      size="small"
      bordered
      :pagination="false"
      :locale="{ emptyText: '暂无操作日志' }"
    />
  </DetailSectionCard>
</template>

<script setup>
import { computed } from 'vue'
import DetailSectionCard from '@/components/DetailSectionCard.vue'
import {
  EQUIPMENT_TEMPLATE_LOG_COLUMNS,
  ensureEquipmentTemplateOperationLogs,
} from '@/utils/equipmentTemplateOperationLog'

const props = defineProps({
  record: { type: Object, default: null },
  /** 传入则用作区块标题；默认「操作日志 (N)」 */
  title: { type: String, default: '' },
})

const logs = computed(() => ensureEquipmentTemplateOperationLogs(props.record))
const sectionTitle = computed(() => props.title || `操作日志 (${logs.value.length})`)
</script>
