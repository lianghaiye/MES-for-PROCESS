<template>
  <a-modal
    :open="open"
    :title="mode === 'copy' ? '复制出库明细' : '编辑出库明细'"
    width="960px"
    :mask-closable="false"
    destroy-on-close
    class="inventory-line-edit-modal"
    @cancel="handleCancel"
  >
    <a-form v-if="draft" layout="vertical" class="edit-form">
      <a-form-item>
        <template #label>
          <span class="field-label">
            <FileTextOutlined />
            产品信息
          </span>
        </template>
        <div class="item-preview">
          <div class="preview-grid">
            <div class="preview-row">
              <span class="preview-label">产品编号</span>
              <span>{{ preview?.itemCode || draft.itemCode || '—' }}</span>
            </div>
            <div class="preview-row">
              <span class="preview-label">产品名称</span>
              <span>{{ preview?.itemName || draft.itemName || '—' }}</span>
            </div>
            <div class="preview-row">
              <span class="preview-label">规格型号</span>
              <span>{{ preview?.specModel || draft.specModel || '—' }}</span>
            </div>
          </div>
          <div class="preview-bottom">
            <div class="preview-rest">
              <div class="preview-row">
                <span class="preview-label">当前仓库</span>
                <span>
                  {{ formatQty(preview?.warehouseStockQty ?? draft.warehouseStockQty) }}
                  {{ preview?.unit || draft.unit || '件' }}
                </span>
              </div>
              <div class="preview-row">
                <span class="preview-label">仓内可用</span>
                <span>
                  {{ formatQty(preview?.freeQty ?? preview?.availableQty ?? 0) }}
                  {{ preview?.unit || draft.unit || '件' }}
                </span>
              </div>
              <div class="preview-row">
                <span class="preview-label">可用库存</span>
                <span>
                  {{ formatQty(preview?.availableQty ?? 0) }}
                  {{ preview?.unit || draft.unit || '件' }}
                </span>
              </div>
            </div>
            <div class="preview-stock-box">
              <div class="stock-value">
                {{ formatQty(preview?.stockQty ?? draft.stockQty) }}
              </div>
              <div class="stock-label">库存数量({{ preview?.unit || draft.unit || '件' }})</div>
              <div class="stock-soft">
                软占用
                {{ formatQty(preview?.softAllocatedQty ?? 0) }}
                {{ preview?.unit || draft.unit || '件' }}
              </div>
            </div>
          </div>
        </div>
      </a-form-item>

      <a-row :gutter="16">
        <a-col :span="8">
          <a-form-item required>
            <template #label>
              <span class="field-label">
                <HomeOutlined />
                位置类型
              </span>
            </template>
            <a-select
              v-model:value="locationType"
              :options="inboundLocationTypeOptions"
              @change="onLocationTypeChange"
            />
          </a-form-item>
        </a-col>
        <a-col :span="8">
          <a-form-item required>
            <template #label>
              <span class="field-label">
                <HomeOutlined />
                出库位置
              </span>
            </template>
            <a-select
              v-model:value="draft.shipWarehouse"
              allow-clear
              show-search
              placeholder="请选择仓库/储罐"
              :options="warehouseOpts"
              @change="onWarehouseChange"
            />
          </a-form-item>
        </a-col>
        <a-col :span="8">
          <a-form-item :required="!manualPick">
            <template #label>
              <span class="field-label">
                <UnorderedListOutlined />
                出库数量（{{ stockUnitLabel }}）
              </span>
            </template>
            <a-input-number
              v-model:value="draft.shipQty"
              :min="0"
              :precision="4"
              :disabled="manualPick"
              :placeholder="manualPick ? '由分配表合计' : '请填写出库数量'"
              style="width: 100%"
              @change="onShipQtyFieldChange"
            />
            <div v-if="manualPick" class="vl-tip">自主拣选时在下方分配表按批填写，此处为合计</div>
          </a-form-item>
        </a-col>
        <a-col :span="8">
          <a-form-item>
            <template #label>
              <span class="field-label">
                <DollarOutlined />
                单价
              </span>
            </template>
            <a-input-number
              v-model:value="draft.unitPrice"
              :min="0"
              :precision="2"
              placeholder="请输入"
              style="width: 100%"
              @change="onUnitPriceChange"
            />
          </a-form-item>
        </a-col>
      </a-row>

      <a-row v-if="canBatchPick" :gutter="16">
        <a-col :span="24">
          <a-form-item :required="manualPick">
            <template #label>
              <span class="field-label">
                <UnorderedListOutlined />
                拣选批次
              </span>
            </template>
            <template v-if="manualPick">
              <a-select
                :value="manualPickIds"
                mode="multiple"
                allow-clear
                show-search
                option-filter-prop="label"
                placeholder="搜索并多选批次"
                style="width: 100%"
                :options="batchOpts"
                :max-tag-count="3"
                @change="onManualPickIdsChange"
              />
              <div class="vl-tip">
                {{ outboundBatchPickTipManual() }}
                <a class="manual-pick-inline" @click="batchSearchOpen = true">搜索更多</a>
                <a
                  v-if="!isForcedManualOutboundIssue"
                  class="manual-pick-inline"
                  @click="restoreAutoBatchPick"
                  >恢复自动</a
                >
              </div>
              <OutboundBatchAllocEditor
                v-if="manualPickIds.length"
                hide-select
                :allocations="lineAllocations"
                :options="batchOpts"
                :unit-label="stockUnitLabel"
                :line="draft"
                tip="按批指定出库数量（覆盖明细行 FEFO 扣减）。同含量多批同行；含量不同时确定后拆成多条明细"
                @update:allocations="onAllocationsChange"
              />
            </template>
            <template v-else>
              <a-input :value="autoAllocPreviewText" disabled />
              <div class="vl-tip">
                {{ OUTBOUND_BATCH_PICK_TIP_AUTO }}
                <a
                  v-if="allowManualBatchPickEntry"
                  class="manual-pick-inline"
                  @click="enableManualBatchPick"
                  >自主拣选</a
                >
              </div>
            </template>
            <div v-if="!canEditContent" class="vl-tip">
              {{ contentBasisLabel() }}：{{ contentText }}（来自拣选批次）
            </div>
            <div v-if="batchAttrText" class="vl-tip">批次属性：{{ batchAttrText }}</div>
          </a-form-item>
        </a-col>
        <a-col v-if="canEditContent" :span="8">
          <a-form-item>
            <template #label>
              <span class="field-label">{{ contentBasisLabel() }}</span>
            </template>
            <a-input-number
              :value="contentEditPercent"
              :min="0"
              :max="100"
              :precision="4"
              size="small"
              style="width: 100%"
              addon-after="%"
              placeholder="选批后可手改"
              @update:value="onContentPercentEdit"
            />
            <div class="vl-tip">默认带出批次含量，可覆盖后供发货返写</div>
          </a-form-item>
        </a-col>
      </a-row>

      <a-row :gutter="16">
        <a-col :span="8">
          <a-form-item>
            <template #label>
              <span class="field-label">
                <AccountBookOutlined />
                总价
              </span>
            </template>
            <a-input-number :value="draft.totalPrice" :precision="2" disabled style="width: 100%" />
          </a-form-item>
        </a-col>
      </a-row>
    </a-form>

    <OutboundBatchSearchModal
      v-model:open="batchSearchOpen"
      :warehouse="draft?.shipWarehouse || ''"
      :item-code="draft?.itemCode || ''"
      :item-name="draft?.itemName || ''"
      :unit-label="stockUnitLabel"
      :selected-ids="manualPickIds"
      @confirm="onManualPickIdsChange"
    />

    <template #footer>
      <a-button @click="handleCancel">取消</a-button>
      <a-button type="primary" @click="handleOk">确定</a-button>
    </template>
  </a-modal>
