<template>
  <a-modal
    :open="open"
    :title="mode === 'copy' ? '复制入库明细' : '编辑入库明细'"
    width="820px"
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
            <div class="preview-row">
              <span class="preview-label">库存数量</span>
              <span>
                {{ formatQty(preview?.stockQty ?? draft.stockQty) }}
                {{ preview?.unit || draft.unit || '件' }}
              </span>
            </div>
            <div class="preview-bottom-spacer" />
            <div class="preview-stock-box">
              <div class="stock-value">
                {{ formatQty(preview?.warehouseStockQty ?? draft.warehouseStockQty) }}
              </div>
              <div class="stock-label">当前仓库数量({{ preview?.unit || draft.unit || '件' }})</div>
            </div>
          </div>
        </div>
      </a-form-item>

      <a-row :gutter="16">
        <a-col :span="8">
          <a-form-item>
            <template #label>
              <span class="field-label">
                <HomeOutlined />
                货位号
              </span>
            </template>
            <a-select
              v-if="locationOpts.length"
              v-model:value="draft.locationNo"
              allow-clear
              show-search
              placeholder="请选择货位"
              :options="locationOpts"
            />
            <a-input
              v-else
              v-model:value="draft.locationNo"
              allow-clear
              placeholder="请输入货位号"
            />
          </a-form-item>
        </a-col>
        <a-col v-if="hasPurchaseAux" :span="8">
          <a-form-item required>
            <template #label>
              <span class="field-label">
                <UnorderedListOutlined />
                点收数量（单位：{{ purchaseUnitLabel }}）
              </span>
            </template>
            <a-input-number
              v-model:value="draft.purchaseQty"
              :min="0.0001"
              :precision="4"
              :formatter="inputNumberFormatter"
              :parser="inputNumberParser"
              :placeholder="`按${purchaseUnitLabel}计`"
              style="width: 100%"
              @change="onPurchaseQtyChange"
            />
          </a-form-item>
        </a-col>
        <a-col v-if="!usesPieceEntry" :span="8">
          <a-form-item required>
            <template #label>
              <span class="field-label">
                <UnorderedListOutlined />
                入库数量（{{ stockUnitLabel }}）
              </span>
            </template>
            <a-input-number
              v-model:value="draft.qty"
              :min="0.0001"
              :precision="4"
              :formatter="inputNumberFormatter"
              :parser="inputNumberParser"
              placeholder="请填写入库数量"
              style="width: 100%"
              @change="onQtyChange"
            />
          </a-form-item>
        </a-col>
      </a-row>

      <!-- 按件填法：统一单件 / 逐件 / 直接填合计（双单位一律出现） -->
      <template v-if="usesPieceEntry">
        <a-form-item required class="entry-mode-item">
          <template #label>
            <span class="field-label">
              入库数量怎么填
              <a-tooltip :title="inboundEntryHelpTip">
                <InfoCircleOutlined class="field-tip-icon" />
              </a-tooltip>
            </span>
          </template>
          <div class="entry-mode-row">
            <a-radio-group v-model:value="draft.inboundEntryMode" @change="onEntryModeChange">
              <a-radio v-for="opt in entryModeOpts" :key="opt.value" :value="opt.value">
                {{ opt.label }}
              </a-radio>
            </a-radio-group>
            <a class="manual-pick-inline entry-mode-convert-link" @click="openConvertTool">
              换算工具
            </a>
          </div>
          <div class="default-rate-tip">{{ inboundDefaultRateText }}</div>
        </a-form-item>

        <div class="entry-qty-panel">
          <a-form-item
            v-if="showAreaShortcut && (isUniformMode || isPieceMode)"
            label="尺寸单位"
            class="panel-form-item"
          >
            <a-radio-group
              v-model:value="draft.dimUnit"
              :options="plateDimUnitOpts"
              option-type="button"
              size="small"
            />
          </a-form-item>

          <template v-if="isUniformMode && showAreaShortcut">
            <a-row :gutter="12">
              <a-col :span="8">
                <a-form-item required class="panel-form-item">
                  <template #label>
                    <span class="panel-label">长（单位：{{ draft.dimUnit || 'mm' }}）</span>
                  </template>
                  <a-input-number
                    v-model:value="draft.uniformLength"
                    :min="0.001"
                    :precision="4"
                    :formatter="inputNumberFormatter"
                    :parser="inputNumberParser"
                    placeholder="长"
                    style="width: 100%"
                    @change="syncUniformAreaFromDims"
                  />
                </a-form-item>
              </a-col>
              <a-col :span="8">
                <a-form-item required class="panel-form-item">
                  <template #label>
                    <span class="panel-label">宽（单位：{{ draft.dimUnit || 'mm' }}）</span>
                  </template>
                  <a-input-number
                    v-model:value="draft.uniformWidth"
                    :min="0.001"
                    :precision="4"
                    :formatter="inputNumberFormatter"
                    :parser="inputNumberParser"
                    placeholder="宽"
                    style="width: 100%"
                    @change="syncUniformAreaFromDims"
                  />
                </a-form-item>
              </a-col>
              <a-col :span="8">
                <a-form-item required class="panel-form-item">
                  <template #label>
                    <span class="panel-label">单件面积（单位：{{ stockUnitLabel }}）</span>
                  </template>
                  <a-input-number
                    v-model:value="draft.uniformValue"
                    :min="0.001"
                    :precision="4"
                    :formatter="inputNumberFormatter"
                    :parser="inputNumberParser"
                    placeholder="自动计算，可改"
                    style="width: 100%"
                  />
                </a-form-item>
              </a-col>
            </a-row>
          </template>

          <a-form-item v-else-if="isUniformMode" required class="panel-form-item">
            <template #label>
              <span class="panel-label">单件数量（单位：{{ stockUnitLabel }}）</span>
            </template>
            <a-input-number
              v-model:value="draft.uniformValue"
              :min="0.001"
              :precision="4"
              :formatter="inputNumberFormatter"
              :parser="inputNumberParser"
              placeholder="每件相同数量"
              style="width: 100%"
            />
          </a-form-item>

          <a-form-item v-else-if="isTotalMode" required class="panel-form-item">
            <template #label>
              <span class="panel-label">
                {{ showAreaShortcut ? '合计面积' : '合计数量' }}（单位：{{ stockUnitLabel }}）
              </span>
            </template>
            <a-input-number
              v-model:value="draft.totalValue"
              :min="0.001"
              :precision="4"
              :formatter="inputNumberFormatter"
              :parser="inputNumberParser"
              placeholder="本次入库合计"
              style="width: 100%"
            />
          </a-form-item>

          <div v-else-if="isPieceMode && showAreaShortcut" class="piece-list in-panel">
            <div class="piece-list-head">
              <span>逐张尺寸（单位：{{ draft.dimUnit || 'mm' }} → {{ stockUnitLabel }}）</span>
              <span class="piece-progress">
                已填 {{ pieceDimFilledCount }}/{{ pieceExpectedCount }}
              </span>
            </div>
            <div v-if="!pieceExpectedCount" class="vl-tip">
              请先填写点收数量（{{ purchaseUnitLabel }}）
            </div>
            <template v-else>
              <div class="piece-quick-fill">
                <a-input-number
                  v-model:value="pieceQuickLength"
                  :min="0.001"
                  :precision="4"
                  placeholder="快捷长"
                  style="width: 110px"
                />
                <a-input-number
                  v-model:value="pieceQuickWidth"
                  :min="0.001"
                  :precision="4"
                  placeholder="快捷宽"
                  style="width: 110px"
                />
                <a-button size="small" @click="fillEmptyPieceDims">填充未填项</a-button>
                <a-button size="small" @click="fillAllPieceDims">全部覆盖</a-button>
              </div>
              <div class="piece-dim-grid">
                <div v-for="idx in piecePageIndexes" :key="idx" class="piece-dim-row">
                  <span class="piece-idx">{{ idx + 1 }}</span>
                  <a-input-number
                    v-model:value="pieceDimDraftList[idx].length"
                    :min="0.001"
                    :precision="4"
                    size="small"
                    placeholder="长"
                    style="width: 100px"
                  />
                  <span class="dim-x">×</span>
                  <a-input-number
                    v-model:value="pieceDimDraftList[idx].width"
                    :min="0.001"
                    :precision="4"
                    size="small"
                    placeholder="宽"
                    style="width: 100px"
                  />
                  <span class="dim-area">
                    = {{ formatQty(pieceDimArea(idx)) }} {{ stockUnitLabel }}
                  </span>
                </div>
              </div>
              <div v-if="piecePageCount > 1" class="piece-pagination">
                <a-pagination
                  v-model:current="piecePage"
                  size="small"
                  :total="pieceExpectedCount"
                  :page-size="PIECE_PAGE_SIZE"
                  :show-size-changer="false"
                  show-less-items
                />
              </div>
            </template>
          </div>

          <div v-else-if="isPieceMode" class="piece-list in-panel">
            <div class="piece-list-head">
              <span>逐件入库数量（单位：{{ stockUnitLabel }}）</span>
              <span class="piece-progress">
                已填 {{ pieceFilledCount }}/{{ pieceExpectedCount }}
              </span>
            </div>
            <div v-if="!pieceExpectedCount" class="vl-tip">
              请先填写点收数量（{{ purchaseUnitLabel }}）
            </div>
            <template v-else>
              <a-radio-group
                v-model:value="pieceEditMode"
                size="small"
                option-type="button"
                class="piece-edit-mode"
                @change="onPieceEditModeChange"
              >
                <a-radio-button value="paste">批量粘贴</a-radio-button>
                <a-radio-button value="grid">逐条编辑</a-radio-button>
              </a-radio-group>
              <div v-if="pieceEditMode === 'paste'" class="piece-paste">
                <a-textarea
                  v-model:value="piecePasteText"
                  :rows="8"
                  :placeholder="`从 Excel 复制后粘贴，每行一个数值，或用逗号/空格分隔。\n共需 ${pieceExpectedCount} 个（单位：${stockUnitLabel}）`"
                />
                <div class="piece-paste-bar">
                  <a-button type="primary" size="small" @click="applyPiecePaste">
                    应用粘贴内容
                  </a-button>
                  <span class="vl-tip">当前识别 {{ pasteParsedCount }} 个数值</span>
                </div>
              </div>
              <div v-else class="piece-grid-panel">
                <div class="piece-quick-fill">
                  <span class="piece-quick-label">快捷填入入库数量（{{ stockUnitLabel }}）</span>
                  <a-input-number
                    v-model:value="pieceQuickFill"
                    :min="0.001"
                    :precision="4"
                    :formatter="inputNumberFormatter"
                    :parser="inputNumberParser"
                    :placeholder="`每件 ${stockUnitLabel}`"
                    style="width: 140px"
                  />
                  <a-button size="small" @click="fillEmptyPieces">填充未填项</a-button>
                  <a-button size="small" @click="fillAllPieces">全部覆盖</a-button>
                </div>
                <div class="piece-row-list">
                  <div v-for="idx in piecePageIndexes" :key="idx" class="piece-row">
                    <span class="piece-row-label">第{{ idx + 1 }}件</span>
                    <a-input-number
                      v-model:value="pieceDraftList[idx]"
                      :min="0.001"
                      :precision="4"
                      :formatter="inputNumberFormatter"
                      :parser="inputNumberParser"
                      size="small"
                      style="width: 160px"
                      placeholder="数量"
                    />
                    <span class="piece-row-unit">{{ stockUnitLabel }}</span>
                  </div>
                </div>
                <div v-if="piecePageCount > 1" class="piece-pagination">
                  <a-pagination
                    v-model:current="piecePage"
                    size="small"
                    :total="pieceExpectedCount"
                    :page-size="PIECE_PAGE_SIZE"
                    :show-size-changer="false"
                    show-less-items
                  />
                </div>
              </div>
            </template>
          </div>
        </div>

        <div class="preview-sum">
          入库合计预览：{{ formatQty(stockQtyPreview) }} {{ stockUnitLabel }}
        </div>
      </template>

      <a-row v-if="hasSettleUnitLine" :gutter="16">
        <a-col :span="24">
          <InboundSettleQtyEditor :line="draft" @patch="onSettlePatch" />
        </a-col>
      </a-row>

      <a-row :gutter="16">
        <a-col :span="8">
          <a-form-item>
            <template #label>
              <span class="field-label">
                <UnorderedListOutlined />
                {{ contentBasisLabel() }}({{ contentBasisUnit() }})
              </span>
            </template>
            <a-input-number
              :value="contentToPct(draft.content)"
              :min="0"
              :max="isConcentrationBasis() ? undefined : 100"
              :precision="4"
              placeholder="可按 COA 暂填"
              style="width: 100%"
              @update:value="(v) => (draft.content = contentPctToFraction(v))"
            />
          </a-form-item>
        </a-col>
        <a-col :span="8">
          <a-form-item>
            <template #label>
              <span class="field-label">
                <UnorderedListOutlined />
                生产日期
              </span>
            </template>
            <a-date-picker
              v-model:value="draft.productionDate"
              value-format="YYYY-MM-DD"
              style="width: 100%"
              placeholder="请选择"
              @change="onProductionDateChange"
            />
          </a-form-item>
        </a-col>
        <a-col :span="8">
          <a-form-item>
            <template #label>
              <span class="field-label">
                <UnorderedListOutlined />
                失效日期
              </span>
            </template>
            <a-date-picker
              v-model:value="draft.expiryDate"
              value-format="YYYY-MM-DD"
              style="width: 100%"
              placeholder="有保质期时可自动带出"
            />
          </a-form-item>
        </a-col>
      </a-row>

      <a-row :gutter="16">
        <a-col :span="8">
          <a-form-item>
            <template #label>
              <span class="field-label">
                <DollarOutlined />
                {{ costPriceLabel }}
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

    <UnitConvertToolModal
      v-model:open="convertOpen"
      :z-index="1100"
      :initial-mode="convertInitial.mode"
      :initial-qty="convertInitial.qty"
      :initial-density="convertInitial.density"
      applyable
      apply-label="填入入库数量"
      tip="可把结果填入「入库数量」。若换算方式为升且点收单位也是升，会同步点收数量。"
      @apply="applyConvertToInbound"
    />

    <template #footer>
      <a-button @click="handleCancel">取消</a-button>
      <a-button type="primary" @click="handleOk">确定</a-button>
    </template>
  </a-modal>
