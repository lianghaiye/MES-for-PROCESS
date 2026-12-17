<template>
  <a-modal
    :open="open"
    title="合并排产"
    :width="960"
    :mask-closable="false"
    destroy-on-close
    @cancel="handleCancel"
  >
    <div class="modal-basic-card">
      <div class="section-title">本次纳入量（可小于剩余，拆到多张计划）</div>
      <a-table
        :columns="allocColumns"
        :data-source="allocRows"
        row-key="id"
        size="small"
        :pagination="false"
        :scroll="{ y: 180 }"
      >
        <template #bodyCell="{ column, record }">
          <template v-if="column.key === 'takeQty'">
            <a-input-number
              v-model:value="allocMap[record.id]"
              size="small"
              :min="0"
              :max="Number(record.remainingQty) || 0"
              :precision="3"
              style="width: 100%"
              @change="syncSuggestQty"
            />
          </template>
          <template v-else-if="column.key === 'remainingQty'">
            {{ formatQty(record.remainingQty) }}
          </template>
        </template>
      </a-table>
      <a-row :gutter="[24, 8]" class="net-grid" style="margin-top: 12px">
        <a-col :span="8">
          <span class="info-label">产品：</span>
          <span class="info-value">{{ net.productCode }} {{ net.productName }}</span>
        </a-col>
        <a-col :span="8">
          <span class="info-label">本次纳入：</span>
          <span class="info-value">{{ formatQty(net.demandQty) }} {{ net.unit }}</span>
        </a-col>
        <a-col :span="8">
          <span class="info-label">自由备货：</span>
          <span class="info-value">{{ formatQty(net.freeQty) }} {{ net.unit }}</span>
        </a-col>
        <a-col :span="8">
          <span class="info-label">净需求：</span>
          <span class="info-value strong">{{ formatQty(net.netOutputQty) }} {{ net.unit }}</span>
        </a-col>
        <a-col :span="8">
          <span class="info-label">建议投料：</span>
          <span class="info-value">{{ formatQty(net.suggestFeedQty) }}</span>
        </a-col>
      </a-row>
    </div>

    <div class="modal-basic-card" style="margin-top: 12px">
      <div class="section-title">落生产计划</div>
      <a-form layout="inline" class="horizontal-form" :model="form">
        <a-row :gutter="[12, 8]" style="width: 100%">
          <a-col :span="12">
            <a-form-item label="方式" required>
              <a-radio-group v-model:value="form.mode" size="small">
                <a-radio-button value="create">新建计划</a-radio-button>
                <a-radio-button value="merge">并入未开启计划</a-radio-button>
              </a-radio-group>
            </a-form-item>
          </a-col>
          <a-col :span="12">
            <a-form-item label="计划方式" required>
              <a-radio-group v-model:value="form.planMode" size="small" @change="onPlanModeChange">
                <a-radio-button value="formula">单配方</a-radio-button>
                <a-radio-button value="route">多配方</a-radio-button>
              </a-radio-group>
            </a-form-item>
          </a-col>

          <template v-if="form.planMode === 'formula'">
            <a-col :span="12">
              <a-form-item label="配方" required>
                <a-select
                  v-model:value="form.formulaId"
                  size="small"
                  :options="formulaOptions"
                  :placeholder="formulaOptions.length ? '请选择生效配方' : '该产品暂无生效配方'"
                  :not-found-content="
                    formulaOptions.length ? undefined : '请先在配方管理维护并发布生效配方'
                  "
                  style="width: 100%"
                  @change="onFormulaChange"
                />
              </a-form-item>
            </a-col>
          </template>

          <template v-else>
            <a-col :span="12">
              <a-form-item label="生产路线" required>
                <a-select
                  v-model:value="form.productionRouteId"
                  size="small"
                  show-search
                  option-filter-prop="label"
                  :options="productionRouteOptions"
                  :placeholder="
                    productionRouteOptions.length ? '选择生产路线' : '暂无匹配该产品的生效路线'
                  "
                  :not-found-content="
                    productionRouteOptions.length
                      ? undefined
                      : '请先在生产路线维护末段为该产品的生效路线'
                  "
                  style="width: 100%"
                  @change="onProductionRouteChange"
                />
              </a-form-item>
            </a-col>
            <a-col :span="12">
              <a-form-item label="推算">
                <a-radio-group
                  v-model:value="form.anchorMode"
                  size="small"
                  @change="onAnchorModeChange"
                >
                  <a-radio-button value="backward">按产出反推</a-radio-button>
                  <a-radio-button value="forward">按投料正推</a-radio-button>
                </a-radio-group>
              </a-form-item>
            </a-col>
            <a-col :span="12">
              <a-form-item label="锚点段" required>
                <a-select
                  v-model:value="form.anchorStageId"
                  size="small"
                  disabled
                  :options="anchorStageOptions"
                  :placeholder="
                    form.anchorMode === 'backward' ? '默认路线最后一段' : '默认路线第一段'
                  "
                  style="width: 100%"
                />
              </a-form-item>
            </a-col>
          </template>

          <a-col :span="12">
            <a-form-item label="工作中心">
              <a-select
                v-model:value="form.workCenterId"
                allow-clear
                size="small"
                :options="workCenterOptions"
                placeholder="可选"
                style="width: 100%"
                @change="form.feedPlanId = undefined"
              />
            </a-form-item>
          </a-col>
          <a-col v-if="form.mode === 'merge'" :span="12">
            <a-form-item label="目标计划" required>
              <a-select
                v-model:value="form.feedPlanId"
                size="small"
                :options="existingPlanOptions"
                placeholder="选择未开启计划"
                style="width: 100%"
              />
            </a-form-item>
          </a-col>
          <template v-if="form.mode === 'create'">
            <a-col :span="8">
              <a-form-item label="期间" required>
                <a-select
                  v-model:value="form.periodType"
                  size="small"
                  :options="periodOptions"
                  style="width: 100%"
                />
              </a-form-item>
            </a-col>
            <a-col :span="8">
              <a-form-item label="日期" required>
                <a-date-picker v-model:value="form.date" size="small" style="width: 100%" />
              </a-form-item>
            </a-col>
            <a-col v-if="form.planMode === 'formula'" :span="8">
              <a-form-item label="拆分">
                <a-select
                  v-model:value="form.splitTo"
                  allow-clear
                  size="small"
                  :options="splitOptions"
                  placeholder="不拆分"
                  style="width: 100%"
                />
              </a-form-item>
            </a-col>
          </template>

          <a-col v-if="form.planMode === 'formula'" :span="12">
            <a-form-item label="目标投料" required>
              <a-input-number
                v-model:value="form.targetFeedQty"
                size="small"
                :min="0"
                :precision="3"
                style="width: 100%"
              />
            </a-form-item>
          </a-col>
          <a-col v-else :span="16">
            <a-form-item :label="qtyFieldLabel" required>
              <div class="anchor-qty-field">
                <a-radio-group
                  v-model:value="form.anchorInputMode"
                  size="small"
                  @change="onAnchorInputModeChange"
                >
                  <a-radio-button value="qty">数量</a-radio-button>
                  <a-radio-button value="charge">批次</a-radio-button>
                </a-radio-group>
                <a-input-number
                  v-if="form.anchorInputMode === 'charge'"
                  v-model:value="form.chargeCount"
                  size="small"
                  :min="1"
                  :precision="0"
                  :step="1"
                  addon-after="批"
                  placeholder="开几批"
                  @change="syncQtyFromCharges"
                />
                <a-input-number
                  v-else
                  v-model:value="form.targetFeedQty"
                  size="small"
                  :min="0"
                  :precision="3"
                  placeholder="手工填写"
                  style="width: 100%"
                />
              </div>
              <div
                v-if="form.anchorInputMode === 'charge' && Number(form.targetFeedQty) > 0"
                class="field-hint"
              >
                按锚点段一批折合 {{ formatQty(form.targetFeedQty) }} {{ routeAnchorUnit }}
              </div>
            </a-form-item>
          </a-col>
          <a-col v-if="form.mode === 'create'" :span="12">
            <a-form-item label="计划名称">
              <a-input v-model:value="form.planName" size="small" placeholder="可空，系统默认" />
            </a-form-item>
          </a-col>

          <a-col v-if="form.planMode === 'route'" :span="24">
            <a-table
              :columns="routePreviewColumns"
              :data-source="routePreviewRows"
              row-key="stageId"
              size="small"
              :pagination="false"
              :locale="{
                emptyText: form.productionRouteId ? '请填写锚点数量' : '请先选择生产路线',
              }"
            />
            <p class="route-charge-hint">
              可开批数就是这一段的指令张数，一批一张。不够一批为
              0，不开指令。按产出反推以末段产出为锚点；按投料正推以首段投料为锚点，沿交接推到各段。
            </p>
          </a-col>
        </a-row>
      </a-form>
    </div>

    <a-alert type="info" show-icon class="modal-tip" :message="tipMessage" />

    <template #footer>
      <a-button @click="handleCancel">取消</a-button>
      <a-button type="primary" :loading="saving" @click="handleOk">确定合并</a-button>
    </template>
  </a-modal>
