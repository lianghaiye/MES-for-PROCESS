<template>
  <div class="eq-page miniapp-page">
    <div class="filter-card tip">
      PC 演示壳：模拟小程序扫码识别设备后查看待办。真机扫码需对接小程序；深链接格式见台账二维码。
    </div>

    <div class="phone-wrap">
      <div class="phone">
        <div class="phone-screen">
          <div class="p-status">
            <span>9:41</span>
            <span>MES 设备</span>
          </div>

          <template v-if="screen === 'home'">
            <div class="p-head">
              <div class="t">扫码执行</div>
              <div class="s">点检 / 保养 / 报修</div>
            </div>
            <div class="p-body">
              <div class="scan-card" @click="startScan">
                <div class="scan-title">点击模拟扫码</div>
                <div class="scan-sub">将对准设备铭牌二维码</div>
              </div>
              <div class="p-sec">或手动选设备</div>
              <a-select
                v-model:value="manualCode"
                size="small"
                show-search
                placeholder="选择设备编码"
                :options="deviceOptions"
                style="width: 100%"
                @change="onManualPick"
              />
            </div>
          </template>

          <template v-else-if="screen === 'device' && current">
            <div class="p-head">
              <div class="t">{{ current.name }}</div>
              <div class="s">{{ current.code }} · {{ current.location || '—' }}</div>
            </div>
            <div class="p-body">
              <div class="p-card">
                <div class="p-sec">设备状态</div>
                <a-tag :color="statusColor(current.status)">{{ current.status }}</a-tag>
              </div>
              <div class="p-card">
                <div class="p-sec">今日待点检</div>
                <div v-if="pendingTasks.length">
                  <div v-for="t in pendingTasks" :key="t.id" class="p-task">
                    <div>
                      <b>{{ t.standardName }}</b>
                      <div class="sub">{{ t.orderNo || t.taskNo }}</div>
                    </div>
                    <a-button type="link" size="small" @click="goTask(t)">去执行</a-button>
                  </div>
                </div>
                <div v-else class="muted">暂无待执行点检</div>
              </div>
              <div class="p-card">
                <div class="p-sec">待保养</div>
                <div v-if="pendingMaintain.length">
                  <div v-for="o in pendingMaintain" :key="o.id" class="p-task">
                    <div>
                      <b>{{ o.maintainType }}</b>
                      <div class="sub">{{ o.orderNo }} · 计划 {{ o.planDate }}</div>
                    </div>
                    <a-button type="link" size="small" @click="goMaintain(o)">去执行</a-button>
                  </div>
                </div>
                <div v-else class="muted">暂无待保养</div>
              </div>
              <a-button block size="small" danger @click="goRepair">报修</a-button>
            </div>
            <div class="p-foot">
              <a-button block size="small" @click="screen = 'home'">返回扫码</a-button>
            </div>
          </template>
        </div>
      </div>

      <div class="side-hint table-card">
        <div class="section-head">演示说明</div>
        <ul>
          <li>「模拟扫码」默认识别台账第一台在用设备。</li>
          <li>也可下拉选择设备编码进入待办。</li>
          <li>「去执行」跳转 PC 点检任务 / 保养工单列表（Mock 闭环）。</li>
        </ul>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import { message } from 'ant-design-vue'
import {
  EQUIPMENT_STATUS,
  INSPECTION_TASK_STATUS,
  MAINTAIN_ORDER_STATUS,
} from '@/mock/equipmentSeed'
import {
  equipmentState,
  listDevices,
  listCheckOrderLines,
  listMaintainOrderLines,
} from '@/store/equipmentStore'

const router = useRouter()
const screen = ref('home')
const current = ref(null)
const manualCode = ref(undefined)

const deviceOptions = computed(() =>
  listDevices({}).map((d) => ({ label: `${d.code} ${d.name}`, value: d.code })),
)

const pendingTasks = computed(() => {
  if (!current.value) return []
  return listCheckOrderLines().filter(
    (t) => t.deviceId === current.value.id && t.status === INSPECTION_TASK_STATUS.PENDING,
  )
})

