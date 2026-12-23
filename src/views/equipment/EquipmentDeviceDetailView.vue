<template>
  <div class="eq-device-detail-page">
    <a-spin :spinning="loading">
      <a-empty v-if="!loading && !record" description="设备不存在或已删除" />
      <template v-else-if="record">
        <div class="detail-sticky-bar">
          <div class="page-header">
            <div class="header-left">
              <a-button type="text" size="small" @click="handleBack">
                <ArrowLeftOutlined />
              </a-button>
              <span class="order-no">{{ record.code || '—' }}</span>
              <span v-if="record.name" class="device-name">{{ record.name }}</span>
              <a-tag :color="statusColor(record.status)">{{ record.status || '—' }}</a-tag>
              <a-tag v-if="record.archived" color="warning">已归档</a-tag>
              <a-tag v-if="record.category">{{ record.category }}</a-tag>
            </div>
            <a-space :size="8">
              <a-button size="small" @click="openQr">二维码</a-button>
              <a-button v-if="!record.archived" size="small" @click="confirmArchive">归档</a-button>
              <a-button v-else size="small" @click="confirmUnarchive">取消归档</a-button>
              <a-button v-if="!record.archived" type="primary" size="small" @click="openEdit">
                编辑
              </a-button>
              <a-button size="small" @click="handleBack">返回列表</a-button>
            </a-space>
          </div>
          <div class="detail-tabs-wrap">
            <a-tabs
              v-model:active-key="activeTab"
              class="detail-tabs detail-tabs-pill detail-tabs-pill--nav-only"
            >
              <a-tab-pane key="basic" tab="基本信息" />
              <a-tab-pane key="auxiliary" :tab="`辅助设备 (${auxiliaryRows.length})`" />
              <a-tab-pane key="maintain" :tab="`保养记录 (${maintainRows.length})`" />
              <a-tab-pane key="repair" :tab="`维修记录 (${repairRows.length})`" />
              <a-tab-pane key="logs" :tab="`操作日志 (${operationLogCount})`" />
            </a-tabs>
          </div>
        </div>

        <div class="tab-body">
          <template v-if="activeTab === 'basic'">
            <DetailSectionCard title="基本信息">
              <DetailInfoGrid :meta-items="metaItems" :fields="basicFields" flush />
            </DetailSectionCard>
            <DetailSectionCard v-if="parentRows.length" title="所属主设备">
              <a-table
                :columns="parentColumns"
                :data-source="parentRows"
                row-key="id"
                size="small"
                :pagination="false"
                :locale="{ emptyText: '暂无所属主设备' }"
              >
                <template #bodyCell="{ column, record: row, index }">
                  <template v-if="column.key === 'index'">{{ index + 1 }}</template>
                  <template v-else-if="column.key === 'code'">
                    <a-button type="link" size="small" class="link-code" @click="openDevice(row)">
                      {{ row.code || '—' }}
                    </a-button>
                  </template>
                  <template v-else-if="column.key === 'status'">
                    <a-tag :color="statusColor(row.status)">{{ row.status || '—' }}</a-tag>
                    <a-tag v-if="row.archived" color="warning">已归档</a-tag>
                  </template>
                  <template v-else>{{ display(row[column.dataIndex]) }}</template>
                </template>
              </a-table>
            </DetailSectionCard>
          </template>
          <DetailSectionCard v-else-if="activeTab === 'auxiliary'" title="辅助设备">
            <a-table
              :columns="auxiliaryColumns"
              :data-source="auxiliaryRows"
              row-key="id"
              size="small"
              :pagination="false"
              :scroll="{ x: 960 }"
              :locale="{ emptyText: '暂无辅助设备' }"
            >
              <template #bodyCell="{ column, record: row, index }">
                <template v-if="column.key === 'index'">{{ index + 1 }}</template>
                <template v-else-if="column.key === 'code'">
                  <a-button type="link" size="small" class="link-code" @click="openDevice(row)">
                    {{ row.code || '—' }}
                  </a-button>
                </template>
                <template v-else-if="column.key === 'status'">
                  <a-tag :color="statusColor(row.status)">{{ row.status || '—' }}</a-tag>
                  <a-tag v-if="row.archived" color="warning">已归档</a-tag>
                </template>
                <template v-else>{{ display(row[column.dataIndex]) }}</template>
              </template>
            </a-table>
          </DetailSectionCard>
          <EquipmentOperationLogCard
            v-else-if="activeTab === 'logs'"
            :record="record"
            title="操作日志"
          />

          <DetailSectionCard v-else-if="activeTab === 'maintain'" title="保养记录">
            <a-table
              :columns="maintainColumns"
              :data-source="maintainRows"
              row-key="id"
              size="small"
              :pagination="false"
              :scroll="{ x: 1280 }"
              :locale="{ emptyText: '暂无保养记录' }"
            >
              <template #bodyCell="{ column, record: row, index }">
                <template v-if="column.key === 'index'">{{ index + 1 }}</template>
                <template v-else-if="column.key === 'orderStatus'">
                  <a-tag :color="orderStatusColor(row.orderStatus)">
                    {{ displayEquipmentOrderStatus(row.orderStatus) }}
                  </a-tag>
                </template>
                <template v-else-if="column.key === 'orderNo'">
                  <a-button type="link" size="small" class="link-code" @click="openMaintain(row)">
                    {{ row.orderNo || '—' }}
                  </a-button>
                </template>
                <template v-else-if="column.key === 'lineStatus'">
                  <a-tag v-if="row.lineStatus" :color="lineStatusColor(row.lineStatus)">
                    {{ displayMaintainLineStatus(row.lineStatus) }}
                  </a-tag>
                  <span v-else>—</span>
                </template>
                <template v-else-if="column.key === 'conclusion'">
                  <a-tag
                    v-if="maintainConclusion(row)"
                    :color="conclusionColor(maintainConclusion(row))"
                  >
                    {{ maintainConclusion(row) }}
                  </a-tag>
                  <span v-else>—</span>
                </template>
                <template v-else-if="column.key === 'repairOrderNo'">
                  <a-button
                    v-if="row.repairOrderId"
                    type="link"
                    size="small"
                    class="link-code"
                    @click="openRepairById(row.repairOrderId, row.repairOrderNo)"
                  >
                    {{ row.repairOrderNo }}
                  </a-button>
                  <span v-else>—</span>
                </template>
                <template v-else>{{ display(row[column.dataIndex]) }}</template>
              </template>
            </a-table>
          </DetailSectionCard>

          <DetailSectionCard v-else-if="activeTab === 'repair'" title="维修记录">
            <a-table
              :columns="repairColumns"
              :data-source="repairRows"
              row-key="id"
              size="small"
              :pagination="false"
              :scroll="{ x: 1200 }"
              :locale="{ emptyText: '暂无维修记录' }"
            >
              <template #bodyCell="{ column, record: row, index }">
                <template v-if="column.key === 'index'">{{ index + 1 }}</template>
                <template v-else-if="column.key === 'status'">
                  <a-tag :color="repairStatusColor(row.status)">{{ row.status || '—' }}</a-tag>
                </template>
                <template v-else-if="column.key === 'orderNo'">
                  <a-button type="link" size="small" class="link-code" @click="openRepair(row)">
                    {{ row.orderNo || '—' }}
                  </a-button>
                </template>
                <template v-else>{{ display(row[column.dataIndex]) }}</template>
              </template>
            </a-table>
          </DetailSectionCard>
        </div>
      </template>
    </a-spin>

    <DeviceQrModal v-model:open="qrOpen" :device="record" />
  </div>
