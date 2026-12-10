<template>
  <a-modal
    :open="open"
    :title="record?.id ? '编辑保养项' : '新增保养项'"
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
            <a-form-item label="类型" name="maintainType" required>
              <a-select
                v-model:value="form.maintainType"
                size="small"
                :options="MAINTAIN_TYPE_OPTIONS"
                style="width: 100%"
              />
            </a-form-item>
          </a-col>
          <a-col :span="8">
            <a-form-item label="标准工时" name="hours">
              <a-input-number
                v-model:value="form.hours"
                size="small"
                :min="0"
                :step="0.1"
                style="width: 100%"
              />
            </a-form-item>
          </a-col>
          <a-col :span="8">
            <a-form-item label="备件" name="spare">
              <a-input v-model:value="form.spare" size="small" allow-clear placeholder="无则填无" />
            </a-form-item>
          </a-col>
          <a-col :span="24">
            <a-form-item label="保养内容" name="content" class="remark-item">
              <a-textarea
                v-model:value="form.content"
                :rows="3"
                placeholder="请输入保养内容"
                style="width: 100%"
              />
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
import { MAINTAIN_TYPE_OPTIONS } from '@/mock/equipmentSeed'
import { addMaintainItem, updateMaintainItem } from '@/store/equipmentStore'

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
  maintainType: [{ required: true, message: '请选择类型', trigger: 'change' }],
}

function emptyForm() {
  return {
    code: '',
    name: '',
    maintainType: '日常保养',
    content: '',
    hours: 0.5,
    spare: '无',
  }
}

watch(
  () => [props.open, props.record],
  ([open]) => {
    if (!open) return
    Object.assign(form, emptyForm(), props.record ? { ...props.record } : {})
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
    const res = props.record?.id
      ? updateMaintainItem(props.record.id, { ...form })
      : addMaintainItem({ ...form })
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
