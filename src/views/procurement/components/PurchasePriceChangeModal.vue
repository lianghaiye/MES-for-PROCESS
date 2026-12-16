<template>
  <!-- 弹窗 / 整页双模式：pageMode 时用于采购变更管理发起与审核；contentOnly 嵌入详情页 -->
  <component
    :is="contentOnly ? 'div' : FormCreateShell"
    v-bind="shellBind"
    @cancel="handleCancel"
    @update:open="(val) => emit('update:open', val)"
  >
    <div class="price-change-body">
      <div v-if="needPickOrder" class="pick-order-block">
        <div class="section-title">选择采购订单</div>
        <a-form layout="inline" class="horizontal-form">
          <a-form-item label="采购订单" required>
            <a-select
              v-model:value="pickedOrderId"
              show-search
              allow-clear
              placeholder="请选择采购订单"
              :options="orderSelectOptions"
              option-filter-prop="label"
              style="min-width: 420px"
              size="small"
              @change="onPickOrder"
            />
          </a-form-item>
        </a-form>
        <div class="field-tip">仅可对「进行中 / 已完成」且无待审变更单的采购订单发起变更。</div>
      </div>

      <template v-if="activeOrder">
        <a-alert
          v-if="isReview"
          type="warning"
          show-icon
          class="pending-alert"
          message="待审核：通过后将回写采购订单；已入库数量仍按当时入库单价，未入库部分按新单价执行。通过前不可收货/入库/结算。"
        />
        <a-alert
          v-else-if="readOnly && pendingChange"
          type="info"
          show-icon
          class="pending-alert"
          :message="`变更单状态：${pendingChange.status || '—'}；关联采购单 ${pendingChange.purchaseOrderNo || '—'}。`"
        />

        <div class="section-block reason-block">
          <div class="section-title-row">
            <span class="section-title">变更原因</span>
          </div>
          <div v-if="isLocked" class="header-display">
            <div class="header-display-item">
              <span class="field-name">变更原因：</span>
              <span class="field-value">{{ form.reasonType || '—' }}</span>
            </div>
            <div class="header-display-item is-wide">
              <span class="field-name">变更说明：</span>
              <span class="field-value">{{ form.reason || '—' }}</span>
            </div>
          </div>
          <a-form v-else layout="inline" class="header-form">
            <a-row :gutter="[12, 8]" style="width: 100%">
              <a-col :span="8">
                <a-form-item label="变更原因" required>
                  <a-select
                    v-model:value="form.reasonType"
                    size="small"
                    :options="PURCHASE_PRICE_CHANGE_REASON_OPTIONS"
                    placeholder="请选择变更原因"
                    style="width: 100%"
                  />
                </a-form-item>
              </a-col>
              <a-col :span="16">
                <a-form-item label="变更说明">
                  <a-input
                    v-model:value="form.reason"
                    size="small"
                    placeholder="如：供应商调价、交期调整、合同变更（选填）"
                  />
                </a-form-item>
              </a-col>
            </a-row>
          </a-form>
        </div>

        <div class="section-block modal-basic-card" :class="{ 'is-collapsed': basicInfoCollapsed }">
          <div class="section-title-row">
            <span class="section-title">基本信息</span>
            <a-button type="link" size="small" class="collapse-btn" @click="toggleBasicInfo">
              {{ basicInfoCollapsed ? '展开' : '收起' }}
            </a-button>
          </div>
          <div v-show="!basicInfoCollapsed && isLocked" class="header-display">
            <div
              v-for="field in headerDisplayFields"
              :key="field.key"
              class="header-display-item"
              :class="{ 'is-changed': field.changed, 'is-full': field.fullRow }"
            >
              <div class="header-display-line">
                <span class="field-name">{{ field.label }}：</span>
                <span class="field-value">{{ field.value }}</span>
              </div>
              <FieldChangeHint :diff="field.diff" />
            </div>
          </div>
          <a-form v-show="!basicInfoCollapsed && !isLocked" layout="inline" class="header-form">
            <a-row :gutter="[12, 8]" style="width: 100%">
              <a-col :span="6">
                <a-form-item label="采购单号" :colon="false" class="plain-value-item">
                  <span class="plain-value">{{ activeOrder.orderNo || '—' }}</span>
                </a-form-item>
              </a-col>
              <a-col :span="6">
                <a-form-item label="采购类型" :class="{ 'is-changed': !!headerDiffs.applyType }">
                  <a-select
                    v-model:value="form.header.applyType"
                    size="small"
                    :options="applyTypeOpts"
                  />
                  <FieldChangeHint :diff="headerDiffs.applyType" />
                </a-form-item>
              </a-col>
              <a-col :span="6">
                <a-form-item label="紧急度" :class="{ 'is-changed': !!headerDiffs.urgency }">
                  <a-select
                    v-model:value="form.header.urgency"
                    size="small"
                    :options="urgencyOpts"
                  />
                  <FieldChangeHint :diff="headerDiffs.urgency" />
                </a-form-item>
              </a-col>
              <a-col :span="6">
                <a-form-item label="销售订单" :class="{ 'is-changed': !!headerDiffs.salesOrderNo }">
                  <SalesOrderSearchSelect v-model:value="form.header.salesOrderNo" size="small" />
                  <FieldChangeHint :diff="headerDiffs.salesOrderNo" />
                </a-form-item>
              </a-col>
              <a-col :span="6">
                <a-form-item label="合同编号" :class="{ 'is-changed': !!headerDiffs.contractNo }">
                  <ContractSelect
                    v-model="form.header.contractNo"
                    size="small"
                    cash-direction="支出"
                    contract-category="采购"
                    :preferred-supplier-name="form.header.supplier || ''"
                    placeholder="搜索选择支出合同，也可直接输入编号"
                  />
                  <FieldChangeHint :diff="headerDiffs.contractNo" />
                </a-form-item>
              </a-col>
              <a-col :span="6">
                <a-form-item label="采购员" :class="{ 'is-changed': !!headerDiffs.purchaser }">
                  <a-select
                    v-model:value="form.header.purchaser"
                    size="small"
                    show-search
                    :options="purchaserOpts"
                  />
                  <FieldChangeHint :diff="headerDiffs.purchaser" />
                </a-form-item>
              </a-col>
              <a-col :span="6">
                <a-form-item
                  label="供应商"
                  required
                  :class="{ 'is-changed': !!headerDiffs.supplier }"
                >
                  <PlanSupplierSelect
                    v-model:value="form.header.supplier"
                    :disabled="supplierChangeBlocked"
                    placeholder="请搜索或选择供应商"
                  />
                  <div v-if="supplierChangeBlocked" class="field-tip warn">
                    已有收货/入库，不可更换供应商
                  </div>
                  <FieldChangeHint :diff="headerDiffs.supplier" />
                </a-form-item>
              </a-col>
              <a-col :span="6">
                <a-form-item label="联系人" :class="{ 'is-changed': !!headerDiffs.contactPerson }">
                  <a-select
                    v-model:value="form.header.contactPerson"
                    size="small"
                    allow-clear
                    :options="contactOpts"
                    @change="onContactChange"
                  />
                  <FieldChangeHint :diff="headerDiffs.contactPerson" />
                </a-form-item>
              </a-col>
              <a-col :span="6">
                <a-form-item label="联系方式" :class="{ 'is-changed': !!headerDiffs.contactPhone }">
                  <a-input
                    v-model:value="form.header.contactPhone"
                    size="small"
                    placeholder="请输入 联系方式"
                  />
                  <FieldChangeHint :diff="headerDiffs.contactPhone" />
                </a-form-item>
              </a-col>
              <a-col :span="6">
                <a-form-item
                  label="结算类型"
                  :class="{ 'is-changed': !!headerDiffs.settlementType }"
                >
                  <a-select
                    v-model:value="form.header.settlementType"
                    size="small"
                    :options="settlementTypeOpts"
                  />
                  <FieldChangeHint :diff="headerDiffs.settlementType" />
                </a-form-item>
              </a-col>
              <a-col :span="6">
                <a-form-item
                  label="结算方式"
                  :class="{ 'is-changed': !!headerDiffs.settlementMethod }"
                >
                  <a-select
                    v-model:value="form.header.settlementMethod"
                    size="small"
                    :options="settlementMethodOpts"
                  />
                  <FieldChangeHint :diff="headerDiffs.settlementMethod" />
                </a-form-item>
              </a-col>
              <a-col :span="6">
                <a-form-item
                  label="结算周期"
                  :class="{ 'is-changed': !!headerDiffs.settlementCycle }"
                >
                  <a-select
                    v-model:value="form.header.settlementCycle"
                    size="small"
                    :options="settlementCycleOpts"
                  />
                  <FieldChangeHint :diff="headerDiffs.settlementCycle" />
                </a-form-item>
              </a-col>
              <a-col :span="6">
                <a-form-item
                  label="交货方式"
                  :class="{ 'is-changed': !!headerDiffs.deliveryMethod }"
                >
                  <a-select
                    v-model:value="form.header.deliveryMethod"
                    size="small"
                    :options="deliveryMethodOpts"
                  />
                  <FieldChangeHint :diff="headerDiffs.deliveryMethod" />
                </a-form-item>
              </a-col>
              <a-col :span="6">
                <a-form-item
                  label="供货期/天"
                  :class="{ 'is-changed': !!headerDiffs.leadTimeDays }"
                >
                  <a-input-number
                    v-model:value="form.header.leadTimeDays"
                    size="small"
                    :min="0"
                    style="width: 100%"
                  />
                  <FieldChangeHint :diff="headerDiffs.leadTimeDays" />
                </a-form-item>
              </a-col>
              <a-col :span="6">
                <a-form-item label="交货日期" :class="{ 'is-changed': !!headerDiffs.deliveryDate }">
                  <a-date-picker
                    v-model:value="form.header.deliveryDate"
                    size="small"
                    style="width: 100%"
                    placeholder="请选择交货日期"
                  />
                  <FieldChangeHint :diff="headerDiffs.deliveryDate" />
                </a-form-item>
              </a-col>
              <a-col :span="6">
                <a-form-item
                  label="收货位置"
                  :class="{ 'is-changed': !!headerDiffs.receivingLocationType }"
                >
                  <a-select
                    v-model:value="form.header.receivingLocationType"
                    size="small"
                    :options="inboundLocationTypeOptions"
                    @change="onHeaderLocationTypeChange"
                  />
                  <FieldChangeHint :diff="headerDiffs.receivingLocationType" />
                </a-form-item>
              </a-col>
              <a-col :span="6">
                <a-form-item
                  label="收货仓库"
                  :class="{ 'is-changed': !!headerDiffs.receivingWarehouse }"
                >
                  <a-select
                    v-model:value="form.header.receivingWarehouse"
                    size="small"
                    allow-clear
                    show-search
                    :placeholder="receivingPlacePlaceholder(form.header.receivingLocationType)"
                    :options="headerLocationOpts"
                    :filter-option="filterWarehouseOption"
                  />
                  <FieldChangeHint :diff="headerDiffs.receivingWarehouse" />
                </a-form-item>
              </a-col>
              <a-col :span="12">
                <a-form-item
                  label="交货地址"
                  :class="{ 'is-changed': !!headerDiffs.shippingAddress }"
                >
                  <a-input
                    v-model:value="form.header.shippingAddress"
                    size="small"
                    placeholder="请输入 交货地址"
                  />
                  <FieldChangeHint :diff="headerDiffs.shippingAddress" />
                </a-form-item>
              </a-col>
              <a-col :span="24">
                <a-form-item
                  label="备注"
                  class="remark-item"
                  :class="{ 'is-changed': !!headerDiffs.remark }"
                >
                  <a-textarea
                    v-model:value="form.header.remark"
                    :rows="2"
                    :maxlength="500"
                    show-count
                    placeholder="请输入备注"
                  />
                  <FieldChangeHint :diff="headerDiffs.remark" />
                </a-form-item>
              </a-col>
            </a-row>
          </a-form>
        </div>

        <div class="section-block lines-block">
          <div class="section-title-row">
            <span class="section-title">采购明细</span>
          </div>
          <div class="table-toolbar">
            <div class="toolbar-left">
              <a-button
                v-if="!isLocked"
                type="primary"
                size="small"
                :disabled="!activeOrder"
                @click="openProductPicker"
              >
                选择产品
              </a-button>
              <a-button class="tax-toggle-btn" size="small" @click="toggleTaxMode">
                切换为：{{ taxModeExcluding ? '计算含税' : '计算不含税' }}
              </a-button>
              <span class="tax-hint">{{ taxModeHint }}</span>
            </div>
            <a-radio-group v-model:value="columnDisplayMode" button-style="solid" size="small">
              <a-radio-button value="all">展示全部</a-radio-button>
              <a-radio-button value="inTax">仅展示含税</a-radio-button>
              <a-radio-button value="exTax">仅展示不含税</a-radio-button>
            </a-radio-group>
          </div>

          <a-table
            size="small"
            bordered
            row-key="poLineId"
            class="price-change-table"
            :columns="visibleColumns"
            :data-source="form.lines"
            :pagination="false"
            :row-class-name="lineRowClassName"
            :scroll="tableScroll"
          >
            <template #bodyCell="{ column, record }">
              <template v-if="column.key === 'productName'">
                <span>{{ record.productName || '—' }}</span>
                <a-tag v-if="record.isNewLine" color="blue" class="cancelled-tag">新增</a-tag>
                <a-tag v-if="record.cancelled" color="default" class="cancelled-tag">已取消</a-tag>
              </template>
              <template v-else-if="isMoneyKey(column.key)">
                {{ formatPurchasePriceChangeAbsMoney(record[column.key]) }}
              </template>
              <template v-else-if="column.key === 'newUnitPriceExTax'">
                <a-input-number
                  v-if="!isLocked && taxModeExcluding && !record.cancelled"
                  v-model:value="record.newUnitPriceExTax"
                  :min="0"
                  :precision="4"
                  :formatter="inputNumberFormatter"
                  :parser="inputNumberParser"
                  style="width: 100%"
                  @change="() => onPriceChange(record)"
                />
                <span v-else>{{
                  formatPurchasePriceChangeAbsMoney(record.newUnitPriceExTax)
                }}</span>
              </template>
              <template v-else-if="column.key === 'newUnitPriceInTax'">
                <a-input-number
                  v-if="!isLocked && !taxModeExcluding && !record.cancelled"
                  v-model:value="record.newUnitPriceInTax"
                  :min="0"
                  :precision="4"
                  :formatter="inputNumberFormatter"
                  :parser="inputNumberParser"
                  style="width: 100%"
                  @change="() => onPriceChange(record)"
                />
                <span v-else>{{
                  formatPurchasePriceChangeAbsMoney(record.newUnitPriceInTax)
                }}</span>
              </template>
              <template v-else-if="column.key === 'deltaAmountExTax'">
                <span :class="deltaClass(record.deltaAmountExTax)">
                  {{ formatPurchasePriceChangeMoney(record.deltaAmountExTax) }}
                </span>
              </template>
              <template v-else-if="column.key === 'deltaAmountInTax'">
                <span :class="deltaClass(record.deltaAmountInTax)">
                  {{ formatPurchasePriceChangeMoney(record.deltaAmountInTax) }}
                </span>
              </template>
              <template v-else-if="column.key === 'taxRate'">
                {{ formatTaxRate(record.taxRate) }}
              </template>
              <template v-else-if="column.key === 'purchaseUnit'">
                {{ record.purchaseUnit || (lineHasSettleUnit(record) ? '' : record.unit) || '—' }}
              </template>
              <template v-else-if="column.key === 'oldPurchaseQty'">
                {{ formatNumber(record.oldPurchaseQty) }}
              </template>
              <template v-else-if="column.key === 'newPurchaseQty'">
                <a-tooltip
                  v-if="!isLocked && !record.cancelled && isQtyLockedByFullReceipt(record)"
                  :title="
                    lineHasSettleUnit(record)
                      ? '已收/已入已等于结算数量，不可再改数量'
                      : '已收/已入已等于采购数量，不可再改数量'
                  "
                >
                  <span>{{ formatNumber(record.newPurchaseQty) }}</span>
                </a-tooltip>
                <a-input-number
                  v-else-if="!isLocked && !record.cancelled"
                  v-model:value="record.newPurchaseQty"
                  :min="lineHasSettleUnit(record) ? 0 : Number(record.receivedOrInboundQty) || 0"
                  :precision="4"
                  size="small"
                  :status="lineHasSettleUnit(record) ? '' : qtyInputStatus(record)"
                  style="width: 100%"
                  @blur="() => onPurchaseQtyBlur(record)"
                  @change="() => onPurchaseQtyChange(record)"
                />
                <span v-else>{{ formatNumber(record.newPurchaseQty) }}</span>
              </template>
              <template v-else-if="column.key === 'settleUnit'">
                {{ record.settleUnit || '—' }}
              </template>
              <template v-else-if="column.key === 'oldSettleQty'">
                {{ lineHasSettleUnit(record) ? formatNumber(record.oldQty) : '—' }}
              </template>
              <template v-else-if="column.key === 'newSettleQty'">
                <template v-if="lineHasSettleUnit(record)">
                  <a-tooltip
                    v-if="!isLocked && !record.cancelled && isQtyLockedByFullReceipt(record)"
                    title="已收/已入已等于结算数量，不可再改数量"
                  >
                    <a-input-number
                      :value="record.newQty"
                      disabled
                      :precision="4"
                      size="small"
                      style="width: 100%"
                    />
                  </a-tooltip>
                  <a-input-number
                    v-else-if="!isLocked && !record.cancelled"
                    v-model:value="record.newQty"
                    :min="Number(record.receivedOrInboundQty) || 0"
                    :precision="4"
                    size="small"
                    :status="qtyInputStatus(record)"
                    style="width: 100%"
                    @blur="() => onSettleQtyBlur(record)"
                    @change="() => onSettleQtyChange(record)"
                  />
                  <span v-else>{{ formatNumber(record.newQty) }}</span>
                </template>
                <span v-else>—</span>
              </template>
              <template v-else-if="column.key === 'receivedOrInboundQty'">
                {{ formatNumber(record.receivedOrInboundQty) }}
              </template>
              <template v-else-if="column.key === 'oldDeliveryDate'">
                {{ record.oldDeliveryDate || '—' }}
              </template>
              <template v-else-if="column.key === 'newDeliveryDate'">
                <a-date-picker
                  v-if="!isLocked && !record.cancelled"
                  v-model:value="record.newDeliveryDate"
                  value-format="YYYY-MM-DD"
                  size="small"
                  style="width: 100%"
                />
                <span v-else>{{ record.newDeliveryDate || '—' }}</span>
              </template>
              <template v-else-if="column.key === 'action'">
                <template v-if="isLocked">
                  <a-tag v-if="record.isNewLine" color="blue">新增</a-tag>
                  <a-tag v-else-if="record.cancelled" color="default">已取消</a-tag>
                  <span v-else>—</span>
                </template>
                <a-space v-else :size="0">
                  <a-button
                    type="link"
                    size="small"
                    :disabled="record.cancelled"
                    @click="copyLine(record)"
                  >
                    复制
                  </a-button>
                  <a-button
                    v-if="record.isNewLine"
                    type="link"
                    size="small"
                    danger
                    @click="removeNewLine(record)"
                  >
                    删除
                  </a-button>
                  <a-button
                    v-else-if="record.cancelled"
                    type="link"
                    size="small"
                    @click="toggleCancelLine(record)"
                  >
                    恢复
                  </a-button>
                  <a-tooltip
                    v-else-if="!canCancelPurchasePriceChangeLine(record)"
                    title="该明细已生成收货单或入库单，无法取消行"
                  >
                    <a-button type="link" size="small" disabled>取消行</a-button>
                  </a-tooltip>
                  <a-button
                    v-else
                    type="link"
                    size="small"
                    danger
                    @click="toggleCancelLine(record)"
                  >
                    取消行
                  </a-button>
                </a-space>
              </template>
              <template v-else>
                {{ record[column.dataIndex] || '—' }}
              </template>
            </template>
          </a-table>

          <div class="summary-bar">
            <template v-if="showExTaxColumns">
              <span
                >原行金额（不含税）
                {{ formatPurchasePriceChangeAbsMoney(summary.oldAmountExTax) }}</span
              >
            </template>
            <template v-if="showInTaxColumns">
              <span
                >原行金额（含税）
                {{ formatPurchasePriceChangeAbsMoney(summary.oldAmountInTax) }}</span
              >
            </template>
            <template v-if="showExTaxColumns">
              <span
                >变更后（不含税）
                {{ formatPurchasePriceChangeAbsMoney(summary.newAmountExTax) }}</span
              >
            </template>
            <template v-if="showInTaxColumns">
              <span
                >变更后（含税）
                {{ formatPurchasePriceChangeAbsMoney(summary.newAmountInTax) }}</span
              >
            </template>
            <span v-if="showExTaxColumns" :class="deltaClass(summary.deltaAmountExTax)">
              差额（不含税） {{ formatPurchasePriceChangeMoney(summary.deltaAmountExTax) }}
            </span>
            <span v-if="showInTaxColumns" :class="deltaClass(summary.deltaAmountInTax)">
              差额（含税） {{ formatPurchasePriceChangeMoney(summary.deltaAmountInTax) }}
            </span>
            <span>已改 {{ summary.changedCount }} 行</span>
            <span v-if="headerChangedCount">已改 {{ headerChangedCount }} 项订单信息</span>
          </div>
          <p class="hint">
            除采购单号外，订单基本信息均可变更。有结算单位时，采购数量和结算数量分别填写，不按换算比例互相改写，金额按结算数量计算。新结算数量须
            ≥ 已收/已入。已有收货/入库时不能更换供应商。
          </p>
        </div>
      </template>
    </div>

    <SelectBomMaterialModal
      v-model:open="productPickerOpen"
      title="添加产品"
      :multiple="true"
      picker-default-item-type="产品"
      :include-spu-templates="false"
      hide-material-drawing
      @selected="onProductsSelected"
    />

    <template v-if="!contentOnly" #footer>
      <a-button @click="handleCancel">{{ readOnly ? '返回' : '取消' }}</a-button>
      <template v-if="isReview">
        <a-button danger @click="handleReject">驳回</a-button>
        <a-button type="primary" @click="handleApprove">通过</a-button>
      </template>
      <template v-else-if="!readOnly">
        <a-button :disabled="!activeOrder" @click="handleSaveDraft"> 保存 </a-button>
        <a-button type="primary" :disabled="!activeOrder" @click="handleSubmit">
          {{ isRejectedExisting ? '再次提交' : '保存并提交' }}
        </a-button>
      </template>
    </template>
  </component>