</template>

<script setup>
/**
 * 入库明细编辑：
 * - 有固定采购换算率：点收 + 入库直接填（可换算工具）
 * - 双单位无固定换算率：按件填法（统一单件 / 逐件 / 直接填合计）
 * - 有结算单位：结算可统一单件 / 逐件 / 合计
 */
import { formatNumber, inputNumberFormatter, inputNumberParser } from '@/utils/numberFormat'
import { computed, reactive, ref, watch } from 'vue'
import { contentBasisLabel, contentBasisUnit, isConcentrationBasis } from '@/utils/qcBatchWriteback'
import { message } from 'ant-design-vue'
import UnitConvertToolModal from '@/components/UnitConvertToolModal.vue'
import {
  AccountBookOutlined,
  DollarOutlined,
  FileTextOutlined,
  HomeOutlined,
  InfoCircleOutlined,
  UnorderedListOutlined,
} from '@ant-design/icons-vue'
import { getLocationSelectOptions, warehouseLocationState } from '@/store/warehouseLocationStore'
import {
  enrichInboundLine,
  isInboundDualUnitLine,
  prefillsInboundTotalFromConvert,
  syncInboundLineTotalFromUnit,
  usesInboundPieceEntry,
  validateSettleEntry,
} from '@/utils/inboundLineHelpers'
import InboundSettleQtyEditor from './InboundSettleQtyEditor.vue'
import { hasSettleUnit } from '@/utils/settleUnit'
import { contentPctToFraction, contentToPct } from '@/utils/batchContent'
import { suggestInboundLineExpiry } from '@/utils/inboundExpiry'
import { materialInfoState } from '@/store/materialInfoStore'
import { isPlateAreaMeasureEnabled } from '@/store/functionParamStore'
import {
  purchaseQtyToStockQty,
  resolveInventoryUnit,
  resolvePurchaseConvertRate,
  resolvePurchaseUnit,
} from '@/utils/purchaseUomConvert'
import {
  DEFAULT_PLATE_DIM_UNIT,
  DUAL_UNIT_MEASURE_MODE,
  INBOUND_ENTRY_MODE,
  PLATE_DIM_UNIT_OPTIONS,
  calcAreaSquareMeters,
  coerceInboundEntryMode,
  defaultInboundEntryMode,
  expandDualUnitInboundPieces,
  getInboundEntryModeOptions,
  isAreaStockUnit,
  isOneItemOneCodeBarcode,
  roundQty,
  sumPieceValues,
} from '@/utils/variableLengthMaterial'

