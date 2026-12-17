<template>
  <div class="process-batch-page">
    <div class="table-card">
      <div class="toolbar">
        <span
          >只看运行液位与罐间转移，不当主数据入口。库存存放点在设备台账勾选「作为库存存放点」后自动挂接；料仓/堆场/库房不在这里。液位按罐容单位汇总；库存按重量记账时用产品密度(kg/L)折成体积。</span
        >
      </div>
      <a-table :columns="columns" :data-source="rows" row-key="id" size="small" :pagination="false">
        <template #bodyCell="{ column, record }">
          <template v-if="column.key === 'managerName'">{{ record.managerName || '—' }}</template>
          <template v-else-if="column.key === 'level'">
            <span>
              {{ record.level }} / {{ record.capacity }}
              <span v-if="record.capacityUnit" class="unit">{{ record.capacityUnit }}</span>
            </span>
            <a-tag v-if="record.missingDensity" color="warning" class="density-tag"
              >缺密度未全计</a-tag
            >
          </template>
          <template v-else-if="column.key === 'action'">
            <a-button type="link" size="small" @click="openTransfer(record)">罐间转移</a-button>
          </template>
        </template>
      </a-table>
    </div>
    <a-modal
      :open="open"
      title="罐间转移"
      :width="520"
      :mask-closable="false"
      @cancel="open = false"
      @ok="save"
    >
      <a-form layout="inline" class="horizontal-form">
        <a-row :gutter="[12, 8]" style="width: 100%">
          <a-col :span="24">
            <a-form-item label="源批次" required>
              <a-select v-model:value="form.batchId" size="small" :options="batchOptions" />
            </a-form-item>
          </a-col>
          <a-col :span="12">
            <a-form-item label="目标罐" required>
              <a-select v-model:value="form.toLocationId" size="small" :options="tankOptions" />
            </a-form-item>
          </a-col>
          <a-col :span="12">
            <a-form-item label="重量" required>
              <a-input-number v-model:value="form.qty" size="small" :min="0" style="width: 100%" />
            </a-form-item>
          </a-col>
        </a-row>
      </a-form>
    </a-modal>
  </div>
</template>

<script setup>
import { computed, reactive, ref } from 'vue'
import { message } from 'ant-design-vue'
import { itemLabel } from '@/store/processFormulaStore'
import {
  listMaterialBatches,
  listTanks,
  tankLevelDetail,
  transferTank,
} from '@/store/materialBatchStore'
import '@/styles/process-batch-page.less'

const open = ref(false)
const form = reactive({ batchId: undefined, toLocationId: undefined, qty: null })
const columns = [
  { title: '储罐', dataIndex: 'name', width: 160 },
  { title: '编码', dataIndex: 'code', width: 120 },
  { title: '仓管员', key: 'managerName', width: 100 },
  { title: '液位 / 罐容', key: 'level', align: 'right', width: 200 },
  { title: '操作', key: 'action', width: 120 },
]
const tankRows = computed(() => listTanks().filter((tank) => tank.kind === 'tank'))
const rows = computed(() =>
  tankRows.value.map((tank) => {
    const detail = tankLevelDetail(tank.id)
    return {
      ...tank,
      code: tank.code || '—',
      level: detail.level,
      capacity: detail.capacity,
      capacityUnit: detail.capacityUnit || tank.capacityUnit || '',
      missingDensity: detail.missingDensity,
    }
  }),
)
const tankOptions = computed(() => tankRows.value.map((t) => ({ value: t.id, label: t.name })))
const batchOptions = computed(() =>
  listMaterialBatches()
    .filter((b) => Number(b.qty) > 0 && tankRows.value.some((t) => t.id === b.locationId))
    .map((b) => ({ value: b.id, label: `${b.batchNo} ${itemLabel(b.itemId)} ${b.qty}` })),
)

function openTransfer(record) {
  form.toLocationId = tankRows.value.find((t) => t.id !== record.id)?.id
  open.value = true
}
function save() {
  try {
    transferTank(form)
    open.value = false
    message.success('罐间转移已过账')
  } catch (error) {
    message.error(error.message)
  }
}
</script>

<style scoped>
.unit {
  margin-left: 4px;
  color: rgba(0, 0, 0, 0.45);
  font-size: 12px;
}
.density-tag {
  margin-left: 8px;
}
</style>
