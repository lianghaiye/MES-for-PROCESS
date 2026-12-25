<template>
  <FormCreateShell page-mode :title="isEdit ? '编辑班组交班' : '新增班组交班'" @cancel="goBack">
    <template #footer>
      <a-button @click="goBack">取消</a-button>
      <a-button :loading="saving" @click="handleSave">暂存</a-button>
      <a-button type="primary" :loading="saving" @click="handleSubmit">交班提交</a-button>
    </template>

    <a-skeleton v-if="loading" active :paragraph="{ rows: 8 }" />
    <template v-else>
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
                  @change="onScopeChange"
                />
              </a-form-item>
            </a-col>
            <a-col :span="8">
              <a-form-item label="班次" required>
                <a-select
                  v-model:value="form.shift"
                  size="small"
                  :options="shiftOptions"
                  @change="onScopeChange"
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
            <a-col :span="8">
              <a-form-item label="应到">
                <a-input-number
                  v-model:value="form.plannedCount"
                  size="small"
                  :min="0"
                  :precision="0"
                  style="width: 100%"
                  addon-after="人"
                />
              </a-form-item>
            </a-col>
            <a-col :span="8">
              <a-form-item label="实到">
                <a-input-number
                  v-model:value="form.actualCount"
                  size="small"
                  :min="0"
                  :precision="0"
                  style="width: 100%"
                  addon-after="人"
                />
              </a-form-item>
            </a-col>
            <a-col :span="24">
              <span class="hint">{{ shiftWindowHint }}</span>
            </a-col>
          </a-row>
        </a-form>
      </div>

      <div class="sync-bar">
        <a-button type="primary" size="small" @click="syncAll">一键同步本班数据</a-button>
        <span class="hint">按工作中心 + 班次时段拉取投料、产出、化验；并刷新现场状态</span>
      </div>

      <DetailSectionCard :title="`投料汇总（合计 ${feedTotalDisplay} 吨）`">
        <template #actions>
          <a-button size="small" @click="syncFeeds">同步投料</a-button>
          <a-button size="small" @click="addManualFeed">补一行</a-button>
        </template>
        <a-table
          :columns="qtyColumns"
          :data-source="form.feedRows"
          :pagination="false"
          size="small"
          row-key="rowKey"
        >
          <template #bodyCell="{ column, record, index }">
            <template v-if="column.key === 'name'">
              <a-input v-model:value="record.name" size="small" />
            </template>
            <template v-else-if="column.key === 'qty'">
              <a-input-number
                v-model:value="record.qty"
                size="small"
                :min="0"
                :precision="3"
                style="width: 100%"
              />
            </template>
            <template v-else-if="column.key === 'source'">
              <a-tag :color="record.source === 'auto' ? 'blue' : 'default'">
                {{ record.source === 'auto' ? '自动' : '手工' }}
              </a-tag>
            </template>
            <template v-else-if="column.key === 'action'">
              <a class="link danger" @click="form.feedRows.splice(index, 1)">移除</a>
            </template>
          </template>
        </a-table>
      </DetailSectionCard>

      <DetailSectionCard :title="`产出汇总（合计 ${outputTotalDisplay}）`">
        <template #actions>
          <a-button size="small" @click="syncOutputs">同步产出</a-button>
          <a-button size="small" @click="addManualOutput">补一行</a-button>
        </template>
        <a-table
          :columns="outputColumns"
          :data-source="form.outputRows"
          :pagination="false"
          size="small"
          row-key="rowKey"
        >
          <template #bodyCell="{ column, record, index }">
            <template v-if="column.key === 'name'">
              <a-input v-model:value="record.name" size="small" />
            </template>
            <template v-else-if="column.key === 'qty'">
              <a-input-number
                v-model:value="record.qty"
                size="small"
                :min="0"
                :precision="3"
                style="width: 100%"
              />
            </template>
            <template v-else-if="column.key === 'source'">
              <a-tag :color="record.source === 'auto' ? 'blue' : 'default'">
                {{ record.source === 'auto' ? '自动' : '手工' }}
              </a-tag>
            </template>
            <template v-else-if="column.key === 'action'">
              <a class="link danger" @click="form.outputRows.splice(index, 1)">移除</a>
            </template>
          </template>
        </a-table>
      </DetailSectionCard>

      <DetailSectionCard :title="`本班化验（${form.assayRows.length} 单）`">
        <template #actions>
          <a-button size="small" @click="syncAssays">同步化验</a-button>
        </template>
        <a-table
          :columns="assayColumns"
          :data-source="form.assayRows"
          :pagination="false"
          size="small"
          row-key="id"
          :locale="{ emptyText: '本班暂无化验单，点同步拉取' }"
        >
          <template #bodyCell="{ column, record }">
            <template v-if="column.key === 'qcNo'">
              <QcDocNoLink :qc-no="record.qcNo" :task-id="record.id" />
            </template>
            <template v-else-if="column.key === 'result'">
              <a-tag v-if="record.qcResult" :color="resultColor(record.qcResult)">
                {{ record.qcResult }}
              </a-tag>
              <span v-else>{{ record.qcStatus || '—' }}</span>
            </template>
          </template>
        </a-table>
      </DetailSectionCard>

      <div class="section-card">
        <div class="section-title">能耗与停时</div>
        <a-form layout="inline" class="horizontal-form">
          <a-row :gutter="[12, 8]" style="width: 100%">
            <a-col :span="8">
              <a-form-item label="用电量">
                <a-input-number
                  v-model:value="form.electricityKwh"
                  size="small"
                  :min="0"
                  :precision="2"
                  style="width: 100%"
                  addon-after="kWh"
                />
              </a-form-item>
            </a-col>
            <a-col :span="8">
              <a-form-item label="蒸汽">
                <a-input-number
                  v-model:value="form.steamTon"
                  size="small"
                  :min="0"
                  :precision="3"
                  style="width: 100%"
                  addon-after="t"
                />
              </a-form-item>
            </a-col>
            <a-col :span="8">
              <a-form-item label="故障停时">
                <a-input-number
                  v-model:value="form.downtimeHours"
                  size="small"
                  :min="0"
                  :precision="2"
                  style="width: 100%"
                  addon-after="h"
                />
              </a-form-item>
            </a-col>
            <a-col :span="24">
              <a-form-item label="停时说明" class="remark-item">
                <a-input v-model:value="form.downtimeReason" size="small" placeholder="选填" />
              </a-form-item>
            </a-col>
          </a-row>
        </a-form>
      </div>

      <div class="section-card">
        <div class="section-title">交接说明</div>
        <a-form layout="inline" class="horizontal-form">
          <a-row :gutter="[12, 8]" style="width: 100%">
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
              <a-form-item label="异常情况" class="remark-item">
                <a-textarea v-model:value="form.textValues.abnormalities" :rows="2" size="small" />
              </a-form-item>
            </a-col>
            <a-col :span="24">
              <a-form-item label="备注" class="remark-item">
                <a-textarea v-model:value="form.textValues.remark" :rows="2" size="small" />
              </a-form-item>
            </a-col>
          </a-row>
        </a-form>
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
    </template>
  </FormCreateShell>
