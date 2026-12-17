<template>
  <div class="process-batch-page list-page">
    <div class="filter-card">
      <a-form :model="filters" layout="inline" class="horizontal-form filter-form">
        <ListFilterBar
          storage-key="expiry-alert-filter-v2"
          :field-defs="filterFieldDefs"
          :filters="filters"
          search-text="搜索"
          reset-text="清空"
          @search="onFilterSearch"
          @reset="onFilterReset"
        >
          <template #kind>
            <a-form-item label="预警">
              <a-select
                v-model:value="filters.kind"
                size="small"
                allow-clear
                placeholder="请选择"
                :options="kindOptions"
              />
            </a-form-item>
          </template>
          <template #itemName>
            <a-form-item label="物料名称">
              <a-input
                v-model:value="filters.itemName"
                size="small"
                allow-clear
                placeholder="请输入物料名称"
              />
            </a-form-item>
          </template>
          <template #itemCode>
            <a-form-item label="物料编号">
              <a-input
                v-model:value="filters.itemCode"
                size="small"
                allow-clear
                placeholder="请输入物料编号"
              />
            </a-form-item>
          </template>
          <template #locationType>
            <a-form-item label="位置类型">
              <a-select
                v-model:value="filters.locationType"
                size="small"
                allow-clear
                placeholder="请选择"
                :options="locationTypeOpts"
                @change="onFilterLocationTypeChange"
              />
            </a-form-item>
          </template>
          <template #locationId>
            <a-form-item label="存放位置">
              <a-select
                v-model:value="filters.locationId"
                size="small"
                allow-clear
                show-search
                option-filter-prop="label"
                :placeholder="filters.locationType === 'tank' ? '请选择储罐' : '请选择存放位置'"
                :options="locationOpts"
              />
            </a-form-item>
          </template>
        </ListFilterBar>
      </a-form>
    </div>
    <div class="table-card">
      <div class="toolbar">
        <span>临期 {{ soonCount }} 批，已过期 {{ expiredCount }} 批</span>
        <span class="hint">临期按主数据提前天数计算。已过期批次不能投料、不能发货。</span>
      </div>
      <a-table
        :columns="columns"
        :data-source="pagedRows"
        row-key="id"
        size="small"
        bordered
        :pagination="false"
        :scroll="{ x: tableScrollX }"
        :locale="{ emptyText: '暂无临期或过期批次' }"
      >
        <template #bodyCell="{ column, record, index }">
          <template v-if="column.key === 'index'">
            {{ rowIndex(index) }}
          </template>
          <template v-else-if="column.key === 'alert'">
            <a-tag :color="record.alertType === 'expired' ? 'error' : 'warning'">
              {{ record.alertType === 'expired' ? '已过期' : '临期' }}
            </a-tag>
          </template>
          <template v-else-if="column.key === 'itemName'">
            {{ record.itemName || '—' }}
          </template>
          <template v-else-if="column.key === 'itemCode'">
            {{ record.itemCode || '—' }}
          </template>
          <template v-else-if="column.key === 'specModel'">
            {{ record.specModel || '—' }}
          </template>
          <template v-else-if="column.key === 'status'">
            <a-tag :color="statusColor(record.status)">{{
              BATCH_STATUS_LABEL[record.status] || '—'
            }}</a-tag>
          </template>
          <template v-else-if="column.key === 'qty'">
            {{ formatQtyWithUnit(record.qty, record.unit) }}
          </template>
          <template v-else-if="column.key === 'expiryDate'">
            {{ record.expiryDate || '—' }}
          </template>
          <template v-else-if="column.key === 'remain'">
            {{ record.alertText || '—' }}
          </template>
          <template v-else-if="column.key === 'leadDays'">
            {{ record.leadDaysText }}
          </template>
          <template v-else-if="column.key === 'location'">
            {{ record.locationName || '—' }}
          </template>
        </template>
      </a-table>
      <div class="table-pagination">
        <a-pagination
          v-model:current="pagination.current"
          v-model:page-size="pagination.pageSize"
          :total="filteredRows.length"
          size="small"
          show-size-changer
          :page-size-options="['10', '20', '50', '100']"
          :show-total="(t) => `共 ${t} 条`"
          show-quick-jumper
        />
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed, reactive } from 'vue'
import ListFilterBar from '@/components/ListFilterBar.vue'
import dayjs from 'dayjs'
import {
  BATCH_STATUS_LABEL,
  findProcessItem,
  listMaterialBatches,
  listTanks,
} from '@/store/materialBatchStore'
import { findMasterItemByCode } from '@/utils/stockAlertDisplay'
import { resolveExpiryAlert } from '@/utils/expiryAlert'
import { formatQtyWithUnit } from '@/utils/numberFormat'
import { INBOUND_LOCATION_TYPE, inboundLocationTypeOptions } from '@/utils/inboundBatchDisplay'
import '@/styles/process-batch-page.less'

