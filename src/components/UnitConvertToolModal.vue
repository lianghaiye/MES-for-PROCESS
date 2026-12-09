<template>
  <!-- 克/毫升/升 → 公斤；可选面积换算、重量计算（受功能参数「换算工具」控制） -->
  <a-modal
    :open="open"
    title="换算工具"
    :width="modalWidth"
    :mask-closable="true"
    destroy-on-close
    :z-index="zIndex"
    @cancel="close"
  >
    <div class="mode-switch">
      <div class="mode-switch-label">换算方式</div>
      <a-radio-group
        v-model:value="draft.mode"
        option-type="button"
        button-style="solid"
        size="small"
        :options="modeOptions"
      />
      <div class="mode-switch-hint">{{ modeHint }}</div>
    </div>

    <template v-if="isMassVolumeMode">
      <a-form layout="inline" class="horizontal-form">
        <a-row :gutter="[12, 8]" style="width: 100%">
          <a-col :span="12">
            <a-form-item label="数量">
              <a-input-number
                v-model:value="draft.qty"
                size="small"
                :min="0"
                :addon-after="unitAddon"
                style="width: 100%"
              />
            </a-form-item>
          </a-col>
          <a-col v-if="draft.mode !== 'g'" :span="12">
            <a-form-item label="密度">
              <a-input-number
                v-model:value="draft.density"
                size="small"
                :min="0"
                addon-after="kg/L"
                style="width: 100%"
              />
            </a-form-item>
          </a-col>
        </a-row>
      </a-form>
      <div class="convert-result-card">
        <span class="convert-result-label">折合公斤</span>
        <span class="convert-result-value">{{ kgText }}</span>
      </div>
    </template>

    <template v-else-if="draft.mode === 'area'">
      <a-form layout="inline" class="horizontal-form">
        <a-row :gutter="[12, 8]" style="width: 100%">
          <a-col :span="12">
            <a-form-item label="长">
              <div class="dim-field">
                <a-input-number
                  v-model:value="areaDraft.length"
                  size="small"
                  :min="0"
                  style="flex: 1"
                />
                <a-select
                  v-model:value="areaDraft.lengthUnit"
                  size="small"
                  :options="BLANK_SIZE_UNIT_OPTIONS"
                  style="width: 72px"
                />
              </div>
            </a-form-item>
          </a-col>
          <a-col :span="12">
            <a-form-item label="宽">
              <div class="dim-field">
                <a-input-number
                  v-model:value="areaDraft.width"
                  size="small"
                  :min="0"
                  style="flex: 1"
                />
                <a-select
                  v-model:value="areaDraft.widthUnit"
                  size="small"
                  :options="BLANK_SIZE_UNIT_OPTIONS"
                  style="width: 72px"
                />
              </div>
            </a-form-item>
          </a-col>
        </a-row>
      </a-form>
      <div class="convert-result-card">
        <span class="convert-result-label">折合面积</span>
        <span class="convert-result-value">{{ areaText }}</span>
      </div>
    </template>

    <template v-else-if="draft.mode === 'weight'">
      <BomWeightCalcPanel
        ref="weightPanelRef"
        :blank-size="weightBlankSize"
        @update-field="onWeightField"
        @update-unit="onWeightUnit"
      />
    </template>

    <p class="convert-tip">{{ tipText }}</p>
    <template #footer>
      <a-button @click="close">关闭</a-button>
      <a-button
        v-if="applyable"
        type="primary"
        :disabled="draft.mode !== 'weight' && !(resultValue > 0)"
        @click="handleApply"
      >
        {{ applyLabel }}
      </a-button>
    </template>
  </a-modal>
</template>

<script setup>
/**
 * 通用换算工具弹窗。
 * - 克 / 毫升 / 升 → 公斤
 * - 面积换算 / 重量计算：受功能参数「换算工具」开关控制
 * 可选 applyable：把结果回填给调用方（如入库数量）。
 */
