<template>
  <div class="sales-order-page">
    <!-- 筛选区 -->
    <div class="filter-card">
      <a-form :model="filters" layout="inline" class="filter-form horizontal-form">
        <ListFilterBar
          :field-count="visibleFilterCount"
          show-filter-setting
          search-text="搜索"
          reset-text="清空"
          @search="handleSearch"
          @reset="handleReset"
          @open-filter-setting="openFilterSetting"
        >
          <ListFilterFields :keys="visibleFilterKeys">
            <template #orderNo>
              <a-form-item label="销售单号">
                <a-input
                  v-model:value="filters.orderNo"
                  allow-clear
                  placeholder="请输入"
                  size="small"
                />
              </a-form-item>
            </template>
            <template #contractNo>
              <a-form-item label="合同编号">
                <a-input
                  v-model:value="filters.contractNo"
                  allow-clear
                  placeholder="请输入"
                  size="small"
                />
              </a-form-item>
            </template>
            <template #customerName>
              <a-form-item label="客户名称">
                <a-select
                  v-model:value="filters.customerName"
                  allow-clear
                  placeholder="请选择"
                  size="small"
                  :options="customerOpts"
                />
              </a-form-item>
            </template>
            <template #productName>
              <a-form-item label="产品名称">
                <a-input
                  v-model:value="filters.productName"
                  allow-clear
                  placeholder="请输入"
                  size="small"
                />
              </a-form-item>
            </template>
            <template #productCode>
              <a-form-item label="产品编码">
                <a-input
                  v-model:value="filters.productCode"
                  allow-clear
                  placeholder="请输入"
                  size="small"
                />
              </a-form-item>
            </template>
            <template #specModel>
              <a-form-item label="规格型号">
                <a-input
                  v-model:value="filters.specModel"
                  allow-clear
                  placeholder="请输入"
                  size="small"
                />
              </a-form-item>
            </template>
            <template #material>
              <a-form-item label="材质">
                <a-input
                  v-model:value="filters.material"
                  allow-clear
                  placeholder="请输入"
                  size="small"
                />
              </a-form-item>
            </template>
            <template #orderSource>
              <a-form-item label="订单来源">
                <a-select
                  v-model:value="filters.orderSource"
                  allow-clear
                  placeholder="请选择"
                  size="small"
                  :options="orderSourceOpts"
                />
              </a-form-item>
            </template>
            <template #salesperson>
              <a-form-item label="业务员">
                <a-select
                  v-model:value="filters.salesperson"
                  allow-clear
                  placeholder="请选择"
                  size="small"
                  show-search
                  :options="salespersonOpts"
                />
              </a-form-item>
            </template>
            <template #progressStatus>
              <a-form-item label="状态">
                <a-select
                  v-model:value="filters.progressStatus"
                  allow-clear
                  placeholder="请选择"
                  size="small"
                  :options="progressStatusOpts"
                />
              </a-form-item>
            </template>
            <template #deliveryStatus>
              <a-form-item label="发货状态">
                <a-select
                  v-model:value="filters.deliveryStatus"
                  allow-clear
                  placeholder="请选择"
                  size="small"
                  :options="deliveryStatusOpts"
                />
              </a-form-item>
            </template>
            <template #overdueStatus>
              <a-form-item label="逾期状态">
                <a-select
                  v-model:value="filters.overdueStatus"
                  allow-clear
                  placeholder="请选择"
                  size="small"
                  :options="overdueStatusOpts"
                />
              </a-form-item>
            </template>
            <template #documentDateRange>
              <a-form-item label="单据日期">
                <a-range-picker
                  v-model:value="filters.documentDateRange"
                  size="small"
                  style="width: 100%"
                />
              </a-form-item>
            </template>
          </ListFilterFields>
        </ListFilterBar>
      </a-form>
      <ListFilterSettingModal
        v-model:open="filterSettingOpen"
        :settings="filterSettings"
        :default-settings="defaultFilterSettings"
        @apply="applyFilterSettings"
      />
    </div>

    <!-- 操作栏 -->
    <div class="toolbar-row">
      <a-space wrap :size="8">
        <a-button type="primary" size="small" @click="openCreate">
          <PlusOutlined />
          新增
        </a-button>
        <a-button size="small" @click="openToolbarApprove">
          <CheckOutlined />
          审核
        </a-button>
        <a-button size="small" @click="handleRevokeApprove">
          <RollbackOutlined />
          反审
        </a-button>
        <a-button size="small" @click="openToolbarPriceChange">订单变更</a-button>
        <a-button size="small" @click="openDeliveryModal">
          <FileTextOutlined />
          申请发货
        </a-button>
        <a-dropdown>
          <a-button size="small">
            批量打印
            <DownOutlined />
          </a-button>
          <template #overlay>
            <a-menu @click="onPrintMenuClick">
              <a-menu-item key="打印销售单">打印销售订单明细</a-menu-item>
            </a-menu>
          </template>
        </a-dropdown>
        <a-dropdown>
          <a-button size="small">
            更多
            <DownOutlined />
          </a-button>
          <template #overlay>
            <a-menu @click="onMoreMenuClick">
              <a-menu-item key="完成">完成</a-menu-item>
              <a-menu-item key="终止">终止</a-menu-item>
              <a-menu-item key="需求计算">需求计算</a-menu-item>
              <a-menu-item key="预设订单回款节点">预设订单回款节点</a-menu-item>
            </a-menu>
          </template>
        </a-dropdown>
      </a-space>
      <a-space :size="8" class="toolbar-icons">
        <a-radio-group v-model:value="listViewMode" size="small" button-style="solid">
          <a-radio-button value="order">单据视图</a-radio-button>
          <a-radio-button value="line">明细视图</a-radio-button>
        </a-radio-group>
        <a-popover
          v-model:open="defaultViewPopoverOpen"
          trigger="click"
          placement="bottomRight"
          overlay-class-name="sales-order-default-view-popover"
        >
          <template #title>默认视图设置</template>
          <template #content>
            <div class="default-view-setting">
              <div class="default-view-hint">下次进入本页时默认展示：</div>
              <a-radio-group
                :value="defaultListViewMode"
                size="small"
                @change="onDefaultListViewChange"
              >
                <a-radio value="order">单据视图</a-radio>
                <a-radio value="line">明细视图</a-radio>
              </a-radio-group>
            </div>
          </template>
          <a-tooltip :title="defaultViewPopoverOpen ? '' : '设置默认视图'">
            <a-button
              type="text"
              size="small"
              class="default-view-pin-btn"
              :class="{ 'is-pinned': defaultListViewMode === listViewMode }"
            >
              <PushpinOutlined />
            </a-button>
          </a-tooltip>
        </a-popover>
        <a-tooltip title="刷新">
          <a-button type="text" size="small" @click="handleSearch">
            <ReloadOutlined />
          </a-button>
        </a-tooltip>
        <TableColumnSettingButton @click="activeColumnDrawerOpen = true" />
      </a-space>
    </div>

    <!-- 汇总条 -->
    <a-alert type="info" show-icon class="summary-bar" :banner="false">
      <template #message>
        <span v-if="listViewMode === 'order'">
          当前表格已选择 <strong>{{ selectedRowKeys.length }}</strong> 项
          <a-button type="link" size="small" @click="selectedRowKeys = []">清空</a-button>
          共计 {{ filteredOrders.length }} 条数据，总计销售数量：{{
            summary.totalQty
          }}，总计销售金额含税：￥{{ summary.amountInTax.toFixed(2) }}元，不含税：￥{{
            summary.amountExTax.toFixed(2)
          }}元。
        </span>
        <span v-else>
          当前表格已选择 <strong>{{ selectedOrderIds.length }}</strong> 张订单（含
          {{ selectedRowKeys.length }} 条明细）
          <a-button type="link" size="small" @click="selectedRowKeys = []">清空</a-button>
          共计 {{ filteredLineRows.length }} 条明细，销售数量合计：{{
            formatQty(lineSummary.salesQty)
          }}，发货数量合计（已出/已发）：{{
            formatSalesShipQtyPair(lineSummary.outboundQty, lineSummary.appliedQty)
          }}。
        </span>
      </template>
    </a-alert>

    <!-- 单据视图 -->
    <div v-if="listViewMode === 'order'" class="table-card">
      <a-table
        :columns="displayColumns"
        :data-source="pagedOrders"
        row-key="id"
        size="small"
        bordered
        :scroll="{ x: tableScrollX }"
        :pagination="false"
        :row-selection="rowSelection"
      >
        <template #headerCell="{ column }">
          <template v-if="column.key === 'totalIssuedQty'">
            <span class="th-nowrap">
              发货数量
              <a-tooltip :title="SALES_SHIP_QTY_TOOLTIP">
                <QuestionCircleOutlined class="th-tip-icon" />
              </a-tooltip>
            </span>
          </template>
          <template v-else>{{ column.title }}</template>
        </template>
        <template #bodyCell="{ column, record, index }">
          <template v-if="column.key === 'index'">
            {{ (pagination.current - 1) * pagination.pageSize + index + 1 }}
          </template>
          <template v-else-if="column.key === 'orderNo'">
            <a class="link-code" @click="openDetail(record)">{{ record.orderNo }}</a>
          </template>
          <template v-else-if="column.key === 'progressStatus'">
            <a-tag :color="salesOrderStatusColor(resolveDisplayStatus(record))">{{
              resolveDisplayStatus(record)
            }}</a-tag>
          </template>
          <template v-else-if="column.key === 'deliveryStatus'">
            <a-space :size="4" wrap>
              <a-tag :color="salesDeliveryStatusColor(record.deliveryStatus)">{{
                record.deliveryStatus || '未发货'
              }}</a-tag>
              <a-tag :color="salesOutboundStatusColor(resolveOrderOutboundStatus(record))">{{
                resolveOrderOutboundStatus(record)
              }}</a-tag>
            </a-space>
          </template>
          <template v-else-if="column.key === 'overdueStatus'">
            <a-tag :color="salesOverdueStatusColor(resolveOrderOverdueStatus(record))">{{
              resolveOrderOverdueStatus(record)
            }}</a-tag>
          </template>
          <template v-else-if="column.key === 'totalQty'">
            {{ formatQty(record.totalQty) }}
          </template>
          <template v-else-if="column.key === 'totalIssuedQty'">
            {{ formatOrderShipQtyPair(record) }}
          </template>
          <template v-else-if="column.key === 'lineAmountInTax'">
            ￥{{ formatOrderMoney(resolveOrderAmounts(record).lineAmountInTax) }}
          </template>
          <template v-else-if="column.key === 'lineAmountExTax'">
            ￥{{ formatOrderMoney(resolveOrderAmounts(record).lineAmountExTax) }}
          </template>
          <template v-else-if="column.key === 'discountStrategy'">
            {{ formatDiscountStrategy(record.discountStrategy) }}
          </template>
          <template v-else-if="column.key === 'totalDiscountAmount'">
            <span
              v-if="Number(resolveOrderAmounts(record).totalDiscountAmount) > 0"
              class="discount-amount"
            >
              -￥{{ formatOrderMoney(resolveOrderAmounts(record).totalDiscountAmount) }}
            </span>
            <span v-else>—</span>
          </template>
          <template v-else-if="column.key === 'amountInTax'">
            ￥{{ formatOrderMoney(resolveOrderAmounts(record).amountInTax) }}
          </template>
          <template v-else-if="column.key === 'amountExTax'">
            ￥{{ formatOrderMoney(resolveOrderAmounts(record).amountExTax) }}
          </template>
          <template v-else-if="column.key === 'createdAt'">
            {{ formatDateTime(record.createdAt) }}
          </template>
          <template v-else-if="column.key === 'approvedAt'">
            {{ formatDateTime(record.approvedAt) }}
          </template>
          <template v-else-if="column.key === 'updatedAt'">
            {{ formatDateTime(record.updatedAt || record.createdAt) }}
          </template>
          <template v-else-if="column.key === 'updater'">
            {{ record.updater || record.creator || '—' }}
          </template>
          <template v-else-if="column.key === 'urgency'">
            {{ record.urgency }}
          </template>
          <template v-else-if="column.key === 'inventoryStatus'">
            <a-tag :color="inventoryStatusColor(resolveInventoryStatus(record))">
              {{ resolveInventoryStatus(record) }}
            </a-tag>
          </template>
          <template v-else-if="column.key === 'action'">
            <template v-if="hasRowActions(record)">
              <a-space :size="0" wrap>
                <template v-if="canSubmitSalesOrder(record)">
                  <a-button type="link" size="small" @click="openEditModal(record)">编辑</a-button>
                  <a-button type="link" size="small" @click="handleRowSubmit(record)"
                    >提交审核</a-button
                  >
                  <a-button type="link" size="small" danger @click="confirmDelete(record)"
                    >删除</a-button
                  >
                </template>
                <template v-else-if="canWithdrawSalesOrder(record) || canApproveSalesOrder(record)">
                  <a-button
                    v-if="canApproveSalesOrder(record)"
                    type="link"
                    size="small"
                    @click="openApproveForOrder(record)"
                  >
                    审核
                  </a-button>
                  <a-button
                    v-if="canWithdrawSalesOrder(record)"
                    type="link"
                    size="small"
                    @click="handleRowWithdraw(record)"
                  >
                    撤回
                  </a-button>
                </template>
                <template v-else-if="canResubmitSalesOrder(record)">
                  <a-button type="link" size="small" @click="openEditModal(record)">编辑</a-button>
                  <a-button type="link" size="small" @click="handleRowResubmit(record)"
                    >再次提交</a-button
                  >
                </template>
                <template v-else-if="isInProgressSalesOrder(record)">
                  <a-button
                    v-if="!getPendingPriceChange(record.id)"
                    type="link"
                    size="small"
                    @click="openDeliveryForOrder(record)"
                  >
                    发货
                  </a-button>
                </template>
              </a-space>
            </template>
            <span v-else class="action-disabled">-</span>
          </template>
        </template>
      </a-table>

      <div class="table-pagination">
        <a-pagination
          v-model:current="pagination.current"
          v-model:page-size="pagination.pageSize"
          :total="filteredOrders.length"
          size="small"
          show-size-changer
          :page-size-options="['10', '20', '50', '100']"
          :show-total="(t) => `共 ${t} 条`"
          show-quick-jumper
        />
      </div>
    </div>

    <!-- 明细视图 -->
    <div v-else class="table-card">
      <a-table
        :columns="mergedLineDisplayColumns"
        :data-source="pagedLineRows"
        row-key="id"
        size="small"
        bordered
        :scroll="{ x: lineTableScrollX }"
        :pagination="false"
        :row-selection="rowSelection"
      >
        <template #headerCell="{ column }">
          <template v-if="column.key === 'shippedQty'">
            <span class="th-nowrap">
              发货数量
              <a-tooltip :title="SALES_SHIP_QTY_TOOLTIP">
                <QuestionCircleOutlined class="th-tip-icon" />
              </a-tooltip>
            </span>
          </template>
          <template v-else>{{ column.title }}</template>
        </template>
        <template #bodyCell="{ column, record, index }">
          <template v-if="column.key === 'index'">
            {{ (pagination.current - 1) * pagination.pageSize + index + 1 }}
          </template>
          <template v-else-if="column.key === 'orderNo'">
            <a class="link-code" @click="openDetailFromLine(record)">{{ record.orderNo }}</a>
          </template>
          <template v-else-if="column.key === 'progressStatus'">
            <a-tag
              :color="salesOrderStatusColor(record.displayProgressStatus || record.progressStatus)"
              >{{ record.displayProgressStatus || record.progressStatus }}</a-tag
            >
          </template>
          <template v-else-if="column.key === 'lineDeliveryStatus'">
            <a-space :size="4" wrap>
              <a-tag :color="salesDeliveryStatusColor(record.lineDeliveryStatus)">{{
                record.lineDeliveryStatus || '未发货'
              }}</a-tag>
              <a-tag :color="salesOutboundStatusColor(record.lineOutboundStatus)">{{
                record.lineOutboundStatus || '未出库'
              }}</a-tag>
            </a-space>
          </template>
          <template v-else-if="column.key === 'overdueStatus'">
            <a-tag :color="salesOverdueStatusColor(record.overdueStatus)">{{
              record.overdueStatus || '未逾期'
            }}</a-tag>
          </template>
          <template v-else-if="column.key === 'productName'">
            <span>{{ record.productName || '—' }}</span>
            <a-tag v-if="record.cancelled" color="default" style="margin-left: 4px">已取消</a-tag>
          </template>
          <template v-else-if="column.key === 'pricingMode'">
            <a-tag
              :color="
                record.pricingMode === 'content'
                  ? 'purple'
                  : record.pricingMode === 'manual'
                    ? 'blue'
                    : 'default'
              "
            >
              {{ pricingModeLabel(record) }}
            </a-tag>
          </template>
          <template v-else-if="column.key === 'priceTierContent'">
            <span :title="priceTierOrContentText(record) || undefined">{{
              priceTierOrContentText(record) || '—'
            }}</span>
          </template>
          <template v-else-if="column.key === 'salesQty'">
            {{ formatQtyWithUnit(record.salesQty, record.unit) }}
          </template>
          <template v-else-if="column.key === 'packSpec'">
            {{ record.packSpecText || record.packSpecName || '散装' }}
          </template>
          <template v-else-if="column.key === 'shippedQty'">
            {{ formatSalesShipQtyPair(record.outboundQty, record.appliedQty) }}
          </template>
          <template v-else-if="column.key === 'unitPriceInTax'">
            {{ formatMoney(record.unitPriceInTax) }}
          </template>
          <template v-else-if="column.key === 'unitPriceExTax'">
            {{ formatMoney(record.unitPriceExTax) }}
          </template>
          <template v-else-if="column.key === 'taxRate'">
            {{ formatTaxRate(record.taxRate) }}
          </template>
          <template v-else-if="column.key === 'lineDiscountRate'">
            {{
              record.lineDiscountRate == null || record.lineDiscountRate === ''
                ? '—'
                : formatDiscountRatePercent(record.lineDiscountRate)
            }}
          </template>
          <template v-else-if="column.key === 'lineDiscountAmount'">
            <span v-if="Number(record.lineDiscountAmount) > 0" class="discount-amount">
              -￥{{ formatMoney(record.lineDiscountAmount) }}
            </span>
            <span v-else>{{ formatMoney(record.lineDiscountAmount) }}</span>
          </template>
          <template v-else-if="column.key === 'totalPriceInTax'">
            {{ formatMoney(record.totalPriceInTax) }}
          </template>
          <template v-else-if="column.key === 'totalPriceExTax'">
            {{ formatMoney(record.totalPriceExTax) }}
          </template>
          <template v-else-if="column.key === 'lineAmountInTax'">
            ￥{{ formatOrderMoney(record.lineAmountInTax) }}
          </template>
          <template v-else-if="column.key === 'lineAmountExTax'">
            ￥{{ formatOrderMoney(record.lineAmountExTax) }}
          </template>
          <template v-else-if="column.key === 'discountStrategy'">
            {{ formatDiscountStrategy(record.discountStrategy) }}
          </template>
          <template v-else-if="column.key === 'totalDiscountAmount'">
            <span v-if="Number(record.totalDiscountAmount) > 0" class="discount-amount">
              -￥{{ formatOrderMoney(record.totalDiscountAmount) }}
            </span>
            <span v-else>—</span>
          </template>
          <template v-else-if="column.key === 'amountInTax'">
            ￥{{ formatOrderMoney(record.amountInTax) }}
          </template>
          <template v-else-if="column.key === 'amountExTax'">
            ￥{{ formatOrderMoney(record.amountExTax) }}
          </template>
          <template v-else-if="column.key === 'inventoryStatus'">
            <a-tag
              :color="
                inventoryStatusColor(
                  resolveInventoryStatus(lineOrderCache(record) || { id: record.orderId }),
                )
              "
            >
              {{
                resolveInventoryStatus(lineOrderCache(record) || { id: record.orderId }) ||
                record.inventoryStatus ||
                '—'
              }}
            </a-tag>
          </template>
          <template v-else-if="column.key === 'createdAt'">
            {{ formatDateTime(record.createdAt) }}
          </template>
          <template v-else-if="column.key === 'approvedAt'">
            {{ formatDateTime(record.approvedAt) }}
          </template>
          <template v-else-if="column.key === 'updatedAt'">
            {{ formatDateTime(record.updatedAt || record.createdAt) }}
          </template>
          <template v-else-if="column.key === 'updater'">
            {{ record.updater || record.creator || '—' }}
          </template>
          <template v-else-if="column.key === 'specModel'">
            {{ record.specModel || '—' }}
          </template>
          <template v-else-if="column.key === 'material'">
            {{ record.material || '—' }}
          </template>
          <template v-else-if="column.key === 'variantAttr'">
            {{ record.variantSummary || '—' }}
          </template>
          <template v-else-if="column.key === 'deliveryDate'">
            {{ record.deliveryDate || '—' }}
          </template>
          <template v-else-if="column.key === 'action'">
            <template v-if="lineOrderCache(record) && hasRowActions(lineOrderCache(record))">
              <a-space :size="0" wrap>
                <template v-if="canSubmitSalesOrder(lineOrderCache(record))">
                  <a-button type="link" size="small" @click="openEditModal(lineOrderCache(record))"
                    >编辑</a-button
                  >
                  <a-button
                    type="link"
                    size="small"
                    @click="handleRowSubmit(lineOrderCache(record))"
                    >提交审核</a-button
                  >
                  <a-button
                    type="link"
                    size="small"
                    danger
                    @click="confirmDelete(lineOrderCache(record))"
                    >删除</a-button
                  >
                </template>
                <template
                  v-else-if="
                    canWithdrawSalesOrder(lineOrderCache(record)) ||
                    canApproveSalesOrder(lineOrderCache(record))
                  "
                >
                  <a-button
                    v-if="canApproveSalesOrder(lineOrderCache(record))"
                    type="link"
                    size="small"
                    @click="openApproveForOrder(lineOrderCache(record))"
                  >
                    审核
                  </a-button>
                  <a-button
                    v-if="canWithdrawSalesOrder(lineOrderCache(record))"
                    type="link"
                    size="small"
                    @click="handleRowWithdraw(lineOrderCache(record))"
                  >
                    撤回
                  </a-button>
                </template>
                <template v-else-if="canResubmitSalesOrder(lineOrderCache(record))">
                  <a-button type="link" size="small" @click="openEditModal(lineOrderCache(record))"
                    >编辑</a-button
                  >
                  <a-button
                    type="link"
                    size="small"
                    @click="handleRowResubmit(lineOrderCache(record))"
                    >再次提交</a-button
                  >
                </template>
                <template v-else-if="isInProgressSalesOrder(lineOrderCache(record))">
                  <a-button
                    v-if="!getPendingPriceChange(lineOrderCache(record).id)"
                    type="link"
                    size="small"
                    @click="openDeliveryForOrder(lineOrderCache(record))"
                  >
                    发货
                  </a-button>
                </template>
              </a-space>
            </template>
            <span v-else class="action-disabled">-</span>
          </template>
        </template>
      </a-table>

      <div class="table-pagination">
        <a-pagination
          v-model:current="pagination.current"
          v-model:page-size="pagination.pageSize"
          :total="filteredLineRows.length"
          size="small"
          show-size-changer
          :page-size-options="['10', '20', '50', '100']"
          :show-total="(t) => `共 ${t} 条`"
          show-quick-jumper
        />
      </div>
    </div>

    <SalesPriceChangeModal
      v-model:open="priceChangeOpen"
      :sales-order="priceChangeOrder"
      :pending-change="priceChangePending"
      @done="onPriceChangeDone"
    />

    <SalesOrderPrintModal v-model:open="printModalOpen" :sales-orders="printOrders" />
    <SalesOrderPaymentNodePresetModal v-model:open="orderPaymentPresetOpen" />

    <TableColumnSettingDrawer
      v-if="listViewMode === 'order'"
      v-model:open="columnDrawerOpen"
      v-model:settings="columnSettings"
      :default-settings="defaultColumnSettings"
    />
    <TableColumnSettingDrawer
      v-else
      v-model:open="lineColumnDrawerOpen"
      v-model:settings="lineColumnSettings"
      :default-settings="defaultLineColumnSettings"
    />

    <ExportExcelModal
      v-model:open="exportModalOpen"
      v-model:settings="exportFieldSettings"
      :default-settings="defaultExportFieldSettings"
      :filtered-count="filteredOrders.length"
      :selected-count="selectedOrderIds.length"
      @export="doExport"
    />
  </div>
