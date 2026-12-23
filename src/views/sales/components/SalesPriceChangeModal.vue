<template>
  <component
    :is="contentOnly ? 'div' : FormCreateShell"
    v-bind="shellBind"
    @cancel="handleCancel"
    @update:open="(val) => emit('update:open', val)"
  >
    <div class="price-change-body" :class="{ 'is-review': isLocked }">
      <div v-if="needPickOrder" class="section-block pick-order-block">
        <div class="section-title-row">
          <span class="section-title">选择销售订单</span>
        </div>
        <a-form layout="vertical">
          <a-form-item label="进行中订单" required>
            <a-select
              v-model:value="pickedOrderId"
              show-search
              allow-clear
              placeholder="请选择销售订单"
              :options="orderSelectOptions"
              option-filter-prop="label"
              style="width: 100%"
              @change="onPickOrder"
            />
          </a-form-item>
          <div class="field-tip">
            仅可对「进行中」且无待审变更单的销售订单发起变更。已有待审变更的订单不可选，选项中展示变更状态。
          </div>
        </a-form>
      </div>

      <template v-if="activeOrder || (readOnly && activePending)">
        <a-alert
          v-if="isReview"
          type="warning"
          show-icon
          class="pending-alert"
          message="待审核：通过后将回写基本信息与销售明细（含新增行、数量、交期、税率、单价、折扣、取消行）。后续发货按变更后数量与单价计算。"
        />

        <div class="section-block reason-block">
          <div class="section-title-row">
            <span class="section-title">变更原因</span>
          </div>
          <div v-if="isLocked" class="meta-display reason-meta">
            <div class="header-display-item">
              <span class="field-name">变更原因：</span>
              <span class="field-value">{{ formatReasonTypes(form.reasonType) }}</span>
            </div>
            <div class="header-display-item is-wide">
              <span class="field-name">变更说明：</span>
              <span class="field-value">{{ form.reason || '—' }}</span>
            </div>
          </div>
          <a-form v-else layout="inline" class="header-form reason-form">
            <a-row :gutter="[12, 8]" style="width: 100%">
              <a-col :span="8">
                <a-form-item label="变更原因" required>
                  <a-select
                    v-model:value="form.reasonType"
                    mode="multiple"
                    size="small"
                    :options="PRICE_CHANGE_REASON_OPTIONS"
                    placeholder="请选择变更原因"
                    :max-tag-count="2"
                    style="width: 100%"
                  />
                </a-form-item>
              </a-col>
              <a-col :span="16">
                <a-form-item label="变更说明">
                  <a-input
                    v-model:value="form.reason"
                    size="small"
                    placeholder="如：客户减量、交期顺延、未发货部分按新单价/含量结算（选填）"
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
                <a-form-item label="销售单号" :colon="false" class="plain-value-item">
                  <span class="plain-value">{{ form.orderNo || '—' }}</span>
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
                <a-form-item label="合同类型" :class="{ 'is-changed': !!headerDiffs.contractType }">
                  <a-select
                    v-model:value="form.header.contractType"
                    size="small"
                    :options="contractTypeOpts"
                  />
                  <FieldChangeHint :diff="headerDiffs.contractType" />
                </a-form-item>
              </a-col>
              <a-col :span="6">
                <a-form-item label="合同编号" :class="{ 'is-changed': !!headerDiffs.contractNo }">
                  <a-input
                    v-model:value="form.header.contractNo"
                    size="small"
                    placeholder="请输入 合同编号"
                  />
                  <FieldChangeHint :diff="headerDiffs.contractNo" />
                </a-form-item>
              </a-col>
              <a-col :span="6">
                <a-form-item label="订单类型" :class="{ 'is-changed': !!headerDiffs.orderType }">
                  <a-select
                    v-model:value="form.header.orderType"
                    size="small"
                    :options="orderTypeOpts"
                  />
                  <FieldChangeHint :diff="headerDiffs.orderType" />
                </a-form-item>
              </a-col>
              <a-col :span="6">
                <a-form-item
                  label="客户名称"
                  required
                  :class="{ 'is-changed': !!headerDiffs.customerName }"
                >
                  <CustomerSelect
                    v-model="form.header.customerName"
                    size="small"
                    placeholder="请搜索或选择客户名称"
                    @change="onCustomerChange"
                  />
                  <FieldChangeHint :diff="headerDiffs.customerName" />
                </a-form-item>
              </a-col>
              <a-col :span="6">
                <a-form-item label="联系人" :class="{ 'is-changed': !!headerDiffs.contactPerson }">
                  <a-select
                    v-model:value="form.header.contactPerson"
                    size="small"
                    placeholder="请选择 联系人"
                    allow-clear
                    :options="contactOpts"
                    @change="onContactChange"
                  />
                  <FieldChangeHint :diff="headerDiffs.contactPerson" />
                </a-form-item>
              </a-col>
              <a-col :span="6">
                <a-form-item
                  label="联系人电话"
                  :class="{ 'is-changed': !!headerDiffs.contactPhone }"
                >
                  <a-input
                    v-model:value="form.header.contactPhone"
                    size="small"
                    placeholder="请输入 联系人电话"
                  />
                  <FieldChangeHint :diff="headerDiffs.contactPhone" />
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
                  label="交货地址"
                  :class="{ 'is-changed': !!headerDiffs.deliveryAddress }"
                >
                  <a-input
                    v-model:value="form.header.deliveryAddress"
                    size="small"
                    placeholder="请输入 交货地址"
                  />
                  <FieldChangeHint :diff="headerDiffs.deliveryAddress" />
                </a-form-item>
              </a-col>
              <a-col :span="6">
                <a-form-item label="收货人" :class="{ 'is-changed': !!headerDiffs.consignee }">
                  <a-input
                    v-model:value="form.header.consignee"
                    size="small"
                    placeholder="请输入 收货人"
                  />
                  <FieldChangeHint :diff="headerDiffs.consignee" />
                </a-form-item>
              </a-col>
              <a-col :span="6">
                <a-form-item
                  label="收货人电话"
                  :class="{ 'is-changed': !!headerDiffs.consigneePhone }"
                >
                  <a-input
                    v-model:value="form.header.consigneePhone"
                    size="small"
                    placeholder="请输入 收货人电话"
                  />
                  <FieldChangeHint :diff="headerDiffs.consigneePhone" />
                </a-form-item>
              </a-col>
              <a-col :span="6">
                <a-form-item label="交货日期" :class="{ 'is-changed': !!headerDiffs.reminderDate }">
                  <a-date-picker
                    v-model:value="form.header.reminderDate"
                    size="small"
                    style="width: 100%"
                    placeholder="请选择 交货日期"
                  />
                  <FieldChangeHint :diff="headerDiffs.reminderDate" />
                </a-form-item>
              </a-col>
              <a-col :span="6">
                <a-form-item label="业务员" :class="{ 'is-changed': !!headerDiffs.salesperson }">
                  <a-select
                    v-model:value="form.header.salesperson"
                    size="small"
                    :options="salespersonOpts"
                    show-search
                  />
                  <FieldChangeHint :diff="headerDiffs.salesperson" />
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
                    :maxlength="1000"
                    show-count
                    placeholder="请输入 备注"
                  />
                  <FieldChangeHint :diff="headerDiffs.remark" />
                </a-form-item>
              </a-col>
            </a-row>
          </a-form>
        </div>

        <div class="section-block lines-block">
          <div class="section-title-row">
            <span class="section-title">销售明细</span>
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
              <a-button size="small" class="tax-toggle-btn" @click="toggleTaxMode">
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
            row-key="salesLineId"
            class="price-change-table"
            :columns="visibleColumns"
            :data-source="form.lines"
            :pagination="false"
            :row-class-name="lineRowClassName"
            :scroll="{ x: tableScrollX, y: 'calc(100vh - 520px)' }"
          >
            <template #bodyCell="{ column, record }">
              <template v-if="column.key === 'productName'">
                <span>{{ record.productName || '—' }}</span>
                <a-tag v-if="record.isNewLine" color="blue" class="cancelled-tag">新增</a-tag>
                <a-tag v-if="record.cancelled" color="default" class="cancelled-tag">已取消</a-tag>
              </template>
              <template v-else-if="isMoneyKey(column.key)">
                {{ formatPriceChangeAbsMoney(record[column.key]) }}
              </template>
              <template v-else-if="column.key === 'oldLineDiscountRate'">
                {{ formatPriceChangeDiscount(record.oldLineDiscountRate) }}
              </template>
              <template v-else-if="column.key === 'variantAttr'">
                {{ record.variantSummary || '—' }}
              </template>
              <template v-else-if="column.key === 'packSpec'">
                <a-select
                  v-if="!isLocked && !record.cancelled"
                  :value="packSpecSelectValue(record)"
                  size="small"
                  style="width: 100%"
                  :options="packSpecOptions(record)"
                  :class="{ 'cell-changed': packSpecChanged(record) }"
                  @change="(val) => onPackSpecChange(record, val)"
                />
                <span v-else :class="{ 'cell-changed': packSpecChanged(record) }">{{
                  record.newPackSpecText || record.newPackSpecName || '散装'
                }}</span>
              </template>
              <template v-else-if="column.key === 'oldQty'">
                {{ formatQtyWithUnit(record.oldQty, record.oldUnit || record.unit) }}
              </template>
              <template v-else-if="column.key === 'appliedShipQty'">
                {{ formatQtyWithUnit(record.appliedShipQty, record.oldUnit || record.unit) }}
              </template>
              <template v-else-if="column.key === 'newQty'">
                <a-input-number
                  v-if="!isLocked && !record.cancelled"
                  v-model:value="record.newQty"
                  :min="Number(record.appliedShipQty) || 0"
                  :precision="4"
                  :formatter="inputNumberFormatter"
                  :parser="inputNumberParser"
                  class="line-editor"
                  :class="{ 'cell-changed': qtyChanged(record) }"
                  style="width: 100%"
                  :addon-after="record.unit || undefined"
                  @change="() => onPackAwareQtyChange(record)"
                />
                <span v-else :class="{ 'cell-changed': qtyChanged(record) }">{{
                  formatQtyWithUnit(record.newQty, record.unit)
                }}</span>
              </template>
              <template v-else-if="column.key === 'newDeliveryDate'">
                <a-date-picker
                  v-if="!isLocked"
                  :value="record.newDeliveryDate ? dayjs(record.newDeliveryDate) : null"
                  size="small"
                  style="width: 100%"
                  :disabled="record.cancelled"
                  @change="(val) => onDeliveryDateChange(record, val)"
                />
                <span v-else>{{ record.newDeliveryDate || '—' }}</span>
              </template>
              <template v-else-if="column.key === 'oldTaxRate'">
                {{ formatTaxRate(record.oldTaxRate) }}
              </template>
              <template v-else-if="column.key === 'newTaxRate'">
                <a-input-number
                  v-if="!isLocked"
                  v-model:value="record.newTaxRate"
                  :min="0"
                  :max="100"
                  :precision="2"
                  :disabled="record.cancelled"
                  class="line-editor"
                  :class="{ 'cell-changed': taxChanged(record) }"
                  style="width: 100%"
                  addon-after="%"
                  @change="() => onPriceChange(record, 'unitPrice')"
                />
                <span v-else :class="{ 'cell-changed': taxChanged(record) }">{{
                  formatTaxRate(record.newTaxRate)
                }}</span>
              </template>
              <template v-else-if="column.key === 'newPricingMode'">
                <a-select
                  v-if="!isLocked"
                  :value="record.newPricingMode || 'manual'"
                  size="small"
                  style="width: 100%"
                  :options="pricingModeOptions"
                  :disabled="record.cancelled"
                  :class="{ 'cell-changed': pricingModeChanged(record) }"
                  @change="(mode) => onPricingModeChange(record, mode)"
                />
                <span v-else :class="{ 'cell-changed': pricingModeChanged(record) }">{{
                  pricingModeLabel(record.newPricingMode || record.oldPricingMode)
                }}</span>
              </template>
              <template v-else-if="column.key === 'newPriceTier'">
                <a-select
                  v-if="!isLocked && lineHasPriceTiers(record)"
                  :value="record.newPriceTierId || undefined"
                  size="small"
                  style="width: 100%"
                  placeholder="请选择价档"
                  :options="priceTierOptions(record)"
                  :disabled="record.cancelled"
                  :class="{ 'cell-changed': priceTierChanged(record) }"
                  @change="(tierId) => onPriceTierChange(record, tierId)"
                />
                <span v-else :class="{ 'cell-changed': priceTierChanged(record) }">{{
                  record.newPriceTierName || record.oldPriceTierName || '—'
                }}</span>
              </template>
              <template v-else-if="column.key === 'newUnitPriceExTax'">
                <a-input-number
                  v-if="!isLocked && taxModeExcluding"
                  v-model:value="record.newUnitPriceExTax"
                  :min="0"
                  :precision="2"
                  :formatter="inputNumberFormatter"
                  :parser="inputNumberParser"
                  :disabled="record.cancelled"
                  class="line-editor"
                  :class="{ 'cell-changed': priceExChanged(record) }"
                  style="width: 100%"
                  @change="() => onPriceChange(record, 'unitPrice')"
                />
                <span v-else :class="{ 'cell-changed': priceExChanged(record) }">{{
                  formatPriceChangeAbsMoney(record.newUnitPriceExTax)
                }}</span>
              </template>
              <template v-else-if="column.key === 'newUnitPriceInTax'">
                <a-input-number
                  v-if="!isLocked && !taxModeExcluding"
                  v-model:value="record.newUnitPriceInTax"
                  :min="0"
                  :precision="2"
                  :formatter="inputNumberFormatter"
                  :parser="inputNumberParser"
                  :disabled="record.cancelled"
                  class="line-editor"
                  :class="{ 'cell-changed': priceInChanged(record) }"
                  style="width: 100%"
                  @change="() => onPriceChange(record, 'unitPrice')"
                />
                <span v-else :class="{ 'cell-changed': priceInChanged(record) }">{{
                  formatPriceChangeAbsMoney(record.newUnitPriceInTax)
                }}</span>
              </template>
              <template v-else-if="column.key === 'newLineDiscountRate'">
                <a-input-number
                  v-if="canEditDiscount && !record.cancelled"
                  v-model:value="record._newDiscountPercent"
                  :min="0"
                  :precision="2"
                  :formatter="inputNumberFormatter"
                  :parser="inputNumberParser"
                  style="width: 100%"
                  @change="() => onDiscountPercentChange(record)"
                />
                <span v-else>{{ formatPriceChangeDiscount(record.newLineDiscountRate) }}</span>
              </template>
              <template v-else-if="column.key === 'deltaAmountExTax'">
                <span :class="deltaClass(record.deltaAmountExTax)">
                  {{ formatPriceChangeMoney(record.deltaAmountExTax) }}
                </span>
              </template>
              <template v-else-if="column.key === 'deltaAmountInTax'">
                <span :class="deltaClass(record.deltaAmountInTax)">
                  {{ formatPriceChangeMoney(record.deltaAmountInTax) }}
                </span>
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
                    v-else-if="!canCancelPriceChangeLine(record)"
                    title="该明细已全部占用发货，无法取消未发部分"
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
                {{ record[column.dataIndex] ?? '—' }}
              </template>
            </template>
          </a-table>

          <div class="summary-bar">
            <template v-if="showExTaxColumns">
              <span>原总额（不含税） {{ formatPriceChangeAbsMoney(summary.oldAmountExTax) }}</span>
            </template>
            <template v-if="showInTaxColumns">
              <span>原总额（含税） {{ formatPriceChangeAbsMoney(summary.oldAmountInTax) }}</span>
            </template>
            <template v-if="showExTaxColumns">
              <span
                >变更后总额（不含税） {{ formatPriceChangeAbsMoney(summary.newAmountExTax) }}</span
              >
            </template>
            <template v-if="showInTaxColumns">
              <span
                >变更后总额（含税） {{ formatPriceChangeAbsMoney(summary.newAmountInTax) }}</span
              >
            </template>
            <span v-if="showExTaxColumns" :class="deltaClass(summary.deltaAmountExTax)">
              差额（不含税） {{ formatPriceChangeMoney(summary.deltaAmountExTax) }}
            </span>
            <span v-if="showInTaxColumns" :class="deltaClass(summary.deltaAmountInTax)">
              差额（含税） {{ formatPriceChangeMoney(summary.deltaAmountInTax) }}
            </span>
            <span>已改 {{ summary.changedCount }} 行</span>
          </div>
          <p class="hint">
            可「选择产品」新增明细，或「复制」已有行再改数量/交期/单价。「取消行」保留履历，未发部分不再交付；新增行可直接删除。已占用发货的数量不能再往下调。改单价仅互算含税/不含税金额，不联动行折扣；改折扣会按标准价反算含税/不含税单价。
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
      @selected="onProductsSelected"
    />

    <template v-if="!contentOnly" #footer>
      <a-button size="small" @click="handleCancel">{{ readOnly ? '返回' : '取消' }}</a-button>
      <template v-if="isReview">
        <a-button size="small" danger :disabled="!activeOrder" @click="handleReject">驳回</a-button>
        <a-button type="primary" size="small" :disabled="!activeOrder" @click="handleApprove">
          通过
        </a-button>
      </template>
      <template v-else-if="!readOnly">
        <a-button size="small" :disabled="!activeOrder" @click="handleSaveDraft"> 保存 </a-button>
        <a-button type="primary" size="small" :disabled="!activeOrder" @click="handleSubmit">
          保存并提交
        </a-button>
      </template>
    </template>
  </component>
