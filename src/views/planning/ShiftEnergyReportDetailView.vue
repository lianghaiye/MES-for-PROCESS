<template>
  <div v-if="doc" class="shift-report-detail-page">
    <div class="detail-page-head">
      <div class="head-left">
        <a-button type="text" size="small" @click="goBack">
          <ArrowLeftOutlined />
        </a-button>
        <span class="order-no">{{ titleText }}</span>
        <a-tag :color="statusColor[doc.status] || 'default'">
          {{ statusLabel[doc.status] || '—' }}
        </a-tag>
      </div>
      <a-space :size="8">
        <a-button
          v-if="doc.status === 'draft' || doc.status === 'rejected'"
          size="small"
          @click="openEdit"
        >
          编辑
        </a-button>
        <a-button
          v-if="doc.status === 'draft' || doc.status === 'rejected'"
          type="primary"
          size="small"
          @click="handleSubmit"
        >
          交班提交
        </a-button>
        <a-button
          v-if="doc.status === 'pending'"
          type="primary"
          size="small"
          @click="handleReceive"
        >
          确认接班
        </a-button>
        <a-button v-if="doc.status === 'pending'" size="small" danger @click="openReject">
          退回
        </a-button>
        <a-button size="small" @click="shareOpen = true">发群</a-button>
        <a-button size="small" @click="goBack">返回列表</a-button>
      </a-space>
    </div>

    <DetailSectionCard title="基本信息">
      <div class="meta-bar">
        <span>填报人：{{ doc.reporter || '—' }}</span>
        <span>交班人：{{ doc.outgoingBy || '—' }}</span>
        <span>交班时间：{{ doc.outgoingAt || '—' }}</span>
        <span>接班人：{{ doc.incomingBy || '—' }}</span>
        <span>接班时间：{{ doc.incomingAt || '—' }}</span>
      </div>
      <div class="info-grid">
        <div class="info-item">
          <span class="field-label">日期：</span>
          <span class="field-value">{{ doc.date || '—' }}</span>
        </div>
        <div class="info-item">
          <span class="field-label">班次：</span>
          <span class="field-value"
            ><a-tag>{{ shiftLabel[doc.shift] || '—' }}</a-tag></span
          >
        </div>
        <div class="info-item">
          <span class="field-label">工作中心：</span>
          <span class="field-value">{{ doc.workCenterName || '—' }}</span>
        </div>
        <div class="info-item">
          <span class="field-label">出勤：</span>
          <span class="field-value"
            >应{{ doc.plannedCount ?? '—' }} / 实{{ doc.actualCount ?? '—' }}</span
          >
        </div>
        <div class="info-item">
          <span class="field-label">用电：</span>
          <span class="field-value">{{ num(doc.electricityKwh, 2) }} kWh</span>
        </div>
        <div class="info-item">
          <span class="field-label">蒸汽：</span>
          <span class="field-value">{{ num(doc.steamTon, 3) }} t</span>
        </div>
        <div class="info-item">
          <span class="field-label">故障停时：</span>
          <span class="field-value">{{ num(doc.downtimeHours, 2) }} h</span>
        </div>
        <div class="info-item info-item--wide">
          <span class="field-label">停时说明：</span>
          <span class="field-value">{{ doc.downtimeReason || '—' }}</span>
        </div>
        <div class="info-item info-item--wide">
          <span class="field-label">装置工况：</span>
          <span class="field-value">{{ doc.conditionNote || '—' }}</span>
        </div>
        <div class="info-item info-item--wide">
          <span class="field-label">报警：</span>
          <span class="field-value">{{ doc.alarmNote || '—' }}</span>
        </div>
        <div class="info-item info-item--wide">
          <span class="field-label">作业许可：</span>
          <span class="field-value">{{ doc.permitNote || '—' }}</span>
        </div>
        <div class="info-item info-item--wide">
          <span class="field-label">异常情况：</span>
          <span class="field-value">{{
            doc.abnormalities || doc.textValues?.abnormalities || '—'
          }}</span>
        </div>
        <div class="info-item info-item--wide">
          <span class="field-label">备注：</span>
          <span class="field-value">{{ doc.remark || doc.textValues?.remark || '—' }}</span>
        </div>
        <div v-if="doc.rejectReason" class="info-item info-item--wide">
          <span class="field-label">退回原因：</span>
          <span class="field-value">{{ doc.rejectReason }}</span>
        </div>
      </div>
    </DetailSectionCard>

    <DetailSectionCard :title="`投料汇总（合计 ${num(doc.feedTotalTon, 3)} 吨）`">
      <a-table
        :columns="qtyColumns"
        :data-source="doc.feedRows || []"
        :pagination="false"
        size="small"
        row-key="name"
        :locale="{ emptyText: '本班没有投料' }"
      />
    </DetailSectionCard>

    <DetailSectionCard :title="`产出汇总（合计 ${num(doc.outputTotalTon, 3)}）`">
      <a-table
        :columns="qtyColumns"
        :data-source="doc.outputRows || []"
        :pagination="false"
        size="small"
        row-key="name"
        :locale="{ emptyText: '本班没有产出' }"
      />
    </DetailSectionCard>

    <DetailSectionCard :title="`本班化验（${(doc.assayRows || []).length} 单）`">
      <a-table
        :columns="assayColumns"
        :data-source="doc.assayRows || []"
        :pagination="false"
        size="small"
        row-key="id"
        :locale="{ emptyText: '本班没有化验单' }"
      >
        <template #bodyCell="{ column, record }">
          <template v-if="column.key === 'qcNo'">
            <QcDocNoLink :qc-no="record.qcNo" :task-id="record.id" />
          </template>
          <template v-else-if="column.key === 'result'">
            <a-tag v-if="record.qcResult">{{ record.qcResult }}</a-tag>
            <span v-else>{{ record.qcStatus || '—' }}</span>
          </template>
        </template>
      </a-table>
    </DetailSectionCard>

    <ShiftHandoverFactsPanel :facts="doc.facts || {}" />

    <DetailSectionCard title="遗留事项">
      <a-table
        :columns="leftoverColumns"
        :data-source="doc.leftovers || []"
        :pagination="false"
        size="small"
        row-key="id"
        :locale="{ emptyText: '没有遗留事项' }"
      >
        <template #bodyCell="{ column, record }">
          <template v-if="column.key === 'status'">
            <a-tag :color="record.status === 'closed' ? 'success' : 'warning'">
              {{ record.status === 'closed' ? '已关闭' : '未关闭' }}
            </a-tag>
          </template>
          <template v-else-if="column.key === 'carried'">
            {{ record.carriedShifts ? `已滚 ${record.carriedShifts} 班` : '—' }}
          </template>
          <template v-else-if="column.key === 'action'">
            <a
              v-if="doc.status === 'received' && record.status !== 'closed'"
              class="link"
              @click="handleCloseLeftover(record)"
            >
              关闭
            </a>
            <span v-else>—</span>
          </template>
        </template>
      </a-table>
    </DetailSectionCard>

    <a-drawer
      v-model:open="shareOpen"
      title="发群预览"
      placement="right"
      :width="520"
      destroy-on-close
    >
      <ShiftReportSharePanel :record="doc" />
    </a-drawer>

    <a-modal
      v-model:open="rejectOpen"
      title="退回班组交班"
      :width="520"
      :mask-closable="false"
      destroy-on-close
      @cancel="rejectOpen = false"
    >
      <div class="modal-basic-card">
        <div class="section-title">基本信息</div>
        <a-form layout="inline" class="horizontal-form">
          <a-row :gutter="[12, 8]" style="width: 100%">
            <a-col :span="24">
              <a-form-item label="退回原因" required class="remark-item">
                <a-textarea
                  v-model:value="rejectReason"
                  :rows="3"
                  size="small"
                  placeholder="记录不全或情况不清时填写"
                />
              </a-form-item>
            </a-col>
          </a-row>
        </a-form>
      </div>
      <template #footer>
        <a-button @click="rejectOpen = false">取消</a-button>
        <a-button type="primary" danger :loading="rejecting" @click="handleReject">退回</a-button>
      </template>
    </a-modal>
  </div>
  <a-empty v-else description="班组交班单不存在" />
