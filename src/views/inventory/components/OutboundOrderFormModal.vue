<template>
  <FormCreateShell
    :page-mode="pageMode"
    :embedded="embedded"
    :content-only="contentOnly"
    :open="open"
    :title="shellTitle"
    width="1400px"
    class="outbound-form-modal"
    :class="{ 'is-embedded': embedded }"
    @cancel="handleCancel"
    @update:open="(val) => emit('update:open', val)"
  >
    <div class="form-layout">
      <div class="section-block modal-basic-card">
        <div class="section-title">基本信息</div>
        <a-form :model="form" layout="inline" class="header-form horizontal-form">
          <a-row :gutter="[12, 12]" style="width: 100%">
            <a-col :span="6">
              <a-form-item label="出库单号" required>
                <a-input
                  v-model:value="form.docNo"
                  size="small"
                  placeholder="请输入出库单号"
                  :disabled="isEdit"
                />
              </a-form-item>
            </a-col>
            <a-col :span="6">
              <a-form-item label="出库类型" required>
                <a-select
                  v-model:value="form.outboundType"
                  size="small"
                  placeholder="请选择 出库类型"
                  :options="outboundTypeOpts"
                  :disabled="lockOutboundType"
                />
              </a-form-item>
            </a-col>
            <a-col :span="6">
              <a-form-item label="出库时间">
                <a-date-picker
                  v-model:value="form.outboundTime"
                  show-time
                  size="small"
                  format="YYYY-MM-DD HH:mm:ss"
                  value-format="YYYY-MM-DD HH:mm:ss"
                  style="width: 100%"
                  placeholder="请选择出库时间"
                  allow-clear
                />
              </a-form-item>
            </a-col>
            <a-col :span="6">
              <a-form-item label="位置类型">
                <a-select
                  v-model:value="form.locationType"
                  size="small"
                  :options="inboundLocationTypeOptions"
                  @change="onLocationTypeChange"
                />
              </a-form-item>
            </a-col>
            <a-col :span="6">
              <a-form-item label="出库位置">
                <a-select
                  v-model:value="form.warehouse"
                  allow-clear
                  size="small"
                  show-search
                  :placeholder="form.locationType === 'tank' ? '请选择储罐' : '请选择仓库'"
                  :options="warehouseOpts"
                  @change="onHeaderWarehouseChange"
                />
              </a-form-item>
            </a-col>
            <a-col v-if="showReceiveWarehouse" :span="6">
              <a-form-item label="领入类型">
                <a-select
                  v-model:value="form.receiveLocationType"
                  size="small"
                  :options="inboundLocationTypeOptions"
                  :disabled="lockReceiveWarehouse"
                  @change="onReceiveLocationTypeChange"
                />
              </a-form-item>
            </a-col>
            <a-col v-if="showReceiveWarehouse" :span="6">
              <a-form-item label="领入位置">
                <a-select
                  v-model:value="form.receiveWarehouse"
                  allow-clear
                  size="small"
                  show-search
                  :placeholder="form.receiveLocationType === 'tank' ? '请选择储罐' : '请选择仓库'"
                  :options="receiveWarehouseOpts"
                  :disabled="lockReceiveWarehouse"
                />
              </a-form-item>
            </a-col>
            <a-col v-if="!isSalesOutbound" :span="6">
              <a-form-item label="申请部门">
                <a-select
                  v-model:value="form.requisitionDept"
                  allow-clear
                  size="small"
                  placeholder="请选择 申请部门"
                  :options="requisitionDeptOpts"
                  :disabled="lockRequisitionDept"
                />
              </a-form-item>
            </a-col>
            <a-col :span="6">
              <a-form-item label="出库合计">
                <a-input-number
                  v-model:value="form.totalWeight"
                  :min="0"
                  :precision="4"
                  size="small"
                  style="width: 100%"
                  @change="onTotalWeightManual"
                />
              </a-form-item>
            </a-col>
            <a-col :span="6">
              <a-form-item label="销售订单">
                <a-input-group compact>
                  <a-input
                    :value="form.salesOrderNo"
                    readonly
                    size="small"
                    :style="{ width: lockSalesOrder ? '100%' : 'calc(100% - 72px)' }"
                    placeholder="请选择销售订单"
                  />
                  <a-button
                    v-if="!lockSalesOrder"
                    size="small"
                    @click="salesOrderPickerOpen = true"
                  >
                    选择
                  </a-button>
                </a-input-group>
              </a-form-item>
            </a-col>
            <a-col v-if="!isSalesOutbound" :span="6">
              <a-form-item label="合同编号">
                <a-input
                  v-model:value="form.contractNo"
                  allow-clear
                  size="small"
                  placeholder="请输入合同编号"
                />
              </a-form-item>
            </a-col>
            <a-col v-if="isSalesOutbound && form.salesOrderNo" :span="24">
              <div class="sales-order-summary">
                <span>客户名称：{{ form.customerName || '—' }}</span>
                <span class="summary-sep">/</span>
                <span>合同编号：{{ form.contractNo || '—' }}</span>
                <span class="summary-sep">/</span>
                <span>交货方式：{{ form.deliveryMethod || '—' }}</span>
                <span class="summary-sep">/</span>
                <span>业务员：{{ form.salesperson || '—' }}</span>
              </div>
            </a-col>
            <a-col v-else-if="form.salesOrderNo" :span="24">
              <div class="sales-order-summary">
                <span>客户名称：{{ form.customerName || '—' }}</span>
                <span class="summary-sep">/</span>
                <span>业务员：{{ form.salesperson || '—' }}</span>
              </div>
            </a-col>
            <a-col v-if="isFromDelivery" :span="24">
              <a-form-item label="发货备注" class="remark-item">
                <a-textarea
                  :value="form.deliveryRemark"
                  :rows="2"
                  size="small"
                  disabled
                  placeholder="—"
                />
              </a-form-item>
            </a-col>
            <a-col :span="24">
              <a-form-item label="备注" class="remark-item">
                <a-textarea
                  v-model:value="form.remark"
                  :rows="2"
                  size="small"
                  :maxlength="200"
                  show-count
                  placeholder="请输入 备注"
                />
              </a-form-item>
            </a-col>
          </a-row>
        </a-form>
      </div>

      <div v-if="workOrderList.length" class="section-block">
        <OutboundWorkOrderList :work-orders="workOrderList" />
      </div>

      <div v-if="outsourcingOrderList.length" class="section-block">
        <OutboundOutsourcingOrderList :outsourcing-orders="outsourcingOrderList" />
      </div>

      <div class="section-block section-block--lines">
        <div class="section-title">出库清单</div>
        <div class="line-toolbar">
          <a-space>
            <a-button type="primary" size="small" :loading="addingItems" @click="pickerOpen = true">
              <PlusOutlined />
              添加物品
            </a-button>
            <a-button size="small" @click="convertToolOpen = true">换算工具</a-button>
            <TableColumnSettingButton @click="columnDrawerOpen = true" />
          </a-space>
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
            >
              <template #headerCell="{ column }">
                <template v-if="column.key === 'batchPick'">
                  <span class="col-title-with-tip">
                    拣选批次
                    <a-tooltip :title="batchPickTip">
                      <InfoCircleOutlined class="col-tip-icon" />
                    </a-tooltip>
                  </span>
                </template>
                <template v-else>{{ column.title }}</template>
              </template>
              <template #bodyCell="{ column, record, index }">
                <template v-if="column.key === 'index'">{{ index + 1 }}</template>
                <template v-else-if="column.key === 'lineStatus'">
                  <a-tag :color="lineStatusColor(record.lineStatus)">
                    {{ record.lineStatus || '待出库' }}
                  </a-tag>
                </template>
                <template v-else-if="column.key === 'itemName'">
                  <span v-if="record.itemCode" class="item-name-text" :title="record.itemName">
                    {{ record.itemName || '—' }}
                  </span>
                  <span
                    v-else-if="isSpuLine(record)"
                    class="item-name-text"
                    :title="record.itemName || record.spuName"
                  >
                    {{ record.itemName || record.spuName || '—' }}
                  </span>
                  <InventoryLineItemSelect
                    v-else
                    :value="record.itemCode"
                    :fallback-name="record.itemName"
                    @select="(item) => onLineItemSelect(record, item)"
                    @clear="onLineItemClear(record)"
                  />
                </template>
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
                <template v-else-if="column.key === 'material'">
                  <a
                    v-if="isSpuLine(record)"
                    class="variant-field-link"
                    @click.prevent="openVariantConfig(record)"
                  >
                    {{ record.material || '点击配置' }}
                  </a>
                  <span v-else>{{ record.material || '—' }}</span>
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
                <template v-else-if="column.key === 'blankSizeText'">
                  <template v-if="record.blankSizeText">
                    {{ record.blankSizeText }}
                    <div v-if="record.blankArea > 0" class="blank-size-hint">
                      ≈ {{ formatQty(record.blankArea) }}㎡/件
                    </div>
                    <div v-else-if="record.blankLength > 0" class="blank-size-hint">
                      ≈ {{ formatQty(record.blankLength) }}米/件
                    </div>
                  </template>
                  <span v-else>—</span>
                </template>
                <template v-else-if="column.key === 'availableStockQty'">
                  <span :title="stockQtyHint(record)">
                    {{ formatQty(lineStockQtyDisplay(record).available) }}
                    <span class="unit-suffix">{{ resolveOutboundStockUnit(record) }}</span>
                  </span>
                </template>
                <template v-else-if="column.key === 'warehouseStockQty'">
                  <span :title="stockQtyHint(record)">
                    {{ formatQty(lineStockQtyDisplay(record).warehouse) }}
                    <span class="unit-suffix">{{ resolveOutboundStockUnit(record) }}</span>
                  </span>
                </template>
                <template v-else-if="column.key === 'shipWarehouse'">
                  <InventoryLineEditableCell
                    :active="isLineCellEditing(record.id, 'shipWarehouse')"
                    :display="lineWarehouseLabel(record.shipWarehouse)"
                    :empty="!record.shipWarehouse"
                    placeholder="请选择"
                    @activate="startLineCellEdit(record.id, 'shipWarehouse', { select: true })"
                    @end="endLineCellEdit"
                  >
                    <template #edit="{ endEdit }">
                      <a-select
                        v-model:value="record.shipWarehouse"
                        allow-clear
                        size="small"
                        show-search
                        placeholder="请选择仓库/储罐"
                        style="width: 100%"
                        :open="lineCellSelectOpen"
                        :options="lineWarehouseOpts"
                        @dropdownVisibleChange="onLineCellSelectOpenChange"
                        @change="
                          () => {
                            onLineWarehouseChange(record)
                            endEdit()
                          }
                        "
                      />
                    </template>
                  </InventoryLineEditableCell>
                </template>
                <template v-else-if="column.key === 'locationNo'">
                  {{ locationNoDisplay(record) }}
                </template>
                <template v-else-if="column.key === 'applyQty'">
                  {{
                    Number(record.applyQty) > 0
                      ? formatQtyWithUnit(record.applyQty, resolveOutboundStockUnit(record))
                      : '—'
                  }}
                </template>
                <template v-else-if="column.key === 'shipQty'">
                  <InventoryLineEditableCell
                    :active="isLineCellEditing(record.id, 'shipQty')"
                    :display="formatQtyWithUnit(record.shipQty, resolveOutboundStockUnit(record))"
                    :empty="record.shipQty == null || record.shipQty === ''"
                    editable
                    placeholder="填写数量"
                    numeric
                    @activate="startLineCellEdit(record.id, 'shipQty')"
                    @end="endLineCellEdit"
                  >
                    <template #edit="{ endEdit }">
                      <a-input-number
                        v-model:value="record.shipQty"
                        :min="0"
                        :precision="4"
                        size="small"
                        style="width: 100%"
                        autofocus
                        @blur="endEdit"
                        @pressEnter="endEdit"
                        @change="() => onShipQtyCellChange(record)"
                      />
                    </template>
                  </InventoryLineEditableCell>
                </template>
                <template v-else-if="column.key === 'batchPick'">
                  <template v-if="canOutboundBatchPick(record)">
                    <template v-if="isRecordManualPick(record)">
                      <a-select
                        :value="manualBatchIds(record)"
                        mode="multiple"
                        allow-clear
                        size="small"
                        show-search
                        :filter-option="filterBatchOption"
                        placeholder="搜索并多选批次"
                        style="width: 100%"
                        :options="batchOptionsFor(record)"
                        :max-tag-count="2"
                        @change="(v) => onMultiPickBatches(record, v)"
                      />
                      <div class="batch-pick-actions">
                        <a @click="openBatchSearch(record)">搜索更多</a>
                        <a
                          v-if="manualBatchIds(record).length"
                          @click="openLineEdit(record, 'edit')"
                          >手工分配</a
                        >
                        <a v-if="!isForcedManualOutboundIssue" @click="restoreAutoBatchPick(record)"
                          >恢复自动</a
                        >
                      </div>
                      <div v-if="manualBatchAttrText(record)" class="batch-alloc-summary">
                        批次属性：{{ manualBatchAttrText(record) }}
                      </div>
                      <div
                        v-if="manualFefoPreview(record)"
                        class="batch-alloc-summary"
                        :title="manualFefoPreview(record)"
                      >
                        FEFO：{{ manualFefoPreview(record) }}
                      </div>
                    </template>
                    <div v-else class="batch-pick-auto">
                      <a-tooltip :title="autoAllocPreview(record)">
                        <span class="cell-auto-batch">{{ autoAllocPreview(record) }}</span>
                      </a-tooltip>
                      <a
                        v-if="allowManualBatchPickEntry"
                        class="manual-pick-link"
                        @click="enableManualBatchPick(record)"
                        >自主拣选</a
                      >
                    </div>
                  </template>
                  <span v-else class="cell-disabled">—</span>
                </template>
                <template v-else-if="column.key === 'content'">
                  <InventoryLineEditableCell
                    v-if="canEditOutboundContent(record)"
                    editable
                    :active="isLineCellEditing(record.id, 'content')"
                    :display="lineContentText(record)"
                    :empty="lineContentText(record) === '—'"
                    placeholder="—"
                    numeric
                    @activate="startLineCellEdit(record.id, 'content')"
                    @end="endLineCellEdit"
                  >
                    <template #edit="{ endEdit }">
                      <a-input-number
                        :value="lineContentPercent(record)"
                        :min="0"
                        :max="100"
                        :precision="4"
                        size="small"
                        style="width: 100%"
                        addon-after="%"
                        autofocus
                        @update:value="(v) => onOutboundContentPercentEdit(record, v)"
                        @pressEnter="endEdit"
                        @blur="endEdit"
                      />
                    </template>
                  </InventoryLineEditableCell>
                  <template v-else>{{ lineContentText(record) }}</template>
                </template>
                <template v-else-if="column.key === 'barcodeType'">
                  {{ record.barcodeType || '—' }}
                </template>
                <template v-else-if="column.key === 'packagingForm'">
                  <span :title="record.packagingForm || ''">{{ record.packagingForm || '—' }}</span>
                </template>
                <template v-else-if="column.key === 'deliveryRemark'">
                  <a-tooltip v-if="record.deliveryRemark" :title="record.deliveryRemark">
                    <span class="delivery-remark-cell">{{ record.deliveryRemark }}</span>
                  </a-tooltip>
                  <span v-else>—</span>
                </template>
                <template v-else-if="column.key === 'unitPrice'">
                  <InventoryLineEditableCell
                    :active="isLineCellEditing(record.id, 'unitPrice')"
                    :display="formatMoney(record.unitPrice)"
                    :empty="record.unitPrice == null || record.unitPrice === ''"
                    numeric
                    @activate="startLineCellEdit(record.id, 'unitPrice')"
                    @end="endLineCellEdit"
                  >
                    <template #edit="{ endEdit }">
                      <a-input-number
                        v-model:value="record.unitPrice"
                        :min="0"
                        :precision="2"
                        size="small"
                        style="width: 100%"
                        autofocus
                        @blur="endEdit"
                        @pressEnter="endEdit"
                        @change="() => onLineUnitPriceChange(record)"
                      />
                    </template>
                  </InventoryLineEditableCell>
                </template>
                <template v-else-if="column.key === 'totalPrice'">
                  {{ formatMoney(record.totalPrice) }}
                </template>
                <template v-else-if="column.key === 'actions'">
                  <a-space :size="8" class="line-actions">
                    <a
                      v-if="isLinePendingOutbound(record)"
                      @click="handleConfirmLineOutbound(record)"
                    >
                      确认出库
                    </a>
                    <a
                      v-if="canRefuseLine(record)"
                      class="danger-link"
                      @click="openRefuseLine(record)"
                    >
                      拒绝
                    </a>
                    <a v-if="isLinePendingOutbound(record)" @click="openLineEdit(record, 'edit')">
                      编辑
                    </a>
                    <a-tooltip v-if="isLinePendingOutbound(record)" title="复制">
                      <a class="line-action-icon" @click="openLineEdit(record, 'copy')">
                        <CopyOutlined />
                      </a>
                    </a-tooltip>
                    <a-tooltip
                      v-if="canRemoveOutboundLine && isLinePendingOutbound(record)"
                      title="删除"
                    >
                      <a class="line-action-icon danger-link" @click="removeLine(record.id)">
                        <DeleteOutlined />
                      </a>
                    </a-tooltip>
                    <span
                      v-else-if="(record.lineStatus || '待出库') === '已出库'"
                      class="muted-text"
                    >
                      已出库
                    </span>
                    <span
                      v-else-if="(record.lineStatus || '待出库') === '已拒绝'"
                      class="muted-text"
                    >
                      已拒绝
                    </span>
                  </a-space>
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
              <template v-else-if="column.key === 'itemCode'"
                >项数 {{ lineSummary.lineCount }}</template
              >
              <template v-else-if="column.key === 'shipQty'">
                {{ formatQty(lineSummary.shipQtyTotal) }}
              </template>
              <template v-else-if="column.key === 'totalPrice'">
                {{ formatMoney(lineSummary.totalPrice) }}
              </template>
            </template>
          </InventoryLineTableFooter>
        </div>
        <!-- 滚动余量：放在吸底合计外侧，避免 sticky + padding 把滚动条盖在明细上 -->
        <div class="line-scroll-spacer" aria-hidden="true" />
      </div>
    </div>

    <template #header-extra>
      <template v-if="embedded && editRecord">
        <a-tag :color="outboundStatusColor(editRecord.status)">{{ editRecord.status }}</a-tag>
        <a-tag>{{ outboundSourceLabel(editRecord.sourceChannel) }}</a-tag>
      </template>
    </template>

    <template v-if="!(embedded && contentOnly)" #footer>
      <template v-if="embedded && !contentOnly">
        <a-button type="link" size="small" class="header-print-btn" @click="emit('print')">
          <PrinterOutlined />
          打印
        </a-button>
        <a-button v-if="canConfirmEmbedded" type="primary" size="small" @click="emit('confirm')">
          确认出库
        </a-button>
        <a-button v-if="canRefuseEmbedded" size="small" danger @click="emit('refuse')">
          拒绝出库
        </a-button>
        <a-button v-if="canDeleteEmbedded" size="small" danger @click="emit('delete')">
          删除
        </a-button>
        <a-button size="small" @click="emit('open-full')">打开详情</a-button>
      </template>
      <a-button v-if="!embedded" @click="handleCancel">取消</a-button>
      <a-button :size="embedded ? 'small' : 'middle'" :loading="saving" @click="handleSave">
        保存
      </a-button>
      <a-button
        v-if="canSaveAndConfirm"
        type="primary"
        :size="embedded ? 'small' : 'middle'"
        :loading="saving"
        @click="handleSaveAndConfirm"
      >
        <CheckOutlined />
        保存并出库
      </a-button>
    </template>
  </FormCreateShell>

  <SelectBomMaterialModal
    v-if="isActive"
    v-model:open="pickerOpen"
    title="选择产品"
    :multiple="true"
    hide-add-material
    :include-spu-templates="true"
    :spu-can-sell-only="false"
    @selected="onSalesProductsSelected"
  />

  <ConfigureSalesSpuVariantModal
    v-model:open="variantConfigOpen"
    :spu-id="variantConfigSpuId"
    :initial-variant-values="variantConfigInitialValues"
    confirm-text="确定"
    @confirm="onVariantConfigConfirm"
  />

  <OutboundLineEditModal
    v-if="isActive"
    v-model:open="lineEditOpen"
    :line="lineEditTarget"
    :mode="lineEditMode"
    :outbound-type="form.outboundType"
    @confirm="onLineEditConfirm"
  />

  <TableColumnSettingDrawer
    v-model:open="columnDrawerOpen"
    v-model:settings="columnSettings"
    :default-settings="defaultColumnSettings"
    title="出库明细列设置"
  />

  <SalesOrderSelectModal v-model:open="salesOrderPickerOpen" @confirm="onSalesOrderPicked" />

  <OutboundBatchSearchModal
    v-model:open="batchSearchOpen"
    :warehouse="batchSearchTarget?.shipWarehouse || form.warehouse || ''"
    :item-code="batchSearchTarget?.itemCode || ''"
    :item-name="batchSearchTarget?.itemName || ''"
    :unit-label="batchSearchTarget ? resolveOutboundStockUnit(batchSearchTarget) : ''"
    :selected-ids="batchSearchTarget ? manualBatchIds(batchSearchTarget) : []"
    @confirm="onBatchSearchConfirm"
  />

  <OutboundRefuseModal
    v-model:open="refuseLineOpen"
    mode="line"
    :doc-nos="refuseLineDocNos"
    :confirm-loading="refuseLineLoading"
    @confirm="handleRefuseLineConfirm"
  />

  <UnitConvertToolModal v-model:open="convertToolOpen" />
