<template>
  <FormCreateShell
    :page-mode="pageMode"
    :open="open"
    :title="shellTitle"
    width="1400px"
    class="purchase-order-form-modal"
    :mask-closable="false"
    destroy-on-close
    @cancel="handleCancel"
    @update:open="(val) => emit('update:open', val)"
  >
    <div class="po-form-shell">
      <div class="form-layout">
        <div class="section-block modal-basic-card" :class="{ 'is-collapsed': basicInfoCollapsed }">
          <div class="section-title-row">
            <span class="section-title">基本信息</span>
            <a-button type="link" size="small" class="collapse-btn" @click="toggleBasicInfo">
              {{ basicInfoCollapsed ? '展开' : '收起' }}
              <DownOutlined v-if="basicInfoCollapsed" />
              <UpOutlined v-else />
            </a-button>
          </div>
          <a-form v-show="!basicInfoCollapsed" layout="inline" class="header-form horizontal-form">
            <a-row :gutter="[12, 12]" style="width: 100%">
              <a-col :span="6">
                <a-form-item label="采购单号">
                  <a-input
                    v-model:value="form.orderNo"
                    placeholder="留空则系统自动生成"
                    allow-clear
                    size="small"
                  />
                </a-form-item>
              </a-col>
              <a-col :span="6">
                <a-form-item label="采购类型" required>
                  <a-select v-model:value="form.applyType" size="small" :options="applyTypeOpts" />
                </a-form-item>
              </a-col>
              <a-col :span="6">
                <a-form-item label="紧急度" required>
                  <a-select
                    v-model:value="form.urgency"
                    size="small"
                    :options="headerUrgencyOpts"
                  />
                </a-form-item>
              </a-col>
              <a-col :span="6">
                <a-form-item label="销售订单">
                  <div class="sales-order-field">
                    <SalesOrderSearchSelect
                      :value="form.salesOrderNo"
                      @update:value="onSalesOrderNoChange"
                    />
                    <a-popover
                      v-if="linkedSalesOrderSummary"
                      trigger="click"
                      placement="bottomLeft"
                    >
                      <template #content>
                        <div class="sales-order-summary-pop">
                          <div>订单号：{{ linkedSalesOrderSummary.orderNo }}</div>
                          <div>客户名称：{{ linkedSalesOrderSummary.customerName }}</div>
                          <div>交期：{{ linkedSalesOrderSummary.deliveryDate }}</div>
                          <div>业务员：{{ linkedSalesOrderSummary.salesperson }}</div>
                        </div>
                      </template>
                      <InfoCircleOutlined class="sales-order-summary-icon" />
                    </a-popover>
                  </div>
                </a-form-item>
              </a-col>
              <a-col :span="6">
                <a-form-item label="合同编号">
                  <ContractSelect
                    v-model="form.contractNo"
                    size="small"
                    cash-direction="支出"
                    contract-category="采购"
                    :preferred-supplier-name="form.supplier || ''"
                    placeholder="搜索选择支出合同，也可直接输入编号"
                    @change="onContractChange"
                  />
                </a-form-item>
              </a-col>
              <a-col :span="6">
                <a-form-item label="采购员">
                  <a-select
                    v-model:value="form.purchaser"
                    size="small"
                    show-search
                    :options="purchaserOpts"
                  />
                </a-form-item>
              </a-col>
            </a-row>
          </a-form>
        </div>

        <div v-show="!basicInfoCollapsed" class="section-block">
          <div class="section-title">供应商信息</div>
          <a-form layout="inline" class="header-form horizontal-form">
            <a-row :gutter="[12, 12]" style="width: 100%">
              <a-col :span="6">
                <a-form-item label="供应商" required>
                  <PlanSupplierSelect
                    v-model:value="form.supplier"
                    placeholder="请搜索或选择供应商"
                    @change="onSupplierChange"
                  />
                </a-form-item>
              </a-col>
              <a-col :span="6">
                <a-form-item label="联系人">
                  <a-select
                    v-model:value="form.contactPerson"
                    size="small"
                    allow-clear
                    :options="contactOpts"
                    @change="onContactChange"
                  />
                </a-form-item>
              </a-col>
              <a-col :span="6">
                <a-form-item label="联系方式">
                  <a-input
                    v-model:value="form.contactPhone"
                    size="small"
                    placeholder="请输入 联系方式"
                  />
                </a-form-item>
              </a-col>
              <a-col :span="6">
                <a-form-item label="结算类型">
                  <a-select
                    v-model:value="form.settlementType"
                    size="small"
                    :options="settlementTypeOpts"
                  />
                </a-form-item>
              </a-col>
              <a-col :span="6">
                <a-form-item label="结算方式">
                  <a-select
                    v-model:value="form.settlementMethod"
                    size="small"
                    :options="settlementMethodOpts"
                  />
                </a-form-item>
              </a-col>
              <a-col :span="6">
                <a-form-item label="结算周期">
                  <a-select
                    v-model:value="form.settlementCycle"
                    size="small"
                    :options="settlementCycleOpts"
                  />
                </a-form-item>
              </a-col>
              <a-col :span="6">
                <a-form-item label="交货方式">
                  <a-select
                    v-model:value="form.deliveryMethod"
                    size="small"
                    :options="deliveryMethodOpts"
                  />
                </a-form-item>
              </a-col>
              <a-col :span="6">
                <a-form-item label="供货期/天">
                  <a-input-number
                    v-model:value="form.leadTimeDays"
                    size="small"
                    :min="0"
                    style="width: 100%"
                  />
                </a-form-item>
              </a-col>
            </a-row>
          </a-form>
        </div>

        <div v-show="!basicInfoCollapsed" class="section-block">
          <div class="section-title">交付信息</div>
          <a-form layout="inline" class="header-form horizontal-form">
            <a-row :gutter="[12, 12]" style="width: 100%">
              <a-col :span="6">
                <a-form-item label="交货日期" required>
                  <a-date-picker
                    v-model:value="form.deliveryDate"
                    size="small"
                    style="width: 100%"
                    @change="onHeaderDeliveryDateChange"
                  />
                </a-form-item>
              </a-col>
              <a-col :span="6">
                <a-form-item label="收货位置">
                  <a-select
                    v-model:value="form.receivingLocationType"
                    size="small"
                    :options="inboundLocationTypeOptions"
                    @change="onHeaderLocationTypeChange"
                  />
                </a-form-item>
              </a-col>
              <a-col :span="6">
                <a-form-item label="收货仓库">
                  <a-select
                    v-model:value="form.receivingWarehouse"
                    size="small"
                    allow-clear
                    show-search
                    :placeholder="receivingPlacePlaceholder(form.receivingLocationType)"
                    :options="headerLocationOpts"
                    :filter-option="filterWarehouseOption"
                    @change="onHeaderReceivingWarehouseChange"
                  />
                </a-form-item>
              </a-col>
              <a-col :span="12">
                <a-form-item label="交货地址">
                  <a-input
                    v-model:value="form.shippingAddress"
                    size="small"
                    placeholder="请输入 交货地址"
                  />
                </a-form-item>
              </a-col>
              <a-col :span="24">
                <a-form-item label="备注" class="remark-item">
                  <a-textarea
                    v-model:value="form.remark"
                    :rows="2"
                    :maxlength="500"
                    show-count
                    placeholder="请输入备注"
                  />
                </a-form-item>
              </a-col>
            </a-row>
          </a-form>
        </div>

        <div class="section-block section-block--lines">
          <div class="section-title">采购清单</div>
          <div class="line-toolbar">
            <a-button type="primary" size="small" :loading="addingItems" @click="openProductPicker">
              <PlusOutlined />
              选择产品
            </a-button>
            <a-button
              v-if="canReassignSupplier"
              size="small"
              :disabled="!selectedLineKeys.length"
              @click="openReassignSupplier"
            >
              更换供应商
            </a-button>
            <a-button class="tax-toggle-btn" size="small" @click="toggleTaxMode">
              切换为：{{ taxModeExcluding ? '计算含税' : '计算不含税' }}
            </a-button>
            <span class="tax-hint">{{ taxModeHint }}</span>
            <TableColumnSettingButton
              class="line-toolbar-setting"
              @click="columnDrawerOpen = true"
            />
          </div>

          <div
            ref="lineTablePanelRef"
            class="line-table-panel"
            :class="{ 'panel-scrolling': isLineTableScrolling }"
            :style="lineTablePanelStyle"
          >
            <div class="line-table-body" :class="{ 'is-scrolling': isLineTableScrolling }">
              <a-table
                :columns="displayColumns"
                :data-source="form.lineItems"
                row-key="id"
                size="small"
                bordered
                :pagination="false"
                :scroll="lineTableScroll"
                :row-selection="lineRowSelection"
              >
                <template #bodyCell="{ column, record, index }">
                  <template v-if="column.key === 'index'">{{ index + 1 }}</template>
                  <template v-else-if="column.key === 'specModel'">
                    <a
                      v-if="isSpuLine(record)"
                      class="variant-field-link"
                      @click.prevent="openVariantConfig(record)"
                    >
                      {{ record.specModel || '点击配置' }}
                    </a>
                    <span v-else>{{ record.specModel || '—' }}</span>
                  </template>
                  <template v-else-if="column.key === 'variantAttr'">
                    <a
                      v-if="isSpuLine(record)"
                      class="variant-field-link"
                      @click.prevent="openVariantConfig(record)"
                    >
                      {{ lineVariantDisplay(record) || '—' }}
                    </a>
                    <span v-else>{{ lineVariantDisplay(record) || '—' }}</span>
                  </template>
                  <template v-else-if="column.key === 'stockQty'">
                    {{ formatQty(record.stockQty) }}
                  </template>
                  <template v-else-if="column.key === 'purchaseQty'">
                    <div class="qty-with-unit-edit">
                      <InventoryLineEditableCell
                        :active="isLineCellEditing(record.id, 'purchaseQty')"
                        :display="formatQty(record.purchaseQty)"
                        :empty="record.purchaseQty == null || record.purchaseQty === ''"
                        numeric
                        @activate="startLineCellEdit(record.id, 'purchaseQty')"
                        @end="endLineCellEdit"
                      >
                        <template #edit="{ endEdit }">
                          <a-input-number
                            v-model:value="record.purchaseQty"
                            :min="0"
                            :precision="4"
                            :formatter="inputNumberFormatter"
                            :parser="inputNumberParser"
                            size="small"
                            style="width: 100%"
                            autofocus
                            @blur="endEdit"
                            @pressEnter="endEdit"
                            @change="() => onLineChange(record)"
                          />
                        </template>
                      </InventoryLineEditableCell>
                      <span v-if="record.unit || record.purchaseUnit" class="unit-suffix">{{
                        record.unit || record.purchaseUnit
                      }}</span>
                    </div>
                  </template>
                  <template v-else-if="column.key === 'settleQty'">
                    <div v-if="hasSettleUnit(record)" class="qty-with-unit-edit">
                      <a-input-number
                        v-model:value="record.settleQty"
                        :min="0"
                        :precision="4"
                        :formatter="inputNumberFormatter"
                        :parser="inputNumberParser"
                        size="small"
                        style="width: 100%"
                        @change="() => onLineChange(record)"
                      />
                      <span class="unit-suffix">{{ record.settleUnit }}</span>
                    </div>
                    <span v-else>—</span>
                  </template>
                  <template v-else-if="column.key === 'unitPriceExTax'">
                    <InventoryLineEditableCell
                      v-if="taxModeExcluding"
                      :active="isLineCellEditing(record.id, 'unitPriceExTax')"
                      :display="formatQty(record.unitPriceExTax)"
                      :empty="record.unitPriceExTax == null || record.unitPriceExTax === ''"
                      numeric
                      @activate="startLineCellEdit(record.id, 'unitPriceExTax')"
                      @end="endLineCellEdit"
                    >
                      <template #edit="{ endEdit }">
                        <a-input-number
                          v-model:value="record.unitPriceExTax"
                          :min="0"
                          :precision="4"
                          :formatter="inputNumberFormatter"
                          :parser="inputNumberParser"
                          size="small"
                          style="width: 100%"
                          autofocus
                          @blur="endEdit"
                          @pressEnter="endEdit"
                          @change="() => onLineChange(record)"
                        />
                      </template>
                    </InventoryLineEditableCell>
                    <span v-else>{{ formatQty(record.unitPriceExTax) }}</span>
                  </template>
                  <template v-else-if="column.key === 'taxRate'">
                    <InventoryLineEditableCell
                      :active="isLineCellEditing(record.id, 'taxRate')"
                      :display="formatTaxRate(record.taxRate)"
                      :empty="record.taxRate == null || record.taxRate === ''"
                      numeric
                      @activate="startLineCellEdit(record.id, 'taxRate')"
                      @end="endLineCellEdit"
                    >
                      <template #edit="{ endEdit }">
                        <a-input-number
                          v-model:value="record.taxRate"
                          :min="0"
                          :max="100"
                          :precision="4"
                          :formatter="inputNumberFormatter"
                          :parser="inputNumberParser"
                          size="small"
                          style="width: 100%"
                          addon-after="%"
                          autofocus
                          @blur="endEdit"
                          @pressEnter="endEdit"
                          @change="() => onLineChange(record)"
                        />
                      </template>
                    </InventoryLineEditableCell>
                  </template>
                  <template v-else-if="column.key === 'unitPriceInTax'">
                    <InventoryLineEditableCell
                      v-if="!taxModeExcluding"
                      :active="isLineCellEditing(record.id, 'unitPriceInTax')"
                      :display="formatQty(record.unitPriceInTax)"
                      :empty="record.unitPriceInTax == null || record.unitPriceInTax === ''"
                      numeric
                      @activate="startLineCellEdit(record.id, 'unitPriceInTax')"
                      @end="endLineCellEdit"
                    >
                      <template #edit="{ endEdit }">
                        <a-input-number
                          v-model:value="record.unitPriceInTax"
                          :min="0"
                          :precision="4"
                          :formatter="inputNumberFormatter"
                          :parser="inputNumberParser"
                          size="small"
                          style="width: 100%"
                          autofocus
                          @blur="endEdit"
                          @pressEnter="endEdit"
                          @change="() => onLineChange(record)"
                        />
                      </template>
                    </InventoryLineEditableCell>
                    <span v-else>{{ formatQty(record.unitPriceInTax) }}</span>
                  </template>
                  <template v-else-if="column.key === 'totalPriceExTax'">
                    {{ formatMoney(record.totalPriceExTax) }}
                  </template>
                  <template v-else-if="column.key === 'totalPriceInTax'">
                    {{ formatMoney(record.totalPriceInTax) }}
                  </template>
                  <template v-else-if="column.key === 'salesOrderNo'">
                    <SalesOrderSearchSelect v-model:value="record.salesOrderNo" size="small" />
                  </template>
                  <template v-else-if="column.key === 'deliveryDate'">
                    <InventoryLineEditableCell
                      :active="isLineCellEditing(record.id, 'deliveryDate')"
                      :display="record.deliveryDate || '—'"
                      :empty="!record.deliveryDate"
                      placeholder="请选择"
                      @activate="startLineCellEdit(record.id, 'deliveryDate', { select: true })"
                      @end="endLineCellEdit"
                    >
                      <template #edit="{ endEdit }">
                        <a-date-picker
                          :value="lineDeliveryDateValue(record.deliveryDate)"
                          size="small"
                          style="width: 100%"
                          :open="lineCellSelectOpen"
                          @openChange="onLineCellSelectOpenChange"
                          @change="
                            (date) => {
                              onLineDeliveryDateChange(record, date)
                              endEdit()
                            }
                          "
                        />
                      </template>
                    </InventoryLineEditableCell>
                  </template>
                  <template v-else-if="column.key === 'urgency'">
                    <InventoryLineEditableCell
                      :active="isLineCellEditing(record.id, 'urgency')"
                      :display="record.urgency || '正常'"
                      :empty="!record.urgency"
                      placeholder="请选择"
                      @activate="startLineCellEdit(record.id, 'urgency', { select: true })"
                      @end="endLineCellEdit"
                    >
                      <template #edit="{ endEdit }">
                        <a-select
                          v-model:value="record.urgency"
                          size="small"
                          style="width: 100%"
                          :options="urgencyOpts"
                          :open="lineCellSelectOpen"
                          @dropdownVisibleChange="onLineCellSelectOpenChange"
                          @change="endEdit"
                        />
                      </template>
                    </InventoryLineEditableCell>
                  </template>
                  <template v-else-if="column.key === 'receivingLocationType'">
                    <InventoryLineEditableCell
                      :active="isLineCellEditing(record.id, 'receivingLocationType')"
                      :display="
                        inboundLocationTypeLabel(
                          coerceReceivingLocationType(
                            record.receivingLocationType,
                            record.receivingWarehouse,
                          ),
                        )
                      "
                      placeholder="请选择"
                      @activate="
                        startLineCellEdit(record.id, 'receivingLocationType', { select: true })
                      "
                      @end="endLineCellEdit"
                    >
                      <template #edit="{ endEdit }">
                        <a-select
                          v-model:value="record.receivingLocationType"
                          size="small"
                          style="width: 100%"
                          :options="inboundLocationTypeOptions"
                          :open="lineCellSelectOpen"
                          @dropdownVisibleChange="onLineCellSelectOpenChange"
                          @change="
                            () => {
                              onLineLocationTypeChange(record)
                              endEdit()
                            }
                          "
                        />
                      </template>
                    </InventoryLineEditableCell>
                  </template>
                  <template v-else-if="column.key === 'receivingWarehouse'">
                    <InventoryLineEditableCell
                      :active="isLineCellEditing(record.id, 'receivingWarehouse')"
                      :display="record.receivingWarehouse || '—'"
                      :empty="!record.receivingWarehouse"
                      :placeholder="receivingPlacePlaceholder(record.receivingLocationType)"
                      @activate="
                        startLineCellEdit(record.id, 'receivingWarehouse', { select: true })
                      "
                      @end="endLineCellEdit"
                    >
                      <template #edit="{ endEdit }">
                        <a-select
                          v-model:value="record.receivingWarehouse"
                          allow-clear
                          size="small"
                          :placeholder="receivingPlacePlaceholder(record.receivingLocationType)"
                          style="width: 100%"
                          :open="lineCellSelectOpen"
                          :options="lineLocationOpts(record)"
                          @dropdownVisibleChange="onLineCellSelectOpenChange"
                          @change="endEdit"
                        />
                      </template>
                    </InventoryLineEditableCell>
                  </template>
                  <template v-else-if="column.key === 'remark'">
                    <InventoryLineEditableCell
                      :active="isLineCellEditing(record.id, 'remark')"
                      :display="record.remark || '—'"
                      :empty="!record.remark"
                      placeholder="请输入"
                      @activate="startLineCellEdit(record.id, 'remark')"
                      @end="endLineCellEdit"
                    >
                      <template #edit="{ endEdit }">
                        <a-input
                          v-model:value="record.remark"
                          size="small"
                          allow-clear
                          placeholder="请输入备注"
                          autofocus
                          @blur="endEdit"
                          @pressEnter="endEdit"
                        />
                      </template>
                    </InventoryLineEditableCell>
                  </template>
                  <template v-else-if="column.key === 'actions'">
                    <a-space :size="4">
                      <a @click="openLineEdit(record)">编辑</a>
                      <a @click="copyLine(record)">复制</a>
                      <a class="danger-link" @click="removeLine(record.id)">删除</a>
                    </a-space>
                  </template>
                  <template v-else>
                    {{ record[column.dataIndex] ?? '—' }}
                  </template>
                </template>
                <template #emptyText>
                  <div class="line-empty-placeholder">暂无数据</div>
                </template>
              </a-table>
            </div>
            <InventoryLineTableFooter
              :columns="displayColumns"
              :scroll-x="lineScrollX"
              @add-line="addBlankLine"
            >
              <template #cell="{ column }">
                <template v-if="column.key === 'index'">合计</template>
                <template v-else-if="column.key === 'productCode'">
                  项数 {{ lineSummary.lineCount }}
                </template>
                <template v-else-if="column.key === 'purchaseQty'">
                  {{ formatQty(lineSummary.qtyTotal) }}
                </template>
                <template v-else-if="column.key === 'totalPriceExTax'">
                  {{ formatMoney(lineSummary.amountExTax) }}
                </template>
                <template v-else-if="column.key === 'totalPriceInTax'">
                  {{ formatMoney(lineSummary.amountInTax) }}
                </template>
              </template>
            </InventoryLineTableFooter>
          </div>
        </div>
      </div>
    </div>

    <template #footer>
      <a-button size="small" @click="handleCancel">
        <CloseOutlined />
        取消
      </a-button>
      <a-button type="primary" size="small" @click="handleSave">
        <CheckOutlined />
        保存
      </a-button>
    </template>
  </FormCreateShell>

  <SelectBomMaterialModal
    v-if="isActive"
    v-model:open="productPickerOpen"
    title="添加产品/物料"
    :multiple="true"
    picker-default-item-type="产品"
    :include-spu-templates="true"
    hide-material-drawing
    enable-catalog-source
    :default-catalog-source="pickerCatalogSource"
    @selected="onSalesProductsSelected"
  />

  <ConfigureSalesSpuVariantModal
    v-model:open="variantConfigOpen"
    :spu-id="variantConfigSpuId"
    :initial-variant-values="variantConfigInitialValues"
    confirm-text="确定"
    @confirm="onVariantConfigConfirm"
  />

  <PurchaseOrderLineEditModal
    v-model:open="lineEditOpen"
    :line="lineEditTarget"
    :tax-mode-excluding="taxModeExcluding"
    @save="onLineEditSave"
  />

  <TableColumnSettingDrawer
    v-model:open="columnDrawerOpen"
    v-model:settings="columnSettings"
    :default-settings="defaultColumnSettings"
    title="采购清单列设置"
  />

  <a-modal
    v-model:open="contractLinePickOpen"
    title="从标准合同带入明细"
    width="min(1200px, 94vw)"
    :mask-closable="false"
    destroy-on-close
    class="contract-line-pick-modal"
    @cancel="contractLinePickOpen = false"
  >
    <a-alert
      type="info"
      show-icon
      class="contract-pick-alert"
      :message="`合同 ${contractPickContract?.contractNo || ''} · 左侧勾选明细，右侧为已选（默认全选）`"
    />
    <div class="contract-picker-body">
      <div class="contract-table-panel">
        <a-table
          size="small"
          bordered
          row-key="pickKey"
          :columns="contractPickColumns"
          :data-source="contractPickPagedRows"
          :pagination="false"
          :row-selection="contractPickRowSelection"
          :scroll="{ x: 720, y: 360 }"
        >
          <template #bodyCell="{ column, record }">
            <template v-if="column.key === 'unitPriceExTax'">
              {{ formatQty(record.unitPriceExTax) }}
            </template>
            <template v-else-if="column.key === 'qty'">
              {{ formatQty(record.qty) }}
            </template>
          </template>
        </a-table>
        <div class="contract-table-pager">
          <a-pagination
            v-model:current="contractPickPage.current"
            v-model:page-size="contractPickPage.pageSize"
            size="small"
            :total="contractPickRows.length"
            show-size-changer
            :page-size-options="['10', '20', '50']"
            :show-total="(t) => `共 ${t} 条`"
          />
        </div>
      </div>
      <div class="contract-selected-panel">
        <div class="contract-selected-head">
          <span class="contract-selected-title">已选 {{ contractPickSelectedRows.length }} 项</span>
          <a-button
            v-if="contractPickSelectedRows.length"
            type="link"
            size="small"
            class="contract-clear-btn"
            @click="clearContractPickSelection"
          >
            清空
          </a-button>
        </div>
        <div v-if="contractPickSelectedRows.length" class="contract-selected-list">
          <div
            v-for="item in contractPickSelectedRows"
            :key="item.pickKey"
            class="contract-selected-item"
          >
            <div class="contract-selected-main">
              <span class="contract-selected-code">{{ item.productCode || '—' }}</span>
              <span class="contract-selected-name" :title="item.productName">{{
                item.productName || '—'
              }}</span>
              <span class="contract-selected-meta">
                {{ formatQty(item.qty) }} {{ item.unit || '' }} · 未税
                {{ formatQty(item.unitPriceExTax) }}
              </span>
            </div>
            <a-button
              type="text"
              size="small"
              class="contract-remove-btn"
              @click="removeContractPickRow(item.pickKey)"
            >
              <CloseOutlined />
            </a-button>
          </div>
        </div>
        <a-empty v-else :image="false" description="请从左侧选择" class="contract-selected-empty" />
      </div>
    </div>
    <template #footer>
      <a-button @click="contractLinePickOpen = false">取消</a-button>
      <a-button
        type="primary"
        :disabled="!contractPickSelectedRows.length"
        @click="confirmContractLinePick"
      >
        带入所选{{ contractPickSelectedRows.length ? ` (${contractPickSelectedRows.length})` : '' }}
      </a-button>
    </template>
  </a-modal>

  <a-modal
    v-model:open="reassignSupplierOpen"
    title="更换供应商"
    ok-text="确认拆出"
    cancel-text="取消"
    :confirm-loading="reassigning"
    destroy-on-close
    @ok="confirmReassignSupplier"
  >
    <p class="reassign-hint">
      已选
      {{ selectedLineKeys.length }}
      行明细，将从当前采购单拆出；若已有同供应商「待审核」采购单则并入，否则新建。
    </p>
    <a-form layout="vertical">
      <a-form-item label="新供应商" required>
        <PlanSupplierSelect v-model:value="reassignSupplierName" placeholder="请搜索或选择供应商" />
      </a-form-item>
    </a-form>
  </a-modal>
