<template>
  <div class="rule-config-cell">
    <template v-if="record.key === 'productionMode'">
      <a-radio-group :value="productionMode" @change="(e) => onModeChange(e.target.value)">
        <a-radio
          v-for="option in PRODUCTION_MODE_OPTIONS"
          :key="option.value"
          :value="option.value"
        >
          {{ option.label }}
        </a-radio>
      </a-radio-group>
      <div v-if="productionMode === 'minimal'" class="sub-config">
        <a-radio-group
          :value="minimalReportType"
          @change="(e) => onMinimalReportTypeChange(e.target.value)"
        >
          <a-radio
            v-for="option in MINIMAL_REPORT_TYPE_OPTIONS"
            :key="option.value"
            :value="option.value"
          >
            {{ option.label }}
          </a-radio>
        </a-radio-group>
      </div>
    </template>

    <template v-else-if="record.key === 'basisCalcMode'">
      <a-radio-group :value="basisCalcMode" @change="(e) => onBasisModeChange(e.target.value)">
        <a-radio
          v-for="option in BASIS_CALC_MODE_OPTIONS"
          :key="option.value"
          :value="option.value"
        >
          {{ option.label }}
        </a-radio>
      </a-radio-group>
      <div class="sub-config">
        <div class="sub-row">
          <span class="sub-label">取值检验项</span>
          <a-select
            :value="basisSourceFieldCode || undefined"
            size="small"
            allow-clear
            show-search
            option-filter-prop="label"
            placeholder="化验完成后写入核算数，可不选"
            style="width: 280px"
            :options="libraryFieldOptions"
            @change="onSourceChange"
          />
        </div>
        <div v-if="basisCalcMode === 'concentration'" class="sub-row">
          <span class="sub-label">浓度单位</span>
          <a-input
            :value="basisConcentrationUnit"
            size="small"
            placeholder="如 g/L"
            style="width: 160px"
            @update:value="onUnitChange"
          />
        </div>
      </div>
    </template>
  </div>
</template>

<script>
export default { name: 'BusinessRuleConfigCell' }
</script>

<script setup>
import { computed } from 'vue'
import { message } from 'ant-design-vue'
import { listQcLibraryFields, qcFieldLibraryState } from '@/store/qcFieldLibraryStore'
import {
  BASIS_CALC_MODE_OPTIONS,
  MINIMAL_REPORT_TYPE_OPTIONS,
  PRODUCTION_MODE_OPTIONS,
  businessRuleState,
  setBasisCalcMode,
  setBasisConcentrationUnit,
  setBasisSourceFieldCode,
  setMinimalReportType,
  setProductionMode,
} from '@/store/businessRuleStore'

defineProps({
  record: { type: Object, required: true },
})

const productionMode = computed(() => businessRuleState.rules.productionMode)
const minimalReportType = computed(() => businessRuleState.rules.minimalReportType || 'task')
const basisCalcMode = computed(() => businessRuleState.rules.basisCalcMode || 'content')
const basisSourceFieldCode = computed(() => businessRuleState.rules.basisSourceFieldCode || '')
const basisConcentrationUnit = computed(
  () => businessRuleState.rules.basisConcentrationUnit || 'g/L',
)

const libraryFieldOptions = computed(() => {
  void qcFieldLibraryState.fields.length
  return listQcLibraryFields()
    .filter((field) => field && field.status !== '停用')
    .map((field) => ({
      value: field.code,
      label: field.name ? `${field.name}（${field.code}）` : field.code,
    }))
})

function toast(res, successText) {
  if (!res?.ok) {
    message.warning(res?.message || '保存失败')
    return
  }
  message.success(successText)
}

function onModeChange(mode) {
  toast(setProductionMode(mode), '已保存')
}

function onMinimalReportTypeChange(type) {
  toast(setMinimalReportType(type), '已保存')
}

function onBasisModeChange(mode) {
  toast(setBasisCalcMode(mode), '已保存')
}

function onSourceChange(code) {
  toast(setBasisSourceFieldCode(code), '已保存')
}

function onUnitChange(unit) {
  setBasisConcentrationUnit(unit)
}
</script>

<style scoped>
.sub-config {
  margin-top: 10px;
  padding-top: 10px;
  border-top: 1px dashed #f0f0f0;
}

.sub-row {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 8px;
}

.sub-row:first-child {
  margin-top: 0;
}

.sub-label {
  flex: 0 0 72px;
  color: rgba(0, 0, 0, 0.65);
}
</style>