</template>

<script setup>
import { computed, reactive, ref } from 'vue'
import { useRoute } from 'vue-router'
import { message } from 'ant-design-vue'
import dayjs from 'dayjs'
import FormCreateShell from '@/components/FormCreateShell.vue'
import DetailSectionCard from '@/components/DetailSectionCard.vue'
import QcDocNoLink from '@/components/QcDocNoLink.vue'
import { useFormCreatePage } from '@/composables/useFormCreatePage'
import { getWorkCenterSelectOptions } from '@/store/workCenterStore'
import { resolveShiftReportTemplate } from '@/store/shiftReportTemplateStore'
import {
  SHIFT_OPTIONS,
  aggregateAssaysForShift,
  aggregateFeedsForShift,
  aggregateOutputsForShift,
  resolveShiftRange,
  buildEmptyReportForm,
  buildEmptyShiftReportForm,
  getShiftEnergyReport,
  refreshShiftReportFacts,
  saveShiftEnergyReport,
  submitShiftEnergyReport,
} from '@/store/shiftEnergyReportStore'
import ShiftHandoverFactsPanel from './components/ShiftHandoverFactsPanel.vue'

const route = useRoute()
const { goBack } = useFormCreatePage('/shift/reports')
const shiftOptions = SHIFT_OPTIONS
const workCenterOptions = computed(() => getWorkCenterSelectOptions())
const editingId = computed(() => String(route.params.id || ''))
const isEdit = computed(() => Boolean(editingId.value) && route.path.endsWith('/edit'))
const loading = ref(false)
const saving = ref(false)

