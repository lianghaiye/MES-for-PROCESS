<template>
  <div v-if="record" class="eq-plan-detail-panel">
    <template v-if="resolvedTab === 'detail'">
      <DetailSectionCard title="基本信息">
        <a-row :gutter="[24, 8]" class="basic-info">
          <a-col :span="6">
            <span class="info-label">方案编码：</span>
            <span class="info-value">{{ record.code || '—' }}</span>
          </a-col>
          <a-col :span="6">
            <span class="info-label">方案名称：</span>
            <span class="info-value">{{ record.name || '—' }}</span>
          </a-col>
          <a-col :span="6">
            <span class="info-label">业务类型：</span>
            <span class="info-value">
              <a-tag
                :color="
                  record.bizScope === '保养'
                    ? 'purple'
                    : record.bizScope === '巡检'
                      ? 'cyan'
                      : 'blue'
                "
              >
                {{ record.bizScope || '—' }}
              </a-tag>
            </span>
          </a-col>
          <a-col :span="6">
            <span class="info-label">状态：</span>
            <span class="info-value">
              <a-tag :color="record.status === '启用' ? 'success' : 'default'">
                {{ record.status || '—' }}
              </a-tag>
            </span>
          </a-col>
          <a-col :span="6">
            <span class="info-label">适用范围：</span>
            <span class="info-value">{{ equipmentPlanScopeTypeLabel(record.scopeType) }}</span>
          </a-col>
          <a-col :span="6">
            <span class="info-label">项目数：</span>
            <span class="info-value">{{ fieldList.length }}</span>
          </a-col>
          <a-col v-if="showSheetPass" :span="6">
            <span class="info-label">整单判定：</span>
            <span class="info-value">{{ sheetRuleText }}</span>
          </a-col>
          <a-col v-if="scopeObjectsText" :span="24">
            <span class="info-label">适用对象：</span>
            <span class="info-value" :title="scopeObjectsText">{{ scopeObjectsText }}</span>
          </a-col>
          <a-col v-if="conclusionText" :span="24">
            <span class="info-label">结论选项：</span>
            <span class="info-value" :title="conclusionText">{{ conclusionText }}</span>
          </a-col>
          <a-col v-if="record.remark" :span="24">
            <span class="info-label">备注：</span>
            <span class="info-value">{{ record.remark }}</span>
          </a-col>
        </a-row>
      </DetailSectionCard>

      <DetailSectionCard>
        <template #title>
          {{ fieldsTitle }}
          <span v-if="showSheetPass" class="section-hint">仅复合指标可展开查看子项</span>
        </template>
        <a-table
          v-if="fieldList.length"
          class="field-table"
          :columns="fieldColumns"
          :data-source="fieldList"
          row-key="code"
          size="small"
          bordered
          :pagination="false"
          children-column-name="__noTreeChildren__"
          :expandable="fieldExpandable"
          :scroll="{ x: fieldTableScrollX, y: tableScrollY }"
        >
          <template #expandIcon="{ expanded, onExpand, record: row }">
            <button
              v-if="isCompositeRow(row)"
              type="button"
              class="ant-table-row-expand-icon"
              :class="
                expanded
                  ? 'ant-table-row-expand-icon-expanded'
                  : 'ant-table-row-expand-icon-collapsed'
              "
              :aria-label="expanded ? '收起子项' : '展开子项'"
              @click.stop="(e) => onExpand(row, e)"
            />
            <span v-else class="expand-icon-placeholder" aria-hidden="true" />
          </template>
          <template #bodyCell="{ column, record: row, index }">
            <template v-if="column.key === 'index'">{{ index + 1 }}</template>
            <template v-else-if="column.key === 'type'">
              <a-tag :color="equipmentMetricTypeTagColor(row.type)">
                <template v-if="row.type === 'composite'">
                  复合项（{{ (row.childFields || []).length }} 子项）
                </template>
                <template v-else>{{ equipmentMetricTypeLabel(row.type) }}</template>
              </a-tag>
            </template>
            <template v-else-if="column.key === 'required'">
              <a-tag :color="row.required !== false ? 'blue' : 'default'">
                {{ row.required !== false ? '必填' : '非必填' }}
              </a-tag>
            </template>
            <template v-else-if="column.key === 'hours'">
              {{ formatHours(row.hours) }}
            </template>
            <template v-else-if="column.key === 'spare'">
              {{ spareText(row) }}
            </template>
            <template v-else-if="column.key === 'content' || column.key === 'standard'">
              {{ row.standardText || row.standard || '—' }}
            </template>
            <template v-else-if="column.key === 'keyForSheetPass'">
              {{ row.keyForSheetPass ? '是' : '—' }}
            </template>
            <template v-else>
              {{ row[column.dataIndex] || '—' }}
            </template>
          </template>

          <template #expandedRowRender="{ record: row }">
            <div v-if="isCompositeRow(row)" class="child-expand-wrap">
              <div class="child-expand-title">子项明细</div>
              <a-table
                :columns="childColumns"
                :data-source="row.childFields || []"
                row-key="code"
                size="small"
                bordered
                :pagination="false"
              >
                <template #bodyCell="{ column, record: child, index }">
                  <template v-if="column.key === 'index'">{{ index + 1 }}</template>
                  <template v-else-if="column.key === 'type'">
                    <a-tag :color="equipmentMetricTypeTagColor(child.type)">
                      {{ equipmentMetricTypeLabel(child.type) }}
                    </a-tag>
                  </template>
                  <template v-else-if="column.key === 'required'">
                    <a-tag :color="child.required === false ? 'default' : 'blue'">
                      {{ child.required === false ? '非必填' : '必填' }}
                    </a-tag>
                  </template>
                  <template v-else-if="column.key === 'standard'">
                    {{ child.standardText || child.standard || '—' }}
                  </template>
                  <template v-else>
                    {{ child[column.dataIndex] || '—' }}
                  </template>
                </template>
              </a-table>
            </div>
          </template>
        </a-table>
        <a-empty v-else description="暂无项目" />
      </DetailSectionCard>
    </template>

    <QcTemplateFillPreview
      v-else
      :fields="fieldsForFill"
      :template-name="record.name"
      :template-code="record.code"
      :sheet-pass-rule="record.sheetPassRule"
      :sheet-conclusion-option-items="record.sheetConclusionOptionItems"
    />
  </div>
