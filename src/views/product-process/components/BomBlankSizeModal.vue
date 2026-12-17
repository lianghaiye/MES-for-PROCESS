<template>
  <a-modal
    :open="open"
    :title="modalTitle"
    :width="720"
    :z-index="1100"
    :mask-closable="false"
    destroy-on-close
    :ok-text="standalone ? '关闭' : '确认'"
    cancel-text="取消"
    :cancel-button-props="standalone ? { style: { display: 'none' } } : undefined"
    :get-container="getModalContainer"
    @ok="handleOk"
    @cancel="closeModal"
    @update:open="onOpenUpdate"
  >
    <div v-if="targetLabel" class="target-tip">
      当前行：<strong>{{ targetLabel }}</strong>
    </div>

    <div class="mode-switch">
      <div class="mode-switch-label">{{ isOrderPurpose ? '换算方式' : '下料方式' }}</div>
      <a-radio-group
        v-model:value="selectedUiTab"
        option-type="button"
        button-style="solid"
        size="small"
        :options="uiTabOpts"
        @change="onUiTabChange"
      />
      <div v-if="massConvertTabActive" class="mode-switch-hint">{{ massConvertHint }}</div>
      <div v-else-if="!weightTabActive" class="mode-switch-hint">{{ modeHint }}</div>
      <div v-else class="mode-switch-hint">
        尺寸与其它页签共用；选好容器类型与物料密度后自动估算重量
      </div>
    </div>

    <div v-show="massConvertTabActive">
      <a-form layout="inline" class="horizontal-form">
        <a-row :gutter="[12, 8]" style="width: 100%">
          <a-col :span="12">
            <a-form-item label="数量">
              <a-input-number
                v-model:value="massDraft.qty"
                size="small"
                :min="0"
                :addon-after="selectedUiTab === 'g' ? undefined : massUnitAddon"
                style="width: 100%"
              />
            </a-form-item>
          </a-col>
          <a-col v-if="selectedUiTab === 'g'" :span="12">
            <a-form-item label="单位">
              <a-select
                v-model:value="massDraft.massUnit"
                size="small"
                :options="WEIGHT_UNIT_OPTIONS"
                :dropdown-style="{ zIndex: 1200 }"
                :get-popup-container="getSelectPopupContainer"
                style="width: 100%"
              />
            </a-form-item>
          </a-col>
          <a-col v-else :span="12">
            <a-form-item label="密度">
              <a-input-number
                v-model:value="massDraft.density"
                size="small"
                :min="0"
                addon-after="kg/L"
                style="width: 100%"
              />
            </a-form-item>
          </a-col>
        </a-row>
      </a-form>
      <div v-if="selectedUiTab === 'g'" class="convert-result-card convert-result-multi">
        <div class="convert-result-row">
          <span class="convert-result-label">克</span>
          <span class="convert-result-value">{{ massWeightUnitText.g }}</span>
        </div>
        <div class="convert-result-row">
          <span class="convert-result-label">公斤</span>
          <span class="convert-result-value">{{ massWeightUnitText.kg }}</span>
        </div>
        <div class="convert-result-row">
          <span class="convert-result-label">吨</span>
          <span class="convert-result-value">{{ massWeightUnitText.t }}</span>
        </div>
      </div>
      <div v-else class="convert-result-card">
        <span class="convert-result-label">折合公斤</span>
        <span class="convert-result-value">{{ massKgText }}</span>
      </div>
      <p v-if="standalone" class="convert-tip">仅在此换算，不写入采购明细。</p>
      <p v-else class="convert-tip">
        确认后写入本行「{{ orderLabel }}」文案；采购数量需自行填写或核对。
      </p>
    </div>

    <div v-show="!weightTabActive && !massConvertTabActive">
      <a-form layout="vertical" class="blank-size-form">
        <div class="field-group-label">{{ plateMode ? '主尺寸（必填）' : '主尺寸' }}</div>
        <a-row :gutter="[12, 8]">
          <a-col v-for="field in primaryFields" :key="field.key" :span="8">
            <a-form-item :required="field.required">
              <template #label>
                {{ field.label }}
                <span v-if="field.required" class="req-mark">*</span>
              </template>
              <div class="blank-size-field">
                <a-input-number
                  v-model:value="draft[field.key]"
                  :min="0"
                  :precision="4"
                  :formatter="inputNumberFormatter"
                  :parser="inputNumberParser"
                  class="blank-size-input"
                  :placeholder="field.required ? '必填' : '选填'"
                />
                <a-select
                  :value="getUnit(field.key)"
                  :options="BLANK_SIZE_UNIT_OPTIONS"
                  class="blank-size-unit"
                  :dropdown-style="{ zIndex: 1200 }"
                  :get-popup-container="getSelectPopupContainer"
                  @update:value="(unit) => onUnitChange(field.key, unit)"
                />
              </div>
            </a-form-item>
          </a-col>
        </a-row>

        <div v-if="extraFields.length" class="field-group-label">
          {{ plateMode ? '辅尺寸（选填，不参与面积）' : '其它尺寸（选填）' }}
        </div>
        <a-row v-if="extraFields.length" :gutter="[12, 8]">
          <a-col v-for="field in extraFields" :key="field.key" :span="8">
            <a-form-item :label="field.label">
              <div class="blank-size-field">
                <a-input-number
                  v-model:value="draft[field.key]"
                  :min="0"
                  :precision="4"
                  :formatter="inputNumberFormatter"
                  :parser="inputNumberParser"
                  class="blank-size-input"
                  placeholder="选填"
                />
                <a-select
                  :value="getUnit(field.key)"
                  :options="BLANK_SIZE_UNIT_OPTIONS"
                  class="blank-size-unit"
                  :dropdown-style="{ zIndex: 1200 }"
                  :get-popup-container="getSelectPopupContainer"
                  @update:value="(unit) => onUnitChange(field.key, unit)"
                />
              </div>
            </a-form-item>
          </a-col>
        </a-row>
      </a-form>
      <div class="preview">
        <div>
          {{ isOrderPurpose ? orderLabel : '下料尺寸' }}预览：
          <strong>{{ previewText || '（未填写）' }}</strong>
        </div>
        <div v-if="plateMode && !isOrderPurpose" class="preview-area">
          单件需求面积：
          <strong>{{ areaPreviewText }}</strong>
        </div>
      </div>
    </div>

    <BomWeightCalcPanel
      v-show="weightTabActive"
      ref="weightPanelRef"
      class="weight-tab-panel"
      :blank-size="draft"
      @suggest-mode="onWeightSuggestMode"
      @update-field="onWeightUpdateField"
      @update-unit="onWeightUpdateUnit"
    />
  </a-modal>
