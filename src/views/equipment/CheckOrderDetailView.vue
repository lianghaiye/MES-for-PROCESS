<template>
  <div class="eq-check-order-detail-page">
    <a-spin :spinning="loading">
      <a-result v-if="!loading && !order" status="warning" title="工单不存在或已删除">
        <template #extra>
          <a-button type="primary" @click="handleBack">返回列表</a-button>
        </template>
      </a-result>
      <template v-else-if="order">
        <div class="detail-sticky-bar">
          <div class="page-header">
            <div class="header-left">
              <a-button type="text" size="small" class="back-btn" @click="handleBack">
                <ArrowLeftOutlined />
              </a-button>
              <span class="order-no">{{ order.orderNo || order.taskNo || '—' }}</span>
              <a-tag :color="orderStatusColor(order.status)">
                {{ displayEquipmentOrderStatus(order.status) }}
              </a-tag>
              <a-tag :color="isPatrol ? 'cyan' : 'blue'">{{ bizLabel }}</a-tag>
            </div>
            <a-space :size="8">
              <a-button v-if="canEditHeader" type="primary" size="small" @click="editOpen = true">
                编辑
              </a-button>
              <a-button v-if="canVoidOrder" danger size="small" @click="handleVoidOrder">
                整单作废
              </a-button>
              <a-button size="small" @click="handleBack">返回列表</a-button>
            </a-space>
          </div>
          <div class="detail-tabs-wrap">
            <a-tabs
              v-model:active-key="activeTab"
              class="detail-tabs detail-tabs-pill detail-tabs-pill--nav-only"
            >
              <a-tab-pane key="overview" tab="概览" />
              <a-tab-pane v-if="isPatrol" key="route" :tab="`路线执行 (${lines.length})`" />
              <a-tab-pane key="logs" :tab="`操作日志 (${operationLogCount})`" />
            </a-tabs>
          </div>
        </div>

        <!-- 概览：基本信息；巡检时下方为路线站点巡视；点检为设备明细 -->
        <template v-if="activeTab === 'overview'">
          <DetailSectionCard title="基本信息">
            <div class="basic-section">
              <div class="meta-bar">
                <div v-for="item in metaItems" :key="item.key" class="meta-item">
                  <span class="field-label">{{ item.label }}</span>
                  <span class="field-value" :title="item.value">{{ item.value }}</span>
                </div>
              </div>
              <div class="info-grid">
                <div
                  v-for="field in basicFields"
                  :key="field.key"
                  class="info-item"
                  :class="{ 'info-item-full': field.fullRow }"
                >
                  <span class="field-label">{{ field.label }}</span>
                  <span class="field-value" :title="field.value">{{ field.value }}</span>
                </div>
              </div>
            </div>
          </DetailSectionCard>

          <!-- 巡检概览：路线 + 站点巡视时间线 -->
          <template v-if="isPatrol">
            <DetailSectionCard title="路线信息">
              <div class="basic-section">
                <div class="info-grid">
                  <div class="info-item">
                    <span class="field-label">路线编码</span>
                    <span class="field-value">{{ display(routeInfo?.code) }}</span>
                  </div>
                  <div class="info-item">
                    <span class="field-label">路线名称</span>
                    <span class="field-value">
                      {{ display(routeInfo?.name || order.routeName) }}
                    </span>
                  </div>
                  <div class="info-item">
                    <span class="field-label">所属车间</span>
                    <span class="field-value">{{ display(routeInfo?.workshop) }}</span>
                  </div>
                  <div class="info-item">
                    <span class="field-label">站点数</span>
                    <span class="field-value">{{ lines.length }}</span>
                  </div>
                  <div class="info-item">
                    <span class="field-label">执行进度</span>
                    <span class="field-value">
                      {{ routeProgress.done }} / {{ routeProgress.total }} 已巡视
                    </span>
                  </div>
                  <div class="info-item">
                    <span class="field-label">路线备注</span>
                    <span class="field-value">{{ display(routeInfo?.remark) }}</span>
                  </div>
                </div>
              </div>
            </DetailSectionCard>

            <DetailSectionCard title="站点巡视情况">
              <div class="route-timeline">
                <div
                  v-for="(stop, idx) in routeStopCards"
                  :key="stop.id"
                  class="timeline-item"
                  :class="stop.tone"
                >
                  <div class="timeline-rail">
                    <span class="timeline-dot">{{ stop.seq || idx + 1 }}</span>
                    <span v-if="idx < routeStopCards.length - 1" class="timeline-line" />
                  </div>
                  <div class="timeline-card">
                    <div class="timeline-card-head">
                      <div class="timeline-device">
                        <span class="device-code">{{ stop.deviceCode || '—' }}</span>
                        <span class="device-name">{{ stop.deviceName || '' }}</span>
                      </div>
                      <a-space :size="6" wrap>
                        <a-button
                          v-if="canExecuteLine(stop.line)"
                          type="primary"
                          size="small"
                          @click="openExecute(stop.line)"
                        >
                          执行
                        </a-button>
                        <a-tag :color="stop.requireCheckItems ? 'blue' : 'default'">
                          {{ stop.requireCheckItems ? '填表' : '打卡' }}
                        </a-tag>
                        <a-tag v-if="stop.requireScan !== false" color="processing">需扫码</a-tag>
                        <a-tag :color="lineStatusColor(stop.status)">
                          {{ displayCheckLineExecStatus(stop.status) }}
                        </a-tag>
                        <a-tag
                          v-if="stop.conclusion !== '—'"
                          :color="conclusionColor(stop.conclusion)"
                        >
                          {{ stop.conclusion }}
                        </a-tag>
                      </a-space>
                    </div>
                    <div class="timeline-meta">
                      <span>执行人：{{ display(stop.executor) }}</span>
                      <span>执行时间：{{ display(stop.executedAt) }}</span>
                      <span>方案：{{ display(stop.standardName) }}</span>
                    </div>
                    <div v-if="stop.abnormalNames" class="timeline-abnormal">
                      异常项：{{ stop.abnormalNames }}
                    </div>
                    <div
                      v-if="stop.dispositionText && stop.dispositionText !== '—'"
                      class="timeline-disp"
                    >
                      处置：{{ stop.dispositionText }}
                      <template v-if="stop.repairNo !== '—'">
                        · 维修单
                        <a-button
                          type="link"
                          size="small"
                          class="link-btn"
                          @click="openRepair(stop.line)"
                        >
                          {{ stop.repairNo }}
                        </a-button>
                      </template>
                    </div>
                    <div v-if="stop.itemSummaries.length" class="timeline-items">
                      <div
                        v-for="it in stop.itemSummaries"
                        :key="it.key"
                        class="timeline-item-pill"
                        :class="it.tone"
                      >
                        <span class="pill-name">{{ it.name }}</span>
                        <span class="pill-result">{{ it.conclusion }}</span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </DetailSectionCard>
          </template>

          <!-- 点检：设备明细仍在概览 -->
          <template v-else>
            <DetailSectionCard
              v-for="(line, idx) in lines"
              :key="`insp-${line.id}`"
              :title="lineSectionTitle(line, idx)"
            >
              <div class="line-summary">
                <a-space :size="8" wrap>
                  <a-tag :color="lineStatusColor(line.status)">
                    {{ displayCheckLineExecStatus(line.status) }}
                  </a-tag>
                  <a-tag
                    v-if="sheetConclusionOf(line) !== '—'"
                    :color="conclusionColor(sheetConclusionOf(line))"
                  >
                    {{ sheetConclusionOf(line) }}
                  </a-tag>
                  <span class="muted">方案：{{ display(line.standardName) }}</span>
                  <span class="muted">执行人：{{ display(line.executor) }}</span>
                  <span class="muted">执行时间：{{ display(line.executedAt) }}</span>
                </a-space>
              </div>

              <div
                v-if="line.status !== INSPECTION_TASK_STATUS.PENDING"
                class="conclusion-panel"
                :class="conclusionPanelClass(line)"
              >
                <div class="conclusion-main">
                  <div class="conclusion-title">整单结论</div>
                  <a-tag :color="conclusionColor(sheetConclusionOf(line))" class="conclusion-tag">
                    {{ sheetConclusionOf(line) }}
                  </a-tag>
                  <span class="conclusion-hint">按检查项结论自动汇总</span>
                </div>
                <div class="conclusion-grid">
                  <div class="conclusion-row">
                    <span class="c-label">异常处置</span>
                    <span class="c-value">{{ dispositionText(line) }}</span>
                  </div>
                  <div class="conclusion-row">
                    <span class="c-label">影响生产</span>
                    <span class="c-value">{{ line.affectProduction ? '是' : '否' }}</span>
                  </div>
                  <div class="conclusion-row">
                    <span class="c-label">严重异常</span>
                    <span class="c-value">{{ line.severeAbnormal ? '是' : '否' }}</span>
                  </div>
                  <div class="conclusion-row">
                    <span class="c-label">维修工单</span>
                    <span class="c-value">
                      <template v-if="repairInfo(line).no === '—'">—</template>
                      <a-button
                        v-else
                        type="link"
                        size="small"
                        class="link-btn"
                        @click="openRepair(line)"
                      >
                        {{ repairInfo(line).no }}
                      </a-button>
                    </span>
                  </div>
                </div>
              </div>

              <div class="items-block-title">检查项明细</div>
              <div v-if="lineItemRows(line).length" class="inspect-fields-grid">
                <div
                  v-for="item in lineItemRows(line)"
                  :key="item.key"
                  class="inspect-field-card"
                  :class="itemCardClass(item)"
                >
                  <div class="inspect-field-head">
                    <div class="inspect-field-title">
                      <span v-if="item.required !== false" class="req">*</span>
                      {{ item.name }}
                    </div>
                    <a-tag :color="itemConclusionColor(item)">
                      {{ itemConclusionText(item) }}
                    </a-tag>
                  </div>
                  <div class="inspect-field-standard">
                    合格标准：{{ item.standard || '未设置（仅记录实测值）' }}
                  </div>
                  <div class="result-meta">
                    <span>
                      实测：{{
                        item.value != null && String(item.value).trim() !== '' ? item.value : '—'
                      }}
                    </span>
                    <span v-if="item.optionValue">选项：{{ item.optionValue }}</span>
                    <span>说明：{{ display(item.note) }}</span>
                  </div>
                </div>
              </div>
              <a-empty v-else description="暂无检查项" :image="Empty.PRESENTED_IMAGE_SIMPLE" />
            </DetailSectionCard>
          </template>
        </template>

        <!-- 巡检 · 路线执行：各站检查项 / 结论 / 处置明细 -->
        <template v-if="isPatrol && activeTab === 'route'">
          <DetailSectionCard
            v-for="(line, idx) in lines"
            :key="line.id"
            :title="lineSectionTitle(line, idx)"
          >
            <template #actions>
              <a-button
                v-if="canExecuteLine(line)"
                type="primary"
                size="small"
                @click="openExecute(line)"
              >
                执行
              </a-button>
            </template>
            <div class="line-summary">
              <a-space :size="8" wrap>
                <a-tag :color="lineStatusColor(line.status)">
                  {{ displayCheckLineExecStatus(line.status) }}
                </a-tag>
                <a-tag
                  v-if="sheetConclusionOf(line) !== '—'"
                  :color="conclusionColor(sheetConclusionOf(line))"
                >
                  {{ sheetConclusionOf(line) }}
                </a-tag>
                <a-tag v-if="line.routeId" :color="line.requireCheckItems ? 'blue' : 'default'">
                  {{ line.requireCheckItems ? '必填检查项·填表' : '打卡型' }}
                </a-tag>
                <span class="muted">方案：{{ display(line.standardName) }}</span>
                <span class="muted">执行人：{{ display(line.executor) }}</span>
                <span class="muted">执行时间：{{ display(line.executedAt) }}</span>
              </a-space>
            </div>

            <div
              v-if="line.status !== INSPECTION_TASK_STATUS.PENDING"
              class="conclusion-panel"
              :class="conclusionPanelClass(line)"
            >
              <div class="conclusion-main">
                <div class="conclusion-title">整单结论</div>
                <a-tag :color="conclusionColor(sheetConclusionOf(line))" class="conclusion-tag">
                  {{ sheetConclusionOf(line) }}
                </a-tag>
                <span class="conclusion-hint">按检查项结论自动汇总</span>
              </div>
              <div class="conclusion-grid">
                <div class="conclusion-row">
                  <span class="c-label">异常处置</span>
                  <span class="c-value">{{ dispositionText(line) }}</span>
                </div>
                <div class="conclusion-row">
                  <span class="c-label">影响生产</span>
                  <span class="c-value">{{ line.affectProduction ? '是' : '否' }}</span>
                </div>
                <div class="conclusion-row">
                  <span class="c-label">严重异常</span>
                  <span class="c-value">{{ line.severeAbnormal ? '是' : '否' }}</span>
                </div>
                <div class="conclusion-row">
                  <span class="c-label">维修工单</span>
                  <span class="c-value">
                    <template v-if="repairInfo(line).no === '—'">—</template>
                    <a-button
                      v-else
                      type="link"
                      size="small"
                      class="link-btn"
                      @click="openRepair(line)"
                    >
                      {{ repairInfo(line).no }}
                    </a-button>
                  </span>
                </div>
              </div>
            </div>

            <template v-if="isQuickCheckinLine(line)">
              <a-alert
                v-if="!(line.results || []).length"
                type="info"
                show-icon
                message="本站为打卡型，无需填写检查项；执行时直接标记正常或登记异常。"
                style="margin-bottom: 12px"
              />
              <div v-else class="inspect-fields-grid">
                <div
                  v-for="item in line.results"
                  :key="item.itemId || item.name"
                  class="inspect-field-card"
                  :class="itemCardClass(item)"
                >
                  <div class="inspect-field-head">
                    <div class="inspect-field-title">{{ item.name || '到站确认' }}</div>
                    <a-tag :color="itemConclusionColor(item)">{{ itemConclusionText(item) }}</a-tag>
                  </div>
                  <div class="inspect-field-standard">
                    合格标准：{{ item.standard || '目视正常即可通过' }}
                  </div>
                  <div class="result-meta">
                    <span>说明：{{ display(item.note) }}</span>
                  </div>
                </div>
              </div>
            </template>

            <template v-else>
              <div class="items-block-title">检查项明细</div>
              <div v-if="lineItemRows(line).length" class="inspect-fields-grid">
                <div
                  v-for="item in lineItemRows(line)"
                  :key="item.key"
                  class="inspect-field-card"
                  :class="itemCardClass(item)"
                >
                  <div class="inspect-field-head">
                    <div class="inspect-field-title">
                      <span v-if="item.required !== false" class="req">*</span>
                      {{ item.name }}
                    </div>
                    <a-tag :color="itemConclusionColor(item)">
                      {{ itemConclusionText(item) }}
                    </a-tag>
                  </div>
                  <div class="inspect-field-standard">
                    合格标准：{{ item.standard || '未设置（仅记录实测值）' }}
                  </div>
                  <div class="result-meta">
                    <span>
                      实测：{{
                        item.value != null && String(item.value).trim() !== '' ? item.value : '—'
                      }}
                    </span>
                    <span v-if="item.optionValue">选项：{{ item.optionValue }}</span>
                    <span>说明：{{ display(item.note) }}</span>
                  </div>
                </div>
              </div>
              <a-empty v-else description="暂无检查项" :image="Empty.PRESENTED_IMAGE_SIMPLE" />
            </template>
          </DetailSectionCard>
        </template>
        <EquipmentOperationLogCard
          v-else-if="activeTab === 'logs'"
          :record="order"
          title="操作日志"
        />
      </template>
    </a-spin>

    <EquipmentOrderHeaderEditModal
      v-model:open="editOpen"
      kind="check"
      :order-id="order?.id || ''"
      @saved="onHeaderSaved"
    />
  </div>
