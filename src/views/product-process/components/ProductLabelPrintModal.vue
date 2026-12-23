<template>
  <a-modal
    :open="open"
    title="打印产品标签"
    width="520px"
    :mask-closable="false"
    destroy-on-close
    class="product-label-print-modal"
    @cancel="handleClose"
  >
    <a-form layout="vertical" size="small" class="print-form">
      <a-row :gutter="16">
        <a-col :span="12">
          <a-form-item label="每项打印份数">
            <a-input-number v-model:value="copies" :min="1" :max="99" style="width: 100%" />
          </a-form-item>
        </a-col>
        <a-col :span="12">
          <a-form-item label="一行标签数">
            <a-radio-group v-model:value="perRow" button-style="solid" size="small">
              <a-radio-button v-for="n in perRowOptions" :key="n" :value="n">
                {{ n }}个
              </a-radio-button>
            </a-radio-group>
          </a-form-item>
        </a-col>
        <a-col :span="24">
          <a-form-item label="已选产品/物料">
            <div class="selected-summary">共 {{ items.length }} 项</div>
            <div class="selected-list">
              <div
                v-for="item in items.slice(0, 8)"
                :key="item.id || item.code"
                class="selected-row"
              >
                <span class="code">{{ item.code }}</span>
                <span class="name">{{ selectedExtra(item) }}</span>
              </div>
              <div v-if="items.length > 8" class="selected-more">
                … 还有 {{ items.length - 8 }} 项
              </div>
            </div>
          </a-form-item>
        </a-col>
      </a-row>
    </a-form>

    <div class="print-tip">
      已选择 {{ items.length }} 项。预览页可调整份数与一行标签数，也可再次调起浏览器打印。
      二维码内容为产品/物料编码，贴标后可用小程序扫码盘点。
    </div>

    <div class="print-actions">
      <button type="button" class="action-card" @click="openPreview(false)">
        <EyeOutlined class="action-icon" />
        <span class="action-title">预览</span>
        <span class="action-desc">打开预览页查看打印效果</span>
      </button>
      <button type="button" class="action-card" @click="openPreview(true)">
        <PrinterOutlined class="action-icon" />
        <span class="action-title">直接打印</span>
        <span class="action-desc">打开预览页并调起浏览器打印</span>
      </button>
    </div>

    <template #footer>
      <a-button @click="handleClose">取消</a-button>
    </template>
  </a-modal>
</template>

<script setup>
import { ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { EyeOutlined, PrinterOutlined } from '@ant-design/icons-vue'
import {
  DEFAULT_PRODUCT_LABEL_PER_ROW,
  PRODUCT_LABEL_PER_ROW_OPTIONS,
  openProductLabelPrintPreview,
} from '@/utils/productLabelPrintPreview'

const props = defineProps({
  open: { type: Boolean, default: false },
  items: { type: Array, default: () => [] },
})

const emit = defineEmits(['update:open'])

const router = useRouter()
const copies = ref(1)
const perRow = ref(DEFAULT_PRODUCT_LABEL_PER_ROW)
const perRowOptions = PRODUCT_LABEL_PER_ROW_OPTIONS

watch(
  () => props.open,
  (v) => {
    if (!v) return
    copies.value = 1
    perRow.value = DEFAULT_PRODUCT_LABEL_PER_ROW
  },
)

function selectedExtra(item) {
  const name = String(item.name || '').trim()
  const extras = [item.specModel || item.spec, item.material]
    .map((v) => String(v || '').trim())
    .filter((v) => v && !name.includes(v))
  return [name, ...extras].filter(Boolean).join(' ') || '—'
}

function handleClose() {
  emit('update:open', false)
}

function openPreview(autoPrint) {
  const result = openProductLabelPrintPreview(router, props.items, {
    copies: copies.value,
    perRow: perRow.value,
    autoPrint,
  })
  if (result?.ok) handleClose()
}
</script>

<style lang="less" scoped>
.product-label-print-modal {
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
