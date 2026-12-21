<template>
  <a-modal
    :open="open"
    title="生成批次指令"
    :width="isRouteMode ? 1200 : 960"
    :mask-closable="false"
    destroy-on-close
    @cancel="emit('update:open', false)"
  >
    <div class="modal-basic-card">
      <div class="section-title">基本信息</div>
      <a-form layout="inline" class="horizontal-form">
        <a-row :gutter="[12, 8]" style="width: 100%">
          <a-col :span="8">
            <a-form-item label="生产计划">
              <FeedPlanSelect
                v-model="feedPlanId"
                modal-title="选择生产计划"
                placeholder="可选，选后带出产品与配方"
                @change="onPlanChange"
              />
            </a-form-item>
          </a-col>
          <a-col :span="16">
            <a-form-item label="生成方式">
              <a-radio-group
                v-model:value="arrangeMode"
                size="small"
                :disabled="Boolean(feedPlanId)"
                @change="onArrangeModeChange"
              >
                <a-radio-button value="formula">单配方</a-radio-button>
                <a-radio-button value="route">生产路线</a-radio-button>
              </a-radio-group>
            </a-form-item>
          </a-col>
          <a-col v-if="isRouteMode" :span="8">
            <a-form-item label="生产路线" required>
              <a-select
                v-model:value="routeId"
                size="small"
                show-search
                option-filter-prop="label"
                placeholder="请选择生产路线"
                :options="routeOptions"
                :disabled="Boolean(feedPlanId)"
                @change="refreshRoutePreview"
              />
            </a-form-item>
          </a-col>
          <a-col v-if="isRouteMode" :span="8">
            <a-form-item label="本次开批" required>
              <a-input-number
                v-model:value="issueCharges"
                size="small"
                :min="1"
                :max="routeAnchorLeft"
                :precision="0"
                addon-after="批"
                style="width: 100%"
              />
            </a-form-item>
          </a-col>
          <template v-if="!isRouteMode">
            <a-col :span="8">
              <a-form-item label="主产品" required>
                <MasterItemSelect
                  v-model="itemId"
                  catalog="product"
                  modal-title="选择主产品"
                  placeholder="输入编码或名称"
                  :disabled="Boolean(feedPlanId)"
                  @change="onProductChange"
                />
              </a-form-item>
            </a-col>
            <a-col :span="8">
              <a-form-item label="配方" required>
                <FeedPlanSearchSelect
                  v-model="formulaId"
                  title="选择配方"
                  placeholder="输入编号或名称"
                  :options="formulaOptions"
                  :item-id="itemId"
                  :disabled="Boolean(feedPlanId)"
                  @change="onFormulaChange"
                />
              </a-form-item>
            </a-col>
            <a-col :span="8">
              <a-form-item label="基准批量">
                <a-input :value="baseText" size="small" disabled />
              </a-form-item>
            </a-col>
          </template>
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
            <a-form-item label="负责人">
              <a-select
                v-model:value="owners"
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
          <template v-if="!isRouteMode">
            <a-col v-if="feedPlanId" :span="8">
              <a-form-item label="计划剩余">
                <a-input :value="planRemainingText" size="small" disabled />
              </a-form-item>
            </a-col>
            <a-col v-if="selectedFormula" :span="24">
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
                  <div class="plan-metric-label">
                    {{ splitMode === 'by_output' ? '反算投料' : '理论产出' }}
                  </div>
                  <div class="plan-metric-value accent">
                    {{ splitMode === 'by_output' ? reverseFeedText : theoreticalOutputText }}
                  </div>
                </div>
              </div>
            </a-col>
            <a-col :span="24">
              <a-form-item label="拆分方式">
                <a-radio-group v-model:value="splitMode" size="small" @change="onSplitModeChange">
                  <a-radio-button value="by_count">按批次</a-radio-button>
                  <a-radio-button value="by_qty">按投料量</a-radio-button>
                  <a-radio-button value="by_output">按目标产出</a-radio-button>
                </a-radio-group>
              </a-form-item>
            </a-col>
            <a-col v-if="splitMode === 'by_count'" :span="8">
              <a-form-item label="批次" required>
                <a-input-number
                  v-model:value="batchCount"
                  class="split-metric-input"
                  size="small"
                  :min="1"
                  :max="200"
                  @change="refreshPreview"
                />
              </a-form-item>
            </a-col>
            <a-col v-else-if="splitMode === 'by_qty'" :span="8">
              <a-form-item label="本次投料量" required>
                <a-input-number
                  v-model:value="demandQty"
                  class="split-metric-input"
                  size="small"
                  :min="0.001"
                  :step="0.001"
                  :formatter="inputNumberFormatter"
                  :parser="inputNumberParser"
                  :addon-after="feedUnit"
                  @change="refreshPreview"
                />
              </a-form-item>
            </a-col>
            <a-col v-else :span="8">
              <a-form-item label="目标产出" required>
                <a-input-number
                  v-model:value="targetOutputQty"
                  class="split-metric-input"
                  size="small"
                  :min="0.001"
                  :step="0.001"
                  :formatter="inputNumberFormatter"
                  :parser="inputNumberParser"
                  :addon-after="outputUnit"
                  @change="refreshPreview"
                />
              </a-form-item>
            </a-col>
            <a-col :span="8">
              <a-form-item label="向上取整" class="ceil-form-item">
                <a-switch v-model:checked="ceil" size="small" @change="refreshPreview" />
              </a-form-item>
            </a-col>
            <a-col v-if="splitMode === 'by_qty' || splitMode === 'by_output'" :span="8">
              <a-form-item label="预计批次">
                <a-input :value="String(preview.length || 0)" size="small" disabled />
              </a-form-item>
            </a-col>
            <a-col v-if="splitMode === 'by_output'" :span="8">
              <a-form-item label="理论产出合计">
                <a-input :value="theoreticalOutputText" size="small" disabled />
              </a-form-item>
            </a-col>
            <a-col v-if="!isRouteMode" :span="24">
              <a-form-item label="来源单号">
                <a-input
                  v-model:value="sourceLabel"
                  size="small"
                  allow-clear
                  placeholder="订单号 / 补货单号等，可空"
                />
              </a-form-item>
            </a-col>
          </template>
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

    <template v-if="isRouteMode">
      <div class="section-title lines-title">路线分段</div>
      <a-table
        size="small"
        :columns="routeColumns"
        :data-source="routeStageRows"
        :pagination="false"
        row-key="stageId"
        :scroll="{ x: 860, y: 320 }"
        :locale="{ emptyText: '请先选择生产路线' }"
      />
      <div class="split-hint">{{ routeHint }}</div>
    </template>
    <template v-else>
      <div class="section-title lines-title">指令明细</div>
      <a-table
        size="small"
        :columns="columns"
        :data-source="displayLines"
        :pagination="false"
        row-key="key"
        :scroll="{ y: 320 }"
        :locale="{ emptyText: '请先选择主产品与配方，并填写数量' }"
      >
        <template #bodyCell="{ column, record, index }">
          <template v-if="column.key === 'seq'">{{ preview.length - index }}</template>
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
              @change="() => onQtyChange(record)"
            />
          </template>
          <template v-else-if="column.key === 'note'">{{ noteOf(record.qty) }}</template>
        </template>
      </a-table>
      <div class="split-hint">{{ hint }}</div>
    </template>

    <template #footer>
      <a-button @click="emit('update:open', false)">取消</a-button>
      <a-button
        type="primary"
        :loading="saving"
        :disabled="isRouteMode ? !canSubmitRoute : !preview.length"
        @click="submit"
      >
        生成 ({{ isRouteMode ? routeCreateCount : preview.length }})
      </a-button>
    </template>
  </a-modal>
