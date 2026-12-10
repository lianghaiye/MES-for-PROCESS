<template>
  <a-modal
    :open="open"
    title="打印设备二维码"
    width="520px"
    :mask-closable="false"
    destroy-on-close
    class="device-qr-print-modal"
    @cancel="emit('update:open', false)"
  >
    <a-form layout="vertical" size="small" class="print-form">
      <a-row :gutter="16">
        <a-col :span="12">
          <a-form-item label="每台打印份数">
            <a-input-number v-model:value="form.copies" :min="1" :max="99" style="width: 100%" />
          </a-form-item>
        </a-col>
        <a-col :span="12">
          <a-form-item label="一行标签数">
            <a-radio-group v-model:value="form.perRow" button-style="solid" size="small">
              <a-radio-button v-for="n in perRowOptions" :key="n" :value="n">
                {{ n }}个
              </a-radio-button>
            </a-radio-group>
          </a-form-item>
        </a-col>
        <a-col :span="24">
          <a-form-item label="已选设备">
            <div class="selected-summary">共 {{ items.length }} 台</div>
            <div class="selected-list">
              <div
                v-for="item in items.slice(0, 8)"
                :key="item.id || item.code"
                class="selected-row"
              >
                <span class="code">{{ item.code }}</span>
                <span class="name">{{ item.name || '—' }}</span>
              </div>
              <div v-if="items.length > 8" class="selected-more">
                … 还有 {{ items.length - 8 }} 台
              </div>
            </div>
          </a-form-item>
        </a-col>
      </a-row>
    </a-form>

    <div class="print-tip">
      已选择 {{ items.length }} 台设备。预览页可调整份数与一行标签数，也可再次调起浏览器打印。
      二维码为设备深链接（一物一码），可贴标后用扫码演示/小程序识别。
    </div>

    <div class="print-actions">
      <button type="button" class="action-card" :disabled="building" @click="openPreview(false)">
        <EyeOutlined class="action-icon" />
        <span class="action-title">预览</span>
        <span class="action-desc">打开预览页查看打印效果</span>
      </button>
      <button type="button" class="action-card" :disabled="building" @click="openPreview(true)">
        <PrinterOutlined class="action-icon" />
        <span class="action-title">直接打印</span>
        <span class="action-desc">打开预览页并调起浏览器打印</span>
      </button>
    </div>

    <template #footer>
      <a-button @click="emit('update:open', false)">取消</a-button>
    </template>
  </a-modal>
</template>

<script setup>
/**
 * 设备二维码打印选项弹窗（交互对齐工单打印：预览 / 直接打印）
 */
import { reactive, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { EyeOutlined, PrinterOutlined } from '@ant-design/icons-vue'
import {
  DEFAULT_DEVICE_QR_PER_ROW,
  DEVICE_QR_PER_ROW_OPTIONS,
  openDeviceQrPrintPreview,
} from '@/utils/deviceQrPrintPreview'

const props = defineProps({
  open: { type: Boolean, default: false },
  items: { type: Array, default: () => [] },
})

const emit = defineEmits(['update:open'])

const router = useRouter()
const building = ref(false)
const perRowOptions = DEVICE_QR_PER_ROW_OPTIONS

const form = reactive({
  copies: 1,
  perRow: DEFAULT_DEVICE_QR_PER_ROW,
})

watch(
  () => props.open,
  (visible) => {
    if (!visible) return
    form.copies = 1
    form.perRow = DEFAULT_DEVICE_QR_PER_ROW
  },
)

function openPreview(autoPrint) {
  if (!props.items?.length) return
  building.value = true
  try {
    const result = openDeviceQrPrintPreview(router, props.items, {
      copies: form.copies,
      perRow: form.perRow,
      autoPrint,
    })
    if (result?.ok) emit('update:open', false)
  } finally {
    building.value = false
  }
}
</script>

<style lang="less" scoped>
.device-qr-print-modal {
  .print-form {
    margin-bottom: 8px;
  }

  .selected-summary {
    margin-bottom: 8px;
    color: rgba(0, 0, 0, 0.65);
  }

  .selected-list {
    max-height: 140px;
    overflow: auto;
    padding: 8px 10px;
    background: #fafafa;
    border: 1px solid #f0f0f0;
    border-radius: 6px;
  }

  .selected-row {
    display: flex;
    gap: 8px;
    font-size: 13px;
    line-height: 22px;

    .code {
      flex-shrink: 0;
      font-weight: 600;
      color: rgba(0, 0, 0, 0.88);
    }

    .name {
      min-width: 0;
      color: rgba(0, 0, 0, 0.65);
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
  }

  .selected-more {
    margin-top: 4px;
    color: rgba(0, 0, 0, 0.45);
    font-size: 12px;
  }

  .print-tip {
    margin-bottom: 16px;
    padding: 10px 12px;
    background: #f6ffed;
    border: 1px solid #b7eb8f;
    border-radius: 6px;
    font-size: 12px;
    color: rgba(0, 0, 0, 0.65);
    line-height: 1.5;
  }

  .print-actions {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 12px;
  }

  .action-card {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 4px;
    padding: 14px 16px;
    border: 1px solid #d9d9d9;
    border-radius: 8px;
    background: #fff;
    cursor: pointer;
    text-align: left;
    transition:
      border-color 0.2s,
      box-shadow 0.2s;

    &:hover:not(:disabled) {
      border-color: #1677ff;
      box-shadow: 0 2px 8px rgba(22, 119, 255, 0.12);
    }

    &:disabled {
      opacity: 0.55;
      cursor: not-allowed;
    }

    .action-icon {
      font-size: 18px;
      color: #1677ff;
    }

    .action-title {
      font-size: 14px;
      font-weight: 600;
      color: rgba(0, 0, 0, 0.88);
    }

    .action-desc {
      font-size: 12px;
      color: rgba(0, 0, 0, 0.45);
      line-height: 1.4;
    }
  }
}
</style>
