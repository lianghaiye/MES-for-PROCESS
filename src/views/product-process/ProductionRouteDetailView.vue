<template>
  <div class="production-route-detail-page">
    <template v-if="record">
      <div class="detail-sticky-bar">
        <div class="page-header">
          <div class="header-left">
            <a-button type="text" size="small" class="back-btn" @click="goBack">
              <ArrowLeftOutlined />
            </a-button>
            <span class="order-no">{{ record.name }}</span>
            <a-tag :color="productionRouteStatusColor(record.status)">
              {{ productionRouteStatusLabel(record.status) }}
            </a-tag>
            <span class="sub-code">{{ record.code }}</span>
          </div>
          <a-space class="header-actions" :size="8">
            <a-button
              v-if="record.status !== 'archived'"
              type="primary"
              size="small"
              @click="openEdit"
            >
              编辑
            </a-button>
            <a-button v-if="record.status !== 'archived'" size="small" @click="confirmArchive">
              归档
            </a-button>
            <a-button v-else size="small" @click="confirmUnarchive">取消归档</a-button>
            <a-button size="small" @click="goBack">返回列表</a-button>
          </a-space>
        </div>

        <div class="detail-tabs-wrap">
          <a-tabs
            v-model:active-key="activeTab"
            class="detail-tabs detail-tabs-pill detail-tabs-pill--nav-only"
          >
            <a-tab-pane key="detail" tab="路线明细" />
            <a-tab-pane key="log" :tab="`操作日志 (${operationLogs.length})`" />
          </a-tabs>
        </div>
      </div>

      <div class="tab-body">
        <template v-if="activeTab === 'detail'">
          <DetailSectionCard title="基本信息">
            <DetailInfoGrid :meta-items="basicMeta" :fields="basicFields" flush />
          </DetailSectionCard>

          <DetailSectionCard :title="`配方段 (${stageRows.length})`">
            <a-table
              :columns="stageColumns"
              :data-source="stageRows"
              row-key="id"
              size="small"
              bordered
              :pagination="false"
              :locale="{ emptyText: '还没有配方段' }"
            >
              <template #bodyCell="{ column, record: row }">
                <template v-if="column.key === 'formulaNo'">
                  <a v-if="row.formulaId" class="link-code" @click="openFormula(row)">
                    {{ row.formulaNo }}
                  </a>
                  <span v-else>—</span>
                </template>
              </template>
            </a-table>
          </DetailSectionCard>

          <DetailSectionCard :title="`交接 (${linkRows.length})`">
            <p class="block-hint">
              定槽：这条交接决定下一段开几槽。汇罐：料进下一段的罐子，不参与开几槽。
            </p>
            <a-table
              :columns="linkColumns"
              :data-source="linkRows"
              row-key="id"
              size="small"
              bordered
              :pagination="false"
              :locale="{ emptyText: '还没有交接' }"
            >
              <template #bodyCell="{ column, record: row }">
                <template v-if="column.key === 'drive'">
                  <a-tag :color="row.drive === 'tank' ? 'default' : 'processing'">
                    {{ row.driveText }}
                  </a-tag>
                </template>
              </template>
            </a-table>
          </DetailSectionCard>
        </template>

        <DetailSectionCard v-else title="操作日志">
          <a-table
            :columns="logColumns"
            :data-source="operationLogs"
            row-key="id"
            size="small"
            bordered
            :pagination="operationLogs.length > 10 ? { pageSize: 10, size: 'small' } : false"
            :locale="{ emptyText: '暂无操作日志' }"
            :scroll="{ x: 720 }"
          />
        </DetailSectionCard>
      </div>
    </template>
    <a-empty v-else description="未找到该生产路线" />
  </div>
</template>

<script>
export default { name: 'ProductionRouteDetailView' }
</script>

