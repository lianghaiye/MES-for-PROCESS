<template>
  <div class="order-change-detail-page">
    <!-- 采购变更单独立详情（只读），不跳转采购订单详情 -->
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
        <PurchasePriceChangeModal
          page-mode
          read-only
          list-path="/procurement/order-changes"
          :purchase-order="purchaseOrder"
          :pending-change="changeRecord"
        />
      </div>
      <DetailOperationLogTab
        v-if="activeTab === 'operationLog'"
        :record="changeRecord"
        doc-label="采购订单变更"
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
  getPurchasePriceChangeById,
  purchasePriceChangeState,
} from '@/store/purchasePriceChangeStore'
import { getPurchaseOrderById } from '@/store/purchaseOrderStore'
import PurchasePriceChangeModal from './components/PurchasePriceChangeModal.vue'

defineOptions({ name: 'PurchaseOrderChangeDetailView' })

const route = useRoute()

const changeRecord = computed(() => {
  void purchasePriceChangeState.orders
  return getPurchasePriceChangeById(route.params.id)
})

const purchaseOrder = computed(() => getPurchaseOrderById(changeRecord.value?.purchaseOrderId))

const activeTab = ref('basic')
const operationLogCount = computed(
  () => ensureDocumentOperationLogs(changeRecord.value, { docLabel: '采购订单变更' }).length,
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
