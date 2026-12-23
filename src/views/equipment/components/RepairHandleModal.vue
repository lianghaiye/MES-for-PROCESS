<template>
  <a-modal
    :open="open"
    :title="title"
    :confirm-loading="saving"
    destroy-on-close
    :width="mode === 'finish' ? 860 : 520"
    :ok-text="mode === 'finish' ? '确认' : '确定'"
    @ok="handleOk"
    @cancel="emit('update:open', false)"
  >
    <template v-if="order">
      <div class="meta">
        <div>{{ order.orderNo }} · {{ order.deviceCode }} {{ order.deviceName }}</div>
        <div>来源：{{ order.source }} · 状态：{{ order.status }}</div>
        <div>故障：{{ order.faultDesc || '—' }}</div>
      </div>

      <a-form layout="inline" class="horizontal-form" style="width: 100%">
        <template v-if="mode === 'dispatch'">
          <a-row :gutter="[12, 8]" style="width: 100%">
            <a-col :span="24">
              <a-form-item label="维修人" required>
                <WorkOrderOwnerSelect
                  v-model="handlers"
                  multiple
                  size="small"
                  placeholder="搜索或选择执行人（可多选）"
                />
              </a-form-item>
            </a-col>
          </a-row>
        </template>
        <template v-else-if="mode === 'finish'">
          <a-row :gutter="[12, 8]" style="width: 100%">
            <a-col :span="24">
              <a-form-item label="处理结果" required class="remark-item">
                <div class="result-presets">
                  <a-button
                    v-for="label in REPAIR_RESULT_PRESETS"
                    :key="label"
                    size="small"
                    html-type="button"
                    :type="selectedResults.includes(label) ? 'primary' : 'default'"
                    @click="onToggleResult(label)"
                  >
                    {{ label }}
                  </a-button>
                </div>
                <a-textarea
                  v-model:value="result"
                  :rows="3"
                  size="small"
                  placeholder="可点选上方结果，也可直接填写"
                />
              </a-form-item>
            </a-col>
            <a-col :span="24">
              <a-form-item label="备件消耗" class="remark-item">
                <div class="spare-lines">
                  <div v-for="(row, idx) in spareUsages" :key="row._key" class="spare-line-block">
                    <div class="spare-line">
                      <SparePartSelect
                        v-model="row.ids"
                        size="small"
                        class="spare-pick"
                        show-more
                        :mode-single="true"
                        placeholder="输入编码、名称或规格搜索"
                      />
                      <a-input-number
                        v-model:value="row.qty"
                        size="small"
                        class="spare-qty"
                        :min="0"
                        :precision="2"
                        placeholder="用量"
                      />
                      <span class="spare-unit">{{ spareUnit(row) }}</span>
                      <a-button type="link" size="small" danger @click="removeSpareRow(idx)">
                        删除
                      </a-button>
                    </div>
                    <div v-if="sparePartOf(row)" class="spare-meta">
                      <span>规格型号：{{ spareSpec(row) }}</span>
                      <span>材质：{{ spareMaterial(row) }}</span>
                    </div>
                  </div>
                  <a-button type="dashed" size="small" block @click="addSpareRow">
                    + 添加备件
                  </a-button>
                </div>
              </a-form-item>
            </a-col>
            <a-col :span="24">
              <a-form-item label="备注" class="remark-item">
                <a-textarea
                  v-model:value="remark"
                  :rows="3"
                  size="small"
                  placeholder="选填"
                  class="remark-textarea"
                />
              </a-form-item>
            </a-col>
          </a-row>
        </template>
        <template v-else>
          <p>确认验收通过？工单将变为「已完成」，设备状态恢复为「在用」。</p>
          <a-checkbox v-if="canRecheck" v-model:checked="generateRecheck" style="margin-top: 8px">
            生成复检任务（写入今日点检/巡检任务列表）
          </a-checkbox>
          <div v-if="canRecheck" class="recheck-hint">
            勾选后：在【点检任务】或【巡检任务】生成一条「任务来源=复检」的待执行明细；不勾选则仅完成维修单。
          </div>
        </template>
      </a-form>
    </template>
  </a-modal>
</template>

<script setup>
import { computed, ref, watch } from 'vue'
import { message } from 'ant-design-vue'
import { acceptRepairOrder, dispatchRepairOrder, finishRepairOrder } from '@/store/equipmentStore'
import { getEquipmentSparePartById, resolveSpareDisplayText } from '@/store/equipmentSparePartStore'
import { formatSpareUsageLine } from '@/mock/equipmentSpareParts'
import SparePartSelect from '@/views/equipment/spare-parts/components/SparePartSelect.vue'
import WorkOrderOwnerSelect from '@/views/production/components/WorkOrderOwnerSelect.vue'
import {
  REPAIR_RESULT_PRESETS,
  detectRepairResultPresets,
  toggleRepairResultPreset,
} from '@/mock/repairResultPresets'

const props = defineProps({
  open: { type: Boolean, default: false },
  order: { type: Object, default: null },
  mode: { type: String, default: 'dispatch' }, // dispatch | finish | accept
})
const emit = defineEmits(['update:open', 'saved'])

const saving = ref(false)
const handlers = ref([])
const result = ref('')
const selectedResults = ref([])
const spareUsages = ref([])
const remark = ref('')
const generateRecheck = ref(true)

function splitNames(text) {
  return String(text || '')
    .split(/[,，、;；]+/)
    .map((s) => s.trim())
    .filter(Boolean)
}