import { computed, reactive, ref, watch } from 'vue'
import { message } from 'ant-design-vue'
import { convertToFeedKg } from '@/utils/processBatchMath'
import { formatNumber } from '@/utils/numberFormat'
import {
  BLANK_SIZE_UNIT_OPTIONS,
  DEFAULT_BLANK_SIZE_UNIT,
  calcBlankAreaSquareMeters,
  emptyBlankSize,
} from '@/utils/bomBlankSize'
import {
  isBomWeightCalcEnabled,
  isConvertGramEnabled,
  isConvertLiterEnabled,
  isConvertMilliliterEnabled,
  isPlateAreaMeasureEnabled,
  functionParamState,
} from '@/store/functionParamStore'
import BomWeightCalcPanel from '@/views/product-process/components/BomWeightCalcPanel.vue'

const props = defineProps({
  open: { type: Boolean, default: false },
  /** 叠加在表单弹窗之上时抬高层级 */
  zIndex: { type: Number, default: 1100 },
  tip: {
    type: String,
    default: '',
  },
  /** 打开时预填 */
  initialMode: { type: String, default: '' },
  initialQty: { type: [Number, String], default: null },
  initialDensity: { type: [Number, String], default: null },
  /** 是否显示「填入」按钮 */
  applyable: { type: Boolean, default: false },
  applyLabel: { type: String, default: '填入结果' },
})

const emit = defineEmits(['update:open', 'apply'])

const MASS_MODES = [
  { value: 'g', label: '克' },
  { value: 'mL', label: '毫升' },
  { value: 'L', label: '升' },
]

const draft = reactive({ qty: null, mode: 'L', density: null })
const areaDraft = reactive({
  length: null,
  width: null,
  lengthUnit: DEFAULT_BLANK_SIZE_UNIT,
  widthUnit: DEFAULT_BLANK_SIZE_UNIT,
})
const weightBlankSize = ref(emptyBlankSize())
const weightPanelRef = ref(null)

const modeEnabled = computed(() => {
  void functionParamState.params.blankSizeAssistTools
  return {
    g: isConvertGramEnabled(),
    mL: isConvertMilliliterEnabled(),
    L: isConvertLiterEnabled(),
    area: isPlateAreaMeasureEnabled(),
    weight: isBomWeightCalcEnabled(),
  }
})

const modeOptions = computed(() => {
  const flags = modeEnabled.value
  const list = MASS_MODES.filter((item) => flags[item.value])
  if (flags.area) list.push({ value: 'area', label: '面积换算' })
  if (flags.weight) list.push({ value: 'weight', label: '重量计算' })
  return list
})

const isMassVolumeMode = computed(() => ['g', 'mL', 'L'].includes(draft.mode))
const modalWidth = computed(() => (draft.mode === 'weight' ? 720 : 520))

const unitAddon = computed(() => ({ g: 'g', mL: 'mL', L: 'L' })[draft.mode] || 'g')

const modeHint = computed(() => {
  if (draft.mode === 'g') return '1000 g = 1 kg，不使用密度'
  if (draft.mode === 'mL') return '公斤 = 毫升 × 密度（kg/L）÷ 1000'
  if (draft.mode === 'L') return '公斤 = 升 × 密度（kg/L）'
  if (draft.mode === 'area') return '面积 = 长 × 宽（自动换算到㎡）'
  if (draft.mode === 'weight') return '按型材尺寸与材料密度估算重量（kg）'
  return ''
})

const tipText = computed(() => {
  if (props.tip) return props.tip
  if (draft.mode === 'area') return '结果不会写入清单，请把面积自行填到对应行的数量。'
  if (draft.mode === 'weight') return '结果不会写入清单，请把公斤数自行填到对应行的数量。'
  return '结果不会写入清单，请把公斤数自行填到对应行的数量。'
})

