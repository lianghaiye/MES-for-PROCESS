<template>
  <FormCreateShell page-mode :title="pageTitle" @cancel="goBack">
    <template #footer>
      <a-button @click="goBack">取消</a-button>
      <a-button type="primary" :loading="saving" @click="handleSave">保存</a-button>
    </template>

    <div class="modal-basic-card">
      <div class="section-title">基本信息</div>
      <a-form layout="inline" class="horizontal-form">
        <a-row :gutter="[12, 8]" style="width: 100%">
          <a-col :span="8">
            <a-form-item label="计划编号">
              <a-input
                v-model:value="form.planNo"
                size="small"
                allow-clear
                placeholder="不填则按系统规则生成"
                :disabled="planNoLocked"
              />
            </a-form-item>
          </a-col>
          <a-col :span="8">
            <a-form-item label="计划名称">
              <a-input
                :value="form.planName"
                size="small"
                allow-clear
                placeholder="默认：期间+期间类型+计划"
                @update:value="onPlanNameInput"
              />
            </a-form-item>
          </a-col>
          <a-col :span="8">
            <a-form-item label="期间类型" required>
              <a-select
                v-model:value="form.periodType"
                size="small"
                :options="periodOptions"
                :disabled="periodFieldsLocked"
                @change="onPeriodTypeChange"
              />
            </a-form-item>
          </a-col>
          <a-col :span="8">
            <a-form-item label="期间" required>
              <a-range-picker
                v-if="form.periodType === 'custom'"
                v-model:value="form.range"
                size="small"
                style="width: 100%"
                :disabled="periodFieldsLocked"
                @change="onPlanDateChange"
              />
              <a-date-picker
                v-else
                v-model:value="form.date"
                size="small"
                style="width: 100%"
                :picker="pickerMode"
                :disabled="periodFieldsLocked"
                @change="onPlanDateChange"
              />
            </a-form-item>
          </a-col>
          <a-col :span="8">
            <a-form-item label="计划方式">
              <a-radio-group v-model:value="form.planMode" size="small" :disabled="planModeLocked">
                <a-radio-button value="formula">单配方</a-radio-button>
                <a-radio-button value="route">多配方</a-radio-button>
              </a-radio-group>
            </a-form-item>
          </a-col>
          <a-col v-if="form.planMode !== 'route'" :span="8">
            <a-form-item label="主产品" required>
              <MasterItemSelect
                v-model="form.itemId"
                modal-title="选择主产品"
                placeholder="输入编码或名称"
                :disabled="productLocked"
                @change="onProductChange"
              />
            </a-form-item>
          </a-col>
          <a-col v-if="form.planMode !== 'route'" :span="8">
            <a-form-item label="配方" required>
              <FeedPlanSearchSelect
                v-model="form.formulaId"
                title="选择配方"
                placeholder="输入编号或名称"
                :options="formulaOptions"
                :item-id="form.itemId"
                :include-ids="form.formulaId ? [form.formulaId] : []"
                :disabled="childIdentityLocked"
                @change="
                  () => {
                    form.parentId = undefined
                    onFormulaChangeForQty()
                  }
                "
              />
            </a-form-item>
          </a-col>
          <a-col v-if="form.planMode === 'route'" :span="8">
            <a-form-item label="生产路线" required>
              <a-select
                v-model:value="form.productionRouteId"
                size="small"
                show-search
                option-filter-prop="label"
                placeholder="选择路线"
                :options="productionRouteOptions"
                :disabled="!!editingId"
                @change="onProductionRouteChange"
              />
            </a-form-item>
          </a-col>
          <a-col v-if="form.planMode === 'route'" :span="8">
            <a-form-item label="推算">
              <a-radio-group
                v-model:value="form.anchorMode"
                size="small"
                :disabled="!!editingId"
                @change="onAnchorModeChange"
              >
                <a-radio-button value="forward">按投料正推</a-radio-button>
                <a-radio-button value="backward">按产出反推</a-radio-button>
              </a-radio-group>
            </a-form-item>
          </a-col>
          <a-col v-if="form.planMode === 'route'" :span="8">
            <a-form-item label="锚点段" required>
              <a-select
                v-model:value="form.anchorStageId"
                size="small"
                disabled
                :options="anchorStageOptions"
                :placeholder="
                  form.anchorMode === 'backward' ? '默认路线最后一段' : '默认路线第一段'
                "
              />
            </a-form-item>
          </a-col>
          <a-col v-if="form.planMode === 'route'" :span="16">
            <a-form-item :label="form.anchorMode === 'backward' ? '锚点产出' : '锚点投料'" required>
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
                  v-model:value="form.targetQty"
                  size="small"
                  :min="0.001"
                  :step="0.001"
                  :formatter="inputNumberFormatter"
                  :parser="inputNumberParser"
                  :addon-after="feedUnit"
                  placeholder="手工填写"
                  @change="onTargetQtyChange"
                />
              </div>
              <div
                v-if="form.anchorInputMode === 'charge' && Number(form.targetQty) > 0"
                class="field-hint"
              >
                按锚点段一批折合 {{ formatQty(form.targetQty) }} {{ routeAnchorUnit }}
              </div>
            </a-form-item>
          </a-col>
          <a-col :span="8">
            <a-form-item label="工作中心">
              <a-select
                v-model:value="form.workCenterId"
                size="small"
                allow-clear
                show-search
                option-filter-prop="label"
                placeholder="默认当前工作中心"
                :options="workCenterOptions"
                :disabled="childIdentityLocked"
                @change="onWorkCenterChange"
              />
            </a-form-item>
          </a-col>
          <a-col :span="form.planMode === 'route' ? 16 : 8">
            <a-form-item label="负责人">
              <a-select
                v-model:value="form.owners"
                class="owner-select"
                mode="multiple"
                size="small"
                allow-clear
                show-search
                option-filter-prop="label"
                placeholder="选工作中心后带出，可多选"
                :options="ownerOptions"
                :disabled="childIdentityLocked"
                style="width: 100%"
              />
            </a-form-item>
          </a-col>
          <a-col v-if="form.planMode !== 'route'" :span="8">
            <a-form-item label="数量口径">
              <a-radio-group
                v-model:value="qtyInputMode"
                class="qty-mode-group"
                size="small"
                @change="onQtyInputModeChange"
              >
                <a-radio-button value="by_feed">按投料量</a-radio-button>
                <a-radio-button value="by_output">按目标产出</a-radio-button>
                <a-radio-button value="by_charge">按批次</a-radio-button>
              </a-radio-group>
            </a-form-item>
          </a-col>
          <a-col v-if="form.planMode !== 'route' && qtyInputMode === 'by_feed'" :span="8">
            <a-form-item label="目标投料量" required>
              <a-input-number
                v-model:value="form.targetQty"
                size="small"
                :min="0.001"
                :step="0.001"
                :formatter="inputNumberFormatter"
                :parser="inputNumberParser"
                :addon-after="feedUnit"
                style="width: 100%"
                placeholder="手工填写"
                @change="onTargetQtyChange"
              />
            </a-form-item>
          </a-col>
          <a-col v-if="form.planMode !== 'route' && qtyInputMode === 'by_output'" :span="8">
            <a-form-item label="目标产出" required>
              <a-input-number
                v-model:value="targetOutputQty"
                size="small"
                :min="0.001"
                :step="0.001"
                :formatter="inputNumberFormatter"
                :parser="inputNumberParser"
                :addon-after="outputUnit"
                style="width: 100%"
                placeholder="按得率反算投料"
                @change="onTargetOutputChange"
              />
            </a-form-item>
          </a-col>
          <a-col v-if="form.planMode !== 'route' && qtyInputMode === 'by_charge'" :span="8">
            <a-form-item label="目标批数" required>
              <a-input-number
                v-model:value="form.chargeCount"
                size="small"
                :min="1"
                :precision="0"
                :step="1"
                addon-after="批"
                style="width: 100%"
                placeholder="开几批"
                @change="syncFormulaQtyFromCharges"
              />
              <div v-if="Number(form.targetQty) > 0" class="field-hint">
                按基准批量折合 {{ formatQty(form.targetQty) }} {{ feedUnit }}
              </div>
            </a-form-item>
          </a-col>
          <a-col v-if="showFormulaSplit" :span="8">
            <a-form-item label="拆分子计划">
              <a-select
                v-model:value="form.splitTo"
                size="small"
                :options="splitOptionsForCreate"
                @change="onCreateSplitToChange"
              />
            </a-form-item>
          </a-col>
          <a-col v-if="showFormulaSplitRules" :span="16">
            <a-form-item label="拆分规则">
              <a-space :size="16" wrap>
                <a-checkbox v-model:checked="form.skipRestDays">
                  跳过休息日（周六/周日）
                </a-checkbox>
                <a-checkbox v-model:checked="form.skipHolidays" disabled> 跳过法定假日 </a-checkbox>
              </a-space>
            </a-form-item>
          </a-col>
          <a-col v-if="form.planMode === 'route'" :span="24">
            <div v-if="routeTankCards.length" class="tank-handoff">
              <div v-for="card in routeTankCards" :key="card.deviceId" class="tank-handoff-row">
                <span class="tank-kv">
                  <span class="tank-label">领用罐：</span>
                  <span class="tank-value">{{ card.name || '—' }}</span>
                </span>
                <span class="tank-field">
                  <span class="tank-label">期初</span>
                  <a-input-number
                    :value="card.opening"
                    size="small"
                    :min="0"
                    :step="0.001"
                    addon-after="kg"
                    style="width: 160px"
                    @change="(value) => onTankOpeningChange(card.itemId, value)"
                  />
                </span>
                <span>已入罐 {{ card.postedText }}</span>
                <span>已放行 {{ card.released }} 槽</span>
                <span>结存 {{ card.balanceText }}</span>
                <span>还可开 {{ card.readyCharges }} 槽</span>
              </div>
              <p class="route-charge-hint">
                领用罐在生产路线上配置，这里只带出来，不能改。期初手填，默认 0，只参与结存 /
                等罐计算，不生成库存批次；罐内实料请在库存做入库建批后再投料。本期登记进这只罐的产出记在已入罐，不改期初。结存
                = 期初 + 已入罐 − 已放行槽数 ×
                一槽吃进。入口段可标等罐，但不拦下发。程序不会把结存写成下一期期初。
              </p>
            </div>
            <a-table
              :columns="routePreviewColumns"
              :data-source="routePreviewRows"
              row-key="stageId"
              size="small"
              :pagination="false"
            >
              <template #bodyCell="{ column, record }">
                <template v-if="column.key === 'opening'">
                  <div class="heel-cell">
                    <span class="heel-name">{{ record.heelName }}</span>
                    <a-input-number
                      :value="record.openingQty"
                      size="small"
                      :min="0"
                      :step="0.001"
                      style="width: 100%"
                      @change="(value) => onOpeningChange(record.stageId, value)"
                    />
                  </div>
                </template>
              </template>
            </a-table>
            <p class="route-charge-hint">
              可开批数就是这一段的指令张数，一批一张。不够一批为
              0，不开指令。表内「期初余量」只参与可开批数 /
              不满一批计算，不生成库存批次。格子上写的是料名：浆化是含锂浆料，一次酸浸也是含锂浆料，中和是粗卤水。不是池子里所有的料，也不是整条路线的主产品。上面的领用罐才是跨车间那一只罐。
            </p>
          </a-col>
          <a-col v-else :span="24">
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
                  {{ qtyInputMode === 'by_output' ? '反算投料' : '理论产出' }}
                </div>
                <div class="plan-metric-value accent">
                  {{ qtyInputMode === 'by_output' ? reverseFeedText : theoreticalOutputText }}
                </div>
              </div>
            </div>
          </a-col>
          <a-col :span="8">
            <a-form-item label="上级计划">
              <a-select
                v-model:value="form.parentId"
                size="small"
                allow-clear
                placeholder="可不选"
                :options="parentOptions"
                :disabled="Boolean(editingId) || !parentType"
              />
            </a-form-item>
          </a-col>
          <a-col :span="8">
            <a-form-item label="计划来源" required>
              <a-select
                v-model:value="form.source"
                size="small"
                :options="sourceOptions"
                placeholder="请选择"
              />
            </a-form-item>
          </a-col>
          <a-col :span="8">
            <a-form-item label="来源单号">
              <a-input
                v-model:value="form.sourceRef"
                size="small"
                allow-clear
                placeholder="订单号 / 补货单号等，可空"
              />
            </a-form-item>
          </a-col>
          <a-col :span="24">
            <a-form-item label="备注" class="remark-item">
              <a-textarea v-model:value="form.remark" :rows="2" size="small" />
            </a-form-item>
          </a-col>
        </a-row>
      </a-form>
    </div>
  </FormCreateShell>
