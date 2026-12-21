<template>
  <a-modal
    :open="open"
    title="生成批次指令"
    :width="isRoutePlan ? 1280 : 960"
    :mask-closable="false"
    destroy-on-close
    @cancel="emit('cancel')"
  >
    <template v-if="isRoutePlan">
      <div class="modal-basic-card">
        <div class="section-title">基本信息</div>
        <a-form layout="inline" class="horizontal-form">
          <a-row :gutter="[12, 8]" style="width: 100%">
            <a-col :span="8">
              <a-form-item label="生产计划">
                <a-input :value="planLabel" size="small" disabled />
              </a-form-item>
            </a-col>
            <a-col :span="8">
              <a-form-item label="生产路线">
                <a-input :value="routeNameText" size="small" disabled />
              </a-form-item>
            </a-col>
            <a-col :span="8">
              <a-form-item label="推算">
                <a-input :value="routeModeText" size="small" disabled />
              </a-form-item>
            </a-col>
            <a-col :span="8">
              <a-form-item label="锚点段">
                <a-input :value="routeAnchorText" size="small" disabled />
              </a-form-item>
            </a-col>
            <a-col :span="8">
              <a-form-item :label="routeAnchorQtyLabel">
                <a-input :value="routeAnchorQtyText" size="small" disabled />
              </a-form-item>
            </a-col>
            <a-col :span="8">
              <a-form-item label="本次开批（槽）" required>
                <a-input-number
                  v-model:value="issueCharges"
                  size="small"
                  :min="1"
                  :max="routeAnchorLeft"
                  :precision="0"
                  addon-after="批（槽）"
                  style="width: 100%"
                />
              </a-form-item>
            </a-col>
            <a-col :span="8">
              <a-form-item label="工作中心" required>
                <a-select
                  v-model:value="workCenterId"
                  size="small"
                  show-search
                  option-filter-prop="label"
                  placeholder="请选择工作中心"
                  :options="workCenterOptions"
                  @change="onRouteWorkCenterChange"
                />
              </a-form-item>
            </a-col>
            <a-col :span="16">
              <a-form-item label="负责人" class="owner-form-item">
                <a-select
                  v-model:value="owners"
                  class="owner-select"
                  mode="multiple"
                  size="small"
                  allow-clear
                  show-search
                  option-filter-prop="label"
                  placeholder="选工作中心后带出，可改"
                  :options="ownerOptions"
                  style="width: 100%"
                />
              </a-form-item>
            </a-col>
          </a-row>
        </a-form>
      </div>
      <p class="route-rule">
        本次开几批，就生成几张主指令。每张主指令按路线上的每个配方各开一张子指令，计划投料量是该配方的基准批量。计划批数比锚点少或多，只是预计，这里不少开也不多开。领用罐的入口段可标等罐，不拦下发。生产中真的多出一批，到主指令详情里再开。
      </p>
      <div class="section-title lines-title">路线分段</div>
      <a-table
        size="small"
        :columns="routeColumns"
        :data-source="routeRows"
        :pagination="false"
        row-key="stageId"
        :scroll="{ x: 1100, y: 360 }"
      />
      <p class="route-charge-hint">
        本次各段张数与锚点相同。计划批数、不满一批是按交接算出来的预计，不决定这次开几张。多出来的批不在这里开。
      </p>
      <div class="split-hint">{{ routeHint }}</div>
    </template>
    <div v-else class="modal-basic-card">
      <div class="section-title">基本信息</div>
      <a-form layout="inline" class="horizontal-form">
        <a-row :gutter="[12, 8]" style="width: 100%">
          <a-col :span="8">
            <a-form-item label="生产计划">
              <a-input :value="planLabel" size="small" disabled />
            </a-form-item>
          </a-col>
          <a-col :span="8">
            <a-form-item label="主产品">
              <a-input :value="productText" size="small" disabled />
            </a-form-item>
          </a-col>
          <a-col :span="8">
            <a-form-item label="配方">
              <a-input :value="formulaText" size="small" disabled />
            </a-form-item>
          </a-col>
          <a-col :span="8">
            <a-form-item label="基准批量">
              <a-input :value="baseText" size="small" disabled />
            </a-form-item>
          </a-col>
          <a-col :span="8">
            <a-form-item label="工作中心" required>
              <a-select
                v-model:value="workCenterId"
                size="small"
                allow-clear
                show-search
                option-filter-prop="label"
                placeholder="请选择工作中心"
                :options="workCenterOptions"
                :disabled="workCenterLocked"
                @change="onWorkCenterChange"
              />
            </a-form-item>
          </a-col>
          <a-col :span="8">
            <a-form-item label="负责人" class="owner-form-item">
              <a-select
                v-model:value="owners"
                class="owner-select"
                mode="multiple"
                size="small"
                allow-clear
                show-search
                option-filter-prop="label"
                placeholder="选工作中心后带出，可多选"
                :options="ownerOptions"
                style="width: 100%"
              />
            </a-form-item>
          </a-col>
          <a-col :span="8">
            <a-form-item label="目标投料量">
              <a-input :value="qtyText(coverage.target)" size="small" disabled />
            </a-form-item>
          </a-col>
          <a-col :span="8">
            <a-form-item label="已挂计划投料">
              <a-input :value="qtyText(coverage.linkedQty)" size="small" disabled />
            </a-form-item>
          </a-col>
          <a-col :span="8">
            <a-form-item label="剩余">
              <a-input :value="qtyText(coverage.remaining)" size="small" disabled />
            </a-form-item>
          </a-col>
          <a-col v-if="formula" :span="24">
            <div class="plan-metric-bar">
              <div class="plan-metric-item">
                <div class="plan-metric-label">主原料</div>
                <div class="plan-metric-value">{{ selectedMaterials }}</div>
              </div>
              <div class="plan-metric-item">
                <div class="plan-metric-label">理论得率</div>
                <div class="plan-metric-value">{{ theoreticalYieldText }}</div>
              </div>
              <div class="plan-metric-item">
                <div class="plan-metric-label">理论产出</div>
                <div class="plan-metric-value accent">{{ theoreticalOutputText }}</div>
              </div>
            </div>
          </a-col>
          <a-col v-if="chargeIssue" :span="8">
            <a-form-item label="本次开批（槽）" required>
              <a-input-number
                v-model:value="issueCharges"
                size="small"
                :min="1"
                :max="formulaCharge.left || 1"
                :precision="0"
                addon-after="批（槽）"
                style="width: 100%"
              />
            </a-form-item>
          </a-col>
          <a-col v-if="chargeIssue" :span="16">
            <a-form-item label="开槽情况">
              <a-input :value="formulaChargeText" size="small" disabled />
            </a-form-item>
          </a-col>
          <a-col v-if="!chargeIssue" :span="24">
            <a-form-item label="拆分方式">
              <a-radio-group v-model:value="splitMode" size="small" @change="onModeChange">
                <a-radio-button value="by_count">按批次</a-radio-button>
                <a-radio-button value="by_qty">按投料量</a-radio-button>
              </a-radio-group>
            </a-form-item>
          </a-col>
          <a-col v-if="!chargeIssue && splitMode === 'by_count'" :span="8">
            <a-form-item label="批次" required>
              <a-input-number
                v-model:value="count"
                class="split-metric-input"
                size="small"
                :min="1"
                :max="200"
                :disabled="!coverage.remaining"
                @change="resizeByCount"
              />
            </a-form-item>
          </a-col>
          <a-col v-else-if="!chargeIssue" :span="8">
            <a-form-item label="本次投料量" required>
              <a-input-number
                v-model:value="feedQty"
                class="split-metric-input"
                size="small"
                :min="0.001"
                :step="0.001"
                :formatter="inputNumberFormatter"
                :parser="inputNumberParser"
                addon-after="kg"
                :disabled="!coverage.remaining"
                @change="rebuildByQty"
              />
            </a-form-item>
          </a-col>
          <!-- 按批次 / 按投料量均支持：余数不足基准批量时向上取整为一整批 -->
          <a-col v-if="!chargeIssue" :span="8">
            <a-form-item label="向上取整" class="ceil-form-item">
              <a-switch
                v-model:checked="ceil"
                size="small"
                @change="splitMode === 'by_count' ? resizeByCount() : rebuildByQty()"
              />
            </a-form-item>
          </a-col>
          <a-col v-if="!chargeIssue && splitMode === 'by_qty'" :span="8">
            <a-form-item label="预计批次">
              <a-input :value="String(lines.length || 0)" size="small" disabled />
            </a-form-item>
          </a-col>
          <a-col :span="24">
            <a-form-item label="备注" class="remark-item">
              <a-textarea
                v-model:value="remark"
                :rows="2"
                size="small"
                placeholder="写入本次生成的每张批次指令"
              />
            </a-form-item>
          </a-col>
        </a-row>
      </a-form>
    </div>
    <div v-if="!isRoutePlan && !chargeIssue" class="section-title lines-title">指令明细</div>
    <a-table
      v-if="!isRoutePlan && !chargeIssue"
      size="small"
      :columns="columns"
      :data-source="displayLines"
      :pagination="false"
      row-key="key"
      :scroll="{ y: 320 }"
      :locale="{ emptyText: '剩余目标投料量已用完' }"
    >
      <template #bodyCell="{ column, record, index }">
        <template v-if="column.key === 'seq'">{{ lines.length - index }}</template>
        <template v-else-if="column.key === 'batchNo'">
          <a-input
            v-model:value="record.batchNo"
            size="small"
            allow-clear
            placeholder="按编码规则预填"
          />
        </template>
        <template v-else-if="column.key === 'qty'">
          <a-input-number
            v-model:value="record.qty"
            size="small"
            :min="0.001"
            :step="0.001"
            :formatter="inputNumberFormatter"
            :parser="inputNumberParser"
            style="width: 100%"
          />
        </template>
        <template v-else-if="column.key === 'note'">{{ noteOf(record.qty) }}</template>
      </template>
    </a-table>
    <div v-if="chargeIssue" class="split-hint">{{ formulaChargeHint }}</div>
    <div v-else-if="!isRoutePlan" class="split-hint">{{ hint }}</div>
    <template #footer>
      <a-button @click="emit('cancel')">取消</a-button>
      <a-button
        v-if="isRoutePlan"
        type="primary"
        :disabled="!routeOrderCount || !workCenterId"
        :loading="saving"
        @click="submitRoute"
      >
        生成 ({{ routeOrderCount }})
      </a-button>
      <a-button
        v-else-if="chargeIssue"
        type="primary"
        :disabled="!formulaIssueCount || !workCenterId"
        :loading="saving"
        @click="submitCharges"
      >
        生成 ({{ formulaIssueCount }})
      </a-button>
      <a-button v-else type="primary" :disabled="!lines.length" :loading="saving" @click="submit">
        生成 ({{ lines.length }})
      </a-button>
    </template>
  </a-modal>