const kgNum = computed(() => convertToFeedKg(draft.qty, draft.mode, draft.density))
const kgText = computed(() => (kgNum.value == null ? '—' : `${formatNumber(kgNum.value, 4)} kg`))

const areaNum = computed(() =>
  calcBlankAreaSquareMeters({
    length: areaDraft.length,
    width: areaDraft.width,
    units: { length: areaDraft.lengthUnit, width: areaDraft.widthUnit },
  }),
)
const areaText = computed(() =>
  areaNum.value == null ? '—' : `${formatNumber(areaNum.value, 4)} ㎡`,
)

const resultValue = computed(() => {
  if (isMassVolumeMode.value) return kgNum.value
  if (draft.mode === 'area') return areaNum.value
  return null
})

watch(
  () => props.open,
  (visible) => {
    if (!visible) return
    const opts = modeOptions.value
    const preferred = props.initialMode
    draft.mode = opts.some((o) => o.value === preferred) ? preferred : opts[0]?.value || 'L'
    const qty = Number(props.initialQty)
    draft.qty = qty > 0 ? qty : null
    const dens = Number(props.initialDensity)
    draft.density = dens > 0 ? dens : null
    areaDraft.length = null
    areaDraft.width = null
    areaDraft.lengthUnit = DEFAULT_BLANK_SIZE_UNIT
    areaDraft.widthUnit = DEFAULT_BLANK_SIZE_UNIT
    weightBlankSize.value = emptyBlankSize()
  },
)

watch(modeOptions, (opts) => {
  if (!opts.some((o) => o.value === draft.mode)) {
    draft.mode = opts[0]?.value || 'L'
  }
})

function onWeightField({ key, value }) {
  weightBlankSize.value = {
    ...weightBlankSize.value,
    [key]: value,
    units: { ...(weightBlankSize.value.units || {}) },
  }
}

function onWeightUnit({ key, unit, value }) {
  weightBlankSize.value = {
    ...weightBlankSize.value,
    [key]: value,
    units: {
      ...(weightBlankSize.value.units || {}),
      [key]: unit,
    },
  }
}

function resolveApplyValue() {
  if (isMassVolumeMode.value || draft.mode === 'area') {
    return Number(resultValue.value)
  }
  if (draft.mode === 'weight') {
    const state = weightPanelRef.value?.getConfirmState?.()
    if (!state?.calc?.ok) {
      message.warning(state?.calc?.message || '请先填写完整尺寸与密度')
      return null
    }
    return Number(state.calc.weightKg)
  }
  return null
}

function handleApply() {
  const value = resolveApplyValue()
  if (!(value > 0)) {
    if (draft.mode !== 'weight') message.warning('请先填写有效换算条件')
    return
  }
  emit('apply', {
    mode: draft.mode,
    value,
    sourceQty: draft.qty,
    density: draft.density,
  })
  close()
}

function close() {
  emit('update:open', false)
}
</script>

<style scoped>
.mode-switch {
  margin-bottom: 12px;
}

.mode-switch-label {
  margin-bottom: 6px;
  font-size: 13px;
  color: rgba(0, 0, 0, 0.65);
}

.mode-switch-hint,
.convert-tip {
  margin: 6px 0 0;
  font-size: 12px;
  line-height: 20px;
  color: rgba(0, 0, 0, 0.45);
}

.dim-field {
  display: flex;
  gap: 8px;
  width: 100%;
  align-items: center;
}

.convert-result-card {
  display: flex;
  align-items: baseline;
  gap: 12px;
  margin-top: 12px;
  padding: 10px 12px;
  background: #e7f2f0;
  border: 1px solid #a9c6c2;
  border-radius: 6px;
}

.convert-result-label {
  color: rgba(0, 0, 0, 0.45);
  font-size: 13px;
}

.convert-result-value {
  color: rgba(0, 0, 0, 0.88);
  font-size: 16px;
  font-weight: 600;
}
</style>
