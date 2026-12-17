<template>
  <FormCreateShell page-mode :title="isEdit ? '编辑生产路线' : '新增生产路线'" @cancel="goBack">
    <template #footer>
      <a-button @click="goBack">取消</a-button>
      <a-button type="primary" :loading="saving" @click="handleSave">保存</a-button>
    </template>

    <div class="modal-basic-card">
      <div class="section-title">基本信息</div>
      <a-form layout="inline" class="horizontal-form">
        <a-row :gutter="[12, 8]" style="width: 100%">
          <a-col :span="8">
            <a-form-item label="路线编码" required>
              <a-input v-model:value="form.code" size="small" placeholder="请输入" />
            </a-form-item>
          </a-col>
          <a-col :span="8">
            <a-form-item label="路线名称" required>
              <a-input v-model:value="form.name" size="small" placeholder="请输入" />
            </a-form-item>
          </a-col>
          <a-col :span="8">
            <a-form-item label="状态">
              <a-select v-model:value="form.status" size="small" :options="statusOptions" />
            </a-form-item>
          </a-col>
          <a-col :span="8">
            <a-form-item>
              <template #label>
                领用罐
                <a-tooltip
                  title="这条路线从哪只罐领料。前后车间衔接时，后段路线选这只罐。生产计划配了领用罐才显示这只中间罐。"
                >
                  <QuestionCircleOutlined class="tip-icon" />
                </a-tooltip>
              </template>
              <a-select
                v-model:value="form.receiveTankId"
                size="small"
                allow-clear
                show-search
                option-filter-prop="label"
                placeholder="可不选"
                :options="tankDeviceOptions"
              />
            </a-form-item>
          </a-col>
          <a-col :span="8">
            <a-form-item>
              <template #label>
                交出罐
                <a-tooltip
                  title="这条路线的最终产出进哪只罐。前后车间衔接时，前段路线选这只罐。登记最后一段产出时，默认去向用这只罐。"
                >
                  <QuestionCircleOutlined class="tip-icon" />
                </a-tooltip>
              </template>
              <a-select
                v-model:value="form.deliverTankId"
                size="small"
                allow-clear
                show-search
                option-filter-prop="label"
                placeholder="可不选"
                :options="tankDeviceOptions"
              />
            </a-form-item>
          </a-col>
          <a-col :span="24">
            <a-form-item label="备注" class="remark-item">
              <a-textarea v-model:value="form.remark" :rows="2" size="small" />
            </a-form-item>
          </a-col>
        </a-row>
      </a-form>
    </div>

    <div class="form-block">
      <div class="section-title">配方段</div>
      <a-table
        :columns="stageColumns"
        :data-source="form.stages"
        row-key="id"
        size="small"
        :pagination="false"
      >
        <template #bodyCell="{ column, record, index }">
          <template v-if="column.key === 'formula'">
            <a-select
              v-model:value="record.formulaId"
              size="small"
              show-search
              option-filter-prop="label"
              style="width: 100%"
              placeholder="选择配方"
              :options="formulaOptions"
            />
          </template>
          <template v-else-if="column.key === 'action'">
            <a-button type="link" size="small" danger @click="form.stages.splice(index, 1)">
              删除
            </a-button>
          </template>
        </template>
      </a-table>
      <a-button type="primary" size="small" style="margin-top: 8px" @click="addStage">
        加一段
      </a-button>
    </div>

    <div class="form-block">
      <div class="section-title">交接</div>
      <a-table
        :columns="linkColumns"
        :data-source="form.links"
        row-key="id"
        size="small"
        :pagination="false"
      >
        <template #bodyCell="{ column, record, index }">
          <template v-if="column.key === 'from'">
            <a-select
              v-model:value="record.fromStageId"
              size="small"
              style="width: 100%"
              :options="stageOptions"
            />
          </template>
          <template v-else-if="column.key === 'to'">
            <a-select
              v-model:value="record.toStageId"
              size="small"
              style="width: 100%"
              :options="stageOptions"
            />
          </template>
          <template v-else-if="column.key === 'item'">
            <a-select
              v-model:value="record.itemId"
              size="small"
              show-search
              option-filter-prop="label"
              style="width: 100%"
              :options="itemOptions(record)"
            />
          </template>
          <template v-else-if="column.key === 'drive'">
            <a-select
              v-model:value="record.drive"
              size="small"
              style="width: 100%"
              :options="driveOptions"
            />
          </template>
          <template v-else-if="column.key === 'action'">
            <a-button type="link" size="small" danger @click="form.links.splice(index, 1)">
              删除
            </a-button>
          </template>
        </template>
      </a-table>
      <a-button type="primary" size="small" style="margin-top: 8px" @click="addLink">
        加交接
      </a-button>
      <p class="route-charge-hint">
        定槽：这条交接决定下一段开几槽。下一段指令等这种料，上游产出够一槽才放开。槽数按「上一槽交出
        ÷
        下一槽吃进」传递。汇罐：这种料进下一段的罐子，不参与开几槽，也不让下一段等它。同一段交出多种料时各加一行。酸浸现有交接都是定槽。沉锂里两路洗液汇进脱碳罐，脱碳只按沉锂尾水那条定槽。
      </p>
    </div>

    <div class="form-block">
      <div class="section-title">正推 / 反推预览</div>
      <a-form layout="inline" class="horizontal-form">
        <a-row :gutter="[12, 8]" style="width: 100%">
          <a-col :span="8">
            <a-form-item label="锚点段">
              <a-select v-model:value="preview.stageId" size="small" :options="stageOptions" />
            </a-form-item>
          </a-col>
          <a-col :span="8">
            <a-form-item label="方向">
              <a-radio-group v-model:value="preview.mode" size="small">
                <a-radio-button value="forward">按投料正推</a-radio-button>
                <a-radio-button value="backward">按产出反推</a-radio-button>
              </a-radio-group>
            </a-form-item>
          </a-col>
          <a-col :span="8">
            <a-form-item :label="preview.mode === 'backward' ? '目标产出' : '目标投料'">
              <a-input-number
                v-model:value="preview.qty"
                size="small"
                :min="0.001"
                addon-after="kg"
              />
            </a-form-item>
          </a-col>
        </a-row>
      </a-form>
      <a-table
        style="margin-top: 8px"
        :columns="previewColumns"
        :data-source="previewRows"
        row-key="stageId"
        size="small"
        :pagination="false"
      />
      <p class="route-charge-hint">
        可开批数就是这一段的指令张数，一批一张。不够一批为
        0，不开指令。不满一批：凑不满一批、先留着的量。后段按交接物料计，不是这一段的目标投料。
      </p>
    </div>
  </FormCreateShell>