<script setup>
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { Modal, message } from 'ant-design-vue'
import { ArrowLeftOutlined } from '@ant-design/icons-vue'
import DetailSectionCard from '@/components/DetailSectionCard.vue'
import DetailInfoGrid from '@/views/product-process/components/DetailInfoGrid.vue'
import { useFormCreatePage } from '@/composables/useFormCreatePage'
import { useTabs } from '@/composables/useTabs'
import { openCreateTab } from '@/utils/openCreateTab'
import { deviceLabelById } from '@/store/equipmentStore'
import { getFormula, itemLabel, itemUnit } from '@/store/processFormulaStore'
import {
  archiveProductionRoute,
  getProductionRoute,
  productionRouteStatusColor,
  productionRouteStatusLabel,
  unarchiveProductionRoute,
} from '@/store/productionRouteStore'
import { formatQty } from '@/utils/numberFormat'

const route = useRoute()
const router = useRouter()
const { openTab } = useTabs()
const { goBack } = useFormCreatePage('/product-process/production-route')

const activeTab = ref('detail')
const record = computed(() => getProductionRoute(route.params.id))

watch(
  () => route.params.id,
  () => {
    activeTab.value = 'detail'
  },
)

function display(val) {
  return val !== undefined && val !== null && String(val).trim() !== '' ? String(val) : '—'
}

function tankText(id) {
  return deviceLabelById(id) || '—'
}

const basicMeta = computed(() => {
  const row = record.value || {}
  return [
    { key: 'creator', label: '创建人', value: display(row.creator) },
    { key: 'createdAt', label: '创建时间', value: display(row.createdAt) },
    { key: 'updater', label: '更新人', value: display(row.updater) },
    { key: 'updatedAt', label: '更新时间', value: display(row.updatedAt) },
  ]
})

const logColumns = [
  { title: '操作时间', dataIndex: 'operatedAt', width: 170 },
  { title: '操作', dataIndex: 'action', width: 140 },
  { title: '操作人', dataIndex: 'operator', width: 120 },
  { title: '备注', dataIndex: 'remark', ellipsis: true },
]

const operationLogs = computed(() =>
  (record.value?.operationLogs || []).map((row) => ({
    ...row,
    operatedAt: display(row.operatedAt),
    action: display(row.action),
    operator: display(row.operator),
    remark: display(row.remark),
  })),
)

const basicFields = computed(() => {
  const row = record.value || {}
  const count = (row.stages || []).length
  return [
    { key: 'code', label: '路线编码', value: display(row.code) },
    { key: 'name', label: '路线名称', value: display(row.name) },
    { key: 'stageCount', label: '段数', value: count ? String(count) : '—' },
    { key: 'receive', label: '领用罐', value: tankText(row.receiveTankId) },
    { key: 'deliver', label: '交出罐', value: tankText(row.deliverTankId) },
    { key: 'flow', label: '流向', value: display(row.flow), fullRow: true },
    { key: 'remark', label: '备注', value: display(row.remark), fullRow: true },
  ]
})

const stageColumns = [
  { title: '序号', dataIndex: 'seq', width: 72, align: 'center' },
  { title: '配方编码', key: 'formulaNo', width: 160 },
  { title: '配方名称', dataIndex: 'formulaName', ellipsis: true },
  { title: '基准批量', dataIndex: 'baseText', width: 140, align: 'right' },
]

const linkColumns = [
  { title: '上游段', dataIndex: 'fromText', ellipsis: true },
  { title: '下游段', dataIndex: 'toText', ellipsis: true },
  { title: '交接物料', dataIndex: 'itemText', ellipsis: true },
  { title: '作用', key: 'drive', width: 96 },
]

function formulaText(stageId) {
  const stage = (record.value?.stages || []).find((item) => item.id === stageId)
  const formula = getFormula(stage?.formulaId)
  if (!formula) return '—'
  return `${formula.formulaNo || ''} ${formula.name || ''}`.trim() || '—'
}

