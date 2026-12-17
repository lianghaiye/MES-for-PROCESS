<template>
  <!-- 换算工具：重量互算；毫升/升→公斤；尺寸→面积/体积/重量；体积互算 -->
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
        class="mode-radio-group"
      />
      <div class="mode-switch-hint">{{ modeHint }}</div>
    </div>

    <template v-if="draft.mode === 'weightUnit'">
      <a-form layout="inline" class="horizontal-form">
        <a-row :gutter="[12, 8]" style="width: 100%">
          <a-col :span="12">
            <a-form-item label="数量">
              <a-input-number
                v-model:value="weightUnitDraft.qty"
                size="small"
                :min="0"
                style="width: 100%"
              />
            </a-form-item>
          </a-col>
          <a-col :span="12">
            <a-form-item label="单位">
              <a-select
                v-model:value="weightUnitDraft.unit"
                size="small"
                :options="WEIGHT_UNIT_OPTIONS"
                :dropdown-style="{ zIndex: 1200 }"
                :get-popup-container="getPopupContainer"
                style="width: 100%"
              />
            </a-form-item>
          </a-col>
        </a-row>
      </a-form>
      <div class="convert-result-card convert-result-multi">
        <div class="convert-result-row">
          <span class="convert-result-label">克</span>
          <span class="convert-result-value">{{ weightUnitText.g }}</span>
        </div>
        <div class="convert-result-row">
          <span class="convert-result-label">公斤</span>
          <span class="convert-result-value">{{ weightUnitText.kg }}</span>
        </div>
        <div class="convert-result-row">
          <span class="convert-result-label">吨</span>
          <span class="convert-result-value">{{ weightUnitText.t }}</span>
        </div>
      </div>
    </template>

    <template v-else-if="isVolToKgMode">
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
          <a-col :span="12">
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

    <template v-else-if="draft.mode === 'volumeUnit'">
      <a-form layout="inline" class="horizontal-form">
        <a-row :gutter="[12, 8]" style="width: 100%">
          <a-col :span="12">
            <a-form-item label="数量">
              <a-input-number
                v-model:value="volumeUnitDraft.qty"
                size="small"
                :min="0"
                style="width: 100%"
              />
            </a-form-item>
          </a-col>
          <a-col :span="12">
            <a-form-item label="单位">
              <a-select
                v-model:value="volumeUnitDraft.unit"
                size="small"
                :options="VOLUME_UNIT_OPTIONS"
                :dropdown-style="{ zIndex: 1200 }"
                :get-popup-container="getPopupContainer"
                style="width: 100%"
              />
            </a-form-item>
          </a-col>
        </a-row>
      </a-form>
      <div class="convert-result-card convert-result-multi">
        <div class="convert-result-row">
          <span class="convert-result-label">毫升</span>
          <span class="convert-result-value">{{ volumeUnitText.mL }}</span>
        </div>
        <div class="convert-result-row">
          <span class="convert-result-label">升</span>
          <span class="convert-result-value">{{ volumeUnitText.L }}</span>
        </div>
        <div class="convert-result-row">
          <span class="convert-result-label">立方米</span>
          <span class="convert-result-value">{{ volumeUnitText.m3 }}</span>
        </div>
      </div>
    </template>

    <template v-else-if="draft.mode === 'volume'">
      <BomWeightCalcPanel
        ref="volumePanelRef"
        variant="volume"
        :blank-size="geomBlankSize"
        @update-field="onGeomField"
        @update-unit="onGeomUnit"
      />
    </template>

    <template v-else-if="draft.mode === 'weight'">
      <BomWeightCalcPanel
        ref="weightPanelRef"
        variant="weight"
        :blank-size="geomBlankSize"
        @update-field="onGeomField"
        @update-unit="onGeomUnit"
      />
    </template>

    <p class="convert-tip">{{ tipText }}</p>
    <template #footer>
      <a-button @click="close">关闭</a-button>
      <a-button v-if="applyable" type="primary" :disabled="!canApply" @click="handleApply">
        {{ applyLabel }}
      </a-button>
    </template>
  </a-modal>
</template>

