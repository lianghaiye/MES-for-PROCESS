<template>
  <div class="sales-order-detail-page">
    <a-spin :spinning="loading">
      <template v-if="order">
        <div class="detail-sticky-bar">
          <div class="page-header">
            <div class="header-left">
              <span class="order-no">{{ order.orderNo }}</span>
              <a-tag :color="salesOrderStatusColor(displayProgressStatus)">{{
                displayProgressStatus
              }}</a-tag>
              <a-tag :color="salesDeliveryStatusColor(order.deliveryStatus)">
                {{ order.deliveryStatus || '未发货' }}
              </a-tag>
              <a-tag
                v-if="displayOverdueStatus === '已逾期'"
                :color="salesOverdueStatusColor(displayOverdueStatus)"
              >
                {{ displayOverdueStatus }}
              </a-tag>
            </div>
            <a-space :size="8">
              <template v-if="canEditSalesOrder(order)">
                <a-button
                  v-if="canSubmitSalesOrder(order)"
                  type="primary"
                  size="small"
                  @click="handleSubmit"
                >
                  提交审核
                </a-button>
                <a-button
                  v-if="canResubmitSalesOrder(order)"
                  type="primary"
                  size="small"
                  @click="handleResubmit"
                >
                  重新提交
                </a-button>
                <a-button size="small" @click="handleEdit">编辑</a-button>
                <a-button size="small" danger @click="handleDelete">删除</a-button>
              </template>
              <template v-else-if="canApproveSalesOrder(order)">
                <a-button type="primary" size="small" @click="openApprovePage">审核</a-button>
                <a-button size="small" @click="handleWithdraw">撤回</a-button>
              </template>
              <template v-else-if="canRevokeSalesOrderApproval(order)">
                <a-button size="small" @click="handleRevokeApprove">反审</a-button>
                <a-button size="small" @click="handlePriceChange">
                  {{ pendingPriceChange ? '审核订单变更' : '订单变更' }}
                </a-button>
                <a-button
                  v-if="!pendingPriceChange"
                  type="primary"
                  size="small"
                  @click="handleApplyDelivery"
                >
                  申请发货
                </a-button>
                <a-button
                  v-if="openDemandIds.length"
                  size="small"
                  @click="handleParticipateScheduling"
                >
                  参与排产
                </a-button>
                <a-button size="small" @click="handleGenerateContract">生成合同</a-button>
                <a-button size="small" @click="handleComplete">完成</a-button>
                <a-button size="small" danger @click="handleTerminate">作废</a-button>
              </template>
              <a-button
                v-else-if="canGenerateContractBtn"
                size="small"
                @click="handleGenerateContract"
              >
                生成合同
              </a-button>
              <a-button size="small" @click="openPrint">打印</a-button>
              <a-button size="small" @click="handleBack">返回列表</a-button>
            </a-space>
          </div>

          <div class="detail-tabs-wrap">
            <a-tabs
              v-model:active-key="activeTab"
              class="detail-tabs detail-tabs-pill detail-tabs-pill--nav-only"
            >
              <a-tab-pane key="overview" tab="概览" />
              <a-tab-pane key="shipping" :tab="`发货信息 (${shippingTabCount})`" />
              <a-tab-pane key="inbound" :tab="`入库信息 (${inboundRows.length})`" />
              <a-tab-pane key="purchase" :tab="`采购 (${purchaseTabCount})`" />
              <a-tab-pane key="demand-plan" :tab="`排产 (${demandPlanTabCount})`" />
              <a-tab-pane key="outsourcing" :tab="`外协 (${relations.outsourcingOrders.length})`" />
              <a-tab-pane key="attachments" :tab="`附件 (${relations.attachments.length})`" />
              <a-tab-pane
                v-if="showShipAccessoriesTab"
                key="ship-accessories"
                :tab="`随货配件 (${shipAccessoryCount})`"
              />
              <a-tab-pane key="ebom-info">
                <template #tab>
                  <span>EBOM信息</span>
                  <a-badge
                    v-if="bomChangedCount"
                    :count="bomChangedCount"
                    :number-style="{ backgroundColor: '#fa8c16', marginLeft: '6px' }"
                  />
                </template>
              </a-tab-pane>
              <a-tab-pane key="price-change" :tab="`订单变更 (${priceChangeCount})`" />
              <a-tab-pane key="payment" :tab="`回款信息 (${paymentPlanCount})`" />
              <a-tab-pane key="invoice" :tab="`开票信息 (${invoiceLedgerCount})`" />
              <a-tab-pane key="industrial-label" :tab="`工业标识 (${industrialLabelSnCount})`" />
              <a-tab-pane key="approval" tab="审批信息" />
            </a-tabs>
          </div>
        </div>

        <div class="tab-body">
          <template v-if="activeTab === 'overview'">
            <a-alert
              v-if="pendingPriceChange"
              type="warning"
              show-icon
              class="pending-price-alert"
              :message="`订单变更「${pendingPriceChange.changeNo}」待审核，通过前不可申请发货。`"
            />
            <DetailSectionCard title="基本信息">
              <SalesOrderBasicInfoSection :order="order" />
            </DetailSectionCard>

            <DetailSectionCard title="价格汇总">
              <template v-if="salesDiscountEnabled" #extra>
                <div class="discount-strategy-row">
                  <span class="strategy-label">折扣策略</span>
                  <a-tag bordered :color="discountStrategyTagColor" class="discount-strategy-tag">
                    {{ discountStrategyLabel }}
                  </a-tag>
                </div>
              </template>

              <a-row :gutter="[16, 12]" class="price-summary-grid">
                <a-col v-if="salesDiscountEnabled" :span="8">
                  <div class="price-summary-item">
                    <div class="price-label">
                      行优惠（合计）
                      <a-tooltip :title="lineDiscountTooltip">
                        <QuestionCircleOutlined class="label-tip-icon" />
                      </a-tooltip>
                    </div>
                    <div class="price-value discount">
                      -￥{{ formatMoney(orderPricing.lineDiscountTotal) }}
                    </div>
                  </div>
                </a-col>
                <a-col v-if="salesDiscountEnabled" :span="8">
                  <div class="price-summary-item">
                    <div class="price-label">
                      整单优惠合计
                      <a-tooltip :title="orderDiscountTooltip">
                        <QuestionCircleOutlined class="label-tip-icon" />
                      </a-tooltip>
                    </div>
                    <div class="price-value discount">
                      -￥{{ formatMoney(orderPricing.orderDiscountTotal) }}
                    </div>
                  </div>
                </a-col>
                <a-col v-if="salesDiscountEnabled" :span="8">
                  <div class="price-summary-item">
                    <div class="price-label">优惠总额</div>
                    <div class="price-value discount">
                      -￥{{ formatMoney(orderPricing.totalDiscountAmount) }}
                    </div>
                  </div>
                </a-col>
              </a-row>

              <a-divider v-if="salesDiscountEnabled" class="price-summary-divider" />

              <a-row :gutter="[16, 12]" class="price-summary-grid">
                <a-col :span="6">
                  <div class="price-summary-item">
                    <div class="price-label">
                      销售总额（不含税）
                      <a-tooltip :title="lineAmountExTaxTooltip">
                        <QuestionCircleOutlined class="label-tip-icon" />
                      </a-tooltip>
                    </div>
                    <div class="price-value">￥{{ formatMoney(orderPricing.lineAmountExTax) }}</div>
                  </div>
                </a-col>
                <a-col :span="6">
                  <div class="price-summary-item">
                    <div class="price-label">
                      销售总额（含税）
                      <a-tooltip :title="lineAmountInTaxTooltip">
                        <QuestionCircleOutlined class="label-tip-icon" />
                      </a-tooltip>
                    </div>
                    <div class="price-value">￥{{ formatMoney(orderPricing.lineAmountInTax) }}</div>
                  </div>
                </a-col>
                <a-col :span="6">
                  <div class="price-summary-item">
                    <div class="price-label">
                      最终成交额（不含税）
                      <a-tooltip :title="finalAmountExTaxTooltip">
                        <QuestionCircleOutlined class="label-tip-icon" />
                      </a-tooltip>
                    </div>
                    <div class="price-value price-value-final">
                      ￥{{ formatMoney(orderPricing.amountExTax) }}
                    </div>
                  </div>
                </a-col>
                <a-col :span="6">
                  <div class="price-summary-item">
                    <div class="price-label">
                      最终成交额（含税）
                      <a-tooltip :title="finalAmountInTaxTooltip">
                        <QuestionCircleOutlined class="label-tip-icon" />
                      </a-tooltip>
                    </div>
                    <div class="price-value price-value-final">
                      ￥{{ formatMoney(orderPricing.amountInTax) }}
                    </div>
                  </div>
                </a-col>
              </a-row>

              <div v-if="hasContentPricing" class="discount-reason-row">
                <span class="reason-label">金额口径</span>
                <span class="reason-text">
                  含按{{ contentBasisLabel('含量') }}计价的行。订单金额按基准{{
                    contentBasisLabel('含量')
                  }}估算；选批与实测{{
                    contentBasisLabel('含量')
                  }}在出库填写并返写发货，建议结算价可手改。
                </span>
              </div>
              <div v-if="order.orderDiscountReason" class="discount-reason-row">
                <span class="reason-label">优惠原因</span>
                <span class="reason-text">{{ order.orderDiscountReason }}</span>
              </div>
            </DetailSectionCard>

            <DetailSectionCard title="销售明细">
              <div
                v-if="showShipAccessoriesTab && unassignedShipAccessorySummary.text"
                class="section-hint"
              >
                {{ unassignedShipAccessorySummary.text }}
              </div>
              <a-table
                :columns="lineColumns"
                :data-source="order.lineItems || []"
                row-key="id"
                size="small"
                bordered
                :pagination="false"
                :row-class-name="(record) => (record.cancelled ? 'line-cancelled' : '')"
                :scroll="{ x: lineTableScrollX }"
              >
                <template #bodyCell="{ column, record: line, index }">
                  <template v-if="column.key === 'index'">{{ index + 1 }}</template>
                  <template v-else-if="column.key === 'productName'">
                    <span>{{ line.productName || '—' }}</span>
                    <a-tag v-if="line.cancelled" color="default" class="cancelled-tag"
                      >已取消</a-tag
                    >
                  </template>
                  <template v-else-if="column.key === 'businessType'">
                    {{ resolveLineBusinessType(line, order) }}
                  </template>
                  <template v-else-if="column.key === 'pricingMode'">
                    <a-tag
                      :color="
                        line.pricingMode === 'content'
                          ? 'purple'
                          : line.pricingMode === 'manual'
                            ? 'blue'
                            : 'default'
                      "
                    >
                      {{ pricingModeLabel(line) }}
                    </a-tag>
                  </template>
                  <template v-else-if="column.key === 'priceTierContent'">
                    <span :title="priceTierOrContentText(line) || undefined">{{
                      priceTierOrContentText(line) || '—'
                    }}</span>
                  </template>
                  <template v-else-if="column.key === 'shipAccessories'">
                    <a-tooltip
                      v-if="lineShipAccessorySummary(line).count"
                      :title="lineShipAccessorySummary(line).names.join('、')"
                    >
                      <a class="ship-acc-link" @click.prevent="activeTab = 'ship-accessories'">
                        {{ lineShipAccessorySummary(line).text }}
                      </a>
                    </a-tooltip>
                    <span v-else>—</span>
                  </template>
                  <template v-else-if="column.key === 'needIndustrialLabel'">
                    {{ line.needIndustrialLabel ? '是' : '否' }}
                  </template>
                  <template v-else-if="column.key === 'industrialLabelStatus'">
                    <a-tag
                      v-if="line.industrialLabelStatus && line.industrialLabelStatus !== '—'"
                      :color="industrialLabelStatusColor(line.industrialLabelStatus)"
                    >
                      {{ line.industrialLabelStatus }}
                    </a-tag>
                    <span v-else>—</span>
                  </template>
                  <template v-else-if="column.key === 'industrialLabelSuccessCount'">
                    {{
                      line.needIndustrialLabel
                        ? formatQty(line.industrialLabelSuccessCount || 0)
                        : '—'
                    }}
                  </template>
                  <template v-else-if="column.key === 'inventoryQty'">
                    {{ formatInventoryQtyCell(line) }}
                  </template>
                  <template v-else-if="column.key === 'packSpec'">
                    {{ line.packSpecText || line.packSpecName || '散装' }}
                  </template>
                  <template
                    v-else-if="column.key === 'stockTakeQty' || column.key === 'planProduceQty'"
                  >
                    {{
                      line[column.dataIndex] == null || line[column.dataIndex] === ''
                        ? '—'
                        : formatQty(line[column.dataIndex])
                    }}
                  </template>
                  <template v-else-if="column.key === 'planIncludeStatus'">
                    <a-tag
                      v-if="linePlanIncludeStatus(line)"
                      :color="linePlanIncludeStatus(line).color"
                    >
                      {{ linePlanIncludeStatus(line).label }}
                    </a-tag>
                    <span v-else>—</span>
                  </template>
                  <template v-else-if="column.key === 'lineDiscountRate'">
                    {{ formatDiscountRatePercent(line.lineDiscountRate) }}
                  </template>
                  <template v-else-if="column.key === 'salesQty' || column.key === 'taxRate'">
                    {{ formatQty(line[column.dataIndex]) }}
                  </template>
                  <template v-else-if="isMoneyColumn(column.key)">
                    {{ formatMoneyCell(line, column) }}
                  </template>
                  <template v-else>
                    {{ displayCell(line, column) }}
                  </template>
                </template>
              </a-table>
            </DetailSectionCard>

            <DetailSectionCard v-if="showLiveStockRemind" title="库存提醒">
              <SalesOrderStockRemindPanel :order="order" />
            </DetailSectionCard>
          </template>

          <template v-else-if="activeTab === 'ship-accessories'">
            <DetailSectionCard title="随货配件">
              <SalesOrderShipAccessorySection v-if="order" :order="order" :readonly="true" />
            </DetailSectionCard>
          </template>

          <template v-else-if="activeTab === 'ebom-info'">
            <DetailSectionCard title="EBOM 信息">
              <div class="section-hint">
                展示各明细行现行
                EBOM（始终为最新版本）；「初始版本」为订单审核通过时生成的快照版本。
              </div>
              <a-table
                :columns="ebomColumns"
                :data-source="salesOrderEbomRows"
                row-key="id"
                size="small"
                bordered
                :pagination="false"
                :scroll="{ x: ebomTableScrollX }"
                :locale="{ emptyText: '暂无销售明细' }"
              >
                <template #bodyCell="{ column, record: row }">
                  <template v-if="column.key === 'index'">{{ row.index }}</template>
                  <template v-else-if="column.key === 'ebomStatus'">
                    <a-tag :color="row.ebomStatusColor">{{ row.ebomStatus }}</a-tag>
                  </template>
                  <template v-else-if="column.key === 'bomName'">
                    <span>{{ row.bomName || '—' }}</span>
                  </template>
                  <template v-else-if="column.key === 'boundVersion'">
                    <span>{{ row.boundVersion }}</span>
                  </template>
                  <template v-else>
                    {{ row[column.dataIndex] ?? '—' }}
                  </template>
                </template>
              </a-table>
            </DetailSectionCard>

            <DetailSectionCard v-if="bomChangedLines.length" title="EBOM 版本变更">
              <div v-for="line in bomChangedLines" :key="line.id" class="bom-product-block">
                <div class="bom-line-head">
                  <span class="bom-product-name">{{ line.productName }}</span>
                  <span class="bom-product-code">{{ line.productCode }}</span>
                  <a-tag color="orange">初始版本 {{ line.bomVersion || '—' }}</a-tag>
                  <a-tag v-if="lineActiveVersion(line)" color="blue">
                    现行版本 {{ lineActiveVersion(line) }}
                  </a-tag>
                </div>
                <BomVersionInfoSection
                  :product-id="line.productId"
                  :bom-id="line.bomId"
                  :bound-version="line.bomVersion"
                  :compare-quantity="Number(line.salesQty ?? line.qty) || 1"
                />
                <SalesOrderEbomDiffSection :line="line" />
              </div>
            </DetailSectionCard>
          </template>

          <template v-else-if="activeTab === 'shipping'">
            <DetailSectionCard title="发货申请">
              <a-table
                :columns="deliveryColumns"
                :data-source="relations.deliveryApplications"
                row-key="id"
                size="small"
                bordered
                :pagination="false"
                :scroll="{ x: deliveryTableScrollX }"
                :locale="{ emptyText: '暂无发货申请' }"
              >
                <template #bodyCell="{ column, record: row }">
                  <template v-if="column.key === 'deliveryStatus'">
                    <a-tag :color="deliveryStatusColor(row.deliveryStatus)">
                      {{ row.deliveryStatus || '—' }}
                    </a-tag>
                  </template>
                  <template v-else-if="column.key === 'deliveryCode'">
                    <a v-if="row.deliveryOrderId" class="link-code" @click="goDeliveryDetail(row)">
                      {{ row.deliveryCode }}
                    </a>
                    <span v-else>{{ row.deliveryCode || '—' }}</span>
                    <a-tag
                      v-if="deliveryTypeOf(row) !== 'sales'"
                      color="purple"
                      class="delivery-kind-tag"
                    >
                      {{ deliveryTypeLabel(deliveryTypeOf(row)) }}
                    </a-tag>
                  </template>
                  <template v-else-if="column.key === 'applyShipQty'">
                    {{ formatOutboundQtyInt(row.applyShipQty) }}
                  </template>
                  <template v-else-if="column.key === 'actualOutboundQty'">
                    {{ formatOutboundQtyInt(row.actualOutboundQty) }}
                  </template>
                  <template v-else-if="column.key === 'shipWeight'">
                    {{ formatShipWeight(row.shipWeight) }}
                  </template>
                  <template v-else-if="column.key === 'totalAmountExTax'">
                    {{ formatAmountExTax(row.totalAmountExTax) }}
                  </template>
                  <template v-else>
                    {{ row[column.dataIndex] ?? '—' }}
                  </template>
                </template>
              </a-table>
            </DetailSectionCard>
            <DetailSectionCard title="出库信息" class="shipping-outbound-section">
              <a-table
                :columns="outboundColumns"
                :data-source="outboundRows"
                row-key="id"
                size="small"
                bordered
                :pagination="false"
                :scroll="{ x: outboundTableScrollX }"
                :locale="{ emptyText: '暂无出库信息' }"
              >
                <template #bodyCell="{ column, record: row, index }">
                  <template v-if="column.key === 'index'">{{ index + 1 }}</template>
                  <template v-else-if="column.key === 'outboundOrderNo'">
                    <a
                      v-if="row.outboundId || row.outboundOrderNo"
                      class="link-code"
                      @click="goOutboundDetail(row)"
                    >
                      {{ row.outboundOrderNo || '—' }}
                    </a>
                    <span v-else>—</span>
                  </template>
                  <template v-else-if="column.key === 'applyQty'">
                    {{ formatQty(row.applyQty) }}
                  </template>
                  <template v-else-if="column.key === 'actualQty'">
                    {{ formatQty(row.actualQty) }}
                  </template>
                  <template v-else-if="column.key === 'barcodeBatchNo'">
                    <span :title="row.barcodeBatchNo || ''">{{ row.barcodeBatchNo || '—' }}</span>
                  </template>
                  <template v-else-if="column.key === 'content'">
                    {{ row.contentText || '—' }}
                  </template>
                  <template v-else-if="column.key === 'batchAttrs'">
                    {{ row.batchAttrsText || '—' }}
                  </template>
                  <template v-else>
                    {{ row[column.dataIndex] || '—' }}
                  </template>
                </template>
              </a-table>
            </DetailSectionCard>
          </template>

          <template v-else-if="activeTab === 'inbound'">
            <DetailSectionCard title="入库信息">
              <a-table
                :columns="inboundLineColumns"
                :data-source="inboundRows"
                row-key="id"
                size="small"
                bordered
                :pagination="false"
                :scroll="{ x: inboundTableScrollX }"
                :locale="{ emptyText: '暂无入库明细' }"
              >
                <template #bodyCell="{ column, record: row, index }">
                  <template v-if="column.key === 'index'">{{ index + 1 }}</template>
                  <template v-else-if="column.key === 'docNo'">
                    <a class="link-code" @click.prevent="goInboundDetail(row)">
                      {{ row.docNo || '—' }}
                    </a>
                  </template>
                  <template v-else-if="column.key === 'applyQty'">
                    {{ formatQty(row.applyQty) }}
                  </template>
                  <template v-else-if="column.key === 'actualQty'">
                    {{ formatQty(row.actualQty) }}
                  </template>
                  <template v-else-if="column.key === 'barcodeBatchNo'">
                    <span :title="row.barcodeBatchNo || ''">{{ row.barcodeBatchNo || '—' }}</span>
                  </template>
                  <template v-else>
                    {{ row[column.dataIndex] || '—' }}
                  </template>
                </template>
              </a-table>
            </DetailSectionCard>
          </template>

          <template v-else-if="activeTab === 'demand-plan'">
            <DetailSectionCard title="销售需求池">
              <a-table
                :columns="demandPoolColumns"
                :data-source="salesDemandRows"
                row-key="id"
                size="small"
                bordered
                :pagination="false"
                :scroll="{ x: 900 }"
                class="sub-table"
                :locale="{ emptyText: '暂无流程型排产需求（审核后有配方缺口才入池）' }"
              >
                <template #bodyCell="{ column, record: row }">
                  <template v-if="column.key === 'status'">
                    <a-tag :color="demandStatusColor[row.status] || 'default'">
                      {{ demandStatusLabel[row.status] || '—' }}
                    </a-tag>
                  </template>
                  <template v-else-if="column.key === 'qty'">
                    {{ formatQty(row.qty) }}
                  </template>
                  <template v-else-if="column.key === 'allocatedQty'">
                    {{ formatQty(row.allocatedQty) }}
                  </template>
                  <template v-else-if="column.key === 'remainingQty'">
                    {{ formatQty(row.remainingQty) }}
                  </template>
                  <template v-else>
                    {{ row[column.dataIndex] ?? '—' }}
                  </template>
                </template>
              </a-table>
            </DetailSectionCard>
            <DetailSectionCard title="关联生产计划">
              <a-table
                :columns="feedPlanLinkColumns"
                :data-source="linkedFeedPlans"
                row-key="id"
                size="small"
                bordered
                :pagination="false"
                :scroll="{ x: 900 }"
                class="sub-table"
                :locale="{ emptyText: '尚未合并到生产计划' }"
              >
                <template #bodyCell="{ column, record: row }">
                  <template v-if="column.key === 'planNo'">
                    <a class="link-code" @click.prevent="goFeedPlanDetail(row)">{{
                      row.planNo || '—'
                    }}</a>
                  </template>
                  <template v-else-if="column.key === 'linkedQty'">
                    {{ formatQty(row.linkedQty) }}
                  </template>
                  <template v-else-if="column.key === 'targetQty'">
                    {{ formatQty(row.targetQty) }}
                  </template>
                  <template v-else>
                    {{ row[column.dataIndex] ?? '—' }}
                  </template>
                </template>
              </a-table>
            </DetailSectionCard>
          </template>

          <template v-else-if="activeTab === 'purchase'">
            <DetailSectionCard title="采购申请">
              <a-table
                :columns="purchaseReqColumns"
                :data-source="relations.purchaseRequisitions"
                row-key="id"
                size="small"
                bordered
                :pagination="false"
                :scroll="{ x: purchaseReqTableScrollX }"
                class="sub-table"
                :locale="{ emptyText: '暂无采购申请' }"
              >
                <template #bodyCell="{ column, record: row }">
                  <template v-if="column.key === 'docStatus'">
                    <a-tag :color="purchaseReqStatusColor(row.docStatus)">
                      {{ row.docStatus || row.status || '—' }}
                    </a-tag>
                  </template>
                  <template v-else-if="column.key === 'reqNo'">
                    <a class="link-code" @click.prevent="goPurchaseReq(row.id)">{{
                      row.reqNo || '—'
                    }}</a>
                  </template>
                  <template v-else-if="column.key === 'planItemCount'">
                    {{ purchaseReqPlanItemCount(row) }}
                  </template>
                  <template v-else-if="column.key === 'plannedQty'">
                    {{ formatPurchaseQty(row.plannedQty) }}
                  </template>
                  <template v-else-if="column.key === 'source'">
                    {{ formatProcurementSource(row) }}
                  </template>
                  <template v-else-if="column.key === 'sourceOrderNo'">
                    {{ formatProcurementSourceOrderNo(row) }}
                  </template>
                  <template v-else>
                    {{ row[column.dataIndex] ?? '—' }}
                  </template>
                </template>
              </a-table>
            </DetailSectionCard>
            <DetailSectionCard title="采购订单">
              <a-table
                :columns="purchaseOrderColumns"
                :data-source="relations.purchaseOrders"
                row-key="id"
                size="small"
                bordered
                :pagination="false"
                :scroll="{ x: purchaseOrderTableScrollX }"
                :locale="{ emptyText: '暂无采购订单' }"
              >
                <template #bodyCell="{ column, record: row }">
                  <template v-if="column.key === 'status'">
                    <a-tag :color="purchaseOrderStatusColor(row.status)">{{
                      row.status || '—'
                    }}</a-tag>
                  </template>
                  <template v-else-if="column.key === 'inboundStatus'">
                    <a-tag :color="purchaseInboundStatusColor(row.inboundStatus)">
                      {{ row.inboundStatus || '—' }}
                    </a-tag>
                  </template>
                  <template v-else-if="column.key === 'orderNo'">
                    <a class="link-code" @click.prevent="goPurchaseOrder(row)">{{
                      row.orderNo || '—'
                    }}</a>
                  </template>
                  <template v-else-if="column.key === 'supplier'">
                    {{ row.supplier || row.supplierName || '—' }}
                  </template>
                  <template v-else-if="column.key === 'purchaseItemCount'">
                    {{ purchaseOrderItemCount(row) }}
                  </template>
                  <template v-else-if="column.key === 'purchaseQty'">
                    {{ formatPurchaseQty(purchaseOrderQty(row)) }}
                  </template>
                  <template v-else-if="column.key === 'source'">
                    {{ formatProcurementSource(row) }}
                  </template>
                  <template v-else-if="column.key === 'sourceOrderNo'">
                    {{ formatProcurementSourceOrderNo(row) }}
                  </template>
                  <template v-else>
                    {{ row[column.dataIndex] ?? '—' }}
                  </template>
                </template>
              </a-table>
            </DetailSectionCard>
          </template>

          <template v-else-if="false">
            <DetailSectionCard title="生产计划">
              <a-table
                :columns="planColumns"
                :data-source="relations.productionPlans"
                row-key="id"
                size="small"
                bordered
                :pagination="false"
                :scroll="{ x: planTableScrollX }"
                class="sub-table"
                :locale="{ emptyText: '暂无生产计划（自产订单审核后生成）' }"
              >
                <template #bodyCell="{ column, record: row }">
                  <template v-if="column.key === 'orderStatus'">
                    <a-tag :color="productionPlanStatusColor(row.orderStatus)">
                      {{ row.orderStatus || '—' }}
                    </a-tag>
                  </template>
                  <template v-else-if="column.key === 'scheduleQty'">
                    {{ formatProductionQty(productionPlanScheduleQty(row)) }}
                  </template>
                  <template v-else-if="column.key === 'productQty'">
                    {{ formatProductionQty(row.productQty) }}
                  </template>
                  <template v-else>
                    {{ row[column.dataIndex] ?? '—' }}
                  </template>
                </template>
              </a-table>
            </DetailSectionCard>
            <DetailSectionCard title="生产工单">
              <a-table
                :columns="productionWorkOrderColumns"
                :data-source="relations.workOrders"
                row-key="id"
                size="small"
                bordered
                :pagination="false"
                :scroll="{ x: productionWorkOrderTableScrollX }"
                class="sub-table"
                :locale="{ emptyText: '暂无生产工单' }"
              >
                <template #bodyCell="{ column, record: row }">
                  <template v-if="column.key === 'status'">
                    <a-tag :color="workOrderStatusColor(row.status)">{{ row.status || '—' }}</a-tag>
                  </template>
                  <template v-else-if="column.key === 'code'">
                    <a class="link-code" @click.prevent="goWorkOrderDetail(row)">{{
                      row.code || '—'
                    }}</a>
                  </template>
                  <template v-else-if="column.key === 'progress'">
                    {{ row.progressLabel || row.status || '—' }}
                  </template>
                  <template v-else-if="column.key === 'orderType'">
                    {{ row.orderCategory || row.orderType || '—' }}
                  </template>
                  <template v-else-if="column.key === 'scheduleQty'">
                    {{ formatProductionQty(row.scheduleQty ?? row.planQty) }}
                  </template>
                  <template v-else-if="column.key === 'owner'">
                    {{ row.owner || row.personInCharge || '—' }}
                  </template>
                  <template v-else>
                    {{ productionWorkOrderCell(row, column) }}
                  </template>
                </template>
              </a-table>
            </DetailSectionCard>
            <DetailSectionCard title="总装工单">
              <a-table
                :columns="assemblyWorkOrderColumns"
                :data-source="relations.assemblyWorkOrders"
                row-key="id"
                size="small"
                bordered
                :pagination="false"
                :scroll="{ x: assemblyWorkOrderTableScrollX }"
                :locale="{ emptyText: '暂无总装工单' }"
              >
                <template #bodyCell="{ column, record: row }">
                  <template v-if="column.key === 'status'">
                    <a-tag :color="workOrderStatusColor(row.status)">{{ row.status || '—' }}</a-tag>
                  </template>
                  <template v-else-if="column.key === 'code'">
                    <a class="link-code" @click.prevent="goWorkOrderDetail(row)">{{
                      row.code || '—'
                    }}</a>
                  </template>
                  <template v-else-if="column.key === 'progress'">
                    {{ row.progressLabel || row.status || '—' }}
                  </template>
                  <template v-else-if="column.key === 'orderType'">
                    {{ row.orderCategory || row.orderType || '—' }}
                  </template>
                  <template v-else-if="column.key === 'scheduleQty'">
                    {{ formatProductionQty(row.scheduleQty ?? row.planQty) }}
                  </template>
                  <template v-else-if="column.key === 'owner'">
                    {{ row.owner || row.personInCharge || '—' }}
                  </template>
                  <template v-else>
                    {{ productionWorkOrderCell(row, column) }}
                  </template>
                </template>
              </a-table>
            </DetailSectionCard>
          </template>

          <template v-else-if="activeTab === 'outsourcing'">
            <DetailSectionCard title="外协订单">
              <a-table
                :columns="outsourcingColumns"
                :data-source="relations.outsourcingOrders"
                row-key="id"
                size="small"
                bordered
                :pagination="false"
                :scroll="{ x: outsourcingTableScrollX }"
                :locale="{ emptyText: '暂无外协订单' }"
              >
                <template #bodyCell="{ column, record: row }">
                  <template v-if="column.key === 'status'">
                    <a-tag :color="outsourcingStatusColor(row.status)">{{
                      row.status || '—'
                    }}</a-tag>
                  </template>
                  <template v-else-if="column.key === 'inboundStatus'">
                    <a-tag :color="purchaseInboundStatusColor(row.inboundStatus)">
                      {{ row.inboundStatus || '—' }}
                    </a-tag>
                  </template>
                  <template v-else-if="column.key === 'productName'">
                    {{ row.productName || row.itemName || '—' }}
                  </template>
                  <template v-else-if="column.key === 'specModel'">
                    {{ row.specModel || row.model || '—' }}
                  </template>
                  <template v-else-if="column.key === 'material'">
                    {{ row.material || '—' }}
                  </template>
                  <template v-else-if="column.key === 'drawingNo'">
                    {{ row.drawingNo || '—' }}
                  </template>
                  <template v-else-if="column.key === 'variantAttr'">
                    {{ row.variantAttr || row.variantSummary || '—' }}
                  </template>
                  <template v-else-if="column.key === 'outsourceQty'">
                    {{ formatProductionQty(row.outsourceQty ?? row.qty) }}
                  </template>
                  <template v-else-if="column.key === 'planTime'">
                    {{ row.planTime || row.planCompleteDate || '—' }}
                  </template>
                  <template v-else-if="column.key === 'source'">
                    {{ formatProcurementSource(row) }}
                  </template>
                  <template v-else-if="column.key === 'sourceOrderNo'">
                    {{ formatProcurementSourceOrderNo(row) }}
                  </template>
                  <template v-else>
                    {{ row[column.dataIndex] ?? '—' }}
                  </template>
                </template>
              </a-table>
            </DetailSectionCard>
          </template>

          <template v-else-if="activeTab === 'attachments'">
            <DetailSectionCard title="附件信息">
              <a-table
                v-if="relations.attachments.length"
                :columns="attachmentColumns"
                :data-source="relations.attachments"
                row-key="uid"
                size="small"
                bordered
                :pagination="false"
              >
                <template #bodyCell="{ column, record: file }">
                  <template v-if="column.key === 'action'">
                    <a-button type="link" size="small" @click="previewFile(file)">预览</a-button>
                  </template>
                  <template v-else>
                    {{ file[column.dataIndex] ?? file.name ?? '—' }}
                  </template>
                </template>
              </a-table>
              <a-empty v-else description="暂无附件" />
            </DetailSectionCard>
          </template>

          <template v-else-if="activeTab === 'price-change'">
            <DetailSectionCard title="订单变更履历">
              <SalesPriceChangeHistoryPanel :order="order" />
            </DetailSectionCard>
          </template>

          <template v-else-if="activeTab === 'industrial-label'">
            <DetailSectionCard title="工业标识申请摘要">
              <a-table
                :columns="industrialLabelLineColumns"
                :data-source="industrialLabelRows"
                row-key="id"
                size="small"
                bordered
                :pagination="false"
                :scroll="{ x: 720 }"
                :locale="{ emptyText: '本单暂无工业标识申请' }"
              >
                <template #bodyCell="{ column, record: row }">
                  <template v-if="column.key === 'need'">
                    {{ row.needIndustrialLabel ? '是' : '否' }}
                  </template>
                  <template v-else-if="column.key === 'status'">
                    <a-tag
                      v-if="row.status && row.status !== '—'"
                      :color="industrialLabelStatusColor(row.status)"
                    >
                      {{ row.status }}
                    </a-tag>
                    <span v-else>—</span>
                  </template>
                  <template v-else-if="column.key === 'action'">
                    <a-space v-if="canOperateIndustrialLabel">
                      <a
                        v-if="row.canRetry"
                        class="link-code"
                        @click.prevent="handleRetryIndustrialLabel(row)"
                      >
                        重试
                      </a>
                      <a
                        v-if="row.canSupplement"
                        class="link-code"
                        @click.prevent="openSupplementIndustrialLabel(row)"
                      >
                        补申请
                      </a>
                    </a-space>
                    <span v-else>—</span>
                  </template>
                  <template v-else>
                    {{ row[column.dataIndex] ?? '—' }}
                  </template>
                </template>
              </a-table>
            </DetailSectionCard>

            <DetailSectionCard title="SN / 二维码明细">
              <template #actions>
                <a-button
                  size="small"
                  :disabled="!industrialLabelSnRows.length"
                  @click="exportIndustrialLabelSns"
                >
                  导出
                </a-button>
              </template>
              <a-table
                :columns="industrialLabelSnColumns"
                :data-source="industrialLabelSnRows"
                row-key="id"
                size="small"
                bordered
                :pagination="false"
                :scroll="{ x: 1100 }"
                :locale="{ emptyText: '暂无已申请的工业标识 SN' }"
              >
                <template #bodyCell="{ column, record: row }">
                  <template v-if="column.key === 'labelCode'">
                    <a class="link-code" @click.prevent="openIndustrialLabelQr(row)">
                      {{ row.labelCode }}
                    </a>
                  </template>
                  <template v-else-if="column.key === 'status'">
                    <a-tag :color="row.status === '有效' ? 'success' : 'default'">
                      {{ row.status || '—' }}
                    </a-tag>
                  </template>
                  <template v-else-if="column.key === 'qrStatus'">
                    <a-tag :color="row.qrStatus === '已绑定' ? 'blue' : 'orange'">
                      {{ row.qrStatus || '—' }}
                    </a-tag>
                  </template>
                  <template v-else-if="column.key === 'engraveStatus'">
                    <a-tag :color="row.engraveStatus === '已刻录' ? 'success' : 'orange'">
                      {{ row.engraveStatus || '待刻录' }}
                    </a-tag>
                  </template>
                  <template v-else-if="column.key === 'qrPreview'">
                    <div class="il-qr-thumb" @click="openIndustrialLabelQr(row)">
                      <IndustrialLabelQrMock :size="48" />
                    </div>
                  </template>
                  <template v-else-if="column.key === 'action'">
                    <a-space :size="8">
                      <a
                        v-if="canEditIndustrialSn(row)"
                        class="link-code"
                        @click.prevent="openEditIndustrialSn(row)"
                        >修改SN</a
                      >
                      <a class="link-code" @click.prevent="goLabelDetail(row)">标识管理</a>
                    </a-space>
                  </template>
                  <template v-else>
                    {{ row[column.dataIndex] ?? '—' }}
                  </template>
                </template>
              </a-table>
            </DetailSectionCard>
          </template>

          <template v-else-if="activeTab === 'payment'">
            <a-alert
              v-if="linkedContractNo"
              type="info"
              show-icon
              class="payment-order-alert"
              :message="`本订单已关联合同 ${linkedContractNo}，回款计划在合同侧维护；下方展示挂到本订单的回款流水。`"
            />
            <a-alert
              v-else-if="!canMaintainOrderPayment"
              type="info"
              show-icon
              class="payment-order-alert"
              message="订单审核通过后，未挂合同台账时会按预设回款节点生成订单回款计划。"
            />
            <DetailSectionCard v-if="!linkedContractNo" title="回款节点">
              <template v-if="canMaintainStandalonePayment" #extra>
                <a-button size="small" @click="orderPlanEditOpen = true">编辑回款计划</a-button>
              </template>
              <a-table
                :columns="orderPaymentPlanColumns"
                :data-source="orderPaymentPlan"
                row-key="id"
                size="small"
                bordered
                :pagination="false"
                :scroll="{ x: 1100 }"
              >
                <template #bodyCell="{ column, record: row }">
                  <template v-if="column.key === 'startDate'">
                    <span :class="{ 'muted-empty': !row.startDate }">
                      {{ row.startDate || '待补写' }}
                    </span>
                  </template>
                  <template v-else-if="column.key === 'planAmount'">
                    ¥ {{ formatMoney(row.planAmount) }}
                  </template>
                  <template v-else-if="column.key === 'paid'">
                    {{ Number(row.paid) > 0 ? `¥ ${formatMoney(row.paid)}` : '—' }}
                  </template>
                  <template v-else-if="column.key === 'unpaid'">
                    {{ Number(row.unpaid) > 0 ? `¥ ${formatMoney(row.unpaid)}` : '—' }}
                  </template>
                  <template v-else-if="column.key === 'paymentMethod'">
                    {{ row.paymentMethod || '—' }}
                  </template>
                  <template v-else-if="column.key === 'overdue'">
                    <a-tag v-if="row.overdue" color="error">逾期</a-tag>
                    <span v-else>—</span>
                  </template>
                  <template v-else-if="column.key === 'actions'">
                    <a-space v-if="canMaintainStandalonePayment" :size="8">
                      <a @click="openOrderMaintainNode(row, 'startDate')">维护起算日</a>
                      <a @click="openOrderMaintainNode(row, 'register')">登记回款</a>
                    </a-space>
                    <span v-else class="muted">—</span>
                  </template>
                </template>
                <template #emptyText>
                  <a-empty :image="false" description="暂无回款节点" />
                </template>
              </a-table>
            </DetailSectionCard>

            <DetailSectionCard title="回款流水">
              <a-table
                :columns="orderPaymentLedgerColumns"
                :data-source="orderPaymentLedger"
                row-key="id"
                size="small"
                bordered
                :pagination="false"
                :scroll="{ x: 1100 }"
              >
                <template #bodyCell="{ column, record: row }">
                  <template v-if="column.key === 'amount'">
                    ¥ {{ formatMoney(row.amount) }}
                  </template>
                  <template v-else-if="column.key === 'nodeName'">
                    {{ row.nodeName || '—' }}
                  </template>
                  <template v-else-if="column.key === 'paymentMethod'">
                    {{ row.paymentMethod || '—' }}
                  </template>
                  <template v-else-if="column.key === 'receivedAt'">
                    {{ row.receivedAt || '—' }}
                  </template>
                  <template v-else-if="column.key === 'creator'">
                    {{ row.creator || '—' }}
                  </template>
                  <template v-else-if="column.key === 'createdAt'">
                    {{ row.createdAt || '—' }}
                  </template>
                  <template v-else-if="column.key === 'remark'">
                    {{ row.remark || '—' }}
                  </template>
                </template>
                <template #emptyText>
                  <a-empty :image="false" description="暂无回款流水" />
                </template>
              </a-table>
            </DetailSectionCard>
          </template>

          <template v-else-if="activeTab === 'invoice'">
            <a-alert
              v-if="linkedContractNo"
              type="info"
              show-icon
              class="payment-order-alert"
              :message="`本订单已关联合同 ${linkedContractNo}，开票也可在合同回款中登记；下方展示挂到本订单的开票流水。`"
            />
            <DetailSectionCard title="开票流水">
              <template v-if="canMaintainStandalonePayment" #extra>
                <a-button type="primary" size="small" @click="openOrderInvoiceRegister()">
                  登记开票
                </a-button>
              </template>
              <a-table
                :columns="orderInvoiceLedgerColumns"
                :data-source="orderInvoiceLedger"
                row-key="id"
                size="small"
                bordered
                :pagination="false"
                :scroll="{ x: 1200 }"
              >
                <template #bodyCell="{ column, record: row }">
                  <template v-if="column.key === 'amount'">
                    ¥ {{ formatMoney(row.amount) }}
                  </template>
                  <template v-else-if="column.key === 'nodeName'">
                    {{ row.nodeName || '—' }}
                  </template>
                  <template v-else-if="column.key === 'taxRate'">
                    {{ row.taxRate != null && row.taxRate !== '' ? `${row.taxRate}%` : '—' }}
                  </template>
                  <template v-else-if="column.key === 'taxAmount'">
                    {{
                      row.taxAmount != null && row.taxAmount !== ''
                        ? `¥ ${formatMoney(row.taxAmount)}`
                        : '—'
                    }}
                  </template>
                  <template v-else-if="column.key === 'invoiceNo'">
                    {{ row.invoiceNo || '—' }}
                  </template>
                  <template v-else-if="column.key === 'invoiceDate'">
                    {{ row.invoiceDate || '—' }}
                  </template>
                  <template v-else-if="column.key === 'creator'">
                    {{ row.creator || '—' }}
                  </template>
                  <template v-else-if="column.key === 'createdAt'">
                    {{ row.createdAt || '—' }}
                  </template>
                  <template v-else-if="column.key === 'remark'">
                    {{ row.remark || '—' }}
                  </template>
                </template>
                <template #emptyText>
                  <a-empty :image="false" description="暂无开票流水" />
                </template>
              </a-table>
            </DetailSectionCard>
          </template>

          <template v-else-if="activeTab === 'approval'">
            <SalesApprovalInfoPanel :order="order" :change-groups="priceChangeApprovalGroups" />
          </template>
        </div>
      </template>

      <a-empty v-else-if="!loading" description="未找到该销售订单" />
    </a-spin>

    <SalesPriceChangeModal
      v-model:open="priceChangeOpen"
      :sales-order="priceChangeOrder"
      :pending-change="priceChangePending"
      @done="onPriceChangeDone"
    />
    <SalesOrderPrintModal v-model:open="printModalOpen" :sales-order="order" />
    <PaymentNodeMaintainModal
      v-model:open="orderPaymentMaintainOpen"
      :summary="orderPaymentSummary"
      :node="orderPaymentMaintainNode"
      :mode="orderPaymentMaintainMode"
      @saved="onOrderPaymentMaintained"
    />
    <PaymentInvoiceRegisterModal
      v-model:open="orderInvoiceOpen"
      :summary="orderPaymentSummary"
      :node="orderInvoiceNode"
      prefer-order-tab
      @saved="onOrderPaymentMaintained"
    />
    <SalesOrderPaymentPlanEditModal
      v-model:open="orderPlanEditOpen"
      :order="order"
      :plan-rows="orderPaymentPlan"
      @saved="onOrderPaymentMaintained"
    />
    <a-modal
      v-model:open="supplementLabelOpen"
      title="工业标识补申请"
      ok-text="确认申请"
      cancel-text="取消"
      @ok="confirmSupplementIndustrialLabel"
    >
      <p v-if="supplementLabelLine" style="margin-bottom: 12px">
        {{ supplementLabelLine.productName }}（{{ supplementLabelLine.productCode }}）
      </p>
      <a-form layout="vertical">
        <a-form-item label="申请数量">
          <a-input-number
            v-model:value="supplementLabelQty"
            :min="1"
            :max="supplementLabelMax"
            style="width: 100%"
          />
        </a-form-item>
        <div style="color: rgba(0, 0, 0, 0.45); font-size: 12px">
          默认 = 申请数量 − 已成功数；批次号使用销售单号。
        </div>
      </a-form>
    </a-modal>

    <a-modal
      v-model:open="editSnOpen"
      title="修改 SN 码"
      ok-text="保存"
      cancel-text="取消"
      @ok="confirmEditIndustrialSn"
    >
      <p style="margin-bottom: 12px; color: rgba(0, 0, 0, 0.65)">
        原 SN：{{ editSnRow?.labelCode || '—' }}
      </p>
      <a-form layout="vertical">
        <a-form-item label="新 SN 码" required>
          <a-input
            v-model:value="editSnCode"
            allow-clear
            placeholder="请输入新的 SN 码"
            :maxlength="64"
          />
        </a-form-item>
        <div style="color: rgba(0, 0, 0, 0.45); font-size: 12px">
          修改后将做全局唯一校验；已装牌或已出库的 SN 不可修改。
        </div>
      </a-form>
    </a-modal>

    <a-modal
      v-model:open="industrialQrOpen"
      title="工业标识二维码"
      :footer="null"
      width="420px"
      destroy-on-close
    >
      <div v-if="industrialQrLabel" class="il-qr-modal">
        <div class="il-qr-modal-preview">
          <IndustrialLabelQrMock :size="180" />
        </div>
        <div class="il-qr-modal-meta">
          <div class="il-qr-code">{{ industrialQrLabel.labelCode }}</div>
          <div class="il-qr-row">
            <span class="il-qr-k">产品</span>
            <span>{{ industrialQrLabel.productName || '—' }}</span>
          </div>
          <div class="il-qr-row">
            <span class="il-qr-k">批次号</span>
            <span>{{ industrialQrLabel.batchNo || '—' }}</span>
          </div>
          <div class="il-qr-row">
            <span class="il-qr-k">申请单号</span>
            <span>{{ industrialQrLabel.requestOrderNo || '—' }}</span>
          </div>
          <div class="il-qr-row">
            <span class="il-qr-k">二维码状态</span>
            <a-tag
              :color="industrialQrLabel.qrStatus === '已绑定' ? 'blue' : 'orange'"
              size="small"
            >
              {{ industrialQrLabel.qrStatus || '—' }}
            </a-tag>
          </div>
          <div class="il-qr-row">
            <span class="il-qr-k">刻录状态</span>
            <a-tag
              :color="
                industrialQrLabel.engraveStatus === '已刻录' || industrialQrLabel.nameplateMountedAt
                  ? 'success'
                  : 'orange'
              "
              size="small"
            >
              {{
                industrialQrLabel.engraveStatus === '已刻录' || industrialQrLabel.nameplateMountedAt
                  ? '已刻录'
                  : '待刻录'
              }}
            </a-tag>
          </div>
          <div class="il-qr-hint">演示二维码 · 内容为 SN 码（非真实注册平台）</div>
        </div>
      </div>
    </a-modal>
  </div>