</template>

<script setup>
import { computed, ref, watch } from 'vue'
import { message } from 'ant-design-vue'
import {
  executeFeedPlan,
  formulaChargeLeft,
  getFeedPlan,
  mainRawMaterialIds,
  planFeedCoverage,
  routeIssuePlan,
} from '@/store/feedPlanStore'
import { previewNextBatchNos } from '@/store/batchInstructionStore'
import { getFormula, itemLabel, itemUnit } from '@/store/processFormulaStore'
import {
  formatWorkCenterLabel,
  listEnabledWorkCenters,
  normalizeOwnerNames,
  resolveWorkCenterOwners,
  workCenterState,
} from '@/store/workCenterStore'
import { personInChargeOptions } from '@/mock/workOrderOptions'
import { personnelOptions } from '@/mock/personnel'
import { round3, splitPlanFeedQty, theoreticalOutput } from '@/utils/processBatchMath'
import { resolveStageTankHold } from '@/store/handoffTankStore'
import { formatQty, inputNumberFormatter, inputNumberParser } from '@/utils/numberFormat'

const props = defineProps({
  open: { type: Boolean, default: false },
  planId: { type: String, default: '' },
})

const emit = defineEmits(['cancel', 'done'])

const columns = [
  { title: '序号', key: 'seq', width: 56, align: 'center' },
  { title: '批次号', key: 'batchNo', width: 180 },
  { title: '计划投料量 (kg)', key: 'qty', width: 150 },
  { title: '说明', key: 'note' },
]