</template>

<script setup>
import { computed, reactive, ref, watch } from 'vue'
import { message, Modal } from 'ant-design-vue'
import dayjs from 'dayjs'
import isoWeek from 'dayjs/plugin/isoWeek'
import { useRoute } from 'vue-router'
import FormCreateShell from '@/components/FormCreateShell.vue'
import FeedPlanSearchSelect from '@/views/planning/components/FeedPlanSearchSelect.vue'
import MasterItemSelect from '@/views/product-process/components/MasterItemSelect.vue'
import { useFormCreatePage } from '@/composables/useFormCreatePage'
import { getFormula, itemLabel, itemUnit, listFormulas } from '@/store/processFormulaStore'
import { getPlanArrangeMode } from '@/store/functionParamStore'
import { getProductionRoute, listProductionRoutes } from '@/store/productionRouteStore'
import {
  isSharedTankFeed,
  setTankOpening,
  tankBalance,
  tanksForRoute,
} from '@/store/handoffTankStore'
import { listBatchOrders, releaseSharedTankHolds } from '@/store/batchInstructionStore'
import { carryRoutePeriods, explodeProductionRoute } from '@/utils/productionRouteMath'
import { feedQtyFromTargetOutput, theoreticalOutput } from '@/utils/processBatchMath'
import {
  childPlans,
  feedPlanState,
  getFeedPlan,
  mainRawMaterialIds,
  saveFeedPlan,
} from '@/store/feedPlanStore'
import {
  listEnabledWorkCenters,
  normalizeOwnerNames,
  resolveWorkCenterOwners,
  workCenterState,
} from '@/store/workCenterStore'
import { personInChargeOptions } from '@/mock/workOrderOptions'
import { personnelOptions } from '@/mock/personnel'
import { resolveCurrentUserDefaultWorkCenterId } from '@/utils/employeeProfileResolver'
import {
  buildFeedPlanPeriod,
  defaultPlanName,
  FEED_PLAN_PERIOD,
  FEED_PLAN_PERIOD_LABEL,
  FEED_PLAN_PERIOD_OPTIONS,
  FEED_PLAN_SOURCE,
  FEED_PLAN_SOURCE_OPTIONS,
  FEED_PLAN_SPLIT,
  FEED_PLAN_SPLIT_OPTIONS,
  parentPeriodType,
  periodCovers,
} from '@/utils/feedPlanPeriod'
import { formatQty, inputNumberFormatter, inputNumberParser } from '@/utils/numberFormat'