</template>

<script>
export default { name: 'EquipmentDeviceDetailView' }
</script>

<script setup>
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { Modal, message } from 'ant-design-vue'
import { ArrowLeftOutlined } from '@ant-design/icons-vue'
import DetailSectionCard from '@/components/DetailSectionCard.vue'
import DetailInfoGrid from '@/views/product-process/components/DetailInfoGrid.vue'
import { useTabs } from '@/composables/useTabs'
import { openCreateTab } from '@/utils/openCreateTab'
import {
  EQUIPMENT_ORDER_STATUS,
  EQUIPMENT_STATUS,
  MAINTAIN_ORDER_STATUS,
  REPAIR_STATUS,
  displayEquipmentOrderStatus,
  displayMaintainLineStatus,
} from '@/mock/equipmentSeed'
import {
  archiveDevice,
  equipmentState,
  getDeviceById,
  listAuxiliaryDevices,
  listMaintainOrderLines,
  listParentDevices,
  listRepairOrders,
  resolveMaintainLineConclusion,
  unarchiveDevice,
} from '@/store/equipmentStore'
import { itemLabel } from '@/store/processFormulaStore'
import { formatWorkCenterLabel } from '@/store/workCenterStore'
import DeviceQrModal from './components/DeviceQrModal.vue'
import EquipmentOperationLogCard from './components/EquipmentOperationLogCard.vue'
import { ensureEquipmentTemplateOperationLogs } from '@/utils/equipmentTemplateOperationLog'

