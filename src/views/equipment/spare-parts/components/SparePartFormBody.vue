<template>
  <!-- eslint-disable vue/no-mutating-props -->
  <div class="spare-form-body">
    <div class="modal-basic-card section-block">
      <div class="section-title">基本信息</div>
      <a-form
        ref="formRef"
        layout="inline"
        class="header-form horizontal-form"
        :model="form"
        :rules="rules"
      >
        <a-row :gutter="[12, 12]" style="width: 100%">
          <a-col :span="8">
            <a-form-item label="备件编码" name="code">
              <a-input
                v-model:value="form.code"
                size="small"
                allow-clear
                placeholder="空则自动生成"
                :disabled="isEdit"
                style="width: 100%"
              />
            </a-form-item>
          </a-col>
          <a-col :span="8">
            <a-form-item label="备件名称" name="name" required>
              <a-input
                v-model:value="form.name"
                size="small"
                allow-clear
                placeholder="请输入"
                style="width: 100%"
              />
            </a-form-item>
          </a-col>
          <a-col :span="8">
            <a-form-item label="备件类型" name="categoryId">
              <a-select
                v-model:value="form.categoryId"
                size="small"
                allow-clear
                show-search
                option-filter-prop="label"
                placeholder="请选择备件分类"
                :options="categoryOpts"
                style="width: 100%"
              />
            </a-form-item>
          </a-col>
          <a-col :span="8">
            <a-form-item label="规格型号" name="spec">
              <a-input
                v-model:value="form.spec"
                size="small"
                allow-clear
                placeholder="选填"
                style="width: 100%"
              />
            </a-form-item>
          </a-col>
          <a-col :span="8">
            <a-form-item label="材质" name="material">
              <a-input
                v-model:value="form.material"
                size="small"
                allow-clear
                placeholder="选填"
                style="width: 100%"
              />
            </a-form-item>
          </a-col>
          <a-col :span="8">
            <a-form-item label="单位" name="unit" required>
              <a-select
                v-model:value="form.unit"
                size="small"
                allow-clear
                show-search
                option-filter-prop="label"
                :options="spareUnitOpts"
                placeholder="请选择单位"
                style="width: 100%"
              />
            </a-form-item>
          </a-col>
          <a-col :span="8">
            <a-form-item label="默认仓库" name="defaultWarehouseId">
              <a-select
                v-model:value="form.defaultWarehouseId"
                size="small"
                allow-clear
                show-search
                option-filter-prop="label"
                placeholder="请选择仓库"
                :options="warehouseOpts"
                style="width: 100%"
              />
            </a-form-item>
          </a-col>
          <a-col :span="24">
            <a-form-item label="备注" class="remark-item" name="remark">
              <a-textarea
                v-model:value="form.remark"
                :rows="2"
                size="small"
                allow-clear
                placeholder="选填"
                style="width: 100%"
              />
            </a-form-item>
          </a-col>
        </a-row>
      </a-form>
    </div>

    <div class="modal-basic-card section-block">
      <div class="section-title">采购</div>
      <a-table
        :columns="purchaseSupplierColumns"
        :data-source="form.purchaseSuppliers"
        row-key="id"
        size="small"
        bordered
        :pagination="false"
        :locale="{ emptyText: '暂无供应商，请添加明细行' }"
      >
        <template #bodyCell="{ column, record }">
          <template v-if="column.key === 'supplierName'">
            <PlanSupplierSelect
              :value="record.supplierName"
              size="small"
              placeholder="请选择供应商"
              @update:value="(v) => onPurchaseSupplierChange(record, v)"
            />
          </template>
          <template v-else-if="column.key === 'supplierType'">
            {{ record.supplierType || '—' }}
          </template>
          <template v-else-if="column.key === 'unitPriceExTax'">
            <a-input-number
              v-model:value="record.unitPriceExTax"
              size="small"
              :min="0"
              :precision="2"
              placeholder="不含税"
              style="width: 100%"
            />
          </template>
          <template v-else-if="column.key === 'unitPriceInclTax'">
            {{ formatMoney(calcPurchasePriceInclTax(record.unitPriceExTax, form.inputTaxRate)) }}
          </template>
          <template v-else-if="column.key === 'currency'">
            <a-select
              v-model:value="record.currency"
              size="small"
              :options="PURCHASE_CURRENCY_OPTIONS"
              style="width: 100%"
            />
          </template>
          <template v-else-if="column.key === 'leadTimeDays'">
            <a-input-number
              v-model:value="record.leadTimeDays"
              size="small"
              :min="0"
              :precision="0"
              placeholder="天"
              style="width: 100%"
            />
          </template>
          <template v-else-if="column.key === 'actions'">
            <a-button type="text" size="small" danger @click="removePurchaseSupplier(record)">
              <DeleteOutlined />
            </a-button>
          </template>
        </template>
      </a-table>
      <a class="add-line-link" @click.prevent="addPurchaseSupplier">添加明细行</a>
      <a-form layout="inline" class="horizontal-form" style="margin-top: 12px">
        <a-row :gutter="[12, 12]" style="width: 100%">
          <a-col :span="8">
            <a-form-item label="进项税">
              <a-input-number
                v-model:value="form.inputTaxRate"
                size="small"
                :min="0"
                :max="100"
                :precision="2"
                placeholder="进项税率"
                style="width: 100%"
                addon-after="%"
              />
            </a-form-item>
          </a-col>
        </a-row>
      </a-form>
    </div>

    <div class="modal-basic-card section-block">
      <div class="section-title">预警信息</div>
      <a-form layout="inline" class="horizontal-form">
        <a-row :gutter="[12, 12]" style="width: 100%">
          <a-col :span="8">
            <a-form-item label="库存预警">
              <a-switch v-model:checked="form.stockAlertEnabled" />
            </a-form-item>
          </a-col>
          <a-col v-if="form.stockAlertEnabled" :span="8">
            <a-form-item label="最高库存">
              <a-input-number
                v-model:value="form.maxStockQty"
                size="small"
                :min="0"
                :precision="2"
                placeholder="请输入"
                style="width: 100%"
              />
            </a-form-item>
          </a-col>
          <a-col v-if="form.stockAlertEnabled" :span="8">
            <a-form-item label="最低库存">
              <a-input-number
                v-model:value="form.minStockQty"
                size="small"
                :min="0"
                :precision="2"
                placeholder="请输入"
                style="width: 100%"
              />
            </a-form-item>
          </a-col>
        </a-row>
      </a-form>
    </div>
  </div>