</template>

<script setup>
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { Modal, message } from 'ant-design-vue'
import { ArrowLeftOutlined } from '@ant-design/icons-vue'
import DetailSectionCard from '@/components/DetailSectionCard.vue'
import QcDocNoLink from '@/components/QcDocNoLink.vue'
import { useFormCreatePage } from '@/composables/useFormCreatePage'
import { useTabs } from '@/composables/useTabs'
import { openCreateTab } from '@/utils/openCreateTab'
import {
  SHIFT_LABEL,
  SHIFT_REPORT_STATUS_COLOR,
  SHIFT_REPORT_STATUS_LABEL,
  closeShiftReportLeftover,
  getShiftEnergyReport,
  receiveShiftEnergyReport,
  rejectShiftEnergyReport,
  shiftEnergyReportState,
  submitShiftEnergyReport,
} from '@/store/shiftEnergyReportStore'
import ShiftHandoverFactsPanel from './components/ShiftHandoverFactsPanel.vue'
import ShiftReportSharePanel from './components/ShiftReportSharePanel.vue'

const route = useRoute()
const router = useRouter()
const { openTab } = useTabs()
const { goBack } = useFormCreatePage('/shift/reports')
const shiftLabel = SHIFT_LABEL
const statusLabel = SHIFT_REPORT_STATUS_LABEL
const statusColor = SHIFT_REPORT_STATUS_COLOR
const rejectOpen = ref(false)
const rejectReason = ref('')
const rejecting = ref(false)
const shareOpen = ref(false)