</template>

<script>
export default { name: 'SalesOrderDetailView' }
</script>

<script setup>
import DetailSectionCard from '@/components/DetailSectionCard.vue'
import { formatQty } from '@/utils/numberFormat'
import {
  DEMAND_STATUS_COLOR,
  DEMAND_STATUS_LABEL,
  getDemandStatusForSalesLine,
  listDemandsBySalesOrder,
  listFeedPlansForSalesOrder,
  listOpenDemandIdsBySalesOrder,
  salesDemandPoolState,
} from '@/store/salesDemandPoolStore'
import { feedPlanState } from '@/store/feedPlanStore'
import { normalizeProcurementDocSource } from '@/constants/procurementDocSource'
import { computed, onActivated, ref, watch } from 'vue'
import { contentBasisLabel } from '@/utils/qcBatchWriteback'
import { useRoute, useRouter } from 'vue-router'
import { Modal, message } from 'ant-design-vue'
import { tabStore, useTabs } from '@/composables/useTabs'
import { openCreateTab } from '@/utils/openCreateTab'
import { getSalesOrderById, resolveSalesOrderRelations } from '@/utils/salesOrderDetail'
import { assemblyWorkOrderState } from '@/store/assemblyWorkOrderStore'
import { workOrderState } from '@/store/workOrderStore'
import {
  deleteSalesOrder,
  revokeSalesOrderApproval,
  canEditSalesOrder,
  canApproveSalesOrder,
  canSubmitSalesOrder,
  canResubmitSalesOrder,
  canRevokeSalesOrderApproval,
  submitSalesOrderForApprove,
  withdrawSalesOrder,
  resubmitSalesOrder,
} from '@/store/salesOrderStore'
import { businessRuleState } from '@/store/businessRuleStore'
import {
  canGenerateContractFromSalesOrder,
  getSalesContractByNo,
  listContractsBySourceSalesOrder,
} from '@/store/salesContractStore'
import { CONTRACT_TYPE, PAYMENT_LINK_TYPE } from '@/constants/salesContract'
import {
  buildSalesOrderPaymentPlan,
  buildSalesOrderPaymentSummary,
  listInvoicesForSummary,
  listPaymentsForSummary,
  salesPaymentState,
} from '@/store/salesPaymentStore'
import PaymentNodeMaintainModal from './components/PaymentNodeMaintainModal.vue'
import PaymentInvoiceRegisterModal from './components/PaymentInvoiceRegisterModal.vue'
import SalesOrderPaymentPlanEditModal from './components/SalesOrderPaymentPlanEditModal.vue'
import { findCreatePageByListPath } from '@/config/createPages'
import {
  functionParamState,
  isSalesOrderDiscountEnabled,
  isShipAttachmentDecidedAtOrder,
  isShipAttachmentFeatureEnabled,
} from '@/store/functionParamStore'
import { deliveryTypeLabel, normalizeDeliveryType } from '@/utils/accessoryReship'
import {
  SALES_ORDER_REVOKE_BLOCKED_MESSAGE,
  hasSalesOrderRevokeBlockers,
} from '@/utils/salesOrderRevokeApproval'
import {
  salesOrderStatusColor,
  salesDeliveryStatusColor,
  isSalesOrderApproved,
  normalizeSalesOrderProgressStatus,
  SALES_ORDER_STATUS,
} from '@/utils/salesOrderStatus'
import { resolveSalesOrderOverdueStatus, salesOverdueStatusColor } from '@/utils/salesOrderLineList'
import { buildPriceChangeApprovalGroups } from '@/utils/salesPriceChange'
import SalesPriceChangeModal from './components/SalesPriceChangeModal.vue'
import SalesPriceChangeHistoryPanel from './components/SalesPriceChangeHistoryPanel.vue'
import SalesOrderStockRemindPanel from './components/SalesOrderStockRemindPanel.vue'
import {
  canApplySalesPriceChange,
  getPendingPriceChange,
  getPendingPriceChangeDeliveryBlock,
  listPriceChangesByOrderId,
  resolveSalesOrderDisplayStatus,
  salesPriceChangeState,
} from '@/store/salesPriceChangeStore'
import {
  releaseOrderAllocations,
  shouldShowLiveStockRemind,
  ensureStockTransferDemoMocksForOrder,
} from '@/store/salesStockAllocationStore'
import { formatInventoryQtyCell } from '@/utils/packSpec'
import {
  deliveryStatusColor,
  formatAmountExTax,
  formatOutboundQtyInt,
  formatShipWeight,
} from '@/utils/deliveryOrder'
import {
  flattenOutboundOrdersToIssueLines,
  createOutboundIssueLineColumns,
  getOutboundIssueLineScrollX,
} from '@/utils/outboundIssueLines'
import {
  flattenPurchaseOrderInboundLines,
  createInboundInfoLineColumns,
  getInboundInfoLineScrollX,
} from '@/utils/purchaseOrderInboundLines'
import { getInboundOrdersBySalesOrder, inboundOrderState } from '@/store/inboundOrderStore'
import { resolveLineBusinessType } from '@/utils/salesOrderBusiness'
import { getActiveBomForItem } from '@/store/productBomStore'
import BomVersionInfoSection from '@/components/BomVersionInfoSection.vue'
import SalesOrderBasicInfoSection from './components/SalesOrderBasicInfoSection.vue'
import SalesOrderPrintModal from './components/SalesOrderPrintModal.vue'
import SalesOrderEbomDiffSection from './components/SalesOrderEbomDiffSection.vue'
import SalesOrderShipAccessorySection from './components/SalesOrderShipAccessorySection.vue'
import SalesApprovalInfoPanel from './components/SalesApprovalInfoPanel.vue'
import {
  summarizeLineShipAccessories,
  summarizeUnassignedShipAccessories,
} from '@/utils/salesOrderShipAccessories'
import IndustrialLabelQrMock from './components/IndustrialLabelQrMock.vue'
import { salesOrderDetailLineColumns } from '@/utils/salesOrderLineColumns'
import {
  formatPriceTierOrContentCell,
  SALES_PRICING_MODE_OPTIONS,
} from '@/utils/salesContentPricing'
import { getUser } from '@/utils/auth'
import {
  industrialLabelState,
  listLabelsBySalesOrder,
  retryLabelRequestForSalesLine,
  supplementLabelRequest,
  applyLabelSummaryToSalesLines,
  salesLineIndustrialLabelNeedQty,
  labelHasBlockingLifecycle,
  updateLabelCode,
} from '@/store/industrialLabelStore'
import {
  formatDiscountRatePercent,
  calcOrderAmounts,
  DISCOUNT_STRATEGY_LABELS,
  DISCOUNT_STRATEGIES,
  filterColumnsBySalesOrderDiscount,
} from '@/utils/salesOrderPricing'
import { QuestionCircleOutlined } from '@ant-design/icons-vue'
import { buildSalesOrderEbomRows } from '@/utils/salesOrderBomRows'
import {
  normalizeSalesOrderDetailTab,
  persistSalesOrderDetailTab,
  readSalesOrderDetailTab,
} from '@/utils/salesOrderDetailTab'
import { buildExportFileName, exportRowsToExcel } from '@/utils/excelExport'