</template>

<script setup>
/* eslint-disable vue/no-mutating-props */
import { computed, ref } from 'vue'
import { getSpareUnitOptions, unitState } from '@/store/unitStore'
import { DeleteOutlined } from '@ant-design/icons-vue'
import PlanSupplierSelect from '@/views/planning/components/PlanSupplierSelect.vue'
import {
  PURCHASE_CURRENCY_OPTIONS,
  calcPurchasePriceInclTax,
  createEmptyPurchaseSupplier,
  resolveSupplierTypeLabel,
} from '@/utils/purchaseSuppliers'

const props = defineProps({
  form: { type: Object, required: true },
  isEdit: { type: Boolean, default: false },
  categoryOpts: { type: Array, default: () => [] },
  warehouseOpts: { type: Array, default: () => [] },
})

/** 与 props.form 同一引用，避免模板直接绑 prop 触发 mutating-props */
const form = props.form

const formRef = ref(null)

const spareUnitOpts = computed(() => {
  void unitState.units
  const opts = getSpareUnitOptions()
  const current = String(form.unit || '').trim()
  if (current && !opts.some((o) => o.value === current)) {
    opts.unshift({ label: current, value: current })
  }
  return opts
})

const rules = {
  name: [{ required: true, message: '请输入备件名称', trigger: 'blur' }],
  unit: [{ required: true, message: '请选择单位', trigger: 'change' }],
}

const purchaseSupplierColumns = [
  { title: '供应商', key: 'supplierName', width: 180 },
  { title: '供应商类型', key: 'supplierType', width: 140 },
  { title: '采购单价（不含税）', key: 'unitPriceExTax', width: 140 },
  { title: '采购单价（含税）', key: 'unitPriceInclTax', width: 130, align: 'right' },
  { title: '币种', key: 'currency', width: 100 },
  { title: '供货期(天)', key: 'leadTimeDays', width: 110 },
  { title: '操作', key: 'actions', width: 64, align: 'center' },
]

function formatMoney(v) {
  if (v == null || v === '' || Number.isNaN(Number(v))) return '—'
  return Number(v).toFixed(2)
}

function addPurchaseSupplier() {
  if (!Array.isArray(form.purchaseSuppliers)) form.purchaseSuppliers = []
  form.purchaseSuppliers.push(createEmptyPurchaseSupplier())
}

function onPurchaseSupplierChange(record, name) {
  record.supplierName = name || ''
  record.supplierType = resolveSupplierTypeLabel(name) || ''
}

function removePurchaseSupplier(record) {
  const list = form.purchaseSuppliers || []
  const idx = list.findIndex((r) => r.id === record.id)
  if (idx >= 0) list.splice(idx, 1)
}

defineExpose({
  validate: async () => {
    try {
      await formRef.value?.validate()
      return true
    } catch {
      return false
    }
  },
})
</script>

<style lang="less" scoped>
.spare-form-body {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.section-block {
  margin-bottom: 0;
}

.section-title {
  margin-bottom: 8px;
  font-size: 14px;
  font-weight: 600;
  color: #1f2329;
}

.add-line-link {
  display: inline-block;
  margin-top: 8px;
  color: #1677ff;
  cursor: pointer;
}
</style>
