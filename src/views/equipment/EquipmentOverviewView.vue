<template>
  <div class="eq-page overview-page">
    <div class="page-head">
      <div>
        <h1 class="page-title">设备概览</h1>
        <p class="page-desc">设备状态、今日点检保养任务与维修进展一屏总览</p>
      </div>
      <a-space :size="8">
        <span class="refresh-meta">更新于 {{ refreshedAtText }}</span>
        <a-button size="small" :loading="refreshing" @click="refreshOverview">
          <template #icon><ReloadOutlined /></template>
          刷新
        </a-button>
        <a-button size="small" @click="$router.push('/equipment/schedules')">定时任务配置</a-button>
        <a-button type="primary" size="small" @click="openRepair">发起报修</a-button>
      </a-space>
    </div>

    <!-- KPI 四卡 -->
    <a-row :gutter="[12, 8]">
      <a-col :xs="12" :sm="12" :md="6">
        <div
          class="kpi-card"
          role="button"
          tabindex="0"
          @click="goDevices()"
          @keydown.enter="goDevices()"
        >
          <div class="kpi-label">设备总数</div>
          <div class="kpi-num">{{ o.deviceTotal }}<small>台</small></div>
          <div class="kpi-ft">
            已贴码 <b>{{ o.qrCovered }}</b> 台 · 覆盖率
            {{ o.deviceTotal ? Math.round((o.qrCovered / o.deviceTotal) * 100) : 0 }}%
          </div>
        </div>
      </a-col>
      <a-col :xs="12" :sm="12" :md="6">
        <div
          class="kpi-card accent-teal"
          role="button"
          tabindex="0"
          @click="goDevices(EQUIPMENT_STATUS.IN_USE)"
          @keydown.enter="goDevices(EQUIPMENT_STATUS.IN_USE)"
        >
          <div class="kpi-label">设备完好率</div>
          <div class="kpi-num">{{ o.intactRate }}<small>%</small></div>
          <div class="kpi-ft">
            在用 <b>{{ o.inUse }}</b> · 闲置 <b>{{ o.idle }}</b> · 故障 <b>{{ o.fault || 0 }}</b> ·
            维修 <b>{{ o.repairing }}</b>
          </div>
        </div>
      </a-col>
      <a-col :xs="12" :sm="12" :md="6">
        <div
          class="kpi-card accent-amber"
          role="button"
          tabindex="0"
          @click="goTodayTasks"
          @keydown.enter="goTodayTasks"
        >
          <div class="kpi-label">今日任务</div>
          <div class="kpi-num">{{ o.todayTaskTotal }}<small>项</small></div>
          <div class="kpi-ft">
            已完成 <b>{{ o.todayTaskDone }}</b> 项 · 待执行 <b>{{ o.todayTaskPending }}</b> 项
          </div>
        </div>
      </a-col>
      <a-col :xs="12" :sm="12" :md="6">
        <div
          class="kpi-card accent-red"
          role="button"
          tabindex="0"
          @click="goOpenRepairs"
          @keydown.enter="goOpenRepairs"
        >
          <div class="kpi-label">待处理报修</div>
          <div class="kpi-num">{{ o.openRepairCount }}<small>单</small></div>
          <div class="kpi-ft">
            待派工 <b>{{ o.pendingRepair }}</b> 单 · 未关闭合计
            <b>{{ o.openRepairCount }}</b>
          </div>
        </div>
      </a-col>
    </a-row>

    <a-row :gutter="[12, 8]" class="main-grid">
      <a-col :xs="24" :lg="14" class="col-stack">
        <div class="panel-card">
          <div class="panel-head">
            <span>今日任务执行进度</span>
            <span class="sub">计划日 {{ todayText }}</span>
          </div>
          <div class="panel-body">
            <div
              class="progress-row"
              role="button"
              tabindex="0"
              @click="goInspToday"
              @keydown.enter="goInspToday"
            >
              <div class="nm">点检任务</div>
              <template v-if="o.inspTotal">
                <a-progress
                  :percent="pct(o.inspDone, o.inspTotal)"
                  :show-info="false"
                  size="small"
                  stroke-color="#1677ff"
                />
                <div class="vl">{{ o.inspDone }} / {{ o.inspTotal }}</div>
              </template>
              <div v-else class="vl empty-pct">暂无</div>
            </div>
            <div
              class="progress-row"
              role="button"
              tabindex="0"
              @click="goPatrolToday"
              @keydown.enter="goPatrolToday"
            >
              <div class="nm">巡检任务</div>
              <template v-if="o.patrolTotal">
                <a-progress
                  :percent="pct(o.patrolDone, o.patrolTotal)"
                  :show-info="false"
                  size="small"
                  stroke-color="#722ed1"
                />
                <div class="vl">{{ o.patrolDone }} / {{ o.patrolTotal }}</div>
              </template>
              <div v-else class="vl empty-pct">暂无</div>
            </div>
            <div
              class="progress-row"
              role="button"
              tabindex="0"
              @click="goMaintainToday"
              @keydown.enter="goMaintainToday"
            >
              <div class="nm">保养任务</div>
              <template v-if="o.maintainTotal">
                <a-progress
                  :percent="pct(o.maintainDone, o.maintainTotal)"
                  :show-info="false"
                  size="small"
                  stroke-color="#0d9488"
                />
                <div class="vl">{{ o.maintainDone }} / {{ o.maintainTotal }}</div>
              </template>
              <div v-else class="vl empty-pct">暂无</div>
            </div>
            <div
              class="progress-row"
              role="button"
              tabindex="0"
              @click="goRepairToday"
              @keydown.enter="goRepairToday"
            >
              <div class="nm">维修任务</div>
              <template v-if="o.repairTotal">
                <a-progress
                  :percent="pct(o.repairDone, o.repairTotal)"
                  :show-info="false"
                  size="small"
                  stroke-color="#dc2626"
                />
                <div class="vl">{{ o.repairDone }} / {{ o.repairTotal }}</div>
              </template>
              <div v-else class="vl empty-pct">暂无</div>
            </div>
            <div
              class="progress-row"
              role="button"
              tabindex="0"
              @click="goOpenRepairs"
              @keydown.enter="goOpenRepairs"
            >
              <div class="nm">异常闭环</div>
              <template v-if="o.loopTotal">
                <a-progress
                  :percent="pct(o.loopDone, o.loopTotal)"
                  :show-info="false"
                  size="small"
                  stroke-color="#d97706"
                />
                <div class="vl">{{ o.loopDone }} / {{ o.loopTotal }}</div>
              </template>
              <div v-else class="vl empty-pct">暂无</div>
            </div>
          </div>
        </div>

        <div class="panel-card">
          <div class="panel-head">
            <span>待处理报修</span>
            <a-button type="link" size="small" @click="goOpenRepairs">全部记录 ›</a-button>
          </div>
          <div class="panel-body list-body">
            <div v-if="!o.openRepairs.length" class="empty">暂无待处理报修</div>
            <div
              v-for="r in o.openRepairs"
              :key="r.id"
              class="list-item is-clickable"
              role="button"
              tabindex="0"
              @click="goRepairDetail(r)"
              @keydown.enter="goRepairDetail(r)"
            >
              <div class="ico"><FlagOutlined /></div>
              <div class="tt">
                <b>{{ r.deviceName }} · {{ faultShort(r) }}</b>
                <span>{{ r.orderNo }} · {{ r.reporter }} {{ formatTime(r.reportedAt) }}</span>
              </div>
              <a-tag :color="repairColor(r.status)" size="small">{{ r.status }}</a-tag>
            </div>
          </div>
        </div>
      </a-col>

      <a-col :xs="24" :lg="10" class="col-stack">
        <div class="panel-card">
          <div class="panel-head"><span>设备状态分布</span></div>
          <div class="panel-body donut-wrap">
            <div class="donut" :style="{ background: donutBg }">
              <div class="donut-c">
                <b>{{ o.intactRate }}%</b>
                <span>完好率</span>
              </div>
            </div>
            <div class="legend">
              <div
                class="is-clickable"
                role="button"
                tabindex="0"
                @click="goDevices(EQUIPMENT_STATUS.IN_USE)"
                @keydown.enter="goDevices(EQUIPMENT_STATUS.IN_USE)"
              >
                <i style="background: #16a34a" />在用 <b>{{ o.inUse }}</b>
              </div>
              <div
                class="is-clickable"
                role="button"
                tabindex="0"
                @click="goDevices(EQUIPMENT_STATUS.IDLE)"
                @keydown.enter="goDevices(EQUIPMENT_STATUS.IDLE)"
              >
                <i style="background: #f59e0b" />闲置 <b>{{ o.idle }}</b>
              </div>
              <div
                class="is-clickable"
                role="button"
                tabindex="0"
                @click="goDevices(EQUIPMENT_STATUS.FAULT)"
                @keydown.enter="goDevices(EQUIPMENT_STATUS.FAULT)"
              >
                <i style="background: #a855f7" />故障 <b>{{ o.fault || 0 }}</b>
              </div>
              <div
                class="is-clickable"
                role="button"
                tabindex="0"
                @click="goDevices(EQUIPMENT_STATUS.REPAIRING)"
                @keydown.enter="goDevices(EQUIPMENT_STATUS.REPAIRING)"
              >
                <i style="background: #dc2626" />维修 <b>{{ o.repairing }}</b>
              </div>
            </div>
          </div>
        </div>

        <div class="panel-card impact-card">
          <div class="panel-head">
            <span>影响生产异常</span>
            <a-button type="link" size="small" @click="goTodayTasks">点检任务 ›</a-button>
          </div>
          <div class="panel-body list-body">
            <div v-if="!(o.impactProductionAlerts || []).length" class="empty">
              暂无影响生产的异常
            </div>
            <div
              v-for="row in o.impactProductionAlerts || []"
              :key="row.id"
              class="list-item impact-item is-clickable"
              role="button"
              tabindex="0"
              @click="goCheckOrder(row)"
              @keydown.enter="goCheckOrder(row)"
            >
              <div class="ico danger"><ExclamationOutlined /></div>
              <div class="tt">
                <b>{{ row.deviceName || row.deviceCode }} · {{ row.orderNo }}</b>
                <span>{{ row.planDate }} · {{ row.assignText || '—' }}</span>
              </div>
              <a-tag color="error" size="small">影响生产</a-tag>
            </div>
          </div>
        </div>

        <div class="panel-card">
          <div class="panel-head">
            <span>最近扫码动态</span>
            <span class="sub">小程序 / 执行回写</span>
          </div>
          <div class="panel-body list-body">
            <div v-if="!o.recentActivities.length" class="empty">
              暂无动态，执行点检/保养后会出现
            </div>
            <div
              v-for="(a, i) in o.recentActivities"
              :key="i"
              class="list-item is-clickable"
              role="button"
              tabindex="0"
              @click="goActivity(a)"
              @keydown.enter="goActivity(a)"
            >
              <div class="avatar">{{ (a.who || '?').slice(0, 1) }}</div>
              <div class="tt">
                <b>{{ a.text }}</b>
                <span>{{ a.who }} · {{ formatTime(a.time) }}</span>
              </div>
              <a-tag :color="a.tagColor" size="small">{{ a.tag }}</a-tag>
            </div>
          </div>
        </div>
      </a-col>
    </a-row>

    <RepairFormModal v-model:open="repairOpen" @saved="onRepairSaved" />
  </div>
