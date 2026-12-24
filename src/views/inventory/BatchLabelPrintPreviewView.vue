<template>
  <div class="batch-label-print-page">
    <div class="toolbar no-print">
      <a-space>
        <a-button type="primary" @click="handlePrint">
          <PrinterOutlined />
          打印
        </a-button>
        <a-button @click="handleClose">关闭</a-button>
      </a-space>
      <span class="toolbar-hint">
        共 {{ labels.length }} 张标签 · 一行 {{ perRow }} 个 · 二维码=批次号|批次数量 ·
        含量与批次属性取打印时已完成的关联化验
      </span>
      <div class="toolbar-per-row">
        <a-radio-group v-model:value="perRow" button-style="solid" size="small">
          <a-radio-button v-for="n in perRowOptions" :key="n" :value="n">{{ n }}个</a-radio-button>
        </a-radio-group>
      </div>
      <div class="toolbar-fields">
        <span class="toolbar-fields-label">打印字段</span>
        <a-checkbox-group v-model:value="fields" @change="onFieldsChange">
          <a-checkbox
            v-for="field in fieldDefs"
            :key="field.key"
            :value="field.key"
            :disabled="field.required"
          >
            {{ field.label }}
          </a-checkbox>
        </a-checkbox-group>
      </div>
    </div>

    <div v-if="!labels.length" class="empty no-print">
      <a-empty description="无打印数据，请重新选择批次后打印" />
    </div>

    <div
      v-else
      class="label-sheet"
      :class="`cols-${perRow}`"
      :style="{ '--label-cols': String(perRow) }"
    >
      <div v-for="(label, idx) in labels" :key="`${label.qrPayload}-${idx}`" class="label-card">
        <div class="label-qr">
          <img v-if="qrMap[label.qrPayload]" :src="qrMap[label.qrPayload]" alt="QR" />
        </div>
        <div class="label-meta">
          <div class="label-code">{{ label.batchNo }}</div>
          <div class="label-name" :title="label.itemName">{{ label.itemName || '—' }}</div>
          <div v-if="showField('itemCode') && label.itemCode" class="label-sub">
            编码 {{ label.itemCode }}
          </div>
          <div v-if="showField('specModel') && label.specModel" class="label-sub">
            规格 {{ label.specModel }}
          </div>
          <div v-if="showField('qty')" class="label-sub">入库数量 {{ qtyText(label) }}</div>
          <div v-if="showField('content')" class="label-sub">
            含量 {{ label.contentText || '—' }}
          </div>
          <div v-if="showField('qcAttr')" class="label-sub label-attrs">
            批次属性 {{ label.qcAttrText || '—' }}
          </div>
          <div v-if="showField('inboundTime')" class="label-sub">
            入库时间 {{ label.inboundTime || '—' }}
          </div>
          <div v-if="showField('expiryDate')" class="label-sub">
            效期 {{ label.expiryDate || '—' }}
          </div>
          <div v-if="showField('source')" class="label-sub">来源 {{ label.sourceName || '—' }}</div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed, onMounted, reactive, ref } from 'vue'
import { useRoute } from 'vue-router'
import { message } from 'ant-design-vue'
import { PrinterOutlined } from '@ant-design/icons-vue'
import QRCode from 'qrcode'
import { formatQtyWithUnit } from '@/utils/numberFormat'
import {
  BATCH_LABEL_FIELD_DEFS,
  DEFAULT_BATCH_LABEL_FIELDS,
  DEFAULT_BATCH_LABEL_PER_ROW,
  BATCH_LABEL_PER_ROW_OPTIONS,
  loadBatchLabelPrintPayload,
  normalizeBatchLabelFields,
  normalizeBatchLabelPerRow,
  saveBatchLabelPrintFields,
} from '@/utils/batchLabelPrintPreview'
import { markBatchLabelsPrinted } from '@/store/batchLabelPrintStore'