</template>

<script setup>
import { computed, ref, watch } from 'vue'
import { message } from 'ant-design-vue'
import {
  feedQtyFromTargetOutput,
  round3,
  splitPlanFeedQty,
  theoreticalOutput,
} from '@/utils/processBatchMath'
import { formatQty, inputNumberFormatter, inputNumberParser } from '@/utils/numberFormat'
import { getFormula, itemLabel, itemUnit, listFormulas } from '@/store/processFormulaStore'
import { createTankChargeFromPlan, previewNextBatchNos } from '@/store/batchInstructionStore'
import {
  executeFeedPlan,
  executeStandaloneRoute,
  getFeedPlan,
  listRouteGenerateStages,
  mainRawMaterialIds,
  planFeedCoverage,
  routeIssuePlan,
} from '@/store/feedPlanStore'
import {
  formatWorkCenterLabel,
  listEnabledWorkCenters,
  normalizeOwnerNames,
  resolveWorkCenterOwners,
  workCenterState,
} from '@/store/workCenterStore'
import { personInChargeOptions } from '@/mock/workOrderOptions'
import { personnelOptions } from '@/mock/personnel'
import { FEED_PLAN_PERIOD_LABEL } from '@/utils/feedPlanPeriod'
import { listProductionRoutes } from '@/store/productionRouteStore'
import { resolveStageTankHold } from '@/store/handoffTankStore'
import { getPlanArrangeMode, PLAN_ARRANGE_MODES } from '@/store/functionParamStore'
import MasterItemSelect from '@/views/product-process/components/MasterItemSelect.vue'
import FeedPlanSearchSelect from '@/views/planning/components/FeedPlanSearchSelect.vue'
import FeedPlanSelect from '@/views/planning/components/FeedPlanSelect.vue'