function formatQty(val) {
  return formatNumber(val, 4, { empty: '0' })
}

const props = defineProps({
  open: Boolean,
  line: { type: Object, default: null },
  mode: { type: String, default: 'edit' },
})

const emit = defineEmits(['update:open', 'confirm'])

const draft = ref(null)
const preview = ref(null)
const pieceDraftList = ref([])
const pieceDimDraftList = ref([])
const pieceEditMode = ref('grid')
const piecePasteText = ref('')
const pieceQuickFill = ref(null)
const pieceQuickLength = ref(null)
const pieceQuickWidth = ref(null)
const piecePage = ref(1)

const PIECE_PAGE_SIZE = 24
const plateDimUnitOpts = PLATE_DIM_UNIT_OPTIONS

const locationOpts = computed(() => {
  void warehouseLocationState.locations
  return getLocationSelectOptions(draft.value?.warehouse)
})

const resolvedMaterial = computed(() => {
  const code = draft.value?.itemCode
  if (!code) return null
  return materialInfoState.materials.find((m) => m.code === code) || null
})

const usesPieceEntry = computed(() =>
  usesInboundPieceEntry(draft.value || {}, resolvedMaterial.value),
)

const hasPurchaseAux = computed(() =>
  isInboundDualUnitLine(draft.value || {}, resolvedMaterial.value),
)