</template>

<script setup>
import {
  formatQty,
  formatMoney,
  formatTaxRate,
  inputNumberFormatter,
  inputNumberParser,
  roundNumber,
} from '@/utils/numberFormat'
import { computed, reactive, ref, watch, nextTick } from 'vue'
import { useRoute } from 'vue-router'
import { loadSpareAlertPurchaseDraft } from '@/utils/spareAlertPurchaseDraft'
import { message, Modal } from 'ant-design-vue'
import dayjs from 'dayjs'
import {
  PlusOutlined,
  CheckOutlined,
  CloseOutlined,
  UpOutlined,
  DownOutlined,
  InfoCircleOutlined,
} from '@ant-design/icons-vue'
import {
  settlementTypeOptions,
  settlementCycleOptions,
  settlementMethodOptions,
  deliveryMethodOptions,
  contactOptions,
  purchaserOptions,
  normalizePurchaseOrderSource,
  normalizePurchaseOrderType,
} from '@/mock/purchaseOrderOptions'
import {
  PURCHASE_REQ_TYPE_OPTIONS,
  PURCHASE_REQ_URGENCY_OPTIONS,
  normalizePurchaseReqUrgency,
} from '@/constants/purchaseRequisition'
import { getUrgencyOptions } from '@/constants/urgency'
import {
  INBOUND_LOCATION_TYPE,
  inboundLocationTypeLabel,
  inboundLocationTypeOptions,
  clearLocationIfTypeMismatch,
  coerceReceivingLocationType,
  locationOptionsForType,
  receivingPlacePlaceholder,
} from '@/utils/inboundBatchDisplay'
import { warehouseState } from '@/store/warehouseStore'
import { mockInventory } from '@/mock/inventory'
import { createPoLineItem } from '@/mock/purchaseOrders'
import { productInfoState } from '@/store/productInfoStore'
import { materialInfoState } from '@/store/materialInfoStore'
import {
  resolvePurchaseUnit,
  resolveInventoryUnit,
  convertStockDemandToPurchase,
} from '@/utils/purchaseUomConvert'
import { resolvePurchaseListPrice } from '@/utils/tradePrice'
import { applySettleFieldsFromMaterial, hasSettleUnit } from '@/utils/settleUnit'
import {
  addPurchaseOrder,
  generatePurchaseOrderNo,
  recalcPoLine,
  updatePurchaseOrder,
  reassignPoLinesToSupplier,
  canEditPurchaseOrder,
  getPurchaseOrderById,
} from '@/store/purchaseOrderStore'
import {
  appendPurchaseOrderNos,
  linkPurchaseOrderToRequisitionLines,
  purchaseRequisitionState,
} from '@/store/purchaseRequisitionStore'
import { mergeRequisitionLines } from '@/utils/purchaseMerge'
import { getSupplierByName } from '@/store/supplierStore'
import SelectBomMaterialModal from '@/views/product-process/components/SelectBomMaterialModal.vue'
import { PICKER_CATALOG_SOURCE } from '@/utils/bomSubItemPicker'
import {
  getEquipmentSparePartById,
  getEquipmentSparePartByCode,
} from '@/store/equipmentSparePartStore'
import ConfigureSalesSpuVariantModal from '@/views/sales/components/ConfigureSalesSpuVariantModal.vue'
import PlanSupplierSelect from '@/views/planning/components/PlanSupplierSelect.vue'
import ContractSelect from '@/views/sales/components/ContractSelect.vue'
import { getSalesContractByNo, resolveContractPrice } from '@/store/salesContractStore'
import { CONTRACT_CASH_DIRECTION, CONTRACT_TYPE } from '@/constants/salesContract'
import { findSalesOrderByOrderNo } from '@/store/salesOrderStore'
import SalesOrderSearchSelect from './SalesOrderSearchSelect.vue'
import PurchaseOrderLineEditModal from './PurchaseOrderLineEditModal.vue'
import InventoryLineEditableCell from '@/views/inventory/components/InventoryLineEditableCell.vue'
import InventoryLineTableFooter from '@/views/inventory/components/InventoryLineTableFooter.vue'
import FormCreateShell from '@/components/FormCreateShell.vue'
import TableColumnSettingDrawer from '@/components/TableColumnSettingDrawer.vue'
import TableColumnSettingButton from '@/components/TableColumnSettingButton.vue'
import { useFormCreateModal } from '@/composables/useFormCreateModal.js'
import { useSpuVariantConfig } from '@/composables/useSpuVariantConfig'
import {
  createSpuLineDraft,
  isSpuLine,
  lineVariantSummary,
  applyResolvedSkuToProcurementLine,
  validateLinesSkuResolved,
} from '@/utils/spuLineResolve'
import { useInventoryLineTableScroll } from '@/composables/useInventoryLineTableScroll'
import { useInventoryLineCellEdit } from '@/composables/useInventoryLineCellEdit'
import { useTableColumnSettings } from '@/composables/useTableColumnSettings'
import { purchaseOrderFormLineColumns } from '@/utils/purchaseOrderLineColumns'