const props = defineProps({
  open: { type: Boolean, default: false },
  presetDemand: { type: Number, default: null },
  presetSource: { type: String, default: '' },
})
const emit = defineEmits(['update:open', 'created'])

const feedPlanId = ref()
const arrangeMode = ref('formula')
const routeId = ref()
const issueCharges = ref(1)
const itemId = ref()
const formulaId = ref()
const demandQty = ref(100)
/** 按目标产出：主产品目标量，反算投料后再拆批 */
const targetOutputQty = ref(null)
const batchCount = ref(1)
const splitMode = ref('by_count')
const ceil = ref(false)
const sourceLabel = ref('')
const remark = ref('')
const workCenterId = ref(undefined)
const owners = ref([])
const saving = ref(false)
const preview = ref([])
let previewKey = 0

const formulaOptions = computed(() => {
  let rows = listFormulas().filter((row) => row.status === 'active')
  if (itemId.value) {
    rows = rows.filter((row) => row.itemId === itemId.value)
  }
  return rows
    .slice()
    .sort((a, b) => Number(Boolean(b.isDefault)) - Number(Boolean(a.isDefault)))
    .map((row) => {
      const mark = row.isDefault ? '（默认）' : ''
      return {
        value: row.id,
        label: `${row.formulaNo || row.id} ${row.name || ''}${mark}`.trim(),
      }
    })
})
const selectedFormula = computed(() => (formulaId.value ? getFormula(formulaId.value) : null))
const selectedPlan = computed(() => (feedPlanId.value ? getFeedPlan(feedPlanId.value) : null))
const isRouteMode = computed(() => arrangeMode.value === 'route')
const routeOptions = computed(() =>
  listProductionRoutes()
    .filter((row) => row.status === 'active')
    .map((row) => ({
      value: row.id,
      label: `${row.code || ''} ${row.name || ''}`.trim(),
    })),
)
const routeAnchorLeft = computed(() => {
  const plan = selectedPlan.value
  if (plan?.productionRouteId && plan.stages?.length) {
    return routeIssuePlan(plan, 0).anchorLeft || 0
  }
  return 200
})
const routeStageRows = computed(() => {
  if (!isRouteMode.value || !routeId.value) return []
  const asked = Math.round(Number(issueCharges.value) || 0)
  const thisTime = asked > 0 && asked <= routeAnchorLeft.value ? asked : 0
  const issued = {}
  const plan = selectedPlan.value
  if (plan?.productionRouteId) {
    routeIssuePlan(plan, 0).rows.forEach((row) => {
      issued[row.stage.stageId] = row.already
    })
  }
  return listRouteGenerateStages(routeId.value).map((stage) => {
    const tank = resolveStageTankHold(stage, [])
    const handoffItemId = tank?.itemId || stage.handoffItemId
    return {
      stageId: stage.stageId,
      formulaLabel: [stage.formulaNo, stage.formulaName].filter(Boolean).join(' ') || '—',
      baseText: stage.baseBatchQty > 0 ? `${formatQty(stage.baseBatchQty)} kg` : '—',
      issued: issued[stage.stageId] || 0,
      orderCount: thisTime,
      handoffText: handoffItemId ? itemLabel(handoffItemId) : '—',
      holdText: !thisTime ? '不开' : tank ? '等罐' : '可投',
    }
  })
})
const routeCreateCount = computed(() =>
  routeStageRows.value.reduce((sum, row) => sum + (Number(row.orderCount) || 0), 0),
)
const canSubmitRoute = computed(
  () =>
    Boolean(routeId.value) &&
    Boolean(String(workCenterId.value || '').trim()) &&
    routeCreateCount.value > 0,
)
const routeColumns = [
  { title: '配方', dataIndex: 'formulaLabel' },
  { title: '基准批量', dataIndex: 'baseText', width: 120, align: 'right' },
  { title: '已开', dataIndex: 'issued', width: 72, align: 'right' },
  { title: '本次', dataIndex: 'orderCount', width: 72, align: 'right' },
  { title: '交接', dataIndex: 'handoffText', width: 160, ellipsis: true },
  { title: '下达', dataIndex: 'holdText', width: 72 },
]
const routeHint = computed(() => {
  if (!routeId.value) return '请选择生产路线。'
  const mains = Math.round(Number(issueCharges.value) || 0)
  if (!(mains > 0) || mains > routeAnchorLeft.value) {
    return feedPlanId.value
      ? `这条计划的锚点段还可开 ${routeAnchorLeft.value} 批。`
      : '请填写本次开批数。'
  }
  const stages = routeStageRows.value.length
  const planTip = feedPlanId.value ? '将挂到所选生产计划。' : '未选生产计划时按这条路线直接生成。'
  return `${planTip}本次开 ${mains} 批，生成 ${mains} 张主指令，每张含 ${stages} 张子指令。各段都开，不按预计批数少开。领用罐的入口段可标等罐，不拦下发。`
})
const workCenterLocked = computed(() =>
  Boolean(String(selectedPlan.value?.workCenterId || '').trim()),
)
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
  owners.value = resolveOwnersForCenter(centerId, selectedPlan.value)
}