</template>

<script setup>
import { computed, reactive, ref, watch } from 'vue'
import dayjs from 'dayjs'
import { message } from 'ant-design-vue'
import {
  calcNetDemandForLines,
  getSalesDemand,
  listOpenFeedPlansForItem,
  listProductionRoutesForItem,
  mergeDemandsIntoFeedPlan,
  resolveRouteAnchorStage,
} from '@/store/salesDemandPoolStore'
import { listActiveFormulas, getFormula, itemUnit } from '@/store/processFormulaStore'
import { getProductionRoute } from '@/store/productionRouteStore'
import { workCenterState } from '@/store/workCenterStore'
import { explodeProductionRoute } from '@/utils/productionRouteMath'
import { isSharedTankFeed } from '@/store/handoffTankStore'
import {
  FEED_PLAN_PERIOD,
  FEED_PLAN_PERIOD_OPTIONS,
  FEED_PLAN_SPLIT,
  FEED_PLAN_SPLIT_LABEL,
} from '@/utils/feedPlanPeriod'
import { formatQty } from '@/utils/numberFormat'

const props = defineProps({
  open: { type: Boolean, default: false },
  demandIds: { type: Array, default: () => [] },
})

const emit = defineEmits(['update:open', 'success'])

const saving = ref(false)
const allocMap = reactive({})
const form = reactive({
  mode: 'create',
  planMode: 'formula',
  formulaId: undefined,
  productionRouteId: undefined,
  anchorMode: 'backward',
  anchorStageId: undefined,
  anchorInputMode: 'qty',
  chargeCount: 1,
  workCenterId: undefined,
  feedPlanId: undefined,
  periodType: FEED_PLAN_PERIOD.WEEK,
  date: dayjs(),
  splitTo: undefined,
  targetFeedQty: null,
  planName: '',
})