</template>

<script setup>
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import dayjs from 'dayjs'
import { ExclamationOutlined, FlagOutlined, ReloadOutlined } from '@ant-design/icons-vue'
import { EQUIPMENT_STATUS, REPAIR_STATUS } from '@/mock/equipmentSeed'
import { EQUIPMENT_PLAN_BIZ_SCOPE } from '@/mock/equipmentPlanTemplate'
import { equipmentState, getEquipmentOverview } from '@/store/equipmentStore'
import { useTabs } from '@/composables/useTabs'
import RepairFormModal from './components/RepairFormModal.vue'

const router = useRouter()
const { openTab } = useTabs()
const repairOpen = ref(false)
const refreshTick = ref(0)
const refreshing = ref(false)
const refreshedAt = ref(dayjs())

const todayText = dayjs().format('YYYY-MM-DD')

const o = computed(() => {
  void refreshTick.value
  void equipmentState.devices.length
  void equipmentState.inspectionTasks.length
  void equipmentState.maintainOrders.length
  void equipmentState.repairOrders.length
  return getEquipmentOverview()
})

const refreshedAtText = computed(() => refreshedAt.value.format('MM-DD HH:mm'))

/** 环形图：在用绿 / 闲置黄 / 故障紫 / 维修红 */
const donutBg = computed(() => {
  const fault = o.value.fault || 0
  const total = Math.max(o.value.inUse + o.value.idle + fault + o.value.repairing, 1)
  const p1 = (o.value.inUse / total) * 100
  const p2 = p1 + (o.value.idle / total) * 100
  const p3 = p2 + (fault / total) * 100
  return `conic-gradient(#16a34a 0 ${p1}%, #f59e0b ${p1}% ${p2}%, #a855f7 ${p2}% ${p3}%, #dc2626 ${p3}% 100%)`
})

