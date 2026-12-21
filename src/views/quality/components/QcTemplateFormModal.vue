<template>
  <FormCreateShell
    :page-mode="pageMode"
    :open="open"
    :title="shellTitle"
    width="880px"
    class="qc-template-form-modal"
    @cancel="handleCancel"
    @update:open="(val) => emit('update:open', val)"
  >
    <div class="modal-form-body">
      <div class="basic-info-box">
        <div class="section-title">基本信息</div>
        <div class="form-row-pair">
          <div class="form-row">
            <label class="form-label required">模板名称</label>
            <a-input v-model:value="form.name" allow-clear placeholder="请输入模板名称" />
          </div>
          <div class="form-row">
            <label class="form-label required">业务类型</label>
            <a-select
              v-model:value="form.bizScope"
              allow-clear
              placeholder="请选择业务类型"
              style="flex: 1; min-width: 0"
              :options="bizScopeOpts"
            />
          </div>
        </div>

        <div v-if="isProcessInspectScope" class="form-row form-row-last">
          <label class="form-label required">化验类型</label>
          <a-select
            v-model:value="form.assayType"
            allow-clear
            placeholder="请选择化验类型"
            style="flex: 1; min-width: 0"
            :options="assayTypeOpts"
          />
        </div>
        <div v-if="isProcessInspectScope" class="field-hint process-link-hint">
          与工序方案上的化验类型一致（投料前核对 / 中控取样 / 转序放行），发起化验时按业务类型 +
          化验类型 + 物料 + 工序匹配。
        </div>

        <div class="form-row form-row-last">
          <label class="form-label required">适用范围</label>
          <a-radio-group v-model:value="form.scopeType" class="scope-radio">
            <a-radio v-for="opt in scopeTypeOpts" :key="opt.value" :value="opt.value">
              {{ opt.label }}
            </a-radio>
          </a-radio-group>
        </div>

        <div v-if="isProcessInspectScope" class="form-row form-row-last objects-item-row">
          <label class="form-label">关联工序</label>
          <div class="item-objects-wrap">
            <a-select
              v-model:value="processLinkCodes"
              mode="multiple"
              allow-clear
              show-search
              :filter-option="false"
              placeholder="输入编码/名称搜索"
              style="flex: 1; min-width: 0"
              :options="processSearchOptions"
              :max-tag-count="4"
              @search="onProcessSearch"
            />
            <a-button type="link" @click="processPickerOpen = true">选择更多</a-button>
          </div>
        </div>
        <div v-if="isProcessInspectScope" class="field-hint process-link-hint">
          关联后：仅这些工序在命中单产品/类别/全局时使用本模板。不关联：所有开了过程检的工序按
          单产品 &gt; 类别 &gt; 全局 &gt; 系统通用 匹配。
        </div>

        <div
          v-if="form.scopeType === QC_TEMPLATE_SCOPE_TYPE.CATEGORY"
          class="form-row form-row-last"
        >
          <label class="form-label required">适用对象</label>
          <a-tree-select
            v-model:value="categoryObjectKeys"
            tree-checkable
            allow-clear
            show-search
            tree-node-filter-prop="title"
            placeholder="请选择产品类别 / 物料类别"
            style="flex: 1; min-width: 0"
            :tree-data="categoryTreeData"
            :show-checked-strategy="SHOW_CHILD"
            :max-tag-count="4"
          />
        </div>

        <div
          v-else-if="form.scopeType === QC_TEMPLATE_SCOPE_TYPE.SINGLE"
          class="form-row form-row-last objects-item-row"
        >
          <label class="form-label required">适用对象</label>
          <div class="item-objects-wrap">
            <a-select
              v-model:value="itemObjectCodes"
              mode="multiple"
              show-search
              allow-clear
              placeholder="输入编码/名称搜索"
              style="flex: 1; min-width: 0"
              :filter-option="false"
              :options="itemSearchOptions"
              @search="onItemSearch"
            />
            <a-button type="link" @click="itemPickerOpen = true">查看更多</a-button>
          </div>
        </div>
      </div>

      <SelectBomMaterialModal
        v-model:open="itemPickerOpen"
        title="选择产品"
        :multiple="true"
        hide-add-material
        :include-spu-templates="true"
        :spu-can-sell-only="false"
        :initial-selected-ids="itemPickerInitialIds"
        @selected="onItemsPicked"
      />

      <ProcessSelectModal
        v-model:open="processPickerOpen"
        :multiple="true"
        allow-empty
        :initial-selected-codes="processLinkCodes"
        @confirm="onProcessesPicked"
      />

      <QcTemplateConflictModal
        v-model:open="conflictOpen"
        :kind="conflictKind"
        :conflicts="conflictRows"
        :current-template-name="form.name"
        :current-template-code="editingTemplateCode"
        @confirm="onConflictConfirm"
        @cancel="pendingSavePayload = null"
      />

      <QcFieldLibraryPickModal
        v-model:open="pickLibraryOpen"
        :existing-fields="form.fields"
        @confirm="onPickLibraryFields"
      />

      <div class="fields-section">
        <div class="fields-header">
          <div>
            <h4>模板指标</h4>
            <div class="fields-hint">
              模板指标由用户自行配置：可从「检验项库」选用系统项。来料/外协用「质检方式」「质检数量」；过程/产出用「化验方式」「取样量」（加入后按业务类型规范为同一系统槽位）。另可选检验备注及其他检验项，或点「新增检验项」创建。「人工判定」时在下方配置结论选项；「全部达标
              / 关键项达标」由系统自动给出放行/不放行。字段均可拖拽排序、删除。
            </div>
          </div>
          <a-space size="small">
            <a-button size="small" @click="pickLibraryOpen = true">从检验项库添加</a-button>
            <a-button type="primary" size="small" @click="openCreateField">
              <PlusOutlined />
              新增检验项
            </a-button>
          </a-space>
        </div>

        <a-table
          v-if="displayFields.length"
          :columns="fieldColumns"
          :data-source="displayFields"
          :row-key="fieldRowKey"
          size="small"
          bordered
          :pagination="false"
          :custom-row="customFieldRow"
        >
          <template #bodyCell="{ column, record, index }">
            <template v-if="column.key === 'drag'">
              <span class="drag-handle" title="拖拽排序" @mousedown.stop>
                <HolderOutlined />
              </span>
            </template>
            <template v-else-if="column.key === 'index'">{{ index + 1 }}</template>
            <template v-else-if="column.key === 'type'">
              <a-tag :color="fieldTypeTagColor(record.type)">
                {{ fieldTypeMap[record.type] || record.type || '—' }}
              </a-tag>
            </template>
            <template v-else-if="column.key === 'required'">
              <a-tag :color="record.required ? 'blue' : 'default'">
                {{ record.required ? '必填' : '非必填' }}
              </a-tag>
            </template>
            <template v-else-if="column.key === 'unit'">
              {{ displayFieldUnit(record) }}
            </template>
            <template v-else-if="column.key === 'standard'">
              {{ buildStandardText(record) || '—' }}
            </template>
            <template v-else-if="column.key === 'keyForSheetPass'">
              <a-checkbox
                v-if="canMarkKeyForSheetPass(record)"
                :checked="Boolean(record.keyForSheetPass)"
                :disabled="form.sheetPassRule !== 'keyFields'"
                @change="(e) => (record.keyForSheetPass = e.target.checked)"
              />
              <span v-else class="muted">—</span>
            </template>
            <template v-else-if="column.key === 'fieldKind'">
              <a-tag
                v-if="isQcSystemLibraryField(record) || isQcConclusionField(record)"
                color="blue"
              >
                系统
              </a-tag>
              <a-tag v-else color="default">自定义</a-tag>
            </template>
            <template v-else-if="column.key === 'writeBack'">
              {{ fieldWriteBackText(record) }}
            </template>
            <template v-else-if="column.key === 'action'">
              <a-space :size="0">
                <a-button type="link" size="small" @click="openFieldModal(record)">编辑</a-button>
                <a-button type="link" size="small" danger @click="removeField(record)">
                  删除
                </a-button>
              </a-space>
            </template>
            <template v-else>
              {{ record[column.dataIndex] || '—' }}
            </template>
          </template>
        </a-table>
        <p v-else class="empty-hint">暂无字段</p>
      </div>

      <div class="sheet-pass-section">
        <div class="fields-header">
          <div>
            <h4>整单合格规则</h4>
            <div class="fields-hint">
              配置本模板判定「质检通过」时，对检验项合格标准的约束（与下方各字段合格标准配合使用）。
            </div>
          </div>
        </div>
        <a-radio-group v-model:value="form.sheetPassRule" class="sheet-pass-radios">
          <div
            v-for="opt in sheetPassRuleOpts"
            :key="opt.value"
            class="sheet-pass-option"
            :class="{ active: form.sheetPassRule === opt.value }"
          >
            <a-radio :value="opt.value">
              <span class="sheet-pass-label">{{ opt.label }}</span>
            </a-radio>
            <div class="sheet-pass-desc">{{ opt.desc }}</div>
          </div>
        </a-radio-group>
        <div v-if="form.sheetPassRule === 'keyFields'" class="sheet-pass-key-tip">
          请在上方字段表「关键项」列勾选需强制达标的检验项（方式/数量/备注不可勾选）。录入时系统按关键项自动给出放行/不放行，无需手选。
        </div>
        <div v-if="form.sheetPassRule === 'allPass'" class="sheet-pass-key-tip">
          录入时系统按检验项达标情况自动给出放行/不放行，无需质检员手选结论。
        </div>
        <div v-if="form.sheetPassRule === 'manual'" class="sheet-conclusion-options">
          <div class="sheet-conclusion-label">结论选项</div>
          <div class="manual-options-panel">
            <div
              v-for="(item, i) in form.sheetConclusionOptionItems"
              :key="i"
              class="option-row manual-opt"
            >
              <a-input v-model:value="item.value" placeholder="选项文案" class="manual-opt-label" />
              <a-select
                v-model:value="item.result"
                placeholder="对应质检结果"
                class="manual-opt-result"
                :options="conclusionResultOpts"
              />
              <a-checkbox
                :checked="Boolean(item.isDefault)"
                @change="(e) => setSheetConclusionDefault(i, e.target.checked)"
              >
                默认
              </a-checkbox>
              <a-button
                type="text"
                danger
                size="small"
                :disabled="isLockedConclusionOption(item)"
                @click="removeSheetConclusionOption(i)"
              >
                删除
              </a-button>
            </div>
            <a-button type="link" size="small" @click="addSheetConclusionOption"
              >+ 添加选项</a-button
            >
            <div class="option-map-hint">
              「放行 / 不放行」文案可改、不可删除；「偏差放行 /
              待复检」可删。可追加选项。映射支持质检通过 / 质检不通过 / 部分通过。可勾选默认。
            </div>
          </div>
        </div>
      </div>
    </div>

    <template #footer>
      <a-button @click="handleCancel">取消</a-button>
      <a-button type="primary" :loading="saving" @click="handleSave">保存</a-button>
    </template>

    <a-modal
      v-model:open="fieldModalOpen"
      :title="fieldModalTitle"
      :width="editingConclusion ? 780 : fieldForm.type === 'composite' ? 920 : 780"
      :mask-closable="false"
      destroy-on-close
      @ok="saveField"
      @cancel="closeFieldModal"
    >
      <a-form v-if="editingConclusion" layout="vertical" class="field-form-grid">
        <a-row :gutter="16">
          <a-col :span="12">
            <a-form-item label="字段名称" required>
              <a-input v-model:value="fieldForm.name" placeholder="请输入字段名称" />
            </a-form-item>
          </a-col>
          <a-col :span="12">
            <a-form-item label="启用结论字段">
              <a-switch
                v-model:checked="fieldForm.enabled"
                checked-children="启用"
                un-checked-children="关闭"
              />
              <div class="option-map-hint">
                关闭后检验录入不展示结论，也不据此回写任务质检结果。若模板配置了「全部达标 /
                关键项达标」规则，判定通过时仍会校验检验项标准。
              </div>
            </a-form-item>
          </a-col>
        </a-row>
        <a-form-item label="输入提示">
          <a-input v-model:value="fieldForm.placeholder" placeholder="请输入提示文案" />
        </a-form-item>
        <a-form-item label="结论选项" class="manual-options-item" required>
          <div class="manual-options-panel">
            <div v-for="(item, i) in fieldForm.optionItems" :key="i" class="option-row manual-opt">
              <a-input v-model:value="item.value" placeholder="选项文案" class="manual-opt-label" />
              <a-select
                v-model:value="item.result"
                placeholder="对应质检结果"
                class="manual-opt-result"
                :options="conclusionResultOpts"
              />
              <a-checkbox
                :checked="Boolean(item.isDefault)"
                @change="(e) => setConclusionDefault(i, e.target.checked)"
              >
                默认
              </a-checkbox>
              <a-button
                type="text"
                danger
                size="small"
                :disabled="isLockedConclusionOption(item)"
                @click="removeConclusionOption(i)"
              >
                删除
              </a-button>
            </div>
            <a-button type="link" size="small" @click="addConclusionOption">+ 添加选项</a-button>
            <div class="option-map-hint">
              与检验项「人工判定」一致：文案可改；「放行 / 不放行」不可删除，「偏差放行 /
              待复检」可删；可追加选项。映射质检通过 / 质检不通过 / 部分通过。
            </div>
          </div>
        </a-form-item>
      </a-form>

      <QcFieldEditorForm
        v-else
        :model="fieldForm"
        :show-sync-to-library="editingFieldIndex == null"
        @update:model="onFieldFormUpdate"
      />
    </a-modal>
  </FormCreateShell>
