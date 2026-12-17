<template>
  <!-- eslint-disable vue/no-mutating-props -->
  <div class="device-form-body">
    <div class="modal-basic-card section-block">
      <div class="section-title">基本信息</div>
      <a-form
        ref="formRef"
        :model="form"
        :rules="rules"
        layout="inline"
        class="header-form horizontal-form device-horizontal-form"
      >
        <a-row :gutter="[12, 12]" style="width: 100%">
          <a-col :span="8">
            <a-form-item label="设备编码" name="code">
              <a-input
                v-model:value="form.code"
                size="small"
                allow-clear
                placeholder="空则自动生成"
                style="width: 100%"
              />
            </a-form-item>
          </a-col>
          <a-col :span="8">
            <a-form-item label="设备名称" name="name">
              <a-input
                v-model:value="form.name"
                size="small"
                allow-clear
                placeholder="请输入设备名称"
                style="width: 100%"
              />
            </a-form-item>
          </a-col>
          <a-col :span="8">
            <a-form-item label="设备类型" name="category">
              <a-select
                v-model:value="form.category"
                size="small"
                :options="categoryOptions"
                placeholder="请选择"
                style="width: 100%"
              />
            </a-form-item>
          </a-col>

          <a-col :span="8">
            <a-form-item label="设备序列号" name="serialNo">
              <a-input
                v-model:value="form.serialNo"
                size="small"
                allow-clear
                placeholder="选填，厂家序列号"
                style="width: 100%"
              />
            </a-form-item>
          </a-col>
          <a-col :span="8">
            <a-form-item label="规格型号" name="model">
              <a-input
                v-model:value="form.model"
                size="small"
                allow-clear
                placeholder="选填"
                style="width: 100%"
              />
            </a-form-item>
          </a-col>
          <a-col :span="8">
            <a-form-item label="所属工作中心" name="workCenterId">
              <a-select
                v-model:value="form.workCenterId"
                size="small"
                :options="workCenterOptions"
                allow-clear
                show-search
                option-filter-prop="label"
                placeholder="请选择工作中心"
                style="width: 100%"
              />
            </a-form-item>
          </a-col>

          <a-col :span="8">
            <a-form-item label="安装位置" name="location">
              <a-input
                v-model:value="form.location"
                size="small"
                allow-clear
                placeholder="如：A区-01"
                style="width: 100%"
              />
            </a-form-item>
          </a-col>
          <a-col :span="8">
            <a-form-item label="设备状态" name="status">
              <a-select
                v-model:value="form.status"
                size="small"
                :options="EQUIPMENT_STATUS_OPTIONS"
                placeholder="请选择"
                style="width: 100%"
              />
            </a-form-item>
          </a-col>
          <a-col :span="8">
            <a-form-item label="库存存放点" name="asStockLocation" class="stock-loc-item">
              <a-checkbox v-model:checked="form.asStockLocation">作为库存存放点</a-checkbox>
            </a-form-item>
          </a-col>

          <a-col v-if="form.asStockLocation" :span="24">
            <p class="vessel-hint">
              勾选后保存会同步生成或更新库存「储罐位置」（同码挂接），供产出/投料选去向；罐容取公称容积与容积单位；库存责任人同步为位置仓管员。库存按重量记账时，液位体积靠产品「密度(kg/L)」折算，请在产品信息维护密度。
            </p>
          </a-col>
          <a-col v-if="form.asStockLocation" :span="8">
            <a-form-item label="中间罐" name="handoffTank" class="stock-loc-item">
              <a-checkbox v-model:checked="form.handoffTank">前后段交接罐</a-checkbox>
            </a-form-item>
          </a-col>
          <a-col v-if="form.asStockLocation && form.handoffTank" :span="24">
            <p class="vessel-hint">
              中间罐是现场真实的罐或池。罐内物料可以不填。一条生产路线只选一次领用罐或交出罐，计划上配了领用罐才出现这只罐。方池也记在这里。中间体是物料类型，不在设备上勾。
            </p>
          </a-col>
          <a-col v-if="form.asStockLocation && form.handoffTank" :span="8">
            <a-form-item label="罐内物料" name="handoffItemId">
              <MasterItemSelect
                v-model="form.handoffItemId"
                modal-title="选择罐内物料"
                placeholder="可不填"
              />
            </a-form-item>
          </a-col>
          <a-col v-if="form.asStockLocation" :span="8">
            <a-form-item label="库存责任人" name="stockKeeperName">
              <a-input
                v-model:value="form.stockKeeperName"
                size="small"
                allow-clear
                placeholder="同步到库存位置仓管员"
                style="width: 100%"
              />
            </a-form-item>
          </a-col>

          <template v-if="showCapacity">
            <a-col :span="8">
              <a-form-item label="公称容积" name="nominalCapacity">
                <a-input-number
                  v-model:value="form.nominalCapacity"
                  size="small"
                  :min="0.001"
                  :precision="3"
                  style="width: 100%"
                  placeholder="设计容积"
                />
              </a-form-item>
            </a-col>
            <a-col :span="8">
              <a-form-item label="工作容积" name="workingCapacity">
                <a-input-number
                  v-model:value="form.workingCapacity"
                  size="small"
                  :min="0.001"
                  :precision="3"
                  style="width: 100%"
                  placeholder="运行上限，可空"
                />
              </a-form-item>
            </a-col>
            <a-col :span="8">
              <a-form-item label="容积单位" name="capacityUnit">
                <a-select
                  v-model:value="form.capacityUnit"
                  size="small"
                  :options="CAPACITY_UNIT_OPTIONS"
                  placeholder="请选择"
                  style="width: 100%"
                />
              </a-form-item>
            </a-col>
            <template v-if="vessel">
              <a-col :span="8">
                <a-form-item label="占釜状态" name="occupyStatus">
                  <a-select
                    v-model:value="form.occupyStatus"
                    size="small"
                    :options="EQUIPMENT_OCCUPY_STATUS_OPTIONS"
                    placeholder="请选择"
                    style="width: 100%"
                  />
                </a-form-item>
              </a-col>
              <a-col v-if="holdsBatch" :span="8">
                <a-form-item label="占用批次" name="occupiedBatchNo">
                  <a-input
                    v-model:value="form.occupiedBatchNo"
                    size="small"
                    allow-clear
                    placeholder="当前占用批次号，可空"
                    style="width: 100%"
                  />
                </a-form-item>
              </a-col>
            </template>
          </template>

          <a-col :span="8">
            <a-form-item label="责任人" name="responsible">
              <a-input
                v-model:value="form.responsible"
                size="small"
                allow-clear
                placeholder="选填"
                style="width: 100%"
              />
            </a-form-item>
          </a-col>
          <a-col :span="8">
            <a-form-item label="生产厂家" name="manufacturer">
              <a-input
                v-model:value="form.manufacturer"
                size="small"
                allow-clear
                placeholder="选填"
                style="width: 100%"
              />
            </a-form-item>
          </a-col>
          <a-col :span="8">
            <a-form-item label="投用日期" name="installDate">
              <a-date-picker
                v-model:value="installDateValue"
                size="small"
                value-format="YYYY-MM-DD"
                style="width: 100%"
                allow-clear
                placeholder="请选择日期"
              />
            </a-form-item>
          </a-col>

          <a-col :span="24">
            <a-form-item label="备注" class="remark-item" name="remark">
              <a-textarea
                v-model:value="form.remark"
                :rows="3"
                allow-clear
                placeholder="选填"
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
import MasterItemSelect from '@/views/product-process/components/MasterItemSelect.vue'
import {
  CAPACITY_UNIT_OPTIONS,
  EQUIPMENT_OCCUPY_STATUS_OPTIONS,
  EQUIPMENT_STATUS_OPTIONS,
} from '@/mock/equipmentSeed'