</template>

<script setup>
import { computed, reactive, ref, watch } from 'vue'
import { message } from 'ant-design-vue'
import {
  BLANK_SIZE_UNIT_OPTIONS,
  BLANK_SIZE_MODE,
  getBlankSizeModeOptions,
  resolveBlankSizeModeForEditor,
  PLATE_BLANK_SIZE_PRIMARY_FIELDS,
  PLATE_BLANK_SIZE_EXTRA_FIELDS,
  BLANK_SIZE_FIELDS,
  DEFAULT_BLANK_SIZE_UNIT,
  emptyBlankSize,
  normalizeBlankSize,
  formatBlankSizeText,
  convertBlankSizeValue,
  calcBlankAreaSquareMeters,
} from '@/utils/bomBlankSize'
import { formatNumber, inputNumberFormatter, inputNumberParser } from '@/utils/numberFormat'
import { materialInfoState } from '@/store/materialInfoStore'
import { inferUomRelation } from '@/utils/variableLengthMaterial'
import {
  isPlateAreaMeasureEnabled,
  isBomWeightCalcEnabled,
  isConvertGramEnabled,
  isConvertMilliliterEnabled,
  isConvertLiterEnabled,
  functionParamState,
} from '@/store/functionParamStore'
import { convertToFeedKg } from '@/utils/processBatchMath'
import {
  ORDER_SIZE_LABEL,
  formatOrderMassConvertText,
  isOrderMassConvertMode,
} from '@/utils/orderSize'
import BomWeightCalcPanel from '@/views/product-process/components/BomWeightCalcPanel.vue'
import { WEIGHT_UNIT_OPTIONS, kgToMassUnit, massToKg } from '@/utils/metalWeightCalc'

/** 弹窗顶栏页签：尺寸模式 + 可选重量计算 / 质量体积换算（非落库 blankSizeMode） */
const UI_TAB_WEIGHT = 'weight'

const props = defineProps({
  open: Boolean,
  /** 当前编辑行 */
  line: { type: Object, default: null },
  /** blank=下料尺寸（默认）；order=订货换算 */
  purpose: { type: String, default: 'blank' },
  /** 清单表头换算工具：只计算，不回写明细 */
  standalone: { type: Boolean, default: false },
})

const emit = defineEmits(['update:open', 'confirm'])

