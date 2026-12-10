<template>
  <DetailInfoGrid :meta-items="metaItems" :fields="fields" flush />
</template>

<script setup>
import { computed } from 'vue'
import DetailInfoGrid from '@/views/product-process/components/DetailInfoGrid.vue'

const props = defineProps({
  record: { type: Object, default: null },
})

function display(v) {
  return v != null && String(v).trim() !== '' ? String(v) : '—'
}

function equipmentText(row) {
  if (Array.isArray(row.equipments) && row.equipments.length) {
    return row.equipments
      .map((d) => `${d.code || ''} ${d.name || ''}`.trim())
      .filter(Boolean)
      .join('；')
  }
  if (row.equipmentCode || row.equipmentName) {
    return `${row.equipmentCode || ''} ${row.equipmentName || ''}`.trim()
  }
  return ''
}

function relatedOrderText(row) {
  if (Array.isArray(row.relatedOrders) && row.relatedOrders.length) {
    return row.relatedOrders
      .map((o) => o.label || o.orderNo)
      .filter(Boolean)
      .join('；')
  }
  const parts = []
  if (row.repairOrderNo) parts.push(`维修 ${row.repairOrderNo}`)
  if (row.maintainOrderNo) parts.push(`保养 ${row.maintainOrderNo}`)
  return parts.join('；')
}

const metaItems = computed(() => {
  const row = props.record
  if (!row) return []
  return [
    { key: 'applicant', label: '申请人', value: display(row.applicant) },
    { key: 'createdAt', label: '申请时间', value: display(row.createdAt) },
    { key: 'auditor', label: '审核人', value: display(row.auditor) },
    { key: 'auditedAt', label: '审核时间', value: display(row.auditedAt) },
  ]
})

const fields = computed(() => {
  const row = props.record
  if (!row) return []
  return [
    { key: 'reqNo', label: '申请单号', value: display(row.reqNo) },
    { key: 'auditStatus', label: '审核状态', value: display(row.auditStatus) },
    { key: 'dept', label: '申请部门', value: display(row.dept) },
    { key: 'warehouse', label: '发货仓库', value: display(row.warehouse) },
    { key: 'equipment', label: '关联设备', value: display(equipmentText(row)), fullRow: true },
    {
      key: 'relatedOrders',
      label: '关联工单',
      value: display(relatedOrderText(row)),
      fullRow: true,
    },
    { key: 'outboundDocNo', label: '出库单号', value: display(row.outboundDocNo) },
    { key: 'outboundStatus', label: '出库状态', value: display(row.outboundStatus) },
    {
      key: 'rejectReason',
      label: '驳回原因',
      value: display(row.rejectReason),
      fullRow: true,
    },
    { key: 'remark', label: '备注', value: display(row.remark), fullRow: true },
  ]
})
</script>
