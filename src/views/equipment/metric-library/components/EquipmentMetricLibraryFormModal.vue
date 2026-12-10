<template>
  <FormCreateShell
    :page-mode="pageMode"
    :open="open"
    :title="shellTitle"
    width="1100px"
    :mask-closable="false"
    @cancel="handleCancel"
    @update:open="(val) => emit('update:open', val)"
  >
    <div class="equipment-metric-library-form">
      <div class="kind-row">
        <span class="kind-label">指标类型</span>
        <a-radio-group v-model:value="form.itemKind" :disabled="isEdit || kindLocked">
          <a-radio v-for="opt in kindOpts" :key="opt.value" :value="opt.value">
            {{ opt.label }}
          </a-radio>
        </a-radio-group>
      </div>

      <!-- 点检：基本信息合一盒（一行三列，间距同质检检验项） -->
      <template v-if="form.itemKind === EQUIPMENT_METRIC_SCENE.INSP">
        <a-config-provider component-size="small">
          <a-form
            layout="horizontal"
            class="eq-basic-form"
            :label-col="{ flex: '0 0 88px' }"
            :wrapper-col="{ flex: '1 1 auto' }"
          >
            <div class="form-section-box">
              <div class="section-label">基本信息</div>
              <a-row :gutter="[12, 12]">
                <a-col :span="8">
                  <a-form-item label="指标编码">
                    <a-input
                      v-model:value="form.code"
                      allow-clear
                      placeholder="空则自动生成"
                      :disabled="isEdit"
                    />
                  </a-form-item>
                </a-col>
                <a-col :span="8">
                  <a-form-item label="指标名称" required>
                    <a-input v-model:value="form.name" allow-clear placeholder="请输入指标名称" />
                  </a-form-item>
                </a-col>
                <a-col :span="8">
                  <a-form-item label="检查部位">
                    <a-input v-model:value="form.part" allow-clear placeholder="如：主轴箱" />
                  </a-form-item>
                </a-col>
                <a-col :span="8">
                  <a-form-item label="检查方法">
                    <a-select
                      v-model:value="form.method"
                      allow-clear
                      show-search
                      placeholder="目视 / 听音 / 仪表…"
                      style="width: 100%"
                      :options="methodOpts"
                    />
                  </a-form-item>
                </a-col>
                <a-col :span="8">
                  <a-form-item label="指标类型" required>
                    <a-radio-group
                      :value="form.indicatorKind"
                      @update:value="onInspIndicatorKindChange"
                    >
                      <a-radio value="basic">基础</a-radio>
                      <a-radio value="composite">复合</a-radio>
                    </a-radio-group>
                  </a-form-item>
                </a-col>
                <a-col :span="8">
                  <a-form-item label="是否必检" required>
                    <a-radio-group v-model:value="form.required">
                      <a-radio :value="true">是</a-radio>
                      <a-radio :value="false">否</a-radio>
                    </a-radio-group>
                  </a-form-item>
                </a-col>
                <a-col :span="24">
                  <a-form-item label="指标说明" class="remark-like-item">
                    <a-textarea
                      v-model:value="form.description"
                      allow-clear
                      :rows="2"
                      placeholder="选填"
                    />
                  </a-form-item>
                </a-col>
              </a-row>
            </div>
          </a-form>
        </a-config-provider>
        <QcFieldEditorForm
          :model="qcModel"
          hide-basic-info
          :result-options="equipmentResultOpts"
          :default-manual-options="equipmentDefaultManualOpts"
          result-map-hint="「正常 / 异常」文案可改、不可删除。可追加选项。映射支持正常 / 异常 / 待观察。可勾选默认。"
          standard-manual-hint="录入时除实测值外，须选择本项结论（可自定义选项文案，并映射正常/异常/待观察）。"
          @update:model="onQcModelUpdate"
        />
      </template>

      <!-- 保养指标：一行三列；保养内容单独一行 -->
      <template v-else>
        <a-config-provider component-size="small">
          <a-form
            layout="horizontal"
            class="eq-basic-form"
            :label-col="{ flex: '0 0 88px' }"
            :wrapper-col="{ flex: '1 1 auto' }"
          >
            <div class="form-section-box">
              <div class="section-label">基本信息</div>
              <a-row :gutter="[12, 12]">
                <a-col :span="8">
                  <a-form-item label="保养项目" required>
                    <a-input
                      v-model:value="form.name"
                      allow-clear
                      placeholder="如：主轴润滑脂更换"
                    />
                  </a-form-item>
                </a-col>
                <a-col :span="8">
                  <a-form-item label="保养类型" required>
                    <a-select
                      v-model:value="form.maintainType"
                      placeholder="请选择"
                      style="width: 100%"
                      :options="maintainTypeOpts"
                    />
                  </a-form-item>
                </a-col>
                <a-col :span="8">
                  <a-form-item label="标准工时(h)">
                    <a-input-number
                      v-model:value="form.hours"
                      :min="0"
                      :step="0.1"
                      style="width: 100%"
                      placeholder="如：1.0"
                    />
                  </a-form-item>
                </a-col>
                <a-col :span="8">
                  <a-form-item label="备件需求">
                    <SparePartSelect v-model="form.sparePartIds" />
                  </a-form-item>
                </a-col>
                <a-col :span="24">
                  <a-form-item label="保养内容" class="remark-like-item">
                    <a-textarea
                      v-model:value="form.standardText"
                      :rows="5"
                      allow-clear
                      placeholder="描述具体动作与验收要求"
                      class="maintain-content-textarea"
                    />
                  </a-form-item>
                </a-col>
              </a-row>
            </div>
          </a-form>
        </a-config-provider>
      </template>
    </div>

    <template #footer>
      <a-space>
        <a-button :size="pageMode ? 'small' : 'middle'" @click="handleCancel">取消</a-button>
        <a-button
          type="primary"
          :size="pageMode ? 'small' : 'middle'"
          :loading="saving"
          @click="handleSave"
        >
          保存
        </a-button>
      </a-space>
    </template>
  </FormCreateShell>