</template>

<script setup>
import { formatQty, formatQtyWithUnit } from '@/utils/numberFormat'
import { computed, reactive, ref, watch, nextTick } from 'vue'
import { Modal, message } from 'ant-design-vue'
import dayjs from 'dayjs'
import {
  CheckOutlined,
  CopyOutlined,
  DeleteOutlined,
  InfoCircleOutlined,
  PlusOutlined,
  PrinterOutlined,
} from '@ant-design/icons-vue'
import FormCreateShell from '@/components/FormCreateShell.vue'
import TableColumnSettingDrawer from '@/components/TableColumnSettingDrawer.vue'
import TableColumnSettingButton from '@/components/TableColumnSettingButton.vue'
import { useFormCreateModal } from '@/composables/useFormCreateModal'
import { useInventoryLineTableScroll } from '@/composables/useInventoryLineTableScroll'
import { useInventoryLineCellEdit } from '@/composables/useInventoryLineCellEdit'
import { useTableColumnSettings } from '@/composables/useTableColumnSettings'
import SelectBomMaterialModal from '@/views/product-process/components/SelectBomMaterialModal.vue'
import ConfigureSalesSpuVariantModal from '@/views/sales/components/ConfigureSalesSpuVariantModal.vue'
import OutboundLineEditModal from './OutboundLineEditModal.vue'
import OutboundBatchSearchModal from './OutboundBatchSearchModal.vue'
import UnitConvertToolModal from '@/components/UnitConvertToolModal.vue'
import OutboundWorkOrderList from './OutboundWorkOrderList.vue'
import OutboundOutsourcingOrderList from './OutboundOutsourcingOrderList.vue'
import InventoryLineItemSelect from './InventoryLineItemSelect.vue'
import InventoryLineEditableCell from './InventoryLineEditableCell.vue'
import InventoryLineTableFooter from './InventoryLineTableFooter.vue'
import { mobileMaterialReqState } from '@/store/mobileMaterialReqStore'
import { resolveOutboundWorkOrders } from '@/utils/outboundWorkOrders'
import {
  resolveOutboundOutsourcingOrders,
  snapshotOutsourcingOrdersForOutbound,
} from '@/utils/outboundOutsourcingOrders'
import { outsourcingOrderState } from '@/store/outsourcingOrderStore'
import {
  outboundTypeOptions,
  requisitionDeptOptions,
  OUTBOUND_SOURCE,
  outboundStatusColor,
  outboundSourceLabel,
  isOutboundBusinessSource,
} from '@/mock/outboundOptions'
import { warehouseState } from '@/store/warehouseStore'
import { materialBatchState } from '@/store/materialBatchStore'
import {
  getInboundLocationSelectOptions,
  inboundLocationTypeOptions,
  INBOUND_LOCATION_TYPE,
  resolveInboundLocationType,
} from '@/utils/inboundBatchDisplay'
import {
  addOutboundOrder,
  generateOutboundNo,
  updateOutboundOrder,
  confirmOutbound,
  confirmOutboundLine,
  refuseOutboundLine,
  getOutboundOrderById,
  canRefuseOutbound,
  canRefuseOutboundLine,
  canDeleteOutbound,
  validateOutboundForConfirm,
} from '@/store/outboundStore'
import OutboundRefuseModal from '@/views/inventory/components/OutboundRefuseModal.vue'
import {
  outboundFormLineColumns,
  OUTBOUND_BATCH_PICK_TIP_AUTO,
  filterOutboundLineColumns,
} from '@/utils/outboundLineColumns'
import { normalizeInventoryPickerItem } from '@/utils/inventoryLineItemPicker'
import { warehouseOptionLabel } from '@/utils/inventoryFormLineDisplay'
import {
  applyPickerItemToOutboundLine,
  buildOutboundLineFromPickerItem,
  cloneOutboundLine,
  createBlankOutboundLine,
  enrichOutboundLine,
  canOutboundBatchPick,
  formatOutboundBatchOptionLabel,
  formatOutboundLineAttrText,
  formatOutboundLineContentText,
  formatOutboundLocationNoText,
  isOutboundDualUnitLine,
  mergeOutboundLines,
  resolveOutboundStockUnit,
  sumPickedOutboundBatchStockQty,
  syncLineTotalFromUnit,
} from '@/utils/outboundLineHelpers'
import { createOutboundLine } from '@/mock/outboundOrders'
import { getBatchById, listBatches, stockBatchState } from '@/store/stockBatchStore'
import { toContentPercent } from '@/utils/salesContentPricing'
import {
  getOutboundIssueRule,
  OUTBOUND_ISSUE_RULE_OPTIONS,
  canOutboundManualBatchPick,
  isManualOutboundIssue,
  functionParamState,
} from '@/store/functionParamStore'
import {
  allocateFromSelectedBatches,
  allocateOutboundBatches,
  applyBatchAllocationsToLine,
  applyLineContentFromBatchIds,
  applyManualPickWithContentSplit,
  formatBatchAllocationPreview,
  getLineBatchAllocations,
  getManualPickBatchIds,
  getOutboundAvailableBatchQty,
  groupBatchIdsByContent,
  isLineManualBatchPick,
  isStockBatchNotExpired,
  sortBatchesSimpleFifo,
  syncManualPickBatchesToLine,
  validateManualBatchAllocations,
} from '@/utils/outboundBatchAllocate'
import { useSpuVariantConfig } from '@/composables/useSpuVariantConfig'
import {
  createInventorySpuLineDraft,
  isSpuLine,
  lineVariantSummary,
  applyResolvedSkuToInventoryLine,
  validateLinesSkuResolved,
} from '@/utils/spuLineResolve'
import SalesOrderSelectModal from '@/views/production/components/SalesOrderSelectModal.vue'
import { findSalesOrderByOrderNo, getSalesOrderById } from '@/store/salesOrderStore'
import { getDeliveryOrderById, getDeliveryOrderByCode } from '@/store/deliveryOrderStore'