const props = defineProps({
  form: { type: Object, required: true },
  rules: { type: Object, default: () => ({}) },
  categoryOptions: { type: Array, default: () => [] },
  workCenterOptions: { type: Array, default: () => [] },
  showCapacity: { type: Boolean, default: false },
  vessel: { type: Boolean, default: false },
  holdsBatch: { type: Boolean, default: false },
})

const form = props.form
const formRef = ref(null)

const installDateValue = computed({
  get: () => form.installDate || undefined,
  set: (v) => {
    form.installDate = v || ''
  },
})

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
.device-form-body {
  display: flex;
  flex-direction: column;
  gap: 8px;
  width: 100%;
  max-width: 100%;
  box-sizing: border-box;
}

.section-block {
  margin-bottom: 0;
  width: 100%;
  max-width: 100%;
  box-sizing: border-box;
  height: auto !important;
  overflow: visible !important;
  padding-bottom: 16px !important;
}

.section-title {
  margin-bottom: 8px;
  font-size: 14px;
  font-weight: 600;
  color: #1f2329;
}

.vessel-hint {
  margin: 0 0 4px 110px;
  padding: 8px 12px;
  font-size: 13px;
  line-height: 1.5;
  color: #307068;
  background: #e7f3f1;
  border-radius: 6px;
}

/* 统一标签列宽；覆盖 inline 表单 flex，高度随内容撑开 */
.device-horizontal-form {
  display: block !important;
  width: 100%;
  max-width: 100%;
  height: auto !important;
  overflow: visible !important;

  :deep(.ant-row) {
    max-width: 100%;
  }

  :deep(.ant-form-item-label) {
    flex: 0 0 110px !important;
    width: 110px !important;
    max-width: 110px !important;
    text-align: right;

    > label {
      width: 100%;
      justify-content: flex-end;
    }
  }

  :deep(.ant-form-item-control) {
    flex: 1 1 0 !important;
    min-width: 0 !important;
  }

  :deep(.ant-form-item .ant-input),
  :deep(.ant-form-item .ant-input-affix-wrapper),
  :deep(.ant-form-item .ant-select),
  :deep(.ant-form-item .ant-picker),
  :deep(.ant-form-item .ant-input-number) {
    width: 100% !important;
    max-width: 100%;
  }

  /* 备注：外层与 textarea 同高，避免框画出白卡 */
  :deep(.remark-item) {
    width: 100%;
    margin-top: 4px;
  }

  :deep(.remark-item .ant-form-item-label) {
    flex: 0 0 110px !important;
    width: 110px !important;
    max-width: 110px !important;
    align-self: flex-start;

    > label {
      height: auto;
      line-height: 22px;
      padding-top: 4px;
    }
  }

  :deep(.remark-item .ant-form-item-control-input),
  :deep(.remark-item .ant-form-item-control-input-content),
  :deep(.remark-item .ant-input-textarea) {
    height: auto !important;
    min-height: 72px;
    overflow: visible !important;
  }

  :deep(.remark-item textarea.ant-input) {
    width: 100% !important;
    height: auto !important;
    min-height: 72px !important;
    line-height: 1.5715 !important;
    resize: vertical;
    box-sizing: border-box;
  }
}

.stock-loc-item :deep(.ant-form-item-control-input) {
  min-height: 32px;
}

.stock-loc-item :deep(.ant-form-item-control-input-content) {
  display: flex;
  align-items: center;
  min-height: 32px;
}
</style>