const props = defineProps({
  open: { type: Boolean, default: false },
  pageMode: { type: Boolean, default: false },
  listPath: { type: String, default: '' },
  editRecord: { type: Object, default: null },
})

const emit = defineEmits(['update:open', 'saved'])
const route = useRoute()
/** 从待采购清单带入时记下申请单号和来源，保存时回写申请明细 */
const pendingPrefill = ref(null)

const isEdit = computed(() => Boolean(props.editRecord?.id))
const { isActive, shellTitle, handleCancel, closeAfterSave } = useFormCreateModal(props, emit, {
  listPath: '/procurement/purchase-orders',
  getTitle: () => (isEdit.value ? '编辑采购单' : '新增采购单'),
})

const taxModeExcluding = ref(true)
const addingItems = ref(false)
const basicInfoCollapsed = ref(false)
const productPickerOpen = ref(false)
const prevHeaderDeliveryDate = ref('')
/** 当前关联的支出合同（用于新增行套价） */
const linkedContract = ref(null)
const contractLinePickOpen = ref(false)
const contractPickContract = ref(null)
const contractPickRows = ref([])
const contractPickKeys = ref([])
const contractPickSelectedRows = ref([])
const contractPickPage = reactive({ current: 1, pageSize: 10 })
const contractPickColumns = [
  { title: '物料编码', dataIndex: 'productCode', width: 130, ellipsis: true },
  { title: '名称', dataIndex: 'productName', width: 160, ellipsis: true },
  { title: '规格', dataIndex: 'specModel', width: 120, ellipsis: true },
  { title: '数量', key: 'qty', dataIndex: 'qty', width: 88, align: 'right' },
  { title: '单位', dataIndex: 'unit', width: 64 },
  {
    title: '未税单价',
    key: 'unitPriceExTax',
    dataIndex: 'unitPriceExTax',
    width: 100,
    align: 'right',
  },
]
const contractPickPagedRows = computed(() => {
  const start = (contractPickPage.current - 1) * contractPickPage.pageSize
  return contractPickRows.value.slice(start, start + contractPickPage.pageSize)
})
const contractPickRowSelection = computed(() => ({
  selectedRowKeys: contractPickKeys.value,
  onChange: onContractPickKeysChange,
  preserveSelectedRowKeys: true,
}))
const prevHeaderReceivingWarehouse = ref(undefined)
const lineEditOpen = ref(false)
const lineEditTarget = ref(null)
const lineEditSourceId = ref(null)
const selectedLineKeys = ref([])
const reassignSupplierOpen = ref(false)
const reassignSupplierName = ref('')
const reassigning = ref(false)
const canReassignSupplier = computed(() => isEdit.value && canEditPurchaseOrder(props.editRecord))