const props = defineProps({
  open: { type: Boolean, default: false },
  pageMode: { type: Boolean, default: false },
  embedded: { type: Boolean, default: false },
  contentOnly: { type: Boolean, default: false },
  listPath: { type: String, default: '' },
  editRecord: { type: Object, default: null },
})

const emit = defineEmits([
  'update:open',
  'saved',
  'cancel',
  'confirm',
  'refuse',
  'delete',
  'print',
  'open-full',
])

const isEdit = computed(() => Boolean(props.editRecord?.id))
const isFromDelivery = computed(() =>
  Boolean(props.editRecord?.linkedDeliveryId || props.editRecord?.linkedDeliveryCode),
)
const isBusinessSource = computed(() => {
  if (!props.editRecord) return false
  return isOutboundBusinessSource(props.editRecord)
})
const isSalesOutbound = computed(() => form.outboundType === '销售出库')
const showReceiveWarehouse = computed(
  () => form.outboundType === '领料出库' || form.outboundType === '发料出库',
)
const canConfirmEmbedded = computed(
  () => props.embedded && props.editRecord && validateOutboundForConfirm(props.editRecord).ok,
)
const canRefuseEmbedded = computed(() => props.embedded && canRefuseOutbound(props.editRecord))
const canDeleteEmbedded = computed(() => props.embedded && canDeleteOutbound(props.editRecord))
/** 新增，或待出库/部分出库时可「保存并出库」 */
const canSaveAndConfirm = computed(() => {
  if (!isEdit.value) return true
  const st = props.editRecord?.status
  return st === '待出库' || st === '部分出库'
})
const workOrderList = computed(() => {
  void mobileMaterialReqState.items
  const orderLike = {
    ...(props.editRecord || {}),
    outboundType: form.outboundType,
    workOrders: form.workOrders,
    materialReqId: form.materialReqId || props.editRecord?.materialReqId,
    materialReqNo: form.materialReqNo || props.editRecord?.materialReqNo,
    sourceOrderNo: props.editRecord?.sourceOrderNo,
    id: props.editRecord?.id,
    docNo: form.docNo || props.editRecord?.docNo,
  }
  return resolveOutboundWorkOrders(orderLike, mobileMaterialReqState.items)
})