</template>

<script>
export default { name: 'PurchasePriceChangeModal' }
</script>

<script setup>
import { computed, defineComponent, h, reactive, ref, watch } from 'vue'
import { message } from 'ant-design-vue'
import dayjs from 'dayjs'
import {
  formatNumber,
  formatTaxRate,
  inputNumberFormatter,
  inputNumberParser,
} from '@/utils/numberFormat'
import FormCreateShell from '@/components/FormCreateShell.vue'
import { useFormCreateModal } from '@/composables/useFormCreateModal'
import SelectBomMaterialModal from '@/views/product-process/components/SelectBomMaterialModal.vue'
import { productInfoState } from '@/store/productInfoStore'
import { materialInfoState } from '@/store/materialInfoStore'
import PlanSupplierSelect from '@/views/planning/components/PlanSupplierSelect.vue'
import ContractSelect from '@/views/sales/components/ContractSelect.vue'
import SalesOrderSearchSelect from './SalesOrderSearchSelect.vue'
import { warehouseState } from '@/store/warehouseStore'
import { resolvePurchaseUnit, convertStockDemandToPurchase } from '@/utils/purchaseUomConvert'
import { hasSettleUnit } from '@/utils/settleUnit'
import { resolvePurchaseListPrice } from '@/utils/tradePrice'
import {
  PURCHASE_PRICE_CHANGE_REASON_OPTIONS,
  PURCHASE_PRICE_CHANGE_STATUS,
  buildPurchasePriceChangeDraftLines,
  buildPurchasePriceChangeNewLine,
  canCancelPurchasePriceChangeLine,
  copyPurchasePriceChangeDraftLine,
  formatPurchasePriceChangeAbsMoney,
  formatPurchasePriceChangeMoney,
  listPurchaseOrderChangeHeaderDiffs,
  normalizePurchasePriceChangeLine,
  purchaseOrderHasAnyReceiptOrInbound,
  PURCHASE_ORDER_CHANGE_HEADER_KEYS,
  PURCHASE_ORDER_CHANGE_HEADER_LABELS,
  recalcPurchasePriceChangeLine,
  snapshotPurchaseOrderChangeHeader,
  summarizePurchasePriceChangeLines,
} from '@/utils/purchasePriceChange'
import {
  applyTypeOptions,
  contactOptions,
  deliveryMethodOptions,
  purchaserOptions,
  settlementCycleOptions,
  settlementMethodOptions,
  settlementTypeOptions,
} from '@/mock/purchaseOrderOptions'
import {
  clearLocationIfTypeMismatch,
  inboundLocationTypeLabel,
  inboundLocationTypeOptions,
  locationOptionsForType,
  receivingPlacePlaceholder,
} from '@/utils/inboundBatchDisplay'
import {
  approvePurchasePriceChange,
  canApplyPurchasePriceChange,
  getBlockingPurchasePriceChange,
  rejectPurchasePriceChange,
  resolvePurchaseOrderChangeStatus,
  submitExistingPurchasePriceChange,
  submitPurchasePriceChange,
  updatePurchasePriceChange,
} from '@/store/purchasePriceChangeStore'
import { getPurchaseOrderById, purchaseOrderState } from '@/store/purchaseOrderStore'

