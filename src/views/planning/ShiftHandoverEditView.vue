<template>
  <FormCreateShell page-mode :title="isEdit ? '编辑交接班' : '新增交接班'" @cancel="goBack">
    <template #footer>
      <a-button @click="goBack">取消</a-button>
      <a-button :loading="saving" @click="handleSave">保存</a-button>
      <a-button type="primary" :loading="saving" @click="handleSubmit">交班提交</a-button>
    </template>

    <div class="section-card">
      <div class="section-title">基本信息</div>
      <a-form layout="inline" class="horizontal-form">
        <a-row :gutter="[12, 8]" style="width: 100%">
          <a-col :span="8">
            <a-form-item label="日期" required>
              <a-date-picker
                v-model:value="form.date"
                size="small"
                style="width: 100%"
                @change="reloadFacts"
              />
            </a-form-item>
          </a-col>
          <a-col :span="8">
            <a-form-item label="班次" required>
              <a-select
                v-model:value="form.shift"
                size="small"
                :options="shiftOptions"
                @change="reloadFacts"
              />
            </a-form-item>
          </a-col>
          <a-col :span="8">
            <a-form-item label="工作中心" required>
              <a-select
                v-model:value="form.workCenterId"
                size="small"
                show-search
                option-filter-prop="label"
                :options="workCenterOptions"
                @change="onCenterChange"
              />
            </a-form-item>
          </a-col>
          <a-col :span="24">
            <a-form-item label="装置工况" required class="remark-item">
              <a-textarea
                v-model:value="form.conditionNote"
                :rows="2"
                size="small"
                placeholder="无异常填「无」"
              />
            </a-form-item>
          </a-col>
          <a-col :span="24">
            <a-form-item label="报警" required class="remark-item">
              <a-textarea
                v-model:value="form.alarmNote"
                :rows="2"
                size="small"
                placeholder="无报警填「无」"
              />
            </a-form-item>
          </a-col>
          <a-col :span="24">
            <a-form-item label="作业许可" required class="remark-item">
              <a-textarea
                v-model:value="form.permitNote"
                :rows="2"
                size="small"
                placeholder="无许可填「无」"
              />
            </a-form-item>
          </a-col>
          <a-col :span="24">
            <a-form-item label="备注" class="remark-item">
              <a-textarea v-model:value="form.remark" :rows="2" size="small" />
            </a-form-item>
          </a-col>
        </a-row>
      </a-form>
    </div>

    <div class="sync-bar">
      <a-button size="small" type="primary" @click="reloadFacts">刷新本班状态</a-button>
      <span class="hint">
        带出执行中批次、待质检、待处置产出、过程参数、罐体液位、点检巡检异常和本班班报摘要
      </span>
    </div>

    <ShiftHandoverFactsPanel :facts="form.facts" />

    <div class="section-card">
      <div class="section-title-row">
        <div class="section-title">遗留事项</div>
        <a-button size="small" @click="addLeftover">添加事项</a-button>
      </div>
      <a-table
        :columns="leftoverColumns"
        :data-source="form.leftovers"
        :pagination="false"
        size="small"
        row-key="id"
        :locale="{ emptyText: '没有遗留事项' }"
      >
        <template #bodyCell="{ column, record, index }">
          <template v-if="column.key === 'content'">
            <a-input v-model:value="record.content" size="small" placeholder="必填" />
          </template>
          <template v-else-if="column.key === 'owner'">
            <a-input v-model:value="record.owner" size="small" placeholder="责任人" />
          </template>
          <template v-else-if="column.key === 'dueText'">
            <a-input v-model:value="record.dueText" size="small" placeholder="期限" />
          </template>
          <template v-else-if="column.key === 'carried'">
            {{ record.carriedShifts ? `已滚 ${record.carriedShifts} 班` : '—' }}
          </template>
          <template v-else-if="column.key === 'action'">
            <a class="link danger" @click="form.leftovers.splice(index, 1)">移除</a>
          </template>
        </template>
      </a-table>
    </div>
  </FormCreateShell>
</template>

