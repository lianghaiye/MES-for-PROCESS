<template>
  <a-modal
    :open="open"
    title="投料"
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
      <div class="section-title">本次投料</div>
      <a-form layout="inline" class="horizontal-form">
        <a-row :gutter="[12, 8]" style="width: 100%">
          <a-col v-if="showScope" :span="24">
            <a-form-item label="用料">
              <a-radio-group v-model:value="scope" size="small">
                <a-radio value="customer">客供批次</a-radio>
                <a-radio value="plant">本厂辅料</a-radio>
              </a-radio-group>
            </a-form-item>
          </a-col>
          <a-col :span="24">
            <a-form-item label="原料批次" required>
              <a-select
                v-model:value="batchId"
                size="small"
                show-search
                option-filter-prop="label"
                placeholder="请选择"
                :options="batchOptions"
              />
            </a-form-item>
          </a-col>
          <a-col :span="12">
            <a-form-item label="实投量" required>
              <a-input-number v-model:value="qty" size="small" :min="0" style="width: 100%" />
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
import { listMaterialBatches } from '@/store/materialBatchStore'
import { feedLightOrder } from '@/store/lightInstructionStore'
import { itemLabel } from '@/store/processFormulaStore'
import { LIGHT_TYPE, isLightFeedableBatch, lightFeedScope } from '@/utils/lightInstruction'

const props = defineProps({
  open: { type: Boolean, default: false },
  orderId: { type: String, default: '' },
})
const emit = defineEmits(['update:open', 'done'])

const scope = ref('customer')
const batchId = ref(undefined)
const qty = ref(null)
const saving = ref(false)

const order = computed(() => (props.open ? getBatchOrder(props.orderId) : null))
const showScope = computed(() => order.value?.lightType === LIGHT_TYPE.TOLL)
const batchOptions = computed(() => {
  const current = order.value
  if (!current) return []
  const want = current.lightType === LIGHT_TYPE.SELF ? 'plant' : scope.value
  return listMaterialBatches()
    .filter((batch) => isLightFeedableBatch(batch) && lightFeedScope(current, batch) === want)
    .map((batch) => ({
      value: batch.id,
      label: `${batch.batchNo} ${itemLabel(batch.itemId)} 可扣 ${batch.qty}${batch.unit || ''}`,
    }))
})

watch(
  () => props.open,
  (open) => {
    if (!open) return
    scope.value = 'customer'
    batchId.value = undefined
    qty.value = null
  },
)
watch(scope, () => {
  batchId.value = undefined
})

function handleOk() {
  saving.value = true
  try {
    feedLightOrder(props.orderId, {
      batchId: batchId.value,
      qty: qty.value,
      allowPlantAux: scope.value === 'plant',
      allowEmptyContent: true,
    })
    message.success('投料已过账')
    emit('done')
    emit('update:open', false)
  } catch (error) {
    message.error(error?.message || '投料失败')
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