<script setup>
/**
 * 通用换算工具弹窗。
 * - 重量互算（g / kg / t）
 * - 毫升 / 升 → 公斤
 * - 尺寸 → 面积 / 体积 / 重量
 * - 体积互算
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
  VOLUME_UNIT_OPTIONS,
  WEIGHT_UNIT_OPTIONS,
  kgToMassUnit,
  litersToVolumeUnit,
  massToKg,
  volumeToLiters,
} from '@/utils/metalWeightCalc'
import {
  isBomWeightCalcEnabled,
  isConvertGramEnabled,
  isConvertLiterEnabled,
  isConvertMilliliterEnabled,
  isDimToVolumeEnabled,
  isPlateAreaMeasureEnabled,
  isVolumeUnitConvertEnabled,
  functionParamState,
} from '@/store/functionParamStore'
import BomWeightCalcPanel from '@/views/product-process/components/BomWeightCalcPanel.vue'

function getPopupContainer() {
  return typeof document !== 'undefined' ? document.body : false
}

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

const VOL_TO_KG_MODES = [
  { value: 'mL', label: '毫升→公斤' },
  { value: 'L', label: '升→公斤' },
]

const draft = reactive({ qty: null, mode: 'L', density: null })
const areaDraft = reactive({
  length: null,
  width: null,
  lengthUnit: DEFAULT_BLANK_SIZE_UNIT,
  widthUnit: DEFAULT_BLANK_SIZE_UNIT,
})
const volumeUnitDraft = reactive({ qty: null, unit: 'L' })
const weightUnitDraft = reactive({ qty: null, unit: 'kg' })
const geomBlankSize = ref(emptyBlankSize())
const weightPanelRef = ref(null)
const volumePanelRef = ref(null)

const modeEnabled = computed(() => {
  void functionParamState.params.blankSizeAssistTools
  return {
    weightUnit: isConvertGramEnabled(),
    mL: isConvertMilliliterEnabled(),
    L: isConvertLiterEnabled(),
    area: isPlateAreaMeasureEnabled(),
    volume: isDimToVolumeEnabled(),
    weight: isBomWeightCalcEnabled(),
    volumeUnit: isVolumeUnitConvertEnabled(),
  }
})

const modeOptions = computed(() => {
  const flags = modeEnabled.value
  const list = []
  if (flags.weightUnit) list.push({ value: 'weightUnit', label: '重量互算' })
  if (flags.volumeUnit) list.push({ value: 'volumeUnit', label: '体积互算' })
  list.push(...VOL_TO_KG_MODES.filter((item) => flags[item.value]))
  if (flags.area) list.push({ value: 'area', label: '尺寸→面积' })
  if (flags.volume) list.push({ value: 'volume', label: '尺寸→体积' })
  if (flags.weight) list.push({ value: 'weight', label: '尺寸→重量' })
  return list
})

const isVolToKgMode = computed(() => ['mL', 'L'].includes(draft.mode))
const isGeomMode = computed(() => draft.mode === 'weight' || draft.mode === 'volume')
/** 固定大档，避免切换换算方式时弹窗忽大忽小 */
const modalWidth = 720

const unitAddon = computed(() => ({ mL: 'mL', L: 'L' })[draft.mode] || 'L')

function mapInitialMode(preferred) {
  const raw = String(preferred || '').trim()
  if (raw === 'g' || raw === 'kg' || raw === 't' || raw === 'weightUnit') return 'weightUnit'
  return raw
}

function resolveWeightUnitFromInitial(preferred) {
  const raw = String(preferred || '').trim()
  if (raw === 'g') return 'g'
  if (raw === 't') return 't'
  return 'kg'
}

const modeHint = computed(() => {
  if (draft.mode === 'weightUnit') return '重量单位互算：1 t = 1000 kg = 1000000 g'
  if (draft.mode === 'mL') return '公斤 = 毫升 × 密度（kg/L）÷ 1000'
  if (draft.mode === 'L') return '公斤 = 升 × 密度（kg/L）'
  if (draft.mode === 'area') return '面积 = 长 × 宽（自动换算到㎡）'
  if (draft.mode === 'volume') return '按容器几何尺寸估算体积（升 / 立方米），不使用密度'
  if (draft.mode === 'weight')
    return '按容器尺寸与物料密度估算重量（kg）；密度 g/cm³ 对液体约等于 kg/L'
  if (draft.mode === 'volumeUnit') return '体积互算：1 m³ = 1000 L = 1000000 mL'
  return ''
})