</template>

<script>
export default { name: 'QcTemplateFormModal' }
</script>

<script setup>
import { computed, onActivated, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { message, TreeSelect } from 'ant-design-vue'
import { PlusOutlined, HolderOutlined } from '@ant-design/icons-vue'
import FormCreateShell from '@/components/FormCreateShell.vue'
import { useFormCreateModal } from '@/composables/useFormCreateModal'
import { useTabs } from '@/composables/useTabs'
import { findCreatePageByListPath } from '@/config/createPages'
import { openCreateTab } from '@/utils/openCreateTab'
import {
  saveCreatePageDraft,
  loadCreatePageDraft,
  isCreatePageBootstrapped,
} from '@/utils/createPageDraft'
import {
  QC_TEMPLATE_SCOPE_TYPE,
  qcTemplateBizScopeOptions,
  qcTemplateScopeTypeOptions,
} from '@/mock/qcTemplates'
import { PROCESS_ASSAY_TYPE_OPTIONS } from '@/utils/qcProcessConfig'
import { productCategoryState } from '@/store/productCategoryStore' // 类别树取自 store
import { materialCategoryState } from '@/store/materialCategoryStore'
import { addQcTemplate, getQcTemplateById, updateQcTemplate } from '@/store/qcTemplateStore'
import { processConfigState, getProcessByCode, getProcessByName } from '@/store/processConfigStore'
import {
  isProcessInspectBizScope,
  normalizeTemplateProcessLinks,
} from '@/utils/qcTemplateProcessLink'
import { QC_TASK_RESULT } from '@/constants/qcTaskResult'
import { qcBizScopeLabel } from '@/constants/qcBizScopeLabel'
import {
  DEFAULT_CONCLUSION_OPTION_ITEMS,
  QC_CONCLUSION_RESULT_OPTIONS,
  createPresetConclusionField,
  ensureFieldsWithSystemFixedItems,
  extractSheetConclusionOptionItems,
  insertFieldBeforeConclusion,
  isLockedConclusionOption,
  isQcConclusionField,
  isQcInspectMethodField,
  isQcInspectQtyField,
  isQcInspectRemarkField,
  isQcSystemLibraryField,
  normalizeConclusionOptionItems,
  normalizeSheetConclusionOptionItems,
  upsertSheetConclusionField,
  validateConclusionOptionItems,
} from '@/utils/qcConclusionField'
import { buildBomSubItemPickerRows, filterBomSubItemPickerRows } from '@/utils/bomSubItemPicker'
import SelectBomMaterialModal from '@/views/product-process/components/SelectBomMaterialModal.vue'
import ProcessSelectModal from '@/views/production/components/ProcessSelectModal.vue'
import {
  PROCESS_CONFIG_DROPDOWN_QUICK_LIMIT,
  buildProcessConfigDisplayOptions,
  getProcessConfigOptionsByCode,
} from '@/utils/processConfigPicker'
import QcTemplateConflictModal from './QcTemplateConflictModal.vue'
import QcFieldLibraryPickModal from './QcFieldLibraryPickModal.vue'
import QcFieldEditorForm from './QcFieldEditorForm.vue'
import {
  getQcLibraryFieldByCode,
  pickLibraryFieldsForTemplate,
  syncTemplateFieldToLibrary,
} from '@/store/qcFieldLibraryStore'
import { fieldTypeTagColor } from '@/mock/qcFieldLibrary'
import {
  QC_FIELD_JUDGE_RULE,
  QC_UNIT_POSITION,
  buildStandardText,
  pickFieldStandardProps,
  validateManualOptionItems,
} from '@/utils/qcFieldStandard'
import {
  pickComplexFieldProps,
  validateComplexFieldConfig,
  ensureChildFieldCodes,
} from '@/utils/qcComplexField'
import {
  QC_TEMPLATE_SHEET_PASS_RULE,
  QC_TEMPLATE_SHEET_PASS_RULE_OPTIONS,
  normalizeSheetPassRule,
} from '@/utils/qcTemplateSheetPass'

const SHOW_CHILD = TreeSelect.SHOW_CHILD
const props = defineProps({
  open: { type: Boolean, default: false },
  pageMode: { type: Boolean, default: false },
  listPath: { type: String, default: '' },
  editRecord: { type: Object, default: null },
})

const emit = defineEmits(['update:open', 'saved'])
const route = useRoute()
const router = useRouter()
const { openTab } = useTabs()
const fieldLibraryCreatePage = findCreatePageByListPath('/quality/qc-field-library')

const { isActive, shellTitle, handleCancel, closeAfterSave } = useFormCreateModal(props, emit, {
  listPath: '/quality/qc-template',
  getTitle: () => (isEdit.value ? '编辑质检模板' : '新增质检模板'),
})

const saving = ref(false)
const fieldModalOpen = ref(false)
const pickLibraryOpen = ref(false)
const editingFieldIndex = ref(null)
const editingId = ref('')
const templateStatus = ref('停用')
const itemPickerOpen = ref(false)
const itemSearchKeyword = ref('')
const processPickerOpen = ref(false)
const processSearchKeyword = ref('')
/** 页面模式：跨「新增检验项」往返时用草稿恢复表单 */
const TEMPLATE_DRAFT_PATH = '/quality/qc-template/new'
const formBootstrapped = ref(false)
const conflictOpen = ref(false)
const conflictKind = ref('single')
const conflictRows = ref([])
const pendingSavePayload = ref(null)
const pendingConflictResolution = ref(null)

const fieldTypeMap = {
  text: '文本框',
  textarea: '文本域',
  number: '数字',
  date: '日期',
  datetime: '日期时间',
  radio: '单选',
  checkbox: '多选',
  composite: '复合项',
  matrix: '多点网格',
}

const scopeTypeOpts = qcTemplateScopeTypeOptions
const bizScopeOpts = qcTemplateBizScopeOptions.map((v) => ({
  label: qcBizScopeLabel(v),
  value: v,
}))
const conclusionResultOpts = QC_CONCLUSION_RESULT_OPTIONS

const isEdit = computed(() => Boolean(editingId.value))
const editingTemplateCode = computed(() => {
  if (!editingId.value) return ''
  return getQcTemplateById(editingId.value)?.code || ''
})
const editingConclusion = computed(() => {
  if (editingFieldIndex.value == null) return false
  return isQcConclusionField(form.fields[editingFieldIndex.value])
})
const fieldModalTitle = computed(() => {
  if (editingFieldIndex.value == null) return '新增模板字段'
  return editingConclusion.value ? '编辑质检结果' : '编辑模板字段'
})

const form = reactive({
  name: '',
  bizScope: '成品检',
  assayType: undefined,
  scopeType: QC_TEMPLATE_SCOPE_TYPE.GLOBAL,
  objects: [],
  processLinks: [],
  fields: [],
  sheetPassRule: QC_TEMPLATE_SHEET_PASS_RULE.MANUAL,
  sheetConclusionOptionItems: DEFAULT_CONCLUSION_OPTION_ITEMS.map((o) => ({ ...o })),
})

const isProcessInspectScope = computed(() => isProcessInspectBizScope(form.bizScope))
const assayTypeOpts = PROCESS_ASSAY_TYPE_OPTIONS.map((item) => ({
  label: item.label,
  value: item.value,
}))

const processLinkCodes = computed({
  get() {
    return (form.processLinks || []).map((row) => row.code).filter(Boolean)
  },
  set(codes) {
    const selected = Array.isArray(codes) ? codes : []
    form.processLinks = selected.map((code) => {
      const proc = getProcessByCode(code)
      return { code, name: proc?.name || code }
    })
  },
})

const processSearchOptions = computed(() =>
  buildProcessConfigDisplayOptions({
    options: getProcessConfigOptionsByCode(processConfigState.processes),
    keyword: processSearchKeyword.value,
    selectedValues: processLinkCodes.value,
    quickLimit: PROCESS_CONFIG_DROPDOWN_QUICK_LIMIT,
  }),
)

function onProcessSearch(kw) {
  processSearchKeyword.value = kw || ''
}

function onProcessesPicked(rows) {
  const list = Array.isArray(rows) ? rows : rows ? [rows] : []
  form.processLinks = list
    .map((p) => ({
      code: String(p?.code || '').trim(),
      name: String(p?.name || '').trim(),
    }))
    .filter((row) => row.code || row.name)
}

function resolveProcessLinks(record) {
  const links = normalizeTemplateProcessLinks(record || {})
  return links.map((row) => {
    const byCode = row.code ? getProcessByCode(row.code) : null
    const byName = row.name ? getProcessByName(row.name) : null
    const proc = byCode || byName
    return {
      code: proc?.code || row.code || '',
      name: proc?.name || row.name || '',
    }
  })
}

watch(
  () => form.bizScope,
  (val) => {
    if (Array.isArray(form.fields) && form.fields.length) {
      form.fields = ensureFieldsWithSystemFixedItems(form.fields, {
        layout: 'preserve',
        bizScope: val,
      })
    }
    if (!isProcessInspectBizScope(val)) {
      form.processLinks = []
      form.assayType = undefined
      return
    }
    if (!form.assayType) form.assayType = 'in_process'
  },
)

const sheetPassRuleOpts = QC_TEMPLATE_SHEET_PASS_RULE_OPTIONS

/** 表格不展示整单结论字段（由下方「人工判定」结论选项配置，保存时自动同步） */
const displayFields = computed(() => (form.fields || []).filter((f) => !isQcConclusionField(f)))

const fieldForm = reactive(emptyFieldForm())

function mapCategoryTree(nodes, type) {
  return (nodes || []).map((n) => ({
    title: n.title,
    value: `${type}:${n.key}`,
    key: `${type}:${n.key}`,
    code: n.code,
    rawKey: n.key,
    objectType: type,
    children: n.children?.length ? mapCategoryTree(n.children, type) : undefined,
  }))
}

const categoryTreeData = computed(() => [
  {
    title: '产品类别',
    value: '__group_product__',
    key: '__group_product__',
    selectable: false,
    disableCheckbox: true,
    children: mapCategoryTree(productCategoryState.tree, 'productCategory'),
  },
  {
    title: '物料类别',
    value: '__group_material__',
    key: '__group_material__',
    selectable: false,
    disableCheckbox: true,
    children: mapCategoryTree(materialCategoryState.tree, 'materialCategory'),
  },
])

const categoryObjectKeys = computed({
  get() {
    return (form.objects || [])
      .filter((o) => o.type === 'productCategory' || o.type === 'materialCategory')
      .map((o) => `${o.type}:${o.value}`)
  },
  set(keys) {
    const list = Array.isArray(keys) ? keys : []
    const flat = []
    const walk = (nodes) => {
      nodes.forEach((n) => {
        if (n.objectType && n.rawKey) flat.push(n)
        if (n.children) walk(n.children)
      })
    }
    walk(categoryTreeData.value)
    form.objects = list
      .map((k) => flat.find((n) => n.value === k))
      .filter(Boolean)
      .map((n) => ({
        type: n.objectType,
        value: n.rawKey,
        code: n.code || '',
        label: n.title,
      }))
  },
})

const allItemRows = computed(() =>
  buildBomSubItemPickerRows({
    skipSubItemCount: true,
    includeSpuTemplates: true,
    spuCanSellOnly: false,
  }),
)

const itemObjectCodes = computed({
  get() {
    return (form.objects || []).filter((o) => o.type === 'item').map((o) => o.value)
  },
  set(codes) {
    const selected = Array.isArray(codes) ? codes : []
    const prevMap = new Map(
      (form.objects || []).filter((o) => o.type === 'item').map((o) => [o.value, o]),
    )
    form.objects = selected.map((code) => {
      if (prevMap.has(code)) return prevMap.get(code)
      const row = allItemRows.value.find((r) => r.code === code)
      return {
        type: 'item',
        value: code,
        label: row?.name || code,
        specModel: row?.specModel || '',
        itemId: row?.id || '',
        categoryKey: row?.categoryKey || '',
        categoryName: row?.categoryName || '',
      }
    })
  },
})

const itemSearchOptions = computed(() => {
  const kw = itemSearchKeyword.value.trim()
  const filtered = filterBomSubItemPickerRows(allItemRows.value, kw)
  const sliced = kw ? filtered.slice(0, 50) : filtered.slice(0, 8)
  const options = sliced.map((row) => ({
    label: `[${row.code}] ${row.name}`,
    value: row.code,
  }))
  ;(form.objects || [])
    .filter((o) => o.type === 'item')
    .forEach((o) => {
      if (!options.some((opt) => opt.value === o.value)) {
        options.unshift({
          label: o.specModel ? `[${o.value}] ${o.label} ${o.specModel}` : `[${o.value}] ${o.label}`,
          value: o.value,
        })
      }
    })
  return options
})

const itemPickerInitialIds = computed(() =>
  (form.objects || []).filter((o) => o.type === 'item' && o.itemId).map((o) => String(o.itemId)),
)

function onItemSearch(kw) {
  itemSearchKeyword.value = kw || ''
}

function onItemsPicked(payload) {
  const rows = Array.isArray(payload) ? payload : []
  const map = new Map(
    (form.objects || []).filter((o) => o.type === 'item').map((o) => [o.value, o]),
  )
  rows.forEach((row) => {
    const code = row.code || row.materialCode || ''
    if (!code) return
    map.set(code, {
      type: 'item',
      value: code,
      label: row.name || row.itemName || code,
      specModel: row.specModel || '',
      itemId: row.id || '',
      categoryKey: row.categoryKey || '',
      categoryName: row.categoryName || '',
    })
  })
  form.objects = [...map.values()]
}

watch(
  () => form.scopeType,
  (val, prev) => {
    if (val === prev) return
    if (val === QC_TEMPLATE_SCOPE_TYPE.GLOBAL) form.objects = []
  },
)

const fieldColumns = computed(() => {
  const cols = [
    { title: '', key: 'drag', width: 36, align: 'center' },
    { title: '序号', key: 'index', width: 56, align: 'center' },
    { title: '字段名称', dataIndex: 'name', width: 120 },
    { title: '字段类型', key: 'type', width: 110 },
    { title: '类型', key: 'fieldKind', width: 80, align: 'center' },
    { title: '必填', key: 'required', width: 80, align: 'center' },
    { title: '单位', key: 'unit', width: 88 },
    { title: '合格标准', key: 'standard', width: 140, ellipsis: true },
  ]
  if (form.sheetPassRule === QC_TEMPLATE_SHEET_PASS_RULE.KEY_FIELDS) {
    cols.push({ title: '关键项', key: 'keyForSheetPass', width: 72, align: 'center' })
  }
  cols.push(
    { title: '输入提示', dataIndex: 'placeholder', ellipsis: true },
    { title: '回写批次', key: 'writeBack', width: 88, align: 'center' },
    { title: '操作', key: 'action', width: 110 },
  )
  return cols
})

const dragFieldIndex = ref(null)
const dragOverFieldIndex = ref(null)

function fieldRowKey(record, index) {
  return String(record?.code || `field-${index}`)
}

function customFieldRow(record, index) {
  return {
    draggable: true,
    class: {
      'field-row-dragging': dragFieldIndex.value === index,
      'field-row-drag-over': dragOverFieldIndex.value === index && dragFieldIndex.value !== index,
    },
    onDragstart: (e) => onFieldDragStart(index, e),
    onDragover: (e) => onFieldDragOver(index, e),
    onDragleave: () => onFieldDragLeave(index),
    onDrop: (e) => onFieldDrop(index, e),
    onDragend: onFieldDragEnd,
  }
}

function onFieldDragStart(index, e) {
  dragFieldIndex.value = index
  e.dataTransfer.effectAllowed = 'move'
  e.dataTransfer.setData('text/plain', String(index))
}

function onFieldDragOver(index, e) {
  if (dragFieldIndex.value == null) return
  e.preventDefault()
  e.dataTransfer.dropEffect = 'move'
  dragOverFieldIndex.value = index
}

function onFieldDragLeave(index) {
  if (dragOverFieldIndex.value === index) dragOverFieldIndex.value = null
}

function onFieldDrop(index, e) {
  e.preventDefault()
  const from = dragFieldIndex.value
  dragOverFieldIndex.value = null
  dragFieldIndex.value = null
  if (from == null || from === index) return
  const visible = displayFields.value.map((f) => ({
    ...f,
    options: f.options ? [...f.options] : [],
    optionItems: f.optionItems ? f.optionItems.map((o) => ({ ...o })) : undefined,
    optionResults: f.optionResults ? { ...f.optionResults } : undefined,
  }))
  const conclusions = (form.fields || []).filter((f) => isQcConclusionField(f))
  const [item] = visible.splice(from, 1)
  visible.splice(index, 0, item)
  // 保留用户拖拽顺序，仅规范化系统项标记；结论字段仍挂在末尾由整单规则管理
  form.fields = ensureFieldsWithSystemFixedItems([...visible, ...conclusions], {
    layout: 'preserve',
  })
}

function onFieldDragEnd() {
  dragFieldIndex.value = null
  dragOverFieldIndex.value = null
}

function emptyFieldForm() {
  return {
    code: '',
    name: '',
    indicatorKind: 'basic',
    type: undefined,
    format: '',
    required: false,
    withUnit: false,
    unit: '',
    unitPosition: QC_UNIT_POSITION.SUFFIX,
    allowDecimal: false,
    description: '',
    enabled: true,
    placeholder: '',
    optionRows: [],
    optionItems: [],
    defaultValue: '',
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
    syncToLibrary: true,
    manualOptionItems: [],
    countByQty: false,
  }
}

function onFieldFormUpdate(next) {
  Object.assign(fieldForm, next)
}

function displayFieldUnit(record) {
  if (!record?.withUnit && !record?.unit) return '—'
  const unit = String(record.unit || '').trim() || '—'
  if (!unit || unit === '—') return '—'
  return record.unitPosition === 'prefix' ? `${unit}（前）` : `${unit}（后）`
}

/** 模板字段上的回写标记；旧数据没有时回查检验项库。 */
function fieldWriteBackText(record) {
  if (record?.writeBackToBatch || record?.asContentBasis) return '是'
  const lib = getQcLibraryFieldByCode(record?.code)
  if (lib && (lib.writeBackToBatch || lib.asContentBasis)) return '是'
  return '否'
}

function generateFieldCode(existingFields = []) {
  const used = new Set(
    (existingFields || []).map((f) => String(f.code || '').trim()).filter(Boolean),
  )
  let seq = (existingFields || []).filter((f) => !isQcConclusionField(f)).length + 1
  let code = `FLD_${String(seq).padStart(3, '0')}`
  while (used.has(code)) {
    seq += 1
    code = `FLD_${String(seq).padStart(3, '0')}`
  }
  return code
}

function toOptionRows(options = [], defaultValue = '', optionRows = null) {
  if (Array.isArray(optionRows) && optionRows.length) {
    return optionRows.map((o) => ({
      value: String(o?.value ?? ''),
      isDefault: Boolean(o?.isDefault),
      allowFill: Boolean(o?.allowFill),
      fillPlaceholder: String(o?.fillPlaceholder ?? ''),
    }))
  }
  const list = Array.isArray(options) ? options : []
  const def = String(defaultValue || '').trim()
  return list.map((o) => {
    if (typeof o === 'string') {
      const value = String(o || '').trim()
      return {
        value,
        isDefault: Boolean(value && value === def),
        allowFill: false,
        fillPlaceholder: '',
      }
    }
    const value = String(o?.value ?? '').trim()
    return {
      value,
      isDefault: Boolean(o?.isDefault) || Boolean(value && value === def),
      allowFill: Boolean(o?.allowFill),
      fillPlaceholder: String(o?.fillPlaceholder ?? ''),
    }
  })
}

function resolveDefaultFromOptionRows(rows = []) {
  const hit = (rows || []).find((o) => o.isDefault && String(o.value || '').trim())
  return hit ? String(hit.value).trim() : ''
}

function addConclusionOption() {
  fieldForm.optionItems.push({
    value: '',
    result: QC_TASK_RESULT.PASS,
    locked: false,
    isDefault: false,
  })
}

function setConclusionDefault(index, checked) {
  fieldForm.optionItems.forEach((row, i) => {
    row.isDefault = checked && i === index
  })
}

function removeConclusionOption(index) {
  const item = fieldForm.optionItems[index]
  if (isLockedConclusionOption(item)) {
    message.warning('系统预设选项不可删除')
    return
  }
  fieldForm.optionItems.splice(index, 1)
}

function addSheetConclusionOption() {
  form.sheetConclusionOptionItems.push({
    value: '',
    result: QC_TASK_RESULT.PASS,
    locked: false,
    isDefault: false,
  })
}

function setSheetConclusionDefault(index, checked) {
  form.sheetConclusionOptionItems.forEach((row, i) => {
    row.isDefault = checked && i === index
  })
}

function removeSheetConclusionOption(index) {
  const item = form.sheetConclusionOptionItems[index]
  if (isLockedConclusionOption(item)) {
    message.warning('「放行 / 不放行」不可删除')
    return
  }
  form.sheetConclusionOptionItems.splice(index, 1)
}

function resetForm() {
  editingId.value = ''
  templateStatus.value = '停用'
  form.name = ''
  form.bizScope = '成品检'
  form.assayType = undefined
  form.scopeType = QC_TEMPLATE_SCOPE_TYPE.GLOBAL
  form.objects = []
  form.processLinks = []
  form.sheetPassRule = QC_TEMPLATE_SHEET_PASS_RULE.MANUAL
  form.sheetConclusionOptionItems = DEFAULT_CONCLUSION_OPTION_ITEMS.map((o) => ({ ...o }))
  form.fields = []
}

function resolveScopeType(record) {
  if (record?.scopeType) return record.scopeType
  if (Array.isArray(record?.objects) && record.objects.length) {
    return QC_TEMPLATE_SCOPE_TYPE.SINGLE
  }
  return QC_TEMPLATE_SCOPE_TYPE.GLOBAL
}

function resolveBizScope(record) {
  const val = String(record?.bizScope || '').trim()
  if (qcTemplateBizScopeOptions.includes(val)) return val
  return '成品检'
}

function loadEdit(record) {
  if (!record) {
    resetForm()
    return
  }
  editingId.value = record.id || ''
  templateStatus.value = record.status || '停用'
  form.name = record.name || ''
  form.bizScope = resolveBizScope(record)
  form.assayType = isProcessInspectBizScope(form.bizScope)
    ? String(record.assayType || '').trim() || 'in_process'
    : undefined
  form.scopeType = resolveScopeType(record)
  form.objects = Array.isArray(record.objects) ? record.objects.map((o) => ({ ...o })) : []
  form.processLinks = resolveProcessLinks(record)
  form.sheetPassRule = normalizeSheetPassRule(record.sheetPassRule)
  form.fields = ensureFieldsWithSystemFixedItems(record.fields || [], {
    layout: 'preserve',
    bizScope: form.bizScope,
  }).map((f) => ({
    ...f,
    keyForSheetPass: Boolean(f.keyForSheetPass),
  }))
  form.sheetConclusionOptionItems = extractSheetConclusionOptionItems(
    form.fields,
    record.sheetConclusionOptionItems,
  )
}

function resolveActiveRecord() {
  if (props.editRecord?.id) return props.editRecord
  const id = String(route.query.id || '').trim()
  if (id) return getQcTemplateById(id)
  return null
}

function cloneFieldsForDraft(fields = []) {
  return (fields || []).map((f) => ({
    ...f,
    options: f.options ? [...f.options] : [],
    optionItems: f.optionItems ? f.optionItems.map((o) => ({ ...o })) : undefined,
    optionResults: f.optionResults ? { ...f.optionResults } : undefined,
    children: Array.isArray(f.children) ? f.children.map((c) => ({ ...c })) : [],
    manualOptionItems: Array.isArray(f.manualOptionItems)
      ? f.manualOptionItems.map((o) => ({ ...o }))
      : undefined,
  }))
}

function captureDraft() {
  if (!props.pageMode) return
  if (!formBootstrapped.value && !isCreatePageBootstrapped(TEMPLATE_DRAFT_PATH)) return
  saveCreatePageDraft(TEMPLATE_DRAFT_PATH, {
    editingId: editingId.value,
    templateStatus: templateStatus.value,
    form: {
      name: form.name,
      bizScope: form.bizScope,
      assayType: form.assayType,
      scopeType: form.scopeType,
      objects: (form.objects || []).map((o) => ({ ...o })),
      processLinks: (form.processLinks || []).map((row) => ({ ...row })),
      fields: cloneFieldsForDraft(form.fields),
      sheetPassRule: form.sheetPassRule,
      sheetConclusionOptionItems: (form.sheetConclusionOptionItems || []).map((o) => ({ ...o })),
    },
  })
}

function restoreDraft() {
  const draft = loadCreatePageDraft(TEMPLATE_DRAFT_PATH)
  if (!draft?.form) return false
  editingId.value = draft.editingId || ''
  templateStatus.value = draft.templateStatus || '停用'
  form.name = draft.form.name || ''
  form.bizScope = draft.form.bizScope || '成品检'
  form.assayType = isProcessInspectBizScope(form.bizScope)
    ? String(draft.form.assayType || '').trim() || 'in_process'
    : undefined
  form.scopeType = draft.form.scopeType || QC_TEMPLATE_SCOPE_TYPE.GLOBAL
  form.objects = Array.isArray(draft.form.objects) ? draft.form.objects.map((o) => ({ ...o })) : []
  form.processLinks = resolveProcessLinks({ processLinks: draft.form.processLinks || [] })
  form.fields = cloneFieldsForDraft(draft.form.fields)
  form.sheetPassRule = normalizeSheetPassRule(draft.form.sheetPassRule)
  form.sheetConclusionOptionItems = normalizeSheetConclusionOptionItems(
    draft.form.sheetConclusionOptionItems,
  )
  formBootstrapped.value = true
  return true
}

function injectFieldById(fieldId) {
  const id = String(fieldId || '').trim()
  if (!id) return false
  const { added } = pickLibraryFieldsForTemplate([id], form.fields)
  if (!added.length) {
    message.warning('新建检验项未找到或已在模板中')
    return false
  }
  let list = ensureFieldsWithSystemFixedItems(form.fields, { layout: 'preserve' })
  added.forEach((field) => {
    list = insertFieldBeforeConclusion(list, field)
  })
  form.fields = list
  message.success(`已带入检验项「${added[0].name || added[0].code}」`)
  captureDraft()
  return true
}

function clearInjectQuery() {
  if (!route.query.injectFieldId) return
  const q = { ...route.query }
  delete q.injectFieldId
  router.replace({ path: route.path, query: q })
}

function initFromRoute() {
  if (!isActive.value) return

  if (props.pageMode) {
    const injectId = String(route.query.injectFieldId || '').trim()
    const already = formBootstrapped.value || isCreatePageBootstrapped(TEMPLATE_DRAFT_PATH)

    if (already || injectId) {
      if (!formBootstrapped.value) restoreDraft()
      if (injectId) {
        injectFieldById(injectId)
        clearInjectQuery()
      }
      return
    }

    if (restoreDraft()) return

    const record = resolveActiveRecord()
    if (record) loadEdit(record)
    else resetForm()
    formBootstrapped.value = true
    captureDraft()
    return
  }

  const record = resolveActiveRecord()
  if (record) loadEdit(record)
  else resetForm()
}

watch(
  () => [isActive.value, props.editRecord?.id, route.query.id, route.query.injectFieldId],
  () => initFromRoute(),
  { immediate: true },
)

onActivated(() => {
  if (props.pageMode && route.query.injectFieldId) initFromRoute()
})

function canMarkKeyForSheetPass(record) {
  return (
    record &&
    !isQcInspectMethodField(record) &&
    !isQcInspectQtyField(record) &&
    !isQcInspectRemarkField(record) &&
    !isQcConclusionField(record)
  )
}

function removeField(record) {
  const index = form.fields.indexOf(record)
  if (index < 0) return
  form.fields.splice(index, 1)
  form.fields = ensureFieldsWithSystemFixedItems(form.fields, { layout: 'preserve' })
  captureDraft()
}

function openCreateField() {
  if (!fieldLibraryCreatePage) {
    message.warning('未配置新增页')
    return
  }
  formBootstrapped.value = true
  captureDraft()
  openCreateTab(router, openTab, {
    path: fieldLibraryCreatePage.newPath,
    title: fieldLibraryCreatePage.title,
    query: {
      returnTo: route.fullPath,
      returnTitle: shellTitle.value,
    },
  })
}

function openFieldModal(recordOrIndex) {
  const index =
    typeof recordOrIndex === 'number'
      ? form.fields.indexOf(displayFields.value[recordOrIndex])
      : form.fields.indexOf(recordOrIndex)
  editingFieldIndex.value = index >= 0 ? index : null
  if (index != null && index >= 0 && form.fields[index]) {
    const f = form.fields[index]
    const isConclusion = isQcConclusionField(f)
    const unit = String(f.unit || '').trim()
    const optionItems = isConclusion
      ? normalizeConclusionOptionItems(f).map((o) => ({
          ...o,
          isDefault: Boolean(o.value && o.value === f.defaultValue),
        }))
      : []
    Object.assign(fieldForm, {
      ...emptyFieldForm(),
      code: f.code || '',
      name: f.name || '',
      indicatorKind: f.type === 'composite' ? 'composite' : 'basic',
      type: f.type === 'matrix' ? undefined : f.type || undefined,
      format: f.format || '',
      required: Boolean(f.required),
      withUnit: Boolean(f.withUnit) || Boolean(unit),
      unit,
      unitPosition: f.unitPosition === 'prefix' ? QC_UNIT_POSITION.PREFIX : QC_UNIT_POSITION.SUFFIX,
      allowDecimal: Boolean(f.allowDecimal),
      description: f.description || '',
      enabled: f.enabled !== false,
      placeholder: f.placeholder || '',
      optionRows: toOptionRows(f.options || [], f.defaultValue, f.optionRows),
      optionItems,
      defaultValue: f.defaultValue || '',
      charLimit: f.charLimit ?? null,
      ...pickFieldStandardProps(f),
      ...pickComplexFieldProps(f),
      children: (f.children || []).map((c) => ({
        ...c,
        optionRows: toOptionRows(c.options || [], c.defaultValue, c.optionRows),
        placeholder: c.placeholder || '',
        defaultValue: c.defaultValue ?? '',
        unitPosition: c.unitPosition === 'prefix' ? 'prefix' : 'suffix',
      })),
    })
  } else {
    Object.assign(fieldForm, emptyFieldForm())
  }
  fieldModalOpen.value = true
}

function closeFieldModal() {
  fieldModalOpen.value = false
  editingFieldIndex.value = null
}

function saveField() {
  if (!fieldForm.type) {
    message.warning(fieldForm.indicatorKind === 'composite' ? '请选择复合类型' : '请选择字段类型')
    return
  }
  if (fieldForm.type === 'matrix') {
    message.warning('多点项暂未开放')
    return
  }
  if (!String(fieldForm.name || '').trim()) {
    message.warning(fieldForm.type === 'composite' ? '请输入父项名称' : '请输入字段名称')
    return
  }
  if (fieldForm.withUnit && !String(fieldForm.unit || '').trim()) {
    message.warning('请输入单位')
    return
  }

  if (editingConclusion.value) {
    const checked = validateConclusionOptionItems(fieldForm.optionItems)
    if (!checked.ok) {
      message.warning(checked.message)
      return
    }
    const defaultValue = resolveDefaultFromOptionRows(fieldForm.optionItems)
    const idx = editingFieldIndex.value
    form.fields[idx] = createPresetConclusionField({
      name: String(fieldForm.name).trim(),
      enabled: fieldForm.enabled !== false,
      placeholder: fieldForm.placeholder || '请选择质检结果',
      defaultValue,
      optionItems: checked.items.map((item) => ({
        ...item,
        isDefault: Boolean(item.value && item.value === defaultValue),
      })),
    })
    form.fields = ensureFieldsWithSystemFixedItems(form.fields, { layout: 'preserve' })
    closeFieldModal()
    return
  }

  if (fieldForm.type === 'radio' || fieldForm.type === 'checkbox') {
    const rows = (fieldForm.optionRows || [])
      .map((o) => ({
        value: String(o.value || '').trim(),
        isDefault: Boolean(o.isDefault),
      }))
      .filter((o) => o.value)
    if (rows.length < 1) {
      message.warning('请至少添加一个选项')
      return
    }
  }

  const complexCheck = validateComplexFieldConfig(fieldForm)
  if (!complexCheck.ok) {
    message.warning(complexCheck.message)
    return
  }

  if (fieldForm.judgeRule === QC_FIELD_JUDGE_RULE.RANGE) {
    const hasMin = fieldForm.standardMin !== '' && fieldForm.standardMin != null
    const hasMax = fieldForm.standardMax !== '' && fieldForm.standardMax != null
    if (!hasMin && !hasMax) {
      message.warning('请至少填写合格区间的下限或上限')
      return
    }
    if (hasMin && hasMax && Number(fieldForm.standardMin) > Number(fieldForm.standardMax)) {
      message.warning('合格下限不能大于上限')
      return
    }
  }
  if (
    fieldForm.judgeRule === QC_FIELD_JUDGE_RULE.OPTION_PASS &&
    !(fieldForm.passOptions || []).length
  ) {
    message.warning('请选择至少一个合格选项')
    return
  }
  if (fieldForm.judgeRule === QC_FIELD_JUDGE_RULE.MANUAL) {
    const checked = validateManualOptionItems(fieldForm.manualOptionItems)
    if (!checked.ok) {
      message.warning(checked.message)
      return
    }
    fieldForm.manualOptionItems = checked.items.map((item) => ({
      ...item,
      isDefault: Boolean(
        (fieldForm.manualOptionItems || []).find((o) => o.value === item.value && o.isDefault),
      ),
    }))
  }
  if (
    fieldForm.judgeRule === QC_FIELD_JUDGE_RULE.EQUALS &&
    !String(fieldForm.standardValue || '').trim()
  ) {
    message.warning('请填写标准值')
    return
  }

  const existingCode =
    editingFieldIndex.value != null ? form.fields[editingFieldIndex.value]?.code : ''
  const code = String(existingCode || fieldForm.code || '').trim() || generateFieldCode(form.fields)

  const isChoice = fieldForm.type === 'radio' || fieldForm.type === 'checkbox'
  const optionRows = isChoice
    ? (fieldForm.optionRows || [])
        .map((o) => ({
          value: String(o.value || '').trim(),
          isDefault: Boolean(o.isDefault),
          allowFill: Boolean(o.allowFill),
          fillPlaceholder: String(o.fillPlaceholder || '').trim(),
        }))
        .filter((o) => o.value)
    : []
  const optionValues = optionRows.map((o) => o.value)
  const defaultValue = isChoice
    ? resolveDefaultFromOptionRows(optionRows)
    : fieldForm.defaultValue || ''

  const children =
    fieldForm.type === 'composite'
      ? complexCheck.children || ensureChildFieldCodes(fieldForm.children)
      : []

  const standard = pickFieldStandardProps({
    ...fieldForm,
    options: optionValues,
    passOptions: fieldForm.passOptions || [],
    countByQty: fieldForm.type === 'composite' ? false : Boolean(fieldForm.countByQty),
  })
  const complex = pickComplexFieldProps({ ...fieldForm, children })
  const payload = {
    code,
    name: String(fieldForm.name).trim(),
    type: fieldForm.type,
    format:
      fieldForm.type === 'date' || fieldForm.type === 'datetime' ? fieldForm.format || '' : '',
    required: Boolean(fieldForm.required),
    allowDecimal: fieldForm.type === 'number' ? Boolean(fieldForm.allowDecimal) : false,
    description: String(fieldForm.description || '').trim(),
    isConclusion: false,
    placeholder: fieldForm.placeholder || '',
    options: optionValues,
    optionRows,
    defaultValue,
    charLimit: fieldForm.charLimit,
    ...standard,
    ...complex,
    children,
    standardText:
      String(fieldForm.standardText || '').trim() ||
      (fieldForm.type === 'composite'
        ? buildStandardText({ ...fieldForm, ...standard }) || '含子项分别判定'
        : buildStandardText({ ...fieldForm, ...standard, options: optionValues })),
  }

  if (editingFieldIndex.value != null) {
    form.fields[editingFieldIndex.value] = payload
    form.fields = ensureFieldsWithSystemFixedItems(form.fields, { layout: 'preserve' })
  } else {
    form.fields = insertFieldBeforeConclusion(form.fields, payload)
    if (fieldForm.syncToLibrary) {
      const syncRes = syncTemplateFieldToLibrary(payload)
      if (syncRes.ok && !syncRes.skipped) {
        message.success(`字段已加入模板，并同步到检验项库（${syncRes.field.code}）`)
      } else if (syncRes.ok && syncRes.skipped) {
        message.success('字段已加入模板（检验项库已有同编码，未重复写入）')
      } else if (!syncRes.ok && !syncRes.skipped) {
        message.warning(syncRes.message || '同步检验项库失败，字段仍已加入模板')
      }
    }
  }
  closeFieldModal()
}

function onPickLibraryFields(ids = []) {
  const { added, skipped } = pickLibraryFieldsForTemplate(ids, form.fields)
  if (!added.length) {
    message.warning(
      skipped.length
        ? `未添加任何字段（${skipped.map((s) => s.reason).join('、')}）`
        : '未选择字段',
    )
    return
  }
  let list = ensureFieldsWithSystemFixedItems(form.fields, { layout: 'preserve' })
  added.forEach((field) => {
    list = insertFieldBeforeConclusion(list, field)
  })
  form.fields = ensureFieldsWithSystemFixedItems(list, {
    layout: 'preserve',
    bizScope: form.bizScope,
  })
  const skipTip = skipped.length ? `，跳过 ${skipped.length} 项` : ''
  message.success(`已从检验项库添加 ${added.length} 个字段${skipTip}`)
  captureDraft()
}

function buildSavePayload() {
  const checked = validateConclusionOptionItems(form.sheetConclusionOptionItems)
  const sheetItems = checked.ok
    ? checked.items
    : normalizeSheetConclusionOptionItems(form.sheetConclusionOptionItems)
  let fields = ensureFieldsWithSystemFixedItems(form.fields, {
    layout: 'preserve',
    bizScope: form.bizScope,
  })
  // 整单结论由模板配置驱动，保存时写入隐藏的质检结果字段供录入使用
  fields = upsertSheetConclusionField(fields, sheetItems)
  let objects = []
  if (form.scopeType === QC_TEMPLATE_SCOPE_TYPE.GLOBAL) {
    objects = []
  } else {
    objects = (form.objects || []).map((o) => ({ ...o }))
  }
  return {
    name: String(form.name).trim(),
    bizScope: form.bizScope,
    assayType: isProcessInspectBizScope(form.bizScope) ? form.assayType || '' : '',
    scopeType: form.scopeType,
    objects,
    processLinks: isProcessInspectBizScope(form.bizScope)
      ? (form.processLinks || []).map((row) => ({ ...row }))
      : [],
    status: templateStatus.value || '停用',
    sheetPassRule: normalizeSheetPassRule(form.sheetPassRule),
    sheetConclusionOptionItems: sheetItems.map((o) => ({ ...o })),
    fields: fields.map((f) => ({
      ...f,
      keyForSheetPass:
        form.sheetPassRule === QC_TEMPLATE_SHEET_PASS_RULE.KEY_FIELDS
          ? Boolean(f.keyForSheetPass)
          : false,
      options: f.options ? [...f.options] : [],
    })),
    fieldCount: fields.length,
  }
}

function handleSave(conflictResolution = null) {
  if (!String(form.name || '').trim()) {
    message.warning('请输入模板名称')
    return
  }
  if (!form.bizScope) {
    message.warning('请选择业务类型')
    return
  }
  if (isProcessInspectBizScope(form.bizScope) && !form.assayType) {
    message.warning('请选择化验类型')
    return
  }
  if (!form.scopeType) {
    message.warning('请选择适用范围')
    return
  }
  if (
    form.scopeType === QC_TEMPLATE_SCOPE_TYPE.CATEGORY ||
    form.scopeType === QC_TEMPLATE_SCOPE_TYPE.SINGLE
  ) {
    if (!(form.objects || []).length) {
      message.warning('请选择适用对象')
      return
    }
  }
  if (form.sheetPassRule === QC_TEMPLATE_SHEET_PASS_RULE.MANUAL) {
    const checked = validateConclusionOptionItems(form.sheetConclusionOptionItems)
    if (!checked.ok) {
      message.warning(checked.message || '请完善整单结论选项')
      return
    }
    form.sheetConclusionOptionItems = checked.items.map((o) => ({ ...o }))
  }
  if (form.sheetPassRule === QC_TEMPLATE_SHEET_PASS_RULE.KEY_FIELDS) {
    const hasKey = (form.fields || []).some(
      (f) => canMarkKeyForSheetPass(f) && f.keyForSheetPass === true,
    )
    if (!hasKey) {
      message.warning('规则为「关键项必须达标」时，请至少勾选一个关键项')
      return
    }
  }

  const payload = buildSavePayload()
  saving.value = true
  try {
    if (!isEdit.value) {
      const res = addQcTemplate(payload)
      if (!res.ok) {
        message.warning(res.message || '保存失败')
        return
      }
      message.success(`已创建模板 ${res.template.code}，请在列表完成启用。`)
      emit('saved', res.template)
      closeAfterSave()
      return
    }

    const res = updateQcTemplate(editingId.value, payload, {
      conflictResolution: conflictResolution || pendingConflictResolution.value || undefined,
    })
    if (res.needConflict) {
      pendingSavePayload.value = payload
      conflictKind.value = res.conflict.kind
      conflictRows.value = res.conflict.conflicts || []
      conflictOpen.value = true
      return
    }
    if (!res.ok) {
      message.warning(res.message || '保存失败')
      return
    }
    message.success('模板已更新')
    emit('saved', res.template)
    closeAfterSave()
  } finally {
    saving.value = false
    pendingConflictResolution.value = null
  }
}

function onConflictConfirm(resolution) {
  pendingConflictResolution.value = resolution
  handleSave(resolution)
}
</script>

<style lang="less" scoped>
.modal-form-body {
  padding: 4px 0 8px;
}

.basic-info-box {
  border: 1px solid #e5e7eb;
  border-radius: 6px;
  padding: 16px 16px 0;
  margin-bottom: 16px;
  background: #fff;
}

.section-title {
  font-size: 14px;
  font-weight: 600;
  color: rgba(0, 0, 0, 0.88);
  margin-bottom: 12px;
  line-height: 22px;
}

.form-row-pair {
  display: flex;
  gap: 16px;
  margin-bottom: 0;
}

.form-row-pair > .form-row {
  flex: 1;
  min-width: 0;
}

.form-row {
  display: flex;
  align-items: flex-start;
  margin-bottom: 16px;
  gap: 0;
}

.form-row-last {
  margin-bottom: 16px;
}

.form-label {
  width: 90px;
  flex-shrink: 0;
  padding-top: 5px;
  font-size: 13px;
  color: rgba(0, 0, 0, 0.88);
  line-height: 22px;
}

.form-label.required::before {
  content: '*';
  color: #ff4d4f;
  margin-right: 4px;
}

.process-link-hint {
  margin: -8px 0 16px 90px;
  font-size: 12px;
  color: rgba(0, 0, 0, 0.45);
  line-height: 1.5;
}

.form-row > :deep(.ant-input),
.form-row > :deep(.ant-input-affix-wrapper),
.form-row > :deep(.ant-select),
.form-row > .scope-radio {
  flex: 1;
  min-width: 0;
}

.scope-radio {
  padding-top: 5px;
  display: flex;
  flex-wrap: wrap;
  gap: 4px 4px;
}

.item-objects-wrap {
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 4px;
}

.objects-item-row {
  align-items: center;
}

.unit-inline-row {
  display: flex;
  align-items: center;
  gap: 12px;
  min-height: 32px;
}

.unit-inline-row > :deep(.ant-input),
.unit-inline-row > :deep(.ant-input-affix-wrapper) {
  flex: 1;
  min-width: 0;
}

.fields-section {
  border: 1px solid #e5e7eb;
  border-radius: 6px;
  padding: 12px;
  background: #fff;
}

.fields-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  margin-bottom: 12px;
  gap: 12px;
}