</template>

<script>
export default { name: 'SalesPriceChangeModal' }
</script>

<script setup>
import { computed, defineComponent, h, reactive, ref, watch } from 'vue'
import { message } from 'ant-design-vue'
import dayjs from 'dayjs'
import {
  filterColumnsBySalesOrderDiscount,
  isLineDiscountDisabled,
  normalizeDiscountRate,
  round2,
} from '@/utils/salesOrderPricing'
import { functionParamState, isSalesOrderDiscountEnabled } from '@/store/functionParamStore'
import { formatTaxRate, inputNumberFormatter, inputNumberParser } from '@/utils/numberFormat'
import {
  ORDER_CHANGE_HEADER_KEYS,
  ORDER_CHANGE_HEADER_LABELS,
  PRICE_CHANGE_REASON_OPTIONS,
  PRICE_CHANGE_STATUS,
  buildPriceChangeDraftLineFromOrderLine,
  buildPriceChangeDraftLines,
  canCancelPriceChangeLine,
  copyPriceChangeDraftLine,
  formatOrderChangeHeaderValue,
  formatPriceChangeAbsMoney,
  formatPriceChangeDiscount,
  formatPriceChangeMoney,
  formatReasonTypes,
  isCustomerChanged,
  listOrderChangeHeaderDiffs,
  normalizePriceChangeLine,
  normalizeReasonTypes,
  recalcPriceChangeLine,
  snapshotOrderChangeHeader,
  summarizePriceChangeLines,
} from '@/utils/salesPriceChange'
import { createLineItem } from '@/mock/salesOrders'
import SelectBomMaterialModal from '@/views/product-process/components/SelectBomMaterialModal.vue'
import { resolveSalesListPrice } from '@/utils/tradePrice'
import { resolveSalesLinePrice } from '@/utils/customerPrice'
import {
  getCustomerByName,
  getCustomerOptions,
  resolveCustomerShippingContact,
} from '@/store/customerStore'
import { getSalesContractByNo } from '@/store/salesContractStore'
import {
  approveSalesPriceChange,
  canApplySalesPriceChange,
  getBlockingPriceChange,
  rejectSalesPriceChange,
  resolveSalesOrderChangeStatus,
  submitExistingSalesPriceChange,
  submitSalesPriceChange,
  updateSalesPriceChange,
} from '@/store/salesPriceChangeStore'
import { getSalesOrderById, salesOrderState } from '@/store/salesOrderStore'
import { productInfoState } from '@/store/productInfoStore'
import { materialInfoState } from '@/store/materialInfoStore'
import {
  SALES_PRICING_MODE,
  SALES_PRICING_MODE_OPTIONS,
  applyFlatPriceTierToLine,
  applyProductContentPricingToLine,
  findFlatPriceTier,
  flatPriceTierSelectOptions,
  formatFlatPriceTierLabel,
  hasMultiFlatPriceTiers,
  normalizeFlatPriceTiers,
  normalizeSalesPricingMode,
  readProductSalesPricingDefaults,
} from '@/utils/salesContentPricing'
import {
  PACK_SPEC_NONE_LABEL,
  PACK_SPEC_NONE_VALUE,
  applyPackSpecToSalesLine,
  buildPackSpecSelectOptions,
} from '@/utils/packSpec'
import { formatNumber } from '@/utils/numberFormat'
import {
  contractTypeOptions,
  orderTypeOptions,
  deliveryMethodOptions,
  salespersonOptions,
} from '@/mock/salesOrderOptions'
import { getUrgencyOptions } from '@/constants/urgency'
import FormCreateShell from '@/components/FormCreateShell.vue'
import { useFormCreateModal } from '@/composables/useFormCreateModal'
import CustomerSelect from './CustomerSelect.vue'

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
  /** 详情 Tab 内嵌：不重复页头（对齐销售订单详情） */
  contentOnly: { type: Boolean, default: false },
  listPath: { type: String, default: '/sales/order-changes' },
  salesOrder: { type: Object, default: null },
  pendingChange: { type: Object, default: null },
  /** 新建页预选销售订单 id */
  initialSalesOrderId: { type: String, default: '' },
  /** 变更单独立详情：只读展示 */
  readOnly: { type: Boolean, default: false },
})