const splitMode = ref('by_count')
const count = ref(1)
const feedQty = ref(null)
const ceil = ref(false)
const remark = ref('')
const workCenterId = ref(undefined)
const owners = ref([])
const lines = ref([])
const saving = ref(false)
let lineKey = 0

const plan = computed(() => (props.planId ? getFeedPlan(props.planId) : null))
const isRoutePlan = computed(() =>
  Boolean(plan.value?.productionRouteId && plan.value?.stages?.length),
)
const formula = computed(() => (plan.value ? getFormula(plan.value.formulaId) : null))
const coverage = computed(() => planFeedCoverage(props.planId))
const workCenterLocked = computed(() => Boolean(String(plan.value?.workCenterId || '').trim()))
const workCenterOptions = computed(() => {
  void workCenterState.centers
  const rows = listEnabledWorkCenters().map((row) => ({
    value: row.id,
    label: `${row.code || ''} ${row.name || ''}`.trim(),
  }))
  const lockedId = String(plan.value?.workCenterId || '').trim()
  if (lockedId && !rows.some((row) => row.value === lockedId)) {
    rows.unshift({
      value: lockedId,
      label: formatWorkCenterLabel(lockedId),
    })
  }
  return rows
})
const ownerOptions = computed(() => {
  void workCenterState.centers
  const bag = new Map()
  ;[
    ...personnelOptions,
    ...personInChargeOptions.map((name) => ({ label: name, value: name })),
  ].forEach((row) => {
    const value = String(row.value || '').trim()
    if (!value || bag.has(value)) return
    bag.set(value, { label: row.label || value, value })
  })
  ;['admin1'].forEach((name) => {
    if (!bag.has(name)) bag.set(name, { label: name, value: name })
  })
  return [...bag.values()]
})