</template>

<script setup>
import { formatNumber } from '@/utils/numberFormat'
import { computed, reactive, ref, watch } from 'vue'
import { message } from 'ant-design-vue'
import {
  AccountBookOutlined,
  DollarOutlined,
  FileTextOutlined,
  HomeOutlined,
  UnorderedListOutlined,
} from '@ant-design/icons-vue'
import { warehouseState } from '@/store/warehouseStore'
import { materialBatchState } from '@/store/materialBatchStore'
import {
  getInboundLocationSelectOptions,
  inboundLocationTypeOptions,
  INBOUND_LOCATION_TYPE,
  resolveInboundLocationType,
} from '@/utils/inboundBatchDisplay'
import {
  canOutboundBatchPick,
  cloneOutboundLine,
  enrichOutboundLine,
  formatOutboundBatchOptionLabel,
  formatOutboundLineAttrText,
  formatOutboundLineContentText,
  isOutboundDualUnitLine,
  resolveOutboundStockUnit,
  syncLineTotalFromUnit,
} from '@/utils/outboundLineHelpers'
import { listBatches, stockBatchState, sumDedicatedQty, sumFreeQty } from '@/store/stockBatchStore'
import { getSoftAllocatedQtyByItemCode } from '@/store/salesStockAllocationStore'
import {
  OUTBOUND_BATCH_PICK_TIP_AUTO,
  outboundBatchPickTipManual,
} from '@/utils/outboundLineColumns'
import { contentBasisLabel } from '@/utils/qcBatchWriteback'
import { toContentPercent } from '@/utils/salesContentPricing'
import {
  getOutboundIssueRule,
  OUTBOUND_ISSUE_RULE_OPTIONS,
  canOutboundManualBatchPick,
  isManualOutboundIssue,
  functionParamState,
} from '@/store/functionParamStore'
import {
  allocateOutboundBatches,
  applyBatchAllocationsToLine,
  applyLineContentFromBatchIds,
  applyManualPickWithContentSplit,
  buildAllocationsFromBatchIds,
  formatBatchAllocationPreview,
  getLineBatchAllocations,
  getManualPickBatchIds,
  getOutboundAvailableBatchQty,
  groupBatchIdsByContent,
  isLineManualBatchPick,
  isStockBatchNotExpired,
  sortBatchesSimpleFifo,
  sumBatchAllocations,
  validateManualBatchAllocations,
} from '@/utils/outboundBatchAllocate'
import OutboundBatchAllocEditor from './OutboundBatchAllocEditor.vue'
import OutboundBatchSearchModal from './OutboundBatchSearchModal.vue'

