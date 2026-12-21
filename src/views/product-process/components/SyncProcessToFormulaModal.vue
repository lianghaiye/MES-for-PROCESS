<template>
  <a-modal
    :open="open"
    title="同步至配方"
    width="90vw"
    :style="{ maxWidth: '1320px' }"
    :mask-closable="false"
    destroy-on-close
    :confirm-loading="submitting"
    @cancel="handleCancel"
  >
    <div class="modal-basic-card">
      <div class="section-title">基本信息</div>
      <a-form layout="inline" class="horizontal-form">
        <a-row :gutter="[12, 8]" style="width: 100%">
          <a-col :span="8">
            <a-form-item label="工序编码">
              <span>{{ process?.code || '—' }}</span>
            </a-form-item>
          </a-col>
          <a-col :span="8">
            <a-form-item label="工序名称">
              <span>{{ process?.name || '—' }}</span>
            </a-form-item>
          </a-col>
          <a-col :span="8">
            <a-form-item label="状态">
              <a-tag v-if="process?.status" :color="statusColor(process.status)">{{
                process.status
              }}</a-tag>
              <span v-else>—</span>
            </a-form-item>
          </a-col>
        </a-row>
      </a-form>
    </div>

    <div class="sync-section">
      <div class="sync-section-title">替换内容</div>
      <a-checkbox-group v-model:value="fieldKeys" :options="fieldOptions" />
      <p class="sync-hint">
        只改勾选的内容。过程化验只替换生产过程检，配方阶段上的产出化验保持原样。候选设备只去掉工序已不允许的设备，不改配方已选的其余设备。阶段名称、工序、投料、产出、批量和已下发指令不会改。
      </p>
    </div>

    <div class="sync-section">
      <div class="sync-section-title">将写入的配方</div>
      <a-table
        :columns="columns"
        :data-source="rows"
        :row-selection="rowSelection"
        :pagination="false"
        size="small"
        bordered
        row-key="key"
        :scroll="{ x: 980, y: 360 }"
        :locale="{ emptyText: '没有使用这道工序的待发布或生效配方' }"
      >
        <template #bodyCell="{ column, record: row }">
          <template v-if="column.key === 'status'">
            <a-tag :color="row.status === 'active' ? 'success' : 'processing'">{{
              row.statusLabel
            }}</a-tag>
          </template>
          <template v-else-if="column.key === 'diff'">
            <a-tag :color="row.hasDiff ? 'warning' : 'default'">{{
              row.hasDiff ? `${row.diffs.length} 处差异` : '无差异'
            }}</a-tag>
          </template>
        </template>
        <template #expandedRowRender="{ record: row }">
          <a-table
            v-if="row.diffs.length"
            :columns="diffColumns"
            :data-source="row.diffs"
            :pagination="false"
            size="small"
            row-key="rowKey"
          >
            <template #bodyCell="{ column, record: diff }">
              <template v-if="column.key === 'before' || column.key === 'after'">
                {{ diff[column.key] || '—' }}
              </template>
            </template>
          </a-table>
          <span v-else class="sync-hint">当前勾选内容与配方一致</span>
        </template>
      </a-table>
    </div>

    <template #footer>
      <a-button @click="handleCancel">取消</a-button>
      <a-button type="primary" :loading="submitting" :disabled="!canSubmit" @click="handleSync">
        同步
      </a-button>
    </template>
  </a-modal>
</template>

<script setup>
import { computed, ref, watch } from 'vue'
import { Modal, message } from 'ant-design-vue'
import { getProcessById } from '@/store/processConfigStore'
import {
  PROCESS_FORMULA_SYNC_FIELDS,
  applyProcessFormulaSync,
  listProcessFormulaSyncRows,
} from '@/utils/processFormulaSync'

const props = defineProps({
  open: { type: Boolean, default: false },
  processId: { type: String, default: '' },
})

const emit = defineEmits(['update:open', 'synced'])

const fieldOptions = PROCESS_FORMULA_SYNC_FIELDS.map((item) => ({
  label: item.label,
  value: item.key,
}))

const fieldKeys = ref(PROCESS_FORMULA_SYNC_FIELDS.map((item) => item.key))
const selectedKeys = ref([])
const submitting = ref(false)
const tick = ref(0)

const process = computed(() => (props.processId ? getProcessById(props.processId) : null))