const FieldChangeHint = defineComponent({
  name: 'FieldChangeHint',
  props: {
    diff: { type: Object, default: null },
  },
  setup(props) {
    return () => {
      if (!props.diff) return null
      return h('div', { class: 'field-change-hint' }, [
        h('span', `原${props.diff.label}：${props.diff.oldValue}`),
        h('span', { class: 'hint-arrow', 'aria-hidden': 'true' }, '→'),
        h('span', `新${props.diff.label}：${props.diff.newValue}`),
      ])
    }
  },
})

const props = defineProps({
  open: { type: Boolean, default: false },
  pageMode: { type: Boolean, default: false },
  /** 详情 Tab 内嵌：不重复页头 */
  contentOnly: { type: Boolean, default: false },
  listPath: { type: String, default: '/procurement/order-changes' },
  purchaseOrder: { type: Object, default: null },
  pendingChange: { type: Object, default: null },
  /** 新建页预选采购订单 id */
  initialPurchaseOrderId: { type: String, default: '' },
  /** 变更单独立详情：只读，不跳采购订单 */
  readOnly: { type: Boolean, default: false },
})

const emit = defineEmits(['update:open', 'done'])

const pickedOrderId = ref(undefined)
const pickedOrder = ref(null)

const activeOrder = computed(() => props.purchaseOrder || pickedOrder.value)
const activePending = computed(() => props.pendingChange || null)
const isReview = computed(
  () => !props.readOnly && activePending.value?.status === PURCHASE_PRICE_CHANGE_STATUS.PENDING,
)
/** 审核页或详情页：字段不可编辑 */
const isLocked = computed(() => props.readOnly || isReview.value)
const isEditableExisting = computed(
  () =>
    !props.readOnly &&
    (activePending.value?.status === PURCHASE_PRICE_CHANGE_STATUS.DRAFT ||
      activePending.value?.status === PURCHASE_PRICE_CHANGE_STATUS.REJECTED),
)
const isRejectedExisting = computed(
  () => activePending.value?.status === PURCHASE_PRICE_CHANGE_STATUS.REJECTED,
)
const needPickOrder = computed(
  () => props.pageMode && !props.pendingChange && !activeOrder.value && !props.readOnly,
)

