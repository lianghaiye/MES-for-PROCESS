<template>
  <div class="eq-spare-detail-page">
    <a-spin :spinning="loading">
      <a-empty v-if="!loading && !record" description="备件不存在或已删除" />
      <template v-else-if="record">
        <div class="detail-sticky-bar">
          <div class="page-header">
            <div class="header-left">
              <a-button type="text" size="small" @click="handleBack">
                <ArrowLeftOutlined />
              </a-button>
              <span class="order-no">{{ record.code || '—' }}</span>
              <span v-if="record.name" class="spare-name">{{ record.name }}</span>
              <a-tag :color="record.status === '启用' ? 'success' : 'default'">
                {{ record.status || '—' }}
              </a-tag>
              <a-tag v-if="record.archived" color="warning">已归档</a-tag>
            </div>
            <a-space :size="8">
              <a-button size="small" @click="goStockDetail">查看库存明细</a-button>
              <a-button size="small" @click="goConsumption">备件消耗情况</a-button>
              <a-button v-if="!record.archived" size="small" @click="confirmArchive">归档</a-button>
              <a-button v-else size="small" @click="confirmUnarchive">取消归档</a-button>
              <a-button v-if="!record.archived" type="primary" size="small" @click="handleEdit">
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
              <a-tab-pane key="logs" :tab="`操作日志 (${operationLogCount})`" />
            </a-tabs>
          </div>
        </div>

        <div class="tab-body">
          <template v-if="activeTab === 'basic'">
            <DetailSectionCard title="基本信息">
              <DetailInfoGrid :meta-items="metaItems" :fields="basicFields" flush />
            </DetailSectionCard>

            <DetailSectionCard title="采购">
              <DetailInfoGrid :fields="purchaseFields" flush />
              <a-table
                class="detail-sub-table"
                :columns="supplierColumns"
                :data-source="purchaseSuppliers"
                row-key="id"
                size="small"
                bordered
                :pagination="false"
                :locale="{ emptyText: '暂无供应商' }"
              >
                <template #bodyCell="{ column, record: row }">
                  <template v-if="column.key === 'unitPriceInclTax'">
                    {{
                      displayMoney(
                        calcPurchasePriceInclTax(row.unitPriceExTax, record.inputTaxRate),
                      )
                    }}
                  </template>
                  <template v-else>
                    {{ display(row[column.dataIndex] ?? row[column.key]) }}
                  </template>
                </template>
              </a-table>
            </DetailSectionCard>

            <DetailSectionCard title="库存信息">
              <DetailInfoGrid :fields="stockFields" flush />
            </DetailSectionCard>

            <DetailSectionCard title="预警信息">
              <DetailInfoGrid :fields="alertFields" flush />
            </DetailSectionCard>
          </template>
          <EquipmentOperationLogCard v-else :record="record" title="操作日志" />
        </div>
      </template>
    </a-spin>
  </div>
</template>

<script>
export default { name: 'EquipmentSparePartDetailView' }
</script>

<script setup>
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { Modal, message } from 'ant-design-vue'
import { ArrowLeftOutlined } from '@ant-design/icons-vue'
import DetailSectionCard from '@/components/DetailSectionCard.vue'
import DetailInfoGrid from '@/views/product-process/components/DetailInfoGrid.vue'
import EquipmentOperationLogCard from '@/views/equipment/components/EquipmentOperationLogCard.vue'
import { openCreateTab } from '@/utils/openCreateTab'
import { useTabs } from '@/composables/useTabs'
import {
  archiveEquipmentSparePart,
  getEquipmentSparePartById,
  unarchiveEquipmentSparePart,
} from '@/store/equipmentSparePartStore'
import { calcPurchasePriceInclTax } from '@/utils/purchaseSuppliers'
import { listSpareConsumptionSummary } from '@/utils/spareConsumptionQuery'
import { ensureEquipmentTemplateOperationLogs } from '@/utils/equipmentTemplateOperationLog'

const LIST_PATH = '/equipment/spare-parts'
const route = useRoute()
const router = useRouter()
const { openTab, closeTab } = useTabs()

const loading = ref(false)
const activeTab = ref('basic')
const operationLogCount = computed(() => ensureEquipmentTemplateOperationLogs(record.value).length)
const record = ref(null)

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
    { key: 'code', label: '备件编码', value: display(row.code) },
    { key: 'name', label: '备件名称', value: display(row.name) },
    { key: 'category', label: '备件类型', value: display(row.category) },
    { key: 'spec', label: '规格型号', value: display(row.spec) },
    { key: 'material', label: '材质', value: display(row.material) },
    { key: 'unit', label: '单位', value: display(row.unit) },
    {
      key: 'defaultWarehouse',
      label: '默认仓库',
      value: display(row.defaultWarehouseName),
    },
    { key: 'remark', label: '备注', value: display(row.remark), fullRow: true },
  ]
})