const workCenterOptions = computed(() => {
  void workCenterState.centers
  const rows = listEnabledWorkCenters().map((row) => ({
    value: row.id,
    label: `${row.code || ''} ${row.name || ''}`.trim(),
  }))
  const lockedId = String(selectedPlan.value?.workCenterId || '').trim()
  if (lockedId && !rows.some((row) => row.value === lockedId)) {
    rows.unshift({
      value: lockedId,
      label: formatWorkCenterLabel(lockedId),
    })
  }
  return rows
})
const planCoverage = computed(() =>
  feedPlanId.value ? planFeedCoverage(feedPlanId.value) : { remaining: 0 },
)
const baseQty = computed(() => Number(selectedFormula.value?.baseBatchQty) || 0)
const baseText = computed(() => (baseQty.value > 0 ? `${baseQty.value} kg` : '—'))
const planRemainingText = computed(() => `${round3(planCoverage.value.remaining) || 0} kg`)
const sumQty = computed(() =>
  round3(preview.value.reduce((sum, row) => sum + (Number(row.qty) || 0), 0)),
)
const selectedMaterials = computed(() => {
  const ids = mainRawMaterialIds(selectedFormula.value)
  return ids.length ? ids.map((id) => itemLabel(id)).join('、') : '—'
})
const feedUnit = computed(() => {
  const ids = mainRawMaterialIds(selectedFormula.value)
  return ids.length ? itemUnit(ids[0]) : 'kg'
})
const outputUnit = computed(() =>
  selectedFormula.value?.itemId ? itemUnit(selectedFormula.value.itemId) : feedUnit.value,
)
const theoreticalYieldText = computed(() => {
  const rate = Number(selectedFormula.value?.theoreticalYield)
  if (!Number.isFinite(rate) || rate < 0) return '—'
  return rate <= 1 ? `${Math.round(rate * 1000) / 10}%` : String(rate)
})
const yieldRate = computed(() => {
  const y = Number(selectedFormula.value?.theoreticalYield)
  return Number.isFinite(y) && y > 0 ? y : 0
})
/** 按目标产出反算得到的投料量（拆批前） */
const reverseFeedQty = computed(() => {
  if (splitMode.value !== 'by_output') return 0
  if (!(yieldRate.value > 0)) return 0
  return feedQtyFromTargetOutput(targetOutputQty.value, yieldRate.value)
})
const reverseFeedText = computed(() => {
  if (!(reverseFeedQty.value > 0)) {
    if (splitMode.value === 'by_output' && !(yieldRate.value > 0)) return '配方未维护有效得率'
    return '—'
  }
  return `${reverseFeedQty.value} ${feedUnit.value}`
})
const metricFeedQty = computed(() => {
  if (sumQty.value > 0) return sumQty.value
  if (splitMode.value === 'by_output') return reverseFeedQty.value
  if (splitMode.value === 'by_qty') return Number(demandQty.value) || 0
  if (baseQty.value > 0) return round3(batchCount.value * baseQty.value)
  return 0
})
const theoreticalOutputText = computed(() => {
  const formula = selectedFormula.value
  const qty = metricFeedQty.value
  if (!formula || !(qty > 0) || !(yieldRate.value > 0)) return '—'
  return `${theoreticalOutput(qty, yieldRate.value)} ${outputUnit.value}`
})
const columns = [
  { title: '序号', key: 'seq', width: 56, align: 'center' },
  { title: '批次号', key: 'batchNo', width: 180 },
  { title: '计划投料量', key: 'qty', width: 150 },
  { title: '说明', key: 'note' },
]
/** 倒序展示，余数/取整补足行固定在顶部可见。提交仍按拆分顺序。 */
const displayLines = computed(() => preview.value.slice().reverse())
const hint = computed(() => {
  if (!selectedFormula.value) return '请先选择主产品与配方。'
  const planTip = feedPlanId.value ? '将挂到所选生产计划。' : '未选生产计划时按手工需求生成。'
  const ceilTip = ceil.value
    ? '余数不足一个基准批量时向上取整为完整批量。'
    : '整批等于基准批量，余数单独一张。'
  const unit = feedUnit.value
  if (splitMode.value === 'by_output') {
    if (!(yieldRate.value > 0)) return `${planTip}按目标产出须配方维护大于 0 的理论得率。`
    const out = Number(targetOutputQty.value) || 0
    return `${planTip}按目标产出 ${out} ${outputUnit.value} 反算投料 ${reverseFeedQty.value} ${unit} 后拆分，${ceilTip}向上取整后理论产出可能略高于目标。明细倒序；批次号可改。`
  }
  if (splitMode.value === 'by_qty') {
    return `${planTip}按投料量拆分，${ceilTip}本次合计 ${sumQty.value} ${unit}。批次号已按编码规则预填，可改。`
  }
  return `${planTip}按批次拆分，${ceilTip}本次合计 ${sumQty.value} ${unit}。明细倒序展示（补足/余数在上）。批次号已按编码规则预填，可改；清空后提交时再自动生成。`
})