</template>

<script>
export default { name: 'CheckOrderDetailView' }
</script>

<script setup>
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { Empty, Modal, message } from 'ant-design-vue'
import { ArrowLeftOutlined } from '@ant-design/icons-vue'
import DetailSectionCard from '@/components/DetailSectionCard.vue'
import EquipmentOperationLogCard from './components/EquipmentOperationLogCard.vue'
import { ensureEquipmentTemplateOperationLogs } from '@/utils/equipmentTemplateOperationLog'
import { useTabs } from '@/composables/useTabs'
import {
  CHECK_ITEM_CONCLUSION,
  CHECK_SHEET_CONCLUSION,
  EQUIPMENT_ORDER_STATUS,
  INSPECTION_TASK_STATUS,
  SCHEDULE_ASSIGN_TYPE,
  displayCheckLineExecStatus,
  displayEquipmentOrderStatus,
} from '@/mock/equipmentSeed'
import {
  equipmentState,
  getCheckOrderById,
  getPatrolRouteById,
  resolveStandardItems,
  voidCheckOrder,
} from '@/store/equipmentStore'
import { getEquipmentPlanTemplateById } from '@/store/equipmentPlanTemplateStore'
import EquipmentOrderHeaderEditModal from './components/EquipmentOrderHeaderEditModal.vue'