const periodOptions = FEED_PLAN_PERIOD_OPTIONS.filter(
  (row) => row.value !== FEED_PLAN_PERIOD.CUSTOM,
)
const splitOptions = [
  { value: FEED_PLAN_SPLIT.WEEK, label: FEED_PLAN_SPLIT_LABEL[FEED_PLAN_SPLIT.WEEK] || '拆到周' },
  { value: FEED_PLAN_SPLIT.DAY, label: FEED_PLAN_SPLIT_LABEL[FEED_PLAN_SPLIT.DAY] || '拆到日' },
]

const allocColumns = [
  { title: '销售订单', dataIndex: 'salesOrderNo', key: 'salesOrderNo', width: 120 },
  { title: '交期', dataIndex: 'deliveryDate', key: 'deliveryDate', width: 100 },
  { title: '剩余', key: 'remainingQty', width: 90, align: 'right' },
  { title: '本次纳入', key: 'takeQty', width: 120 },
]

const routePreviewColumns = [
  { title: '配方', dataIndex: 'formulaName' },
  { title: '基准批量', dataIndex: 'baseText', width: 110, align: 'right' },
  { title: '目标投料', dataIndex: 'feedText', width: 110, align: 'right' },
  { title: '目标产出', dataIndex: 'outputText', width: 110, align: 'right' },
  { title: '可开批数', dataIndex: 'charges', width: 88, align: 'right' },
  { title: '指令张数', dataIndex: 'charges', key: 'orderCount', width: 88, align: 'right' },
  { title: '不满一批', dataIndex: 'remainText', width: 100, align: 'right' },
  { title: '下达', dataIndex: 'holdText', width: 72 },
]

const allocRows = computed(() => props.demandIds.map((id) => getSalesDemand(id)).filter(Boolean))

const net = computed(() => calcNetDemandForLines(props.demandIds, { ...allocMap }))

const qtyFieldLabel = computed(() => (form.anchorMode === 'backward' ? '锚点产出' : '锚点投料'))

const tipMessage = computed(() =>
  form.planMode === 'route'
    ? '多配方按生产路线落计划：路线按末段成品匹配；默认末段产出反推，也可首段投料正推。并入仅限同一条路线的未开启计划。'
    : '多张销售需求合成一条净需求后落到生产计划，不按一单一计划。本次纳入量可小于剩余量，剩余可再合并到其他计划。',
)

const formulaOptions = computed(() => {
  const itemId = net.value.itemId
  return listActiveFormulas()
    .filter((row) => !itemId || row.itemId === itemId)
    .map((row) => ({ value: row.id, label: row.name || row.code || row.id }))
})

const productionRouteOptions = computed(() =>
  listProductionRoutesForItem(net.value.itemId).map((row) => ({
    value: row.id,
    label: `${row.code || ''} ${row.name || row.id}`.trim(),
  })),
)