const LIST_PATH = '/equipment/devices'
const route = useRoute()
const router = useRouter()
const { openTab, closeTab } = useTabs()

const loading = ref(false)
const record = ref(null)
const qrOpen = ref(false)
const activeTab = ref('basic')
const operationLogCount = computed(() => ensureEquipmentTemplateOperationLogs(record.value).length)

const auxiliaryColumns = [
  { title: '序号', key: 'index', width: 64, align: 'center' },
  { title: '设备编码', key: 'code', width: 140 },
  { title: '设备名称', dataIndex: 'name', width: 160, ellipsis: true },
  { title: '设备类型', dataIndex: 'category', width: 110 },
  { title: '规格型号', dataIndex: 'model', width: 120 },
  { title: '安装位置', dataIndex: 'location', width: 120 },
  { title: '状态', key: 'status', width: 140 },
]

const parentColumns = [
  { title: '序号', key: 'index', width: 64, align: 'center' },
  { title: '设备编码', key: 'code', width: 140 },
  { title: '设备名称', dataIndex: 'name', ellipsis: true },
  { title: '设备类型', dataIndex: 'category', width: 110 },
  { title: '状态', key: 'status', width: 140 },
]

const maintainColumns = [
  { title: '序号', key: 'index', width: 64, align: 'center' },
  { title: '工单状态', key: 'orderStatus', width: 100 },
  { title: '任务单号', key: 'orderNo', width: 150 },
  { title: '计划日期', dataIndex: 'planDate', width: 110 },
  { title: '派工', dataIndex: 'assignText', width: 110, ellipsis: true },
  { title: '执行状态', key: 'lineStatus', width: 96 },
  { title: '保养结论', key: 'conclusion', width: 96 },
  { title: '保养类型', dataIndex: 'maintainType', width: 100 },
  { title: '方案', dataIndex: 'planName', width: 140, ellipsis: true },
  { title: '执行时间', dataIndex: 'executedAt', width: 160 },
  { title: '维修工单号', key: 'repairOrderNo', width: 150 },
]

const repairColumns = [
  { title: '序号', key: 'index', width: 64, align: 'center' },
  { title: '状态', key: 'status', width: 90 },
  { title: '维修单号', key: 'orderNo', width: 150 },
  { title: '来源类型', dataIndex: 'source', width: 100 },
  { title: '来源单号', dataIndex: 'sourceOrderNo', width: 150 },
  { title: '故障描述', dataIndex: 'faultDesc', width: 220, ellipsis: true },
  { title: '处理结果', dataIndex: 'result', width: 180, ellipsis: true },
  { title: '维修人', dataIndex: 'handler', width: 90 },
  { title: '维修时间', dataIndex: 'finishedAt', width: 160 },
  { title: '报修人', dataIndex: 'reporter', width: 90 },
  { title: '报修时间', dataIndex: 'reportedAt', width: 160 },
]

const auxiliaryRows = computed(() => {
  const id = record.value?.id
  if (!id) return []
  void equipmentState.devices.length
  return listAuxiliaryDevices(id)
})

const parentRows = computed(() => {
  const id = record.value?.id
  if (!id) return []
  void equipmentState.devices.length
  return listParentDevices(id)
})

