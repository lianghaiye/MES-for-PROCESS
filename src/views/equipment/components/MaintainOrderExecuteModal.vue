<template>
  <a-modal
    :open="open"
    title="执行保养"
    :confirm-loading="saving"
    destroy-on-close
    :width="560"
    :mask-closable="false"
    ok-text="完成保养"
    @ok="handleSubmit"
    @cancel="emit('update:open', false)"
  >
    <div v-if="order" class="modal-basic-card">
      <div class="section-title">基本信息</div>
      <a-row :gutter="[24, 8]">
        <a-col :span="12">
          <span class="info-label">工单号：</span>
          <span class="info-value">{{ order.orderNo || '—' }}</span>
        </a-col>
        <a-col :span="12">
          <span class="info-label">计划日期：</span>
          <span class="info-value">{{ order.planDate || '—' }}</span>
        </a-col>
        <a-col :span="12">
          <span class="info-label">设备：</span>
          <span class="info-value">{{ order.deviceCode }} {{ order.deviceName }}</span>
        </a-col>
        <a-col :span="12">
          <span class="info-label">保养类型：</span>
          <span class="info-value">{{ order.maintainType || '—' }}</span>
        </a-col>
      </a-row>
    </div>

    <a-form layout="inline" class="horizontal-form" style="width: 100%">
      <a-row :gutter="[12, 8]" style="width: 100%">
        <a-col :span="24">
          <a-form-item label="执行人" required>
            <WorkOrderOwnerSelect
              v-model="executor"
              multiple
              size="small"
              placeholder="默认带出派工对象，可多选"
            />
          </a-form-item>
        </a-col>
        <a-col :span="24">
          <div class="items-title">保养项目</div>
          <div v-for="item in items" :key="item.id" class="item-row">
            <a-checkbox v-model:checked="doneMap[item.id]">{{ item.name }}</a-checkbox>
          </div>
        </a-col>
        <a-col :span="24">
          <a-form-item label="备注" class="remark-item">
            <a-textarea v-model:value="remark" :rows="2" size="small" placeholder="选填" />
          </a-form-item>
        </a-col>
        <a-col :span="24">
          <div class="fault-box">
            <div class="result-title">保养结果</div>
            <a-radio-group v-model:value="foundAbnormal">
              <a-radio :value="false">保养完成</a-radio>
              <a-radio :value="true">发现异常</a-radio>
            </a-radio-group>
            <template v-if="foundAbnormal">
              <div class="fault-hint">请选择异常处置（可不转维修）</div>
              <a-radio-group v-model:value="abnormalDisposition">
                <a-radio value="handled">异常-已现场处理</a-radio>
                <a-radio value="watch">异常-观察跟进</a-radio>
                <a-radio value="repair">异常-转维修</a-radio>
              </a-radio-group>
              <a-textarea
                v-model:value="faultDesc"
                :rows="2"
                size="small"
                :placeholder="
                  abnormalDisposition === 'repair'
                    ? '请描述异常现状（必填）'
                    : '请描述异常现象（选填）'
                "
                style="margin-top: 8px; width: 100%"
              />
            </template>
          </div>
        </a-col>
      </a-row>
    </a-form>
  </a-modal>
</template>

<script setup>
import { reactive, ref, watch } from 'vue'
import { message } from 'ant-design-vue'
import { getEmployeeGroupById } from '@/store/employeeGroupStore'
import { executeMaintainOrder } from '@/store/equipmentStore'
import { SCHEDULE_ASSIGN_TYPE, MAINTAIN_SHEET_CONCLUSION } from '@/mock/equipmentSeed'
import WorkOrderOwnerSelect from '@/views/production/components/WorkOrderOwnerSelect.vue'

const props = defineProps({
  open: { type: Boolean, default: false },
  order: { type: Object, default: null },
})
const emit = defineEmits(['update:open', 'saved'])

