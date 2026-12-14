<template>
  <div class="eq-patrol-route-detail-page">
    <a-spin :spinning="loading">
      <a-empty v-if="!loading && !record" description="路线不存在或已删除" />
      <template v-else-if="record">
        <div class="detail-sticky-bar">
          <div class="page-header">
            <div class="header-left">
              <a-button type="text" size="small" @click="handleBack">
                <ArrowLeftOutlined />
              </a-button>
              <span class="order-no">{{ pageTitle }}</span>
              <a-tag :color="record.enabled ? 'success' : 'default'">
                {{ record.enabled ? '启用' : '停用' }}
              </a-tag>
            </div>
            <a-space :size="8">
              <a-button size="small" :danger="record.enabled" @click="handleToggle">
                {{ record.enabled ? '停用' : '启用' }}
              </a-button>
              <a-button type="primary" size="small" @click="handleEdit">编辑</a-button>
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
          <EquipmentPatrolRouteDetailPanel
            v-if="activeTab === 'basic'"
            :record="record"
            :show-logs="false"
          />
          <EquipmentOperationLogCard v-else :record="record" title="操作日志" />
        </div>
      </template>
    </a-spin>
  </div>
</template>

<script>
export default { name: 'EquipmentPatrolRouteDetailView' }
</script>

<script setup>
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { Modal, message } from 'ant-design-vue'
import { ArrowLeftOutlined } from '@ant-design/icons-vue'
import { findCreatePageByListPath } from '@/config/createPages'
import { openCreateTab } from '@/utils/openCreateTab'
import { useTabs } from '@/composables/useTabs'
import { getPatrolRouteById, setPatrolRouteEnabled } from '@/store/equipmentStore'
import EquipmentPatrolRouteDetailPanel from './components/EquipmentPatrolRouteDetailPanel.vue'
import EquipmentOperationLogCard from '@/views/equipment/components/EquipmentOperationLogCard.vue'
import { ensureEquipmentTemplateOperationLogs } from '@/utils/equipmentTemplateOperationLog'

const LIST_PATH = '/equipment/patrol-routes'
const route = useRoute()
const router = useRouter()
const { openTab, closeTab } = useTabs()
const createPage = findCreatePageByListPath(LIST_PATH)

const loading = ref(false)
const record = ref(null)
const activeTab = ref('basic')
const operationLogCount = computed(() => ensureEquipmentTemplateOperationLogs(record.value).length)

const pageTitle = computed(() => {
  const code = record.value?.code
  if (!code) return '巡检路线详情'
  return `${code} ${record.value?.name || ''}`.trim()
})

function loadRecord() {
  loading.value = true
  try {
    const id = String(route.params.id || '').trim()
    record.value = id ? getPatrolRouteById(id) : null
  } finally {
    loading.value = false
  }
}

function handleBack() {
  closeTab?.(route.fullPath)
  router.push(LIST_PATH)
}

function handleEdit() {
  if (!createPage || !record.value?.id) return
  openCreateTab(router, openTab, {
    path: createPage.newPath,
    title: `编辑巡检路线 ${record.value.code || record.value.name || ''}`.trim(),
    query: { id: record.value.id },
  })
}

function handleToggle() {
  if (!record.value?.id) return
  const next = !record.value.enabled
  Modal.confirm({
    title: next ? '确认启用该路线？' : '确认停用该路线？',
    content: `${record.value.code} ${record.value.name}`,
    okText: next ? '启用' : '停用',
    okType: next ? 'primary' : 'danger',
    onOk() {
      const res = setPatrolRouteEnabled(record.value.id, next)
      if (!res.ok) {
        message.warning(res.message)
        return
      }
      message.success(next ? '已启用' : '已停用')
      loadRecord()
    },
  })
}

onMounted(loadRecord)
watch(
  () => route.params.id,
  () => loadRecord(),
)
</script>

<style lang="less" scoped>
.eq-patrol-route-detail-page {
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

.tab-body {
  flex: 1;
  min-height: 0;
  padding: 8px 12px 16px;
  overflow: auto;
}
</style>