const lineRowSelection = computed(() => {
  if (!canReassignSupplier.value) return null
  return {
    selectedRowKeys: selectedLineKeys.value,
    onChange: (keys) => {
      selectedLineKeys.value = keys
    },
  }
})
const {
  variantConfigOpen,
  variantConfigSpuId,
  variantConfigInitialValues,
  variantConfigTargetLine,
  openVariantConfig,
  lineVariantDisplay,
} = useSpuVariantConfig()

const settlementTypeOpts = settlementTypeOptions.map((v) => ({ label: v, value: v }))
const settlementCycleOpts = settlementCycleOptions.map((v) => ({ label: v, value: v }))
const settlementMethodOpts = settlementMethodOptions.map((v) => ({ label: v, value: v }))
const deliveryMethodOpts = deliveryMethodOptions.map((v) => ({ label: v, value: v }))
const applyTypeOpts = PURCHASE_REQ_TYPE_OPTIONS
const headerUrgencyOpts = PURCHASE_REQ_URGENCY_OPTIONS
const purchaserOpts = purchaserOptions.map((v) => ({ label: v, value: v }))
const contactOpts = contactOptions.map((c) => ({ label: c.label, value: c.value, phone: c.phone }))
const headerLocationOpts = computed(() => {
  void warehouseState.warehouses
  return locationOptionsForType(form.receivingLocationType)
})

function lineLocationOpts(line) {
  void warehouseState.warehouses
  return locationOptionsForType(line?.receivingLocationType)
}

function filterWarehouseOption(input, option) {
  return (option?.label || '').toLowerCase().includes(String(input || '').toLowerCase())
}
const urgencyOpts = getUrgencyOptions()

const taxModeHint = computed(() =>
  taxModeExcluding.value
    ? '当前：按不含税单价算含税（请填不含税单价，含税单价自动计算且不可编辑）'
    : '当前：按含税单价算不含税（请填含税单价，不含税单价自动计算且不可编辑）',
)

const { columnSettings, columnDrawerOpen, displayColumns, tableScrollX, defaultColumnSettings } =
  useTableColumnSettings('purchase-order-form-lines-v9', purchaseOrderFormLineColumns, {
    minScrollX: 2450,
    pinEdgeColumns: false,
    pinActionColumn: true,
  })

const lineScrollX = tableScrollX

const form = reactive({
  orderNo: '',
  applyType: '生产采购',
  urgency: '正常',
  supplier: '',
  settlementType: '先款后货',
  settlementCycle: '月结',
  settlementMethod: '现金结算',
  salesOrderNo: '',
  workOrderNo: '',
  deliveryDate: null,
  reminderDate: null,
  deliveryMethod: '定时交货',
  leadTimeDays: 12,
  contactPerson: undefined,
  contactPhone: '',
  contractNo: '',
  shippingAddress: '',
  receivingLocationType: INBOUND_LOCATION_TYPE.WAREHOUSE,
  receivingWarehouse: undefined,
  purchaser: 'admin1',
  remark: '',
  lineItems: [],
})

const pickerCatalogSource = computed(() =>
  form.applyType === '备件采购' ? PICKER_CATALOG_SOURCE.SPARE : PICKER_CATALOG_SOURCE.PRODUCT,
)

const lineSummary = computed(() => {
  const lines = form.lineItems.filter((line) => lineItemCode(line))
  const qtyTotal = lines.reduce((sum, line) => sum + (Number(line.purchaseQty) || 0), 0)
  const amountExTax = lines.reduce((sum, line) => sum + (Number(line.totalPriceExTax) || 0), 0)
  const amountInTax = lines.reduce((sum, line) => sum + (Number(line.totalPriceInTax) || 0), 0)
  return {
    lineCount: lines.length,
    qtyTotal: Math.round(qtyTotal * 100) / 100,
    amountExTax: Math.round(amountExTax * 100) / 100,
    amountInTax: Math.round(amountInTax * 100) / 100,
  }
})

const {
  panelRef: lineTablePanelRef,
  panelStyle: lineTablePanelStyle,
  tableScroll: lineTableScroll,
  isScrolling: isLineTableScrolling,
  updateScrollY,
} = useInventoryLineTableScroll({
  scrollX: lineScrollX,
  getRowCount: () => form.lineItems.length,
})

const {
  selectOpen: lineCellSelectOpen,
  isEditing: isLineCellEditing,
  startEdit: startLineCellEdit,
  endEdit: endLineCellEdit,
  onSelectOpenChange: onLineCellSelectOpenChange,
} = useInventoryLineCellEdit()

watch(
  () => isActive.value,
  (visible) => {
    if (!visible) return
    nextTick(() => {
      updateScrollY()
      setTimeout(updateScrollY, 120)
    })
  },
)

watch(displayColumns, () => nextTick(updateScrollY), { deep: true })

function applySpareAlertPrefill() {
  const draft = loadSpareAlertPurchaseDraft(route.query.spareAlertKey)
  if (!draft) return
  const lines = []
  draft.lines.forEach((item) => {
    const part = getEquipmentSparePartByCode(item.code)
    if (!part) return
    const line = mapPickerToPoLine({
      id: part.id,
      code: part.code,
      name: part.name,
      itemType: '备件',
      specModel: part.spec || '',
      material: part.material || '',
      categoryName: part.category || '',
      inventoryUnit: part.unit,
      unit: part.unit,
      inputTaxRate: part.inputTaxRate,
    })
    const qty = Number(item.qty)
    if (Number.isFinite(qty) && qty > 0) line.purchaseQty = qty
    const warehouse = item.warehouse || part.defaultWarehouseName || ''
    if (warehouse) {
      line.receivingLocationType = INBOUND_LOCATION_TYPE.WAREHOUSE
      line.receivingWarehouse = warehouse
    }
    lines.push(line)
  })
  if (!lines.length) return
  form.applyType = '备件采购'
  form.remark = '备件预警补货'
  const warehouses = [...new Set(lines.map((line) => line.receivingWarehouse).filter(Boolean))]
  if (warehouses.length === 1) {
    form.receivingLocationType = INBOUND_LOCATION_TYPE.WAREHOUSE
    form.receivingWarehouse = warehouses[0]
  }
  form.lineItems = lines
}

watch(
  () => [
    isActive.value,
    props.editRecord?.id,
    route.query.ids,
    route.query.lineIds,
    route.query.spareAlertKey,
  ],
  ([visible]) => {
    if (!visible) return
    basicInfoCollapsed.value = false
    taxModeExcluding.value = true
    selectedLineKeys.value = []
    if (props.editRecord) {
      pendingPrefill.value = null
      loadEditForm(props.editRecord)
    } else {
      resetForm()
      applyPendingPurchasePrefill()
      applySpareAlertPrefill()
    }
    nextTick(() => {
      updateScrollY()
      setTimeout(updateScrollY, 120)
    })
  },
  { immediate: true },
)

function toggleBasicInfo() {
  basicInfoCollapsed.value = !basicInfoCollapsed.value
  nextTick(() => {
    updateScrollY()
    setTimeout(updateScrollY, 120)
  })
}

function normalizeLineItems(items) {
  return items.map((line) => ({
    ...line,
    productName: line.productName || line.itemName || '',
    productCode: line.productCode || line.itemCode || '',
    itemName: line.itemName || line.productName || '',
    itemCode: line.itemCode || line.productCode || '',
    drawingNo: line.drawingNo || '',
    stockQty: line.stockQty ?? 0,
    deliveryDate: line.deliveryDate || '',
    salesOrderNo: line.salesOrderNo || '',
    urgency: line.urgency || '正常',
    receivingLocationType: coerceReceivingLocationType(
      line.receivingLocationType,
      line.receivingWarehouse,
    ),
    receivingWarehouse: line.receivingWarehouse || '',
    remark: line.remark || '',
  }))
}

function syncHeaderTrackers() {
  prevHeaderDeliveryDate.value = form.deliveryDate ? form.deliveryDate.format('YYYY-MM-DD') : ''
  prevHeaderReceivingWarehouse.value = form.receivingWarehouse
}

function uniqueTexts(list) {
  return [...new Set((list || []).map((item) => String(item || '').trim()).filter(Boolean))]
}

function applySupplierProfile(name) {
  const supplierName = String(name || '').trim()
  form.supplier = supplierName
  if (!supplierName) return
  const supplier = getSupplierByName(supplierName)
  if (!supplier) return
  const contact = (supplier.contacts || []).find((item) => item?.name)
  if (contact) {
    form.contactPerson = contact.name
    form.contactPhone = contact.phone || ''
  }
  if (settlementTypeOptions.includes(supplier.settlementType)) {
    form.settlementType = supplier.settlementType
  } else if (supplier.settlementType === '先货后款') {
    form.settlementType = '货到付款'
  }
  if (settlementMethodOptions.includes(supplier.settlementMethod)) {
    form.settlementMethod = supplier.settlementMethod
  }
  if (settlementCycleOptions.includes(supplier.settlementCycle)) {
    form.settlementCycle = supplier.settlementCycle
  }
  const leadTime = Number(supplier.supplyCycleDays)
  if (Number.isFinite(leadTime) && leadTime >= 0) form.leadTimeDays = leadTime
}