const anchorStageOptions = computed(() => {
  const route = getProductionRoute(form.productionRouteId)
  return (route?.stages || []).map((stage) => {
    const formula = getFormula(stage.formulaId)
    return {
      value: stage.id,
      label: formula ? `${formula.formulaNo || ''} ${formula.name || ''}`.trim() : stage.id,
    }
  })
})

const routeAnchorUnit = computed(() => {
  const route = getProductionRoute(form.productionRouteId)
  const stage = (route?.stages || []).find((row) => row.id === form.anchorStageId)
  const formula = getFormula(stage?.formulaId)
  return formula?.itemId ? itemUnit(formula.itemId) : 'kg'
})

const routePreviewRows = computed(() => {
  if (form.planMode !== 'route' || !form.productionRouteId || !form.anchorStageId) return []
  const route = getProductionRoute(form.productionRouteId)
  if (!route) return []
  const ready = {
    ...route,
    stages: (route.stages || []).map((stage) => ({
      ...stage,
      formula: getFormula(stage.formulaId),
    })),
  }
  const qty = Number(form.targetFeedQty) > 0 ? Number(form.targetFeedQty) : 0
  const exploded = explodeProductionRoute(ready, form.anchorStageId, form.anchorMode, qty, {
    isTankFeed: isSharedTankFeed,
  })
  return exploded.map((row) => {
    const mainUnit = itemUnit(row.itemId) || 'kg'
    const handoffUnit = itemUnit(row.handoffItemId || row.itemId) || mainUnit
    return {
      ...row,
      formulaName: row.formulaName || row.formulaNo || row.stageId,
      feedText: row.targetFeed == null ? '—' : `${formatQty(row.targetFeed)} ${mainUnit}`,
      baseText: row.baseBatchQty > 0 ? `${formatQty(row.baseBatchQty)} ${mainUnit}` : '—',
      outputText: row.targetOutput == null ? '—' : `${formatQty(row.targetOutput)} ${mainUnit}`,
      remainText: row.remainderQty > 0 ? `${formatQty(row.remainderQty)} ${handoffUnit}` : '—',
      holdText: row.tankHold ? '等罐' : '可投',
    }
  })
})

const workCenterOptions = computed(() => {
  void workCenterState.centers
  return (workCenterState.centers || []).map((row) => ({
    value: row.id,
    label: row.name || row.code || row.id,
  }))
})

const existingPlanOptions = computed(() => {
  const itemId = net.value.itemId
  if (!itemId) return []
  return listOpenFeedPlansForItem(itemId, form.workCenterId, {
    planMode: form.planMode,
    formulaId: form.planMode === 'formula' ? form.formulaId : undefined,
    productionRouteId: form.planMode === 'route' ? form.productionRouteId : undefined,
  }).map((row) => ({
    value: row.id,
    label: `${row.planNo} · ${row.planName || row.periodLabel || ''}${
      row.productionRouteName ? ` · ${row.productionRouteName}` : ''
    }（目标 ${row.targetQty}）`,
  }))
})

function suggestQtyForMode() {
  const n = calcNetDemandForLines(props.demandIds, { ...allocMap })
  if (form.planMode === 'route' && form.anchorMode === 'backward') {
    return n.netOutputQty > 0 ? n.netOutputQty : null
  }
  return n.suggestFeedQty > 0 ? n.suggestFeedQty : null
}

function syncSuggestQty() {
  form.targetFeedQty = suggestQtyForMode()
  if (form.planMode === 'route' && form.anchorInputMode === 'charge') {
    const unit = anchorChargeUnit()
    const qty = Number(form.targetFeedQty)
    form.chargeCount =
      unit > 0 && qty > 0 ? Math.max(1, Math.round(qty / unit)) : form.chargeCount || 1
    syncQtyFromCharges()
  }
}

function applyAnchorStage() {
  const route = getProductionRoute(form.productionRouteId)
  const anchor = resolveRouteAnchorStage(route, form.anchorMode)
  form.anchorStageId = anchor?.stageId
}

function anchorChargeUnit() {
  const route = getProductionRoute(form.productionRouteId)
  const stage = (route?.stages || []).find((row) => row.id === form.anchorStageId)
  const formula = getFormula(stage?.formulaId)
  if (!formula) return 0
  if (form.anchorMode === 'backward') {
    const main = (formula.outputs || []).find((row) => row.role === 'main')
    const expected = Number(main?.expectedQty)
    if (expected > 0) return expected
    return (Number(formula.baseBatchQty) || 0) * (Number(formula.theoreticalYield) || 0)
  }
  return Number(formula.baseBatchQty) || 0
}

