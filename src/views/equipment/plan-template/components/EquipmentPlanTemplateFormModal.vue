<template>
  <FormCreateShell
    :page-mode="pageMode"
    :open="open"
    :title="shellTitle"
    width="880px"
    class="eq-plan-template-form-modal"
    :mask-closable="false"
    @cancel="handleCancel"
    @update:open="(val) => emit('update:open', val)"
  >
    <div class="modal-form-body">
      <!-- 基本信息：对齐质检模板 basic-info-box 布局 -->
      <div class="basic-info-box">
        <div class="section-title">基本信息</div>
        <div class="form-row-pair">
          <div class="form-row">
            <label class="form-label required">方案名称</label>
            <a-input v-model:value="form.name" allow-clear placeholder="请输入方案名称" />
          </div>
          <div class="form-row">
            <label class="form-label required">业务类型</label>
            <a-select
              v-model:value="form.bizScope"
              placeholder="请选择业务类型"
              style="flex: 1; min-width: 0"
              :options="bizScopeOpts"
              :disabled="isEdit"
            />
          </div>
        </div>
        <div class="form-row form-row-last">
          <label class="form-label required">适用范围</label>
          <a-radio-group v-model:value="form.scopeType" class="scope-radio">
            <a-radio v-for="opt in scopeTypeOpts" :key="opt.value" :value="opt.value">
              {{ opt.label }}
            </a-radio>
          </a-radio-group>
        </div>

        <div
          v-if="form.scopeType === EQUIPMENT_PLAN_SCOPE_TYPE.CATEGORY"
          class="form-row form-row-last"
        >
          <label class="form-label required">适用对象</label>
          <a-select
            v-model:value="categoryKeys"
            mode="multiple"
            allow-clear
            show-search
            placeholder="请选择设备分类"
            style="flex: 1; min-width: 0"
            :options="categoryOptions"
            :max-tag-count="4"
          />
        </div>
        <div
          v-else-if="form.scopeType === EQUIPMENT_PLAN_SCOPE_TYPE.SINGLE"
          class="form-row form-row-last"
        >
          <label class="form-label required">适用对象</label>
          <div class="device-select-wrap">
            <EquipmentDeviceMultiSelect
              v-model="deviceIds"
              size="small"
              placeholder="搜索编码/名称，可多选；或点选择更多"
              :max-tag-count="4"
            />
          </div>
        </div>
        <div class="form-row form-row-last remark-row">
          <label class="form-label">备注</label>
          <a-textarea
            v-model:value="form.remark"
            :rows="2"
            allow-clear
            placeholder="选填"
            style="flex: 1; min-width: 0"
          />
        </div>
      </div>

      <!-- 模板指标 -->
      <div class="fields-section">
        <div class="fields-header">
          <div>
            <h4>方案项目</h4>
            <div class="fields-hint">
              可从「设备指标库」选用，或点「新增指标」创建。「人工判定」时在下方配置结论选项；「全部达标
              / 关键项达标」由系统自动给出正常/异常。可勾选关键项、删除行。
            </div>
          </div>
          <a-space size="small">
            <a-button size="small" @click="pickOpen = true">从指标库添加</a-button>
            <a-button type="primary" size="small" @click="openCreateMetric">
              <PlusOutlined />
              新增指标
            </a-button>
          </a-space>
        </div>
        <a-table
          v-if="form.fields.length"
          :columns="fieldColumns"
          :data-source="form.fields"
          row-key="code"
          size="small"
          bordered
          :pagination="false"
        >
          <template #bodyCell="{ column, record, index }">
            <template v-if="column.key === 'index'">{{ index + 1 }}</template>
            <template v-else-if="column.key === 'type'">
              <a-tag :color="equipmentMetricTypeTagColor(record.type)">
                {{ equipmentMetricTypeLabel(record.type) }}
              </a-tag>
            </template>
            <template v-else-if="column.key === 'required'">
              <a-tag :color="record.required ? 'blue' : 'default'">
                {{ record.required ? '必填' : '非必填' }}
              </a-tag>
            </template>
            <template v-else-if="column.key === 'hours'">
              {{
                record.hours != null && record.hours !== '' && Number.isFinite(Number(record.hours))
                  ? String(record.hours)
                  : '—'
              }}
            </template>
            <template v-else-if="column.key === 'spare'">
              {{ record.spare || resolveSpareDisplayText(record.sparePartIds || [], '') || '—' }}
            </template>
            <template v-else-if="column.key === 'content' || column.key === 'standard'">
              {{ record.standardText || record.standard || '—' }}
            </template>
            <template v-else-if="column.key === 'keyForSheetPass'">
              <a-checkbox
                v-model:checked="record.keyForSheetPass"
                :disabled="form.sheetPassRule !== 'keyFields'"
              />
            </template>
            <template v-else-if="column.key === 'action'">
              <a-button type="link" size="small" danger @click="removeField(index)">删除</a-button>
            </template>
            <template v-else>
              {{ record[column.dataIndex] || '—' }}
            </template>
          </template>
        </a-table>
        <p v-else class="empty-hint">暂无项目，请从项目库添加</p>
      </div>

      <!-- 整单判定：仅点检/巡检；保养为作业完成，不配置整单结论 -->
      <div v-if="showSheetPassSection" class="sheet-pass-section">
        <div class="fields-header">
          <div>
            <h4>整单判定规则</h4>
            <div class="fields-hint">
              配置本方案判定「正常」时对指标的约束（与上方各字段标准配合）。点检/巡检执行时给出整单结论。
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
          请在上方「关键项」列勾选需强制达标的指标。
        </div>
        <div v-if="form.sheetPassRule === 'allPass'" class="sheet-pass-key-tip">
          录入时系统按指标达标情况自动给出正常/异常。
        </div>
        <div v-if="form.sheetPassRule === 'manual'" class="sheet-conclusion-options">
          <div class="sheet-conclusion-label">结论选项（含结果映射）</div>
          <div class="manual-options-panel">
            <div
              v-for="(item, i) in form.sheetConclusionOptionItems"
              :key="i"
              class="option-row manual-opt"
            >
              <a-input v-model:value="item.value" placeholder="选项文案" class="manual-opt-label" />
              <a-select
                v-model:value="item.result"
                placeholder="对应结果"
                class="manual-opt-result"
                :options="conclusionResultOpts"
              />
              <a-checkbox
                :checked="Boolean(item.isDefault)"
                @change="(e) => setConclusionDefault(i, e.target.checked)"
              >
                默认
              </a-checkbox>
              <a-button type="text" danger size="small" @click="removeConclusionOption(i)">
                删除
              </a-button>
            </div>
            <a-button type="dashed" size="small" block @click="addConclusionOption">
              添加结论选项
            </a-button>
          </div>
        </div>
      </div>
    </div>

    <EquipmentMetricLibraryPickModal
      v-model:open="pickOpen"
      :scene="metricPickScene"
      :existing-items="form.fields"
      @confirm="onPickConfirm"
    />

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
export default { name: 'EquipmentPlanTemplateFormModal' }
</script>

