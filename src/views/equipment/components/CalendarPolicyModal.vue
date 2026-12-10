<template>
  <a-modal
    :open="open"
    title="日历规则设置"
    :confirm-loading="saving"
    destroy-on-close
    :width="720"
    :mask-closable="false"
    ok-text="保存"
    @ok="handleSave"
    @cancel="emit('update:open', false)"
  >
    <div class="modal-basic-card">
      <div class="section-title">休息日</div>
      <a-form layout="inline" class="header-form horizontal-form" :model="form">
        <a-row :gutter="[12, 8]" style="width: 100%">
          <a-col :span="24">
            <a-form-item label="休息方案" required>
              <a-radio-group v-model:value="form.restPreset" size="small" @change="onPresetChange">
                <a-radio
                  v-for="opt in CALENDAR_REST_PRESET_OPTIONS"
                  :key="opt.value"
                  :value="opt.value"
                >
                  {{ opt.label }}
                </a-radio>
              </a-radio-group>
            </a-form-item>
          </a-col>
          <a-col v-if="form.restPreset === CALENDAR_REST_PRESET.CUSTOM" :span="24">
            <a-form-item label="休息星期" required>
              <a-select
                v-model:value="form.restWeekdays"
                mode="multiple"
                allow-clear
                size="small"
                :options="weekdayOpts"
                placeholder="选择每周休息日"
                style="width: 100%"
              />
            </a-form-item>
          </a-col>
          <a-col v-else :span="24">
            <div class="hint">当前：每周 {{ restWeekdayText }}</div>
          </a-col>
        </a-row>
      </a-form>
    </div>

    <div class="modal-basic-card" style="margin-top: 12px">
      <div class="section-title">停线日（可组合）</div>
      <a-form layout="inline" class="header-form horizontal-form" :model="form">
        <a-row :gutter="[12, 8]" style="width: 100%">
          <a-col :span="24">
            <a-form-item label="每周停线">
              <a-select
                v-model:value="form.stopWeekdays"
                mode="multiple"
                allow-clear
                size="small"
                :options="weekdayOpts"
                placeholder="如每周三；可不选"
                style="width: 100%"
              />
            </a-form-item>
          </a-col>
          <a-col :span="24">
            <a-form-item label="每月停线">
              <a-select
                v-model:value="form.stopMonthDays"
                mode="multiple"
                allow-clear
                size="small"
                :options="monthDayOpts"
                :max-tag-count="6"
                placeholder="如每月 1、15 日（1~28）；可不选"
                style="width: 100%"
              />
            </a-form-item>
          </a-col>
          <a-col :span="24">
            <div class="hint">
              命中「每周」或「每月」任一规则即为停线日；停线优先于休息。单日仍可在日历上点击微调。
            </div>
          </a-col>
        </a-row>
      </a-form>
    </div>

    <div class="extra-opts">
      <a-checkbox v-model:checked="clearAllOverrides">保存时清除全部手工调整的日期</a-checkbox>
      <a-button size="small" @click="clearThisMonth">仅清除本月手工调整</a-button>
    </div>
  </a-modal>
</template>

<script>
export default { name: 'CalendarPolicyModal' }
</script>

<script setup>
import { computed, reactive, ref, watch } from 'vue'
import { message } from 'ant-design-vue'
import {
  CALENDAR_REST_PRESET,
  CALENDAR_REST_PRESET_OPTIONS,
  SCHEDULE_MONTH_DAY_OPTIONS,
  SCHEDULE_WEEKDAY_OPTIONS,
  normalizeCalendarPolicy,
} from '@/mock/equipmentSeed'
import {
  clearCalendarOverridesInMonth,
  getCalendarPolicy,
  updateCalendarPolicy,
} from '@/store/equipmentStore'

const props = defineProps({
  open: { type: Boolean, default: false },
  /** 当前日历月份，用于「清除本月」 */
  month: { type: [Object, String], default: null },
})
const emit = defineEmits(['update:open', 'saved'])

const saving = ref(false)
const clearAllOverrides = ref(false)
const form = reactive({
  restPreset: CALENDAR_REST_PRESET.DOUBLE,
  restWeekdays: [6, 7],
  stopWeekdays: [],
  stopMonthDays: [],
})

const weekdayOpts = SCHEDULE_WEEKDAY_OPTIONS
const monthDayOpts = SCHEDULE_MONTH_DAY_OPTIONS

const restWeekdayText = computed(() => {
  const map = Object.fromEntries(weekdayOpts.map((o) => [o.value, o.label]))
  const days = form.restWeekdays.length ? form.restWeekdays : [6, 7]
  return days.map((d) => map[d] || d).join('、')
})

function syncFromStore() {
  const p = getCalendarPolicy()
  Object.assign(form, {
    restPreset: p.restPreset,
    restWeekdays: [...p.restWeekdays],
    stopWeekdays: [...p.stopWeekdays],
    stopMonthDays: [...p.stopMonthDays],
  })
  clearAllOverrides.value = false
}

function onPresetChange() {
  if (form.restPreset === CALENDAR_REST_PRESET.DOUBLE) form.restWeekdays = [6, 7]
  else if (form.restPreset === CALENDAR_REST_PRESET.SUNDAY) form.restWeekdays = [7]
}

watch(
  () => props.open,
  (v) => {
    if (v) syncFromStore()
  },
)

function clearThisMonth() {
  const res = clearCalendarOverridesInMonth(props.month)
  message.success(`已清除本月 ${res.removed || 0} 个手工日`)
  emit('saved')
}

async function handleSave() {
  if (form.restPreset === CALENDAR_REST_PRESET.CUSTOM && !form.restWeekdays.length) {
    message.warning('请至少选择一个休息星期')
    return
  }
  saving.value = true
  try {
    const payload = normalizeCalendarPolicy({ ...form })
    const res = updateCalendarPolicy(payload, { clearOverrides: clearAllOverrides.value })
    if (!res.ok) {
      message.warning(res.message || '保存失败')
      return
    }
    message.success(clearAllOverrides.value ? '规则已保存，并已清除手工日' : '规则已保存')
    emit('update:open', false)
    emit('saved')
  } finally {
    saving.value = false
  }
}
</script>

<style scoped lang="less">
.modal-basic-card {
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
.hint {
  font-size: 12px;
  color: #8b95a7;
  line-height: 1.6;
  padding-left: 88px;
}
.extra-opts {
  margin-top: 12px;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px;
}
</style>
