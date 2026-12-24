<template>
  <a-modal
    :open="open"
    title="打印批次标签"
    width="720px"
    :mask-closable="false"
    destroy-on-close
    class="batch-label-print-modal"
    @cancel="handleClose"
  >
    <a-form layout="inline" size="small" class="print-form horizontal-form">
      <a-row :gutter="[12, 8]" style="width: 100%">
        <a-col :span="12">
          <a-form-item label="每批打印份数">
            <a-input-number
              v-model:value="copies"
              :min="1"
              :max="99"
              size="small"
              style="width: 100%"
            />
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
          <a-form-item label="打印字段">
            <a-checkbox-group v-model:value="fields" class="field-checks">
              <a-checkbox
                v-for="field in fieldDefs"
                :key="field.key"
                :value="field.key"
                :disabled="field.required"
              >
                {{ field.label }}
              </a-checkbox>
            </a-checkbox-group>
          </a-form-item>
        </a-col>
        <a-col :span="24">
          <a-form-item label="已选批次">
            <div class="selected-block">
              <div class="selected-summary">共 {{ items.length }} 批</div>
              <div class="selected-list">
                <div v-for="item in items.slice(0, 8)" :key="item.batchNo" class="selected-row">
                  <span class="code">{{ item.batchNo }}</span>
                  <span class="name">{{ selectedExtra(item) }}</span>
                </div>
                <div v-if="items.length > 8" class="selected-more">
                  … 还有 {{ items.length - 8 }} 批
                </div>
              </div>
            </div>
          </a-form-item>
        </a-col>
      </a-row>
    </a-form>

    <div class="print-tip">
      已选择 {{ items.length }} 批。预览页可调整份数与一行标签数，也可再次调起浏览器打印。
      二维码内容为「批次号|批次数量」。批次号、物料名称始终打印，其余字段可勾选。含量与批次属性取打印时已完成的关联化验；没有化验或尚未完成时为空。未确认入库也可预打；数量变化后请到「批次标签」补打。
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
import { formatQtyWithUnit } from '@/utils/numberFormat'
import {
  BATCH_LABEL_FIELD_DEFS,
  DEFAULT_BATCH_LABEL_PER_ROW,
  BATCH_LABEL_PER_ROW_OPTIONS,
  loadBatchLabelPrintFields,
  openBatchLabelPrintPreview,
  saveBatchLabelPrintFields,
} from '@/utils/batchLabelPrintPreview'
import { markBatchLabelsPrinted } from '@/store/batchLabelPrintStore'

const props = defineProps({
  open: { type: Boolean, default: false },
  items: { type: Array, default: () => [] },
})

const emit = defineEmits(['update:open'])
const router = useRouter()
const copies = ref(1)
const perRow = ref(DEFAULT_BATCH_LABEL_PER_ROW)
const perRowOptions = BATCH_LABEL_PER_ROW_OPTIONS
const fields = ref(loadBatchLabelPrintFields())
const fieldDefs = BATCH_LABEL_FIELD_DEFS

watch(
  () => props.open,
  (v) => {
    if (!v) return
    copies.value = 1
    perRow.value = DEFAULT_BATCH_LABEL_PER_ROW
    fields.value = loadBatchLabelPrintFields()
  },
)

function selectedExtra(item) {
  return (
    [item.itemName, item.specModel, qtyText(item)]
      .map((v) => String(v || '').trim())
      .filter(Boolean)
      .join(' ') || '—'
  )
}

function qtyText(item) {
  return formatQtyWithUnit(item.qty, item.unit)
}

function handleClose() {
  emit('update:open', false)
}

function openPreview(autoPrint) {
  const result = openBatchLabelPrintPreview(router, props.items, {
    copies: copies.value,
    perRow: perRow.value,
    fields: saveBatchLabelPrintFields(fields.value),
    autoPrint,
  })
  if (!result?.ok) return
  if (autoPrint) {
    markBatchLabelsPrinted(props.items.map((item) => item.batchNo))
  }
  handleClose()
}
</script>

<style lang="less">
.batch-label-print-modal {
  .print-form {
    margin-bottom: 8px;

    .ant-form-item-label {
      flex: 0 0 120px;
      max-width: 120px;
    }

    .ant-form-item-label > label {
      white-space: nowrap;
    }

    .ant-form-item-row {
      flex-wrap: nowrap;
      align-items: flex-start;
    }

    .ant-form-item-control {
      flex: 1;
      min-width: 0;
    }
  }

  .selected-block {
    width: 100%;
  }

  .field-checks {
    display: flex;
    flex-wrap: wrap;
    gap: 4px 12px;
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