<script setup>
/**
 * 设备维保方案表单：样式/适用范围/整单结论对齐质检模板；指标来自设备指标库
 */
import { computed, onActivated, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { message } from 'ant-design-vue'
import { PlusOutlined } from '@ant-design/icons-vue'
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
  EQUIPMENT_PLAN_BIZ_SCOPE,
  EQUIPMENT_PLAN_SCOPE_TYPE,
  createDefaultEquipmentConclusionOptions,
  EQUIPMENT_CONCLUSION_RESULT_OPTIONS,
  equipmentPlanBizScopeOptions,
  equipmentPlanScopeTypeOptions,
  metricSceneForPlanBizScope,
} from '@/mock/equipmentPlanTemplate'
import {
  equipmentMetricTypeLabel,
  equipmentMetricTypeTagColor,
} from '@/mock/equipmentMetricLibrary'
import { equipmentState, listCategorySelectOptions } from '@/store/equipmentStore'
import { resolveSpareDisplayText } from '@/store/equipmentSparePartStore'
import {
  addEquipmentPlanTemplate,
  getEquipmentPlanTemplateById,
  pickMetricsIntoPlanFields,
  updateEquipmentPlanTemplate,
} from '@/store/equipmentPlanTemplateStore'
import {
  QC_TEMPLATE_SHEET_PASS_RULE,
  QC_TEMPLATE_SHEET_PASS_RULE_OPTIONS,
} from '@/utils/qcTemplateSheetPass'
import EquipmentDeviceMultiSelect from '@/views/equipment/components/EquipmentDeviceMultiSelect.vue'
import EquipmentMetricLibraryPickModal from '@/views/equipment/metric-library/components/EquipmentMetricLibraryPickModal.vue'