const hasSettleUnitLine = computed(() => hasSettleUnit(draft.value || {}))

const stockUnitLabel = computed(() => {
  const mat = resolvedMaterial.value
  return draft.value?.stockUnit || resolveInventoryUnit(mat || {}) || draft.value?.unit || '件'
})

const purchaseUnitLabel = computed(() => {
  const mat = resolvedMaterial.value
  return draft.value?.purchaseUnit || resolvePurchaseUnit(mat || {}) || '件'
})

const convertRate = computed(() =>
  resolvePurchaseConvertRate(resolvedMaterial.value || draft.value || {}),
)

/** 入库默认换算率展示：无则「默认换算率：—」 */
const inboundDefaultRateText = computed(() => {
  const rate = convertRate.value
  if (!(rate > 0)) return '默认换算率：—'
  const rateText = formatNumber(rate, 6, { empty: String(rate) })
  return `默认换算率：1 ${purchaseUnitLabel.value} = ${rateText} ${stockUnitLabel.value}`
})

const costPriceLabel = computed(() =>
  hasSettleUnitLine.value ? `入库成本价（元/${draft.value?.settleUnit || 'kg'}）` : '入库成本价',
)

const barcodeTypeLabel = computed(() => {
  const mat = resolvedMaterial.value
  return mat?.barcodeType || draft.value?.barcodeType || '一批一码'
})

const isPieceManagedBarcode = computed(() => isOneItemOneCodeBarcode(barcodeTypeLabel.value))

const showAreaShortcut = computed(
  () =>
    usesPieceEntry.value && isPlateAreaMeasureEnabled() && isAreaStockUnit(stockUnitLabel.value),
)

const entryModeOpts = computed(() =>
  getInboundEntryModeOptions(barcodeTypeLabel.value, { areaBased: showAreaShortcut.value }),
)

/** 入库填法说明（收进提示图标） */
const inboundEntryHelpTip = computed(() => {
  const parts = [
    `采购单位（${purchaseUnitLabel.value}）与库存单位（${stockUnitLabel.value}）不同：先填点收数量，再按方式填写入库数量。默认「直接填合计」。`,
  ]
  if (showAreaShortcut.value) {
    parts.push(`库存单位为面积时，可用「长 × 宽」换算，也可直接填合计${stockUnitLabel.value}。`)
  }
  if (isPieceManagedBarcode.value) {
    parts.push(
      '一物一码须按件填写，不支持「直接填合计」。确认入库后 1 个父批，件码为批次号+四位 SN。',
    )
  } else {
    parts.push(
      '「直接填合计」只生成一个批次、无 SN。选「统一单件」或「逐件」时，同一物一码：1 个父批 + 四位 SN 件码。',
    )
  }
  return parts.join(' ')
})

const currentMode = computed(() =>
  coerceInboundEntryMode(
    draft.value?.inboundEntryMode || defaultInboundEntryMode(barcodeTypeLabel.value),
    barcodeTypeLabel.value,
  ),
)

const isUniformMode = computed(() => currentMode.value === INBOUND_ENTRY_MODE.UNIFORM)
const isPieceMode = computed(() => currentMode.value === INBOUND_ENTRY_MODE.PIECE)
const isTotalMode = computed(() => currentMode.value === INBOUND_ENTRY_MODE.TOTAL)

const pieceExpectedCount = computed(() => Number(draft.value?.purchaseQty) || 0)

const pieceFilledCount = computed(
  () => pieceDraftList.value.filter((v) => Number.isFinite(Number(v)) && Number(v) > 0).length,
)

const pieceDimFilledCount = computed(
  () => pieceDimDraftList.value.filter((d) => Number(d?.length) > 0 && Number(d?.width) > 0).length,
)