watch(
  () => props.open,
  (val) => {
    if (!val) return
    resetForm()
  },
)

function resetForm() {
  feedPlanId.value = undefined
  arrangeMode.value = getPlanArrangeMode() === PLAN_ARRANGE_MODES.ROUTE ? 'route' : 'formula'
  routeId.value = undefined
  issueCharges.value = 1
  itemId.value = undefined
  formulaId.value = undefined
  demandQty.value = props.presetDemand || 100
  targetOutputQty.value = null
  batchCount.value = 1
  splitMode.value = 'by_count'
  ceil.value = true
  sourceLabel.value = props.presetSource || ''
  remark.value = ''
  workCenterId.value = undefined
  owners.value = []
  preview.value = []
}

/** 切换拆分方式时尽量互带数量，避免清空重填 */
function onSplitModeChange() {
  const formula = selectedFormula.value
  const y = Number(formula?.theoreticalYield)
  if (splitMode.value === 'by_output') {
    if (!(Number(targetOutputQty.value) > 0) && formula && y > 0) {
      const feed =
        Number(demandQty.value) > 0
          ? Number(demandQty.value)
          : baseQty.value > 0
            ? round3(batchCount.value * baseQty.value)
            : 0
      if (feed > 0) targetOutputQty.value = theoreticalOutput(feed, y)
    }
  } else if (splitMode.value === 'by_qty') {
    if (!(Number(demandQty.value) > 0) && Number(targetOutputQty.value) > 0 && y > 0) {
      demandQty.value = feedQtyFromTargetOutput(targetOutputQty.value, y)
    }
  }
  refreshPreview()
}

function formulasOfProduct(productId) {
  return listFormulas().filter((row) => row.status === 'active' && row.itemId === productId)
}

function noteOf(qty) {
  const base = baseQty.value
  const value = Number(qty)
  if (!(value > 0)) return '请填写计划投料量'
  if (!(base > 0)) return '按填写数量'
  if (Math.abs(value - base) < 1e-9) return '基准批量'
  if (value < base) return '不足一个基准批量'
  return '超过基准批量'
}