const stageRows = computed(() =>
  (record.value?.stages || []).map((stage, index) => {
    const formula = getFormula(stage.formulaId)
    const qty = Number(formula?.baseBatchQty)
    return {
      id: stage.id,
      seq: index + 1,
      formulaId: formula?.id || '',
      formulaNo: formula?.formulaNo || '—',
      formulaName: formula?.name || '—',
      baseText: qty > 0 ? `${formatQty(qty)} ${itemUnit(formula?.itemId) || 'kg'}` : '—',
    }
  }),
)

const linkRows = computed(() =>
  (record.value?.links || []).map((link) => ({
    id: link.id,
    fromText: formulaText(link.fromStageId),
    toText: formulaText(link.toStageId),
    itemText: link.itemId ? itemLabel(link.itemId) : '—',
    drive: link.drive === false ? 'tank' : 'charge',
    driveText: link.drive === false ? '汇罐' : '定槽',
  })),
)

function confirmArchive() {
  const current = record.value
  if (!current) return
  Modal.confirm({
    title: '归档',
    content: `确定归档「${current.name || current.code}」吗？归档后不能用于新的生产计划和批次指令。已经保存的计划仍按当时的路线执行。`,
    okText: '归档',
    cancelText: '取消',
    onOk: () => {
      try {
        archiveProductionRoute(current.id)
        message.success('已归档')
      } catch (error) {
        message.warning(error.message || '归档失败')
      }
    },
  })
}

function confirmUnarchive() {
  const current = record.value
  if (!current) return
  const next = current.statusBeforeArchive === 'inactive' ? '停用' : '生效'
  Modal.confirm({
    title: '取消归档',
    content: `确定取消归档「${current.name || current.code}」吗？取消后恢复为${next}。`,
    okText: '取消归档',
    cancelText: '取消',
    onOk: () => {
      try {
        unarchiveProductionRoute(current.id)
        message.success('已取消归档')
      } catch (error) {
        message.warning(error.message || '取消归档失败')
      }
    },
  })
}

function openEdit() {
  if (!record.value?.id) return
  if (record.value.status === 'archived') {
    message.warning('已归档的生产路线不可编辑，请先取消归档')
    return
  }
  openCreateTab(router, openTab, {
    path: `/product-process/production-route/${record.value.id}/edit`,
    title: `编辑生产路线 ${record.value.code || record.value.name || ''}`.trim(),
    query: {
      returnTo: route.fullPath,
      returnTitle: record.value.name || record.value.code || '生产路线详情',
    },
  })
}

function openFormula(row) {
  if (!row.formulaId) return
  const path = `/product-process/bom/${row.formulaId}`
  openTab(path, row.formulaName && row.formulaName !== '—' ? row.formulaName : '配方详情')
  router.push(path)
}
</script>

<style lang="less" scoped>
.production-route-detail-page {
  margin: -12px;
  padding: 12px;
  background: var(--page-bg, #f0f2f5);
  min-height: calc(100% + 24px);

  :deep(.detail-section-card) {
    margin-bottom: 8px;
  }

  :deep(.detail-section-card:last-child) {
    margin-bottom: 0;
  }
}

.detail-sticky-bar {
  margin-bottom: 8px;
  background: #fff;
  border-radius: 6px;
  box-shadow: 0 1px 0 rgba(0, 0, 0, 0.06);
  overflow: hidden;
}

.tab-body {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.page-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 10px 16px;
  background: #fff;
  border-bottom: 1px solid #f0f0f0;
}

.header-left {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  flex: 1;
}

.back-btn {
  margin-left: -6px;
}

.order-no {
  font-size: var(--fs-page-title, 20px);
  font-weight: 600;
  line-height: var(--lh-page-title, 28px);
  color: #1f2329;
  white-space: nowrap;
}

.sub-code {
  color: #86909c;
  font-size: var(--fs-aux, 13px);
  line-height: var(--lh-aux, 20px);
  white-space: nowrap;
}

.header-actions {
  flex-shrink: 0;
}

.block-hint {
  margin: 0 0 8px;
  color: #4e5969;
  font-size: var(--fs-aux, 13px);
  line-height: var(--lh-aux, 22px);
}

.link-code {
  color: #307068;
  cursor: pointer;
}
</style>