const pasteParsedCount = computed(() => parsePiecePasteText(piecePasteText.value).length)

const piecePageCount = computed(() =>
  Math.max(1, Math.ceil(pieceExpectedCount.value / PIECE_PAGE_SIZE)),
)

const piecePageIndexes = computed(() => {
  const n = pieceExpectedCount.value
  const start = (piecePage.value - 1) * PIECE_PAGE_SIZE
  const end = Math.min(start + PIECE_PAGE_SIZE, n)
  const indexes = []
  for (let i = start; i < end; i += 1) indexes.push(i)
  return indexes
})

const stockQtyPreview = computed(() => {
  const line = draft.value
  if (!line || !usesPieceEntry.value) return 0
  const mode = currentMode.value
  if (mode === INBOUND_ENTRY_MODE.UNIFORM) {
    let per = Number(line.uniformValue ?? line.uniformLength ?? line.uniformWeight) || 0
    if (!(per > 0) && showAreaShortcut.value) {
      per = calcAreaSquareMeters(line.uniformLength, line.uniformWidth, line.dimUnit) || 0
    }
    return roundQty((Number(line.purchaseQty) || 0) * per)
  }
  if (mode === INBOUND_ENTRY_MODE.TOTAL) {
    return roundQty(Number(line.totalValue ?? line.totalWeight ?? line.qty) || 0)
  }
  if (mode === INBOUND_ENTRY_MODE.PIECE) {
    if (showAreaShortcut.value) {
      return sumPieceValues(
        pieceDimDraftList.value.map((d) => calcAreaSquareMeters(d?.length, d?.width, line.dimUnit)),
      )
    }
    return sumPieceValues(pieceDraftList.value)
  }
  return 0
})

const convertOpen = ref(false)
const convertInitial = reactive({ mode: 'L', qty: null, density: null })

function parsePiecePasteText(text) {
  return String(text || '')
    .split(/[\s,;，；\t\n\r]+/)
    .map((s) => s.trim())
    .filter(Boolean)
    .map(Number)
    .filter((n) => Number.isFinite(n) && n > 0)
}

/** 逐件默认「逐条编辑」 */
function preferredPieceEditMode() {
  return 'grid'
}

function syncPasteTextFromList() {
  piecePasteText.value = pieceDraftList.value
    .map((v) => {
      if (v == null || v === '') return ''
      const n = Number(v)
      return Number.isFinite(n) && n > 0 ? String(n) : ''
    })
    .join('\n')
}

function autoInboundMeasureMode(stockUnit, isVL) {
  if (!isVL) return undefined
  if (isPlateAreaMeasureEnabled() && isAreaStockUnit(stockUnit)) {
    return DUAL_UNIT_MEASURE_MODE.PLATE
  }
  return DUAL_UNIT_MEASURE_MODE.LENGTH
}

function pieceDimArea(idx) {
  const d = pieceDimDraftList.value[idx]
  return calcAreaSquareMeters(d?.length, d?.width, draft.value?.dimUnit) || 0
}

function syncUniformAreaFromDims() {
  const line = draft.value
  if (!line) return
  const area = calcAreaSquareMeters(line.uniformLength, line.uniformWidth, line.dimUnit)
  if (area != null && area > 0) line.uniformValue = area
}

function resolveLegacyUniformValue(line) {
  const v = Number(line.uniformValue ?? line.uniformLength ?? line.uniformWeight)
  return Number.isFinite(v) && v > 0 ? v : null
}

function resolveLegacyTotalValue(line) {
  const v = Number(line.totalValue ?? line.totalWeight ?? line.qty)
  return Number.isFinite(v) && v > 0 ? v : null
}

function resolveLegacyPieceValues(line) {
  if (Array.isArray(line.pieceValues) && line.pieceValues.length) return [...line.pieceValues]
  if (Array.isArray(line.pieceLengths) && line.pieceLengths.length) return [...line.pieceLengths]
  if (Array.isArray(line.pieceWeights) && line.pieceWeights.length) return [...line.pieceWeights]
  return []
}

function openConvertTool() {
  const mat = resolvedMaterial.value || {}
  const density = Number(mat.density ?? convertRate.value)
  convertInitial.density = density > 0 ? density : null
  const pur = String(purchaseUnitLabel.value || '')
  if (pur === '升' || pur === 'L' || pur === 'l') {
    convertInitial.mode = 'L'
    convertInitial.qty =
      Number(draft.value?.purchaseQty) > 0 ? Number(draft.value.purchaseQty) : null
  } else if (String(stockUnitLabel.value || '').includes('㎡') || stockUnitLabel.value === 'm2') {
    convertInitial.mode = 'area'
    convertInitial.qty = null
  } else {
    convertInitial.mode = 'L'
    convertInitial.qty = null
  }
  convertOpen.value = true
}

function applyConvertToInbound(payload = {}) {
  const value = Number(payload.value)
  if (!(value > 0) || !draft.value) {
    message.warning('请先填写有效换算条件')
    return
  }
  draft.value.qty = value
  draft.value.totalValue = value
  if (usesPieceEntry.value) {
    draft.value.inboundEntryMode = coerceInboundEntryMode(
      INBOUND_ENTRY_MODE.TOTAL,
      draft.value.barcodeType,
    )
  }
  const pur = String(purchaseUnitLabel.value || '')
  if (
    payload.mode === 'L' &&
    (pur === '升' || pur === 'L' || pur === 'l') &&
    Number(payload.sourceQty) > 0
  ) {
    draft.value.purchaseQty = Number(payload.sourceQty)
  }
  syncInboundLineTotalFromUnit(draft.value)
  message.success('已填入入库合计')
}

