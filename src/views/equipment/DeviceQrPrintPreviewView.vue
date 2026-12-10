<template>
  <div class="device-qr-print-page">
    <div class="toolbar no-print">
      <a-space>
        <a-button type="primary" @click="handlePrint">
          <PrinterOutlined />
          打印
        </a-button>
        <a-button @click="handleClose">关闭</a-button>
      </a-space>
      <span class="toolbar-hint">
        共 {{ labels.length }} 张 · 一行 {{ perRow }} 个 · 二维码=设备深链接
      </span>
      <div class="toolbar-copies">
        <span class="toolbar-label">每台份数</span>
        <a-input-number v-model:value="copies" :min="1" :max="99" size="small" />
      </div>
      <div class="toolbar-per-row">
        <a-radio-group v-model:value="perRow" button-style="solid" size="small">
          <a-radio-button v-for="n in perRowOptions" :key="n" :value="n">
            {{ n }}个
          </a-radio-button>
        </a-radio-group>
      </div>
    </div>

    <div v-if="!labels.length" class="empty no-print">
      <a-empty description="无打印数据，请从设备台账重新选择后打印" />
    </div>

    <div
      v-else
      class="label-sheet"
      :class="`cols-${perRow}`"
      :style="{ '--label-cols': String(perRow) }"
    >
      <div v-for="(label, idx) in labels" :key="`${label.code}-${idx}`" class="label-card">
        <div class="label-qr">
          <img v-if="qrMap[label.code]" :src="qrMap[label.code]" alt="QR" />
        </div>
        <div class="label-meta">
          <div class="label-code">{{ label.code }}</div>
          <div class="label-name" :title="label.name">{{ label.name || '—' }}</div>
          <div v-if="label.serialNo" class="label-sub">序列号 {{ label.serialNo }}</div>
          <div v-if="label.category" class="label-sub">分类 {{ label.category }}</div>
          <div v-if="label.model" class="label-sub">型号 {{ label.model }}</div>
          <div v-if="label.workshop || label.location" class="label-sub">
            {{ [label.workshop, label.location].filter(Boolean).join(' · ') }}
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
/**
 * 设备二维码打印预览页（standalone，对齐产品标签打印）
 */
import { computed, onMounted, reactive, ref } from 'vue'
import { useRoute } from 'vue-router'
import { message } from 'ant-design-vue'
import { PrinterOutlined } from '@ant-design/icons-vue'
import QRCode from 'qrcode'
import {
  DEFAULT_DEVICE_QR_PER_ROW,
  DEVICE_QR_PER_ROW_OPTIONS,
  loadDeviceQrPrintPayload,
  normalizeDeviceQrPerRow,
} from '@/utils/deviceQrPrintPreview'

defineOptions({ name: 'DeviceQrPrintPreviewView' })

const route = useRoute()

const payload = ref(null)
const qrMap = reactive({})
const copies = ref(1)
const perRow = ref(DEFAULT_DEVICE_QR_PER_ROW)
const perRowOptions = DEVICE_QR_PER_ROW_OPTIONS

const labels = computed(() => {
  const items = payload.value?.items || []
  const n = Math.min(99, Math.max(1, Number(copies.value) || 1))
  const out = []
  items.forEach((item) => {
    for (let i = 0; i < n; i += 1) out.push(item)
  })
  return out
})

/** 按设备编码缓存二维码图（内容为深链接） */
async function ensureQr(item) {
  const code = item?.code
  if (!code || qrMap[code]) return
  const content = item.qrPayload || code
  try {
    qrMap[code] = await QRCode.toDataURL(content, {
      width: 160,
      margin: 1,
      errorCorrectionLevel: 'M',
    })
  } catch (err) {
    console.error('[device-qr-print] qr failed', code, err)
  }
}

onMounted(async () => {
  document.title = '设备二维码打印'
  const token = String(route.query.token || '')
  payload.value = loadDeviceQrPrintPayload(token)
  if (!payload.value?.items?.length) {
    message.warning('打印数据已失效，请重新选择设备后打印')
    return
  }
  copies.value = Math.min(99, Math.max(1, Number(payload.value.copies) || 1))
  perRow.value = normalizeDeviceQrPerRow(payload.value.perRow)
  // 同编码只生成一次图
  const uniq = []
  const seen = new Set()
  payload.value.items.forEach((i) => {
    if (i.code && !seen.has(i.code)) {
      seen.add(i.code)
      uniq.push(i)
    }
  })
  await Promise.all(uniq.map((i) => ensureQr(i)))
  if (route.query.autoPrint === '1') {
    window.setTimeout(() => handlePrint(), 300)
  }
})

function handlePrint() {
  window.print()
}

function handleClose() {
  window.close()
}
</script>

<style lang="less" scoped>
.device-qr-print-page {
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
  padding: 10px 12px;
  background: #fff;
  border: 1px solid #e5e6eb;
  border-radius: 8px;
}

.toolbar-hint {
  font-size: 13px;
  color: rgba(0, 0, 0, 0.45);
}

.toolbar-copies {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  margin-left: auto;
}

.toolbar-label {
  font-size: 13px;
  color: rgba(0, 0, 0, 0.65);
  white-space: nowrap;
}

.toolbar-per-row {
  flex-shrink: 0;
}

.empty {
  padding: 48px 0;
  background: #fff;
  border-radius: 8px;
}

.label-sheet {
  display: grid;
  grid-template-columns: repeat(var(--label-cols, 3), minmax(0, 1fr));
  gap: 12px;
}

.label-card {
  display: flex;
  gap: 10px;
  align-items: flex-start;
  padding: 12px;
  background: #fff;
  border: 1px solid #d9d9d9;
  border-radius: 6px;
  page-break-inside: avoid;
  break-inside: avoid;
}

.label-qr {
  flex-shrink: 0;
  width: 96px;
  height: 96px;

  img {
    width: 100%;
    height: 100%;
    display: block;
  }
}

.label-sheet.cols-5,
.label-sheet.cols-6 {
  gap: 8px;

  .label-card {
    gap: 6px;
    padding: 8px;
  }

  .label-qr {
    width: 72px;
    height: 72px;
  }

  .label-code {
    font-size: 12px;
  }

  .label-name {
    font-size: 12px;
  }

  .label-sub {
    font-size: 11px;
  }
}

.label-sheet.cols-4 {
  .label-qr {
    width: 84px;
    height: 84px;
  }
}

.label-meta {
  min-width: 0;
  flex: 1;
}

.label-code {
  font-size: 14px;
  font-weight: 700;
  color: #000;
  word-break: break-all;
}

.label-name {
  margin-top: 4px;
  font-size: 13px;
  color: #262626;
  line-height: 1.35;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.label-sub {
  margin-top: 2px;
  font-size: 12px;
  color: #595959;
}

@media print {
  .device-qr-print-page {
    min-height: auto;
    padding: 0;
    background: #fff;
  }

  .no-print {
    display: none !important;
  }

  .label-sheet {
    grid-template-columns: repeat(var(--label-cols, 3), minmax(0, 1fr));
    gap: 6px;
  }

  .label-card {
    border: 1px solid #000;
    border-radius: 0;
  }
}
</style>

<style lang="less">
@media print {
  @page {
    margin: 8mm;
  }

  html,
  body {
    background: #fff !important;
    margin: 0 !important;
    padding: 0 !important;
  }

  body > #app {
    margin: 0 !important;
    padding: 0 !important;
  }
}
</style>