</template>

<script>
export default { name: 'EquipmentPlanTemplateDetailPanel' }
</script>

<script setup>
import { computed } from 'vue'
import DetailSectionCard from '@/components/DetailSectionCard.vue'
import {
  EQUIPMENT_PLAN_BIZ_SCOPE,
  EQUIPMENT_PLAN_SCOPE_TYPE,
  equipmentPlanScopeTypeLabel,
} from '@/mock/equipmentPlanTemplate'
import {
  equipmentMetricTypeLabel,
  equipmentMetricTypeTagColor,
} from '@/mock/equipmentMetricLibrary'
import { getEquipmentMetricFieldById } from '@/store/equipmentMetricLibraryStore'
import { resolveSpareDisplayText } from '@/store/equipmentSparePartStore'
import { sheetPassRuleLabel } from '@/utils/qcTemplateSheetPass'
import { upsertSheetConclusionField } from '@/utils/qcConclusionField'
import QcTemplateFillPreview from '@/views/quality/components/QcTemplateFillPreview.vue'

const props = defineProps({
  record: { type: Object, default: null },
  activeTab: { type: String, default: 'detail' },
  tableScrollY: { type: [Number, String], default: 420 },
})

const resolvedTab = computed(() => (props.activeTab === 'fill' ? 'fill' : 'detail'))

const fieldList = computed(() =>
  (props.record?.fields || []).map((f) => {
    const { children, ...rest } = f || {}
    let row = {
      ...rest,
      childFields: Array.isArray(children)
        ? children
        : Array.isArray(f?.childFields)
          ? f.childFields
          : [],
    }
    // 旧快照缺保养字段时，按指标库回填展示
    if (props.record?.bizScope === EQUIPMENT_PLAN_BIZ_SCOPE.MAINTAIN && row.libraryFieldId) {
      const lib = getEquipmentMetricFieldById(row.libraryFieldId)
      if (lib) {
        row = {
          ...row,
          maintainType: row.maintainType || lib.maintainType || '',
          hours: row.hours != null && row.hours !== '' ? row.hours : lib.hours,
          sparePartIds:
            Array.isArray(row.sparePartIds) && row.sparePartIds.length
              ? row.sparePartIds
              : lib.sparePartIds || [],
          spare: row.spare || lib.spare || '',
          standardText: row.standardText || row.standard || lib.standardText || '',
        }
      }
    }
    return row
  }),
)

const showSheetPass = computed(() => props.record?.bizScope !== EQUIPMENT_PLAN_BIZ_SCOPE.MAINTAIN)

const fieldsTitle = computed(() =>
  props.record?.bizScope === EQUIPMENT_PLAN_BIZ_SCOPE.MAINTAIN ? '保养项目' : '方案项目',
)

const sheetRuleText = computed(() => {
  const raw = sheetPassRuleLabel(props.record?.sheetPassRule) || '—'
  return String(raw)
    .replace(/质检通过/g, '正常')
    .replace(/质检/g, '')
})

const scopeObjectsText = computed(() => {
  const row = props.record
  if (!row || row.scopeType === EQUIPMENT_PLAN_SCOPE_TYPE.GLOBAL) return ''
  const objs = Array.isArray(row.objects) ? row.objects : []
  const labels = objs.map((o) => o.label || o.value).filter(Boolean)
  if (labels.length) return labels.join('、')
  return row.category || ''
})