const {
  shellTitle,
  handleCancel: shellCancel,
  closeAfterSave,
} = useFormCreateModal(props, emit, {
  listPath: props.listPath,
  getTitle: () => {
    if (props.readOnly && activePending.value?.changeNo) {
      return `变更单详情 · ${activePending.value.changeNo}`
    }
    if (isReview.value && activePending.value?.changeNo) {
      return `审核订单变更 · ${activePending.value.changeNo}`
    }
    if (isEditableExisting.value && activePending.value?.changeNo) {
      return `编辑订单变更 · ${activePending.value.changeNo}`
    }
    if (activeOrder.value?.orderNo) return `订单变更 · ${activeOrder.value.orderNo}`
    return '发起订单变更'
  },
})

/** 详情内嵌用普通 div，避免再套一层整页壳 */
const shellBind = computed(() => {
  if (props.contentOnly) return { class: 'price-change-detail-embed' }
  return {
    pageMode: props.pageMode,
    open: props.open,
    title: shellTitle.value,
    width: '96%',
    maskClosable: false,
    destroyOnClose: true,
    class: 'price-change-form-shell',
  }
})

const productPickerOpen = ref(false)

/** 可选采购单：进行中/已完成；有草稿/待审则 disabled */
const orderSelectOptions = computed(() => {
  void purchaseOrderState.orders
  return (purchaseOrderState.orders || [])
    .filter((o) => canApplyPurchasePriceChange(o))
    .map((o) => {
      const changeStatus = resolvePurchaseOrderChangeStatus(o.id)
      const blocked = Boolean(getBlockingPurchasePriceChange(o.id))
      const statusText = changeStatus === '-' ? '无变更' : changeStatus
      return {
        label: `${o.orderNo || o.id} · ${o.supplier || '—'} · ${statusText}`,
        value: o.id,
        disabled: blocked,
      }
    })
})