function pct(done, total) {
  if (!total) return 0
  return Math.min(100, Math.round((done / total) * 100))
}

function formatTime(t) {
  if (!t) return '—'
  return dayjs(t).isValid() ? dayjs(t).format('MM-DD HH:mm') : String(t)
}

function faultShort(r) {
  const s = String(r.faultDesc || r.source || '故障').trim()
  return s.length > 12 ? `${s.slice(0, 12)}…` : s
}

function repairColor(status) {
  if (status === REPAIR_STATUS.PENDING) return 'error'
  if (status === REPAIR_STATUS.DOING) return 'warning'
  if (status === REPAIR_STATUS.ACCEPT) return 'processing'
  return 'default'
}

function refreshOverview() {
  refreshing.value = true
  refreshTick.value += 1
  refreshedAt.value = dayjs()
  window.setTimeout(() => {
    refreshing.value = false
  }, 200)
}

function goDevices(status) {
  const query = status ? { status } : {}
  const path = '/equipment/devices'
  openTab(path, '设备台账')
  router.push({ path, query })
}

function goTodayTasks() {
  goInspToday()
}

function goInspToday() {
  const path = '/equipment/inspection-tasks'
  openTab(path, '点检任务')
  router.push({ path, query: { planDate: todayText } })
}

function goPatrolToday() {
  const path = '/equipment/patrol-tasks'
  openTab(path, '巡检任务')
  router.push({ path, query: { planDate: todayText } })
}