function onArrangeModeChange() {
  if (isRouteMode.value) preview.value = []
}

function refreshRoutePreview() {}

function onPlanChange() {
  const plan = selectedPlan.value
  if (!plan) {
    workCenterId.value = undefined
    owners.value = []
    refreshPreview()
    return
  }
  if (plan.productionRouteId && plan.stages?.length) {
    arrangeMode.value = 'route'
    routeId.value = plan.productionRouteId
    const left = routeIssuePlan(plan, 0).anchorLeft || 0
    issueCharges.value = left > 0 ? 1 : 0
    workCenterId.value = plan.workCenterId || undefined
    owners.value = resolveOwnersForCenter(workCenterId.value, plan)
    return
  }
  arrangeMode.value = 'formula'
  const formula = getFormula(plan.formulaId)
  itemId.value = plan.itemId || formula?.itemId
  formulaId.value = plan.formulaId
  workCenterId.value = plan.workCenterId || undefined
  owners.value = resolveOwnersForCenter(workCenterId.value, plan)
  const remaining = planFeedCoverage(plan.id).remaining
  if (remaining > 0) {
    demandQty.value = remaining
    const y = Number(formula?.theoreticalYield)
    if (y > 0) targetOutputQty.value = theoreticalOutput(remaining, y)
  }
  const typeLabel = FEED_PLAN_PERIOD_LABEL[plan.periodType] || '计划'
  sourceLabel.value =
    props.presetSource || `${typeLabel} ${plan.periodLabel || plan.planNo || ''}`.trim()
  if (formula?.baseBatchQty > 0 && demandQty.value > 0) {
    batchCount.value = Math.max(
      1,
      splitPlanFeedQty(demandQty.value, formula.baseBatchQty, { ceil: ceil.value }).length,
    )
  }
  refreshPreview()
}

function onProductChange() {
  if (feedPlanId.value) return
  const rows = formulasOfProduct(itemId.value)
  const picked = rows.find((row) => row.isDefault) || (rows.length === 1 ? rows[0] : null)
  formulaId.value = picked?.id
  refreshPreview()
}

function onFormulaChange() {
  const formula = selectedFormula.value
  // 按配方回填主产品（未锁定计划时）
  if (formula?.itemId && !feedPlanId.value) {
    itemId.value = formula.itemId
  }
  refreshPreview()
}

function nextPreviewRow(qty, batchNo = '') {
  previewKey += 1
  return {
    key: previewKey,
    batchNo: batchNo || '',
    qty: round3(qty),
  }
}

/** 空批次号按编码规则预填；已有内容保留。 */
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

function onQtyChange(record) {
  record.qty = round3(record.qty)
}

function refreshPreview() {
  const formula = selectedFormula.value
  const prev = preview.value.slice()
  if (!formula || formula.status !== 'active') {
    preview.value = []
    return
  }
  const base = Number(formula.baseBatchQty) || 0
  let rows = []
  if (splitMode.value === 'by_count') {
    const n = Math.max(1, Math.min(200, Number(batchCount.value) || 1))
    batchCount.value = n
    if (!(base > 0)) {
      preview.value = []
      return
    }
    // 有本次/计划投料量时：按量拆分（含向上取整）再按张数补整批；无量时仍按张数×基准批量
    const qty = Number(demandQty.value)
    if (qty > 0) {
      const natural = splitPlanFeedQty(qty, base, { ceil: ceil.value })
      let qtys = []
      if (n <= natural.length) {
        qtys = natural.slice(-n).map((row) => row.qty)
      } else {
        const pad = n - natural.length
        const pads = Array.from({ length: pad }, () => base)
        const last = natural[natural.length - 1]
        const lastIsShort = last && (last.remainder || Number(last.qty) < base - 1e-9)
        qtys = lastIsShort
          ? [...natural.slice(0, -1).map((row) => row.qty), ...pads, last.qty]
          : [...natural.map((row) => row.qty), ...pads]
      }
      rows = qtys.map((q, index) => {
        const fromEnd = qtys.length - 1 - index
        const keep = prev[prev.length - 1 - fromEnd]
        return nextPreviewRow(q, keep?.batchNo || '')
      })
    } else {
      rows = Array.from({ length: n }, (_, index) =>
        nextPreviewRow(base, prev[index]?.batchNo || ''),
      )
    }
  } else if (splitMode.value === 'by_output') {
    const y = Number(formula.theoreticalYield)
    const out = Number(targetOutputQty.value)
    if (!(out > 0) || !(y > 0) || !(base > 0)) {
      preview.value = []
      return
    }
    const qty = feedQtyFromTargetOutput(out, y)
    if (!(qty > 0)) {
      preview.value = []
      return
    }
    // 明细仍按「计划投料量」拆批；提交逻辑与按投料量相同
    rows = splitPlanFeedQty(qty, base, { ceil: ceil.value }).map((row, index) =>
      nextPreviewRow(row.qty, prev[index]?.batchNo || ''),
    )
  } else {
    const qty = Number(demandQty.value)
    if (!(qty > 0) || !(base > 0)) {
      preview.value = []
      return
    }
    rows = splitPlanFeedQty(qty, base, { ceil: ceil.value }).map((row, index) =>
      nextPreviewRow(row.qty, prev[index]?.batchNo || ''),
    )
  }
  preview.value = withPrefillBatchNos(rows)
}