function formatQty(val) {
  return formatNumber(val, 4, { empty: '0' })
}

const props = defineProps({
  open: Boolean,
  line: { type: Object, default: null },
  mode: { type: String, default: 'edit' },
  outboundType: { type: String, default: '' },
})

const emit = defineEmits(['update:open', 'confirm'])

const draft = ref(null)
const preview = ref(null)
const batchSearchOpen = ref(false)

const locationType = ref(INBOUND_LOCATION_TYPE.WAREHOUSE)

const warehouseOpts = computed(() => {
  void warehouseState.warehouses
  void materialBatchState.tanks
  // 明细可选仓库+储罐，避免流程物料在储罐却只能选仓库导致仓存恒为 0
  const wh = getInboundLocationSelectOptions(INBOUND_LOCATION_TYPE.WAREHOUSE)
  const tanks = getInboundLocationSelectOptions(INBOUND_LOCATION_TYPE.TANK)
  const seen = new Set()
  return [...wh, ...tanks].filter((o) => {
    const key = String(o.value || '')
    if (!key || seen.has(key)) return false
    seen.add(key)
    return true
  })
})

/** 切换位置类型：若已选位置与类型不一致则清空，避免仓存仍按旧位置算 */
function onLocationTypeChange() {
  if (!draft.value?.shipWarehouse) return
  const whType = resolveInboundLocationType(draft.value.shipWarehouse)
  if (whType !== locationType.value) {
    draft.value.shipWarehouse = undefined
    onWarehouseChange()
  }
}

const isDualUnitLine = computed(() => isOutboundDualUnitLine(draft.value || {}))
const canBatchPick = computed(() => canOutboundBatchPick(draft.value || {}))

const manualPick = computed(() => {
  void functionParamState.params.outboundIssueRule
  void functionParamState.params.dualUnitIssueStrategy
  void draft.value?.manualBatchPick
  void draft.value?.outboundIssueRule
  return isLineManualBatchPick(draft.value || {})
})

const issueRuleLabel = computed(() => {
  void functionParamState.params.outboundIssueRule
  const rule = getOutboundIssueRule()
  return OUTBOUND_ISSUE_RULE_OPTIONS.find((o) => o.value === rule)?.label || 'FEFO'
})

const allowManualBatchPickEntry = computed(() => {
  void functionParamState.params.outboundIssueRule
  return canOutboundManualBatchPick()
})

const isForcedManualOutboundIssue = computed(() => {
  void functionParamState.params.outboundIssueRule
  return isManualOutboundIssue()
})

