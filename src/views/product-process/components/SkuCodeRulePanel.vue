<template>
  <div class="sku-code-rule-panel">
    <div class="panel-line">
      <span class="panel-title">SKU 编码规则</span>
      <span class="panel-desc">{{ panelDesc }}</span>
      <a class="rule-link" @click="goCodingRules">去编码规则</a>
      <span class="preview-inline">预览 {{ previewCode }}</span>
    </div>
    <div class="composition-box">
      <template v-if="ruleSegments.length">
        <template v-for="(seg, idx) in ruleSegments" :key="`${seg.type}-${idx}`">
          <span v-if="idx > 0" class="sep-mark">{{ ruleSep || '' }}</span>
          <a-tag :color="seg.color" class="seg-tag">{{ seg.label }}</a-tag>
        </template>
      </template>
      <span v-else class="empty-hint">未配置启用的「产品SKU编码」规则，将回退族编码-规格拼接</span>
    </div>
  </div>
</template>

<script setup>
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import {
  PRODUCT_SKU_BIZ_FIELD_OPTIONS,
  SEGMENT_TYPE,
  SEGMENT_TYPE_LABEL,
} from '@/store/codingRuleStore'
import { getProductSkuCodingRule, resolveProductSkuCode } from '@/utils/productSkuCoding'

const props = defineProps({
  skuCodePattern: { type: String, default: '' },
  variantAxes: { type: Array, default: () => [] },
  spuCode: { type: String, default: '' },
  disabled: { type: Boolean, default: false },
  readonly: { type: Boolean, default: true },
})

defineEmits(['update:skuCodePattern'])

const router = useRouter()
const fieldLabelMap = Object.fromEntries(
  PRODUCT_SKU_BIZ_FIELD_OPTIONS.map((o) => [o.value, o.label]),
)

const rule = computed(() => getProductSkuCodingRule())

const panelDesc = computed(() => {
  if (!rule.value) return '请在系统管理 → 编码规则中启用「物品管理-产品SKU编码」'
  return `已接系统规则：${rule.value.name || rule.value.code}`
})

const ruleSep = computed(() => {
  if (!rule.value) return '-'
  return rule.value.separator == null ? '-' : String(rule.value.separator)
})

const ruleSegments = computed(() => {
  if (!rule.value) return []
  return (rule.value.segments || []).map((seg) => {
    if (seg.type === SEGMENT_TYPE.BIZ_FIELD) {
      const key = seg.fieldKey || ''
      return {
        type: seg.type,
        label: fieldLabelMap[key] || key || '业务字段',
        color: 'blue',
      }
    }
    if (seg.type === SEGMENT_TYPE.CONSTANT) {
      return { type: seg.type, label: seg.value || '常量', color: 'default' }
    }
    if (seg.type === SEGMENT_TYPE.DATE) {
      return { type: seg.type, label: `日期 ${seg.dateFormat || ''}`.trim(), color: 'orange' }
    }
    if (seg.type === SEGMENT_TYPE.SERIAL) {
      return { type: seg.type, label: `流水 ${seg.serialLength || 4} 位`, color: 'green' }
    }
    if (seg.type === SEGMENT_TYPE.INPUT) {
      return { type: seg.type, label: `传入 ${seg.paramKey || ''}`.trim(), color: 'purple' }
    }
    return { type: seg.type, label: SEGMENT_TYPE_LABEL[seg.type] || seg.type, color: 'default' }
  })
})

const sampleVariantValues = computed(() => {
  const values = {}
  ;(props.variantAxes || []).forEach((axis) => {
    const first = axis.enumValues?.[0]
    values[axis.key] =
      (typeof first === 'string' ? first : first?.name || first?.code) || axis.code || axis.key
  })
  return values
})

const previewCode = computed(() => {
  const spu = {
    code: props.spuCode || 'F0001',
    variantAxes: props.variantAxes || [],
    skuCodePattern: props.skuCodePattern,
  }
  return resolveProductSkuCode(spu, sampleVariantValues.value, {}, { consume: false }) || '—'
})

function goCodingRules() {
  router.push({ path: '/system/coding-rules', query: { business: 'product_sku' } })
}
</script>

<style scoped>
.sku-code-rule-panel {
  margin-top: 8px;
  padding: 8px 10px;
  background: #fafafa;
  border: 1px solid #f0f0f0;
  border-radius: 6px;
}
.panel-line {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 8px 12px;
  margin-bottom: 6px;
}
.panel-title {
  font-weight: 600;
  font-size: 13px;
}
.panel-desc {
  font-size: 12px;
  color: rgba(0, 0, 0, 0.45);
}
.rule-link {
  font-size: 12px;
  white-space: nowrap;
}
.preview-inline {
  margin-left: auto;
  font-size: 12px;
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-weight: 600;
  color: rgba(0, 0, 0, 0.75);
}
.composition-box {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px;
  min-height: 28px;
}
.sep-mark {
  color: rgba(0, 0, 0, 0.35);
}
.seg-tag {
  margin: 0;
}
.empty-hint {
  font-size: 12px;
  color: rgba(0, 0, 0, 0.35);
}
</style>