const selectedFields = computed(() => ({
  params: fieldKeys.value.includes('params'),
  assays: fieldKeys.value.includes('assays'),
  defaultOutputs: fieldKeys.value.includes('defaultOutputs'),
  equipment: fieldKeys.value.includes('equipment'),
}))

const rows = computed(() => {
  tick.value
  if (!props.open || !props.processId) return []
  return listProcessFormulaSyncRows(props.processId, selectedFields.value).map((row) => ({
    ...row,
    diffs: row.diffs.map((diff, index) => ({
      ...diff,
      rowKey: `${row.key}-${diff.stepNo}-${diff.field}-${index}`,
    })),
  }))
})

const columns = [
  { title: '配方', dataIndex: 'name', width: 180, ellipsis: true },
  { title: '编号', dataIndex: 'formulaNo', width: 140 },
  { title: '当前版本', dataIndex: 'version', width: 90 },
  { title: '状态', key: 'status', width: 90 },
  { title: '写入说明', dataIndex: 'actionText', width: 200, ellipsis: true },
  { title: '工艺阶段', dataIndex: 'stepText', ellipsis: true },
  { title: '差异', key: 'diff', width: 110 },
]

const diffColumns = [
  { title: '阶段', dataIndex: 'stepName', width: 140 },
  { title: '内容', dataIndex: 'label', width: 110 },
  { title: '配方当前', dataIndex: 'before', key: 'before' },
  { title: '工序现值', dataIndex: 'after', key: 'after' },
]

const canSubmit = computed(
  () =>
    fieldKeys.value.length > 0 &&
    selectedKeys.value.some((key) => {
      const row = rows.value.find((item) => item.key === key)
      return row?.hasDiff
    }),
)

const rowSelection = computed(() => ({
  selectedRowKeys: selectedKeys.value,
  onChange: (keys) => {
    selectedKeys.value = keys
  },
  getCheckboxProps: (row) => ({
    disabled: !row.hasDiff,
  }),
}))

function statusColor(status) {
  if (status === '使用中') return 'success'
  if (status === '已归档') return 'warning'
  return 'default'
}

function resetSelection() {
  fieldKeys.value = PROCESS_FORMULA_SYNC_FIELDS.map((item) => item.key)
  selectedKeys.value = listProcessFormulaSyncRows(props.processId, {
    params: true,
    assays: true,
    defaultOutputs: true,
    equipment: true,
  })
    .filter((row) => row.hasDiff)
    .map((row) => row.key)
  tick.value += 1
}

watch(
  () => [props.open, props.processId],
  ([open]) => {
    if (open) resetSelection()
  },
)

watch(fieldKeys, () => {
  selectedKeys.value = rows.value.filter((row) => row.hasDiff).map((row) => row.key)
})

function handleCancel() {
  emit('update:open', false)
}

function doSync() {
  const chosen = rows.value.filter((row) => selectedKeys.value.includes(row.key) && row.hasDiff)
  submitting.value = true
  try {
    const res = applyProcessFormulaSync(
      props.processId,
      chosen.map((row) => row.formulaId),
      selectedFields.value,
    )
    if (!res.ok) {
      message.warning(res.message)
      return
    }
    const extra = res.revised ? `，其中 ${res.revised} 张已升版` : ''
    message.success(`已同步 ${res.count} 张配方${extra}`)
    emit('synced')
    emit('update:open', false)
  } finally {
    submitting.value = false
  }
}

function handleSync() {
  const chosen = rows.value.filter((row) => selectedKeys.value.includes(row.key) && row.hasDiff)
  if (!chosen.length) {
    message.warning('请勾选有差异的配方')
    return
  }
  const reviseCount = chosen.filter((row) => row.action === 'revise').length
  if (reviseCount) {
    Modal.confirm({
      title: '确认同步',
      content: `有 ${reviseCount} 张生效配方不能直接改，将先升版再写入新的待发布版本。是否继续同步？`,
      okText: '同步',
      onOk: () => doSync(),
    })
    return
  }
  doSync()
}
</script>

<style lang="less" scoped>
.sync-section {
  margin-bottom: 16px;
}

.sync-section-title {
  margin-bottom: 8px;
  font-size: 14px;
  font-weight: 600;
  color: #1f2329;
}

.sync-hint {
  margin: 8px 0 0;
  color: #86909c;
  font-size: 12px;
  line-height: 20px;
}
</style>