const draft = reactive(emptyBlankSize())
const massDraft = reactive({ qty: null, density: null, massUnit: 'g' })
const weightPanelRef = ref(null)
/** 落库下料方式：仅通用 / 板材 */
const selectedMode = ref(BLANK_SIZE_MODE.GENERIC)
/** 顶栏当前页签：通用 / 板材 / 重量计算 / 克·毫升·升 */
const selectedUiTab = ref(BLANK_SIZE_MODE.GENERIC)

const isOrderPurpose = computed(() => props.purpose === 'order')
const orderLabel = ORDER_SIZE_LABEL
const weightCalcEnabled = computed(() => isBomWeightCalcEnabled())

const uiTabOpts = computed(() => {
  void functionParamState.params.blankSizeAssistTools
  const opts = [{ label: '通用', value: BLANK_SIZE_MODE.GENERIC }]
  if (weightCalcEnabled.value) {
    opts.push({ label: '尺寸→重量', value: UI_TAB_WEIGHT })
  }
  if (isPlateAreaMeasureEnabled()) {
    opts.push({ label: '尺寸→面积', value: BLANK_SIZE_MODE.PLATE })
  }
  // 克/毫升/升仅采购「订货换算」入口；下料尺寸仍只做几何尺寸
  if (isOrderPurpose.value) {
    if (isConvertGramEnabled()) opts.push({ label: '重量互算', value: 'g' })
    if (isConvertMilliliterEnabled()) opts.push({ label: '毫升→公斤', value: 'mL' })
    if (isConvertLiterEnabled()) opts.push({ label: '升→公斤', value: 'L' })
  }
  return opts
})

const weightTabActive = computed(() => selectedUiTab.value === UI_TAB_WEIGHT)
const massConvertTabActive = computed(() => isOrderMassConvertMode(selectedUiTab.value))
const massUnitAddon = computed(() => ({ g: 'g', mL: 'mL', L: 'L' })[selectedUiTab.value] || 'g')
const massConvertHint = computed(() => {
  if (selectedUiTab.value === 'g') return '重量单位互算：1 t = 1000 kg = 1000000 g'
  if (selectedUiTab.value === 'mL') return '公斤 = 毫升 × 密度（kg/L）÷ 1000'
  return '公斤 = 升 × 密度（kg/L）'
})
const massKgNum = computed(() => {
  if (selectedUiTab.value === 'g') return massToKg(massDraft.qty, massDraft.massUnit || 'g')
  return convertToFeedKg(massDraft.qty, selectedUiTab.value, massDraft.density)
})
const massKgText = computed(() =>
  massKgNum.value == null ? '—' : `${formatNumber(massKgNum.value, 4)} kg`,
)
const massWeightUnitText = computed(() => {
  const kg = massKgNum.value
  if (kg == null) return { g: '—', kg: '—', t: '—' }
  return {
    g: `${formatNumber(kgToMassUnit(kg, 'g'), 4)} g`,
    kg: `${formatNumber(kgToMassUnit(kg, 'kg'), 6)} kg`,
    t: `${formatNumber(kgToMassUnit(kg, 't'), 9)} t`,
  }
})

function getModalContainer() {
  return typeof document !== 'undefined' ? document.body : false
}

function getSelectPopupContainer() {
  return typeof document !== 'undefined' ? document.body : false
}

function closeModal() {
  emit('update:open', false)
}

function onOpenUpdate(visible) {
  emit('update:open', Boolean(visible))
}

function ensureUnits() {
  if (!draft.units || typeof draft.units !== 'object') {
    draft.units = emptyBlankSize().units
  }
}

function getUnit(fieldKey) {
  ensureUnits()
  return draft.units[fieldKey] || DEFAULT_BLANK_SIZE_UNIT
}

function resetDraftFromLine() {
  const next = normalizeBlankSize(props.line?.blankSize)
  draft.length = next.length
  draft.width = next.width
  draft.height = next.height
  draft.thickness = next.thickness
  draft.innerDiameter = next.innerDiameter
  draft.outerDiameter = next.outerDiameter
  draft.units = { ...next.units }
}

function resolveModeSource() {
  const line = props.line || {}
  const code = line.materialCode
  const mat = code ? materialInfoState.materials.find((m) => m.code === code) || null : null
  const isVL = Boolean(line.isVariableLength || mat?.isVariableLength)
  const stockUnit = line.unit || mat?.stockUnit || mat?.inventoryUnit || (isVL ? '米' : '件')
  const uomRelation =
    line.uomRelation || mat?.uomRelation || (isVL ? inferUomRelation(stockUnit, '') : '')
  return {
    ...line,
    isVariableLength: isVL,
    unit: stockUnit,
    stockUnit,
    inventoryUnit: stockUnit,
    uomRelation,
    blankSizeMode: line.blankSizeMode,
  }
}