function goMaintainToday() {
  const path = '/equipment/maintain-orders'
  openTab(path, '保养工单')
  router.push({ path, query: { planDate: todayText } })
}

function goRepairToday() {
  const path = '/equipment/repair-orders'
  openTab(path, '维修工单')
  router.push({ path })
}

function goOpenRepairs() {
  const path = '/equipment/repair-orders'
  openTab(path, '维修工单')
  router.push({ path, query: { open: '1' } })
}

function goRepairDetail(r) {
  if (!r?.id) return
  const path = `/equipment/repair-orders/${r.id}`
  openTab(path, `维修详情 ${r.orderNo || ''}`.trim())
  router.push(path)
}

function goCheckOrder(row) {
  if (!row?.orderId) return
  const isPatrol = row.bizScope === EQUIPMENT_PLAN_BIZ_SCOPE.PATROL
  const path = isPatrol
    ? `/equipment/patrol-tasks/${row.orderId}`
    : `/equipment/inspection-tasks/${row.orderId}`
  openTab(path, `${isPatrol ? '巡检' : '点检'} ${row.orderNo || ''}`.trim())
  router.push(path)
}

function goMaintainOrder(row) {
  if (!row?.orderId) return
  const path = `/equipment/maintain-orders/${row.orderId}`
  openTab(path, `保养 ${row.orderNo || ''}`.trim())
  router.push(path)
}

function goActivity(a) {
  if (!a) return
  if (a.linkKind === 'repair' && a.repairId) {
    goRepairDetail({ id: a.repairId, orderNo: '' })
    return
  }
  if (a.linkKind === 'maintain' && a.orderId) {
    goMaintainOrder(a)
    return
  }
  if (a.linkKind === 'check' && a.orderId) {
    goCheckOrder(a)
  }
}

function openRepair() {
  repairOpen.value = true
}

function onRepairSaved() {
  repairOpen.value = false
  refreshOverview()
  router.push('/equipment/repair-orders')
}
</script>

<style lang="less" scoped>
@import './equipment-page.less';

