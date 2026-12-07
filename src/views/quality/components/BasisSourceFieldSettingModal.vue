<template>
  <a-modal
    :open="open"
    title="取值检验项设置"
    :width="520"
    :mask-closable="false"
    destroy-on-close
    @cancel="handleCancel"
  >
    <div class="modal-basic-card">
      <div class="section-title">核算取值</div>
      <a-form layout="inline" class="horizontal-form header-form">
        <a-row :gutter="[12, 8]" style="width: 100%">
          <a-col :span="24">
            <a-form-item label="核算方式">
              <span class="readonly-value">{{ basisModeLabel }}</span>
              <a-button type="link" size="small" class="jump-link" @click="goBusinessRules">
                去业务规则修改
              </a-button>
            </a-form-item>
          </a-col>
          <a-col :span="24">
            <a-form-item label="取值检验项">
              <a-select
                v-model:value="draftCode"
                size="small"
                allow-clear
                show-search
                option-filter-prop="label"
                placeholder="化验完成后写入核算数，可不选"
                style="width: 100%; min-width: 240px"
                :options="libraryFieldOptions"
              />
            </a-form-item>
          </a-col>
          <a-col v-if="isConcentration" :span="24">
            <a-form-item label="浓度单位">
              <a-input
                v-model:value="draftUnit"
                size="small"
                placeholder="如 g/L"
                style="width: 160px"
              />
            </a-form-item>
          </a-col>
          <a-col :span="24">
            <div class="hint-text">
              化验完成时，只把该项实测值写入批次核算数；其它勾了「回写批次」的项只进批次属性查看，不参与折算。
            </div>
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

<script>
export default { name: 'BasisSourceFieldSettingModal' }
</script>

<script setup>
import { computed, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { message } from 'ant-design-vue'
import { listQcLibraryFields, qcFieldLibraryState } from '@/store/qcFieldLibraryStore'
import {
  BASIS_CALC_MODE_OPTIONS,
  BASIS_CALC_MODES,
  getBasisCalcMode,
  getBasisConcentrationUnit,
  getBasisSourceFieldCode,
  setBasisConcentrationUnit,
  setBasisSourceFieldCode,
} from '@/store/businessRuleStore'
import { useTabs } from '@/composables/useTabs'

const props = defineProps({
  open: { type: Boolean, default: false },
})

const emit = defineEmits(['update:open'])

const router = useRouter()
const { openTab } = useTabs()

const draftCode = ref(undefined)
const draftUnit = ref('g/L')
const saving = ref(false)

const basisMode = computed(() => getBasisCalcMode())
const isConcentration = computed(() => basisMode.value === BASIS_CALC_MODES.CONCENTRATION)
const basisModeLabel = computed(() => {
  const hit = BASIS_CALC_MODE_OPTIONS.find((item) => item.value === basisMode.value)
  return hit?.label || '按含量'
})

const libraryFieldOptions = computed(() => {
  void qcFieldLibraryState.fields.length
  return listQcLibraryFields()
    .filter((field) => field && field.status !== '停用')
    .map((field) => ({
      value: field.code,
      label: field.name ? `${field.name}（${field.code}）` : field.code,
    }))
})

watch(
  () => props.open,
  (open) => {
    if (!open) return
    draftCode.value = getBasisSourceFieldCode() || undefined
    draftUnit.value = getBasisConcentrationUnit()
  },
)

function handleCancel() {
  emit('update:open', false)
}

function goBusinessRules() {
  emit('update:open', false)
  openTab('/system/business-rules', '业务规则')
  router.push('/system/business-rules')
}

function handleOk() {
  saving.value = true
  try {
    const codeRes = setBasisSourceFieldCode(draftCode.value || '')
    if (!codeRes?.ok) {
      message.warning(codeRes?.message || '保存失败')
      return
    }
    if (isConcentration.value) {
      const unitRes = setBasisConcentrationUnit(draftUnit.value)
      if (!unitRes?.ok) {
        message.warning(unitRes?.message || '浓度单位保存失败')
        return
      }
    }
    message.success('保存成功')
    emit('update:open', false)
  } finally {
    saving.value = false
  }
}
</script>

<style lang="less" scoped>
.section-title {
  margin-bottom: 8px;
  font-size: 14px;
  font-weight: 600;
  color: #1f2329;
}

.readonly-value {
  color: #1f2329;
  margin-right: 4px;
}

.jump-link {
  padding-inline: 0;
}

.hint-text {
  color: #86909c;
  font-size: 12px;
  line-height: 20px;
}
</style>