function resolveOwnersForCenter(centerId, planRow) {
  const fromPlan = normalizeOwnerNames(planRow?.owners)
  if (fromPlan.length) return fromPlan
  return resolveWorkCenterOwners(centerId)
}

function onWorkCenterChange(centerId) {
  owners.value = resolveOwnersForCenter(centerId, plan.value)
}

function onRouteWorkCenterChange(centerId) {
  const fromCenter = resolveWorkCenterOwners(centerId)
  owners.value = fromCenter.length ? fromCenter : []
}

const issueCharges = ref(1)

const routeIssue = computed(() => {
  if (!isRoutePlan.value || !plan.value) return null
  return routeIssuePlan(plan.value, issueCharges.value)
})
const routeAnchorLeft = computed(() => routeIssue.value?.anchorLeft || 0)
const formulaCharge = computed(() => formulaChargeLeft(plan.value))
const chargeIssue = computed(
  () =>
    !isRoutePlan.value && plan.value?.anchorInputMode === 'charge' && formulaCharge.value.base > 0,
)
const formulaIssueCount = computed(() => {
  const left = formulaCharge.value.left
  const count = Math.round(Number(issueCharges.value) || 0)
  if (!(count > 0) || count > left) return 0
  return count
})
const formulaChargeText = computed(() => {
  const row = formulaCharge.value
  const unit = formula.value?.itemId ? itemUnit(formula.value.itemId) : 'kg'
  return `计划 ${row.total} 槽，已开 ${row.issued} 槽，还可开 ${row.left} 槽，一槽 ${formatQty(row.base)} ${unit}`
})
const formulaChargeHint = computed(() => {
  if (!formulaCharge.value.left) return '可开批数已经开完，不满一批的量不开指令。'
  if (!formulaIssueCount.value) return '本次开批（槽）不能超过还可开的批（槽）数。'
  return `本次开 ${formulaIssueCount.value} 张，每张计划投料量是基准批量。生成后逐张下发。`
})