function mergedLineToPoLine(line) {
  return createPoLineItem({
    productName: line.materialName,
    productCode: line.materialCode,
    itemName: line.materialName,
    itemCode: line.materialCode,
    itemType: line.materialType || '物料',
    specModel: line.specModel,
    material: line.material,
    stockQty: line.stockQty,
    purchaseQty: line.planPurchaseQty,
    unit: line.unit || line.purchaseUnit || '个',
    purchaseUnit: line.purchaseUnit || line.unit || '个',
    inventoryUnit: line.inventoryUnit || '',
    settleUnit: line.settleUnit || '',
    settleQty: line.settleQty,
    standardUnitWeight: line.standardUnitWeight,
    variantSummary: line.variantSummary || '',
    unitPriceExTax: line.unitPriceExTax,
    taxRate: line.taxRate,
    unitPriceInTax: line.unitPriceInTax,
    totalPriceExTax: line.totalPriceExTax,
    totalPriceInTax: line.totalPriceInTax,
    receivingMode: line.receivingMode || '正常收货',
    receivingLocationType: coerceReceivingLocationType(
      line.receivingLocationType,
      line.receivingWarehouse,
    ),
    receivingWarehouse: line.receivingWarehouse || '',
    deliveryDate: line.deliveryDate || line.expectedArrivalDate || '',
    salesOrderNo: (line.sourceSalesOrderNos || []).filter(Boolean).join(','),
    urgency: line.urgency || '正常',
    remark: line.remark || '',
    sourceReqNos: line.sourceReqNos || [],
    sourceLineIds: line.sourceLineIds || [],
  })
}

function applyPendingPurchasePrefill() {
  pendingPrefill.value = null
  if (!props.pageMode || route.path !== '/procurement/purchase-orders/new') return
  const ids = String(route.query.ids || '')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean)
  const lineIds = String(route.query.lineIds || '')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean)
  if (!ids.length || !lineIds.length) return

  const requisitions = (purchaseRequisitionState.requisitions || []).filter((req) =>
    ids.includes(String(req.id)),
  )
  const merged = mergeRequisitionLines(requisitions, { onlyPending: true, lineIds })
  if (!merged.length) {
    message.warning('没有可带入的待采购明细')
    return
  }

  const lines = merged.map((line) => mergedLineToPoLine(line))
  lines.forEach((line) => recalcLineWithMode(line))
  form.lineItems = lines

  const suppliers = uniqueTexts(
    merged.map((line) => (line.designatedSupplier ? line.supplierName : '')),
  )
  if (suppliers.length === 1) applySupplierProfile(suppliers[0])

  const types = uniqueTexts(requisitions.map((req) => normalizePurchaseOrderType(req.purchaseType)))
  form.applyType = types.length === 1 ? types[0] : '生产采购'
  form.urgency = merged.reduce((best, line) => {
    const urgency = normalizePurchaseReqUrgency(line.urgency)
    const rank = { 正常: 1, 紧急: 2, 特急: 3 }
    return (rank[urgency] || 0) > (rank[best] || 0) ? urgency : best
  }, '正常')

  const salesOrders = uniqueTexts(merged.flatMap((line) => line.sourceSalesOrderNos || []))
  if (salesOrders.length === 1) form.salesOrderNo = salesOrders[0]

  const deliveryDates = uniqueTexts(
    merged.map((line) => line.deliveryDate || line.expectedArrivalDate),
  ).sort()
  if (deliveryDates.length) form.deliveryDate = dayjs(deliveryDates[0])

  const locationTypes = uniqueTexts(lines.map((line) => line.receivingLocationType))
  const warehouses = uniqueTexts(lines.map((line) => line.receivingWarehouse))
  if (locationTypes.length === 1) form.receivingLocationType = locationTypes[0]
  if (warehouses.length === 1) form.receivingWarehouse = warehouses[0]

  const purchasers = uniqueTexts(requisitions.map((req) => req.salesperson))
  if (purchasers.length === 1 && purchaserOptions.includes(purchasers[0])) {
    form.purchaser = purchasers[0]
  }

  const reqNos = uniqueTexts(merged.flatMap((line) => line.sourceReqNos || []))
  pendingPrefill.value = {
    reqNo: reqNos.join(','),
    orderSource: '采购申请',
  }
  syncHeaderTrackers()
}

function resetForm() {
  linkedContract.value = null
  form.orderNo = ''
  form.applyType = '生产采购'
  form.urgency = '正常'
  form.supplier = ''
  form.settlementType = '先款后货'
  form.settlementCycle = '月结'
  form.settlementMethod = '现金结算'
  form.salesOrderNo = ''
  form.workOrderNo = ''
  form.deliveryDate = null
  form.reminderDate = null
  form.deliveryMethod = '定时交货'
  form.leadTimeDays = 12
  form.contactPerson = undefined
  form.contactPhone = ''
  form.contractNo = ''
  form.shippingAddress = ''
  form.receivingLocationType = INBOUND_LOCATION_TYPE.WAREHOUSE
  form.receivingWarehouse = undefined
  form.purchaser = 'admin1'
  form.remark = ''
  form.lineItems = []
  selectedLineKeys.value = []
  syncHeaderTrackers()
  addBlankLine()
}

function loadEditForm(record) {
  form.orderNo = record.orderNo
  form.applyType = normalizePurchaseOrderType(record.applyType)
  form.urgency = record.urgency
    ? normalizePurchaseReqUrgency(record.urgency)
    : String(record.applyType || '').trim() === '紧急采购'
      ? '紧急'
      : '正常'
  form.supplier = record.supplier
  form.settlementType = record.settlementType
  form.settlementCycle = record.settlementCycle
  form.settlementMethod = record.settlementMethod
  form.salesOrderNo = record.salesOrderNo || ''
  form.workOrderNo = record.workOrderNo || ''
  form.deliveryDate = record.deliveryDate ? dayjs(record.deliveryDate) : null
  form.reminderDate = record.reminderDate ? dayjs(record.reminderDate) : null
  form.deliveryMethod = record.deliveryMethod
  form.leadTimeDays = record.leadTimeDays
  form.contactPerson = record.contactPerson || undefined
  form.contactPhone = record.contactPhone || ''
  form.contractNo = record.contractNo || ''
  form.shippingAddress = record.shippingAddress || ''
  form.receivingLocationType = coerceReceivingLocationType(
    record.receivingLocationType,
    record.receivingWarehouse,
  )
  form.receivingWarehouse = record.receivingWarehouse || undefined
  form.purchaser = record.purchaser
  form.remark = record.remark || ''
  form.lineItems = normalizeLineItems(record.lineItems || [])
  linkedContract.value = form.contractNo ? getSalesContractByNo(form.contractNo) : null
  syncHeaderTrackers()
}

function resolveLinkedContract() {
  if (linkedContract.value?.contractNo === form.contractNo) return linkedContract.value
  if (!form.contractNo) return null
  return getSalesContractByNo(form.contractNo)
}

/** 按合同协议价/折扣写入采购行未税单价；返回是否命中合同价 */
function applyContractPriceToPoLine(line, contract) {
  if (!line || !contract) return false
  const code = lineItemCode(line)
  const master =
    resolveMasterBySkuId(line.productId) ||
    materialInfoState.materials.find((m) => m.code === code) ||
    productInfoState.products.find((p) => p.code === code) ||
    null
  const baseList =
    resolvePurchaseListPrice(master, {
      supplierName: form.supplier,
      packSpecId: line.packSpecId,
    }).price ||
    Number(line.unitPriceExTax) ||
    0
  const priced = resolveContractPrice(contract, line.productId || '', code, baseList)
  const rate = Number(priced.lineDiscountRate)
  const list = Number(priced.listUnitPriceExTax) || 0
  const finalEx = roundNumber(list * (Number.isFinite(rate) ? rate : 1), 4)
  if (!(finalEx > 0) && priced.priceSource !== 'contract') return false
  const before = Number(line.unitPriceExTax) || 0
  line.unitPriceExTax = finalEx
  line.priceSource = priced.priceSource
  // 协议价按未税写入；表头口径跟随合同（含税合同切换为含税录入模式并反算）
  taxModeExcluding.value = contract.taxInclusive === false
  if (!taxModeExcluding.value) {
    const rate = Number(line.taxRate) || 13
    line.unitPriceInTax = roundNumber(finalEx * (1 + rate / 100), 4)
  }
  recalcLineWithMode(line)
  return (
    priced.priceSource === 'contract' ||
    (Number.isFinite(rate) && rate < 1 - 1e-9) ||
    Math.abs(finalEx - before) > 1e-9
  )
}

function applyContractPricingToExistingLines(contract) {
  let hit = 0
  ;(form.lineItems || []).forEach((line) => {
    if (applyContractPriceToPoLine(line, contract)) hit += 1
  })
  return hit
}

function mapContractLineToPoLine(cl, contract) {
  const code = String(cl.productCode || cl.itemCode || '').trim()
  const master =
    materialInfoState.materials.find((m) => m.code === code) ||
    productInfoState.products.find((p) => p.code === code) ||
    null
  const qty = Number(cl.qty ?? cl.purchaseQty) || 1
  const unitPrice =
    Number(cl.unitPriceExTax) ||
    resolvePurchaseListPrice(master, {
      supplierName: form.supplier,
      packSpecId: cl.packSpecId,
    }).price ||
    0
  const taxRate = Number(master?.inputTaxRate ?? 13)
  const line = createPoLineItem({
    productName: cl.productName || cl.itemName || master?.name || '',
    productCode: code,
    itemName: cl.productName || cl.itemName || master?.name || '',
    itemCode: code,
    itemType:
      master?.itemType ||
      (productInfoState.products.some((p) => p.code === code) ? '产品' : '物料'),
    category: master?.categoryName || '',
    specModel: cl.specModel || master?.specModel || '',
    material: cl.material || master?.material || '',
    drawingNo: master?.drawingNo || '',
    stockQty: resolveStockQty(code),
    purchaseQty: qty,
    unit: cl.unit || resolvePurchaseUnit(master || {}),
    purchaseUnit: cl.unit || resolvePurchaseUnit(master || {}),
    inventoryUnit: resolveInventoryUnit(master || {}),
    unitPriceExTax: unitPrice,
    taxRate,
    deliveryDate: cl.deliveryDate || headerDeliveryDateStr(),
    salesOrderNo: form.salesOrderNo || '',
    receivingLocationType: form.receivingLocationType,
    receivingWarehouse: form.receivingWarehouse || '',
    urgency: '正常',
    priceSource: 'contract',
    productId: master?.id || cl.productId || '',
  })
  if (master) applySettleFieldsFromMaterial(line, master)
  applyContractPriceToPoLine(line, contract)
  recalcLineWithMode(line)
  return line
}

