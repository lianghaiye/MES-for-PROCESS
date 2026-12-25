<template>
  <div class="handover-facts">
    <DetailSectionCard v-if="showReportSummary" title="本班班报摘要">
      <div v-if="facts.reportSummary?.filled" class="info-grid">
        <div class="info-item">
          <span class="field-label">投料合计：</span>
          <span class="field-value">{{ num(facts.reportSummary.feedTotalTon, 3) }}</span>
        </div>
        <div class="info-item">
          <span class="field-label">产出合计：</span>
          <span class="field-value">{{ num(facts.reportSummary.outputTotalTon, 3) }}</span>
        </div>
        <div class="info-item">
          <span class="field-label">用电：</span>
          <span class="field-value">{{ num(facts.reportSummary.electricityKwh, 2) }} kWh</span>
        </div>
        <div class="info-item">
          <span class="field-label">蒸汽：</span>
          <span class="field-value">{{ num(facts.reportSummary.steamTon, 3) }} t</span>
        </div>
        <div class="info-item">
          <span class="field-label">故障停时：</span>
          <span class="field-value">{{ num(facts.reportSummary.downtimeHours, 2) }} h</span>
        </div>
        <div class="info-item">
          <span class="field-label">填报人：</span>
          <span class="field-value">{{ facts.reportSummary.reporter || '—' }}</span>
        </div>
        <div class="info-item info-item--wide">
          <span class="field-label">停时说明：</span>
          <span class="field-value">{{ facts.reportSummary.downtimeReason || '—' }}</span>
        </div>
      </div>
      <div v-else class="empty-hint">本班尚未填报班组交班，交接班仍可提交。</div>
    </DetailSectionCard>

    <DetailSectionCard :title="`执行中批次 (${(facts.runningOrders || []).length})`">
      <a-table
        :columns="orderColumns"
        :data-source="facts.runningOrders || []"
        :pagination="false"
        size="small"
        row-key="id"
        :locale="{ emptyText: '当前没有执行中批次' }"
      />
    </DetailSectionCard>

    <DetailSectionCard :title="`待质检化验 (${(facts.pendingQc || []).length})`">
      <a-table
        :columns="qcColumns"
        :data-source="facts.pendingQc || []"
        :pagination="false"
        size="small"
        row-key="id"
        :locale="{ emptyText: '当前没有待质检化验' }"
      >
        <template #bodyCell="{ column, record }">
          <template v-if="column.key === 'qcNo'">
            <QcDocNoLink :qc-no="record.qcNo" :task-id="record.id" />
          </template>
          <template v-else-if="column.key === 'qcStatus'">
            <a-tag>{{ record.qcStatus || '—' }}</a-tag>
          </template>
        </template>
      </a-table>
    </DetailSectionCard>

    <DetailSectionCard :title="`过程参数 (${(facts.processParams || []).length})`">
      <a-table
        :columns="paramColumns"
        :data-source="facts.processParams || []"
        :pagination="false"
        size="small"
        row-key="key"
        :locale="{ emptyText: '当前没有过程参数记录' }"
      >
        <template #bodyCell="{ column, record }">
          <template v-if="column.key === 'value'">
            {{ record.value ?? '—' }} {{ record.unit || '' }}
          </template>
          <template v-else-if="column.key === 'over'">
            <a-tag :color="record.over ? 'error' : 'success'">
              {{ record.over ? '超限' : '正常' }}
            </a-tag>
          </template>
        </template>
      </a-table>
    </DetailSectionCard>

    <DetailSectionCard :title="`罐体液位 (${(facts.tankLevels || []).length})`">
      <a-table
        :columns="tankColumns"
        :data-source="facts.tankLevels || []"
        :pagination="false"
        size="small"
        row-key="id"
        :locale="{ emptyText: '当前没有储罐或料仓' }"
      >
        <template #bodyCell="{ column, record }">
          <template v-if="column.key === 'level'">
            {{ record.level ?? '—' }} / {{ record.capacity ?? '—' }} {{ record.unit || '' }}
          </template>
        </template>
      </a-table>
    </DetailSectionCard>

    <DetailSectionCard :title="`点检巡检异常 (${(facts.checkIssues || []).length})`">
      <a-table
        :columns="checkColumns"
        :data-source="facts.checkIssues || []"
        :pagination="false"
        size="small"
        row-key="id"
        :locale="{ emptyText: '当前没有未关闭的点检或巡检异常' }"
      >
        <template #bodyCell="{ column, record }">
          <template v-if="column.key === 'conclusion'">
            <a-tag color="warning">{{ record.conclusion || '—' }}</a-tag>
          </template>
        </template>
      </a-table>
    </DetailSectionCard>

    <DetailSectionCard :title="`待处置产出 (${(facts.pendingOutputs || []).length})`">
      <a-table
        :columns="outputColumns"
        :data-source="facts.pendingOutputs || []"
        :pagination="false"
        size="small"
        row-key="key"
        :locale="{ emptyText: '当前没有待处置产出' }"
      >
        <template #bodyCell="{ column, record }">
          <template v-if="column.key === 'status'">
            <a-tag>{{ record.statusLabel || '—' }}</a-tag>
          </template>
          <template v-else-if="column.key === 'qty'">
            {{ record.qty ?? '—' }} {{ record.unit || '' }}
          </template>
        </template>
      </a-table>
    </DetailSectionCard>
  </div>