const outsourcingOrderList = computed(() => {
  void outsourcingOrderState.orders
  const orderLike = {
    ...(props.editRecord || {}),
    outboundType: form.outboundType,
    outsourcingOrders: form.outsourcingOrders,
    outsourcingOrderId: form.outsourcingOrderId || props.editRecord?.outsourcingOrderId,
    outsourcingOrderNo:
      form.outsourcingOrderNo ||
      props.editRecord?.outsourcingOrderNo ||
      props.editRecord?.sourceOrderNo,
    sourceOrderNo: props.editRecord?.sourceOrderNo,
  }
  return resolveOutboundOutsourcingOrders(orderLike)
})

const lockOutboundType = computed(() => isFromDelivery.value || isBusinessSource.value)
const lockSalesOrder = computed(() => isFromDelivery.value)
const lockReceiveWarehouse = computed(() => isBusinessSource.value)
const lockRequisitionDept = computed(() => isBusinessSource.value)
/** 来源为业务的出库单不允许删除明细行 */
const canRemoveOutboundLine = computed(() => !isBusinessSource.value)

const { isActive, shellTitle, handleCancel, closeAfterSave } = useFormCreateModal(props, emit, {
  listPath: '/inventory/outbound',
  getTitle: () => {
    if (props.embedded && props.editRecord?.docNo) return props.editRecord.docNo
    return isEdit.value ? '编辑出库单' : '新增出库单'
  },
})

const saving = ref(false)
const addingItems = ref(false)
const pickerOpen = ref(false)
/** 清单工具栏「换算工具」弹窗 */
const convertToolOpen = ref(false)
const {
  variantConfigOpen,
  variantConfigSpuId,
  variantConfigInitialValues,
  variantConfigTargetLine,
  openVariantConfig,
  lineVariantDisplay,
} = useSpuVariantConfig()
const lineEditOpen = ref(false)
const lineEditTarget = ref(null)
const lineEditMode = ref('edit')
const lineEditSourceId = ref(null)
const totalWeightManual = ref(false)
const prevHeaderWarehouse = ref(undefined)
const salesOrderPickerOpen = ref(false)
const batchSearchOpen = ref(false)
const refuseLineOpen = ref(false)
const refuseLineLoading = ref(false)
const refuseLineTarget = ref(null)
const batchSearchTarget = ref(null)

const outboundTypeOpts = outboundTypeOptions.map((v) => ({ label: v, value: v }))
const requisitionDeptOpts = requisitionDeptOptions.map((v) => ({ label: v, value: v }))

const warehouseOpts = computed(() => {
  void warehouseState.warehouses
  void materialBatchState.tanks
  return getInboundLocationSelectOptions(form.locationType || INBOUND_LOCATION_TYPE.WAREHOUSE)
})

/** 明细出库位置：仓库+储罐都可选（流程物料多在储罐，仅「仓库」类型下会永远 0 库存） */
const lineWarehouseOpts = computed(() => {
  void warehouseState.warehouses
  void materialBatchState.tanks
  const wh = getInboundLocationSelectOptions(INBOUND_LOCATION_TYPE.WAREHOUSE)
  const tanks = getInboundLocationSelectOptions(INBOUND_LOCATION_TYPE.TANK)
  const seen = new Set()
  return [...wh, ...tanks].filter((o) => {
    const key = String(o.value || '')
    if (!key || seen.has(key)) return false
    seen.add(key)
    return true
  })
})

/** 切换位置类型后：当前选中位置若不在新类型下拉里则清空并同步明细 */
function onLocationTypeChange() {
  const allowed = new Set(warehouseOpts.value.map((o) => o.value))
  if (form.warehouse && !allowed.has(form.warehouse)) {
    form.warehouse = undefined
    onHeaderWarehouseChange()
  }
}

const receiveWarehouseOpts = computed(() => {
  void warehouseState.warehouses
  void materialBatchState.tanks
  return getInboundLocationSelectOptions(
    form.receiveLocationType || INBOUND_LOCATION_TYPE.WAREHOUSE,
  )
})

function onReceiveLocationTypeChange() {
  const allowed = new Set(receiveWarehouseOpts.value.map((o) => o.value))
  if (form.receiveWarehouse && !allowed.has(form.receiveWarehouse)) {
    form.receiveWarehouse = undefined
  }
}

const batchPickTip = computed(() => OUTBOUND_BATCH_PICK_TIP_AUTO)

const issueRuleLabel = computed(() => {
  void functionParamState.params.outboundIssueRule
  const rule = getOutboundIssueRule()
  return OUTBOUND_ISSUE_RULE_OPTIONS.find((o) => o.value === rule)?.label || 'FEFO'
})

/** 功能参数允许行上手选时才露出「自主拣选」 */
const allowManualBatchPickEntry = computed(() => {
  void functionParamState.params.outboundIssueRule
  return canOutboundManualBatchPick()
})

/** 全局强制自主选批时不可「恢复自动」 */
const isForcedManualOutboundIssue = computed(() => {
  void functionParamState.params.outboundIssueRule
  return isManualOutboundIssue()
})

function isRecordManualPick(line) {
  void functionParamState.params.outboundIssueRule
  void functionParamState.params.dualUnitIssueStrategy
  return isLineManualBatchPick(line)
}

function shipQtyMaxFor(line) {
  if (isRecordManualPick(line)) return undefined
  const wh = line.shipWarehouse || form.warehouse
  if (!line.itemCode || !wh) return undefined
  void stockBatchState.batches
  const batchAvail = getOutboundAvailableBatchQty(wh, line.itemCode)
  if (batchAvail > 0 || isOutboundDualUnitLine(line)) return batchAvail || undefined
  return undefined
}

function clearAutoBatchPickFields(line) {
  line.manualPickBatchIds = []
  line.batchAllocations = []
  line.pickedBatchId = null
  line.pickedBatchNo = ''
  line.pickedLength = null
  line.barcodeBatchNo = ''
  line.issuedBatchNo = undefined
  line.outboundIssueRule = undefined
  line.content = null
}

function enableManualBatchPick(line) {
  // 单单位：demandMeters 与 shipQty 对齐；双单位保留已有 demandMeters
  if (!line.isVariableLength && Number(line.shipQty) > 0) {
    line.demandMeters = Number(line.shipQty)
  } else if (!(Number(line.demandMeters) > 0) && Number(line.shipQty) > 0) {
    line.demandMeters = Number(line.shipQty)
  }
  // 进入自主拣选时清空自动规则预分配/回写的批次，避免带入 FIFO 结果
  clearAutoBatchPickFields(line)
  line.manualBatchPick = true
  syncLineTotalFromUnit(line)
  refreshLine(line)
}

function restoreAutoBatchPick(line) {
  line.manualBatchPick = false
  clearAutoBatchPickFields(line)
  syncLineTotalFromUnit(line)
  refreshLine(line)
}

function openBatchSearch(line) {
  batchSearchTarget.value = line
  batchSearchOpen.value = true
}

function onBatchSearchConfirm(ids) {
  const line = batchSearchTarget.value
  if (!line) return
  onMultiPickBatches(line, ids || [])
}

function filterBatchOption(input, option) {
  const text = String(option?.label ?? option?.value ?? '').toLowerCase()
  return text.includes(String(input || '').toLowerCase())
}

function manualBatchIds(record) {
  return getManualPickBatchIds(record)
}

function manualBatchAttrText(record) {
  return formatOutboundLineAttrText(record) || ''
}

/** 自主选批后：展示所选批内 FEFO 扣减预览 */
function manualFefoPreview(record) {
  void stockBatchState.batches
  if (!isRecordManualPick(record) || !getManualPickBatchIds(record).length) return ''
  if (!(Number(record.shipQty) > 0)) return ''
  const allocs = getLineBatchAllocations(record).filter((a) => Number(a.qty) > 0)
  return formatBatchAllocationPreview(allocs, resolveOutboundStockUnit(record))
}

function autoAllocPreview(record) {
  void stockBatchState.batches
  void functionParamState.params.outboundIssueRule
  void functionParamState.params.dualUnitIssueStrategy
  void functionParamState.params.salesOutboundIssueRule
  const rule = getOutboundIssueRule()
  const ruleName = issueRuleLabel.value
  const wh = record.shipWarehouse || form.warehouse
  if (!record.itemCode || !wh) {
    return `${ruleName}·确认时自动扣批`
  }
  const batchAvail = getOutboundAvailableBatchQty(wh, record.itemCode)
  if (!(batchAvail > 0)) {
    return '该仓暂无在库批次（当前仓库数量为 0 时请先入库建批，或改选原料仓/半成品仓等有批次的仓库）'
  }
  if (!(Number(record.shipQty) > 0)) {
    return `${ruleName}·确认时自动扣批`
  }
  // 销售/非销售统一：仓内 FEFO 预览（不再走按单批→自由备货）
  const res = allocateOutboundBatches({
    warehouse: wh,
    itemCode: record.itemCode,
    demandQty: record.shipQty,
    rule,
    line: record,
  })
  if (!res.ok) return res.message
  return formatBatchAllocationPreview(res.allocations, resolveOutboundStockUnit(record))
}

/** 有效含量：跟已选/预分配批次走；尚未选批不展示行上残留含量 */
function lineContentText(record) {
  void stockBatchState.batches
  void functionParamState.params.outboundIssueRule
  if (isRecordManualPick(record)) {
    if (!getManualPickBatchIds(record).length) return '—'
    return formatOutboundLineContentText(record)
  }
  const wh = record.shipWarehouse || form.warehouse
  if (!record.itemCode || !wh || !(Number(record.shipQty) > 0)) return '—'
  const rule = getOutboundIssueRule()
  const res = allocateOutboundBatches({
    warehouse: wh,
    itemCode: record.itemCode,
    demandQty: record.shipQty,
    rule,
    line: record,
  })
  if (res.ok && res.allocations?.length) {
    return formatOutboundLineContentText(record, res.allocations)
  }
  return '—'
}