const taxModeExcluding = ref(true)
const columnDisplayMode = ref('all')
const exTaxColumnKeys = new Set([
  'oldUnitPriceExTax',
  'oldAmountExTax',
  'newUnitPriceExTax',
  'newAmountExTax',
  'deltaAmountExTax',
])
const inTaxColumnKeys = new Set([
  'oldUnitPriceInTax',
  'oldAmountInTax',
  'newUnitPriceInTax',
  'newAmountInTax',
  'deltaAmountInTax',
])

const taxModeHint = computed(() =>
  taxModeExcluding.value
    ? '当前：按不含税单价录入，系统自动反算含税价'
    : '当前：按含税单价录入，系统自动反算不含税价',
)

const basicInfoCollapsed = ref(false)

function toHeaderDraft(source = {}) {
  const snap = snapshotPurchaseOrderChangeHeader(source)
  return {
    ...snap,
    deliveryDate: snap.deliveryDate ? dayjs(snap.deliveryDate) : null,
    leadTimeDays: snap.leadTimeDays === '' ? null : snap.leadTimeDays,
    contactPerson: snap.contactPerson || undefined,
    receivingWarehouse: snap.receivingWarehouse || undefined,
    supplier: snap.supplier || undefined,
  }
}

function formatHeaderValue(key, value) {
  const text = value == null || value === '' ? '' : String(value)
  if (!text) return '—'
  if (key === 'receivingLocationType') return inboundLocationTypeLabel(text)
  return text
}

const form = reactive({
  reasonType: undefined,
  reason: '',
  headerOld: snapshotPurchaseOrderChangeHeader({}),
  header: toHeaderDraft({}),
  lines: [],
})

const supplierChangeBlocked = computed(() =>
  purchaseOrderHasAnyReceiptOrInbound(activeOrder.value || {}),
)

const headerDiffList = computed(() =>
  listPurchaseOrderChangeHeaderDiffs(
    form.headerOld,
    snapshotPurchaseOrderChangeHeader(form.header),
  ),
)

const headerDiffs = computed(() => {
  const map = {}
  headerDiffList.value.forEach((item) => {
    map[item.key] = item
  })
  return map
})

const headerChangedCount = computed(() => headerDiffList.value.length)

const headerDisplayFields = computed(() => {
  const snap = snapshotPurchaseOrderChangeHeader(form.header)
  return [
    {
      key: 'orderNo',
      label: '采购单号',
      value: activeOrder.value?.orderNo || '—',
      changed: false,
      diff: null,
      fullRow: false,
    },
    ...PURCHASE_ORDER_CHANGE_HEADER_KEYS.map((key) => ({
      key,
      label: PURCHASE_ORDER_CHANGE_HEADER_LABELS[key] || key,
      value: formatHeaderValue(key, snap[key]),
      changed: Boolean(headerDiffs.value[key]),
      diff: headerDiffs.value[key] || null,
      fullRow: key === 'remark',
    })),
  ]
})

const applyTypeOpts = applyTypeOptions.map((v) => ({ label: v, value: v }))
const urgencyOpts = [
  { label: '特急', value: '特急' },
  { label: '紧急', value: '紧急' },
  { label: '正常', value: '正常' },
]
const purchaserOpts = purchaserOptions.map((v) => ({ label: v, value: v }))
const contactOpts = contactOptions.map((c) => ({ label: c.label, value: c.value, phone: c.phone }))
const settlementTypeOpts = settlementTypeOptions.map((v) => ({ label: v, value: v }))
const settlementMethodOpts = settlementMethodOptions.map((v) => ({ label: v, value: v }))
const settlementCycleOpts = settlementCycleOptions.map((v) => ({ label: v, value: v }))
const deliveryMethodOpts = deliveryMethodOptions.map((v) => ({ label: v, value: v }))
const headerLocationOpts = computed(() => {
  void warehouseState.warehouses
  return locationOptionsForType(form.header.receivingLocationType)
})