/** 有换算率且当前为合计模式时，用点收×换算率预填合计（可改） */
function applyConvertPrefillToTotal(force = false) {
  if (!draft.value || !usesPieceEntry.value) return
  const mode = coerceInboundEntryMode(draft.value.inboundEntryMode, draft.value.barcodeType)
  if (mode !== INBOUND_ENTRY_MODE.TOTAL) return
  const converted = prefillsInboundTotalFromConvert(draft.value, resolvedMaterial.value)
  if (converted == null) return
  if (force || !(Number(draft.value.totalValue) > 0)) {
    draft.value.totalValue = converted
    draft.value.qty = converted
  }
}

watch(
  () => props.open,
  (visible) => {
    if (!visible || !props.line) {
      draft.value = null
      preview.value = null
      pieceDraftList.value = []
      pieceDimDraftList.value = []
      piecePasteText.value = ''
      pieceQuickFill.value = null
      pieceQuickLength.value = null
      pieceQuickWidth.value = null
      piecePage.value = 1
      convertOpen.value = false
      return
    }
    const next = enrichInboundLine({ ...props.line })
    const mat = materialInfoState.materials.find((m) => m.code === next.itemCode)
    const inv = resolveInventoryUnit(mat || next)
    const pur = resolvePurchaseUnit(mat || next)
    next.unit = next.stockUnit || inv
    next.stockUnit = next.stockUnit || inv
    if (usesInboundPieceEntry(next, mat)) {
      next.isVariableLength = true
      next.purchaseUnit = pur || next.purchaseUnit
      next.barcodeType = mat?.barcodeType || next.barcodeType || '一批一码'
      next.inboundMeasureMode = autoInboundMeasureMode(next.stockUnit, true)
      // 默认合计；enrich 已按换算率预填 totalValue
      next.inboundEntryMode = coerceInboundEntryMode(
        next.inboundEntryMode || INBOUND_ENTRY_MODE.TOTAL,
        next.barcodeType,
      )
      next.purchaseQty = next.purchaseQty || 1
      next.dimUnit = next.dimUnit || DEFAULT_PLATE_DIM_UNIT
      next.uniformValue = resolveLegacyUniformValue(next)
      next.uniformLength = next.uniformLength ?? next.uniformDimLength ?? null
      next.uniformWidth = next.uniformWidth ?? next.uniformDimWidth ?? null
      next.totalValue = resolveLegacyTotalValue(next)
      next.pieceValues = resolveLegacyPieceValues(next)
      next.pieceDims = Array.isArray(next.pieceDims) ? [...next.pieceDims] : []
      const converted = prefillsInboundTotalFromConvert(next, mat)
      if (converted != null && !(Number(next.totalValue) > 0)) {
        next.totalValue = converted
        next.qty = converted
      }
    } else {
      next.isVariableLength = false
      next.inboundEntryMode = undefined
    }
    draft.value = reactive(next)
    ensureMeasureModeOnDraft()
    syncPieceDraftFromLine()
    refreshPreviewStock()
  },
)

function syncPieceDraftFromLine() {
  const line = draft.value
  if (!line || !usesPieceEntry.value) {
    pieceDraftList.value = []
    pieceDimDraftList.value = []
    piecePasteText.value = ''
    piecePage.value = 1
    return
  }
  const mode = coerceInboundEntryMode(
    line.inboundEntryMode || defaultInboundEntryMode(line.barcodeType),
    line.barcodeType,
  )
  const n = Number(line.purchaseQty) || 0
  const areaBased = showAreaShortcut.value
  if (mode === INBOUND_ENTRY_MODE.PIECE) {
    if (areaBased) {
      const src = Array.isArray(line.pieceDims) ? line.pieceDims : []
      pieceDimDraftList.value = Array.from({ length: n }, (_, i) => ({
        length: src[i]?.length ?? null,
        width: src[i]?.width ?? null,
      }))
      pieceDraftList.value = []
      piecePasteText.value = ''
    } else {
      const src = resolveLegacyPieceValues(line)
      pieceDraftList.value = Array.from({ length: n }, (_, i) =>
        src[i] != null ? Number(src[i]) : null,
      )
      pieceDimDraftList.value = []
      pieceEditMode.value = preferredPieceEditMode()
      syncPasteTextFromList()
    }
    piecePage.value = 1
  } else {
    pieceDraftList.value = []
    pieceDimDraftList.value = []
    piecePasteText.value = ''
    piecePage.value = 1
  }
}

function onPurchaseQtyChange() {
  if (!draft.value) return
  if (usesPieceEntry.value) {
    syncPieceDraftFromLine()
    // 合计模式下随点收重算预填（用户改过合计后仍跟随点收×换算，便于流程常用路径）
    applyConvertPrefillToTotal(true)
    syncInboundLineTotalFromUnit(draft.value)
    return
  }
  const rate = convertRate.value
  if (rate != null && Number(draft.value.purchaseQty) > 0) {
    draft.value.qty = purchaseQtyToStockQty(draft.value.purchaseQty, rate)
  }
  syncInboundLineTotalFromUnit(draft.value)
}

function onEntryModeChange() {
  syncPieceDraftFromLine()
  applyConvertPrefillToTotal(false)
  if (draft.value) syncInboundLineTotalFromUnit(draft.value)
}