function newSpareRow(sparePartId = '', qty = 1) {
  return {
    _key: `sp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    /** SparePartSelect 单选仍用数组绑定，最多 1 个 */
    ids: sparePartId ? [sparePartId] : [],
    qty: qty == null || qty === '' ? null : Number(qty),
  }
}

function sparePartOf(row) {
  const id = Array.isArray(row?.ids) ? row.ids[0] : ''
  if (!id) return null
  return getEquipmentSparePartById(id)
}

function spareUnit(row) {
  return sparePartOf(row)?.unit || ''
}

function spareSpec(row) {
  const spec = sparePartOf(row)?.spec
  return spec != null && String(spec).trim() !== '' ? String(spec) : '—'
}

function spareMaterial(row) {
  const material = sparePartOf(row)?.material
  return material != null && String(material).trim() !== '' ? String(material) : '—'
}

function onToggleResult(label) {
  const next = toggleRepairResultPreset(result.value, label, selectedResults.value)
  result.value = next.text
  selectedResults.value = next.selected
}

watch(result, (text) => {
  selectedResults.value = detectRepairResultPresets(text)
})

function addSpareRow() {
  spareUsages.value.push(newSpareRow())
}

function removeSpareRow(idx) {
  spareUsages.value.splice(idx, 1)
}

const title = computed(() => {
  if (props.mode === 'dispatch') return '派工'
  if (props.mode === 'finish') return '完工填报'
  return '验收'
})

const canRecheck = computed(() => {
  const src = props.order?.source || ''
  return src === '点检异常' || src === '巡检异常'
})

watch(
  () => [props.open, props.order, props.mode],
  ([open]) => {
    if (!open) return
    handlers.value = splitNames(props.order?.handler)
    result.value = props.order?.result || ''
    remark.value = props.order?.remark || ''
    generateRecheck.value = canRecheck.value
    const usages = Array.isArray(props.order?.spareUsages) ? props.order.spareUsages : []
    if (usages.length) {
      spareUsages.value = usages.map((u) => newSpareRow(u.sparePartId, u.qty ?? 1))
    } else if (Array.isArray(props.order?.sparePartIds) && props.order.sparePartIds.length) {
      spareUsages.value = props.order.sparePartIds.map((id) => newSpareRow(id, 1))
    } else {
      spareUsages.value = []
    }
  },
)

/** 组装备件行 + 文本快照 */
function buildSparePayload() {
  const rows = (spareUsages.value || [])
    .map((row) => {
      const id = Array.isArray(row.ids) ? row.ids[0] : ''
      if (!id) return null
      const part = getEquipmentSparePartById(id)
      const name = part?.name || resolveSpareDisplayText([id], '') || id
      const unit = part?.unit || ''
      const spec = part?.spec || ''
      const material = part?.material || ''
      const qty = row.qty != null && row.qty !== '' ? Number(row.qty) : null
      return {
        sparePartId: id,
        name,
        unit,
        spec,
        material,
        qty: Number.isFinite(qty) ? qty : null,
      }
    })
    .filter(Boolean)
  const snap = rows
    .map((r) => formatSpareUsageLine(r))
    .filter(Boolean)
    .join('；')
  return { spareUsages: rows, spareParts: snap }
}

async function handleOk() {
  saving.value = true
  try {
    let res
    if (props.mode === 'dispatch') {
      const names = (handlers.value || []).map((n) => String(n || '').trim()).filter(Boolean)
      if (!names.length) {
        message.warning('请选择维修人')
        return
      }
      res = dispatchRepairOrder(props.order.id, names.join('、'))
    } else if (props.mode === 'finish') {
      const bad = (spareUsages.value || []).find((row) => {
        const id = Array.isArray(row.ids) ? row.ids[0] : ''
        if (!id) return false
        return row.qty == null || row.qty === '' || Number(row.qty) < 0
      })
      if (bad) {
        message.warning('已选备件请填写用量')
        return
      }
      const spare = buildSparePayload()
      res = finishRepairOrder(props.order.id, {
        result: result.value,
        spareUsages: spare.spareUsages,
        spareParts: spare.spareParts,
        remark: remark.value,
      })
    } else {
      res = acceptRepairOrder(props.order.id, 'admin1', {
        generateRecheck: canRecheck.value && generateRecheck.value,
      })
    }
    if (!res.ok) {
      message.warning(res.message)
      return
    }
    if (res.recheck?.ok && !res.recheck.skipped) {
      message.success(
        res.recheck.message ||
          `验收成功，复检已生成至【${res.recheck.listLabel || '点检/巡检任务'}】${res.recheck.orderNo || ''}`,
      )
    } else if (res.recheck?.skipped) {
      message.success(`验收成功（${res.recheck.message || '复检已存在'}）`)
    } else if (props.mode === 'accept') {
      message.success('验收成功，工单已完成')
    } else {
      message.success('操作成功')
    }
    emit('update:open', false)
    emit('saved')
  } finally {
    saving.value = false
  }
}
</script>

<style scoped>
.meta {
  margin-bottom: 12px;
  line-height: 1.7;
  color: rgba(0, 0, 0, 0.65);
  font-size: 13px;
}
.spare-lines {
  width: 100%;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.result-presets {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 8px;
}
.spare-line-block {
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.spare-line {
  display: flex;
  align-items: center;
  gap: 8px;
}
.spare-pick {
  flex: 1;
  min-width: 0;
}
.spare-qty {
  width: 96px;
}
.spare-unit {
  flex: 0 0 36px;
  color: #4e5969;
  font-size: 14px;
  line-height: 32px;
}
.spare-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 16px;
  font-size: 13px;
  line-height: 22px;
  color: #4e5969;
}
.recheck-hint {
  margin-top: 6px;
  font-size: 12px;
  color: #8c8c8c;
}
.remark-textarea {
  width: 100%;
  resize: vertical;
}
</style>