.fields-header h4 {
  font-size: 14px;
  font-weight: 600;
  color: rgba(0, 0, 0, 0.88);
  margin: 0;
}

.fields-hint {
  margin-top: 4px;
  font-size: 12px;
  color: rgba(0, 0, 0, 0.45);
  line-height: 1.4;
}

.empty-hint {
  margin: 28px 0 20px;
  text-align: center;
  font-size: 13px;
  color: rgba(0, 0, 0, 0.45);
}

.sheet-pass-section {
  margin-top: 12px;
  border: 1px solid #e5e7eb;
  border-radius: 6px;
  padding: 12px;
  background: #fff;
}

.sheet-pass-radios {
  display: flex;
  flex-direction: column;
  gap: 8px;
  width: 100%;
}

.sheet-pass-option {
  padding: 10px 12px;
  border: 1px solid #f0f0f0;
  border-radius: 6px;
  background: #fafafa;
}

.sheet-pass-option.active {
  border-color: #a9c6c2;
  background: #e7f2f0;
}

.sheet-pass-label {
  font-weight: 600;
}

.sheet-pass-desc {
  margin: 4px 0 0 24px;
  font-size: 12px;
  color: rgba(0, 0, 0, 0.45);
  line-height: 1.4;
}

.sheet-pass-key-tip {
  margin-top: 8px;
  font-size: 12px;
  color: #307068;
}