function syncQtyFromCharges() {
  const count = Number(form.chargeCount)
  const unit = anchorChargeUnit()
  form.targetFeedQty = count > 0 && unit > 0 ? Math.round(count * unit * 1000) / 1000 : null
}

function onAnchorInputModeChange() {
  if (form.anchorInputMode !== 'charge') return
  const unit = anchorChargeUnit()
  const qty = Number(form.targetFeedQty)
  form.chargeCount =
    unit > 0 && qty > 0 ? Math.max(1, Math.round(qty / unit)) : form.chargeCount || 1
  syncQtyFromCharges()
}

function onPlanModeChange() {
  form.feedPlanId = undefined
  form.splitTo = undefined
  form.anchorInputMode = 'qty'
  form.chargeCount = 1
  if (form.planMode === 'route') {
    form.formulaId = undefined
    form.anchorMode = 'backward'
    if (!form.productionRouteId && productionRouteOptions.value.length === 1) {
      form.productionRouteId = productionRouteOptions.value[0].value
    }
    applyAnchorStage()
  } else {
    form.productionRouteId = undefined
    form.anchorStageId = undefined
    form.formulaId = net.value.formula?.id
  }
  syncSuggestQty()
}

function onFormulaChange() {
  form.feedPlanId = undefined
}

function onProductionRouteChange() {
  form.feedPlanId = undefined
  applyAnchorStage()
  syncSuggestQty()
}

function onAnchorModeChange() {
  applyAnchorStage()
  syncSuggestQty()
}

watch(
  () => props.open,
  (open) => {
    if (!open) return
    Object.keys(allocMap).forEach((k) => delete allocMap[k])
    props.demandIds.forEach((id) => {
      const row = getSalesDemand(id)
      allocMap[id] = Number(row?.remainingQty) || 0
    })
    const n = calcNetDemandForLines(props.demandIds, { ...allocMap })
    form.mode = 'create'
    form.planMode = 'formula'
    form.formulaId = n.formula?.id
    form.productionRouteId = undefined
    form.anchorMode = 'backward'
    form.anchorStageId = undefined
    form.anchorInputMode = 'qty'
    form.chargeCount = 1
    form.workCenterId = undefined
    form.feedPlanId = undefined
    form.periodType = FEED_PLAN_PERIOD.WEEK
    form.date = n.rows[0]?.deliveryDate ? dayjs(n.rows[0].deliveryDate) : dayjs()
    form.splitTo = undefined
    form.targetFeedQty = n.suggestFeedQty > 0 ? n.suggestFeedQty : null
    form.planName = ''
  },
)

function handleCancel() {
  emit('update:open', false)
}

async function handleOk() {
  saving.value = true
  try {
    const result = mergeDemandsIntoFeedPlan({
      demandIds: props.demandIds,
      allocations: { ...allocMap },
      mode: form.mode,
      planMode: form.planMode,
      feedPlanId: form.feedPlanId,
      formulaId: form.formulaId,
      productionRouteId: form.productionRouteId,
      anchorMode: form.anchorMode,
      anchorStageId: form.anchorStageId,
      anchorInputMode: form.planMode === 'route' ? form.anchorInputMode : 'qty',
      anchorChargeCount: form.planMode === 'route' ? form.chargeCount : 0,
      workCenterId: form.workCenterId,
      periodType: form.periodType,
      date: form.date,
      targetFeedQty: form.targetFeedQty,
      planName: form.planName,
      splitTo: form.planMode === 'formula' ? form.splitTo : undefined,
    })
    message.success(`已落到生产计划 ${result.plan.planNo}`)
    emit('success', result)
    emit('update:open', false)
  } catch (err) {
    message.error(err?.message || '合并失败')
  } finally {
    saving.value = false
  }
}
</script>

<style scoped lang="less">
.net-grid {
  .info-label {
    color: #4e5969;
  }
  .info-value {
    color: #1f2329;
    &.strong {
      font-weight: 600;
      color: #1677ff;
    }
  }
}
.modal-tip {
  margin-top: 12px;
}
.section-title {
  margin-bottom: 8px;
  font-size: 14px;
  font-weight: 600;
}
.anchor-qty-field {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
}
.anchor-qty-field :deep(.ant-radio-group) {
  flex: none;
}
.anchor-qty-field :deep(.ant-input-number) {
  flex: 1;
  min-width: 0;
}
.field-hint {
  margin-top: 4px;
  color: #86909c;
  font-size: 12px;
  line-height: 20px;
}
.route-charge-hint {
  margin: 8px 0 0;
  color: #4e5969;
  font-size: 13px;
  line-height: 22px;
}
</style>