const filters = reactive({
  kind: undefined,
  itemName: '',
  itemCode: '',
  locationType: undefined,
  locationId: undefined,
})
const applied = reactive({ ...filters })
const pagination = reactive({ current: 1, pageSize: 20 })

const filterFieldDefs = [
  { key: 'kind', label: '预警', clearTo: undefined },
  { key: 'itemName', label: '物料名称', clearTo: '' },
  { key: 'itemCode', label: '物料编号', clearTo: '' },
  { key: 'locationType', label: '位置类型', clearTo: undefined },
  { key: 'locationId', label: '存放位置', clearTo: undefined },
]

const kindOptions = [
  { label: '临期', value: 'soon' },
  { label: '已过期', value: 'expired' },
]

const locationTypeOpts = inboundLocationTypeOptions

const locationOpts = computed(() => {
  const tanks = listTanks()
  const filtered = filters.locationType
    ? tanks.filter((t) => locationKindMatches(t.kind, filters.locationType))
    : tanks
  return filtered.map((t) => ({ label: t.name, value: t.id }))
})

const columns = [
  { title: '序号', key: 'index', width: 64, align: 'center' },
  { title: '预警', key: 'alert', width: 88 },
  { title: '批次号', dataIndex: 'batchNo', width: 160 },
  { title: '物料名称', key: 'itemName', width: 140, ellipsis: true },
  { title: '物料编码', key: 'itemCode', width: 120, ellipsis: true },
  { title: '规格', key: 'specModel', width: 140, ellipsis: true },
  { title: '状态', key: 'status', width: 100 },
  { title: '库存数量', key: 'qty', width: 120, align: 'right' },
  { title: '失效日期', key: 'expiryDate', width: 120 },
  { title: '剩余', key: 'remain', width: 120 },
  { title: '提前天数', key: 'leadDays', width: 96, align: 'right' },
  { title: '位置', key: 'location', width: 120, ellipsis: true },
]

const tableScrollX = columns.reduce((sum, col) => sum + (Number(col.width) || 100), 0)

function locationKindMatches(kind, locationType) {
  if (locationType === INBOUND_LOCATION_TYPE.TANK) return kind === 'tank'
  if (locationType === INBOUND_LOCATION_TYPE.WAREHOUSE) return kind !== 'tank'
  return true
}

function statusColor(status) {
  if (status === 'released') return 'success'
  if (status === 'rejected' || status === 'expired') return 'error'
  return 'warning'
}

function tankOf(id) {
  return listTanks().find((tank) => tank.id === id) || null
}

function resolveItemMeta(batch) {
  const item = findProcessItem(batch.itemId)
  const master = findMasterItemByCode(item?.code)
  const masterItem = master?.item
  return {
    item,
    masterItem,
    itemCode: item?.code || masterItem?.code || '',
    itemName: item?.name || masterItem?.name || '',
    specModel: masterItem?.specModel || item?.specModel || '',
    unit: batch.unit || item?.unit || masterItem?.inventoryUnit || masterItem?.unit || '',
    alert: masterItem?.alert,
  }
}

