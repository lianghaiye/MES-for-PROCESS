<template>
  <FormCreateShell
    :page-mode="pageMode"
    :open="open"
    :title="shellTitle"
    width="880px"
    class="eq-patrol-route-form"
    :mask-closable="false"
    @cancel="handleCancel"
    @update:open="(val) => emit('update:open', val)"
  >
    <a-skeleton v-if="loading" active :paragraph="{ rows: 8 }" />
    <template v-else>
      <div class="basic-info-box">
        <div class="section-title">基本信息</div>
        <a-form
          ref="formRef"
          layout="inline"
          class="header-form horizontal-form"
          :model="form"
          :rules="rules"
        >
          <a-row :gutter="[12, 8]" style="width: 100%">
            <a-col :span="8">
              <a-form-item label="路线编码" name="code">
                <a-input
                  v-model:value="form.code"
                  size="small"
                  allow-clear
                  placeholder="空则自动生成"
                  :disabled="isEdit"
                />
              </a-form-item>
            </a-col>
            <a-col :span="8">
              <a-form-item label="路线名称" name="name" required>
                <a-input v-model:value="form.name" size="small" allow-clear placeholder="请输入" />
              </a-form-item>
            </a-col>
            <a-col :span="8">
              <a-form-item label="所属车间" name="workshop">
                <a-select
                  v-model:value="form.workshop"
                  size="small"
                  allow-clear
                  show-search
                  option-filter-prop="label"
                  placeholder="请选择"
                  style="width: 100%"
                  :options="workshopOpts"
                />
              </a-form-item>
            </a-col>
            <a-col :span="8">
              <a-form-item label="启用" name="enabled">
                <a-switch v-model:checked="form.enabled" size="small" />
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

      <div class="stops-block">
        <div class="section-title">巡检站点（按顺序执行）</div>
        <div class="fields-hint">
          点「添加设备」从台账多选加入站点。点「添加站点」加一行空站点，再在行内搜索或选择设备。不含已归档、已报废。可再添加或移除，并用上移、下移调整顺序。「必填检查项」开启：到站须填写点巡检表。关闭：打卡型，可直接标正常，异常时登记说明即可。有辅助设备的站点可勾选一起巡检，勾选后按顺序纳入本路线。
        </div>
        <CheckTaskRouteStopList v-model:stops="form.stops" />
      </div>

      <div v-if="previewRows.length" class="stops-block">
        <div class="section-title">匹配方案</div>
        <div class="fields-hint">
          仅展示已打开「必填检查项」的站点。勾选一起巡检的辅助设备跟随该站。未匹配到启用方案的设备，生成巡检时不会进入工单。
        </div>
        <a-table
          :columns="previewColumns"
          :data-source="previewRows"
          row-key="key"
          size="small"
          :pagination="false"
        >
          <template #bodyCell="{ column, record, index }">
            <template v-if="column.key === 'index'">{{ index + 1 }}</template>
            <template v-else-if="column.key === 'planName'">
              <span v-if="record.matched">{{ record.planName || '—' }}</span>
              <a-tag v-else>未匹配到启用方案</a-tag>
            </template>
            <template v-else>{{ record[column.dataIndex] || '—' }}</template>
          </template>
        </a-table>
      </div>
    </template>

    <template #footer>
      <a-space>
        <a-button @click="handleCancel">取消</a-button>
        <a-button type="primary" :loading="saving" :disabled="loading" @click="handleSave">
          保存
        </a-button>
      </a-space>
    </template>
  </FormCreateShell>
</template>

<script>
export default { name: 'EquipmentPatrolRouteFormModal' }
</script>