const emptyReport = buildEmptyReportForm('wc-acid-1')
const emptyHandover = buildEmptyShiftReportForm('wc-acid-1')
const form = reactive({
  ...emptyReport,
  date: dayjs(emptyReport.date),
  leftovers: emptyHandover.leftovers,
  facts: emptyHandover.facts,
  conditionNote: '',
  alarmNote: '',
  permitNote: '',
  textValues: { abnormalities: '', remark: '' },
})

function decorateRows() {
  form.feedRows = (form.feedRows || []).map((row, i) => ({
    ...row,
    rowKey: row.rowKey || `feed-${i}-${row.itemId || row.name}`,
  }))
  form.outputRows = (form.outputRows || []).map((row, i) => ({
    ...row,
    rowKey: row.rowKey || `out-${i}-${row.itemId || row.name}`,
  }))
}

if (isEdit.value) {
  loading.value = true
  const row = getShiftEnergyReport(editingId.value)
  if (row) {
    Object.assign(form, {
      date: dayjs(row.date),
      shift: row.shift,
      workCenterId: row.workCenterId,
      plannedCount: row.plannedCount,
      actualCount: row.actualCount,
      feedRows: JSON.parse(JSON.stringify(row.feedRows || [])),
      outputRows: JSON.parse(JSON.stringify(row.outputRows || [])),
      assayRows: JSON.parse(JSON.stringify(row.assayRows || [])),
      electricityKwh: row.electricityKwh || null,
      steamTon: row.steamTon || null,
      downtimeHours: row.downtimeHours || null,
      downtimeReason: row.downtimeReason || '',
      textValues: {
        abnormalities: row.textValues?.abnormalities ?? row.abnormalities ?? '',
        remark: row.textValues?.remark ?? row.remark ?? '',
      },
      conditionNote: row.conditionNote || '',
      alarmNote: row.alarmNote || '',
      permitNote: row.permitNote || '',
      leftovers: (row.leftovers || []).map((item) => ({ ...item })),
      facts: row.facts || refreshShiftReportFacts({ ...row, date: row.date }),
      templateId: row.templateId,
    })
    decorateRows()
  }
  loading.value = false
} else {
  decorateRows()
  syncAll(false)
}

const shiftWindowHint = computed(() => {
  const tpl = resolveShiftReportTemplate(null)
  if (!form.date || !form.shift) return ''
  const range = resolveShiftRange(form.date, form.shift, tpl)
  return `本班时段 ${range.startText} ~ ${range.endText}`
})
const feedTotalDisplay = computed(() =>
  (form.feedRows || []).reduce((acc, row) => acc + (Number(row.qty) || 0), 0).toFixed(1),
)
const outputTotalDisplay = computed(() =>
  (form.outputRows || []).reduce((acc, row) => acc + (Number(row.qty) || 0), 0).toFixed(1),
)

const qtyColumns = [
  { title: '物料', key: 'name', width: 180 },
  { title: '数量', key: 'qty', width: 120 },
  { title: '单位', dataIndex: 'unit', key: 'unit', width: 70 },
  { title: '来源', key: 'source', width: 80 },
  { title: '操作', key: 'action', width: 70 },
]
const outputColumns = qtyColumns
const assayColumns = [
  { title: '化验单号', dataIndex: 'qcNo', key: 'qcNo', width: 130 },
  { title: '物料', dataIndex: 'itemName', key: 'itemName', width: 120 },
  { title: '类型', dataIndex: 'assayType', key: 'assayType', width: 110 },
  { title: '结论', key: 'result', width: 90 },
  { title: '检验人', dataIndex: 'inspector', key: 'inspector', width: 90 },
  { title: '时间', dataIndex: 'at', key: 'at', width: 130 },
]
const leftoverColumns = [
  { title: '事项', key: 'content' },
  { title: '责任人', key: 'owner', width: 140 },
  { title: '期限', key: 'dueText', width: 160 },
  { title: '滚动', key: 'carried', width: 110 },
  { title: '操作', key: 'action', width: 80 },
]