const routeColumns = [
  { title: '配方', dataIndex: 'formulaLabel', width: 180 },
  { title: '基准批量', dataIndex: 'baseText', width: 120, align: 'right' },
  { title: '计划批数', dataIndex: 'charges', width: 88, align: 'right' },
  { title: '已开', dataIndex: 'issued', width: 72, align: 'right' },
  { title: '本次', dataIndex: 'orderCount', width: 72, align: 'right' },
  { title: '不满一批', dataIndex: 'remainText', width: 120, align: 'right' },
  { title: '交接', dataIndex: 'handoffText', width: 160, ellipsis: true },
  { title: '下达', dataIndex: 'holdText', width: 72 },
]
const routeRows = computed(() => {
  const row = plan.value
  const issue = routeIssue.value
  if (!isRoutePlan.value || !issue) return []
  return issue.rows.map(({ stage, total, already, thisTime }) => {
    const base = Number(stage.baseBatchQty) || 0
    const tank = resolveStageTankHold(stage, row.links)
    const handoffItemId = tank?.itemId || stage.handoffItemId
    const remainder = Number(stage.remainderQty) || 0
    const mainUnit = itemUnit(stage.itemId) || 'kg'
    const handoffUnit = itemUnit(handoffItemId || stage.itemId) || mainUnit
    return {
      ...stage,
      formulaLabel: [stage.formulaNo, stage.formulaName].filter(Boolean).join(' ') || '—',
      baseText: base > 0 ? `${formatQty(base)} ${mainUnit}` : '—',
      charges: total,
      issued: already,
      orderCount: thisTime,
      remainText: remainder > 0 ? `${formatQty(remainder)} ${handoffUnit}` : '—',
      handoffText: (stage.feedHold || tank) && handoffItemId ? itemLabel(handoffItemId) : '—',
      holdText: !thisTime ? '不开' : tank ? '等罐' : '可投',
    }
  })
})
const routeOrderCount = computed(() =>
  routeRows.value.reduce((sum, row) => sum + (Number(row.orderCount) || 0), 0),
)
const routeNameText = computed(() => plan.value?.productionRouteName || '—')
const routeModeText = computed(() =>
  plan.value?.anchorMode === 'backward' ? '按产出反推' : '按投料正推',
)
const routeAnchorText = computed(() => {
  const row = plan.value
  const anchor = (row?.stages || []).find((stage) => stage.stageId === row?.anchorStageId)
  return [anchor?.formulaNo, anchor?.formulaName].filter(Boolean).join(' ') || '—'
})
const routeAnchorQtyLabel = computed(() =>
  plan.value?.anchorMode === 'backward' ? '锚点产出' : '锚点投料',
)
const routeAnchorQtyText = computed(() => {
  const qty = Number(plan.value?.anchorQty)
  if (!(qty > 0)) return '—'
  const row = plan.value
  const anchor = (row?.stages || []).find((stage) => stage.stageId === row?.anchorStageId)
  const unit = itemUnit(anchor?.itemId || row?.itemId) || 'kg'
  return `${formatQty(qty)} ${unit}`
})
const routeHint = computed(() => {
  if (!routeOrderCount.value) return '可开批数都是 0，不满一批的量先不开指令。'
  const tankWaiting = routeRows.value.filter((row) => row.holdText === '等罐').length
  const mains = routeRows.value[0]?.orderCount || 0
  return tankWaiting
    ? `本次 ${mains} 张主指令，合计 ${routeOrderCount.value} 张子指令。均可下发${
        tankWaiting ? `（其中 ${tankWaiting} 段标等罐，不拦下发）` : ''
      }。`
    : `本次 ${mains} 张主指令，合计 ${routeOrderCount.value} 张子指令，均可下发。`
})