const route = useRoute()
const router = useRouter()
const { openTab, closeTab } = useTabs()

const loading = ref(true)
const order = ref(null)
const activeTab = ref('overview')
const editOpen = ref(false)
const operationLogCount = computed(() => ensureEquipmentTemplateOperationLogs(order.value).length)

const canEditHeader = computed(() => order.value?.status === EQUIPMENT_ORDER_STATUS.PENDING)
const canVoidOrder = computed(() => order.value?.status === EQUIPMENT_ORDER_STATUS.PENDING)

const bizLabel = computed(() => String(route.meta?.bizLabel || '点检'))
const isPatrol = computed(() => bizLabel.value === '巡检')
const listPath = computed(() =>
  isPatrol.value ? '/equipment/patrol-tasks' : '/equipment/inspection-tasks',
)

const lines = computed(() => {
  const list = order.value?.lines || []
  if (!isPatrol.value) return list
  return list.slice().sort((a, b) => (Number(a.routeStopSeq) || 0) - (Number(b.routeStopSeq) || 0))
})

const routeInfo = computed(() => {
  if (!isPatrol.value || !order.value) return null
  const id = order.value.routeId || lines.value[0]?.routeId
  if (id) return getPatrolRouteById(id)
  if (order.value.routeName) {
    return { name: order.value.routeName, code: '', workshop: '', remark: '' }
  }
  return null
})