.sheet-conclusion-options {
  margin-top: 12px;
  padding: 12px;
  border: 1px solid #e7f2f0;
  border-radius: 6px;
  background: #f9fcff;
}

.sheet-conclusion-label {
  margin-bottom: 8px;
  font-size: 13px;
  font-weight: 600;
  color: rgba(0, 0, 0, 0.88);
}

.muted {
  color: rgba(0, 0, 0, 0.25);
}

.drag-handle {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: rgba(0, 0, 0, 0.45);
  cursor: grab;
  user-select: none;
}

.drag-handle:active {
  cursor: grabbing;
}

:deep(.field-row-dragging) {
  opacity: 0.55;
}

:deep(.field-row-drag-over) > td {
  background: #e7f2f0 !important;
}

:deep(tr[draggable='true']) {
  cursor: grab;
}

.option-row {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 8px;
}

.option-row.conclusion-opt > :deep(.ant-input) {
  flex: 1;
  min-width: 0;
}

.manual-options-item :deep(.ant-form-item-row) {
  flex-wrap: nowrap;
  align-items: flex-start;
}

.manual-options-item :deep(.ant-form-item-label) {
  flex: 0 0 88px !important;
  width: 88px !important;
  max-width: 88px !important;
  padding-top: 5px;
}

.manual-options-item :deep(.ant-form-item-label > label) {
  height: auto;
  white-space: nowrap;
}

.manual-options-item :deep(.ant-form-item-control) {
  flex: 1 1 auto;
  min-width: 0;
  max-width: none;
}

.manual-options-panel {
  max-width: 720px;
  width: 100%;
}

.manual-opt-result :deep(.ant-select-selection-item) {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.option-row.manual-opt {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 8px;
  flex-wrap: nowrap;
}

.manual-opt-label {
  width: 140px;
  flex: 0 0 140px;
}

.manual-opt-result {
  width: 128px;
  flex: 0 0 128px;
}

.option-row :deep(.ant-checkbox-wrapper) {
  flex-shrink: 0;
  white-space: nowrap;
}

.option-map-hint {
  margin-top: 6px;
  font-size: 12px;
  color: rgba(0, 0, 0, 0.45);
  line-height: 1.4;
}

.muted {
  color: rgba(0, 0, 0, 0.25);
}
</style>