const route = useRoute()
const router = useRouter()
const { openTab } = useTabs()

const loading = ref(false)
const order = ref(null)
const priceChangeOpen = ref(false)
const priceChangeOrder = ref(null)
const printModalOpen = ref(false)
const supplementLabelOpen = ref(false)
const supplementLabelLine = ref(null)
const supplementLabelQty = ref(1)
const supplementLabelMax = ref(99)
const industrialQrOpen = ref(false)
const editSnOpen = ref(false)
const editSnRow = ref(null)
const editSnCode = ref('')
const industrialQrLabel = ref(null)

const pendingPriceChange = computed(() => {
  void salesPriceChangeState.orders
  return getPendingPriceChange(order.value?.id)
})
const displayProgressStatus = computed(() => {
  void salesPriceChangeState.orders
  return resolveSalesOrderDisplayStatus(order.value)
})
const displayOverdueStatus = computed(() => resolveSalesOrderOverdueStatus(order.value))
const priceChangePending = computed(() => getPendingPriceChange(priceChangeOrder.value?.id))
const priceChangeRecords = computed(() => {
  void salesPriceChangeState.orders
  return listPriceChangesByOrderId(order.value?.id)
})
const priceChangeCount = computed(() => priceChangeRecords.value.length)
const priceChangeApprovalGroups = computed(() =>
  buildPriceChangeApprovalGroups(priceChangeRecords.value),
)