const routeProgress = computed(() => {
  const total = lines.value.length
  const done = lines.value.filter((l) => l.status !== INSPECTION_TASK_STATUS.PENDING).length
  return { total, done }
})

/** 路线 Tab：站点卡片（非表格） */
const routeStopCards = computed(() => {
  const routeStops = routeInfo.value?.stops || []
  return lines.value.map((line, idx) => {
    const master =
      routeStops.find((s) => s.deviceId && s.deviceId === line.deviceId) ||
      routeStops.find((s) => Number(s.seq) === Number(line.routeStopSeq)) ||
      null
    const conclusion = sheetConclusionOf(line)
    const rows = lineItemRows(line).filter((r) => r.conclusion)
    const abnormalNames = rows
      .filter(
        (r) =>
          r.conclusion === CHECK_ITEM_CONCLUSION.ABNORMAL ||
          r.conclusion === CHECK_ITEM_CONCLUSION.WATCH,
      )
      .map((r) => r.name)
      .join('、')
    let tone = 'is-pending'
    if (line.status === INSPECTION_TASK_STATUS.ABNORMAL) tone = 'is-fail'
    else if (line.status === INSPECTION_TASK_STATUS.WATCH) tone = 'is-watch'
    else if (line.status !== INSPECTION_TASK_STATUS.PENDING) tone = 'is-done'
    return {
      id: line.id,
      line,
      seq: line.routeStopSeq || master?.seq || idx + 1,
      deviceCode: line.deviceCode || master?.deviceCode || '',
      deviceName: line.deviceName || master?.deviceName || '',
      requireCheckItems: line.requireCheckItems === true || master?.requireCheckItems === true,
      requireScan: line.requireScan !== false && master?.requireScan !== false,
      status: line.status,
      conclusion,
      executor: line.executor,
      executedAt: line.executedAt,
      standardName: line.standardName,
      abnormalNames,
      dispositionText: dispositionText(line),
      repairNo: repairInfo(line).no,
      tone,
      itemSummaries: rows.map((r) => ({
        key: r.key,
        name: r.name,
        conclusion: r.conclusion || '—',
        tone:
          r.conclusion === CHECK_ITEM_CONCLUSION.ABNORMAL
            ? 'is-fail'
            : r.conclusion === CHECK_ITEM_CONCLUSION.WATCH
              ? 'is-watch'
              : r.conclusion === CHECK_ITEM_CONCLUSION.OK
                ? 'is-pass'
                : '',
      })),
    }
  })
})

