<template>
  <a-modal
    :open="open"
    title="审核采购申请"
    :width="520"
    :mask-closable="false"
    :confirm-loading="submitting"
    ok-text="确定"
    cancel-text="取消"
    destroy-on-close
    @ok="handleOk"
    @cancel="close"
  >
    <a-form layout="inline" class="horizontal-form">
      <a-row :gutter="[12, 8]" style="width: 100%">
        <a-col :span="24">
          <a-form-item label="申请单">
            <span>{{ reqNos }}</span>
          </a-form-item>
        </a-col>
        <a-col :span="24">
          <a-form-item label="审核结果" required>
            <a-radio-group v-model:value="result" size="small">
              <a-radio value="pass">通过</a-radio>
              <a-radio value="reject">驳回</a-radio>
            </a-radio-group>
          </a-form-item>
        </a-col>
        <a-col :span="24">
          <a-form-item label="意见" class="remark-item" :required="result === 'reject'">
            <a-textarea
              v-model:value="opinion"
              :rows="3"
              size="small"
              :placeholder="result === 'reject' ? '请填写驳回意见' : '选填'"
            />
          </a-form-item>
        </a-col>
      </a-row>
    </a-form>
  </a-modal>
</template>

<script setup>
import { computed, ref, watch } from 'vue'
import { message } from 'ant-design-vue'
import {
  approvePurchaseRequisition,
  rejectPurchaseRequisition,
} from '@/store/purchaseRequisitionStore'

const props = defineProps({
  open: { type: Boolean, default: false },
  records: { type: Array, default: () => [] },
})

const emit = defineEmits(['update:open', 'done'])

const result = ref('pass')
const opinion = ref('')
const submitting = ref(false)

const reqNos = computed(
  () =>
    props.records
      .map((row) => row.reqNo)
      .filter(Boolean)
      .join('、') || '—',
)

watch(
  () => props.open,
  (open) => {
    if (!open) return
    result.value = 'pass'
    opinion.value = ''
  },
)

function close() {
  emit('update:open', false)
}

function handleOk() {
  if (!props.records.length) {
    message.warning('没有可审核的采购申请')
    return
  }
  if (result.value === 'reject' && !opinion.value.trim()) {
    message.warning('请填写驳回意见')
    return
  }
  submitting.value = true
  let count = 0
  props.records.forEach((row) => {
    const saved =
      result.value === 'pass'
        ? approvePurchaseRequisition(row.id, opinion.value)
        : rejectPurchaseRequisition(row.id, opinion.value)
    if (saved) count += 1
  })
  submitting.value = false
  if (!count) {
    message.warning('所选申请单当前不可审核')
    return
  }
  message.success(
    result.value === 'pass' ? `已通过 ${count} 条采购申请` : `已驳回 ${count} 条采购申请`,
  )
  emit('done')
  close()
}
</script>
