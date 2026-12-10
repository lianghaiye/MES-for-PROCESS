<template>
  <a-modal
    :open="open"
    :title="record?.id ? '编辑点检项' : '新增点检项'"
    :confirm-loading="saving"
    destroy-on-close
    :width="720"
    :mask-closable="false"
    @ok="handleSave"
    @cancel="emit('update:open', false)"
  >
    <div class="modal-basic-card">
      <div class="section-title">基本信息</div>
      <a-form
        ref="formRef"
        layout="inline"
        class="header-form horizontal-form"
        :model="form"
        :rules="rules"
      >
        <a-row :gutter="[12, 8]" style="width: 100%">
          <a-col :span="8">
            <a-form-item label="编码" name="code">
              <a-input v-model:value="form.code" size="small" allow-clear placeholder="空则自动" />
            </a-form-item>
          </a-col>
          <a-col :span="8">
            <a-form-item label="名称" name="name" required>
              <a-input v-model:value="form.name" size="small" allow-clear />
            </a-form-item>
          </a-col>
          <a-col :span="8">
            <a-form-item label="部位" name="part">
              <a-input v-model:value="form.part" size="small" allow-clear />
            </a-form-item>
          </a-col>
          <a-col :span="8">
            <a-form-item label="方法" name="method">
              <a-input v-model:value="form.method" size="small" allow-clear />
            </a-form-item>
          </a-col>
          <a-col :span="8">
            <a-form-item label="录入方式" name="checkType" required>
              <a-select
                v-model:value="form.checkType"
                size="small"
                :options="[
                  { label: '勾选', value: '勾选' },
                  { label: '数值', value: '数值' },
                ]"
                style="width: 100%"
              />
            </a-form-item>
          </a-col>
          <a-col :span="8">
            <a-form-item label="单位" name="unit">
              <a-input v-model:value="form.unit" size="small" allow-clear placeholder="如 ℃" />
            </a-form-item>
          </a-col>
          <a-col :span="8">
            <a-form-item label="下限" name="min">
              <a-input
                v-model:value="form.min"
                size="small"
                allow-clear
                :disabled="form.checkType !== '数值'"
              />
            </a-form-item>
          </a-col>
          <a-col :span="8">
            <a-form-item label="上限" name="max">
              <a-input
                v-model:value="form.max"
                size="small"
                allow-clear
                :disabled="form.checkType !== '数值'"
              />
            </a-form-item>
          </a-col>
          <a-col :span="24">
            <a-form-item label="判定标准" name="standard" class="remark-item">
              <a-input v-model:value="form.standard" size="small" allow-clear />
            </a-form-item>
          </a-col>
        </a-row>
      </a-form>
    </div>
  </a-modal>
</template>

<script setup>
import { reactive, ref, watch } from 'vue'
import { message } from 'ant-design-vue'
import { addInspectionItem, updateInspectionItem } from '@/store/equipmentStore'

const props = defineProps({
  open: { type: Boolean, default: false },
  record: { type: Object, default: null },
})
const emit = defineEmits(['update:open', 'saved'])

const formRef = ref(null)
const saving = ref(false)
const form = reactive(emptyForm())
const rules = {
  name: [{ required: true, message: '请输入名称', trigger: 'blur' }],
  checkType: [{ required: true, message: '请选择录入方式', trigger: 'change' }],
}

function emptyForm() {
  return {
    code: '',
    name: '',
    part: '',
    method: '',
    checkType: '勾选',
    standard: '',
    unit: '',
    min: '',
    max: '',
  }
}

watch(
  () => [props.open, props.record],
  ([open]) => {
    if (!open) return
    Object.assign(form, emptyForm(), props.record ? { ...props.record } : {})
  },
)

// 主控切到非数值时清空上下限，避免隐藏旧值回写
watch(
  () => form.checkType,
  (v) => {
    if (v !== '数值') {
      form.min = ''
      form.max = ''
      form.unit = form.unit || ''
    }
  },
)

async function handleSave() {
  try {
    await formRef.value?.validate()
  } catch {
    return
  }
  saving.value = true
  try {
    const payload = { ...form }
    if (payload.checkType !== '数值') {
      payload.min = ''
      payload.max = ''
    }
    const res = props.record?.id
      ? updateInspectionItem(props.record.id, payload)
      : addInspectionItem(payload)
    if (!res.ok) {
      message.warning(res.message || '保存失败')
      return
    }
    message.success('保存成功')
    emit('update:open', false)
    emit('saved')
  } finally {
    saving.value = false
  }
}
</script>