/** 页面模式草稿 path（跨「新增指标」往返恢复） */
const TEMPLATE_DRAFT_PATH = '/equipment/plan-templates/new'
const metricLibraryCreatePage = findCreatePageByListPath('/equipment/metric-library')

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
const saving = ref(false)
const pickOpen = ref(false)
const formBootstrapped = ref(false)
const form = reactive(emptyForm())
const categoryKeys = ref([])
const deviceIds = ref([])

const editingId = computed(() => {
  if (props.editRecord?.id) return props.editRecord.id
  return String(route.query.id || '').trim() || ''
})
const isEdit = computed(() => Boolean(editingId.value))

const { isActive, shellTitle, handleCancel, closeAfterSave } = useFormCreateModal(props, emit, {
  listPath: '/equipment/plan-templates',
  getTitle: () => (isEdit.value ? '编辑设备维保方案' : '新建设备维保方案'),
})

const bizScopeOpts = equipmentPlanBizScopeOptions.map((v) => ({ label: v, value: v }))
/** 巡检模板挑指标时按点巡检（scenes=点检）过滤 */
const metricPickScene = computed(() => metricSceneForPlanBizScope(form.bizScope))
/** 保养不做整单正常/异常判定 */
const showSheetPassSection = computed(() => form.bizScope !== EQUIPMENT_PLAN_BIZ_SCOPE.MAINTAIN)
const scopeTypeOpts = equipmentPlanScopeTypeOptions
const sheetPassRuleOpts = QC_TEMPLATE_SHEET_PASS_RULE_OPTIONS.map((o) => ({
  ...o,
  label: String(o.label || '')
    .replace(/质检通过/g, '正常')
    .replace(/质检/g, ''),
  desc: String(o.desc || '')
    .replace(/质检员/g, '执行人')
    .replace(/检验项/g, '项目')
    .replace(/质检通过/g, '正常')
    .replace(/质检不通过/g, '异常')
    .replace(/「合格」/g, '「正常」')
    .replace(/合格\/不合格/g, '正常/异常'),
}))
/** 点巡检结论映射：正常/异常/待观察 */
const conclusionResultOpts = EQUIPMENT_CONCLUSION_RESULT_OPTIONS

const categoryOptions = computed(() => listCategorySelectOptions())

const fieldColumns = computed(() => {
  if (!showSheetPassSection.value) {
    // 保养方案：列与指标库保养字段对齐
    return [
      { title: '#', key: 'index', width: 48, align: 'center' },
      { title: '编码', dataIndex: 'code', width: 110 },
      { title: '保养项目', dataIndex: 'name', width: 140, ellipsis: true },
      { title: '保养类型', dataIndex: 'maintainType', width: 110 },
      { title: '标准工时(h)', key: 'hours', width: 110, align: 'right' },
      { title: '备件需求', key: 'spare', width: 120, ellipsis: true },
      { title: '保养内容', key: 'content', width: 180, ellipsis: true },
      { title: '操作', key: 'action', width: 80 },
    ]
  }
  const cols = [
    { title: '#', key: 'index', width: 48, align: 'center' },
    { title: '编码', dataIndex: 'code', width: 120 },
    { title: '名称', dataIndex: 'name', width: 140, ellipsis: true },
    { title: '类型', key: 'type', width: 100 },
    { title: '必填', key: 'required', width: 80, align: 'center' },
    { title: '合格标准', key: 'standard', width: 140, ellipsis: true },
  ]
  cols.push({ title: '关键项', key: 'keyForSheetPass', width: 72, align: 'center' })
  cols.push({ title: '操作', key: 'action', width: 80 })
  return cols
})

