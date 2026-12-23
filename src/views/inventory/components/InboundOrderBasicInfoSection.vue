<template>
  <div class="inbound-order-basic-section">
    <div class="meta-bar">
      <div v-for="item in metaItems" :key="item.key" class="meta-item">
        <span class="field-label">{{ item.label }}</span>
        <span class="field-value" :title="item.value">{{ item.value }}</span>
      </div>
    </div>

    <div class="info-grid">
      <div
        v-for="field in fields"
        :key="field.key"
        class="info-item"
        :class="{ 'info-item-full': field.fullRow }"
      >
        <span class="field-label">{{ field.label }}</span>
        <span v-if="field.slot === 'sourceOrderNo'" class="field-value">
          <slot name="sourceOrderNo" />
        </span>
        <span v-else class="field-value" :title="fieldText(field)">{{ fieldText(field) }}</span>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed } from 'vue'
import { inboundSourceLabel } from '@/mock/inboundOptions'
import { INBOUND_LOCATION_TYPE, resolveInboundLocationType } from '@/utils/inboundBatchDisplay'
import {
  inboundPartyLabel,
  inboundWorkCenterName,
  isProductionInbound,
} from '@/utils/inboundPartnerDisplay'

const props = defineProps({
  record: { type: Object, required: true },
})

function display(val) {
  return val !== undefined && val !== null && String(val).trim() !== '' ? String(val) : '—'
}

function fieldText(field) {
  if (field.format) return field.format(props.record)
  return display(props.record[field.key])
}

function locationTypeText(row) {
  return resolveInboundLocationType(row?.warehouse) === INBOUND_LOCATION_TYPE.TANK ? '储罐' : '仓库'
}

const metaItems = computed(() => {
  const r = props.record
  return [
    { key: 'status', label: '状态', value: display(r.status) },
    {
      key: 'sourceChannel',
      label: '来源',
      value: inboundSourceLabel(r.sourceChannel),
    },
    { key: 'creator', label: '创建人', value: display(r.creator) },
    { key: 'createdAt', label: '创建时间', value: display(r.createdAt) },
    { key: 'confirmer', label: '确认人', value: display(r.confirmer) },
    { key: 'confirmedAt', label: '确认时间', value: display(r.confirmedAt) },
    { key: 'approver', label: '审批人', value: display(r.approver) },
    { key: 'approvedAt', label: '审批时间', value: display(r.approvedAt) },
  ]
})

const fields = computed(() => {
  const isCustomerSupply = props.record?.inboundType === '客供料入库'
  const isProduction = isProductionInbound(props.record)
  return [
    { key: 'docNo', label: '入库单号' },
    { key: 'inboundType', label: '入库类型' },
    { key: 'inboundDate', label: '入库日期' },
    { key: 'locationType', label: '位置类型', format: locationTypeText },
    { key: 'warehouse', label: '入库位置' },
    { key: 'warehouseKeeper', label: '仓管员' },
    { key: 'itemType', label: '物品类型' },
    {
      key: isCustomerSupply ? 'customerName' : isProduction ? 'workCenterName' : 'supplier',
      label: inboundPartyLabel(props.record),
      format: isCustomerSupply
        ? (row) => display(row.customerName || row.supplier)
        : isProduction
          ? (row) => display(inboundWorkCenterName(row))
          : undefined,
    },
    { key: 'sourceOrderNo', label: '源单号', slot: 'sourceOrderNo' },
    { key: 'sourceWorkshop', label: '来源车间' },
    { key: 'invoiceNo', label: '发票号码' },
    { key: 'remark', label: '备注', fullRow: true },
  ]
})
</script>

<script>
export default { name: 'InboundOrderBasicInfoSection' }
</script>

<style lang="less" scoped>
@label-width: 96px;

.inbound-order-basic-section {
  padding: 10px 12px;
  background: #fff;
  border: 1px solid #f0f0f0;
  border-radius: 8px;
}

.field-label {
  flex: 0 0 @label-width;
  width: @label-width;
  padding-right: 8px;
  text-align: right;
  font-size: 13px;
  line-height: 22px;
  color: rgba(0, 0, 0, 0.45);
  white-space: nowrap;
}

.field-value {
  flex: 1;
  min-width: 0;
  font-size: 13px;
  line-height: 22px;
  color: rgba(0, 0, 0, 0.88);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.meta-bar {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 24px;
  margin-bottom: 10px;
  padding-bottom: 10px;
  border-bottom: 1px dashed #e8e8e8;
}

.meta-item {
  display: flex;
  align-items: center;
  min-width: 0;
}

.info-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  column-gap: 20px;
  row-gap: 10px;
}

.info-item {
  display: flex;
  align-items: flex-start;
  min-width: 0;
}

.info-item-full {
  grid-column: 1 / -1;

  .field-value {
    white-space: pre-wrap;
    word-break: break-word;
  }
}

@media (max-width: 1200px) {
  .info-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
</style>
