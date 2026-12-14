<template>
  <FormCreateShell page-mode :title="pageTitle" @cancel="goBack">
    <template #footer>
      <a-button @click="goBack">取消</a-button>
      <a-button
        type="primary"
        :loading="saving"
        :disabled="!line || alreadyDone"
        @click="handleSubmit"
      >
        提交
      </a-button>
    </template>

    <a-skeleton v-if="loading" active :paragraph="{ rows: 8 }" />
    <a-result v-else-if="!line" status="warning" title="明细不存在或已删除">
      <template #extra>
        <a-button type="primary" @click="goBack">返回列表</a-button>
      </template>
    </a-result>
    <template v-else>
      <div class="section-card">
        <div class="section-title">基本信息</div>
        <div class="basic-panel">
          <a-row :gutter="[24, 8]">
            <a-col :span="8">
              <span class="info-label">工单号：</span>
              <span class="info-value">{{ line.orderNo || '—' }}</span>
            </a-col>
            <a-col :span="8">
              <span class="info-label">设备：</span>
              <span class="info-value">{{ line.deviceCode }} {{ line.deviceName }}</span>
            </a-col>
            <a-col :span="8">
              <span class="info-label">方案：</span>
              <span class="info-value">{{ line.planName || '—' }}</span>
            </a-col>
            <a-col :span="8">
              <span class="info-label">计划日期：</span>
              <span class="info-value">{{ line.planDate || '—' }}</span>
            </a-col>
            <a-col :span="8">
              <span class="info-label">保养类型：</span>
              <span class="info-value">{{ line.maintainType || '—' }}</span>
            </a-col>
            <a-col :span="8">
              <span class="info-label">派工：</span>
              <span class="info-value">{{ assignHint || '—' }}</span>
            </a-col>
            <a-col :span="8">
              <span class="info-label">执行状态：</span>
              <a-tag :color="lineStatusColor(line.status)">{{
                displayLineStatus(line.status)
              }}</a-tag>
            </a-col>
          </a-row>
        </div>
      </div>

      <div v-if="alreadyDone" class="section-card">
        <a-alert type="info" show-icon message="该明细已执行，仅可查看结果" />
        <div class="line-sheet-section">
          <div class="line-sheet-title">保养项目</div>
          <div v-if="displayItems.length" class="inspect-fields-grid result-grid">
            <div
              v-for="item in displayItems"
              :key="item.id || item.name"
              class="inspect-field-card"
              :class="{ 'is-pass': item.done, 'is-pending': !item.done }"
            >
              <div class="inspect-field-head">
                <div class="inspect-field-title">{{ item.name }}</div>
                <a-tag :color="item.done ? 'success' : 'default'" class="judge-tag">
                  {{ item.done ? '已完成' : '未完成' }}
                </a-tag>
              </div>
              <div class="item-meta-rows">
                <div class="item-meta">
                  <span class="meta-k">保养类型：</span>
                  <span class="meta-v">{{ item.maintainType || '—' }}</span>
                </div>
                <div class="item-meta">
                  <span class="meta-k">标准工时：</span>
                  <span class="meta-v">{{ formatHours(item.hours) }}</span>
                </div>
                <div class="item-meta">
                  <span class="meta-k">备件需求：</span>
                  <span class="meta-v">{{ spareText(item) }}</span>
                </div>
                <div class="item-meta item-meta-block">
                  <span class="meta-k">保养内容：</span>
                  <span class="meta-v">{{ item.standardText || '—' }}</span>
                </div>
              </div>
            </div>
          </div>
          <div v-else class="muted">无保养项目</div>
        </div>
        <div v-if="line.sheetConclusion || line.abnormalDesc" class="result-remark">
          保养结论：{{ line.sheetConclusion || '—' }}
        </div>
        <div v-if="line.abnormalDesc" class="result-remark">异常现状：{{ line.abnormalDesc }}</div>
        <div v-if="line.remark" class="result-remark">备注：{{ line.remark }}</div>
        <div v-if="line.repairOrderNo" class="result-remark">
          维修工单：{{ line.repairOrderNo }}
        </div>
      </div>

      <div v-else class="section-card">
        <div class="section-title">填写保养结果</div>

        <div class="fill-meta">
          <div class="meta-row">
            <span class="meta-label required">执行人</span>
            <WorkOrderOwnerSelect
              v-model="executors"
              multiple
              size="small"
              class="meta-control-owner"
              placeholder="默认带出任务派工对象，可多选"
            />
          </div>
          <div class="meta-row meta-remark">
            <span class="meta-label">整体备注</span>
            <a-textarea
              v-model:value="remark"
              :rows="2"
              size="small"
              class="meta-control meta-control-textarea"
              allow-clear
              placeholder="选填"
            />
          </div>
        </div>

        <div class="line-sheet-section">
          <div class="line-sheet-title">保养项目</div>
          <div v-if="displayItems.length" class="inspect-fields-grid">
            <div
              v-for="item in displayItems"
              :key="item.id"
              class="inspect-field-card"
              :class="{ 'is-pass': doneMap[item.id], 'is-pending': !doneMap[item.id] }"
            >
              <div class="inspect-field-head">
                <div class="inspect-field-title">{{ item.name }}</div>
                <a-checkbox v-model:checked="doneMap[item.id]">完成</a-checkbox>
              </div>
              <div class="item-meta-rows">
                <div class="item-meta">
                  <span class="meta-k">保养类型：</span>
                  <span class="meta-v">{{ item.maintainType || '—' }}</span>
                </div>
                <div class="item-meta">
                  <span class="meta-k">标准工时：</span>
                  <span class="meta-v">{{ formatHours(item.hours) }}</span>
                </div>
                <div class="item-meta">
                  <span class="meta-k">备件需求：</span>
                  <span class="meta-v">{{ spareText(item) }}</span>
                </div>
                <div class="item-meta item-meta-block">
                  <span class="meta-k">保养内容：</span>
                  <span class="meta-v">{{ item.standardText || '—' }}</span>
                </div>
              </div>
            </div>
          </div>
          <div v-else class="muted">该方案未配置保养项目</div>
        </div>

        <div class="fault-box">
          <div class="result-title">保养结果</div>
          <a-radio-group v-model:value="foundAbnormal">
            <a-radio :value="false">保养完成</a-radio>
            <a-radio :value="true">发现异常</a-radio>
          </a-radio-group>
          <template v-if="foundAbnormal">
            <div class="fault-hint">请选择异常处置（可不转维修）</div>
            <a-radio-group v-model:value="abnormalDisposition">
              <a-radio value="handled">异常-已现场处理</a-radio>
              <a-radio value="watch">异常-观察跟进</a-radio>
              <a-radio value="repair">异常-转维修</a-radio>
            </a-radio-group>
            <a-textarea
              v-model:value="faultDesc"
              :rows="2"
              size="small"
              :placeholder="
                abnormalDisposition === 'repair'
                  ? '请描述异常现状（必填）'
                  : '请描述异常现象（选填）'
              "
              class="fault-desc"
            />
          </template>
        </div>
      </div>
    </template>
  </FormCreateShell>