function filterWarehouseOption(input, option) {
  return (option?.label || '').toLowerCase().includes(String(input || '').toLowerCase())
}

function toggleBasicInfo() {
  basicInfoCollapsed.value = !basicInfoCollapsed.value
}

function onContactChange(name) {
  const hit = contactOpts.find((item) => item.value === name)
  if (hit?.phone) form.header.contactPhone = hit.phone
}

function onHeaderLocationTypeChange() {
  form.header.receivingWarehouse =
    clearLocationIfTypeMismatch(
      form.header.receivingWarehouse,
      form.header.receivingLocationType,
    ) || undefined
}

const moneyKeys = new Set([
  'oldUnitPriceExTax',
  'oldUnitPriceInTax',
  'oldAmountExTax',
  'oldAmountInTax',
  'newAmountExTax',
  'newAmountInTax',
])

function isMoneyKey(key) {
  return moneyKeys.has(key)
}

const allColumns = [
  {
    title: '物料名称',
    key: 'productName',
    dataIndex: 'productName',
    width: 168,
    ellipsis: true,
    fixed: 'left',
  },
  { title: '物料编码', dataIndex: 'productCode', width: 120, ellipsis: true },
  { title: '规格型号', dataIndex: 'specModel', width: 120, ellipsis: true },
  { title: '采购单位', key: 'purchaseUnit', width: 80 },
  { title: '原采购数量', key: 'oldPurchaseQty', width: 100, align: 'right' },
  { title: '新采购数量', key: 'newPurchaseQty', width: 110, align: 'right' },
  { title: '结算单位', key: 'settleUnit', width: 80 },
  { title: '原结算数量', key: 'oldSettleQty', width: 100, align: 'right' },
  { title: '新结算数量', key: 'newSettleQty', width: 110, align: 'right' },
  { title: '已收/已入', key: 'receivedOrInboundQty', width: 88, align: 'right' },
  { title: '原交期', key: 'oldDeliveryDate', width: 104 },
  { title: '新交期', key: 'newDeliveryDate', width: 124 },
  { title: '税率', key: 'taxRate', width: 80, align: 'right' },
  { title: '原单价（不含税）', key: 'oldUnitPriceExTax', width: 122, align: 'right' },
  { title: '原单价（含税）', key: 'oldUnitPriceInTax', width: 110, align: 'right' },
  { title: '原金额（不含税）', key: 'oldAmountExTax', width: 122, align: 'right' },
  { title: '原金额（含税）', key: 'oldAmountInTax', width: 110, align: 'right' },
  { title: '新单价（不含税）', key: 'newUnitPriceExTax', width: 130, align: 'right' },
  { title: '新单价（含税）', key: 'newUnitPriceInTax', width: 120, align: 'right' },
  { title: '新金额（不含税）', key: 'newAmountExTax', width: 122, align: 'right' },
  { title: '新金额（含税）', key: 'newAmountInTax', width: 110, align: 'right' },
  { title: '差额（不含税）', key: 'deltaAmountExTax', width: 118, align: 'right' },
  { title: '差额（含税）', key: 'deltaAmountInTax', width: 110, align: 'right' },
  { title: '操作', key: 'action', width: 148, align: 'center', fixed: 'right' },
]

const showExTaxColumns = computed(() => columnDisplayMode.value !== 'inTax')
const showInTaxColumns = computed(() => columnDisplayMode.value !== 'exTax')

const visibleColumns = computed(() =>
  allColumns.filter((col) => {
    if (!showExTaxColumns.value && exTaxColumnKeys.has(col.key)) return false
    if (!showInTaxColumns.value && inTaxColumnKeys.has(col.key)) return false
    return true
  }),
)

const tableScrollX = computed(() =>
  visibleColumns.value.reduce((sum, col) => sum + (Number(col.width) || 100), 0),
)

const tableScroll = computed(() => {
  if (props.contentOnly) return { x: tableScrollX.value }
  return {
    x: tableScrollX.value,
    y: props.pageMode ? 'calc(100vh - 360px)' : 'calc(100vh - 420px)',
  }
})

const summary = computed(() => summarizePurchasePriceChangeLines(form.lines))

function lineRowClassName(record) {
  return record.cancelled ? 'line-cancelled' : ''
}

function assignHeader(oldSource, newSource) {
  form.headerOld = snapshotPurchaseOrderChangeHeader(oldSource)
  form.header = toHeaderDraft(newSource)
}

function loadFromOrder(order) {
  form.reasonType = undefined
  form.reason = ''
  assignHeader(order, order)
  taxModeExcluding.value = true
  form.lines = buildPurchasePriceChangeDraftLines(order)
}

function loadFromPending(pending) {
  form.reasonType = pending.reasonType
  form.reason = pending.reason || ''
  const order = getPurchaseOrderById(pending.purchaseOrderId) || {}
  const oldSource = pending.headerOld || order
  const newSource = pending.headerNew || {
    ...snapshotPurchaseOrderChangeHeader(order),
    supplier: pending.newSupplierName || pending.newSupplierId || order.supplier || '',
  }
  assignHeader(oldSource, newSource)
  taxModeExcluding.value = pending.taxModeExcluding !== false
  form.lines = (pending.lines || []).map((row) => {
    const poLine = (order.lineItems || []).find((line) => line.id === row.poLineId)
    const filled = { ...row }
    if (!filled.purchaseUnit && poLine?.unit) filled.purchaseUnit = poLine.unit
    if (filled.standardUnitWeight == null && poLine?.standardUnitWeight != null) {
      filled.standardUnitWeight = poLine.standardUnitWeight
    }
    if (!filled.settleUnit && poLine?.settleUnit) filled.settleUnit = poLine.settleUnit
    return normalizePurchasePriceChangeLine(filled, taxModeExcluding.value)
  })
}

function onPickOrder(id) {
  const order = getPurchaseOrderById(id)
  pickedOrder.value = order
  if (order) loadFromOrder(order)
  else {
    form.lines = []
    form.reasonType = undefined
    form.reason = ''
    assignHeader({}, {})
  }
}