</template>

<script setup>
import { computed, reactive, ref } from 'vue'
import { message } from 'ant-design-vue'
import { QuestionCircleOutlined } from '@ant-design/icons-vue'
import { useRoute } from 'vue-router'
import FormCreateShell from '@/components/FormCreateShell.vue'
import { useFormCreatePage } from '@/composables/useFormCreatePage'
import { getFormula, itemLabel, itemUnit, listFormulas } from '@/store/processFormulaStore'
import { getProductionRoute, saveProductionRoute } from '@/store/productionRouteStore'
import { listDevices } from '@/store/equipmentStore'
import { explodeProductionRoute } from '@/utils/productionRouteMath'
import { isSharedTankFeed } from '@/store/handoffTankStore'
import { formatQty } from '@/utils/numberFormat'

defineOptions({ name: 'ProductionRouteEditView' })

const route = useRoute()
const { goBack } = useFormCreatePage('/product-process/production-route')
const isEdit = computed(() => route.name === 'product-process-production-route-edit')
const saving = ref(false)
const form = reactive({
  code: '',
  name: '',
  status: 'active',
  remark: '',
  receiveTankId: undefined,
  deliverTankId: undefined,
  stages: [],
  links: [],
})
const preview = reactive({ stageId: '', mode: 'forward', qty: 1000 })

const statusOptions = [
  { value: 'active', label: '生效' },
  { value: 'inactive', label: '停用' },
]
const driveOptions = [
  { value: 'charge', label: '定槽' },
  { value: 'tank', label: '汇罐' },
]
const stageColumns = [
  { title: '配方', key: 'formula' },
  { title: '', key: 'action', width: 80 },
]
const tankDeviceOptions = computed(() =>
  listDevices()
    .filter((device) => device.asStockLocation)
    .map((device) => ({ value: device.id, label: `${device.code} ${device.name}` })),
)
const linkColumns = [
  { title: '上游段', key: 'from' },
  { title: '下游段', key: 'to' },
  { title: '交接物料', key: 'item' },
  { title: '作用', key: 'drive', width: 120 },
  { title: '', key: 'action', width: 80 },
]
const previewColumns = [
  { title: '配方', dataIndex: 'formulaName' },
  { title: '基准批量', dataIndex: 'baseText', width: 120, align: 'right' },
  { title: '目标投料', dataIndex: 'feedText', align: 'right' },
  { title: '目标产出', dataIndex: 'outputText', align: 'right' },
  { title: '可开批数', dataIndex: 'charges', width: 88, align: 'right' },
  { title: '指令张数', key: 'orderCount', dataIndex: 'charges', width: 88, align: 'right' },
  { title: '不满一批', dataIndex: 'remainText', align: 'right' },
  { title: '下达', dataIndex: 'holdText', width: 80 },
]