const pendingMaintain = computed(() => {
  if (!current.value) return []
  return listMaintainOrderLines().filter(
    (o) => o.deviceId === current.value.id && o.status === MAINTAIN_ORDER_STATUS.PENDING,
  )
})

function statusColor(status) {
  if (status === EQUIPMENT_STATUS.IN_USE) return 'success'
  if (status === EQUIPMENT_STATUS.REPAIRING) return 'error'
  if (status === EQUIPMENT_STATUS.FAULT) return 'magenta'
  if (status === EQUIPMENT_STATUS.IDLE) return 'warning'
  return 'default'
}

function openDevice(device) {
  current.value = device
  screen.value = 'device'
}

function startScan() {
  const d =
    equipmentState.devices.find((x) => x.status === EQUIPMENT_STATUS.IN_USE) ||
    equipmentState.devices[0]
  if (!d) {
    message.warning('暂无设备')
    return
  }
  openDevice(d)
  message.success(`已识别 ${d.code}`)
}

function onManualPick(code) {
  const d = equipmentState.devices.find((x) => x.code === code)
  if (d) openDevice(d)
}

function goTask() {
  router.push('/equipment/inspection-tasks')
}
function goMaintain() {
  router.push('/equipment/maintain-orders')
}
function goRepair() {
  router.push('/equipment/repair-orders')
}
</script>

<style lang="less" scoped>
@import './equipment-page.less';

.tip {
  font-size: 13px;
  color: #4e5969;
}
.phone-wrap {
  display: flex;
  gap: 24px;
  align-items: flex-start;
  flex-wrap: wrap;
}
.phone {
  width: 340px;
  background: #0a1020;
  border-radius: 28px;
  padding: 10px;
  box-shadow: 0 12px 32px rgba(0, 0, 0, 0.18);
}
.phone-screen {
  height: 620px;
  border-radius: 22px;
  background: #f5f7fb;
  overflow: hidden;
  display: flex;
  flex-direction: column;
}
.p-status {
  height: 32px;
  background: #1677ff;
  color: #fff;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 14px;
  font-size: 11px;
}
.p-head {
  background: linear-gradient(160deg, #1677ff, #0958d9);
  color: #fff;
  padding: 12px 16px 16px;
  .t {
    font-size: 16px;
    font-weight: 600;
  }
  .s {
    font-size: 12px;
    opacity: 0.85;
    margin-top: 2px;
  }
}
.p-body {
  flex: 1;
  overflow: auto;
  padding: 12px;
}
.p-foot {
  padding: 10px 12px 14px;
  background: #fff;
  border-top: 1px solid #f0f0f0;
}
.scan-card {
  background: #132a54;
  color: #fff;
  border-radius: 12px;
  padding: 28px 16px;
  text-align: center;
  cursor: pointer;
  margin-bottom: 12px;
  .scan-title {
    font-weight: 600;
  }
  .scan-sub {
    font-size: 12px;
    opacity: 0.75;
    margin-top: 6px;
  }
}
.p-sec {
  font-size: 12px;
  color: #8b95a7;
  margin-bottom: 8px;
}
.p-card {
  background: #fff;
  border-radius: 10px;
  padding: 12px;
  margin-bottom: 10px;
  box-shadow: 0 1px 4px rgba(0, 0, 0, 0.04);
}
.p-task {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 8px 0;
  border-bottom: 1px dashed #f0f0f0;
  &:last-child {
    border-bottom: 0;
  }
  b {
    font-size: 13px;
  }
  .sub {
    font-size: 11px;
    color: #8b95a7;
  }
}
.muted {
  font-size: 12px;
  color: #8b95a7;
}
.side-hint {
  max-width: 360px;
  ul {
    margin: 0;
    padding-left: 18px;
    color: #4e5969;
    font-size: 13px;
    line-height: 1.7;
  }
}
.section-head {
  font-weight: 600;
  margin-bottom: 8px;
}
</style>