watch(
  () => [
    props.open,
    props.pageMode,
    props.purchaseOrder?.id,
    props.pendingChange?.id,
    props.initialPurchaseOrderId,
  ],
  () => {
    if (!props.pageMode && !props.open) return
    columnDisplayMode.value = 'all'
    if (props.pendingChange) {
      pickedOrderId.value = props.pendingChange.purchaseOrderId
      pickedOrder.value = getPurchaseOrderById(props.pendingChange.purchaseOrderId)
      loadFromPending(props.pendingChange)
      return
    }
    if (!props.purchaseOrder && !props.pendingChange) {
      pickedOrder.value = null
      form.lines = []
      form.reasonType = undefined
      form.reason = ''
      if (props.initialPurchaseOrderId) {
        pickedOrderId.value = props.initialPurchaseOrderId
        onPickOrder(props.initialPurchaseOrderId)
      } else {
        pickedOrderId.value = undefined
      }
      return
    }
    if (props.purchaseOrder) {
      pickedOrderId.value = props.purchaseOrder.id
      pickedOrder.value = props.purchaseOrder
      loadFromOrder(props.purchaseOrder)
    }
  },
  { immediate: true },
)

/** 已收/已入已达原采购数量时，新数量锁定不可改 */
function isQtyLockedByFullReceipt(record) {
  const received = Number(record?.receivedOrInboundQty) || 0
  const oldQty = Number(record?.oldQty) || 0
  if (oldQty <= 1e-9) return false
  return received + 1e-9 >= oldQty
}

function qtyInputStatus(record) {
  const min = Number(record.receivedOrInboundQty) || 0
  const val = Number(record.newQty)
  if (!Number.isFinite(val)) return ''
  return val + 1e-9 < min ? 'error' : ''
}

function onPriceChange(record) {
  recalcPurchasePriceChangeLine(record, {
    taxModeExcluding: taxModeExcluding.value,
  })
}

function lineHasSettleUnit(record) {
  return hasSettleUnit(record)
}

function onPurchaseQtyChange(record) {
  if (!lineHasSettleUnit(record)) record.newQty = record.newPurchaseQty
  onPriceChange(record)
}

function onPurchaseQtyBlur(record) {
  onSettleQtyBlur(record)
}

function onSettleQtyChange(record) {
  onPriceChange(record)
}

function onSettleQtyBlur(record) {
  const min = Number(record.receivedOrInboundQty) || 0
  const val = Number(record.newQty) || 0
  if (val + 1e-9 < min) {
    message.warning(
      `${lineHasSettleUnit(record) ? '新结算数量' : '新采购数量'}不能小于已收/已入数量 ${min}`,
    )
    record.newQty = min
    if (!lineHasSettleUnit(record)) record.newPurchaseQty = min
    onPriceChange(record)
  }
}

function toggleCancelLine(record) {
  if (record.cancelled) {
    record.cancelled = false
    if (!record.oldCancelled) {
      record.newQty = record.oldQty
      record.newPurchaseQty = record.oldPurchaseQty
    }
    onPriceChange(record)
    return
  }
  if (!canCancelPurchasePriceChangeLine(record)) {
    message.warning('该明细已生成收货单或入库单，无法取消行')
    return
  }
  record.cancelled = true
  onPriceChange(record)
  message.info('已标记取消行：该物料不再采购，明细仍保留在订单履历，审核通过后生效。')
}

watch(columnDisplayMode, (mode) => {
  if (mode === 'inTax') taxModeExcluding.value = false
  if (mode === 'exTax') taxModeExcluding.value = true
})

function toggleTaxMode() {
  taxModeExcluding.value = !taxModeExcluding.value
}

function deltaClass(val) {
  const n = Number(val) || 0
  if (n > 0) return 'delta-up'
  if (n < 0) return 'delta-down'
  return ''
}

function handleCancel() {
  shellCancel()
}

function openProductPicker() {
  if (!activeOrder.value) {
    message.warning('请先选择采购订单')
    return
  }
  productPickerOpen.value = true
}

function resolveMasterRecord(payload) {
  if (!payload?.id) return null
  if (payload.itemType === '产品') {
    return productInfoState.products.find((item) => item.id === payload.id) || null
  }
  return (
    materialInfoState.materials.find((item) => item.id === payload.id) ||
    productInfoState.products.find((item) => item.id === payload.id) ||
    null
  )
}

function mapPickerToChangeDraft(payload) {
  const order = activeOrder.value
  const master = resolveMasterRecord(payload)
  const unitPrice =
    resolvePurchaseListPrice(master, { supplierName: order?.supplier }).price ||
    Number(payload.unitPrice) ||
    0
  const converted = convertStockDemandToPurchase(1, master || payload)
  const purchaseUnit = converted.purchaseUnit || resolvePurchaseUnit(master || payload) || '个'
  const settleUnit = master?.settleUnit || payload.settleUnit || ''
  const standardUnitWeight = master?.standardUnitWeight ?? payload.standardUnitWeight
  return buildPurchasePriceChangeNewLine({
    productId: payload.id || master?.id || '',
    productCode: payload.code || '',
    productName: payload.name || '',
    specModel: payload.specModel || master?.specModel || '',
    material: payload.material || master?.material || '',
    itemType: payload.itemType || '物料',
    category: payload.categoryName || master?.categoryName || '',
    variantSummary: master?.variantSummary || payload.variantSummary || '',
    unit: settleUnit || purchaseUnit,
    purchaseUnit,
    settleUnit,
    standardUnitWeight,
    taxRate: Number(master?.inputTaxRate ?? 13),
    newUnitPriceExTax: unitPrice,
    newQty: 1,
    newPurchaseQty: 1,
    newDeliveryDate: String(order?.deliveryDate || '').slice(0, 10),
    receivingLocationType: order?.receivingLocationType || '',
    receivingWarehouse: order?.receivingWarehouse || '',
  })
}

function onProductsSelected(rows) {
  const list = (Array.isArray(rows) ? rows : [rows]).filter((row) => row && row.pickType !== 'spu')
  if (!list.length) {
    message.warning('请选择产品')
    return
  }
  let added = 0
  list.forEach((payload) => {
    const code = payload.code || ''
    if (!code) return
    if (form.lines.some((line) => line.isNewLine && line.productCode === code && !line.cancelled)) {
      return
    }
    form.lines.push(mapPickerToChangeDraft(payload))
    added += 1
  })
  if (!added) {
    message.info('所选产品已在本次变更的新增明细中，未重复添加')
    return
  }
  message.success(`已新增 ${added} 行明细`)
}

function copyLine(record) {
  if (!record || record.cancelled) return
  const draft = copyPurchasePriceChangeDraftLine(record)
  if (!draft) return
  const idx = form.lines.findIndex((row) => row.poLineId === record.poLineId)
  if (idx >= 0) form.lines.splice(idx + 1, 0, draft)
  else form.lines.push(draft)
  message.success(`已复制「${draft.productName || draft.productCode || '明细'}」为新增行`)
}

