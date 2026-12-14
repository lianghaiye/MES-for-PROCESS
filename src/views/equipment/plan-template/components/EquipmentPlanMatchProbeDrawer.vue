<template>
  <a-drawer
    :open="open"
    title="匹配试算 · 查生效方案"
    placement="right"
    :width="drawerWidth"
    destroy-on-close
    @close="handleClose"
  >
    <a-alert type="info" show-icon style="margin-bottom: 16px">
      <template #message>
        选业务类型与设备后试算。优先级：单设备 &gt; 设备分类 &gt; 全局（仅启用方案参与）。
      </template>
    </a-alert>

    <a-form layout="inline" class="probe-form horizontal-form">
      <a-row :gutter="[12, 8]" style="width: 100%">
        <a-col :span="24">
          <a-form-item label="业务类型" required>
            <a-select
              v-model:value="form.bizScope"
              size="small"
              placeholder="请选择"
              :options="bizScopeOpts"
              style="width: 100%"
            />
          </a-form-item>
        </a-col>
        <a-col :span="24">
          <a-form-item label="设备" required>
            <a-select
              v-model:value="form.deviceId"
              size="small"
              show-search
              allow-clear
              placeholder="搜索编码/名称"
              :filter-option="false"
              :options="deviceSearchOptions"
              style="width: 100%"
              @search="onDeviceSearch"
              @change="onDeviceChange"
            />
            <div v-if="deviceMeta" class="device-meta">
              <span>编码：{{ deviceMeta.code || '—' }}</span>
              <span>分类：{{ deviceMeta.category || '—' }}</span>
              <span>状态：{{ deviceMeta.status || '—' }}</span>
            </div>
          </a-form-item>
        </a-col>
        <a-col :span="24">
          <a-form-item>
            <a-space>
              <a-button type="primary" size="small" :loading="probing" @click="runProbe">
                试算
              </a-button>
              <a-button size="small" @click="resetForm">重置</a-button>
            </a-space>
          </a-form-item>
        </a-col>
      </a-row>
    </a-form>

    <template v-if="probeResult">
      <div v-if="!probeResult.ok" class="result-empty">
        <a-empty :description="probeResult.message || '试算失败'" />
      </div>
      <template v-else>
        <div class="section-title">当前生效方案</div>
        <div class="winner-card">
          <div class="info-row">
            <span class="info-label">方案编号：</span>
            <span class="info-value">{{ probeResult.template?.code || '—' }}</span>
          </div>
          <div class="info-row">
            <span class="info-label">方案名称：</span>
            <span class="info-value">{{ probeResult.template?.name || '—' }}</span>
          </div>
          <div class="info-row">
            <span class="info-label">业务类型：</span>
            <span class="info-value">{{ probeResult.template?.bizScope || form.bizScope }}</span>
          </div>
          <div class="info-row">
            <span class="info-label">适用范围：</span>
            <span class="info-value">{{
              equipmentPlanScopeTypeLabel(probeResult.template?.scopeType)
            }}</span>
          </div>
          <div class="info-row">
            <span class="info-label">命中原因：</span>
            <a-tag color="blue">{{ probeResult.matchSourceLabel }}</a-tag>
          </div>
        </div>
        <div class="priority-tip">{{ probeResult.priorityTip }}</div>

        <div class="section-title">各优先级候选</div>
        <div v-for="layer in probeResult.layers" :key="layer.key" class="layer-block">
          <div class="layer-head">
            <span>{{ layer.priority }}. {{ layer.label }}</span>
            <span class="layer-count">{{ layer.items.length }} 份</span>
          </div>
          <a-empty
            v-if="!layer.items.length"
            description="无候选"
            :image="null"
            class="layer-empty"
          />
          <ul v-else class="layer-list">
            <li v-for="item in layer.items" :key="item.id || item.code">
              <span class="item-code">{{ item.code }}</span>
              <span class="item-name">{{ item.name }}</span>
              <a-tag v-if="item.isWinner" color="success">生效</a-tag>
              <a-tag v-else color="default">未命中</a-tag>
            </li>
          </ul>
        </div>
      </template>
    </template>
  </a-drawer>
</template>

<script>
export default { name: 'EquipmentPlanMatchProbeDrawer' }
</script>