</template>

<script setup>
import DetailSectionCard from '@/components/DetailSectionCard.vue'
import QcDocNoLink from '@/components/QcDocNoLink.vue'

defineProps({
  facts: { type: Object, default: () => ({}) },
  showReportSummary: { type: Boolean, default: false },
})

const orderColumns = [
  { title: '批次号', dataIndex: 'batchNo' },
  { title: '产品', dataIndex: 'productName' },
  { title: '当前步骤', dataIndex: 'currentStep' },
]
const qcColumns = [
  { title: '化验单号', key: 'qcNo', width: 140 },
  { title: '物料', dataIndex: 'itemName' },
  { title: '类型', dataIndex: 'assayType', width: 140 },
  { title: '状态', key: 'qcStatus', width: 100 },
]
const outputColumns = [
  { title: '批次号', dataIndex: 'batchNo', width: 160 },
  { title: '物料', dataIndex: 'itemName' },
  { title: '状态', key: 'status', width: 120 },
  { title: '数量', key: 'qty', width: 120, align: 'right' },
]
const paramColumns = [
  { title: '批次号', dataIndex: 'batchNo', width: 150 },
  { title: '步骤', dataIndex: 'stepName', width: 120 },
  { title: '参数', dataIndex: 'name' },
  { title: '实测', key: 'value', width: 120 },
  { title: '判定', key: 'over', width: 80 },
]
const tankColumns = [
  { title: '位置', dataIndex: 'name' },
  { title: '类型', dataIndex: 'kind', width: 80 },
  { title: '液位 / 罐容', key: 'level', width: 180, align: 'right' },
]
const checkColumns = [
  { title: '类型', dataIndex: 'kind', width: 80 },
  { title: '任务号', dataIndex: 'orderNo', width: 140 },
  { title: '设备', dataIndex: 'deviceName' },
  { title: '结论', key: 'conclusion', width: 140 },
]

function num(val, digits) {
  const n = Number(val)
  if (!Number.isFinite(n)) return '—'
  return n.toFixed(digits)
}
</script>

<style scoped>
.handover-facts {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.info-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px 16px;
}
.info-item {
  display: flex;
  gap: 4px;
  min-width: 0;
}
.info-item--wide {
  grid-column: 1 / -1;
}
.field-label {
  color: var(--text-2, #4e5969);
  flex-shrink: 0;
}
.field-value {
  color: var(--text-1, #1f2329);
}
.empty-hint {
  color: var(--text-2, #4e5969);
}
</style>