const paymentTick = ref(0)
const orderPaymentMaintainOpen = ref(false)
const orderPaymentMaintainNode = ref(null)
const orderPaymentMaintainMode = ref('register')
const orderInvoiceOpen = ref(false)
const orderInvoiceNode = ref(null)
const orderPlanEditOpen = ref(false)

const linkedContractNo = computed(() => {
  const no = String(order.value?.contractNo || '').trim()
  if (!no) return ''
  return getSalesContractByNo(no) ? no : ''
})

const canMaintainOrderPayment = computed(() => {
  if (!order.value) return false
  if (!isSalesOrderApproved(order.value)) return false
  const st = normalizeSalesOrderProgressStatus(order.value.progressStatus)
  return st !== SALES_ORDER_STATUS.VOIDED
})

/** 仅未挂合同台账的订单才在本单生成节点并登记 */
const canMaintainStandalonePayment = computed(
  () => canMaintainOrderPayment.value && !linkedContractNo.value,
)

const orderPaymentSummary = computed(() => {
  void salesPaymentState.payments
  void salesPaymentState.plans
  void salesPaymentState.invoices
  void paymentTick.value
  if (!order.value) return null
  if (linkedContractNo.value) {
    return {
      id: `so-pay-linked-${order.value.id || order.value.orderNo}`,
      linkType: PAYMENT_LINK_TYPE.SALES_ORDER,
      contractNo: '',
      salesOrderNo: order.value.orderNo,
      displayNo: order.value.orderNo,
      customerName: order.value.customerName || '',
      planRows: [],
    }
  }
  return buildSalesOrderPaymentSummary(order.value)
})