function syncContractPickSelectedFromKeys(keys) {
  const list = Array.isArray(keys) ? keys : []
  const map = new Map(contractPickRows.value.map((r) => [r.pickKey, r]))
  contractPickKeys.value = list
  contractPickSelectedRows.value = list.map((key) => map.get(key)).filter(Boolean)
}

function onContractPickKeysChange(keys) {
  syncContractPickSelectedFromKeys(keys)
}

function clearContractPickSelection() {
  contractPickKeys.value = []
  contractPickSelectedRows.value = []
}

function removeContractPickRow(pickKey) {
  syncContractPickSelectedFromKeys(contractPickKeys.value.filter((k) => k !== pickKey))
}

function openStandardContractLinePicker(contract) {
  const rows = (contract.lineItems || [])
    .filter(
      (l) => String(l.productCode || l.itemCode || '').trim() || String(l.productName || '').trim(),
    )
    .map((l, idx) => ({
      ...l,
      pickKey: l.id || `${l.productCode || 'row'}-${idx}`,
      productCode: l.productCode || l.itemCode || '',
      productName: l.productName || l.itemName || '',
      qty: Number(l.qty ?? l.purchaseQty) || 0,
      unitPriceExTax: Number(l.unitPriceExTax) || 0,
    }))
  if (!rows.length) {
    message.info(`标准合同「${contract.contractNo}」暂无明细可带出`)
    return
  }
  contractPickContract.value = contract
  contractPickRows.value = rows
  contractPickPage.current = 1
  contractPickPage.pageSize = 10
  syncContractPickSelectedFromKeys(rows.map((r) => r.pickKey))
  contractLinePickOpen.value = true
}

function confirmContractLinePick() {
  const contract = contractPickContract.value
  if (!contract) {
    contractLinePickOpen.value = false
    return
  }
  const selected = contractPickSelectedRows.value
  if (!selected.length) {
    message.warning('请至少选择一行合同明细')
    return
  }
  taxModeExcluding.value = contract.taxInclusive === false
  form.lineItems = selected.map((row) => mapContractLineToPoLine(row, contract))
  contractLinePickOpen.value = false
  message.success(
    `已从标准合同「${contract.contractNo}」带入 ${selected.length} 条采购明细` +
      (contract.taxInclusive !== false ? '' : '（合同为未税口径）'),
  )
}

function onContractChange(no, contractFromSelect) {
  if (!no) {
    linkedContract.value = null
    return
  }
  const contract = contractFromSelect || getSalesContractByNo(no)
  if (!contract) {
    linkedContract.value = null
    message.info('未在合同台账中找到该编号，已按输入编号保存（不自动带出明细/协议价）')
    return
  }
  if (contract.cashDirection && contract.cashDirection !== CONTRACT_CASH_DIRECTION.EXPENSE) {
    message.warning('采购订单只能关联支出合同')
    form.contractNo = ''
    linkedContract.value = null
    return
  }
  linkedContract.value = contract
  if (contract.supplierName && !form.supplier) {
    form.supplier = contract.supplierName
  }
  if (contract.settlementCycle) {
    form.settlementCycle = contract.settlementCycle
  }
  if (contract.settlementMethod) {
    form.settlementMethod = contract.settlementMethod
  }

  const hasLines = hasMeaningfulPoLines()

  if (contract.contractType === CONTRACT_TYPE.FRAMEWORK) {
    const hit = hasLines ? applyContractPricingToExistingLines(contract) : 0
    if (hasLines) {
      message.success(
        hit
          ? `已按框架合同「${contract.contractNo}」匹配协议价（命中 ${hit} 行；未命中行保持原价或默认折扣）`
          : `已关联框架合同「${contract.contractNo}」：当前明细未命中价目，后续添加物料将自动尝试套协议价`,
      )
    } else {
      message.info(
        `已关联框架合同「${contract.contractNo}」：不整单带入清单；添加物料后按编码匹配协议价`,
      )
    }
    return
  }

  if (contract.contractType === CONTRACT_TYPE.STANDARD) {
    if (hasLines) {
      const hit = applyContractPricingToExistingLines(contract)
      message.success(
        hit
          ? `订单已有明细，已按标准合同「${contract.contractNo}」匹配更新 ${hit} 行协议价（不追加合同行）`
          : `订单已有明细，标准合同「${contract.contractNo}」未匹配到可更新单价的行（明细未改动）`,
      )
      return
    }
    openStandardContractLinePicker(contract)
    return
  }

  if (hasLines) applyContractPricingToExistingLines(contract)
}

function onSupplierChange() {
  /* placeholder for supplier linkage */
}

function onContactChange(name) {
  const c = contactOpts.find((item) => item.value === name)
  if (c?.phone) form.contactPhone = c.phone
}

function resolveStockQty(code) {
  const inv = mockInventory.find((m) => m.code === code)
  return inv?.stockQty ?? 0
}

function resolveMasterRecord(payload) {
  if (payload.itemType === '产品') {
    return productInfoState.products.find((p) => p.id === payload.id) || null
  }
  if (payload.itemType === '备件') {
    const part =
      getEquipmentSparePartById(payload.id) || getEquipmentSparePartByCode(payload.code) || null
    if (!part) {
      return {
        inventoryUnit: payload.inventoryUnit || payload.unit,
        unit: payload.inventoryUnit || payload.unit,
        specModel: payload.specModel,
        categoryName: payload.categoryName,
        material: payload.material,
        inputTaxRate: payload.inputTaxRate,
      }
    }
    return {
      ...part,
      inventoryUnit: part.unit,
      specModel: part.spec,
      categoryName: part.category,
      material: part.material,
      inputTaxRate: part.inputTaxRate,
    }
  }
  return materialInfoState.materials.find((m) => m.id === payload.id) || null
}

function headerDeliveryDateStr() {
  return form.deliveryDate ? form.deliveryDate.format('YYYY-MM-DD') : ''
}

function mapPickerToPoLine(payload) {
  const master = resolveMasterRecord(payload)
  const code = payload.code || ''
  const unitPrice =
    resolvePurchaseListPrice(master, {
      supplierName: form.supplier,
      packSpecId: payload.packSpecId,
    }).price ||
    Number(payload.unitPrice) ||
    0
  const taxRate = Number(master?.inputTaxRate ?? 13)
  const variantValues = master?.variantValues
    ? { ...master.variantValues }
    : payload.variantValues
      ? { ...payload.variantValues }
      : {}
  const converted = convertStockDemandToPurchase(1, master || payload)

  const line = createPoLineItem({
    productName: payload.name,
    productCode: code,
    itemName: payload.name,
    itemCode: code,
    itemType: payload.itemType || '物料',
    category: payload.categoryName || master?.categoryName || '',
    specModel: payload.specModel || master?.specModel || '',
    specAttr: master?.standardSpec || '',
    material: payload.material || master?.material || '',
    drawingNo: payload.drawingNo || '',
    stockQty: resolveStockQty(code),
    purchaseQty: 1,
    unit: converted.purchaseUnit || resolvePurchaseUnit(master || payload),
    purchaseUnit: converted.purchaseUnit || resolvePurchaseUnit(master || payload),
    inventoryUnit: converted.inventoryUnit || resolveInventoryUnit(master || payload),
    packageContent: converted.purchaseConvertRate,
    purchaseConvertRate: converted.purchaseConvertRate,
    convertHint: converted.convertHint,
    settleUnit: master?.settleUnit || payload.settleUnit || '',
    standardUnitWeight: master?.standardUnitWeight ?? payload.standardUnitWeight,
    unitPriceExTax: unitPrice,
    taxRate,
    deliveryDate: headerDeliveryDateStr(),
    salesOrderNo: form.salesOrderNo || '',
    receivingLocationType: form.receivingLocationType,
    receivingWarehouse: form.receivingWarehouse || '',
    urgency: '正常',
    remark: '',
    isSpuLine: false,
    spuId: master?.spuId || payload.spuId || '',
    spuName: master?.spuName || payload.spuName || '',
    productId: payload.id || master?.id || '',
    variantValues,
    variantSummary: master?.variantSummary || payload.variantSummary || '',
  })
  const contract = resolveLinkedContract()
  if (contract) applyContractPriceToPoLine(line, contract)
  else recalcLineWithMode(line)
  return line
}

function lineItemCode(line) {
  return line.productCode || line.itemCode || ''
}

/** 是否已有有效采购明细（排除空白占位行） */
function hasMeaningfulPoLines() {
  return (form.lineItems || []).some(
    (line) =>
      String(lineItemCode(line) || '').trim() ||
      String(line.productName || line.itemName || '').trim(),
  )
}

function openProductPicker() {
  productPickerOpen.value = true
}

function onSalesProductsSelected(rows) {
  const list = Array.isArray(rows) ? rows : [rows]
  const skuRows = list.filter((r) => r.pickType !== 'spu')
  const spuRows = list.filter((r) => r.pickType === 'spu')
  if (skuRows.length) onProductsSelected(skuRows)
  if (spuRows.length) onSpuDraftSelected(spuRows)
}

function onSpuDraftSelected(rows) {
  let added = 0
  rows.forEach((payload) => {
    const spuId = payload.spuId || payload.id
    if (!spuId) return
    const dup = form.lineItems.some(
      (line) => isSpuLine(line) && line.spuId === spuId && !line.productId,
    )
    if (dup) return
    const draft = createSpuLineDraft(payload)
    const line = createPoLineItem({
      ...draft,
      itemName: draft.productName,
      itemCode: '',
      purchaseQty: 1,
      deliveryDate: headerDeliveryDateStr(),
      salesOrderNo: form.salesOrderNo || '',
      receivingLocationType: form.receivingLocationType,
      receivingWarehouse: form.receivingWarehouse || '',
      remark: '',
    })
    recalcLineWithMode(line)
    form.lineItems.push(line)
    added += 1
  })
  if (!added) {
    message.info('所选产品族已在明细中（待配置变体），未重复添加')
    return
  }
  message.success(`已添加 ${added} 个产品族，请点击规格型号 / 变体属性完成配置`)
}