const doc = computed(() => {
  void shiftEnergyReportState.reports
  return getShiftEnergyReport(route.params.id)
})

const titleText = computed(() => {
  if (!doc.value) return '班组交班'
  return `${doc.value.date || ''} ${shiftLabel[doc.value.shift] || ''} ${doc.value.workCenterName || ''}`.trim()
})

const qtyColumns = [
  { title: '物料', dataIndex: 'name' },
  { title: '数量', dataIndex: 'qty', align: 'right' },
  { title: '单位', dataIndex: 'unit', width: 80 },
]
const assayColumns = [
  { title: '化验单号', key: 'qcNo', width: 140 },
  { title: '物料', dataIndex: 'itemName' },
  { title: '类型', dataIndex: 'assayType', width: 120 },
  { title: '结论', key: 'result', width: 90 },
]
const leftoverColumns = [
  { title: '事项', dataIndex: 'content' },
  { title: '责任人', dataIndex: 'owner', width: 120 },
  { title: '期限', dataIndex: 'dueText', width: 140 },
  { title: '滚动', key: 'carried', width: 110 },
  { title: '状态', key: 'status', width: 90 },
  { title: '操作', key: 'action', width: 80 },
]

function num(val, digits) {
  const n = Number(val)
  if (!Number.isFinite(n)) return '—'
  return n.toFixed(digits)
}

function openEdit() {
  openCreateTab(router, openTab, {
    path: `/shift/reports/${doc.value.id}/edit`,
    title: `编辑班组交班 ${titleText.value}`.trim(),
  })
}

function handleSubmit() {
  Modal.confirm({
    title: '确认提交班组交班？',
    content: '提交后进入待接班，接班人确认前不能改交接内容。',
    okText: '交班提交',
    cancelText: '取消',
    onOk() {
      try {
        submitShiftEnergyReport(doc.value.id)
        message.success('已提交，等待接班确认')
      } catch (error) {
        message.warning(error.message || '提交失败')
      }
    },
  })
}

function handleReceive() {
  Modal.confirm({
    title: '确认接班？',
    content: '确认后本班责任交给接班班。记录不清请退回。',
    okText: '确认接班',
    cancelText: '取消',
    onOk() {
      try {
        receiveShiftEnergyReport(doc.value.id)
        message.success('已接班')
      } catch (error) {
        message.warning(error.message || '接班失败')
      }
    },
  })
}

function openReject() {
  rejectReason.value = ''
  rejectOpen.value = true
}

function handleReject() {
  rejecting.value = true
  try {
    rejectShiftEnergyReport(doc.value.id, rejectReason.value)
    message.success('已退回')
    rejectOpen.value = false
  } catch (error) {
    message.warning(error.message || '退回失败')
  } finally {
    rejecting.value = false
  }
}

function handleCloseLeftover(record) {
  try {
    closeShiftReportLeftover(doc.value.id, record.id)
    message.success('已关闭')
  } catch (error) {
    message.warning(error.message || '关闭失败')
  }
}
</script>

<style scoped>
.shift-report-detail-page {
  margin: -12px;
  padding: 12px;
  background: var(--page-bg, #f0f2f5);
  min-height: calc(100% + 24px);
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.detail-page-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  background: #fff;
  padding: 8px 12px;
  border-radius: 6px;
}
.head-left {
  display: flex;
  align-items: center;
  gap: 8px;
}
.order-no {
  font-size: var(--fs-page-title, 20px);
  font-weight: 600;
}
.meta-bar {
  display: flex;
  flex-wrap: wrap;
  gap: 16px;
  padding-bottom: 8px;
  margin-bottom: 8px;
  border-bottom: 1px dashed #e8e8e8;
  color: var(--text-2, #4e5969);
}
.info-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px 16px;
}
.info-item {
  display: flex;
  gap: 4px;
}
.info-item--wide {
  grid-column: 1 / -1;
}
.field-label {
  color: var(--text-2, #4e5969);
}
.field-value {
  color: var(--text-1, #1f2329);
}
.section-title {
  font-weight: 600;
  margin-bottom: 8px;
}
</style>