function ensureMeasureModeOnDraft() {
  const line = draft.value
  if (!line || !usesPieceEntry.value) return
  line.inboundMeasureMode = autoInboundMeasureMode(stockUnitLabel.value, true)
  if (showAreaShortcut.value && !line.dimUnit) {
    line.dimUnit = DEFAULT_PLATE_DIM_UNIT
  }
}

function onPieceEditModeChange() {
  if (pieceEditMode.value === 'paste') syncPasteTextFromList()
}

function applyPiecePaste() {
  const n = pieceExpectedCount.value
  if (!(n > 0)) {
    message.warning(`请先填写点收数量（${purchaseUnitLabel.value}）`)
    return
  }
  const parsed = parsePiecePasteText(piecePasteText.value)
  if (!parsed.length) {
    message.warning('未识别到有效数值，请检查粘贴内容')
    return
  }
  if (parsed.length < n) {
    message.warning(`共需 ${n} 个数值，当前仅识别到 ${parsed.length} 个`)
    return
  }
  if (parsed.length > n) message.info(`识别到 ${parsed.length} 个，已取前 ${n} 个`)
  pieceDraftList.value = parsed.slice(0, n)
  syncPasteTextFromList()
  message.success(`已应用 ${n} 条逐件数量`)
}

function fillEmptyPieces() {
  const val = Number(pieceQuickFill.value)
  if (!(val > 0)) {
    message.warning('请先输入快捷填充值')
    return
  }
  pieceDraftList.value = pieceDraftList.value.map((v) =>
    Number.isFinite(Number(v)) && Number(v) > 0 ? v : val,
  )
}

function fillAllPieces() {
  const val = Number(pieceQuickFill.value)
  if (!(val > 0)) {
    message.warning('请先输入快捷填充值')
    return
  }
  const n = pieceExpectedCount.value
  pieceDraftList.value = Array.from({ length: n }, () => val)
}

function fillEmptyPieceDims() {
  const length = Number(pieceQuickLength.value)
  const width = Number(pieceQuickWidth.value)
  if (!(length > 0) || !(width > 0)) {
    message.warning('请先输入快捷长、宽')
    return
  }
  pieceDimDraftList.value = pieceDimDraftList.value.map((d) =>
    Number(d?.length) > 0 && Number(d?.width) > 0 ? d : { length, width },
  )
}

function fillAllPieceDims() {
  const length = Number(pieceQuickLength.value)
  const width = Number(pieceQuickWidth.value)
  if (!(length > 0) || !(width > 0)) {
    message.warning('请先输入快捷长、宽')
    return
  }
  const n = pieceExpectedCount.value
  pieceDimDraftList.value = Array.from({ length: n }, () => ({ length, width }))
}

function onProductionDateChange() {
  if (!draft.value) return
  suggestInboundLineExpiry(draft.value)
}

function refreshPreviewStock() {
  if (!draft.value) return
  Object.assign(draft.value, enrichInboundLine(draft.value))
  preview.value = {
    itemCode: draft.value.itemCode,
    itemName: draft.value.itemName,
    specModel: draft.value.specModel,
    unit: draft.value.unit || '件',
    stockQty: draft.value.stockQty,
    warehouseStockQty: draft.value.warehouseStockQty,
  }
}

function onQtyChange() {
  if (!draft.value) return
  syncInboundLineTotalFromUnit(draft.value)
}

function onUnitPriceChange() {
  if (!draft.value) return
  syncInboundLineTotalFromUnit(draft.value)
}

function onSettlePatch(partial) {
  if (!draft.value) return
  Object.assign(draft.value, partial || {})
  syncInboundLineTotalFromUnit(draft.value)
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
  if (!draft.value.warehouse) {
    message.warning('入库单未设置入库位置，请先在表头选择')
    return
  }

  if (usesPieceEntry.value) {
    const mat = resolvedMaterial.value
    const stockUnit = mat?.stockUnit || mat?.inventoryUnit || draft.value.unit || '米'
    draft.value.isVariableLength = true
    draft.value.unit = stockUnit
    draft.value.purchaseUnit = mat?.purchaseUnit || draft.value.purchaseUnit || '件'
    draft.value.barcodeType = mat?.barcodeType || draft.value.barcodeType || '一批一码'
    draft.value.inboundEntryMode = coerceInboundEntryMode(
      draft.value.inboundEntryMode || defaultInboundEntryMode(draft.value.barcodeType),
      draft.value.barcodeType,
    )
    draft.value.uomRelation = mat?.uomRelation || draft.value.uomRelation
    draft.value.stockUnit = stockUnit
    draft.value.inboundMeasureMode = autoInboundMeasureMode(stockUnit, true)
    draft.value.dimUnit = draft.value.dimUnit || DEFAULT_PLATE_DIM_UNIT

    if (showAreaShortcut.value && draft.value.inboundEntryMode === INBOUND_ENTRY_MODE.UNIFORM) {
      syncUniformAreaFromDims()
    }

    if (draft.value.inboundEntryMode === INBOUND_ENTRY_MODE.PIECE) {
      if (showAreaShortcut.value) {
        draft.value.pieceDims = pieceDimDraftList.value.map((d) => ({
          length: Number(d?.length) || null,
          width: Number(d?.width) || null,
          unit: draft.value.dimUnit,
        }))
        draft.value.pieceValues = draft.value.pieceDims.map((d) =>
          calcAreaSquareMeters(d.length, d.width, d.unit),
        )
      } else {
        if (pieceEditMode.value === 'paste') {
          const parsed = parsePiecePasteText(piecePasteText.value)
          const n = Number(draft.value.purchaseQty) || 0
          if (parsed.length !== n) {
            message.warning(
              `逐件数量须为 ${n} 条，当前粘贴识别到 ${parsed.length} 个，请先点击「应用粘贴内容」或改用逐条编辑`,
            )
            return
          }
          pieceDraftList.value = parsed
        }
        draft.value.pieceValues = pieceDraftList.value.map((v) => Number(v))
        draft.value.pieceDims = undefined
      }
    }

    const expanded = expandDualUnitInboundPieces(draft.value, stockUnit)
    if (!expanded.ok) {
      message.warning(expanded.message)
      return
    }
    draft.value.inboundEntryMode = expanded.mode
    draft.value.pieceValues = expanded.pieceValues
    draft.value.pieceLengths = expanded.pieceValues
    draft.value.pieceWeights = undefined
    draft.value.qty = expanded.qty
    draft.value.stockQty = expanded.qty
    if (draft.value.inboundEntryMode === INBOUND_ENTRY_MODE.TOTAL) {
      draft.value.totalValue = expanded.qty
    }
    if (draft.value.inboundEntryMode === INBOUND_ENTRY_MODE.UNIFORM && showAreaShortcut.value) {
      draft.value.uniformValue = expanded.pieceValues[0]
    }
  } else {
    if (hasPurchaseAux.value) {
      if (!(Number(draft.value.purchaseQty) > 0)) {
        message.warning(`请填写点收数量（${purchaseUnitLabel.value}）`)
        return
      }
    }
    if (!(Number(draft.value.qty) > 0)) {
      message.warning(`请填写入库数量（${stockUnitLabel.value}）`)
      return
    }
    draft.value.inboundEntryMode = undefined
    draft.value.pieceValues = undefined
    draft.value.uniformValue = undefined
    draft.value.totalValue = undefined
    draft.value.isVariableLength = false
  }

  if (hasSettleUnit(draft.value)) {
    const settleCheck = validateSettleEntry(draft.value)
    if (!settleCheck.ok) {
      message.warning(settleCheck.message)
      return
    }
  }
  syncInboundLineTotalFromUnit(draft.value)
  emit('confirm', enrichInboundLine({ ...draft.value }))
  emit('update:open', false)
}
</script>

