<template>
  <a-modal
    :open="open"
    :title="`执行${bizLabel}`"
    :confirm-loading="saving"
    destroy-on-close
    :width="720"
    :mask-closable="false"
    ok-text="提交"
    @ok="handleSubmit"
    @cancel="emit('update:open', false)"
  >
    <div v-if="task" class="meta">
      <div>工单号：{{ task.orderNo || task.taskNo || '—' }}</div>
      <div>设备：{{ task.deviceCode }} {{ task.deviceName }}</div>
      <div>方案：{{ task.standardName || '—' }}</div>
      <div>计划日期：{{ task.planDate || '—' }}</div>
    </div>

    <a-form layout="inline" class="horizontal-form exec-form" :model="formMeta">
      <a-row :gutter="[12, 8]" style="width: 100%">
        <a-col :span="12">
          <a-form-item label="执行人" required>
            <a-input v-model:value="executor" size="small" placeholder="请输入执行人" />
          </a-form-item>
        </a-col>
        <a-col :span="24">
          <a-form-item label="整体备注" class="remark-item">
            <a-textarea v-model:value="remark" :rows="2" size="small" allow-clear />
          </a-form-item>
        </a-col>
      </a-row>
    </a-form>

    <div v-for="item in items" :key="item.id" class="check-item">
      <div class="check-title">
        <span>{{ item.name }}</span>
        <a-tag v-if="item.required" color="red">必检</a-tag>
        <span class="std">标准：{{ item.standard || '—' }}</span>
      </div>
      <div class="check-body">
        <a-radio-group v-model:value="results[item.id].conclusion" size="small">
          <a-radio :value="CHECK_ITEM_CONCLUSION.OK">正常</a-radio>
          <a-radio :value="CHECK_ITEM_CONCLUSION.ABNORMAL">异常</a-radio>
          <a-radio :value="CHECK_ITEM_CONCLUSION.WATCH">待观察</a-radio>
        </a-radio-group>
        <a-input-number
          v-if="item.checkType === '数值'"
          v-model:value="results[item.id].value"
          size="small"
          placeholder="实测值"
          style="width: 120px"
        />
        <a-input
          v-model:value="results[item.id].note"
          size="small"
          :placeholder="notePlaceholder(results[item.id].conclusion)"
          allow-clear
          style="flex: 1; min-width: 160px"
        />
      </div>
    </div>

    <div v-if="hasAbnormal" class="abnormal-actions">
      <a-checkbox v-model:checked="createRepair">生成维修工单</a-checkbox>
      <a-checkbox v-model:checked="affectProduction">影响生产</a-checkbox>
      <a-checkbox v-model:checked="severeAbnormal">严重异常（设备改「故障」）</a-checkbox>
      <div class="hint">待观察项不转单、不改设备状态；仅异常项参与上述选项。</div>
    </div>
  </a-modal>
</template>

<script setup>
import { computed, reactive, ref, watch } from 'vue'
import { message } from 'ant-design-vue'
import { CHECK_ITEM_CONCLUSION } from '@/mock/equipmentSeed'
import { executeInspectionTask, resolveStandardItems } from '@/store/equipmentStore'
import { getEquipmentPlanTemplateById } from '@/store/equipmentPlanTemplateStore'
import { planTemplateToLegacyStandard } from '@/mock/equipmentPlanTemplate'

const props = defineProps({
  open: { type: Boolean, default: false },
  task: { type: Object, default: null },
  bizLabel: { type: String, default: '点检' },
})
const emit = defineEmits(['update:open', 'saved'])

const saving = ref(false)
const executor = ref('')
const remark = ref('')
const createRepair = ref(true)
const affectProduction = ref(false)
const severeAbnormal = ref(false)
const results = reactive({})
const formMeta = reactive({})

const items = computed(() => {
  const id = props.task?.standardId
  const fromPlan = planTemplateToLegacyStandard(getEquipmentPlanTemplateById(id))
  return resolveStandardItems(fromPlan || { id })
})

const hasAbnormal = computed(() =>
  Object.values(results).some((r) => r?.conclusion === CHECK_ITEM_CONCLUSION.ABNORMAL),
)

function notePlaceholder(conclusion) {
  if (conclusion === CHECK_ITEM_CONCLUSION.ABNORMAL) return '异常现象说明（必填）'
  if (conclusion === CHECK_ITEM_CONCLUSION.WATCH) return '待观察说明（必填）'
  return '备注'
}

watch(
  () => [props.open, props.task],
  ([open]) => {
    if (!open || !props.task) return
    executor.value = ''
    remark.value = ''
    createRepair.value = true
    affectProduction.value = false
    severeAbnormal.value = false
    Object.keys(results).forEach((k) => delete results[k])
    items.value.forEach((item) => {
      results[item.id] = {
        conclusion: CHECK_ITEM_CONCLUSION.OK,
        value: undefined,
        note: '',
      }
    })
  },
)

watch(hasAbnormal, (v) => {
  if (!v) {
    createRepair.value = false
    affectProduction.value = false
    severeAbnormal.value = false
  } else if (!createRepair.value && !affectProduction.value && !severeAbnormal.value) {
    createRepair.value = true
  }
})

async function handleSubmit() {
  if (!String(executor.value || '').trim()) {
    message.warning('请填写执行人')
    return
  }
  saving.value = true
  try {
    const res = executeInspectionTask(props.task.id, {
      executor: executor.value.trim(),
      remark: remark.value,
      createRepair: hasAbnormal.value ? createRepair.value : false,
      affectProduction: hasAbnormal.value ? affectProduction.value : false,
      severeAbnormal: hasAbnormal.value ? severeAbnormal.value : false,
      results,
    })
    if (!res.ok) {
      message.warning(res.message || '提交失败')
      return
    }
    const parts = [`${props.bizLabel}已提交`]
    if (res.repair) parts.push(`已生成维修单 ${res.repair.orderNo}`)
    if (res.severeAbnormal && !res.repair) parts.push('设备已标为故障')
    if (res.affectProduction) parts.push('已标记影响生产')
    message.success(parts.join('；'))
    emit('update:open', false)
    emit('saved')
  } finally {
    saving.value = false
  }
}
</script>

<style scoped>
.meta {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 4px 16px;
  margin-bottom: 12px;
  font-size: 13px;
  color: rgba(0, 0, 0, 0.65);
}
.exec-form {
  margin-bottom: 8px;
  width: 100%;
}
.check-item {
  padding: 10px 12px;
  margin-bottom: 8px;
  background: #fafafa;
  border: 1px solid #f0f0f0;
  border-radius: 6px;
}
.check-title {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 8px;
  font-weight: 600;
}
.std {
  margin-left: auto;
  font-weight: 400;
  color: rgba(0, 0, 0, 0.45);
  font-size: 12px;
}
.check-body {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
}
.abnormal-actions {
  margin-top: 8px;
  padding: 10px 12px;
  background: #fff7e6;
  border: 1px solid #ffd591;
  border-radius: 6px;
  display: flex;
  flex-wrap: wrap;
  gap: 12px 16px;
  align-items: center;
}
.abnormal-actions .hint {
  width: 100%;
  font-size: 12px;
  color: #8c8c8c;
}
</style>
