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
              <a-tag v-if="record.category">{{ record.category }}</a-tag>
            </div>
            <a-space :size="8">
              <a-button size="small" @click="openQr">二维码</a-button>
              <a-button type="primary" size="small" @click="openEdit">编辑</a-button>
              <a-button size="small" @click="handleBack">返回列表</a-button>
            </a-space>
          </div>
        </div>

        <div class="tab-body">
          <DetailSectionCard title="基本信息">
            <DetailInfoGrid :meta-items="metaItems" :fields="basicFields" flush />
          </DetailSectionCard>
        </div>
      </template>
    </a-spin>

    <DeviceFormModal v-model:open="editOpen" :record="record" @saved="onSaved" />
    <DeviceQrModal v-model:open="qrOpen" :device="record" />
  </div>
</template>

<script>
export default { name: 'EquipmentDeviceDetailView' }
</script>

<script setup>
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ArrowLeftOutlined } from '@ant-design/icons-vue'
import DetailSectionCard from '@/components/DetailSectionCard.vue'
import DetailInfoGrid from '@/views/product-process/components/DetailInfoGrid.vue'
import { useTabs } from '@/composables/useTabs'
import { EQUIPMENT_STATUS } from '@/mock/equipmentSeed'
import { getDeviceById } from '@/store/equipmentStore'
import DeviceFormModal from './components/DeviceFormModal.vue'
import DeviceQrModal from './components/DeviceQrModal.vue'

const LIST_PATH = '/equipment/devices'
const route = useRoute()
const router = useRouter()
const { closeTab } = useTabs()

const loading = ref(false)
const record = ref(null)
const editOpen = ref(false)
const qrOpen = ref(false)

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
    { key: 'workshop', label: '所属工作中心', value: display(row.workshop) },
    { key: 'location', label: '安装位置', value: display(row.location) },
    { key: 'status', label: '设备状态', value: display(row.status) },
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

function openEdit() {
  if (!record.value?.id) return
  editOpen.value = true
}

function openQr() {
  if (!record.value?.id) return
  qrOpen.value = true
}

function onSaved() {
  loadRecord()
}

onMounted(loadRecord)
watch(
  () => route.params.id,
  () => loadRecord(),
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