const tipText = computed(() => {
  if (props.tip) return props.tip
  if (draft.mode === 'area') return '结果不会写入清单，请把面积自行填到对应行的数量。'
  if (draft.mode === 'volume') return '结果不会写入清单，请把升数自行填到对应行的数量。'
  if (draft.mode === 'weight') return '结果不会写入清单，请把公斤数自行填到对应行的数量。'
  if (draft.mode === 'volumeUnit') return '结果不会写入清单；填入时默认取「升」。'
  if (draft.mode === 'weightUnit') return '结果不会写入清单；填入时默认取「公斤」。'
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

const volumeUnitLiters = computed(() => volumeToLiters(volumeUnitDraft.qty, volumeUnitDraft.unit))
const volumeUnitText = computed(() => {
  const liters = volumeUnitLiters.value
  if (liters == null) return { mL: '—', L: '—', m3: '—' }
  return {
    mL: `${formatNumber(litersToVolumeUnit(liters, 'mL'), 4)} mL`,
    L: `${formatNumber(litersToVolumeUnit(liters, 'L'), 6)} L`,
    m3: `${formatNumber(litersToVolumeUnit(liters, 'm3'), 9)} m³`,
  }
})

const weightUnitKg = computed(() => massToKg(weightUnitDraft.qty, weightUnitDraft.unit))
const weightUnitText = computed(() => {
  const kg = weightUnitKg.value
  if (kg == null) return { g: '—', kg: '—', t: '—' }
  return {
    g: `${formatNumber(kgToMassUnit(kg, 'g'), 4)} g`,
    kg: `${formatNumber(kgToMassUnit(kg, 'kg'), 6)} kg`,
    t: `${formatNumber(kgToMassUnit(kg, 't'), 9)} t`,
  }
})

const resultValue = computed(() => {
  if (isVolToKgMode.value) return kgNum.value
  if (draft.mode === 'area') return areaNum.value
  if (draft.mode === 'volumeUnit') return volumeUnitLiters.value
  if (draft.mode === 'weightUnit') return weightUnitKg.value
  return null
})

const canApply = computed(() => {
  if (isGeomMode.value) return true
  return resultValue.value > 0
})

watch(
  () => props.open,
  (visible) => {
    if (!visible) return
    const opts = modeOptions.value
    const preferred = mapInitialMode(props.initialMode)
    draft.mode = opts.some((o) => o.value === preferred) ? preferred : opts[0]?.value || 'L'
    const qty = Number(props.initialQty)
    draft.qty = qty > 0 ? qty : null
    const dens = Number(props.initialDensity)
    draft.density = dens > 0 ? dens : null
    areaDraft.length = null
    areaDraft.width = null
    areaDraft.lengthUnit = DEFAULT_BLANK_SIZE_UNIT
    areaDraft.widthUnit = DEFAULT_BLANK_SIZE_UNIT
    volumeUnitDraft.qty = qty > 0 ? qty : null
    volumeUnitDraft.unit = preferred === 'mL' ? 'mL' : preferred === 'm3' ? 'm3' : 'L'
    weightUnitDraft.qty = qty > 0 ? qty : null
    weightUnitDraft.unit = resolveWeightUnitFromInitial(props.initialMode)
    geomBlankSize.value = emptyBlankSize()
  },
)

watch(modeOptions, (opts) => {
  if (!opts.some((o) => o.value === draft.mode)) {
    draft.mode = opts[0]?.value || 'L'
  }
})

function onGeomField({ key, value }) {
  geomBlankSize.value = {
    ...geomBlankSize.value,
    [key]: value,
    units: { ...(geomBlankSize.value.units || {}) },
  }
}

function onGeomUnit({ key, unit, value }) {
  geomBlankSize.value = {
    ...geomBlankSize.value,
    [key]: value,
    units: {
      ...(geomBlankSize.value.units || {}),
      [key]: unit,
    },
  }
}

function resolveApplyValue() {
  if (
    isVolToKgMode.value ||
    draft.mode === 'area' ||
    draft.mode === 'volumeUnit' ||
    draft.mode === 'weightUnit'
  ) {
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
  if (draft.mode === 'volume') {
    const state = volumePanelRef.value?.getConfirmState?.()
    if (!state?.calc?.ok) {
      message.warning(state?.calc?.message || '请先填写完整尺寸')
      return null
    }
    return Number(state.calc.volumeL)
  }
  return null
}

function handleApply() {
  const value = resolveApplyValue()
  if (!(value > 0)) {
    if (!isGeomMode.value) message.warning('请先填写有效换算条件')
    return
  }
  const sourceQty =
    draft.mode === 'weightUnit'
      ? weightUnitDraft.qty
      : draft.mode === 'volumeUnit'
        ? volumeUnitDraft.qty
        : draft.qty
  emit('apply', {
    mode: draft.mode,
    value,
    sourceQty,
    density: draft.density,
    volumeUnit: draft.mode === 'volumeUnit' ? volumeUnitDraft.unit : undefined,
    weightUnit: draft.mode === 'weightUnit' ? weightUnitDraft.unit : undefined,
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

.mode-radio-group {
  display: flex;
  flex-wrap: wrap;
  row-gap: 6px;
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

.convert-result-multi {
  flex-direction: column;
  align-items: stretch;
  gap: 6px;
}

.convert-result-row {
  display: flex;
  align-items: baseline;
  gap: 12px;
}

.convert-result-label {
  color: rgba(0, 0, 0, 0.45);
  font-size: 13px;
  min-width: 48px;
}

.convert-result-value {
  color: rgba(0, 0, 0, 0.88);
  font-size: 16px;
  font-weight: 600;
}
</style>
