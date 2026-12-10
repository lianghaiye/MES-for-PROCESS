<template>
  <div class="eq-page equipment-plan-template-page">
    <div class="filter-card">
      <a-form :model="filters" layout="inline" class="filter-form horizontal-form">
        <ListFilterBar
          :field-count="visibleFilterCount"
          show-filter-setting
          @search="handleSearch"
          @reset="handleReset"
          @open-filter-setting="openFilterSetting"
        >
          <ListFilterFields :keys="visibleFilterKeys">
            <template #bizScope>
              <a-form-item label="业务类型">
                <a-select
                  v-model:value="filters.bizScope"
                  allow-clear
                  size="small"
                  placeholder="全部"
                  :options="bizScopeOpts"
                  style="width: 100%"
                />
              </a-form-item>
            </template>
            <template #status>
              <a-form-item label="状态">
                <a-select
                  v-model:value="filters.status"
                  allow-clear
                  size="small"
                  placeholder="全部"
                  :options="statusOpts"
                  style="width: 100%"
                />
              </a-form-item>
            </template>
            <template #keyword>
              <a-form-item label="关键字">
                <a-input
                  v-model:value="filters.keyword"
                  allow-clear
                  size="small"
                  placeholder="编码/名称"
                />
              </a-form-item>
            </template>
            <template #scopeObject>
              <a-form-item label="适用对象">
                <a-input
                  v-model:value="filters.scopeObject"
                  allow-clear
                  size="small"
                  placeholder="分类/设备/全部"
                />
              </a-form-item>
            </template>
            <template #creator>
              <a-form-item label="创建人">
                <a-input
                  v-model:value="filters.creator"
                  allow-clear
                  size="small"
                  placeholder="模糊"
                />
              </a-form-item>
            </template>
            <template #createdAtRange>
              <a-form-item label="创建时间">
                <a-range-picker
                  v-model:value="filters.createdAtRange"
                  value-format="YYYY-MM-DD"
                  size="small"
                  style="width: 100%"
                  allow-clear
                />
              </a-form-item>
            </template>
          </ListFilterFields>
        </ListFilterBar>
      </a-form>
      <ListFilterSettingModal
        v-model:open="filterSettingOpen"
        :settings="filterSettings"
        :default-settings="defaultFilterSettings"
        @apply="applyFilterSettings"
      />
    </div>

    <div class="toolbar-row">
      <a-space :size="8">
        <a-button type="primary" size="small" @click="handleCreate">
          <PlusOutlined />
          新建方案
        </a-button>
        <a-button size="small" @click="probeOpen = true">匹配试算</a-button>
      </a-space>
      <a-space :size="4">
        <a-button type="text" size="small" @click="handleSearch">
          <ReloadOutlined />
        </a-button>
        <TableColumnSettingButton @click="columnDrawerOpen = true" />
      </a-space>
    </div>

    <div class="table-card">
      <a-table
        :columns="displayColumns"
        :data-source="pagedList"
        row-key="id"
        size="small"
        bordered
        :pagination="false"
        :scroll="{ x: tableScrollX }"
      >
        <template #bodyCell="{ column, record, index }">
          <template v-if="column.key === 'index'">{{ rowIndex(index) }}</template>
          <template v-else-if="column.key === 'status'">
            <a-tag :color="record.status === '启用' ? 'success' : 'default'">
              {{ record.status }}
            </a-tag>
          </template>
          <template v-else-if="column.key === 'bizScope'">
            <a-tag
              :color="
                record.bizScope === '保养' ? 'purple' : record.bizScope === '巡检' ? 'cyan' : 'blue'
              "
            >
              {{ record.bizScope }}
            </a-tag>
          </template>
          <template v-else-if="column.key === 'code'">
            <a class="link-code" @click.prevent="handleDetail(record)">{{ record.code || '—' }}</a>
          </template>
          <template v-else-if="column.key === 'fieldCount'">
            {{ (record.fields || []).length }}
          </template>
          <template v-else-if="column.key === 'scopeType'">
            {{ equipmentPlanScopeTypeLabel(record.scopeType) }}
          </template>
          <template v-else-if="column.key === 'scopeObjects'">
            <span :title="scopeObjectsText(record)">{{ scopeObjectsText(record) }}</span>
          </template>
          <template v-else-if="column.key === 'createdAt'">
            {{ formatDateTimeMinute(record.createdAt) }}
          </template>
          <template v-else-if="column.key === 'updatedAt'">
            {{ formatDateTimeMinute(record.updatedAt) }}
          </template>
          <template v-else-if="column.key === 'action'">
            <a-space :size="0">
              <a-button type="link" size="small" @click="handleToggle(record)">
                {{ record.status === '启用' ? '停用' : '启用' }}
              </a-button>
              <a-button type="link" size="small" @click="handleEdit(record)">编辑</a-button>
              <a-button type="link" size="small" danger @click="handleDelete(record)"
                >删除</a-button
              >
            </a-space>
          </template>
          <template v-else>
            {{ cell(record, column) }}
          </template>
        </template>
      </a-table>
      <div class="table-pagination">
        <a-pagination
          v-model:current="pagination.current"
          v-model:page-size="pagination.pageSize"
          :total="filteredList.length"
          size="small"
          show-size-changer
          :show-total="(t) => `共 ${t} 条`"
        />
      </div>
    </div>

    <!-- 同质检：同业务类型下适用范围冲突时提示替换/跳过 -->
    <QcTemplateConflictModal
      v-model:open="conflictOpen"
      title="维保方案冲突"
      entity-label="维保方案"
      :object-noun-override="conflictObjectNoun"
      :object-column-title="conflictObjectColumn"
      :list-hint-text="conflictListHint"
      replace-hint="将冲突对象从对方已启用方案中移除（对方无剩余对象则停用）。"
      skip-hint="本次不启用冲突对象，仅启用无冲突部分。"
      :kind="conflictKind"
      :conflicts="conflictRows"
      :current-template-name="conflictTemplateName"
      @confirm="onConflictConfirm"
      @cancel="pendingEnableId = ''"
    />

    <EquipmentPlanMatchProbeDrawer v-model:open="probeOpen" />
    <TableColumnSettingDrawer
      v-model:open="columnDrawerOpen"
      v-model:settings="columnSettings"
      :default-settings="defaultColumnSettings"
    />
  </div>