dayjs.extend(isoWeek)
defineOptions({ name: 'FeedPlanEditView' })

const route = useRoute()
const { goBack } = useFormCreatePage('/planning/production-plan')
const saving = ref(false)
const editingId = computed(() =>
  route.name === 'planning-production-plan-edit' ? String(route.params.id || '') : '',
)
const planModeLocked = computed(() => Boolean(editingId.value))
const pageTitle = computed(() => (editingId.value ? '编辑生产计划' : '新增生产计划'))
const periodOptions = FEED_PLAN_PERIOD_OPTIONS
const periodLabel = FEED_PLAN_PERIOD_LABEL
const sourceOptions = FEED_PLAN_SOURCE_OPTIONS

const openingEdits = ref({})
const nameTouched = ref(false)
const form = reactive({
  periodType: 'month',
  date: dayjs(),
  range: [dayjs(), dayjs()],
  planNo: '',
  planName: '',
  itemId: undefined,
  formulaId: undefined,
  workCenterId: undefined,
  owners: [],
  targetQty: null,
  parentId: undefined,
  source: FEED_PLAN_SOURCE.MPS,
  sourceRef: '',
  splitTo: FEED_PLAN_SPLIT.NONE,
  /** 拆分规则：跳过休息日（默认勾）；跳过法定假日暂未实现，始终 false */
  skipRestDays: true,
  skipHolidays: false,
  remark: '',
  planMode: 'formula',
  productionRouteId: undefined,
  anchorStageId: undefined,
  anchorMode: 'forward',
  anchorInputMode: 'qty',
  chargeCount: null,
})

