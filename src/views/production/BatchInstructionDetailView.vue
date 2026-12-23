<template>
  <!-- 系统内「产出登记」独立标签页：路径不同于详情，GlobalTabs 可并存 -->
  <FormCreateShell
    v-if="order && isOutputRegisterPage"
    page-mode
    :title="outputRegisterPageTitle"
    @cancel="leaveOutputRegisterPage"
  >
    <template #footer>
      <a-button :disabled="outputSaving" @click="leaveOutputRegisterPage">取消</a-button>
      <a-button
        type="primary"
        :loading="outputSaving"
        :disabled="outputSaving"
        @click="saveOutput({ close: true })"
      >
        确认并关闭
      </a-button>
      <a-button
        :loading="outputSaving"
        :disabled="outputSaving"
        @click="saveOutput({ close: false })"
      >
        确认并继续
      </a-button>
    </template>
    <div ref="outputPageMountRef" class="output-register-page-mount" />
  </FormCreateShell>

  <FormCreateShell
    v-if="order"
    v-show="!isOutputRegisterPage"
    page-mode
    detail-mode
    :title="isRouteMain ? pageOrder.batchNo : order.batchNo"
  >
    <template #header-extra>
      <a-tag
        :color="
          headerStatus === 'done'
            ? 'success'
            : headerStatus === 'running'
              ? 'processing'
              : headerStatus === 'terminated'
                ? 'error'
                : headerStatus === 'cancelled'
                  ? 'default'
                  : 'warning'
        "
      >
        {{ ORDER_STATUS_LABEL[headerStatus] }}
      </a-tag>
      <a-tag v-if="isRouteMain" color="cyan">多配方</a-tag>
    </template>
    <template #footer>
      <a-button
        v-if="
          !isRouteMain && !order.extraCharge && order.status === 'pending_release' && !mainLocked
        "
        @click="editOpen = true"
        >编辑</a-button
      >
      <a-button
        v-if="!isRouteMain && order.status === 'pending_release' && !mainLocked"
        danger
        @click="removePending"
        >删除</a-button
      >
      <a-button
        v-if="
          !isRouteMain &&
          order.status === 'pending_release' &&
          !mainLocked &&
          (!order.feedHold || order.tankHold || !order.parentOrderId || order.productionRouteId)
        "
        @click="confirmOpen = true"
        >指定下发</a-button
      >
      <a-button
        v-if="
          !isRouteMain &&
          order.status === 'pending_release' &&
          !mainLocked &&
          (!order.feedHold || order.tankHold || !order.parentOrderId || order.productionRouteId)
        "
        type="primary"
        @click="release"
        >下发</a-button
      >
      <a-button v-if="order.status === 'running' && !mainLocked" @click="openFeedFor()"
        >投料</a-button
      >
      <a-button
        v-if="order.status === 'running' && hasPendingOutput && !mainLocked"
        @click="openOutputFor()"
        >产出登记</a-button
      >
      <a-button v-if="isRouteMain && headerStatus === 'running'" type="primary" @click="finishMain"
        >完成主令</a-button
      >
      <a-button v-if="order.status === 'running' && !mainLocked" type="primary" @click="finish">{{
        isRouteMain ? '完成子令' : '完成'
      }}</a-button>
      <a-button
        v-if="!isRouteMain && order.status === 'pending_release' && !mainLocked"
        danger
        @click="cancelOrder"
        >作废</a-button
      >
      <a-button
        v-if="canShowHeaderTerminate && !mainLocked"
        danger
        @click="openTerminateModal('header')"
        >终止</a-button
      >
      <a-button @click="goBack">返回列表</a-button>
    </template>

    <div class="batch-detail-stack">
      <div class="plan-metric-bar">
        <div class="plan-metric-item">
          <div class="plan-metric-label">当前阶段</div>
          <div class="plan-metric-value">{{ stageText }}</div>
        </div>
        <div class="plan-metric-item">
          <div class="plan-metric-label">步骤进度</div>
          <div class="plan-metric-value">{{ stepProgressText }}</div>
        </div>
        <div class="plan-metric-item">
          <div class="plan-metric-label">实投</div>
          <div class="plan-metric-value">{{ feedQtyText }}</div>
        </div>
        <div class="plan-metric-item">
          <div class="plan-metric-label">实际产出</div>
          <div class="plan-metric-value accent">{{ actualOutputText }}</div>
        </div>
        <div class="plan-metric-item">
          <div class="plan-metric-label">得率差</div>
          <div class="plan-metric-value">{{ order.yieldGap ?? '—' }}</div>
        </div>
        <div class="plan-metric-item" :title="ioRatioTip">
          <div class="plan-metric-label">投入产出比</div>
          <div class="plan-metric-value">{{ ioRatioText }}</div>
        </div>
        <div class="plan-metric-item" :title="metalRecoveryTip">
          <div class="plan-metric-label">主元素收率</div>
          <div class="plan-metric-value">{{ metalRecoveryText }}</div>
        </div>
      </div>

      <a-alert
        v-if="completionBlockerVisible"
        class="completion-blocker-alert"
        type="warning"
        show-icon
        message="工艺阶段已全部确认，完成条件未齐"
        :description="completionBlockerDescription"
      />

      <div class="batch-detail-tabs">
        <a-tabs
          v-model:active-key="detailTab"
          class="detail-tabs detail-tabs-pill detail-tabs-pill--nav-only"
        >
          <a-tab-pane key="info" tab="基本信息" />
          <a-tab-pane
            v-if="isRouteMain"
            key="routeOverview"
            :tab="`全路线总览 (${routeOverviewChargeRows.length})`"
          />
          <a-tab-pane key="feed" tab="投料明细" />
          <a-tab-pane key="assay" :tab="`取样检验与放行 (${assayRows.length})`" />
          <a-tab-pane key="ebr" tab="批记录（EBR）" />
          <a-tab-pane key="stepConfirm" :tab="`确认记录 (${stepConfirmLatestRows.length})`" />
          <a-tab-pane key="output" tab="产出与追溯" />
          <a-tab-pane
            v-if="spawnBranchOrderEnabled"
            key="downstream"
            :tab="`下游指令总览 (${downstreamOverviewAllRows.length})`"
          />
          <a-tab-pane key="route" tab="工艺路线" />
          <a-tab-pane key="log" :tab="`操作日志 (${operationLogs.length})`" />
        </a-tabs>
      </div>

      <div v-show="detailTab === 'info'" class="batch-tab-pane">
        <DetailSectionCard title="基本信息">
          <div class="meta-bar">
            <span
              ><i>创建时间</i><b>{{ order.createdAt || '—' }}</b></span
            >
            <span
              ><i>工作中心</i><b>{{ workCenterText }}</b></span
            >
            <span
              ><i>负责人</i><b>{{ ownersText }}</b></span
            >
            <span
              ><i>来源计划</i><b>{{ order.sourceLabel || '—' }}</b></span
            >
          </div>
          <div class="formula-kv">
            <div>
              <span class="k">主产品：</span><span class="v">{{ itemLabel(order.itemId) }}</span>
            </div>
            <div>
              <span class="k">{{
                order.instructionRole === 'route' ? '生产路线：' : '配方：'
              }}</span
              ><span class="v">{{
                order.instructionRole === 'route'
                  ? order.productionRouteName || '—'
                  : `${order.formulaName || ''} ${order.formulaVersion || ''}`.trim() || '—'
              }}</span>
            </div>
            <div>
              <span class="k">工艺路线：</span><span class="v">{{ routeText }}</span>
            </div>
            <div>
              <span class="k">计划投料量：</span><span class="v">{{ qtyText }}</span>
            </div>
            <div>
              <span class="k">批序：</span><span class="v">{{ seqText }}</span>
            </div>
            <div>
              <span class="k">理论产出：</span><span class="v">{{ theoreticalOutputText }}</span>
            </div>
            <div v-if="order.reworkOfBatchId">
              <span class="k">前批次：</span
              ><span class="v">{{ batchNo(order.reworkOfBatchId) }}</span>
            </div>
            <div class="formula-kv-full">
              <span class="k">异常偏差：</span>
              <span class="v">{{ order.deviation || '—' }}</span>
              <template v-if="(order.deviationLogs || []).length > 1">
                <a-button type="link" size="small" @click="deviationLogsOpen = true">
                  历史 ({{ order.deviationLogs.length }})
                </a-button>
              </template>
            </div>
            <div class="formula-kv-full">
              <span class="k">备注：</span><span class="v">{{ order.remark || '—' }}</span>
            </div>
          </div>
        </DetailSectionCard>

        <DetailSectionCard title="工艺阶段">
          <div
            v-if="
              routeFormulas.length || order.tankHold || (order.feedHold && !order.productionRouteId)
            "
            class="route-formula-switch"
          >
            <div class="formula-tab-row">
              <a-radio-group
                v-if="routeFormulas.length"
                v-model:value="selectedFormulaId"
                size="small"
              >
                <a-radio-button v-for="row in routeFormulas" :key="row.id" :value="row.id">
                  {{ row.formulaName || '配方' }}
                </a-radio-button>
              </a-radio-group>
              <a-tag v-if="order.tankHold" color="orange">等罐</a-tag>
              <a-tag v-else-if="order.feedHold && !order.productionRouteId" color="orange"
                >等料</a-tag
              >
            </div>
            <div v-if="routeCharges.length" class="route-charge-switch">
              <span class="route-charge-label">槽次</span>
              <a-radio-group v-model:value="selectedChargeId" size="small">
                <a-radio-button
                  v-for="row in routeCharges"
                  :key="row.id"
                  :value="row.id"
                  :class="`route-charge-status-${row.status || 'pending_release'}`"
                >
                  {{ row.batchNo }} · {{ chargeSlotStatusText(row) }}
                </a-radio-button>
              </a-radio-group>
              <a-button v-if="canAddExtraCharge" size="small" @click="addExtraCharge">
                再开一槽
              </a-button>
              <a-button v-if="canReleaseSelectedCharge" size="small" @click="confirmOpen = true">
                指定下发
              </a-button>
              <a-button
                v-if="canReleaseSelectedCharge"
                size="small"
                type="primary"
                @click="releaseSelectedCharge"
              >
                下发
              </a-button>
              <a-button
                v-if="canDeleteSelectedCharge"
                size="small"
                danger
                @click="deleteSelectedCharge"
              >
                删除
              </a-button>
            </div>
            <a
              v-if="stageOrder && stageOrder.id !== order.id"
              class="route-charge-link"
              @click="openChargeDetail"
            >
              打开槽次 {{ stageOrder.batchNo }}
            </a>
          </div>
          <div v-if="canAdjustStepEnabled" class="step-stage-toolbar">
            <a-button
              size="small"
              :danger="!!selectedStep && !selectedStepClosed"
              :disabled="!selectedStep"
              @click="confirmToggleStepEnabled(selectedStep)"
            >
              {{ selectedStepClosed ? '恢复本步' : '本步不做' }}
            </a-button>
          </div>
          <a-table
            class="step-stage-table"
            :columns="stepColumns"
            :data-source="stepRows"
            :pagination="false"
            size="small"
            row-key="stepNo"
            :scroll="{ x: 1760 }"
            :row-selection="canAdjustStepEnabled ? stepRowSelection : undefined"
            :row-class-name="
              (record) => (record.enabledOnOrder === false ? 'step-row-skipped' : '')
            "
          >
            <template #bodyCell="{ column, record }">
              <template v-if="column.key === 'done'">
                <a-tag
                  :color="
                    order.status === 'pending_release'
                      ? 'warning'
                      : record.confirmed
                        ? 'success'
                        : 'default'
                  "
                  >{{
                    order.status === 'pending_release'
                      ? '待下发'
                      : record.confirmed
                        ? '已确认'
                        : '未确认'
                  }}</a-tag
                >
              </template>
              <template v-else-if="column.key === 'name'">
                <span :class="{ 'step-name-skipped': record.enabledOnOrder === false }">{{
                  record.name || record.processName || '—'
                }}</span>
                <a-tag v-if="record.pathKind === 'branch'" color="processing" class="parallel-tag"
                  >支线</a-tag
                >
                <a-tag v-else-if="record.pathKind === 'sink'" color="warning" class="parallel-tag"
                  >汇合</a-tag
                >
                <a-tag v-if="record.enabledOnOrder === false" class="parallel-tag">本单关闭</a-tag>
              </template>
              <template v-else-if="column.key === 'gate'">
                <a-tag :color="record.gateLabel === '硬门禁' ? 'warning' : 'default'">{{
                  record.gateLabel
                }}</a-tag>
              </template>
              <template v-else-if="column.key === 'summary'">
                <div v-if="stepSummaryLines(record.stepNo).length" class="step-stack-cell">
                  <div
                    v-for="(line, idx) in visibleStepCellItems(
                      stepSummaryLines(record.stepNo),
                      record.stepNo,
                      'summary',
                    )"
                    :key="`sum-${record.stepNo}-${idx}`"
                    class="stack-card"
                  >
                    <div class="stack-card-top">
                      <span class="stack-card-title" :title="line.label">{{ line.label }}</span>
                    </div>
                    <div class="stack-card-bottom">
                      <span class="stack-card-value" :title="String(line.value)">{{
                        line.value
                      }}</span>
                    </div>
                  </div>
                  <a-button
                    v-if="stepSummaryLines(record.stepNo).length > 1"
                    type="link"
                    size="small"
                    class="stack-toggle"
                    @click="toggleStepCellExpand(record.stepNo, 'summary')"
                  >
                    {{
                      isStepCellExpanded(record.stepNo, 'summary')
                        ? '收起'
                        : `详情 (${stepSummaryLines(record.stepNo).length})`
                    }}
                  </a-button>
                </div>
                <span v-else class="muted">{{ record.summaryText }}</span>
              </template>
              <template v-else-if="column.key === 'output'">
                <div v-if="stepOutputLines(record.stepNo).length" class="step-stack-cell">
                  <div
                    v-for="(line, idx) in visibleStepCellItems(
                      stepOutputLines(record.stepNo),
                      record.stepNo,
                      'output',
                    )"
                    :key="`out-${record.stepNo}-${idx}`"
                    class="stack-card"
                  >
                    <div class="stack-card-top">
                      <a-tag v-if="line.role" size="small" color="blue">{{ line.role }}</a-tag>
                      <span class="stack-card-title" :title="line.name">{{ line.name }}</span>
                    </div>
                    <div class="stack-card-bottom">
                      <span
                        class="stack-card-value"
                        :title="[line.qty, line.disposition].filter(Boolean).join(' · ')"
                      >
                        {{ line.qty
                        }}<template v-if="line.disposition"> · {{ line.disposition }}</template>
                      </span>
                    </div>
                  </div>
                  <a-button
                    v-if="stepOutputLines(record.stepNo).length > 1"
                    type="link"
                    size="small"
                    class="stack-toggle"
                    @click="toggleStepCellExpand(record.stepNo, 'output')"
                  >
                    {{
                      isStepCellExpanded(record.stepNo, 'output')
                        ? '收起'
                        : `详情 (${stepOutputLines(record.stepNo).length})`
                    }}
                  </a-button>
                </div>
                <span v-else class="muted">—</span>
              </template>
              <template v-else-if="column.key === 'downstream'">
                <div v-if="stepDownstreamLines(record.stepNo).length" class="step-stack-cell">
                  <div
                    v-for="(line, idx) in visibleStepCellItems(
                      stepDownstreamLines(record.stepNo),
                      record.stepNo,
                      'downstream',
                    )"
                    :key="`ds-${record.stepNo}-${idx}`"
                    class="stack-card"
                  >
                    <div class="stack-card-top">
                      <a
                        class="stack-card-link"
                        :title="line.batchNo"
                        @click="goBatchOrder(line.orderId)"
                      >
                        {{ line.batchNo }}
                      </a>
                      <a-tag v-if="line.statusLabel" :color="line.statusColor" size="small">{{
                        line.statusLabel
                      }}</a-tag>
                    </div>
                    <div class="stack-card-bottom">
                      <span class="stack-card-muted" :title="line.sourceText">{{
                        line.sourceText
                      }}</span>
                    </div>
                  </div>
                  <a-button
                    v-if="stepDownstreamLines(record.stepNo).length > 1"
                    type="link"
                    size="small"
                    class="stack-toggle"
                    @click="toggleStepCellExpand(record.stepNo, 'downstream')"
                  >
                    {{
                      isStepCellExpanded(record.stepNo, 'downstream')
                        ? '收起'
                        : `详情 (${stepDownstreamLines(record.stepNo).length})`
                    }}
                  </a-button>
                </div>
                <span v-else class="muted">—</span>
              </template>
              <template v-else-if="column.key === 'qc'">
                <div v-if="stepAssaySummaryLines(record).length" class="step-stack-cell">
                  <div
                    v-for="row in visibleStepCellItems(
                      stepAssaySummaryLines(record),
                      record.stepNo,
                      'qc',
                    )"
                    :key="row.key"
                    class="stack-card"
                  >
                    <div class="stack-card-top">
                      <span class="stack-card-title" :title="row.typeLabel">{{
                        row.typeLabel
                      }}</span>
                      <a-tag v-if="row.hardGate" color="warning" size="small">硬</a-tag>
                    </div>
                    <div class="stack-card-bottom">
                      <a-tag
                        v-if="row.canQuickStart && record.enabledOnOrder !== false"
                        :color="row.statusColor"
                        size="small"
                        class="assay-start-tag"
                        title="点击发起化验"
                        @click="startAssayFromStepCell(record, row)"
                      >
                        {{
                          assayStartingId === (row.rowKey || row.schemeId)
                            ? '发起中'
                            : row.statusLabel
                        }}
                      </a-tag>
                      <a-tag v-else :color="row.statusColor" size="small">{{
                        row.statusLabel
                      }}</a-tag>
                      <a
                        v-if="row.taskId || row.qcNo"
                        class="stack-card-link"
                        :title="row.qcNo"
                        @click="goQcTask(row.taskId, row.qcNo)"
                      >
                        {{ row.qcNo || '查看' }}
                      </a>
                      <span v-else class="muted">—</span>
                    </div>
                  </div>
                  <a-button
                    v-if="stepAssaySummaryLines(record).length > 1"
                    type="link"
                    size="small"
                    class="stack-toggle"
                    @click="toggleStepCellExpand(record.stepNo, 'qc')"
                  >
                    {{
                      isStepCellExpanded(record.stepNo, 'qc')
                        ? '收起'
                        : `详情 (${stepAssaySummaryLines(record).length})`
                    }}
                  </a-button>
                </div>
                <span v-else class="muted">—</span>
              </template>
              <template v-else-if="column.key === 'action'">
                <div class="step-action-cell">
                  <template v-if="order.status === 'running' && !mainLocked">
                    <a-button
                      v-if="stepHasFeeds(record.stepNo)"
                      type="link"
                      size="small"
                      :disabled="record.enabledOnOrder === false"
                      :title="record.enabledOnOrder === false ? '本阶段已对本单关闭' : ''"
                      @click="openFeedFor(record.stepNo)"
                      >投料</a-button
                    >
                    <a-button
                      v-if="stepProcessAssaySchemes(record).length"
                      type="link"
                      size="small"
                      :disabled="record.enabledOnOrder === false"
                      :title="record.enabledOnOrder === false ? '本阶段已对本单关闭' : ''"
                      @click="openAssay(record)"
                      >化验</a-button
                    >
                    <a-button
                      v-if="stepHasOutputs(record.stepNo)"
                      type="link"
                      size="small"
                      :disabled="record.enabledOnOrder === false"
                      :title="record.enabledOnOrder === false ? '本阶段已对本单关闭' : ''"
                      @click="openOutputFor(record.stepNo)"
                      >产出</a-button
                    >
                    <a-button
                      v-if="canRecordStepParams(record)"
                      type="link"
                      size="small"
                      :disabled="record.enabledOnOrder === false"
                      :title="record.enabledOnOrder === false ? '本阶段已对本单关闭' : ''"
                      @click="openParamRecord(record)"
                      >记录过程参数</a-button
                    >
                    <a-tooltip :title="stepConfirmListBlockTip(record)">
                      <span class="step-confirm-btn-wrap">
                        <a-button
                          type="link"
                          size="small"
                          :disabled="stepConfirmListBlocked(record)"
                          @click="openStep(record)"
                        >
                          {{ record.confirmed ? '重新确认' : '确认本步' }}
                        </a-button>
                      </span>
                    </a-tooltip>
                  </template>
                  <a-button
                    v-else-if="record.qcLink?.taskId || record.qcLink?.qcNo"
                    type="link"
                    size="small"
                    @click="goQcTask(record.qcLink.taskId, record.qcLink.qcNo)"
                    >查看检单</a-button
                  >
                  <span v-else-if="order.status !== 'running'" class="muted">—</span>
                </div>
              </template>
            </template>
          </a-table>
        </DetailSectionCard>
      </div>

      <div v-show="detailTab === 'route'" class="batch-tab-pane">
        <DetailSectionCard title="工艺路线">
          <p class="section-hint">
            下发时的设备路线快照。对照工艺阶段进度；设备显示台账占釜/完好状态；化验与门禁取自配方工序配置（与「工艺阶段」一致）。点「打开阶段」可跳转执行。
          </p>
          <a-table
            v-if="showRouteSteps"
            :columns="routeStepColumns"
            :data-source="routeStepRows"
            :pagination="false"
            size="small"
            :scroll="{ x: 1200 }"
            row-key="key"
          >
            <template #bodyCell="{ column, record }">
              <template v-if="column.key === 'progress'">
                <a-tag :color="record.progressColor">{{ record.progressLabel }}</a-tag>
                <span v-if="record.stageStepNo" class="muted route-stage-ref"
                  >阶段 {{ record.stageStepNo }}</span
                >
              </template>
              <template v-else-if="column.key === 'occupy'">
                <a-tag v-if="record.occupyStatus" :color="record.occupyColor">{{
                  record.occupyStatus
                }}</a-tag>
                <span v-else>—</span>
                <div v-if="record.occupiedBatchNo" class="muted route-occupy-batch">
                  {{ record.occupiedBatchNo }}
                </div>
              </template>
              <template v-else-if="column.key === 'deviceStatus'">
                <a-tag v-if="record.deviceStatus" :color="record.deviceStatusColor">{{
                  record.deviceStatus
                }}</a-tag>
                <span v-else>—</span>
              </template>
              <template v-else-if="column.key === 'assay'">
                <template v-if="record.assayItems.length">
                  <div
                    v-for="(item, idx) in record.assayItems"
                    :key="`${record.key}-assay-${idx}`"
                    class="route-assay-line"
                  >
                    <span>{{ item.typeLabel }}</span>
                    <a-tag :color="item.hardGate ? 'warning' : 'default'" class="route-gate-tag">{{
                      item.gateLabel
                    }}</a-tag>
                  </div>
                </template>
                <span v-else>—</span>
              </template>
              <template v-else-if="column.key === 'gate'">
                <a-tag v-if="record.gateLabel !== '—'" :color="record.gateColor">{{
                  record.gateLabel
                }}</a-tag>
                <span v-else>—</span>
              </template>
              <template v-else-if="column.key === 'action'">
                <a-tooltip
                  v-if="record.stageStep && order.status === 'running' && !mainLocked"
                  :title="stepConfirmListBlockTip(record.stageStep)"
                >
                  <span class="step-confirm-btn-wrap">
                    <a-button
                      type="link"
                      size="small"
                      :disabled="stepConfirmListBlocked(record.stageStep)"
                      @click="openStep(record.stageStep)"
                      >打开阶段</a-button
                    >
                  </span>
                </a-tooltip>
              </template>
            </template>
          </a-table>
          <a-table
            v-else
            :columns="unitColumns"
            :data-source="unitRows"
            :pagination="false"
            size="small"
            row-key="key"
            :locale="{ emptyText: '未指定工艺路线' }"
          >
            <template #bodyCell="{ column, record }">
              <template v-if="column.key === 'occupy'">
                <a-tag v-if="record.occupyStatus" :color="record.occupyColor">{{
                  record.occupyStatus
                }}</a-tag>
                <span v-else>—</span>
                <div v-if="record.occupiedBatchNo" class="muted route-occupy-batch">
                  {{ record.occupiedBatchNo }}
                </div>
              </template>
              <template v-else-if="column.key === 'deviceStatus'">
                <a-tag v-if="record.deviceStatus" :color="record.deviceStatusColor">{{
                  record.deviceStatus
                }}</a-tag>
                <span v-else>—</span>
              </template>
            </template>
          </a-table>
        </DetailSectionCard>
      </div>

      <div v-show="detailTab === 'routeOverview'" class="batch-tab-pane">
        <p class="section-hint">
          汇总本主指令下各配方、各槽次子令的进度与过账，只读查看。投料、产出、化验、确认在各对应 Tab
          里按配方分段展示，办理业务仍用页头切换配方与槽次。
        </p>
        <DetailSectionCard title="槽次进度">
          <a-table
            :columns="routeOverviewChargeColumns"
            :data-source="routeOverviewChargeRows"
            row-key="key"
            size="small"
            :pagination="false"
            :scroll="{ x: 1080 }"
            :locale="{ emptyText: '暂无子指令' }"
          >
            <template #bodyCell="{ column, record }">
              <template v-if="column.key === 'batchNo'">
                <span v-if="record.campaignSeq">第{{ record.campaignSeq }}槽 · </span
                >{{ record.batchNo }}
              </template>
              <template v-else-if="column.key === 'status'">
                <a-tag :color="record.statusColor">{{ record.statusLabel }}</a-tag>
              </template>
            </template>
          </a-table>
        </DetailSectionCard>
        <DetailSectionCard :title="`投料汇总 (${routeOverviewFeedRows.length})`">
          <a-table
            :columns="routeOverviewFeedColumns"
            :data-source="routeOverviewFeedRows"
            row-key="key"
            size="small"
            :pagination="
              routeOverviewFeedRows.length > 15 ? { pageSize: 15, size: 'small' } : false
            "
            :scroll="{ x: 1100 }"
            :locale="{ emptyText: '暂无投料过账' }"
          />
        </DetailSectionCard>
        <DetailSectionCard :title="`产出汇总 (${routeOverviewOutputRows.length})`">
          <a-table
            :columns="routeOverviewOutputColumns"
            :data-source="routeOverviewOutputRows"
            row-key="key"
            size="small"
            :pagination="
              routeOverviewOutputRows.length > 15 ? { pageSize: 15, size: 'small' } : false
            "
            :scroll="{ x: 1200 }"
            :locale="{ emptyText: '暂无产出过账' }"
          />
        </DetailSectionCard>
        <DetailSectionCard :title="`取样检验 (${routeOverviewAssayRows.length})`">
          <a-table
            :columns="routeOverviewAssayColumns"
            :data-source="routeOverviewAssayRows"
            row-key="key"
            size="small"
            :pagination="
              routeOverviewAssayRows.length > 15 ? { pageSize: 15, size: 'small' } : false
            "
            :scroll="{ x: 1000 }"
            :locale="{ emptyText: '暂无过程化验' }"
          >
            <template #bodyCell="{ column, record }">
              <template v-if="column.key === 'qcNo'">
                <a-button
                  v-if="record.taskId || (record.qcNo && record.qcNo !== '—')"
                  type="link"
                  size="small"
                  @click="goQcTask(record.taskId, record.qcNo)"
                >
                  {{ record.qcNo || '查看' }}
                </a-button>
                <span v-else>—</span>
              </template>
              <template v-else-if="column.key === 'status'">
                <a-tag :color="record.statusColor">{{ record.statusLabel }}</a-tag>
              </template>
            </template>
          </a-table>
        </DetailSectionCard>
      </div>

      <div v-show="detailTab === 'feed'" class="batch-tab-pane">
        <template v-if="isRouteMain">
          <div class="filter-card feed-tab-filter">
            <a-form layout="inline" class="filter-form horizontal-form">
              <ListFilterBar
                storage-key="batch-instruction-detail-route-feed-tab-filter-v1"
                :field-defs="routeFeedTabFilterFieldDefs"
                :filters="routeFeedTabFilter"
                search-text="搜索"
                reset-text="重置"
                @search="applyRouteFeedTabFilter"
                @reset="resetRouteFeedTabFilter"
              >
                <template #formulaOrderId>
                  <a-form-item label="配方">
                    <a-select
                      v-model:value="routeFeedTabFilter.formulaOrderId"
                      allow-clear
                      size="small"
                      placeholder="全部配方"
                      style="width: 100%"
                      :options="routeFormulaOptions"
                    />
                  </a-form-item>
                </template>
                <template #stepNo>
                  <a-form-item label="阶段">
                    <a-select
                      v-model:value="routeFeedTabFilter.stepNo"
                      allow-clear
                      size="small"
                      placeholder="全部阶段"
                      style="width: 100%"
                      :options="routeFeedTabStageOptions"
                    />
                  </a-form-item>
                </template>
                <template #itemName>
                  <a-form-item label="物料名称">
                    <a-input
                      v-model:value="routeFeedTabFilter.itemName"
                      allow-clear
                      size="small"
                      placeholder="请输入"
                      @press-enter="applyRouteFeedTabFilter"
                    />
                  </a-form-item>
                </template>
                <template #itemCode>
                  <a-form-item label="物料编号">
                    <a-input
                      v-model:value="routeFeedTabFilter.itemCode"
                      allow-clear
                      size="small"
                      placeholder="请输入"
                      @press-enter="applyRouteFeedTabFilter"
                    />
                  </a-form-item>
                </template>
              </ListFilterBar>
            </a-form>
          </div>
          <div class="route-formula-filter-count" style="margin-bottom: 8px">
            共 {{ filteredRouteFeedRows.length }} 笔 · {{ filteredRouteFeedSegments.length }} 个配方
          </div>
          <DetailSectionCard
            v-for="seg in filteredRouteFeedSegments"
            :key="seg.formulaName"
            :title="`${seg.formulaName} (${seg.items.length})`"
          >
            <a-table
              :columns="routeFeedDetailColumns"
              :data-source="seg.items"
              :pagination="false"
              size="small"
              row-key="key"
              :scroll="{ x: 2200 }"
              :locale="{ emptyText: '还没有投料过账' }"
            >
              <template #bodyCell="{ column, record }">
                <template v-if="column.key === 'seq'">{{ record.seq }}</template>
                <template v-else-if="column.key === 'feedSource'">
                  <a-tag v-if="record.feedSourceLabel !== '—'" color="processing">
                    {{ record.feedSourceLabel }}
                  </a-tag>
                  <span v-else>—</span>
                </template>
                <template v-else-if="column.key === 'deductMode'">
                  <a-tag v-if="record.deductModeLabel !== '—'" :color="record.deductModeColor">
                    {{ record.deductModeLabel }}
                  </a-tag>
                  <span v-else>—</span>
                </template>
                <template v-else-if="column.key === 'qcNo'">
                  <a-button
                    v-if="record.qcTaskId || (record.qcNo && record.qcNo !== '—')"
                    type="link"
                    size="small"
                    @click="openFeedBatchQc(record)"
                  >
                    {{ record.qcNo || '查看检单' }}
                  </a-button>
                  <span v-else>—</span>
                </template>
                <template v-else-if="column.key === 'content'">
                  <span>{{ record.contentText }}</span>
                  <a-button
                    v-if="record.contentPending && record.chargeStatus === 'running'"
                    type="link"
                    size="small"
                    @click="openFeedContentPatch(record)"
                  >
                    补录{{ contentBasisLabel() }}
                  </a-button>
                </template>
                <template v-else-if="column.key === 'qcAttrs'">
                  {{ record.qcAttrText || '—' }}
                </template>
              </template>
            </a-table>
          </DetailSectionCard>
          <DetailSectionCard v-if="!filteredRouteFeedSegments.length" title="投料明细">
            <a-empty
              :description="
                routeOverviewFeedRows.length ? '没有符合筛选条件的投料明细' : '还没有投料过账'
              "
            />
          </DetailSectionCard>
        </template>
        <template v-else>
          <div class="filter-card feed-tab-filter">
            <a-form layout="inline" class="filter-form horizontal-form">
              <ListFilterBar
                storage-key="batch-instruction-detail-feed-tab-filter-v1"
                :field-defs="feedTabFilterFieldDefs"
                :filters="feedTabFilter"
                search-text="搜索"
                reset-text="重置"
                @search="applyFeedTabFilter"
                @reset="resetFeedTabFilter"
              >
                <template #stepNo>
                  <a-form-item label="阶段">
                    <a-select
                      v-model:value="feedTabFilter.stepNo"
                      allow-clear
                      size="small"
                      placeholder="全部阶段"
                      style="width: 100%"
                      :options="feedTabStageOptions"
                    />
                  </a-form-item>
                </template>
                <template #itemName>
                  <a-form-item label="物料名称">
                    <a-input
                      v-model:value="feedTabFilter.itemName"
                      allow-clear
                      size="small"
                      placeholder="请输入"
                      @press-enter="applyFeedTabFilter"
                    />
                  </a-form-item>
                </template>
                <template #itemCode>
                  <a-form-item label="物料编号">
                    <a-input
                      v-model:value="feedTabFilter.itemCode"
                      allow-clear
                      size="small"
                      placeholder="请输入"
                      @press-enter="applyFeedTabFilter"
                    />
                  </a-form-item>
                </template>
              </ListFilterBar>
            </a-form>
          </div>

          <template v-if="filteredFeedStageGroups.length">
            <DetailSectionCard
              v-for="stage in filteredFeedStageGroups"
              :key="stage.key"
              :title="stage.title"
              :default-collapsed="stage.defaultCollapsed"
            >
              <template #extra>
                <div class="feed-stage-meta">
                  <span>物料 {{ stage.materialCount }}</span>
                  <span>理论 {{ stage.planQtyText }}</span>
                  <span>实投 {{ stage.postedQtyText }}</span>
                  <span>过账 {{ stage.postingCount }} 次</span>
                </div>
              </template>
              <div class="feed-stage-body">
                <div v-for="row in stage.materials" :key="row.key" class="feed-material-card">
                  <div class="feed-material-head">
                    <div class="feed-material-main">
                      <div class="feed-material-name">
                        <span class="name">{{ row.item }}</span>
                        <a-tag v-if="row.isExtra" color="orange" size="small">补加</a-tag>
                        <a-tag v-if="row.keyText === '是'" color="blue" size="small">关键</a-tag>
                        <a-tag v-if="row.auxText === '是'" size="small">辅料</a-tag>
                      </div>
                      <div class="feed-material-sub">
                        <span>{{ row.itemCode }}</span>
                        <span v-if="row.specText !== '—'">{{ row.specText }}</span>
                        <span>理论 {{ row.planQtyText }}</span>
                        <span v-if="row.toleranceText !== '—'">允差 {{ row.toleranceText }}</span>
                      </div>
                    </div>
                    <div class="feed-material-metrics">
                      <div class="metric">
                        <i>实投</i><b>{{ row.postedText }}</b>
                      </div>
                      <div class="metric">
                        <i>偏差</i><b>{{ row.gapText }}</b>
                      </div>
                      <div class="metric">
                        <i>过账</i><b>{{ row.postings.length }}</b>
                      </div>
                    </div>
                  </div>
                  <div v-if="row.postings.length" class="feed-posting-block">
                    <div class="feed-posting-toolbar">
                      <span class="feed-posting-label">过账记录（{{ row.postings.length }}）</span>
                      <a-button type="link" size="small" @click="toggleFeedPostingExpand(row.key)">
                        {{ isFeedPostingExpanded(row.key) ? '收起 ▴' : '展开 ▾' }}
                      </a-button>
                    </div>
                    <a-table
                      v-show="isFeedPostingExpanded(row.key)"
                      class="feed-posting-table"
                      :columns="feedPostingColumns"
                      :data-source="row.postings"
                      :pagination="false"
                      size="small"
                      row-key="key"
                      :scroll="{ x: 1280 }"
                    >
                      <template #bodyCell="{ column, record }">
                        <template v-if="column.key === 'seq'">{{ record.seq }}</template>
                        <template v-else-if="column.key === 'feedSource'">
                          <a-tag v-if="record.feedSourceLabel !== '—'" color="processing">
                            {{ record.feedSourceLabel }}
                          </a-tag>
                          <span v-else>—</span>
                        </template>
                        <template v-else-if="column.key === 'deductMode'">
                          <a-tag
                            v-if="record.deductModeLabel !== '—'"
                            :color="record.deductModeColor"
                          >
                            {{ record.deductModeLabel }}
                          </a-tag>
                          <span v-else>—</span>
                        </template>
                        <template v-else-if="column.key === 'qcNo'">
                          <a-button
                            v-if="record.qcTaskId || (record.qcNo && record.qcNo !== '—')"
                            type="link"
                            size="small"
                            @click="openFeedBatchQc(record)"
                          >
                            {{ record.qcNo || '查看检单' }}
                          </a-button>
                          <span v-else>—</span>
                        </template>
                        <template v-else-if="column.key === 'content'">
                          <span>{{ record.contentText }}</span>
                          <a-button
                            v-if="record.contentPending && order.status === 'running'"
                            type="link"
                            size="small"
                            @click="openFeedContentPatch(record)"
                          >
                            补录{{ contentBasisLabel() }}
                          </a-button>
                        </template>
                        <template v-else-if="column.key === 'qcAttrs'">
                          {{ record.qcAttrText || '—' }}
                        </template>
                      </template>
                    </a-table>
                  </div>
                  <div v-else class="feed-empty">本阶段该物料还没有过账</div>
                </div>
              </div>
            </DetailSectionCard>
          </template>
          <DetailSectionCard v-else title="投料明细">
            <a-empty
              :description="
                feedStageGroups.length ? '没有符合筛选条件的投料明细' : '配方未维护投料'
              "
            />
          </DetailSectionCard>
        </template>
      </div>

      <div v-show="detailTab === 'assay'" class="batch-tab-pane">
        <template v-if="isRouteMain">
          <div class="route-formula-filter">
            <span class="route-formula-filter-label">配方</span>
            <a-select
              v-model:value="routeFormulaFilter"
              size="small"
              allow-clear
              placeholder="全部配方"
              style="width: 200px"
              :options="routeFormulaOptions"
            />
            <span class="route-formula-filter-count">
              共 {{ routeOverviewAssayRows.length }} 条 · {{ routeAssaySegments.length }} 个配方
            </span>
          </div>
          <DetailSectionCard
            v-for="seg in routeAssaySegments"
            :key="seg.formulaName"
            :title="`${seg.formulaName} (${seg.items.length})`"
          >
            <a-table
              :columns="assayColumns"
              :data-source="seg.items"
              :pagination="false"
              size="small"
              row-key="key"
              :scroll="{ x: 1660 }"
              :locale="{ emptyText: '还没有过程检' }"
            >
              <template #bodyCell="{ column, record }">
                <template v-if="column.key === 'seq'">{{ record.seq }}</template>
                <template v-else-if="column.key === 'qcNo'">
                  <a-button
                    v-if="record.taskId || record.qcNo"
                    type="link"
                    size="small"
                    @click="goQcTask(record.taskId, record.qcNo)"
                  >
                    {{ record.qcNo }}
                  </a-button>
                  <span v-else>—</span>
                </template>
                <template v-else-if="column.key === 'gate'">
                  <a-tag v-if="record.hardGate" color="warning">硬门禁</a-tag>
                  <a-tag v-else>记录</a-tag>
                </template>
                <template v-else-if="column.key === 'status'">
                  <a-tag :color="record.statusColor">{{ record.statusLabel }}</a-tag>
                </template>
                <template v-else-if="column.key === 'actual'">
                  <span :title="record.actualFull || record.actual">{{ record.actual }}</span>
                </template>
                <template v-else-if="column.key === 'judge'">
                  <a-tag
                    v-if="record.judge !== '—'"
                    :color="
                      record.judge === '质检通过' || record.judge === '合格' ? 'success' : 'default'
                    "
                  >
                    {{ record.judge }}
                  </a-tag>
                  <span v-else>—</span>
                </template>
              </template>
            </a-table>
          </DetailSectionCard>
          <DetailSectionCard v-if="!routeAssaySegments.length" title="取样、检验与放行">
            <a-empty description="还没有过程检" />
          </DetailSectionCard>
        </template>
        <template v-else>
          <DetailSectionCard title="取样、检验与放行">
            <p class="section-hint">
              过程检执行清单（投料前核对、中控取样、转序放行等）。一种物料一张检单，列表按检单分行并展示化验物料。「实测」为检验项录入值摘要；「化验结果」为整单结论。「工序设备」取自工艺阶段；「取样位置」在发起时可填（非必填）。
            </p>
            <a-table
              :columns="assayColumns"
              :data-source="assayRows"
              :pagination="false"
              size="small"
              row-key="key"
              :locale="{ emptyText: '还没有过程检' }"
            >
              <template #bodyCell="{ column, record }">
                <template v-if="column.key === 'seq'">{{ record.seq }}</template>
                <template v-else-if="column.key === 'qcNo'">
                  <a-button
                    v-if="record.taskId || record.qcNo"
                    type="link"
                    size="small"
                    @click="goQcTask(record.taskId, record.qcNo)"
                  >
                    {{ record.qcNo }}
                  </a-button>
                  <span v-else>—</span>
                </template>
                <template v-else-if="column.key === 'gate'">
                  <a-tag v-if="record.hardGate" color="warning">硬门禁</a-tag>
                  <a-tag v-else>记录</a-tag>
                </template>
                <template v-else-if="column.key === 'status'">
                  <a-tag :color="record.statusColor">{{ record.statusLabel }}</a-tag>
                </template>
                <template v-else-if="column.key === 'actual'">
                  <span :title="record.actualFull || record.actual">{{ record.actual }}</span>
                </template>
                <template v-else-if="column.key === 'judge'">
                  <a-tag
                    v-if="record.judge !== '—'"
                    :color="
                      record.judge === '质检通过' || record.judge === '合格' ? 'success' : 'default'
                    "
                  >
                    {{ record.judge }}
                  </a-tag>
                  <span v-else>—</span>
                </template>
              </template>
            </a-table>
          </DetailSectionCard>
        </template>
      </div>

      <div v-show="detailTab === 'ebr'" class="batch-tab-pane">
        <DetailSectionCard title="批记录（EBR）">
          <a-table
            :columns="ebrColumns"
            :data-source="ebrRows"
            :pagination="false"
            size="small"
            row-key="key"
            :locale="{ emptyText: '确认工序后，采集数据会出现在这里' }"
          >
            <template #bodyCell="{ column, record }">
              <template v-if="column.key === 'source'">
                <a-tag v-if="record.source === 'system'" color="blue">系统</a-tag>
                <a-tag v-else-if="record.source === 'param'" color="processing">参数</a-tag>
                <a-tag v-else-if="record.source === 'feed'" color="cyan">投料</a-tag>
                <a-tag v-else-if="record.source === 'qc'" color="purple">过程检</a-tag>
                <a-tag v-else color="default">手工</a-tag>
              </template>
            </template>
          </a-table>
        </DetailSectionCard>
      </div>

      <div v-show="detailTab === 'stepConfirm'" class="batch-tab-pane">
        <template v-if="isRouteMain">
          <div class="route-formula-filter">
            <span class="route-formula-filter-label">配方</span>
            <a-select
              v-model:value="routeFormulaFilter"
              size="small"
              allow-clear
              placeholder="全部配方"
              style="width: 200px"
              :options="routeFormulaOptions"
            />
            <span class="route-formula-filter-count">
              共 {{ routeOverviewStepConfirmRows.length }} 条 ·
              {{ routeStepConfirmSegments.length }} 个配方
            </span>
          </div>
          <DetailSectionCard
            v-for="seg in routeStepConfirmSegments"
            :key="seg.formulaName"
            :title="`${seg.formulaName} · 最新确认 (${seg.items.length})`"
          >
            <a-table
              :columns="stepConfirmLatestColumns"
              :data-source="seg.items"
              :pagination="false"
              size="small"
              row-key="key"
              :scroll="{ x: 1100 }"
              :locale="{ emptyText: '还没有确认本步记录' }"
            >
              <template #bodyCell="{ column, record }">
                <template v-if="column.key === 'round'">
                  <span>第 {{ record.round }} 次</span>
                  <a-tag v-if="record.reconfirm" color="processing" style="margin-left: 6px"
                    >重新确认</a-tag
                  >
                </template>
                <template v-else-if="column.key === 'summary'">{{ record.summaryText }}</template>
              </template>
              <template #expandedRowRender="{ record }">
                <a-table
                  :columns="stepConfirmFieldColumns"
                  :data-source="record.detailRows"
                  :pagination="false"
                  size="small"
                  row-key="key"
                  :locale="{ emptyText: '本次确认无字段明细' }"
                />
              </template>
            </a-table>
          </DetailSectionCard>
          <DetailSectionCard v-if="!routeStepConfirmSegments.length" title="各步最新确认">
            <a-empty description="还没有确认本步记录" />
          </DetailSectionCard>
        </template>
        <template v-else>
          <DetailSectionCard title="各步最新确认">
            <p class="section-hint">
              展示每步当前生效的确认内容；重新确认会覆盖本步最新值，历史仍保留在下方。
            </p>
            <a-table
              :columns="stepConfirmLatestColumns"
              :data-source="stepConfirmLatestRows"
              :pagination="false"
              size="small"
              row-key="id"
              :scroll="{ x: 1100 }"
              :locale="{ emptyText: '还没有确认本步记录' }"
            >
              <template #bodyCell="{ column, record }">
                <template v-if="column.key === 'round'">
                  <span>第 {{ record.round }} 次</span>
                  <a-tag v-if="record.reconfirm" color="processing" style="margin-left: 6px"
                    >重新确认</a-tag
                  >
                </template>
                <template v-else-if="column.key === 'summary'">{{ record.summaryText }}</template>
              </template>
              <template #expandedRowRender="{ record }">
                <a-table
                  :columns="stepConfirmFieldColumns"
                  :data-source="record.detailRows"
                  :pagination="false"
                  size="small"
                  row-key="key"
                  :locale="{ emptyText: '本次确认无字段明细' }"
                />
              </template>
            </a-table>
          </DetailSectionCard>

          <DetailSectionCard title="确认历史">
            <p class="section-hint">含被覆盖的旧确认；「最新」标记当前生效版本。</p>
            <a-table
              :columns="stepConfirmHistoryColumns"
              :data-source="stepConfirmHistoryRows"
              :pagination="
                stepConfirmHistoryRows.length > 10 ? { pageSize: 10, size: 'small' } : false
              "
              size="small"
              row-key="id"
              :scroll="{ x: 1100 }"
              :locale="{ emptyText: '还没有确认历史' }"
            >
              <template #bodyCell="{ column, record }">
                <template v-if="column.key === 'status'">
                  <a-tag v-if="!record.superseded" color="success">最新</a-tag>
                  <a-tag v-else color="default">已覆盖</a-tag>
                </template>
                <template v-else-if="column.key === 'round'">第 {{ record.round }} 次</template>
                <template v-else-if="column.key === 'summary'">{{ record.summaryText }}</template>
              </template>
              <template #expandedRowRender="{ record }">
                <a-table
                  :columns="stepConfirmFieldColumns"
                  :data-source="record.detailRows"
                  :pagination="false"
                  size="small"
                  row-key="key"
                  :locale="{ emptyText: '本次确认无字段明细' }"
                />
              </template>
            </a-table>
          </DetailSectionCard>
        </template>
      </div>

      <div v-show="detailTab === 'output'" class="batch-tab-pane">
        <template v-if="isRouteMain">
          <div class="route-formula-filter">
            <span class="route-formula-filter-label">配方</span>
            <a-select
              v-model:value="routeFormulaFilter"
              size="small"
              allow-clear
              placeholder="全部配方"
              style="width: 200px"
              :options="routeFormulaOptions"
            />
            <span class="route-formula-filter-count">
              共 {{ routeOverviewOutputRows.length }} 笔 · {{ routeOutputSegments.length }} 个配方
            </span>
          </div>
          <DetailSectionCard
            v-for="seg in routeOutputSegments"
            :key="seg.formulaName"
            :title="`${seg.formulaName} · 产出与追溯 (${seg.items.length})`"
          >
            <a-table
              :columns="routeOutColumns"
              :data-source="seg.items"
              :pagination="false"
              size="small"
              row-key="key"
              :scroll="{ x: 2200 }"
              :locale="{ emptyText: '无符合条件的产出' }"
            >
              <template #bodyCell="{ column, record }">
                <template v-if="column.key === 'seq'">{{ record.seq }}</template>
                <template v-else-if="column.key === 'handleStatus'">
                  <a-tag :color="record.handleStatusColor">{{ record.handleStatusLabel }}</a-tag>
                </template>
                <template v-else-if="column.key === 'content'">
                  <span>{{ record.contentText }}</span>
                </template>
                <template v-else-if="column.key === 'qcAttrs'">
                  {{ record.qcAttrText || '—' }}
                </template>
                <template v-else-if="column.key === 'assayGate'">
                  <a-tag v-if="record.assayHardGate" color="warning">硬门禁</a-tag>
                  <a-tag v-else-if="record.assaySchemeText && record.assaySchemeText !== '—'"
                    >记录</a-tag
                  >
                  <span v-else>—</span>
                </template>
                <template v-else-if="column.key === 'qcTaskStatus'">
                  <a-tag
                    v-if="record.qcTaskStatusLabel !== '—'"
                    :color="record.qcTaskStatusColor"
                    >{{ record.qcTaskStatusLabel }}</a-tag
                  >
                  <span v-else>—</span>
                </template>
                <template v-else-if="column.key === 'inspectConclusion'">
                  <a-tag
                    v-if="record.inspectConclusion && record.inspectConclusion !== '—'"
                    :color="inspectConclusionColor(record.inspectConclusion)"
                    >{{ record.inspectConclusion }}</a-tag
                  >
                  <span v-else>—</span>
                </template>
                <template v-else-if="column.key === 'qcLinks'">
                  <template v-if="record.qcLinks?.length">
                    <a-button
                      v-for="link in record.qcLinks"
                      :key="link.taskId || link.qcNo"
                      type="link"
                      size="small"
                      @click="goQcTask(link.taskId, link.qcNo)"
                    >
                      {{ link.qcNo }}
                    </a-button>
                  </template>
                  <span v-else>—</span>
                </template>
                <template v-else-if="column.key === 'downstream'">
                  <template v-if="record.openedDownstreamLinks?.length">
                    <a-button
                      v-for="link in record.openedDownstreamLinks"
                      :key="link.orderId || link.batchNo"
                      type="link"
                      size="small"
                      @click="goBatchOrder(link.orderId)"
                    >
                      下游 {{ link.batchNo }}
                    </a-button>
                  </template>
                  <span v-else>—</span>
                </template>
                <template v-else-if="column.key === 'inbound'">
                  <template v-if="record.inboundLinks?.length">
                    <a
                      v-for="link in record.inboundLinks"
                      :key="link.id"
                      class="doc-link"
                      @click="goInbound(link)"
                      >{{ link.docNo }}</a
                    >
                  </template>
                  <span v-else>—</span>
                </template>
                <template v-else-if="column.key === 'action'">
                  <a-button
                    v-if="canPrintOutputBatchLabel(record)"
                    type="link"
                    size="small"
                    @click="printOutputBatchLabel(record)"
                    >打印批次标签</a-button
                  >
                  <span v-else>—</span>
                </template>
              </template>
            </a-table>
          </DetailSectionCard>
          <DetailSectionCard v-if="!routeOutputSegments.length" title="产出与追溯">
            <a-empty description="还没有产出过账" />
          </DetailSectionCard>
        </template>
        <template v-else>
          <!-- 异常偏差属整单产出说明，与登记同源，产出 Tab 同步展示便于对照追溯 -->
          <DetailSectionCard title="异常偏差">
            <a-row :gutter="[24, 8]" class="drawer-basic-info">
              <a-col :span="24">
                <span class="info-label">最新说明：</span>
                <span class="info-value">{{ order.deviation || '—' }}</span>
                <a-button
                  v-if="(order.deviationLogs || []).length > 1"
                  type="link"
                  size="small"
                  @click="deviationLogsOpen = true"
                >
                  历史 ({{ order.deviationLogs.length }})
                </a-button>
              </a-col>
            </a-row>
            <p class="section-hint" style="margin-top: 8px; margin-bottom: 0">
              在「产出登记」时可补充；留空不改历史，填写则追加一条并更新最新说明。
            </p>
          </DetailSectionCard>

          <DetailSectionCard title="产出与物料平衡">
            <p class="section-hint">投入 {{ feedQtyText }}，产出合计 {{ outputSumText }}。</p>
            <a-table
              :columns="balanceColumns"
              :data-source="balanceRows"
              :pagination="false"
              size="small"
              row-key="key"
              :scroll="{ x: 1100 }"
              :locale="{ emptyText: '配方未维护产出' }"
            >
              <template #bodyCell="{ column, record }">
                <template v-if="column.key === 'seq'">{{ record.seq }}</template>
                <template v-else-if="column.key === 'inbound'">
                  <template v-if="record.inboundLinks.length">
                    <a
                      v-for="link in record.inboundLinks"
                      :key="link.id"
                      class="doc-link"
                      @click="goInbound(link)"
                      >{{ link.docNo }}</a
                    >
                  </template>
                  <span v-else>—</span>
                </template>
              </template>
            </a-table>
          </DetailSectionCard>

          <DetailSectionCard title="产出与追溯">
            <template #actions>
              <a-button
                size="small"
                type="primary"
                :disabled="!outTraceSpawnSelectedKeys.length"
                @click="openMergeSpawnFromOutTrace"
              >
                合并开下游{{
                  outTraceSpawnSelectedKeys.length ? ` (${outTraceSpawnSelectedKeys.length})` : ''
                }}
              </a-button>
            </template>
            <p class="section-hint">
              「处理状态」表示去向是否落地（待处理 / 待入库 / 已入库 / 下游待投 / 留位待判 /
              待回用等）；「当前位置」为批次此刻所在仓/罐。单配方可在操作列开下游；可多选待开产出后按下游基准批量开槽。多配方已按路线生成各段，不另开下游。「入库--仓库」「入库--储罐」生成生产入库单，操作列可打印批次标签；下游待投与留位待判不进回流料池；硬门禁卡使用/确认去向，不卡登记选型。产出过账后不再询问是否打印。
            </p>
            <a-form
              layout="inline"
              class="horizontal-form out-filter-form history-filter-form"
              style="margin-bottom: 8px"
              @submit.prevent="applyOutFilters"
            >
              <a-form-item label="关键词">
                <a-input
                  v-model:value="outFilterDraft.keyword"
                  size="small"
                  allow-clear
                  placeholder="物料名称/编码/批次号"
                  style="width: 180px"
                  @press-enter="applyOutFilters"
                />
              </a-form-item>
              <a-form-item label="检单状态">
                <a-select
                  v-model:value="outFilterDraft.qcStatus"
                  size="small"
                  allow-clear
                  placeholder="全部"
                  style="width: 120px"
                  :options="historyQcStatusFilterOptions"
                />
              </a-form-item>
              <a-form-item label="检单结论">
                <a-select
                  v-model:value="outFilterDraft.conclusion"
                  size="small"
                  allow-clear
                  placeholder="全部"
                  style="width: 120px"
                  :options="historyConclusionFilterOptions"
                />
              </a-form-item>
              <a-form-item class="history-filter-actions">
                <a-space :size="8">
                  <a-button type="primary" size="small" html-type="submit">搜索</a-button>
                  <a-button size="small" @click="resetOutFilters">重置</a-button>
                </a-space>
              </a-form-item>
            </a-form>
            <a-table
              :columns="outColumns"
              :data-source="filteredOutRows"
              :pagination="false"
              size="small"
              :scroll="{ x: 2280 }"
              :row-key="outputRowKey"
              :row-selection="outTraceSpawnRowSelection"
              :locale="{ emptyText: '无符合条件的产出' }"
            >
              <template #bodyCell="{ column, record }">
                <template v-if="column.key === 'seq'">{{ record.seq }}</template>
                <template v-else-if="column.key === 'handleStatus'">
                  <a-tag :color="record.handleStatusColor">{{ record.handleStatusLabel }}</a-tag>
                </template>
                <template v-else-if="column.key === 'content'">
                  <span>{{ record.contentText }}</span>
                  <a-button
                    v-if="record.contentPending && order.status === 'running'"
                    type="link"
                    size="small"
                    @click="openOutputContentPatch(record)"
                  >
                    补录{{ contentBasisLabel() }}
                  </a-button>
                </template>
                <template v-else-if="column.key === 'qcAttrs'">
                  {{ record.qcAttrText || '—' }}
                </template>
                <template v-else-if="column.key === 'assayGate'">
                  <a-tag v-if="record.assayHardGate" color="warning">硬门禁</a-tag>
                  <a-tag v-else-if="record.assaySchemeText && record.assaySchemeText !== '—'"
                    >记录</a-tag
                  >
                  <span v-else>—</span>
                </template>
                <template v-else-if="column.key === 'qcTaskStatus'">
                  <a-tag
                    v-if="record.qcTaskStatusLabel !== '—'"
                    :color="record.qcTaskStatusColor"
                    >{{ record.qcTaskStatusLabel }}</a-tag
                  >
                  <span v-else>—</span>
                </template>
                <template v-else-if="column.key === 'inspectConclusion'">
                  <a-tag
                    v-if="record.inspectConclusion && record.inspectConclusion !== '—'"
                    :color="inspectConclusionColor(record.inspectConclusion)"
                    >{{ record.inspectConclusion }}</a-tag
                  >
                  <span v-else>—</span>
                </template>
                <template v-else-if="column.key === 'qcLinks'">
                  <template v-if="record.qcLinks?.length">
                    <a-button
                      v-for="link in record.qcLinks"
                      :key="link.taskId || link.qcNo"
                      type="link"
                      size="small"
                      @click="goQcTask(link.taskId, link.qcNo)"
                    >
                      {{ link.qcNo }}
                    </a-button>
                  </template>
                  <span v-else>—</span>
                </template>
                <template v-else-if="column.key === 'inbound'">
                  <template v-if="record.inboundLinks?.length">
                    <a
                      v-for="link in record.inboundLinks"
                      :key="link.id"
                      class="doc-link"
                      @click="goInbound(link)"
                      >{{ link.docNo }}</a
                    >
                  </template>
                  <span v-else>—</span>
                </template>
                <template v-else-if="column.key === 'action'">
                  <a-button
                    v-if="record.handleStatus === 'await_decide'"
                    type="link"
                    size="small"
                    :disabled="record.decideDisabled"
                    :title="record.decideDisabledReason"
                    @click="openDecideDisposition(record)"
                    >确认去向</a-button
                  >
                  <a-button
                    v-else-if="
                      record.handleStatus === 'await_reextract' && Number(record.remainQty) > 0
                    "
                    type="link"
                    size="small"
                    @click="openReextract(record)"
                    >开再提指令</a-button
                  >
                  <a-button
                    v-if="record.canSpawnBranch && spawnBranchOrderEnabled"
                    type="link"
                    size="small"
                    @click="spawnBranchOrder(record)"
                    >开下游指令</a-button
                  >
                  <a-button
                    v-if="canPrintOutputBatchLabel(record)"
                    type="link"
                    size="small"
                    @click="printOutputBatchLabel(record)"
                    >打印批次标签</a-button
                  >
                </template>
              </template>
            </a-table>
          </DetailSectionCard>
        </template>
      </div>

      <div
        v-if="spawnBranchOrderEnabled"
        v-show="detailTab === 'downstream'"
        class="batch-tab-pane"
      >
        <DetailSectionCard title="下游指令总览">
          <p class="section-hint">
            本指令产出已开或可开的下游子令。按下游基准批量开槽，够几槽开几张，不够一槽的留在储罐，可与后面的产出再合。留位待判开时强制确认为下游待投。回用/入库/再提请走确认去向。废弃及硬门禁未化验合格的不出现在待开。待下发支持编辑、指定下发与删除。
          </p>
          <div class="downstream-overview-toolbar">
            <a-button
              size="small"
              type="primary"
              :disabled="!downstreamPendingSelectedKeys.length"
              @click="openMergeSpawnFromOverview"
            >
              合并开下游{{
                downstreamPendingSelectedKeys.length
                  ? ` (${downstreamPendingSelectedKeys.length})`
                  : ''
              }}
            </a-button>
          </div>
          <a-table
            :columns="downstreamOverviewColumns"
            :data-source="downstreamOverviewAllRows"
            :pagination="false"
            size="small"
            row-key="key"
            :scroll="{ x: 1380 }"
            :row-selection="downstreamOverviewRowSelection"
            :locale="{ emptyText: '暂无下游指令；产出配置了下游配方且登记后可在此查看' }"
          >
            <template #bodyCell="{ column, record }">
              <template v-if="column.key === 'seq'">{{ record.seq }}</template>
              <template v-else-if="column.key === 'batchNo'">
                <a v-if="record.orderId" class="doc-link" @click="goBatchOrder(record.orderId)">{{
                  record.batchNo
                }}</a>
                <span v-else>{{ record.batchNo }}</span>
              </template>
              <template v-else-if="column.key === 'status'">
                <a-tag :color="record.statusColor">{{ record.statusLabel }}</a-tag>
              </template>
              <template v-else-if="column.key === 'action'">
                <a-button
                  v-if="record.canSpawnBranch && record.outputRecord"
                  type="link"
                  size="small"
                  @click="spawnBranchOrder(record.outputRecord)"
                >
                  开下游指令
                </a-button>
                <template v-else-if="record.canRelease">
                  <a-button type="link" size="small" @click="openDownstreamEdit(record.orderId)">
                    编辑
                  </a-button>
                  <a-button
                    type="link"
                    size="small"
                    @click="openDownstreamConfirmRelease(record.orderId)"
                  >
                    指定下发
                  </a-button>
                  <a-button
                    type="link"
                    size="small"
                    danger
                    @click="removeDownstreamPending(record)"
                  >
                    删除
                  </a-button>
                </template>
                <span v-else>—</span>
              </template>
            </template>
          </a-table>
        </DetailSectionCard>
      </div>

      <div v-show="detailTab === 'log'" class="batch-tab-pane">
        <DetailSectionCard title="操作日志">
          <a-table
            :columns="logColumns"
            :data-source="operationLogs"
            row-key="id"
            size="small"
            :pagination="operationLogs.length > 10 ? { pageSize: 10, size: 'small' } : false"
            :locale="{ emptyText: '还没有操作日志' }"
            :scroll="{ x: 720 }"
          />
        </DetailSectionCard>
      </div>
    </div>

    <!-- 开下游（软合批）：选配方 + 源批摘要 + 可选立即下发 -->
    <a-modal
      :open="spawnBranchOpen"
      :title="spawnBranchRecords.length > 1 ? '合并开下游指令' : '生成下游指令'"
      :width="520"
      :mask-closable="false"
      destroy-on-close
      @cancel="closeSpawnBranchModal"
    >
      <div class="modal-basic-card">
        <div class="section-title">基本信息</div>
        <a-form layout="inline" class="horizontal-form">
          <a-row :gutter="[12, 8]" style="width: 100%">
            <a-col :span="12">
              <a-form-item label="物料">
                <span>{{ spawnBranchSummary.itemText }}</span>
              </a-form-item>
            </a-col>
            <a-col :span="12">
              <a-form-item label="笔数">
                <span>{{ spawnBranchRecords.length }}</span>
              </a-form-item>
            </a-col>
            <a-col :span="24">
              <a-form-item label="可开数量">
                <span>{{ spawnBranchSummary.qtyText }}</span>
              </a-form-item>
            </a-col>
            <a-col :span="12">
              <a-form-item label="基准批量">
                <span>{{ spawnBranchPlan.baseText }}</span>
              </a-form-item>
            </a-col>
            <a-col :span="12">
              <a-form-item label="本次开槽">
                <span>{{ spawnBranchPlan.slotsText }}</span>
              </a-form-item>
            </a-col>
            <a-col :span="24">
              <a-form-item label="开完剩余">
                <span>{{ spawnBranchPlan.remainderText }}</span>
              </a-form-item>
            </a-col>
            <a-col :span="24">
              <a-form-item label="源批次" class="remark-item">
                <div class="spawn-source-batches">
                  <div v-for="line in spawnBranchSummary.batchLines" :key="line.key">
                    {{ line.text }}
                  </div>
                  <span v-if="!spawnBranchSummary.batchLines.length">—</span>
                </div>
              </a-form-item>
            </a-col>
            <a-col v-if="spawnBranchNeedDecide" :span="12">
              <a-form-item label="最终去向" required>
                <a-select
                  v-model:value="spawnBranchDisposition"
                  size="small"
                  :options="spawnDispositionOptions"
                  disabled
                  placeholder="下游待投"
                  style="width: 100%"
                />
              </a-form-item>
            </a-col>
            <a-col v-if="spawnBranchNeedDecide" :span="12">
              <a-form-item label="库位">
                <a-select
                  v-model:value="spawnBranchLocationId"
                  size="small"
                  allow-clear
                  show-search
                  option-filter-prop="label"
                  :options="listOutputLocationOptions('hold_feed')"
                  placeholder="可选：挂库存点时选择"
                  style="width: 100%"
                />
              </a-form-item>
            </a-col>
            <a-col :span="24">
              <a-form-item label="下游配方" required>
                <a-select
                  v-model:value="spawnBranchFormulaId"
                  size="small"
                  show-search
                  option-filter-prop="label"
                  :options="spawnBranchFormulaOptions"
                  :disabled="spawnBranchFormulaOptions.length <= 1"
                  placeholder="请选择本次下游配方"
                  style="width: 100%"
                />
              </a-form-item>
            </a-col>
            <a-col :span="24">
              <a-form-item label="下发">
                <a-checkbox v-model:checked="spawnBranchReleaseNow">生成后立即下发</a-checkbox>
              </a-form-item>
            </a-col>
          </a-row>
        </a-form>
        <p v-if="spawnBranchPlan.message" class="section-hint" style="margin-top: 8px">
          {{ spawnBranchPlan.message }}
        </p>
        <p v-else class="section-hint" style="margin-top: 8px">
          每张下游指令的计划投料量等于基准批量。不够一槽的留在储罐，可与后面的产出合并再开。
        </p>
        <p v-if="spawnBranchNeedDecide" class="section-hint" style="margin-top: 8px">
          所选含留位待判产出：开下游时一并确认为「下游待投」，库位可选。下游投料预填上一道产出批次；该去向不进回流料池。回用
          / 入库 / 再提请走「确认去向」，不要在此开下游。
        </p>
      </div>
      <template #footer>
        <a-button @click="closeSpawnBranchModal">取消</a-button>
        <a-button
          type="primary"
          :loading="spawnBranchSaving"
          :disabled="!spawnBranchPlan.ok"
          @click="confirmSpawnBranchModal"
        >
          {{ spawnBranchConfirmLabel }}
        </a-button>
      </template>
    </a-modal>

    <a-modal
      :open="stepOpen"
      :title="stepConfirmModalTitle"
      width="min(1200px, 94vw)"
      wrap-class-name="batch-step-confirm-modal-wrap"
      :mask-closable="false"
      destroy-on-close
      @cancel="stepOpen = false"
    >
      <a-alert
        class="prior-assay-hint"
        type="info"
        show-icon
        message="确认本步仅表示同单本步放行；另开下游指令请在产出登记后的「开下游」办理，不在此操作。"
      />
      <a-alert
        v-if="priorAssayHintForStep"
        class="prior-assay-hint"
        type="info"
        show-icon
        :message="priorAssayHintForStep.text"
      />
      <a-alert
        v-if="stepConfirmHardGateBlocked"
        class="prior-assay-hint"
        type="warning"
        show-icon
        message="硬门禁化验未完成或未通过，确认已禁用。请先在「化验」清单完成必做项。"
      />
      <div v-if="stepConfirmAssayChecklist.length" class="modal-basic-card step-report-card">
        <div class="section-title">本步化验清单</div>
        <p class="section-hint">
          硬门禁项须合格后才能确认本步；已发起的各化验物料最新结果都要合格。「记录」项可后补，不挡确认。投料前核对按本步投料物料选料；中控取样、转序放行按默认产出。每个方案先展示一行，化验物料可多选，点「发起」后一种物料一张检单。记录项可再点「添加化验」，只选尚未开启或上次未通过的物料。硬门禁仅可发起一次。产出检请在「产出」过账时发起。取样位置按行选填，点「发起」时写入对应检单。
        </p>
        <p class="section-meta">执行设备：{{ stepConfirmEquipmentText }}</p>
        <a-table
          :columns="assayChecklistColumns"
          :data-source="stepConfirmAssayChecklist"
          :pagination="false"
          size="small"
          row-key="rowKey"
        >
          <template #bodyCell="{ column, record }">
            <template v-if="column.key === 'typeLabel'">
              <a-select
                v-if="record.schemePickable"
                :value="record.schemeId || undefined"
                size="small"
                :options="record.schemeOptions"
                placeholder="请选择方案"
                style="width: 100%"
                @change="(val) => onAssayDraftSchemeChange(record, val)"
              />
              <span v-else>{{ record.typeLabel || '—' }}</span>
            </template>
            <template v-else-if="column.key === 'gate'">
              <a-tag :color="record.hardGate ? 'warning' : 'default'">{{ record.gateLabel }}</a-tag>
            </template>
            <template v-else-if="column.key === 'assayItem'">
              <a-select
                v-if="record.canStart"
                v-model:value="assayPickByRow[record.rowKey]"
                mode="multiple"
                size="small"
                allow-clear
                show-search
                option-filter-prop="label"
                :options="record.itemOptions"
                :max-tag-count="2"
                placeholder="请选择化验物料"
                style="width: 100%"
              />
              <span v-else>{{ record.itemLabel || '—' }}</span>
            </template>
            <template v-else-if="column.key === 'sampleLocation'">
              <a-input
                v-if="record.canStart"
                v-model:value="assaySampleLocationByScheme[record.rowKey]"
                size="small"
                allow-clear
                placeholder="选填"
              />
              <span v-else>{{ record.sampleLocation || '—' }}</span>
            </template>
            <template v-else-if="column.key === 'status'">
              <div v-if="record.sheets?.length" class="assay-sheet-stack">
                <div
                  v-for="sheet in record.sheets"
                  :key="sheet.taskId || sheet.itemId"
                  class="assay-sheet-line"
                >
                  <span class="assay-sheet-name">{{ sheet.itemLabel }}</span>
                  <a-tag :color="sheet.statusColor">{{ sheet.statusLabel }}</a-tag>
                  <a-button
                    v-if="sheet.taskId || sheet.qcNo"
                    type="link"
                    size="small"
                    @click="goQcTask(sheet.taskId, sheet.qcNo)"
                  >
                    {{ sheet.qcNo || '查看' }}
                  </a-button>
                </div>
              </div>
              <a-tag v-else :color="record.statusColor">{{ record.statusLabel }}</a-tag>
            </template>
            <template v-else-if="column.key === 'action'">
              <a-button
                v-if="order.status === 'running' && record.canStart"
                type="link"
                size="small"
                :loading="assayStartingId === record.rowKey"
                @click="startAssayFromChecklist(record, currentStep)"
                >发起</a-button
              >
              <a-button
                v-if="record.extraDraft"
                type="link"
                size="small"
                @click="removeAssayDraftRow(record.rowKey)"
                >删除</a-button
              >
              <span v-else-if="!record.canStart && !record.sheets?.length">—</span>
            </template>
          </template>
        </a-table>
        <div v-if="canAddConfirmAssayRow" class="assay-add-row">
          <a-button size="small" @click="addAssayLaunchRow(currentStep)">添加化验</a-button>
        </div>
      </div>
      <div v-if="stepFeedSummary.length" class="modal-basic-card step-report-card">
        <div class="section-title">本步投料（只读）</div>
        <p class="section-hint">
          实投量与{{
            contentBasisLabel()
          }}在「投料」过账中填写并扣库存；此处仅汇总，过程记录模板不再采集实投。
        </p>
        <a-table
          :columns="stepFeedSummaryColumns"
          :data-source="stepFeedSummary"
          :pagination="false"
          size="small"
          row-key="key"
        />
      </div>
      <div v-if="stepOutputSummary.length" class="modal-basic-card step-report-card">
        <div class="section-title">本步产出（只读）</div>
        <p class="section-hint">
          实产量、处理方式与去向在「产出」过账中登记；此处仅汇总核对。不在此弹窗登记产出或开下游。
        </p>
        <a-table
          :columns="stepOutputSummaryColumns"
          :data-source="stepOutputSummary"
          :pagination="false"
          size="small"
          row-key="key"
        />
      </div>

      <a-alert
        v-if="stepConfirmSequenceBlocked"
        class="prior-assay-hint"
        type="warning"
        show-icon
        :message="stepConfirmSequenceMessage"
      />
      <a-alert
        v-if="stepConfirmFeedBlocked"
        class="prior-assay-hint"
        type="warning"
        show-icon
        :message="stepConfirmFeedBlockMessage"
      />
      <a-alert
        v-if="stepConfirmOutputBlocked"
        class="prior-assay-hint"
        type="warning"
        show-icon
        :message="stepConfirmOutputBlockMessage"
      />
      <div class="modal-basic-card step-report-card">
        <div class="section-title">工艺参数</div>
        <p class="section-hint">
          可先在「记录过程参数」连记多轮；确认以末轮为准并校验上下限。下方改值且与末轮不同时，确认会再追加一轮。
          <template v-if="stepConfirmParamRoundHint"
            >（当前末轮：第 {{ stepConfirmParamRoundHint }} 轮）</template
          >
        </p>
        <a-form layout="inline" class="horizontal-form">
          <a-row :gutter="[12, 8]" style="width: 100%">
            <a-col v-for="(field, index) in currentParams" :key="field.key" :span="6">
              <a-form-item :label="paramLabel(field)" required>
                <a-input-number
                  v-model:value="stepActuals[index]"
                  size="small"
                  style="width: 100%"
                  :min="field.min != null && field.min !== '' ? Number(field.min) : undefined"
                  :max="field.max != null && field.max !== '' ? Number(field.max) : undefined"
                  :placeholder="paramPlaceholder(field)"
                />
              </a-form-item>
            </a-col>
            <a-col v-if="!currentParams.length" :span="24">
              <span class="muted">本阶段没有工艺参数。</span>
            </a-col>
          </a-row>
        </a-form>
        <div v-if="stepConfirmParamHistory.length" class="param-round-history">
          <div class="section-meta">已录轮次（近到远）</div>
          <div
            v-for="round in stepConfirmParamHistory"
            :key="`confirm-hist-${round.round}`"
            class="param-round-line"
          >
            <span class="param-round-title"
              >第 {{ round.round }} 轮 · {{ round.at || '—'
              }}{{ round.operator ? ` · ${round.operator}` : '' }}</span
            >
            <span class="muted">{{ round.text }}</span>
          </div>
        </div>
      </div>

      <div class="modal-basic-card step-report-card">
        <div class="section-title">通用记录</div>
        <p class="section-hint">
          操作人可多选；操作人、操作时间默认带出当前登录人与打开时间，可改（事后补录）；执行设备在确认时选择，有候选从候选中选，没有候选从在用设备中选；出料量、备注选填。
        </p>
        <a-form layout="inline" class="horizontal-form">
          <a-row :gutter="[12, 8]" style="width: 100%">
            <a-col :span="12">
              <a-form-item label="操作人" required>
                <WorkOrderOwnerSelect
                  v-model="formValues.OP_OPERATOR"
                  multiple
                  size="small"
                  placeholder="请选择操作人（可多选）"
                />
              </a-form-item>
            </a-col>
            <a-col :span="12">
              <a-form-item label="操作时间" required>
                <a-date-picker
                  v-model:value="stepOperatedAtPicker"
                  show-time
                  size="small"
                  style="width: 100%"
                  format="YYYY-MM-DD HH:mm:ss"
                  value-format="YYYY-MM-DD HH:mm:ss"
                  placeholder="可改，便于补录"
                />
              </a-form-item>
            </a-col>
            <a-col :span="12">
              <a-form-item label="执行设备" required>
                <a-select
                  v-model:value="stepExecEquipmentId"
                  size="small"
                  allow-clear
                  show-search
                  option-filter-prop="label"
                  placeholder="请选择执行设备"
                  :options="stepEquipmentOptions"
                  :disabled="!stepEquipmentPickIds.length"
                  style="width: 100%"
                />
              </a-form-item>
            </a-col>
            <a-col :span="6">
              <a-form-item label="出料量">
                <a-input-number
                  v-model:value="formValues.OP_OUTPUT_QTY"
                  size="small"
                  :min="0"
                  style="width: 100%"
                  placeholder="本步主流转出量，选填"
                  :addon-after="stepOutputUnit"
                />
              </a-form-item>
            </a-col>
            <a-col :span="24">
              <a-form-item label="操作备注" class="remark-item">
                <a-textarea
                  v-model:value="formValues.OP_REMARK"
                  size="small"
                  :rows="2"
                  placeholder="选填"
                />
              </a-form-item>
            </a-col>
          </a-row>
        </a-form>
      </div>

      <div v-if="currentFormFields.length" class="modal-basic-card step-report-card">
        <div class="section-title">
          过程记录
          <span v-if="currentFormTemplate?.templateName" class="tpl-name"
            >（{{ currentFormTemplate.templateName }}）</span
          >
        </div>
        <p class="section-hint">本工序模板上的额外采集项；与上方通用项不重复。</p>
        <ProcessStepReportFields
          :fields="currentFormFields"
          :model="formValues"
          :system-ctx="formSystemCtx"
          @update:model="(v) => Object.assign(formValues, v)"
        />
      </div>
      <template #footer>
        <a-button @click="stepOpen = false">取消</a-button>
        <a-button
          type="primary"
          ghost
          :loading="stepSaving"
          :disabled="stepConfirmSubmitBlocked"
          @click="saveStep({ close: true })"
          >确认并关闭</a-button
        >
        <a-button
          type="primary"
          :loading="stepSaving"
          :disabled="stepConfirmSubmitBlocked"
          @click="saveStep({ close: false })"
          >确认</a-button
        >
      </template>
    </a-modal>

    <a-modal
      :open="paramRecordOpen"
      :title="paramRecordModalTitle"
      :width="720"
      :mask-closable="false"
      destroy-on-close
      @cancel="paramRecordOpen = false"
    >
      <div class="modal-basic-card">
        <div class="section-title">基本信息</div>
        <a-form layout="inline" class="horizontal-form header-form">
          <a-row :gutter="[12, 8]" style="width: 100%">
            <a-col :span="12">
              <a-form-item label="批次指令">
                <span>{{ order?.batchNo || '—' }}</span>
              </a-form-item>
            </a-col>
            <a-col :span="12">
              <a-form-item label="本轮">
                <span>第 {{ paramRecordNextRound }} 轮</span>
              </a-form-item>
            </a-col>
          </a-row>
        </a-form>
        <p class="section-hint">
          每次保存记一轮，上一轮保留；可超限（仅痕迹）。确认本步时以最后一轮为准并校验上下限。
        </p>
        <a-form layout="inline" class="horizontal-form">
          <a-row :gutter="[12, 8]" style="width: 100%">
            <a-col v-for="(field, index) in paramRecordFields" :key="field.key" :span="8">
              <a-form-item :label="paramLabel(field)" required>
                <a-input-number
                  v-model:value="paramRecordActuals[index]"
                  size="small"
                  style="width: 100%"
                  :placeholder="paramPlaceholder(field)"
                />
              </a-form-item>
            </a-col>
          </a-row>
        </a-form>
        <div v-if="paramRecordHistory.length" class="param-round-history">
          <div class="section-meta">已录轮次</div>
          <div
            v-for="round in paramRecordHistory"
            :key="`rec-hist-${round.round}`"
            class="param-round-line"
          >
            <span class="param-round-title"
              >第 {{ round.round }} 轮 · {{ round.at || '—'
              }}{{ round.operator ? ` · ${round.operator}` : '' }}</span
            >
            <span class="muted" :class="{ 'param-over': round.hasOver }"
              >{{ round.text }}{{ round.hasOver ? '（含超限）' : '' }}</span
            >
          </div>
        </div>
      </div>
      <template #footer>
        <a-button @click="paramRecordOpen = false">取消</a-button>
        <a-button type="primary" :loading="paramRecordSaving" @click="saveParamRecord"
          >保存本轮</a-button
        >
      </template>
    </a-modal>

    <a-modal
      :open="openFeed"
      :title="feedModalTitle"
      width="min(1600px, 96vw)"
      wrap-class-name="batch-feed-modal-wrap"
      :mask-closable="false"
      :closable="!feedSaving"
      destroy-on-close
      @cancel="!feedSaving && (openFeed = false)"
    >
      <a-alert
        v-if="priorAssayHintForFeed"
        class="prior-assay-hint"
        type="info"
        show-icon
        :message="priorAssayHintForFeed.text"
      />
      <div class="modal-basic-card step-report-card">
        <div class="section-title">基本信息</div>
        <a-form layout="inline" class="horizontal-form">
          <a-row :gutter="[12, 8]" style="width: 100%">
            <a-col :span="12">
              <a-form-item label="阶段" required>
                <a-select
                  v-model:value="feedForm.stepNo"
                  size="small"
                  :options="feedStepOptions"
                  placeholder="请选择阶段"
                />
              </a-form-item>
            </a-col>
            <a-col :span="12">
              <a-form-item label="补加">
                <a-checkbox v-model:checked="feedForm.extra"
                  >带出其他阶段或未指定阶段的物料</a-checkbox
                >
              </a-form-item>
            </a-col>
          </a-row>
        </a-form>
        <p class="section-hint">{{ feedSourceHint }}</p>
      </div>

      <div class="feed-lines-title">投料明细</div>
      <p v-if="feedHasConvertByContent" class="section-hint feed-assay-hint">
        按{{ contentBasisLabel('含量') }}折算物料：「指导量」= 目标有效量 ÷ 批次{{
          contentBasisLabel('含量')
        }}（只读对照）。打开时实投为空，手填；改选批次后会按指导量带出，可改。理论量仍按配方假定{{
          contentBasisLabel('含量')
        }}。
      </p>
      <a-table
        :columns="feedDraftColumns"
        :data-source="feedLineDrafts"
        :pagination="false"
        size="small"
        bordered
        row-key="key"
        :scroll="{ x: 1980, y: 360 }"
        :row-class-name="(record) => (record.included === false ? 'draft-row-skipped' : '')"
        :locale="{ emptyText: '本阶段没有计划投料，可勾选补加或换阶段' }"
      >
        <template #headerCell="{ column }">
          <template v-if="column.key === 'included'">
            <a-checkbox
              :checked="feedIncludeHeaderChecked"
              :indeterminate="feedIncludeHeaderIndeterminate"
              :disabled="!feedLineDrafts.length"
              @change="(e) => onFeedIncludeCheckAll(e?.target?.checked)"
            >
              本次
            </a-checkbox>
          </template>
          <template v-else>{{ column.title }}</template>
        </template>
        <template #bodyCell="{ column, record, index }">
          <template v-if="column.key === 'included'">
            <div class="draft-include-cell">
              <a-checkbox
                :checked="record.included !== false"
                @change="(e) => (record.included = Boolean(e?.target?.checked))"
              />
            </div>
          </template>
          <template v-else-if="column.key === 'index'">{{ index + 1 }}</template>
          <template v-else-if="column.key === 'feedSource'">
            <a-select
              v-model:value="record.feedSource"
              size="small"
              style="width: 100%"
              :options="feedSourceOptionsForRow(record)"
              :disabled="record.included === false"
              @change="(val) => onFeedRowSourceChange(record, val)"
            />
          </template>
          <template v-else-if="column.key === 'feedLocation'">
            <a-select
              v-if="needsFeedSourceLocation(record)"
              v-model:value="record.locationId"
              size="small"
              allow-clear
              show-search
              option-filter-prop="label"
              :popup-match-select-width="false"
              :dropdown-style="{ minWidth: '360px' }"
              style="width: 100%"
              :options="feedLocationOptionsForItem(record.itemId, record.feedSource)"
              :placeholder="rowFifoOnly(record) ? '边搜边选库位/储罐' : '未选批时边搜边选库位/储罐'"
              :not-found-content="'暂无匹配的库存位置'"
              :disabled="record.included === false"
            >
              <template #dropdownRender="{ menuNode: menu }">
                <div>
                  <component :is="menu" />
                  <a-divider style="margin: 4px 0" />
                  <div
                    class="search-more-row"
                    :class="{ 'is-disabled': record.included === false }"
                    @mousedown.prevent
                    @click="record.included !== false && openFeedLocationPicker(record)"
                  >
                    选择更多
                  </div>
                </div>
              </template>
            </a-select>
            <span v-else class="muted">{{ feedLocationFollowText(record) }}</span>
          </template>
          <template v-else-if="column.key === 'batchId'">
            <a-select
              v-if="showFeedBatchSelect(record)"
              :value="feedBatchSelectValue(record)"
              mode="multiple"
              size="small"
              allow-clear
              show-search
              option-filter-prop="label"
              :max-tag-count="1"
              style="width: 100%"
              :options="batchOptionsForItem(record.itemId, record.feedSource)"
              :placeholder="feedBatchPlaceholder(record)"
              :disabled="record.included === false"
              @change="(val) => onFeedBatchSelectChange(record, val)"
            >
              <template #dropdownRender="{ menuNode: menu }">
                <div>
                  <component :is="menu" />
                  <a-divider style="margin: 4px 0" />
                  <div
                    class="search-more-row"
                    :class="{ 'is-disabled': record.included === false }"
                    @mousedown.prevent
                    @click="record.included !== false && openFeedBatchPicker(record)"
                  >
                    搜索更多（可多选）
                  </div>
                </div>
              </template>
            </a-select>
            <span v-else class="muted">按库位近效先出</span>
          </template>
          <template v-else-if="column.key === 'qty'">
            <a-input-number
              v-model:value="record.qty"
              size="small"
              :min="0"
              :step="0.001"
              :formatter="inputNumberFormatter"
              :parser="inputNumberParser"
              style="width: 100%"
              :addon-after="record.unit || 'kg'"
              placeholder="实投"
              :disabled="record.included === false"
            />
          </template>
          <template v-else-if="column.key === 'content'">
            <a-input-number
              v-model:value="record.contentPct"
              size="small"
              :min="0"
              :max="isConcentrationBasis() ? undefined : 100"
              :step="0.01"
              :formatter="inputNumberFormatter"
              :parser="inputNumberParser"
              style="width: 100%"
              :addon-after="contentBasisUnit()"
              :placeholder="feedContentPlaceholder(record)"
              :disabled="record.included === false"
              @change="() => onFeedContentPctChange(record)"
            />
          </template>
          <template v-else-if="column.key === 'guideQty'">
            <span :class="{ 'feed-guide-qty': record.convertByContent }">
              {{ feedGuideQtyText(record) }}
            </span>
          </template>
          <template v-else-if="column.key === 'qcNo'">
            <a-button
              v-if="record.qcTaskId || (record.qcNo && record.qcNo !== '—')"
              type="link"
              size="small"
              @click="openFeedBatchQc(record)"
            >
              {{ record.qcNo || '查看检单' }}
            </a-button>
            <span v-else>—</span>
          </template>
          <template v-else-if="column.key === 'qcResult'">
            <a
              v-if="record.qcTaskId || (record.qcNo && record.qcNo !== '—')"
              class="qc-link"
              @click="openFeedBatchQc(record)"
            >
              <a-tag
                v-if="record.qcResult && record.qcResult !== '—'"
                :color="inspectConclusionColor(record.qcResult)"
              >
                {{ record.qcResult }}
              </a-tag>
              <span v-else>查看化验单</span>
            </a>
            <a-tag
              v-else-if="record.qcResult && record.qcResult !== '—'"
              :color="inspectConclusionColor(record.qcResult)"
            >
              {{ record.qcResult }}
            </a-tag>
            <span v-else>—</span>
          </template>
          <template v-else-if="column.key === 'action'">
            <a-button
              type="link"
              size="small"
              danger
              :disabled="feedLineDrafts.length <= 1"
              @click="removeFeedDraftRow(record)"
              >删除</a-button
            >
          </template>
        </template>
      </a-table>

      <div class="feed-history-block">
        <div class="feed-lines-title feed-history-title">
          <span
            >本阶段投料记录{{
              feedModalHistoryRows.length ? `（${feedModalHistoryRows.length}）` : ''
            }}</span
          >
          <a-button type="link" size="small" @click="feedHistoryCollapsed = !feedHistoryCollapsed">
            {{ feedHistoryCollapsed ? '展开 ▾' : '收起 ▴' }}
          </a-button>
        </div>
        <a-table
          v-show="!feedHistoryCollapsed"
          class="feed-modal-history-table"
          :columns="feedModalHistoryColumns"
          :data-source="feedModalHistoryRows"
          :pagination="false"
          size="small"
          bordered
          row-key="key"
          :scroll="{ x: 1480, y: 260 }"
          :locale="{ emptyText: '本阶段还没有过账记录' }"
        >
          <template #bodyCell="{ column, record }">
            <template v-if="column.key === 'seq'">{{ record.seq }}</template>
            <template v-else-if="column.key === 'feedSource'">
              <a-tag v-if="record.feedSourceLabel !== '—'" color="processing">
                {{ record.feedSourceLabel }}
              </a-tag>
              <span v-else>—</span>
            </template>
            <template v-else-if="column.key === 'deductMode'">
              <a-tag v-if="record.deductModeLabel !== '—'" :color="record.deductModeColor">
                {{ record.deductModeLabel }}
              </a-tag>
              <span v-else>—</span>
            </template>
            <template v-else-if="column.key === 'qcNo'">
              <a-button
                v-if="record.qcTaskId || (record.qcNo && record.qcNo !== '—')"
                type="link"
                size="small"
                @click="openFeedBatchQc(record)"
              >
                {{ record.qcNo || '查看检单' }}
              </a-button>
              <span v-else>—</span>
            </template>
            <template v-else-if="column.key === 'content'">
              <span>{{ record.contentText }}</span>
              <a-button
                v-if="record.contentPending && order.status === 'running'"
                type="link"
                size="small"
                @click="openFeedContentPatch(record)"
              >
                补录{{ contentBasisLabel() }}
              </a-button>
            </template>
            <template v-else-if="column.key === 'qcAttrs'">
              {{ record.qcAttrText || '—' }}
            </template>
            <template v-else-if="column.key === 'action'">
              <a-button
                v-if="order.status === 'running' && record.feedId"
                type="link"
                size="small"
                danger
                :disabled="feedSaving"
                @click="confirmDeleteFeedPosting(record)"
              >
                删除
              </a-button>
              <span v-else>—</span>
            </template>
          </template>
        </a-table>
      </div>
      <template #footer>
        <a-button :disabled="feedSaving" @click="openFeed = false">取消</a-button>
        <a-button
          type="primary"
          :loading="feedSaving"
          :disabled="feedSaving"
          @click="saveFeed({ close: true })"
        >
          确认并关闭
        </a-button>
        <a-button :loading="feedSaving" :disabled="feedSaving" @click="saveFeed({ close: false })">
          确认并继续
        </a-button>
      </template>
    </a-modal>

    <SelectMaterialBatchModal
      v-model:open="feedBatchPickerOpen"
      :item-id="feedBatchPickerRow?.itemId || ''"
      :unit-label="feedBatchPickerRow?.unit || 'kg'"
      :order="order"
      :feed-source="feedBatchPickerRow?.feedSource || 'fresh'"
      :selected-ids="feedBatchPickerSelectedIds"
      @selected="onFeedBatchesPicked"
    />

    <SelectFeedLocationModal
      v-model:open="feedLocationPickerOpen"
      :item-id="feedLocationPickerRow?.itemId || ''"
      :unit-label="feedLocationPickerRow?.unit || 'kg'"
      :order="order"
      :feed-source="normalizeRowFeedSource(feedLocationPickerRow?.feedSource)"
      :selected-id="feedLocationPickerRow?.locationId || ''"
      @selected="onFeedLocationPicked"
    />

    <a-modal
      :open="assayOpen"
      :title="`化验清单 · ${assayStep?.name || ''}`"
      :width="assayModalWidth"
      wrap-class-name="batch-assay-modal-wrap"
      class="batch-assay-modal"
      :mask-closable="false"
      destroy-on-close
      @cancel="assayOpen = false"
    >
      <a-alert
        v-if="priorAssayHintForAssay"
        class="prior-assay-hint"
        type="info"
        show-icon
        :message="priorAssayHintForAssay.text"
      />
      <div class="modal-basic-card step-report-card">
        <div class="section-title">本步必做 / 可做化验</div>
        <p class="section-hint">
          下列为过程检清单（投料前核对、中控取样、转序放行）。投料前核对按本步投料物料选料；中控取样、转序放行按默认产出。每个方案先展示一行，化验物料可多选，点「发起」后一种物料一张检单。记录项可再点「添加化验」，只选尚未开启或上次未通过的物料。硬门禁仅可发起一次。硬门禁下，已发起的物料最新结果都要合格才能确认本步。产出检请在本步「产出」过账时按产出行勾选并发起。取样位置按行选填，点「发起」时写入对应检单。
        </p>
        <p class="section-meta">工序设备：{{ assayEquipmentText }}</p>
        <a-table
          :columns="assayChecklistColumns"
          :data-source="assayChecklistRows"
          :pagination="false"
          size="small"
          :locale="{ emptyText: '本步未配置过程检方案' }"
          row-key="rowKey"
        >
          <template #bodyCell="{ column, record }">
            <template v-if="column.key === 'typeLabel'">
              <a-select
                v-if="record.schemePickable"
                :value="record.schemeId || undefined"
                size="small"
                :options="record.schemeOptions"
                placeholder="请选择方案"
                style="width: 100%"
                @change="(val) => onAssayDraftSchemeChange(record, val)"
              />
              <span v-else>{{ record.typeLabel || '—' }}</span>
            </template>
            <template v-else-if="column.key === 'gate'">
              <a-tag :color="record.hardGate ? 'warning' : 'default'">{{ record.gateLabel }}</a-tag>
            </template>
            <template v-else-if="column.key === 'assayItem'">
              <a-select
                v-if="record.canStart"
                v-model:value="assayPickByRow[record.rowKey]"
                mode="multiple"
                size="small"
                allow-clear
                show-search
                option-filter-prop="label"
                :options="record.itemOptions"
                :max-tag-count="2"
                placeholder="请选择化验物料"
                style="width: 100%"
              />
              <span v-else>{{ record.itemLabel || '—' }}</span>
            </template>
            <template v-else-if="column.key === 'sampleLocation'">
              <a-input
                v-if="record.canStart"
                v-model:value="assaySampleLocationByScheme[record.rowKey]"
                size="small"
                allow-clear
                placeholder="选填"
              />
              <span v-else>{{ record.sampleLocation || '—' }}</span>
            </template>
            <template v-else-if="column.key === 'status'">
              <div v-if="record.sheets?.length" class="assay-sheet-stack">
                <div
                  v-for="sheet in record.sheets"
                  :key="sheet.taskId || sheet.itemId"
                  class="assay-sheet-line"
                >
                  <span class="assay-sheet-name">{{ sheet.itemLabel }}</span>
                  <a-tag :color="sheet.statusColor">{{ sheet.statusLabel }}</a-tag>
                  <a-button
                    v-if="sheet.taskId"
                    type="link"
                    size="small"
                    @click="openAssayQcPreview(sheet.taskId)"
                  >
                    {{ sheet.qcNo || '检单' }}
                  </a-button>
                </div>
              </div>
              <a-tag v-else :color="record.statusColor">{{ record.statusLabel }}</a-tag>
            </template>
            <template v-else-if="column.key === 'action'">
              <a-button
                v-if="record.canStart"
                type="link"
                size="small"
                :loading="assayStartingId === record.rowKey"
                @click="startAssayFromChecklist(record, assayStep)"
              >
                发起
              </a-button>
              <a-button
                v-if="record.extraDraft"
                type="link"
                size="small"
                @click="removeAssayDraftRow(record.rowKey)"
                >删除</a-button
              >
              <span v-else-if="record.hardGate && record.sheets?.length" class="muted">已发起</span>
              <span v-else-if="!record.canStart && !record.sheets?.length">—</span>
            </template>
          </template>
        </a-table>
        <div v-if="canAddAssayRow" class="assay-add-row">
          <a-button size="small" @click="addAssayLaunchRow(assayStep)">添加化验</a-button>
        </div>
        <a-alert
          v-if="assayFinishedHint"
          style="margin-top: 12px"
          type="info"
          show-icon
          :message="assayFinishedHint"
        />
      </div>
      <template #footer>
        <a-button @click="assayOpen = false">取消</a-button>
        <a-button type="primary" ghost @click="assayOpen = false">确认并关闭</a-button>
        <a-button type="primary" @click="keepAssayModalOpen">确认</a-button>
      </template>
    </a-modal>

    <BatchLabelPrintModal v-model:open="batchLabelPrintOpen" :items="batchLabelItems" />

    <a-modal
      :open="isOutputRegisterPage || openOutput"
      :width="isOutputRegisterPage ? '100%' : outputModalWidth"
      :mask="!isOutputRegisterPage"
      :mask-closable="false"
      :closable="!isOutputRegisterPage && !outputSaving"
      :footer="isOutputRegisterPage ? null : undefined"
      :get-container="outputModalGetContainer"
      destroy-on-close
      :wrap-class-name="
        isOutputRegisterPage ? 'output-register-page-embed' : 'output-register-modal-wrap'
      "
      @cancel="onOutputSurfaceCancel"
    >
      <template v-if="!isOutputRegisterPage" #title>
        <div class="output-modal-title-row">
          <span class="output-modal-title-text">产出登记</span>
          <a-button
            type="link"
            size="small"
            class="output-modal-open-tab"
            :disabled="outputSaving || !order?.id"
            @click="openOutputRegisterInAppTab"
          >
            在新标签页打开
          </a-button>
        </div>
      </template>
      <div class="modal-basic-card step-report-card">
        <div class="section-title">基本信息</div>
        <a-form layout="inline" class="horizontal-form">
          <a-row :gutter="[12, 8]" style="width: 100%">
            <a-col :span="12">
              <a-form-item label="阶段" required>
                <a-select
                  v-model:value="outputForm.stepNo"
                  size="small"
                  :options="outputStepOptions"
                  placeholder="产出工序"
                />
              </a-form-item>
            </a-col>
            <a-col :span="12">
              <a-form-item label="补加">
                <a-checkbox v-model:checked="outputForm.extra"
                  >带出其他阶段或未指定阶段的产出</a-checkbox
                >
              </a-form-item>
            </a-col>
            <a-col :span="24">
              <a-form-item label="当前异常偏差">
                <span class="info-value">{{ order.deviation || '—' }}</span>
              </a-form-item>
            </a-col>
            <a-col :span="24">
              <a-form-item label="补充异常偏差">
                <a-input
                  v-model:value="deviation"
                  size="small"
                  allow-clear
                  placeholder="可选：有新情况再填；将追加到整单记录，不覆盖历史"
                />
              </a-form-item>
            </a-col>
          </a-row>
        </a-form>
        <p class="section-hint">
          登记即选处理方式与位置：回用进回流料池；下游待投不进回流池。用途未定时选留位待判，后再确认去向。硬门禁不挡选型，化验未合格前不可回流投/下游投/确认最终去向（废弃除外）。每次过账勾选发起化验时，为本产出批单独建检单。
          选下游待投后，投同一种料的执行中指令把来源切到「上游产出」，同物料、还有余量、没过期、硬门禁化验已过的批就能选。
        </p>
      </div>

      <div class="feed-lines-title">本次登记</div>
      <a-table
        :columns="expectColumns"
        :data-source="outputDrafts"
        :pagination="false"
        size="small"
        bordered
        row-key="key"
        :scroll="{ x: 1920 }"
        :row-class-name="(record) => (record.included === false ? 'draft-row-skipped' : '')"
        :locale="{ emptyText: '本阶段没有计划产出，可勾选补加或换阶段' }"
      >
        <template #headerCell="{ column }">
          <template v-if="column.key === 'included'">
            <a-checkbox
              :checked="outputIncludeHeaderChecked"
              :indeterminate="outputIncludeHeaderIndeterminate"
              :disabled="!outputDrafts.length"
              @change="(e) => onOutputIncludeCheckAll(e?.target?.checked)"
            >
              本次
            </a-checkbox>
          </template>
          <template v-else-if="column.key === 'inboundQc'">
            <!-- 勾选与文案拆开，避免窄列把「产出化验」截成「产出」 -->
            <div class="output-assay-header">
              <a-checkbox
                :checked="outputAssayHeaderChecked"
                :indeterminate="outputAssayHeaderIndeterminate"
                :disabled="!outputAssayToggleableRows.length"
                @change="(e) => onOutputAssayCheckAll(e?.target?.checked)"
              />
              <span class="output-assay-header-text">产出化验</span>
            </div>
          </template>
          <template v-else>{{ column.title }}</template>
        </template>
        <template #bodyCell="{ column, record }">
          <template v-if="column.key === 'included'">
            <div class="draft-include-cell">
              <a-checkbox
                :checked="record.included !== false"
                @change="(e) => (record.included = Boolean(e?.target?.checked))"
              />
            </div>
          </template>
          <template v-else-if="column.key === 'outputGate'">
            <!-- 手勾发起：可选记录/硬门禁；配方必检：只读展示 -->
            <a-select
              v-if="canPickOutputDraftGate(record)"
              :value="record.assayHardGate ? PROCESS_GATE_HARD : PROCESS_GATE_RECORD"
              size="small"
              style="width: 100%"
              :options="PROCESS_GATE_SHORT_OPTIONS"
              :disabled="record.included === false"
              @change="(v) => onOutputDraftGateChange(record, v)"
            />
            <a-tag v-else-if="outputDraftGateMeta(record).hard" color="warning">硬门禁</a-tag>
            <a-tag v-else-if="outputDraftGateMeta(record).record">记录</a-tag>
            <span v-else>—</span>
          </template>
          <template v-else-if="column.key === 'disposition'">
            <a-select
              v-model:value="record.disposition"
              size="small"
              style="width: 100%"
              :options="outputDispositionOptionsFor(record)"
              placeholder="请选择"
              :disabled="record.included === false"
              @change="onOutputDispositionChange(record)"
            />
          </template>
          <template v-else-if="column.key === 'destinationKind'">
            <a-select
              v-if="createsOutputBatchDisposition(record.disposition)"
              v-model:value="record.destinationKind"
              size="small"
              style="width: 100%"
              :dropdown-match-select-width="false"
              :options="listOutputDestinationKindOptions(record.disposition)"
              placeholder="去向类型"
              :disabled="record.included === false"
              @change="onOutputDestinationKindChange(record)"
            />
            <span v-else>—</span>
          </template>
          <template v-else-if="column.key === 'destinationDetail'">
            <div
              v-if="createsOutputBatchDisposition(record.disposition)"
              class="output-destination-detail"
            >
              <template v-if="record.destinationKind === OUTPUT_DESTINATION_KIND.STEP_WIP">
                <a-select
                  v-if="stepEquipmentOptionFor(record)"
                  :value="stepEquipmentOptionFor(record).value"
                  size="small"
                  disabled
                  :options="[stepEquipmentOptionFor(record)]"
                  style="width: 100%"
                />
                <span v-else class="muted">本步未指定设备</span>
              </template>
              <EquipmentSearchSelect
                v-else-if="record.destinationKind === OUTPUT_DESTINATION_KIND.OTHER_EQUIP"
                v-model="record.equipmentId"
                :multiple="false"
                :options="outputEquipmentOptions"
                placeholder="边搜边选设备"
                :disabled="record.included === false"
                @change="onOutputDestinationEquipChange(record)"
              />
              <template v-else-if="record.destinationKind === OUTPUT_DESTINATION_KIND.ORDER_STEP">
                <a-select
                  :value="holdStepSelectValue(record)"
                  size="small"
                  allow-clear
                  show-search
                  option-filter-prop="label"
                  :placeholder="
                    order.productionRouteId ? '选择回填工序（可跨配方）' : '选择回填工序'
                  "
                  :options="outputHoldStepSelectOptions"
                  :disabled="record.included === false"
                  @change="(val) => onOutputHoldStepSelect(record, val)"
                />
                <EquipmentSearchSelect
                  v-model="record.equipmentId"
                  :multiple="false"
                  :options="outputEquipmentOptions"
                  placeholder="设备（可改）"
                  :disabled="record.included === false"
                  @change="onOutputDestinationEquipChange(record)"
                />
              </template>
              <a-select
                v-else-if="isStockDestinationKind(record.destinationKind)"
                v-model:value="record.locationId"
                size="small"
                allow-clear
                show-search
                option-filter-prop="label"
                style="width: 100%"
                :placeholder="
                  record.destinationKind === OUTPUT_DESTINATION_KIND.STOCK_TANK
                    ? '选择储罐'
                    : record.destinationKind === OUTPUT_DESTINATION_KIND.STOCK_WAREHOUSE
                      ? '选择仓库'
                      : outputDestinationRequiresLocation(record.disposition)
                        ? '必选库位'
                        : '选择仓/罐'
                "
                :options="
                  listOutputLocationOptions(record.disposition, {
                    destinationKind: record.destinationKind,
                  })
                "
                :disabled="record.included === false"
                :status="
                  outputDestinationRequiresLocation(record.disposition) &&
                  !record.locationId &&
                  record.included !== false
                    ? 'error'
                    : undefined
                "
                @change="onOutputDestinationTouch(record)"
              />
            </div>
            <span v-else>—</span>
          </template>
          <template v-else-if="column.key === 'actual'">
            <a-input-number
              v-model:value="record.actual"
              size="small"
              :min="0"
              :step="0.001"
              :formatter="inputNumberFormatter"
              :parser="inputNumberParser"
              :addon-after="record.unit || undefined"
              style="width: 100%"
              placeholder="实产"
              :disabled="record.included === false"
            />
          </template>
          <template v-else-if="column.key === 'content'">
            <a-input-number
              v-model:value="record.contentPct"
              size="small"
              :min="0"
              :max="isConcentrationBasis() ? undefined : 100"
              :step="0.01"
              :formatter="inputNumberFormatter"
              :parser="inputNumberParser"
              style="width: 100%"
              :addon-after="contentBasisUnit()"
              :placeholder="record.contentFromAssay ? '已从化验带出' : '选填/可后补'"
              :disabled="record.included === false"
            />
          </template>
          <template v-else-if="column.key === 'inboundQc'">
            <!-- 勾选与文案拆开，避免窄列把「发起化验」截成「发起」 -->
            <div class="output-assay-cell">
              <div class="output-assay-row">
                <a-checkbox
                  :checked="(record.assayScopes || []).includes('成品检')"
                  :disabled="record.assayLocked || record.included === false"
                  @change="(e) => onOutputAssayCheck(record, e?.target?.checked)"
                />
                <span class="output-assay-label">{{
                  record.assayLocked ? '配方必检' : '发起化验'
                }}</span>
              </div>
              <span
                v-if="record.hasCompletedAssay && !(record.assayScopes || []).includes('成品检')"
                class="muted"
              >
                可带出含量；勾选发起则为本次产出新建检单
              </span>
            </div>
          </template>
        </template>
      </a-table>

      <div class="feed-history-block">
        <div class="feed-lines-title feed-history-title">
          <span
            >本阶段已登记明细{{
              outputModalHistoryRows.length
                ? `（${filteredOutputModalHistoryRows.length}/${outputModalHistoryRows.length}）`
                : ''
            }}</span
          >
          <a-space :size="8">
            <a-button
              size="small"
              type="primary"
              :disabled="!outputHistorySpawnSelectedKeys.length || outputSaving"
              @click="openMergeSpawnFromHistory"
            >
              合并开下游{{
                outputHistorySpawnSelectedKeys.length
                  ? ` (${outputHistorySpawnSelectedKeys.length})`
                  : ''
              }}
            </a-button>
            <a-button
              type="link"
              size="small"
              @click="outputHistoryCollapsed = !outputHistoryCollapsed"
            >
              {{ outputHistoryCollapsed ? '展开 ▾' : '收起 ▴' }}
            </a-button>
          </a-space>
        </div>
        <a-form
          v-show="!outputHistoryCollapsed"
          layout="inline"
          class="history-filter-form"
          @submit.prevent="applyHistoryFilters"
        >
          <a-form-item label="关键词">
            <a-input
              v-model:value="historyFilterDraft.keyword"
              size="small"
              allow-clear
              placeholder="物料名称/编码/批次号"
              style="width: 180px"
              @press-enter="applyHistoryFilters"
            />
          </a-form-item>
          <a-form-item label="检单状态">
            <a-select
              v-model:value="historyFilterDraft.qcStatus"
              size="small"
              allow-clear
              placeholder="全部"
              style="width: 120px"
              :options="historyQcStatusFilterOptions"
            />
          </a-form-item>
          <a-form-item label="检单结论">
            <a-select
              v-model:value="historyFilterDraft.conclusion"
              size="small"
              allow-clear
              placeholder="全部"
              style="width: 120px"
              :options="historyConclusionFilterOptions"
            />
          </a-form-item>
          <a-form-item class="history-filter-actions">
            <a-space :size="8">
              <a-button type="primary" size="small" html-type="submit">搜索</a-button>
              <a-button size="small" @click="resetHistoryFilters">重置</a-button>
            </a-space>
          </a-form-item>
        </a-form>
        <a-table
          v-show="!outputHistoryCollapsed"
          class="feed-modal-history-table"
          :columns="outputModalHistoryColumns"
          :data-source="filteredOutputModalHistoryRows"
          :pagination="false"
          size="small"
          bordered
          row-key="key"
          :scroll="{ x: 2240, y: 240 }"
          :row-selection="outputHistorySpawnRowSelection"
          :locale="{
            emptyText: outputModalHistoryRows.length
              ? '无符合条件的登记记录'
              : '本阶段还没有登记记录',
          }"
        >
          <template #bodyCell="{ column, record }">
            <template v-if="column.key === 'seq'">{{ record.seq }}</template>
            <template v-else-if="column.key === 'content'">
              <div class="history-content-cell">
                <span>{{ record.contentText }}</span>
                <a-button
                  v-if="record.contentPending && order.status === 'running'"
                  type="link"
                  size="small"
                  class="history-content-action"
                  @click="openOutputContentPatch(record)"
                >
                  补录{{ contentBasisLabel() }}
                </a-button>
              </div>
            </template>
            <template v-else-if="column.key === 'qcAttrs'">
              {{ record.qcAttrText || '—' }}
            </template>
            <template v-else-if="column.key === 'qcTaskStatus'">
              <a-tag v-if="record.qcTaskStatusLabel !== '—'" :color="record.qcTaskStatusColor">{{
                record.qcTaskStatusLabel
              }}</a-tag>
              <span v-else>—</span>
            </template>
            <template v-else-if="column.key === 'inspectConclusion'">
              <a-tag
                v-if="record.inspectConclusion && record.inspectConclusion !== '—'"
                :color="inspectConclusionColor(record.inspectConclusion)"
                >{{ record.inspectConclusion }}</a-tag
              >
              <span v-else>—</span>
            </template>
            <template v-else-if="column.key === 'qcLinks'">
              <template v-if="record.qcLinks?.length">
                <a-button
                  v-for="link in record.qcLinks"
                  :key="link.taskId || link.qcNo"
                  type="link"
                  size="small"
                  @click="goQcTask(link.taskId, link.qcNo)"
                >
                  {{ link.qcNo }}
                </a-button>
              </template>
              <span v-else>—</span>
            </template>
            <template v-else-if="column.key === 'action'">
              <a-button
                v-if="record.canSpawnBranch && spawnBranchOrderEnabled"
                type="link"
                size="small"
                @click="spawnBranchOrder(record)"
              >
                开下游
              </a-button>
              <a-button
                v-if="canDeleteOutputHistory(record)"
                type="link"
                size="small"
                danger
                :disabled="outputSaving"
                @click="confirmDeleteOutputPosting(record)"
              >
                删除
              </a-button>
              <span
                v-else-if="
                  !(record.canSpawnBranch && spawnBranchOrderEnabled) &&
                  (record.branchOrderId || record.branchBatchNo)
                "
                class="muted"
                >已开下游</span
              >
              <span v-else-if="!(record.canSpawnBranch && spawnBranchOrderEnabled)">—</span>
            </template>
          </template>
        </a-table>
        <p v-show="!outputHistoryCollapsed" class="section-hint history-delete-hint">
          以下情况已过账产出不支持删除：① 本阶段已确认；② 已开下游指令；③
          关联生产入库单已确认入库（或非待入库）；④ 产出批次已被后续消耗。指令非执行中时不可删。
        </p>
      </div>

      <div class="output-qc-list-block">
        <div class="feed-lines-title feed-history-title">
          <span
            >关联产出化验单{{
              outputRelatedQcRows.length ? `（${outputRelatedQcRows.length}）` : ''
            }}</span
          >
        </div>
        <a-table
          :columns="outputRelatedQcColumns"
          :data-source="outputRelatedQcRows"
          :pagination="false"
          size="small"
          bordered
          row-key="key"
          :locale="{ emptyText: '本阶段暂无关联产出化验单；勾选「发起产出化验」并确认后生成' }"
        >
          <template #bodyCell="{ column, record }">
            <template v-if="column.key === 'status'">
              <a-tag :color="record.statusColor" size="small">{{ record.statusLabel }}</a-tag>
            </template>
            <template v-else-if="column.key === 'qcNo'">
              <a-button
                v-if="record.taskId || record.qcNo"
                type="link"
                size="small"
                @click="goQcTask(record.taskId, record.qcNo)"
              >
                {{ record.qcNo || '查看' }}
              </a-button>
              <span v-else>—</span>
            </template>
          </template>
        </a-table>
      </div>
      <template v-if="!isOutputRegisterPage" #footer>
        <a-button :disabled="outputSaving" @click="onOutputSurfaceCancel">取消</a-button>
        <a-button
          type="primary"
          :loading="outputSaving"
          :disabled="outputSaving"
          @click="saveOutput({ close: true })"
        >
          确认并关闭
        </a-button>
        <a-button
          :loading="outputSaving"
          :disabled="outputSaving"
          @click="saveOutput({ close: false })"
        >
          确认并继续
        </a-button>
      </template>
    </a-modal>
    <a-modal
      :open="deviationLogsOpen"
      title="异常偏差历史"
      :width="520"
      :footer="null"
      destroy-on-close
      @cancel="deviationLogsOpen = false"
    >
      <a-timeline v-if="(order.deviationLogs || []).length">
        <a-timeline-item
          v-for="(log, idx) in [...(order.deviationLogs || [])].reverse()"
          :key="idx"
        >
          <div class="deviation-log-meta">
            <span>{{ log.at || '—' }}</span>
            <span v-if="log.operator"> · {{ log.operator }}</span>
          </div>
          <div class="deviation-log-text">{{ log.text || '—' }}</div>
        </a-timeline-item>
      </a-timeline>
      <a-empty v-else description="暂无历史记录" />
    </a-modal>
    <a-modal
      :open="decideOpen"
      title="确认产出去向"
      :width="520"
      :mask-closable="false"
      destroy-on-close
      :confirm-loading="decideSaving"
      @cancel="closeDecideDisposition"
      @ok="saveDecideDisposition"
    >
      <div class="modal-basic-card">
        <div class="section-title">基本信息</div>
        <a-form layout="inline" class="horizontal-form">
          <a-row :gutter="[12, 8]" style="width: 100%">
            <a-col :span="24">
              <a-form-item label="产出">
                <span>{{ decideForm.itemLabel || '—' }}</span>
              </a-form-item>
            </a-col>
            <a-col :span="24">
              <a-form-item label="批次号">
                <span>{{ decideForm.batchNo || '—' }}</span>
              </a-form-item>
            </a-col>
            <a-col :span="24">
              <a-form-item label="检验结论">
                <a-tag
                  v-if="decideForm.inspectConclusion && decideForm.inspectConclusion !== '—'"
                  :color="inspectConclusionColor(decideForm.inspectConclusion)"
                  >{{ decideForm.inspectConclusion }}</a-tag
                >
                <span v-else>—</span>
              </a-form-item>
            </a-col>
            <a-col :span="24">
              <a-form-item label="最终去向" required>
                <a-select
                  v-model:value="decideForm.disposition"
                  size="small"
                  style="width: 100%"
                  :options="finalDispositionOptions"
                  placeholder="下游待投 / 留位待判 / 回用 / 入库…"
                  @change="onDecideDispositionChange"
                />
              </a-form-item>
            </a-col>
            <a-col :span="24">
              <a-form-item
                label="库位"
                :required="outputDestinationRequiresLocation(decideForm.disposition)"
              >
                <a-select
                  v-model:value="decideForm.locationId"
                  size="small"
                  allow-clear
                  show-search
                  option-filter-prop="label"
                  style="width: 100%"
                  :options="locationOptionsFor(decideForm.disposition)"
                  :placeholder="locationPlaceholder(decideForm.disposition)"
                />
              </a-form-item>
            </a-col>
          </a-row>
        </a-form>
        <p class="section-hint">
          留位待判行在此确认最终去向；仅入库类须选库位。硬门禁未合格时不能确认下游待投 / 回用 / 再提
          / 入库，仅可废弃。「下游待投」不进回流料池；「回用」进回流料池。
        </p>
      </div>
    </a-modal>
    <a-modal
      :open="feedContentPatchOpen"
      :title="`补录投料${contentBasisLabel()}`"
      :width="400"
      :mask-closable="false"
      destroy-on-close
      ok-text="保存"
      :confirm-loading="feedContentPatchSaving"
      @cancel="closeFeedContentPatch"
      @ok="saveFeedContentPatch"
    >
      <div class="modal-basic-card">
        <div class="section-title">基本信息</div>
        <a-form layout="inline" class="horizontal-form">
          <a-row :gutter="[12, 8]" style="width: 100%">
            <a-col :span="24">
              <a-form-item label="批次">
                <span>{{ feedContentPatch.batchNo || '—' }}</span>
              </a-form-item>
            </a-col>
            <a-col :span="24">
              <a-form-item :label="contentBasisLabel()" required>
                <a-input-number
                  v-model:value="feedContentPatch.contentPct"
                  size="small"
                  :min="0"
                  :max="isConcentrationBasis() ? undefined : 100"
                  :step="0.01"
                  :formatter="inputNumberFormatter"
                  :parser="inputNumberParser"
                  style="width: 100%"
                  :addon-after="contentBasisUnit()"
                  :placeholder="`请输入${contentBasisLabel()}`"
                />
              </a-form-item>
            </a-col>
          </a-row>
        </a-form>
        <p class="section-hint">
          可手填；也可等过程检带{{ contentBasisLabel() }}字段完成后再自动回填。两种方式不互斥。
        </p>
      </div>
    </a-modal>
    <a-modal
      :open="outputContentPatchOpen"
      :title="`补录产出${contentBasisLabel()}`"
      :width="400"
      :mask-closable="false"
      destroy-on-close
      ok-text="保存"
      :confirm-loading="outputContentPatchSaving"
      @cancel="closeOutputContentPatch"
      @ok="saveOutputContentPatch"
    >
      <div class="modal-basic-card">
        <div class="section-title">基本信息</div>
        <a-form layout="inline" class="horizontal-form">
          <a-row :gutter="[12, 8]" style="width: 100%">
            <a-col :span="24">
              <a-form-item label="批次">
                <span>{{ outputContentPatch.batchNo || '—' }}</span>
              </a-form-item>
            </a-col>
            <a-col :span="24">
              <a-form-item :label="contentBasisLabel()" required>
                <a-input-number
                  v-model:value="outputContentPatch.contentPct"
                  size="small"
                  :min="0"
                  :max="isConcentrationBasis() ? undefined : 100"
                  :step="0.01"
                  :formatter="inputNumberFormatter"
                  :parser="inputNumberParser"
                  style="width: 100%"
                  :addon-after="contentBasisUnit()"
                  :placeholder="`请输入${contentBasisLabel()}`"
                />
              </a-form-item>
            </a-col>
          </a-row>
        </a-form>
        <p class="section-hint">
          可手填；也可等产出化验带{{ contentBasisLabel() }}字段完成后再自动回填。两种方式不互斥。
        </p>
      </div>
    </a-modal>
    <ConfirmReleaseBatchModal v-model:open="confirmOpen" :order-id="order.id" />
    <PendingBatchEditModal v-model:open="editOpen" :order-id="order.id" />
    <ConfirmReleaseBatchModal
      v-model:open="downstreamConfirmOpen"
      :order-id="downstreamModalOrderId"
    />
    <PendingBatchEditModal v-model:open="downstreamEditOpen" :order-id="downstreamModalOrderId" />
    <a-modal
      :open="terminateOpen"
      :title="terminateModalTitle"
      :width="520"
      :mask-closable="false"
      destroy-on-close
      ok-text="终止"
      ok-type="danger"
      :ok-button-props="{ disabled: terminateBlockers.length > 0, loading: terminateSubmitting }"
      cancel-text="取消"
      @cancel="closeTerminateModal"
      @ok="submitTerminate"
    >
      <div class="modal-basic-card">
        <div class="section-title">终止说明</div>
        <p class="section-hint">
          终止后状态为「已终止」，不可恢复；已投料不冲回库存；设备占釜将释放。有未结清项时不能终止。
        </p>
        <a-form layout="inline" class="horizontal-form">
          <a-row :gutter="[12, 8]" style="width: 100%">
            <a-col :span="24">
              <a-form-item label="原因" class="remark-item">
                <a-textarea
                  v-model:value="terminateReason"
                  :rows="2"
                  size="small"
                  placeholder="选填"
                  allow-clear
                />
              </a-form-item>
            </a-col>
          </a-row>
        </a-form>
        <div v-if="terminateBlockers.length" class="terminate-blockers">
          <div class="section-title">未结清项（须先处理）</div>
          <ul>
            <li v-for="(tip, idx) in terminateBlockers" :key="idx">{{ tip }}</li>
          </ul>
        </div>
        <div v-else class="section-hint">当前无未结清项，可以终止。</div>
      </div>
    </a-modal>
  </FormCreateShell>
  <a-empty v-else description="未找到批次指令" />
</template>

<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { message, Modal } from 'ant-design-vue'
import FormCreateShell from '@/components/FormCreateShell.vue'
import { currentProcessStep } from '@/utils/processRouteBoard'
import DetailSectionCard from '@/components/DetailSectionCard.vue'
import ListFilterBar from '@/components/ListFilterBar.vue'
import { useFormCreatePage } from '@/composables/useFormCreatePage'
import { useTabs } from '@/composables/useTabs'
import { formatOperatorLabel } from '@/utils/operationLog'
import {
  formatStepParams,
  getFormula,
  itemLabel,
  itemMasterCard,
  itemUnit,
  OUTPUT_ROLE_LABEL,
  OUTPUT_DISPOSITION_LABEL,
  OUTPUT_DISPOSITION_OPTIONS,
  createsOutputBatchDisposition,
  isPendingDecideDisposition,
  isStockOutputDisposition,
  normalizeOutputAssayScopes,
  normalizeOutputDisposition,
  stepParamRows,
} from '@/store/processFormulaStore'
import {
  formatNumber,
  formatQtyWithUnit,
  inputNumberFormatter,
  inputNumberParser,
  roundNumber,
} from '@/utils/numberFormat'
import {
  displayInspectConclusion,
  inspectConclusionColor,
  isInspectConclusionPass,
} from '@/utils/inspectConclusion'
import { resolveBatchInspectInfo } from '@/utils/resolveBatchInspect'
import { openQcDocDetail } from '@/utils/openQcDocDetail'
import BatchLabelPrintModal from '@/views/inventory/components/BatchLabelPrintModal.vue'
import { canPrintOutputBatchLabel, toOutputBatchLabelItem } from '@/utils/outputBatchLabelPrint'
import {
  allocateSuggestedFeedQtys,
  basisDivisor,
  contentAsFraction,
  hasBasisMeasure,
  round3,
  suggestActualFeedQty,
} from '@/utils/processBatchMath'
import { orderFeedOutputRatio, orderMetalRecoveryRate } from '@/utils/batchOrderMetrics'
import {
  canMergeSpawnOutputs,
  canSpawnBranchFromOutput,
  hasDownstreamSpawnConfig,
  intersectDownstreamFormulaIds,
  needsDecideOnSpawn,
  normalizeDownstreamSpawn,
  outputDownstreamAllocatedQty,
  outputDownstreamRemainQty,
  planDownstreamCharges,
  spawnBlockedReason,
  withDownstreamSpawnFromPlan,
} from '@/utils/outputDownstreamSpawn'
import {
  ORDER_STATUS_LABEL,
  addExtraStageCharge,
  isRouteEntryStage,
  listFormulaChargeOrders,
  listMainCharges,
  listRouteFormulaOrders,
  cancelBatchOrder,
  listBatchTerminateBlockers,
  terminateBatchOrder,
  isBatchOrderClosedStatus,
  allRouteStepsConfirmed,
  completeOrder,
  confirmOutputDisposition,
  deletePendingOrder,
  completionErrors,
  confirmStep,
  effectiveParamRound,
  lastRoundParamActuals,
  matchParamActual,
  maxStepParamRound,
  saveStepParams,
  setBatchStepEnabled,
  stepFeedConfirmErrors,
  stepOutputConfirmErrors,
  stepParamActualsForStep,
  stepParamConfirmErrors,
  stepSequenceConfirmErrors,
  routeUpstreamOperateErrors,
  stepProcessHardGateBlocked,
  createBranchOrderFromOutputs,
  createReextract,
  deleteFeedPosting,
  deleteOutputPosting,
  getBatchOrder,
  getStepQcLink,
  getStepQcRecords,
  isOutputAssayHardGate,
  listOutputQcRecordsForRow,
  listRouteHoldChildren,
  backfillFeedContentFromAssay,
  backfillOutputContentFromAssay,
  extractContentFractionFromQcTask,
  postFeeds,
  postOutput,
  releaseOrder,
  resolveStepEquipmentCandidates,
} from '@/store/batchInstructionStore'
import { resolveDefaultExecutors, resolveProcessForStep } from '@/store/processConfigStore'
import { deviceLabelById, equipmentState, getDeviceById } from '@/store/equipmentStore'
import { EQUIPMENT_OCCUPY_STATUS, EQUIPMENT_STATUS } from '@/mock/equipmentSeed'
import {
  formatProcessGate,
  normalizeProcessGate,
  PROCESS_GATE_HARD,
  PROCESS_GATE_RECORD,
  PROCESS_GATE_SHORT_OPTIONS,
} from '@/mock/processConfigSeed'
import {
  createOutputInboundQc,
  createProcessQcFromBatchStep,
  getQcTaskById,
  resolveQcTask,
  QC_TASK_RESULT,
  QC_TASK_STATUS,
} from '@/store/qcTaskStore'
import { qcBizScopeLabel } from '@/constants/qcBizScopeLabel'
import { formatWorkCenterLabel } from '@/store/workCenterStore'
import ConfirmReleaseBatchModal from '@/views/production/components/ConfirmReleaseBatchModal.vue'
import PendingBatchEditModal from '@/views/production/components/PendingBatchEditModal.vue'
import WorkOrderOwnerSelect from '@/views/production/components/WorkOrderOwnerSelect.vue'
import {
  assayTypeLabel,
  buildPriorInProcessAssayHint,
  isAssaySchemeHardGate,
  isFinishedAssayScheme,
  isProcessAssayScheme,
  resolveAssaySchemesForStep,
} from '@/utils/qcProcessConfig'
import {
  assayItemCandidatesForStep,
  defaultOutputItemLabel,
  isFeedCheckAssay,
  recordAssayItemKey,
  resolveProcessItemProfile,
} from '@/utils/processDefaultOutputs'
import { isQcConclusionField, isQcInspectRemarkField } from '@/utils/qcConclusionField'
import { formatFieldValueWithUnit } from '@/utils/qcFieldStandard'
import {
  contentBasisLabel,
  contentBasisUnit,
  formatBatchQcAttrs,
  isConcentrationBasis,
  withContentBasisTitles,
} from '@/utils/qcBatchWriteback'
import {
  getMaterialBatch,
  listFeedableBatches,
  resolveBatchLedgerAt,
  resolveBatchSourceTypeLabel,
  listFeedSourceLocations,
  listTanks,
  planFeedFifoAllocations,
} from '@/store/materialBatchStore'
import {
  PROCESS_FEED_DEDUCT_MODES,
  getFeedDeductModeForSource,
  functionParamState,
  isSpawnBranchOrderEnabled,
} from '@/store/functionParamStore'
import { canTerminateBatchOrders } from '@/utils/batchTerminatePermission'
import { resolveStepFormTemplate } from '@/utils/processFormTemplateSnapshot'
import {
  isProcessFormSystemField,
  resolveProcessFormSystemValue,
} from '@/utils/processFormSystemField'
import { PROCESS_FORM_SYSTEM_KEYS } from '@/mock/qcFieldLibrary'
import ProcessStepReportFields from '@/views/production/components/ProcessStepReportFields.vue'
import EquipmentSearchSelect from '@/views/product-process/components/EquipmentSearchSelect.vue'
import SelectMaterialBatchModal from '@/views/production/components/SelectMaterialBatchModal.vue'
import SelectFeedLocationModal from '@/views/production/components/SelectFeedLocationModal.vue'
import { filterTemplateFieldsBeyondFixed } from '@/utils/stepConfirmFixedFields'
import {
  OUTPUT_DESTINATION_KIND,
  applyOutputDestinationKind,
  formatOutputDestinationText,
  initOutputDestinationDraft,
  isStockDestinationKind,
  listOutputDestinationKindOptions,
  listOutputEquipmentOptions,
  listOutputLocationOptions,
  outputDestinationRequiresLocation,
  outputHoldStepOptions,
  parseHoldStepOptionValue,
  resolveHoldStepSelectValue,
  stepEquipmentOption,
  suggestDefaultOutputDestination,
} from '@/utils/outputDestination'
import dayjs from 'dayjs'

const route = useRoute()
const router = useRouter()
const batchLabelPrintOpen = ref(false)
const batchLabelItems = ref([])
const { openTab, closeTab } = useTabs()
const { goBack } = useFormCreatePage('/production/work-orders')
const pageOrder = computed(() => getBatchOrder(route.params.id))
const isRouteMain = computed(() => pageOrder.value?.instructionRole === 'route')
const routeFormulas = computed(() =>
  isRouteMain.value ? listRouteFormulaOrders(pageOrder.value.id) : [],
)
/**
 * 多配方主令聚合状态：根据所有子令推导，避免页头用「当前选中子令状态」冒充主令状态。
 */
const mainAggregateStatus = computed(() => {
  if (!isRouteMain.value) return pageOrder.value?.status
  if (pageOrder.value?.status === 'done') return 'done'
  if (pageOrder.value?.status === 'terminated') return 'terminated'
  const charges = listMainCharges(pageOrder.value.id, { includeCancelled: true })
  if (!charges.length) return pageOrder.value?.status
  const open = charges.filter((c) => !isBatchOrderClosedStatus(c.status))
  if (open.length && open.every((c) => c.status === 'done')) return 'done'
  if (open.some((c) => c.status === 'running')) return 'running'
  if (!open.length) {
    return charges.some((c) => c.status === 'terminated') ? 'terminated' : 'cancelled'
  }
  if (open.some((c) => c.status === 'pending_release')) return 'pending_release'
  return pageOrder.value?.status || 'pending_release'
})

/** 页头状态标签：多配方用主令聚合状态，单配方用当前指令状态 */
const headerStatus = computed(() =>
  isRouteMain.value ? mainAggregateStatus.value : order.value?.status,
)
/** 主令已完成 / 已终止 / 已作废：子令不允许再操作 */
const mainLocked = computed(() => {
  if (!isRouteMain.value) return false
  const st = mainAggregateStatus.value
  return st === 'done' || st === 'terminated' || st === 'cancelled'
})
const canTerminatePermission = computed(() => canTerminateBatchOrders())
/** 页头终止：单配方执行中，或主令聚合为执行中（级联未完成子令） */
const canShowHeaderTerminate = computed(() => {
  if (!canTerminatePermission.value) return false
  if (isRouteMain.value) return headerStatus.value === 'running'
  return order.value?.status === 'running'
})
/** 产出拉子批（生成下游指令）功能开关：关闭后隐藏下游指令相关 Tab、列、按钮 */
const spawnBranchOrderEnabled = isSpawnBranchOrderEnabled()
const selectedFormulaId = ref('')
const selectedChargeId = ref('')
const selectedStepKeys = ref([])
watch(
  routeFormulas,
  (rows) => {
    const fromQuery = String(route.query.formula || '')
    if (fromQuery && rows.some((row) => row.id === fromQuery)) {
      selectedFormulaId.value = fromQuery
      return
    }
    if (!rows.some((row) => row.id === selectedFormulaId.value)) {
      selectedFormulaId.value = rows[0]?.id || ''
    }
  },
  { immediate: true },
)
const routeCharges = computed(() =>
  selectedFormulaId.value
    ? listFormulaChargeOrders(selectedFormulaId.value, { includeCancelled: true })
    : [],
)
watch(
  routeCharges,
  (rows) => {
    if (!rows.some((row) => row.id === selectedChargeId.value)) {
      selectedChargeId.value = rows[0]?.id || ''
    }
  },
  { immediate: true },
)
const order = computed(() => {
  if (!isRouteMain.value) return pageOrder.value
  return getBatchOrder(selectedChargeId.value) || pageOrder.value
})
/** 锚点段槽数由计划决定；仅后段可在本主指令下加槽 */
const canAddExtraCharge = computed(() => {
  if (!isRouteMain.value || !routeCharges.value.length) return false
  if (mainLocked.value) return false
  const stageId = order.value?.stageId
  if (!stageId) return false
  return !isRouteEntryStage(pageOrder.value.id, stageId)
})
/** 多配方槽次区：下发当前选中子令（含再开一槽生成的待下发） */
const canReleaseSelectedCharge = computed(() => {
  const current = order.value
  if (!isRouteMain.value || !current || mainLocked.value) return false
  if (current.status !== 'pending_release') return false
  return (
    !current.feedHold || current.tankHold || !current.parentOrderId || current.productionRouteId
  )
})
/** 待下发子令可删除（含再开一槽）；删除后从槽次消失 */
const canDeleteSelectedCharge = computed(() => {
  const current = order.value
  if (!isRouteMain.value || !current || mainLocked.value) return false
  return current.status === 'pending_release'
})
function chargeSlotStatusText(row) {
  const status = row?.status
  if (status === 'pending_release') return '待下发'
  if (status === 'running') return '执行中'
  if (status === 'done') return '已完成'
  if (status === 'terminated') return '已终止'
  if (status === 'cancelled') return '已作废'
  return ORDER_STATUS_LABEL[status] || status || '—'
}
const terminateOpen = ref(false)
const terminateReason = ref('')
const terminateSubmitting = ref(false)
/** header=页头（主令级联或本单）；charge=当前选中子令 */
const terminateMode = ref('charge')
const terminateTargetOrder = computed(() => {
  if (terminateMode.value === 'header' && isRouteMain.value) return pageOrder.value
  return order.value
})
const terminateModalTitle = computed(() => {
  const no = terminateTargetOrder.value?.batchNo || ''
  if (terminateMode.value === 'header' && isRouteMain.value) return `终止主令 ${no}`
  return `终止指令 ${no}`
})
const terminateBlockers = computed(() => {
  const target = terminateTargetOrder.value
  if (!target?.id) return []
  if (target.instructionRole === 'route') {
    const charges = listMainCharges(target.id, { includeCancelled: true }).filter(
      (row) => row.status === 'running',
    )
    const tips = []
    charges.forEach((charge) => {
      listBatchTerminateBlockers(charge.id).forEach((tip) => {
        tips.push(`${charge.batchNo || charge.id}：${tip}`)
      })
    })
    return tips
  }
  return listBatchTerminateBlockers(target.id)
})
function openTerminateModal(mode = 'charge') {
  terminateMode.value = mode
  terminateReason.value = ''
  terminateOpen.value = true
}
function closeTerminateModal() {
  terminateOpen.value = false
  terminateReason.value = ''
  terminateSubmitting.value = false
}
function submitTerminate() {
  const target = terminateTargetOrder.value
  if (!target?.id) return
  if (terminateBlockers.value.length) {
    message.warning('请先处理未结清项')
    return
  }
  terminateSubmitting.value = true
  try {
    terminateBatchOrder(target.id, { reason: terminateReason.value })
    message.success('已终止')
    closeTerminateModal()
  } catch (error) {
    message.error(error.message || '终止失败')
  } finally {
    terminateSubmitting.value = false
  }
}
function addExtraCharge() {
  const stageId = order.value?.stageId
  if (!pageOrder.value?.id || !stageId) return
  try {
    const created = addExtraStageCharge(pageOrder.value.id, stageId)
    selectedChargeId.value = created.id
    message.success('已再开一槽，请下发后再执行')
  } catch (error) {
    message.error(error.message || '开槽失败')
  }
}
function releaseSelectedCharge() {
  const current = order.value
  if (!current?.id) return
  try {
    releaseOrder(current.id)
    message.success('已下发')
  } catch (error) {
    message.error(error.message || '下发失败')
  }
}
function deleteSelectedCharge() {
  const current = order.value
  if (!current?.id) return
  Modal.confirm({
    title: '删除子令',
    content: `删除「${current.batchNo || ''}」？只有待下发且尚未投料的指令可以删除；删除后不再展示。`,
    okText: '删除',
    okType: 'danger',
    cancelText: '取消',
    onOk() {
      try {
        const deletedId = current.id
        const nextId = routeCharges.value.find((row) => row.id !== deletedId)?.id || ''
        deletePendingOrder(deletedId)
        selectedChargeId.value = nextId
        message.success('已删除')
      } catch (error) {
        message.error(error.message || '删除失败')
      }
    },
  })
}
const stageOrder = computed(() => order.value)
function openChargeDetail() {
  const current = order.value
  if (!current?.id || current.id === pageOrder.value?.id) return
  const path = `/production/work-orders/${current.id}`
  openTab(path, current.batchNo || '批次指令')
  router.push(path)
}
/** 产出登记独立路由页（与详情 path 不同，可在系统内新开标签） */
const isOutputRegisterPage = computed(
  () =>
    route.name === 'production-batch-output-register' ||
    /\/output-register\/?$/.test(String(route.path || '')),
)
const outputRegisterPageTitle = computed(
  () => `产出登记${order.value?.batchNo ? ` · ${order.value.batchNo}` : ''}`,
)
const outputPageMountRef = ref(null)
const workCenterText = computed(() => {
  const current = order.value
  if (!current?.workCenterId) return '—'
  return formatWorkCenterLabel(current.workCenterId) || '—'
})

const ownersText = computed(() => {
  const names = Array.isArray(order.value?.owners) ? order.value.owners : []
  const text = names
    .map((name) => String(name || '').trim())
    .filter(Boolean)
    .join('、')
  return text || '—'
})

const unitColumns = [
  { title: '顺序', dataIndex: 'seq', width: 70, align: 'center' },
  { title: '设备', dataIndex: 'equipmentText', width: 200 },
  { title: '占釜状态', key: 'occupy', width: 140 },
  { title: '设备状态', key: 'deviceStatus', width: 100 },
]
const routeStepColumns = [
  { title: '列', dataIndex: 'stepNo', width: 56 },
  { title: '行', dataIndex: 'rowNo', width: 56 },
  { title: '工序', dataIndex: 'name', width: 120, ellipsis: true },
  { title: '设备', dataIndex: 'equipmentText', width: 160, ellipsis: true },
  { title: '回流', dataIndex: 'returnText', width: 80 },
  { title: '阶段进度', key: 'progress', width: 130 },
  { title: '占釜状态', key: 'occupy', width: 130 },
  { title: '设备状态', key: 'deviceStatus', width: 96 },
  { title: '化验', key: 'assay', width: 200 },
  { title: '工序门禁', key: 'gate', width: 96 },
  { title: '操作', key: 'action', width: 100, fixed: 'right' },
]
const stepColumns = computed(() => {
  const base = [
    { title: '序', dataIndex: 'stepNo', width: 56, align: 'center', fixed: 'left' },
    { title: '状态', key: 'done', width: 88, fixed: 'left' },
    { title: '阶段', key: 'name', width: 168, ellipsis: true },
    { title: '设备', dataIndex: 'equipmentText', width: 150, ellipsis: true },
    { title: '岗位', dataIndex: 'positionText', width: 100, ellipsis: true },
    { title: '配方要求', dataIndex: 'limitText', width: 180, ellipsis: true },
    { title: '转序条件', dataIndex: 'transitionText', width: 140, ellipsis: true },
    { title: '化验', key: 'qc', width: 200 },
    { title: '实绩摘要', key: 'summary', width: 160 },
    { title: '产出', key: 'output', width: 160 },
  ]
  if (spawnBranchOrderEnabled) {
    base.push({ title: '下游指令', key: 'downstream', width: 180 })
  }
  base.push({ title: '操作', key: 'action', width: 220, fixed: 'right' })
  return base
})

const downstreamOverviewColumns = [
  { title: '序号', key: 'seq', width: 56, align: 'center' },
  { title: '下游单号', key: 'batchNo', width: 160 },
  { title: '状态', key: 'status', width: 90 },
  { title: '下游配方', dataIndex: 'formulaText', width: 180, ellipsis: true },
  { title: '主产品', dataIndex: 'productText', width: 140, ellipsis: true },
  { title: '批量', dataIndex: 'qtyText', width: 110, align: 'right' },
  { title: '来源阶段', dataIndex: 'stepText', width: 120, ellipsis: true },
  { title: '来源产出', dataIndex: 'sourceItemText', width: 160, ellipsis: true },
  { title: '来源批次', dataIndex: 'sourceBatchNo', width: 150, ellipsis: true },
  { title: '操作', key: 'action', width: 220, fixed: 'right' },
]
const assayColumns = [
  { title: '序号', key: 'seq', width: 56, align: 'center' },
  { title: '工序', dataIndex: 'point', width: 120, ellipsis: true },
  { title: '工序设备', dataIndex: 'equipmentText', width: 140, ellipsis: true },
  { title: '取样位置', dataIndex: 'sampleLocation', width: 120, ellipsis: true },
  { title: '检验方案', dataIndex: 'item', width: 130, ellipsis: true },
  { title: '化验物料', dataIndex: 'itemMaterial', width: 160, ellipsis: true },
  { title: '类型', dataIndex: 'typeLabel', width: 96, ellipsis: true },
  { title: '门禁', key: 'gate', width: 88 },
  { title: '检单', key: 'qcNo', width: 140 },
  { title: '检单状态', key: 'status', width: 96 },
  { title: '发起时间', dataIndex: 'createdAt', width: 160 },
  { title: '实测', key: 'actual', width: 180, ellipsis: true },
  { title: '化验结果', key: 'judge', width: 100 },
  { title: '质检时间', dataIndex: 'inspectedAt', width: 160 },
  { title: '质检人', dataIndex: 'inspector', width: 100 },
]
const logColumns = [
  { title: '操作时间', dataIndex: 'operatedAt', width: 170 },
  { title: '操作', dataIndex: 'action', width: 140 },
  { title: '操作人', dataIndex: 'operator', width: 120 },
  { title: '说明', dataIndex: 'remark' },
]
const stepConfirmLatestColumns = [
  { title: '阶段', dataIndex: 'stepText', width: 140 },
  { title: '确认次序', key: 'round', width: 140 },
  { title: '确认人', dataIndex: 'operator', width: 110 },
  { title: '确认时间', dataIndex: 'at', width: 170 },
  { title: '执行设备', dataIndex: 'equipmentText', width: 140, ellipsis: true },
  { title: '摘要', key: 'summary', ellipsis: true },
]
const stepConfirmHistoryColumns = [
  { title: '状态', key: 'status', width: 88 },
  { title: '阶段', dataIndex: 'stepText', width: 140 },
  { title: '确认次序', key: 'round', width: 100 },
  { title: '确认人', dataIndex: 'operator', width: 110 },
  { title: '确认时间', dataIndex: 'at', width: 170 },
  { title: '执行设备', dataIndex: 'equipmentText', width: 140, ellipsis: true },
  { title: '摘要', key: 'summary', ellipsis: true },
]
const stepConfirmFieldColumns = [
  { title: '类型', dataIndex: 'kindLabel', width: 88 },
  { title: '项目', dataIndex: 'name', width: 180, ellipsis: true },
  { title: '值', dataIndex: 'valueText' },
]
const balanceColumns = [
  { title: '序号', key: 'seq', width: 56, align: 'center' },
  { title: '产出类型', dataIndex: 'roleLabel', width: 100 },
  { title: '物料', dataIndex: 'item', width: 180 },
  { title: '阶段', dataIndex: 'stepText', width: 140 },
  { title: '理论产出', dataIndex: 'planQtyText', align: 'right', width: 120 },
  { title: '实际产出', dataIndex: 'qtyText', align: 'right', width: 120 },
  { title: '占比', dataIndex: 'ratioText', align: 'right', width: 90 },
  { title: '去向批号', dataIndex: 'batchNo', width: 180 },
  { title: '入库单号', key: 'inbound', width: 160 },
]
const feedPostingColumns = computed(() =>
  withContentBasisTitles([
    { title: '序号', key: 'seq', width: 56, align: 'center' },
    { title: '时间', dataIndex: 'at', width: 150 },
    { title: '执行人', dataIndex: 'operator', width: 90 },
    { title: '投料来源', key: 'feedSource', width: 100 },
    { title: '扣减方式', key: 'deductMode', width: 110 },
    { title: '原料批次', dataIndex: 'batchNo', width: 140 },
    { title: '化验单号', key: 'qcNo', width: 150 },
    { title: '来源库位', dataIndex: 'locationText', width: 130, ellipsis: true },
    { title: '本次实投', dataIndex: 'qtyText', align: 'right', width: 110 },
    { title: '有效含量', key: 'content', width: 130 },
    { title: '批次属性', key: 'qcAttrs', width: 180, ellipsis: true },
  ]),
)
const feedModalHistoryColumns = computed(() =>
  withContentBasisTitles([
    { title: '序号', key: 'seq', width: 56, align: 'center' },
    { title: '时间', dataIndex: 'at', width: 140 },
    { title: '原料', dataIndex: 'item', width: 110, ellipsis: true },
    { title: '投料来源', key: 'feedSource', width: 100 },
    { title: '扣减方式', key: 'deductMode', width: 110 },
    { title: '原料批次', dataIndex: 'batchNo', width: 130 },
    { title: '化验单号', key: 'qcNo', width: 140 },
    { title: '来源库位', dataIndex: 'locationText', width: 120, ellipsis: true },
    { title: '本次实投', dataIndex: 'qtyText', align: 'right', width: 100 },
    { title: '有效含量', key: 'content', width: 120 },
    { title: '批次属性', key: 'qcAttrs', width: 180, ellipsis: true },
    { title: '执行人', dataIndex: 'operator', width: 90 },
    { title: '操作', key: 'action', width: 80, fixed: 'right' },
  ]),
)
const feedDraftColumns = computed(() => {
  void functionParamState.params.processFeedDeductMode
  void functionParamState.params.processFeedDeductModeRecycle
  const cols = [
    // 表头勾选全选「本次」；取消勾选即跳过本行，不必清实投量
    { title: '本次', key: 'included', width: 72, align: 'center', fixed: 'left' },
    { title: '序号', key: 'index', width: 56, align: 'center', fixed: 'left' },
    { title: '原料', dataIndex: 'item', width: 120, ellipsis: true, fixed: 'left' },
    { title: '编号', dataIndex: 'itemCode', width: 110, ellipsis: true },
    { title: '规格', dataIndex: 'specText', width: 100, ellipsis: true },
  ]
  // 行级投料来源；再提单整单锁定，不展示切换
  if (!isReextractOrder.value) {
    cols.push({ title: '投料来源', key: 'feedSource', width: 120 })
  }
  cols.push(
    { title: '理论量', dataIndex: 'planQtyText', width: 110, align: 'right' },
    { title: '已投', dataIndex: 'postedText', width: 100, align: 'right' },
    { title: '原料批次', key: 'batchId', width: 280 },
    { title: '来源储罐/库位', key: 'feedLocation', width: 220 },
    { title: '实投量', key: 'qty', width: 140 },
    { title: '有效含量 (%)', key: 'content', width: 160 },
    // 指导量：按「目标有效量 ÷ 批次含量」算出的建议实投，只读对照，不替代手填实投
    { title: '指导量', key: 'guideQty', width: 150, align: 'right' },
    { title: '化验单号', key: 'qcNo', width: 140, ellipsis: true },
    { title: '检验结论', key: 'qcResult', width: 110 },
    { title: '操作', key: 'action', width: 72, fixed: 'right' },
  )
  return withContentBasisTitles(cols)
})
const stepFeedSummaryColumns = computed(() =>
  withContentBasisTitles([
    { title: '原料', dataIndex: 'item', width: 140 },
    { title: '理论', dataIndex: 'planQty', width: 90, align: 'right' },
    { title: '已投', dataIndex: 'posted', width: 90, align: 'right' },
    { title: '有效含量', dataIndex: 'contentText', width: 90, align: 'right' },
    { title: '批次', dataIndex: 'batches' },
  ]),
)
const stepOutputSummaryColumns = computed(() =>
  withContentBasisTitles([
    { title: '角色', dataIndex: 'roleLabel', width: 72 },
    { title: '物料', dataIndex: 'item', width: 140 },
    { title: '预期', dataIndex: 'planQty', width: 90, align: 'right' },
    { title: '已产', dataIndex: 'posted', width: 90, align: 'right' },
    { title: '处理方式', dataIndex: 'dispositionLabel', width: 100 },
    { title: '去向', dataIndex: 'destinationText', ellipsis: true },
    { title: '产出批次', dataIndex: 'batches', width: 200, ellipsis: true },
  ]),
)
const ebrColumns = [
  { title: '步骤', dataIndex: 'stepText', width: 120 },
  { title: '项目', dataIndex: 'name', width: 140 },
  { title: '来源', key: 'source', width: 80 },
  { title: '值', dataIndex: 'value' },
  { title: '时间', dataIndex: 'at', width: 160 },
]
/** 产出与追溯筛选（与登记弹窗「本阶段已登记明细」同一套条件） */
const outFilterDraft = reactive({
  keyword: '',
  qcStatus: undefined,
  conclusion: undefined,
})
const outFilterApplied = reactive({
  keyword: '',
  qcStatus: undefined,
  conclusion: undefined,
})

function applyOutFilters() {
  outFilterApplied.keyword = String(outFilterDraft.keyword || '').trim()
  outFilterApplied.qcStatus = outFilterDraft.qcStatus
  outFilterApplied.conclusion = outFilterDraft.conclusion
}

function resetOutFilters() {
  outFilterDraft.keyword = ''
  outFilterDraft.qcStatus = undefined
  outFilterDraft.conclusion = undefined
  applyOutFilters()
}

const outColumns = computed(() =>
  withContentBasisTitles([
    { title: '序号', key: 'seq', width: 56, align: 'center' },
    { title: '角色', dataIndex: 'roleLabel', width: 90 },
    { title: '物料', dataIndex: 'item', width: 160, ellipsis: true },
    { title: '阶段', dataIndex: 'stepText', width: 110 },
    { title: '批次号', dataIndex: 'batchNo', width: 150 },
    { title: '处理方式', dataIndex: 'dispositionLabel', width: 90 },
    { title: '当前位置', dataIndex: 'locationName', width: 110 },
    { title: '数量', dataIndex: 'qtyText', align: 'right', width: 100 },
    { title: '有效含量', key: 'content', width: 140, align: 'right' },
    { title: '批次属性', key: 'qcAttrs', width: 180, ellipsis: true },
    { title: '剩余', dataIndex: 'remainText', align: 'right', width: 100 },
    { title: '处理状态', key: 'handleStatus', width: 100 },
    { title: '检单状态', key: 'qcTaskStatus', width: 100 },
    { title: '检验方案', dataIndex: 'assaySchemeText', width: 140, ellipsis: true },
    { title: '类型', dataIndex: 'assayTypeLabel', width: 100, ellipsis: true },
    { title: '门禁', key: 'assayGate', width: 88 },
    { title: '检验结论', key: 'inspectConclusion', width: 100 },
    { title: '化验单号', key: 'qcLinks', width: 160 },
    { title: '入库单号', key: 'inbound', width: 140 },
    { title: '操作', key: 'action', width: 240, fixed: 'right' },
  ]),
)
const expectColumns = computed(() =>
  withContentBasisTitles([
    { title: '本次', key: 'included', width: 72, align: 'center', fixed: 'left' },
    { title: '角色', dataIndex: 'roleLabel', width: 88 },
    { title: '物料名称', dataIndex: 'itemName', width: 140, ellipsis: true },
    { title: '编码', dataIndex: 'itemCode', width: 120, ellipsis: true },
    { title: '规格型号', dataIndex: 'specText', width: 120, ellipsis: true },
    { title: '预期', dataIndex: 'qtyText', align: 'right', width: 110 },
    { title: '已产', dataIndex: 'postedText', align: 'right', width: 110 },
    { title: '本次实产', key: 'actual', width: 140 },
    { title: '有效含量 (%)', key: 'content', width: 140 },
    { title: '门禁', key: 'outputGate', width: 110 },
    { title: '处理方式', key: 'disposition', width: 120 },
    { title: '去向类型', key: 'destinationKind', width: 168 },
    { title: '去向明细', key: 'destinationDetail', width: 220 },
    // 表头自定义勾选「全选发起」见 #headerCell；minWidth 防止「产出化验」被挤没
    { title: '产出化验', key: 'inboundQc', width: 168, minWidth: 168 },
  ]),
)
/** 弹窗内「本阶段已登记明细」列（列宽按完整批号/单号留足，靠横向滚动，避免省略） */
const outputModalHistoryColumns = computed(() =>
  withContentBasisTitles([
    { title: '序号', key: 'seq', width: 56, align: 'center' },
    { title: '时间', dataIndex: 'at', width: 156 },
    { title: '角色', dataIndex: 'roleLabel', width: 72 },
    { title: '物料名称', dataIndex: 'itemName', width: 160 },
    { title: '编码', dataIndex: 'itemCode', width: 130 },
    { title: '规格型号', dataIndex: 'specText', width: 120 },
    { title: '批次号', dataIndex: 'batchNo', width: 220 },
    { title: '处理方式', dataIndex: 'dispositionLabel', width: 88 },
    { title: '数量', dataIndex: 'qtyText', width: 88, align: 'right' },
    { title: '有效含量', key: 'content', width: 160 },
    { title: '批次属性', key: 'qcAttrs', width: 180, ellipsis: true },
    { title: '检单状态', key: 'qcTaskStatus', width: 96 },
    { title: '检单结论', key: 'inspectConclusion', width: 100 },
    { title: '化验单号', key: 'qcLinks', width: 168 },
    { title: '操作', key: 'action', width: 140, fixed: 'right' },
  ]),
)

const historyFilterDraft = reactive({
  keyword: '',
  qcStatus: undefined,
  conclusion: undefined,
})
const historyFilterApplied = reactive({
  keyword: '',
  qcStatus: undefined,
  conclusion: undefined,
})
const historyQcStatusFilterOptions = [
  { value: '待质检', label: '待质检' },
  { value: '已完成', label: '已完成' },
  { value: '已终止', label: '已终止' },
  { value: '未发起', label: '未发起' },
  { value: '—', label: '无' },
]
const historyConclusionFilterOptions = [
  { value: '合格', label: '合格' },
  { value: '让步', label: '让步' },
  { value: '不合格', label: '不合格' },
  { value: '—', label: '无' },
]

function applyHistoryFilters() {
  historyFilterApplied.keyword = String(historyFilterDraft.keyword || '').trim()
  historyFilterApplied.qcStatus = historyFilterDraft.qcStatus
  historyFilterApplied.conclusion = historyFilterDraft.conclusion
}

function resetHistoryFilters() {
  historyFilterDraft.keyword = ''
  historyFilterDraft.qcStatus = undefined
  historyFilterDraft.conclusion = undefined
  applyHistoryFilters()
}
const outputRelatedQcColumns = [
  { title: '物料', dataIndex: 'item', width: 180 },
  { title: '角色', dataIndex: 'roleLabel', width: 90 },
  { title: '化验类型', dataIndex: 'scopeLabel', width: 110 },
  { title: '化验单号', key: 'qcNo', width: 160 },
  { title: '状态', key: 'status', width: 120 },
]
const assayChecklistColumns = [
  { title: '化验类型', key: 'typeLabel', dataIndex: 'typeLabel', width: 140 },
  { title: '业务类型', dataIndex: 'bizLabel', width: 100 },
  { title: '化验物料', key: 'assayItem', width: 260 },
  { title: '门禁', key: 'gate', width: 90 },
  { title: '取样位置', key: 'sampleLocation', width: 140 },
  { title: '状态', key: 'status', width: 280 },
  { title: '发起', key: 'action', width: 140 },
]
const roleLabel = OUTPUT_ROLE_LABEL

const qtyText = computed(() => {
  const row = order.value
  if (!row) return '—'
  if (row.qtyConfirmed === false || row.qty == null || row.qty === '') return '待确认'
  return `${row.qty} ${row.unit || ''}`.trim()
})
const seqText = computed(() => {
  const row = order.value
  if (!row || !(Number(row.batchCount) > 1)) return '—'
  return `${row.seq}/${row.batchCount}`
})
const stageText = computed(() => currentProcessStep(order.value, getFormula)?.text || '—')
const stepProgressText = computed(() => {
  const steps = order.value?.routeSnapshot || []
  if (!steps.length) return '—'
  const done = (order.value?.confirmedSteps || []).length
  return `${done}/${steps.length}`
})
const feedQtyText = computed(() => {
  const rows = order.value?.feeds || []
  if (!rows.length) return '—'
  const sum = rows.reduce((total, row) => total + (Number(row.qty) || 0), 0)
  return `${sum} ${order.value?.unit || ''}`.trim()
})
const actualOutputText = computed(() => {
  const value = order.value?.actualOutput
  if (value == null || value === '') return '—'
  return `${value} ${order.value?.unit || ''}`.trim()
})
const theoreticalOutputText = computed(() => {
  const value = order.value?.theoreticalOutput
  if (value == null || value === '') return '待确认'
  return `${value} ${order.value?.unit || ''}`.trim()
})

const ioRatioTip = '主产出实收 ÷ 主原料实投（本指令）。'
const metalRecoveryTip = computed(
  () =>
    `（产出×${contentBasisLabel()}）÷（投料×${contentBasisLabel()}）。投料/产出缺${contentBasisLabel()}时为 —。`,
)

const ioRatioText = computed(() => {
  const ratio = orderFeedOutputRatio(order.value)
  if (ratio == null || !Number.isFinite(ratio)) return '—'
  return formatNumber(ratio, 4, { empty: '—' })
})

const metalRecoveryText = computed(() => {
  const rate = orderMetalRecoveryRate(order.value)
  if (rate == null || !Number.isFinite(rate)) return '—'
  return `${Math.round(rate * 1000) / 10}%`
})

/** 步骤齐了但仍执行中：展示未能自动关单的实时原因。 */
const completionBlockerList = computed(() => {
  const row = order.value
  if (!row || row.status !== 'running') return []
  if (!allRouteStepsConfirmed(row)) return []
  const live = completionErrors(row)
  if (live.length) return live
  return Array.isArray(row.completionBlockers) ? row.completionBlockers.filter(Boolean) : []
})
const completionBlockerVisible = computed(() => completionBlockerList.value.length > 0)
const completionBlockerDescription = computed(() =>
  completionBlockerList.value.map((text, index) => `${index + 1}. ${text}`).join('\n'),
)

const routeText = computed(() => {
  const route = order.value?.equipmentRoute
  if (!route?.routeId && !route?.routeName) return '—'
  return `${route.routeCode || ''} ${route.routeName || ''}`.trim() || '—'
})

function deviceOccupyMeta(equipmentId) {
  const device = equipmentId ? getDeviceById(equipmentId) : null
  if (!device) {
    return {
      occupyStatus: '',
      occupyColor: 'default',
      occupiedBatchNo: '',
      deviceStatus: '',
      deviceStatusColor: 'default',
    }
  }
  const occupy = device.occupyStatus || ''
  let occupyColor = 'default'
  if (occupy === EQUIPMENT_OCCUPY_STATUS.CLEAN) occupyColor = 'success'
  else if (occupy === EQUIPMENT_OCCUPY_STATUS.OCCUPIED) occupyColor = 'processing'
  else if (occupy === EQUIPMENT_OCCUPY_STATUS.WAIT_DISCHARGE) occupyColor = 'warning'
  let deviceStatusColor = 'default'
  if (device.status === EQUIPMENT_STATUS.IN_USE) deviceStatusColor = 'success'
  else if (device.status === EQUIPMENT_STATUS.REPAIRING) deviceStatusColor = 'error'
  else if (device.status === EQUIPMENT_STATUS.IDLE) deviceStatusColor = 'warning'
  return {
    occupyStatus: occupy || '—',
    occupyColor,
    occupiedBatchNo: device.occupiedBatchNo || '',
    deviceStatus: device.status || '—',
    deviceStatusColor,
  }
}

function matchRouteStageStep(routeStep, usedStepNos) {
  const snapshots = order.value?.routeSnapshot || []
  const name = String(routeStep?.name || '').trim()
  const equipmentId = String(routeStep?.equipmentId || '').trim()
  let hit = snapshots.find(
    (step) =>
      !usedStepNos.has(Number(step.stepNo)) &&
      String(step.name || '').trim() === name &&
      String(step.equipmentId || '').trim() === equipmentId,
  )
  if (!hit) {
    hit = snapshots.find(
      (step) => !usedStepNos.has(Number(step.stepNo)) && String(step.name || '').trim() === name,
    )
  }
  if (hit) usedStepNos.add(Number(hit.stepNo))
  return hit || null
}

function stageProgressMeta(stageStep) {
  if (!stageStep) return { progressLabel: '—', progressColor: 'default' }
  const stepNo = Number(stageStep.stepNo)
  const confirmed = (order.value?.confirmedSteps || []).includes(stepNo)
  if (confirmed) return { progressLabel: '已确认', progressColor: 'success' }
  if (order.value?.status !== 'running') {
    return { progressLabel: '未开始', progressColor: 'default' }
  }
  const pending = (order.value?.routeSnapshot || []).find(
    (step) => !(order.value?.confirmedSteps || []).includes(step.stepNo),
  )
  if (pending && Number(pending.stepNo) === stepNo) {
    return { progressLabel: '执行中', progressColor: 'processing' }
  }
  if (pending && Number(pending.stepNo) < stepNo) {
    return { progressLabel: '未开始', progressColor: 'default' }
  }
  return { progressLabel: '未开始', progressColor: 'default' }
}

function routeAssayGateMeta(stageStep) {
  if (!stageStep) {
    return { assayItems: [], gateLabel: '—', gateColor: 'default' }
  }
  const proc = resolveProcessForStep(stageStep)
  const gateMode = normalizeProcessGate(stageStep.gateMode || proc?.gateMode)
  const hardStep = gateMode === PROCESS_GATE_HARD
  const schemes = resolveAssaySchemesForStep(stageStep, proc).filter(isProcessAssayScheme)
  const assayItems = schemes.map((scheme) => {
    const hardGate = isAssaySchemeHardGate(scheme)
    return {
      typeLabel: assayTypeLabel(scheme.assayType, scheme.bizScope) || scheme.name || '化验',
      hardGate,
      gateLabel: hardGate ? '硬门禁' : '记录',
    }
  })
  return {
    assayItems,
    gateLabel: hardStep ? '硬门禁' : schemes.length ? '记录' : '—',
    gateColor: hardStep ? 'warning' : 'default',
  }
}

const unitRows = computed(() =>
  (order.value?.equipmentRoute?.units || []).map((unit, index) => {
    const occupy = deviceOccupyMeta(unit.equipmentId)
    return {
      key: `${unit.equipmentId || 'unit'}-${index}`,
      seq: index + 1,
      equipmentText: unit.equipmentName || '—',
      ...occupy,
    }
  }),
)
const routeStepRows = computed(() => {
  const usedStepNos = new Set()
  return (order.value?.equipmentRoute?.steps || []).map((step, index) => {
    const stageStep = matchRouteStageStep(step, usedStepNos)
    const occupy = deviceOccupyMeta(step.equipmentId)
    const progress = stageProgressMeta(stageStep)
    const assayGate = routeAssayGateMeta(stageStep)
    return {
      key: `${step.stepNo}-${step.rowNo}-${index}`,
      stepNo: step.stepNo,
      rowNo: step.rowNo,
      name: step.name || '—',
      equipmentText: step.equipmentName || '—',
      returnText: step.returnText || '—',
      stageStep,
      stageStepNo: stageStep?.stepNo || '',
      ...occupy,
      ...progress,
      ...assayGate,
    }
  })
})
const showRouteSteps = computed(() => {
  const mode = order.value?.equipmentRoute?.routeMode
  if (mode === 'equipment') return false
  return routeStepRows.value.length > 0
})
const stepRows = computed(() =>
  (stageOrder.value?.routeSnapshot || []).map((step) => {
    const tpl = resolveStepFormTemplate(step)
    const qcLink = refreshStepQcLink(stageOrder.value, step.stepNo)
    const proc = resolveProcessForStep(step)
    const gateMode = normalizeProcessGate(step.gateMode || proc?.gateMode)
    const assaySchemes = resolveAssaySchemesForStep(step, proc)
    return {
      ...step,
      assaySchemes,
      gateMode,
      gateLabel: formatProcessGate(gateMode).startsWith('硬') ? '硬门禁' : '记录',
      equipmentText: step.equipmentName || '—',
      positionText: stepPositionText(step, proc),
      formTemplateText: tpl?.templateName || '—',
      limitText: formatStepParams(step) || '—',
      outputText: stepOutputText(step.stepNo),
      transitionText: [
        formatProcessGate(gateMode).startsWith('硬') ? '硬门禁' : '记录',
        tpl?.templateName,
      ]
        .filter(Boolean)
        .join(' · '),
      summaryText: stepSummaryText(step.stepNo),
      confirmed: (stageOrder.value?.confirmedSteps || []).includes(step.stepNo),
      qcLink,
      assayRecords: getStepQcRecords(stageOrder.value, step.stepNo),
    }
  }),
)
function stepPositionText(step, proc) {
  if (Array.isArray(step?.positionNames)) {
    const saved = step.positionNames.map((name) => String(name || '').trim()).filter(Boolean)
    return saved.join('、') || '—'
  }
  const defaults = resolveDefaultExecutors(proc)
  return defaults.join('、') || '—'
}

function stepOutputLines(stepNo) {
  const rows = (order.value?.outputs || []).filter((row) => Number(row.stepNo) === Number(stepNo))
  return rows.map((row) => {
    const unit = itemUnit(row.itemId) || order.value?.unit || ''
    return {
      role: roleLabel[row.role] || '',
      name: itemLabel(row.itemId) || '产出',
      qty: formatQtyWithUnit(row.qty, unit),
      disposition: OUTPUT_DISPOSITION_LABEL[normalizeOutputDisposition(row.disposition)] || '',
    }
  })
}

function orderStatusMeta(status) {
  if (status === 'running') return { label: ORDER_STATUS_LABEL.running, color: 'processing' }
  if (status === 'done') return { label: ORDER_STATUS_LABEL.done, color: 'success' }
  if (status === 'terminated') return { label: ORDER_STATUS_LABEL.terminated, color: 'error' }
  if (status === 'cancelled') return { label: ORDER_STATUS_LABEL.cancelled, color: 'default' }
  if (status === 'pending_release') {
    return { label: ORDER_STATUS_LABEL.pending_release, color: 'warning' }
  }
  return { label: ORDER_STATUS_LABEL[status] || status || '—', color: 'default' }
}

const routeOverviewChargeColumns = [
  { title: '配方', dataIndex: 'formulaName', key: 'formulaName', width: 120, ellipsis: true },
  { title: '槽次 / 指令号', key: 'batchNo', width: 240, ellipsis: true },
  { title: '状态', key: 'status', width: 88 },
  { title: '投料(笔)', dataIndex: 'feedCount', key: 'feedCount', width: 80, align: 'right' },
  { title: '产出(笔)', dataIndex: 'outputCount', key: 'outputCount', width: 80, align: 'right' },
  { title: '化验', dataIndex: 'assayCount', key: 'assayCount', width: 72, align: 'right' },
  { title: '确认', dataIndex: 'confirmText', key: 'confirmText', width: 80, align: 'center' },
]
const routeOverviewFeedColumns = [
  { title: '配方', dataIndex: 'formulaName', key: 'formulaName', width: 100, ellipsis: true },
  {
    title: '槽次指令号',
    dataIndex: 'chargeBatchNo',
    key: 'chargeBatchNo',
    width: 128,
    ellipsis: true,
  },
  { title: '阶段', dataIndex: 'stepText', key: 'stepText', width: 120, ellipsis: true },
  { title: '原料', dataIndex: 'item', key: 'item', width: 120, ellipsis: true },
  { title: '实投', dataIndex: 'qtyText', key: 'qtyText', width: 100, align: 'right' },
  { title: '原料批次', dataIndex: 'batchNo', key: 'batchNo', width: 120, ellipsis: true },
  { title: '时间', dataIndex: 'at', key: 'at', width: 148 },
]

/** 多配方投料明细 Tab：单配方过账列 + 槽次/阶段/物料（名称·编码·规格分列，尽量不缩略） */
const routeFeedDetailColumns = computed(() =>
  withContentBasisTitles([
    { title: '序号', key: 'seq', width: 56, align: 'center' },
    { title: '槽次指令', dataIndex: 'chargeBatchNo', width: 220 },
    { title: '阶段', dataIndex: 'stepText', width: 140 },
    { title: '物料名称', dataIndex: 'item', width: 140 },
    { title: '编码', dataIndex: 'itemCode', width: 140 },
    { title: '规格', dataIndex: 'specText', width: 120 },
    { title: '本次实投', dataIndex: 'qtyText', align: 'right', width: 110 },
    { title: '有效含量', key: 'content', width: 130 },
    { title: '时间', dataIndex: 'at', width: 160 },
    { title: '执行人', dataIndex: 'operator', width: 90 },
    { title: '投料来源', key: 'feedSource', width: 100 },
    { title: '扣减方式', key: 'deductMode', width: 120 },
    { title: '原料批次', dataIndex: 'batchNo', width: 160 },
    { title: '化验单号', key: 'qcNo', width: 160 },
    { title: '来源库位', dataIndex: 'locationText', width: 140 },
    { title: '批次属性', key: 'qcAttrs', width: 180 },
  ]),
)
const routeOverviewOutputColumns = [
  { title: '配方', dataIndex: 'formulaName', key: 'formulaName', width: 100, ellipsis: true },
  { title: '槽次指令号', dataIndex: 'batchNo', key: 'batchNo', width: 128, ellipsis: true },
  { title: '阶段', dataIndex: 'stepText', key: 'stepText', width: 100, ellipsis: true },
  { title: '物料', dataIndex: 'itemName', key: 'itemName', width: 110, ellipsis: true },
  { title: '角色', dataIndex: 'roleLabel', key: 'roleLabel', width: 72 },
  { title: '实产', dataIndex: 'qtyText', key: 'qtyText', width: 96, align: 'right' },
  { title: '处理方式', dataIndex: 'dispositionLabel', key: 'dispositionLabel', width: 96 },
  {
    title: '去向',
    dataIndex: 'destinationText',
    key: 'destinationText',
    width: 140,
    ellipsis: true,
  },
  {
    title: '产出批次',
    dataIndex: 'outputBatchNo',
    key: 'outputBatchNo',
    width: 120,
    ellipsis: true,
  },
]
const routeOverviewAssayColumns = [
  { title: '配方', dataIndex: 'formulaName', key: 'formulaName', width: 100, ellipsis: true },
  { title: '槽次指令号', dataIndex: 'batchNo', key: 'batchNo', width: 128, ellipsis: true },
  { title: '工序', dataIndex: 'point', key: 'point', width: 140, ellipsis: true },
  { title: '方案', dataIndex: 'item', key: 'schemeName', width: 120, ellipsis: true },
  { title: '化验物料', dataIndex: 'itemMaterial', key: 'itemMaterial', width: 160, ellipsis: true },
  { title: '检单', dataIndex: 'qcNo', key: 'qcNo', width: 120, ellipsis: true },
  { title: '状态', key: 'status', width: 88 },
]

/** 多配方产出分段表：保留操作列，仅用于入库类产出打印批次标签；确认去向与开下游仍回子令。 */
const routeOutColumns = computed(() => outColumns.value || [])

function countAssayForCharge(charge) {
  let count = 0
  ;(charge?.routeSnapshot || []).forEach((step) => {
    count += getStepQcRecords(charge, step.stepNo).length
  })
  return count
}

function countConfirmedStepsForCharge(charge) {
  const steps = (charge?.routeSnapshot || []).filter((s) => s.enabledOnOrder !== false)
  const confirmedSet = charge?.confirmedSteps || []
  const confirmed = steps.filter((s) => confirmedSet.includes(s.stepNo)).length
  return { confirmed, total: steps.length }
}

function iterateRouteChargeContext(handler) {
  if (!isRouteMain.value || !pageOrder.value?.id) return
  listRouteFormulaOrders(pageOrder.value.id).forEach((formulaOrder) => {
    const formulaName = formulaOrder.formulaName || '—'
    listFormulaChargeOrders(formulaOrder.id).forEach((charge) => {
      handler({ formulaOrder, formulaName, charge })
    })
  })
}

const routeOverviewChargeRows = computed(() => {
  if (!isRouteMain.value) return []
  const rows = []
  iterateRouteChargeContext(({ formulaOrder, formulaName, charge }) => {
    const status = orderStatusMeta(charge.status)
    const { confirmed, total } = countConfirmedStepsForCharge(charge)
    rows.push({
      key: charge.id,
      formulaOrderId: formulaOrder.id,
      chargeId: charge.id,
      formulaName,
      campaignSeq: charge.campaignSeq,
      batchNo: charge.batchNo || '—',
      statusLabel: status.label,
      statusColor: status.color,
      feedCount: (charge.feeds || []).length,
      outputCount: (charge.outputs || []).length,
      assayCount: countAssayForCharge(charge),
      confirmText: total ? `${confirmed}/${total}` : '—',
    })
  })
  return rows.sort(
    (a, b) =>
      String(a.formulaName).localeCompare(String(b.formulaName), 'zh') ||
      Number(a.campaignSeq || 0) - Number(b.campaignSeq || 0),
  )
})

const routeOverviewFeedRows = computed(() => {
  if (!isRouteMain.value) return []
  const rows = []
  iterateRouteChargeContext(({ formulaOrder, formulaName, charge }) => {
    const stepNameMap = new Map(
      (charge.routeSnapshot || []).map((step) => [Number(step.stepNo), step.name || '']),
    )
    ;(charge.feeds || []).forEach((feed, index) => {
      const unit = itemUnit(feed.itemId) || charge.unit || ''
      const card = itemMasterCard(feed.itemId)
      const name = card?.name || itemLabel(feed.itemId) || '—'
      const itemCode = card?.code || '—'
      const specText = card?.specModel || '—'
      const stepNo = Number(feed.stepNo) || 0
      const stepName = stepNameMap.get(stepNo) || ''
      const stepText =
        stepNo > 0 ? `${stepNo}${stepName ? ` ${stepName}` : ''}`.trim() : stepName || '—'
      const chargeBatchNo = charge.campaignSeq
        ? `第${charge.campaignSeq}槽 · ${charge.batchNo || '—'}`
        : charge.batchNo || '—'
      const posting = mapFeedPostingRow(feed, index, {
        itemLabelText: name,
        unit,
        seq: index + 1,
      })
      rows.push({
        ...posting,
        // 保留 posting.batchNo = 原料批次；槽次指令单独成列
        key: `${charge.id}-feed-${feed.id || index}`,
        formulaOrderId: formulaOrder.id,
        formulaName,
        chargeOrderId: charge.id,
        chargeBatchNo,
        campaignSeq: charge.campaignSeq,
        stepNo,
        stepText,
        itemCode,
        specText,
        chargeStatus: charge.status,
      })
    })
  })
  // 扁表序号按筛选前全量重排；分段展示时再按段内重排
  return rows.map((row, index) => ({ ...row, seq: index + 1 }))
})

const routeOverviewOutputRows = computed(() => {
  if (!isRouteMain.value) return []
  const rows = []
  iterateRouteChargeContext(({ formulaOrder, formulaName, charge }) => {
    buildOutRows(charge).forEach((row, index) => {
      rows.push({
        ...row,
        key: `${charge.id}-out-${row.id || index}`,
        formulaOrderId: formulaOrder.id,
        formulaName,
        outputBatchNo: row.batchNo,
        batchNo: charge.batchNo || '—',
        campaignSeq: charge.campaignSeq,
      })
    })
  })
  return rows
})

const routeOverviewAssayRows = computed(() => {
  if (!isRouteMain.value) return []
  const rows = []
  iterateRouteChargeContext(({ formulaOrder, formulaName, charge }) => {
    buildAssayRows(charge).forEach((row, index) => {
      rows.push({
        ...row,
        key: `${charge.id}-${row.key || index}`,
        formulaOrderId: formulaOrder.id,
        formulaName,
        batchNo: charge.batchNo || '—',
        campaignSeq: charge.campaignSeq,
      })
    })
  })
  return rows
})

/** 多配方主令下，各配方下所有槽次的确认记录汇总（用于确认记录 Tab 按配方分段展示） */
const routeOverviewStepConfirmRows = computed(() => {
  if (!isRouteMain.value) return []
  const rows = []
  iterateRouteChargeContext(({ formulaOrder, formulaName, charge }) => {
    buildStepConfirmLatestRows(charge).forEach((row, index) => {
      rows.push({
        ...row,
        key: `${charge.id}-sc-${row.id || index}`,
        formulaOrderId: formulaOrder.id,
        formulaName,
        batchNo: charge.batchNo || '—',
        campaignSeq: charge.campaignSeq,
      })
    })
  })
  return rows
})

/** 多配方主令各 Tab 顶部的配方筛选（'' 表示全部配方） */
const routeFormulaFilter = ref('')
const routeFormulaOptions = computed(() =>
  isRouteMain.value
    ? listRouteFormulaOrders(pageOrder.value.id).map((f) => ({
        value: f.id,
        label: f.formulaName || '—',
      }))
    : [],
)

function filterRouteRowsByFormula(rows) {
  const fid = routeFormulaFilter.value
  if (!fid) return rows
  return rows.filter((row) => row.formulaOrderId === fid)
}

/** 按配方对总览行分组：[{ formulaName, items }] */
function groupRouteRowsByFormula(rows) {
  const filtered = filterRouteRowsByFormula(rows)
  const map = new Map()
  filtered.forEach((row) => {
    const name = row.formulaName || '—'
    if (!map.has(name)) map.set(name, { formulaName: name, items: [] })
    map.get(name).items.push(row)
  })
  return Array.from(map.values())
}

const routeOutputSegments = computed(() => groupRouteRowsByFormula(routeOverviewOutputRows.value))
const routeAssaySegments = computed(() => groupRouteRowsByFormula(routeOverviewAssayRows.value))
const routeStepConfirmSegments = computed(() =>
  groupRouteRowsByFormula(routeOverviewStepConfirmRows.value),
)

const routeFeedTabFilterFieldDefs = [
  { key: 'formulaOrderId', label: '配方', clearTo: undefined },
  { key: 'stepNo', label: '阶段', clearTo: undefined },
  { key: 'itemName', label: '物料名称', clearTo: '' },
  { key: 'itemCode', label: '物料编号', clearTo: '' },
]

/** 多配方投料明细 Tab 筛选（与单配方阶段/物料筛对齐，并增加配方） */
const routeFeedTabFilter = reactive({
  formulaOrderId: undefined,
  stepNo: undefined,
  itemName: '',
  itemCode: '',
})
const routeFeedTabFilterApplied = reactive({
  formulaOrderId: undefined,
  stepNo: undefined,
  itemName: '',
  itemCode: '',
})

const routeFeedTabStageOptions = computed(() => {
  const map = new Map()
  ;(routeOverviewFeedRows.value || []).forEach((row) => {
    const no = Number(row.stepNo) || 0
    if (map.has(no)) return
    map.set(no, {
      value: no || undefined,
      label: row.stepText || (no > 0 ? String(no) : '未指定阶段'),
    })
  })
  return [...map.values()].filter((row) => row.value != null || row.label)
})

function applyRouteFeedTabFilter() {
  routeFeedTabFilterApplied.formulaOrderId = routeFeedTabFilter.formulaOrderId
  routeFeedTabFilterApplied.stepNo = routeFeedTabFilter.stepNo
  routeFeedTabFilterApplied.itemName = String(routeFeedTabFilter.itemName || '').trim()
  routeFeedTabFilterApplied.itemCode = String(routeFeedTabFilter.itemCode || '').trim()
}

function resetRouteFeedTabFilter() {
  routeFeedTabFilter.formulaOrderId = undefined
  routeFeedTabFilter.stepNo = undefined
  routeFeedTabFilter.itemName = ''
  routeFeedTabFilter.itemCode = ''
  applyRouteFeedTabFilter()
}

const filteredRouteFeedRows = computed(() => {
  const nameKw = String(routeFeedTabFilterApplied.itemName || '')
    .trim()
    .toLowerCase()
  const codeKw = String(routeFeedTabFilterApplied.itemCode || '')
    .trim()
    .toLowerCase()
  const formulaId = routeFeedTabFilterApplied.formulaOrderId
  const stepFilter =
    routeFeedTabFilterApplied.stepNo === undefined || routeFeedTabFilterApplied.stepNo === null
      ? null
      : Number(routeFeedTabFilterApplied.stepNo)

  return (routeOverviewFeedRows.value || [])
    .filter((row) => {
      if (formulaId && row.formulaOrderId !== formulaId) return false
      if (stepFilter != null && Number(row.stepNo) !== stepFilter) return false
      if (
        nameKw &&
        !String(row.item || '')
          .toLowerCase()
          .includes(nameKw)
      ) {
        return false
      }
      if (
        codeKw &&
        !String(row.itemCode || '')
          .toLowerCase()
          .includes(codeKw)
      ) {
        return false
      }
      return true
    })
    .map((row, index) => ({ ...row, seq: index + 1 }))
})

const filteredRouteFeedSegments = computed(() =>
  groupRouteRowsByFormula(filteredRouteFeedRows.value).map((seg) => ({
    ...seg,
    items: (seg.items || []).map((row, index) => ({ ...row, seq: index + 1 })),
  })),
)

function outputDownstreamLinks(row) {
  const allocations = Array.isArray(row?.downstreamAllocations) ? row.downstreamAllocations : []
  if (allocations.length) {
    return allocations.map((item) => ({
      orderId: item.orderId || '',
      batchNo: item.batchNo || '',
    }))
  }
  if (row?.branchOrderId || row?.branchBatchNo) {
    return [{ orderId: row.branchOrderId || '', batchNo: row.branchBatchNo || '' }]
  }
  return []
}

function stepDownstreamLines(stepNo) {
  const rows = (order.value?.outputs || []).filter((row) => Number(row.stepNo) === Number(stepNo))
  const lines = []
  rows.forEach((row) => {
    outputDownstreamLinks(row).forEach((link) => {
      const child = link.orderId ? getBatchOrder(link.orderId) : null
      const status = orderStatusMeta(child?.status)
      lines.push({
        orderId: link.orderId || child?.id || '',
        batchNo: child?.batchNo || link.batchNo || '—',
        statusLabel: child ? status.label : '—',
        statusColor: child ? status.color : 'default',
        sourceText: itemLabel(row.itemId) || '产出',
      })
    })
  })
  return lines
}

const downstreamOverviewRows = computed(() => {
  const steps = order.value?.routeSnapshot || []
  const groups = new Map()
  ;(order.value?.outputs || []).forEach((row) => {
    outputDownstreamLinks(row).forEach((link) => {
      const key = link.orderId || link.batchNo || row.id
      if (!groups.has(key)) groups.set(key, [])
      groups.get(key).push({ row, link })
    })
  })
  return [...groups.values()].map((entries, index) => {
    const row = entries[0].row
    const link = entries[0].link
    const child = link.orderId ? getBatchOrder(link.orderId) : null
    const status = orderStatusMeta(child?.status)
    const stepNos = [
      ...new Set(entries.map((item) => item.row.stepNo).filter((n) => n != null && n !== '')),
    ]
    const stepText =
      stepNos
        .map((stepNo) => {
          const step = steps.find((s) => Number(s.stepNo) === Number(stepNo))
          return `${stepNo}${step?.name ? ` ${step.name}` : ''}`.trim()
        })
        .join('；') || '—'
    const unit = child?.unit || itemUnit(row.itemId) || order.value?.unit || ''
    const qty =
      child?.qty != null && child.qty !== '' ? child.qty : outputDownstreamAllocatedQty(row)
    const sourceBatchNos = entries.map((item) => item.row.batchNo).filter(Boolean)
    const childSourceNos = (child?.branchSourceBatchIds || [])
      .map((id) => getMaterialBatch(id)?.batchNo)
      .filter(Boolean)
    const batchNos = sourceBatchNos.length ? sourceBatchNos : childSourceNos
    return {
      key: link.orderId || `${row.id || index}-branch`,
      seq: index + 1,
      orderId: link.orderId || child?.id || '',
      batchNo: child?.batchNo || link.batchNo || '—',
      status: child?.status || '',
      statusLabel: child ? status.label : '—',
      statusColor: child ? status.color : 'default',
      canRelease: child?.status === 'pending_release',
      formulaText: child ? `${child.formulaName || ''}`.trim() || '—' : '—',
      productText: child?.itemId ? itemLabel(child.itemId) : '—',
      qtyText: formatQtyWithUnit(qty, unit),
      stepText,
      sourceItemText: itemLabel(row.itemId) || '—',
      sourceBatchNo:
        batchNos.length > 2
          ? `${batchNos.slice(0, 2).join('、')} 等${batchNos.length}批`
          : batchNos.join('、') || '—',
      outputId: row.id,
      outputIds: entries.map((item) => item.row.id),
      canSpawnBranch: false,
    }
  })
})

const downstreamPendingRows = computed(() =>
  (order.value?.outputs || [])
    .filter((row) => outputCanSpawnBranch(row))
    .map((row, index) => {
      const steps = order.value?.routeSnapshot || []
      const step = steps.find((s) => Number(s.stepNo) === Number(row.stepNo))
      const unit = itemUnit(row.itemId) || order.value?.unit || ''
      const remain = outputDownstreamRemainQty(row)
      const produced = Number(row.qty) || 0
      const qtyText =
        remain + 1e-9 < produced
          ? `${formatQtyWithUnit(remain, unit)}（产出 ${formatQtyWithUnit(produced, unit)}）`
          : formatQtyWithUnit(remain, unit)
      return {
        key: `pending-${row.id || index}`,
        seq: index + 1,
        orderId: '',
        batchNo: '—',
        status: '',
        statusLabel: '待开',
        statusColor: 'default',
        canRelease: false,
        formulaText: '—',
        productText: '—',
        qtyText,
        stepText: row.stepNo ? `${row.stepNo}${step?.name ? ` ${step.name}` : ''}`.trim() : '—',
        sourceItemText: itemLabel(row.itemId) || '—',
        sourceBatchNo: row.batchNo || '—',
        outputId: row.id,
        canSpawnBranch: true,
        outputRecord: row,
      }
    }),
)

const downstreamOverviewAllRows = computed(() => [
  ...downstreamOverviewRows.value,
  ...downstreamPendingRows.value.map((row, index) => ({
    ...row,
    seq: downstreamOverviewRows.value.length + index + 1,
  })),
])

function stepOutputText(stepNo) {
  const lines = stepOutputLines(stepNo)
  if (!lines.length) return '—'
  return lines
    .map((line) => [line.role, line.name, line.qty, line.disposition].filter(Boolean).join(' '))
    .join('；')
}

/** 工艺阶段单元格：化验 / 实绩 / 产出 / 下游 多项时默认收起只露 1 条 */
const stepCellExpandMap = reactive({})

function stepCellExpandKey(stepNo, kind) {
  return `${stepNo}:${kind}`
}

function isStepCellExpanded(stepNo, kind) {
  return Boolean(stepCellExpandMap[stepCellExpandKey(stepNo, kind)])
}

function toggleStepCellExpand(stepNo, kind) {
  const key = stepCellExpandKey(stepNo, kind)
  stepCellExpandMap[key] = !stepCellExpandMap[key]
}

function visibleStepCellItems(list, stepNo, kind) {
  const rows = Array.isArray(list) ? list : []
  if (!rows.length) return []
  if (rows.length === 1 || isStepCellExpanded(stepNo, kind)) return rows
  return rows.slice(0, 1)
}

/** 同一步过程参数按轮分组（新→旧），供摘要展开。 */
function groupParamRounds(stepNo) {
  const rows = stepParamActualsForStep(order.value, stepNo)
  if (!rows.length) return []
  const grouped = new Map()
  rows.forEach((row) => {
    const roundNo = effectiveParamRound(row)
    if (!grouped.has(roundNo)) {
      grouped.set(roundNo, {
        round: roundNo,
        at: row.at || '',
        operator: row.operator || '',
        rows: [],
      })
    }
    const bucket = grouped.get(roundNo)
    bucket.rows.push(row)
    if (row.at && (!bucket.at || String(row.at) > String(bucket.at))) bucket.at = row.at
    if (row.operator) bucket.operator = row.operator
  })
  return [...grouped.values()].sort((a, b) => b.round - a.round)
}

function formatParamRoundText(roundRows) {
  return (roundRows || [])
    .map((row) => `${row.key || row.name || '参数'} ${row.value ?? '—'}`)
    .join('；')
}

/** 步骤实绩摘要：投料 + 末轮参数（可展开历史轮）；仅确认无数值时显示「已确认」；否则 — */
function stepSummaryLines(stepNo) {
  const current = order.value
  if (!current) return []
  const feeds = (current.feeds || []).filter((row) => Number(row.stepNo) === Number(stepNo))
  const lines = []
  if (feeds.length) {
    const qty = feeds.reduce((sum, row) => sum + Number(row.qty || 0), 0)
    const unit = itemUnit(feeds[0].itemId) || current.unit || ''
    lines.push({ label: '投料', value: formatQtyWithUnit(qty, unit) })
  }
  const rounds = groupParamRounds(stepNo)
  rounds.forEach((round) => {
    const multi = rounds.length > 1 || round.round > 1
    lines.push({
      label: multi ? `工艺参数·第${round.round}轮` : '工艺参数',
      value: formatParamRoundText(round.rows),
    })
  })
  return lines
}

function stepSummaryText(stepNo) {
  const lines = stepSummaryLines(stepNo)
  if (lines.length) return lines.map((line) => `${line.label} ${line.value}`).join('；')
  if (order.value?.confirmedSteps?.includes(stepNo)) return '已确认'
  return '—'
}

function contentWithUnit(value) {
  if (value == null || value === '') return '—'
  const pct = contentToPct(value)
  if (pct == null) return '—'
  const unit = contentBasisUnit()
  const num = formatNumber(pct, 4)
  return !unit || unit === '%' || unit === '％' ? `${num}%` : `${num}${unit}`
}

/** 含量、水分按百分比展示；浓度按原值展示。最多 4 位小数、不补尾零。 */
function contentToPct(value) {
  if (value == null || value === '') return null
  const n = Number(value)
  if (!Number.isFinite(n)) return null
  if (isConcentrationBasis()) return roundNumber(n, 4)
  const pct = Math.abs(n) <= 1 ? n * 100 : n
  return roundNumber(pct, 4)
}

function contentPctToFraction(value) {
  if (value == null || value === '') return null
  const n = Number(value)
  if (!Number.isFinite(n)) return null
  if (isConcentrationBasis()) return roundNumber(n, 6)
  return roundNumber(n / 100, 6)
}

function feedSourceLabelOf(source, row) {
  if (source === 'recycle' || row?.isRecycle) return '回流料'
  if (source === 'reextract' || row?.isReextract) return '再提'
  if (source === 'hold_feed') return '上游产出'
  if (source === 'fresh') return '线边新料'
  return '—'
}

function feedDeductModeMeta(row) {
  const mode = String(row?.deductMode || '').trim()
  if (mode === 'location_fifo') {
    return { label: '库位近效先出', color: 'cyan' }
  }
  if (mode === 'batch_pick') {
    return { label: '自主选批', color: 'blue' }
  }
  // 历史未落字段：含量待补录多半是库位 FEFO；其余按自主选批，避免空着
  if (row?.contentPending) {
    return { label: '库位近效先出', color: 'cyan' }
  }
  return { label: '自主选批', color: 'blue' }
}

function mapFeedPostingRow(row, feedIndex, { itemLabelText, unit, seq } = {}) {
  const loc = tankName(row.locationId)
  const deduct = feedDeductModeMeta(row)
  const batch = row.materialBatchId ? getMaterialBatch(row.materialBatchId) : null
  const qc = resolveBatchInspectInfo(batch)
  return {
    key: row.id || `${row.itemId || 'item'}-${row.materialBatchId || row.batchNo}-${feedIndex}`,
    feedId: row.id || '',
    itemId: row.itemId || '',
    seq: seq != null ? seq : feedIndex + 1,
    at: row.at || '—',
    operator: formatOperatorLabel(row.operator),
    item: itemLabelText || itemLabel(row.itemId) || '—',
    feedSource:
      row.feedSource || (row.isRecycle ? 'recycle' : row.isReextract ? 'reextract' : 'fresh'),
    feedSourceLabel: feedSourceLabelOf(row.feedSource, row),
    deductMode: row.deductMode || '',
    deductModeLabel: deduct.label,
    deductModeColor: deduct.color,
    batchNo: row.batchNo || '—',
    qcNo: qc.qcNo || '—',
    qcTaskId: qc.qcTaskId || '',
    locationText: loc !== '—' ? loc : '—',
    qtyText: formatQtyWithUnit(row.qty, unit || itemUnit(row.itemId) || ''),
    contentPending: Boolean(row.contentPending),
    contentText: row.contentPending ? '待补录' : contentWithUnit(row.contentUsed),
    qcAttrText: formatBatchQcAttrs(getMaterialBatch(row.materialBatchId)),
  }
}

function buildFeedMaterialRow(line, { stepNo, isExtra = false, postedRows = [] } = {}) {
  const card = itemMasterCard(line.itemId)
  const unit = itemUnit(line.itemId) || order.value?.unit || ''
  const name = card.name || itemLabel(line.itemId) || '—'
  const planQty = Number(line.qty) || 0
  const postedQty = postedRows.reduce((sum, row) => sum + Number(row.qty || 0), 0)
  return {
    key: `${stepNo || 'x'}-${line.itemId}-${isExtra ? 'extra' : 'plan'}`,
    itemId: line.itemId,
    item: name,
    itemCode: card.code || '—',
    specText: card.specModel || '—',
    isExtra,
    planQty,
    planQtyText: planQty > 0 ? formatQtyWithUnit(planQty, unit) : '—',
    toleranceText:
      line.tolerance == null || line.tolerance === ''
        ? '—'
        : `±${Number((Number(line.tolerance) * 100).toFixed(2))}%`,
    keyText: line.isKeyMaterial ? '是' : '否',
    auxText: line.isAuxiliary ? '是' : '否',
    postedQty,
    postedText: postedRows.length ? formatQtyWithUnit(postedQty, unit) : '—',
    gapText: postedRows.length && planQty > 0 ? formatQtyWithUnit(postedQty - planQty, unit) : '—',
    postings: postedRows.map((row, feedIndex) =>
      mapFeedPostingRow(row, feedIndex, {
        itemLabelText: name,
        unit,
        seq: feedIndex + 1,
      }),
    ),
  }
}

/** 投料明细按工艺阶段归类；过账按本阶段 stepNo 归集，补加物料单独标出 */
const feedStageGroups = computed(() => {
  const current = order.value
  if (!current) return []
  const posted = current.feeds || []
  const theoretical = current.theoreticalFeeds || []
  const routeSteps = current.routeSnapshot || []
  const stepNameMap = new Map(routeSteps.map((step) => [Number(step.stepNo), step.name || '']))

  const stageNos = []
  const seen = new Set()
  theoretical.forEach((line) => {
    const no = Number(line.stepNo) || 0
    if (seen.has(no)) return
    seen.add(no)
    stageNos.push(no)
  })
  posted.forEach((row) => {
    const no = Number(row.stepNo) || 0
    if (seen.has(no)) return
    seen.add(no)
    stageNos.push(no)
  })
  stageNos.sort((a, b) => a - b)

  const defaultUnit = current.unit || ''
  return stageNos.map((stepNo, stageIndex) => {
    const planLines = theoretical.filter((line) => Number(line.stepNo) === stepNo)
    const stagePosts = posted.filter((row) => Number(row.stepNo) === stepNo)
    const plannedIds = new Set(planLines.map((line) => line.itemId))
    const materials = planLines.map((line) =>
      buildFeedMaterialRow(line, {
        stepNo,
        postedRows: stagePosts.filter((row) => row.itemId === line.itemId),
      }),
    )
    // 本阶段过账了、但不在本阶段理论投料里的（补加）
    const extraIds = [
      ...new Set(stagePosts.map((row) => row.itemId).filter((id) => id && !plannedIds.has(id))),
    ]
    extraIds.forEach((itemId) => {
      materials.push(
        buildFeedMaterialRow(
          { itemId, qty: 0 },
          {
            stepNo,
            isExtra: true,
            postedRows: stagePosts.filter((row) => row.itemId === itemId),
          },
        ),
      )
    })

    const planQty = materials.reduce((sum, row) => sum + Number(row.planQty || 0), 0)
    const postedQty = stagePosts.reduce((sum, row) => sum + Number(row.qty || 0), 0)
    const unit = itemUnit(materials[0]?.itemId) || itemUnit(stagePosts[0]?.itemId) || defaultUnit
    const stepName = stepNameMap.get(stepNo) || planLines[0]?.stepName || ''
    const title = stepNo > 0 ? `${stepNo} ${stepName}`.trim() : stepName || '未指定阶段'
    return {
      key: `feed-stage-${stepNo || 'none'}`,
      stepNo,
      title,
      defaultCollapsed: stageIndex > 0 && !stagePosts.length,
      materialCount: materials.length,
      planQtyText: planQty > 0 ? formatQtyWithUnit(planQty, unit) : '—',
      postedQtyText: stagePosts.length ? formatQtyWithUnit(postedQty, unit) : '—',
      postingCount: stagePosts.length,
      materials,
    }
  })
})

const feedPostingExpandMap = reactive({})

function isFeedPostingExpanded(rowKey) {
  // 默认展开过账表
  if (feedPostingExpandMap[rowKey] === undefined) return true
  return Boolean(feedPostingExpandMap[rowKey])
}

function toggleFeedPostingExpand(rowKey) {
  feedPostingExpandMap[rowKey] = !isFeedPostingExpanded(rowKey)
}

const feedTabFilterFieldDefs = [
  { key: 'stepNo', label: '阶段', clearTo: undefined },
  { key: 'itemName', label: '物料名称', clearTo: '' },
  { key: 'itemCode', label: '物料编号', clearTo: '' },
]

const feedTabFilter = reactive({
  stepNo: undefined,
  itemName: '',
  itemCode: '',
})
const feedTabFilterApplied = reactive({
  stepNo: undefined,
  itemName: '',
  itemCode: '',
})

const feedTabStageOptions = computed(() =>
  (feedStageGroups.value || []).map((stage) => ({
    value: stage.stepNo,
    label: stage.title,
  })),
)

function applyFeedTabFilter() {
  feedTabFilterApplied.stepNo = feedTabFilter.stepNo
  feedTabFilterApplied.itemName = String(feedTabFilter.itemName || '').trim()
  feedTabFilterApplied.itemCode = String(feedTabFilter.itemCode || '').trim()
}

function resetFeedTabFilter() {
  feedTabFilter.stepNo = undefined
  feedTabFilter.itemName = ''
  feedTabFilter.itemCode = ''
  applyFeedTabFilter()
}

const filteredFeedStageGroups = computed(() => {
  const nameKw = String(feedTabFilterApplied.itemName || '')
    .trim()
    .toLowerCase()
  const codeKw = String(feedTabFilterApplied.itemCode || '')
    .trim()
    .toLowerCase()
  const stepFilter =
    feedTabFilterApplied.stepNo === undefined || feedTabFilterApplied.stepNo === null
      ? null
      : Number(feedTabFilterApplied.stepNo)

  return (feedStageGroups.value || [])
    .filter((stage) => (stepFilter == null ? true : Number(stage.stepNo) === stepFilter))
    .map((stage) => {
      const materials = (stage.materials || []).filter((row) => {
        if (
          nameKw &&
          !String(row.item || '')
            .toLowerCase()
            .includes(nameKw)
        )
          return false
        if (
          codeKw &&
          !String(row.itemCode || '')
            .toLowerCase()
            .includes(codeKw)
        )
          return false
        return true
      })
      if (!materials.length) return null
      const unit = itemUnit(materials[0]?.itemId) || order.value?.unit || ''
      const planQty = materials.reduce((sum, row) => sum + Number(row.planQty || 0), 0)
      const postedQty = materials.reduce((sum, row) => sum + Number(row.postedQty || 0), 0)
      const postingCount = materials.reduce((sum, row) => sum + (row.postings?.length || 0), 0)
      return {
        ...stage,
        materials,
        materialCount: materials.length,
        postingCount,
        planQtyText: planQty > 0 ? formatQtyWithUnit(planQty, unit) : '—',
        postedQtyText: postingCount > 0 || postedQty > 0 ? formatQtyWithUnit(postedQty, unit) : '—',
        defaultCollapsed: false,
      }
    })
    .filter(Boolean)
})

/** 投料弹窗：当前阶段已记账的每一次过账（新→旧） */
const feedModalHistoryRows = computed(() => {
  const stepNo = Number(feedForm.stepNo)
  if (!Number.isFinite(stepNo)) return []
  return (order.value?.feeds || [])
    .filter((row) => Number(row.stepNo) === stepNo)
    .map((row, index) => mapFeedPostingRow(row, index))
    .reverse()
    .map((row, index) => ({ ...row, seq: index + 1 }))
})

/** 过程检实测摘要：取检单行上已填检验项（不含结论/备注），列表展示；悬停看全文 */
function summarizeQcTaskActual(task) {
  if (!task) return { actual: '—', actualFull: '' }
  const fields = Array.isArray(task.templateFields) ? task.templateFields : []
  const lines = Array.isArray(task.lineItems) ? task.lineItems : []
  const parts = []
  lines.forEach((line) => {
    const valueMap = {}
    ;(line.fieldValues || []).forEach((v) => {
      const code = v.fieldCode || v.code
      if (code) valueMap[code] = v.value ?? v.fieldValue
    })
    const lineFields =
      Array.isArray(line.templateFields) && line.templateFields.length
        ? line.templateFields
        : fields
    lineFields.forEach((field) => {
      if (!field?.code) return
      if (isQcConclusionField(field) || isQcInspectRemarkField(field)) return
      if (field.code === 'QC_INSPECT_METHOD' || field.code === 'QC_INSPECT_QTY') return
      const raw = valueMap[field.code]
      if (raw == null || raw === '' || (Array.isArray(raw) && !raw.length)) return
      const text = formatFieldValueWithUnit(field, raw)
      if (!text || text === '—') return
      parts.push(`${field.name || field.code} ${text}`)
    })
  })
  if (!parts.length) return { actual: '—', actualFull: '' }
  const full = parts.join('；')
  const short = parts.length <= 2 ? full : `${parts.slice(0, 2).join('；')} 等${parts.length}项`
  return { actual: short, actualFull: full }
}

function assayStatusMeta(task, row) {
  const qcStatus = task?.qcStatus || row?.qcStatus || ''
  const qcResult = task?.qcResult || row?.qcResult || ''
  if (qcStatus === QC_TASK_STATUS.COMPLETED || qcResult) {
    return {
      statusLabel: qcStatus === QC_TASK_STATUS.COMPLETED ? '已完成' : qcStatus || '已完成',
      statusColor:
        qcResult === QC_TASK_RESULT.PASS || qcResult === '合格' || qcResult === '质检通过'
          ? 'success'
          : qcResult
            ? 'default'
            : 'processing',
    }
  }
  if (qcStatus === '检验中' || qcStatus === QC_TASK_STATUS.INSPECTING) {
    return { statusLabel: '检验中', statusColor: 'processing' }
  }
  return { statusLabel: qcStatus || '待质检', statusColor: 'processing' }
}

function buildAssayRows(source) {
  const cur = source || order.value
  const steps = cur?.routeSnapshot || []
  let seq = 0
  return steps.flatMap((step) =>
    getStepQcRecords(cur, step.stepNo).map((row, index) => {
      seq += 1
      const task = row.taskId ? getQcTaskById(row.taskId) : null
      const actualMeta = summarizeQcTaskActual(task)
      const statusMeta = assayStatusMeta(task, row)
      const hardGate = Boolean(row.hardGate ?? task?.hardGate)
      const typeLabel =
        assayTypeLabel(row.assayType || task?.assayType, row.bizScope || task?.bizScope) ||
        qcBizScopeLabel(row.bizScope || task?.bizScope) ||
        '—'
      const sampleLocation = String(task?.sampleLocation || row.sampleLocation || '').trim()
      const assayItemId = recordAssayItemKey(row, task)
      return {
        key: `${step.stepNo}-${row.taskId || index}`,
        seq,
        point: `${step.stepNo} ${step.name || ''}`.trim(),
        // 工序设备：来自工艺阶段快照，发起时即可带出；不是现场取样口
        equipmentText: step.equipmentName || step.equipmentText || '—',
        sampleLocation: sampleLocation || '—',
        item: row.schemeName || task?.assaySchemeName || '—',
        itemMaterial: assayItemId ? defaultOutputItemLabel(assayItemId) : '—',
        typeLabel,
        hardGate,
        taskId: row.taskId || task?.id || '',
        qcNo: row.qcNo || task?.qcNo || '—',
        statusLabel: statusMeta.statusLabel,
        statusColor: statusMeta.statusColor,
        createdAt: task?.createdAt || row.createdAt || row.updatedAt || '—',
        actual: actualMeta.actual,
        actualFull: actualMeta.actualFull,
        // 化验结果 = 检单整单结论（qcResult）；与「实测」检验项值不同
        judge: task?.qcResult || row.qcResult || '—',
        inspectedAt: task?.inspectedAt || row.inspectedAt || '—',
        inspector: formatOperatorLabel(task?.inspector || row.inspector || ''),
      }
    }),
  )
}

const assayRows = computed(() => buildAssayRows(order.value))

const operationLogs = computed(() =>
  (order.value?.operationLogs || []).map((row) => ({
    ...row,
    remark: row.remark || '—',
  })),
)
const outputSum = computed(() =>
  (order.value?.outputs || []).reduce((sum, row) => sum + Number(row.qty || 0), 0),
)
const outputSumText = computed(() =>
  formatQtyWithUnit(outputSum.value, order.value?.unit || itemUnit(order.value?.itemId) || ''),
)
function outputUnit(itemId) {
  return itemUnit(itemId) || order.value?.unit || ''
}

/** 确认本步「出料量」：跟本指令主产品主单位，不写死 kg */
const stepOutputUnit = computed(() => order.value?.unit || itemUnit(order.value?.itemId) || '')

function inboundLinksOf(rows) {
  const seen = new Set()
  return rows
    .filter((row) => row.inboundOrderId && row.inboundOrderNo)
    .filter((row) => {
      if (seen.has(row.inboundOrderId)) return false
      seen.add(row.inboundOrderId)
      return true
    })
    .map((row) => ({ id: row.inboundOrderId, docNo: row.inboundOrderNo }))
}

const balanceRows = computed(() => {
  const outputs = order.value?.outputs || []
  const expected = order.value?.expectedOutputs || []
  const base = outputSum.value
  const used = new Set()
  const steps = order.value?.routeSnapshot || []
  const stepTextOf = (stepNo) => {
    if (!stepNo) return '—'
    const step = steps.find((row) => Number(row.stepNo) === Number(stepNo))
    return `${stepNo} ${step?.name || ''}`.trim()
  }
  const build = (line, matched, index) => {
    const qty = matched.reduce((sum, row) => sum + Number(row.qty || 0), 0)
    const unit = outputUnit(line?.itemId || matched[0]?.itemId)
    const planQty = Number(line?.qty)
    return {
      key: line ? `${line.role}-${line.itemId}-${index}` : matched[0]?.batchId || `out-${index}`,
      roleLabel: roleLabel[line?.role || matched[0]?.role] || line?.role || matched[0]?.role || '—',
      item: itemLabel(line?.itemId || matched[0]?.itemId) || '—',
      stepText: line?.stepNo
        ? `${line.stepNo} ${line.stepName || ''}`.trim()
        : stepTextOf(matched[0]?.stepNo),
      planQtyText: line && planQty > 0 ? formatQtyWithUnit(planQty, unit) : '—',
      qtyText: qty > 0 ? formatQtyWithUnit(qty, unit) : '—',
      ratioText: base > 0 && qty > 0 ? `${formatNumber((qty / base) * 100, 2)}%` : '—',
      batchNo: matched.length
        ? matched
            .map((row) => row.batchNo)
            .filter(Boolean)
            .join('，')
        : '—',
      inboundLinks: inboundLinksOf(matched),
    }
  }
  const rows = expected.map((line, index) => {
    const matched = []
    outputs.forEach((row, rowIndex) => {
      if (used.has(rowIndex)) return
      if (row.itemId !== line.itemId) return
      if (line.role && row.role && row.role !== line.role) return
      used.add(rowIndex)
      matched.push(row)
    })
    return build(line, matched, index)
  })
  outputs.forEach((row, index) => {
    if (used.has(index)) return
    rows.push(build(null, [row], index))
  })
  return rows.map((row, index) => ({ ...row, seq: index + 1 }))
})

function mapStepConfirmLog(row) {
  const stepText = `${row.stepNo || ''}${row.stepName ? ` ${row.stepName}` : ''}`.trim() || '—'
  const paramRound =
    row.paramRound != null && row.paramRound !== ''
      ? Number(row.paramRound)
      : (row.params || []).reduce((max, p) => Math.max(max, Number(p.round) || 0), 0) || null
  const paramBits = (row.params || []).map((p) => `${p.key}=${p.value}`)
  const fieldBits = (row.fields || [])
    .filter((f) => {
      const code = String(f.code || '').toUpperCase()
      return !['OP_OPERATOR', 'OP_OPERATED_AT'].includes(code)
    })
    .map((f) => `${f.name}=${f.value ?? '—'}`)
  const paramPrefix = paramRound ? `参数第${paramRound}轮：` : ''
  const summaryText =
    [...(paramBits.length ? [`${paramPrefix}${paramBits.join('，')}`] : []), ...fieldBits].join(
      '；',
    ) || '—'
  const detailRows = [
    ...(row.params || []).map((p, i) => ({
      key: `p-${row.id}-${i}`,
      kindLabel: paramRound ? `参数·第${paramRound}轮` : '参数',
      name: p.key,
      valueText: p.value == null || p.value === '' ? '—' : String(p.value),
    })),
    ...(row.fields || []).map((f, i) => ({
      key: `f-${row.id}-${i}`,
      kindLabel: f.valueSource === 'system' ? '系统' : '表单',
      name: f.name || f.code || '—',
      valueText: f.value == null || f.value === '' ? '—' : String(f.value),
    })),
  ]
  return {
    ...row,
    id: row.id || `scl-${row.stepNo}-${row.round}-${row.at}`,
    stepText,
    operator: row.operator || '—',
    at: row.at || '—',
    equipmentText: row.equipmentText || '—',
    summaryText,
    detailRows,
  }
}

function buildStepConfirmLatestRows(source) {
  const cur = source || order.value
  const logs = cur?.stepConfirmLogs || []
  return logs
    .filter((row) => !row.superseded)
    .slice()
    .sort((a, b) => Number(a.stepNo) - Number(b.stepNo))
    .map(mapStepConfirmLog)
}

/** 各步当前生效确认（未 superseded） */
const stepConfirmLatestRows = computed(() => buildStepConfirmLatestRows(order.value))

/** 全部确认历史：时间倒序 */
const stepConfirmHistoryRows = computed(() => {
  const logs = order.value?.stepConfirmLogs || []
  return logs
    .slice()
    .sort((a, b) => String(b.at || '').localeCompare(String(a.at || '')))
    .map(mapStepConfirmLog)
})

const ebrRows = computed(() => {
  const rows = []
  ;(order.value?.feeds || []).forEach((feed, index) => {
    const step = (order.value?.routeSnapshot || []).find((s) => s.stepNo === Number(feed.stepNo))
    rows.push({
      key: `feed-${index}`,
      stepText: `${feed.stepNo}${step?.name ? ` ${step.name}` : ''}`,
      name: `${itemLabel(feed.itemId)} 实投`,
      source: 'feed',
      value: `${feed.qty} kg（批次 ${feed.batchNo}${
        feed.contentUsed != null && feed.contentUsed !== ''
          ? `，${contentBasisLabel()} ${feed.contentUsed}`
          : ''
      }）`,
      at: feed.at || '—',
    })
  })
  ;(order.value?.paramActuals || []).forEach((row, index) => {
    const roundNo = effectiveParamRound(row)
    const nameBase = row.key || row.name || '参数'
    rows.push({
      key: `p-${index}`,
      stepText: `${row.stepNo}`,
      name: roundNo > 1 || row.round ? `${nameBase}（第${roundNo}轮）` : nameBase,
      source: 'param',
      value: row.over ? `${row.value}（超限）` : row.value,
      at: row.at || '—',
    })
  })
  ;(order.value?.formActuals || []).forEach((row, index) => {
    rows.push({
      key: `f-${index}`,
      stepText: `${row.stepNo} ${row.stepName || ''}`.trim(),
      name: row.unit ? `${row.fieldName}（${row.unit}）` : row.fieldName,
      source: row.valueSource === 'system' ? 'system' : 'manual',
      value: row.displayValue ?? row.value,
      at: row.at || '—',
    })
  })
  ;(order.value?.ebrEntries || [])
    .filter((entry) => entry.source === 'qc')
    .forEach((entry, index) => {
      ;(entry.fields || []).forEach((field, fi) => {
        rows.push({
          key: `qc-${index}-${fi}`,
          stepText: `${entry.stepNo} ${entry.stepName || ''}`.trim(),
          name: field.name,
          source: 'qc',
          value: field.value,
          at: entry.at || '—',
        })
      })
    })
  return rows
})
function postedOutputQty(itemId, role) {
  return (order.value?.outputs || [])
    .filter((o) => o.itemId === itemId && (!role || o.role === role))
    .reduce((sum, o) => sum + Number(o.qty || 0), 0)
}

const hasPendingOutput = computed(() => {
  const expected = order.value?.expectedOutputs || []
  if (!expected.length) return !(order.value?.outputs || []).length
  return expected.some(
    (line) => Number(line.qty) > 0 && !(postedOutputQty(line.itemId, line.role) > 0),
  )
})

function outputQcRecordsFor(row) {
  return listOutputQcRecordsForRow(order.value, row)
}

function outputQcLinksFor(row) {
  const seen = new Set()
  return outputQcRecordsFor(row)
    .map((qc) => {
      const task = qc.taskId ? getQcTaskById(qc.taskId) : null
      return {
        taskId: qc.taskId || task?.id || '',
        qcNo: task?.qcNo || qc.qcNo || '—',
        bizScope: qc.bizScope || task?.bizScope || '',
      }
    })
    .filter((link) => {
      const key = link.taskId || link.qcNo
      if (!key || seen.has(key)) return false
      seen.add(key)
      return true
    })
}

/** 产出行的检验方案 / 类型：优先最新关联检单，其次产出检勾选 */
function resolveOutputAssayMeta(row) {
  const records = outputQcRecordsFor(row)
  const latest = records.length ? records[records.length - 1] : null
  const task = latest?.taskId ? getQcTaskById(latest.taskId) : null
  const bizScope = task?.bizScope || latest?.bizScope || ''
  const scopes = Array.isArray(row.assayScopes) ? row.assayScopes : []
  const hardGate = order.value
    ? isOutputAssayHardGate(order.value, row)
    : row.assayHardGate === true
  const hasAssay = Boolean(scopes.length || row.assayHardGate != null || latest || hardGate)
  const schemeText =
    task?.templateName ||
    task?.assaySchemeName ||
    latest?.templateName ||
    latest?.schemeName ||
    (hasAssay ? '产出化验' : '')
  const typeLabel = hasAssay
    ? assayTypeLabel(task?.assayType || latest?.assayType || 'finished', bizScope || '成品检') ||
      qcBizScopeLabel(bizScope || '成品检') ||
      '产出化验'
    : ''
  return {
    // 真正硬门禁（记录门禁为 false，勿与「有化验」混用）
    assayHardGate: hardGate,
    assaySchemeText: schemeText || '—',
    assayTypeLabel: typeLabel || '—',
  }
}

/** 产出检单结论：任务 → 关联记录 → 批次，避免孤儿 taskId 导致结论空白 */
function resolveOutputInspectConclusion(row) {
  const records = outputQcRecordsFor(row)
  for (const qc of [...records].reverse()) {
    const task = resolveQcTask(qc.taskId, qc.qcNo)
    const fromTask = displayInspectConclusion(task?.qcResult)
    if (fromTask && fromTask !== '—') return fromTask
    const fromRec = displayInspectConclusion(qc.qcResult)
    if (fromRec && fromRec !== '—') return fromRec
  }
  const batch = getMaterialBatch(row.batchId)
  const qc = resolveMaterialBatchQc(batch)
  return displayInspectConclusion(qc.qcResult)
}

/** 硬门禁是否已放行（结论合格/让步，或检单已完成且无不合格） */
function outputAssayHardGatePassed(row) {
  const conclusion = resolveOutputInspectConclusion(row)
  if (isInspectConclusionPass(conclusion)) return true
  if (conclusion === '不合格') return false
  return outputQcRecordsFor(row).some((qc) => {
    const task = resolveQcTask(qc.taskId, qc.qcNo)
    const status = task?.qcStatus || qc.qcStatus || ''
    const result = task?.qcResult || qc.qcResult || ''
    if (/不通过|不合格|FAIL/i.test(String(result))) return false
    return status === QC_TASK_STATUS.COMPLETED || status === '已完成'
  })
}

/** 回补配方上的下游配置（已过账旧行可能缺字段） */
function enrichOutputSpawn(row) {
  if (!row || !order.value) return row
  return withDownstreamSpawnFromPlan(row, draftSpawnPlanRows())
}

/** 产出是否可开下游：单配方才开。多配方已按路线生成子指令。 */
function outputCanSpawnBranch(row) {
  if (order.value?.productionRouteId) return false
  const enriched = enrichOutputSpawn(row)
  if (!canSpawnBranchFromOutput(enriched)) return false
  if (!order.value || !isOutputAssayHardGate(order.value, enriched)) return true
  return outputAssayHardGatePassed(enriched)
}

function resolveOutputHandleStatus(disposition, batchStatus) {
  if (isPendingDecideDisposition(disposition) || batchStatus === 'await_decide') {
    return {
      key: 'await_decide',
      label: OUTPUT_DISPOSITION_LABEL[disposition] || '待处理',
      color: 'default',
    }
  }
  if (disposition === 'hold_feed' || batchStatus === 'await_hold_feed') {
    return { key: 'await_hold_feed', label: '下游待投', color: 'cyan' }
  }
  if (disposition === 'reuse' || batchStatus === 'await_reuse') {
    return { key: 'await_reuse', label: '待回用', color: 'processing' }
  }
  if (disposition === 'reextract' || batchStatus === 'await_reextract') {
    return { key: 'await_reextract', label: '待再提', color: 'warning' }
  }
  if (disposition === 'scrap' || batchStatus === 'rejected') {
    return { key: 'scrap', label: '已废弃', color: 'default' }
  }
  if (
    disposition === 'warehouse' ||
    disposition === 'tank' ||
    batchStatus === 'await_inbound' ||
    batchStatus === 'pending' ||
    batchStatus === 'released'
  ) {
    if (batchStatus === 'released') {
      return { key: 'inbound_done', label: '已入库', color: 'success' }
    }
    return { key: 'await_inbound', label: '待入库', color: 'processing' }
  }
  return { key: 'other', label: '—', color: 'default' }
}

function resolveOutputQcTaskStatus(row) {
  const records = outputQcRecordsFor(row)
  if (!records.length) {
    const scopes = Array.isArray(row.assayScopes) ? row.assayScopes : []
    if (!scopes.length && !row.assayHardGate) {
      return { label: '—', color: 'default' }
    }
    return { label: '未发起', color: 'default' }
  }
  const latest = records[records.length - 1]
  const task = latest.taskId ? getQcTaskById(latest.taskId) : null
  const status = task?.qcStatus || latest.qcStatus || ''
  if (status === QC_TASK_STATUS.COMPLETED || status === '已完成') {
    return { label: '已完成', color: 'success' }
  }
  if (status === QC_TASK_STATUS.CANCELLED || status === '已终止') {
    return { label: '已终止', color: 'default' }
  }
  if (status === QC_TASK_STATUS.INSPECTING || status === '检验中') {
    return { label: '检验中', color: 'processing' }
  }
  return { label: status || '待质检', color: 'processing' }
}

function buildOutRows(source) {
  const cur = source || order.value
  return (cur?.outputs || []).map((row, index) => {
    const batch = getMaterialBatch(row.batchId)
    const step = (cur?.routeSnapshot || []).find((s) => Number(s.stepNo) === Number(row.stepNo))
    const unit = itemUnit(row.itemId) || cur?.unit || ''
    const name = itemLabel(row.itemId) || '—'
    const disposition =
      normalizeOutputDisposition(row.disposition) ||
      (row.batchId ? dispositionFromLocation(row.locationId || batch?.locationId) : '')
    const locationId = createsOutputBatchDisposition(disposition)
      ? row.locationId || batch?.locationId || ''
      : ''
    const remainQty = Number(batch?.qty) || 0
    const qcLinks = outputQcLinksFor(row)
    const assayMeta = resolveOutputAssayMeta(row)
    const handle = resolveOutputHandleStatus(disposition, batch?.status)
    const qcTask = resolveOutputQcTaskStatus(row)
    const inspectConclusion = resolveOutputInspectConclusion(row)
    const assayPass = outputAssayHardGatePassed(row)
    // 硬门禁未放行 → 确认去向置灰；记录门禁可点
    const decideDisabled = Boolean(assayMeta.assayHardGate) && !assayPass
    const decideDisabledReason = decideDisabled
      ? '已挂产出化验硬门禁，须检验合格（或让步）后才能确认去向'
      : ''
    const inboundLinks = inboundLinksOf(
      row.inboundOrderId && row.inboundOrderNo
        ? [row]
        : row.inboundOrderNo
          ? [{ inboundOrderId: row.inboundOrderId, inboundOrderNo: row.inboundOrderNo }]
          : [],
    )
    // 产出含量：行上 contentUsed 优先，否则取批次；空则待补录
    const fromRow =
      row.contentUsed != null && row.contentUsed !== '' ? Number(row.contentUsed) : null
    const fromBatch = batch?.content != null && batch.content !== '' ? Number(batch.content) : null
    const contentFrac = hasBasisMeasure(fromRow)
      ? fromRow
      : hasBasisMeasure(fromBatch)
        ? fromBatch
        : null
    const contentPending =
      Boolean(row.contentPending) || (Boolean(row.batchId) && contentFrac == null)
    const card = itemMasterCard(row.itemId)
    const routeCharge = Boolean(cur?.productionRouteId)
    const spawnSource = enrichOutputSpawn(row)
    const spawnConfigured = !routeCharge && hasDownstreamSpawnConfig(spawnSource)
    const spawnOk = !routeCharge && outputCanSpawnBranch(row)
    const spawnBlockedTip = !spawnOk
      ? spawnBlockedReason(spawnSource) ||
        (assayMeta.assayHardGate && !assayPass ? '硬门禁须化验合格（或让步）后再开下游' : '')
      : ''
    const openedDownstreamLinks = outputDownstreamLinks(row)
    let downstreamSpawnKey = 'not_configured'
    let downstreamSpawnLabel = '未配置下游'
    if (spawnOk) {
      downstreamSpawnKey = 'can_spawn'
      downstreamSpawnLabel = openedDownstreamLinks.length ? '部分已开，仍可再开' : '可开下游'
    } else if (openedDownstreamLinks.length) {
      downstreamSpawnKey = 'spawned'
      downstreamSpawnLabel = '已全部开成下游指令'
    } else if (spawnConfigured) {
      downstreamSpawnKey = 'blocked'
      downstreamSpawnLabel = spawnBlockedTip || '暂不可开'
    }
    return {
      ...row,
      ...normalizeDownstreamSpawn(spawnSource),
      seq: index + 1,
      roleLabel: roleLabel[row.role] || row.role,
      dispositionLabel: OUTPUT_DISPOSITION_LABEL[disposition] || '—',
      itemName: card.name || name || '—',
      itemCode: card.code || '—',
      canSpawnBranch: spawnOk,
      spawnBlockedTip,
      openedDownstreamLinks,
      downstreamSpawnKey,
      downstreamSpawnLabel,
      specText: card.specModel || '—',
      item: unit ? `${name} ${unit}` : name,
      unit,
      batchNo: row.batchNo || '—',
      outputBatchNo: row.batchNo || '',
      locationName: formatOutputDestinationText({
        locationId,
        equipmentId: batch?.equipmentId || row.equipmentId,
        holdStepNo: row.holdStepNo ?? batch?.holdStepNo,
        holdOrderId: row.holdOrderId || batch?.holdOrderId,
        holdOrder: getBatchOrder(row.holdOrderId || batch?.holdOrderId),
        order: cur,
      }),
      qtyText: formatQtyWithUnit(row.qty, unit),
      remainText: formatQtyWithUnit(remainQty, unit),
      remainQty,
      contentPending,
      contentText: contentPending ? '待补录' : contentWithUnit(contentFrac),
      qcAttrText: formatBatchQcAttrs(batch),
      stepText: row.stepNo ? `${row.stepNo}${step?.name ? ` ${step.name}` : ''}`.trim() : '—',
      assaySchemeText: assayMeta.assaySchemeText,
      assayTypeLabel: assayMeta.assayTypeLabel,
      assayHardGate: assayMeta.assayHardGate,
      handleStatus: handle.key,
      handleStatusLabel: handle.label,
      handleStatusColor: handle.color,
      qcTaskStatusLabel: qcTask.label,
      qcTaskStatusColor: qcTask.color,
      inspectConclusion,
      decideDisabled,
      decideDisabledReason,
      qcLinks,
      inboundLinks,
    }
  })
}

const outRows = computed(() => buildOutRows(order.value))

const filteredOutRows = computed(() => {
  const keyword = String(outFilterApplied.keyword || '')
    .trim()
    .toLowerCase()
  const qcStatus = outFilterApplied.qcStatus
  const conclusion = outFilterApplied.conclusion
  return (outRows.value || [])
    .filter((row) => {
      if (keyword) {
        const hay = `${row.itemName || ''} ${row.itemCode || ''} ${row.batchNo || ''}`.toLowerCase()
        if (!hay.includes(keyword)) return false
      }
      if (qcStatus) {
        const status = row.qcTaskStatusLabel || '—'
        if (status !== qcStatus) return false
      }
      if (conclusion) {
        const text = row.inspectConclusion || '—'
        if (text !== conclusion) return false
      }
      return true
    })
    .map((row, index) => ({ ...row, seq: index + 1 }))
})

watch(filteredOutRows, (rows) => {
  const visible = new Set((rows || []).map((row) => outputRowKey(row)))
  outTraceSpawnSelectedKeys.value = outTraceSpawnSelectedKeys.value.filter((key) =>
    visible.has(key),
  )
})

const detailTab = ref('info')
const stepOpen = ref(false)
const currentStep = ref(null)
const paramRecordOpen = ref(false)
const paramRecordStep = ref(null)
const paramRecordActuals = ref([])
const paramRecordSaving = ref(false)
const stepConfirmModalTitle = computed(() => {
  const stepName = currentStep.value?.name || currentStep.value?.processName || '本步'
  const batchNo = String(order.value?.batchNo || '').trim()
  return batchNo ? `确认本步 · ${stepName} · ${batchNo}` : `确认本步 · ${stepName}`
})
const stepActuals = ref([])
const stepExecEquipmentId = ref('')
const formValues = reactive({})
const currentParams = computed(() => stepParamRows(currentStep.value || {}))
const stepConfirmParamRoundHint = computed(() => {
  if (!stepOpen.value || !currentStep.value) return 0
  return maxStepParamRound(order.value, currentStep.value.stepNo)
})
const stepConfirmParamHistory = computed(() => {
  if (!stepOpen.value || !currentStep.value) return []
  return groupParamRounds(currentStep.value.stepNo).map((round) => ({
    ...round,
    text: formatParamRoundText(round.rows),
  }))
})
const paramRecordModalTitle = computed(() => {
  const stepName = paramRecordStep.value?.name || paramRecordStep.value?.processName || '本步'
  return `记录过程参数 · ${stepName}`
})
const paramRecordFields = computed(() => stepParamRows(paramRecordStep.value || {}))
const paramRecordNextRound = computed(() => {
  if (!paramRecordStep.value) return 1
  return maxStepParamRound(order.value, paramRecordStep.value.stepNo) + 1
})
const paramRecordHistory = computed(() => {
  if (!paramRecordStep.value) return []
  return groupParamRounds(paramRecordStep.value.stepNo).map((round) => ({
    ...round,
    text: formatParamRoundText(round.rows),
    hasOver: (round.rows || []).some((row) => row.over),
  }))
})
const currentFormTemplate = computed(() => resolveStepFormTemplate(currentStep.value || {}))
const currentFormFields = computed(() =>
  filterTemplateFieldsBeyondFixed(currentFormTemplate.value?.fields || []),
)
const stepEquipmentCandidates = computed(() => {
  void equipmentState.devices
  if (!stepOpen.value || !currentStep.value) return []
  return resolveStepEquipmentCandidates(currentStep.value)
})
/** 有候选时只列候选；没有候选时列出在用设备，确认时再选。 */
const stepEquipmentPickIds = computed(() => {
  const candidates = stepEquipmentCandidates.value
  if (candidates.length) return candidates
  if (!stepOpen.value) return []
  return (equipmentState.devices || [])
    .filter(
      (device) =>
        device?.id &&
        device.status !== EQUIPMENT_STATUS.SCRAPPED &&
        device.status !== EQUIPMENT_STATUS.REPAIRING,
    )
    .map((device) => device.id)
})
const stepEquipmentOptions = computed(() =>
  stepEquipmentPickIds.value.map((id) => {
    const device = getDeviceById(id)
    const base = deviceLabelById(id) || id
    const occupy = device?.occupyStatus ? ` · ${device.occupyStatus}` : ''
    const status =
      device?.status &&
      device.status !== EQUIPMENT_STATUS.IN_USE &&
      device.status !== EQUIPMENT_STATUS.IDLE
        ? ` · ${device.status}`
        : ''
    return { value: id, label: `${base}${occupy}${status}` }
  }),
)
const formSystemCtx = computed(() => {
  const selectedId = String(stepExecEquipmentId.value || '').trim()
  return {
    operatedAt: dayjs().format('YYYY-MM-DD HH:mm:ss'),
    equipmentId: selectedId || currentStep.value?.equipmentId || '',
    equipmentLabel:
      (selectedId ? deviceLabelById(selectedId) : '') || currentStep.value?.equipmentName || '',
    batchNo: order.value?.batchNo || '',
  }
})
const stepOperatedAtPicker = computed({
  get: () => formValues.OP_OPERATED_AT || undefined,
  set: (value) => {
    formValues.OP_OPERATED_AT = value || ''
  },
})
const openFeed = ref(false)
const feedHistoryCollapsed = ref(false)
const outputHistoryCollapsed = ref(false)
const feedForm = reactive({ stepNo: undefined, extra: false })
const feedSourceOptionsBase = [
  { value: 'fresh', label: '线边新料' },
  { value: 'recycle', label: '回流料' },
]

function feedSourceOptionsForRow(record) {
  if (isReextractOrder.value) return [{ value: 'reextract', label: '再提' }]
  const opts = [...feedSourceOptionsBase]
  opts.splice(1, 0, { value: 'hold_feed', label: '上游产出' })
  void record
  return opts
}

const isReextractOrder = computed(() => Boolean(order.value?.reextractOfBatchId))
const feedModalTitle = computed(() => (isReextractOrder.value ? '再提投料' : '投料过账'))
const feedSourceHint = computed(() => {
  if (isReextractOrder.value) {
    return '本单为再提指令，只可选对应的待再提批次。行内选批次或点「搜索更多」。'
  }
  const routeTip =
    '扣下游待投产出批时，投料来源请选「上游产出」（仅选原料批次，不支持按库位扣），不要与线边新料混选。'
  return `默认全部勾选「本次」；取消勾选后该行置灰不可填，确认时跳过。投料来源按行选择；新料 / 回流各自配置扣减方式。${routeTip}${contentBasisLabel()}可手填或空着后补。`
})

function normalizeRowFeedSource(source) {
  if (isReextractOrder.value) return 'reextract'
  if (source === 'recycle') return 'recycle'
  if (source === 'hold_feed') return 'hold_feed'
  return 'fresh'
}

function feedSourceForBatchList(source) {
  const s = normalizeRowFeedSource(source)
  if (s === 'recycle') return 'recycle'
  if (s === 'hold_feed') return 'hold_feed'
  return 'fresh'
}

function feedSourceForDeductMode(source) {
  const s = normalizeRowFeedSource(source)
  return s === 'recycle' ? 'recycle' : 'fresh'
}

function rowDeductMode(record) {
  void functionParamState.params.processFeedDeductMode
  void functionParamState.params.processFeedDeductModeRecycle
  if (isReextractOrder.value) return PROCESS_FEED_DEDUCT_MODES.BATCH_PICK
  if (normalizeRowFeedSource(record?.feedSource) === 'hold_feed') {
    return PROCESS_FEED_DEDUCT_MODES.BATCH_PICK
  }
  return getFeedDeductModeForSource(feedSourceForDeductMode(record?.feedSource))
}

function rowFifoOnly(record) {
  return rowDeductMode(record) === PROCESS_FEED_DEDUCT_MODES.LOCATION_FIFO
}

function rowEither(record) {
  return rowDeductMode(record) === PROCESS_FEED_DEDUCT_MODES.EITHER
}

function showFeedBatchSelect(record) {
  return !rowFifoOnly(record)
}

function needsFeedSourceLocation(record) {
  if (normalizeRowFeedSource(record?.feedSource) === 'hold_feed') return false
  if (rowFifoOnly(record)) return true
  if (rowEither(record) && !record?.batchId) return true
  return false
}

function feedBatchPlaceholder(record) {
  if (normalizeRowFeedSource(record?.feedSource) === 'hold_feed') return '选上游产出批'
  if (normalizeRowFeedSource(record?.feedSource) === 'recycle') return '可多选回流批次'
  if (rowEither(record)) return '可多选；不选=再选储罐/库位'
  return '可多选批次'
}

function feedLocationFollowText(record) {
  if (record?.batchId) {
    const name = tankName(record.locationId)
    return name !== '—' ? `随批次 · ${name}` : '随所选批次'
  }
  return '—'
}

function feedLocationOptionsForItem(itemId, feedSource) {
  if (normalizeRowFeedSource(feedSource) === 'hold_feed') return []
  return listFeedSourceLocations(itemId, order.value, {
    source: feedSourceForBatchList(feedSource) === 'recycle' ? 'recycle' : 'fresh',
  }).map((opt) => ({
    ...opt,
    // 下拉放宽后仍保留完整文案；选中态窄列时可用 title 悬停看全
    title: opt.label,
  }))
}

function openFeedLocationPicker(record) {
  if (record?.included === false) return
  feedLocationPickerRow.value = record
  feedLocationPickerOpen.value = true
}

/** 「选择更多」弹窗确认后来源库位。 */
function onFeedLocationPicked(row) {
  const target = feedLocationPickerRow.value
  if (!target) return
  target.locationId = row?.value || undefined
}

function feedContentPlaceholder(record) {
  if (needsFeedSourceLocation(record)) return '可手填，或空着后补'
  if (record?.convertByContent) return '必填'
  return '可选'
}

function onFeedRowSourceChange(record, source) {
  const next = normalizeRowFeedSource(source)
  record.feedSource = next === 'reextract' ? 'reextract' : next
  record.batchId = undefined
  record.locationId = undefined
  record.contentPct = null
  record.qcNo = '—'
  record.qcResult = '—'
  record.qcTaskId = ''
  if (rowFifoOnly(record) || rowEither(record)) return
  const preferred = listFeedableBatches(record.itemId, order.value, {
    source: next === 'recycle' ? 'recycle' : next === 'hold_feed' ? 'hold_feed' : 'fresh',
  })[0]
  if (preferred) onFeedBatchChange(record, preferred.id)
}

const feedContentPatchOpen = ref(false)
const feedContentPatchSaving = ref(false)
const feedContentPatch = reactive({
  feedId: '',
  batchNo: '',
  chargeOrderId: '',
  contentPct: null,
})

function openFeedContentPatch(record) {
  feedContentPatch.feedId = record.feedId || ''
  feedContentPatch.batchNo = record.batchNo || ''
  // 多配方主令补录时写回对应槽次指令；单配方仍用当前详情指令
  feedContentPatch.chargeOrderId = record.chargeOrderId || order.value?.id || ''
  feedContentPatch.contentPct = null
  feedContentPatchOpen.value = true
}

function closeFeedContentPatch() {
  feedContentPatchOpen.value = false
}

function saveFeedContentPatch() {
  const frac = contentPctToFraction(feedContentPatch.contentPct)
  if (!(Number(frac) > 0)) {
    message.warning(`请填写${contentBasisLabel()}`)
    return
  }
  const targetOrderId = String(feedContentPatch.chargeOrderId || '').trim() || order.value?.id || ''
  if (!targetOrderId) {
    message.warning('未找到对应批次指令')
    return
  }
  feedContentPatchSaving.value = true
  try {
    const res = backfillFeedContentFromAssay(targetOrderId, {
      feedId: feedContentPatch.feedId,
      content: frac,
    })
    if (!res.ok || !res.updated) {
      message.warning(res.message || '补录失败')
      return
    }
    message.success(`${contentBasisLabel()}已补录`)
    feedContentPatchOpen.value = false
  } finally {
    feedContentPatchSaving.value = false
  }
}

const outputContentPatchOpen = ref(false)
const outputContentPatchSaving = ref(false)
const outputContentPatch = reactive({
  outputId: '',
  batchId: '',
  batchNo: '',
  contentPct: null,
})

function openOutputContentPatch(record) {
  outputContentPatch.outputId = record.id || ''
  outputContentPatch.batchId = record.batchId || ''
  outputContentPatch.batchNo = record.batchNo || ''
  outputContentPatch.contentPct = null
  outputContentPatchOpen.value = true
}

function closeOutputContentPatch() {
  outputContentPatchOpen.value = false
}

function saveOutputContentPatch() {
  const frac = contentPctToFraction(outputContentPatch.contentPct)
  if (!(Number(frac) > 0)) {
    message.warning(`请填写${contentBasisLabel()}`)
    return
  }
  outputContentPatchSaving.value = true
  try {
    const res = backfillOutputContentFromAssay(order.value.id, {
      outputId: outputContentPatch.outputId,
      batchId: outputContentPatch.batchId,
      content: frac,
    })
    if (!res.ok || !res.updated) {
      message.warning(res.message || '补录失败')
      return
    }
    message.success(`产出${contentBasisLabel()}已补录`)
    outputContentPatchOpen.value = false
    assayListTick.value += 1
  } finally {
    outputContentPatchSaving.value = false
  }
}

const feedLineDrafts = ref([])
const feedBatchPickerOpen = ref(false)
const feedLocationPickerOpen = ref(false)
const feedLocationPickerRow = ref(null)
const feedBatchPickerRow = ref(null)
const openOutput = ref(false)
/** 化验/产出列表刷新计数；须在引用它的 computed/watch 之前声明，避免 TDZ 导致详情 setup 失败 */
const assayListTick = ref(0)
const confirmOpen = ref(false)
const editOpen = ref(false)
const downstreamModalOrderId = ref('')
const downstreamEditOpen = ref(false)
const downstreamConfirmOpen = ref(false)
const decideOpen = ref(false)
const decideSaving = ref(false)
const decideForm = reactive({
  outputId: '',
  batchId: '',
  itemLabel: '',
  batchNo: '',
  inspectConclusion: '—',
  disposition: undefined,
  locationId: '',
  itemId: '',
  role: '',
  stepNo: null,
})
const outputForm = reactive({ stepNo: undefined, extra: false })
const outputDrafts = ref([])
const deviation = ref('')
const outputEquipmentOptions = computed(() => listOutputEquipmentOptions())
/** 多配方：主令下各配方段阶段；单配方：本单工序 */
const reuseHoldSiblingOrders = computed(() => {
  const current = order.value
  if (!current) return []
  const mainId =
    current.instructionRole === 'route'
      ? current.id
      : String(current.routeInstructionId || '').trim()
  if (!mainId) return []
  // 含已关闭槽次：选项按配方段去重，保证各段工序都能选到
  return listMainCharges(mainId, { includeCancelled: true })
})
const outputHoldStepSelectOptions = computed(() =>
  outputHoldStepOptions(order.value, reuseHoldSiblingOrders.value),
)
function holdStepSelectValue(record) {
  if (record?.holdStepNo == null || record.holdStepNo === '') return undefined
  const orderId = String(record.holdOrderId || order.value?.id || '').trim()
  const holdOrder =
    record.holdOrder ||
    (orderId ? getBatchOrder(orderId) : null) ||
    reuseHoldSiblingOrders.value.find((row) => row.id === orderId) ||
    order.value
  return resolveHoldStepSelectValue({
    options: outputHoldStepSelectOptions.value,
    orderId,
    holdStepNo: record.holdStepNo,
    holdOrder,
  })
}
function onOutputHoldStepSelect(record, value) {
  if (!record) return
  if (value == null || value === '') {
    record.holdStepNo = null
    record.holdOrderId = ''
    record.holdOrder = null
    applyOutputDestinationKind(record, order.value)
    onOutputDestinationHoldStepChange(record)
    return
  }
  const parsed = parseHoldStepOptionValue(value)
  record.holdStepNo = parsed.stepNo
  record.holdOrderId = parsed.orderId || order.value?.id || ''
  const target =
    (parsed.orderId && getBatchOrder(parsed.orderId)) ||
    reuseHoldSiblingOrders.value.find((row) => row.id === parsed.orderId) ||
    order.value
  record.holdOrder = target
  record.destinationEquipTouched = false
  applyOutputDestinationKind(record, order.value)
  onOutputDestinationHoldStepChange(record)
}

function locationOptionsFor(disposition) {
  return listOutputLocationOptions(disposition)
}

function stepEquipmentOptionFor(record) {
  return stepEquipmentOption(order.value, record?.stepNo || outputForm.stepNo)
}

function applySuggestedOutputDestination(record) {
  if (!record || !createsOutputBatchDisposition(record.disposition)) return
  const patch = initOutputDestinationDraft({
    order: order.value,
    stepNo: record.stepNo || outputForm.stepNo,
    disposition: record.disposition,
    itemId: record.itemId,
    role: record.role,
  })
  Object.assign(record, patch)
}

function onOutputDestinationKindChange(record) {
  if (!record) return
  record.destinationEquipTouched = false
  record.destinationTouched = false
  if (isStockDestinationKind(record.destinationKind)) {
    const dest = suggestDefaultOutputDestination({
      order: order.value,
      stepNo: record.stepNo || outputForm.stepNo,
      disposition: record.disposition,
      itemId: record.itemId,
      role: record.role,
    })
    record.locationId = dest.locationId
    applyOutputDestinationKind(record, order.value)
  } else {
    applyOutputDestinationKind(record, order.value)
  }
  onOutputDestinationTouch(record)
}

function onOutputDestinationHoldStepChange(record) {
  if (!record) return
  record.destinationEquipTouched = false
  applyOutputDestinationKind(record, order.value)
  onOutputDestinationTouch(record)
}

function onOutputDestinationEquipChange(record) {
  if (record) record.destinationEquipTouched = true
  onOutputDestinationTouch(record)
}

function onOutputDestinationTouch(record) {
  if (record) record.destinationTouched = true
}

/**
 * 登记草稿门禁展示：
 * - 未配产出化验且未勾发起 → —
 * - 记录门禁 → 记录
 * - 硬门禁 → 硬门禁
 */
function outputDraftGateMeta(record) {
  if (!record) return { hard: false, record: false }
  const hasAssay = Boolean(record.assayLocked) || (record.assayScopes || []).length > 0
  if (!hasAssay) return { hard: false, record: false }
  if (isOutputDraftHardGate(record)) return { hard: true, record: false }
  return { hard: false, record: true }
}

/** 手勾发起（非配方必检）时可自选门禁 */
function canPickOutputDraftGate(record) {
  if (!record || record.assayLocked) return false
  return (record.assayScopes || []).length > 0
}

/** 是否按硬门禁卡处理方式 */
function isOutputDraftHardGate(record) {
  if (!record) return false
  if (!(record.assayLocked || (record.assayScopes || []).length > 0)) return false
  return record.assayHardGate === true
}

/** 草稿/已过账共用：指令快照缺下游字段时回补活配方 */
function draftSpawnPlanRows() {
  if (!order.value) return []
  const formulaPlans = getFormula(order.value.formulaId)?.outputs || []
  return [...(order.value.expectedOutputs || []), ...formulaPlans]
}

function onOutputDraftGateChange(record, gateMode) {
  if (!record || record.assayLocked) return
  record.assayHardGate = normalizeProcessGate(gateMode) === PROCESS_GATE_HARD
  ensureHardGateDisposition(record)
}

/** 配方产出行是否硬门禁（快照 / 活配方） */
function formulaAssayHardGate(line) {
  if (line?.assayHardGate === true) return true
  if (line?.assayHardGate === false) return false
  const formula = getFormula(order.value?.formulaId)
  const live = (formula?.outputs || []).find(
    (row) => row.itemId === line?.itemId && row.role === line?.role,
  )
  if (live?.assayHardGate === true) return true
  if (live?.assayHardGate === false) return false
  // 有必检 scopes 未标明时默认硬门禁（与过账「勾发起即硬」一致）
  return formulaAssayScopes(line).length > 0
}

/** 产出处理方式选项：各角色（含主产品）开放全集，含回用/再提 */
function outputDispositionOptionsFor() {
  return OUTPUT_DISPOSITION_OPTIONS.slice()
}

/** 硬门禁不再强制改处理方式（登记可选最终去向） */
function ensureHardGateDisposition() {
  /* no-op：方案 A */
}

function outputRowKey(row) {
  return row.id || row.batchId || `${row.role}-${row.itemId}-${row.at || ''}`
}

function dispositionFromLocation(locationId) {
  if (!locationId) return 'warehouse'
  const row = listTanks().find((tank) => tank.id === locationId)
  return row?.kind === 'tank' ? 'tank' : 'warehouse'
}

function defaultOutputDisposition(role, itemId, line) {
  if (role === 'recycle') return 'reuse'
  if (role === 'waste') return 'scrap'
  // 配置了开下游 → 默认下游待投
  if (line && hasDownstreamSpawnConfig(line)) return 'hold_feed'
  if (role === 'co' || role === 'by') return 'reuse'
  const name = itemLabel(itemId) || ''
  if (role === 'main') {
    if (name.includes('卤') || name.includes('液') || name.includes('水') || name.includes('漆')) {
      return 'tank'
    }
    return 'warehouse'
  }
  return 'reuse'
}

function locationPlaceholder(disposition) {
  if (outputDestinationRequiresLocation(disposition)) {
    if (disposition === 'tank') return '请选择储罐（必填）'
    return '请选择仓库/料仓（必填）'
  }
  if (isPendingDecideDisposition(disposition)) return '留位待判登记可不选'
  return '可选：挂库存点时选择'
}

const finalDispositionOptions = computed(() =>
  OUTPUT_DISPOSITION_OPTIONS.filter((item) => !isPendingDecideDisposition(item.value)),
)

function onOutputDispositionChange(record) {
  if (!createsOutputBatchDisposition(record.disposition)) {
    record.locationId = ''
    record.equipmentId = ''
    record.holdStepNo = null
    record.holdOrderId = ''
    record.holdOrder = null
    record.destinationKind = undefined
    record.destinationEquipTouched = false
    record.destinationTouched = false
    return
  }
  applySuggestedOutputDestination(record)
}

function outputSaveLead(rows) {
  const stock = rows.filter((row) => isStockOutputDisposition(row.disposition)).length
  const holdFeed = rows.filter((row) => row.disposition === 'hold_feed').length
  const hold = rows.filter(
    (row) => row.disposition === 'reuse' || row.disposition === 'reextract',
  ).length
  if (stock === rows.length) return '产出已入库'
  if (holdFeed === rows.length) return '产出已登记为下游待投'
  if (hold === rows.length) return '产出已登记为待回用或待再提批次'
  if (stock && (hold || holdFeed)) {
    return `产出已登记，其中 ${stock} 行已入库，${holdFeed + hold} 行下游待投/回用/再提`
  }
  if (stock) return `产出已登记，其中 ${stock} 行已入库`
  return '产出已登记'
}

function tankName(locationId) {
  if (!locationId) return '—'
  return listTanks().find((tank) => tank.id === locationId)?.name || '—'
}

const outputStepOptions = computed(() =>
  (order.value?.routeSnapshot || []).map((step) => ({
    value: step.stepNo,
    label: `${step.stepNo} ${step.name || ''}`,
  })),
)

function stepHasOutputs(stepNo) {
  return (order.value?.expectedOutputs || []).some((line) => Number(line.stepNo) === Number(stepNo))
}

/** 配方/计划产出行上已配置的产出检；有配置则强制勾选不可改。 */
function formulaAssayScopes(line) {
  if (Array.isArray(line?.assayScopes) && line.assayScopes.length) {
    return normalizeOutputAssayScopes(line.assayScopes)
  }
  const formula = getFormula(order.value?.formulaId)
  const live = (formula?.outputs || []).find(
    (row) => row.itemId === line?.itemId && row.role === line?.role,
  )
  return normalizeOutputAssayScopes(live?.assayScopes)
}

function onOutputAssayCheck(record, checked) {
  if (record?.assayLocked) return
  record.assayScopes = checked ? ['成品检'] : []
  if (!checked) {
    record.assayHardGate = false
  } else if (record.assayHardGate == null) {
    // 默认硬门禁，可在门禁列改成「记录」
    record.assayHardGate = true
  }
  ensureHardGateDisposition(record)
}

const outputIncludeHeaderChecked = computed(() => {
  const rows = outputDrafts.value || []
  if (!rows.length) return false
  return rows.every((row) => row.included !== false)
})

const outputIncludeHeaderIndeterminate = computed(() => {
  const rows = outputDrafts.value || []
  if (!rows.length) return false
  const n = rows.filter((row) => row.included !== false).length
  return n > 0 && n < rows.length
})

function onOutputIncludeCheckAll(checked) {
  ;(outputDrafts.value || []).forEach((row) => {
    row.included = Boolean(checked)
  })
}

const feedIncludeHeaderChecked = computed(() => {
  const rows = feedLineDrafts.value || []
  if (!rows.length) return false
  return rows.every((row) => row.included !== false)
})

const feedIncludeHeaderIndeterminate = computed(() => {
  const rows = feedLineDrafts.value || []
  if (!rows.length) return false
  const n = rows.filter((row) => row.included !== false).length
  return n > 0 && n < rows.length
})

function onFeedIncludeCheckAll(checked) {
  ;(feedLineDrafts.value || []).forEach((row) => {
    row.included = Boolean(checked)
  })
}

/** 可被表头全选切换的行（配方必检行锁定，不参与全选） */
const outputAssayToggleableRows = computed(() =>
  (outputDrafts.value || []).filter((row) => !row.assayLocked && row.included !== false),
)

const outputAssayHeaderChecked = computed(() => {
  const rows = outputAssayToggleableRows.value
  if (!rows.length) return false
  return rows.every((row) => (row.assayScopes || []).includes('成品检'))
})

const outputAssayHeaderIndeterminate = computed(() => {
  const rows = outputAssayToggleableRows.value
  if (!rows.length) return false
  const checked = rows.filter((row) => (row.assayScopes || []).includes('成品检')).length
  return checked > 0 && checked < rows.length
})

/** 表头勾选：全选/取消发起产出化验（不影响配方必检行） */
function onOutputAssayCheckAll(checked) {
  outputAssayToggleableRows.value.forEach((row) => {
    onOutputAssayCheck(row, Boolean(checked))
  })
}

/** 同物料同角色同阶段已完成的产出检（仅用于滞后带出含量，不再跨批共用检单） */
function findLatestCompletedOutputAssay(record) {
  const stepNo = Number(record?.stepNo || outputForm.stepNo)
  const rows = (order.value?.outputQcRecords || []).filter((qc) => {
    if (qc.itemId !== record?.itemId) return false
    if (record?.role && qc.role && qc.role !== record.role) return false
    if (stepNo > 0 && qc.stepNo && Number(qc.stepNo) !== stepNo) return false
    if (String(qc.bizScope || '成品检').trim() !== '成品检') return false
    if (!qc.taskId && !qc.qcNo) return false
    const task = qc.taskId ? getQcTaskById(qc.taskId) : null
    if (task?.bizScope && task.bizScope !== '成品检') return false
    if (task && task.qcStatus === QC_TASK_STATUS.CANCELLED) return false
    return true
  })
  for (let i = rows.length - 1; i >= 0; i -= 1) {
    const qc = rows[i]
    const task = qc.taskId ? getQcTaskById(qc.taskId) : null
    const status = task?.qcStatus || qc.qcStatus || ''
    if (status === QC_TASK_STATUS.COMPLETED || status === '已完成') {
      return { qc, task }
    }
  }
  return null
}

function buildOutputDrafts() {
  const all = order.value?.expectedOutputs || []
  const stepNo = Number(outputForm.stepNo)
  let lines = all.filter((line) => Number(line.stepNo) === stepNo)
  if (outputForm.extra) {
    const seen = new Set(lines.map((line) => `${line.role}-${line.itemId}`))
    all.forEach((line) => {
      const key = `${line.role}-${line.itemId}`
      if (seen.has(key)) return
      if (Number(line.stepNo) === stepNo) return
      lines = [...lines, line]
      seen.add(key)
    })
  }
  outputDrafts.value = lines.map((line, index) => {
    const posted = postedOutputQty(line.itemId, line.role)
    const lineStep = Number(line.stepNo) > 0 ? Number(line.stepNo) : stepNo
    const unit = itemUnit(line.itemId) || order.value?.unit || ''
    const name = itemLabel(line.itemId) || '—'
    const forcedScopes = formulaAssayScopes(line)
    const assayLocked = forcedScopes.length > 0
    const assayHardGate = assayLocked ? formulaAssayHardGate(line) : false
    const draftKey = {
      itemId: line.itemId,
      role: line.role,
      stepNo: lineStep,
    }
    const completed = findLatestCompletedOutputAssay(draftKey)
    const hasCompletedAssay = Boolean(completed)
    const assayContent = completed?.task ? extractContentFractionFromQcTask(completed.task) : null
    // 滞后：已有完成检单且配方未强制 → 默认不勾发起；含量尽量带出
    const assayScopes = assayLocked ? forcedScopes : []
    const contentPct = assayContent != null ? contentToPct(assayContent) : null
    const card = itemMasterCard(line.itemId)
    // 与已登记明细一致：快照缺下游配置时从活配方回补
    const spawnLine = withDownstreamSpawnFromPlan(
      { ...line, stepNo: lineStep },
      draftSpawnPlanRows(),
    )
    const spawnCfg = normalizeDownstreamSpawn(spawnLine)
    let disposition = defaultOutputDisposition(line.role, line.itemId, {
      ...line,
      ...spawnCfg,
    })
    if (order.value?.productionRouteId && listRouteHoldChildren(order.value, line.itemId).length) {
      disposition = 'hold_feed'
    }
    return {
      key: `${line.role}-${line.itemId}-${index}`,
      role: line.role,
      stepNo: lineStep,
      roleLabel: roleLabel[line.role] || line.role,
      itemId: line.itemId,
      // 名称 / 编码 / 规格拆列展示，避免挤在一格被截断
      itemName: card.name || name || '—',
      itemCode: card.code || '—',
      specText: card.specModel || '—',
      item: unit ? `${name} ${unit}` : name,
      unit,
      qty: line.qty,
      qtyText: formatQtyWithUnit(line.qty, unit),
      posted,
      postedText: posted > 0 ? formatQtyWithUnit(posted, unit) : '—',
      // 默认全部勾选本次；取消勾选后整行置灰不可填
      included: true,
      // 本次实产默认空，须现场填写（避免用剩余量预填连点误过账）
      actual: null,
      contentPct,
      contentFromAssay: contentPct != null,
      hasCompletedAssay,
      disposition,
      ...(createsOutputBatchDisposition(disposition)
        ? initOutputDestinationDraft({
            order: order.value,
            stepNo: lineStep,
            disposition,
            itemId: line.itemId,
            role: line.role,
          })
        : {
            destinationKind: undefined,
            equipmentId: '',
            locationId: '',
            holdStepNo: null,
            holdOrderId: '',
            destinationTouched: false,
            destinationEquipTouched: false,
          }),
      assayLocked,
      assayHardGate,
      assayScopes,
      ...spawnCfg,
    }
  })
}

function defaultOutputStepNo() {
  const steps = order.value?.routeSnapshot || []
  const withOut = steps.find((step) =>
    (order.value?.expectedOutputs || []).some(
      (line) =>
        Number(line.stepNo) === Number(step.stepNo) &&
        Number(line.qty) > 0 &&
        !(postedOutputQty(line.itemId, line.role) > 0),
    ),
  )
  return withOut?.stepNo || steps[steps.length - 1]?.stepNo || steps[0]?.stepNo
}

function isStepClosedOnOrder(stepOrNo) {
  const stepNo = typeof stepOrNo === 'object' ? stepOrNo?.stepNo : stepOrNo
  const step =
    typeof stepOrNo === 'object' && stepOrNo
      ? stepOrNo
      : (order.value?.routeSnapshot || []).find((s) => Number(s.stepNo) === Number(stepNo))
  return step?.enabledOnOrder === false
}

function openOutputFor(stepNo) {
  const upstreamErrors = routeUpstreamOperateErrors(order.value)
  if (upstreamErrors.length) {
    message.warning(upstreamErrors[0])
    return
  }
  if (isStepClosedOnOrder(stepNo)) {
    message.warning('本阶段已对本单关闭，不能产出')
    return
  }
  outputHistorySpawnSelectedKeys.value = []
  resetHistoryFilters()
  outputForm.stepNo = stepNo || defaultOutputStepNo()
  outputForm.extra = false
  // 补充框默认空：留空不改整单；有新情况再填，追加到偏差流水
  deviation.value = ''
  outputHistoryCollapsed.value = false
  syncOutputModalWidth()
  openOutput.value = true
  buildOutputDrafts()
}

function outputModalGetContainer() {
  if (isOutputRegisterPage.value && outputPageMountRef.value) return outputPageMountRef.value
  return document.body
}

function onOutputSurfaceCancel() {
  if (outputSaving.value) return
  if (isOutputRegisterPage.value) {
    leaveOutputRegisterPage()
    return
  }
  openOutput.value = false
}

/** 系统内新标签打开产出登记页（独立 path，可与详情标签并存） */
function openOutputRegisterInAppTab() {
  const id = order.value?.id
  if (!id) return
  const stepNo = Number(outputForm.stepNo)
  const path = `/production/work-orders/${id}/output-register`
  const fullPath = stepNo > 0 ? `${path}?stepNo=${stepNo}` : path
  openOutput.value = false
  openTab(fullPath, outputRegisterPageTitle.value || '产出登记')
  router.push(fullPath)
}

function leaveOutputRegisterPage({ force = false } = {}) {
  if (!force && outputSaving.value) return
  openOutput.value = false
  const id = String(route.params.id || order.value?.id || '')
  const detailPath = id ? `/production/work-orders/${id}` : '/production/work-orders'
  const registerPath = route.path
  closeTab(registerPath)
  if (id) {
    openTab(detailPath, order.value?.batchNo || '批次指令')
    router.push(detailPath)
  } else {
    router.push(detailPath)
  }
}

/** 进入产出登记页时自动打开表单，并带上 query 中的阶段 */
function syncOutputRegisterPage() {
  if (!isOutputRegisterPage.value || !order.value) return
  const rawStep = route.query.stepNo
  const stepNo = rawStep != null && rawStep !== '' ? Number(rawStep) : undefined
  const hasStep = Number.isFinite(stepNo) && stepNo > 0
  if (!openOutput.value) {
    openOutputFor(hasStep ? stepNo : undefined)
  } else if (hasStep && Number(outputForm.stepNo) !== stepNo) {
    outputForm.stepNo = stepNo
    buildOutputDrafts()
  }
  if (rawStep != null) {
    const nextQuery = { ...route.query }
    delete nextQuery.stepNo
    router.replace({ path: route.path, query: nextQuery })
  }
}

watch(
  () => route.params.id,
  () => {
    detailTab.value = 'info'
  },
)

watch(
  () => [isOutputRegisterPage.value, order.value?.id, route.query.stepNo],
  async () => {
    if (!isOutputRegisterPage.value) return
    await nextTick()
    syncOutputRegisterPage()
  },
  { immediate: true },
)

watch(
  () => [outputForm.stepNo, outputForm.extra],
  () => {
    if (!openOutput.value) return
    buildOutputDrafts()
  },
)
const feedStepOptions = computed(() =>
  (order.value?.routeSnapshot || []).map((step) => ({
    value: step.stepNo,
    label: `${step.stepNo} ${step.name || ''}`,
  })),
)
const stepFeedSummary = computed(() => {
  const stepNo = currentStep.value?.stepNo
  if (stepNo == null) return []
  const posted = order.value?.feeds || []
  const lines = (order.value?.theoreticalFeeds || []).filter(
    (line) => Number(line.stepNo) === Number(stepNo),
  )
  if (!lines.length) return []
  return lines.map((line, index) => {
    const feeds = posted.filter(
      (f) => f.itemId === line.itemId && Number(f.stepNo) === Number(stepNo),
    )
    const lastContent = feeds.length ? feeds[feeds.length - 1].contentUsed : null
    return {
      key: `sum-${line.itemId}-${index}`,
      item: itemLabel(line.itemId),
      planQty: line.qty,
      posted: feeds.reduce((s, f) => s + Number(f.qty), 0) || 0,
      contentText: lastContent == null || lastContent === '' ? '—' : lastContent,
      batches: feeds.map((f) => `${f.batchNo} ${f.qty}`).join('，') || '—',
    }
  })
})

const stepOutputSummary = computed(() => {
  const stepNo = currentStep.value?.stepNo
  if (stepNo == null) return []
  const lines = (order.value?.expectedOutputs || []).filter(
    (line) => Number(line.stepNo) === Number(stepNo),
  )
  if (!lines.length) return []
  return lines.map((line, index) => {
    const outputs = (order.value?.outputs || []).filter(
      (row) =>
        row.itemId === line.itemId &&
        Number(row.stepNo) === Number(stepNo) &&
        (!line.role || row.role === line.role),
    )
    const posted = outputs.reduce((sum, row) => sum + Number(row.qty || 0), 0)
    const dispositionLabels = [
      ...new Set(
        outputs
          .map((row) => {
            const disp = normalizeOutputDisposition(row.disposition)
            return disp ? OUTPUT_DISPOSITION_LABEL[disp] || disp : ''
          })
          .filter(Boolean),
      ),
    ]
    const destinations = [
      ...new Set(
        outputs.map((row) => {
          const batch = row.batchId ? getMaterialBatch(row.batchId) : null
          return formatOutputDestinationText({
            locationId: batch?.locationId || row.locationId,
            equipmentId: batch?.equipmentId || row.equipmentId,
            holdStepNo: row.holdStepNo ?? batch?.holdStepNo,
            holdOrderId: row.holdOrderId || batch?.holdOrderId,
            holdOrder: getBatchOrder(row.holdOrderId || batch?.holdOrderId),
            order: order.value,
          })
        }),
      ),
    ].filter((text) => text && text !== '—')
    return {
      key: `out-sum-${line.role || 'r'}-${line.itemId}-${index}`,
      roleLabel: OUTPUT_ROLE_LABEL[line.role] || line.role || '—',
      item: itemLabel(line.itemId),
      planQty: line.qty,
      posted: posted || 0,
      dispositionLabel: dispositionLabels.join('，') || '—',
      destinationText: destinations.join('；') || '—',
      batches: outputs.map((row) => `${row.batchNo || '—'} ${row.qty}`).join('，') || '—',
    }
  })
})

function postedQtyForItem(itemId) {
  return (order.value?.feeds || [])
    .filter((f) => f.itemId === itemId)
    .reduce((s, f) => s + Number(f.qty || 0), 0)
}

function buildFeedLineDrafts() {
  const all = order.value?.theoreticalFeeds || []
  const stepNo = Number(feedForm.stepNo)
  let lines = all.filter((line) => Number(line.stepNo) === stepNo)
  if (feedForm.extra) {
    const seen = new Set(lines.map((line) => line.itemId))
    all.forEach((line) => {
      if (seen.has(line.itemId)) return
      if (Number(line.stepNo) === stepNo) return
      lines = [...lines, line]
      seen.add(line.itemId)
    })
  }
  if (order.value?.reworkOfBatchId) {
    const src = getMaterialBatch(order.value.reworkOfBatchId)
    if (src && !lines.some((line) => line.itemId === src.itemId)) {
      lines = [
        ...lines,
        {
          itemId: src.itemId,
          qty: order.value.qty,
          convertByContent: false,
        },
      ]
    }
  }
  void functionParamState.params.processFeedDeductMode
  void functionParamState.params.processFeedDeductModeRecycle
  const drafts = []
  lines.forEach((line, index) => {
    const posted = postedQtyForItem(line.itemId)
    let feedSource = isReextractOrder.value ? 'reextract' : 'fresh'
    const batchesFresh = listFeedableBatches(line.itemId, order.value, { source: 'fresh' })
    const batchesHold = listFeedableBatches(line.itemId, order.value, {
      source: 'hold_feed',
    })
    const card = itemMasterCard(line.itemId)
    const unit = itemUnit(line.itemId) || order.value?.unit || 'kg'
    const convertByContent = Boolean(line.convertByContent)
    const assumedContent = resolveAssumedContentForLine(line)
    const base = {
      itemId: line.itemId,
      item: card.name || itemLabel(line.itemId),
      itemCode: card.code || '—',
      specText: card.specModel || '—',
      unit,
      planQty: line.qty,
      planQtyText: formatQtyWithUnit(line.qty, unit),
      posted,
      postedText: formatQtyWithUnit(posted, unit),
      included: true,
      convertByContent,
      assumedContent,
      feedSource,
    }
    // 软合批下游：理论投料挂多源批 → 预拆成多行分批投
    const preferredMeta =
      Array.isArray(line.preferredBatches) && line.preferredBatches.length
        ? line.preferredBatches
        : line.preferredBatchId
          ? [
              {
                batchId: line.preferredBatchId,
                batchNo: line.preferredBatchNo || '',
                qty: line.qty,
              },
            ]
          : []
    const preferredBatches = preferredMeta
      .map((meta) => getMaterialBatch(meta.batchId))
      .filter((batch) => batch?.id)
    if (order.value?.productionRouteId || batchesHold.length) {
      const seen = new Set(preferredBatches.map((batch) => batch.id))
      batchesHold.forEach((batch) => {
        if (batch.status === 'await_hold_feed' && !seen.has(batch.id)) {
          preferredBatches.push(batch)
          seen.add(batch.id)
        }
      })
      if (
        preferredBatches.some((batch) => batch.status === 'await_hold_feed') ||
        (preferredBatches.length === 0 && batchesHold.length > 0)
      ) {
        feedSource = 'hold_feed'
      }
    }
    const batches = feedSource === 'hold_feed' ? batchesHold : batchesFresh
    const deductSource = feedSourceForDeductMode(feedSource)
    const mode = isReextractOrder.value
      ? PROCESS_FEED_DEDUCT_MODES.BATCH_PICK
      : getFeedDeductModeForSource(deductSource)
    const fifoOnly = mode === PROCESS_FEED_DEDUCT_MODES.LOCATION_FIFO
    const either = mode === PROCESS_FEED_DEDUCT_MODES.EITHER
    base.feedSource = feedSource
    if (!fifoOnly && !either && preferredBatches.length > 1) {
      preferredBatches.forEach((batch) => {
        drafts.push(makeFeedDraftRow(base, batch, null))
      })
      return
    }
    const preselectBatch = !fifoOnly && !either
    let selected = null
    if (preselectBatch) {
      selected = preferredBatches[0] || batches[0] || null
    }
    const qc = selected
      ? resolveMaterialBatchQc(selected)
      : { qcNo: '—', qcResult: '—', qcTaskId: '' }
    drafts.push({
      ...base,
      key: `${line.itemId}-${index}`,
      batchId: selected?.id || undefined,
      locationId: selected?.locationId || undefined,
      qty: null,
      contentPct: selected ? contentToPct(selected.content) : null,
      qcNo: qc.qcNo,
      qcResult: qc.qcResult,
      qcTaskId: qc.qcTaskId,
    })
  })
  feedLineDrafts.value = drafts
}

/** 本弹窗是否含「按含量折算」行（用于提示文案） */
const feedHasConvertByContent = computed(() =>
  (feedLineDrafts.value || []).some((row) => row.convertByContent),
)

/** 剩余理论毛重 = 计划 − 已过账 */
function planRemainGross(row) {
  return round3(Math.max(0, Number(row?.planQty || 0) - Number(row?.posted || 0)))
}

/**
 * 解析配方假定含量（0~1）：优先理论行快照 assumedContent，否则回查当前配方行。
 */
function storedBasisNumber(value) {
  if (value == null || value === '') return null
  const n = Number(value)
  if (!Number.isFinite(n)) return null
  if (isConcentrationBasis()) return n > 0 ? n : null
  return contentAsFraction(value)
}

function resolveAssumedContentForLine(line) {
  if (!line?.convertByContent) return null
  const fromSnap = storedBasisNumber(line.assumedContent)
  if (fromSnap != null) return fromSnap
  const formula = getFormula(order.value?.formulaId)
  const source = (formula?.lines || []).find((item) => item.itemId === line.itemId)
  return storedBasisNumber(source?.content)
}

function resolveAssumedContent(row) {
  return resolveAssumedContentForLine(row)
}

/**
 * 指导量（只读）：按含量折算时 = 剩余理论 × 配方假定含量 ÷ 批次有效含量；
 * 非折算或条件不足时显示 —。
 */
function calcFeedGuideQty(record) {
  if (!record?.convertByContent) return null
  const remain = planRemainGross(record)
  if (!(remain > 0)) return null
  const assumed = resolveAssumedContent(record)
  const batchC = contentPctToFraction(record?.contentPct)
  if (!(basisDivisor(assumed) > 0) || !(basisDivisor(batchC) > 0)) return null
  return suggestActualFeedQty({
    planRemainQty: remain,
    convertByContent: true,
    assumedContent: assumed,
    batchContent: batchC,
    // 指导量按公式展示，不按库存截断，便于对照「该投多少」
    availableQty: undefined,
  })
}

function feedGuideQtyText(record) {
  const qty = calcFeedGuideQty(record)
  if (qty == null) return '—'
  return formatQtyWithUnit(qty, record?.unit || '')
}

/** 改有效含量后，折算物料同步重算建议实投（可再手改） */
function onFeedContentPctChange(record) {
  if (!record?.convertByContent) return
  const remain = planRemainGross(record)
  if (!(remain > 0)) return
  const assumed = resolveAssumedContent(record)
  const batchC = contentPctToFraction(record.contentPct)
  if (!(basisDivisor(assumed) > 0) || !(basisDivisor(batchC) > 0)) return
  const batch = record.batchId ? getMaterialBatch(record.batchId) : null
  record.qty = suggestActualFeedQty({
    planRemainQty: remain,
    convertByContent: true,
    assumedContent: assumed,
    batchContent: batchC,
    availableQty: batch?.qty,
  })
}

function resolveMaterialBatchQc(batch) {
  return resolveBatchInspectInfo(batch)
}

function batchOptionsForItem(itemId, feedSource) {
  return listFeedableBatches(itemId, order.value, {
    source: feedSourceForBatchList(feedSource),
  }).map((batch) => {
    const qc = resolveMaterialBatchQc(batch)
    const qcTag = qc.qcResult && qc.qcResult !== '—' ? ` 检验${qc.qcResult}` : ''
    const ledgerAt = resolveBatchLedgerAt(batch)
    const atTag = ledgerAt ? ` 入账 ${ledgerAt}` : ''
    const srcTag = resolveBatchSourceTypeLabel(batch)
    const srcShort = srcTag && srcTag !== '—' ? ` ${srcTag}` : ''
    return {
      value: batch.id,
      label: `${batch.batchNo}${srcShort}${qcTag}${atTag} 剩余 ${batch.qty}${batch.unit || ''} ${contentBasisLabel()} ${contentWithUnit(batch.content)} 效期 ${batch.expiryDate || '—'}`,
    }
  })
}

function feedBatchSelectValue(record) {
  return record?.batchId ? [record.batchId] : []
}

function onFeedBatchChange(record, batchId) {
  const batch = batchId ? getMaterialBatch(batchId) : null
  record.batchId = batchId || undefined
  const remain = planRemainGross(record)
  if (batch) {
    record.contentPct = contentToPct(batch.content)
    record.locationId = batch.locationId || undefined
    // 选批后按含量反算建议实投；理论量列仍用 planQty 对照
    record.qty = suggestActualFeedQty({
      planRemainQty: remain,
      convertByContent: Boolean(record.convertByContent),
      assumedContent: resolveAssumedContent(record),
      batchContent: batch.content,
      availableQty: batch.qty,
    })
  } else {
    // 清空批次 → 改走选罐/库位：含量置空，实投留空手填
    record.contentPct = null
    record.locationId = undefined
    record.qty = null
  }
  const qc = resolveMaterialBatchQc(batch)
  record.qcNo = qc.qcNo
  record.qcResult = qc.qcResult
  record.qcTaskId = qc.qcTaskId
}

/** 行内多选：一台落本行；多台按可投量拆成多行（与「搜索更多」一致）。 */
function onFeedBatchSelectChange(record, ids) {
  const list = (Array.isArray(ids) ? ids : ids ? [ids] : [])
    .map((id) => String(id || '').trim())
    .filter(Boolean)
  if (!list.length) {
    onFeedBatchChange(record, undefined)
    return
  }
  if (list.length === 1) {
    onFeedBatchChange(record, list[0])
    return
  }
  const batches = list.map((id) => getMaterialBatch(id)).filter((batch) => batch?.id)
  if (!batches.length) {
    onFeedBatchChange(record, undefined)
    return
  }
  feedBatchPickerRow.value = record
  onFeedBatchesPicked(batches)
}

function openFeedBatchQc(record) {
  if (!record) return
  openQcDocDetail({ taskId: record.qcTaskId, qcNo: record.qcNo }, { router, openTab })
}

const feedBatchPickerSelectedIds = computed(() => {
  const id = feedBatchPickerRow.value?.batchId
  return id ? [id] : []
})

function openFeedBatchPicker(record) {
  if (record?.included === false) return
  feedBatchPickerRow.value = record
  feedBatchPickerOpen.value = true
}

function cloneFeedDraftBase(row) {
  return {
    itemId: row.itemId,
    item: row.item,
    itemCode: row.itemCode,
    specText: row.specText,
    unit: row.unit,
    planQty: row.planQty,
    planQtyText: row.planQtyText,
    posted: row.posted,
    postedText: row.postedText,
    included: row.included !== false,
    convertByContent: row.convertByContent,
    assumedContent: row.assumedContent ?? null,
    feedSource: normalizeRowFeedSource(row.feedSource),
  }
}

function makeFeedDraftRow(base, batch, qty) {
  const qc = resolveMaterialBatchQc(batch)
  return {
    ...cloneFeedDraftBase(base),
    key: `${base.itemId}-${batch?.id || 'none'}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    batchId: batch?.id || undefined,
    locationId: batch?.locationId || undefined,
    qty: qty == null ? null : qty,
    contentPct: contentToPct(batch?.content),
    qcNo: qc.qcNo,
    qcResult: qc.qcResult,
    qcTaskId: qc.qcTaskId,
  }
}

/**
 * 搜索更多多选确认后：一个批次一行。
 * 按含量折算 → 按「目标有效量」分摊再反算各批实投；否则按剩余理论毛重分摊（候选批已按近效先出排序）。
 */
function onFeedBatchesPicked(batches) {
  const row = feedBatchPickerRow.value
  const list = (Array.isArray(batches) ? batches : batches ? [batches] : []).filter((b) => b?.id)
  if (!row) return
  if (!list.length) {
    onFeedBatchChange(row, undefined)
    return
  }
  if (list.length === 1) {
    onFeedBatchChange(row, list[0].id)
    return
  }
  const idx = feedLineDrafts.value.findIndex((item) => item.key === row.key)
  if (idx < 0) return
  const allocated = allocateSuggestedFeedQtys({
    planRemainQty: planRemainGross(row),
    convertByContent: Boolean(row.convertByContent),
    assumedContent: resolveAssumedContent(row),
    batches: list,
  })
  const nextRows = allocated.map(({ batch, qty }) => makeFeedDraftRow(row, batch, qty))
  feedLineDrafts.value.splice(idx, 1, ...nextRows)
}

function batchNo(id) {
  return getMaterialBatch(id)?.batchNo || '—'
}

function removePending() {
  Modal.confirm({
    title: '删除批次指令',
    content: `删除「${order.value?.batchNo || ''}」？只有待下发且尚未投料的指令可以删除。`,
    okText: '删除',
    okType: 'danger',
    cancelText: '取消',
    onOk() {
      try {
        deletePendingOrder(order.value.id)
        message.success('已删除')
        goBack()
      } catch (error) {
        message.error(error.message || '删除失败')
      }
    },
  })
}

function release() {
  try {
    const current = order.value
    const mainId = isRouteMain.value ? pageOrder.value?.id : current?.routeInstructionId
    if (mainId && (isRouteMain.value || current?.productionRouteId)) {
      const targets = listMainCharges(mainId).filter(
        (row) => row.status === 'pending_release' && !row.tankHold,
      )
      if (!targets.length) throw new Error('没有待下发的配方')
      targets.forEach((row) => releaseOrder(row.id))
      message.success(targets.length > 1 ? `已下发 ${targets.length} 张` : '已下发')
      return
    }
    if (current && !current.parentOrderId) {
      current.feedHold = false
      current.tankHold = false
    }
    releaseOrder(current.id)
    message.success('已下发')
  } catch (error) {
    message.error(error.message)
  }
}

function cancelOrder() {
  Modal.confirm({
    title: '作废批次指令',
    content: '作废后不可再下发或投料。确认作废？',
    okText: '作废',
    okType: 'danger',
    cancelText: '取消',
    onOk() {
      try {
        cancelBatchOrder(order.value.id)
        message.success('已作废')
      } catch (error) {
        message.error(error.message)
      }
    },
  })
}

function paramPlaceholder(field) {
  const parts = []
  if (field?.target != null && field.target !== '') parts.push(`目标 ${field.target}`)
  if (field?.min != null && field.min !== '' && field?.max != null && field.max !== '') {
    parts.push(`${field.min}~${field.max}`)
  } else if (field?.min != null && field.min !== '') {
    parts.push(`≥${field.min}`)
  } else if (field?.max != null && field.max !== '') {
    parts.push(`≤${field.max}`)
  }
  return parts.join(' · ') || '请输入'
}

function paramLabel(field) {
  return field.unit ? `${field.name}（${field.unit}）` : field.name || '参数'
}

watch(
  () => [feedForm.stepNo, feedForm.extra],
  () => {
    if (!openFeed.value) return
    buildFeedLineDrafts()
  },
)

function defaultFeedStepNo() {
  const steps = order.value?.routeSnapshot || []
  const withFeed = steps.find((step) =>
    (order.value?.theoreticalFeeds || []).some(
      (line) => Number(line.stepNo) === Number(step.stepNo),
    ),
  )
  if (withFeed && !order.value?.confirmedSteps?.includes(withFeed.stepNo)) return withFeed.stepNo
  const pending = steps.find((step) => !order.value?.confirmedSteps?.includes(step.stepNo))
  return pending?.stepNo || steps[0]?.stepNo
}

function openFeedFor(stepNo) {
  const upstreamErrors = routeUpstreamOperateErrors(order.value)
  if (upstreamErrors.length) {
    message.warning(upstreamErrors[0])
    return
  }
  if (isStepClosedOnOrder(stepNo)) {
    message.warning('本阶段已对本单关闭，不能投料')
    return
  }
  feedForm.stepNo = stepNo || defaultFeedStepNo()
  feedForm.extra = false
  feedHistoryCollapsed.value = false
  openFeed.value = true
  buildFeedLineDrafts()
}

function refreshStepQcLink(batchOrder, stepNo) {
  const link = getStepQcLink(batchOrder, stepNo)
  if (!link?.taskId) return link
  const task = getQcTaskById(link.taskId)
  if (!task) return link
  return {
    ...link,
    qcNo: task.qcNo || link.qcNo,
    qcStatus: task.qcStatus || link.qcStatus,
    qcResult: task.qcResult || link.qcResult,
    inspectedAt: task.inspectedAt || link.inspectedAt,
  }
}

function stepHasFeeds(stepNo) {
  return (order.value?.theoreticalFeeds || []).some(
    (line) => Number(line.stepNo) === Number(stepNo),
  )
}

/** 列表入口置灰原因（不含弹窗内才填的参数；参数仍在弹窗里校验）。 */
function stepConfirmListBlockers(step) {
  void functionParamState.params.enableSequentialBatchStep
  void functionParamState.params.batchStepConfirmPostGate
  const errors = []
  if (!step || order.value?.status !== 'running') return errors
  errors.push(...routeUpstreamOperateErrors(order.value))
  if (step.enabledOnOrder === false) {
    errors.push('本阶段已对本单关闭')
    return errors
  }
  errors.push(...stepSequenceConfirmErrors(order.value, step))
  errors.push(...stepFeedConfirmErrors(order.value, step))
  errors.push(...stepOutputConfirmErrors(order.value, step))
  const gate = normalizeProcessGate(step.gateMode)
  if (gate === PROCESS_GATE_HARD && stepProcessHardGateBlocked(order.value, step)) {
    errors.push('硬门禁化验未完成或未通过')
  }
  return errors
}

/** 待下发、执行中可关闭或恢复任意步骤 */
const canAdjustStepEnabled = computed(() => {
  if (mainLocked.value) return false
  const status = order.value?.status
  return status === 'pending_release' || status === 'running'
})

const selectedStep = computed(
  () => stepRows.value.find((row) => row.stepNo === selectedStepKeys.value[0]) || null,
)

const selectedStepClosed = computed(() => selectedStep.value?.enabledOnOrder === false)

const stepRowSelection = computed(() => ({
  type: 'radio',
  fixed: true,
  columnWidth: 48,
  selectedRowKeys: selectedStepKeys.value,
  onChange: (keys) => {
    selectedStepKeys.value = keys
  },
}))

watch(stepRows, (rows) => {
  const key = selectedStepKeys.value[0]
  if (key == null) return
  if (!rows.some((row) => row.stepNo === key)) selectedStepKeys.value = []
})

function confirmToggleStepEnabled(record) {
  if (!record) return
  const closing = record.enabledOnOrder !== false
  const name = record.name || record.processName || `步骤${record.stepNo}`
  Modal.confirm({
    title: closing ? '本步不做' : '恢复本步',
    content: closing
      ? `关闭「${name}」后，本单不再投料、产出和确认这一步。已经确认过的记录会撤销。`
      : `恢复「${name}」，本单继续做这一步。`,
    okText: closing ? '关闭' : '恢复',
    okType: closing ? 'danger' : 'primary',
    cancelText: '取消',
    onOk() {
      onToggleStepEnabled(record, !closing)
    },
  })
}

function onToggleStepEnabled(record, enabled) {
  if (!order.value?.id) return
  try {
    setBatchStepEnabled(order.value.id, record.stepNo, enabled)
    message.success(enabled ? '已恢复本步' : '已关闭本步')
  } catch (e) {
    message.error(e?.message || '切换失败')
  }
}

function stepConfirmListBlocked(step) {
  return stepConfirmListBlockers(step).length > 0
}

function stepConfirmListBlockTip(step) {
  const errors = stepConfirmListBlockers(step)
  return errors.length ? errors.join('；') : ''
}

function stepAssaySchemes(step) {
  return resolveAssaySchemesForStep(step, resolveProcessForStep(step))
}

function stepProcessAssaySchemes(step) {
  return stepAssaySchemes(step).filter(isProcessAssayScheme)
}

function stepHasOutputAssayHint(step) {
  return stepAssaySchemes(step).some(isFinishedAssayScheme)
}

function latestRecordForScheme(records, scheme) {
  const list = (records || []).filter(
    (row) =>
      (scheme.id && row.schemeId === scheme.id) ||
      (!scheme.id &&
        row.bizScope === scheme.bizScope &&
        String(row.templateCode || '') === String(scheme.templateCode || '')),
  )
  return list.length ? list[list.length - 1] : null
}

function assayCandidatesOfStep(step, scheme) {
  const proc = resolveProcessForStep(step)
  return assayItemCandidatesForStep(step, proc, order.value?.itemId, {
    scheme,
    order: order.value,
  })
}

function assayChecklistRowKey(schemeId, itemId) {
  return `${schemeId || ''}::${itemId || ''}`
}

function assayItemRowStatus(state) {
  if (state?.pending) return { statusLabel: '待质检', statusColor: 'processing' }
  if (!state?.taskId && !state?.completed) return { statusLabel: '未发起', statusColor: 'default' }
  if (state.passed) return { statusLabel: state.qcResult || '质检通过', statusColor: 'success' }
  if (state.failed) return { statusLabel: state.qcResult || '不合格', statusColor: 'error' }
  if (state.completed) return { statusLabel: state.qcResult || '已完成', statusColor: 'warning' }
  if (state.qcStatus === QC_TASK_STATUS.CANCELLED) {
    return { statusLabel: '已终止', statusColor: 'default' }
  }
  return { statusLabel: state.qcStatus || '已发起', statusColor: 'warning' }
}

function assayLaunchStateForItem(records, scheme, itemId) {
  const latest = itemId
    ? latestRecordForSchemeItem(records, scheme, itemId)
    : latestRecordForScheme(records, scheme)
  const task = latest?.taskId ? getQcTaskById(latest.taskId) : null
  const qcStatus = task?.qcStatus || latest?.qcStatus || ''
  const qcResult = task?.qcResult || latest?.qcResult || ''
  const pending =
    Boolean(latest?.taskId || task?.id) &&
    qcStatus !== QC_TASK_STATUS.COMPLETED &&
    qcStatus !== QC_TASK_STATUS.CANCELLED
  const completed = qcStatus === QC_TASK_STATUS.COMPLETED
  const passed = completed && (qcResult === QC_TASK_RESULT.PASS || qcResult === '合格')
  const failed =
    completed &&
    (qcResult === QC_TASK_RESULT.FAIL ||
      String(qcResult).includes('不') ||
      String(qcResult).includes('失败'))
  return {
    latest,
    task,
    qcStatus,
    qcResult,
    qcNo: task?.qcNo || latest?.qcNo || '',
    taskId: task?.id || latest?.taskId || '',
    pending,
    completed,
    passed,
    failed,
    canStart: !pending && (!completed || !passed),
    sampleLocation: String(task?.sampleLocation || latest?.sampleLocation || '').trim(),
  }
}

function latestRecordForSchemeItem(records, scheme, itemId) {
  const want = String(itemId || '').trim()
  const list = (records || []).filter((row) => {
    const schemeHit =
      (scheme.id && row.schemeId === scheme.id) ||
      (!scheme.id &&
        row.bizScope === scheme.bizScope &&
        String(row.templateCode || '') === String(scheme.templateCode || ''))
    if (!schemeHit) return false
    if (!want) return true
    const task = row.taskId ? getQcTaskById(row.taskId) : null
    const key = recordAssayItemKey(row, task)
    if (!key) return true
    const code = String(resolveProcessItemProfile(want)?.code || '').trim()
    return key === want || Boolean(code && key === code)
  })
  return list.length ? list[list.length - 1] : null
}

function assayItemCanFollowUp(state) {
  if (!state || state.pending) return false
  if (!state.taskId && !state.completed) return true
  if (state.qcStatus === QC_TASK_STATUS.CANCELLED) return true
  return Boolean(state.completed && !state.passed)
}

function assayCandidateOptions(candidates) {
  return (candidates || []).map((cand) => ({
    value: cand.itemId,
    label: defaultOutputItemLabel(cand.itemId),
  }))
}

function assaySchemeFollowUpOptions(step, scheme, records) {
  if (isAssaySchemeHardGate(scheme)) return []
  return assayCandidatesOfStep(step, scheme).filter((cand) =>
    assayItemCanFollowUp(assayLaunchStateForItem(records, scheme, cand.itemId)),
  )
}

function assaySchemeHasLaunch(records, scheme) {
  return (records || []).some((row) => {
    if (scheme.id && row.schemeId !== scheme.id) return false
    if (!row.taskId) return false
    const task = getQcTaskById(row.taskId)
    const status = task?.qcStatus || row.qcStatus || ''
    return status !== QC_TASK_STATUS.CANCELLED
  })
}

function buildAssayLaunchRowBase(scheme) {
  const hardGate = isAssaySchemeHardGate(scheme)
  return {
    schemeId: scheme.id,
    typeLabel: assayTypeLabel(scheme.assayType, scheme.bizScope) || scheme.name || '化验',
    bizLabel: qcBizScopeLabel(scheme.bizScope),
    hardGate,
    gateLabel: hardGate ? '硬门禁' : '记录',
    schemePickable: false,
    extraDraft: false,
    sheets: [],
  }
}

function buildAssayChecklistForStep(step, { processOnly = true } = {}) {
  void assayListTick.value
  void assayExtraDrafts.value
  const schemes = processOnly ? stepProcessAssaySchemes(step || {}) : stepAssaySchemes(step || {})
  const records = getStepQcRecords(order.value, step?.stepNo) || []
  const running = order.value?.status === 'running'
  const rows = []
  schemes.forEach((scheme) => {
    const candidates = assayCandidatesOfStep(step, scheme)
    const hardGate = isAssaySchemeHardGate(scheme)
    const launched = assaySchemeHasLaunch(records, scheme)
    const base = buildAssayLaunchRowBase(scheme)
    if (!launched) {
      const options = assayCandidateOptions(candidates)
      rows.push({
        ...base,
        rowKey: `${scheme.id}::draft0`,
        sampleLocation: '',
        statusLabel: candidates.length ? '未发起' : '缺少物料',
        statusColor: 'default',
        canStart: running && candidates.length > 0,
        itemOptions: options,
        itemLabel: '—',
        defaultPick: options.length === 1 ? [options[0].value] : [],
      })
      return
    }
    const sheets = candidates
      .map((cand) => {
        const state = assayLaunchStateForItem(records, scheme, cand.itemId)
        if (!state.taskId && !state.pending && !state.completed) return null
        const status = assayItemRowStatus(state)
        return {
          itemId: cand.itemId,
          itemLabel: defaultOutputItemLabel(cand.itemId),
          statusLabel: status.statusLabel,
          statusColor: status.statusColor,
          qcNo: state.qcNo || '',
          taskId: state.taskId || '',
          sampleLocation: state.sampleLocation || '',
        }
      })
      .filter(Boolean)
    const locations = [...new Set(sheets.map((sheet) => sheet.sampleLocation).filter(Boolean))]
    rows.push({
      ...base,
      rowKey: `${scheme.id}::launched`,
      sampleLocation: locations.join('；') || '',
      statusLabel: sheets.length ? '' : '已发起',
      statusColor: 'default',
      canStart: false,
      itemOptions: [],
      itemLabel: sheets.map((sheet) => sheet.itemLabel).join('、') || '—',
      sheets,
    })
    if (hardGate) return
    assayExtraDrafts.value
      .filter((draft) => draft.schemeId === scheme.id)
      .forEach((draft) => {
        const follow = assaySchemeFollowUpOptions(step, scheme, records)
        const options = assayCandidateOptions(follow)
        rows.push({
          ...base,
          rowKey: draft.rowKey,
          extraDraft: true,
          schemePickable: Boolean(draft.schemePickable),
          schemeOptions: draft.schemeOptions || [],
          sampleLocation: '',
          statusLabel: options.length ? '未发起' : '无可再发物料',
          statusColor: 'default',
          canStart: running && options.length > 0,
          itemOptions: options,
          itemLabel: '—',
          defaultPick: options.length === 1 ? [options[0].value] : [],
        })
      })
  })
  assayExtraDrafts.value
    .filter((draft) => draft.schemePickable && !draft.schemeId)
    .forEach((draft) => {
      rows.push({
        rowKey: draft.rowKey,
        schemeId: '',
        typeLabel: '',
        bizLabel: '—',
        hardGate: false,
        gateLabel: '记录',
        schemePickable: true,
        extraDraft: true,
        schemeOptions: draft.schemeOptions || [],
        sampleLocation: '',
        statusLabel: '未发起',
        statusColor: 'default',
        canStart: false,
        itemOptions: [],
        itemLabel: '—',
        sheets: [],
        defaultPick: [],
      })
    })
  return rows
}

/** 本阶段产出化验摘要（来自 outputQcRecords + 配方已配未发起） */
function stepOutputAssayChecklist(step) {
  void assayListTick.value
  const stepNo = Number(step?.stepNo)
  if (!(stepNo > 0) || !order.value) return []
  const byKey = new Map()
  ;(order.value.outputQcRecords || []).forEach((qc) => {
    if (Number(qc.stepNo) !== stepNo) return
    if (String(qc.bizScope || '成品检').trim() !== '成品检') return
    if (!qc.taskId && !qc.qcNo) return
    const task = qc.taskId ? getQcTaskById(qc.taskId) : null
    if (task?.bizScope && task.bizScope !== '成品检') return
    const key = `${qc.role || ''}|${qc.itemId || ''}`
    byKey.set(key, { qc, task })
  })
  ;(order.value.expectedOutputs || []).forEach((line) => {
    if (Number(line.stepNo) !== stepNo) return
    const scopes = normalizeOutputAssayScopes(line.assayScopes)
    if (!scopes.length) return
    const key = `${line.role || ''}|${line.itemId || ''}`
    if (byKey.has(key)) return
    byKey.set(key, { qc: { itemId: line.itemId, role: line.role }, task: null, planned: true })
  })
  if (!byKey.size && stepHasOutputAssayHint(step)) {
    return [
      {
        key: `out-hint-${stepNo}`,
        typeLabel: '产出化验',
        statusLabel: '产出时发起',
        statusColor: 'default',
        qcNo: '',
        taskId: '',
        hardGate: false,
      },
    ]
  }
  return [...byKey.entries()].map(([key, row]) => {
    const { qc, task, planned } = row
    const qcStatus = task?.qcStatus || qc?.qcStatus || ''
    const qcResult = task?.qcResult || qc?.qcResult || ''
    const taskId = task?.id || qc?.taskId || ''
    const qcNo = task?.qcNo || qc?.qcNo || ''
    const name = itemLabel(qc?.itemId) || ''
    const role = roleLabel[qc?.role] || ''
    let statusLabel = planned ? '未发起' : '待质检'
    let statusColor = planned ? 'default' : 'processing'
    if (taskId) {
      if (qcStatus === QC_TASK_STATUS.COMPLETED) {
        statusLabel = qcResult || '已完成'
        statusColor =
          qcResult === QC_TASK_RESULT.PASS || qcResult === '合格'
            ? 'success'
            : String(qcResult).includes('不')
              ? 'error'
              : 'warning'
      } else if (qcStatus === QC_TASK_STATUS.CANCELLED) {
        statusLabel = '已终止'
        statusColor = 'default'
      }
    }
    const typeLabel = ['产出化验', role, name].filter(Boolean).join(' · ')
    return {
      key: `out-${key}`,
      typeLabel,
      statusLabel,
      statusColor,
      qcNo,
      taskId,
      hardGate: false,
    }
  })
}

/** 工艺阶段「化验」列：过程检 + 产出检 */
function stepAssaySummaryLines(step) {
  void assayListTick.value
  const records = getStepQcRecords(order.value, step?.stepNo) || []
  const processRows = stepProcessAssaySchemes(step).flatMap((scheme) => {
    const candidates = assayCandidatesOfStep(step, scheme)
    const hardGate = isAssaySchemeHardGate(scheme)
    const typeLabel = assayTypeLabel(scheme.assayType, scheme.bizScope) || scheme.name || '过程化验'
    const launched = candidates
      .map((cand) => ({
        cand,
        state: assayLaunchStateForItem(records, scheme, cand.itemId),
      }))
      .filter((row) => row.state.taskId || row.state.pending || row.state.completed)
    if (!launched.length) {
      return [
        {
          key: `proc-${scheme.id}`,
          typeLabel,
          statusLabel: candidates.length ? '未发起' : '缺少物料',
          statusColor: 'default',
          qcNo: '',
          taskId: '',
          schemeId: scheme.id,
          rowKey: `${scheme.id}::draft0`,
          itemId: candidates.length === 1 ? candidates[0].itemId : '',
          hardGate,
          canQuickStart: order.value?.status === 'running' && candidates.length > 0,
        },
      ]
    }
    return launched.map((row) => {
      const status = assayItemRowStatus(row.state)
      return {
        key: `proc-${scheme.id}-${row.cand.itemId}`,
        typeLabel: `${typeLabel} · ${defaultOutputItemLabel(row.cand.itemId)}`,
        statusLabel: status.statusLabel,
        statusColor: status.statusColor,
        qcNo: row.state.qcNo || '',
        taskId: row.state.taskId || '',
        schemeId: scheme.id,
        rowKey: `${scheme.id}::${row.cand.itemId}`,
        itemId: row.cand.itemId,
        hardGate,
        canQuickStart: false,
      }
    })
  })
  return [...processRows, ...stepOutputAssayChecklist(step)]
}

/** 弹窗：本阶段已登记产出（支持就地补含量，不必再走「本次登记」） */
const outputModalHistoryRows = computed(() => {
  void assayListTick.value
  if (!openOutput.value) return []
  const stepNo = Number(outputForm.stepNo)
  return (outRows.value || [])
    .filter((row) => {
      if (!(stepNo > 0)) return true
      return Number(row.stepNo) === stepNo
    })
    .map((row, index) => ({
      ...row,
      key: row.id || `${row.batchId || row.itemId}-${index}`,
      seq: index + 1,
      at: row.at || '—',
    }))
})

const filteredOutputModalHistoryRows = computed(() => {
  const keyword = String(historyFilterApplied.keyword || '')
    .trim()
    .toLowerCase()
  const qcStatus = historyFilterApplied.qcStatus
  const conclusion = historyFilterApplied.conclusion
  return (outputModalHistoryRows.value || [])
    .filter((row) => {
      if (keyword) {
        const hay = `${row.itemName || ''} ${row.itemCode || ''} ${row.batchNo || ''}`.toLowerCase()
        if (!hay.includes(keyword)) return false
      }
      if (qcStatus) {
        const status = row.qcTaskStatusLabel || '—'
        if (status !== qcStatus) return false
      }
      if (conclusion) {
        const text = row.inspectConclusion || '—'
        if (text !== conclusion) return false
      }
      return true
    })
    .map((row, index) => ({ ...row, seq: index + 1 }))
})

watch(filteredOutputModalHistoryRows, (rows) => {
  const visible = new Set((rows || []).map((row) => row.key))
  outputHistorySpawnSelectedKeys.value = outputHistorySpawnSelectedKeys.value.filter((key) =>
    visible.has(key),
  )
})

const outputRelatedQcRows = computed(() => {
  const stepNo = Number(outputForm.stepNo)
  const draftKeys = new Set((outputDrafts.value || []).map((row) => `${row.role}|${row.itemId}`))
  const records = order.value?.outputQcRecords || []
  return records
    .filter((qc) => {
      if (!qc.taskId && !qc.qcNo) return false
      // 本列表只展示产出化验（成品检），过程检在「化验」清单
      const scope = String(qc.bizScope || '成品检').trim()
      if (scope !== '成品检') return false
      if (stepNo > 0 && qc.stepNo && Number(qc.stepNo) !== stepNo) return false
      if (draftKeys.size && !draftKeys.has(`${qc.role}|${qc.itemId}`)) return false
      const task = qc.taskId ? getQcTaskById(qc.taskId) : null
      // 历史脏数据：挂到产出列表但任务其实是过程检 → 剔除
      if (task?.bizScope && task.bizScope !== '成品检') return false
      return true
    })
    .map((qc, index) => {
      const task = qc.taskId ? getQcTaskById(qc.taskId) : null
      const qcStatus = task?.qcStatus || qc.qcStatus || ''
      const qcResult = task?.qcResult || qc.qcResult || ''
      let statusLabel = '待质检'
      let statusColor = 'processing'
      if (qcStatus === QC_TASK_STATUS.COMPLETED) {
        statusLabel = qcResult || '已完成'
        statusColor =
          qcResult === QC_TASK_RESULT.PASS || qcResult === '合格'
            ? 'success'
            : String(qcResult).includes('不')
              ? 'error'
              : 'warning'
      } else if (qcStatus === QC_TASK_STATUS.CANCELLED) {
        statusLabel = '已终止'
        statusColor = 'default'
      }
      const unit = itemUnit(qc.itemId) || ''
      const name = itemLabel(qc.itemId) || '—'
      return {
        key: `${qc.taskId || qc.qcNo || index}`,
        item: unit ? `${name} ${unit}` : name,
        roleLabel: roleLabel[qc.role] || qc.role || '—',
        scopeLabel: qcBizScopeLabel('成品检'),
        qcNo: task?.qcNo || qc.qcNo || '—',
        taskId: task?.id || qc.taskId || '',
        statusLabel,
        statusColor,
      }
    })
})

const assayOpen = ref(false)
const assayStep = ref(null)
const assayStartingId = ref('')
const assayModalWidth = ref(960)
/** 产出登记弹窗宽度：随视口加宽，上限约 1800 */
const outputModalWidth = ref(1600)
/** 异常偏差历史流水弹窗 */
const deviationLogsOpen = ref(false)
/** 各化验行独立的取样位置（rowKey → 文本） */
const assaySampleLocationByScheme = reactive({})
/** 各化验行已选物料（rowKey → itemId[]） */
const assayPickByRow = reactive({})
/** 「添加化验」插入的草稿行 */
const assayExtraDrafts = ref([])

function resetAssaySampleLocations() {
  Object.keys(assaySampleLocationByScheme).forEach((key) => {
    delete assaySampleLocationByScheme[key]
  })
  Object.keys(assayPickByRow).forEach((key) => {
    delete assayPickByRow[key]
  })
  assayExtraDrafts.value = []
}

function ensureAssayRowPicks(rows) {
  ;(rows || []).forEach((row) => {
    if (!row?.canStart) return
    if (!Array.isArray(assayPickByRow[row.rowKey])) {
      assayPickByRow[row.rowKey] = [...(row.defaultPick || [])]
    }
  })
}

function assayFollowUpSchemes(step) {
  const records = getStepQcRecords(order.value, step?.stepNo) || []
  if (assayExtraDrafts.value.some((draft) => draft.schemePickable && !draft.schemeId)) return []
  return stepProcessAssaySchemes(step || {}).filter((scheme) => {
    if (isAssaySchemeHardGate(scheme)) return false
    if (!assaySchemeHasLaunch(records, scheme)) return false
    if (assayExtraDrafts.value.some((draft) => draft.schemeId === scheme.id)) return false
    return assaySchemeFollowUpOptions(step, scheme, records).length > 0
  })
}

function addAssayLaunchRow(step) {
  const schemes = assayFollowUpSchemes(step)
  if (!schemes.length) {
    message.warning('没有可再发起的化验物料')
    return
  }
  const rowKey = `extra::${Date.now()}`
  if (schemes.length === 1) {
    assayExtraDrafts.value = [
      ...assayExtraDrafts.value,
      { rowKey, schemeId: schemes[0].id, schemePickable: false, schemeOptions: [] },
    ]
  } else {
    assayExtraDrafts.value = [
      ...assayExtraDrafts.value,
      {
        rowKey,
        schemeId: '',
        schemePickable: true,
        schemeOptions: schemes.map((scheme) => ({
          value: scheme.id,
          label: assayTypeLabel(scheme.assayType, scheme.bizScope) || scheme.name || '化验',
        })),
      },
    ]
  }
}

function onAssayDraftSchemeChange(record, schemeId) {
  assayExtraDrafts.value = assayExtraDrafts.value.map((row) =>
    row.rowKey === record.rowKey ? { ...row, schemeId: schemeId || '' } : row,
  )
  delete assayPickByRow[record.rowKey]
}

function removeAssayDraftRow(rowKey) {
  assayExtraDrafts.value = assayExtraDrafts.value.filter((row) => row.rowKey !== rowKey)
  delete assayPickByRow[rowKey]
  delete assaySampleLocationByScheme[rowKey]
}

function syncAssayModalWidth() {
  if (typeof window === 'undefined') return
  assayModalWidth.value = Math.min(1200, Math.max(960, Math.floor(window.innerWidth * 0.9)))
}

/** 产出登记多表并行，默认比化验/投料弹窗更宽 */
function syncOutputModalWidth() {
  if (typeof window === 'undefined') return
  outputModalWidth.value = Math.min(1800, Math.max(1480, Math.floor(window.innerWidth * 0.96)))
}

onMounted(() => {
  syncAssayModalWidth()
  syncOutputModalWidth()
  window.addEventListener('resize', syncAssayModalWidth)
  window.addEventListener('resize', syncOutputModalWidth)
})
onBeforeUnmount(() => {
  window.removeEventListener('resize', syncAssayModalWidth)
  window.removeEventListener('resize', syncOutputModalWidth)
})

function openAssayQcPreview(taskId, qcNo) {
  openQcDocDetail({ taskId, qcNo }, { router, openTab })
}

const assayChecklistRows = computed(() =>
  buildAssayChecklistForStep(assayStep.value || {}, { processOnly: true }),
)

const canAddAssayRow = computed(() => {
  if (!assayOpen.value || order.value?.status !== 'running') return false
  return assayFollowUpSchemes(assayStep.value).length > 0
})

const assayEquipmentText = computed(() => {
  const step = assayStep.value
  if (!step) return '—'
  return step.equipmentName || step.equipmentText || '—'
})

const stepConfirmEquipmentText = computed(() => {
  const selectedId = String(stepExecEquipmentId.value || '').trim()
  if (selectedId) return deviceLabelById(selectedId) || selectedId
  const step = currentStep.value
  if (!step) return '—'
  return step.equipmentName || step.equipmentText || '—'
})

const stepConfirmEquipmentBlocked = computed(() => {
  if (!stepOpen.value || order.value?.status !== 'running') return false
  return !String(stepExecEquipmentId.value || '').trim()
})

const assayFinishedHint = computed(() => {
  const finished = stepAssaySchemes(assayStep.value || {}).filter(isFinishedAssayScheme)
  if (!finished.length) return ''
  const names = finished.map((s) => assayTypeLabel(s.assayType, s.bizScope) || s.name).join('、')
  return `本步另配有产出检「${names}」：请在「产出」过账时按产出行勾选并发起，不在此清单发起。`
})

const stepConfirmAssayChecklist = computed(() =>
  stepOpen.value ? buildAssayChecklistForStep(currentStep.value || {}, { processOnly: true }) : [],
)

const canAddConfirmAssayRow = computed(() => {
  if (!stepOpen.value || order.value?.status !== 'running') return false
  return assayFollowUpSchemes(currentStep.value).length > 0
})

watch(
  [assayChecklistRows, stepConfirmAssayChecklist],
  ([assayRows, confirmRows]) => {
    ensureAssayRowPicks(assayRows)
    ensureAssayRowPicks(confirmRows)
  },
  { immediate: true },
)

const stepConfirmHardGateBlocked = computed(() => {
  if (!stepOpen.value || order.value?.status !== 'running') return false
  return stepProcessHardGateBlocked(order.value, currentStep.value)
})

const stepConfirmSequenceBlocked = computed(() => {
  void functionParamState.params.enableSequentialBatchStep
  if (!stepOpen.value || order.value?.status !== 'running' || !currentStep.value) return false
  return stepSequenceConfirmErrors(order.value, currentStep.value).length > 0
})

const stepConfirmSequenceMessage = computed(() => {
  const errors = currentStep.value ? stepSequenceConfirmErrors(order.value, currentStep.value) : []
  return errors[0] || '请先确认上一步后再确认本步。'
})

const stepConfirmFeedBlocked = computed(() => {
  void functionParamState.params.batchStepConfirmPostGate
  if (!stepOpen.value || order.value?.status !== 'running' || !currentStep.value) return false
  return stepFeedConfirmErrors(order.value, currentStep.value).length > 0
})

const stepConfirmFeedBlockMessage = computed(() => {
  const errors = currentStep.value ? stepFeedConfirmErrors(order.value, currentStep.value) : []
  return errors[0] || '本步计划投料尚未过账，确认已禁用。请先点「投料」完成后再确认本步。'
})

const stepConfirmOutputBlocked = computed(() => {
  void functionParamState.params.batchStepConfirmPostGate
  if (!stepOpen.value || order.value?.status !== 'running' || !currentStep.value) return false
  return stepOutputConfirmErrors(order.value, currentStep.value).length > 0
})

const stepConfirmOutputBlockMessage = computed(() => {
  const errors = currentStep.value ? stepOutputConfirmErrors(order.value, currentStep.value) : []
  return errors[0] || '本步计划产出尚未过账，确认已禁用。请先点「产出」完成后再确认本步。'
})

const stepConfirmParamBlocked = computed(() => {
  if (!stepOpen.value || order.value?.status !== 'running' || !currentStep.value) return false
  return stepParamConfirmErrors(currentStep.value, stepActuals.value).length > 0
})

const stepConfirmSubmitBlocked = computed(
  () =>
    stepConfirmHardGateBlocked.value ||
    stepConfirmEquipmentBlocked.value ||
    stepConfirmSequenceBlocked.value ||
    stepConfirmFeedBlocked.value ||
    stepConfirmOutputBlocked.value ||
    stepConfirmParamBlocked.value,
)

function priorAssayHint(stepNo) {
  return buildPriorInProcessAssayHint({
    order: order.value,
    currentStepNo: stepNo,
    getQcTaskById,
    getStepQcRecords,
  })
}

const priorAssayHintForStep = computed(() =>
  stepOpen.value ? priorAssayHint(currentStep.value?.stepNo) : null,
)
const priorAssayHintForFeed = computed(() =>
  openFeed.value ? priorAssayHint(feedForm.stepNo) : null,
)
const priorAssayHintForAssay = computed(() =>
  assayOpen.value ? priorAssayHint(assayStep.value?.stepNo) : null,
)

function openAssay(step) {
  if (isStepClosedOnOrder(step)) {
    message.warning('本阶段已对本单关闭，不能化验')
    return
  }
  syncAssayModalWidth()
  assayStep.value = step
  resetAssaySampleLocations()
  assayOpen.value = true
}

function startAssayFromStepCell(step, row) {
  if (!row?.canQuickStart || !row.schemeId || assayStartingId.value) return
  if (isStepClosedOnOrder(step)) {
    message.warning('本阶段已对本单关闭，不能化验')
    return
  }
  const scheme =
    stepProcessAssaySchemes(step).find((item) => item.id === row.schemeId) ||
    stepAssaySchemes(step).find((item) => item.id === row.schemeId)
  const candidates = assayCandidatesOfStep(step, scheme)
  if (!candidates.length) {
    message.warning(
      isFeedCheckAssay(scheme) ? '本步没有投料物料，不能发起投料前核对' : '缺少化验物料',
    )
    return
  }
  if (!row.itemId) {
    openAssay(step)
    return
  }
  startAssayFromChecklist(row, step)
}

async function startAssayFromChecklist(row, step) {
  if (!step?.stepNo) return
  if (!row?.schemeId) {
    message.warning('请选择化验方案')
    return
  }
  const scheme =
    stepProcessAssaySchemes(step).find((item) => item.id === row.schemeId) ||
    stepAssaySchemes(step).find((item) => item.id === row.schemeId)
  const candidates = assayCandidatesOfStep(step, scheme)
  if (!candidates.length) {
    message.warning(
      isFeedCheckAssay(scheme) ? '本步没有投料物料，不能发起投料前核对' : '缺少化验物料',
    )
    return
  }
  const picked = Array.isArray(assayPickByRow[row.rowKey]) ? assayPickByRow[row.rowKey] : []
  const itemIds = [
    ...new Set(
      (picked.length ? picked : row.itemId ? [row.itemId] : [])
        .map((id) => String(id || '').trim())
        .filter(Boolean),
    ),
  ]
  if (!itemIds.length) {
    message.warning('请选择化验物料')
    return
  }
  if (isAssaySchemeHardGate(scheme) || row.hardGate) {
    const launched = (getStepQcRecords(order.value, step.stepNo) || []).some(
      (item) => item.schemeId === row.schemeId && item.taskId,
    )
    if (launched) {
      message.warning('硬门禁仅可发起一次')
      return
    }
  }
  const rowKey = row.rowKey || assayChecklistRowKey(row.schemeId, itemIds[0])
  assayStartingId.value = rowKey
  try {
    let created = 0
    let reused = 0
    let lastNo = ''
    for (const itemId of itemIds) {
      const result = createProcessQcFromBatchStep({
        orderId: order.value.id,
        stepNo: step.stepNo,
        schemeId: row.schemeId,
        sampleLocation: assaySampleLocationByScheme[rowKey],
        itemId,
        sameLaunch: true,
      })
      if (!result.ok) {
        assayListTick.value += 1
        message.error(result.message || '发起失败')
        return
      }
      lastNo = result.task?.qcNo || lastNo
      if (result.created) created += 1
      else reused += 1
    }
    assayListTick.value += 1
    if (created) {
      message.success(created === 1 ? `已发起化验 ${lastNo}`.trim() : `已发起 ${created} 张化验单`)
      delete assaySampleLocationByScheme[rowKey]
      delete assayPickByRow[rowKey]
      if (row.extraDraft) removeAssayDraftRow(rowKey)
    } else if (reused) {
      message.info('已有待检单，状态列可查看')
    }
  } catch (error) {
    message.error(error.message || '发起化验失败')
  } finally {
    assayStartingId.value = ''
  }
}

function goInbound(link) {
  if (!link?.id) return
  const path = `/inventory/inbound/${link.id}`
  openTab(path, link.docNo ? `入库单 ${link.docNo}` : '入库单详情')
  router.push(path)
}

function goQcTask(taskId, qcNo) {
  openAssayQcPreview(taskId, qcNo)
}

function pickDefaultStepEquipment(step) {
  const candidates = resolveStepEquipmentCandidates(step)
  const current = String(step?.equipmentId || '').trim()
  if (current && (!candidates.length || candidates.includes(current))) return current
  if (candidates.length === 1) return candidates[0]
  return ''
}

function canRecordStepParams(step) {
  if (!step || order.value?.status !== 'running') return false
  if (order.value?.confirmedSteps?.includes(step.stepNo)) return false
  return stepParamRows(step).length > 0
}

function openParamRecord(step) {
  const upstreamErrors = routeUpstreamOperateErrors(order.value)
  if (upstreamErrors.length) {
    message.warning(upstreamErrors[0])
    return
  }
  if (isStepClosedOnOrder(step)) {
    message.warning('本阶段已对本单关闭，不能记录过程参数')
    return
  }
  paramRecordStep.value = step
  const last = lastRoundParamActuals(order.value, step.stepNo)
  paramRecordActuals.value = stepParamRows(step).map((param) => {
    const found = last.find((row) => matchParamActual(row, param))
    if (found) return found.value
    return param.target == null ? null : param.target
  })
  paramRecordOpen.value = true
}

function saveParamRecord() {
  if (!order.value || !paramRecordStep.value) return
  paramRecordSaving.value = true
  const roundNo = paramRecordNextRound.value
  try {
    saveStepParams(order.value.id, paramRecordStep.value.stepNo, paramRecordActuals.value)
    message.success(`第 ${roundNo} 轮过程参数已保存`)
    paramRecordOpen.value = false
  } catch (error) {
    message.error(error.message || '保存失败')
  } finally {
    paramRecordSaving.value = false
  }
}

function openStep(step) {
  const upstreamErrors = routeUpstreamOperateErrors(order.value)
  if (upstreamErrors.length) {
    message.warning(upstreamErrors[0])
    return
  }
  currentStep.value = step
  const stepNo = Number(step.stepNo)
  const lastParams = lastRoundParamActuals(order.value, stepNo)
  const prevForms = (order.value?.formActuals || []).filter((row) => Number(row.stepNo) === stepNo)
  const prevFormByCode = new Map(
    prevForms.map((row) => [String(row.fieldCode || '').toUpperCase(), row.value]),
  )

  stepActuals.value = stepParamRows(step).map((param) => {
    const found = lastParams.find((row) => matchParamActual(row, param))
    if (found) return found.value
    return param.target == null ? null : param.target
  })

  stepExecEquipmentId.value = pickDefaultStepEquipment(step)

  Object.keys(formValues).forEach((key) => delete formValues[key])
  const selectedId = String(stepExecEquipmentId.value || '').trim()
  const ctx = {
    equipmentId: selectedId || step.equipmentId || '',
    equipmentLabel: (selectedId ? deviceLabelById(selectedId) : '') || step.equipmentName || '',
    batchNo: order.value?.batchNo || '',
    operatedAt: dayjs().format('YYYY-MM-DD HH:mm:ss'),
  }
  // 重新确认：带回上次确认内容，便于改错；首次确认仍默认当前人/当前时间
  formValues.OP_OPERATOR =
    prevFormByCode.get('OP_OPERATOR') ??
    resolveProcessFormSystemValue(PROCESS_FORM_SYSTEM_KEYS.OPERATOR, ctx)
  formValues.OP_OPERATED_AT = prevFormByCode.get('OP_OPERATED_AT') ?? ctx.operatedAt
  formValues.OP_OUTPUT_QTY = prevFormByCode.has('OP_OUTPUT_QTY')
    ? prevFormByCode.get('OP_OUTPUT_QTY')
    : null
  formValues.OP_REMARK = prevFormByCode.get('OP_REMARK') ?? ''
  const tpl = resolveStepFormTemplate(step)
  filterTemplateFieldsBeyondFixed(tpl?.fields || []).forEach((field) => {
    const code = String(field.code || '').toUpperCase()
    if (prevFormByCode.has(code) || prevFormByCode.has(field.code)) {
      formValues[field.code] = prevFormByCode.has(code)
        ? prevFormByCode.get(code)
        : prevFormByCode.get(field.code)
      return
    }
    if (isProcessFormSystemField(field)) {
      formValues[field.code] = resolveProcessFormSystemValue(field.systemKey, ctx)
      return
    }
    formValues[field.code] =
      field.defaultValue !== undefined && field.defaultValue !== ''
        ? field.defaultValue
        : field.type === 'checkbox'
          ? []
          : field.type === 'number'
            ? null
            : ''
  })
  resetAssaySampleLocations()
  stepOpen.value = true
}

const feedSaving = ref(false)
const outputSaving = ref(false)
const stepSaving = ref(false)

function removeFeedDraftRow(record) {
  const list = feedLineDrafts.value || []
  if (list.length <= 1) {
    message.warning('至少保留一行投料明细')
    return
  }
  feedLineDrafts.value = list.filter((row) => row.key !== record.key)
}

function keepAssayModalOpen() {
  // 化验以行内「发起」为主；确认仅表示继续留在弹窗操作
  message.success('可继续发起化验')
}

function saveStep({ close = true } = {}) {
  stepSaving.value = true
  try {
    confirmStep(
      order.value.id,
      currentStep.value.stepNo,
      stepActuals.value,
      { ...formValues },
      { equipmentId: stepExecEquipmentId.value },
    )
    if (close) stepOpen.value = false
    if (order.value?.status === 'done') {
      message.success('本步已确认，批次指令已自动完成')
    } else if (allRouteStepsConfirmed(order.value) && completionErrors(order.value).length) {
      message.warning('本步已确认；完成条件未齐，未能自动关单，原因见详情页提示')
    } else {
      message.success(close ? '本步已确认，已写入批记录' : '本步已确认，已写入批记录；可继续调整')
    }
  } catch (error) {
    message.error(error.message)
  } finally {
    stepSaving.value = false
  }
}

function saveFeed({ close = true } = {}) {
  if (feedSaving.value) return
  feedSaving.value = true
  let postedOk = false
  try {
    const lines = []
    let usedFifo = false
    let usedPick = false
    let usedRecycle = false
    let pendingContent = false
    let anyFifoOrEither = false
    for (const row of feedLineDrafts.value || []) {
      // 未勾选「本次」直接跳过，不必清实投量
      if (row.included === false) continue
      if (!(Number(row.qty) > 0)) continue
      const feedSource = normalizeRowFeedSource(row.feedSource)
      const deductSource = feedSourceForDeductMode(feedSource)
      if (feedSource === 'recycle') usedRecycle = true
      if (feedSource === 'hold_feed' && !row.batchId) {
        throw new Error(`${row.item || '原料'} 上游产出须选择原料批次`)
      }
      const fifoOnly = rowFifoOnly(row)
      const either = rowEither(row)
      if (fifoOnly || either) anyFifoOrEither = true
      const useFifo = feedSource !== 'hold_feed' && (fifoOnly || (either && !row.batchId))
      if (useFifo) {
        if (!row.locationId) {
          throw new Error(`${row.item || '原料'} 请选择来源库位（储罐/仓库）`)
        }
        planFeedFifoAllocations(row.itemId, row.qty, order.value, {
          source: deductSource,
          locationId: row.locationId,
        })
        const contentUsed = contentPctToFraction(row.contentPct)
        const emptyContent = !hasBasisMeasure(contentUsed)
        lines.push({
          fifo: true,
          itemId: row.itemId,
          locationId: row.locationId,
          qty: row.qty,
          stepNo: feedForm.stepNo,
          contentUsed,
          allowEmptyContent: true,
          feedSource,
        })
        usedFifo = true
        if (emptyContent) pendingContent = true
        continue
      }
      if (!row.batchId) continue
      if (row.convertByContent && !hasBasisMeasure(contentPctToFraction(row.contentPct))) {
        throw new Error(
          `${row.item || '原料'} 按${contentBasisLabel()}折算，请填写${contentBasisLabel()}`,
        )
      }
      const batch = getMaterialBatch(row.batchId)
      const available = Number(batch?.qty) || 0
      if (Number(row.qty) > available + 1e-9) {
        throw new Error(
          `批次 ${batch?.batchNo || row.batchId} 剩余量不足（剩余 ${available}${row.unit || ''}）`,
        )
      }
      lines.push({
        batchId: row.batchId,
        qty: row.qty,
        stepNo: feedForm.stepNo,
        contentUsed: contentPctToFraction(row.contentPct),
        feedSource,
      })
      usedPick = true
    }
    if (!lines.length) {
      message.warning(anyFifoOrEither ? '请至少填写一行实投量' : '请至少选择一批并填写实投量')
      return
    }
    postFeeds(order.value.id, lines)
    postedOk = true
    if (close) {
      openFeed.value = false
    } else {
      // 继续登记：重建草稿且不回填剩余实投，避免连点再过账
      buildFeedLineDrafts()
    }
    let tip = '投料已记账，原料批次重量和罐液位已扣减'
    if (isReextractOrder.value) tip = '再提投料已记账'
    else if (usedRecycle && !usedFifo && usedPick) tip = '回流投料已记账'
    else if (usedFifo && usedPick) tip = '投料已记账，部分选手选批次、部分按库位近效先出扣减'
    else if (usedFifo) tip = '投料已记账，已按所选储罐/库位扣减'
    if (pendingContent) tip += `；${contentBasisLabel()}待补录（可手补或化验回填）`
    if (!close) tip += '；可继续投料'
    message.success(tip)
  } catch (error) {
    message.error(error.message)
  } finally {
    // 成功后稍延后解锁，吞掉双击的第二次 click
    if (postedOk) {
      window.setTimeout(() => {
        feedSaving.value = false
      }, 400)
    } else {
      feedSaving.value = false
    }
  }
}

function saveOutput({ close = true } = {}) {
  if (outputSaving.value) return
  outputSaving.value = true
  // 仅提交勾选「本次」且实产 > 0 的行
  const postedRows = (outputDrafts.value || []).filter(
    (row) => row.included !== false && Number(row.actual) > 0,
  )
  const missingWay = postedRows.find((row) => !row.disposition)
  if (missingWay) {
    message.warning(`${missingWay.item} 请选择处理方式`)
    outputSaving.value = false
    return
  }
  const missingLocation = postedRows.find(
    (row) =>
      outputDestinationRequiresLocation(row.disposition) && !String(row.locationId || '').trim(),
  )
  if (missingLocation) {
    message.warning(`${missingLocation.itemName || missingLocation.item} 入库去向请选择库位`)
    outputSaving.value = false
    return
  }
  if (!postedRows.length) {
    message.warning('请至少填写一行本次实产')
    outputSaving.value = false
    return
  }
  let postedOutputs = []
  try {
    const posted = postOutput(order.value.id, {
      deviation: deviation.value,
      stepNo: outputForm.stepNo,
      rows: postedRows.map((row) => {
        const scopes = normalizeOutputAssayScopes(row.assayScopes)
        return {
          role: row.role,
          itemId: row.itemId,
          qty: row.actual,
          disposition: row.disposition,
          locationId: createsOutputBatchDisposition(row.disposition) ? row.locationId : '',
          equipmentId: createsOutputBatchDisposition(row.disposition) ? row.equipmentId || '' : '',
          holdStepNo:
            row.disposition === 'reuse' &&
            row.destinationKind === OUTPUT_DESTINATION_KIND.ORDER_STEP &&
            row.holdStepNo != null &&
            row.holdStepNo !== ''
              ? Number(row.holdStepNo)
              : null,
          holdOrderId:
            row.disposition === 'reuse' &&
            row.destinationKind === OUTPUT_DESTINATION_KIND.ORDER_STEP &&
            row.holdStepNo != null &&
            row.holdStepNo !== ''
              ? String(row.holdOrderId || order.value?.id || '').trim()
              : '',
          assayScopes: scopes,
          // 有检单时带上是否硬门禁；记录门禁传 false，避免 store 把「有 scopes」一律当硬
          assayHardGate: scopes.length > 0 ? Boolean(row.assayHardGate) : false,
          contentUsed: contentPctToFraction(row.contentPct),
        }
      }),
    })
    postedOutputs = posted?.created || []
  } catch (error) {
    message.error(error.message)
    outputSaving.value = false
    return
  }
  const pendingOutputContent = postedRows.some(
    (row) =>
      createsOutputBatchDisposition(row.disposition) &&
      !hasBasisMeasure(contentPctToFraction(row.contentPct)),
  )
  const created = []
  const skipped = []
  const failed = []
  postedRows.forEach((row, index) => {
    const outRow = postedOutputs[index]
    ;(row.assayScopes || []).forEach((bizScope) => {
      const result = createOutputInboundQc({
        orderId: order.value.id,
        stepNo: row.stepNo || outputForm.stepNo,
        itemId: row.itemId,
        role: row.role,
        inspectQty: row.actual,
        bizScope,
        outputBatchId: outRow?.batchId || '',
        outputId: outRow?.id || '',
        outputBatchNo: outRow?.batchNo || '',
      })
      const label = `${row.item} · ${qcBizScopeLabel(bizScope)}`
      if (!result.ok) failed.push(`${label}：${result.message || '生成失败'}`)
      else if (result.created) created.push(result.task.qcNo)
      else skipped.push(result.task?.qcNo || label)
    })
  })
  assayListTick.value += 1
  if (close) {
    openOutput.value = false
    if (isOutputRegisterPage.value) {
      leaveOutputRegisterPage({ force: true })
    }
  } else {
    // 继续登记：重建草稿且不回填剩余实产，需手填才能再次过账
    buildOutputDrafts()
  }
  const lead = outputSaveLead(postedRows)
  const stockOnly = postedRows.every((row) => isStockOutputDisposition(row.disposition))
  const contentTip = pendingOutputContent
    ? `；${contentBasisLabel()}待补录（可手补或产出化验回填）`
    : ''
  const stayTip = close ? '' : '；可继续登记（请重新填写本次实产）'
  // 延后解锁，避免双击第二次 click 在解锁后立刻再过账
  window.setTimeout(() => {
    outputSaving.value = false
  }, 400)
  if (failed.length) {
    message.warning(
      `${lead}${failed.length ? `。化验单未全部生成：${failed.join('；')}` : ''}${contentTip}${stayTip}`,
    )
    return
  }
  if (created.length) {
    message.success(`${lead}，已生成化验单 ${created.join('、')}${contentTip}${stayTip}`)
    return
  }
  if (skipped.length) {
    message.success(`${lead}。已关联本产出批化验单 ${skipped.join('、')}${contentTip}${stayTip}`)
    return
  }
  message.success(
    stockOnly
      ? `${lead}，得率差已计算。已生成生产入库单，仓管确认入库后才可发货${contentTip}${stayTip}`
      : `${lead}，得率差已计算${contentTip}${stayTip}`,
  )
}

function printOutputBatchLabel(record) {
  const item = toOutputBatchLabelItem(record)
  if (!item || !canPrintOutputBatchLabel(record)) {
    message.warning('仅入库--仓库、入库--储罐的产出可打印批次标签')
    return
  }
  batchLabelItems.value = [item]
  batchLabelPrintOpen.value = true
}

function openDecideDisposition(record) {
  if (record?.decideDisabled) {
    message.warning(record.decideDisabledReason || '硬门禁未合格，不能确认去向')
    return
  }
  decideForm.outputId = record.id || ''
  decideForm.batchId = record.batchId || ''
  decideForm.itemLabel = record.item || itemLabel(record.itemId) || '—'
  decideForm.batchNo = record.batchNo && record.batchNo !== '—' ? record.batchNo : ''
  decideForm.inspectConclusion = record.inspectConclusion || '—'
  decideForm.itemId = record.itemId || ''
  decideForm.role = record.role || ''
  decideForm.stepNo = record.stepNo || null
  decideForm.disposition = undefined
  decideForm.locationId = record.locationId || ''
  decideOpen.value = true
}

function onDecideDispositionChange() {
  const options = locationOptionsFor(decideForm.disposition)
  if (decideForm.locationId && !options.some((opt) => opt.value === decideForm.locationId)) {
    decideForm.locationId = ''
  }
  if (!decideForm.locationId && decideForm.disposition) {
    const dest = suggestDefaultOutputDestination({
      order: order.value,
      stepNo: decideForm.stepNo,
      disposition: decideForm.disposition,
      itemId: decideForm.itemId,
      role: decideForm.role,
    })
    decideForm.locationId = dest.locationId
  }
}

function closeDecideDisposition() {
  decideOpen.value = false
}

function saveDecideDisposition() {
  if (!decideForm.disposition) {
    message.warning('请选择最终去向')
    return
  }
  if (outputDestinationRequiresLocation(decideForm.disposition) && !decideForm.locationId) {
    message.warning('入库去向请选择库位')
    return
  }
  decideSaving.value = true
  try {
    confirmOutputDisposition(order.value.id, {
      outputId: decideForm.outputId,
      batchId: decideForm.batchId || decideForm.batchNo,
      disposition: decideForm.disposition,
      locationId: decideForm.locationId,
    })
    message.success('已确认产出去向')
    decideOpen.value = false
  } catch (error) {
    message.error(error.message)
  } finally {
    decideSaving.value = false
  }
}

function openReextract(record) {
  try {
    const created = createReextract({
      sourceBatchId: record.batchId,
      qty: record.remainQty || record.qty,
    })
    message.success(`已生成再提指令 ${created.batchNo}`)
    openTab(`/production/work-orders/${created.id}`, `批次指令 ${created.batchNo}`)
  } catch (error) {
    message.error(error.message)
  }
}

const spawnBranchOpen = ref(false)
const spawnBranchRecords = ref([])
const spawnBranchFormulaId = ref(undefined)
const spawnBranchReleaseNow = ref(false)
const spawnBranchSaving = ref(false)
const spawnBranchDisposition = ref('hold_feed')
const spawnBranchLocationId = ref('')
const outputHistorySpawnSelectedKeys = ref([])
const outTraceSpawnSelectedKeys = ref([])
const downstreamPendingSelectedKeys = ref([])

const spawnBranchNeedDecide = computed(() =>
  (spawnBranchRecords.value || []).some((row) => needsDecideOnSpawn(row)),
)

/** 开下游最终去向固定为下游待投 */
const spawnDispositionOptions = computed(() =>
  OUTPUT_DISPOSITION_OPTIONS.filter((item) => item.value === 'hold_feed'),
)

const spawnBranchConfirmLabel = computed(() => {
  const slots = spawnBranchPlan.value.slots
  const slotText = slots > 1 ? `生成 ${slots} 张` : '生成下游指令'
  if (spawnBranchNeedDecide.value) {
    if (spawnBranchReleaseNow.value)
      return slots > 1 ? `确认并下发 ${slots} 张` : '确认为下游待投并下发'
    return slots > 1 ? `确认并生成 ${slots} 张` : '确认为下游待投并生成'
  }
  return spawnBranchReleaseNow.value
    ? slots > 1
      ? `生成并下发 ${slots} 张`
      : '生成并下发'
    : slotText
})

const spawnBranchFormulaOptions = computed(() => {
  const ids = intersectDownstreamFormulaIds(spawnBranchRecords.value)
  return ids.map((id) => {
    const f = getFormula(id)
    return {
      value: id,
      label: f ? `${f.formulaNo || ''} ${f.name || ''}`.trim() : id,
    }
  })
})

const spawnBranchSummary = computed(() => {
  const rows = spawnBranchRecords.value || []
  const first = rows[0]
  const unit = first ? itemUnit(first.itemId) || order.value?.unit || '' : ''
  const sum = round3(rows.reduce((total, row) => total + outputDownstreamRemainQty(row), 0))
  return {
    itemText: first ? itemLabel(first.itemId) || '—' : '—',
    qtyText: formatQtyWithUnit(sum, unit),
    unit,
    available: sum,
    batchLines: rows.map((row, index) => {
      const rowUnit = itemUnit(row.itemId) || unit
      const remain = outputDownstreamRemainQty(row)
      const produced = Number(row.qty) || 0
      const qtyLabel =
        remain + 1e-9 < produced
          ? `${formatQtyWithUnit(remain, rowUnit)}（产出 ${formatQtyWithUnit(produced, rowUnit)}）`
          : formatQtyWithUnit(remain, rowUnit)
      return {
        key: row.id || `${row.batchNo}-${index}`,
        text: `${row.batchNo || '—'} · ${qtyLabel}`,
      }
    }),
  }
})

const spawnBranchPlan = computed(() => {
  const summary = spawnBranchSummary.value
  const formula = getFormula(spawnBranchFormulaId.value)
  const unit = summary.unit || 'kg'
  if (!formula) {
    return {
      ok: false,
      message: summary.available > 0 ? '请选择下游配方' : '',
      slots: 0,
      slotsText: '—',
      baseText: '—',
      remainderText: '—',
    }
  }
  const plan = planDownstreamCharges(summary.available, formula.baseBatchQty, unit)
  return {
    ...plan,
    slotsText:
      plan.slots > 0 ? `${plan.slots} 张，每张 ${formatQtyWithUnit(plan.base, unit)}` : '—',
    baseText: plan.base > 0 ? formatQtyWithUnit(plan.base, unit) : '—',
    remainderText: formatQtyWithUnit(plan.remainder, unit),
  }
})

const outputHistorySpawnRowSelection = computed(() => ({
  fixed: true,
  columnWidth: 48,
  selectedRowKeys: outputHistorySpawnSelectedKeys.value,
  onChange: (keys) => {
    outputHistorySpawnSelectedKeys.value = keys
  },
  getCheckboxProps: (record) => ({
    disabled: !record.canSpawnBranch || outputSaving.value,
    title: record.canSpawnBranch
      ? ''
      : record.spawnBlockedTip || '当前产出不可开下游（请查去向/化验）',
  }),
}))

const outTraceSpawnRowSelection = computed(() => ({
  fixed: true,
  columnWidth: 48,
  selectedRowKeys: outTraceSpawnSelectedKeys.value,
  onChange: (keys) => {
    outTraceSpawnSelectedKeys.value = keys
  },
  getCheckboxProps: (record) => ({
    disabled: !record.canSpawnBranch || order.value?.status !== 'running',
    title: record.canSpawnBranch
      ? ''
      : record.spawnBlockedTip || '当前产出不可开下游（请查去向/化验）',
  }),
}))

const downstreamOverviewRowSelection = computed(() => ({
  fixed: true,
  columnWidth: 48,
  selectedRowKeys: downstreamPendingSelectedKeys.value,
  onChange: (keys) => {
    downstreamPendingSelectedKeys.value = keys
  },
  getCheckboxProps: (record) => ({
    disabled: !record.canSpawnBranch,
  }),
}))

/** 单笔开下游 */
function spawnBranchOrder(record) {
  openSpawnBranchModal([record])
}

function openMergeSpawnFromHistory() {
  const map = new Map((filteredOutputModalHistoryRows.value || []).map((row) => [row.key, row]))
  const rows = outputHistorySpawnSelectedKeys.value.map((key) => map.get(key)).filter(Boolean)
  openSpawnBranchModal(rows)
}

function openMergeSpawnFromOutTrace() {
  const map = new Map((filteredOutRows.value || []).map((row) => [outputRowKey(row), row]))
  const rows = outTraceSpawnSelectedKeys.value.map((key) => map.get(key)).filter(Boolean)
  openSpawnBranchModal(rows)
}

function openMergeSpawnFromOverview() {
  const map = new Map((downstreamPendingRows.value || []).map((row) => [row.key, row.outputRecord]))
  const rows = downstreamPendingSelectedKeys.value.map((key) => map.get(key)).filter(Boolean)
  openSpawnBranchModal(rows)
}

function openSpawnBranchModal(records) {
  const rows = (Array.isArray(records) ? records : [])
    .filter(Boolean)
    .map((row) => enrichOutputSpawn(row))
  if (!rows.length) {
    message.warning('请选择至少一笔待开产出')
    return
  }
  if (!canMergeSpawnOutputs(rows)) {
    message.warning('只能合并同一物料且下游配方有交集的待开产出')
    return
  }
  const ids = intersectDownstreamFormulaIds(rows)
  spawnBranchRecords.value = rows
  spawnBranchFormulaId.value = ids[0] || undefined
  spawnBranchReleaseNow.value = false
  spawnBranchDisposition.value = 'hold_feed'
  const first = rows[0]
  spawnBranchLocationId.value = first
    ? first.locationId ||
      suggestDefaultOutputDestination({
        order: order.value,
        stepNo: first.stepNo,
        disposition: 'hold_feed',
        itemId: first.itemId,
        role: first.role,
      }).locationId ||
      ''
    : ''
  spawnBranchOpen.value = true
}

function closeSpawnBranchModal() {
  spawnBranchOpen.value = false
  spawnBranchRecords.value = []
  spawnBranchFormulaId.value = undefined
  spawnBranchReleaseNow.value = false
  spawnBranchDisposition.value = 'hold_feed'
  spawnBranchLocationId.value = ''
}

async function confirmSpawnBranchModal() {
  if (!spawnBranchRecords.value.length || !spawnBranchFormulaId.value) {
    message.warning('请选择下游配方')
    return
  }
  const needDecide = spawnBranchNeedDecide.value
  spawnBranchSaving.value = true
  try {
    doSpawnBranchOrders(spawnBranchRecords.value, spawnBranchFormulaId.value, {
      releaseNow: spawnBranchReleaseNow.value,
      decideDisposition: needDecide ? 'hold_feed' : undefined,
      decideLocationId: needDecide ? spawnBranchLocationId.value : undefined,
    })
    outputHistorySpawnSelectedKeys.value = []
    outTraceSpawnSelectedKeys.value = []
    downstreamPendingSelectedKeys.value = []
    closeSpawnBranchModal()
  } finally {
    spawnBranchSaving.value = false
  }
}

function doSpawnBranchOrders(
  records,
  formulaId,
  { releaseNow = false, decideDisposition, decideLocationId } = {},
) {
  try {
    const result = createBranchOrderFromOutputs({
      parentOrderId: order.value.id,
      outputIds: records.map((row) => row.id),
      formulaId,
      decideDisposition,
      decideLocationId,
    })
    const created = result.orders || []
    const nos = created.map((row) => row.batchNo).join('、')
    const remainText =
      result.remainder > 0 ? `，剩余 ${result.remainder} ${result.unit || ''} 留在储罐` : ''
    const decideTip = decideDisposition
      ? `，已确认去向为${OUTPUT_DISPOSITION_LABEL[decideDisposition] || decideDisposition}`
      : ''
    if (releaseNow) {
      created.forEach((row) => releaseOrder(row.id))
      message.success(
        `已按基准批量开出并下发 ${created.length} 张下游指令 ${nos}${remainText}${decideTip}`,
      )
    } else {
      message.success(
        `已按基准批量开出 ${created.length} 张下游指令 ${nos}（待下发）${remainText}${decideTip}`,
      )
    }
    if (created[0])
      openTab(`/production/work-orders/${created[0].id}`, `批次指令 ${created[0].batchNo}`)
  } catch (error) {
    message.error(error.message || '开下游指令失败')
  }
}

function goBatchOrder(orderId) {
  if (!orderId) return
  const path = `/production/work-orders/${orderId}`
  openTab(path, '批次指令')
  router.push(path)
}

function openDownstreamEdit(orderId) {
  if (!orderId) return
  downstreamModalOrderId.value = orderId
  downstreamEditOpen.value = true
}

function openDownstreamConfirmRelease(orderId) {
  if (!orderId) return
  downstreamModalOrderId.value = orderId
  downstreamConfirmOpen.value = true
}

/** 下游总览：删除待下发子令（同步解开主线产出关联，可再开） */
function removeDownstreamPending(record) {
  if (!record?.orderId || !record.canRelease) return
  Modal.confirm({
    title: '删除下游指令',
    content: `删除「${record.batchNo || ''}」？只有待下发且尚未投料/产出的指令可以删除。删除后，这张指令占用的数量退回储罐，可以再开。`,
    okText: '删除',
    okType: 'danger',
    cancelText: '取消',
    onOk() {
      try {
        deletePendingOrder(record.orderId)
        message.success('已删除')
      } catch (error) {
        message.error(error.message || '删除失败')
      }
    },
  })
}

function canDeleteOutputHistory(record) {
  if (order.value?.status !== 'running' || !record?.id) return false
  if (outputDownstreamAllocatedQty(record) > 0) return false
  const stepNo = Number(record.stepNo)
  if (stepNo > 0 && (order.value?.confirmedSteps || []).includes(stepNo)) return false
  return true
}

function confirmDeleteFeedPosting(record) {
  if (!record?.feedId || !order.value?.id) return
  Modal.confirm({
    title: '删除投料记录',
    content: `确认删除「${record.item || '原料'}」实投 ${record.qtyText || ''}？将回补对应原料批次数量。`,
    okText: '删除',
    okType: 'danger',
    cancelText: '取消',
    onOk: () => {
      try {
        deleteFeedPosting(order.value.id, record.feedId)
        message.success('投料记录已删除')
        if (openFeed.value) buildFeedLineDrafts()
      } catch (error) {
        message.error(error.message || '删除失败')
      }
    },
  })
}

function confirmDeleteOutputPosting(record) {
  if (!record?.id || !order.value?.id) return
  if (record.branchOrderId || record.branchBatchNo) {
    message.warning(
      `已开下游指令 ${record.branchBatchNo || ''}，不能删除产出；请先处理下游单`.trim(),
    )
    return
  }
  Modal.confirm({
    title: '删除产出记录',
    content: `确认删除「${record.itemName || record.item || '产出'}」${record.qtyText || ''}？未确认的关联入库明细将一并撤销。`,
    okText: '删除',
    okType: 'danger',
    cancelText: '取消',
    onOk: () => {
      try {
        deleteOutputPosting(order.value.id, record.id)
        message.success('产出记录已删除')
        assayListTick.value += 1
        if (openOutput.value) buildOutputDrafts()
      } catch (error) {
        message.error(error.message || '删除失败')
      }
    },
  })
}

function finish() {
  try {
    completeOrder(order.value.id)
    message.success('批次指令已完成')
  } catch (error) {
    message.error(error.message || '完成失败')
  }
}

function finishMain() {
  try {
    completeOrder(pageOrder.value.id)
    message.success('主指令已完成')
  } catch (error) {
    message.error(error.message || '完成失败')
  }
}
</script>

<style scoped lang="less">
@import '@/styles/process-batch-page.less';

.completion-blocker-alert {
  margin-bottom: 8px;

  :deep(.ant-alert-description) {
    white-space: pre-line;
  }
}

.hint {
  color: #4e5969;
  font-size: 13px;
}

.qc-link {
  cursor: pointer;
}

.output-assay-checks {
  display: flex;
  flex-wrap: wrap;
  column-gap: 8px;
  row-gap: 4px;
}

.meta-bar {
  display: flex;
  flex-wrap: wrap;
  gap: 16px 24px;
  margin-bottom: 12px;
  padding-bottom: 12px;
  border-bottom: 1px dashed #e8e8e8;
}

.meta-bar i {
  margin-right: 6px;
  font-style: normal;
  font-size: 13px;
  color: rgba(78, 89, 105, 0.55);
}

.meta-bar b {
  font-weight: 400;
  font-size: 14px;
  color: #1f2329;
}

.batch-detail-stack {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.batch-detail-tabs {
  display: flex;
  align-items: center;
  box-sizing: border-box;
  margin: 0;
  padding: 8px 12px;
  background: #fff;
  border: 1px solid #e5e6eb;
  border-radius: 8px;
}

.batch-detail-tabs :deep(.ant-tabs) {
  width: 100%;
}

.batch-detail-tabs :deep(.ant-tabs-nav) {
  margin: 0 !important;
}

.batch-tab-pane {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.batch-tab-pane :deep(.detail-section-card) {
  margin-bottom: 0;
}

.route-formula-filter {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 12px;
  background: #fff;
  border: 1px solid var(--divider, #e5e6eb);
  border-radius: 8px;
}

.route-formula-filter-label {
  font-size: 14px;
  color: #4e5969;
}

.route-formula-filter-count {
  font-size: 13px;
  color: #86909c;
}

.formula-kv {
  column-gap: 20px;
  row-gap: 10px;

  /* 字段名浅于字段值（text-2 / text-1），避免键值同色难扫读 */
  .k {
    color: #4e5969;
  }

  .v {
    color: #1f2329;
  }
}

.formula-kv > div {
  font-size: 14px;
  line-height: 22px;
  color: #1f2329;
}

.formula-kv-full {
  grid-column: 1 / -1;
}

.doc-link {
  margin-right: 8px;
  color: #307068;
  cursor: pointer;
}

.plan-metric-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: stretch;
  box-sizing: border-box;
  margin: 0;
  padding: 12px 4px;
  background: #e7f3f1;
  border: 1px solid #c5e4de;
  border-radius: 8px;
}

.plan-metric-item {
  flex: 1 1 120px;
  min-width: 0;
  padding: 4px 16px;
  border-right: 1px solid #d3e8e3;

  &:last-child {
    border-right: none;
  }
}

.plan-metric-label {
  margin-bottom: 6px;
  color: rgba(0, 0, 0, 0.45);
  font-size: 12px;
  line-height: 1.4;
}

.plan-metric-value {
  color: rgba(0, 0, 0, 0.88);
  font-size: 15px;
  font-weight: 600;
  line-height: 1.4;
  word-break: break-all;

  &.accent {
    color: #307068;
  }
}

.step-report-card {
  margin-bottom: 12px;

  &:last-child {
    margin-bottom: 0;
  }
}

.section-title {
  margin-bottom: 8px;
  font-size: 14px;
  font-weight: 600;
  color: #1f2329;
}

.feed-tab-filter {
  margin-bottom: 0;
}

.feed-stage-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 16px;
  margin-left: 12px;
  color: #4e5969;
  font-size: 12px;
  line-height: 20px;
}

.feed-stage-body {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.feed-material-card {
  border: 1px solid #e5e6eb;
  border-radius: 8px;
  background: #fff;
  overflow: hidden;
}

.feed-material-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  padding: 12px 14px;
}

.feed-material-main {
  min-width: 0;
  flex: 1;
}

.feed-material-name {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  margin-bottom: 4px;
}

.feed-material-name .name {
  font-size: 14px;
  font-weight: 600;
  color: #1f2329;
  line-height: 22px;
}

.feed-material-sub {
  display: flex;
  flex-wrap: wrap;
  gap: 6px 14px;
  color: #86909c;
  font-size: 12px;
  line-height: 18px;
}

.feed-material-metrics {
  display: flex;
  flex-shrink: 0;
  gap: 12px;
  padding: 6px 10px;
  background: #e7f3f1;
  border-radius: 8px;
}

.feed-material-metrics .metric {
  display: flex;
  flex-direction: column;
  min-width: 64px;
}

.feed-material-metrics i {
  font-style: normal;
  font-size: 12px;
  line-height: 18px;
  color: #4e5969;
}

.feed-material-metrics b {
  font-size: 14px;
  font-weight: 600;
  line-height: 22px;
  color: #1f2329;
}

.feed-posting-block {
  border-top: 1px solid #f0f0f0;
  padding: 0 12px 10px;
}

.feed-posting-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  min-height: 36px;
}

.feed-posting-label {
  font-size: 13px;
  color: #4e5969;
  line-height: 20px;
}

.feed-empty {
  padding: 0 14px 12px;
  color: #86909c;
  font-size: 13px;
  line-height: 22px;
}

.feed-posting-table {
  margin-top: 0;
}

.feed-lines-title {
  margin: 0 0 8px;
  font-size: 14px;
  font-weight: 600;
  color: #1f2329;
  line-height: 22px;
}

.feed-guide-qty {
  color: #307068;
  font-variant-numeric: tabular-nums;
}

.feed-history-block {
  margin-top: 16px;
}

.downstream-overview-toolbar {
  margin-bottom: 8px;
}

.step-stage-toolbar {
  margin-bottom: 8px;
}

.spawn-source-batches {
  width: 100%;
  font-size: 13px;
  line-height: 22px;
  color: #1f2329;
}

.feed-history-title {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-top: 0;
}

.history-filter-form {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 12px;
  margin: 0 0 8px;
  width: 100%;

  :deep(.ant-form-item) {
    width: auto !important;
    margin: 0 !important;
    flex: none;
  }

  :deep(.ant-form-item-row) {
    flex-wrap: nowrap;
    align-items: center;
  }

  :deep(.ant-form-item-label) {
    flex: none;
    padding: 0;

    > label {
      height: var(--control-height, 28px);
      line-height: var(--control-height, 28px);
      white-space: nowrap;
    }
  }

  :deep(.ant-form-item-control) {
    flex: none;
    min-width: 0;
  }

  :deep(.history-filter-actions .ant-form-item-control-input-content) {
    display: inline-flex;
  }
}

.feed-modal-history-table {
  margin-bottom: 4px;

  :deep(.ant-table-thead > tr > th) {
    vertical-align: middle;
    white-space: nowrap;
  }

  :deep(.ant-table-tbody > tr > td) {
    vertical-align: middle;
  }

  :deep(.ant-btn-link) {
    height: auto;
    padding-inline: 0;
  }
}

.history-delete-hint {
  margin: 8px 0 0;
}

.history-content-cell {
  display: flex;
  flex-direction: column;
  gap: 2px;
  line-height: 20px;
}

.history-content-sub {
  color: #86909c;
  font-size: 12px;
}

.history-content-action {
  align-self: flex-start;
  height: auto;
  padding: 0;
  line-height: 20px;
}

.downstream-plain {
  color: #1f2329;
  font-size: 13px;
  line-height: 20px;
  word-break: break-all;
}

.section-hint {
  margin: 0 0 10px;
  font-size: 12px;
  color: #86909c;
}

.assay-add-row {
  margin-top: 8px;
}

.assay-sheet-stack {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.assay-sheet-line {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.assay-sheet-name {
  color: #1f2329;
}

.param-round-history {
  margin-top: 12px;
  padding-top: 8px;
  border-top: 1px dashed #e8e8e8;
}

.param-round-line {
  display: flex;
  flex-direction: column;
  gap: 2px;
  margin-top: 8px;
  font-size: 13px;
  line-height: 20px;
}

.param-round-title {
  color: #1f2329;
  font-weight: 500;
}

.param-over {
  color: #cf1322;
}

.tpl-name {
  font-weight: 400;
  color: #4e5969;
  font-size: 13px;
}

.muted {
  color: #86909c;
  font-size: 13px;
}

.route-formula-switch {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 8px;
  margin-bottom: 12px;
}

.formula-tab-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.route-charge-switch {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.route-charge-label {
  color: #4e5969;
  font-size: 13px;
}

.route-charge-link {
  font-size: 13px;
}

.route-charge-switch :deep(.route-charge-status-pending_release) {
  color: #d48806;
}

.route-charge-switch :deep(.route-charge-status-done) {
  color: #86909c;
}

.route-charge-switch :deep(.route-charge-status-terminated) {
  color: #86909c;
}

.terminate-blockers {
  margin-top: 12px;
  padding: 8px 12px;
  background: #fff7e6;
  border: 1px solid #ffe58f;
  border-radius: 8px;
  color: #ad6800;
  font-size: 13px;
  line-height: 1.6;
}

.terminate-blockers ul {
  margin: 8px 0 0;
  padding-left: 18px;
}

.step-stage-table {
  :deep(.ant-table-thead > tr > th),
  :deep(.ant-table-tbody > tr > td) {
    vertical-align: middle;
    padding: 8px 10px;
  }

  :deep(.ant-table-tbody > tr > td) {
    line-height: 20px;
  }

  :deep(.ant-tag) {
    margin-inline-end: 0;
  }
}

.step-stack-cell {
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
}

.stack-card {
  min-width: 0;
  padding: 4px 8px;
  background: #f7f8fa;
  border-radius: 6px;
}

.stack-card-top,
.stack-card-bottom {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}

.stack-card-top {
  justify-content: space-between;
  margin-bottom: 2px;
}

.stack-card-title {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 12px;
  font-weight: 500;
  color: #1f2329;
  line-height: 18px;
}

.assay-start-tag {
  cursor: pointer;
}

.stack-card-value,
.stack-card-link,
.stack-card-muted {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 12px;
  line-height: 18px;
}

.stack-card-value {
  color: #4e5969;
}

.stack-card-link {
  color: #307068;
  cursor: pointer;
}

.stack-card-link:hover {
  text-decoration: underline;
}

.stack-card-muted {
  color: #86909c;
}

.stack-toggle {
  align-self: flex-start;
  height: 22px;
  padding-inline: 0;
  line-height: 20px;
}

.step-action-cell {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  column-gap: 2px;
  row-gap: 0;
  margin: 0 -4px;

  :deep(.ant-btn-link) {
    padding-inline: 4px;
    height: 24px;
    line-height: 22px;
  }
}

.step-confirm-btn-wrap {
  display: inline-flex;
}

.output-assay-cell {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 4px;
}

.output-assay-row {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  white-space: nowrap;
}

.output-assay-label {
  font-size: 13px;
  color: #1f2329;
  white-space: nowrap;
}

.output-assay-header {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  white-space: nowrap;
}

.output-assay-header-text {
  font-weight: 600;
  white-space: nowrap;
}

.deviation-log-meta {
  font-size: 12px;
  color: #86909c;
}

.deviation-log-text {
  margin-top: 2px;
  font-size: 14px;
  color: #1f2329;
  word-break: break-word;
}

.info-label {
  color: #4e5969;
  font-size: 14px;
}

.info-value {
  color: #1f2329;
  font-size: 14px;
}

:deep(.draft-row-skipped) td {
  background: #f5f5f5 !important;
  color: #86909c;
}

:deep(.draft-row-skipped) .ant-input-number,
:deep(.draft-row-skipped) .ant-select-selector,
:deep(.draft-row-skipped) .ant-checkbox-wrapper {
  opacity: 0.65;
}

/* 「本次」勾选保持可点、不发灰 */
:deep(.draft-row-skipped) .draft-include-cell .ant-checkbox-wrapper {
  opacity: 1;
}

.search-more-row.is-disabled {
  color: #c0c4cc;
  cursor: not-allowed;
}

.output-qc-list-block {
  margin-top: 12px;
}

.output-qc-list-block .section-title {
  margin-bottom: 8px;
  font-size: 14px;
  font-weight: 600;
  color: #1f2329;
}

.batch-modal-footer {
  display: flex;
  justify-content: flex-end;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 16px;
}

.prior-assay-hint {
  margin-bottom: 12px;
}

.search-more-row {
  padding: 6px 12px;
  color: #307068;
  cursor: pointer;
  font-size: 13px;
}

.search-more-row:hover {
  background: #f2f3f5;
}

.readonly-text {
  color: #1f2329;
  line-height: 32px;
}

.section-meta {
  margin: 0 0 8px;
  font-size: 13px;
  color: #4e5969;
  line-height: 22px;
}

.route-stage-ref {
  margin-left: 6px;
  font-size: 12px;
}

.route-occupy-batch {
  margin-top: 2px;
  font-size: 12px;
  line-height: 18px;
}

.route-assay-line {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  line-height: 20px;
}

.step-row-skipped {
  opacity: 0.55;
}

.step-name-skipped {
  color: #86909c;
  text-decoration: line-through;
}

.parallel-tag {
  margin-left: 6px;
  font-size: 12px;
}
.route-gate-tag {
  margin-inline-end: 0;
}
</style>

<style lang="less">
.batch-assay-modal-wrap {
  .ant-modal {
    max-width: min(1200px, 90vw);
    top: 24px;
    padding-bottom: 0;
  }

  .ant-modal-content {
    display: flex;
    flex-direction: column;
    max-height: 90vh;
  }

  .ant-modal-body {
    flex: 1;
    min-height: 0;
    overflow: auto;
  }
}

.batch-feed-modal-wrap {
  .ant-modal {
    max-width: min(1600px, 96vw);
    top: 16px;
    padding-bottom: 0;
  }

  .ant-modal-content {
    display: flex;
    flex-direction: column;
    max-height: 94vh;
  }

  .ant-modal-body {
    flex: 1;
    min-height: 0;
    overflow: auto;
  }
}

.output-register-page-mount {
  min-height: 240px;
}

.output-register-page-embed {
  .ant-modal-mask {
    display: none !important;
  }

  .ant-modal-wrap {
    position: static !important;
    overflow: visible !important;
    inset: auto !important;
  }

  .ant-modal {
    position: static !important;
    top: auto !important;
    padding-bottom: 0;
    width: 100% !important;
    max-width: none !important;
    margin: 0 !important;
  }

  .ant-modal-content {
    display: flex;
    flex-direction: column;
    box-shadow: none;
    border-radius: 0;
    max-height: none;
  }

  .ant-modal-body {
    padding: 0;
    overflow: visible;
  }
}

.output-register-modal-wrap {
  .ant-modal {
    max-width: min(1800px, 96vw);
    top: 12px;
    padding-bottom: 0;
  }

  .ant-modal-content {
    display: flex;
    flex-direction: column;
    max-height: 96vh;
  }

  .ant-modal-body {
    flex: 1;
    min-height: 0;
    overflow: auto;
  }

  .output-modal-title-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding-right: 8px;
    min-width: 0;
  }

  .output-modal-title-text {
    font-size: 16px;
    font-weight: 600;
    line-height: 24px;
    color: #1f2329;
  }

  .output-modal-open-tab {
    flex-shrink: 0;
    height: auto;
    padding: 0;
    line-height: 22px;
  }
}

.batch-step-confirm-modal-wrap {
  .ant-modal {
    max-width: min(1200px, 94vw);
    top: 24px;
    padding-bottom: 0;
  }

  .ant-modal-content {
    display: flex;
    flex-direction: column;
    max-height: 92vh;
  }

  .ant-modal-body {
    flex: 1;
    min-height: 0;
    overflow: auto;
  }
}

.output-destination-detail {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}
</style>