function onVariantConfigConfirm(payload) {
  const { resolved, variantValues } = payload || {}
  if (!resolved?.sku) {
    message.warning('未匹配到 SKU')
    return
  }
  const target = variantConfigTargetLine.value
  if (!target) {
    message.warning('未找到待配置的明细行')
    return
  }
  const dupSku = form.lineItems.some(
    (line) => line.id !== target.id && lineItemCode(line) === resolved.productCode,
  )
  if (dupSku) {
    message.warning(`产品编码「${resolved.productCode}」已在明细中`)
    return
  }
  applyResolvedSkuToProcurementLine(target, resolved)
  target.variantValues = { ...(variantValues || resolved.variantValues || {}) }
  target.variantSummary = lineVariantSummary(target)
  target.itemName = target.productName
  target.itemCode = target.productCode
  target.stockQty = resolveStockQty(resolved.productCode)
  const master = resolveMasterBySkuId(resolved.productId)
  if (master) {
    const unitPrice = resolvePurchaseListPrice(master, {
      supplierName: form.supplier,
      packSpecId: target.packSpecId,
    }).price
    if (taxModeExcluding.value) {
      target.unitPriceExTax = unitPrice
    } else {
      target.unitPriceInTax = roundNumber(unitPrice * (1 + (Number(target.taxRate) || 13) / 100), 4)
    }
    target.taxRate = Number(master.inputTaxRate ?? target.taxRate ?? 13)
    target.unit = resolvePurchaseUnit(master)
    target.purchaseUnit = target.unit
    target.inventoryUnit = resolveInventoryUnit(master)
    const converted = convertStockDemandToPurchase(1, master)
    const convertRate = converted.purchaseConvertRate
    target.packageContent = convertRate
    target.purchaseConvertRate = convertRate
    target.convertHint = converted.convertHint || target.convertHint
    applySettleFieldsFromMaterial(target, master)
    target.drawingNo = master.drawingNo || target.drawingNo || ''
    target.category = master.categoryName || target.category || ''
  }
  const contract = resolveLinkedContract()
  if (contract) applyContractPriceToPoLine(target, contract)
  else recalcLineWithMode(target)
  message.success('变体已配置')
}

function resolveMasterBySkuId(productId) {
  if (!productId) return null
  return (
    productInfoState.products.find((p) => p.id === productId) ||
    materialInfoState.materials.find((m) => m.id === productId) ||
    null
  )
}

function onProductsSelected(rows) {
  const list = Array.isArray(rows) ? rows : [rows]
  if (!list.length) {
    message.warning('未选择物品')
    return
  }
  addingItems.value = true
  productPickerOpen.value = false
  nextTick(() => {
    try {
      let added = 0
      list.forEach((payload) => {
        const code = payload.code || ''
        if (!code) return
        if (form.lineItems.some((l) => lineItemCode(l) === code)) return
        form.lineItems.push(mapPickerToPoLine(payload))
        added += 1
      })
      if (added > 0) message.success(`已添加 ${added} 条明细`)
      else message.info('所选物品已在明细中')
    } finally {
      addingItems.value = false
    }
  })
}

function addBlankLine() {
  const line = createPoLineItem({
    deliveryDate: headerDeliveryDateStr(),
    salesOrderNo: form.salesOrderNo || '',
    receivingLocationType: form.receivingLocationType,
    receivingWarehouse: form.receivingWarehouse || '',
  })
  recalcLineWithMode(line)
  form.lineItems.push(line)
}

function displaySalesOrderSummary(val) {
  const text = String(val ?? '').trim()
  return text || '—'
}

function resolveSalesOrderDeliveryDate(order) {
  if (!order) return ''
  const header = String(order.deliveryDate || '').slice(0, 10)
  if (header) return header
  const dates = (order.lineItems || [])
    .map((line) => String(line.deliveryDate || '').slice(0, 10))
    .filter(Boolean)
    .sort()
  return dates[0] || String(order.reminderDate || '').slice(0, 10)
}

const linkedSalesOrderSummary = computed(() => {
  const orderNo = String(form.salesOrderNo || '').trim()
  if (!orderNo) return null
  const order = findSalesOrderByOrderNo(orderNo)
  return {
    orderNo,
    customerName: displaySalesOrderSummary(order?.customerName),
    deliveryDate: displaySalesOrderSummary(resolveSalesOrderDeliveryDate(order)),
    salesperson: displaySalesOrderSummary(order?.salesperson),
  }
})

function onSalesOrderNoChange(orderNo) {
  const prev = form.salesOrderNo
  const next = orderNo || ''
  form.salesOrderNo = next
  form.lineItems.forEach((line) => {
    if (!String(line.salesOrderNo || '').trim() || line.salesOrderNo === prev) {
      line.salesOrderNo = next
    }
  })
}

function copyLine(record) {
  const copy = createPoLineItem({
    ...record,
    id: undefined,
    receivedQty: 0,
    appliedReceiptQty: 0,
    inboundQty: 0,
  })
  recalcLineWithMode(copy)
  const idx = form.lineItems.findIndex((l) => l.id === record.id)
  if (idx >= 0) form.lineItems.splice(idx + 1, 0, copy)
  else form.lineItems.push(copy)
  message.success('已复制一行明细')
}

function syncLineDeliveryDates(dateStr) {
  form.lineItems.forEach((line) => {
    line.deliveryDate = dateStr
  })
}

function onHeaderDeliveryDateChange(date) {
  const newStr = date ? date.format('YYYY-MM-DD') : ''
  const oldStr = prevHeaderDeliveryDate.value
  prevHeaderDeliveryDate.value = newStr

  if (newStr === oldStr || !form.lineItems.length) return

  if (!oldStr && newStr) {
    syncLineDeliveryDates(newStr)
    return
  }

  if (!newStr) return

  Modal.confirm({
    title: '交货日期已修改，是否同步修改明细交货日期？',
    okText: '是',
    cancelText: '否',
    onOk: () => syncLineDeliveryDates(newStr),
  })
}

function syncLineReceivingWarehouses(warehouse) {
  form.lineItems.forEach((line) => {
    line.receivingLocationType = form.receivingLocationType
    line.receivingWarehouse = warehouse || ''
  })
}

function onHeaderLocationTypeChange() {
  const next = clearLocationIfTypeMismatch(form.receivingWarehouse, form.receivingLocationType)
  form.receivingWarehouse = next
  prevHeaderReceivingWarehouse.value = next
  if (!form.lineItems.length) return
  Modal.confirm({
    title: '收货位置已修改，是否同步修改明细收货位置？',
    okText: '是',
    cancelText: '否',
    onOk: () => {
      form.lineItems.forEach((line) => {
        line.receivingLocationType = form.receivingLocationType
        const kept = clearLocationIfTypeMismatch(
          line.receivingWarehouse,
          form.receivingLocationType,
        )
        line.receivingWarehouse = kept || form.receivingWarehouse || ''
      })
    },
  })
}

function onLineLocationTypeChange(line) {
  if (!line) return
  line.receivingWarehouse =
    clearLocationIfTypeMismatch(line.receivingWarehouse, line.receivingLocationType) || ''
}

function onHeaderReceivingWarehouseChange(newVal) {
  const oldVal = prevHeaderReceivingWarehouse.value
  const changed = newVal !== oldVal
  prevHeaderReceivingWarehouse.value = newVal

  if (!changed || !form.lineItems.length) return

  if (!oldVal && newVal) {
    form.lineItems.forEach((line) => {
      if (!line.receivingWarehouse) {
        line.receivingLocationType = form.receivingLocationType
        line.receivingWarehouse = newVal
      }
    })
    return
  }

  if (!newVal) return

  Modal.confirm({
    title: '收货仓库已修改，是否同步修改明细收货仓库？',
    okText: '是',
    cancelText: '否',
    onOk: () => syncLineReceivingWarehouses(newVal),
  })
}

function lineDeliveryDateValue(value) {
  return value ? dayjs(value) : null
}

function onLineDeliveryDateChange(record, date) {
  record.deliveryDate = date ? date.format('YYYY-MM-DD') : ''
}

function recalcLineWithMode(record) {
  const rate = Number(record.taxRate) || 0
  if (taxModeExcluding.value) {
    const ex = Number(record.unitPriceExTax) || 0
    record.unitPriceInTax = roundNumber(ex * (1 + rate / 100), 4)
  } else {
    const inc = Number(record.unitPriceInTax) || 0
    record.unitPriceExTax = roundNumber(inc / (1 + rate / 100), 4)
  }
  recalcPoLine(record)
}

function onLineChange(record) {
  recalcLineWithMode(record)
}

function toggleTaxMode() {
  taxModeExcluding.value = !taxModeExcluding.value
  form.lineItems.forEach(recalcLineWithMode)
}

function removeLine(id) {
  const idx = form.lineItems.findIndex((l) => l.id === id)
  if (idx >= 0) form.lineItems.splice(idx, 1)
  selectedLineKeys.value = selectedLineKeys.value.filter((k) => k !== id)
}

function openReassignSupplier() {
  if (!canReassignSupplier.value) {
    message.warning('仅待审核 / 已拒绝的采购单可更换供应商')
    return
  }
  if (!selectedLineKeys.value.length) {
    message.warning('请先勾选要更换供应商的明细')
    return
  }
  reassignSupplierName.value = ''
  reassignSupplierOpen.value = true
}

function buildSavePayload() {
  form.lineItems.forEach((line) => {
    recalcLineWithMode(line)
    line.productName = line.productName || line.itemName || ''
    line.productCode = line.productCode || line.itemCode || ''
    line.itemName = line.productName
    line.itemCode = line.productCode
    if (!line.deliveryDate) {
      line.deliveryDate = headerDeliveryDateStr()
    }
    if (!line.receivingLocationType) line.receivingLocationType = form.receivingLocationType
    if (!line.receivingWarehouse && form.receivingWarehouse) {
      line.receivingWarehouse = form.receivingWarehouse
      line.receivingLocationType = form.receivingLocationType
    }
  })

  const orderNo = form.orderNo?.trim() || generatePurchaseOrderNo()
  return {
    ...JSON.parse(JSON.stringify(form)),
    orderNo,
    reqNo: props.editRecord?.reqNo || pendingPrefill.value?.reqNo || '',
    deliveryDate: form.deliveryDate ? form.deliveryDate.format('YYYY-MM-DD') : '',
    reminderDate: '',
    receivingLocationType: form.receivingLocationType,
    receivingWarehouse: form.receivingWarehouse || '',
    documentDate: props.editRecord?.documentDate || dayjs().format('YYYY-MM-DD'),
    orderSource: normalizePurchaseOrderSource(
      props.editRecord?.orderSource || pendingPrefill.value?.orderSource || '新增',
    ),
    applyType: normalizePurchaseOrderType(form.applyType),
    urgency: normalizePurchaseReqUrgency(form.urgency),
    status: props.editRecord?.status || '待提交',
    approvalResult: props.editRecord?.approvalResult || '',
    approverName: props.editRecord?.approverName || '',
    inboundStatus: props.editRecord?.inboundStatus || '待入库',
    overdueStatus: props.editRecord?.overdueStatus || '未逾期',
    creator: props.editRecord?.creator || 'admin1',
    createdAt: props.editRecord?.createdAt || dayjs().format('YYYY-MM-DD HH:mm'),
    updater: 'admin1',
    updatedAt: dayjs().format('YYYY-MM-DD HH:mm'),
    approvedAt: props.editRecord?.approvedAt || '',
    totalQty: form.lineItems.reduce((s, i) => s + (Number(i.purchaseQty) || 0), 0),
    amountExTax: form.lineItems.reduce((s, i) => s + (Number(i.totalPriceExTax) || 0), 0),
    amountInTax: form.lineItems.reduce((s, i) => s + (Number(i.totalPriceInTax) || 0), 0),
  }
}

