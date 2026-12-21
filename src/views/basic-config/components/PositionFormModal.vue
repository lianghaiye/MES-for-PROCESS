<template>
  <a-modal
    :open="open"
    :title="isEdit ? '编辑岗位' : '新增岗位'"
    :width="520"
    :mask-closable="false"
    destroy-on-close
    @cancel="handleCancel"
  >
    <div class="modal-basic-card">
      <div class="section-title">基本信息</div>
      <a-form layout="inline" class="horizontal-form" :model="form">
        <a-row :gutter="[12, 8]" style="width: 100%">
          <a-col :span="24">
            <a-form-item label="编码">
              <a-input
                v-model:value="form.code"
                size="small"
                :placeholder="isEdit ? '' : '不填则自动生成'"
              />
            </a-form-item>
          </a-col>
          <a-col :span="24">
            <a-form-item label="岗位名称" required>
              <a-input v-model:value="form.name" size="small" placeholder="如 反应岗" />
            </a-form-item>
          </a-col>
          <a-col :span="24">
            <a-form-item label="状态">
              <a-switch
                v-model:checked="statusEnabled"
                checked-children="启用"
                un-checked-children="停用"
              />
            </a-form-item>
          </a-col>
          <a-col :span="24">
            <a-form-item label="备注" class="remark-item">
              <a-textarea v-model:value="form.remark" size="small" :rows="2" placeholder="选填" />
            </a-form-item>
          </a-col>
        </a-row>
      </a-form>
    </div>
    <template #footer>
      <a-button @click="handleCancel">取消</a-button>
      <a-button type="primary" :loading="saving" @click="handleOk">保存</a-button>
    </template>
  </a-modal>
</template>

<script setup>
import { computed, reactive, ref, watch } from 'vue'
import { message } from 'ant-design-vue'
import { POSITION_STATUS, savePosition } from '@/store/positionStore'

const props = defineProps({
  open: { type: Boolean, default: false },
  record: { type: Object, default: null },
})
const emit = defineEmits(['update:open', 'saved'])

const saving = ref(false)
const isEdit = computed(() => Boolean(props.record?.id))
const form = reactive({ code: '', name: '', status: POSITION_STATUS.ENABLED, remark: '' })

const statusEnabled = computed({
  get: () => form.status === POSITION_STATUS.ENABLED,
  set: (val) => {
    form.status = val ? POSITION_STATUS.ENABLED : POSITION_STATUS.DISABLED
  },
})

watch(
  () => props.open,
  (open) => {
    if (!open) return
    form.code = props.record?.code || ''
    form.name = props.record?.name || ''
    form.status = props.record?.status || POSITION_STATUS.ENABLED
    form.remark = props.record?.remark || ''
  },
)

function handleCancel() {
  emit('update:open', false)
}

function handleOk() {
  saving.value = true
  const result = savePosition(form, props.record?.id)
  saving.value = false
  if (!result.ok) {
    message.warning(result.message)
    return
  }
  message.success('保存成功')
  emit('saved')
  emit('update:open', false)
}
</script>