const orderPaymentPlan = computed(() => {
  void salesPaymentState.payments
  void salesPaymentState.plans
  void paymentTick.value
  if (!order.value || linkedContractNo.value) return []
  return buildSalesOrderPaymentPlan(order.value)
})

const paymentPlanCount = computed(() => orderPaymentPlan.value.length)

const orderPaymentLedger = computed(() => {
  void salesPaymentState.payments
  void paymentTick.value
  return listPaymentsForSummary(orderPaymentSummary.value)
})

const orderInvoiceLedger = computed(() => {
  void salesPaymentState.invoices
  void paymentTick.value
  return listInvoicesForSummary(orderPaymentSummary.value)
})

const invoiceLedgerCount = computed(() => orderInvoiceLedger.value.length)

const orderPaymentPlanColumns = [
  { title: '节点', dataIndex: 'name', width: 90 },
  { title: '计划金额', key: 'planAmount', width: 110, align: 'right' },
  { title: '起算类型', dataIndex: 'termStartType', width: 90 },
  { title: '起算日', key: 'startDate', width: 100 },
  { title: '到期日', dataIndex: 'dueDate', width: 100 },
  { title: '已回', key: 'paid', width: 100, align: 'right' },
  { title: '未回', key: 'unpaid', width: 100, align: 'right' },
  { title: '回款方式', key: 'paymentMethod', width: 90 },
  { title: '逾期', key: 'overdue', width: 70 },
  { title: '操作', key: 'actions', width: 180, fixed: 'right' },
]

const orderPaymentLedgerColumns = [
  { title: '回款单号', dataIndex: 'paymentNo', width: 150 },
  { title: '回款节点', key: 'nodeName', width: 100 },
  { title: '回款金额', key: 'amount', width: 120, align: 'right' },
  { title: '回款方式', key: 'paymentMethod', width: 100 },
  { title: '到账日期', key: 'receivedAt', width: 110 },
  { title: '登记人', key: 'creator', width: 90 },
  { title: '登记时间', key: 'createdAt', width: 140 },
  { title: '备注', key: 'remark', ellipsis: true },
]

const orderInvoiceLedgerColumns = [
  { title: '开票单号', dataIndex: 'invoiceRecordNo', width: 150 },
  { title: '开票节点', key: 'nodeName', width: 100 },
  { title: '开票金额', key: 'amount', width: 120, align: 'right' },
  { title: '税率', key: 'taxRate', width: 80, align: 'right' },
  { title: '税额', key: 'taxAmount', width: 100, align: 'right' },
  { title: '发票号码', key: 'invoiceNo', width: 140 },
  { title: '开票日期', key: 'invoiceDate', width: 110 },
  { title: '登记人', key: 'creator', width: 90 },
  { title: '登记时间', key: 'createdAt', width: 140 },
  { title: '备注', key: 'remark', ellipsis: true },
]

function openOrderMaintainNode(row, mode = 'register') {
  orderPaymentMaintainNode.value = row || null
  orderPaymentMaintainMode.value = mode
  orderPaymentMaintainOpen.value = true
}

function openOrderInvoiceRegister(row) {
  orderInvoiceNode.value =
    row ||
    orderPaymentPlan.value.find((n) => {
      const remain = Math.max(0, (Number(n.planAmount) || 0) - (Number(n.invoiceAmount) || 0))
      return remain > 0
    }) ||
    orderPaymentPlan.value[0] ||
    null
  orderInvoiceOpen.value = true
}

function onOrderPaymentMaintained() {
  paymentTick.value += 1
}

const showLiveStockRemind = computed(() => shouldShowLiveStockRemind(order.value))

function initActiveTab() {
  return readSalesOrderDetailTab(route.params.id, route.query.tab)
}

const activeTab = ref(initActiveTab())

const relations = computed(() => resolveSalesOrderRelations(order.value))

const outboundRows = computed(() =>
  flattenOutboundOrdersToIssueLines(relations.value.outboundOrders || []),
)

const shippingTabCount = computed(
  () => (relations.value.deliveryApplications?.length || 0) + outboundRows.value.length,
)

const showShipAccessoriesTab = computed(() => {
  void functionParamState.params.shipAttachmentDecideStage
  return isShipAttachmentDecidedAtOrder()
})

const shipAccessoryCount = computed(() => (order.value?.shipAccessories || []).length)

function deliveryTypeOf(row) {
  return normalizeDeliveryType(row?.deliveryType || row?.deliveryKind)
}

function lineShipAccessorySummary(line) {
  return summarizeLineShipAccessories(order.value?.shipAccessories, line?.id)
}

const unassignedShipAccessorySummary = computed(() =>
  summarizeUnassignedShipAccessories(order.value?.shipAccessories),
)

const inboundRows = computed(() => {
  void inboundOrderState.orders
  const rel = relations.value
  const orders = getInboundOrdersBySalesOrder(order.value, {
    purchaseOrders: rel.purchaseOrders,
    workOrders: rel.workOrders,
    assemblyWorkOrders: rel.assemblyWorkOrders,
  })
  return flattenPurchaseOrderInboundLines(orders)
})

const orderPricing = computed(() => {
  if (!order.value) {
    return {
      lineListAmountExTax: 0,
      lineAmountExTax: 0,
      lineAmountInTax: 0,
      lineDiscountTotal: 0,
      orderDiscountTotal: 0,
      totalDiscountAmount: 0,
      amountExTax: 0,
      amountInTax: 0,
      discountStrategy: DISCOUNT_STRATEGIES.LINE,
    }
  }
  return calcOrderAmounts(order.value)
})

const hasContentPricing = computed(() =>
  (order.value?.lineItems || []).some((line) => line?.pricingMode === 'content'),
)

function pricingModeLabel(line) {
  const mode = line?.pricingMode
  return SALES_PRICING_MODE_OPTIONS.find((o) => o.value === mode)?.label || '按档次一口价'
}

function priceTierOrContentText(line) {
  const text = formatPriceTierOrContentCell(line)
  return text && text !== '—' ? text : ''
}

const discountStrategyLabel = computed(() => {
  const strategy = order.value?.discountStrategy || DISCOUNT_STRATEGIES.LINE
  return DISCOUNT_STRATEGY_LABELS[strategy] || DISCOUNT_STRATEGY_LABELS[DISCOUNT_STRATEGIES.LINE]
})

const discountStrategyTagColor = computed(() => {
  const strategy = order.value?.discountStrategy || DISCOUNT_STRATEGIES.LINE
  if (strategy === DISCOUNT_STRATEGIES.NONE) return 'default'
  if (strategy === DISCOUNT_STRATEGIES.ORDER) return 'warning'
  if (strategy === DISCOUNT_STRATEGIES.STACK) return 'processing'
  return 'success'
})

const lineDiscountTooltip = '行优惠（合计）= Σ [标准单价(不含税) × 数量 × (1 - 行折扣率)]'

const orderDiscountTooltip =
  '整单优惠合计 = Σ [各行明细折后不含税 × (1 - 整单折扣率)] + 整单减免(元)（减免按行金额占比分摊）'

const lineAmountInTaxTooltip =
  '销售总额（含税）= Σ 各行明细折后含税金额（已含行折扣，未扣整单优惠）'

const lineAmountExTaxTooltip =
  '销售总额（不含税）= Σ 各行明细折后不含税金额（已含行折扣，未扣整单优惠）'

const finalAmountInTaxTooltip = '最终成交额（含税）= Σ 各行折后含税金额（整单折扣已代入各行后求和）'

const finalAmountExTaxTooltip =
  '最终成交额（不含税）= Σ 各行折后不含税金额（整单折扣已代入各行后求和）'

const purchaseTabCount = computed(
  () => relations.value.purchaseRequisitions.length + relations.value.purchaseOrders.length,
)

const demandStatusLabel = DEMAND_STATUS_LABEL
const demandStatusColor = DEMAND_STATUS_COLOR

const salesDemandRows = computed(() => {
  void salesDemandPoolState.demands
  if (!order.value?.id) return []
  return listDemandsBySalesOrder(order.value.id)
})

const openDemandIds = computed(() => {
  void salesDemandPoolState.demands
  if (!order.value?.id) return []
  return listOpenDemandIdsBySalesOrder(order.value.id)
})

const linePlanIncludeStatusMap = computed(() => {
  void salesDemandPoolState.demands
  const map = new Map()
  if (!order.value?.id) return map
  for (const line of order.value.lineItems || []) {
    const st = getDemandStatusForSalesLine(order.value.id, line.id)
    if (st) map.set(line.id, st)
  }
  return map
})

function linePlanIncludeStatus(line) {
  return linePlanIncludeStatusMap.value.get(line?.id) || null
}