const assignText = computed(() => {
  const o = order.value
  if (!o) return '—'
  if (o.assignType === SCHEDULE_ASSIGN_TYPE.GROUP) {
    return o.groupName || o.groupId || '—'
  }
  return o.executor || '—'
})

const metaItems = computed(() => {
  const o = order.value || {}
  return [
    { key: 'creator', label: '创建人', value: display(o.creator) },
    { key: 'createdAt', label: '创建时间', value: display(o.createdAt) },
    { key: 'source', label: '来源', value: display(o.taskSource || o.source) },
  ]
})

const repairByLineId = computed(() => {
  const map = new Map()
  void equipmentState.repairOrders?.length
  ;(equipmentState.repairOrders || []).forEach((r) => {
    if (r.checkLineId) map.set(r.checkLineId, r)
  })
  return map
})

const basicFields = computed(() => {
  const o = order.value || {}
  const fields = [
    { key: 'orderNo', label: '工单号', value: display(o.orderNo || o.taskNo) },
    { key: 'planDate', label: '计划日期', value: display(o.planDate) },
    { key: 'assign', label: '派工', value: assignText.value },
    {
      key: 'progress',
      label: '进度',
      value: `${o.doneCount || 0} / ${o.lineCount || lines.value.length || 0}`,
    },
  ]
  if (isPatrol.value) {
    fields.push({
      key: 'route',
      label: '巡检路线',
      value: display(o.routeName || routeInfo.value?.name),
    })
  }
  fields.push({ key: 'remark', label: '备注', value: display(o.remark), fullRow: true })
  return fields
})

function display(v) {
  if (v == null || String(v).trim() === '') return '—'
  return String(v)
}

function resolveLinePlanItems(line) {
  const sid = line.standardId
  if (!sid) return line.items || []
  const fromPlan = getEquipmentPlanTemplateById(sid)
  if (fromPlan) return resolveStandardItems(fromPlan)
  const legacy = (equipmentState.standards || []).find((s) => s.id === sid)
  return resolveStandardItems(legacy || { id: sid, items: line.items || [] })
}

function isQuickCheckinLine(line) {
  if (!isPatrol.value) return false
  const hasRoute = !!(line.routeId || order.value?.routeId)
  return hasRoute && line.requireCheckItems !== true
}

function lineItemRows(line) {
  const results = line.results || []
  if (results.length) {
    return results.map((r, i) => ({
      key: r.itemId || `r-${i}`,
      name: r.name,
      standard: r.standard,
      required: true,
      conclusion: r.conclusion,
      value: r.value,
      optionValue: r.optionValue,
      note: r.note,
      ok: r.ok,
    }))
  }
  // 待执行：展示方案检查项（巡检仅必填站）
  if (isQuickCheckinLine(line)) return []
  return resolveLinePlanItems(line).map((it, i) => ({
    key: it.id || `p-${i}`,
    name: it.name,
    standard: it.standard || it.standardText,
    required: it.required !== false,
    conclusion: '',
    value: '',
    optionValue: '',
    note: '',
  }))
}

