<template>
  <a-modal
    :open="open"
    :title="`导入${conf?.label || ''}`"
    :width="720"
    :mask-closable="false"
    destroy-on-close
    @cancel="handleClose"
  >
    <div class="import-body">
      <a-alert
        v-if="conf"
        type="info"
        show-icon
        :message="conf.notes"
        style="margin-bottom: 12px"
      />
      <a-space style="margin-bottom: 12px">
        <a-button size="small" @click="downloadTemplate">下载模板</a-button>
        <a-upload :before-upload="beforeUpload" :show-upload-list="false" accept=".csv,text/csv">
          <a-button type="primary" size="small">选择 CSV 文件</a-button>
        </a-upload>
        <span v-if="fileName" class="file-name">{{ fileName }}</span>
      </a-space>

      <template v-if="preview">
        <div class="stat">
          可导入 <b>{{ preview.rows.length }}</b> 行
          <span v-if="preview.errs.length" class="err">
            · 校验失败 {{ preview.errs.length }} 行
          </span>
        </div>
        <a-table
          v-if="preview.errs.length"
          size="small"
          bordered
          :pagination="false"
          :data-source="preview.errs"
          :columns="errColumns"
          row-key="line"
          style="margin-bottom: 12px"
        />
        <a-table
          size="small"
          bordered
          :pagination="{ pageSize: 5, size: 'small' }"
          :data-source="preview.rows"
          :columns="previewColumns"
          :row-key="(_, i) => i"
        />
      </template>
    </div>
    <template #footer>
      <a-button @click="handleClose">取消</a-button>
      <a-button
        type="primary"
        :disabled="!preview?.rows?.length"
        :loading="submitting"
        @click="handleApply"
      >
        确认导入 ({{ preview?.rows?.length || 0 }})
      </a-button>
    </template>
  </a-modal>
</template>

<script setup>
import { computed, ref, watch } from 'vue'
import { message } from 'ant-design-vue'
import {
  EQUIPMENT_IMPORT_KINDS,
  applyEquipmentImport,
  downloadEquipmentImportTemplate,
  parseEquipmentCsv,
  validateEquipmentImport,
} from '@/utils/equipmentImport'

const props = defineProps({
  open: { type: Boolean, default: false },
  /** categories | devices | inspItems | mainItems */
  kind: { type: String, required: true },
})
const emit = defineEmits(['update:open', 'imported'])

const fileName = ref('')
const preview = ref(null)
const submitting = ref(false)

const conf = computed(() => EQUIPMENT_IMPORT_KINDS[props.kind])

const errColumns = [
  { title: '行号', dataIndex: 'line', width: 72 },
  { title: '原因', dataIndex: 'msg' },
]

const previewColumns = computed(() => {
  if (!preview.value?.rows?.length) return []
  const keys = Object.keys(preview.value.rows[0])
  return keys.map((k) => ({
    title: k,
    dataIndex: k,
    key: k,
    ellipsis: true,
    width: 120,
  }))
})

watch(
  () => props.open,
  (v) => {
    if (!v) {
      fileName.value = ''
      preview.value = null
    }
  },
)

function downloadTemplate() {
  downloadEquipmentImportTemplate(props.kind)
}

function beforeUpload(file) {
  const reader = new FileReader()
  reader.onload = () => {
    fileName.value = file.name
    const table = parseEquipmentCsv(String(reader.result || ''))
    const res = validateEquipmentImport(props.kind, table)
    if (res.fatal) {
      message.error(res.errs[0]?.msg || '模板不正确')
      preview.value = { rows: [], errs: res.errs }
      return
    }
    preview.value = res
    if (!res.rows.length) message.warning('没有可导入的有效行')
    else if (res.errs.length) message.warning(`有 ${res.errs.length} 行校验失败，已排除`)
    else message.success(`解析成功 ${res.rows.length} 行`)
  }
  reader.readAsText(file, 'UTF-8')
  return false
}

function handleApply() {
  if (!preview.value?.rows?.length) return
  submitting.value = true
  try {
    const res = applyEquipmentImport(props.kind, preview.value.rows)
    if (res.fail.length) {
      message.warning(`成功 ${res.ok} 条，失败 ${res.fail.length} 条`)
    } else {
      message.success(`成功导入 ${res.ok} 条`)
    }
    emit('imported', res)
    emit('update:open', false)
  } finally {
    submitting.value = false
  }
}

function handleClose() {
  emit('update:open', false)
}
</script>

<style lang="less" scoped>
.file-name {
  font-size: 12px;
  color: #4e5969;
}
.stat {
  margin-bottom: 8px;
  font-size: 13px;
  .err {
    color: #dc2626;
  }
}
</style>