function emptyForm() {
  const qScope = String(route.query.bizScope || '').trim()
  const bizScope = equipmentPlanBizScopeOptions.includes(qScope)
    ? qScope
    : EQUIPMENT_PLAN_BIZ_SCOPE.INSP
  return {
    code: '',
    name: '',
    bizScope,
    // 对齐质检模板：新建默认停用，列表里启用；表单不展示状态
    status: '停用',
    scopeType: EQUIPMENT_PLAN_SCOPE_TYPE.CATEGORY,
    category: '',
    // 频次不在模板配置；字段仅兼容旧数据
    cycle: '',
    cycleDays: 0,
    leadDays: 0,
    // 需停机/执行角色归执行或调度，模板不配
    needStop: false,
    role: '',
    remark: '',
    fields: [],
    sheetPassRule: QC_TEMPLATE_SHEET_PASS_RULE.MANUAL,
    sheetConclusionOptionItems: createDefaultEquipmentConclusionOptions(),
  }
}

function syncObjectsFromPickers() {
  if (form.scopeType === EQUIPMENT_PLAN_SCOPE_TYPE.GLOBAL) {
    form.category = ''
    return []
  }
  if (form.scopeType === EQUIPMENT_PLAN_SCOPE_TYPE.CATEGORY) {
    const keys = categoryKeys.value || []
    form.category = keys[0] || ''
    return keys.map((name) => ({ type: 'category', value: name, label: name }))
  }
  // 单设备
  form.category = ''
  const map = new Map((equipmentState.devices || []).map((d) => [d.id, d]))
  return (deviceIds.value || []).map((id) => {
    const d = map.get(id)
    return {
      type: 'device',
      value: id,
      label: d ? `${d.code} ${d.name}` : id,
      code: d?.code || '',
    }
  })
}

function removeField(index) {
  form.fields.splice(index, 1)
  captureDraft()
}

function onPickConfirm(ids) {
  const { added, skipped } = pickMetricsIntoPlanFields(ids, form.fields, form.bizScope)
  form.fields.push(...added)
  if (skipped?.length) message.info(`已跳过 ${skipped.length} 项`)
  captureDraft()
}

/** 跳转指标库新建页；保存后通过 injectFieldId 带回本模板 */
function openCreateMetric() {
  if (!metricLibraryCreatePage) {
    message.warning('未配置新增页')
    return
  }
  formBootstrapped.value = true
  captureDraft()
  openCreateTab(router, openTab, {
    path: metricLibraryCreatePage.newPath,
    title: metricLibraryCreatePage.title,
    query: {
      returnTo: route.fullPath,
      returnTitle: shellTitle.value,
      // 预填适用场景：与当前业务类型一致
      scene: form.bizScope,
    },
  })
}

function cloneFieldsForDraft(fields = []) {
  return (fields || []).map((f) => ({ ...f }))
}

function captureDraft() {
  if (!props.pageMode) return
  if (!formBootstrapped.value && !isCreatePageBootstrapped(TEMPLATE_DRAFT_PATH)) return
  saveCreatePageDraft(TEMPLATE_DRAFT_PATH, {
    editingId: editingId.value,
    categoryKeys: [...(categoryKeys.value || [])],
    deviceIds: [...(deviceIds.value || [])],
    form: {
      ...form,
      fields: cloneFieldsForDraft(form.fields),
      sheetConclusionOptionItems: (form.sheetConclusionOptionItems || []).map((o) => ({ ...o })),
    },
  })
}

function restoreDraft() {
  const draft = loadCreatePageDraft(TEMPLATE_DRAFT_PATH)
  if (!draft?.form) return false
  Object.assign(form, emptyForm(), draft.form, {
    fields: cloneFieldsForDraft(draft.form.fields),
    sheetConclusionOptionItems: (draft.form.sheetConclusionOptionItems || []).map((o) => ({
      ...o,
    })),
  })
  categoryKeys.value = Array.isArray(draft.categoryKeys) ? [...draft.categoryKeys] : []
  deviceIds.value = Array.isArray(draft.deviceIds) ? [...draft.deviceIds] : []
  formBootstrapped.value = true
  return true
}