/** 编辑中的是否为子计划：配方/工作中心跟主计划，不可单独改 */
const editingChild = computed(() => {
  if (!editingId.value) return false
  return Boolean(feedPlanState.plans.find((row) => row.id === editingId.value)?.parentId)
})
const editingHasChildren = computed(() => {
  if (!editingId.value) return false
  return childPlans(editingId.value).length > 0
})
/** 编辑时：主产品、计划编号不可改（主/子计划均锁） */
const productLocked = computed(() => Boolean(editingId.value))
const planNoLocked = computed(() => Boolean(editingId.value))
/** 子计划：配方、工作中心不可单独改 */
const childIdentityLocked = computed(() => editingChild.value)
/**
 * 期间锁定：仅「已有下级」时不可改。
 * 主计划无子计划时可改期间类型/期间；有子计划则锁死。
 */
const periodFieldsLocked = computed(() => Boolean(editingId.value) && editingHasChildren.value)

function countDescendantPlans(planId) {
  return childPlans(planId).reduce((sum, row) => sum + 1 + countDescendantPlans(row.id), 0)
}

const formulaOptions = computed(() => {
  let rows = listFormulas().filter((row) => row.status === 'active')
  if (form.itemId) {
    rows = rows.filter((row) => row.itemId === form.itemId)
  }
  if (form.formulaId && !rows.some((row) => row.id === form.formulaId)) {
    const current = getFormula(form.formulaId)
    if (current) rows.unshift(current)
  }
  return rows.map((row) => ({
    value: row.id,
    label: `${row.formulaNo || row.id} ${row.name || ''}`.trim(),
  }))
})

const workCenterOptions = computed(() => {
  void workCenterState.centers
  return listEnabledWorkCenters().map((row) => ({
    value: row.id,
    label: `${row.code || ''} ${row.name || ''}`.trim(),
  }))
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
  listEnabledWorkCenters().forEach((row) => {
    normalizeOwnerNames(row.managers?.length ? row.managers : row.manager).forEach((name) => {
      if (!bag.has(name)) bag.set(name, { label: name, value: name })
    })
  })
  return [...bag.values()]
})

function onWorkCenterChange(centerId) {
  if (childIdentityLocked.value) return
  form.owners = resolveWorkCenterOwners(centerId)
}

const qtyInputMode = ref('by_feed')
const targetOutputQty = ref(null)

const selectedFormula = computed(() => getFormula(form.formulaId))

