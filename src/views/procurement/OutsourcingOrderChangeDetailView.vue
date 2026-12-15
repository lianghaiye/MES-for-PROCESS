<template>
  <div class="order-change-detail-page">
    <a-empty v-if="!changeRecord" description="未找到该变更单" />
    <template v-else>
      <div class="detail-sticky-bar">
        <div class="page-header">
          <div class="header-left">
            <span class="order-no">{{ changeRecord.changeNo }}</span>
            <a-tag :color="outsourcingPriceChangeStatusColor(changeRecord.status)">
              {{ changeRecord.status || '—' }}
            </a-tag>
          </div>
          <a-space :size="8">
            <a-button size="small" @click="handleBack">返回列表</a-button>
          </a-space>
        </div>

        <div class="detail-tabs-wrap">
          <a-tabs
            v-model:active-key="activeTab"
            class="detail-tabs detail-tabs-pill detail-tabs-pill--nav-only"
          >
            <a-tab-pane key="basic" tab="基本信息" />
            <a-tab-pane key="diff" :tab="`变更对比 (${diffRows.length})`" />
            <a-tab-pane key="approval" tab="审批信息" />
            <a-tab-pane key="operationLog" :tab="`操作日志 (${operationLogCount})`" />
          </a-tabs>
        </div>
      </div>

      <div class="tab-body">
        <div v-show="activeTab === 'basic'">
          <OutsourcingPriceChangeModal
            page-mode
            content-only
            read-only
            list-path="/procurement/outsourcing-order-changes"
            :outsourcing-order="outsourcingOrder"
            :pending-change="changeRecord"
          />
        </div>
        <div v-if="activeTab === 'diff'">
          <DetailSectionCard title="变更对比">
            <a-table
              :columns="diffColumns"
              :data-source="diffRows"
              row-key="field"
              size="small"
              bordered
              :pagination="false"
            />
            <a-empty
              v-if="!diffRows.length"
              :image="false"
              description="变更前后无差异"
              style="margin-top: 16px"
            />
          </DetailSectionCard>
        </div>
        <div v-show="activeTab === 'approval'">
          <SalesApprovalInfoPanel
            :order="null"
            :change-groups="approvalGroups"
            :show-order="false"
            :show-change="true"
            intro="按时间查看本变更单「提交 → 审核」过程，通过、驳回均可对照意见。"
            change-title="订单变更审批"
            change-empty="还没有本变更单的审批记录"
          />
        </div>
        <DetailOperationLogTab
          v-if="activeTab === 'operationLog'"
          :record="changeRecord"
          doc-label="外协订单变更"
        />
      </div>
    </template>
  </div>
</template>

<script>
export default { name: 'OutsourcingOrderChangeDetailView' }
</script>

<script setup>
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import DetailOperationLogTab from '@/components/DetailOperationLogTab.vue'
import DetailSectionCard from '@/components/DetailSectionCard.vue'
import { ensureDocumentOperationLogs } from '@/utils/documentOperationLog'
import {
  buildOutsourcingOrderChangeDiffRows,
  buildOutsourcingPriceChangeApprovalGroups,
  outsourcingPriceChangeStatusColor,
} from '@/utils/outsourcingPriceChange'
import {
  getOutsourcingPriceChangeById,
  outsourcingPriceChangeState,
} from '@/store/outsourcingPriceChangeStore'
import { getOutsourcingOrderById } from '@/store/outsourcingOrderStore'
import SalesApprovalInfoPanel from '@/views/sales/components/SalesApprovalInfoPanel.vue'
import OutsourcingPriceChangeModal from './components/OutsourcingPriceChangeModal.vue'

const route = useRoute()
const router = useRouter()

const changeRecord = computed(() => {
  void outsourcingPriceChangeState.orders
  return getOutsourcingPriceChangeById(route.params.id)
})

const outsourcingOrder = computed(() =>
  getOutsourcingOrderById(changeRecord.value?.outsourcingOrderId),
)

const approvalGroups = computed(() =>
  changeRecord.value ? buildOutsourcingPriceChangeApprovalGroups([changeRecord.value]) : [],
)

const activeTab = ref('basic')
const operationLogCount = computed(
  () => ensureDocumentOperationLogs(changeRecord.value, { docLabel: '外协订单变更' }).length,
)

const diffColumns = [
  { title: '字段', dataIndex: 'label', width: 220 },
  { title: '变更前', dataIndex: 'beforeText' },
  { title: '变更后', dataIndex: 'afterText' },
]

const diffRows = computed(() =>
  changeRecord.value ? buildOutsourcingOrderChangeDiffRows(changeRecord.value) : [],
)

function handleBack() {
  router.push('/procurement/outsourcing-order-changes')
}
</script>

<style lang="less" scoped>
.order-change-detail-page {
  margin: -12px;
  padding: 12px;
  height: calc(100vh - 112px);
  max-height: calc(100vh - 112px);
  min-height: 0;
  background: var(--page-bg, #f0f2f5);
  display: flex;
  flex-direction: column;
  overflow: hidden;
  box-sizing: border-box;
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

.detail-sticky-bar .detail-tabs-wrap {
  flex-shrink: 0;
}

.tab-body {
  flex: 1;
  min-height: 0;
  padding: 8px 0 16px;
  overflow: auto;
}
</style>