const plateMode = computed(() => selectedMode.value === BLANK_SIZE_MODE.PLATE)

const modalTitle = computed(() => {
  if (props.standalone) return '换算工具'
  const kind = isOrderPurpose.value ? orderLabel : '下料尺寸'
  if (massConvertTabActive.value) {
    const map = { g: '重量互算', mL: '毫升→公斤', L: '升→公斤' }
    return `${kind} · ${map[selectedUiTab.value] || '换算'}`
  }
  if (weightTabActive.value) return `${kind} · 尺寸→重量`
  if (plateMode.value) return `${kind}（尺寸→面积）`
  return kind
})

const modeHint = computed(() => {
  if (isOrderPurpose.value) {
    if (props.standalone) {
      return plateMode.value
        ? '按长×宽查看面积，结果不写入明细'
        : '可换算尺寸，或在克、毫升、升页签折成公斤；结果不写入明细'
    }
    if (plateMode.value) return '按板材长×宽记录向供应商订货的尺寸'
    return '记录订货换算文案（尺寸/面积），可与生产下料尺寸不同；克·毫升·升见其它页签'
  }
  if (plateMode.value) return '按长×宽换算单件面积（㎡），用于板材领料需求'
  return '仅记录尺寸文案，不强制按长或面积换算需求'
})

const primaryFields = computed(() => {
  if (plateMode.value) return PLATE_BLANK_SIZE_PRIMARY_FIELDS
  return BLANK_SIZE_FIELDS
})

const extraFields = computed(() => {
  if (plateMode.value) return PLATE_BLANK_SIZE_EXTRA_FIELDS
  return []
})

const targetLabel = computed(() => {
  if (!props.line) return ''
  const code = props.line.materialCode || ''
  const name = props.line.itemName || ''
  return `${code} ${name}`.trim() || '未命名物料行'
})

const previewText = computed(() => formatBlankSizeText(draft))

const areaPreview = computed(() => {
  if (!plateMode.value) return null
  return calcBlankAreaSquareMeters(draft)
})

const areaPreviewText = computed(() => {
  const a = areaPreview.value
  if (a == null || !(a > 0)) return '（请填写长、宽）'
  return `${formatNumber(a, 4, { empty: '' })} ㎡`
})

function syncModeFromUiTab(tab) {
  if (tab === BLANK_SIZE_MODE.PLATE || tab === BLANK_SIZE_MODE.GENERIC) {
    selectedMode.value = tab
  }
}

function onUiTabChange(e) {
  const tab = e?.target?.value ?? selectedUiTab.value
  syncModeFromUiTab(tab)
}

function resetMassDraftFromLine() {
  const convert = props.line?.orderConvert
  if (convert && isOrderMassConvertMode(convert.mode)) {
    massDraft.qty = convert.qty != null ? Number(convert.qty) : null
    massDraft.density = convert.density != null ? Number(convert.density) : null
    massDraft.massUnit = convert.massUnit || 'g'
    return convert.mode
  }
  massDraft.qty = null
  massDraft.density = null
  massDraft.massUnit = 'g'
  return null
}

watch(
  () => [props.open, props.line?.id],
  ([visible]) => {
    if (!visible) return
    resetDraftFromLine()
    const massMode = resetMassDraftFromLine()
    if (massMode && isOrderPurpose.value) {
      selectedMode.value = BLANK_SIZE_MODE.GENERIC
      selectedUiTab.value = massMode
      return
    }
    const mode = resolveBlankSizeModeForEditor(resolveModeSource(), {
      enablePlateArea: isPlateAreaMeasureEnabled(),
    })
    selectedMode.value = mode
    selectedUiTab.value = mode
  },
)

watch(weightCalcEnabled, (enabled) => {
  if (!enabled && selectedUiTab.value === UI_TAB_WEIGHT) {
    selectedUiTab.value = selectedMode.value
  }
})

watch(uiTabOpts, (opts) => {
  if (!opts.some((o) => o.value === selectedUiTab.value)) {
    selectedUiTab.value = opts[0]?.value || BLANK_SIZE_MODE.GENERIC
    syncModeFromUiTab(selectedUiTab.value)
  }
})

function onUnitChange(fieldKey, nextUnit) {
  ensureUnits()
  const prevUnit = draft.units[fieldKey] || DEFAULT_BLANK_SIZE_UNIT
  if (prevUnit === nextUnit) return
  if (draft[fieldKey] != null && draft[fieldKey] !== '') {
    draft[fieldKey] = convertBlankSizeValue(draft[fieldKey], prevUnit, nextUnit)
  }
  draft.units[fieldKey] = nextUnit
}