const saving = ref(false)
const executor = ref([])
const remark = ref('')
const foundAbnormal = ref(false)
const abnormalDisposition = ref('handled')
const faultDesc = ref('')
const items = ref([])
const doneMap = reactive({})

function splitNames(text) {
  return String(text || '')
    .split(/[,，、;；]+/)
    .map((s) => s.trim())
    .filter(Boolean)
}

function defaultExecutors(row) {
  if (!row) return []
  if (row.assignType === SCHEDULE_ASSIGN_TYPE.GROUP && row.groupId) {
    const group = getEmployeeGroupById(row.groupId)
    const workers = (group?.workers || []).map((w) => w.name).filter(Boolean)
    if (workers.length) return workers
  }
  if (row.executor) return splitNames(row.executor)
  if (row.assignText && !String(row.assignText).startsWith('班组')) {
    return splitNames(String(row.assignText).replace(/^负责人：/, ''))
  }
  return []
}

watch(
  () => [props.open, props.order],
  ([open]) => {
    if (!open || !props.order) return
    executor.value = defaultExecutors(props.order)
    remark.value = props.order.remark || ''
    foundAbnormal.value = false
    abnormalDisposition.value = 'handled'
    faultDesc.value = ''
    items.value = (props.order.items || []).map((it) => ({ ...it }))
    Object.keys(doneMap).forEach((k) => delete doneMap[k])
    items.value.forEach((it) => {
      doneMap[it.id] = true
    })
  },
)

async function handleSubmit() {
  const names = (executor.value || []).map((n) => String(n || '').trim()).filter(Boolean)
  if (!names.length) {
    message.warning('请选择执行人')
    return
  }
  const sheetConclusion = !foundAbnormal.value
    ? MAINTAIN_SHEET_CONCLUSION.DONE
    : abnormalDisposition.value === 'watch'
      ? MAINTAIN_SHEET_CONCLUSION.WATCH
      : abnormalDisposition.value === 'repair'
        ? MAINTAIN_SHEET_CONCLUSION.REPAIR
        : MAINTAIN_SHEET_CONCLUSION.HANDLED
  if (
    sheetConclusion === MAINTAIN_SHEET_CONCLUSION.REPAIR &&
    !String(faultDesc.value || '').trim()
  ) {
    message.warning('异常-转维修时请填写异常现状')
    return
  }
  saving.value = true
  try {
    const res = executeMaintainOrder(props.order.id, {
      executor: names.join('、'),
      remark: remark.value,
      doneMap: { ...doneMap },
      sheetConclusion,
      faultDesc: foundAbnormal.value ? faultDesc.value : '',
    })
    if (!res.ok) {
      message.warning(res.message)
      return
    }
    const parts = ['保养已完成']
    if (res.repair) parts.push(`已生成维修单 ${res.repair.orderNo}`)
    message.success(parts.join('；'))
    emit('update:open', false)
    emit('saved')
  } finally {
    saving.value = false
  }
}
</script>

<style scoped lang="less">
.modal-basic-card {
  margin-bottom: 12px;
  padding: 12px 16px;
  background: #fff;
  border: 1px solid #e5e6eb;
  border-radius: 8px;
}
.section-title {
  margin-bottom: 8px;
  font-size: 14px;
  font-weight: 600;
  color: #1f2329;
}
.info-label {
  color: #4e5969;
}
.info-value {
  color: #1f2329;
}
.items-title {
  margin-bottom: 8px;
  font-size: 14px;
  font-weight: 600;
  color: #1f2329;
}
.item-row {
  margin-bottom: 8px;
}
.fault-box {
  margin-top: 4px;
  padding: 12px;
  background: #fff;
  border: 1px solid #e5e6eb;
  border-radius: 8px;
}
.result-title {
  margin-bottom: 8px;
  font-size: 14px;
  font-weight: 600;
}
.fault-box :deep(.ant-radio-wrapper) {
  margin-inline-end: 16px;
}
.fault-hint {
  margin-top: 4px;
  font-size: 12px;
  color: #8c8c8c;
}
</style>
