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
                <a-input
                  v-model:value="form.workshop"
                  size="small"
                  allow-clear
                  placeholder="选填"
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
        <div class="stops-head">
          <div>
            <div class="section-title">巡检站点（按顺序执行）</div>
            <div class="fields-hint">
              「必填检查项」开启：到站须填写点巡检表。关闭：打卡型，可直接标正常，异常时登记说明即可。
            </div>
          </div>
          <a-button size="small" type="primary" ghost @click="addStop">添加站点</a-button>
        </div>
        <a-table
          :columns="stopColumns"
          :data-source="form.stops"
          row-key="id"
          size="small"
          bordered
          :pagination="false"
        >
          <template #bodyCell="{ column, record, index }">
            <template v-if="column.key === 'seq'">{{ index + 1 }}</template>
            <template v-else-if="column.key === 'device'">
              <a-select
                v-model:value="record.deviceId"
                size="small"
                show-search
                option-filter-prop="label"
                placeholder="选择设备"
                style="width: 100%"
                :options="deviceOpts"
                @change="(v) => onDeviceChange(record, v)"
              />
            </template>
            <template v-else-if="column.key === 'requireScan'">
              <a-switch v-model:checked="record.requireScan" size="small" />
            </template>
            <template v-else-if="column.key === 'requireCheckItems'">
              <a-switch v-model:checked="record.requireCheckItems" size="small" />
            </template>
            <template v-else-if="column.key === 'action'">
              <a-space :size="4">
                <a-button
                  type="link"
                  size="small"
                  :disabled="index === 0"
                  @click="moveStop(index, -1)"
                >
                  上移
                </a-button>
                <a-button
                  type="link"
                  size="small"
                  :disabled="index >= form.stops.length - 1"
                  @click="moveStop(index, 1)"
                >
                  下移
                </a-button>
                <a-button type="link" size="small" danger @click="removeStop(index)">
                  删除
                </a-button>
              </a-space>
            </template>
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
import {
  addPatrolRoute,
  equipmentState,
  getPatrolRouteById,
  updatePatrolRoute,
} from '@/store/equipmentStore'
import { EQUIPMENT_STATUS } from '@/mock/equipmentSeed'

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

const { shellTitle, handleCancel, closeAfterSave } = useFormCreateModal(props, emit, {
  listPath: '/equipment/patrol-routes',
  getTitle: () => (isEdit.value ? '编辑巡检路线' : '新增巡检路线'),
})

const rules = {
  name: [{ required: true, message: '请输入路线名称', trigger: 'blur' }],
}

const stopColumns = [
  { title: '序号', key: 'seq', width: 56, align: 'center' },
  { title: '设备', key: 'device', width: 260 },
  { title: '需扫码', key: 'requireScan', width: 88, align: 'center' },
  { title: '必填检查项', key: 'requireCheckItems', width: 110, align: 'center' },
  { title: '操作', key: 'action', width: 180 },
]

const deviceOpts = computed(() => {
  void equipmentState.devices.length
  const used = new Set((form.stops || []).map((stop) => stop.deviceId).filter(Boolean))
  return (equipmentState.devices || [])
    .filter((d) => !d.archived || used.has(d.id))
    .filter((d) => d.status !== EQUIPMENT_STATUS.SCRAPPED || used.has(d.id))
    .map((d) => ({
      value: d.id,
      label: `${d.code} ${d.name}`,
    }))
})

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

function newStop() {
  return {
    id: `stop-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    deviceId: undefined,
    deviceCode: '',
    deviceName: '',
    requireScan: true,
    requireCheckItems: false,
    remark: '',
  }
}

function applyRecord(row) {
  Object.assign(form, emptyForm())
  if (!row?.id) {
    form.stops = [newStop()]
    return
  }
  form.code = row.code || ''
  form.name = row.name || ''
  form.workshop = row.workshop || ''
  form.enabled = row.enabled !== false
  form.remark = row.remark || ''
  form.stops = (row.stops || []).map((s) => ({
    id: s.id || newStop().id,
    deviceId: s.deviceId,
    deviceCode: s.deviceCode || '',
    deviceName: s.deviceName || '',
    requireScan: s.requireScan !== false,
    requireCheckItems: s.requireCheckItems === true,
    remark: s.remark || '',
  }))
  if (!form.stops.length) form.stops = [newStop()]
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

function onDeviceChange(stop, deviceId) {
  const d = (equipmentState.devices || []).find((x) => x.id === deviceId)
  stop.deviceCode = d?.code || ''
  stop.deviceName = d?.name || ''
}

function addStop() {
  form.stops.push(newStop())
}

function removeStop(index) {
  if (form.stops.length <= 1) {
    message.warning('至少保留一个站点')
    return
  }
  form.stops.splice(index, 1)
}

function moveStop(index, delta) {
  const next = index + delta
  if (next < 0 || next >= form.stops.length) return
  const arr = form.stops
  const tmp = arr[index]
  arr[index] = arr[next]
  arr[next] = tmp
}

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
      remark: s.remark || '',
    }))
  if (!stops.length) {
    message.warning('请为站点选择设备')
    return
  }
  const ids = stops.map((s) => s.deviceId)
  if (new Set(ids).size !== ids.length) {
    message.warning('同一路线内设备不可重复')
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

.stops-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 12px;
}

.fields-hint {
  margin-top: 4px;
  font-size: 12px;
  color: #86909c;
  line-height: 1.5;
}
</style>