const productionRouteOptions = computed(() =>
  listProductionRoutes()
    .filter((row) => row.status === 'active')
    .map((row) => ({ value: row.id, label: `${row.code} ${row.name}` })),
)
const anchorStageOptions = computed(() => {
  const route = getProductionRoute(form.productionRouteId)
  return (route?.stages || []).map((stage) => {
    const formula = getFormula(stage.formulaId)
    return { value: stage.id, label: formula ? `${formula.formulaNo} ${formula.name}` : stage.id }
  })
})
const routePreviewColumns = [
  { title: '配方', dataIndex: 'formulaName' },
  { title: '基准批量', dataIndex: 'baseText', width: 120, align: 'right' },
  { title: '目标投料', dataIndex: 'feedText', align: 'right' },
  { title: '目标产出', dataIndex: 'outputText', align: 'right' },
  { title: '可开批数', dataIndex: 'charges', width: 88, align: 'right' },
  { title: '指令张数', dataIndex: 'charges', key: 'orderCount', width: 88, align: 'right' },
  { title: '期初余量', key: 'opening', dataIndex: 'openingText', width: 168 },
  { title: '不满一批', dataIndex: 'remainText', align: 'right' },
  { title: '下达', dataIndex: 'holdText', width: 72 },
]
const routePreviewRows = computed(() => {
  if (form.planMode !== 'route' || !form.productionRouteId || !form.anchorStageId) return []
  const route = getProductionRoute(form.productionRouteId)
  if (!route) return []
  // 选路线后即展开各段配方；锚点数量未填时按 0 预览（目标量 / 可开批数为 0）
  const ready = {
    ...route,
    stages: route.stages.map((stage) => ({ ...stage, formula: getFormula(stage.formulaId) })),
  }
  const exploded = explodeProductionRoute(
    ready,
    form.anchorStageId,
    form.anchorMode,
    Number(form.targetQty) > 0 ? form.targetQty : 0,
    { isTankFeed: isSharedTankFeed },
  )
  const start = draftPeriod.value?.start || ''
  const sameFamily = feedPlanState.plans.filter(
    (plan) =>
      plan.id !== editingId.value &&
      (plan.parentId || '') === (form.parentId || '') &&
      plan.productionRouteId === form.productionRouteId &&
      String(plan.workCenterId || '') === String(form.workCenterId || '') &&
      String(plan.end || '') <= start,
  )
  const previous = sameFamily.sort((a, b) =>
    String(b.end || '').localeCompare(String(a.end || '')),
  )[0]
  const openingSource = previous || feedPlanState.plans.find((plan) => plan.id === form.parentId)
  const opening = {}
  ;(openingSource?.stages || []).forEach((stage) => {
    opening[stage.stageId] = previous
      ? Number(stage.remainderQty) || 0
      : Number(stage.openingQty) || 0
  })
  const overrides = { ...openingEdits.value }
  const [carried] = carryRoutePeriods(ready, [exploded], opening, overrides)
  return (carried || []).map((row) => {
    const mainUnit = itemUnit(row.itemId) || 'kg'
    const handoffUnit = itemUnit(row.handoffItemId || row.itemId) || mainUnit
    return {
      ...row,
      feedText: row.targetFeed == null ? '—' : `${formatQty(row.targetFeed)} ${mainUnit}`,
      baseText: row.baseBatchQty > 0 ? `${formatQty(row.baseBatchQty)} ${mainUnit}` : '—',
      outputText: row.targetOutput == null ? '—' : `${formatQty(row.targetOutput)} ${mainUnit}`,
      heelName: itemLabel(row.handoffItemId || row.itemId),
      openingText: row.openingQty > 0 ? `${formatQty(row.openingQty)} ${handoffUnit}` : '—',
      remainText: row.remainderQty > 0 ? `${formatQty(row.remainderQty)} ${handoffUnit}` : '—',
      holdText: row.tankHold ? '等罐' : '可投',
    }
  })
})

const routeTankCards = computed(() => {
  if (form.planMode !== 'route' || !form.productionRouteId) return []
  const route = getProductionRoute(form.productionRouteId)
  if (!route) return []
  const orders = listBatchOrders()
  return tanksForRoute(route).map((row) => {
    const balance = tankBalance(row.itemId, orders, row.holdQty)
    const unit = itemUnit(row.itemId) || 'kg'
    return {
      ...row,
      ...balance,
      postedText: `${formatQty(balance.posted)} ${unit}`,
      balanceText: `${formatQty(balance.balance)} ${unit}`,
    }
  })
})

function applyAnchorStageForMode() {
  const stages = getProductionRoute(form.productionRouteId)?.stages || []
  if (!stages.length) {
    form.anchorStageId = undefined
    return
  }
  const stage = form.anchorMode === 'backward' ? stages[stages.length - 1] : stages[0]
  form.anchorStageId = stage.id
}

function onProductionRouteChange() {
  applyAnchorStageForMode()
  if (form.anchorInputMode === 'charge') syncQtyFromCharges()
}

function onAnchorModeChange(event) {
  const mode = event?.target?.value
  if (mode === 'forward' || mode === 'backward') form.anchorMode = mode
  applyAnchorStageForMode()
  if (form.anchorInputMode === 'charge') syncQtyFromCharges()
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
  form.targetQty = count > 0 && unit > 0 ? Math.round(count * unit * 1000) / 1000 : null
}

function onAnchorInputModeChange() {
  if (form.anchorInputMode !== 'charge') return
  const unit = anchorChargeUnit()
  const qty = Number(form.targetQty)
  form.chargeCount = unit > 0 && qty > 0 ? Math.max(1, Math.round(qty / unit)) : form.chargeCount
  syncQtyFromCharges()
}

function onOpeningChange(stageId, value) {
  openingEdits.value = {
    ...openingEdits.value,
    [stageId]: value == null || value === '' ? 0 : Number(value) || 0,
  }
}

function onTankOpeningChange(itemId, value) {
  setTankOpening(itemId, value)
  releaseSharedTankHolds([itemId])
}