const maintainRows = computed(() => {
  const id = record.value?.id
  if (!id) return []
  void equipmentState.maintainOrders.length
  return listMaintainOrderLines()
    .filter((row) => row.deviceId === id)
    .sort((a, b) =>
      String(b.planDate || b.createdAt || '').localeCompare(
        String(a.planDate || a.createdAt || ''),
      ),
    )
})

const repairRows = computed(() => {
  const id = record.value?.id
  if (!id) return []
  void equipmentState.repairOrders.length
  return listRepairOrders({}).filter(
    (row) => row.deviceId === id || (row.lines || []).some((line) => line.deviceId === id),
  )
})

const metaItems = computed(() => {
  const row = record.value
  if (!row) return []
  return [
    { key: 'creator', label: '创建人', value: display(row.creator) },
    { key: 'createdAt', label: '创建时间', value: display(row.createdAt) },
    { key: 'updater', label: '更新人', value: display(row.updater) },
    { key: 'updatedAt', label: '更新时间', value: display(row.updatedAt) },
  ]
})

const basicFields = computed(() => {
  const row = record.value
  if (!row) return []
  return [
    { key: 'code', label: '设备编码', value: display(row.code) },
    { key: 'name', label: '设备名称', value: display(row.name) },
    { key: 'category', label: '设备类别', value: display(row.category) },
    { key: 'serialNo', label: '设备序列号', value: display(row.serialNo) },
    { key: 'model', label: '规格型号', value: display(row.model) },
    {
      key: 'workCenterId',
      label: '所属工作中心',
      value: display(formatWorkCenterLabel(row.workCenterId) || row.workshop),
    },
    { key: 'location', label: '安装位置', value: display(row.location) },
    { key: 'status', label: '设备状态', value: display(row.status) },
    {
      key: 'asStockLocation',
      label: '库存存放点',
      value: row.asStockLocation ? '是' : '否',
    },
    {
      key: 'handoffTank',
      label: '中间罐',
      value: row.handoffTank ? '是' : '否',
    },
    {
      key: 'handoffItemId',
      label: '罐内物料',
      value: row.handoffTank ? display(itemLabel(row.handoffItemId)) : '—',
    },
    { key: 'responsible', label: '责任人', value: display(row.responsible) },
    { key: 'manufacturer', label: '生产厂家', value: display(row.manufacturer) },
    { key: 'installDate', label: '投用日期', value: display(row.installDate) },
    { key: 'remark', label: '备注', value: display(row.remark), fullRow: true },
  ]
})

function display(v) {
  return v != null && String(v).trim() !== '' ? String(v) : '—'
}

function statusColor(status) {
  if (status === EQUIPMENT_STATUS.IN_USE) return 'success'
  if (status === EQUIPMENT_STATUS.REPAIRING) return 'error'
  if (status === EQUIPMENT_STATUS.FAULT) return 'magenta'
  if (status === EQUIPMENT_STATUS.IDLE) return 'warning'
  return 'default'
}

function orderStatusColor(status) {
  const label = displayEquipmentOrderStatus(status)
  if (label === EQUIPMENT_ORDER_STATUS.VOIDED) return 'default'
  if (label === EQUIPMENT_ORDER_STATUS.DONE) return 'success'
  if (label === EQUIPMENT_ORDER_STATUS.ABNORMAL) return 'error'
  if (label === EQUIPMENT_ORDER_STATUS.PARTIAL) return 'warning'
  return 'processing'
}

function lineStatusColor(status) {
  const shown = displayMaintainLineStatus(status)
  if (shown === MAINTAIN_ORDER_STATUS.VOIDED) return 'default'
  if (shown === MAINTAIN_ORDER_STATUS.DONE) return 'success'
  if (status === MAINTAIN_ORDER_STATUS.OVERDUE) return 'warning'
  return 'processing'
}

function maintainConclusion(row) {
  return resolveMaintainLineConclusion(row)
}

function conclusionColor(text) {
  if (text === '保养完成' || text === '已完成') return 'success'
  if (String(text || '').startsWith('异常')) return 'error'
  return 'default'
}

function repairStatusColor(status) {
  if (status === REPAIR_STATUS.CLOSED) return 'success'
  if (status === REPAIR_STATUS.PENDING) return 'warning'
  if (status === REPAIR_STATUS.DOING) return 'processing'
  if (status === REPAIR_STATUS.ACCEPT) return 'blue'
  return 'default'
}

