<template>
  <a-modal
    :open="open"
    title="设备二维码"
    :width="520"
    :footer="null"
    destroy-on-close
    @cancel="emit('update:open', false)"
  >
    <div v-if="device" class="qr-body">
      <div class="qr-box">
        <img v-if="dataUrl" :src="dataUrl" alt="设备二维码" />
        <a-spin v-else />
        <div class="cap">一物一码 · 扫码识别设备</div>
      </div>
      <div class="qr-info">
        <a-row :gutter="[12, 8]">
          <a-col :span="24">
            <span class="info-label">设备编码：</span>
            <span class="info-value">{{ device.code || '—' }}</span>
          </a-col>
          <a-col :span="24">
            <span class="info-label">设备名称：</span>
            <span class="info-value">{{ device.name || '—' }}</span>
          </a-col>
          <a-col :span="24">
            <span class="info-label">分类：</span>
            <span class="info-value">{{ device.category || '—' }}</span>
          </a-col>
          <a-col :span="24">
            <span class="info-label">位置：</span>
            <span class="info-value">{{ device.location || '—' }}</span>
          </a-col>
          <a-col :span="24">
            <span class="info-label">深链接：</span>
            <span class="info-value mono">{{ payload || '—' }}</span>
          </a-col>
        </a-row>
        <a-space style="margin-top: 16px">
          <a-button type="primary" size="small" :disabled="!dataUrl" @click="download">
            下载二维码
          </a-button>
          <a-button size="small" @click="emit('update:open', false)">关闭</a-button>
        </a-space>
      </div>
    </div>
  </a-modal>
</template>

<script setup>
import { ref, watch } from 'vue'
import QRCode from 'qrcode'
import { buildDeviceQrPayload } from '@/mock/equipmentSeed'

const props = defineProps({
  open: { type: Boolean, default: false },
  device: { type: Object, default: null },
})
const emit = defineEmits(['update:open'])

const dataUrl = ref('')
const payload = ref('')

watch(
  () => [props.open, props.device],
  async ([open, device]) => {
    dataUrl.value = ''
    payload.value = ''
    if (!open || !device?.code) return
    payload.value = buildDeviceQrPayload(device.code)
    try {
      dataUrl.value = await QRCode.toDataURL(payload.value, {
        width: 200,
        margin: 1,
        errorCorrectionLevel: 'M',
      })
    } catch {
      dataUrl.value = ''
    }
  },
)

/** 下载 PNG */
function download() {
  if (!dataUrl.value || !props.device) return
  const a = document.createElement('a')
  a.href = dataUrl.value
  a.download = `设备二维码-${props.device.code}.png`
  a.click()
}
</script>

<style lang="less" scoped>
.qr-body {
  display: flex;
  gap: 20px;
  align-items: flex-start;
}
.qr-box {
  flex: 0 0 200px;
  text-align: center;
  padding: 12px;
  border: 1px solid #e5e6eb;
  border-radius: 8px;
  background: #fff;
  img {
    width: 168px;
    height: 168px;
    display: block;
    margin: 0 auto;
  }
  .cap {
    margin-top: 8px;
    font-size: 12px;
    color: #8b95a7;
  }
}
.qr-info {
  flex: 1;
  min-width: 0;
  .info-label {
    color: #4e5969;
  }
  .info-value {
    color: #1f2329;
  }
  .mono {
    font-family: Consolas, monospace;
    font-size: 12px;
    word-break: break-all;
  }
}
</style>