</template>

<script>
export default { name: 'MaintainOrderExecuteView' }
</script>

<script setup>
import { computed, reactive, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { message } from 'ant-design-vue'
import FormCreateShell from '@/components/FormCreateShell.vue'
import { useFormCreatePage } from '@/composables/useFormCreatePage'
import {
  MAINTAIN_ORDER_STATUS,
  MAINTAIN_SHEET_CONCLUSION,
  SCHEDULE_ASSIGN_TYPE,
  displayMaintainLineStatus,
} from '@/mock/equipmentSeed'
import { getEmployeeGroupById } from '@/store/employeeGroupStore'
import {
  getEquipmentMetricFieldById,
  listEquipmentMetricFields,
} from '@/store/equipmentMetricLibraryStore'
import {
  equipmentState,
  executeMaintainOrder,
  getMaintainOrderLineById,
} from '@/store/equipmentStore'
import { resolveSpareDisplayText } from '@/store/equipmentSparePartStore'
import WorkOrderOwnerSelect from '@/views/production/components/WorkOrderOwnerSelect.vue'

const route = useRoute()
const listPath = '/equipment/maintain-orders'
const { goBack } = useFormCreatePage(listPath)

const loading = ref(true)
const saving = ref(false)
const line = ref(null)
const executors = ref([])
const remark = ref('')
const foundAbnormal = ref(false)
const abnormalDisposition = ref('handled')
const faultDesc = ref('')
const items = ref([])
const doneMap = reactive({})

const pageTitle = computed(() => {
  if (alreadyDone.value) return '查看保养'
  return '执行保养'
})

const alreadyDone = computed(() => {
  const s = line.value?.status
  return s === MAINTAIN_ORDER_STATUS.DONE || s === MAINTAIN_ORDER_STATUS.ABNORMAL
})

/** 执行/查看：补全指标库配置字段（兼容旧工单仅存 name） */
const displayItems = computed(() =>
  (items.value.length ? items.value : line.value?.items || []).map((it) => enrichMaintainItem(it)),
)

const assignHint = computed(() => {
  const order = line.value?._order
  if (!order && !line.value) return ''
  const assignType = order?.assignType || line.value?.assignType
  const groupName = order?.groupName || line.value?.groupName
  const executor = order?.executor || line.value?.executor
  if (assignType === SCHEDULE_ASSIGN_TYPE.GROUP) {
    return groupName ? `班组：${groupName}` : '班组'
  }
  if (assignType === SCHEDULE_ASSIGN_TYPE.DEVICE_OWNER) {
    return executor ? `设备负责人：${executor}` : '设备负责人'
  }
  return executor ? `人员：${executor}` : ''
})

function splitNames(text) {
  return String(text || '')
    .split(/[,，、;；]+/)
    .map((s) => s.trim())
    .filter(Boolean)
}

function defaultExecutors(row) {
  if (!row) return []
  const order = row._order || {}
  if (
    order.assignType === SCHEDULE_ASSIGN_TYPE.GROUP ||
    row.assignType === SCHEDULE_ASSIGN_TYPE.GROUP
  ) {
    const groupId = order.groupId || row.groupId
    const group = groupId ? getEmployeeGroupById(groupId) : null
    const workers = (group?.workers || []).map((w) => w.name).filter(Boolean)
    if (workers.length) return workers
  }
  if (row.executor) return splitNames(row.executor)
  if (order.executor) return splitNames(order.executor)
  return []
}

function enrichMaintainItem(it = {}) {
  const libId = it.libraryFieldId || it.id
  const name = String(it.name || '').trim()
  let lib = libId ? getEquipmentMetricFieldById(libId) : null
  if (!lib && name) {
    lib = listEquipmentMetricFields({ name }).find((f) => f.name === name) || null
  }
  const legacy =
    (equipmentState.maintainItems || []).find(
      (m) => (libId && m.id === libId) || (name && m.name === name),
    ) || null
  const src = lib || legacy || {}
  return {
    ...it,
    maintainType: it.maintainType || src.maintainType || '',
    hours: it.hours != null && it.hours !== '' ? it.hours : (src.hours ?? null),
    sparePartIds:
      Array.isArray(it.sparePartIds) && it.sparePartIds.length
        ? it.sparePartIds
        : src.sparePartIds || [],
    spare: it.spare || src.spare || '',
    standardText:
      it.standardText || it.standard || it.content || src.standardText || src.content || '',
  }
}

function formatHours(v) {
  if (v == null || v === '') return '—'
  const n = Number(v)
  return Number.isFinite(n) ? `${n} h` : '—'
}

function spareText(item) {
  const snap = String(item?.spare || '').trim()
  if (snap) return snap
  return resolveSpareDisplayText(item?.sparePartIds || [], '') || '—'
}

function displayLineStatus(status) {
  return displayMaintainLineStatus(status)
}

function lineStatusColor(status) {
  const shown = displayMaintainLineStatus(status)
  if (shown === MAINTAIN_ORDER_STATUS.DONE) return 'success'
  if (status === MAINTAIN_ORDER_STATUS.OVERDUE) return 'warning'
  return 'processing'
}

function loadLine() {
  loading.value = true
  try {
    void equipmentState.maintainOrders.length
    const id = String(route.params.lineId || '').trim()
    const meta = id ? getMaintainOrderLineById(id) : null
    if (!meta) {
      line.value = null
      return
    }
    const order = meta._order || {}
    line.value = {
      ...meta,
      orderNo: meta.orderNo || order.orderNo,
      planDate: meta.planDate || order.planDate,
      assignType: order.assignType,
      groupId: order.groupId,
      groupName: order.groupName,
      executor: meta.executor || order.executor,
    }
    executors.value = defaultExecutors(line.value)
    remark.value = meta.remark || ''
    foundAbnormal.value = false
    abnormalDisposition.value = 'handled'
    faultDesc.value = ''
    items.value = (meta.items || []).map((it) => ({ ...it }))
    Object.keys(doneMap).forEach((k) => delete doneMap[k])
    items.value.forEach((it) => {
      doneMap[it.id] = alreadyDone.value ? !!it.done : true
    })
  } finally {
    loading.value = false
  }
}

watch(
  () => [route.params.lineId, equipmentState.maintainOrders.length],
  () => loadLine(),
  { immediate: true },
)

async function handleSubmit() {
  if (!line.value || alreadyDone.value) return
  const names = (executors.value || []).map((n) => String(n || '').trim()).filter(Boolean)
  if (!names.length) {
    message.warning('请选择执行人')
    return
  }
  const sheetConclusion = !foundAbnormal.value
    ? MAINTAIN_SHEET_CONCLUSION.DONE
    : abnormalDisposition.value === 'watch'
      ? MAINTAIN_SHEET_CONCLUSION.WATCH
      : abnormalDisposition.value === 'repair'
        ? MAINTAIN_SHEET_CONCLUSION.REPAIR
        : MAINTAIN_SHEET_CONCLUSION.HANDLED
  if (
    sheetConclusion === MAINTAIN_SHEET_CONCLUSION.REPAIR &&
    !String(faultDesc.value || '').trim()
  ) {
    message.warning('异常-转维修时请填写异常现状')
    return
  }
  saving.value = true
  try {
    const res = executeMaintainOrder(line.value.id, {
      executor: names.join('、'),
      remark: remark.value,
      doneMap: { ...doneMap },
      sheetConclusion,
      faultDesc: foundAbnormal.value ? faultDesc.value : '',
    })
    if (!res.ok) {
      message.warning(res.message || '提交失败')
      return
    }
    const parts = ['保养已提交']
    if (res.repair) parts.push(`已生成维修单 ${res.repair.orderNo}`)
    message.success(parts.join('；'))
    goBack()
  } finally {
    saving.value = false
  }
}
</script>

<style scoped lang="less">
.section-card {
  background: #fff;
  border: 1px solid #f0f0f0;
  border-radius: 8px;
  padding: 12px 16px;
  margin-bottom: 8px;
}
.section-title {
  font-size: 16px;
  font-weight: 600;
  margin-bottom: 8px;
  color: #1f2329;
}
.basic-panel {
  padding: 12px 16px;
  border: 1px solid #e5e6eb;
  border-radius: 8px;
  .info-label {
    color: #4e5969;
  }
  .info-value {
    color: #1f2329;
  }
}
.fill-meta {
  margin-bottom: 16px;
  padding-bottom: 12px;
  border-bottom: 1px dashed #e5e6eb;
}
.meta-row {
  display: flex;
  align-items: flex-start;
  gap: 12px;
  margin-bottom: 12px;
  &:last-child {
    margin-bottom: 0;
  }
}
.meta-label {
  flex: 0 0 88px;
  align-self: flex-start;
  line-height: 32px;
  color: #4e5969;
  font-size: 14px;
  text-align: right;
  &.required::before {
    content: '*';
    color: #ff4d4f;
    margin-right: 4px;
  }
}
.meta-remark .meta-label {
  /* 与备注框顶端对齐（非垂直居中） */
  line-height: 22px;
  padding-top: 5px;
}
.meta-control-owner {
  width: 360px;
  max-width: 100%;
}
.meta-control {
  flex: 1;
  min-width: 0;
}
.meta-control-textarea {
  flex: 1;
  min-width: 0;
  width: 100%;
  align-self: flex-start;
}
.meta-control-textarea :deep(textarea) {
  resize: vertical;
  max-height: none !important;
}
.line-sheet-section {
  margin-top: 12px;
}
.line-sheet-title {
  margin-bottom: 8px;
  font-size: 14px;
  font-weight: 600;
  color: #1f2329;
  padding-left: 8px;
  border-left: 3px solid #1677ff;
  line-height: 1.2;
}
.inspect-fields-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}
@media (max-width: 720px) {
  .inspect-fields-grid {
    grid-template-columns: 1fr;
  }
}
.inspect-field-card {
  padding: 12px 14px;
  background: #fafbfc;
  border: 1px solid #f0f0f0;
  border-radius: 8px;
  transition:
    border-color 0.2s,
    background 0.2s;
}
.inspect-field-card.is-pass {
  border-color: #b7eb8f;
  background: #f6ffed;
}
.inspect-field-card.is-pending {
  border-color: #e5e6eb;
  background: #fafbfc;
}
.inspect-field-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.inspect-field-title {
  font-size: 13px;
  font-weight: 600;
  color: rgba(0, 0, 0, 0.88);
  line-height: 22px;
}
.item-meta-rows {
  margin-top: 8px;
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.item-meta {
  display: flex;
  gap: 4px;
  font-size: 12px;
  line-height: 1.5;
}
.item-meta-block {
  flex-direction: column;
  gap: 2px;
}
.meta-k {
  flex-shrink: 0;
  color: #86909c;
}
.meta-v {
  color: #4e5969;
  word-break: break-word;
}
.judge-tag {
  margin: 0;
}
.muted {
  color: #c9cdd4;
  font-size: 13px;
}
.result-grid {
  margin-top: 4px;
}
.result-remark {
  margin-top: 12px;
  font-size: 13px;
  color: #4e5969;
}
.fault-box {
  margin-top: 16px;
  padding: 12px;
  background: #fff;
  border: 1px solid #e5e6eb;
  border-radius: 8px;
}
.result-title {
  margin-bottom: 8px;
  font-size: 14px;
  font-weight: 600;
  color: #1f2329;
}
.fault-box :deep(.ant-radio-wrapper) {
  margin-inline-end: 16px;
  margin-bottom: 4px;
}
.fault-hint {
  margin-top: 4px;
  font-size: 12px;
  color: #8c8c8c;
}
.fault-desc {
  margin-top: 8px;
  width: 100%;
}
</style>