/** 销售出库：已选批后可手改含量（覆盖带出值），供发货返写 */
function canEditOutboundContent(record) {
  if (!isSalesOutbound.value || !record) return false
  if (isRecordManualPick(record)) return getManualPickBatchIds(record).length > 0
  return Number(record.shipQty) > 0
}

function lineContentPercent(record) {
  // 展示用文本可能来自批；编辑框以行上 content 为准，空则跟当前展示解析
  const fromLine = toContentPercent(record?.content)
  if (fromLine != null) return fromLine
  const text = lineContentText(record)
  if (!text || text === '—') return null
  const m = String(text).match(/([\d.]+)\s*%/)
  return m ? toContentPercent(m[1]) : null
}

function onOutboundContentPercentEdit(record, value) {
  if (!record) return
  const pct = toContentPercent(value)
  record.content = pct == null ? null : pct / 100
}

function lineWarehouseLabel(value) {
  return warehouseOptionLabel(value, lineWarehouseOpts.value)
}

function locationNoDisplay(record) {
  if (form.locationType === INBOUND_LOCATION_TYPE.TANK) return '—'
  // 行仓库/表头仓库任一为储罐，或货位列误写罐 id，一律 —
  return formatOutboundLocationNoText(
    { ...record, shipWarehouse: record.shipWarehouse || form.warehouse },
    form.warehouse,
  )
}

const {
  selectOpen: lineCellSelectOpen,
  isEditing: isLineCellEditing,
  startEdit: startLineCellEdit,
  endEdit: endLineCellEdit,
  onSelectOpenChange: onLineCellSelectOpenChange,
} = useInventoryLineCellEdit()

const form = reactive({
  docNo: '',
  outboundType: '其他出库',
  outboundTime: dayjs().format('YYYY-MM-DD HH:mm:ss'),
  locationType: INBOUND_LOCATION_TYPE.WAREHOUSE,
  warehouse: undefined,
  receiveLocationType: INBOUND_LOCATION_TYPE.WAREHOUSE,
  receiveWarehouse: undefined,
  handler: 'admin1',
  requisitionDept: '默认工厂',
  totalWeight: 0,
  salesOrderId: '',
  salesOrderNo: '',
  customerName: '',
  salesperson: '',
  contractNo: '',
  deliveryMethod: '',
  deliveryRemark: '',
  remark: '',
  workOrders: [],
  outsourcingOrders: [],
  outsourcingOrderId: '',
  outsourcingOrderNo: '',
  materialReqId: '',
  materialReqNo: '',
  lineItems: [],
})

const baseLineColumns = outboundFormLineColumns

const {
  columnSettings,
  columnDrawerOpen,
  displayColumns: rawDisplayColumns,
  defaultColumnSettings,
} = useTableColumnSettings('outbound-form-lines-v15', baseLineColumns, {
  minScrollX: 1874,
  pinEdgeColumns: false,
  pinActionColumn: true,
})

const displayColumns = computed(() =>
  filterOutboundLineColumns(rawDisplayColumns.value, form.outboundType),
)

const lineScrollX = computed(() => displayColumns.value.reduce((s, c) => s + (c.width || 80), 0))