function submitRoute() {
  if (!routeId.value) {
    message.warning('请选择生产路线')
    return
  }
  if (!String(workCenterId.value || '').trim()) {
    message.warning('请选择工作中心')
    return
  }
  const asked = Math.round(Number(issueCharges.value) || 0)
  if (!(asked > 0) || asked > routeAnchorLeft.value) {
    message.warning(
      feedPlanId.value ? `锚点段还可开 ${routeAnchorLeft.value} 批` : '请填写本次开批数',
    )
    return
  }
  if (!routeCreateCount.value) {
    message.warning('这条路线还不能生成指令')
    return
  }
  saving.value = true
  try {
    const created = feedPlanId.value
      ? executeFeedPlan(feedPlanId.value, {
          workCenterId: workCenterId.value || '',
          owners: owners.value,
          issueCharges: asked,
          remark: String(remark.value || '').trim(),
        })
      : executeStandaloneRoute({
          routeId: routeId.value,
          issueCharges: asked,
          workCenterId: workCenterId.value || '',
          owners: owners.value,
          remark: String(remark.value || '').trim(),
        })
    message.success(`已生成 ${asked} 张主指令，共 ${created.length} 张子指令`)
    emit('created', created)
    emit('update:open', false)
  } catch (error) {
    message.error(error.message || '生成失败')
  } finally {
    saving.value = false
  }
}

function submit() {
  if (isRouteMode.value) {
    submitRoute()
    return
  }
  if (!itemId.value) {
    message.warning('请选择主产品')
    return
  }
  const formula = selectedFormula.value
  if (!formula || formula.status !== 'active') {
    message.warning('请选择生效配方')
    return
  }
  if (!String(workCenterId.value || '').trim()) {
    message.warning('请选择工作中心')
    return
  }
  if (splitMode.value === 'by_output' && !(Number(formula.theoreticalYield) > 0)) {
    message.warning('按目标产出须配方理论得率大于 0')
    return
  }
  if (!preview.value.length) {
    message.warning(
      splitMode.value === 'by_output' ? '请填写目标产出并确认配方得率有效' : '没有可生成的批次',
    )
    return
  }
  const qtys = preview.value.map((row) => Number(row.qty))
  if (qtys.some((qty) => !(qty > 0))) {
    message.warning('每张计划投料量都要大于 0')
    return
  }
  const batchNos = preview.value.map((row) => String(row.batchNo || '').trim())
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
    let created
    const remarkText = String(remark.value || '').trim()
    if (feedPlanId.value) {
      created = executeFeedPlan(feedPlanId.value, {
        qtys,
        batchNos,
        workCenterId: workCenterId.value || '',
        owners: owners.value,
        ceil: ceil.value,
        remark: remarkText,
      })
    } else {
      created = preview.value.map((row, index) =>
        createTankChargeFromPlan({
          formulaId: formulaId.value,
          workCenterId: workCenterId.value || '',
          owners: owners.value,
          sourceLabel: sourceLabel.value || '手工需求',
          plannedQty: row.qty,
          seq: index + 1,
          batchCount: preview.value.length,
          batchNo: batchNos[index],
          remark: remarkText,
        }),
      )
    }
    message.success(`已生成 ${created.length} 张批次指令`)
    emit('created', created)
    emit('update:open', false)
  } catch (error) {
    message.error(error.message || '生成失败')
  } finally {
    saving.value = false
  }
}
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
</style>