function resultColor(result) {
  if (String(result).includes('不') || String(result).includes('FAIL')) return 'error'
  if (String(result).includes('合') || String(result).includes('PASS')) return 'success'
  return 'default'
}

function syncOpts() {
  return { templateId: form.templateId, workCenterId: form.workCenterId }
}

function dateText() {
  return dayjs(form.date).format('YYYY-MM-DD')
}

function reloadFacts() {
  form.facts = refreshShiftReportFacts({
    date: dateText(),
    shift: form.shift,
    workCenterId: form.workCenterId,
  })
}

function syncFeeds(showMsg = true) {
  const autoRows = aggregateFeedsForShift(form.date, form.shift, syncOpts())
  const manualKeep = (form.feedRows || []).filter((row) => row.source === 'manual')
  const autoKeys = new Set(autoRows.map((r) => r.itemId || r.name))
  form.feedRows = [...autoRows, ...manualKeep.filter((r) => !autoKeys.has(r.itemId || r.name))].map(
    (row, i) => ({ ...row, rowKey: `feed-${i}-${row.itemId || row.name}` }),
  )
  if (showMsg)
    message.success(autoRows.length ? `投料已同步 ${autoRows.length} 种` : '本班暂无投料过账')
}

function syncOutputs(showMsg = true) {
  const autoRows = aggregateOutputsForShift(form.date, form.shift, syncOpts())
  const manualKeep = (form.outputRows || []).filter((row) => row.source === 'manual')
  const autoKeys = new Set(autoRows.map((r) => `${r.itemId || r.name}::${r.role || ''}`))
  form.outputRows = [
    ...autoRows,
    ...manualKeep.filter((r) => !autoKeys.has(`${r.itemId || r.name}::${r.role || ''}`)),
  ].map((row, i) => ({ ...row, rowKey: `out-${i}-${row.itemId || row.name}` }))
  if (showMsg)
    message.success(autoRows.length ? `产出已同步 ${autoRows.length} 种` : '本班暂无产出过账')
}

function syncAssays(showMsg = true) {
  form.assayRows = aggregateAssaysForShift(form.date, form.shift, syncOpts())
  if (showMsg) {
    message.success(
      form.assayRows.length ? `化验已同步 ${form.assayRows.length} 单` : '本班暂无化验单',
    )
  }
}

function syncAll(showMsg = true) {
  syncFeeds(false)
  syncOutputs(false)
  syncAssays(false)
  reloadFacts()
  if (showMsg) message.success('已同步本班投料、产出、化验和现场状态')
}

function onScopeChange() {
  syncAll(false)
}

function onCenterChange() {
  if (!isEdit.value) {
    const next = buildEmptyShiftReportForm(form.workCenterId)
    form.leftovers = next.leftovers
  }
  syncAll(false)
}

function addManualFeed() {
  form.feedRows.push({
    itemId: '',
    name: '',
    qty: 0,
    unit: 't',
    source: 'manual',
    rowKey: `feed-m-${Date.now()}`,
  })
}

function addManualOutput() {
  form.outputRows.push({
    itemId: '',
    name: '',
    role: '',
    qty: 0,
    unit: 't',
    source: 'manual',
    rowKey: `out-m-${Date.now()}`,
  })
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
  return saveShiftEnergyReport(
    {
      ...form,
      date: dateText(),
      source: 'web',
    },
    isEdit.value ? editingId.value : '',
  )
}

function handleSave() {
  saving.value = true
  try {
    persist()
    message.success('保存成功')
    goBack()
  } catch (error) {
    message.warning(error.message || '保存失败')
  } finally {
    saving.value = false
  }
}

function handleSubmit() {
  saving.value = true
  try {
    if (!String(form.conditionNote || '').trim()) throw new Error('请填写装置工况，无异常填「无」')
    if (!String(form.alarmNote || '').trim()) throw new Error('请填写报警，无报警填「无」')
    if (!String(form.permitNote || '').trim()) throw new Error('请填写作业许可，无许可填「无」')
    const row = persist()
    submitShiftEnergyReport(row.id)
    message.success('已提交，等待接班确认')
    goBack()
  } catch (error) {
    message.warning(error.message || '提交失败')
  } finally {
    saving.value = false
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