const emit = defineEmits(['update:open', 'done'])

const pickedOrderId = ref(undefined)
const pickedOrder = ref(null)

const activeOrder = computed(() => props.salesOrder || pickedOrder.value)
const activePending = computed(() => props.pendingChange || null)
const isReview = computed(
  () => !props.readOnly && activePending.value?.status === PRICE_CHANGE_STATUS.PENDING,
)
const isEditableExisting = computed(() => {
  const status = activePending.value?.status
  return (
    !props.readOnly &&
    (status === PRICE_CHANGE_STATUS.DRAFT || status === PRICE_CHANGE_STATUS.REJECTED)
  )
})
const isLocked = computed(() => props.readOnly || isReview.value)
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

/** 详情内嵌用普通 div，避免 FormCreateShell contentOnly 整页白底 */
const shellBind = computed(() => {
  if (props.contentOnly) {
    return { class: 'price-change-detail-embed' }
  }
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

const orderSelectOptions = computed(() => {
  void salesOrderState.orders
  return (salesOrderState.orders || [])
    .filter((o) => canApplySalesPriceChange(o))
    .map((o) => {
      const changeStatus = resolveSalesOrderChangeStatus(o.id)
      const blocked = Boolean(getBlockingPriceChange(o.id))
      const statusText = changeStatus === '-' ? '无变更' : changeStatus
      return {
        label: `${o.orderNo || o.id} · ${o.customerName || '—'} · ${statusText}`,
        value: o.id,
        disabled: blocked,
      }
    })
})

const taxModeExcluding = ref(true)
const columnDisplayMode = ref('all')
const basicInfoCollapsed = ref(false)
const productPickerOpen = ref(false)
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

const urgencyOpts = getUrgencyOptions()
const contractTypeOpts = contractTypeOptions.map((v) => ({ label: v, value: v }))
const orderTypeOpts = orderTypeOptions.map((v) => ({ label: v, value: v }))
const deliveryMethodOpts = deliveryMethodOptions.map((v) => ({ label: v, value: v }))
const salespersonOpts = salespersonOptions.map((v) => ({ label: v, value: v }))

const taxModeHint = computed(() =>
  taxModeExcluding.value
    ? '当前：按不含税单价录入，系统自动反算含税价（不联动行折扣）'
    : '当前：按含税单价录入，系统自动反算不含税价（不联动行折扣）',
)

const canEditDiscount = computed(
  () =>
    isSalesOrderDiscountEnabled() &&
    !isLocked.value &&
    !isLineDiscountDisabled(activeOrder.value?.discountStrategy),
)

const form = reactive({
  reasonType: [],
  reason: '',
  orderNo: '',
  oldCustomerName: '',
  newCustomerName: '',
  headerOld: snapshotOrderChangeHeader(),
  header: toHeaderDraft(),
  lines: [],
})

const contactOpts = computed(() => {
  const customer = getCustomerOptions().find((c) => c.value === form.header.customerName)
  return (customer?.contacts || []).map((c) => ({ label: c.name, value: c.name, phone: c.phone }))
})

const headerDiffs = computed(() => {
  const map = {}
  listOrderChangeHeaderDiffs(form.headerOld, snapshotOrderChangeHeader(form.header)).forEach(
    (item) => {
      map[item.key] = item
    },
  )
  return map
})

const headerDisplayFields = computed(() => {
  const snap = snapshotOrderChangeHeader(form.header)
  return [
    {
      key: 'orderNo',
      label: '销售单号',
      value: form.orderNo || '—',
      changed: false,
      diff: null,
      fullRow: false,
    },
    ...ORDER_CHANGE_HEADER_KEYS.map((key) => ({
      key,
      label: ORDER_CHANGE_HEADER_LABELS[key] || key,
      value: formatOrderChangeHeaderValue(key, snap[key]),
      changed: Boolean(headerDiffs.value[key]),
      diff: headerDiffs.value[key] || null,
      fullRow: key === 'remark',
    })),
  ]
})

function numChanged(a, b) {
  return Math.abs((Number(a) || 0) - (Number(b) || 0)) > 1e-9
}

function qtyChanged(row) {
  return numChanged(row?.newQty, row?.oldQty)
}

function packSpecChanged(row) {
  return String(row?.newPackSpecId || '') !== String(row?.oldPackSpecId || '')
}

function formatQtyWithUnit(qty, unit) {
  if (qty == null || qty === '') return '—'
  const n = Number(qty)
  const qtyText = Number.isFinite(n) ? formatNumber(n, 4, { empty: '—' }) : String(qty)
  if (qtyText === '—') return '—'
  const u = String(unit || '').trim()
  return u ? `${qtyText} ${u}` : qtyText
}

function packSpecSelectValue(record) {
  return record?.newPackSpecId ? record.newPackSpecId : PACK_SPEC_NONE_VALUE
}

function packSpecOptions(record) {
  const master = resolvePriceChangeLineMaster(record)
  const inventoryUnit = master?.inventoryUnit || record?.inventoryUnit || 'kg'
  return buildPackSpecSelectOptions(master, inventoryUnit)
}

function onPackSpecChange(record, val) {
  if (record.cancelled) return
  const master = resolvePriceChangeLineMaster(record)
  const packId = !val || val === PACK_SPEC_NONE_VALUE ? '' : val
  const draft = {
    packSpecId: packId,
    salesQty: record.newQty,
    qty: record.newQty,
    inventoryUnit: record.inventoryUnit || master?.inventoryUnit || 'kg',
    unit: record.unit || '',
  }
  applyPackSpecToSalesLine(draft, master || { inventoryUnit: draft.inventoryUnit }, packId, {
    updatePrice: false,
  })
  record.newPackSpecId = draft.packSpecId
  record.newPackSpecName = draft.packSpecName || PACK_SPEC_NONE_LABEL
  record.newPackSpecText = draft.packSpecText || PACK_SPEC_NONE_LABEL
  record.packConvertText = draft.packConvertText || ''
  record.packContentQty = draft.packContentQty
  record.inventoryQty = draft.inventoryQty
  record.inventoryUnit = draft.inventoryUnit
  record.unit = draft.unit
  onPriceChange(record, 'unitPrice')
}

function onPackAwareQtyChange(record) {
  const master = resolvePriceChangeLineMaster(record)
  const packId = record.newPackSpecId || ''
  const draft = {
    packSpecId: packId,
    salesQty: record.newQty,
    qty: record.newQty,
    inventoryUnit: record.inventoryUnit || master?.inventoryUnit || 'kg',
    unit: record.unit || '',
    packContentQty: record.packContentQty,
  }
  applyPackSpecToSalesLine(draft, master || { inventoryUnit: draft.inventoryUnit }, packId, {
    updatePrice: false,
  })
  record.inventoryQty = draft.inventoryQty
  onPriceChange(record, 'unitPrice')
}

function taxChanged(row) {
  return numChanged(row?.newTaxRate, row?.oldTaxRate)
}

function priceExChanged(row) {
  return numChanged(row?.newUnitPriceExTax, row?.oldUnitPriceExTax)
}

function priceInChanged(row) {
  return numChanged(row?.newUnitPriceInTax, row?.oldUnitPriceInTax)
}

function priceTierChanged(row) {
  return String(row?.newPriceTierId || '') !== String(row?.oldPriceTierId || '')
}

function pricingModeChanged(row) {
  return String(row?.newPricingMode || '') !== String(row?.oldPricingMode || '')
}

const pricingModeOptions = SALES_PRICING_MODE_OPTIONS

function pricingModeLabel(mode) {
  return SALES_PRICING_MODE_OPTIONS.find((o) => o.value === mode)?.label || '—'
}

function resolvePriceChangeLineMaster(record) {
  const id = record?.productId
  if (!id) return null
  return (
    productInfoState.products.find((item) => item.id === id) ||
    materialInfoState.materials.find((item) => item.id === id) ||
    null
  )
}

function lineHasPriceTiers(record) {
  const mode = record?.newPricingMode || record?.pricingMode
  if (mode !== SALES_PRICING_MODE.FLAT) return false
  if (hasMultiFlatPriceTiers(record)) return true
  return hasMultiFlatPriceTiers(resolvePriceChangeLineMaster(record))
}

function priceTierOptions(record) {
  const master = resolvePriceChangeLineMaster(record)
  const source = hasMultiFlatPriceTiers(record)
    ? record
    : hasMultiFlatPriceTiers(master)
      ? master
      : record
  return flatPriceTierSelectOptions(source)
}

function onPricingModeChange(record, mode) {
  if (record.cancelled) return
  const nextMode = normalizeSalesPricingMode(mode) || SALES_PRICING_MODE.MANUAL
  record.newPricingMode = nextMode
  record.pricingMode = nextMode
  const master = resolvePriceChangeLineMaster(record)
  if (nextMode === SALES_PRICING_MODE.CONTENT) {
    record.newPriceTierId = ''
    record.newPriceTierName = ''
    record.salesFlatPriceTiers = []
    applyProductContentPricingToLine(record, master, { force: true })
    onPriceChange(record, 'unitPrice')
    return
  }
  record.baseContent = null
  record.contentStep = null
  record.priceStepUp = null
  record.priceStepDown = null
  if (nextMode === SALES_PRICING_MODE.MANUAL) {
    record.newPriceTierId = ''
    record.newPriceTierName = ''
    record.salesFlatPriceTiers = []
    onPriceChange(record, 'unitPrice')
    return
  }
  // flat
  applyFlatPriceTierToLine(record, master || record, { force: true })
  record.newPriceTierId = record.priceTierId || ''
  record.newPriceTierName = record.priceTierName || ''
  if (Number(record.listUnitPriceExTax) > 0) {
    const rate = normalizeDiscountRate(record.newLineDiscountRate, 1)
    record.newUnitPriceExTax = round2(Number(record.listUnitPriceExTax) * rate)
  }
  onPriceChange(record, 'unitPrice')
}

function onPriceTierChange(record, tierId) {
  if (record.cancelled) return
  const master = resolvePriceChangeLineMaster(record)
  const source = hasMultiFlatPriceTiers(record)
    ? record
    : hasMultiFlatPriceTiers(master)
      ? master
      : record
  const tier = findFlatPriceTier(source, tierId)
  if (!tier) return
  record.salesFlatPriceTiers = normalizeFlatPriceTiers(source.salesFlatPriceTiers)
  record.newPriceTierId = tier.id
  record.newPriceTierName = formatFlatPriceTierLabel(tier)
  record.priceTierId = tier.id
  record.priceTierName = formatFlatPriceTierLabel(tier)
  record.listUnitPriceExTax = Number(tier.unitPrice) || 0
  const rate = normalizeDiscountRate(record.newLineDiscountRate, 1)
  record.newUnitPriceExTax = round2(record.listUnitPriceExTax * rate)
  onPriceChange(record, 'unitPrice')
}

const moneyKeys = new Set([
  'oldUnitPriceExTax',
  'oldUnitPriceInTax',
  'oldAmountExTax',
  'oldAmountInTax',
  'oldLineDiscountAmount',
  'newAmountExTax',
  'newAmountInTax',
  'newLineDiscountAmount',
])

function isMoneyKey(key) {
  return moneyKeys.has(key)
}

function toHeaderDraft(source = {}) {
  const snap = snapshotOrderChangeHeader(source)
  return {
    ...snap,
    reminderDate: snap.reminderDate ? dayjs(snap.reminderDate) : null,
  }
}

function toggleBasicInfo() {
  basicInfoCollapsed.value = !basicInfoCollapsed.value
}

const allColumns = [
  {
    title: '产品名称',
    key: 'productName',
    dataIndex: 'productName',
    width: 168,
    ellipsis: true,
    fixed: 'left',
  },
  { title: '产品编号', dataIndex: 'productCode', width: 120, ellipsis: true },
  { title: '规格型号', dataIndex: 'specModel', width: 120, ellipsis: true },
  {
    title: '变体属性',
    key: 'variantAttr',
    dataIndex: 'variantSummary',
    width: 140,
    ellipsis: true,
  },
  {
    title: '包装规格',
    key: 'packSpec',
    dataIndex: 'newPackSpecText',
    width: 180,
    ellipsis: true,
  },
  { title: '原数量', key: 'oldQty', dataIndex: 'oldQty', width: 110, align: 'right' },
  { title: '新数量', key: 'newQty', width: 140, align: 'right' },
  {
    title: '已占用发货',
    key: 'appliedShipQty',
    dataIndex: 'appliedShipQty',
    width: 120,
    align: 'right',
  },
  { title: '原交货日期', dataIndex: 'oldDeliveryDate', width: 110 },
  { title: '新交货日期', key: 'newDeliveryDate', width: 140 },
  { title: '原税率', key: 'oldTaxRate', dataIndex: 'oldTaxRate', width: 88, align: 'right' },
  { title: '新税率', key: 'newTaxRate', width: 110, align: 'right' },
  { title: '计价方式', key: 'newPricingMode', width: 140 },
  { title: '价档/含量', key: 'newPriceTier', width: 160 },
  { title: '原单价（不含税）', key: 'oldUnitPriceExTax', width: 122, align: 'right' },
  { title: '原单价（含税）', key: 'oldUnitPriceInTax', width: 110, align: 'right' },
  { title: '原总额（不含税）', key: 'oldAmountExTax', width: 122, align: 'right' },
  { title: '原总额（含税）', key: 'oldAmountInTax', width: 110, align: 'right' },
  { title: '原行折扣(%)', key: 'oldLineDiscountRate', width: 100, align: 'right' },
  { title: '原行优惠', key: 'oldLineDiscountAmount', width: 100, align: 'right' },
  { title: '新单价（不含税）', key: 'newUnitPriceExTax', width: 130, align: 'right' },
  { title: '新单价（含税）', key: 'newUnitPriceInTax', width: 120, align: 'right' },
  { title: '新总额（不含税）', key: 'newAmountExTax', width: 122, align: 'right' },
  { title: '新总额（含税）', key: 'newAmountInTax', width: 110, align: 'right' },
  { title: '新行折扣(%)', key: 'newLineDiscountRate', width: 120, align: 'right' },
  { title: '新行优惠', key: 'newLineDiscountAmount', width: 100, align: 'right' },
  { title: '差额（不含税）', key: 'deltaAmountExTax', width: 118, align: 'right' },
  { title: '差额（含税）', key: 'deltaAmountInTax', width: 110, align: 'right' },
  { title: '操作', key: 'action', width: 140, align: 'center', fixed: 'right' },
]

const showExTaxColumns = computed(() => columnDisplayMode.value !== 'inTax')
const showInTaxColumns = computed(() => columnDisplayMode.value !== 'exTax')

const visibleColumns = computed(() => {
  void functionParamState.params.enableSalesOrderDiscount
  return filterColumnsBySalesOrderDiscount(
    allColumns.filter((col) => {
      if (!showExTaxColumns.value && exTaxColumnKeys.has(col.key)) return false
      if (!showInTaxColumns.value && inTaxColumnKeys.has(col.key)) return false
      return true
    }),
    isSalesOrderDiscountEnabled(),
  )
})

const tableScrollX = computed(() =>
  visibleColumns.value.reduce((sum, col) => sum + (Number(col.width) || 100), 0),
)

const summary = computed(() => summarizePriceChangeLines(form.lines))

function attachDiscountPercent(lines) {
  return (lines || []).map((row) => {
    const next = normalizePriceChangeLine(row, taxModeExcluding.value)
    next._newDiscountPercent = round2(normalizeDiscountRate(next.newLineDiscountRate, 1) * 100)
    return next
  })
}

function lineRowClassName(record) {
  return record.cancelled ? 'line-cancelled' : ''
}

function resetDraftFromOrder(order) {
  form.reasonType = []
  form.reason = ''
  form.orderNo = order?.orderNo || ''
  form.headerOld = snapshotOrderChangeHeader(order)
  form.header = toHeaderDraft(order)
  form.oldCustomerName = String(form.headerOld.customerName || '').trim()
  form.newCustomerName = form.oldCustomerName
  taxModeExcluding.value = true
  form.lines = attachDiscountPercent(
    buildPriceChangeDraftLines(order, {
      resolveMaster: (line) => resolvePriceChangeLineMaster(line),
    }),
  )
}

function loadFromPending(change, order) {
  form.reasonType = normalizeReasonTypes(change.reasonType)
  form.reason = change.reason || ''
  form.orderNo = change.salesOrderNo || order?.orderNo || ''
  form.headerOld = snapshotOrderChangeHeader(
    change.headerOld || {
      customerName: change.oldCustomerName || order?.customerName,
    },
  )
  form.header = toHeaderDraft(
    change.headerNew || {
      ...(order || {}),
      customerName: change.newCustomerName || form.headerOld.customerName,
    },
  )
  form.oldCustomerName = String(form.headerOld.customerName || '').trim()
  form.newCustomerName = String(form.header.customerName || form.oldCustomerName).trim()
  taxModeExcluding.value = change.taxModeExcluding !== false
  form.lines = attachDiscountPercent(change.lines)
}

function hydrateForm() {
  columnDisplayMode.value = 'all'
  basicInfoCollapsed.value = false
  const order = activeOrder.value
  if (props.pendingChange) {
    loadFromPending(props.pendingChange, order)
    return
  }
  if (!order) {
    form.reasonType = []
    form.reason = ''
    form.orderNo = ''
    form.headerOld = snapshotOrderChangeHeader()
    form.header = toHeaderDraft()
    form.oldCustomerName = ''
    form.newCustomerName = ''
    form.lines = []
    return
  }
  resetDraftFromOrder(order)
}

function onPickOrder(orderId) {
  if (!orderId) {
    pickedOrder.value = null
    hydrateForm()
    return
  }
  const blocking = getBlockingPriceChange(orderId)
  if (blocking) {
    message.warning(
      blocking.status === PRICE_CHANGE_STATUS.DRAFT
        ? '已有变更草稿，请先编辑提交或处理后再发起'
        : '已有待审核的订单变更，请先完成审核',
    )
    pickedOrderId.value = undefined
    pickedOrder.value = null
    return
  }
  const order = getSalesOrderById(orderId)
  if (!order) {
    message.warning('销售订单不存在')
    pickedOrderId.value = undefined
    return
  }
  if (!canApplySalesPriceChange(order)) {
    message.warning('仅「进行中」的销售订单可申请订单变更')
    pickedOrderId.value = undefined
    return
  }
  pickedOrder.value = order
  resetDraftFromOrder(order)
}

watch(
  () => [
    props.open,
    props.pageMode,
    props.salesOrder?.id,
    props.pendingChange?.id,
    props.initialSalesOrderId,
  ],
  () => {
    if (!props.pageMode && !props.open) return
    if (!props.salesOrder && !props.pendingChange) {
      pickedOrder.value = null
      pickedOrderId.value = undefined
      if (props.initialSalesOrderId) {
        pickedOrderId.value = props.initialSalesOrderId
        onPickOrder(props.initialSalesOrderId)
        return
      }
    }
    hydrateForm()
  },
  { immediate: true },
)

function onPriceChange(record, editMode = 'unitPrice') {
  recalcPriceChangeLine(record, {
    taxModeExcluding: taxModeExcluding.value,
    editMode,
  })
  record._newDiscountPercent = round2(normalizeDiscountRate(record.newLineDiscountRate, 1) * 100)
}

function onDiscountPercentChange(record) {
  record.newLineDiscountRate = normalizeDiscountRate(
    (Number(record._newDiscountPercent) || 100) / 100,
    1,
  )
  onPriceChange(record, 'discount')
}

function onDeliveryDateChange(record, val) {
  record.newDeliveryDate = val ? val.format('YYYY-MM-DD') : ''
}

function toggleCancelLine(record) {
  if (record.cancelled) {
    record.cancelled = false
    if (!record.oldCancelled) record.newQty = record.oldQty
    onPriceChange(record, 'unitPrice')
    return
  }
  if (!canCancelPriceChangeLine(record)) {
    message.warning('该明细已全部占用发货，无法取消未发部分')
    return
  }
  record.cancelled = true
  onPriceChange(record, 'unitPrice')
  message.info('已标记取消行：未发部分不再交付，明细仍保留在订单履历，审核通过后生效。')
}

function openProductPicker() {
  if (!activeOrder.value) {
    message.warning('请先选择销售订单')
    return
  }
  productPickerOpen.value = true
}

function mapPickerToChangeDraft(payload) {
  const order = activeOrder.value
  const master =
    (payload.itemType === '产品'
      ? productInfoState.products.find((p) => p.id === payload.id)
      : materialInfoState.materials.find((m) => m.id === payload.id)) || null
  const inventoryUnit = payload.inventoryUnit || master?.inventoryUnit || 'kg'
  const pricingDefaults = readProductSalesPricingDefaults(master)
  const listPrice =
    resolveSalesListPrice(master, { packSpecId: '', priceTierId: '' }).price ||
    Number(payload.unitPrice) ||
    0
  const customer = getCustomerByName(form.header.customerName || form.newCustomerName)
  const contractNo = form.header.contractNo || order?.contractNo
  const contract = contractNo ? getSalesContractByNo(contractNo) : null
  const contractPriceHit = (contract?.priceItems || []).find(
    (item) =>
      (payload.id && item.productId === payload.id) ||
      (payload.code && item.productCode === payload.code),
  )
  const taxRate =
    contractPriceHit?.taxRate != null
      ? Number(contractPriceHit.taxRate)
      : (master?.outputTaxRate ?? 13)
  const pricing = resolveSalesLinePrice({
    customer,
    contract,
    productId: payload.id,
    productCode: payload.code,
    listPriceFromProduct: listPrice,
  })
  const line = createLineItem({
    productId: payload.id,
    businessType: '自产销售',
    isManualLine: false,
    productAttr: master?.productAttribute || payload.materialType || '',
    productName: payload.name,
    productCode: payload.code,
    specModel: payload.specModel,
    material: payload.material,
    drawingNo: payload.drawingNo || '',
    category: payload.categoryName || master?.categoryName || '',
    unit: inventoryUnit,
    inventoryUnit,
    packSpecId: '',
    packSpecName: PACK_SPEC_NONE_LABEL,
    packSpecText: PACK_SPEC_NONE_LABEL,
    salesQty: 1,
    taxRate,
    listUnitPriceExTax: pricing.listUnitPriceExTax,
    lineDiscountRate: pricing.lineDiscountRate,
    priceSource: pricing.priceSource,
    unitPriceExTax: round2(
      (Number(pricing.listUnitPriceExTax) || 0) *
        normalizeDiscountRate(pricing.lineDiscountRate, 1),
    ),
    deliveryDate:
      String(form.header.reminderDate || order?.reminderDate || '').slice(0, 10) ||
      dayjs().format('YYYY-MM-DD'),
    pricingMode: pricingDefaults.pricingMode,
  })
  applyPackSpecToSalesLine(line, master, PACK_SPEC_NONE_VALUE)
  if (line.pricingMode === SALES_PRICING_MODE.CONTENT) {
    applyProductContentPricingToLine(line, master, { force: true })
  } else if (line.pricingMode === SALES_PRICING_MODE.FLAT && pricing.priceSource !== 'contract') {
    applyFlatPriceTierToLine(line, master, { force: true })
  }
  return buildPriceChangeDraftLineFromOrderLine(order, line, {
    asNewLine: true,
    resolveMaster: () => master,
  })
}

function onProductsSelected(rows) {
  const list = (Array.isArray(rows) ? rows : [rows]).filter((r) => r && r.pickType !== 'spu')
  if (!list.length) {
    message.warning('请选择产品 SKU')
    return
  }
  let added = 0
  list.forEach((payload) => {
    const code = payload.code || ''
    if (!code) return
    // 允许与原单同码再加「新增」行；仅挡本次草稿里未取消的同码新增行
    if (form.lines.some((line) => line.isNewLine && line.productCode === code && !line.cancelled)) {
      return
    }
    const draft = mapPickerToChangeDraft(payload)
    draft._newDiscountPercent = round2(normalizeDiscountRate(draft.newLineDiscountRate, 1) * 100)
    form.lines.push(draft)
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
  const draft = copyPriceChangeDraftLine(record)
  if (!draft) return
  draft._newDiscountPercent = round2(normalizeDiscountRate(draft.newLineDiscountRate, 1) * 100)
  form.lines.push(draft)
  message.success(`已复制「${draft.productName || draft.productCode || '明细'}」为新增行`)
}

function removeNewLine(record) {
  if (!record?.isNewLine) return
  const idx = form.lines.findIndex((row) => row.salesLineId === record.salesLineId)
  if (idx < 0) return
  form.lines.splice(idx, 1)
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

function onCustomerChange(nextName) {
  form.header.customerName = nextName || ''
  form.header.contactPerson = undefined
  form.header.contactPhone = ''
  const shipping = resolveCustomerShippingContact(getCustomerByName(form.header.customerName))
  form.header.consignee = shipping.consignee
  form.header.consigneePhone = shipping.consigneePhone
  form.newCustomerName = form.header.customerName
  if (isCustomerChanged(form)) {
    message.info(`原客户：${form.oldCustomerName || '—'} → 新客户：${form.newCustomerName || '—'}`)
  }
}

function onContactChange(name) {
  const contact = contactOpts.value.find((c) => c.value === name)
  if (contact?.phone) form.header.contactPhone = contact.phone
}

function buildSubmitArgs() {
  form.newCustomerName = form.header.customerName
  return {
    salesOrder: activeOrder.value,
    lines: form.lines,
    reasonType: form.reasonType,
    reason: form.reason,
    taxModeExcluding: taxModeExcluding.value,
    oldCustomerName: form.oldCustomerName,
    newCustomerName: form.header.customerName,
    headerOld: form.headerOld,
    headerNew: snapshotOrderChangeHeader(form.header),
  }
}

function validateBeforeSave() {
  if (!activeOrder.value) {
    message.warning('请先选择销售订单')
    return false
  }
  const missingTier = (form.lines || []).find(
    (row) => !row.cancelled && lineHasPriceTiers(row) && !String(row.newPriceTierId || '').trim(),
  )
  if (missingTier) {
    message.warning(`「${missingTier.productName || missingTier.productCode || '明细'}」请选择价档`)
    return false
  }
  return true
}

/** 新建暂存草稿，或编辑态仅保存内容 */
function handleSaveDraft() {
  if (!validateBeforeSave()) return
  const args = buildSubmitArgs()
  let res
  if (isEditableExisting.value && activePending.value?.id) {
    res = updateSalesPriceChange(activePending.value.id, args)
  } else {
    res = submitSalesPriceChange({ ...args, asDraft: true })
  }
  if (!res.ok) {
    message.warning(res.message)
    return
  }
  message.success(res.message || '已暂存为草稿')
  emit('done')
  closeAfterSave()
}

function handleSubmit() {
  if (!validateBeforeSave()) return
  const args = buildSubmitArgs()
  let res
  if (isEditableExisting.value && activePending.value?.id) {
    const saved = updateSalesPriceChange(activePending.value.id, args)
    if (!saved.ok) {
      message.warning(saved.message)
      return
    }
    res = submitExistingSalesPriceChange(activePending.value.id)
  } else {
    res = submitSalesPriceChange({ ...args, asDraft: false })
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
  const res = approveSalesPriceChange(pending.id)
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
  const res = rejectSalesPriceChange(pending.id)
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
.price-change-detail-embed {
  background: transparent;
}

.price-change-body {
  display: flex;
  flex-direction: column;
  gap: 8px;

  /* 间距只用 gap:8px，压过全局 .modal-basic-card 的 margin-bottom:16px */
  .section-block,
  .section-block.modal-basic-card {
    margin-bottom: 0 !important;
  }
}

.pending-alert {
  margin-bottom: 0;
}

.reason-form {
  :deep(.ant-form-item-row) {
    align-items: center;
  }

  :deep(.ant-form-item-label) {
    padding-top: 0;
  }

  :deep(.ant-select-selector),
  :deep(.ant-input) {
    min-height: 24px;
  }
}

.reason-meta {
  margin-bottom: 0;
}

.field-tip {
  font-size: 12px;
  color: rgba(0, 0, 0, 0.45);
  line-height: 1.5;
}

.section-block {
  padding: 8px 12px 12px;
  border: 1px solid var(--divider, #e5e6eb);
  border-radius: 8px;
  background: #fff;
}

.section-title-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 8px;
}

.section-title {
  font-weight: 600;
  font-size: 14px;
  color: rgba(0, 0, 0, 0.88);
}

.collapse-btn {
  padding: 0;
}

.meta-display {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 24px;
  margin-bottom: 12px;
}

.header-display {
  display: flex;
  flex-wrap: wrap;
}

.header-display-item {
  width: 25%;
  min-width: 180px;
  padding: 6px 10px;
  border-radius: 4px;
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
    padding-bottom: 0;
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
  :deep(.ant-form-item.is-changed .ant-picker),
  :deep(.ant-form-item.is-changed textarea) {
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
  font-size: 14px;
  font-weight: 600;
  color: #fa8c16;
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
  color: #307068;
  border-color: #a9c6c2;
  background: #e7f2f0;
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

.cell-changed {
  color: #cf1322 !important;
  font-weight: 600;
}

.price-change-table {
  :deep(.line-editor.cell-changed .ant-input-number-input) {
    color: #cf1322;
    font-weight: 600;
  }

  :deep(tr.line-cancelled > td) {
    background: #f5f5f5 !important;
  }
}
</style>