const lineSummary = computed(() => {
  const lines = form.lineItems.filter((l) => l.itemCode)
  const shipQtyTotal = lines.reduce((sum, line) => sum + (Number(line.shipQty) || 0), 0)
  const totalPrice = lines.reduce((sum, line) => sum + (Number(line.totalPrice) || 0), 0)
  return {
    lineCount: lines.length,
    shipQtyTotal: Math.round(shipQtyTotal * 10000) / 10000,
    totalPrice: Math.round(totalPrice * 100) / 100,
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

watch(
  () => isActive.value,
  (visible) => {
    if (visible) nextTick(updateScrollY)
  },
)

watch(
  () => [isActive.value, props.editRecord?.id],
  ([visible]) => {
    if (!visible) return
    if (props.editRecord) loadEditForm(props.editRecord)
    else resetForm()
  },
  { immediate: true },
)

function normalizeOutboundTime(value) {
  if (!value) return dayjs().format('YYYY-MM-DD HH:mm:ss')
  const parsed = dayjs(value)
  if (!parsed.isValid()) return dayjs().format('YYYY-MM-DD HH:mm:ss')
  return parsed.format('YYYY-MM-DD HH:mm:ss')
}

function syncSalesOrderMeta(orderNo, orderId) {
  const order = (orderId && getSalesOrderById(orderId)) || findSalesOrderByOrderNo(orderNo) || null
  form.customerName = order?.customerName || ''
  form.salesperson = order?.salesperson || ''
  form.deliveryMethod = order?.deliveryMethod || ''
  form.contractNo = order?.contractNo || ''
  if (order?.id) form.salesOrderId = order.id
}

function resolveLinkedDelivery(record) {
  if (!record) return null
  return (
    (record.linkedDeliveryId && getDeliveryOrderById(record.linkedDeliveryId)) ||
    (record.linkedDeliveryCode && getDeliveryOrderByCode(record.linkedDeliveryCode)) ||
    (record.sourceOrderNo && getDeliveryOrderByCode(record.sourceOrderNo)) ||
    null
  )
}

function onSalesOrderPicked(order) {
  form.salesOrderId = order.id
  form.salesOrderNo = order.orderNo
  form.customerName = order.customerName || ''
  form.salesperson = order.salesperson || ''
  form.deliveryMethod = order.deliveryMethod || ''
  form.contractNo = order.contractNo || ''
}

function loadEditForm(record) {
  endLineCellEdit()
  totalWeightManual.value = true
  prevHeaderWarehouse.value = record.warehouse || undefined
  const delivery = resolveLinkedDelivery(record)
  Object.assign(form, {
    docNo: record.docNo,
    outboundType: record.outboundType,
    outboundTime: normalizeOutboundTime(record.outboundTime || record.createdAt),
    locationType: resolveInboundLocationType(record.warehouse),
    warehouse: record.warehouse || undefined,
    receiveLocationType: resolveInboundLocationType(record.receiveWarehouse),
    receiveWarehouse: record.receiveWarehouse || undefined,
    handler: record.handler || 'admin1',
    requisitionDept: record.requisitionDept || '默认工厂',
    totalWeight: record.totalWeight ?? 0,
    salesOrderId: record.salesOrderId || '',
    salesOrderNo: record.salesOrderNo || '',
    customerName: record.customerName || '',
    salesperson: record.salesperson || '',
    contractNo: record.contractNo || '',
    deliveryMethod: '',
    deliveryRemark: delivery?.remark || '',
    remark: record.remark || '',
    workOrders: Array.isArray(record.workOrders) ? [...record.workOrders] : [],
    outsourcingOrders: Array.isArray(record.outsourcingOrders) ? [...record.outsourcingOrders] : [],
    outsourcingOrderId: record.outsourcingOrderId || '',
    outsourcingOrderNo: record.outsourcingOrderNo || '',
    materialReqId: record.materialReqId || '',
    materialReqNo: record.materialReqNo || '',
    lineItems: (record.lineItems || []).map((l) => {
      const row = enrichOutboundLine({
        ...l,
        lineStatus: l.lineStatus || '待出库',
      })
      if (isOutboundDualUnitLine(row)) {
        applyBatchAllocationsToLine(row, getLineBatchAllocations(row))
      }
      return row
    }),
  })
  if (!form.workOrders.length) {
    form.workOrders = resolveOutboundWorkOrders(record, mobileMaterialReqState.items)
  }
  if (!form.outsourcingOrders.length) {
    form.outsourcingOrders = resolveOutboundOutsourcingOrders(record)
    if (form.outsourcingOrders.length && !form.outsourcingOrderId) {
      form.outsourcingOrderId =
        form.outsourcingOrders[0].outsourcingOrderId || record.outsourcingOrderId || ''
      form.outsourcingOrderNo =
        form.outsourcingOrders[0].orderNo || record.outsourcingOrderNo || record.sourceOrderNo || ''
    }
  }
  if (form.salesOrderNo) {
    syncSalesOrderMeta(form.salesOrderNo, form.salesOrderId)
  }
}

const refuseLineDocNos = computed(() => {
  const line = refuseLineTarget.value
  if (!line) return []
  return [`${line.itemCode || ''} ${line.itemName || ''}`.trim() || line.id]
})

function isLinePendingOutbound(record) {
  const st = record?.lineStatus || '待出库'
  return st !== '已出库' && st !== '已拒绝'
}

function lineStatusColor(status) {
  const st = status || '待出库'
  if (st === '已出库') return 'success'
  if (st === '已拒绝') return 'error'
  return 'processing'
}

function canRefuseLine(record) {
  if (!isEdit.value || !props.editRecord) return false
  return canRefuseOutboundLine(props.editRecord, record)
}

function openRefuseLine(record) {
  if (!isEdit.value || !props.editRecord?.id) {
    message.warning('请先保存出库单后再拒绝出库')
    return
  }
  refuseLineTarget.value = record
  refuseLineOpen.value = true
}

async function handleRefuseLineConfirm(reason) {
  const line = refuseLineTarget.value
  if (!line || !props.editRecord?.id) return
  refuseLineLoading.value = true
  try {
    const saved = updateOutboundOrder(props.editRecord.id, buildPayload())
    if (saved && !saved.ok) {
      message.warning(saved.message || '保存失败，无法拒绝出库')
      return
    }
    const res = refuseOutboundLine(props.editRecord.id, line.id, { reason })
    if (!res.ok) {
      message.warning(res.message || '拒绝出库失败')
      return
    }
    message.success(
      res.order?.status === '已拒绝' ? '明细已拒绝，出库单已全部拒绝' : '明细已拒绝出库',
    )
    refuseLineOpen.value = false
    const latest = getOutboundOrderById(props.editRecord.id)
    if (latest) loadEditForm(latest)
  } finally {
    refuseLineLoading.value = false
  }
}

function handleConfirmLineOutbound(record) {
  if (!isEdit.value || !props.editRecord?.id) {
    message.warning('请先保存出库单后再确认出库')
    return
  }
  if ((record.lineStatus || '待出库') === '已出库') {
    message.info('该明细已出库')
    return
  }
  if ((record.lineStatus || '待出库') === '已拒绝') {
    message.info('该明细已拒绝出库')
    return
  }
  // 先落盘当前编辑内容，避免确认时扣账用到旧数据（已出库行状态由 buildPayload 保留）
  const saved = updateOutboundOrder(props.editRecord.id, buildPayload())
  if (saved && !saved.ok) {
    message.warning(saved.message || '保存失败，无法确认出库')
    return
  }
  const res = confirmOutboundLine(props.editRecord.id, record.id)
  if (!res.ok) {
    message.warning(res.message || '确认出库失败')
    return
  }
  if (res.warnings?.length) {
    message.warning(res.warnings.join('；'))
  }
  const inboundNo = res.inboundOrder?.docNo
  let tip =
    res.order?.status === '已出库'
      ? '明细已出库，出库单已全部出库'
      : '本行已出库（行确认）；整单请用上方「确认出库」一次确认全部待出行'
  if (inboundNo) tip += `；已生成领料入库单 ${inboundNo}`
  message.success(tip)
  const latest = getOutboundOrderById(props.editRecord.id)
  if (latest) loadEditForm(latest)
}

function resetForm() {
  endLineCellEdit()
  totalWeightManual.value = false
  Object.assign(form, {
    docNo: generateOutboundNo(),
    outboundType: '其他出库',
    outboundTime: dayjs().format('YYYY-MM-DD HH:mm:ss'),
    locationType: INBOUND_LOCATION_TYPE.WAREHOUSE,
    warehouse: undefined,
    receiveLocationType: INBOUND_LOCATION_TYPE.WAREHOUSE,
    receiveWarehouse: undefined,
    handler: 'admin1',
    requisitionDept: '默认工厂',
    totalWeight: 0,
    salesOrderId: '',
    salesOrderNo: '',
    customerName: '',
    salesperson: '',
    contractNo: '',
    deliveryMethod: '',
    deliveryRemark: '',
    remark: '',
    workOrders: [],
    outsourcingOrders: [],
    outsourcingOrderId: '',
    outsourcingOrderNo: '',
    materialReqId: '',
    materialReqNo: '',
    lineItems: [],
  })
  prevHeaderWarehouse.value = undefined
  addBlankLine()
}

function formatMoney(val) {
  if (val == null || val === '') return '—'
  return Number(val).toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })
}

function refreshLine(line) {
  Object.assign(line, enrichOutboundLine(line))
}

/** 已选批：可用/仓存列展示所选批余量；未选批仍为仓物料合计 */
function lineStockQtyDisplay(record) {
  void stockBatchState.batches
  const picked = isRecordManualPick(record) ? sumPickedOutboundBatchStockQty(record) : null
  if (picked != null) {
    return { available: picked, warehouse: picked }
  }
  return {
    available: record.availableStockQty,
    warehouse: record.warehouseStockQty,
  }
}

function stockQtyHint(record) {
  if (isRecordManualPick(record) && getManualPickBatchIds(record).length) {
    const n = getManualPickBatchIds(record).length
    return n > 1 ? `已选 ${n} 个批次余量合计` : '已选批次当前余量'
  }
  return '物料在仓可用/仓存合计'
}

function clearBatchPick(line) {
  clearAutoBatchPickFields(line)
  if (canOutboundBatchPick(line) && isRecordManualPick(line)) {
    syncLineTotalFromUnit(line)
  }
}

function onLineWarehouseChange(line) {
  clearBatchPick(line)
  refreshLine(line)
}

function batchOptionsFor(record) {
  void stockBatchState.batches
  const warehouse = String(record.shipWarehouse || '').trim()
  const unit = resolveOutboundStockUnit(record)
  if (!record.itemCode) return []
  const today = dayjs().format('YYYY-MM-DD')
  // 未选出库位置时按物料查全部仓库批次，避免「有库存但选不到批」；选批后会回填仓库
  const batches = listBatches({
    warehouse: warehouse || undefined,
    itemCode: record.itemCode,
    inStockOnly: true,
  }).filter((b) => isStockBatchNotExpired(b, today))
  return sortBatchesSimpleFifo(batches).map((b) => {
    const label = formatOutboundBatchOptionLabel(b, unit, { showWarehouse: !warehouse })
    return { label, value: b.id, title: label }
  })
}

function fillWarehouseFromPick(line) {
  if (line.shipWarehouse || !getManualPickBatchIds(line).length) return
  const batch = getBatchById(getManualPickBatchIds(line)[0])
  if (batch?.warehouse) line.shipWarehouse = batch.warehouse
}

/** 自主选批：有出库数量则在所选批内按 FEFO 扣减；否则只挂批待填数 */
function syncManualPickLineByFefo(line) {
  const ids = getManualPickBatchIds(line)
  if (!ids.length) return
  const demand = Number(line.shipQty) || 0
  if (!(demand > 0)) {
    syncManualPickBatchesToLine(line, ids)
    return
  }
  const unit = resolveOutboundStockUnit(line)
  const res = allocateFromSelectedBatches({ batchIds: ids, demandQty: demand, unit })
  if (res.ok) {
    line.manualBatchPick = true
    line.manualPickBatchIds = ids
    applyBatchAllocationsToLine(line, res.allocations, { syncShipQty: true })
    if (!line.isVariableLength) line.demandMeters = Number(line.shipQty) || 0
    return
  }
  if (res.available > 0) {
    line.shipQty = res.available
    if (!line.isVariableLength) line.demandMeters = res.available
    const retry = allocateFromSelectedBatches({
      batchIds: ids,
      demandQty: res.available,
      unit,
    })
    line.manualBatchPick = true
    line.manualPickBatchIds = ids
    if (retry.ok) applyBatchAllocationsToLine(line, retry.allocations, { syncShipQty: true })
    message.warning(res.message || `已按可用量调整为 ${res.available}`)
    return
  }
  syncManualPickBatchesToLine(line, ids)
  message.warning(res.message || '所选批次不足以扣减出库数量')
}

function onMultiPickBatches(record, batchIds) {
  const nextIds = batchIds || []
  record.manualBatchPick = true
  record.manualPickBatchIds = nextIds
  if (!nextIds.length) {
    record.batchAllocations = []
    record.content = null
    record.pickedBatchId = null
    record.pickedBatchNo = ''
    record.pickedLength = null
    record.barcodeBatchNo = ''
    record.shipQty = null
    syncLineTotalFromUnit(record)
    refreshLine(record)
    syncTotalWeight()
    return
  }
  applyLineContentFromBatchIds(record, nextIds)
  fillWarehouseFromPick(record)
  syncManualPickLineByFefo(record)

  // 含量不同：立刻拆成多条明细
  const idx = form.lineItems.findIndex((l) => l.id === record.id)
  if (groupBatchIdsByContent(nextIds).length > 1 && idx !== -1) {
    const result = applyManualPickWithContentSplit(record, nextIds, {
      cloneLine: (src) => cloneOutboundLine(src),
    })
    const rows = result.lines.map((row) => {
      fillWarehouseFromPick(row)
      syncManualPickLineByFefo(row)
      row.weight = null
      syncLineTotalFromUnit(row)
      return enrichOutboundLine(row)
    })
    form.lineItems.splice(idx, 1, ...rows)
    message.info(`含量不同，已拆成 ${rows.length} 条明细；请分别填写出库数量（按 FEFO 扣批）`)
    syncTotalWeight()
    return
  }

  syncLineTotalFromUnit(record)
  refreshLine(record)
  syncTotalWeight()
}

/** 保存前：含量不同的自主拣选行按分配数量拆行 */
function expandLineItemsByContent(lines) {
  const out = []
  let splitCount = 0
  for (const line of lines) {
    if (!(canOutboundBatchPick(line) && isLineManualBatchPick(line))) {
      out.push(line)
      continue
    }
    const ids = getManualPickBatchIds(line)
    if (groupBatchIdsByContent(ids).length <= 1) {
      out.push(line)
      continue
    }
    const result = applyManualPickWithContentSplit(line, ids, {
      cloneLine: (src) => cloneOutboundLine(src),
    })
    result.lines.forEach((row) => {
      row.weight = null
      syncLineTotalFromUnit(row)
      out.push(enrichOutboundLine(row))
    })
    if (result.split) splitCount += result.lines.length
  }
  return { lines: out, splitCount }
}

function onShipQtyCellChange(line) {
  let qty = Number(line.shipQty)
  if (!Number.isFinite(qty) || qty < 0) {
    line.shipQty = 0
    qty = 0
  }
  // 单单位清掉发货原数量残留，避免确认出库误用 demandMeters
  if (!line.isVariableLength) {
    line.demandMeters = qty
  }
  if (isRecordManualPick(line) && getManualPickBatchIds(line).length) {
    // 明细行填数量 → 在所选批内按 FEFO 扣减；要按批指定时用「手工分配」
    syncManualPickLineByFefo(line)
    syncLineTotalFromUnit(line)
    syncTotalWeight()
    refreshLine(line)
    return
  }
  // 自动规则下改数量：清掉可能残留的自动/历史选批，确认时再按 FIFO 重算
  clearAutoBatchPickFields(line)
  const max = shipQtyMaxFor(line)
  if (max != null && Number.isFinite(qty) && qty > max) {
    line.shipQty = max
    if (!line.isVariableLength) line.demandMeters = max
    message.warning(`出库数量不能超过可用库存 ${max}`)
  }
  syncLineTotalFromUnit(line)
  syncTotalWeight()
}

function onLineUnitPriceChange(line) {
  syncLineTotalFromUnit(line)
}

function onHeaderWarehouseChange(newVal) {
  const oldVal = prevHeaderWarehouse.value
  const changed = newVal !== oldVal

  prevHeaderWarehouse.value = newVal

  if (!changed || !newVal || !form.lineItems.length) {
    return
  }

  Modal.confirm({
    title: '出库位置已修改，是否同步修改明细位置？',
    okText: '是',
    cancelText: '否',
    onOk: () => {
      form.lineItems.forEach((line) => {
        line.shipWarehouse = newVal
        if (canOutboundBatchPick(line)) clearBatchPick(line)
        refreshLine(line)
      })
    },
  })
}

function calcLineQtyTotal() {
  return form.lineItems.reduce((sum, line) => sum + (Number(line.shipQty) || 0), 0)
}

function syncTotalWeight() {
  if (totalWeightManual.value) return
  form.totalWeight = Math.round(calcLineQtyTotal() * 10000) / 10000
}

function onTotalWeightManual() {
  totalWeightManual.value = true
}

function onLineWeightChange() {
  totalWeightManual.value = false
  syncTotalWeight()
}

function onSalesProductsSelected(rows) {
  const list = Array.isArray(rows) ? rows : [rows]
  const skuRows = list.filter((r) => r.pickType !== 'spu')
  const spuRows = list.filter((r) => r.pickType === 'spu')
  if (skuRows.length) onItemsPicked(skuRows)
  if (spuRows.length) onSpuDraftSelected(spuRows)
}

function onSpuDraftSelected(rows) {
  let added = 0
  rows.forEach((payload) => {
    const spuId = payload.spuId || payload.id
    if (!spuId) return
    const dup = form.lineItems.some(
      (line) => isSpuLine(line) && line.spuId === spuId && !line.itemId && !line.productId,
    )
    if (dup) return
    const draft = createInventorySpuLineDraft(payload)
    form.lineItems.push(
      enrichOutboundLine(
        createOutboundLine({
          ...draft,
          shipQty: 1,
          shipWarehouse: form.warehouse || '',
        }),
      ),
    )
    added += 1
  })
  syncTotalWeight()
  if (!added) {
    message.info('所选产品族已在明细中（待配置变体），未重复添加')
    return
  }
  message.success(`已添加 ${added} 个产品族，请点击规格型号 / 材质 / 变体属性完成配置`)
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
    (line) => line.id !== target.id && line.itemCode === resolved.productCode,
  )
  if (dupSku) {
    message.warning(`产品编码「${resolved.productCode}」已在明细中`)
    return
  }
  applyResolvedSkuToInventoryLine(target, resolved)
  target.variantValues = { ...(variantValues || resolved.variantValues || {}) }
  target.variantSummary = lineVariantSummary(target)
  Object.assign(target, enrichOutboundLine(target))
  message.success('变体已配置')
}