function sheetConclusionOf(line) {
  if (line.status === INSPECTION_TASK_STATUS.PENDING) return '—'
  if (line.sheetConclusion) return line.sheetConclusion
  const repair = repairInfo(line)
  if (line.disposition === 'repair' || repair.no !== '—') {
    if (line.affectProduction) return CHECK_SHEET_CONCLUSION.REPAIR_AFFECT
    if (line.severeAbnormal) return CHECK_SHEET_CONCLUSION.REPAIR_SEVERE
    return CHECK_SHEET_CONCLUSION.REPAIR
  }
  if (line.markAsWatch || line.disposition === 'watch') return CHECK_SHEET_CONCLUSION.WATCH
  if (line.status === INSPECTION_TASK_STATUS.ABNORMAL) return CHECK_SHEET_CONCLUSION.ABNORMAL
  if (line.status === INSPECTION_TASK_STATUS.WATCH) return CHECK_SHEET_CONCLUSION.WATCH
  if (line.status === INSPECTION_TASK_STATUS.DONE) return CHECK_SHEET_CONCLUSION.OK
  return '—'
}

function dispositionText(line) {
  if (line.status === INSPECTION_TASK_STATUS.PENDING) return '—'
  if (line.markAsWatch || line.disposition === 'watch') return '待观察（不转维修）'
  const parts = []
  if (line.disposition === 'repair' || repairInfo(line).no !== '—') {
    parts.push('生成维修工单')
  }
  if (line.affectProduction) parts.push('影响生产')
  if (line.severeAbnormal) parts.push('严重异常')
  if (parts.length) return parts.join('；')
  if (line.status === INSPECTION_TASK_STATUS.WATCH) return '待观察（不转维修）'
  if (line.status === INSPECTION_TASK_STATUS.ABNORMAL) return '异常（未转维修）'
  if (line.status === INSPECTION_TASK_STATUS.DONE) return '无需处置'
  return '—'
}

function repairInfo(line) {
  if (line.repairOrderNo) {
    return { id: line.repairOrderId || '', no: line.repairOrderNo }
  }
  const hit = repairByLineId.value.get(line.id)
  if (hit) return { id: hit.id, no: hit.orderNo || '—' }
  return { id: '', no: '—' }
}

function conclusionPanelClass(line) {
  const c = sheetConclusionOf(line)
  if (c === CHECK_SHEET_CONCLUSION.ABNORMAL || String(c).startsWith('维修')) return 'is-fail'
  if (c === CHECK_SHEET_CONCLUSION.WATCH) return 'is-watch'
  if (c === CHECK_SHEET_CONCLUSION.OK) return 'is-pass'
  return ''
}

function lineSectionTitle(line, idx) {
  const seq = line.routeStopSeq || idx + 1
  const device = `${line.deviceCode || ''} ${line.deviceName || ''}`.trim() || '设备'
  if (isPatrol.value && (line.routeId || order.value?.routeId)) {
    return `站点 ${seq} · ${device}`
  }
  return `设备明细 · ${device}`
}

function orderStatusColor(status) {
  const s = displayEquipmentOrderStatus(status)
  if (s === EQUIPMENT_ORDER_STATUS.DONE) return 'success'
  if (s === EQUIPMENT_ORDER_STATUS.PARTIAL) return 'warning'
  if (s === EQUIPMENT_ORDER_STATUS.VOIDED) return 'default'
  return 'processing'
}

function lineStatusColor(status) {
  if (displayCheckLineExecStatus(status) === '已完成') return 'success'
  if (status === INSPECTION_TASK_STATUS.ABNORMAL) return 'error'
  if (status === INSPECTION_TASK_STATUS.WATCH) return 'warning'
  return 'processing'
}

function conclusionColor(c) {
  if (c === CHECK_SHEET_CONCLUSION.ABNORMAL) return 'error'
  if (c === CHECK_SHEET_CONCLUSION.WATCH) return 'warning'
  if (c === CHECK_SHEET_CONCLUSION.OK) return 'success'
  if (String(c || '').startsWith('维修')) return 'error'
  return 'default'
}

function itemConclusionText(item) {
  if (item.conclusion) return item.conclusion
  if (item.ok === true) return CHECK_ITEM_CONCLUSION.OK
  if (item.ok === false) return CHECK_ITEM_CONCLUSION.ABNORMAL
  return '待执行'
}

function itemConclusionColor(item) {
  const t = itemConclusionText(item)
  if (t === CHECK_ITEM_CONCLUSION.ABNORMAL) return 'error'
  if (t === CHECK_ITEM_CONCLUSION.WATCH) return 'warning'
  if (t === CHECK_ITEM_CONCLUSION.OK) return 'success'
  return 'default'
}

function itemCardClass(item) {
  const t = itemConclusionText(item)
  if (t === CHECK_ITEM_CONCLUSION.ABNORMAL) return 'is-fail'
  if (t === CHECK_ITEM_CONCLUSION.WATCH) return 'is-watch'
  if (t === CHECK_ITEM_CONCLUSION.OK) return 'is-pass'
  return ''
}

function loadOrder() {
  loading.value = true
  try {
    void equipmentState.inspectionTasks?.length
    const id = String(route.params.id || '').trim()
    order.value = id ? getCheckOrderById(id) : null
    activeTab.value = 'overview'
  } finally {
    loading.value = false
  }
}