function injectFieldById(fieldId) {
  const id = String(fieldId || '').trim()
  if (!id) return false
  const { added } = pickMetricsIntoPlanFields([id], form.fields, form.bizScope)
  if (!added.length) {
    message.warning('新建项目未找到或已在方案中')
    return false
  }
  form.fields.push(...added)
  message.success(`已带入项目「${added[0].name || added[0].code}」`)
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

    const id = editingId.value
    if (id) {
      const row = props.editRecord?.id ? props.editRecord : getEquipmentPlanTemplateById(id)
      if (row) loadRecord(row)
      else {
        Object.assign(form, emptyForm())
        categoryKeys.value = []
        deviceIds.value = []
      }
    } else {
      Object.assign(form, emptyForm())
      categoryKeys.value = []
      deviceIds.value = []
    }
    formBootstrapped.value = true
    captureDraft()
    return
  }

  const id = editingId.value
  if (id) {
    const row = props.editRecord?.id ? props.editRecord : getEquipmentPlanTemplateById(id)
    if (row) loadRecord(row)
  } else {
    Object.assign(form, emptyForm())
    categoryKeys.value = []
    deviceIds.value = []
  }
}

function addConclusionOption() {
  form.sheetConclusionOptionItems.push({
    value: '',
    result: conclusionResultOpts[0]?.value || '正常',
    isDefault: false,
  })
}

function removeConclusionOption(i) {
  form.sheetConclusionOptionItems.splice(i, 1)
}

function setConclusionDefault(i, checked) {
  form.sheetConclusionOptionItems.forEach((item, idx) => {
    item.isDefault = checked && idx === i
  })
}

function loadRecord(record) {
  Object.assign(form, emptyForm(), {
    code: record.code || '',
    name: record.name || '',
    bizScope: record.bizScope || EQUIPMENT_PLAN_BIZ_SCOPE.INSP,
    status: record.status || '启用',
    scopeType: record.scopeType || EQUIPMENT_PLAN_SCOPE_TYPE.CATEGORY,
    category: record.category || '',
    cycle: record.cycle || '每日',
    cycleDays: record.cycleDays ?? 30,
    leadDays: record.leadDays ?? 3,
    needStop: Boolean(record.needStop),
    role: record.role || '',
    remark: record.remark || '',
    fields: (record.fields || []).map((f) => ({ ...f })),
    sheetPassRule: record.sheetPassRule || QC_TEMPLATE_SHEET_PASS_RULE.MANUAL,
    sheetConclusionOptionItems: (
      record.sheetConclusionOptionItems || createDefaultEquipmentConclusionOptions()
    ).map((o) => ({ ...o })),
  })
  const objs = record.objects || []
  if (form.scopeType === EQUIPMENT_PLAN_SCOPE_TYPE.CATEGORY) {
    categoryKeys.value = objs.filter((o) => o.type === 'category').map((o) => o.value)
    if (!categoryKeys.value.length && record.category) categoryKeys.value = [record.category]
    deviceIds.value = []
  } else if (form.scopeType === EQUIPMENT_PLAN_SCOPE_TYPE.SINGLE) {
    deviceIds.value = objs.filter((o) => o.type === 'device').map((o) => o.value)
    categoryKeys.value = []
  } else {
    categoryKeys.value = []
    deviceIds.value = []
  }
}

// 主控「适用范围」切换时清空联动适用对象，避免藏值回写
watch(
  () => form.scopeType,
  (val, prev) => {
    if (val === prev) return
    categoryKeys.value = []
    deviceIds.value = []
    form.category = ''
  },
)

watch(
  () => [
    isActive.value,
    props.editRecord?.id,
    route.query.id,
    route.query.bizScope,
    route.query.injectFieldId,
  ],
  () => initFromRoute(),
  { immediate: true },
)

onActivated(() => {
  if (props.pageMode && route.query.injectFieldId) initFromRoute()
})

