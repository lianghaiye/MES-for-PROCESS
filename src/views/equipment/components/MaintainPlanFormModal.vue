<template>
  <a-modal
    :open="open"
    :title="record?.id ? '编辑保养方案' : '新建保养方案'"
    :confirm-loading="saving"
    destroy-on-close
    :width="800"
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
            <a-form-item label="适用分类" name="category" required>
              <a-select
                v-model:value="form.category"
                size="small"
                :options="categoryOptions"
                style="width: 100%"
              />
            </a-form-item>
          </a-col>
          <a-col :span="8">
            <a-form-item label="周期(天)" name="cycleDays" required>
              <a-input-number
                v-model:value="form.cycleDays"
                size="small"
                :min="1"
                style="width: 100%"
              />
            </a-form-item>
          </a-col>
          <a-col :span="8">
            <a-form-item label="提前天数" name="leadDays">
              <a-input-number
                v-model:value="form.leadDays"
                size="small"
                :min="0"
                style="width: 100%"
              />
            </a-form-item>
          </a-col>
          <a-col :span="8">
            <a-form-item label="执行角色" name="role">
              <a-input v-model:value="form.role" size="small" allow-clear />
            </a-form-item>
          </a-col>
          <a-col :span="8">
            <a-form-item label="需停机" name="needStop">
              <a-switch v-model:checked="form.needStop" size="small" />
            </a-form-item>
          </a-col>
          <a-col :span="8">
            <a-form-item label="启用" name="enabled">
              <a-switch v-model:checked="form.enabled" size="small" />
            </a-form-item>
          </a-col>
          <a-col :span="24">
            <a-form-item label="备注" class="remark-item" name="remark">
              <a-textarea
                v-model:value="form.remark"
                :rows="2"
                placeholder="选填"
                style="width: 100%"
              />
            </a-form-item>
          </a-col>
        </a-row>
      </a-form>
    </div>

    <div class="items-head">
      <span>保养指标（{{ form.items.length }}）</span>
      <a-button type="link" size="small" @click="pickOpen = true">从指标库添加</a-button>
    </div>
    <div v-for="(item, i) in form.items" :key="item.id || item.code || i" class="item-row">
      <span class="item-code">{{ item.code || '—' }}</span>
      <span class="item-name">{{ item.name || '—' }}</span>
      <a-tag>{{ item.type || '—' }}</a-tag>
      <a-button type="text" danger size="small" @click="removeItem(i)">删除</a-button>
    </div>
    <a-empty v-if="!form.items.length" description="请从设备指标库添加（适用保养）" />

    <EquipmentMetricLibraryPickModal
      v-model:open="pickOpen"
      scene="保养"
      :existing-items="form.items"
      @confirm="onPickConfirm"
    />
  </a-modal>
</template>

<script setup>
/**
 * 保养方案：从设备指标库挑选（与点检共用一套指标库）
 */
import { computed, reactive, ref, watch } from 'vue'
import { message } from 'ant-design-vue'
import {
  addMaintainPlan,
  listCategorySelectOptions,
  updateMaintainPlan,
} from '@/store/equipmentStore'
import {
  getEquipmentMetricFieldById,
  pickMetricFieldsForPlan,
} from '@/store/equipmentMetricLibraryStore'
import { libraryFieldToEquipmentPlanItem } from '@/mock/equipmentMetricLibrary'
import EquipmentMetricLibraryPickModal from '@/views/equipment/metric-library/components/EquipmentMetricLibraryPickModal.vue'

const props = defineProps({
  open: { type: Boolean, default: false },
  record: { type: Object, default: null },
})
const emit = defineEmits(['update:open', 'saved'])

const formRef = ref(null)
const saving = ref(false)
const pickOpen = ref(false)
const form = reactive(emptyForm())
const rules = {
  name: [{ required: true, message: '请输入名称', trigger: 'blur' }],
  category: [{ required: true, message: '请选择分类', trigger: 'change' }],
  cycleDays: [{ required: true, message: '请填写周期', trigger: 'change' }],
}

const categoryOptions = computed(() => listCategorySelectOptions())

function emptyForm() {
  return {
    code: '',
    name: '',
    category: undefined,
    cycleDays: 30,
    leadDays: 3,
    needStop: true,
    role: '',
    itemIds: [],
    items: [],
    enabled: true,
    remark: '',
  }
}

function syncItemIds() {
  form.itemIds = form.items.map((it) => it.libraryFieldId || it.id).filter(Boolean)
}

function removeItem(i) {
  form.items.splice(i, 1)
  syncItemIds()
}

function onPickConfirm(ids) {
  const { added, skipped } = pickMetricFieldsForPlan(ids, form.items, '保养')
  form.items.push(...added)
  syncItemIds()
  if (skipped?.length) {
    message.info(`已跳过 ${skipped.length} 项（停用/重复/不适用）`)
  }
}

watch(
  () => [props.open, props.record],
  ([open]) => {
    if (!open) return
    if (props.record?.id) {
      Object.assign(form, emptyForm(), {
        ...props.record,
        itemIds: [...(props.record.itemIds || [])],
        // 旧方案仅有 itemIds：打开时用 ids 占位展示，完整字段在保存前可再挑库补齐
        items: (props.record.items || []).length
          ? props.record.items.map((it) => ({ ...it }))
          : (props.record.itemIds || []).map((id) => ({
              id,
              libraryFieldId: id,
              name: id,
              code: '',
            })),
      })
      // 用库补全仅有 id 的行
      hydrateItemsFromLibrary()
    } else {
      Object.assign(form, emptyForm())
    }
  },
)

function hydrateItemsFromLibrary() {
  form.items = form.items.map((it) => {
    const id = it.libraryFieldId || it.id
    const lib = getEquipmentMetricFieldById(id)
    return lib ? libraryFieldToEquipmentPlanItem(lib) : it
  })
  syncItemIds()
}

async function handleSave() {
  try {
    await formRef.value?.validate()
  } catch {
    return
  }
  if (!form.itemIds.length) {
    message.warning('请至少从指标库添加一项')
    return
  }
  saving.value = true
  try {
    syncItemIds()
    const payload = { ...form, itemIds: form.itemIds, items: form.items }
    const res = props.record?.id
      ? updateMaintainPlan(props.record.id, payload)
      : addMaintainPlan(payload)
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

<style scoped>
.items-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin: 12px 0 8px;
  font-weight: 600;
}
.item-row {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 6px;
}
.item-code {
  flex: 0 0 88px;
  font-weight: 600;
}
.item-name {
  flex: 1;
}
</style>