<script setup>
import { computed, reactive, ref, watch } from 'vue'
import { message } from 'ant-design-vue'
import {
  EQUIPMENT_PLAN_BIZ_SCOPE,
  equipmentPlanBizScopeOptions,
  equipmentPlanScopeTypeLabel,
} from '@/mock/equipmentPlanTemplate'
import { EQUIPMENT_STATUS } from '@/mock/equipmentSeed'
import { equipmentState, getDeviceById } from '@/store/equipmentStore'
import { useDrawerWidth } from '@/composables/useDrawerWidth'
import { probeEquipmentPlanMatch } from '@/utils/equipmentPlanMatchService'

const props = defineProps({
  open: { type: Boolean, default: false },
})
const emit = defineEmits(['update:open'])

const { drawerWidth } = useDrawerWidth('m')
const bizScopeOpts = equipmentPlanBizScopeOptions.map((v) => ({ label: v, value: v }))
const probing = ref(false)
const probeResult = ref(null)
const deviceKeyword = ref('')

const form = reactive({
  bizScope: EQUIPMENT_PLAN_BIZ_SCOPE.INSP,
  deviceId: undefined,
})

const deviceMeta = computed(() => {
  if (!form.deviceId) return null
  return getDeviceById(form.deviceId) || null
})

const deviceSearchOptions = computed(() => {
  void equipmentState.devices.length
  const kw = deviceKeyword.value.trim().toLowerCase()
  let list = (equipmentState.devices || []).filter(
    (d) => !d.archived && d.status !== EQUIPMENT_STATUS.SCRAPPED,
  )
  if (kw) {
    list = list.filter((d) => {
      const hay = `${d.code || ''} ${d.name || ''} ${d.category || ''}`.toLowerCase()
      return hay.includes(kw)
    })
  }
  const sliced = list.slice(0, kw ? 50 : 20)
  if (form.deviceId && !sliced.some((d) => d.id === form.deviceId)) {
    const hit = getDeviceById(form.deviceId)
    if (hit) sliced.unshift(hit)
  }
  return sliced.map((d) => ({
    value: d.id,
    label: `${d.code || ''} ${d.name || ''}`.trim(),
  }))
})

watch(
  () => props.open,
  (val) => {
    if (val) probeResult.value = null
  },
)

function onDeviceSearch(kw) {
  deviceKeyword.value = kw || ''
}

function onDeviceChange() {
  probeResult.value = null
}

function resetForm() {
  form.bizScope = EQUIPMENT_PLAN_BIZ_SCOPE.INSP
  form.deviceId = undefined
  deviceKeyword.value = ''
  probeResult.value = null
}

function runProbe() {
  if (!form.bizScope) {
    message.warning('请选择业务类型')
    return
  }
  if (!form.deviceId) {
    message.warning('请选择设备')
    return
  }
  probing.value = true
  try {
    probeResult.value = probeEquipmentPlanMatch({
      bizScope: form.bizScope,
      deviceId: form.deviceId,
    })
  } finally {
    probing.value = false
  }
}

function handleClose() {
  emit('update:open', false)
}
</script>

<style lang="less" scoped>
.device-meta {
  margin-top: 6px;
  font-size: 12px;
  color: #4e5969;
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
}

.section-title {
  margin: 20px 0 10px;
  font-size: 14px;
  font-weight: 600;
  color: #1f2329;
}

.winner-card {
  padding: 12px 16px;
  background: #fff;
  border: 1px solid #e5e6eb;
  border-radius: 8px;
  margin-bottom: 8px;
}

.info-row {
  display: flex;
  align-items: center;
  gap: 4px;
  margin-bottom: 8px;
  font-size: 14px;
  line-height: 22px;
  &:last-child {
    margin-bottom: 0;
  }
}

.info-label {
  color: #4e5969;
  flex-shrink: 0;
}

.info-value {
  color: #1f2329;
}

.priority-tip {
  font-size: 12px;
  color: #8b95a7;
  margin-bottom: 8px;
}

.layer-block {
  border: 1px solid #f0f0f0;
  border-radius: 6px;
  padding: 10px 12px;
  margin-bottom: 10px;
  background: #fafafa;
}

.layer-head {
  display: flex;
  justify-content: space-between;
  font-size: 13px;
  font-weight: 500;
  margin-bottom: 8px;
}

.layer-count {
  color: rgba(0, 0, 0, 0.45);
  font-weight: 400;
}

.layer-empty {
  margin: 4px 0;
  :deep(.ant-empty-description) {
    font-size: 12px;
  }
}

.layer-list {
  list-style: none;
  margin: 0;
  padding: 0;
  li {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 4px 0;
    font-size: 13px;
  }
}

.item-code {
  color: #1677ff;
  flex-shrink: 0;
}

.item-name {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