const planLabel = computed(() => {
  const row = plan.value
  if (!row) return '—'
  return `${row.planNo || ''} ${row.periodLabel || ''}`.trim() || '—'
})
const productText = computed(() => {
  const id = plan.value?.itemId || formula.value?.itemId
  return id ? itemLabel(id) : '—'
})
const formulaText = computed(() => {
  const row = formula.value
  if (!row) return '—'
  return `${row.formulaNo || ''} ${row.name || ''}`.trim() || '—'
})
const baseText = computed(() => {
  if (!(coverage.value.base > 0)) return '未设置'
  const unit = formula.value?.itemId ? itemUnit(formula.value.itemId) : 'kg'
  return `${coverage.value.base} ${unit}`
})
const sumQty = computed(() =>
  round3(lines.value.reduce((sum, row) => sum + (Number(row.qty) || 0), 0)),
)
/** 倒序展示，余数/取整补足行固定在顶部可见。提交仍按拆分顺序。 */
const displayLines = computed(() => lines.value.slice().reverse())
const selectedMaterials = computed(() => {
  const ids = mainRawMaterialIds(formula.value)
  return ids.length ? ids.map((id) => itemLabel(id)).join('、') : '—'
})
const feedUnit = computed(() => {
  const ids = mainRawMaterialIds(formula.value)
  return ids.length ? itemUnit(ids[0]) : 'kg'
})
const outputUnit = computed(() =>
  formula.value?.itemId ? itemUnit(formula.value.itemId) : feedUnit.value,
)
const theoreticalYieldText = computed(() => {
  const rate = Number(formula.value?.theoreticalYield)
  if (!Number.isFinite(rate) || rate < 0) return '—'
  return rate <= 1 ? `${Math.round(rate * 1000) / 10}%` : String(rate)
})
const metricFeedQty = computed(() => {
  if (sumQty.value > 0) return sumQty.value
  if (splitMode.value === 'by_qty') return Number(feedQty.value) || 0
  return coverage.value.remaining || 0
})
const theoreticalOutputText = computed(() => {
  const row = formula.value
  const qty = metricFeedQty.value
  if (!row || !(qty > 0) || !Number.isFinite(Number(row.theoreticalYield))) return '—'
  return `${theoreticalOutput(qty, row.theoreticalYield)} ${outputUnit.value}`
})
const hint = computed(() => {
  if (!coverage.value.remaining) return '这张计划的目标投料量已经分完，不能再生成。'
  const ceilTip = ceil.value
    ? '余数不足一个基准批量时向上取整为完整批量。'
    : '整批等于基准批量，余数单独一张。'
  if (splitMode.value === 'by_qty') {
    if (!coverage.value.base) {
      return '配方没有基准批量，按投料量会合成一张。可改每张计划投料量；批次号已按编码规则预填，可改。'
    }
    return `按投料量拆分，${ceilTip}本次合计 ${sumQty.value} ${feedUnit.value}。批次号已按编码规则预填，可改。`
  }
  if (!coverage.value.base) {
    return '配方没有基准批量，默认把剩余目标做成一张。可以改批次和每张计划投料量。批次号已按编码规则预填，可改。'
  }
  const over = sumQty.value > coverage.value.remaining + 1e-9
  return `按批次拆分，${ceilTip}本次合计 ${sumQty.value} ${feedUnit.value}${over ? '，已超过剩余目标' : ''}。明细倒序展示（补足/余数在上）。批次号已按编码规则预填，可改；清空后提交时再自动生成。`
})

function qtyText(value) {
  return `${round3(value) || 0} ${feedUnit.value}`
}

function noteOf(qty) {
  const base = coverage.value.base
  const value = Number(qty)
  if (!(value > 0)) return '请填写计划投料量'
  if (!(base > 0)) return '按剩余目标'
  if (Math.abs(value - base) < 1e-9) return '基准批量'
  if (value < base) return '不足一个基准批量'
  return '超过基准批量'
}

function nextLine(qty, batchNo = '') {
  lineKey += 1
  return { key: lineKey, qty, batchNo: batchNo || '' }
}

/** 空批次号按编码规则预填；已有内容保留（用户改过的不覆盖）。 */
function withPrefillBatchNos(rows) {
  const list = Array.isArray(rows) ? rows : []
  const emptyIdx = []
  list.forEach((row, index) => {
    if (!String(row.batchNo || '').trim()) emptyIdx.push(index)
  })
  if (!emptyIdx.length) return list
  const exclude = list.map((row) => String(row.batchNo || '').trim()).filter(Boolean)
  const nos = previewNextBatchNos(emptyIdx.length, { exclude })
  emptyIdx.forEach((index, i) => {
    list[index].batchNo = nos[i] || ''
  })
  return list
}

function fillDefault() {
  const remaining = coverage.value.remaining
  feedQty.value = remaining > 0 ? remaining : null
  // 按张默认开启向上取整，与「余数单独一张」可切换
  ceil.value = true
  remark.value = ''
  splitMode.value = 'by_count'
  workCenterId.value = plan.value?.workCenterId || undefined
  owners.value = resolveOwnersForCenter(workCenterId.value, plan.value)
  const routeLeft = plan.value?.productionRouteId ? routeIssuePlan(plan.value, 0).anchorLeft : 0
  const formulaLeft = formulaChargeLeft(plan.value).left
  issueCharges.value = Math.max(1, routeLeft || formulaLeft || 1)
  // 先按剩余目标拆一版，再按张数对齐（保证整批在前、余数/补足在后，便于倒序展示）
  const rows = splitPlanFeedQty(remaining, coverage.value.base, { ceil: ceil.value })
  lines.value = withPrefillBatchNos(rows.map((row) => nextLine(row.qty)))
  count.value = Math.max(1, lines.value.length || 1)
  resizeByCount()
}