const conclusionText = computed(() => {
  if (!showSheetPass.value) return ''
  const items = props.record?.sheetConclusionOptionItems || []
  if (!items.length) return ''
  return items.map((it) => `${it.label || it.value || '—'}→${it.result || '—'}`).join('；')
})

const isMaintainPlan = computed(() => props.record?.bizScope === EQUIPMENT_PLAN_BIZ_SCOPE.MAINTAIN)

const fieldColumns = computed(() => {
  // 保养方案：列与指标库「保养指标」表单对齐
  if (isMaintainPlan.value) {
    return [
      { title: '#', key: 'index', width: 48, align: 'center' },
      { title: '编码', dataIndex: 'code', width: 110 },
      { title: '保养项目', dataIndex: 'name', width: 160, ellipsis: true },
      { title: '保养类型', dataIndex: 'maintainType', width: 110 },
      { title: '标准工时(h)', key: 'hours', width: 110, align: 'right' },
      { title: '备件需求', key: 'spare', width: 140, ellipsis: true },
      { title: '保养内容', key: 'content', width: 220, ellipsis: true },
    ]
  }
  const cols = [
    { title: '#', key: 'index', width: 48, align: 'center' },
    { title: '编码', dataIndex: 'code', width: 120 },
    { title: '名称', dataIndex: 'name', width: 160, ellipsis: true },
    { title: '类型', key: 'type', width: 140 },
    { title: '必填', key: 'required', width: 80, align: 'center' },
    { title: '合格标准', key: 'standard', width: 160, ellipsis: true },
  ]
  if (showSheetPass.value) {
    cols.push({ title: '关键项', key: 'keyForSheetPass', width: 72, align: 'center' })
  }
  return cols
})

function formatHours(v) {
  if (v == null || v === '') return '—'
  const n = Number(v)
  return Number.isFinite(n) ? String(n) : '—'
}

function spareText(row) {
  const snap = String(row?.spare || '').trim()
  if (snap) return snap
  const fromIds = resolveSpareDisplayText(row?.sparePartIds || [], '')
  return fromIds || '—'
}

const childColumns = [
  { title: '#', key: 'index', width: 48, align: 'center' },
  { title: '编码', dataIndex: 'code', width: 120 },
  { title: '名称', dataIndex: 'name', width: 140, ellipsis: true },
  { title: '类型', key: 'type', width: 100 },
  { title: '必填', key: 'required', width: 80, align: 'center' },
  { title: '合格标准', key: 'standard', ellipsis: true },
]

const fieldTableScrollX = computed(() =>
  fieldColumns.value.reduce((sum, col) => sum + (Number(col.width) || 120), 0),
)

function isCompositeRow(row) {
  return row?.type === 'composite' && Array.isArray(row.childFields) && row.childFields.length > 0
}

const fieldExpandable = computed(() => ({
  rowExpandable: (row) => isCompositeRow(row),
}))

const fieldsForFill = computed(() => {
  const list = (props.record?.fields || []).map((f) => ({
    ...f,
    options: f.options ? [...f.options] : [],
    optionItems: f.optionItems ? f.optionItems.map((o) => ({ ...o })) : undefined,
    children: Array.isArray(f.children) ? f.children.map((c) => ({ ...c })) : f.children,
  }))
  if (!showSheetPass.value) return list
  return upsertSheetConclusionField(list, props.record?.sheetConclusionOptionItems)
})
</script>

<style lang="less" scoped>
.eq-plan-detail-panel {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.section-hint {
  font-size: 12px;
  font-weight: 400;
  color: rgba(0, 0, 0, 0.45);
  margin-left: 8px;
}

.basic-info {
  .info-label {
    color: #4e5969;
    font-size: 14px;
    line-height: 22px;
    white-space: nowrap;
  }
  .info-value {
    color: #1f2329;
    font-size: 14px;
    line-height: 22px;
    word-break: break-all;
  }
}

.field-table {
  :deep(.ant-table-thead > tr > th) {
    background: #fafafa;
    font-weight: 500;
    white-space: nowrap;
  }

  :deep(.ant-table-tbody > tr > td) {
    vertical-align: middle;
  }

  :deep(.ant-table-expanded-row > td) {
    background: #fafafa;
  }

  .expand-icon-placeholder {
    display: inline-block;
    width: 17px;
    height: 17px;
    visibility: hidden;
  }
}

.child-expand-wrap {
  padding: 4px 8px 8px 24px;
}

.child-expand-title {
  margin-bottom: 8px;
  font-size: 13px;
  font-weight: 500;
  color: rgba(0, 0, 0, 0.65);
}
</style>
