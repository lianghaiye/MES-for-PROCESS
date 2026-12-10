<template>
  <a-modal
    :open="open"
    :title="record?.id ? '编辑分类' : '新增分类'"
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
        <a-row :gutter="[16, 12]" style="width: 100%">
          <!-- 两列加宽：避免三列把输入框挤窄，与备注视觉量级一致 -->
          <a-col :span="12">
            <a-form-item label="分类编码" name="code">
              <a-input
                v-model:value="form.code"
                size="small"
                allow-clear
                placeholder="空则自动生成"
                style="width: 100%"
              />
            </a-form-item>
          </a-col>
          <a-col :span="12">
            <a-form-item label="分类名称" name="name" required>
              <a-input
                v-model:value="form.name"
                size="small"
                allow-clear
                placeholder="请输入"
                style="width: 100%"
              />
            </a-form-item>
          </a-col>
          <a-col :span="24">
            <a-form-item label="上级分类" name="parentId">
              <a-select
                v-model:value="form.parentId"
                size="small"
                allow-clear
                placeholder="空=一级分类"
                :options="parentOptions"
                :disabled="!!record?.id"
                style="width: 100%"
              />
            </a-form-item>
          </a-col>
          <a-col :span="24">
            <a-form-item label="备注" class="remark-item" name="remark">
              <a-textarea
                v-model:value="form.remark"
                :rows="4"
                :maxlength="500"
                show-count
                placeholder="选填"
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
import { computed, reactive, ref, watch } from 'vue'
import { message } from 'ant-design-vue'
import { addCategory, equipmentState, updateCategory } from '@/store/equipmentStore'

const props = defineProps({
  open: { type: Boolean, default: false },
  record: { type: Object, default: null },
  /** 新增子分类时预填上级 */
  defaultParentId: { type: String, default: '' },
})
const emit = defineEmits(['update:open', 'saved'])

const formRef = ref(null)
const saving = ref(false)
const form = reactive({ code: '', name: '', parentId: undefined, remark: '' })

const rules = {
  name: [{ required: true, message: '请输入分类名称', trigger: 'blur' }],
}

/** 仅一级分类可作上级 */
const parentOptions = computed(() =>
  equipmentState.categories
    .filter((c) => c.level === 1)
    .map((c) => ({ label: c.name, value: c.id })),
)

watch(
  () => [props.open, props.record, props.defaultParentId],
  ([open]) => {
    if (!open) return
    if (props.record?.id) {
      Object.assign(form, {
        code: props.record.code || '',
        name: props.record.name || '',
        parentId: props.record.parentId || undefined,
        remark: props.record.remark || '',
      })
    } else {
      Object.assign(form, {
        code: '',
        name: '',
        parentId: props.defaultParentId || undefined,
        remark: '',
      })
    }
  },
)

async function handleSave() {
  if (props.record?.isSystem) {
    message.warning('系统分类不可修改')
    return
  }
  try {
    await formRef.value?.validate()
  } catch {
    return
  }
  saving.value = true
  try {
    const payload = {
      code: form.code,
      name: form.name,
      parentId: form.parentId || null,
      remark: form.remark,
    }
    const res = props.record?.id ? updateCategory(props.record.id, payload) : addCategory(payload)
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