const stockUnitLabel = computed(() => resolveOutboundStockUnit(draft.value || {}))

const availableQty = computed(() => {
  void stockBatchState.batches
  const line = draft.value
  if (!line?.itemCode || !line.shipWarehouse) return 0
  return getOutboundAvailableBatchQty(line.shipWarehouse, line.itemCode)
})

const manualPickIds = computed(() => getManualPickBatchIds(draft.value || {}))

const lineAllocations = computed(() => getLineBatchAllocations(draft.value || {}))

const autoAllocPreviewText = computed(() => {
  void stockBatchState.batches
  void functionParamState.params.outboundIssueRule
  void functionParamState.params.dualUnitIssueStrategy
  const line = draft.value
  if (!line) return ''
  const rule = getOutboundIssueRule()
  const ruleName = issueRuleLabel.value
  if (!line.itemCode || !line.shipWarehouse) {
    return `${ruleName}·确认时自动扣批`
  }
  const batchAvail = getOutboundAvailableBatchQty(line.shipWarehouse, line.itemCode)
  if (!(batchAvail > 0)) {
    return '该仓暂无在库批次，请先入库建批或改选有批次的仓库'
  }
  if (!(Number(line.shipQty) > 0)) {
    return `${ruleName}·确认时自动扣批`
  }
  const res = allocateOutboundBatches({
    warehouse: line.shipWarehouse,
    itemCode: line.itemCode,
    demandQty: line.shipQty,
    rule,
    line,
  })
  if (!res.ok) return res.message
  return formatBatchAllocationPreview(res.allocations, stockUnitLabel.value)
})

const canEditContent = computed(() => {
  if (props.outboundType !== '销售出库' || !draft.value) return false
  if (manualPick.value) return getManualPickBatchIds(draft.value).length > 0
  return Number(draft.value.shipQty) > 0
})

const contentEditPercent = computed(() => {
  const line = draft.value
  if (!line) return null
  const fromLine = toContentPercent(line.content)
  if (fromLine != null) return fromLine
  const text = contentText.value
  if (!text || text === '—') return null
  const m = String(text).match(/([\d.]+)\s*%/)
  return m ? toContentPercent(m[1]) : null
})

function onContentPercentEdit(value) {
  if (!draft.value) return
  const pct = toContentPercent(value)
  draft.value.content = pct == null ? null : pct / 100
}

const contentText = computed(() => {
  void stockBatchState.batches
  void functionParamState.params.outboundIssueRule
  const line = draft.value
  if (!line) return '—'
  if (manualPick.value) {
    if (!getManualPickBatchIds(line).length) return '—'
    return formatOutboundLineContentText(line)
  }
  if (!line.itemCode || !line.shipWarehouse || !(Number(line.shipQty) > 0)) return '—'
  const res = allocateOutboundBatches({
    warehouse: line.shipWarehouse,
    itemCode: line.itemCode,
    demandQty: line.shipQty,
    rule: getOutboundIssueRule(),
    line,
  })
  if (res.ok && res.allocations?.length) {
    return formatOutboundLineContentText(line, res.allocations)
  }
  return '—'
})

const batchAttrText = computed(() => {
  void stockBatchState.batches
  const line = draft.value
  if (!line) return ''
  if (manualPick.value) return formatOutboundLineAttrText(line)
  if (!line.itemCode || !line.shipWarehouse || !(Number(line.shipQty) > 0)) {
    return formatOutboundLineAttrText(line)
  }
  const res = allocateOutboundBatches({
    warehouse: line.shipWarehouse,
    itemCode: line.itemCode,
    demandQty: line.shipQty,
    rule: getOutboundIssueRule(),
    line,
  })
  if (res.ok && res.allocations?.length) return formatOutboundLineAttrText(line, res.allocations)
  return formatOutboundLineAttrText(line)
})

const batchOpts = computed(() => {
  void stockBatchState.batches
  const line = draft.value
  if (!line?.itemCode) return []
  const warehouse = String(line.shipWarehouse || '').trim()
  const unit = stockUnitLabel.value
  const now = new Date()
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
  return sortBatchesSimpleFifo(
    listBatches({
      warehouse: warehouse || undefined,
      itemCode: line.itemCode,
      inStockOnly: true,
    }).filter((b) => isStockBatchNotExpired(b, today)),
  ).map((b) => {
    const label = formatOutboundBatchOptionLabel(b, unit, { showWarehouse: !warehouse })
    return { label, value: b.id, title: label }
  })
})