defineOptions({ name: 'BatchLabelPrintPreviewView' })

const route = useRoute()
const payload = ref(null)
const qrMap = reactive({})
const perRow = ref(DEFAULT_BATCH_LABEL_PER_ROW)
const perRowOptions = BATCH_LABEL_PER_ROW_OPTIONS
const fields = ref([...DEFAULT_BATCH_LABEL_FIELDS])
const fieldDefs = BATCH_LABEL_FIELD_DEFS

function showField(key) {
  return fields.value.includes(key)
}

function onFieldsChange(value) {
  fields.value = saveBatchLabelPrintFields(value)
}

const labels = computed(() => {
  const items = payload.value?.items || []
  const copies = Math.min(99, Math.max(1, Number(payload.value?.copies) || 1))
  const out = []
  items.forEach((item) => {
    for (let i = 0; i < copies; i += 1) out.push(item)
  })
  return out
})

function qtyText(label) {
  return formatQtyWithUnit(label.qty, label.unit)
}

async function ensureQr(payloadText) {
  if (!payloadText || qrMap[payloadText]) return
  try {
    qrMap[payloadText] = await QRCode.toDataURL(payloadText, {
      width: 160,
      margin: 1,
      errorCorrectionLevel: 'M',
    })
  } catch (err) {
    console.error('[batch-label] qr failed', payloadText, err)
  }
}

onMounted(async () => {
  document.title = '批次标签打印'
  const token = String(route.query.token || '')
  payload.value = loadBatchLabelPrintPayload(token)
  if (!payload.value?.items?.length) {
    message.warning('打印数据已失效，请重新选择批次后打印')
    return
  }
  perRow.value = normalizeBatchLabelPerRow(payload.value.perRow)
  fields.value = normalizeBatchLabelFields(payload.value.fields)
  const codes = [...new Set(payload.value.items.map((i) => i.qrPayload).filter(Boolean))]
  await Promise.all(codes.map((c) => ensureQr(c)))
  if (payload.value.autoPrint) {
    markCurrentPrinted()
    window.setTimeout(() => window.print(), 300)
  }
})

function markCurrentPrinted() {
  const nos = (payload.value?.items || []).map((item) => item.batchNo)
  markBatchLabelsPrinted(nos)
}

function handlePrint() {
  markCurrentPrinted()
  window.print()
}

function handleClose() {
  window.close()
}
</script>

<style lang="less" scoped>
.batch-label-print-page {
  min-height: 100vh;
  padding: 12px 16px 24px;
  background: #f5f6f8;
  box-sizing: border-box;
}
.toolbar {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 12px 16px;
  margin-bottom: 12px;
}
.toolbar-hint {
  color: rgba(0, 0, 0, 0.45);
  font-size: 13px;
}
.toolbar-fields {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px 12px;
  width: 100%;
}
.toolbar-fields-label {
  color: #4e5969;
  font-size: 13px;
}
.label-sheet {
  display: grid;
  grid-template-columns: repeat(var(--label-cols, 3), minmax(0, 1fr));
  gap: 12px;
}
.label-card {
  display: flex;
  gap: 10px;
  padding: 10px;
  background: #fff;
  border: 1px solid #e5e6eb;
  border-radius: 8px;
  min-height: 120px;
}
.label-qr img {
  width: 88px;
  height: 88px;
}
.label-code {
  font-weight: 600;
  font-size: 14px;
}
.label-name {
  margin-top: 2px;
  font-size: 13px;
}
.label-meta {
  min-width: 0;
}
.label-sub {
  color: rgba(0, 0, 0, 0.45);
  font-size: 12px;
  line-height: 18px;
}
.label-attrs {
  word-break: break-all;
}
@media print {
  .no-print {
    display: none !important;
  }
  .batch-label-print-page {
    background: #fff;
    padding: 0;
  }
  .label-card {
    break-inside: avoid;
  }
}
</style>