function classify(batch) {
  if (!(Number(batch.qty) > 0)) return null
  const meta = resolveItemMeta(batch)
  const hint = resolveExpiryAlert(batch.expiryDate, meta.alert)
  const days = Number(meta.alert?.expiryAlertDays)
  const leadDaysText = Number.isFinite(days) && days > 0 ? String(days) : '—'
  if (hint.type === 'soon' || hint.type === 'expired') {
    return {
      ...meta,
      alertType: hint.type,
      alertText: hint.text,
      leadDaysText,
      sortRemain: hint.remain ?? 0,
      locationName: tankOf(batch.locationId)?.name || '—',
      locationKind: tankOf(batch.locationId)?.kind || '',
    }
  }
  const expiry = String(batch.expiryDate || '')
  const today = dayjs().format('YYYY-MM-DD')
  if ((expiry && expiry < today) || batch.status === 'expired') {
    const remain = /^\d{4}-\d{2}-\d{2}$/.test(expiry)
      ? dayjs(expiry).startOf('day').diff(dayjs(today).startOf('day'), 'day')
      : null
    return {
      ...meta,
      alertType: 'expired',
      alertText: remain != null && remain < 0 ? `已过期 ${Math.abs(remain)} 天` : '已过期',
      leadDaysText: '—',
      sortRemain: remain ?? -9999,
      locationName: tankOf(batch.locationId)?.name || '—',
      locationKind: tankOf(batch.locationId)?.kind || '',
    }
  }
  return null
}

const warned = computed(() =>
  listMaterialBatches()
    .map((batch) => {
      const hit = classify(batch)
      return hit ? { ...batch, ...hit } : null
    })
    .filter(Boolean)
    .sort((a, b) => {
      if (a.alertType !== b.alertType) return a.alertType === 'expired' ? -1 : 1
      return a.sortRemain - b.sortRemain
    }),
)

const filteredRows = computed(() => {
  const nameKw = String(applied.itemName || '')
    .trim()
    .toLowerCase()
  const codeKw = String(applied.itemCode || '')
    .trim()
    .toLowerCase()
  return warned.value.filter((row) => {
    if (applied.kind && row.alertType !== applied.kind) return false
    if (
      nameKw &&
      !String(row.itemName || '')
        .toLowerCase()
        .includes(nameKw)
    )
      return false
    if (
      codeKw &&
      !String(row.itemCode || '')
        .toLowerCase()
        .includes(codeKw)
    )
      return false
    if (applied.locationType && !locationKindMatches(row.locationKind, applied.locationType)) {
      return false
    }
    if (applied.locationId && row.locationId !== applied.locationId) return false
    return true
  })
})

const pagedRows = computed(() => {
  const start = (pagination.current - 1) * pagination.pageSize
  return filteredRows.value.slice(start, start + pagination.pageSize)
})

function rowIndex(index) {
  return (pagination.current - 1) * pagination.pageSize + index + 1
}

function onFilterLocationTypeChange() {
  if (!filters.locationType) {
    filters.locationId = undefined
    return
  }
  const loc = tankOf(filters.locationId)
  if (loc && !locationKindMatches(loc.kind, filters.locationType)) {
    filters.locationId = undefined
  }
}

function onFilterSearch() {
  Object.assign(applied, { ...filters })
  pagination.current = 1
}

function onFilterReset() {
  filterFieldDefs.forEach((def) => {
    filters[def.key] = def.clearTo
  })
  Object.assign(applied, { ...filters })
  pagination.current = 1
}

const soonCount = computed(() => warned.value.filter((row) => row.alertType === 'soon').length)
const expiredCount = computed(
  () => warned.value.filter((row) => row.alertType === 'expired').length,
)
</script>

<style scoped>
.hint {
  color: rgba(0, 0, 0, 0.45);
  font-size: 12px;
}

.table-pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 12px;
  padding: 0 8px 8px;
}
</style>
