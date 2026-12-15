<template>
  <a-modal
    :open="open"
    title="产出登记"
    :width="720"
    :mask-closable="false"
    destroy-on-close
    ok-text="确定"
    cancel-text="取消"
    :confirm-loading="saving"
    @cancel="emit('update:open', false)"
    @ok="handleOk"
  >
    <div class="modal-basic-card">
      <div class="section-title">成品产出</div>
      <a-form layout="inline" class="horizontal-form">
        <a-row :gutter="[12, 8]" style="width: 100%">
          <a-col :span="12">
            <a-form-item label="成品">
              <a-input :value="productText" size="small" disabled />
            </a-form-item>
          </a-col>
          <a-col :span="12">
            <a-form-item label="实产" required>
              <a-input-number v-model:value="qty" size="small" :min="0" style="width: 100%" />
            </a-form-item>
          </a-col>
          <a-col :span="24">
            <a-form-item label="入库位置" required>
              <a-select
                v-model:value="locationId"
                size="small"
                show-search
                option-filter-prop="label"
                placeholder="请选择仓库或料仓"
                :options="locationOptions"
              />
            </a-form-item>
          </a-col>
        </a-row>
      </a-form>
    </div>
  </a-modal>
</template>

<script setup>
import { computed, ref, watch } from 'vue'
import { message } from 'ant-design-vue'
import { getBatchOrder } from '@/store/batchInstructionStore'
import { listTanks } from '@/store/materialBatchStore'
import { outputLightOrder } from '@/store/lightInstructionStore'
import { catalogItemLabel } from '@/utils/lightInstruction'

const props = defineProps({
  open: { type: Boolean, default: false },
  orderId: { type: String, default: '' },
})
const emit = defineEmits(['update:open', 'done'])

const qty = ref(null)
const locationId = ref(undefined)
const saving = ref(false)

const order = computed(() => (props.open ? getBatchOrder(props.orderId) : null))
const productText = computed(() => catalogItemLabel(order.value?.itemId))
const locationOptions = computed(() =>
  listTanks()
    .filter((row) => row.kind !== 'tank')
    .map((row) => ({ value: row.id, label: row.name })),
)

watch(
  () => props.open,
  (open) => {
    if (!open) return
    qty.value = null
    locationId.value = undefined
  },
)

function handleOk() {
  saving.value = true
  try {
    const current = order.value
    outputLightOrder(props.orderId, {
      locationId: locationId.value,
      rows: [
        {
          itemId: current?.itemId,
          qty: qty.value,
          role: 'main',
          disposition: 'warehouse',
          locationId: locationId.value,
        },
      ],
    })
    message.success('产出已登记，待入库确认')
    emit('done')
    emit('update:open', false)
  } catch (error) {
    message.error(error?.message || '产出登记失败')
  } finally {
    saving.value = false
  }
}
</script>

<style scoped>
.section-title {
  margin-bottom: 8px;
  font-size: var(--fs-section, 14px);
  font-weight: 600;
  line-height: var(--lh-section, 22px);
}
</style>