function syncFormToStore() {
  if (!props.editRecord?.id) return false
  const payload = buildSavePayload()
  updatePurchaseOrder(props.editRecord.id, payload)
  return true
}

function confirmReassignSupplier() {
  const supplier = (reassignSupplierName.value || '').trim()
  if (!supplier) {
    message.warning('请选择新供应商')
    return Promise.reject()
  }
  if (!props.editRecord?.id) {
    message.warning('请先保存采购单后再更换供应商')
    return Promise.reject()
  }
  if (!form.deliveryDate) {
    message.warning('请先填写交货日期并保存后再更换供应商')
    return Promise.reject()
  }

  reassigning.value = true
  try {
    syncFormToStore()
    const res = reassignPoLinesToSupplier(props.editRecord.id, selectedLineKeys.value, supplier)
    if (!res.ok) {
      message.warning(res.message || '更换供应商失败')
      return Promise.reject()
    }

    if (res.created && res.target?.orderNo) {
      appendPurchaseOrderNos(res.target.reqNo || props.editRecord.reqNo, [res.target.orderNo])
    }

    selectedLineKeys.value = []
    reassignSupplierOpen.value = false
    message.success(res.message)

    if (res.sourceDeleted) {
      emit('saved', {
        isEdit: true,
        id: props.editRecord.id,
        data: null,
        reassigned: true,
        sourceDeleted: true,
        targetOrderNo: res.target?.orderNo,
      })
      closeAfterSave()
      return
    }

    const latest = getPurchaseOrderById(props.editRecord.id) || res.source
    if (latest) loadEditForm(latest)
    emit('saved', {
      isEdit: true,
      id: props.editRecord.id,
      data: latest,
      reassigned: true,
      targetOrderNo: res.target?.orderNo,
    })
  } finally {
    reassigning.value = false
  }
}

function openLineEdit(record) {
  lineEditSourceId.value = record.id
  lineEditTarget.value = { ...record }
  lineEditOpen.value = true
}

function onLineEditSave(updated) {
  const idx = form.lineItems.findIndex((l) => l.id === lineEditSourceId.value)
  if (idx < 0) return
  Object.assign(form.lineItems[idx], updated)
  recalcLineWithMode(form.lineItems[idx])
}

function handleSave() {
  if (!form.applyType) {
    message.warning('请选择采购类型')
    return
  }
  if (!form.urgency) {
    message.warning('请选择紧急度')
    return
  }
  if (!form.supplier) {
    message.warning('请选择供应商')
    return
  }
  if (!form.deliveryDate) {
    message.warning('请选择交货日期')
    return
  }
  if (!form.lineItems.length) {
    message.warning('请至少添加一条采购清单')
    return
  }

  const skuCheck = validateLinesSkuResolved(form.lineItems)
  if (!skuCheck.ok) {
    message.warning(skuCheck.message)
    return
  }

  const missingQty = form.lineItems.find(
    (line) => line.purchaseQty == null || Number(line.purchaseQty) <= 0,
  )
  if (missingQty) {
    message.warning(
      `请填写「${missingQty.productName || missingQty.itemName || '明细'}」的采购数量`,
    )
    return
  }

  const payload = buildSavePayload()

  if (props.pageMode) {
    if (isEdit.value) {
      updatePurchaseOrder(props.editRecord.id, payload)
    } else {
      const created = addPurchaseOrder({ ...payload, id: `po-${Date.now()}` })
      if (pendingPrefill.value) linkPurchaseOrderToRequisitionLines(created)
    }
  } else {
    emit('saved', { isEdit: isEdit.value, id: props.editRecord?.id, data: payload })
  }
  message.success(isEdit.value ? '采购单已更新' : '采购单已保存')
  closeAfterSave()
}
</script>

<style lang="less">
@import '@/views/inventory/components/inventoryLineTablePanel.less';
</style>

<style lang="less" scoped>
.po-form-shell {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

:deep(.form-create-page.purchase-order-form-modal) {
  height: auto;
  max-height: none;
  overflow: visible;

  .form-body {
    overflow: visible;
    display: flex;
    flex-direction: column;
    padding-bottom: 12px;
  }
}

:deep(.ant-modal.purchase-order-form-modal) {
  .ant-modal-body {
    max-height: calc(100vh - 160px);
    overflow: auto;
    display: flex;
    flex-direction: column;
    min-height: 0;
    padding-bottom: 12px;
  }
}

.form-layout {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.section-block {
  background: #fff;
  border-radius: 6px;
  padding: 16px;
  margin-bottom: 8px;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.05);
  flex-shrink: 0;

  .section-title-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    margin-bottom: 12px;
  }

  .section-title {
    font-size: 14px;
    font-weight: 600;
    margin-bottom: 12px;
    color: #1f1f1f;
  }

  .section-title-row .section-title {
    margin-bottom: 0;
  }

  .collapse-btn {
    padding-inline: 4px;
    height: auto;
    flex-shrink: 0;
  }

  &.is-collapsed {
    padding-top: 10px;
    padding-bottom: 10px;

    .section-title-row {
      margin-bottom: 0;
    }
  }

  &.section-block--lines {
    min-width: 0;
    display: flex;
    flex-direction: column;
    margin-bottom: 0;
  }
}

.sales-order-field {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
  width: 100%;

  :deep(.ant-select) {
    flex: 1;
    min-width: 0;
    width: auto !important;
  }
}

.sales-order-summary-icon {
  flex: 0 0 auto;
  color: #8c8c8c;
  font-size: 14px;
  cursor: pointer;
}

.sales-order-summary-pop {
  min-width: 140px;
  font-size: 13px;
  line-height: 22px;
  color: var(--text-1, #1f2329);
}

.header-form {
  flex-shrink: 0;

  :deep(.ant-form-item) {
    margin-bottom: 0;
    width: 100%;
    margin-inline-end: 0;
  }

  :deep(.ant-form-item-row) {
    flex-wrap: nowrap;
    align-items: center;
  }

  :deep(.ant-form-item-label) {
    flex: 0 0 auto;
    padding-bottom: 0;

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

  :deep(.remark-item .ant-form-item-label) {
    flex: 0 0 72px;
    align-self: flex-start;
  }
}

.line-toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
  margin-bottom: 4px;

  .tax-toggle-btn {
    color: #307068;
    border-color: #a9c6c2;
    background: #e7f2f0;
  }

  .tax-hint {
    font-size: 12px;
    color: rgba(0, 0, 0, 0.45);
  }

  :deep(.line-toolbar-setting) {
    margin-left: auto;
  }
}

:deep(.ant-table-tbody > tr > td) {
  padding: 4px 8px !important;
}

.variant-field-link {
  color: #307068;
  cursor: pointer;
  word-break: break-word;

  &:hover {
    color: #4e8a82;
  }
}

.reassign-hint {
  margin: 0 0 12px;
  font-size: 13px;
  color: rgba(0, 0, 0, 0.65);
  line-height: 1.5;
}

.contract-pick-alert {
  margin-bottom: 12px;
}

.contract-picker-body {
  display: flex;
  gap: 12px;
  height: 480px;
  max-height: calc(80vh - 200px);
  min-height: 400px;
}

.contract-table-panel {
  flex: 1;
  min-width: 0;
  min-height: 0;
  display: flex;
  flex-direction: column;
}

.contract-table-pager {
  margin-top: 12px;
  display: flex;
  justify-content: flex-end;
  flex-shrink: 0;
}

.contract-selected-panel {
  width: 28%;
  min-width: 220px;
  max-width: 300px;
  flex-shrink: 0;
  height: 100%;
  min-height: 0;
  border: 1px solid #f0f0f0;
  border-radius: 4px;
  display: flex;
  flex-direction: column;
  background: #fafafa;
  overflow: hidden;
}

.contract-selected-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 10px 12px;
  border-bottom: 1px solid #f0f0f0;
  background: #fff;
  flex-shrink: 0;
}

.contract-selected-title {
  font-weight: 600;
  font-size: 13px;
  color: #333;
}

.contract-clear-btn {
  padding: 0;
  height: auto;
}

.contract-selected-list {
  flex: 1;
  min-height: 0;
  overflow-x: hidden;
  overflow-y: auto;
  padding: 8px;
}

.contract-selected-item {
  display: flex;
  align-items: flex-start;
  gap: 4px;
  padding: 8px;
  margin-bottom: 8px;
  background: #fff;
  border: 1px solid #f0f0f0;
  border-radius: 4px;

  &:last-child {
    margin-bottom: 0;
  }
}

.contract-selected-main {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.contract-selected-code {
  font-size: 13px;
  font-weight: 600;
  color: rgba(0, 0, 0, 0.88);
}

.contract-selected-name,
.contract-selected-meta {
  font-size: 12px;
  color: rgba(0, 0, 0, 0.65);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.contract-remove-btn {
  flex-shrink: 0;
  color: rgba(0, 0, 0, 0.45);

  &:hover {
    color: #ff4d4f;
  }
}

.contract-selected-empty {
  flex: 1;
  min-height: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px 0;
}

.order-size-link {
  color: #307068;
  cursor: pointer;
  word-break: break-word;

  &:hover {
    color: #4e8a82;
  }
}

.qty-with-unit-edit {
  display: flex;
  align-items: center;
  gap: 4px;
  width: 100%;

  .line-body-cell {
    flex: 1;
    min-width: 0;
  }

  .unit-suffix {
    flex-shrink: 0;
    color: rgba(0, 0, 0, 0.45);
    font-size: 12px;
  }
}
</style>