<script setup>
import { computed, reactive, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { message } from 'ant-design-vue'
import FormCreateShell from '@/components/FormCreateShell.vue'
import { useFormCreateModal } from '@/composables/useFormCreateModal'
import { equipmentPlanTemplateState } from '@/store/equipmentPlanTemplateStore'
import {
  addPatrolRoute,
  equipmentState,
  getPatrolRouteById,
  listAuxiliaryDevices,
  previewCheckPlanMatches,
  updatePatrolRoute,
} from '@/store/equipmentStore'
import { EQUIPMENT_STATUS } from '@/mock/equipmentSeed'
import { listWorkCenters, workCenterState } from '@/store/workCenterStore'
import CheckTaskRouteStopList from '@/views/equipment/components/CheckTaskRouteStopList.vue'

const props = defineProps({
  open: { type: Boolean, default: false },
  pageMode: { type: Boolean, default: false },
  listPath: { type: String, default: '' },
  editRecord: { type: Object, default: null },
  /** @deprecated 列表弹窗模式遗留 */
  record: { type: Object, default: null },
})
const emit = defineEmits(['update:open', 'saved'])

const route = useRoute()
const formRef = ref(null)
const saving = ref(false)
const loading = ref(false)
const form = reactive(emptyForm())

const editingId = computed(() => {
  if (props.editRecord?.id) return props.editRecord.id
  if (props.record?.id) return props.record.id
  return String(route.query.id || '').trim() || ''
})
const isEdit = computed(() => Boolean(editingId.value))

const previewColumns = [
  { title: '序号', key: 'index', width: 56, align: 'center' },
  { title: '设备编码', dataIndex: 'deviceCode', width: 140 },
  { title: '设备名称', dataIndex: 'deviceName', ellipsis: true },
  { title: '方案', key: 'planName', ellipsis: true },
]
const workshopOpts = computed(() => {
  void workCenterState.centers
  const opts = listWorkCenters({ status: '启用', orgType: 'workshop' }).map((row) => ({
    value: row.name,
    label: row.name,
  }))
  const current = String(form.workshop || '').trim()
  if (current && !opts.some((item) => item.value === current)) {
    opts.unshift({ value: current, label: current })
  }
  return opts
})
const previewRows = computed(() => {
  void equipmentState.devices.length
  void equipmentState.standards.length
  void equipmentPlanTemplateState.templates.length
  const stops = (form.stops || []).filter(
    (stop) => String(stop?.deviceId || '').trim() && stop.requireCheckItems === true,
  )
  if (!stops.length) return []
  return previewCheckPlanMatches('巡检', { stops })
})

const { shellTitle, handleCancel, closeAfterSave } = useFormCreateModal(props, emit, {
  listPath: '/equipment/patrol-routes',
  getTitle: () => (isEdit.value ? '编辑巡检路线' : '新增巡检路线'),
})

const rules = {
  name: [{ required: true, message: '请输入路线名称', trigger: 'blur' }],
}

function emptyForm() {
  return {
    code: '',
    name: '',
    workshop: '',
    enabled: true,
    remark: '',
    stops: [],
  }
}

function ledgerAuxiliaries(deviceId) {
  void equipmentState.devices.length
  return listAuxiliaryDevices(deviceId).filter(
    (aux) => aux && !aux.archived && aux.status !== EQUIPMENT_STATUS.SCRAPPED,
  )
}

function usableAuxiliaries(stop) {
  const excluded = new Set(stop?.excludedAuxiliaryIds || [])
  return ledgerAuxiliaries(stop?.deviceId).filter((aux) => !excluded.has(aux.id))
}

function applyRecord(row) {
  Object.assign(form, emptyForm())
  if (!row?.id) {
    form.stops = []
    return
  }
  form.code = row.code || ''
  form.name = row.name || ''
  form.workshop = row.workshop || ''
  form.enabled = row.enabled !== false
  form.remark = row.remark || ''
  form.stops = (row.stops || []).map((s, index) => ({
    id: s.id || `stop-${index + 1}`,
    deviceId: s.deviceId,
    deviceCode: s.deviceCode || '',
    deviceName: s.deviceName || '',
    requireScan: s.requireScan !== false,
    requireCheckItems: s.requireCheckItems === true,
    includeAuxiliaries: s.includeAuxiliaries === true,
    excludedAuxiliaryIds: Array.isArray(s.excludedAuxiliaryIds) ? [...s.excludedAuxiliaryIds] : [],
    remark: s.remark || '',
  }))
}

function loadForm() {
  loading.value = true
  try {
    if (props.editRecord?.id || props.record?.id) {
      applyRecord(props.editRecord || props.record)
      return
    }
    const id = editingId.value
    if (id) {
      applyRecord(getPatrolRouteById(id))
      return
    }
    applyRecord(null)
  } finally {
    loading.value = false
  }
}

watch(
  () => [props.open, props.pageMode, editingId.value, props.editRecord?.id, props.record?.id],
  () => {
    if (props.pageMode || props.open) loadForm()
  },
  { immediate: true },
)

async function handleSave() {
  try {
    await formRef.value?.validate()
  } catch {
    return
  }
  const stops = form.stops
    .filter((s) => s.deviceId)
    .map((s) => ({
      deviceId: s.deviceId,
      deviceCode: s.deviceCode,
      deviceName: s.deviceName,
      requireScan: s.requireScan !== false,
      requireCheckItems: s.requireCheckItems === true,
      includeAuxiliaries: s.includeAuxiliaries === true && usableAuxiliaries(s).length > 0,
      excludedAuxiliaryIds: s.includeAuxiliaries ? [...(s.excludedAuxiliaryIds || [])] : [],
      remark: s.remark || '',
    }))
  if (!stops.length) {
    message.warning('请添加设备')
    return
  }
  const ids = []
  stops.forEach((stop) => {
    ids.push(stop.deviceId)
    if (!stop.includeAuxiliaries) return
    const excluded = new Set(stop.excludedAuxiliaryIds || [])
    ledgerAuxiliaries(stop.deviceId).forEach((aux) => {
      if (!excluded.has(aux.id)) ids.push(aux.id)
    })
  })
  if (new Set(ids).size !== ids.length) {
    message.warning('同一路线内设备不可重复，含勾选纳入的辅助设备')
    return
  }
  saving.value = true
  try {
    const payload = {
      code: form.code,
      name: form.name,
      workshop: form.workshop,
      enabled: form.enabled,
      remark: form.remark,
      stops,
    }
    const res = isEdit.value ? updatePatrolRoute(editingId.value, payload) : addPatrolRoute(payload)
    if (!res.ok) {
      message.warning(res.message || '保存失败')
      return
    }
    message.success('保存成功')
    emit('saved', res.route)
    closeAfterSave()
  } finally {
    saving.value = false
  }
}
</script>

<style scoped lang="less">
.basic-info-box {
  margin-bottom: 8px;
  padding: 12px 16px;
  background: #fff;
  border: 1px solid var(--divider, #e5e6eb);
  border-radius: 8px;
}

.section-title {
  margin-bottom: 8px;
  font-size: 16px;
  font-weight: 600;
  color: #1f2329;
}

.stops-block {
  margin-top: 8px;
  padding: 12px 16px 16px;
  background: #fff;
  border: 1px solid var(--divider, #e5e6eb);
  border-radius: 8px;
}

.stops-block + .stops-block {
  margin-top: 8px;
}

.fields-hint {
  margin: 4px 0 8px;
  font-size: 12px;
  color: #86909c;
  line-height: 1.5;
}
</style>