function onHeaderSaved() {
  loadOrder()
}

function handleVoidOrder() {
  if (!canVoidOrder.value || !order.value?.id) return
  const n = (order.value.lines || []).filter(
    (l) => !l.status || l.status === INSPECTION_TASK_STATUS.PENDING,
  ).length
  Modal.confirm({
    title: `作废整单${bizLabel.value}？`,
    content: `将作废本单全部待执行明细（共 ${n} 项），作废后不可再执行。`,
    okText: '作废',
    okType: 'danger',
    cancelText: '取消',
    onOk() {
      const res = voidCheckOrder(order.value.id)
      if (!res.ok) {
        message.warning(res.message || '作废失败')
        return Promise.reject()
      }
      message.success(`已整单作废（${res.voidedCount || n} 项）`)
      loadOrder()
    },
  })
}

function canExecuteLine(line) {
  if (!line) return false
  return !line.status || line.status === INSPECTION_TASK_STATUS.PENDING
}

function openExecute(line) {
  if (!canExecuteLine(line) || !line.id) return
  const path = `/equipment/patrol-tasks/execute/${line.id}`
  const device = line.deviceCode || line.deviceName || ''
  openTab(path, `执行巡检${device ? ` ${device}` : ''}`.trim())
  router.push(path)
}

function handleBack() {
  closeTab?.(route.fullPath)
  router.push(listPath.value)
}

function openRepair(line) {
  const info = repairInfo(line)
  if (info.id) {
    const path = `/equipment/repair-orders/${info.id}`
    openTab(path, `维修详情 ${info.no}`.trim())
    router.push(path)
    return
  }
  if (info.no && info.no !== '—') {
    const path = `/equipment/repair-orders?keyword=${encodeURIComponent(info.no)}`
    openTab(path, '维修工单')
    router.push(path)
  }
}

watch(
  () => [route.params.id, equipmentState.inspectionTasks?.length],
  () => loadOrder(),
  { immediate: true },
)
</script>

<style lang="less" scoped>
@label-width: 96px;