.page-head {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 0;
}
.page-title {
  margin: 0;
  font-size: 20px;
  font-weight: 600;
  color: var(--text-1, #1f2329);
}
.page-desc {
  margin: 4px 0 0;
  font-size: 14px;
  color: var(--text-2, #4e5969);
}
.refresh-meta {
  font-size: 12px;
  color: var(--text-3, #86909c);
}

.kpi-card {
  background: var(--card-bg, #fff);
  border: 1px solid var(--divider, #e5e6eb);
  border-radius: 8px;
  padding: 16px 20px;
  cursor: pointer;
  transition:
    box-shadow 0.15s,
    transform 0.15s;
  height: 100%;
  &:hover {
    box-shadow: 0 2px 8px rgba(0, 0, 0, 0.06);
    transform: translateY(-1px);
  }
  &:focus-visible {
    outline: 2px solid #1677ff;
    outline-offset: 2px;
  }
}
.kpi-label {
  font-size: 12px;
  color: var(--text-3, #86909c);
}
.kpi-num {
  font-size: 20px;
  font-weight: 600;
  margin-top: 6px;
  line-height: 1.15;
  color: var(--text-1, #1f2329);
  small {
    font-size: 13px;
    font-weight: 500;
    color: var(--text-3, #86909c);
    margin-left: 4px;
  }
}
.kpi-ft {
  margin-top: 6px;
  font-size: 12px;
  color: var(--text-3, #86909c);
  b {
    color: var(--text-2, #4e5969);
    font-weight: 600;
  }
}
.accent-teal .kpi-num {
  color: #0f766e;
}
.accent-amber .kpi-num {
  color: #b45309;
}
.accent-red .kpi-num {
  color: #dc2626;
}

.main-grid {
  margin-top: 0;
}
.col-stack {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.panel-card {
  background: var(--card-bg, #fff);
  border: 1px solid var(--divider, #e5e6eb);
  border-radius: 8px;
}
.panel-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px 16px;
  border-bottom: 1px solid var(--divider, #e5e6eb);
  font-size: 14px;
  font-weight: 600;
  color: var(--text-1, #1f2329);
  .sub {
    font-size: 12px;
    font-weight: 400;
    color: var(--text-3, #86909c);
  }
}
.panel-body {
  padding: 14px 16px;
}
.list-body {
  padding: 4px 16px 12px;
  max-height: 280px;
  overflow-y: auto;
}

.progress-row {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 12px;
  cursor: pointer;
  border-radius: 6px;
  padding: 2px 0;
  &:hover .nm {
    color: #1677ff;
  }
  .nm {
    width: 72px;
    flex: 0 0 72px;
    font-size: 13px;
    color: var(--text-2, #4e5969);
  }
  :deep(.ant-progress) {
    flex: 1;
    margin: 0;
  }
  .vl {
    width: 56px;
    flex: 0 0 56px;
    text-align: right;
    font-size: 12px;
    color: var(--text-3, #86909c);
  }
  .empty-pct {
    flex: 1;
    width: auto;
    text-align: left;
    padding-left: 4px;
  }
}

.list-item {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 0;
  border-bottom: 1px dashed var(--divider, #e5e6eb);
  &:last-child {
    border-bottom: 0;
  }
  &.is-clickable {
    cursor: pointer;
    border-radius: 6px;
    &:hover {
      background: #f7f8fa;
    }
  }
  .ico,
  .avatar {
    width: 28px;
    height: 28px;
    border-radius: 8px;
    background: #e6f4ff;
    color: #1677ff;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 12px;
    font-weight: 600;
    flex: 0 0 28px;
  }
  .ico.danger {
    background: #fff1f0;
    color: #cf1322;
  }
  .tt {
    flex: 1;
    min-width: 0;
    line-height: 1.35;
    b {
      display: block;
      font-size: 13px;
      color: var(--text-1, #1f2329);
      font-weight: 600;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    span {
      font-size: 12px;
      color: var(--text-3, #86909c);
    }
  }
}
.empty {
  padding: 16px 0;
  text-align: center;
  color: var(--text-3, #86909c);
  font-size: 13px;
}

.donut-wrap {
  display: flex;
  gap: 20px;
  align-items: center;
}
.donut {
  width: 118px;
  height: 118px;
  border-radius: 50%;
  position: relative;
  flex: 0 0 118px;
  &:after {
    content: '';
    position: absolute;
    inset: 16px;
    background: #fff;
    border-radius: 50%;
  }
}
.donut-c {
  position: absolute;
  inset: 0;
  z-index: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  b {
    font-size: 20px;
    font-weight: 700;
    line-height: 1;
  }
  span {
    font-size: 11px;
    color: var(--text-3, #86909c);
    margin-top: 4px;
  }
}
.legend {
  display: flex;
  flex-direction: column;
  gap: 10px;
  font-size: 13px;
  color: var(--text-2, #4e5969);
  flex: 1;
  div {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .is-clickable {
    cursor: pointer;
    border-radius: 4px;
    padding: 2px 4px;
    margin: -2px -4px;
    &:hover {
      background: #f7f8fa;
    }
  }
  i {
    width: 8px;
    height: 8px;
    border-radius: 2px;
    display: block;
  }
  b {
    margin-left: auto;
    font-weight: 600;
    color: var(--text-1, #1f2329);
    min-width: 24px;
    text-align: right;
  }
}
</style>