</template>

<script>
export default { name: 'SalesOrderView' }
</script>

<script setup>
import { computed, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { Modal, message } from 'ant-design-vue'
import dayjs from 'dayjs'
import { useTabs } from '@/composables/useTabs'
import {
  PlusOutlined,
  ReloadOutlined,
  DownOutlined,
  CheckOutlined,
  FileTextOutlined,
  RollbackOutlined,
  PushpinOutlined,
  QuestionCircleOutlined,
} from '@ant-design/icons-vue'
import { filterSalesOrders } from '@/mock/salesOrders'
import {
  buildOrderInventoryStatus,
  salesStockAllocationState,
} from '@/store/salesStockAllocationStore'
import {
  salesOrderState,
  deleteSalesOrder,
  revokeSalesOrderApproval,
  canEditSalesOrder,
  canApproveSalesOrder,
  canRevokeSalesOrderApproval,
  canSubmitSalesOrder,
  canWithdrawSalesOrder,
  canResubmitSalesOrder,
  submitSalesOrderForApprove,
  withdrawSalesOrder,
  resubmitSalesOrder,
} from '@/store/salesOrderStore'
import {
  customerOptions,
  orderSourceOptions,
  deliveryStatusOptions,
  overdueStatusOptions,
  salespersonOptions,
  progressStatusOptions,
} from '@/mock/salesOrderOptions'
import SalesPriceChangeModal from './components/SalesPriceChangeModal.vue'
import SalesOrderPrintModal from './components/SalesOrderPrintModal.vue'
import SalesOrderPaymentNodePresetModal from './components/SalesOrderPaymentNodePresetModal.vue'
import ListFilterBar from '@/components/ListFilterBar.vue'
import ListFilterFields from '@/components/ListFilterFields.vue'
import ListFilterSettingModal from '@/components/ListFilterSettingModal.vue'
import TableColumnSettingDrawer from '@/components/TableColumnSettingDrawer.vue'
import TableColumnSettingButton from '@/components/TableColumnSettingButton.vue'
import ExportExcelModal from '@/components/ExportExcelModal.vue'
import { useTableColumnSettings } from '@/composables/useTableColumnSettings'
import { useListFilterSettings } from '@/composables/useListFilterSettings'
import { useListExport } from '@/composables/useListExport'
import { salesOrderExportFields } from '@/utils/exportFields/salesOrderExport'
import {
  DISCOUNT_STRATEGY_LABELS,
  calcOrderAmounts,
  filterColumnsBySalesOrderDiscount,
  formatDiscountRatePercent,
} from '@/utils/salesOrderPricing'
import { functionParamState, isSalesOrderDiscountEnabled } from '@/store/functionParamStore'
import { openCreateTab } from '@/utils/openCreateTab'
import { findCreatePageByListPath } from '@/config/createPages'
import {
  SALES_ORDER_REVOKE_BLOCKED_MESSAGE,
  hasSalesOrderRevokeBlockers,
} from '@/utils/salesOrderRevokeApproval'
import {
  canApplySalesPriceChange,
  getPendingPriceChange,
  getPendingPriceChangeDeliveryBlock,
  resolveSalesOrderDisplayStatus,
  salesPriceChangeState,
} from '@/store/salesPriceChangeStore'
import {
  normalizeSalesOrderProgressStatus,
  salesDeliveryStatusColor,
  salesOrderStatusColor,
  SALES_ORDER_STATUS,
} from '@/utils/salesOrderStatus'
import {
  buildSalesOrderLineRowSpans,
  compareSalesOrderLinesDefault,
  filterSalesOrderLines,
  flattenSalesOrderLines,
  formatSalesShipQtyPair,
  resolveSalesOrderOutboundStatus,
  resolveSalesOrderOverdueStatus,
  resolveSalesOrderShipQtys,
  salesOutboundStatusColor,
  salesOverdueStatusColor,
  SALES_LINE_ORDER_MERGE_KEYS,
  SALES_SHIP_QTY_TOOLTIP,
} from '@/utils/salesOrderLineList'
import {
  SALES_PRICING_MODE_OPTIONS,
  PRICE_TIER_CONTENT_COLUMN_TITLE,
  formatPriceTierOrContentCell,
} from '@/utils/salesContentPricing'
import { formatQty, formatQtyWithUnit, formatTaxRate } from '@/utils/numberFormat'

const route = useRoute()
const router = useRouter()
const { openTab } = useTabs()

const LIST_VIEW_STORAGE_KEY = 'i_doms_sales_order_list_view_default'

function normalizeListViewMode(mode) {
  if (mode === 'order' || mode === 'line') return mode
  return 'line'
}

function loadDefaultListViewMode() {
  try {
    const raw = localStorage.getItem(LIST_VIEW_STORAGE_KEY)
    if (raw === 'order' || raw === 'line') return raw
  } catch {
    /* ignore */
  }
  return 'line'
}

const defaultListViewMode = ref(loadDefaultListViewMode())
const listViewMode = ref(defaultListViewMode.value)
const defaultViewPopoverOpen = ref(false)
const filters = reactive({
  orderNo: '',
  contractNo: '',
  customerName: undefined,
  productName: '',
  productCode: '',
  specModel: '',
  material: '',
  orderSource: undefined,
  salesperson: undefined,
  progressStatus: undefined,
  deliveryStatus: undefined,
  overdueStatus: undefined,
  documentDateRange: null,
})

const filterFieldDefs = [
  { key: 'orderNo', label: '销售单号', clearTo: '' },
  { key: 'contractNo', label: '合同编号', clearTo: '' },
  { key: 'customerName', label: '客户名称', clearTo: undefined },
  { key: 'productName', label: '产品名称', clearTo: '' },
  { key: 'productCode', label: '产品编码', clearTo: '' },
  { key: 'specModel', label: '规格型号', clearTo: '' },
  { key: 'material', label: '材质', clearTo: '' },
  { key: 'orderSource', label: '订单来源', clearTo: undefined },
  { key: 'salesperson', label: '业务员', clearTo: undefined },
  { key: 'progressStatus', label: '状态', clearTo: undefined },
  { key: 'deliveryStatus', label: '发货状态', clearTo: undefined },
  { key: 'overdueStatus', label: '逾期状态', clearTo: undefined },
  { key: 'documentDateRange', label: '单据日期', clearTo: null },
]

const {
  filterSettings,
  filterSettingOpen,
  defaultFilterSettings,
  visibleFilterKeys,
  visibleFilterCount,
  applyFilterSettings,
  openFilterSetting,
} = useListFilterSettings('sales-order-list-filter-v1', filterFieldDefs, { filters })

const appliedFilters = ref({ ...filters })
const selectedRowKeys = ref([])
const printModalOpen = ref(false)
const orderPaymentPresetOpen = ref(false)
const printOrders = ref([])
const priceChangeOpen = ref(false)
const priceChangeOrder = ref(null)
const priceChangePending = computed(() => getPendingPriceChange(priceChangeOrder.value?.id))
const pagination = reactive({ current: 1, pageSize: 10 })

watch(listViewMode, () => {
  selectedRowKeys.value = []
  pagination.current = 1
})

function onDefaultListViewChange(e) {
  const mode = normalizeListViewMode(e?.target?.value)
  defaultListViewMode.value = mode
  try {
    localStorage.setItem(LIST_VIEW_STORAGE_KEY, mode)
  } catch {
    /* ignore */
  }
  message.success(mode === 'line' ? '已设默认：明细视图' : '已设默认：单据视图')
  defaultViewPopoverOpen.value = false
}

function applyFiltersFromRouteQuery() {
  const progressStatus = String(route.query.progressStatus || '').trim()
  if (!progressStatus) return
  filters.progressStatus = progressStatus
  appliedFilters.value = { ...filters }
  pagination.current = 1
}

watch(
  () => route.query.progressStatus,
  () => applyFiltersFromRouteQuery(),
  { immediate: true },
)

const customerOpts = customerOptions.map((c) => ({ label: c.label, value: c.value }))
const orderSourceOpts = orderSourceOptions.map((v) => ({ label: v, value: v }))
const deliveryStatusOpts = deliveryStatusOptions.map((v) => ({ label: v, value: v }))
const overdueStatusOpts = overdueStatusOptions.map((v) => ({ label: v, value: v }))
const progressStatusOpts = progressStatusOptions.map((v) => ({ label: v, value: v }))
const salespersonOpts = salespersonOptions.map((v) => ({ label: v, value: v }))

const baseColumns = [
  { title: '序号', key: 'index', width: 56, align: 'center', fixed: 'left' },
  { title: '状态', key: 'progressStatus', dataIndex: 'progressStatus', width: 90, fixed: 'left' },
  { title: '销售单号', key: 'orderNo', dataIndex: 'orderNo', width: 140, fixed: 'left' },
  { title: '客户名称', dataIndex: 'customerName', width: 140, ellipsis: true, fixed: 'left' },
  { title: '发货状态', key: 'deliveryStatus', dataIndex: 'deliveryStatus', width: 160 },
  { title: '逾期状态', key: 'overdueStatus', width: 90 },
  {
    title: '销售数量',
    key: 'totalQty',
    dataIndex: 'totalQty',
    width: 90,
    align: 'right',
  },
  {
    title: '发货数量',
    key: 'totalIssuedQty',
    dataIndex: 'totalIssuedQty',
    width: 120,
    align: 'right',
  },
  {
    title: '销售总额（含税）',
    key: 'lineAmountInTax',
    dataIndex: 'lineAmountInTax',
    width: 130,
    align: 'right',
  },
  {
    title: '销售总额（不含税）',
    key: 'lineAmountExTax',
    dataIndex: 'lineAmountExTax',
    width: 140,
    align: 'right',
  },
  { title: '合同编号', dataIndex: 'contractNo', width: 130, ellipsis: true },
  { title: '交货方式', dataIndex: 'deliveryMethod', width: 90 },
  {
    title: '优惠策略',
    key: 'discountStrategy',
    dataIndex: 'discountStrategy',
    width: 100,
  },
  {
    title: '优惠总额',
    key: 'totalDiscountAmount',
    dataIndex: 'totalDiscountAmount',
    width: 100,
    align: 'right',
  },
  {
    title: '最终成交额（含税）',
    key: 'amountInTax',
    dataIndex: 'amountInTax',
    width: 140,
    align: 'right',
  },
  {
    title: '最终成交额（不含税）',
    key: 'amountExTax',
    dataIndex: 'amountExTax',
    width: 140,
    align: 'right',
  },
  { title: '紧急度', key: 'urgency', dataIndex: 'urgency', width: 80 },
  { title: '业务员', dataIndex: 'salesperson', width: 90 },
  { title: '库存状态', key: 'inventoryStatus', dataIndex: 'inventoryStatus', width: 90 },
  { title: '创建时间', key: 'createdAt', dataIndex: 'createdAt', width: 140 },
  { title: '创建人', dataIndex: 'creator', width: 90 },
  { title: '审核时间', key: 'approvedAt', dataIndex: 'approvedAt', width: 140 },
  { title: '审核人', dataIndex: 'approver', width: 90 },
  { title: '最近更新时间', key: 'updatedAt', dataIndex: 'updatedAt', width: 140 },
  { title: '更新人', key: 'updater', dataIndex: 'updater', width: 90 },
  { title: '操作', key: 'action', width: 160, fixed: 'right' },
]

const {
  columnSettings,
  columnDrawerOpen,
  displayColumns: rawDisplayColumns,
  tableScrollX: rawTableScrollX,
  defaultColumnSettings,
} = useTableColumnSettings('sales-order-list-v7', baseColumns, { minScrollX: 2900 })

const displayColumns = computed(() => {
  void functionParamState.params.enableSalesOrderDiscount
  return filterColumnsBySalesOrderDiscount(rawDisplayColumns.value, isSalesOrderDiscountEnabled())
})
const tableScrollX = computed(() =>
  Math.max(
    rawTableScrollX.value || 0,
    displayColumns.value.reduce((sum, col) => sum + (Number(col.width) || 0), 0),
  ),
)

const lineBaseColumns = [
  { title: '序号', key: 'index', width: 56, align: 'center', fixed: 'left' },
  { title: '状态', key: 'progressStatus', dataIndex: 'progressStatus', width: 90, fixed: 'left' },
  { title: '销售单号', key: 'orderNo', dataIndex: 'orderNo', width: 150, fixed: 'left' },
  {
    title: '客户名称',
    key: 'customerName',
    dataIndex: 'customerName',
    width: 140,
    ellipsis: true,
    fixed: 'left',
  },
  {
    title: '发货状态',
    key: 'lineDeliveryStatus',
    dataIndex: 'lineDeliveryStatus',
    width: 160,
  },
  { title: '逾期状态', key: 'overdueStatus', dataIndex: 'overdueStatus', width: 90 },
  {
    title: '产品名称',
    key: 'productName',
    dataIndex: 'productName',
    width: 160,
    ellipsis: true,
  },
  {
    title: '产品编码',
    key: 'productCode',
    dataIndex: 'productCode',
    width: 130,
    ellipsis: true,
  },
  { title: '规格型号', key: 'specModel', dataIndex: 'specModel', width: 110, ellipsis: true },
  {
    title: '变体属性',
    key: 'variantAttr',
    dataIndex: 'variantSummary',
    width: 140,
    ellipsis: true,
  },
  { title: '计价方式', key: 'pricingMode', width: 120 },
  { title: PRICE_TIER_CONTENT_COLUMN_TITLE, key: 'priceTierContent', width: 220, ellipsis: true },
  {
    title: '销售数量',
    key: 'salesQty',
    dataIndex: 'salesQty',
    width: 110,
    align: 'right',
  },
  {
    title: '包装规格',
    key: 'packSpec',
    dataIndex: 'packSpecText',
    width: 140,
    ellipsis: true,
  },
  {
    title: '发货数量',
    key: 'shippedQty',
    dataIndex: 'shippedQty',
    width: 120,
    align: 'right',
  },
  {
    title: '单价（不含税）',
    key: 'unitPriceExTax',
    dataIndex: 'unitPriceExTax',
    width: 120,
    align: 'right',
  },
  {
    title: '单价（含税）',
    key: 'unitPriceInTax',
    dataIndex: 'unitPriceInTax',
    width: 110,
    align: 'right',
  },
  { title: '税率', key: 'taxRate', dataIndex: 'taxRate', width: 90, align: 'right' },
  {
    title: '行折扣(%)',
    key: 'lineDiscountRate',
    dataIndex: 'lineDiscountRate',
    width: 90,
    align: 'right',
  },
  {
    title: '行优惠金额',
    key: 'lineDiscountAmount',
    dataIndex: 'lineDiscountAmount',
    width: 110,
    align: 'right',
  },
  {
    title: '总价（不含税）',
    key: 'totalPriceExTax',
    dataIndex: 'totalPriceExTax',
    width: 110,
    align: 'right',
  },
  {
    title: '总价（含税）',
    key: 'totalPriceInTax',
    dataIndex: 'totalPriceInTax',
    width: 110,
    align: 'right',
  },
  {
    title: '销售总额（含税）',
    key: 'lineAmountInTax',
    dataIndex: 'lineAmountInTax',
    width: 130,
    align: 'right',
  },
  {
    title: '销售总额（不含税）',
    key: 'lineAmountExTax',
    dataIndex: 'lineAmountExTax',
    width: 140,
    align: 'right',
  },
  { title: '合同编号', key: 'contractNo', dataIndex: 'contractNo', width: 130, ellipsis: true },
  { title: '交货方式', key: 'deliveryMethod', dataIndex: 'deliveryMethod', width: 90 },
  {
    title: '库存履约',
    key: 'stockFulfillmentMode',
    dataIndex: 'stockFulfillmentModeLabel',
    width: 120,
  },
  { title: '交货日期', key: 'deliveryDate', dataIndex: 'deliveryDate', width: 110 },
  {
    title: '优惠策略',
    key: 'discountStrategy',
    dataIndex: 'discountStrategy',
    width: 100,
  },
  {
    title: '优惠总额',
    key: 'totalDiscountAmount',
    dataIndex: 'totalDiscountAmount',
    width: 100,
    align: 'right',
  },
  {
    title: '最终成交额（含税）',
    key: 'amountInTax',
    dataIndex: 'amountInTax',
    width: 140,
    align: 'right',
  },
  {
    title: '最终成交额（不含税）',
    key: 'amountExTax',
    dataIndex: 'amountExTax',
    width: 140,
    align: 'right',
  },
  { title: '紧急度', key: 'urgency', dataIndex: 'urgency', width: 80 },
  { title: '业务员', key: 'salesperson', dataIndex: 'salesperson', width: 90 },
  { title: '库存状态', key: 'inventoryStatus', dataIndex: 'inventoryStatus', width: 90 },
  { title: '创建时间', key: 'createdAt', dataIndex: 'createdAt', width: 140 },
  { title: '创建人', key: 'creator', dataIndex: 'creator', width: 90 },
  { title: '审核时间', key: 'approvedAt', dataIndex: 'approvedAt', width: 140 },
  { title: '审核人', key: 'approver', dataIndex: 'approver', width: 90 },
  { title: '最近更新时间', key: 'updatedAt', dataIndex: 'updatedAt', width: 140 },
  { title: '更新人', key: 'updater', dataIndex: 'updater', width: 90 },
  { title: '操作', key: 'action', width: 160, fixed: 'right' },
]

const {
  columnSettings: lineColumnSettings,
  columnDrawerOpen: lineColumnDrawerOpen,
  displayColumns: rawLineDisplayColumns,
  tableScrollX: rawLineTableScrollX,
  defaultColumnSettings: defaultLineColumnSettings,
} = useTableColumnSettings('sales-order-list-line-v8', lineBaseColumns, {
  minScrollX: 3900,
  defaultHiddenKeys: [
    'variantAttr',
    'unitPriceExTax',
    'totalPriceExTax',
    'lineAmountExTax',
    'amountExTax',
    'stockFulfillmentMode',
    'approvedAt',
    'approver',
    'updatedAt',
    'updater',
  ],
})

const lineDisplayColumns = computed(() => {
  void functionParamState.params.enableSalesOrderDiscount
  return filterColumnsBySalesOrderDiscount(
    rawLineDisplayColumns.value,
    isSalesOrderDiscountEnabled(),
  )
})
const lineTableScrollX = computed(() =>
  Math.max(
    rawLineTableScrollX.value || 0,
    lineDisplayColumns.value.reduce((sum, col) => sum + (Number(col.width) || 0), 0),
  ),
)

const activeColumnDrawerOpen = computed({
  get: () => (listViewMode.value === 'order' ? columnDrawerOpen.value : lineColumnDrawerOpen.value),
  set: (open) => {
    if (listViewMode.value === 'order') columnDrawerOpen.value = open
    else lineColumnDrawerOpen.value = open
  },
})

const { exportModalOpen, exportFieldSettings, defaultExportFieldSettings, doExport } =
  useListExport({
    storageKey: 'sales-order-list',
    fieldDefinitions: salesOrderExportFields,
    getFilteredRows: () => filteredOrders.value,
    getSelectedRows: () =>
      salesOrderState.orders.filter((o) => selectedOrderIds.value.includes(o.id)),
    fileNamePrefix: '销售订单',
  })

function normalizeAppliedFilters() {
  const f = { ...appliedFilters.value }
  if (f.documentDateRange?.length === 2) {
    f.documentDateRange = [
      f.documentDateRange[0].format
        ? f.documentDateRange[0].format('YYYY-MM-DD')
        : f.documentDateRange[0],
      f.documentDateRange[1].format
        ? f.documentDateRange[1].format('YYYY-MM-DD')
        : f.documentDateRange[1],
    ]
  } else {
    f.documentDateRange = null
  }
  f.resolveDisplayStatus = resolveSalesOrderDisplayStatus
  f.resolveOverdueStatus = resolveSalesOrderOverdueStatus
  return f
}

const filteredOrders = computed(() => {
  void salesPriceChangeState.orders
  const list = filterSalesOrders(salesOrderState.orders, normalizeAppliedFilters())
  return [...list].sort(compareSalesOrdersDefault)
})

const allLineRows = computed(() => {
  void salesPriceChangeState.orders
  return flattenSalesOrderLines(salesOrderState.orders)
})

const filteredLineRows = computed(() => {
  return [...filterSalesOrderLines(allLineRows.value, normalizeAppliedFilters())].sort(
    compareSalesOrderLinesDefault,
  )
})

const pagedLineRows = computed(() => {
  const start = (pagination.current - 1) * pagination.pageSize
  return filteredLineRows.value.slice(start, start + pagination.pageSize)
})

const pageLineOrderRowSpans = computed(() => buildSalesOrderLineRowSpans(pagedLineRows.value))
const lineOrderMergeKeySet = new Set(SALES_LINE_ORDER_MERGE_KEYS)

const mergedLineDisplayColumns = computed(() =>
  lineDisplayColumns.value.map((col) => {
    if (!lineOrderMergeKeySet.has(col.key)) return col
    return {
      ...col,
      customCell: (_record, index) => ({
        rowSpan: pageLineOrderRowSpans.value[index] ?? 1,
        style: { verticalAlign: 'middle' },
      }),
    }
  }),
)

const lineSummary = computed(() => {
  const list = filteredLineRows.value
  return {
    salesQty: list.reduce((s, r) => s + (Number(r.salesQty) || 0), 0),
    outboundQty: list.reduce((s, r) => s + (Number(r.outboundQty) || 0), 0),
    appliedQty: list.reduce((s, r) => s + (Number(r.appliedQty) || 0), 0),
  }
})

const selectedOrderIds = computed(() => {
  if (listViewMode.value === 'order') return selectedRowKeys.value
  const ids = []
  const seen = new Set()
  for (const key of selectedRowKeys.value) {
    const row = filteredLineRows.value.find((r) => r.id === key)
    const orderId = row?.orderId
    if (!orderId || seen.has(orderId)) continue
    seen.add(orderId)
    ids.push(orderId)
  }
  return ids
})

function resolveOrderFromLine(record) {
  if (!record?.orderId) return null
  return salesOrderState.orders.find((o) => o.id === record.orderId) || null
}

function lineOrderCache(record) {
  return resolveOrderFromLine(record)
}

function pricingModeLabel(record) {
  const mode = record?.pricingMode
  return SALES_PRICING_MODE_OPTIONS.find((o) => o.value === mode)?.label || '按档次一口价'
}

function priceTierOrContentText(record) {
  const text = formatPriceTierOrContentCell(record)
  return text && text !== '—' ? text : ''
}

function resolveDisplayStatus(order) {
  void salesPriceChangeState.orders
  return resolveSalesOrderDisplayStatus(order)
}

function resolveOrderOutboundStatus(order) {
  return resolveSalesOrderOutboundStatus(order)
}

function resolveOrderOverdueStatus(order) {
  return resolveSalesOrderOverdueStatus(order)
}

function formatOrderShipQtyPair(order) {
  const { outboundQty, appliedQty } = resolveSalesOrderShipQtys(order)
  return formatSalesShipQtyPair(outboundQty, appliedQty)
}

/** 默认：单据日期/创建时间降序，同日按销售单号降序（新单在上） */
function compareSalesOrdersDefault(a, b) {
  const ta = dayjs(a.documentDate || a.createdAt).valueOf() || 0
  const tb = dayjs(b.documentDate || b.createdAt).valueOf() || 0
  if (tb !== ta) return tb - ta
  const ca = String(a.createdAt || '')
  const cb = String(b.createdAt || '')
  if (cb !== ca) return cb.localeCompare(ca)
  return String(b.orderNo || '').localeCompare(String(a.orderNo || ''), 'zh-CN')
}

const pagedOrders = computed(() => {
  const start = (pagination.current - 1) * pagination.pageSize
  return filteredOrders.value.slice(start, start + pagination.pageSize)
})

const summary = computed(() => {
  const list = filteredOrders.value
  return {
    totalQty: list.reduce((s, o) => s + (Number(o.totalQty) || 0), 0),
    amountInTax: list.reduce((s, o) => s + (Number(o.amountInTax) || 0), 0),
    amountExTax: list.reduce((s, o) => s + (Number(o.amountExTax) || 0), 0),
  }
})

function resolveInventoryStatus(order) {
  void salesStockAllocationState.allocations
  return buildOrderInventoryStatus(order)
}

function inventoryStatusColor(status) {
  if (status === '缺货') return 'error'
  if (status === '部分缺货') return 'warning'
  return 'success'
}

function lineIdsOfOrder(orderId) {
  if (!orderId) return []
  return filteredLineRows.value.filter((r) => r.orderId === orderId).map((r) => r.id)
}

const rowSelection = computed(() => {
  if (listViewMode.value === 'order') {
    return {
      selectedRowKeys: selectedRowKeys.value,
      onChange: (keys) => {
        selectedRowKeys.value = keys
      },
    }
  }
  return {
    selectedRowKeys: selectedRowKeys.value,
    onSelect: (record, selected) => {
      const ids = lineIdsOfOrder(record?.orderId)
      if (!ids.length) return
      if (selected) {
        selectedRowKeys.value = [...new Set([...selectedRowKeys.value, ...ids])]
      } else {
        const drop = new Set(ids)
        selectedRowKeys.value = selectedRowKeys.value.filter((k) => !drop.has(k))
      }
    },
    onSelectAll: (selected) => {
      const pageIds = pagedLineRows.value.map((r) => r.id)
      if (selected) {
        selectedRowKeys.value = [...new Set([...selectedRowKeys.value, ...pageIds])]
      } else {
        const drop = new Set(pageIds)
        selectedRowKeys.value = selectedRowKeys.value.filter((k) => !drop.has(k))
      }
    },
    renderCell: (_checked, _record, index, originNode) => ({
      children: originNode,
      props: {
        rowSpan: pageLineOrderRowSpans.value[index] ?? 1,
        style: { verticalAlign: 'middle' },
      },
    }),
  }
})

function formatMoney(val) {
  if (val == null || val === '') return '—'
  const n = Number(val)
  if (!Number.isFinite(n)) return '—'
  return n.toFixed(2)
}

function formatOrderMoney(val) {
  return formatMoney(val)
}

function resolveOrderAmounts(record) {
  if (!record) return calcOrderAmounts({})
  if (record.lineAmountExTax != null && record.amountExTax != null) {
    return {
      lineListAmountExTax:
        record.lineListAmountExTax ??
        Number(record.lineAmountExTax) + Number(record.lineDiscountTotal || 0),
      lineAmountInTax: record.lineAmountInTax ?? record.orderAmount ?? 0,
      lineAmountExTax: record.lineAmountExTax ?? 0,
      totalDiscountAmount: record.totalDiscountAmount ?? 0,
      amountInTax: record.amountInTax ?? record.orderAmount ?? 0,
      amountExTax: record.amountExTax ?? 0,
    }
  }
  return calcOrderAmounts(record)
}

function formatDiscountStrategy(strategy) {
  return DISCOUNT_STRATEGY_LABELS[strategy] || DISCOUNT_STRATEGY_LABELS.line || '—'
}

function formatDateTime(val) {
  if (!val) return '—'
  return String(val)
}

function handleSearch() {
  appliedFilters.value = { ...filters }
  pagination.current = 1
}

function handleReset() {
  filterFieldDefs.forEach((def) => {
    filters[def.key] = def.clearTo
  })
  appliedFilters.value = { ...filters }
  pagination.current = 1
}

function stubAction(name) {
  message.info(`${name}功能开发中`)
}

function onPrintMenuClick({ key }) {
  if (key === '打印销售单') {
    openBatchPrint()
  }
}

function openBatchPrint() {
  if (!selectedOrderIds.value.length) {
    message.warning('请先勾选要打印的销售订单')
    return
  }
  printOrders.value = salesOrderState.orders.filter((o) => selectedOrderIds.value.includes(o.id))
  if (!printOrders.value.length) {
    message.warning('未找到可打印的销售订单')
    return
  }
  printModalOpen.value = true
}

function onMoreMenuClick({ key }) {
  if (key === '预设订单回款节点') {
    orderPaymentPresetOpen.value = true
    return
  }
  stubAction(key)
}

function openApproveForOrder(order) {
  if (!canApproveSalesOrder(order)) {
    message.warning('仅「待审核」状态的销售订单可审核')
    return
  }
  const path = `/sales/orders/${order.id}/approve`
  openTab(path, `审核销售订单 ${order.orderNo || ''}`.trim())
  router.push({ name: 'sales-orders-approve', params: { id: order.id } })
}

function openToolbarApprove() {
  if (selectedOrderIds.value.length !== 1) {
    message.warning('请勾选一条待审核的销售订单')
    return
  }
  const order = salesOrderState.orders.find((o) => o.id === selectedOrderIds.value[0])
  if (!order) {
    message.warning('未找到所选订单')
    return
  }
  openApproveForOrder(order)
}

function handleRevokeApprove() {
  if (!selectedOrderIds.value.length) {
    message.warning('请先选择要反审的销售订单')
    return
  }

  const targets = salesOrderState.orders.filter((o) => selectedOrderIds.value.includes(o.id))
  const approved = targets.filter((o) => canRevokeSalesOrderApproval(o))
  if (!approved.length) {
    message.warning('所选订单均不可反审（需为进行中）')
    return
  }

  const blockedOrders = approved.filter((o) => hasSalesOrderRevokeBlockers(o))
  const revokableOrders = approved.filter((o) => !hasSalesOrderRevokeBlockers(o))

  if (blockedOrders.length) {
    const orderNos = blockedOrders.map((o) => o.orderNo).join('、')
    Modal.warning({
      title: '无法反审',
      content: `${SALES_ORDER_REVOKE_BLOCKED_MESSAGE}${orderNos ? `\n\n涉及订单：${orderNos}` : ''}`,
      okText: '知道了',
    })
    if (!revokableOrders.length) return
  }

  if (!revokableOrders.length) return

  const count = revokableOrders.length
  Modal.confirm({
    title: count > 1 ? `已选择 ${count} 条可反审订单` : undefined,
    content: blockedOrders.length
      ? `部分订单因已下达关联单据无法反审。确认对其余 ${count} 条订单执行反审？`
      : '确认反审所选销售订单？反审后订单将恢复为待审核状态。',
    okText: '确认反审',
    cancelText: '取消',
    onOk: () => {
      revokableOrders.forEach((order) => {
        const result = revokeSalesOrderApproval(order.id)
        if (result.ok) {
          message.success(result.message)
        } else if (!result.blocked) {
          message.warning(result.message)
        }
      })
      selectedRowKeys.value = []
    },
  })
}

function isInProgressSalesOrder(order) {
  return normalizeSalesOrderProgressStatus(order?.progressStatus) === SALES_ORDER_STATUS.IN_PROGRESS
}

function hasRowActions(order) {
  if (
    canSubmitSalesOrder(order) ||
    canApproveSalesOrder(order) ||
    canWithdrawSalesOrder(order) ||
    canResubmitSalesOrder(order)
  ) {
    return true
  }
  return isInProgressSalesOrder(order) && !getPendingPriceChange(order?.id)
}

function openCreate() {
  const page = findCreatePageByListPath('/sales/orders')
  if (!page) return
  openCreateTab(router, openTab, { path: page.newPath, title: page.title })
}

function openEditModal(record) {
  if (!canEditSalesOrder(record)) {
    message.warning('当前状态不可编辑')
    return
  }
  const path = `/sales/orders/${record.id}/edit`
  openCreateTab(router, openTab, {
    path,
    title: `编辑销售订单 ${record.orderNo || ''}`.trim(),
  })
}

function handleRowSubmit(record) {
  const res = submitSalesOrderForApprove(record.id)
  if (res.ok) message.success(res.message)
  else message.warning(res.message)
}

function handleRowWithdraw(record) {
  Modal.confirm({
    content: `确认撤回销售订单「${record.orderNo}」？撤回后将回到待提交。`,
    okText: '确认撤回',
    cancelText: '取消',
    onOk: () => {
      const res = withdrawSalesOrder(record.id)
      if (res.ok) message.success(res.message)
      else message.warning(res.message)
    },
  })
}

function handleRowResubmit(record) {
  const res = resubmitSalesOrder(record.id)
  if (res.ok) message.success(res.message)
  else message.warning(res.message)
}

function openDeliveryForOrder(order) {
  if (!isInProgressSalesOrder(order)) {
    message.warning('仅「进行中」的销售订单可申请发货')
    return
  }
  const block = getPendingPriceChangeDeliveryBlock(order.id)
  if (block) {
    message.warning(block)
    return
  }
  openCreateTab(router, openTab, {
    path: '/sales/delivery/new',
    title: `新增发货单 ${order.orderNo || ''}`.trim(),
    query: { salesOrderId: order.id },
  })
}

function openPriceChangeForOrder(order) {
  if (!canApplySalesPriceChange(order)) {
    message.warning('仅「进行中」的销售订单可申请订单变更')
    return
  }
  priceChangeOrder.value = order
  priceChangeOpen.value = true
}

function openToolbarPriceChange() {
  if (selectedOrderIds.value.length !== 1) {
    message.warning('请勾选一条销售订单后再申请订单变更')
    return
  }
  const order = salesOrderState.orders.find((o) => o.id === selectedOrderIds.value[0])
  if (!order) {
    message.warning('未找到所选订单')
    return
  }
  openPriceChangeForOrder(order)
}

function onPriceChangeDone() {
  priceChangeOrder.value = null
}

function openDeliveryModal() {
  if (selectedOrderIds.value.length !== 1) {
    message.warning('请勾选一条销售订单后再申请发货')
    return
  }
  const order = salesOrderState.orders.find((o) => o.id === selectedOrderIds.value[0])
  if (!order) {
    message.warning('未找到所选订单')
    return
  }
  openDeliveryForOrder(order)
}

function openDetail(record) {
  const path = `/sales/orders/${record.id}`
  openTab(path, `销售订单 ${record.orderNo}`)
  router.push({ name: 'sales-orders-detail', params: { id: record.id } })
}

function openDetailFromLine(record) {
  const order = resolveOrderFromLine(record)
  if (!order) {
    message.warning('未找到销售订单')
    return
  }
  openDetail(order)
}

function confirmDelete(record) {
  if (!canSubmitSalesOrder(record)) {
    message.warning('仅「待提交」状态可删除')
    return
  }
  Modal.confirm({
    title: '确认删除',
    content: `确定删除销售订单「${record.orderNo}」吗？`,
    okType: 'danger',
    onOk: () => {
      deleteSalesOrder(record.id)
      selectedRowKeys.value = selectedRowKeys.value.filter((k) => k !== record.id)
      message.success('已删除')
    },
  })
}
</script>

<style lang="less" scoped>
.sales-order-page {
  margin: -12px;
  padding: 12px;
  background: var(--page-bg, #f0f2f5);
  min-height: calc(100vh - 112px);
}

.filter-card,
.table-card {
  background: #fff;
  border-radius: 6px;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.05);
}

.filter-card {
  padding: 12px 16px;
  margin-bottom: 8px;
}

.horizontal-form {
  width: 100%;

  :deep(.ant-form-item) {
    width: 100%;
    margin-bottom: 0;
  }

  :deep(.ant-form-item-row) {
    flex-wrap: nowrap;
    align-items: center;
  }

  :deep(.ant-form-item-label > label) {
    height: var(--control-height, 28px);
    line-height: var(--control-height, 28px);
    font-size: var(--fs-body, 12px);
  }

  .filter-actions-item {
    :deep(.ant-form-item-label) {
      display: none;
    }
  }
}

.summary-bar {
  margin-bottom: 8px;
  padding: 6px 12px;

  :deep(.ant-alert-message) {
    font-size: var(--fs-body, 12px);
  }
}

.discount-amount {
  color: #cf1322;
}

.table-card {
  padding: 8px 12px 12px;

  :deep(.ant-table-thead > tr > th) {
    background: #fafafa;
    font-weight: 500;
    padding: 8px;
    font-size: var(--fs-table-head, 12px);
  }

  :deep(.ant-table-tbody > tr > td) {
    padding: 6px 8px;
    font-size: var(--fs-body, 12px);
  }
}

.link-code {
  color: #307068;
  cursor: pointer;

  &:hover {
    color: #4e8a82;
  }
}

.th-nowrap {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  white-space: nowrap;
}

.th-tip-icon {
  color: rgba(0, 0, 0, 0.45);
  font-size: 12px;
  cursor: help;
}

.action-disabled {
  color: rgba(0, 0, 0, 0.25);
}

.default-view-pin-btn {
  color: rgba(0, 0, 0, 0.45);

  &.is-pinned {
    color: #307068;
  }
}

.default-view-setting {
  min-width: 200px;

  .default-view-hint {
    margin-bottom: 8px;
    color: #4e5969;
    font-size: var(--fs-aux, 11px);
    line-height: 20px;
  }

  :deep(.ant-radio-wrapper) {
    margin-inline-end: 16px;
  }
}

.table-pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 12px;
}
</style>

<style lang="less">
.sales-order-default-view-popover {
  .ant-popover-title {
    font-weight: 600;
  }
}
</style>