function onModeChange() {
  if (splitMode.value === 'by_qty') {
    if (!(Number(feedQty.value) > 0)) {
      feedQty.value = coverage.value.remaining > 0 ? coverage.value.remaining : null
    }
    rebuildByQty()
    return
  }
  count.value = Math.max(1, lines.value.length || 1)
  resizeByCount()
}

/**
 * 按张数重建明细：先按剩余目标 + 向上取整拆分（整批在前、余数/补足在后），
 * 再按张数增删整批；倒序展示后余数/补足行在顶部。
 */
function resizeByCount() {
  const next = Math.max(1, Math.min(200, Number(count.value) || 1))
  count.value = next
  const remaining = coverage.value.remaining
  const base = coverage.value.base > 0 ? coverage.value.base : 0
  if (!(remaining > 0)) {
    lines.value = []
    return
  }
  const prev = lines.value.slice()
  const natural = splitPlanFeedQty(remaining, base || remaining, { ceil: ceil.value })
  let qtys = []
  if (next <= natural.length) {
    // 张数少于自然拆分：保留末尾若干行，优先保住余数/补足行
    qtys = natural.slice(-next).map((row) => row.qty)
  } else {
    const pad = next - natural.length
    const padQty = base > 0 ? base : remaining
    const pads = Array.from({ length: pad }, () => padQty)
    const last = natural[natural.length - 1]
    const lastIsShort = last && (last.remainder || (base > 0 && Number(last.qty) < base - 1e-9))
    if (lastIsShort) {
      // 整批… + 追加整批… + 余数/补足
      qtys = [...natural.slice(0, -1).map((row) => row.qty), ...pads, last.qty]
    } else {
      qtys = [...natural.map((row) => row.qty), ...pads]
    }
  }
  // 从尾部对齐保留已填批次号，避免倒序后号段错乱
  const nextLines = qtys.map((qty, index) => {
    const fromEnd = qtys.length - 1 - index
    const keep = prev[prev.length - 1 - fromEnd]
    return nextLine(qty, keep?.batchNo || '')
  })
  lines.value = withPrefillBatchNos(nextLines)
}

function rebuildByQty() {
  const qty = Number(feedQty.value)
  if (!(qty > 0)) {
    lines.value = []
    return
  }
  const prev = lines.value.slice()
  const rows = splitPlanFeedQty(qty, coverage.value.base, { ceil: ceil.value })
  lines.value = withPrefillBatchNos(
    rows.map((row, index) => nextLine(row.qty, prev[index]?.batchNo || '')),
  )
  count.value = Math.max(1, lines.value.length || 1)
}

function submitRoute() {
  if (!String(workCenterId.value || '').trim()) {
    message.warning('请选择工作中心')
    return
  }
  const asked = Math.round(Number(issueCharges.value) || 0)
  if (!(asked > 0) || asked > routeAnchorLeft.value) {
    message.warning(`锚点段还可开 ${routeAnchorLeft.value} 槽`)
    return
  }
  if (!routeOrderCount.value) {
    message.warning('本次没有可开的批，不满一批的量先不开指令')
    return
  }
  saving.value = true
  try {
    const created = executeFeedPlan(props.planId, {
      workCenterId: workCenterId.value,
      owners: owners.value,
      issueCharges: issueCharges.value,
    })
    message.success(`已生成 ${created.length} 张批次指令`)
    emit('done', created)
  } catch (error) {
    message.warning(error.message || '生成失败')
  } finally {
    saving.value = false
  }
}