watch(
  () => props.open,
  (visible) => {
    if (!visible || !props.line) {
      draft.value = null
      preview.value = null
      return
    }
    draft.value = reactive(enrichOutboundLine({ ...props.line }))
    locationType.value = resolveInboundLocationType(draft.value.shipWarehouse)
    if (canOutboundBatchPick(draft.value) && isLineManualBatchPick(draft.value)) {
      draft.value.manualBatchPick = true
      applyBatchAllocationsToLine(draft.value, getLineBatchAllocations(draft.value))
    }
    refreshPreviewStock()
  },
)

function clearAutoBatchPickFields() {
  if (!draft.value) return
  draft.value.manualPickBatchIds = []
  draft.value.batchAllocations = []
  draft.value.pickedBatchId = null
  draft.value.pickedBatchNo = ''
  draft.value.pickedLength = null
  draft.value.barcodeBatchNo = ''
  draft.value.issuedBatchNo = undefined
  draft.value.outboundIssueRule = undefined
  draft.value.content = null
}

function enableManualBatchPick() {
  if (!draft.value) return
  if (!draft.value.isVariableLength && Number(draft.value.shipQty) > 0) {
    draft.value.demandMeters = Number(draft.value.shipQty)
  } else if (!(Number(draft.value.demandMeters) > 0) && Number(draft.value.shipQty) > 0) {
    draft.value.demandMeters = Number(draft.value.shipQty)
  }
  clearAutoBatchPickFields()
  draft.value.manualBatchPick = true
  syncLineTotalFromUnit(draft.value)
}

function restoreAutoBatchPick() {
  if (!draft.value) return
  draft.value.manualBatchPick = false
  clearAutoBatchPickFields()
  syncLineTotalFromUnit(draft.value)
}

function onManualPickIdsChange(ids) {
  if (!draft.value) return
  const nextIds = ids || []
  draft.value.manualBatchPick = true
  draft.value.manualPickBatchIds = nextIds
  if (!nextIds.length) {
    draft.value.batchAllocations = []
    draft.value.content = null
    draft.value.pickedBatchId = null
    draft.value.pickedBatchNo = ''
    draft.value.pickedLength = null
    draft.value.barcodeBatchNo = ''
    draft.value.shipQty = null
    syncLineTotalFromUnit(draft.value)
    return
  }
  const next = buildAllocationsFromBatchIds(
    draft.value,
    nextIds,
    getLineBatchAllocations(draft.value),
    {
      defaultQtyMode: 'zero',
    },
  )
  applyBatchAllocationsToLine(draft.value, next, { syncShipQty: true })
  applyLineContentFromBatchIds(draft.value, nextIds)
  if (groupBatchIdsByContent(nextIds).length > 1) {
    message.info('含量不同：请先在分配表填数量，确定后按含量拆成多条明细')
  }
  syncLineTotalFromUnit(draft.value)
}

function onAllocationsChange(next) {
  if (!draft.value) return
  const list = Array.isArray(next) ? next : []
  draft.value.manualBatchPick = true
  draft.value.manualPickBatchIds = list.map((a) => a.batchId).filter(Boolean)
  applyBatchAllocationsToLine(draft.value, list, { syncShipQty: true })
  applyLineContentFromBatchIds(draft.value, draft.value.manualPickBatchIds)
  syncLineTotalFromUnit(draft.value)
}

function refreshPreviewStock() {
  if (!draft.value) return
  Object.assign(draft.value, enrichOutboundLine(draft.value))
  const unit = resolveOutboundStockUnit(draft.value)
  const warehouse = draft.value.shipWarehouse || ''
  const itemCode = draft.value.itemCode || ''
  void stockBatchState.batches
  const freeQty = warehouse && itemCode ? sumFreeQty({ warehouse, itemCode }) : 0
  const dedicatedQty = warehouse && itemCode ? sumDedicatedQty({ warehouse, itemCode }) : 0
  const warehouseStockQty = Number(draft.value.warehouseStockQty) || 0
  const softAllocatedQty = itemCode ? getSoftAllocatedQtyByItemCode(itemCode) : 0
  const availableQty = Math.max(0, warehouseStockQty - softAllocatedQty)
  preview.value = {
    itemCode: draft.value.itemCode,
    itemName: draft.value.itemName,
    specModel: draft.value.specModel,
    unit,
    stockQty: draft.value.stockQty,
    warehouseStockQty,
    freeQty,
    dedicatedQty,
    softAllocatedQty,
    availableQty,
  }
}