const purchaseFields = computed(() => {
  const row = record.value
  if (!row) return []
  return [
    {
      key: 'inputTaxRate',
      label: '进项税',
      value: row.inputTaxRate != null && row.inputTaxRate !== '' ? `${row.inputTaxRate}%` : '—',
    },
  ]
})

const purchaseSuppliers = computed(() =>
  Array.isArray(record.value?.purchaseSuppliers) ? record.value.purchaseSuppliers : [],
)

const supplierColumns = [
  { title: '供应商', dataIndex: 'supplierName', key: 'supplierName', width: 180 },
  { title: '供应商类型', dataIndex: 'supplierType', key: 'supplierType', width: 140 },
  { title: '采购单价（不含税）', dataIndex: 'unitPriceExTax', key: 'unitPriceExTax', width: 140 },
  { title: '采购单价（含税）', key: 'unitPriceInclTax', width: 130, align: 'right' },
  { title: '币种', dataIndex: 'currency', key: 'currency', width: 100 },
  { title: '供货期(天)', dataIndex: 'leadTimeDays', key: 'leadTimeDays', width: 110 },
]

const alertFields = computed(() => {
  const row = record.value
  if (!row) return []
  const enabled = !!row.stockAlertEnabled
  return [
    { key: 'stockAlertEnabled', label: '库存预警', value: enabled ? '开启' : '关闭' },
    {
      key: 'maxStockQty',
      label: '最高库存',
      value: enabled ? displayQty(row.maxStockQty) : '—',
    },
    {
      key: 'minStockQty',
      label: '最低库存',
      value: enabled ? displayQty(row.minStockQty != null ? row.minStockQty : row.safeQty) : '—',
    },
  ]
})

function display(v) {
  return v != null && String(v).trim() !== '' ? String(v) : '—'
}

function displayQty(v) {
  if (v == null || v === '' || Number.isNaN(Number(v))) return '—'
  return String(v)
}

function displayMoney(v) {
  if (v == null || v === '' || Number.isNaN(Number(v))) return '—'
  return Number(v).toFixed(2)
}

const stockFields = computed(() => {
  const row = record.value
  if (!row) return []
  const hit = listSpareConsumptionSummary().find((item) => item.id === row.id)
  return [
    {
      key: 'warehouse',
      label: '默认仓库',
      value: display(hit?.warehouse || row.defaultWarehouseName),
    },
    { key: 'onHand', label: '仓库现存量', value: displayQty(hit?.onHand ?? 0) },
    { key: 'spareTotal', label: '备仓合计', value: displayQty(hit?.spareTotal ?? 0) },
    { key: 'issuedQty', label: '已申领出库', value: displayQty(hit?.issuedQty ?? 0) },
    { key: 'pendingQty', label: '申领待出库', value: displayQty(hit?.pendingQty ?? 0) },
    { key: 'repairQty', label: '维修登记消耗', value: displayQty(hit?.repairQty ?? 0) },
  ]
})

function goStockDetail() {
  const row = record.value
  if (!row) return
  const query = new URLSearchParams({
    itemCode: row.code || '',
    warehouse: row.defaultWarehouseName || '备件仓',
  })
  const path = `/inventory/stock-detail?${query.toString()}`
  openTab(path, '库存明细')
  router.push(path)
}

function goConsumption() {
  const row = record.value
  if (!row?.code) return
  const path = `/equipment/spare-consumption?keyword=${encodeURIComponent(row.code)}`
  openTab(path, '备件消耗情况')
  router.push(path)
}

function loadRecord() {
  if (route.name !== 'equipment-spare-parts-detail') return
  loading.value = true
  try {
    const id = String(route.params.id || '').trim()
    record.value = id ? getEquipmentSparePartById(id) : null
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
    content: `确定归档「${current.code || ''} ${current.name || ''}」吗？归档后不能再被申领或选用。已有申领和出库记录仍保留。`,
    okText: '归档',
    cancelText: '取消',
    onOk() {
      const res = archiveEquipmentSparePart(current.id)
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
      const res = unarchiveEquipmentSparePart(current.id)
      if (!res.ok) {
        message.warning(res.message)
        return
      }
      message.success('已取消归档')
      loadRecord()
    },
  })
}

function handleEdit() {
  if (!record.value?.id) return
  if (record.value.archived) {
    message.warning('已归档的备件不可编辑，请先取消归档')
    return
  }
  openCreateTab(router, openTab, {
    path: `/equipment/spare-parts/${record.value.id}/edit`,
    title: `编辑备件 ${record.value.code || record.value.name || ''}`.trim(),
  })
}

onMounted(loadRecord)
watch(
  () => [route.name, route.params.id],
  () => loadRecord(),
)
</script>

<style lang="less" scoped>
.eq-spare-detail-page {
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

.spare-name {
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

.detail-sub-table {
  margin-top: 12px;
}
</style>