function handleParticipateScheduling() {
  const ids = openDemandIds.value
  if (!ids.length) {
    message.warning('本单暂无待排流程需求')
    return
  }
  const path = `/planning/sales-demand-pool?salesOrderId=${encodeURIComponent(order.value.id)}&demandIds=${encodeURIComponent(ids.join(','))}&merge=1`
  openTab('/planning/sales-demand-pool', '销售需求池')
  router.push(path)
}

const linkedFeedPlans = computed(() => {
  void salesDemandPoolState.demands
  void feedPlanState.plans
  if (!order.value?.id) return []
  return listFeedPlansForSalesOrder(order.value.id)
})

const demandPlanTabCount = computed(
  () => salesDemandRows.value.length + linkedFeedPlans.value.length,
)

const demandPoolColumns = [
  { title: '产品编码', dataIndex: 'productCode', key: 'productCode', width: 120 },
  { title: '产品名称', dataIndex: 'productName', key: 'productName', width: 140 },
  { title: '交期', dataIndex: 'deliveryDate', key: 'deliveryDate', width: 110 },
  { title: '需求量', key: 'qty', width: 90, align: 'right' },
  { title: '已纳入', key: 'allocatedQty', width: 90, align: 'right' },
  { title: '待排', key: 'remainingQty', width: 90, align: 'right' },
  { title: '状态', key: 'status', width: 100 },
]

const feedPlanLinkColumns = [
  { title: '计划号', key: 'planNo', width: 140 },
  { title: '计划名称', dataIndex: 'planName', key: 'planName', width: 160 },
  { title: '期间', dataIndex: 'periodLabel', key: 'periodLabel', width: 140 },
  { title: '本单纳入量', key: 'linkedQty', width: 110, align: 'right' },
  { title: '目标投料', key: 'targetQty', width: 110, align: 'right' },
]

const bomChangedLines = computed(() =>
  (order.value?.lineItems || []).filter((line) => line.productId && lineBomVersionHint(line)),
)

const bomChangedCount = computed(() => bomChangedLines.value.length)

const salesOrderEbomRows = computed(() => buildSalesOrderEbomRows(order.value?.lineItems || []))

const ebomColumns = [
  { key: 'index', title: '序号', width: 56, align: 'center', fixed: 'left' },
  { key: 'ebomStatus', title: 'EBOM状态', width: 100, fixed: 'left' },
  {
    key: 'bomName',
    title: 'EBOM名称',
    dataIndex: 'bomName',
    width: 160,
    ellipsis: true,
    fixed: 'left',
  },
  { key: 'bomNo', title: 'EBOM编码', dataIndex: 'bomNo', width: 130, ellipsis: true },
  { key: 'itemName', title: '产品名称', dataIndex: 'itemName', width: 140, ellipsis: true },
  { key: 'initialVersion', title: '初始版本', dataIndex: 'initialVersion', width: 96 },
  { key: 'boundVersion', title: '订单绑定版本', dataIndex: 'boundVersion', width: 120 },
  { key: 'specModel', title: '规格型号', dataIndex: 'specModel', width: 110, ellipsis: true },
  { key: 'material', title: '材质', dataIndex: 'material', width: 88, ellipsis: true },
  { key: 'drawingNo', title: '图号', dataIndex: 'drawingNo', width: 100, ellipsis: true },
  { key: 'levelCount', title: '层级数', dataIndex: 'levelCount', width: 72, align: 'center' },
  { key: 'materialCount', title: '物料数', dataIndex: 'materialCount', width: 72, align: 'center' },
  { key: 'snapshotAt', title: '快照时间', dataIndex: 'snapshotAt', width: 150 },
]

const ebomTableScrollX = computed(() =>
  ebomColumns.reduce((sum, col) => sum + (col.width || 100), 0),
)

const salesDiscountEnabled = computed(() => {
  void functionParamState.params.enableSalesOrderDiscount
  return isSalesOrderDiscountEnabled()
})

const lineColumns = computed(() => {
  void functionParamState.params.shipAttachmentDecideStage
  void functionParamState.params.enableSalesOrderDiscount
  let cols = salesOrderDetailLineColumns
  if (!isShipAttachmentFeatureEnabled()) {
    cols = cols.filter((col) => col.key !== 'shipAccessories')
  }
  return filterColumnsBySalesOrderDiscount(cols, salesDiscountEnabled.value)
})

const lineTableScrollX = computed(() =>
  lineColumns.value.reduce((sum, col) => sum + (col.width || 100), 0),
)

const industrialLabelLineColumns = [
  { key: 'productName', title: '产品名称', dataIndex: 'productName', width: 140, ellipsis: true },
  { key: 'productCode', title: '产品编码', dataIndex: 'productCode', width: 120, ellipsis: true },
  { key: 'need', title: '勾选', width: 64, align: 'center' },
  { key: 'needQty', title: '申请数量', dataIndex: 'needQty', width: 88, align: 'right' },
  { key: 'status', title: '申请状态', width: 100 },
  { key: 'success', title: '成功数', dataIndex: 'success', width: 80, align: 'right' },
  { key: 'fail', title: '失败数', dataIndex: 'fail', width: 80, align: 'right' },
  { key: 'action', title: '操作', width: 120, fixed: 'right' },
]

const industrialLabelSnColumns = [
  { key: 'labelCode', title: 'SN 码', width: 200, fixed: 'left' },
  { key: 'qrPreview', title: '二维码', width: 72, align: 'center' },
  { key: 'productName', title: '产品名称', dataIndex: 'productName', width: 140, ellipsis: true },
  { key: 'productCode', title: '产品编码', dataIndex: 'productCode', width: 120, ellipsis: true },
  { key: 'specModel', title: '规格型号', dataIndex: 'specModel', width: 120, ellipsis: true },
  { key: 'material', title: '材质', dataIndex: 'material', width: 80, ellipsis: true },
  { key: 'requestOrderNo', title: '申请单号', dataIndex: 'requestOrderNo', width: 150 },
  { key: 'status', title: '标识状态', width: 88 },
  { key: 'qrStatus', title: '二维码状态', width: 100 },
  { key: 'engraveStatus', title: '刻录状态', width: 100 },
  { key: 'regTime', title: '注册时间', dataIndex: 'regTime', width: 160 },
  { key: 'action', title: '操作', width: 160, fixed: 'right' },
]

const canOperateIndustrialLabel = computed(() => {
  const st = order.value?.progressStatus
  return st === '进行中' || st === '待发货' || st === '部分发货'
})

const industrialLabelRows = computed(() => {
  void industrialLabelState.labels
  void industrialLabelState.requests
  const o = order.value
  if (!o) return []
  const all = listLabelsBySalesOrder(o.orderNo).filter((l) => l.status !== '作废')
  return (o.lineItems || [])
    .filter((line) => line.needIndustrialLabel)
    .map((line) => {
      const labels = all.filter((l) => l.salesLineId === line.id)
      const needQty = salesLineIndustrialLabelNeedQty(line)
      const success = labels.length
      const fail = Number(line.industrialLabelFailCount) || 0
      let status = line.industrialLabelStatus || '—'
      if (line.needIndustrialLabel) {
        if (needQty <= 0) status = '—'
        else if (success >= needQty) status = '成功'
        else if (success > 0) status = '部分成功'
        else if (fail > 0) status = '失败'
        else status = '待申请'
      }
      const canSupplement = status === '失败' || status === '部分成功'
      return {
        id: line.id,
        line,
        productName: line.productName,
        productCode: line.productCode,
        needIndustrialLabel: Boolean(line.needIndustrialLabel),
        needQty,
        status,
        success,
        fail,
        labels,
        canRetry: Boolean(line.needIndustrialLabel) && needQty > success && fail > 0,
        canSupplement,
      }
    })
})

const industrialLabelSnRows = computed(() => {
  void industrialLabelState.labels
  const o = order.value
  if (!o?.orderNo) return []
  const lineMap = Object.fromEntries((o.lineItems || []).map((l) => [l.id, l]))
  return listLabelsBySalesOrder(o.orderNo).map((lbl) => {
    const line = lineMap[lbl.salesLineId] || {}
    const engraved = Boolean(lbl.nameplateMountedAt || lbl.engraveStatus === '已刻录')
    return {
      ...lbl,
      salesOrderNo: o.orderNo,
      customerName: o.customerName || '',
      specModel: lbl.specModel || line.specModel || '',
      material: lbl.material || line.material || '',
      productName: lbl.productName || line.productName || '',
      productCode: lbl.productCode || line.productCode || '',
      engraveStatus: engraved ? '已刻录' : '待刻录',
    }
  })
})

const industrialLabelSnCount = computed(() => industrialLabelSnRows.value.length)

const industrialLabelSnExportFields = [
  { title: '销售单号', getValue: (row) => row.salesOrderNo || '' },
  { title: '客户名称', getValue: (row) => row.customerName || '' },
  { title: 'SN 码', getValue: (row) => row.labelCode || '' },
  { title: '产品名称', getValue: (row) => row.productName || '' },
  { title: '产品编码', getValue: (row) => row.productCode || '' },
  { title: '规格型号', getValue: (row) => row.specModel || '' },
  { title: '材质', getValue: (row) => row.material || '' },
  { title: '申请单号', getValue: (row) => row.requestOrderNo || '' },
  { title: '标识状态', getValue: (row) => row.status || '' },
  { title: '二维码状态', getValue: (row) => row.qrStatus || '' },
  { title: '刻录状态', getValue: (row) => row.engraveStatus || '待刻录' },
  { title: '注册时间', getValue: (row) => row.regTime || '' },
]

function exportIndustrialLabelSns() {
  const rows = industrialLabelSnRows.value
  if (!rows.length) {
    message.warning('暂无可导出的 SN')
    return
  }
  const orderNo = order.value?.orderNo || '销售订单'
  exportRowsToExcel({
    rows,
    fields: industrialLabelSnExportFields,
    fileName: buildExportFileName(`工业标识SN_${orderNo}`),
    sheetName: 'SN明细',
  })
  message.success(`已导出 ${rows.length} 条 SN，可发给车间刻铭牌`)
}

function industrialLabelStatusColor(status) {
  if (status === '成功') return 'success'
  if (status === '部分成功') return 'warning'
  if (status === '失败') return 'error'
  if (status === '待申请') return 'processing'
  return 'default'
}

function openIndustrialLabelQr(lbl) {
  industrialQrLabel.value = lbl
  industrialQrOpen.value = true
}

function goLabelDetail(lbl) {
  const path = '/industrial-id/label-management'
  openTab(path, '标识管理')
  router.push({
    path,
    query: { labelCode: lbl.labelCode, batchNo: lbl.batchNo || '' },
  })
}

function canEditIndustrialSn(row) {
  if (!canOperateIndustrialLabel.value) return false
  if (!row || row.status === '作废') return false
  return !labelHasBlockingLifecycle(row)
}

function openEditIndustrialSn(row) {
  editSnRow.value = row
  editSnCode.value = row?.labelCode || ''
  editSnOpen.value = true
}

function confirmEditIndustrialSn() {
  if (!editSnRow.value) {
    editSnOpen.value = false
    return
  }
  const user = getUser()
  const res = updateLabelCode(editSnRow.value.id, editSnCode.value, {
    operator: user?.displayName || user?.name || '当前用户',
  })
  if (!res.ok) {
    message.warning(res.message)
    return Promise.reject()
  }
  message.success(res.message)
  editSnOpen.value = false
}

function handleRetryIndustrialLabel(row) {
  if (!order.value || !row?.line) return
  const res = retryLabelRequestForSalesLine(order.value, row.line)
  applyLabelSummaryToSalesLines(order.value, [
    {
      salesLineId: row.line.id,
      successCount: res.labels?.length || 0,
      failCount: res.ok ? 0 : 1,
    },
  ])
  if (res.ok) message.success(res.message)
  else message.warning(res.message)
  reloadOrder()
}

function openSupplementIndustrialLabel(row) {
  if (!order.value || !row?.line) return
  const needQty = salesLineIndustrialLabelNeedQty(row.line)
  const active = listLabelsBySalesOrder(order.value.orderNo).filter(
    (l) => l.salesLineId === row.line.id && l.status !== '作废',
  )
  const gap = Math.max(1, needQty - active.length)
  const salesQty = Math.floor(Number(row.line.salesQty ?? row.line.qty) || 0)
  supplementLabelLine.value = row.line
  supplementLabelMax.value = Math.max(gap, salesQty || gap)
  supplementLabelQty.value = gap
  supplementLabelOpen.value = true
}

function confirmSupplementIndustrialLabel() {
  if (!order.value || !supplementLabelLine.value) {
    supplementLabelOpen.value = false
    return
  }
  const res = supplementLabelRequest(
    order.value,
    supplementLabelLine.value,
    supplementLabelQty.value,
  )
  applyLabelSummaryToSalesLines(order.value, [
    {
      salesLineId: supplementLabelLine.value.id,
      successCount: res.request?.successCount || 0,
      failCount: res.request?.failCount || 0,
    },
  ])
  if (res.request?.orderNo) {
    supplementLabelLine.value.industrialLabelRequestNo = res.request.orderNo
  }
  supplementLabelOpen.value = false
  if (res.ok) message.success(res.message)
  else message.warning(res.message)
  reloadOrder()
}

function lineBomVersionHint(line) {
  const active = getActiveBomForItem('product', line.productId)
  return Boolean(active?.version && line.bomVersion && active.version !== line.bomVersion)
}