</template>

<script setup>
/**
 * 设备维保方案列表（业务类型：点检 / 巡检 / 保养）
 */
import { computed, onMounted, reactive, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { Modal, message } from 'ant-design-vue'
import { PlusOutlined, ReloadOutlined } from '@ant-design/icons-vue'
import ListFilterBar from '@/components/ListFilterBar.vue'
import ListFilterFields from '@/components/ListFilterFields.vue'
import ListFilterSettingModal from '@/components/ListFilterSettingModal.vue'
import TableColumnSettingButton from '@/components/TableColumnSettingButton.vue'
import TableColumnSettingDrawer from '@/components/TableColumnSettingDrawer.vue'
import { useListFilterSettings } from '@/composables/useListFilterSettings'
import { useTableColumnSettings } from '@/composables/useTableColumnSettings'
import { useTabs } from '@/composables/useTabs'
import { findCreatePageByListPath } from '@/config/createPages'
import { openCreateTab } from '@/utils/openCreateTab'
import {
  EQUIPMENT_PLAN_SCOPE_TYPE,
  equipmentPlanBizScopeOptions,
  equipmentPlanScopeTypeLabel,
  equipmentPlanTemplateStatusOptions,
} from '@/mock/equipmentPlanTemplate'
import {
  deleteEquipmentPlanTemplate,
  disableEquipmentPlanTemplate,
  enableEquipmentPlanTemplate,
  ensureEquipmentPlanTemplateSeed,
  equipmentPlanTemplateState,
  listEquipmentPlanTemplates,
} from '@/store/equipmentPlanTemplateStore'
import { formatDateTimeMinute } from '@/utils/dateTimeDisplay'
import QcTemplateConflictModal from '@/views/quality/components/QcTemplateConflictModal.vue'
import EquipmentPlanMatchProbeDrawer from './components/EquipmentPlanMatchProbeDrawer.vue'

defineOptions({ name: 'EquipmentPlanTemplateView' })

const route = useRoute()
const router = useRouter()
const { openTab } = useTabs()
const createPage = findCreatePageByListPath('/equipment/plan-templates')

onMounted(() => {
  ensureEquipmentPlanTemplateSeed()
  // 支持从旧菜单带 query.bizScope 进入
  const q = String(route.query.bizScope || '').trim()
  if (q && equipmentPlanBizScopeOptions.includes(q)) {
    filters.bizScope = q
    applied.value = { ...filters }
  }
})

const filters = reactive({
  bizScope: undefined,
  status: undefined,
  keyword: '',
  scopeObject: '',
  creator: '',
  createdAtRange: undefined,
})

const filterFieldDefs = [
  { key: 'bizScope', label: '业务类型', clearTo: undefined },
  { key: 'status', label: '状态', clearTo: undefined },
  { key: 'keyword', label: '关键字', clearTo: '' },
  { key: 'scopeObject', label: '适用对象', clearTo: '' },
  { key: 'creator', label: '创建人', clearTo: '' },
  { key: 'createdAtRange', label: '创建时间', clearTo: undefined },
]

const {
  filterSettings,
  filterSettingOpen,
  defaultFilterSettings,
  visibleFilterKeys,
  visibleFilterCount,
  applyFilterSettings,
  openFilterSetting,
} = useListFilterSettings('equipment-plan-template-filter-v2', filterFieldDefs, { filters })

const applied = ref({ ...filters })
const pagination = reactive({ current: 1, pageSize: 10 })

const bizScopeOpts = equipmentPlanBizScopeOptions.map((v) => ({ label: v, value: v }))
const statusOpts = equipmentPlanTemplateStatusOptions.map((v) => ({ label: v, value: v }))

const baseColumns = [
  { title: '序号', key: 'index', width: 56, align: 'center', fixed: 'left' },
  { title: '状态', key: 'status', width: 80, fixed: 'left' },
  { title: '业务类型', key: 'bizScope', width: 90 },
  { title: '方案编码', key: 'code', dataIndex: 'code', width: 120 },
  { title: '方案名称', dataIndex: 'name', width: 150, ellipsis: true },
  { title: '适用范围', key: 'scopeType', width: 90 },
  { title: '适用对象', key: 'scopeObjects', width: 160, ellipsis: true },
  { title: '指标数', key: 'fieldCount', width: 72, align: 'center' },
  { title: '创建人', dataIndex: 'creator', width: 90 },
  { title: '创建时间', key: 'createdAt', dataIndex: 'createdAt', width: 150 },
  { title: '更新人', dataIndex: 'updater', width: 90 },
  { title: '更新时间', key: 'updatedAt', dataIndex: 'updatedAt', width: 150 },
  { title: '操作', key: 'action', width: 160, fixed: 'right' },
]

const { columnSettings, columnDrawerOpen, displayColumns, tableScrollX, defaultColumnSettings } =
  useTableColumnSettings('equipment-plan-template-cols-v1', baseColumns, { minScrollX: 1500 })

const probeOpen = ref(false)

const filteredList = computed(() => {
  void equipmentPlanTemplateState.templates.length
  return listEquipmentPlanTemplates(applied.value)
})

const pagedList = computed(() => {
  const start = (pagination.current - 1) * pagination.pageSize
  return filteredList.value.slice(start, start + pagination.pageSize)
})

function rowIndex(index) {
  return (pagination.current - 1) * pagination.pageSize + index + 1
}

function cell(record, column) {
  const v = record[column.dataIndex]
  return v != null && String(v).trim() !== '' ? v : '—'
}

/** 适用对象摘要（与适用范围分列） */
function scopeObjectsText(record) {
  if (record.scopeType === EQUIPMENT_PLAN_SCOPE_TYPE.GLOBAL) return '全部设备'
  const objs = Array.isArray(record.objects) ? record.objects : []
  const labels = objs.map((o) => o.label || o.value).filter(Boolean)
  if (labels.length) {
    const shown = labels.slice(0, 2).join('、')
    const more = labels.length > 2 ? ` 等${labels.length}项` : ''
    return `${shown}${more}`
  }
  return record.category || '—'
}

function handleSearch() {
  applied.value = { ...filters }
  pagination.current = 1
}

function handleReset() {
  filters.bizScope = undefined
  filters.status = undefined
  filters.keyword = ''
  filters.scopeObject = ''
  filters.creator = ''
  filters.createdAtRange = undefined
  handleSearch()
}

function handleCreate() {
  if (!createPage) {
    message.warning('未配置新增页')
    return
  }
  const query = {}
  if (filters.bizScope) query.bizScope = filters.bizScope
  openCreateTab(router, openTab, {
    path: createPage.newPath,
    title: createPage.title,
    query,
  })
}

function handleDetail(record) {
  if (!record?.id) return
  const path = `/equipment/plan-templates/${record.id}`
  openTab(path, record.code || '维保方案详情')
  router.push(path)
}

function handleEdit(record) {
  if (!createPage || !record?.id) return
  openCreateTab(router, openTab, {
    path: createPage.newPath,
    title: `编辑方案 ${record.code || record.name || ''}`.trim(),
    query: { id: record.id },
  })
}

const conflictOpen = ref(false)
const conflictKind = ref('single')
const conflictRows = ref([])
const conflictTemplateName = ref('')
const pendingEnableId = ref('')

const conflictObjectNoun = computed(() =>
  conflictKind.value === EQUIPMENT_PLAN_SCOPE_TYPE.CATEGORY ? '设备分类' : '设备',
)
const conflictObjectColumn = computed(() =>
  conflictKind.value === EQUIPMENT_PLAN_SCOPE_TYPE.CATEGORY ? '设备分类' : '设备',
)
const conflictListHint = computed(() => {
  if (conflictKind.value === EQUIPMENT_PLAN_SCOPE_TYPE.CATEGORY) {
    return '以下设备分类已关联其他已启用的同类型维保方案。'
  }
  if (conflictKind.value === EQUIPMENT_PLAN_SCOPE_TYPE.GLOBAL) {
    return ''
  }
  return '以下设备已关联其他已启用的同类型维保方案。'
})

function handleToggle(record) {
  if (record.status === '启用') {
    Modal.confirm({
      title: '停用确认',
      content: `确定要停用方案「${record.name}」吗？停用后不再参与定时生成。`,
      onOk: () => {
        const res = disableEquipmentPlanTemplate(record.id)
        if (!res.ok) {
          message.warning(res.message || '操作失败')
          return
        }
        message.success('已停用')
      },
    })
    return
  }

  const res = enableEquipmentPlanTemplate(record.id)
  if (res.needConflict) {
    pendingEnableId.value = record.id
    conflictKind.value = res.conflict.kind
    conflictRows.value = res.conflict.conflicts || []
    conflictTemplateName.value = record.name || ''
    conflictOpen.value = true
    return
  }
  if (!res.ok) {
    message.warning(res.message || '启用失败')
    return
  }
  message.success('已启用')
}

function onConflictConfirm(resolution) {
  if (!pendingEnableId.value) return
  const res = enableEquipmentPlanTemplate(pendingEnableId.value, {
    conflictResolution: resolution,
  })
  pendingEnableId.value = ''
  if (!res.ok) {
    message.warning(res.message || '启用失败')
    return
  }
  message.success('已启用')
}

function handleDelete(record) {
  Modal.confirm({
    title: '删除确认',
    content: `确定删除方案「${record.name}」吗？`,
    okType: 'danger',
    onOk: () => {
      const res = deleteEquipmentPlanTemplate(record.id)
      if (!res.ok) {
        message.warning(res.message || '删除失败')
        return
      }
      message.success('已删除')
    },
  })
}
</script>

<style lang="less" scoped>
@import '../equipment-page.less';

.toolbar-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.link-code {
  color: #1677ff;
  cursor: pointer;
}
.link-code:hover {
  color: #4096ff;
}
</style>