function clearBatchPick() {
  if (!draft.value) return
  clearAutoBatchPickFields()
  if (canOutboundBatchPick(draft.value) && manualPick.value) {
    syncLineTotalFromUnit(draft.value)
  }
}

function onWarehouseChange() {
  if (draft.value?.shipWarehouse) {
    locationType.value = resolveInboundLocationType(draft.value.shipWarehouse)
  }
  clearBatchPick()
  refreshPreviewStock()
}

function onShipQtyFieldChange() {
  if (!draft.value) return
  if (manualPick.value) {
    // 自主拣选：数量由分配表驱动
    draft.value.shipQty = sumBatchAllocations(getLineBatchAllocations(draft.value)) || null
    syncLineTotalFromUnit(draft.value)
    return
  }
  let qty = Number(draft.value.shipQty)
  if (!Number.isFinite(qty) || qty < 0) {
    draft.value.shipQty = 0
    qty = 0
  }
  clearAutoBatchPickFields()
  const max =
    availableQty.value > 0 || isDualUnitLine.value ? availableQty.value || undefined : undefined
  if (max != null && Number.isFinite(qty) && qty > max) {
    draft.value.shipQty = max
    message.warning(`出库数量不能超过可用库存 ${max}`)
  }
  syncLineTotalFromUnit(draft.value)
}

function onUnitPriceChange() {
  if (!draft.value) return
  syncLineTotalFromUnit(draft.value)
}

function handleCancel() {
  emit('update:open', false)
}

function handleOk() {
  if (!draft.value) return
  if (!draft.value.itemCode) {
    message.warning('产品信息缺失')
    return
  }
  if (!draft.value.shipWarehouse) {
    message.warning(locationType.value === 'tank' ? '请选择储罐' : '请选择仓库')
    return
  }
  if (canOutboundBatchPick(draft.value) && manualPick.value) {
    const pickIds = getManualPickBatchIds(draft.value)
    if (!pickIds.length) {
      message.warning('请至少选择一个批次')
      return
    }
    const check = validateManualBatchAllocations(draft.value)
    if (!check.ok) {
      message.warning(check.message)
      return
    }
    draft.value.manualBatchPick = true
    applyBatchAllocationsToLine(draft.value, check.allocations, { syncShipQty: true })
    if (!draft.value.isVariableLength) {
      draft.value.demandMeters = Number(draft.value.shipQty) || 0
    }
    draft.value.weight = null
    if (groupBatchIdsByContent(pickIds).length > 1) {
      const result = applyManualPickWithContentSplit(draft.value, pickIds, {
        cloneLine: (src) => cloneOutboundLine(src),
      })
      result.lines.forEach((row) => {
        row.weight = null
        syncLineTotalFromUnit(row)
      })
      emit(
        'confirm',
        result.lines.map((row) => enrichOutboundLine({ ...row })),
      )
      emit('update:open', false)
      return
    }
    syncLineTotalFromUnit(draft.value)
    emit('confirm', enrichOutboundLine({ ...draft.value }))
    emit('update:open', false)
    return
  }

  const qty = Number(draft.value.shipQty)
  if (
    draft.value.shipQty == null ||
    draft.value.shipQty === '' ||
    !Number.isFinite(qty) ||
    qty < 0
  ) {
    message.warning('请输入出库数量（可为 0）')
    return
  }
  if (qty > 0) {
    const available = getOutboundAvailableBatchQty(draft.value.shipWarehouse, draft.value.itemCode)
    if ((isOutboundDualUnitLine(draft.value) || available > 0) && qty > available) {
      message.warning(`出库数量不能超过可用库存 ${available}`)
      return
    }
  }
  draft.value.weight = null
  emit('confirm', enrichOutboundLine({ ...draft.value }))
  emit('update:open', false)
}
</script>

<style lang="less" scoped>
@import './inventoryLineEditModal.less';

.vl-tip {
  margin-top: 6px;
  font-size: 12px;
  color: rgba(0, 0, 0, 0.45);
}

.manual-pick-inline {
  margin-left: 8px;
}
</style>