function lineActiveVersion(line) {
  return getActiveBomForItem('product', line.productId)?.version || ''
}

const moneyColumnKeys = new Set([
  'lineDiscountAmount',
  'unitPriceExTax',
  'unitPriceInTax',
  'totalPriceExTax',
  'totalPriceInTax',
])

function isMoneyColumn(key) {
  return moneyColumnKeys.has(key)
}

function formatMoneyCell(line, column) {
  const val = line[column.dataIndex]
  if (val === undefined || val === null || val === '') return '—'
  // 单价按智能小数；金额类仍保留 2 位
  if (column.key === 'unitPriceExTax' || column.key === 'unitPriceInTax') {
    return `￥${formatQty(val)}`
  }
  return `￥${formatMoney(val)}`
}

const deliveryColumns = [
  { title: '发货状态', key: 'deliveryStatus', width: 96, fixed: 'left' },
  { title: '发货单号', key: 'deliveryCode', width: 140, fixed: 'left' },
  { title: '申请发货数量', key: 'applyShipQty', width: 110, align: 'right' },
  { title: '实际出库数量', key: 'actualOutboundQty', width: 110, align: 'right' },
  { title: '发货重量', key: 'shipWeight', width: 96, align: 'right' },
  { title: '发货总金额（不含税）', key: 'totalAmountExTax', width: 140, align: 'right' },
  { title: '交货方式', dataIndex: 'shipmentMethod', width: 88 },
  { title: '物流单号', dataIndex: 'logisticsNo', width: 130, ellipsis: true },
  { title: '客户联系人', dataIndex: 'contactPerson', width: 100 },
  { title: '联系方式', dataIndex: 'contactPhone', width: 120 },
  { title: '交货地址', dataIndex: 'deliveryAddress', width: 180, ellipsis: true },
  { title: '司机姓名', dataIndex: 'driverName', width: 90 },
  { title: '司机联系方式', dataIndex: 'driverPhone', width: 120 },
  { title: '车牌号', dataIndex: 'plateNo', width: 100 },
]

const deliveryTableScrollX = computed(() =>
  deliveryColumns.reduce((sum, col) => sum + (col.width || 100), 0),
)

const outboundColumns = computed(() => {
  void businessRuleState.rules.basisCalcMode
  return createOutboundIssueLineColumns()
})
const outboundTableScrollX = computed(() => getOutboundIssueLineScrollX(outboundColumns.value))

const inboundLineColumns = createInboundInfoLineColumns({
  productName: true,
  showInboundWarehouse: true,
})
const inboundTableScrollX = getInboundInfoLineScrollX(inboundLineColumns)

const purchaseReqColumns = [
  { title: '状态', key: 'docStatus', width: 90, fixed: 'left' },
  { title: '申请单号', key: 'reqNo', width: 160, fixed: 'left' },
  { title: '计划项数', key: 'planItemCount', width: 88, align: 'right' },
  { title: '计划数量', key: 'plannedQty', width: 100, align: 'right' },
  { title: '期望到货时间', dataIndex: 'estimatedArrivalDate', width: 120 },
  { title: '预入仓库', dataIndex: 'receivingWarehouse', width: 100, ellipsis: true },
  { title: '来源', key: 'source', width: 100, ellipsis: true },
  { title: '来源单号', key: 'sourceOrderNo', width: 140, ellipsis: true },
  { title: '创建人', dataIndex: 'creator', width: 88 },
  { title: '创建时间', dataIndex: 'createdAt', width: 150 },
]

const purchaseReqTableScrollX = computed(() =>
  purchaseReqColumns.reduce((sum, col) => sum + (col.width || 100), 0),
)

const purchaseOrderColumns = [
  { title: '状态', key: 'status', width: 90, fixed: 'left' },
  { title: '入库状态', key: 'inboundStatus', width: 96, fixed: 'left' },
  { title: '采购单号', key: 'orderNo', width: 140 },
  { title: '供应商', key: 'supplier', width: 140, ellipsis: true },
  { title: '采购项数', key: 'purchaseItemCount', width: 88, align: 'right' },
  { title: '采购数量', key: 'purchaseQty', width: 100, align: 'right' },
  { title: '交货日期', dataIndex: 'deliveryDate', width: 110 },
  { title: '采购员', dataIndex: 'purchaser', width: 88 },
  { title: '来源', key: 'source', width: 100, ellipsis: true },
  { title: '来源单号', key: 'sourceOrderNo', width: 140, ellipsis: true },
  { title: '创建人', dataIndex: 'creator', width: 88 },
  { title: '创建日期', dataIndex: 'documentDate', width: 110 },
]

const purchaseOrderTableScrollX = computed(() =>
  purchaseOrderColumns.reduce((sum, col) => sum + (col.width || 100), 0),
)

function purchaseReqPlanItemCount(row) {
  return (row.lineItems || []).length
}

function purchaseOrderItemCount(row) {
  return (row.lineItems || []).length
}

function purchaseOrderQty(row) {
  if (row?.totalQty != null && row.totalQty !== '') return Number(row.totalQty) || 0
  return (row.lineItems || []).reduce((s, l) => s + (Number(l.purchaseQty) || 0), 0)
}

function formatPurchaseQty(val) {
  return formatQty(val)
}

function formatProcurementSource(row) {
  const raw = row?.source || row?.orderSource || ''
  return normalizeProcurementDocSource(raw) || '—'
}

function formatProcurementSourceOrderNo(row) {
  return row?.sourceOrderNo || row?.sourceWorkOrderNo || row?.salesOrderNo || row?.reqNo || '—'
}

function purchaseReqStatusColor(status) {
  const map = {
    待处理: 'processing',
    处理中: 'warning',
    处理完成: 'success',
    已作废: 'default',
  }
  return map[status] || 'default'
}

function purchaseOrderStatusColor(status) {
  const map = {
    待审核: 'default',
    进行中: 'processing',
    已拒绝: 'error',
    已完成: 'success',
    已作废: 'default',
  }
  return map[status] || 'default'
}

function purchaseInboundStatusColor(status) {
  const map = { 待入库: 'default', 部分入库: 'warning', 已入库: 'success' }
  return map[status] || 'default'
}

const planColumns = [
  { title: '状态', key: 'orderStatus', width: 96, fixed: 'left' },
  { title: '计划单号', dataIndex: 'orderNo', width: 140, fixed: 'left' },
  { title: '产品数量', key: 'productQty', width: 96, align: 'right' },
  { title: '排产数量', key: 'scheduleQty', width: 96, align: 'right' },
]

const planTableScrollX = computed(() =>
  planColumns.reduce((sum, col) => sum + (col.width || 100), 0),
)

const productionWorkOrderSharedColumns = [
  { title: '状态', key: 'status', width: 88, fixed: 'left' },
  { title: '进度', key: 'progress', width: 88 },
  { title: '工单编号', key: 'code', dataIndex: 'code', width: 150, ellipsis: true, fixed: 'left' },
  { title: '工单名称', dataIndex: 'name', width: 160, ellipsis: true },
  { title: '工单类型', key: 'orderType', width: 96 },
  { title: '产品名称', dataIndex: 'productName', width: 130, ellipsis: true },
  { title: '规格型号', dataIndex: 'specModel', width: 110, ellipsis: true },
  { title: '材质', dataIndex: 'material', width: 88, ellipsis: true },
  { title: '图号', dataIndex: 'drawingNo', width: 100, ellipsis: true },
  { title: '排产数量', key: 'scheduleQty', width: 96, align: 'right' },
  { title: '工作中心', dataIndex: 'workCenter', width: 100, ellipsis: true },
  { title: '创建人', key: 'owner', width: 88 },
  { title: '工艺路线', dataIndex: 'processRouteName', width: 120, ellipsis: true },
]

const productionWorkOrderColumns = [
  ...productionWorkOrderSharedColumns,
  { title: '创建日期', dataIndex: 'createdAt', width: 110 },
]

const assemblyWorkOrderColumns = [...productionWorkOrderSharedColumns]

const productionWorkOrderTableScrollX = computed(() =>
  productionWorkOrderColumns.reduce((sum, col) => sum + (col.width || 100), 0),
)

const assemblyWorkOrderTableScrollX = computed(() =>
  assemblyWorkOrderColumns.reduce((sum, col) => sum + (col.width || 100), 0),
)

function productionPlanScheduleQty(plan) {
  const items = plan?.workItems || []
  if (!items.length) return plan?.scheduleQty
  return items.reduce((sum, item) => sum + (Number(item.planQty) || 0), 0)
}

function formatProductionQty(val) {
  return formatQty(val)
}

function productionPlanStatusColor(status) {
  const text = String(status || '')
  if (text.includes('完成')) return 'success'
  if (text.includes('执行') || text.includes('生产')) return 'processing'
  if (text.includes('部分')) return 'warning'
  return 'default'
}

function workOrderStatusColor(status) {
  const map = {
    待下发: 'warning',
    已下发: 'processing',
    执行中: 'blue',
    完成: 'success',
    暂停: 'default',
    终止: 'error',
  }
  return map[status] || 'default'
}

function productionWorkOrderCell(row, column) {
  if (column.dataIndex === 'specModel') {
    return row.specModel || row.model || '—'
  }
  const val = row[column.dataIndex]
  return val !== undefined && val !== null && val !== '' ? val : '—'
}

const outsourcingColumns = [
  { title: '状态', key: 'status', width: 88, fixed: 'left' },
  { title: '入库状态', key: 'inboundStatus', width: 96, fixed: 'left' },
  { title: '外协单号', dataIndex: 'orderNo', width: 140, fixed: 'left' },
  { title: '产品名称', key: 'productName', width: 130, ellipsis: true },
  { title: '规格型号', key: 'specModel', width: 110, ellipsis: true },
  { title: '材质', key: 'material', width: 88, ellipsis: true },
  { title: '图号', key: 'drawingNo', width: 100, ellipsis: true },
  { title: '变体属性', key: 'variantAttr', width: 140, ellipsis: true },
  { title: '供应商', dataIndex: 'supplierName', width: 140, ellipsis: true },
  { title: '外协数量', key: 'outsourceQty', width: 96, align: 'right' },
  { title: '计划时间', key: 'planTime', width: 110 },
  { title: '来源', key: 'source', width: 100, ellipsis: true },
  { title: '来源单号', key: 'sourceOrderNo', width: 140, ellipsis: true },
  { title: '创建人', dataIndex: 'creator', width: 88 },
  { title: '创建时间', dataIndex: 'createdAt', width: 150 },
]

const outsourcingTableScrollX = computed(() =>
  outsourcingColumns.reduce((sum, col) => sum + (col.width || 100), 0),
)

function outsourcingStatusColor(status) {
  const map = {
    待下达: 'default',
    进行中: 'processing',
    已完成: 'success',
    已关闭: 'default',
  }
  return map[status] || 'default'
}

const attachmentColumns = [
  { title: '范围', dataIndex: 'scope', width: 160, ellipsis: true },
  { title: '文件名', dataIndex: 'name', ellipsis: true },
  { title: '类型', dataIndex: 'type', width: 100 },
  { title: '上传时间', dataIndex: 'uploadedAt', width: 150 },
  { title: '操作', key: 'action', width: 80 },
]

function loadOrder() {
  const id = route.params.id
  loading.value = true
  order.value = getSalesOrderById(id)
  loading.value = false
  if (order.value) {
    const tab = tabStore.tabs.find((t) => t.path === route.path)
    if (tab) tab.title = `销售订单 ${order.value.orderNo}`
  }
}

function syncTabToRoute(tab) {
  const normalized = normalizeSalesOrderDetailTab(tab)
  persistSalesOrderDetailTab(route.params.id, normalized)
  const current = route.query.tab
  const queryTab = normalized === 'overview' ? undefined : normalized
  if ((current || undefined) === queryTab) return
  const query = { ...route.query }
  if (queryTab) query.tab = queryTab
  else delete query.tab
  router.replace({ path: route.path, query })
}

function restoreActiveTab() {
  if (route.query.tab) {
    const next = normalizeSalesOrderDetailTab(route.query.tab)
    if (activeTab.value !== next) activeTab.value = next
    return
  }
  const stored = readSalesOrderDetailTab(route.params.id)
  if (stored !== 'overview') {
    if (activeTab.value !== stored) activeTab.value = stored
    return
  }
  if (activeTab.value !== 'overview') {
    persistSalesOrderDetailTab(route.params.id, activeTab.value)
  }
}

watch(
  () => route.query.tab,
  (tab) => {
    if (tab) {
      const next = normalizeSalesOrderDetailTab(tab)
      if (activeTab.value !== next) activeTab.value = next
      return
    }
    restoreActiveTab()
  },
)

watch(
  () => route.params.id,
  () => {
    restoreActiveTab()
  },
)

watch(activeTab, (tab) => {
  syncTabToRoute(tab)
})

onActivated(() => {
  restoreActiveTab()
})

watch(() => route.params.id, loadOrder, { immediate: true })

function formatMoney(val) {
  return Number(val || 0).toFixed(2)
}

function displayCell(line, column) {
  const val = line[column.dataIndex]
  return val !== undefined && val !== null && val !== '' ? val : '—'
}

function previewFile(file) {
  message.info(`预览：${file.name || '附件'}`)
}

function openPrint() {
  printModalOpen.value = true
}

function reloadOrder() {
  order.value = getSalesOrderById(route.params.id)
  if (order.value) ensureStockTransferDemoMocksForOrder(order.value)
}