function onItemsPicked(items) {
  const list = Array.isArray(items) ? items : [items]
  if (!list.length) {
    message.warning('未选择物品')
    return
  }
  addingItems.value = true
  pickerOpen.value = false
  nextTick(() => {
    try {
      const before = form.lineItems.length
      const incoming = list
        .filter((it) => it?.code)
        .map((it) =>
          buildOutboundLineFromPickerItem(normalizeInventoryPickerItem(it), form.warehouse || ''),
        )
      if (!incoming.length) {
        message.warning('所选物品无效，请重新选择')
        return
      }
      form.lineItems = mergeOutboundLines(form.lineItems, incoming)
      syncTotalWeight()
      const added = form.lineItems.length - before
      if (added > 0) {
        message.success(`已添加 ${added} 条明细`)
      } else {
        message.info('所选物品已在明细中')
      }
    } finally {
      addingItems.value = false
    }
  })
}

function addBlankLine() {
  form.lineItems.push(createBlankOutboundLine(form.warehouse || ''))
}

function applyOneOutboundItemToLine(record, item) {
  if (item?.pickType === 'spu') {
    const spuId = item.spuId || item.id
    if (!spuId) return false
    const dup = form.lineItems.some(
      (line) =>
        line.id !== record.id &&
        isSpuLine(line) &&
        line.spuId === spuId &&
        !line.itemId &&
        !line.productId,
    )
    if (dup) {
      message.warning('该产品族已在明细中（待配置变体）')
      return false
    }
    const draft = createInventorySpuLineDraft(item)
    Object.assign(
      record,
      enrichOutboundLine(
        createOutboundLine({
          ...draft,
          id: record.id,
          shipQty: record.shipQty ?? 1,
          shipWarehouse: record.shipWarehouse || form.warehouse || '',
        }),
      ),
    )
    return true
  }
  if (!item?.code) return false
  const duplicate = form.lineItems.find((l) => l.id !== record.id && l.itemCode === item.code)
  if (duplicate) {
    message.warning(`物品「${item.code}」已在明细中`)
    return false
  }
  Object.assign(record, applyPickerItemToOutboundLine(record, item, form.warehouse || ''))
  return true
}

/** 行内选品：支持多选，首条填当前行，其余拆成新明细 */
function onLineItemSelect(record, itemOrItems) {
  const list = (Array.isArray(itemOrItems) ? itemOrItems : [itemOrItems]).filter(Boolean)
  if (!list.length) return
  const [first, ...rest] = list
  applyOneOutboundItemToLine(record, first)
  if (rest.length) onSalesProductsSelected(rest)
}

function onLineItemClear(record) {
  record.itemCode = ''
  record.itemName = ''
  record.itemId = ''
  record.itemType = ''
  record.specAttr = ''
  record.specModel = ''
  record.material = ''
  record.drawingNo = ''
  record.stockQty = null
  record.availableStockQty = null
  record.softAllocatedQty = null
  record.dedicatedStockQty = null
  record.warehouseStockQty = null
}

function openLineEdit(record, mode) {
  lineEditSourceId.value = record.id
  lineEditTarget.value = { ...record }
  lineEditMode.value = mode
  lineEditOpen.value = true
}

function onLineEditConfirm(updated) {
  const list = (Array.isArray(updated) ? updated : [updated]).map((row) => enrichOutboundLine(row))
  if (lineEditMode.value === 'copy') {
    list.forEach((row) => form.lineItems.push(cloneOutboundLine(row)))
    if (list.length > 1) {
      message.info(`所选批次含量不同，已按含量拆成 ${list.length} 行`)
    }
    onLineWeightChange()
    return
  }
  const idx = form.lineItems.findIndex((l) => l.id === lineEditSourceId.value)
  if (idx !== -1) {
    const keepId = form.lineItems[idx].id
    const rows = list.map((row, i) =>
      i === 0 ? { ...form.lineItems[idx], ...row, id: keepId } : row,
    )
    form.lineItems.splice(idx, 1, ...rows)
    if (rows.length > 1) {
      message.info(`所选批次含量不同，已按含量拆成 ${rows.length} 行`)
    }
  }
  onLineWeightChange()
}

function removeLine(id) {
  form.lineItems = form.lineItems.filter((l) => l.id !== id)
  syncTotalWeight()
}