function applyCreatorWorkCenter() {
  const id = resolveCurrentUserDefaultWorkCenterId()
  if (!id || !listEnabledWorkCenters().some((row) => row.id === id)) return
  form.workCenterId = id
  form.owners = resolveWorkCenterOwners(id)
}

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
/** 多配方锚点数量单位：正推跟锚点段主产品主单位；反推同样跟锚点段主产品 */
const routeAnchorUnit = computed(() => {
  const route = getProductionRoute(form.productionRouteId)
  const stage = (route?.stages || []).find((row) => row.id === form.anchorStageId)
  const formula = getFormula(stage?.formulaId)
  return formula?.itemId ? itemUnit(formula.itemId) : 'kg'
})
const yieldRate = computed(() => Number(selectedFormula.value?.theoreticalYield) || 0)
const theoreticalYieldText = computed(() => {
  const rate = yieldRate.value
  if (!Number.isFinite(rate) || rate < 0) return '—'
  return rate <= 1 ? `${Math.round(rate * 1000) / 10}%` : String(rate)
})
const reverseFeedQty = computed(() => {
  if (qtyInputMode.value !== 'by_output') return 0
  return feedQtyFromTargetOutput(targetOutputQty.value, yieldRate.value)
})
const reverseFeedText = computed(() => {
  if (!(yieldRate.value > 0)) return '配方未维护有效得率'
  const qty = reverseFeedQty.value
  if (!(qty > 0)) return '—'
  return `${qty} ${feedUnit.value}`
})
const theoreticalOutputText = computed(() => {
  const formula = selectedFormula.value
  const qty = Number(form.targetQty)
  if (!formula || !(qty > 0) || !Number.isFinite(Number(formula.theoreticalYield))) return '—'
  return `${theoreticalOutput(qty, formula.theoreticalYield)} ${outputUnit.value}`
})

function syncFeedFromOutput() {
  if (qtyInputMode.value !== 'by_output') return
  if (!(yieldRate.value > 0)) {
    form.targetQty = null
    return
  }
  const feed = feedQtyFromTargetOutput(targetOutputQty.value, yieldRate.value)
  form.targetQty = feed > 0 ? feed : null
}

function syncOutputFromFeed() {
  if (!(yieldRate.value > 0)) return
  const feed = Number(form.targetQty)
  if (!(feed > 0)) {
    targetOutputQty.value = null
    return
  }
  targetOutputQty.value = theoreticalOutput(feed, yieldRate.value)
}

function onQtyInputModeChange() {
  if (qtyInputMode.value === 'by_charge') {
    form.anchorInputMode = 'charge'
    onFormulaFillModeChange()
    return
  }
  form.anchorInputMode = 'qty'
  if (qtyInputMode.value === 'by_output') {
    if (!(Number(targetOutputQty.value) > 0) && Number(form.targetQty) > 0) {
      syncOutputFromFeed()
    }
    syncFeedFromOutput()
    return
  }
  // 切回按投料：投料空而产出有值时，用产出反算填投料
  if (!(Number(form.targetQty) > 0) && Number(targetOutputQty.value) > 0 && yieldRate.value > 0) {
    form.targetQty = feedQtyFromTargetOutput(targetOutputQty.value, yieldRate.value) || null
  }
  syncOutputFromFeed()
}

function onTargetQtyChange() {
  if (qtyInputMode.value === 'by_feed') syncOutputFromFeed()
}

function onTargetOutputChange() {
  syncFeedFromOutput()
}
const pickerMode = computed(() => (form.periodType === 'day' ? 'date' : form.periodType))
const parentType = computed(() => parentPeriodType(form.periodType))
const draftPeriod = computed(() => buildFeedPlanPeriod(form.periodType, form.date))

const formulaByCharge = computed(
  () => form.planMode !== 'route' && qtyInputMode.value === 'by_charge',
)
const showFormulaSplit = computed(
  () =>
    form.planMode !== 'route' &&
    !formulaByCharge.value &&
    !editingId.value &&
    form.periodType !== 'day' &&
    form.periodType !== 'custom',
)
const showFormulaSplitRules = computed(
  () => showFormulaSplit.value && form.splitTo === FEED_PLAN_SPLIT.DAY,
)
const splitOptionsForCreate = computed(() => {
  if (form.periodType === FEED_PLAN_PERIOD.WEEK) {
    return FEED_PLAN_SPLIT_OPTIONS.filter((row) => row.value !== FEED_PLAN_SPLIT.WEEK)
  }
  return FEED_PLAN_SPLIT_OPTIONS
})

function onCreateSplitToChange() {
  if (form.splitTo !== FEED_PLAN_SPLIT.DAY) {
    form.skipRestDays = true
    form.skipHolidays = false
  }
}

const parentOptions = computed(() => {
  const period = draftPeriod.value
  if (!parentType.value || !form.formulaId || !period) return []
  return feedPlanState.plans
    .filter(
      (row) =>
        row.id !== editingId.value &&
        row.formulaId === form.formulaId &&
        row.periodType === parentType.value &&
        periodCovers(row, period),
    )
    .map((row) => ({
      value: row.id,
      label: `${periodLabel[row.periodType]} ${row.periodLabel}`,
    }))
})

function syncDefaultPlanName() {
  if (nameTouched.value) return
  form.planName = defaultPlanName(form.periodType, form.date, form.range)
}

function onPlanNameInput(value) {
  nameTouched.value = true
  form.planName = value
}

function onPlanDateChange() {
  form.parentId = undefined
  syncDefaultPlanName()
}

function onPeriodTypeChange() {
  form.parentId = undefined
  if (form.periodType === FEED_PLAN_PERIOD.DAY) form.splitTo = FEED_PLAN_SPLIT.NONE
  if (form.periodType === FEED_PLAN_PERIOD.WEEK && form.splitTo === FEED_PLAN_SPLIT.WEEK) {
    form.splitTo = FEED_PLAN_SPLIT.NONE
  }
  if (form.periodType === FEED_PLAN_PERIOD.CUSTOM) {
    form.splitTo = FEED_PLAN_SPLIT.NONE
    if (!form.range?.[0] || !form.range?.[1]) form.range = [dayjs(), dayjs()]
  }
  // 不能拆日时清空拆分规则联动字段
  if (form.splitTo !== FEED_PLAN_SPLIT.DAY) {
    form.skipRestDays = true
    form.skipHolidays = false
  }
  syncDefaultPlanName()
}

