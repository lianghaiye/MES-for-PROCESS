<template>
  <FormCreateShell page-mode title="新增报修单" @cancel="goBack">
    <template #footer>
      <a-button @click="goBack">取消</a-button>
      <a-button type="primary" :loading="saving" @click="handleSave">保存</a-button>
    </template>

    <div class="section-block">
      <div class="section-title">基本信息</div>
      <a-form ref="formRef" layout="inline" class="horizontal-form" :model="form" :rules="rules">
        <a-row :gutter="[12, 8]" style="width: 100%">
          <a-col :span="8">
            <a-form-item label="维修单号" name="orderNo">
              <a-input
                v-model:value="form.orderNo"
                size="small"
                allow-clear
                placeholder="空则自动生成"
              />
            </a-form-item>
          </a-col>
          <a-col :span="8">
            <a-form-item label="计划日期" name="planDate" required>
              <a-date-picker
                v-model:value="form.planDate"
                value-format="YYYY-MM-DD"
                size="small"
                style="width: 100%"
                allow-clear
              />
            </a-form-item>
          </a-col>
          <a-col :span="8">
            <a-form-item label="报修人" name="reporter">
              <a-input
                v-model:value="form.reporter"
                size="small"
                allow-clear
                placeholder="请输入"
              />
            </a-form-item>
          </a-col>
          <a-col :span="8">
            <a-form-item label="维修人" name="handlerNames">
              <WorkOrderOwnerSelect
                v-model="form.handlerNames"
                multiple
                size="small"
                placeholder="选填；指定后即派工"
              />
            </a-form-item>
          </a-col>
          <a-col :span="24">
            <a-form-item label="故障描述" name="faultDesc" class="remark-item">
              <a-textarea
                v-model:value="form.faultDesc"
                :rows="3"
                size="small"
                placeholder="选填"
              />
            </a-form-item>
          </a-col>
          <a-col :span="24">
            <a-form-item label="备注" class="remark-item" name="remark">
              <a-textarea
                v-model:value="form.remark"
                :rows="2"
                size="small"
                placeholder="选填"
                style="width: 100%"
              />
            </a-form-item>
          </a-col>
        </a-row>
      </a-form>
    </div>

    <div class="section-block">
      <a-form ref="deviceFormRef" :model="form" :rules="deviceRules">
        <a-form-item name="deviceIds" :colon="false" class="device-list-item">
          <CheckTaskDeviceList
            title="维修设备"
            picker-title="选择维修设备"
            biz-label="维修"
            empty-text="请添加设备"
            v-model:device-ids="form.deviceIds"
            v-model:include-auxiliary-device-ids="form.includeAuxiliaryDeviceIds"
            v-model:excluded-auxiliaries="form.excludedAuxiliaries"
            allow-auxiliary-only
            @change="onDeviceIdsChange"
          />
        </a-form-item>
      </a-form>
      <div class="form-hint">
        可添加多台设备。勾选「维修辅助设备」后只修辅助设备，主设备不修；不勾选则只修本设备。保存后这些设备进入同一张维修单。
      </div>
    </div>
  </FormCreateShell>
</template>

<script>
export default { name: 'RepairOrderCreateView' }
</script>

<script setup>
import { reactive, ref } from 'vue'
import { useRoute } from 'vue-router'
import dayjs from 'dayjs'
import { message } from 'ant-design-vue'
import FormCreateShell from '@/components/FormCreateShell.vue'
import { useFormCreatePage } from '@/composables/useFormCreatePage'
import { addRepairOrder } from '@/store/equipmentStore'
import WorkOrderOwnerSelect from '@/views/production/components/WorkOrderOwnerSelect.vue'
import CheckTaskDeviceList from './components/CheckTaskDeviceList.vue'

const route = useRoute()
const { goBack } = useFormCreatePage(() => route.meta?.listPath || '/equipment/repair-orders')

const formRef = ref(null)
const deviceFormRef = ref(null)
const saving = ref(false)
const presetDeviceId = String(route.query?.deviceId || '').trim()
const form = reactive({
  orderNo: '',
  planDate: dayjs().format('YYYY-MM-DD'),
  reporter: '',
  handlerNames: [],
  faultDesc: '',
  remark: '',
  deviceIds: presetDeviceId ? [presetDeviceId] : [],
  includeAuxiliaryDeviceIds: [],
  excludedAuxiliaries: [],
})

const rules = {
  planDate: [{ required: true, message: '请选择计划日期', trigger: 'change' }],
}

const deviceRules = {
  deviceIds: [
    {
      validator: async (_r, v) => {
        if (!Array.isArray(v) || !v.length) throw new Error('请添加设备')
      },
      trigger: 'change',
    },
  ],
}

function onDeviceIdsChange() {
  deviceFormRef.value?.validateFields?.(['deviceIds']).catch(() => {})
}

async function handleSave() {
  try {
    await formRef.value?.validate()
    await deviceFormRef.value?.validate()
  } catch {
    return
  }
  saving.value = true
  try {
    const res = addRepairOrder({
      orderNo: form.orderNo,
      planDate: form.planDate,
      reporter: form.reporter,
      handlerNames: form.handlerNames,
      faultDesc: form.faultDesc,
      remark: form.remark,
      deviceIds: form.deviceIds,
      includeAuxiliaryDeviceIds: form.includeAuxiliaryDeviceIds,
      excludedAuxiliaries: form.excludedAuxiliaries,
      source: '人工报修',
    })
    if (!res.ok) {
      message.warning(res.message || '报修失败')
      return
    }
    message.success(`保存成功：已创建维修单 ${res.order.orderNo}`)
    goBack()
  } finally {
    saving.value = false
  }
}
</script>

<style lang="less" scoped>
.section-block {
  background: #fff;
  border: 1px solid var(--divider, #e5e6eb);
  border-radius: 8px;
  padding: 16px;
}
.section-title {
  margin-bottom: 12px;
  font-size: 16px;
  font-weight: 600;
  color: #1f2329;
}
.form-hint {
  margin-top: 12px;
  font-size: 13px;
  color: #86909c;
  line-height: 1.5;
}
.section-block + .section-block {
  margin-top: 8px;
}
.device-list-item {
  margin-bottom: 0;
}
.device-list-item :deep(.ant-form-item-control-input) {
  min-height: 0;
}
</style>