function submitCharges() {
  if (!String(workCenterId.value || '').trim()) {
    message.warning('请选择工作中心')
    return
  }
  if (!formulaIssueCount.value) {
    message.warning('本次开批（槽）不能超过还可开的批（槽）数')
    return
  }
  saving.value = true
  try {
    const created = executeFeedPlan(props.planId, {
      workCenterId: workCenterId.value,
      owners: owners.value,
      issueCharges: issueCharges.value,
      remark: remark.value,
    })
    message.success(`已生成 ${created.length} 张批次指令`)
    emit('done', created)
  } catch (error) {
    message.warning(error.message || '生成失败')
  } finally {
    saving.value = false
  }
}

function submit() {
  if (!String(workCenterId.value || '').trim()) {
    message.warning('请选择工作中心')
    return
  }
  const qtys = lines.value.map((row) => Number(row.qty))
  if (qtys.some((qty) => !(qty > 0))) {
    message.warning('每张计划投料量都要大于 0')
    return
  }
  const batchNos = lines.value.map((row) => String(row.batchNo || '').trim())
  const seen = new Set()
  for (const no of batchNos) {
    if (!no) continue
    if (seen.has(no)) {
      message.warning(`批次号「${no}」重复`)
      return
    }
    seen.add(no)
  }
  saving.value = true
  try {
    const created = executeFeedPlan(props.planId, {
      qtys,
      batchNos,
      workCenterId: workCenterId.value || '',
      owners: owners.value,
      ceil: ceil.value,
      remark: String(remark.value || '').trim(),
    })
    message.success(`已生成 ${created.length} 张批次指令`)
    emit('done', created)
  } catch (error) {
    message.warning(error.message || '生成失败')
  } finally {
    saving.value = false
  }
}

watch(
  () => [props.open, props.planId],
  ([open]) => {
    if (!open) return
    fillDefault()
  },
  { immediate: true },
)
</script>

<script>
export default { name: 'GeneratePlanBatchModal' }
</script>

<style scoped>
.section-title {
  margin-bottom: 8px;
  color: #1f2329;
  font-size: 14px;
  font-weight: 600;
  line-height: 22px;
}

.lines-title {
  margin-top: 12px;
}

.split-hint {
  margin-top: 8px;
  color: #4e5969;
  font-size: 13px;
  line-height: 20px;
}

.route-charge-hint {
  margin: 8px 0 0;
  color: #4e5969;
  font-size: 13px;
  line-height: 22px;
}

.route-rule {
  margin: 8px 0 0;
  color: #4e5969;
  font-size: 13px;
  line-height: 22px;
}

.owner-form-item {
  :deep(.ant-form-item-control-input-content) {
    display: flex;
  }
}

.owner-select {
  flex: 1;
  min-width: 0;

  :deep(.ant-select-selector) {
    height: auto !important;
    min-height: 32px !important;
    align-items: center;
    padding-block: 2px;
  }

  :deep(.ant-select-selection-overflow) {
    display: flex;
    flex-direction: row;
    flex-wrap: wrap;
    align-items: center;
    gap: 4px;
  }

  :deep(.ant-select-selection-overflow-item) {
    flex: none;
    max-width: 100%;
  }

  :deep(.ant-select-selection-item) {
    margin-top: 0;
    margin-bottom: 0;
    margin-inline-end: 0;
  }
}

.plan-metric-bar {
  display: flex;
  margin: 4px 0 8px;
  padding: 12px 4px;
  background: linear-gradient(180deg, #f7f9fc 0%, #f5f5f5 100%);
  border: 1px solid #ebedf0;
  border-radius: 8px;
}

.plan-metric-item {
  flex: 1;
  min-width: 0;
  padding: 0 16px;
  border-right: 1px solid #e8e8e8;

  &:last-child {
    border-right: none;
  }
}

.plan-metric-label {
  margin-bottom: 6px;
  color: rgba(0, 0, 0, 0.45);
  font-size: 12px;
  line-height: 1.4;
}

.plan-metric-value {
  color: rgba(0, 0, 0, 0.88);
  font-size: 15px;
  font-weight: 600;
  line-height: 1.4;
  word-break: break-all;

  &.accent {
    color: #307068;
  }
}

.split-metric-input,
:deep(.split-metric-input.ant-input-number),
:deep(.ant-input-number-group-wrapper.split-metric-input) {
  width: 100%;
}

.ceil-form-item :deep(.ant-form-item-control-input) {
  min-height: var(--control-height, 32px);
  display: flex;
  align-items: center;
}
</style>