.eq-check-order-detail-page {
  margin: -12px;
  padding: 12px;
  background: var(--page-bg, #f0f2f5);
  min-height: calc(var(--vh-z, 100vh) - 112px);
  box-sizing: border-box;
  display: flex;
  flex-direction: column;

  :deep(.ant-spin-nested-loading),
  :deep(.ant-spin-container) {
    flex: 1;
    min-height: 0;
    display: flex;
    flex-direction: column;
  }
}

.detail-sticky-bar {
  flex-shrink: 0;
  position: sticky;
  top: 0;
  z-index: 30;
  margin-bottom: 8px;
  background: var(--page-bg, #f0f2f5);
}

.page-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  height: 48px;
  min-height: 48px;
  padding: 0 16px;
  box-sizing: border-box;
  background: #fff;
  border-bottom: 1px solid #f0f0f0;
}

.detail-sticky-bar .detail-tabs-wrap {
  flex-shrink: 0;
}

.header-left {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.back-btn {
  padding: 0 4px;
}

.order-no {
  font-size: 16px;
  font-weight: 600;
  color: rgba(0, 0, 0, 0.88);
}

.basic-section {
  padding: 10px 12px;
  background: #fff;
  border: 1px solid #f0f0f0;
  border-radius: 8px;
}

.field-label {
  flex: 0 0 @label-width;
  width: @label-width;
  padding-right: 8px;
  text-align: right;
  font-size: 13px;
  line-height: 22px;
  color: rgba(0, 0, 0, 0.45);
  white-space: nowrap;
}

.field-value {
  flex: 1;
  min-width: 0;
  font-size: 13px;
  line-height: 22px;
  color: rgba(0, 0, 0, 0.88);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.meta-bar {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 24px;
  margin-bottom: 10px;
  padding-bottom: 10px;
  border-bottom: 1px dashed #e8e8e8;
}

.meta-item {
  display: flex;
  align-items: center;
  min-width: 0;
}

.info-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  column-gap: 20px;
  row-gap: 10px;
}

.info-item {
  display: flex;
  align-items: flex-start;
  min-width: 0;
}

.info-item-full {
  grid-column: 1 / -1;

  .field-value {
    white-space: pre-wrap;
    word-break: break-word;
  }
}

.route-timeline {
  padding: 4px 4px 8px;
}

.timeline-item {
  display: flex;
  gap: 12px;
  min-height: 88px;
}

.timeline-rail {
  display: flex;
  flex-direction: column;
  align-items: center;
  width: 28px;
  flex-shrink: 0;
}

.timeline-dot {
  width: 28px;
  height: 28px;
  line-height: 28px;
  text-align: center;
  border-radius: 50%;
  font-size: 12px;
  font-weight: 600;
  color: #1677ff;
  background: #e6f4ff;
  border: 1px solid #91caff;
  flex-shrink: 0;
}

.timeline-item.is-done .timeline-dot {
  color: #389e0d;
  background: #f6ffed;
  border-color: #b7eb8f;
}

.timeline-item.is-fail .timeline-dot {
  color: #cf1322;
  background: #fff2f0;
  border-color: #ffa39e;
}

.timeline-item.is-watch .timeline-dot {
  color: #d48806;
  background: #fffbe6;
  border-color: #ffe58f;
}

.timeline-line {
  flex: 1;
  width: 2px;
  min-height: 24px;
  margin: 4px 0;
  background: #e5e6eb;
}

.timeline-card {
  flex: 1;
  min-width: 0;
  margin-bottom: 12px;
  padding: 12px 14px;
  background: #fff;
  border: 1px solid #f0f0f0;
  border-radius: 8px;
}

.timeline-item.is-pending .timeline-card {
  background: #fafbfc;
}

.timeline-item.is-fail .timeline-card {
  border-color: #ffa39e;
  background: #fff2f0;
}

.timeline-item.is-watch .timeline-card {
  border-color: #ffe58f;
  background: #fffbe6;
}

.timeline-item.is-done .timeline-card {
  border-color: #b7eb8f;
  background: #f6ffed;
}

.timeline-card-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}

.timeline-device {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.device-code {
  font-size: 14px;
  font-weight: 600;
  color: #1f2329;
}

.device-name {
  font-size: 13px;
  color: rgba(0, 0, 0, 0.65);
}

.timeline-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 16px;
  margin-top: 8px;
  font-size: 12px;
  color: rgba(0, 0, 0, 0.45);
}

.timeline-abnormal,
.timeline-disp {
  margin-top: 8px;
  font-size: 13px;
  color: rgba(0, 0, 0, 0.88);
}

.timeline-items {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 10px;
}

.timeline-item-pill {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 4px 10px;
  border-radius: 999px;
  background: #f5f5f5;
  border: 1px solid #f0f0f0;
  font-size: 12px;
}

.timeline-item-pill.is-pass {
  background: #f6ffed;
  border-color: #b7eb8f;
}

.timeline-item-pill.is-fail {
  background: #fff2f0;
  border-color: #ffa39e;
}

.timeline-item-pill.is-watch {
  background: #fffbe6;
  border-color: #ffe58f;
}

.pill-name {
  color: rgba(0, 0, 0, 0.88);
}

.pill-result {
  color: rgba(0, 0, 0, 0.45);
}

.line-summary {
  margin-bottom: 12px;
}

.muted {
  font-size: 13px;
  color: rgba(0, 0, 0, 0.45);
}

.conclusion-panel {
  margin-bottom: 16px;
  padding: 12px 14px;
  border: 1px solid #e5e6eb;
  border-radius: 8px;
  background: #fafbfc;
}

.conclusion-panel.is-pass {
  border-color: #b7eb8f;
  background: #f6ffed;
}

.conclusion-panel.is-fail {
  border-color: #ffa39e;
  background: #fff2f0;
}

.conclusion-panel.is-watch {
  border-color: #ffe58f;
  background: #fffbe6;
}

.conclusion-main {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 10px;
}

.conclusion-title {
  font-size: 14px;
  font-weight: 600;
  color: #1f2329;
}

.conclusion-hint {
  font-size: 12px;
  color: rgba(0, 0, 0, 0.45);
}

.conclusion-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px 20px;
}

.conclusion-row {
  display: flex;
  align-items: flex-start;
  min-width: 0;
  font-size: 13px;
  line-height: 22px;
}

.c-label {
  flex: 0 0 72px;
  color: rgba(0, 0, 0, 0.45);
}

.c-value {
  flex: 1;
  min-width: 0;
  color: rgba(0, 0, 0, 0.88);
}

.link-btn {
  padding: 0;
  height: auto;
}

.items-block-title {
  margin-bottom: 8px;
  font-size: 13px;
  font-weight: 600;
  color: #1f2329;
}

.req {
  color: #ff4d4f;
  margin-right: 2px;
}

.inspect-fields-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}

.inspect-field-card {
  padding: 12px;
  border: 1px solid #f0f0f0;
  border-radius: 8px;
  background: #fafafa;
}

.inspect-field-card.is-pass {
  border-color: #b7eb8f;
  background: #f6ffed;
}

.inspect-field-card.is-fail {
  border-color: #ffa39e;
  background: #fff2f0;
}

.inspect-field-card.is-watch {
  border-color: #ffe58f;
  background: #fffbe6;
}

.inspect-field-head {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 8px;
  margin-bottom: 6px;
}

.inspect-field-title {
  font-size: 14px;
  font-weight: 600;
  color: #1f2329;
}

.inspect-field-standard {
  font-size: 12px;
  color: rgba(0, 0, 0, 0.45);
  margin-bottom: 8px;
}

.result-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 16px;
  font-size: 13px;
  color: rgba(0, 0, 0, 0.88);
}

@media (max-width: 1200px) {
  .info-grid,
  .inspect-fields-grid {
    grid-template-columns: 1fr;
  }
}
</style>