const formulaOptions = computed(() =>
  listFormulas()
    .filter((row) => row.status === 'active')
    .map((row) => ({ value: row.id, label: `${row.formulaNo || ''} ${row.name}` })),
)
const stageOptions = computed(() =>
  form.stages.map((row) => {
    const formula = getFormula(row.formulaId)
    return { value: row.id, label: formula ? `${formula.formulaNo} ${formula.name}` : '未选配方' }
  }),
)
const previewRows = computed(() => {
  const current = {
    receiveTankId: form.receiveTankId,
    stages: form.stages.map((row) => ({ ...row, formula: getFormula(row.formulaId) })),
    links: form.links,
  }
  if (!preview.stageId || !(preview.qty > 0)) return []
  return explodeProductionRoute(current, preview.stageId, preview.mode, preview.qty, {
    isTankFeed: isSharedTankFeed,
  }).map((row) => {
    const mainUnit = itemUnit(row.itemId) || 'kg'
    const handoffUnit = itemUnit(row.handoffItemId || row.itemId) || mainUnit
    return {
      ...row,
      feedText: row.targetFeed == null ? '—' : `${formatQty(row.targetFeed)} ${mainUnit}`,
      baseText: row.baseBatchQty > 0 ? `${formatQty(row.baseBatchQty)} ${mainUnit}` : '—',
      outputText: row.targetOutput == null ? '—' : `${formatQty(row.targetOutput)} ${mainUnit}`,
      remainText: row.remainderQty > 0 ? `${formatQty(row.remainderQty)} ${handoffUnit}` : '—',
      holdText: row.tankHold ? '等罐' : '可投',
    }
  })
})

function itemOptions(link) {
  const from = form.stages.find((row) => row.id === link.fromStageId)
  const formula = getFormula(from?.formulaId)
  return (formula?.outputs || []).map((row) => ({
    value: row.itemId,
    label: itemLabel(row.itemId),
  }))
}

function blankStage() {
  return {
    id: `st-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    formulaId: undefined,
  }
}

function addStage() {
  form.stages.push(blankStage())
}

function addLink() {
  form.links.push({
    id: `lk-${Date.now()}`,
    fromStageId: form.stages[0]?.id,
    toStageId: form.stages[1]?.id,
    itemId: undefined,
    drive: 'charge',
  })
}

function fillForm(record) {
  form.code = record?.code || ''
  form.name = record?.name || ''
  form.status = record?.status || 'active'
  form.remark = record?.remark || ''
  form.receiveTankId = record?.receiveTankId || undefined
  form.deliverTankId = record?.deliverTankId || undefined
  form.stages = (record?.stages || [blankStage(), blankStage()]).map((row) => ({ ...row }))
  form.links = (record?.links || []).map((row) => ({
    ...row,
    drive: row.drive === false ? 'tank' : 'charge',
  }))
  preview.stageId = form.stages[0]?.id || ''
  preview.mode = 'forward'
  preview.qty = 1000
}

if (isEdit.value) {
  const existing = getProductionRoute(route.params.id)
  if (!existing) message.warning('路线不存在')
  else if (existing.status === 'archived') {
    message.warning('已归档的生产路线不可编辑，请先取消归档')
    goBack()
  }
  fillForm(existing?.status === 'archived' ? null : existing)
} else {
  fillForm(null)
}

function handleSave() {
  saving.value = true
  try {
    saveProductionRoute(
      {
        code: form.code,
        name: form.name,
        status: form.status,
        remark: form.remark,
        receiveTankId: form.receiveTankId,
        deliverTankId: form.deliverTankId,
        stages: form.stages,
        links: form.links.map((row) => ({ ...row, drive: row.drive !== 'tank' })),
      },
      isEdit.value ? String(route.params.id) : undefined,
    )
    message.success('保存成功')
    goBack()
  } catch (error) {
    message.warning(error.message || '保存失败')
  } finally {
    saving.value = false
  }
}
</script>

<style scoped>
.modal-basic-card {
  margin-bottom: 0;
}

.form-block {
  margin-top: 0;
  padding: 12px 16px;
  background: #fff;
  border: 1px solid var(--divider, #e5e6eb);
  border-radius: 8px;
}

.section-title {
  margin-bottom: 8px;
  font-size: 16px;
  font-weight: 600;
  color: #1f2329;
}

.tip-icon {
  margin-left: 4px;
  color: #86909c;
}

.route-charge-hint {
  margin: 8px 0 0;
  color: #4e5969;
  font-size: 13px;
  line-height: 22px;
}
</style>