<style lang="less" scoped>
@import './inventoryLineEditModal.less';

.entry-mode-item {
  margin-bottom: 8px;
}

.vl-tip {
  margin-top: 4px;
  font-size: 12px;
  line-height: 1.6;
  color: rgba(0, 0, 0, 0.45);
}

.manual-pick-inline {
  margin-left: 8px;
  color: var(--primary, #307068);
  cursor: pointer;
}

.field-tip-icon {
  margin-left: 6px;
  color: rgba(0, 0, 0, 0.45);
  cursor: help;
  font-size: 14px;
}

.entry-mode-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 12px;
}

.entry-mode-convert-link {
  margin-left: 0;
  white-space: nowrap;
}

.default-rate-tip {
  margin-top: 8px;
  font-size: 13px;
  line-height: 22px;
  color: var(--primary, #307068);
}

.entry-qty-panel {
  margin-bottom: 8px;
  padding: 12px 16px;
  background: #fafafa;
  border-radius: 8px;
}

.panel-form-item {
  margin-bottom: 0;
}

.panel-label {
  font-size: 14px;
  color: rgba(0, 0, 0, 0.88);
}

.preview-sum {
  margin: 0 0 16px;
  font-size: 13px;
  line-height: 22px;
  color: rgba(0, 0, 0, 0.45);
}

.piece-list {
  margin-bottom: 0;
  padding: 0;
  background: transparent;
  border-radius: 0;

  &.in-panel {
    padding: 0;
  }
}

.piece-list-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 8px;
  font-size: 13px;
  color: rgba(0, 0, 0, 0.88);
}

.piece-progress {
  font-size: 12px;
  color: rgba(0, 0, 0, 0.45);
}

.piece-edit-mode {
  margin-bottom: 10px;
}

.piece-paste-bar {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-top: 8px;
}

.piece-quick-fill {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 12px;
  margin-bottom: 12px;
}

.piece-quick-label {
  flex-shrink: 0;
  font-size: 13px;
  color: rgba(0, 0, 0, 0.65);
}

.piece-row-list {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px 24px;
  max-height: 280px;
  overflow: auto;
  padding-right: 4px;
}

.piece-row {
  display: flex;
  align-items: center;
  gap: 12px;
  min-width: 0;
}

.piece-row-label {
  width: 56px;
  flex-shrink: 0;
  font-size: 14px;
  color: rgba(0, 0, 0, 0.88);
}

.piece-row-unit {
  flex-shrink: 0;
  font-size: 14px;
  color: rgba(0, 0, 0, 0.65);
}

.piece-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 8px 10px;
  max-height: 280px;
  overflow: auto;
  padding-right: 4px;
}

.piece-cell {
  display: flex;
  align-items: center;
  gap: 4px;
  min-width: 0;
}

.piece-idx {
  width: 22px;
  flex-shrink: 0;
  font-size: 12px;
  text-align: right;
  color: rgba(0, 0, 0, 0.45);
}

.piece-dim-grid {
  display: flex;
  flex-direction: column;
  gap: 8px;
  max-height: 280px;
  overflow: auto;
  padding-right: 4px;
}

.piece-dim-row {
  display: flex;
  align-items: center;
  gap: 8px;
}

.dim-x {
  color: rgba(0, 0, 0, 0.45);
}

.dim-area {
  font-size: 12px;
  color: rgba(0, 0, 0, 0.65);
  white-space: nowrap;
}

.piece-pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 10px;
}
</style>