function formulasOfProduct(itemId) {
  return listFormulas().filter((row) => row.status === 'active' && row.itemId === itemId)
}

function onProductChange() {
  form.parentId = undefined
  const rows = formulasOfProduct(form.itemId)
  const picked = rows.find((row) => row.isDefault) || (rows.length === 1 ? rows[0] : null)
  form.formulaId = picked?.id
  onFormulaChangeForQty()
}

function formulaChargeUnit() {
  return Number(selectedFormula.value?.baseBatchQty) || 0
}

function syncFormulaQtyFromCharges() {
  const count = Number(form.chargeCount)
  const unit = formulaChargeUnit()
  form.targetQty = count > 0 && unit > 0 ? Math.round(count * unit * 1000) / 1000 : null
  syncOutputFromFeed()
}

function onFormulaFillModeChange() {
  if (form.anchorInputMode === 'charge') form.splitTo = FEED_PLAN_SPLIT.NONE
  if (form.anchorInputMode !== 'charge') {
    syncOutputFromFeed()
    return
  }
  const unit = formulaChargeUnit()
  const qty = Number(form.targetQty)
  form.chargeCount = unit > 0 && qty > 0 ? Math.max(1, Math.round(qty / unit)) : form.chargeCount
  syncFormulaQtyFromCharges()
}

function onFormulaChangeForQty() {
  const formula = getFormula(form.formulaId)
  // 按配方回填主产品（编辑锁定主产品时不改）
  if (formula?.itemId && !productLocked.value) {
    form.itemId = formula.itemId
  }
  if (form.planMode !== 'route' && form.anchorInputMode === 'charge') {
    syncFormulaQtyFromCharges()
    return
  }
  if (qtyInputMode.value === 'by_output') syncFeedFromOutput()
  else syncOutputFromFeed()
}

function resetForm() {
  nameTouched.value = false
  qtyInputMode.value = 'by_feed'
  targetOutputQty.value = null
  form.periodType = 'month'
  form.date = dayjs()
  form.range = [dayjs(), dayjs()]
  form.planNo = ''
  form.planName = defaultPlanName('month', form.date)
  form.itemId = undefined
  form.formulaId = undefined
  form.workCenterId = undefined
  form.owners = []
  form.targetQty = null
  form.parentId = undefined
  form.source = FEED_PLAN_SOURCE.MPS
  form.sourceRef = ''
  form.splitTo = FEED_PLAN_SPLIT.NONE
  form.skipRestDays = true
  form.skipHolidays = false
  form.remark = ''
  const arrangeMode = getPlanArrangeMode()
  form.planMode = arrangeMode === 'route' ? 'route' : 'formula'
  form.productionRouteId = undefined
  form.anchorStageId = undefined
  form.anchorMode = 'forward'
  form.anchorInputMode = 'qty'
  form.chargeCount = null
  openingEdits.value = {}
  applyCreatorWorkCenter()
}

function persistPlan() {
  const editId = String(editingId.value || '').trim()
  if (form.planMode !== 'route' && qtyInputMode.value === 'by_charge') {
    form.anchorInputMode = 'charge'
    syncFormulaQtyFromCharges()
    if (!(Number(form.targetQty) > 0)) {
      message.warning('按批次需要配方有基准批量，并填写批数')
      return false
    }
  }
  if (form.planMode !== 'route' && qtyInputMode.value === 'by_output') {
    if (!(yieldRate.value > 0)) {
      message.warning('按目标产出须配方理论得率大于 0')
      return false
    }
    syncFeedFromOutput()
    if (!(Number(targetOutputQty.value) > 0) || !(Number(form.targetQty) > 0)) {
      message.warning('请填写目标产出')
      return false
    }
  }
  try {
    saveFeedPlan(
      {
        periodType: form.periodType,
        date: form.date,
        range: form.range,
        planNo: form.planNo,
        planName: form.planName,
        formulaId: form.formulaId,
        workCenterId: form.workCenterId,
        owners: form.owners,
        targetQty: form.targetQty,
        parentId: form.parentId,
        source: form.source,
        sourceRef: form.sourceRef,
        splitTo: editId
          ? feedPlanState.plans.find((row) => row.id === editId)?.splitTo || FEED_PLAN_SPLIT.NONE
          : form.planMode === 'route' || formulaByCharge.value
            ? FEED_PLAN_SPLIT.NONE
            : form.splitTo,
        // 仅新增且拆日时带勾选值；未拆日不传意义
        skipRestDays:
          !editId && form.splitTo === FEED_PLAN_SPLIT.DAY ? Boolean(form.skipRestDays) : true,
        remark: form.remark,
        productionRouteId: form.planMode === 'route' ? form.productionRouteId : '',
        anchorStageId: form.planMode === 'route' ? form.anchorStageId : '',
        anchorMode: form.planMode === 'route' ? form.anchorMode : '',
        anchorInputMode:
          form.planMode === 'route' || formulaByCharge.value ? form.anchorInputMode : 'qty',
        anchorChargeCount:
          form.planMode === 'route' || formulaByCharge.value ? form.chargeCount : 0,
        stageOpenings:
          form.planMode === 'route'
            ? routePreviewRows.value.map((row) => ({
                stageId: row.stageId,
                openingQty: row.openingQty,
              }))
            : [],
      },
      editId || undefined,
    )
  } catch (error) {
    message.warning(error.message || '保存失败')
    return false
  }
  message.success('保存成功')
  goBack()
  return true
}

