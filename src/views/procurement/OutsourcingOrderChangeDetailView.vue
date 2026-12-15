<template>
  <div class="order-change-detail-page">
    <!-- 外协变更单独立详情（只读），不跳转外协订单详情 -->
    <div class="detail-sticky-bar">
      <div class="detail-tabs-wrap">
        <a-tabs
          v-model:active-key="activeTab"
          class="detail-tabs detail-tabs-pill detail-tabs-pill--nav-only"
        >
          <a-tab-pane key="basic" tab="基本信息" />
          <a-tab-pane key="operationLog" :tab="`操作日志 (${operationLogCount})`" />
        </a-tabs>
      </div>
    </div>

    <div class="tab-body">
      <div v-show="activeTab === 'basic'">
        <OutsourcingPriceChangeModal
          page-mode
          read-only
          list-path="/procurement/outsourcing-order-changes"
          :outsourcing-order="outsourcingOrder"
          :pending-change="changeRecord"
        />
      </div>
      <DetailOperationLogTab
        v-if="activeTab === 'operationLog'"
        :record="changeRecord"
        doc-label="外协订单变更"
      />
    </div>
  </div>
</template>

<script setup>
import { computed, ref } from 'vue'
import { useRoute } from 'vue-router'
import DetailOperationLogTab from '@/components/DetailOperationLogTab.vue'
import { ensureDocumentOperationLogs } from '@/utils/documentOperationLog'
import {
  getOutsourcingPriceChangeById,
  outsourcingPriceChangeState,
} from '@/store/outsourcingPriceChangeStore'
import { getOutsourcingOrderById } from '@/store/outsourcingOrderStore'
import OutsourcingPriceChangeModal from './components/OutsourcingPriceChangeModal.vue'

defineOptions({ name: 'OutsourcingOrderChangeDetailView' })

const route = useRoute()

const changeRecord = computed(() => {
  void outsourcingPriceChangeState.orders
  return getOutsourcingPriceChangeById(route.params.id)
})

const outsourcingOrder = computed(() =>
  getOutsourcingOrderById(changeRecord.value?.outsourcingOrderId),
)

const activeTab = ref('basic')
const operationLogCount = computed(
  () => ensureDocumentOperationLogs(changeRecord.value, { docLabel: '外协订单变更' }).length,
)
</script>

<style lang="less" scoped>
.order-change-detail-page {
  margin: -12px;
  padding: 12px;
  box-sizing: border-box;
}

.detail-sticky-bar {
  position: sticky;
  top: 0;
  z-index: 30;
  margin-bottom: 8px;
  background: var(--page-bg, #f0f2f5);

  .detail-tabs-wrap {
    border: 1px solid #e5e6eb;
    border-radius: 8px;
  }
}

.tab-body {
  min-width: 0;
}
</style>
