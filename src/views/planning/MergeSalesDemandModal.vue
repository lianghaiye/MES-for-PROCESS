<template>
  <a-modal
    :open="open"
    title="合并排产"
    :width="820"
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
              @change="syncSuggestFeed"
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
              />
            </a-form-item>
          </a-col>
          <a-col :span="12">
            <a-form-item label="工作中心">
              <a-select
                v-model:value="form.workCenterId"
                allow-clear
                size="small"
                :options="workCenterOptions"
                placeholder="可选"
                style="width: 100%"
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
            <a-col :span="8">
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
          <a-col :span="12">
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
          <a-col v-if="form.mode === 'create'" :span="12">
            <a-form-item label="计划名称">
              <a-input v-model:value="form.planName" size="small" placeholder="可空，系统默认" />
            </a-form-item>
          </a-col>
        </a-row>
      </a-form>
    </div>

    <a-alert
      type="info"
      show-icon
      class="modal-tip"
      message="多张销售需求合成一条净需求后落到生产计划，不按一单一计划。本次纳入量可小于剩余量，剩余可再合并到其他计划。"
    />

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
  mergeDemandsIntoFeedPlan,
} from '@/store/salesDemandPoolStore'
import { listActiveFormulas } from '@/store/processFormulaStore'
import { workCenterState } from '@/store/workCenterStore'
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
  formulaId: undefined,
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

const allocRows = computed(() => props.demandIds.map((id) => getSalesDemand(id)).filter(Boolean))

const net = computed(() => calcNetDemandForLines(props.demandIds, { ...allocMap }))

const formulaOptions = computed(() => {
  const itemId = net.value.itemId
  return listActiveFormulas()
    .filter((row) => !itemId || row.itemId === itemId)
    .map((row) => ({ value: row.id, label: row.name || row.code || row.id }))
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
  return listOpenFeedPlansForItem(itemId, form.workCenterId).map((row) => ({
    value: row.id,
    label: `${row.planNo} · ${row.planName || row.periodLabel || ''}（目标 ${row.targetQty}）`,
  }))
})

function syncSuggestFeed() {
  const n = calcNetDemandForLines(props.demandIds, { ...allocMap })
  form.targetFeedQty = n.suggestFeedQty > 0 ? n.suggestFeedQty : null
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
    form.formulaId = n.formula?.id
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
      feedPlanId: form.feedPlanId,
      formulaId: form.formulaId,
      workCenterId: form.workCenterId,
      periodType: form.periodType,
      date: form.date,
      targetFeedQty: form.targetFeedQty,
      planName: form.planName,
      splitTo: form.splitTo,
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
</style>