function removeNewLine(record) {
  if (!record?.isNewLine) return
  const idx = form.lines.findIndex((row) => row.poLineId === record.poLineId)
  if (idx >= 0) form.lines.splice(idx, 1)
}

function buildSubmitArgs() {
  return {
    purchaseOrder: activeOrder.value,
    lines: form.lines,
    reasonType: form.reasonType,
    reason: form.reason,
    taxModeExcluding: taxModeExcluding.value,
    headerOld: form.headerOld,
    headerNew: snapshotPurchaseOrderChangeHeader(form.header),
  }
}

/** 新建暂存草稿，或编辑态仅保存内容 */
function handleSaveDraft() {
  if (!activeOrder.value) {
    message.warning('请先选择采购订单')
    return
  }
  const args = buildSubmitArgs()
  let res
  if (isEditableExisting.value && activePending.value?.id) {
    res = updatePurchasePriceChange(activePending.value.id, args)
  } else {
    res = submitPurchasePriceChange({ ...args, asDraft: true })
  }
  if (!res.ok) {
    message.warning(res.message)
    return
  }
  message.success(res.message)
  emit('done')
  closeAfterSave()
}

function handleSubmit() {
  if (!activeOrder.value) {
    message.warning('请先选择采购订单')
    return
  }
  const args = buildSubmitArgs()
  let res
  if (isEditableExisting.value && activePending.value?.id) {
    const saved = updatePurchasePriceChange(activePending.value.id, args)
    if (!saved.ok) {
      message.warning(saved.message)
      return
    }
    res = submitExistingPurchasePriceChange(activePending.value.id)
  } else {
    res = submitPurchasePriceChange({ ...args, asDraft: false })
  }
  if (!res.ok) {
    message.warning(res.message)
    return
  }
  message.success(res.message)
  emit('done')
  closeAfterSave()
}

function handleApprove() {
  const pending = activePending.value
  if (!pending?.id) {
    message.warning('未找到待审变更单')
    return
  }
  const res = approvePurchasePriceChange(pending.id)
  if (!res.ok) {
    message.warning(res.message)
    return
  }
  message.success(res.message)
  emit('done')
  closeAfterSave()
}

function handleReject() {
  const pending = activePending.value
  if (!pending?.id) {
    message.warning('未找到待审变更单')
    return
  }
  const res = rejectPurchasePriceChange(pending.id)
  if (!res.ok) {
    message.warning(res.message)
    return
  }
  message.success(res.message)
  emit('done')
  closeAfterSave()
}
</script>

<style lang="less" scoped>
.price-change-body {
  min-height: 120px;
}

.pick-order-block {
  margin-bottom: 16px;
  padding: 12px 16px;
  background: #fff;
  border: 1px solid #e5e6eb;
  border-radius: 8px;
}

.section-title {
  margin-bottom: 8px;
  font-size: 14px;
  font-weight: 600;
  color: #1f2329;
}

.field-tip {
  margin-top: 8px;
  font-size: 12px;
  color: rgba(0, 0, 0, 0.45);
}

.pending-alert {
  margin-bottom: 12px;
}

.modal-basic-card,
.reason-block,
.lines-block {
  margin-bottom: 12px;
  padding: 12px 16px;
  background: #fff;
  border: 1px solid var(--divider, #e5e6eb);
  border-radius: 8px;
}

.section-title-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 8px;

  .section-title {
    margin-bottom: 0;
  }
}

.collapse-btn {
  padding: 0;
}

.header-display {
  display: flex;
  flex-wrap: wrap;
}

.header-display-item {
  width: 25%;
  min-width: 180px;
  padding: 6px 10px;
  box-sizing: border-box;

  &.is-wide {
    width: 75%;
    min-width: 240px;
  }

  &.is-full {
    width: 100%;
  }

  &.is-changed {
    background: #fff7e6;
  }
}

.header-display-line {
  display: flex;
  align-items: flex-start;
  min-width: 0;
}

.field-name {
  flex: 0 0 auto;
  color: rgba(0, 0, 0, 0.45);
  font-size: 13px;
  line-height: 22px;
  white-space: nowrap;
}

.field-value {
  min-width: 0;
  color: rgba(0, 0, 0, 0.88);
  font-size: 13px;
  line-height: 22px;
  word-break: break-all;
}

.plain-value-item {
  :deep(.ant-form-item-row) {
    align-items: center;
  }

  :deep(.ant-form-item-label) {
    padding-top: 0;
  }
}

.plain-value {
  color: #1f2329;
  font-size: 13px;
  line-height: 22px;
}

.header-form {
  :deep(.ant-form-item) {
    width: 100%;
    margin-bottom: 0;
    margin-inline-end: 0;
  }

  :deep(.ant-form-item-row) {
    flex-wrap: nowrap;
    align-items: flex-start;
  }

  :deep(.ant-form-item-label) {
    flex: 0 0 auto;
    padding-top: 4px;

    > label {
      height: 24px;
      line-height: 24px;
      font-size: 13px;
      white-space: nowrap;
    }
  }

  :deep(.ant-form-item-control) {
    flex: 1;
    min-width: 0;
  }

  :deep(.ant-form-item.is-changed .ant-select-selector),
  :deep(.ant-form-item.is-changed .ant-input),
  :deep(.ant-form-item.is-changed .ant-input-number),
  :deep(.ant-form-item.is-changed .ant-picker) {
    background: #fff7e6;
    border-color: #ffd591;
  }
}

:deep(.field-change-hint) {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  margin-top: 6px;
  font-size: 12px;
  line-height: 1.5;
  color: #d46b08;
}

:deep(.hint-arrow) {
  margin: 0 8px;
}

.info-value {
  color: #1f2329;
  font-size: 14px;
}

.field-tip.warn {
  color: #d46b08;
}

.horizontal-form {
  width: 100%;

  :deep(.ant-form-item) {
    margin-bottom: 0;
  }
}

.table-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 8px;
}

.toolbar-left {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
}

.tax-toggle-btn {
  color: #1677ff;
  border-color: #91caff;
  background: #e6f4ff;
}

.tax-hint {
  font-size: 12px;
  color: rgba(0, 0, 0, 0.45);
}

.summary-bar {
  display: flex;
  flex-wrap: wrap;
  gap: 16px;
  margin-top: 12px;
  font-size: 13px;
  color: rgba(0, 0, 0, 0.85);
}

.hint {
  margin: 8px 0 0;
  font-size: 12px;
  color: rgba(0, 0, 0, 0.45);
}

.delta-up {
  color: #cf1322;
}

.delta-down {
  color: #389e0d;
}

.cancelled-tag {
  margin-left: 6px;
}

.price-change-table {
  :deep(tr.line-cancelled > td) {
    color: rgba(0, 0, 0, 0.35);
    background: #fafafa;
  }
}
</style>