function openDevice(row) {
  if (!row?.id) return
  const path = `/equipment/devices/${row.id}`
  openTab(path, `设备 ${row.code || row.name || ''}`.trim())
  router.push(path)
}

function openMaintain(row) {
  if (!row?.orderId) return
  const path = `/equipment/maintain-orders/${row.orderId}`
  openTab(path, `保养详情 ${row.orderNo || ''}`.trim())
  router.push(path)
}

function openRepair(row) {
  openRepairById(row?.id, row?.orderNo)
}

function openRepairById(id, orderNo) {
  if (!id) return
  const path = `/equipment/repair-orders/${id}`
  openTab(path, `维修详情 ${orderNo || ''}`.trim())
  router.push(path)
}

function loadRecord() {
  loading.value = true
  try {
    const id = String(route.params.id || '').trim()
    record.value = id ? getDeviceById(id) : null
  } finally {
    loading.value = false
  }
}

function handleBack() {
  closeTab?.(route.fullPath)
  router.push(LIST_PATH)
}

function confirmArchive() {
  const current = record.value
  if (!current?.id) return
  Modal.confirm({
    title: '归档',
    content: `确定归档「${current.code || ''} ${current.name || ''}」吗？归档后不能用于新的点检、保养、维修和工艺选设备。已有任务仍保留。`,
    okText: '归档',
    cancelText: '取消',
    onOk() {
      const res = archiveDevice(current.id)
      if (!res.ok) {
        message.warning(res.message)
        return
      }
      message.success('已归档')
      loadRecord()
    },
  })
}

function confirmUnarchive() {
  const current = record.value
  if (!current?.id) return
  Modal.confirm({
    title: '取消归档',
    content: `确定取消归档「${current.code || ''} ${current.name || ''}」吗？取消后可再次选用。`,
    okText: '取消归档',
    cancelText: '取消',
    onOk() {
      const res = unarchiveDevice(current.id)
      if (!res.ok) {
        message.warning(res.message)
        return
      }
      message.success('已取消归档')
      loadRecord()
    },
  })
}

function openEdit() {
  if (!record.value?.id) return
  if (record.value.archived) {
    message.warning('已归档的设备不可编辑，请先取消归档')
    return
  }
  openCreateTab(router, openTab, {
    path: `/equipment/devices/${record.value.id}/edit`,
    title: `编辑设备 ${record.value.code || record.value.name || ''}`.trim(),
  })
}

function openQr() {
  if (!record.value?.id) return
  qrOpen.value = true
}

onMounted(loadRecord)
watch(
  () => route.params.id,
  () => {
    activeTab.value = 'basic'
    loadRecord()
  },
)
</script>

<style lang="less" scoped>
.eq-device-detail-page {
  margin: -12px;
  padding: 12px;
  height: calc(var(--vh-z, 100vh) - 112px);
  max-height: calc(var(--vh-z, 100vh) - 112px);
  min-height: 0;
  background: var(--page-bg, #f0f2f5);
  display: flex;
  flex-direction: column;
  overflow: hidden;
  box-sizing: border-box;

  :deep(.ant-spin-nested-loading),
  :deep(.ant-spin-container) {
    flex: 1;
    min-height: 0;
    height: 100%;
    display: flex;
    flex-direction: column;
  }
}

.detail-sticky-bar {
  flex-shrink: 0;
  position: sticky;
  top: 0;
  z-index: 30;
  background: var(--page-bg, #f0f2f5);
}

.page-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  height: 48px;
  min-height: 48px;
  padding: 0 16px;
  box-sizing: border-box;
  background: #fff;
  border-bottom: 1px solid #f0f0f0;
}

.header-left {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.order-no {
  font-size: 16px;
  font-weight: 600;
  color: rgba(0, 0, 0, 0.88);
}

.device-name {
  font-size: 14px;
  color: rgba(0, 0, 0, 0.65);
}

.link-code {
  padding: 0;
  height: auto;
}

.tab-body {
  flex: 1;
  min-height: 0;
  padding: 8px 12px 16px;
  overflow: auto;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
</style>