function onWeightUpdateField({ key, value }) {
  draft[key] = value
}

function onWeightUpdateUnit({ key, unit, value }) {
  ensureUnits()
  if (value !== undefined) draft[key] = value
  draft.units[key] = unit
}

function onWeightSuggestMode(mode) {
  const sizeOpts = getBlankSizeModeOptions({ enablePlateArea: isPlateAreaMeasureEnabled() })
  if (mode && sizeOpts.some((o) => o.value === mode)) {
    selectedMode.value = mode
  }
}

function handleOk() {
  if (props.standalone) {
    closeModal()
    return
  }
  const sizeLabel = isOrderPurpose.value ? '订货' : '下料'
  let pieceWeightKg = null

  if (massConvertTabActive.value) {
    const mode = selectedUiTab.value
    const kg = massKgNum.value
    if (!(kg > 0)) {
      message.warning(mode === 'g' ? '请填写有效重量' : '请填写有效数量与密度')
      return
    }
    emit('confirm', {
      blankSize: null,
      mode,
      qty: massDraft.qty,
      density: massDraft.density,
      massUnit: mode === 'g' ? massDraft.massUnit : undefined,
      kg,
      text: formatOrderMassConvertText({
        mode,
        qty: massDraft.qty,
        density: massDraft.density,
        massUnit: massDraft.massUnit,
        kg,
      }),
    })
    closeModal()
    return
  }

  if (weightTabActive.value) {
    const state = weightPanelRef.value?.getConfirmState?.()
    if (!state?.calc?.ok) {
      message.warning(state?.calc?.message || '请完善尺寸→重量所需尺寸与密度')
      return
    }
    // 订货换算只回填尺寸；单位用量仅 BOM 下料使用
    if (!isOrderPurpose.value) {
      pieceWeightKg = state.calc.pieceWeightKg
    }
  } else if (plateMode.value) {
    if (!(Number(draft.length) > 0) || !(Number(draft.width) > 0)) {
      message.warning(`板材请填写${sizeLabel}「长」和「宽」`)
      return
    }
  }

  const normalized = normalizeBlankSize(draft)
  emit('confirm', {
    blankSize: normalized,
    mode: selectedMode.value,
    pieceWeightKg,
    fromWeightCalc: pieceWeightKg != null,
  })
  closeModal()
}
</script>

<style scoped>
.target-tip {
  margin-bottom: 12px;
  color: rgba(0, 0, 0, 0.65);
  font-size: 13px;
}
.mode-switch {
  margin-bottom: 16px;
}
.mode-switch-label {
  margin-bottom: 6px;
  font-size: 13px;
  color: rgba(0, 0, 0, 0.65);
}
.mode-switch-hint {
  margin-top: 6px;
  font-size: 12px;
  color: rgba(0, 0, 0, 0.45);
}
.field-group-label {
  margin: 4px 0 8px;
  font-size: 12px;
  color: rgba(0, 0, 0, 0.45);
}
.req-mark {
  color: #ff4d4f;
  margin-left: 2px;
}
.blank-size-form :deep(.ant-form-item) {
  margin-bottom: 8px;
}
.blank-size-field {
  display: flex;
  width: 100%;
  align-items: stretch;
  gap: 0;
}
.blank-size-input {
  flex: 1 1 auto;
  min-width: 0;
  width: auto !important;
}
.blank-size-field :deep(.ant-input-number) {
  flex: 1 1 auto;
  min-width: 0;
  width: auto !important;
}
.blank-size-unit {
  flex: 0 0 78px;
  width: 78px !important;
  position: relative;
  z-index: 2;
}
.blank-size-unit :deep(.ant-select-selector) {
  border-top-left-radius: 0 !important;
  border-bottom-left-radius: 0 !important;
  cursor: pointer;
}
.blank-size-field :deep(.ant-input-number .ant-input-number-input) {
  border-top-right-radius: 0 !important;
  border-bottom-right-radius: 0 !important;
}
.blank-size-field :deep(.ant-input-number) {
  border-top-right-radius: 0 !important;
  border-bottom-right-radius: 0 !important;
}
.preview {
  margin-top: 8px;
  padding: 8px 12px;
  background: #fafafa;
  border-radius: 4px;
  font-size: 13px;
  color: rgba(0, 0, 0, 0.65);
}
.preview-area {
  margin-top: 4px;
}
.preview-area strong {
  color: #d46b08;
}
.weight-tab-panel {
  margin-top: 0;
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
.convert-tip {
  margin: 8px 0 0;
  font-size: 12px;
  line-height: 20px;
  color: rgba(0, 0, 0, 0.45);
}
</style>