function buildPayload() {
  const storeOrder = isEdit.value ? getOutboundOrderById(props.editRecord.id) : null
  const storeLineById = new Map((storeOrder?.lineItems || []).map((l) => [l.id, l]))
  const payload = {
    docNo: form.docNo?.trim(),
    outboundType: form.outboundType,
    outboundTime: normalizeOutboundTime(form.outboundTime),
    warehouse: form.warehouse || '',
    receiveWarehouse: showReceiveWarehouse.value ? form.receiveWarehouse || '' : '',
    handler: form.handler,
    requisitionDept: isSalesOutbound.value ? '' : form.requisitionDept || '',
    totalWeight: form.totalWeight,
    salesOrderNo: form.salesOrderNo?.trim() || '',
    salesOrderId: form.salesOrderId || '',
    contractNo: form.contractNo?.trim() || '',
    customerName: form.customerName || '',
    remark: form.remark?.trim(),
    workOrders: form.workOrders || [],
    outsourcingOrders: snapshotOutsourcingOrdersForOutbound(form.outsourcingOrders || []),
    outsourcingOrderId: form.outsourcingOrderId || '',
    outsourcingOrderNo: form.outsourcingOrderNo || '',
    materialReqId: form.materialReqId || '',
    materialReqNo: form.materialReqNo || '',
    lineItems: form.lineItems
      .filter((l) => l.itemCode)
      .map((l) => {
        const row = enrichOutboundLine({ ...l })
        // 拆行产生的无 id 行：保存前补齐，否则整单确认无法按行落状态
        if (row.id == null || row.id === '') {
          row.id = `ob-line-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
        }
        const prev = row.id ? storeLineById.get(row.id) : null
        const prevStatus = prev?.lineStatus || ''
        // 已出库/已拒绝行：保存时保留库中状态，避免表单未刷新时被改回「待出库」
        if (prevStatus === '已出库' || prevStatus === '已拒绝') {
          row.lineStatus = prevStatus
        } else {
          row.lineStatus = l.lineStatus || '待出库'
        }
        // 单单位：demandMeters 与 shipQty 对齐，避免确认时被发货原数量干扰
        if (!row.isVariableLength) {
          row.demandMeters = Number(row.shipQty) || 0
        }
        // 已出库行不再重算拣批，防止二次扣账
        if (row.lineStatus === '已出库' || row.lineStatus === '已拒绝') {
          return row
        }
        if (canOutboundBatchPick(row) && isLineManualBatchPick(row)) {
          row.manualBatchPick = true
          row.manualPickBatchIds = getManualPickBatchIds(row)
          const check = validateManualBatchAllocations(row)
          if (check.ok) {
            applyBatchAllocationsToLine(row, check.allocations, { syncShipQty: false })
          }
        }
        return row
      }),
  }
  // 仓管在出库页新建 →「新增」；编辑不改写原有来源
  if (!props.editRecord) {
    payload.sourceChannel = OUTBOUND_SOURCE.MANUAL
  }
  return payload
}

function validateOutboundForm() {
  if (!form.outboundType) {
    message.warning('请选择出库类型')
    return false
  }
  if (!form.docNo?.trim()) {
    message.warning('请输入出库单号')
    return false
  }

  const skuCheck = validateLinesSkuResolved(form.lineItems)
  if (!skuCheck.ok) {
    message.warning(skuCheck.message)
    return false
  }

  if (!form.lineItems.filter((l) => l.itemCode).length) {
    message.warning('请至少添加一条有效明细')
    return false
  }

  const invalidBatchLine = form.lineItems.find((line) => {
    if (!line.itemCode || !canOutboundBatchPick(line)) return false
    if (isRecordManualPick(line)) {
      const ids = getManualPickBatchIds(line)
      if (!ids.length) return Number(line.shipQty) > 0
      return !validateManualBatchAllocations(line).ok
    }
    const qty = Number(line.shipQty)
    if (line.shipQty == null || line.shipQty === '' || !Number.isFinite(qty) || qty < 0) {
      return true
    }
    // 允许出库数量为 0（草稿）；有数量时再校验库存
    if (!(qty > 0)) return false
    const wh = line.shipWarehouse || form.warehouse
    if (!wh) return true
    const available = getOutboundAvailableBatchQty(wh, line.itemCode)
    if (isOutboundDualUnitLine(line) || available > 0) {
      return qty > available
    }
    return false
  })
  if (invalidBatchLine) {
    if (isRecordManualPick(invalidBatchLine)) {
      const manualMsg = validateManualBatchAllocations(invalidBatchLine).message
      message.warning(
        `「${invalidBatchLine.itemName || invalidBatchLine.itemCode}」${manualMsg || '请选择批次并填写出库数量'}`,
      )
      return false
    }
    const wh = invalidBatchLine.shipWarehouse || form.warehouse
    const available = getOutboundAvailableBatchQty(wh, invalidBatchLine.itemCode)
    const need = Number(invalidBatchLine.shipQty) || 0
    message.warning(
      available > 0 && need > available
        ? `「${invalidBatchLine.itemName || invalidBatchLine.itemCode}」可用库存不足（需 ${need}，可用 ${available}）`
        : `「${invalidBatchLine.itemName || invalidBatchLine.itemCode}」请填写出库数量（可为 0），且不超过可用库存（${issueRuleLabel.value}）`,
    )
    return false
  }
  return true
}

/** @returns {{ ok: boolean, order?: object, message?: string }} */
function persistOutboundOrder() {
  return isEdit.value
    ? updateOutboundOrder(props.editRecord.id, buildPayload())
    : addOutboundOrder(buildPayload())
}

function prepareLinesBeforePersist() {
  const { lines, splitCount } = expandLineItemsByContent(form.lineItems)
  form.lineItems = lines
  lines.forEach((row) => {
    row.weight = null
  })
  syncTotalWeight()
  if (splitCount > 0) {
    message.info('含量不同的明细已按分配数量拆行')
  }
}

function handleSave() {
  if (!validateOutboundForm()) return
  prepareLinesBeforePersist()
  saving.value = true
  const res = persistOutboundOrder()
  saving.value = false
  if (!res.ok) {
    message.warning(res.message)
    return
  }
  message.success(isEdit.value ? '出库单已更新' : '出库单已创建')
  emit('saved', res.order)
  closeAfterSave()
}

function handleSaveAndConfirm() {
  if (!validateOutboundForm()) return
  Modal.confirm({
    title: '确认出库',
    content: '将先保存当前明细，再对全部「待出库」行整单确认出库并扣减库存，是否继续？',
    okText: '确定',
    cancelText: '取消',
    onOk: () => {
      prepareLinesBeforePersist()
      saving.value = true
      const saved = persistOutboundOrder()
      if (!saved.ok) {
        saving.value = false
        message.warning(saved.message || '保存失败')
        // 业务失败已 toast，直接关闭确认框；勿 Promise.reject() 空值（会触发 Unknown promise rejection）
        return
      }
      const orderId = saved.order?.id
      if (!orderId) {
        saving.value = false
        message.warning('保存成功但无法确认出库')
        return
      }
      const { count, blocked, warnings } = confirmOutbound([orderId])
      saving.value = false
      if (blocked?.length) {
        message.warning(blocked.map((b) => b.message).join('；'))
        const afterBlock = getOutboundOrderById(orderId)
        if (afterBlock) loadEditForm(afterBlock)
        emit('saved', afterBlock || saved.order)
        return
      }
      if (warnings?.length) {
        message.warning(warnings.join('；'))
      }
      if (count > 0) {
        const latest = getOutboundOrderById(orderId)
        if (latest) loadEditForm(latest)
        if (latest?.status === '部分出库') {
          const pending = (latest.lineItems || []).filter(
            (l) => (l.lineStatus || '待出库') === '待出库',
          )
          message.warning(
            pending.length
              ? `整单确认后仍有 ${pending.length} 行待出库，请检查后再次确认`
              : '出库单仍为部分出库，请检查明细状态',
          )
          emit('saved', latest)
          return
        }
        message.success(latest?.status === '已出库' ? '已整单确认出库' : '已确认出库')
        emit('saved', latest || saved.order)
        closeAfterSave()
        return
      }
      message.warning('未确认出库')
      emit('saved', saved.order)
    },
  })
}

defineExpose({
  save: handleSave,
  /** 主从详情头「确认出库」：先落盘编辑明细再扣库存 */
  saveAndConfirm: handleSaveAndConfirm,
  saving,
})
</script>

<style lang="less">
@import '@/views/inventory/components/inventoryLineTablePanel.less';
</style>

<style lang="less" scoped>
:deep(.form-create-page.outbound-form-modal) {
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

:deep(.form-embedded-panel.outbound-form-modal) {
  display: flex;
  flex-direction: column;
  height: 100%;
  max-height: 100%;
  min-height: 0;
  overflow: hidden;
  padding-bottom: 0;

  .form-body,
  .embedded-body {
    flex: 1;
    min-height: 0;
    min-width: 0;
    overflow: auto;
    display: flex;
    flex-direction: column;
    padding-bottom: 12px;
  }

  .form-layout {
    flex: 0 0 auto;
    min-height: min-content;
    overflow: visible;
  }
}

:deep(.form-embedded-content-only.outbound-form-modal) {
  height: auto;
  min-height: 100%;
  max-height: none;
  overflow: visible;

  .embedded-body {
    flex: 0 0 auto;
    overflow: visible;
    padding-bottom: 12px;
  }

  .form-layout {
    flex: 0 0 auto;
    min-height: min-content;
    overflow: visible;
  }
}

:deep(.ant-modal.outbound-form-modal) {
  .ant-modal-body {
    max-height: calc(100vh - 160px);
    overflow: auto;
    display: flex;
    flex-direction: column;
    min-height: 0;
    padding-bottom: 12px;
  }
}

.line-scroll-spacer {
  height: min(36vh, 280px);
  flex-shrink: 0;
  pointer-events: none;
}

.form-layout {
  min-width: 0;
  display: flex;
  flex-direction: column;
}

.section-block {
  background: #fff;
  border-radius: 6px;
  padding: 16px;
  margin-bottom: 12px;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.05);
  flex-shrink: 0;

  .section-title {
    font-size: 14px;
    font-weight: 600;
    margin-bottom: 12px;
    color: #1f1f1f;
  }

  &.section-block--lines {
    min-width: 0;
    display: flex;
    flex-direction: column;
    margin-bottom: 0;
  }
}

.header-form {
  flex-shrink: 0;

  :deep(.ant-form-item) {
    margin-bottom: 0;
    width: 100%;
  }

  :deep(.ant-form-item-row) {
    flex-wrap: nowrap;
    align-items: center;
  }

  :deep(.remark-item .ant-form-item-label) {
    flex: 0 0 88px;
    align-self: flex-start;
  }
}

.line-toolbar {
  flex-shrink: 0;
  margin-bottom: 8px;
}

.item-name-text {
  display: block;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 13px;
  color: rgba(0, 0, 0, 0.88);
}

.delivery-remark-cell {
  display: inline-block;
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  vertical-align: bottom;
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

.sales-order-summary {
  margin: -4px 0 8px;
  padding: 6px 10px;
  font-size: 12px;
  color: rgba(0, 0, 0, 0.65);
  background: #fafafa;
  border-radius: 4px;

  .summary-sep {
    margin: 0 8px;
    color: rgba(0, 0, 0, 0.25);
  }
}

.col-title-with-tip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.col-tip-icon {
  color: rgba(0, 0, 0, 0.45);
  font-size: 12px;
  cursor: help;
}

.header-print-btn {
  padding-inline: 4px;
  color: rgba(0, 0, 0, 0.65);

  &:hover {
    color: #307068;
  }
}

.unit-suffix {
  margin-left: 4px;
  color: rgba(0, 0, 0, 0.45);
  font-size: 12px;
}

.blank-size-hint {
  margin-top: 2px;
  font-size: 11px;
  color: #d46b08;
  line-height: 1.25;
  word-break: break-all;
}

.cell-disabled {
  color: rgba(0, 0, 0, 0.25);
}

.batch-pick-auto {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 4px;
  min-width: 0;
}

.cell-auto-batch {
  display: inline-block;
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: rgba(0, 0, 0, 0.65);
  font-size: 12px;
  cursor: help;
}

.manual-pick-link,
.batch-pick-actions a {
  font-size: 12px;
  line-height: 1.2;
  white-space: nowrap;
}

.batch-pick-actions {
  margin-top: 4px;
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
}

.batch-alloc-summary {
  margin-top: 4px;
  font-size: 12px;
  color: rgba(0, 0, 0, 0.45);
  line-height: 1.4;
  word-break: break-all;
}

:deep(.line-table-body .ant-table-tbody > tr > td) {
  vertical-align: top;
}

.line-actions {
  flex-wrap: nowrap;
  white-space: nowrap;
}

.line-action-icon {
  display: inline-flex;
  align-items: center;
  font-size: 14px;
  line-height: 1;
}

.danger-link {
  color: #ff4d4f;
}

.muted-text {
  color: rgba(0, 0, 0, 0.45);
  font-size: 12px;
}
</style>