function handleSave() {
  if (!String(form.name || '').trim()) {
    message.warning('请输入方案名称')
    return
  }
  if (!form.bizScope) {
    message.warning('请选择业务类型')
    return
  }
  if (form.scopeType === EQUIPMENT_PLAN_SCOPE_TYPE.CATEGORY && !categoryKeys.value.length) {
    message.warning('请选择适用设备分类')
    return
  }
  if (form.scopeType === EQUIPMENT_PLAN_SCOPE_TYPE.SINGLE && !deviceIds.value.length) {
    message.warning('请选择适用设备')
    return
  }
  if (!form.fields.length) {
    message.warning('请至少添加一个项目')
    return
  }
  if (showSheetPassSection.value) {
    if (form.sheetPassRule === 'keyFields' && !form.fields.some((f) => f.keyForSheetPass)) {
      message.warning('请至少勾选一个关键项')
      return
    }
    if (form.sheetPassRule === 'manual') {
      const opts = (form.sheetConclusionOptionItems || []).filter((o) =>
        String(o.value || '').trim(),
      )
      if (!opts.length) {
        message.warning('请配置结论选项')
        return
      }
    }
  }
  saving.value = true
  try {
    const objects = syncObjectsFromPickers()
    // 编码不由表单填写：新建交给 store 自生成，编辑保留原编码
    const payload = {
      ...form,
      code: isEdit.value ? form.code : '',
      objects,
      itemIds: form.fields.map((f) => f.libraryFieldId).filter(Boolean),
    }
    const res = isEdit.value
      ? updateEquipmentPlanTemplate(editingId.value, payload)
      : addEquipmentPlanTemplate(payload)
    if (!res.ok) {
      message.warning(res.message || '保存失败')
      return
    }
    message.success(isEdit.value ? '方案已更新' : `已创建 ${res.template.code}，请在列表完成启用。`)
    emit('saved', res.template)
    closeAfterSave()
  } finally {
    saving.value = false
  }
}
</script>

<style lang="less" scoped>
/* 对齐质检模板 QcTemplateFormModal 视觉 */
.modal-form-body {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.basic-info-box {
  border: 1px solid #e5e7eb;
  border-radius: 6px;
  padding: 12px 16px 4px;
  background: #fff;
}

.section-title {
  margin: 0 0 12px;
  font-size: 14px;
  font-weight: 600;
  color: rgba(0, 0, 0, 0.88);
}

.form-row-pair {
  display: flex;
  gap: 16px;
  margin-bottom: 12px;
}

.form-row {
  display: flex;
  align-items: center;
  flex: 1;
  min-width: 0;
  gap: 8px;
  margin-bottom: 12px;
}

.form-row-pair .form-row {
  margin-bottom: 0;
}

.form-row-last {
  margin-bottom: 12px;
}

.device-select-wrap {
  flex: 1;
  min-width: 0;
}

.form-label {
  flex: 0 0 88px;
  text-align: right;
  color: rgba(0, 0, 0, 0.65);
  font-size: 14px;
  line-height: 32px;
}

.form-label.required::before {
  content: '*';
  display: inline-block;
  margin-right: 4px;
  color: #ff4d4f;
  font-family: SimSun, sans-serif;
}

.scope-radio {
  flex: 1;
  min-width: 0;
}

.remark-row {
  align-items: flex-start;
  .form-label {
    line-height: 22px;
    padding-top: 5px;
  }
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
  margin-top: 0;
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
  border-color: #91caff;
  background: #e6f4ff;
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
  color: #1677ff;
}

.sheet-conclusion-options {
  margin-top: 12px;
  padding: 12px;
  border: 1px solid #e6f4ff;
  border-radius: 6px;
  background: #f9fcff;
}

.sheet-conclusion-label {
  margin-bottom: 8px;
  font-size: 13px;
  font-weight: 600;
}

.manual-options-panel {
  max-width: 560px;
}

.option-row.manual-opt {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 8px;
}

.manual-opt-label {
  width: 140px;
  flex: 0 0 140px;
}

.manual-opt-result {
  width: 128px;
  flex: 0 0 128px;
}
</style>
