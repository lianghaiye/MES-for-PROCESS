<template>
  <a-modal
    :open="open"
    :title="record?.id ? '编辑点检方案' : '新建点检方案'"
    :confirm-loading="saving"
    destroy-on-close
    width="800px"
    :mask-closable="false"
    @ok="handleSave"
    @cancel="emit('update:open', false)"
  >
    <a-form
      ref="formRef"
      :model="form"
      :rules="rules"
      layout="horizontal"
      :label-col="{ flex: '0 0 96px' }"
    >
      <a-row :gutter="[12, 8]">
        <a-col :span="12">
          <a-form-item label="方案编码" name="code">
            <a-input v-model:value="form.code" allow-clear placeholder="空则自动生成" />
          </a-form-item>
        </a-col>
        <a-col :span="12">
          <a-form-item label="方案名称" name="name">
            <a-input v-model:value="form.name" allow-clear placeholder="请输入" />
          </a-form-item>
        </a-col>
        <a-col :span="12">
          <a-form-item label="适用类别" name="category">
            <a-select
              v-model:value="form.category"
              :options="categoryOptions"
              placeholder="请选择"
            />
          </a-form-item>
        </a-col>
        <a-col :span="12">
          <a-form-item label="点检周期" name="cycle">
            <a-select
              v-model:value="form.cycle"
              :options="INSPECTION_CYCLE_OPTIONS"
              placeholder="请选择"
            />
          </a-form-item>
        </a-col>
        <a-col :span="12">
          <a-form-item label="启用">
            <a-switch
              v-model:checked="form.enabled"
              checked-children="开"
              un-checked-children="关"
            />
          </a-form-item>
        </a-col>
      </a-row>

      <div class="items-head">
        <span>点检指标明细（{{ form.items.length }}）</span>
        <a-space>
          <a-button type="link" size="small" @click="pickOpen = true">从指标库添加</a-button>
        </a-space>
      </div>
      <div v-for="(item, i) in form.items" :key="item.id || item.code || i" class="item-row">
        <span class="item-code">{{ item.code || '—' }}</span>
        <span class="item-name" :title="item.name">{{ item.name || '—' }}</span>
        <a-tag>{{ item.type || item.checkType || '—' }}</a-tag>
        <span class="item-std" :title="item.standard || item.standardText">
          {{ item.standard || item.standardText || '—' }}
        </span>
        <a-checkbox v-model:checked="item.required">必检</a-checkbox>
        <a-button type="text" danger @click="removeItem(i)">删除</a-button>
      </div>
      <a-empty v-if="!form.items.length" description="请从设备指标库添加" />
    </a-form>

    <EquipmentMetricLibraryPickModal
      v-model:open="pickOpen"
      scene="点检"
      :existing-items="form.items"
      @confirm="onPickConfirm"
    />
  </a-modal>
</template>

<script setup>
/**
 * 点检方案：从设备指标库挑选明细（对齐质检模板从检验项库添加）
 */
import { computed, reactive, ref, watch } from 'vue'
import { message } from 'ant-design-vue'
import { INSPECTION_CYCLE_OPTIONS } from '@/mock/equipmentSeed'
import {
  addInspectionStandard,
  listCategorySelectOptions,
  updateInspectionStandard,
} from '@/store/equipmentStore'
import { pickMetricFieldsForPlan } from '@/store/equipmentMetricLibraryStore'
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
  name: [{ required: true, message: '请输入方案名称' }],
  category: [{ required: true, message: '请选择适用类别' }],
  cycle: [{ required: true, message: '请选择点检周期' }],
}

const categoryOptions = computed(() => listCategorySelectOptions())

function emptyForm() {
  return {
    code: '',
    name: '',
    category: '机加工设备',
    cycle: '每日',
    enabled: true,
    itemIds: [],
    items: [],
  }
}

function removeItem(i) {
  form.items.splice(i, 1)
  syncItemIds()
}

function syncItemIds() {
  form.itemIds = form.items.map((it) => it.libraryFieldId || it.id).filter(Boolean)
}

function onPickConfirm(ids) {
  const { added, skipped } = pickMetricFieldsForPlan(ids, form.items, '点检')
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
      Object.assign(form, {
        ...props.record,
        itemIds: [...(props.record.itemIds || [])],
        items: (props.record.items || []).map((it) => ({ ...it })),
      })
    } else {
      Object.assign(form, emptyForm())
    }
  },
)

async function handleSave() {
  try {
    await formRef.value?.validate()
  } catch {
    return
  }
  if (!form.items.length) {
    message.warning('请至少从指标库添加一项')
    return
  }
  saving.value = true
  try {
    syncItemIds()
    const payload = {
      code: form.code,
      name: form.name,
      category: form.category,
      cycle: form.cycle,
      enabled: form.enabled,
      itemIds: form.itemIds,
      items: form.items,
    }
    const res = props.record?.id
      ? updateInspectionStandard(props.record.id, payload)
      : addInspectionStandard(payload)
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
  margin: 8px 0;
  font-weight: 600;
}
.item-row {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 8px;
}
.item-code {
  flex: 0 0 88px;
  font-weight: 600;
}
.item-name {
  flex: 1.2;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.item-std {
  flex: 1;
  min-width: 0;
  color: #595959;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