function openApprovePage() {
  if (!order.value) return
  const path = `/sales/orders/${order.value.id}/approve`
  openTab(path, `审核销售订单 ${order.value.orderNo || ''}`.trim())
  router.push({ name: 'sales-orders-approve', params: { id: order.value.id } })
}

const canGenerateContractBtn = computed(() => {
  if (!order.value) return false
  if (canRevokeSalesOrderApproval(order.value)) return false
  return canGenerateContractFromSalesOrder(order.value).ok
})

function handleGenerateContract() {
  if (!order.value) return
  const guard = canGenerateContractFromSalesOrder(order.value)
  if (!guard.ok) {
    message.warning(guard.message)
    return
  }
  const existing = listContractsBySourceSalesOrder(order.value.id)
  const go = () => {
    const page = findCreatePageByListPath('/contracts')
    if (!page) return
    openCreateTab(router, openTab, {
      path: page.newPath,
      title: `生成合同 ${order.value.orderNo || ''}`.trim(),
      query: {
        type: CONTRACT_TYPE.STANDARD,
        fromOrderId: order.value.id,
      },
    })
  }
  if (existing.length) {
    Modal.confirm({
      title: '已有关联合同',
      content: `该订单已生成过合同（${existing.map((c) => c.contractNo || c.status).join('、')}），是否继续新建？`,
      okText: '继续新建',
      onOk: go,
    })
    return
  }
  go()
}

function handleSubmit() {
  if (!order.value) return
  doSubmitForApprove()
}

function doSubmitForApprove() {
  const res = submitSalesOrderForApprove(order.value.id)
  if (res.ok) {
    message.success(res.message)
    reloadOrder()
  } else {
    message.warning(res.message)
  }
}

function handleResubmit() {
  if (!order.value) return
  const res = resubmitSalesOrder(order.value.id)
  if (res.ok) {
    message.success(res.message)
    reloadOrder()
  } else {
    message.warning(res.message)
  }
}

function handleWithdraw() {
  if (!order.value) return
  const res = withdrawSalesOrder(order.value.id)
  if (res.ok) {
    message.success(res.message)
    reloadOrder()
  } else {
    message.warning(res.message)
  }
}

function handleEdit() {
  if (!order.value || !canEditSalesOrder(order.value)) {
    message.warning('当前状态不可编辑')
    return
  }
  openCreateTab(router, openTab, {
    path: `/sales/orders/${order.value.id}/edit`,
    title: `编辑销售订单 ${order.value.orderNo || ''}`.trim(),
  })
}

function handleDelete() {
  if (!order.value || !canEditSalesOrder(order.value)) {
    message.warning('当前状态不可删除')
    return
  }
  Modal.confirm({
    title: '确认删除',
    content: `确定删除销售订单「${order.value.orderNo}」吗？`,
    okType: 'danger',
    onOk: () => {
      deleteSalesOrder(order.value.id)
      message.success('已删除')
      handleBack()
    },
  })
}

function handleRevokeApprove() {
  if (!order.value) return
  if (hasSalesOrderRevokeBlockers(order.value)) {
    Modal.warning({
      title: '无法反审',
      content: SALES_ORDER_REVOKE_BLOCKED_MESSAGE,
      okText: '知道了',
    })
    return
  }
  Modal.confirm({
    content: '确认反审该销售订单？反审后将恢复为待审核。',
    okText: '是',
    cancelText: '否',
    onOk: () => {
      const res = revokeSalesOrderApproval(order.value.id)
      if (res.ok) {
        message.success(res.message)
        reloadOrder()
      } else if (res.blocked) {
        Modal.warning({ title: '无法反审', content: res.message, okText: '知道了' })
      } else {
        message.warning(res.message)
      }
    },
  })
}

function handleApplyDelivery() {
  if (!order.value) return
  const block = getPendingPriceChangeDeliveryBlock(order.value.id)
  if (block) {
    message.warning(block)
    return
  }
  openCreateTab(router, openTab, {
    path: '/sales/delivery/new',
    title: `新增发货单 ${order.value.orderNo || ''}`.trim(),
    query: { salesOrderId: order.value.id },
  })
}

function handlePriceChange() {
  if (!order.value) return
  if (!canApplySalesPriceChange(order.value)) {
    message.warning('仅「进行中」的销售订单可申请订单变更')
    return
  }
  priceChangeOrder.value = order.value
  priceChangeOpen.value = true
}

function onPriceChangeDone() {
  priceChangeOrder.value = null
  reloadOrder()
}

function handleComplete() {
  if (!order.value) return
  Modal.confirm({
    content: '确认将该销售订单标记为已完成？',
    okText: '是',
    cancelText: '否',
    onOk: () => {
      order.value.progressStatus = '已完成'
      message.success('订单已完成')
      reloadOrder()
    },
  })
}

function handleTerminate() {
  if (!order.value) return
  Modal.confirm({
    title: '确认作废',
    content: `确定作废销售订单「${order.value.orderNo}」吗？`,
    okType: 'danger',
    onOk: () => {
      order.value.progressStatus = '已作废'
      releaseOrderAllocations(order.value.id)
      message.success('订单已作废')
      reloadOrder()
    },
  })
}

function handleBack() {
  router.push('/sales/orders')
}

function goFeedPlanDetail(row) {
  if (!row?.id) return
  const path = `/planning/production-plan/${row.id}`
  openTab(path, row.planNo || '生产计划详情')
  router.push(path)
}

function goPurchaseReq(id) {
  const path = `/procurement/purchase-req/${id}`
  openTab(path, '采购申请详情')
  router.push(path)
}

function goPurchaseOrder(row) {
  if (!row?.id) return
  const path = `/procurement/purchase-orders/${row.id}`
  openTab(path, `采购订单 ${row.orderNo}`)
  router.push({ name: 'procurement-purchase-orders-detail', params: { id: row.id } })
}

function goOutboundDetail(row) {
  const id = row?.outboundId || row?.id
  if (!id) return
  const path = `/inventory/outbound/${id}`
  openTab(path, row.outboundOrderNo || row.docNo || '出库单详情')
  router.push({ name: 'inventory-outbound-detail', params: { id } })
}

function goInboundDetail(row) {
  const id = row?.orderId
  if (!id) return
  const path = `/inventory/inbound/${id}`
  openTab(path, row.docNo ? `入库单 ${row.docNo}` : '入库单详情')
  router.push({ name: 'inventory-inbound-detail', params: { id } })
}

function goDeliveryDetail(row) {
  if (!row.deliveryOrderId) return
  const path = `/sales/delivery/${row.deliveryOrderId}`
  openTab(path, `发货单 ${row.deliveryCode}`)
  router.push({ name: 'sales-delivery-detail', params: { id: row.deliveryOrderId } })
}

function goWorkOrderDetail(row) {
  if (!row?.code) return
  const code = String(row.code)
  const inAssembly = assemblyWorkOrderState.orders.some((o) => o.id === row.id || o.code === code)
  const inProduction = workOrderState.orders.some((o) => o.id === row.id || o.code === code)
  if (!inAssembly && !inProduction) {
    message.info('未找到关联工单')
    return
  }
  const basePath = inAssembly ? '/production/assembly-work-orders' : '/production/work-orders'
  const path = `${basePath}?code=${encodeURIComponent(code)}`
  openTab(path, `工单 ${code}`)
  router.push({ path: basePath, query: { code } })
}
</script>

<style lang="less" scoped>
.delivery-kind-tag {
  margin-left: 6px;
  vertical-align: middle;
}

.link-code {
  color: #307068;
  cursor: pointer;
}

.sales-order-detail-page {
  margin: -12px;
  padding: 12px;
  height: calc(100vh - 112px);
  max-height: calc(100vh - 112px);
  min-height: 0;
  background: var(--page-bg, #f0f2f5);
  display: flex;
  flex-direction: column;
  overflow: hidden;

  :deep(.ant-spin-nested-loading),
  :deep(.ant-spin-container) {
    flex: 1;
    min-height: 0;
    height: 100%;
    display: flex;
    flex-direction: column;
  }
}

.detail-sticky-bar {
  flex-shrink: 0;
  position: sticky;
  top: 0;
  z-index: 30;
  background: var(--page-bg, #f0f2f5);
}

.page-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  height: 48px;
  min-height: 48px;
  padding: 0 16px;
  box-sizing: border-box;
  background: #fff;
  border-bottom: 1px solid #f0f0f0;
}

.header-left {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.order-no {
  font-size: 16px;
  font-weight: 600;
  color: rgba(0, 0, 0, 0.88);
}

.detail-sticky-bar .detail-tabs-wrap {
  flex-shrink: 0;
}

.tab-body {
  flex: 1;
  min-height: 0;
  padding: 8px 12px 16px;
  overflow: auto;
}

.pending-price-alert {
  margin-bottom: 8px;
}

.section-card {
  background: #fff;
  border-radius: 6px;
  padding: 12px;
  margin-bottom: 8px;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.05);
}

.section-title {
  font-weight: 600;
  font-size: 14px;
  margin-bottom: 8px;
}

.section-title-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 8px;
}

.section-title-row .section-title {
  margin-bottom: 0;
}

.price-summary-header .section-title {
  margin-bottom: 0;
}

.price-summary-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 14px;
  flex-wrap: wrap;
}

.discount-strategy-row {
  display: flex;
  align-items: center;
  gap: 8px;

  .strategy-label {
    font-size: 13px;
    color: rgba(0, 0, 0, 0.65);
  }
}

.discount-strategy-tag {
  margin: 0;
  font-size: 13px;
}

.price-summary-divider {
  margin: 4px 0 14px;
}

.discount-reason-row {
  margin-top: 12px;
  padding-top: 10px;
  border-top: 1px dashed #f0f0f0;
  font-size: 13px;

  .reason-label {
    color: rgba(0, 0, 0, 0.45);
    margin-right: 8px;
  }

  .reason-text {
    color: rgba(0, 0, 0, 0.88);
  }
}

.price-summary-item {
  .price-label {
    display: flex;
    align-items: center;
    gap: 4px;
    font-size: 12px;
    color: rgba(0, 0, 0, 0.45);
    margin-bottom: 4px;
  }

  .label-tip-icon {
    font-size: 12px;
    color: rgba(0, 0, 0, 0.35);
    cursor: help;
  }

  .price-value {
    font-size: 14px;
    font-weight: 500;
    color: rgba(0, 0, 0, 0.88);

    &.discount {
      color: #cf1322;
    }

    &.price-value-final {
      font-size: 16px;
      font-weight: 600;
      color: #307068;
    }
  }
}

.section-hint {
  margin: -4px 0 10px;
  font-size: 12px;
  color: rgba(0, 0, 0, 0.45);
  line-height: 1.5;
}

.ship-acc-link {
  color: #307068;
  cursor: pointer;
}

.bom-line-head {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  margin-bottom: 10px;
}

.bom-product-block {
  margin-bottom: 20px;
  padding-bottom: 16px;
  border-bottom: 1px dashed #f0f0f0;

  &:last-child {
    margin-bottom: 0;
    padding-bottom: 0;
    border-bottom: none;
  }
}

.bom-product-name {
  font-size: 13px;
  font-weight: 600;
  color: #262626;
}

.bom-product-code {
  font-size: 12px;
  color: rgba(0, 0, 0, 0.45);
}

.sub-table {
  margin-bottom: 12px;
}

.history-item {
  padding: 8px 0;
  border-bottom: 1px solid #f0f0f0;

  &:last-child {
    border-bottom: none;
  }
}

.history-head {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.history-user {
  font-weight: 500;
}

.history-role {
  font-size: 12px;
  color: #8c8c8c;
}

.price-change-approval-group {
  margin-bottom: 16px;

  &:last-child {
    margin-bottom: 0;
  }
}

.group-head {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 8px;
}

.group-no {
  font-weight: 600;
  color: rgba(0, 0, 0, 0.88);
}

.history-time {
  margin-left: auto;
  font-size: 12px;
  color: #8c8c8c;
}

.history-opinion {
  margin-top: 6px;
  color: rgba(0, 0, 0, 0.65);
  font-size: 13px;
}

.il-qr-thumb {
  display: inline-flex;
  cursor: pointer;
  line-height: 0;
}

.il-qr-modal {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 16px;
  padding: 8px 0 4px;
}

.il-qr-modal-preview {
  padding: 12px;
  background: #fafafa;
  border: 1px solid #f0f0f0;
  border-radius: 8px;
}

.il-qr-modal-meta {
  width: 100%;
}

.il-qr-code {
  margin-bottom: 12px;
  font-size: 15px;
  font-weight: 600;
  color: rgba(0, 0, 0, 0.88);
  word-break: break-all;
  text-align: center;
}

.il-qr-row {
  display: flex;
  gap: 8px;
  margin-bottom: 8px;
  font-size: 13px;
  color: rgba(0, 0, 0, 0.88);
}

.il-qr-k {
  flex: 0 0 72px;
  color: rgba(0, 0, 0, 0.45);
}

.il-qr-hint {
  margin-top: 8px;
  font-size: 12px;
  color: rgba(0, 0, 0, 0.45);
  text-align: center;
}

.cancelled-tag {
  margin-left: 6px;
}

:deep(.line-cancelled) {
  color: rgba(0, 0, 0, 0.45);
}

.payment-order-alert {
  margin-bottom: 12px;
}

.muted-empty {
  color: #fa8c16;
}

.muted {
  color: rgba(0, 0, 0, 0.25);
}
</style>