</template>

<script>
export default { name: 'EquipmentMetricLibraryFormModal' }
</script>

<script setup>
/**
 * 点检指标：合一基本信息（含部位/方法）+ 指标配置；保养指标：图2字段一行四列
 */
import { computed, nextTick, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { message } from 'ant-design-vue'
import FormCreateShell from '@/components/FormCreateShell.vue'
import { useFormCreateModal } from '@/composables/useFormCreateModal'
import { useTabs } from '@/composables/useTabs'
import {
  addEquipmentMetricField,
  ensureEquipmentMetricDemoSeed,
  getEquipmentMetricFieldById,
  updateEquipmentMetricField,
} from '@/store/equipmentMetricLibraryStore'
import {
  QC_FIELD_JUDGE_RULE,
  QC_UNIT_POSITION,
  buildStandardText,
  pickFieldStandardProps,
  validateManualOptionItems,
} from '@/utils/qcFieldStandard'
import {
  createEmptyChildField,
  ensureChildFieldCodes,
  pickComplexFieldProps,
  validateComplexFieldConfig,
} from '@/utils/qcComplexField'
import QcFieldEditorForm from '@/views/quality/components/QcFieldEditorForm.vue'
import SparePartSelect from '@/views/equipment/spare-parts/components/SparePartSelect.vue'
import {
  EQUIPMENT_INPUT_MODE,
  EQUIPMENT_INSP_METHOD_OPTIONS,
  EQUIPMENT_MAINTAIN_TYPE_OPTIONS,
  EQUIPMENT_METRIC_SCENE,
  buildPayloadByInputMode,
  equipmentMetricSceneOptions,
  inferEquipmentInputMode,
  primaryEquipmentScene,
} from '@/mock/equipmentMetricLibrary'
import {
  EQUIPMENT_CONCLUSION_RESULT_OPTIONS,
  createDefaultEquipmentConclusionOptions,
} from '@/mock/equipmentPlanTemplate'
import { resolveSpareDisplayText } from '@/store/equipmentSparePartStore'

const kindOpts = equipmentMetricSceneOptions
const methodOpts = EQUIPMENT_INSP_METHOD_OPTIONS
const maintainTypeOpts = EQUIPMENT_MAINTAIN_TYPE_OPTIONS
const equipmentResultOpts = EQUIPMENT_CONCLUSION_RESULT_OPTIONS
const equipmentDefaultManualOpts = createDefaultEquipmentConclusionOptions()

const props = defineProps({
  open: { type: Boolean, default: false },
  pageMode: { type: Boolean, default: false },
  listPath: { type: String, default: '' },
  editRecord: { type: Object, default: null },
})

const emit = defineEmits(['update:open', 'saved'])
const route = useRoute()
const router = useRouter()
const { openTab, closeTab } = useTabs()

const saving = ref(false)
const hydrating = ref(false)
const form = reactive(emptyForm())

const returnTo = computed(() => String(route.query.returnTo || '').trim())
const returnTitle = computed(() => String(route.query.returnTitle || '').trim())

const editingId = computed(() => {
  if (props.editRecord?.id) return props.editRecord.id
  return String(route.query.id || '').trim() || ''
})
const isEdit = computed(() => Boolean(editingId.value))

/** 模板 bizScope=巡检 时 query.scene 为「巡检」，指标仍落点巡检（scenes=点检） */
function resolveQueryItemKind(raw) {
  const q = String(raw || '').trim()
  if (q === EQUIPMENT_METRIC_SCENE.MAINTAIN) return EQUIPMENT_METRIC_SCENE.MAINTAIN
  if (q === EQUIPMENT_METRIC_SCENE.INSP || q === '巡检') return EQUIPMENT_METRIC_SCENE.INSP
  return ''
}

const kindLocked = computed(() => Boolean(resolveQueryItemKind(route.query.scene)))

const { isActive, shellTitle, handleCancel, closeAfterSave } = useFormCreateModal(props, emit, {
  listPath: '/equipment/metric-library',
  getTitle: () => {
    const kind = form.itemKind === EQUIPMENT_METRIC_SCENE.MAINTAIN ? '保养指标' : '点巡检指标'
    return isEdit.value ? `编辑${kind}` : `新增${kind}`
  },
})

/** 交给 QcFieldEditorForm 的 model（不含 itemKind/part/method 壳字段） */
const qcModel = computed(() => {
  const { itemKind: _k, inputMode: _i, ...rest } = form
  return rest
})

function finishAfterSave(field) {
  emit('saved', field)
  if (props.pageMode && returnTo.value && !isEdit.value && field?.id) {
    const resolved = router.resolve(returnTo.value)
    const nextQuery = { ...resolved.query, injectFieldId: field.id }
    const fullPath = router.resolve({ path: resolved.path, query: nextQuery }).fullPath
    closeTab(route.path)
    openTab(fullPath, returnTitle.value || undefined)
    router.push({ path: resolved.path, query: nextQuery })
    return
  }
  closeAfterSave()
}

function emptyQcFields() {
  return {
    code: '',
    name: '',
    indicatorKind: 'basic',
    type: undefined,
    category: '其他',
    required: false,
    withUnit: false,
    unit: '',
    unitPosition: QC_UNIT_POSITION.SUFFIX,
    allowDecimal: true,
    placeholder: '',
    description: '',
    optionRows: [],
    defaultValue: '',
    format: '',
    charLimit: null,
    judgeRule: QC_FIELD_JUDGE_RULE.NONE,
    standardMin: '',
    standardMax: '',
    standardValue: '',
    passOptions: [],
    standardText: '',
    children: [],
    matrixColumns: [],
    matrixRows: [],
    matrixAllowAddRow: true,
    syncToLibrary: false,
    manualOptionItems: [],
    countByQty: false,
    maintainType: '日常保养',
    hours: null,
    sparePartIds: [],
    spare: '',
  }
}

function emptyForm() {
  const itemKind = resolveQueryItemKind(route.query.scene) || EQUIPMENT_METRIC_SCENE.INSP
  return {
    itemKind,
    part: '',
    method: '',
    inputMode:
      itemKind === EQUIPMENT_METRIC_SCENE.MAINTAIN
        ? EQUIPMENT_INPUT_MODE.DONE
        : EQUIPMENT_INPUT_MODE.NORMAL_ABNORMAL,
    scenes: [itemKind],
    ...emptyQcFields(),
    required: itemKind === EQUIPMENT_METRIC_SCENE.MAINTAIN,
  }
}

function onQcModelUpdate(next) {
  Object.assign(form, next)
}

/** 点检：基础/复合切换（与 QcFieldEditorForm 逻辑对齐） */
function onInspIndicatorKindChange(kind) {
  if (kind === 'composite') {
    const children =
      form.children?.length > 0
        ? form.children
        : [
            createEmptyChildField({
              name: '子项1',
              type: 'number',
              judgeRule: QC_FIELD_JUDGE_RULE.NONE,
              required: true,
            }),
          ]
    Object.assign(form, {
      indicatorKind: 'composite',
      type: 'composite',
      optionRows: [],
      withUnit: false,
      unit: '',
      children,
      judgeRule: form.judgeRule || QC_FIELD_JUDGE_RULE.NONE,
    })
    return
  }
  Object.assign(form, {
    indicatorKind: 'basic',
    type: form.type === 'composite' ? undefined : form.type,
    children: [],
  })
}

function toOptionRows(options = [], defaultValue = '', optionRows = null) {
  if (Array.isArray(optionRows) && optionRows.length) {
    return optionRows.map((o) => ({
      value: String(o?.value ?? o ?? ''),
      isDefault: Boolean(o?.isDefault),
      allowFill: Boolean(o?.allowFill),
      fillPlaceholder: String(o?.fillPlaceholder ?? ''),
    }))
  }
  const list = Array.isArray(options) ? options : []
  if (!list.length) return []
  return list.map((v) => ({
    value: String(v || ''),
    isDefault: Boolean(defaultValue && String(v) === String(defaultValue)),
    allowFill: false,
    fillPlaceholder: '',
  }))
}

function loadChildrenForEdit(children = []) {
  return (children || []).map((c) => {
    const optionRows = toOptionRows(c.options || [], c.defaultValue, c.optionRows)
    return {
      ...c,
      optionRows,
      placeholder: c.placeholder || '',
      defaultValue: c.defaultValue ?? '',
      unitPosition: c.unitPosition === 'prefix' ? 'prefix' : 'suffix',
    }
  })
}

function loadRecord(record) {
  hydrating.value = true
  const itemKind = primaryEquipmentScene(record)
  const standard = pickFieldStandardProps(record)
  const complex = pickComplexFieldProps(record)
  Object.assign(form, emptyForm(), {
    itemKind,
    part: record.part || '',
    method: record.method || '',
    inputMode: inferEquipmentInputMode(record),
    scenes: [itemKind],
    code: record.code || '',
    name: record.name || '',
    indicatorKind: record.type === 'composite' ? 'composite' : 'basic',
    type: record.type === 'matrix' ? undefined : record.type || undefined,
    category: record.category || '其他',
    required: Boolean(record.required),
    allowDecimal: record.allowDecimal !== false,
    placeholder: record.placeholder || '',
    description: record.description || '',
    optionRows: toOptionRows(record.options || [], record.defaultValue, record.optionRows),
    defaultValue: record.defaultValue || '',
    format: record.format || '',
    charLimit: record.charLimit ?? null,
    ...standard,
    ...complex,
    children: loadChildrenForEdit(complex.children || record.children || []),
    standardText: record.standardText || buildStandardText({ ...record, ...standard }),
    maintainType: record.maintainType || '日常保养',
    hours: record.hours != null && record.hours !== '' ? Number(record.hours) : null,
    sparePartIds: Array.isArray(record.sparePartIds) ? [...record.sparePartIds] : [],
    spare: record.spare || '',
  })
  nextTick(() => {
    hydrating.value = false
  })
}

function resolveActiveRecord() {
  if (props.editRecord?.id) return props.editRecord
  const id = editingId.value
  if (id) return getEquipmentMetricFieldById(id)
  return null
}

/** 切换类型：清空对方联动字段；点检切回时重置为空白指标表 */
watch(
  () => form.itemKind,
  (val, prev) => {
    if (hydrating.value || !prev || val === prev) return
    form.part = ''
    form.method = ''
    form.description = ''
    form.standardText = ''
    form.name = ''
    form.code = ''
    if (val === EQUIPMENT_METRIC_SCENE.INSP) {
      Object.assign(form, emptyQcFields(), {
        itemKind: val,
        scenes: [val],
        part: '',
        method: '',
        inputMode: EQUIPMENT_INPUT_MODE.NORMAL_ABNORMAL,
        required: false,
        maintainType: '',
        hours: null,
        sparePartIds: [],
        spare: '',
      })
    } else {
      Object.assign(form, emptyQcFields(), {
        itemKind: val,
        scenes: [val],
        part: '',
        method: '',
        inputMode: EQUIPMENT_INPUT_MODE.DONE,
        required: true,
        type: 'radio',
        maintainType: '日常保养',
        hours: null,
        sparePartIds: [],
        spare: '',
        standardText: '',
      })
    }
  },
)

watch(
  () => [isActive.value, props.editRecord?.id, route.query.id, route.query.scene],
  ([active]) => {
    if (!active) return
    ensureEquipmentMetricDemoSeed()
    const record = resolveActiveRecord()
    if (record) loadRecord(record)
    else {
      hydrating.value = true
      Object.assign(form, emptyForm())
      nextTick(() => {
        hydrating.value = false
      })
    }
  },
  { immediate: true },
)

function validateInspStandard() {
  if (form.judgeRule === QC_FIELD_JUDGE_RULE.RANGE) {
    const hasMin = form.standardMin !== '' && form.standardMin != null
    const hasMax = form.standardMax !== '' && form.standardMax != null
    if (!hasMin && !hasMax) {
      message.warning('请至少填写合格区间的下限或上限')
      return false
    }
    if (hasMin && hasMax && Number(form.standardMin) > Number(form.standardMax)) {
      message.warning('合格下限不能大于上限')
      return false
    }
  }
  if (form.judgeRule === QC_FIELD_JUDGE_RULE.OPTION_PASS && !(form.passOptions || []).length) {
    message.warning('请选择至少一个合格选项')
    return false
  }
  if (form.judgeRule === QC_FIELD_JUDGE_RULE.EQUALS && !String(form.standardValue || '').trim()) {
    message.warning('请填写标准值')
    return false
  }
  if (form.judgeRule === QC_FIELD_JUDGE_RULE.MANUAL) {
    const check = validateManualOptionItems(form.manualOptionItems)
    if (!check.ok) {
      message.warning(check.message)
      return false
    }
  }
  return true
}

function saveInspection() {
  if (!form.type) {
    message.warning(form.indicatorKind === 'composite' ? '请选择复合类型' : '请选择字段类型')
    return null
  }
  if (form.type === 'matrix') {
    message.warning('多点项暂未开放')
    return null
  }
  if (!String(form.name || '').trim()) {
    message.warning('请输入指标名称')
    return null
  }
  if (form.withUnit && !String(form.unit || '').trim()) {
    message.warning('请输入单位')
    return null
  }
  const complexCheck = validateComplexFieldConfig(form)
  if (!complexCheck.ok) {
    message.warning(complexCheck.message)
    return null
  }
  const isChoice = form.type === 'radio' || form.type === 'checkbox'
  const optionRows = isChoice
    ? (form.optionRows || [])
        .map((o) => ({
          value: String(o.value || '').trim(),
          isDefault: Boolean(o.isDefault),
          allowFill: Boolean(o.allowFill),
          fillPlaceholder: String(o.fillPlaceholder || '').trim(),
        }))
        .filter((o) => o.value)
    : []
  const options = optionRows.map((o) => o.value)
  if (isChoice && !options.length) {
    message.warning('请至少添加一个选项')
    return null
  }
  if (!validateInspStandard()) return null

  const defaultValue = isChoice
    ? String(optionRows.find((o) => o.isDefault)?.value || form.defaultValue || '').trim()
    : form.defaultValue || ''

  const children =
    form.type === 'composite' ? complexCheck.children || ensureChildFieldCodes(form.children) : []

  const standard = pickFieldStandardProps({
    ...form,
    options,
    passOptions: form.passOptions || [],
    countByQty: false,
  })
  const complex = pickComplexFieldProps({ ...form, children })
  return {
    code: String(form.code || '').trim(),
    name: String(form.name).trim(),
    type: form.type,
    category: form.category || '其他',
    scenes: [EQUIPMENT_METRIC_SCENE.INSP],
    part: String(form.part || '').trim(),
    method: String(form.method || '').trim(),
    inputMode: inferEquipmentInputMode({ type: form.type, options, inputMode: form.inputMode }),
    required: Boolean(form.required),
    allowDecimal: form.type === 'number' ? Boolean(form.allowDecimal) : false,
    placeholder: form.placeholder || '',
    description: form.description || '',
    options,
    optionRows,
    defaultValue,
    format: form.format || '',
    charLimit: form.charLimit,
    ...standard,
    ...complex,
    children,
    standardText:
      String(form.standardText || '').trim() ||
      (form.type === 'composite'
        ? buildStandardText({ ...form, ...standard }) || '含子项分别判定'
        : buildStandardText({ ...form, ...standard, options })),
  }
}

function saveMaintain() {
  if (!String(form.name || '').trim()) {
    message.warning('请输入保养项目')
    return null
  }
  if (!String(form.maintainType || '').trim()) {
    message.warning('请选择保养类型')
    return null
  }
  const modePayload = buildPayloadByInputMode(EQUIPMENT_INPUT_MODE.DONE, {})
  // 备件多选落 id；spare 写名称快照供旧列表/导入兼容
  const sparePartIds = Array.isArray(form.sparePartIds) ? form.sparePartIds.filter(Boolean) : []
  const spareSnap = resolveSpareDisplayText(sparePartIds, '')
  return {
    name: String(form.name).trim(),
    scenes: [EQUIPMENT_METRIC_SCENE.MAINTAIN],
    part: '',
    method: '',
    maintainType: String(form.maintainType || '').trim(),
    hours: form.hours != null && form.hours !== '' ? Number(form.hours) : null,
    sparePartIds,
    spare: spareSnap,
    required: true,
    description: '',
    standardText: String(form.standardText || '').trim(),
    category: '清洁',
    ...modePayload,
  }
}

function handleSave() {
  const payload =
    form.itemKind === EQUIPMENT_METRIC_SCENE.MAINTAIN ? saveMaintain() : saveInspection()
  if (!payload) return

  saving.value = true
  try {
    const res = isEdit.value
      ? updateEquipmentMetricField(editingId.value, payload)
      : addEquipmentMetricField(payload)
    if (!res.ok) {
      message.warning(res.message || '保存失败')
      return
    }
    message.success(isEdit.value ? '已更新' : `已创建 ${res.field.code}`)
    finishAfterSave(res.field)
  } finally {
    saving.value = false
  }
}
</script>

<style lang="less" scoped>
.equipment-metric-library-form {
  width: 100%;
}

/* 与下方基本信息白盒同底色/描边，避免灰底割裂 */
.kind-row {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 12px;
  padding: 12px 16px;
  background: #fff;
  border: 1px solid #e5e7eb;
  border-radius: 6px;
}

.kind-label {
  flex-shrink: 0;
  width: 88px;
  text-align: right;
  color: #4e5969;
  font-size: 13px;
}

/* 行距与 QcFieldEditorForm 一致：清掉 form-item 默认 margin，只靠 gutter 12 */
.eq-basic-form {
  .form-section-box {
    margin-bottom: 12px;
    padding: 16px; /* 四边留白一致，避免底边贴控件 */
    background: #fff;
    border: 1px solid #e5e7eb;
    border-radius: 6px;
  }

  .section-label {
    margin: 0 0 12px;
    font-size: 14px;
    font-weight: 600;
    color: rgba(0, 0, 0, 0.88);
  }

  :deep(.ant-form-item) {
    margin-bottom: 0;
    width: 100%;
  }

  :deep(.ant-form-item-row) {
    flex-wrap: nowrap;
    align-items: center;
  }

  :deep(.ant-form-item-label) {
    padding: 0;
    white-space: nowrap;

    > label {
      height: 24px;
      min-height: 24px;
      line-height: 24px;
      font-size: 13px;
    }
  }

  :deep(.ant-form-item-control) {
    min-width: 0;
  }

  :deep(.ant-form-item-control-input) {
    min-height: 24px;
  }

  :deep(.ant-radio-wrapper) {
    font-size: 13px;
    line-height: 24px;
  }

  /* 多行控件：标签顶对齐，控件拉满剩余宽度 */
  .remark-like-item {
    :deep(.ant-form-item-row) {
      align-items: flex-start;
      flex-wrap: nowrap;
    }
    :deep(.ant-form-item-label) {
      padding-top: 5px;
    }
    :deep(.ant-form-item-control-input-content) {
      width: 100%;
    }
  }

  .maintain-content-textarea {
    width: 100%;
    min-height: 120px;
  }
}
</style>