function handleSave() {
  const editId = String(editingId.value || '').trim()
  // 未开启主计划有下级：确认后同步子计划
  if (editId && !editingChild.value) {
    const descCount = countDescendantPlans(editId)
    if (descCount > 0) {
      Modal.confirm({
        title: '确认修改',
        content: `本次修改将同步到 ${descCount} 条下级计划（配方、工作中心、负责人、计划来源等；目标量按现有份额比例重分；主产品与计划编号不可改）。是否继续？`,
        okText: '确认修改',
        cancelText: '取消',
        onOk() {
          persistPlan()
        },
      })
      return
    }
  }
  persistPlan()
}

function loadPage() {
  const id = editingId.value
  if (!id) {
    resetForm()
    return
  }
  const record = getFeedPlan(id)
  if (!record) {
    message.warning('计划不存在')
    goBack()
    return
  }
  nameTouched.value = true
  qtyInputMode.value = 'by_feed'
  form.periodType = record.periodType
  form.date = dayjs(record.start)
  form.range = [dayjs(record.start), dayjs(record.end)]
  form.planNo = record.planNo || ''
  form.planName =
    record.planName || defaultPlanName(record.periodType, record.start, [record.start, record.end])
  form.itemId = record.itemId || getFormula(record.formulaId)?.itemId
  form.formulaId = record.formulaId
  form.workCenterId = record.workCenterId || undefined
  form.owners = normalizeOwnerNames(record.owners)
  form.targetQty = record.targetQty
  form.parentId = record.parentId || undefined
  form.source = record.source || FEED_PLAN_SOURCE.MPS
  form.sourceRef = record.sourceRef || ''
  form.splitTo = record.splitTo || FEED_PLAN_SPLIT.NONE
  form.remark = record.remark || ''
  form.planMode = record.productionRouteId ? 'route' : 'formula'
  form.productionRouteId = record.productionRouteId || undefined
  form.anchorStageId = record.anchorStageId || undefined
  form.anchorMode = record.anchorMode || 'forward'
  form.anchorInputMode = record.anchorInputMode === 'charge' ? 'charge' : 'qty'
  form.chargeCount = record.anchorInputMode === 'charge' ? record.anchorChargeCount || null : null
  if (!record.productionRouteId && record.anchorInputMode === 'charge') {
    qtyInputMode.value = 'by_charge'
  }
  openingEdits.value = {}
  ;(record.stages || []).forEach((stage) => {
    if (stage.openingQty != null) openingEdits.value[stage.stageId] = Number(stage.openingQty) || 0
  })
  if (record.productionRouteId && record.anchorQty > 0) form.targetQty = record.anchorQty
  syncOutputFromFeed()
}

watch(() => [route.name, route.params.id], loadPage, { immediate: true })
</script>

<style scoped>
.heel-cell {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.heel-name {
  color: #4e5969;
  font-size: 12px;
  line-height: 18px;
}

.route-charge-hint {
  margin: 8px 0 0;
  color: #4e5969;
  font-size: 13px;
  line-height: 22px;
}

.tank-handoff {
  margin-bottom: 8px;
  padding: 8px 12px;
  background: #fff;
  border: 1px solid #e5e6eb;
  border-radius: 8px;
}

.tank-handoff-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px;
  color: #1f2329;
  font-size: 14px;
  line-height: 32px;
}

.tank-kv,
.tank-field {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}

.tank-label {
  color: #4e5969;
}

.tank-value {
  color: #1f2329;
  font-weight: 600;
}

.qty-mode-group {
  display: flex;
  width: 100%;
}

.qty-mode-group :deep(.ant-radio-button-wrapper) {
  flex: 1;
  padding-inline: 4px;
  text-align: center;
}

.anchor-qty-field {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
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

.owner-select {
  :deep(.ant-select-selector) {
    height: 32px !important;
    min-height: 32px !important;
    align-items: center;
  }

  :deep(.ant-select-selection-overflow) {
    flex-wrap: nowrap;
    align-items: center;
  }

  :deep(.ant-select-selection-item) {
    margin-top: 0;
    margin-bottom: 0;
  }
}

.selection-count {
  color: #4e5969;
  font-size: 14px;
}

.plan-status-tabs {
  margin: -8px -12px 0;
  padding: 0 16px;

  :deep(.ant-tabs-nav) {
    margin-bottom: 0;
  }

  :deep(.ant-tabs-content-holder) {
    display: none;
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

.section-title {
  margin-bottom: 8px;
  font-size: 14px;
  font-weight: 600;
  color: #1f2329;
}
.anchor-qty-field :deep(.ant-radio-group) {
  flex: none;
}

.anchor-qty-field :deep(.ant-input-number) {
  width: 220px;
  flex: none;
}
</style>