<script setup>
import { computed, reactive } from 'vue'
import { useRoute } from 'vue-router'
import { message } from 'ant-design-vue'
import dayjs from 'dayjs'
import FormCreateShell from '@/components/FormCreateShell.vue'
import { useFormCreatePage } from '@/composables/useFormCreatePage'
import { SHIFT_OPTIONS } from '@/store/shiftEnergyReportStore'
import { getWorkCenterSelectOptions } from '@/store/workCenterStore'
import {
  buildEmptyHandoverForm,
  getShiftHandover,
  refreshHandoverFacts,
  saveShiftHandover,
  submitShiftHandover,
} from '@/store/shiftHandoverStore'
import ShiftHandoverFactsPanel from './components/ShiftHandoverFactsPanel.vue'

const route = useRoute()
const { goBack } = useFormCreatePage('/planning/shift-handover')
const shiftOptions = SHIFT_OPTIONS
const workCenterOptions = computed(() => getWorkCenterSelectOptions())
const editingId = computed(() => String(route.params.id || ''))
const isEdit = computed(() => Boolean(editingId.value) && route.path.endsWith('/edit'))
const saving = computed(() => false)

const empty = buildEmptyHandoverForm()
const form = reactive({
  date: dayjs(empty.date),
  shift: empty.shift,
  workCenterId: empty.workCenterId,
  leftovers: empty.leftovers,
  remark: '',
  conditionNote: '',
  alarmNote: '',
  permitNote: '',
  facts: empty.facts,
})

if (isEdit.value) {
  const row = getShiftHandover(editingId.value)
  if (row) {
    form.date = dayjs(row.date)
    form.shift = row.shift
    form.workCenterId = row.workCenterId
    form.leftovers = (row.leftovers || []).map((item) => ({ ...item }))
    form.remark = row.remark || ''
    form.conditionNote = row.conditionNote || ''
    form.alarmNote = row.alarmNote || ''
    form.permitNote = row.permitNote || ''
    form.facts = row.facts || refreshHandoverFacts({ ...form, date: row.date })
  }
}

const leftoverColumns = [
  { title: '事项', key: 'content' },
  { title: '责任人', key: 'owner', width: 140 },
  { title: '期限', key: 'dueText', width: 160 },
  { title: '滚动', key: 'carried', width: 110 },
  { title: '操作', key: 'action', width: 80 },
]

function reloadFacts() {
  if (!form.date || !form.shift || !form.workCenterId) return
  form.facts = refreshHandoverFacts({
    date: dayjs(form.date).format('YYYY-MM-DD'),
    shift: form.shift,
    workCenterId: form.workCenterId,
  })
}

function dateText() {
  return dayjs(form.date).format('YYYY-MM-DD')
}

function onCenterChange() {
  if (!isEdit.value) {
    const next = buildEmptyHandoverForm(form.workCenterId)
    form.leftovers = next.leftovers
  }
  reloadFacts()
}

function addLeftover() {
  form.leftovers.push({
    id: `lo-${Date.now().toString(36)}`,
    content: '',
    owner: '',
    dueText: '',
    status: 'open',
    carriedShifts: 0,
  })
}

function persist() {
  const payload = {
    date: dateText(),
    shift: form.shift,
    workCenterId: form.workCenterId,
    leftovers: form.leftovers,
    remark: form.remark,
    conditionNote: form.conditionNote,
    alarmNote: form.alarmNote,
    permitNote: form.permitNote,
    facts: form.facts,
  }
  return saveShiftHandover(payload, isEdit.value ? editingId.value : '')
}

function handleSave() {
  try {
    persist()
    message.success('保存成功')
    goBack()
  } catch (error) {
    message.warning(error.message || '保存失败')
  }
}

function handleSubmit() {
  try {
    if (!String(form.conditionNote || '').trim()) throw new Error('请填写装置工况，无异常填「无」')
    if (!String(form.alarmNote || '').trim()) throw new Error('请填写报警，无报警填「无」')
    if (!String(form.permitNote || '').trim()) throw new Error('请填写作业许可，无许可填「无」')
    const row = persist()
    submitShiftHandover(row.id)
    message.success('已提交，等待接班确认')
    goBack()
  } catch (error) {
    message.warning(error.message || '提交失败')
  }
}
</script>

<style scoped>
.section-card {
  background: #fff;
  border: 1px solid var(--divider, #e5e6eb);
  border-radius: 8px;
  padding: 12px 16px;
  margin-bottom: 8px;
}
.section-title {
  font-weight: 600;
  margin-bottom: 8px;
}
.section-title-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 8px;
}
.sync-bar {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 8px;
}
.hint {
  color: var(--text-2, #4e5969);
}
</style>
