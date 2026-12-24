<template>
  <FormCreateShell page-mode :title="isEdit ? '编辑配方' : '新增配方'" @cancel="goBack">
    <template #footer>
      <a-button @click="goBack">取消</a-button>
      <a-button v-if="isEdit" @click="handleSaveAsNew">另存为新配方</a-button>
      <a-button @click="handleSave">保存</a-button>
      <a-button type="primary" @click="handleSaveAndPublish">保存并发布</a-button>
    </template>
    <p v-if="isEdit" class="page-hint">
      当前为待发布版本，保存只改这一版。生效配方请先「升版」再编辑。另存为新配方时，编号与当前相同或留空会新生成编号。
    </p>
    <div class="modal-basic-card">
      <div class="section-title">基本信息</div>
      <a-form layout="inline" class="horizontal-form">
        <a-row :gutter="[12, 8]" style="width: 100%">
          <a-col :span="6">
            <a-form-item label="配方编号">
              <a-input v-model:value="form.formulaNo" size="small" placeholder="留空则自动生成" />
            </a-form-item>
          </a-col>
          <a-col :span="6">
            <a-form-item label="配方类型" required>
              <a-select
                v-model:value="form.formulaType"
                size="small"
                :options="formulaTypeOptions"
                placeholder="请选择"
              />
            </a-form-item>
          </a-col>
          <a-col :span="6">
            <a-form-item label="配方名称" required>
              <a-input v-model:value="form.name" size="small" placeholder="请输入" />
            </a-form-item>
          </a-col>
          <a-col :span="6">
            <a-form-item label="配方版本">
              <span class="readonly-value">{{ formulaVersionText }}</span>
            </a-form-item>
          </a-col>
          <a-col :span="6">
            <a-form-item label="主产品" required>
              <MasterItemSelect
                v-model="form.itemId"
                modal-title="选择主产品"
                placeholder="请选择主产品"
                @change="syncMainOutput"
              />
            </a-form-item>
          </a-col>
          <a-col :span="6">
            <a-form-item required>
              <template #label>
                基准批量
                <a-tooltip
                  title="一槽主产品的经验量产规模，不是投料加起来的总和。主产出理论数量 = 基准批量 × 理论得率。按投料正推时，开槽倍数 = 锚点投料 ÷ 基准批量。"
                >
                  <QuestionCircleOutlined class="tip-icon" />
                </a-tooltip>
              </template>
              <a-input-number
                v-model:value="form.baseBatchQty"
                size="small"
                :min="0.001"
                style="width: 100%"
                :addon-after="mainProductUnit"
                @change="onBaseBatchQtyChange"
              />
            </a-form-item>
          </a-col>
          <a-col :span="6">
            <a-form-item required>
              <template #label>
                理论得率
                <a-tooltip
                  title="主产出理论数量 = 基准批量 × 理论得率。这里按百分比填写，保存时换成 0～1。"
                >
                  <QuestionCircleOutlined class="tip-icon" />
                </a-tooltip>
              </template>
              <a-input-number
                :value="percentValue(form.theoreticalYield)"
                size="small"
                :min="0"
                :max="100"
                :step="0.1"
                :precision="2"
                style="width: 100%"
                addon-after="%"
                @change="onYieldPercent"
              />
            </a-form-item>
          </a-col>
          <a-col :span="6">
            <a-form-item label="工艺路线">
              <a-select
                v-model:value="form.routeId"
                size="small"
                allow-clear
                show-search
                option-filter-prop="label"
                :options="routeOptions"
                placeholder="请选择工艺路线"
                style="width: 100%"
                @change="onRouteChange"
              />
            </a-form-item>
          </a-col>
          <a-col :span="6">
            <a-form-item label="默认配方">
              <a-switch v-model:checked="form.isDefault" size="small" />
            </a-form-item>
          </a-col>
          <a-col v-if="form.itemId" :span="24">
            <div class="product-info-box">
              <div class="info-grid-row">
                <div v-for="item in productInfoItems" :key="item.label" class="info-grid-cell">
                  <span class="info-label">{{ item.label }}</span>
                  <span class="info-value">{{ item.value }}</span>
                </div>
              </div>
              <div class="info-row">
                <span class="info-label">备注</span>
                <span class="info-value">{{ masterText(form.itemId, 'remark') }}</span>
              </div>
            </div>
          </a-col>
        </a-row>
      </a-form>
    </div>

    <div class="block">
      <div class="block-head">
        <span>工艺阶段</span>
        <a-button size="small" @click="addStep">添加阶段</a-button>
      </div>
      <p class="block-hint">
        请先维护工艺阶段，再填写产出与投料所属阶段。「阶段名称」是工人在指令里看到的确认点（如进料、补高酸）；「工序」从工序主数据选择，同一道工序可挂多个阶段，选中后带出参数、化验与默认产出，设定值与默认产出可按本配方改。设备可先选分类，再多选候选台；有工艺路线时，候选设备优先落在路线该工序挂的设备上。执行时用本阶段选定的设备，产线不改这台设备。
        主线/支线分叉以工艺路线拓扑为准；批令上可关闭本次不做的支线阶段，配方侧不再配并行组。
      </p>
      <a-table
        :columns="stageColumns"
        :data-source="stageRows"
        :pagination="false"
        size="small"
        row-key="key"
        :scroll="{ x: 1720 }"
        :locale="{ emptyText: '还没有阶段' }"
        :custom-row="stageCustomRow"
      >
        <template #bodyCell="{ column, record }">
          <template v-if="column.key === 'dragHandle'">
            <a-tooltip v-if="record.rowSpan" title="拖动调整顺序">
              <HolderOutlined class="drag-handle" />
            </a-tooltip>
          </template>
          <template v-if="column.key === 'stepNo'">{{ record.stepIndex + 1 }}</template>
          <template v-else-if="column.key === 'stepName'">
            <a-input
              v-model:value="record.step.name"
              size="small"
              placeholder="如进料、补高酸"
              allow-clear
            />
          </template>
          <template v-else-if="column.key === 'process'">
            <a-select
              :value="stepProcessValue(record.step)"
              size="small"
              show-search
              option-filter-prop="label"
              :options="processStepOptions"
              placeholder="请选择工序"
              style="width: 100%"
              @change="(value) => onStepProcessChange(record.step, value)"
            />
          </template>
          <template v-else-if="column.key === 'equipmentCategory'">
            <a-select
              v-model:value="record.step.equipmentCategory"
              size="small"
              allow-clear
              show-search
              option-filter-prop="label"
              :options="equipmentCategoryOpts"
              placeholder="设备分类"
              style="width: 100%"
              @change="() => onEquipmentCategoryChange(record.step)"
            />
          </template>
          <template v-else-if="column.key === 'equipment'">
            <EquipmentSearchSelect
              v-model="record.step.equipmentIds"
              :options="equipmentOptions(record.step)"
              :allow-ids="equipmentAllowIds(record.step)"
              :category-filter="record.step.equipmentCategory || ''"
              placeholder="候选设备（可多选）"
              :max-tag-count="1"
            />
          </template>
          <template v-else-if="column.key === 'defaultOutputs'">
            <MasterItemMultiSelect
              v-model="record.step.defaultOutputItemIds"
              placeholder="默认产出，可改"
              :max-tag-count="1"
            />
          </template>
          <template v-else-if="column.key === 'name'">
            <a-input
              v-if="record.param"
              v-model:value="record.param.name"
              size="small"
              placeholder="如温度"
            />
            <span v-else>—</span>
          </template>
          <template v-else-if="column.key === 'unit'">
            <a-select
              v-if="record.param"
              v-model:value="record.param.unit"
              size="small"
              show-search
              allow-clear
              :options="paramUnitOptions"
              placeholder="请选择"
              style="width: 100%"
            />
            <span v-else>—</span>
          </template>
          <template v-else-if="column.key === 'target'">
            <div v-if="record.param" class="param-num-cell">
              <a-input-number
                v-model:value="record.param.target"
                size="small"
                style="width: 100%"
                :status="paramFieldStatus(record.param, 'target')"
              />
              <div v-if="paramFieldTip(record.param, 'target')" class="param-num-error">
                {{ paramFieldTip(record.param, 'target') }}
              </div>
            </div>
            <span v-else>—</span>
          </template>
          <template v-else-if="column.key === 'min'">
            <div v-if="record.param" class="param-num-cell">
              <a-input-number
                v-model:value="record.param.min"
                size="small"
                style="width: 100%"
                :status="paramFieldStatus(record.param, 'min')"
              />
              <div v-if="paramFieldTip(record.param, 'min')" class="param-num-error">
                {{ paramFieldTip(record.param, 'min') }}
              </div>
            </div>
            <span v-else>—</span>
          </template>
          <template v-else-if="column.key === 'max'">
            <div v-if="record.param" class="param-num-cell">
              <a-input-number
                v-model:value="record.param.max"
                size="small"
                style="width: 100%"
                :status="paramFieldStatus(record.param, 'max')"
              />
              <div v-if="paramFieldTip(record.param, 'max')" class="param-num-error">
                {{ paramFieldTip(record.param, 'max') }}
              </div>
            </div>
            <span v-else>—</span>
          </template>
          <template v-else-if="column.key === 'action'">
            <a-button type="link" size="small" @click="addParam(record.step)">添加参数</a-button>
            <a-button type="link" size="small" danger @click="removeStageRow(record)"
              >删除</a-button
            >
          </template>
        </template>
      </a-table>
    </div>

    <div class="block">
      <div class="block-head">
        <span>产出</span>
        <a-button size="small" @click="addOutput">添加产出</a-button>
      </div>
      <p class="block-hint">
        主产品预期数量 = 基准批量 ×
        理论得率。联产品、副产品、回收料、废弃物按一个基准批量单独填写；请指定在哪一工序产出。产出行只配
        <strong>产出化验</strong>
        （门禁可改，不回写工序主数据）；过程检在工艺阶段/工序化验清单配置。记产出时按勾选带出检单。
        <template v-if="spawnBranchOrderEnabled">
          支线另配方时：勾选「生成下游指令」并可选<strong>多个</strong>下游配方。开单为<strong>手动合批开</strong>（已登记明细
          /
          下游总览多选后，按下游基准批量开槽，够几槽开几张，不够一槽留在储罐）；「过账后自动开」已停用。多配方时现场开单时再选。支线处理方式见功能参数。
        </template>
        <template v-else>
          本系统未启用「生成下游指令」功能，产出行不配置下游开单；支线在批令上关闭即可。
        </template>
      </p>
      <a-table
        :columns="outputColumns"
        :data-source="form.outputs"
        :pagination="false"
        size="small"
        row-key="key"
        :scroll="{ x: outputTableScrollX }"
      >
        <template #headerCell="{ column }">
          <span>
            <span v-if="column.required" class="col-required-star">*</span>
            {{ column.title }}
          </span>
          <a-tooltip v-if="column.tip" :title="column.tip">
            <QuestionCircleOutlined class="tip-icon" />
          </a-tooltip>
        </template>
        <template #bodyCell="{ column, record, index }">
          <template v-if="column.key === 'index'">{{ index + 1 }}</template>
          <template v-else-if="column.key === 'role'">
            <a-select
              v-model:value="record.role"
              size="small"
              :options="outputRoleOptions(record)"
              style="width: 120px"
              :disabled="record.role === 'main'"
            />
          </template>
          <template v-else-if="column.key === 'item'">
            <MasterItemSelect
              v-model="record.itemId"
              placeholder="请选择物料"
              :disabled="record.role === 'main'"
            />
          </template>
          <template v-else-if="column.key === 'code'">{{
            masterText(record.itemId, 'code')
          }}</template>
          <template v-else-if="column.key === 'materialType'">{{
            masterText(record.itemId, 'materialType')
          }}</template>
          <template v-else-if="column.key === 'specModel'">{{
            masterText(record.itemId, 'specModel')
          }}</template>
          <template v-else-if="column.key === 'stage'">
            <a-select
              v-model:value="record.stepKey"
              size="small"
              allow-clear
              placeholder="产出工序"
              :options="stageOptions"
              style="width: 100%"
              @change="() => onOutputStepChange(record)"
            />
          </template>
          <template v-else-if="column.key === 'assay'">
            <!-- 与下游指令一致：上勾选，下门禁组件 -->
            <div class="output-assay-panel">
              <template v-if="!record.stepKey">
                <span class="output-assay-empty">请先选产出工序</span>
              </template>
              <template v-else>
                <a-checkbox
                  :checked="outputAssayEnabled(record)"
                  @change="(e) => onOutputAssayToggle(record, e.target.checked)"
                >
                  产出化验
                </a-checkbox>
                <a-select
                  :value="outputAssayGateMode(record)"
                  size="small"
                  :options="PROCESS_GATE_OPTIONS"
                  :disabled="!outputAssayEnabled(record)"
                  :placeholder="outputAssayEnabled(record) ? '请选择门禁' : '勾选后必选'"
                  class="output-assay-gate-select"
                  @change="(value) => onOutputAssayGateSelect(record, value)"
                />
              </template>
            </div>
          </template>
          <template v-else-if="column.key === 'downstream'">
            <div v-if="!spawnBranchOrderEnabled" class="muted">功能参数未开放另开指令</div>
            <div v-else class="output-downstream-panel">
              <a-checkbox
                :checked="Boolean(record.downstreamSpawnEnabled)"
                :disabled="record.role === 'main'"
                @change="(e) => onDownstreamToggle(record, e.target.checked)"
              >
                启用
              </a-checkbox>
              <template v-if="record.downstreamSpawnEnabled">
                <a-select
                  :value="record.downstreamFormulaIds || []"
                  mode="multiple"
                  size="small"
                  allow-clear
                  show-search
                  option-filter-prop="label"
                  :max-tag-count="2"
                  :options="downstreamFormulaOptions"
                  placeholder="下游配方（可多选）"
                  class="downstream-formula-select"
                  @change="(v) => onDownstreamFormulasChange(record, v)"
                />
                <a-select
                  v-model:value="record.downstreamSpawnMode"
                  size="small"
                  :options="downstreamModeOptions(record)"
                  :disabled="(record.downstreamFormulaIds || []).length > 1"
                  class="downstream-mode-select"
                />
                <div v-if="(record.downstreamFormulaIds || []).length > 1" class="downstream-hint">
                  多个下游时只能手动合批开，现场选配方
                </div>
              </template>
              <span v-else class="muted">—</span>
            </div>
          </template>
          <template v-else-if="column.key === 'qty'">
            <span v-if="record.role === 'main'"
              >{{ mainExpectedText }} {{ outputUnit(record) }}</span
            >
            <a-input-number
              v-else
              v-model:value="record.expectedQty"
              size="small"
              :min="0"
              :addon-after="outputUnit(record)"
              style="width: 100%"
            />
          </template>
          <template v-else-if="column.key === 'action'">
            <a-button
              v-if="record.role !== 'main'"
              type="link"
              size="small"
              danger
              @click="removeOutput(record.key)"
              >删除</a-button
            >
            <span v-else>—</span>
          </template>
        </template>
      </a-table>
    </div>

    <div class="block">
      <div class="block-head">
        <span>投料明细</span>
        <a-space :size="8">
          <a-button size="small" @click="convertOpen = true">换算工具</a-button>
          <a-button size="small" @click="addLine">添加投料</a-button>
        </a-space>
      </div>
      <p class="block-hint">
        投料量与配比二选一。理论投料 = 投料量或配比 × (1+损耗)。开启「按{{
          contentBasisLabel()
        }}折算」后，这个理论投料就是所填{{ contentBasisLabel() }}下的毛重，{{
          basisFeedFormulaText()
        }}。现场缺{{ contentBasisLabel() }}不能过账。
      </p>
      <p class="block-hint">
        关键料是本配方的主原料，也是和上一段交接、决定本段开几槽的那一行。上一段一槽交出多少、本段这一行一槽吃进多少，槽数就按这两个数传下来。辅料不改变槽数。开了多少槽，辅料按自己的一槽用量跟着放大，写进每张指令的理论投料，不出现在路线计划的目标投料和目标产出里。
      </p>
      <div class="ratio-bar">
        <span>配比合计 {{ ratioPercentText }}</span>
        <a-tag v-if="ratioOnly && ratioOk" color="success">已到 100%</a-tag>
        <span v-else-if="ratioOnly" class="ratio-warn">须到 100% 才能保存</span>
        <span v-else-if="hasFeedQtyLine" class="ratio-note">投料量行不计入，不要求 100%</span>
        <span v-else class="ratio-note">配比行填齐后，合计须到 100%</span>
        <span class="ratio-theoretical-sum">理论投料合计 {{ linesTheoreticalSumText }}</span>
      </div>
      <a-table
        :columns="lineColumns"
        :data-source="form.lines"
        :pagination="false"
        size="small"
        row-key="key"
        :scroll="{ x: 2360 }"
        :custom-row="lineCustomRow"
      >
        <template #headerCell="{ column }">
          <span>
            <span v-if="column.required" class="col-required-star">*</span>
            {{ column.title }}
          </span>
          <a-tooltip v-if="column.tip" :title="column.tip">
            <QuestionCircleOutlined class="tip-icon" />
          </a-tooltip>
        </template>
        <template #bodyCell="{ column, record, index }">
          <template v-if="column.key === 'dragHandle'">
            <a-tooltip title="拖动调整顺序">
              <HolderOutlined class="drag-handle" />
            </a-tooltip>
          </template>
          <template v-if="column.key === 'index'">{{ index + 1 }}</template>
          <template v-else-if="column.key === 'item'">
            <MasterItemSelect
              v-model="record.itemId"
              placeholder="请选择物料"
              @change="(id) => id && fillFromMaster(record, id)"
            />
          </template>
          <template v-else-if="column.key === 'code'">{{
            masterText(record.itemId, 'code')
          }}</template>
          <template v-else-if="column.key === 'materialType'">{{
            masterText(record.itemId, 'materialType')
          }}</template>
          <template v-else-if="column.key === 'specModel'">{{
            masterText(record.itemId, 'specModel')
          }}</template>
          <template v-else-if="column.key === 'feedQty'">
            <a-input-number
              v-model:value="record.feedQty"
              size="small"
              :min="0"
              :disabled="feedQtyLocked(record)"
              :placeholder="feedQtyLocked(record) ? '已填配比' : '与配比二选一'"
              :addon-after="lineFeedQtyUnit(record)"
              style="width: 100%"
              @change="onFeedQtyChange(record)"
            />
          </template>
          <template v-else-if="column.key === 'ratio'">
            <a-input-number
              :value="percentValue(record.ratio)"
              size="small"
              :min="0"
              :max="100"
              :step="1"
              :disabled="ratioLocked(record)"
              :placeholder="ratioLocked(record) ? '已填投料量' : '占基准批量'"
              addon-after="%"
              style="width: 100%"
              @change="(value) => onRatioPercent(record, value)"
            />
          </template>
          <template v-else-if="column.key === 'loss'">
            <a-input-number
              :value="percentValue(record.lossRate)"
              size="small"
              :min="0"
              :step="1"
              addon-after="%"
              style="width: 100%"
              @change="(value) => onLossPercent(record, value)"
            />
          </template>
          <template v-else-if="column.key === 'tolerance'">
            <a-input-number
              :value="percentValue(record.tolerance)"
              size="small"
              :min="0"
              :step="1"
              addon-after="%"
              placeholder="允许偏离"
              style="width: 100%"
              @change="(value) => onTolerancePercent(record, value)"
            />
          </template>
          <template v-else-if="column.key === 'keyMaterial'">
            <a-switch v-model:checked="record.isKeyMaterial" size="small" />
          </template>
          <template v-else-if="column.key === 'auxiliary'">
            <a-switch v-model:checked="record.isAuxiliary" size="small" />
          </template>
          <template v-else-if="column.key === 'seq'">
            <a-input-number v-model:value="record.feedSequence" size="small" :min="1" />
          </template>
          <template v-else-if="column.key === 'stage'">
            <a-select
              v-model:value="record.stepKey"
              size="small"
              allow-clear
              placeholder="不指定"
              :options="stageOptions"
              style="width: 100%"
            />
          </template>
          <template v-else-if="column.key === 'contentFlag'">
            <a-switch v-model:checked="record.convertByContent" size="small" />
          </template>
          <template v-else-if="column.key === 'content'">
            <a-input-number
              :value="basisInputValue(record.content)"
              size="small"
              :min="0"
              :max="isConcentrationBasis() ? undefined : 100"
              :step="0.1"
              :disabled="!record.convertByContent"
              :placeholder="isConcentrationBasis() ? '如 120' : '如 98.5'"
              :addon-after="contentBasisUnit()"
              style="width: 100%"
              @change="(value) => onBasisInput(record, value)"
            />
          </template>
          <template v-else-if="column.key === 'theoreticalQty'">
            <span :class="{ muted: lineTheoreticalQty(record) === '—' }">{{
              lineTheoreticalQty(record)
            }}</span>
          </template>
          <template v-else-if="column.key === 'action'">
            <a-button type="link" size="small" danger @click="removeLine(record.key)"
              >删除</a-button
            >
          </template>
        </template>
      </a-table>
    </div>

    <div class="formula-bottom-spacer" />

    <UnitConvertToolModal
      v-model:open="convertOpen"
      tip="结果不会写入投料明细，请把公斤数/面积自行填到对应行的投料量。"
    />
  </FormCreateShell>
</template>

<script setup>
import { computed, onMounted, reactive, ref } from 'vue'
import {
  contentBasisLabel,
  contentBasisUnit,
  isConcentrationBasis,
  withContentBasisTitles,
} from '@/utils/qcBatchWriteback'
import { basisFeedFormulaText } from '@/store/businessRuleStore'
import { useRoute } from 'vue-router'
import { message, Modal } from 'ant-design-vue'
import { QuestionCircleOutlined, HolderOutlined } from '@ant-design/icons-vue'
import FormCreateShell from '@/components/FormCreateShell.vue'
import UnitConvertToolModal from '@/components/UnitConvertToolModal.vue'
import { useFormCreatePage } from '@/composables/useFormCreatePage'
import MasterItemSelect from '@/views/product-process/components/MasterItemSelect.vue'
import MasterItemMultiSelect from '@/views/product-process/components/MasterItemMultiSelect.vue'
import EquipmentSearchSelect from '@/views/product-process/components/EquipmentSearchSelect.vue'
import {
  getProcessById,
  processConfigState,
  resolveProcessForStep,
} from '@/store/processConfigStore'
import { getProcessRouteById, processRouteState } from '@/store/processRouteStore'
import { collectRouteEquipmentIds, countGridProcesses } from '@/utils/processRouteGrid'
import {
  deviceLabelById,
  equipmentState,
  formatDeviceLabel,
  listCategorySelectOptions,
  listDevices,
} from '@/store/equipmentStore'
import { EQUIPMENT_STATUS } from '@/mock/equipmentSeed'
import {
  PROCESS_GATE_HARD,
  PROCESS_GATE_OPTIONS,
  PROCESS_GATE_RECORD,
} from '@/mock/processConfigSeed'
import {
  calcTheoreticalFeed,
  isRatioOnlyFormula,
  ratiosClosed,
  sumFeedRatios,
  theoreticalOutput,
} from '@/utils/processBatchMath'
import {
  createProcessQcConfig,
  isFinishedAssayScheme,
  normalizeProcessQcConfigs,
} from '@/utils/qcProcessConfig'
import { resolveDefaultOutputItemIds } from '@/utils/processDefaultOutputs'
import {
  FORMULA_TYPE_OPTIONS,
  assayScopesFromSchemes,
  formulaState,
  getFormula,
  itemMasterCard,
  itemMasterProfile,
  itemUnit,
  OUTPUT_ROLE_OPTIONS,
  normalizeOutputAssayScopes,
  publishFormula,
  saveFormula,
  stepParamRows,
} from '@/store/processFormulaStore'
import {
  getEnabledProcessParamUnitOptions,
  processParamUnitState,
} from '@/store/processParamUnitStore'
import { isSpawnBranchOrderEnabled } from '@/store/functionParamStore'
import {
  DOWNSTREAM_SPAWN_MODE,
  downstreamSpawnModeOptionsFor,
  listDownstreamFormulaIds,
} from '@/utils/outputDownstreamSpawn'

const route = useRoute()
const { goBack } = useFormCreatePage('/product-process/bom')
const isEdit = computed(() => Boolean(route.params.id) && !route.path.endsWith('/new'))

let keySeq = 1
function nextKey() {
  keySeq += 1
  return `k-${keySeq}`
}

function blankParam(name = '', unit = '') {
  return { key: nextKey(), name, unit, target: null, min: null, max: null }
}

function resolveStepProcess(step) {
  return resolveProcessForStep(step)
}

function paramsFromProcess(proc) {
  const rows = (proc?.params || []).filter((param) => String(param.name || '').trim())
  if (!rows.length) return [blankParam()]
  return rows.map((param) => ({
    key: nextKey(),
    name: param.name,
    unit: param.unit || '',
    target: param.target ?? null,
    min: param.min ?? null,
    max: param.max ?? null,
  }))
}

function assaySchemesFromProcess(proc, existing) {
  if (Array.isArray(existing) && existing.length) {
    return normalizeProcessQcConfigs(existing)
  }
  return normalizeProcessQcConfigs(proc?.qcConfigs || [])
}

function blankStep(
  name,
  params,
  processId = '',
  equipmentPartial = {},
  assaySchemes,
  defaultOutputItemIds,
) {
  const proc = resolveStepProcess({ name, processId })
  const fromLegacy =
    typeof equipmentPartial === 'string'
      ? { equipmentId: equipmentPartial }
      : equipmentPartial || {}
  let equipmentIds = Array.isArray(fromLegacy.equipmentIds) ? [...fromLegacy.equipmentIds] : []
  if (!equipmentIds.length && fromLegacy.equipmentId) {
    equipmentIds = [fromLegacy.equipmentId]
  }
  const customName = String(name || '').trim()
  return {
    key: nextKey(),
    // 阶段名与工序名可不同：一次酸浸工序下可有进料/补高酸等多个确认点
    name: customName || proc?.name || '',
    processId: proc?.id || '',
    equipmentCategory: fromLegacy.equipmentCategory || undefined,
    equipmentIds,
    params: params?.length ? params : paramsFromProcess(proc),
    assaySchemes: assaySchemesFromProcess(proc, assaySchemes),
    defaultOutputItemIds: resolveDefaultOutputItemIds({ defaultOutputItemIds }, proc),
  }
}

function blankLine(stepKey) {
  return {
    key: nextKey(),
    itemId: undefined,
    feedQty: null,
    ratio: null,
    lossRate: 0,
    tolerance: null,
    feedSequence: 1,
    stepKey,
    convertByContent: false,
    content: null,
    isKeyMaterial: false,
    isAuxiliary: false,
  }
}

const form = reactive({
  formulaNo: '',
  name: '',
  formulaType: 'standard',
  itemId: undefined,
  baseBatchQty: 30,
  theoreticalYield: 0.95,
  isDefault: false,
  routeId: undefined,
  outputs: [],
  lines: [blankLine()],
  steps: [blankStep('投料'), blankStep('保温'), blankStep('灌装')],
})

const existing = isEdit.value ? getFormula(route.params.id) : null
const baseBatchQtyPrev = ref(form.baseBatchQty)
onMounted(() => {
  if (existing?.status === 'active') {
    message.warning('生效配方请使用「升版」生成待发布版本后再编辑')
    goBack()
  }
})
if (existing) {
  form.formulaNo = existing.formulaNo || ''
  form.name = existing.name
  form.formulaType = existing.formulaType || 'standard'
  form.itemId = existing.itemId
  form.baseBatchQty = existing.baseBatchQty
  baseBatchQtyPrev.value = existing.baseBatchQty
  form.theoreticalYield = existing.theoreticalYield
  form.isDefault = Boolean(existing.isDefault)
  form.routeId = existing.routeId || undefined
  form.steps = (existing.steps || []).map((step) => {
    const params = stepParamRows(step).map((param) => ({ ...param, key: nextKey() }))
    return blankStep(
      step.name,
      params.length ? params : [blankParam()],
      step.processId,
      {
        equipmentCategory: step.equipmentCategory,
        equipmentIds: step.equipmentIds,
        equipmentId: step.equipmentId,
      },
      step.assaySchemes,
      step.defaultOutputItemIds,
    )
  })
  form.outputs = existing.outputs.map((o) => {
    const step = form.steps[(Number(o.stepNo) || 0) - 1] || form.steps[form.steps.length - 1]
    const row = {
      ...o,
      key: nextKey(),
      stepKey: step?.key,
      assayScopes: normalizeOutputAssayScopes(o.assayScopes),
      downstreamSpawnEnabled: Boolean(o.downstreamSpawnEnabled),
      downstreamFormulaIds: listDownstreamFormulaIds(o),
      downstreamSpawnMode: o.downstreamSpawnMode || DOWNSTREAM_SPAWN_MODE.MANUAL,
    }
    syncOutputAssayScopes(row)
    return row
  })
  form.lines = existing.lines.map((line) => {
    const profile = itemMasterProfile(line.itemId)
    const step = form.steps[(Number(line.stepNo) || 0) - 1]
    return {
      ...line,
      key: nextKey(),
      stepKey: step?.key,
      tolerance: line.tolerance ?? null,
      isKeyMaterial: line.isKeyMaterial ?? profile.isKeyMaterial,
      isAuxiliary: line.isAuxiliary ?? profile.isAuxiliary,
    }
  })
} else {
  const presetItemId = route.query.itemId ? String(route.query.itemId) : undefined
  form.itemId = presetItemId
  if (route.query.itemName) form.name = `${route.query.itemName}配方`
  const mainOutput = {
    key: nextKey(),
    role: 'main',
    itemId: presetItemId,
    expectedQty: null,
    stepKey: form.steps[form.steps.length - 1]?.key,
    assayScopes: [],
    downstreamSpawnEnabled: false,
    downstreamFormulaIds: [],
    downstreamSpawnMode: DOWNSTREAM_SPAWN_MODE.MANUAL,
  }
  form.outputs = [mainOutput]
  syncOutputAssayScopes(mainOutput)
  if (form.lines[0]) form.lines[0].stepKey = form.steps[0]?.key
}
syncMainExpected()

function outputRoleOptions(record) {
  if (record.role === 'main') return OUTPUT_ROLE_OPTIONS
  return OUTPUT_ROLE_OPTIONS.filter((item) => item.value !== 'main')
}

/** 功能参数是否允许「另开指令」 */
const spawnBranchOrderEnabled = computed(() => isSpawnBranchOrderEnabled())

/** 下游配方：仅生效配方，且排除当前编辑对象 */
const downstreamFormulaOptions = computed(() => {
  void formulaState.formulas
  const selfId = existing?.id || route.params.id
  return formulaState.formulas
    .filter((f) => f.status === 'active' && f.id !== selfId)
    .map((f) => ({
      value: f.id,
      label: `${f.formulaNo || ''} ${f.name || ''}`.trim(),
    }))
})

/** 主控关闭时清空下游配方与开单方式（联动字段不留旧值） */
function onDownstreamToggle(record, checked) {
  record.downstreamSpawnEnabled = Boolean(checked)
  if (!checked) {
    record.downstreamFormulaIds = []
    record.downstreamSpawnMode = DOWNSTREAM_SPAWN_MODE.MANUAL
    return
  }
  if (!Array.isArray(record.downstreamFormulaIds)) record.downstreamFormulaIds = []
  if (!record.downstreamSpawnMode) record.downstreamSpawnMode = DOWNSTREAM_SPAWN_MODE.MANUAL
}

/** 改下游配方列表：多于 1 个强制手动生成 */
function onDownstreamFormulasChange(record, value) {
  const ids = Array.isArray(value)
    ? [...new Set(value.map((id) => String(id || '').trim()).filter(Boolean))]
    : []
  record.downstreamFormulaIds = ids
  if (ids.length > 1) record.downstreamSpawnMode = DOWNSTREAM_SPAWN_MODE.MANUAL
}

function downstreamModeOptions(record) {
  // 列宽收窄：下拉用短文案，细则见表格上方说明
  return downstreamSpawnModeOptionsFor(record.downstreamFormulaIds || []).map((o) => ({
    value: o.value,
    label: o.value === DOWNSTREAM_SPAWN_MODE.AUTO ? '自动开（已停用）' : '手动合批开',
  }))
}

const outputColumns = computed(() => {
  const base = [
    { title: '序号', key: 'index', width: 56, align: 'center' },
    { title: '角色', key: 'role', width: 140 },
    { title: '物料', key: 'item', width: 200 },
    { title: '编码', key: 'code', width: 120 },
    { title: '类型', key: 'materialType', width: 90 },
    { title: '规格', key: 'specModel', width: 150 },
    { title: '产出工序', key: 'stage', width: 160, required: true },
    // 约 200：完整显示「硬门禁 · 系统自动卡」
    { title: '产出化验 / 门禁', key: 'assay', width: 200 },
  ]
  if (isSpawnBranchOrderEnabled()) {
    base.push({ title: '生成下游指令', key: 'downstream', width: 220 })
  }
  base.push(
    {
      title: '预期数量',
      key: 'qty',
      width: 150,
      align: 'right',
      tip: '这一槽这种产出交出去的标准数量，单位取该物料库存单位。主产出 = 基准批量 × 理论得率。生产路线交接时，上游一槽交出量用的就是这个数。',
    },
    { title: '操作', key: 'action', width: 72 },
  )
  return base
})
/** 与列宽之和对齐，避免 scroll.x 过大把空白摊进化验/下游列 */
const outputTableScrollX = computed(() =>
  outputColumns.value.reduce((sum, col) => sum + (Number(col.width) || 0), 0),
)
const lineColumns = computed(() =>
  withContentBasisTitles([
    { title: '', key: 'dragHandle', width: 40, align: 'center' },
    { title: '序号', key: 'index', width: 64, align: 'center' },
    { title: '物料', key: 'item', width: 180, required: true },
    { title: '编码', key: 'code', width: 120 },
    { title: '类型', key: 'materialType', width: 90 },
    { title: '规格', key: 'specModel', width: 150 },
    { title: '所属阶段', key: 'stage', width: 160, required: true },
    {
      title: '投料量',
      key: 'feedQty',
      width: 150,
      required: true,
      tip: '这一槽这种料的标准用量，和配比二选一。理论投料 = 投料量 × (1 + 损耗)。',
    },
    {
      title: '配比',
      key: 'ratio',
      width: 140,
      required: true,
      tip: '占基准批量的比例，和投料量二选一。理论投料 = 基准批量 × 配比 × (1 + 损耗)。配比行合计须到 100%。',
    },
    {
      title: '损耗',
      key: 'loss',
      width: 130,
      tip: '在标准投料之外多备的比例。理论投料 = 标准量 × (1 + 损耗)。交接槽数不另扣一笔损耗。',
    },
    {
      title: '允差(±)',
      key: 'tolerance',
      width: 140,
      tip: '实投允许偏离理论投料的比例。只用于现场核对，不参与开槽和交接。',
    },
    { title: '顺序', key: 'seq', width: 90 },
    {
      title: '关键物料',
      key: 'keyMaterial',
      width: 100,
      tip: '本配方的主原料。路线用这一行和上一段交接：上一段一槽交出多少、这一行一槽吃进多少，决定本段开几槽。',
    },
    {
      title: '辅料',
      key: 'auxiliary',
      width: 80,
      tip: '不改变开槽数。开了多少槽，就按这一行的一槽用量跟着放大，写进指令的理论投料。',
    },
    {
      title: '按有效含量折算',
      key: 'contentFlag',
      width: 130,
      tip: `开启后，投料量按所填${contentBasisLabel()}理解。理论投料不再除以${contentBasisLabel()}，现场指导量用它反算。`,
    },
    {
      title: '有效含量(%)',
      key: 'content',
      width: 130,
      tip: `按${contentBasisLabel()}折算时，理论投料对应的假定${contentBasisLabel()}。未开启折算时不参与计算。`,
    },
    {
      title: '理论投料',
      key: 'theoreticalQty',
      width: 120,
      align: 'right',
      tip: `有投料量时 = 投料量 × (1+损耗)；有配比时 = 基准批量 × 配比 × (1+损耗)。按${contentBasisLabel()}折算时，这个数就是假定${contentBasisLabel()}下的毛重，不再除以${contentBasisLabel()}。下游一槽吃进量用这个数。`,
    },
    { title: '操作', key: 'action', width: 80 },
  ]),
)
function stageCell(record) {
  return { rowSpan: record.rowSpan }
}

function stageCustomRow(record) {
  const stepKey = record.step?.key
  // 只有阶段首行（rowSpan>0）可拖拽，参数子行不触发
  if (!stepKey || !record.rowSpan) return {}
  return {
    draggable: true,
    onDragstart(e) {
      onStepDragStart(e, stepKey)
      e.currentTarget.classList.add('row-dragging')
    },
    onDragover(e) {
      onStepDragOver(e, stepKey)
      if (draggingStepKey.value && draggingStepKey.value !== stepKey) {
        e.currentTarget.classList.add('row-drag-over')
      }
    },
    onDragleave(e) {
      onStepDragLeave(stepKey)
      e.currentTarget.classList.remove('row-drag-over')
    },
    onDrop(e) {
      onStepDrop(e, stepKey)
      e.currentTarget.classList.remove('row-drag-over')
    },
    onDragend(e) {
      draggingStepKey.value = null
      dragOverStepKey.value = null
      e.currentTarget.classList.remove('row-dragging')
    },
  }
}

function lineCustomRow(record) {
  const lineKey = record.key
  return {
    draggable: true,
    onDragstart(e) {
      onLineDragStart(e, lineKey)
      e.currentTarget.classList.add('row-dragging')
    },
    onDragover(e) {
      onLineDragOver(e, lineKey)
      if (draggingLineKey.value && draggingLineKey.value !== lineKey) {
        e.currentTarget.classList.add('row-drag-over')
      }
    },
    onDragleave(e) {
      onLineDragLeave(lineKey)
      e.currentTarget.classList.remove('row-drag-over')
    },
    onDrop(e) {
      onLineDrop(e, lineKey)
      e.currentTarget.classList.remove('row-drag-over')
    },
    onDragend(e) {
      draggingLineKey.value = null
      dragOverLineKey.value = null
      e.currentTarget.classList.remove('row-dragging')
    },
  }
}

const stageColumns = [
  { title: '', key: 'dragHandle', width: 40, align: 'center', customCell: stageCell },
  { title: '阶段', key: 'stepNo', width: 64, align: 'center', customCell: stageCell },
  { title: '阶段名称', key: 'stepName', width: 140, customCell: stageCell },
  { title: '工序', key: 'process', width: 140, customCell: stageCell },
  { title: '设备分类', key: 'equipmentCategory', width: 120, customCell: stageCell },
  { title: '候选设备', key: 'equipment', width: 240, customCell: stageCell },
  { title: '默认产出', key: 'defaultOutputs', width: 220, customCell: stageCell },
  { title: '参数', key: 'name', width: 120 },
  { title: '单位', key: 'unit', width: 90 },
  { title: '设定值', key: 'target', width: 100 },
  { title: '下限', key: 'min', width: 90 },
  { title: '上限', key: 'max', width: 90 },
  { title: '操作', key: 'action', width: 140 },
]

const equipmentCategoryOpts = computed(() => {
  void equipmentState.categories
  return listCategorySelectOptions()
})
const stageOptions = computed(() =>
  form.steps.map((step, index) => ({
    value: step.key,
    label: `${index + 1} ${step.name || '未命名'}`,
  })),
)

const stageRows = computed(() => {
  const rows = []
  form.steps.forEach((step, stepIndex) => {
    const params = step.params.length ? step.params : [null]
    params.forEach((param, paramIndex) => {
      rows.push({
        key: param?.key || `${step.key}-empty`,
        step,
        param,
        stepIndex,
        rowSpan: paramIndex === 0 ? params.length : 0,
      })
    })
  })
  return rows
})

const paramUnitOptions = computed(() => {
  void processParamUnitState.units
  const options = getEnabledProcessParamUnitOptions()
  const known = new Set(options.map((item) => item.value))
  form.steps.forEach((step) => {
    step.params.forEach((param) => {
      if (param.unit && !known.has(param.unit)) {
        known.add(param.unit)
        options.push({ label: param.unit, value: param.unit })
      }
    })
  })
  return options
})

const formulaTypeOptions = FORMULA_TYPE_OPTIONS
const productInfoItems = computed(() => {
  if (!form.itemId) return []
  return [
    { label: '产品编码', value: masterText(form.itemId, 'code') },
    { label: '类型', value: masterText(form.itemId, 'materialType') },
    { label: '规格', value: masterText(form.itemId, 'specModel') },
    { label: '库存单位', value: itemUnit(form.itemId) || '—' },
  ]
})
const formulaVersionText = computed(() => existing?.version || 'V1.0')
const mainExpectedText = computed(() =>
  String(theoreticalOutput(form.baseBatchQty, form.theoreticalYield)),
)
const ratioSum = computed(() => sumFeedRatios(form.lines))
const ratioPercentText = computed(() => `${(ratioSum.value * 100).toFixed(2)}%`)
const ratioOnly = computed(() => isRatioOnlyFormula(form.lines))
const hasFeedQtyLine = computed(() => form.lines.some((line) => hasPositive(line.feedQty)))
const ratioOk = computed(() => ratiosClosed(form.lines))

const linesTheoreticalSum = computed(() => {
  let total = 0
  form.lines.forEach((line) => {
    const calc = calcTheoreticalFeed(line, form.baseBatchQty)
    if (calc.ok) total += calc.qty
  })
  return Math.round(total * 1000) / 1000
})
const mainProductUnit = computed(() => (form.itemId ? itemUnit(form.itemId) : 'kg') || 'kg')
const linesTheoreticalSumText = computed(
  () => `${linesTheoreticalSum.value} ${mainProductUnit.value}`,
)

function onBaseBatchQtyChange(value) {
  const next = Number(value)
  const prev = Number(baseBatchQtyPrev.value)
  const unit = mainProductUnit.value
  const hasRatioLine = form.lines.some(
    (line) => !hasPositive(line.feedQty) && hasPositive(line.ratio),
  )
  if (hasRatioLine && prev > 0 && next > 0 && Math.abs(next - prev) > 0.0001) {
    Modal.confirm({
      title: '修改基准批量',
      content: `基准批量从 ${prev} ${unit} 改为 ${next} ${unit}，所有配比行的理论投料会按新基准重算。投料量行（按物料主单位填写的固定量）不受影响。确认修改？`,
      okText: '确认修改',
      cancelText: '撤销',
      onOk() {
        baseBatchQtyPrev.value = next
        syncMainExpected()
      },
      onCancel() {
        form.baseBatchQty = prev
      },
    })
    return
  }
  baseBatchQtyPrev.value = next
  syncMainExpected()
}

function syncMainExpected() {
  const main = form.outputs.find((row) => row.role === 'main')
  if (!main) return
  main.expectedQty = theoreticalOutput(form.baseBatchQty, form.theoreticalYield)
}

function syncMainOutput() {
  const main = form.outputs.find((row) => row.role === 'main')
  if (main) main.itemId = form.itemId
  syncMainExpected()
}

function addOutput() {
  const row = {
    key: nextKey(),
    role: 'by',
    itemId: undefined,
    expectedQty: null,
    stepKey: form.steps[form.steps.length - 1]?.key,
    assayScopes: [],
    downstreamSpawnEnabled: false,
    downstreamFormulaIds: [],
    downstreamSpawnMode: DOWNSTREAM_SPAWN_MODE.MANUAL,
  }
  form.outputs.push(row)
  syncOutputAssayScopes(row)
}

function findOutputStep(record) {
  if (!record?.stepKey) return null
  return form.steps.find((step) => step.key === record.stepKey) || null
}

/**
 * 只读取阶段化验方案。模板/渲染路径必须用这个，禁止在这里改写 reactive。
 * （曾用 ensure 在空数组时反复赋新 []，触发 InternalTable 递归更新）
 */
function listStepAssaySchemes(step) {
  if (!step || !Array.isArray(step.assaySchemes)) return []
  return step.assaySchemes
}

/**
 * 写路径：仅当 assaySchemes(化验方案) 缺失时初始化。
 * 空数组视为已初始化（用户清空或工序本身无方案），不得再赋新引用。
 */
function ensureStepAssaySchemes(step) {
  if (!step) return []
  if (!Array.isArray(step.assaySchemes)) {
    const proc = resolveStepProcess(step)
    step.assaySchemes = assaySchemesFromProcess(proc)
  }
  return step.assaySchemes
}

function outputAssaySchemes(record) {
  const step = findOutputStep(record)
  if (!step) return []
  return listStepAssaySchemes(step).filter(isFinishedAssayScheme)
}

function outputAssayEnabled(record) {
  return outputAssaySchemes(record).length > 0
}

function outputAssayGateMode(record) {
  return outputAssaySchemes(record)[0]?.gateMode || undefined
}

function syncOutputAssayScopes(record) {
  if (!record) return
  const schemes = outputAssaySchemes(record)
  record.assayScopes = assayScopesFromSchemes(schemes)
}

function onOutputStepChange(record) {
  const step = findOutputStep(record)
  if (step) ensureStepAssaySchemes(step)
  syncOutputAssayScopes(record)
}

function ensureOutputAssayScheme(record, gateMode = PROCESS_GATE_HARD) {
  const step = findOutputStep(record)
  if (!step) return null
  ensureStepAssaySchemes(step)
  let scheme = outputAssaySchemes(record)[0]
  if (!scheme) {
    scheme = createProcessQcConfig({
      bizScope: '成品检',
      assayType: 'finished',
      gateMode: gateMode === PROCESS_GATE_HARD ? PROCESS_GATE_HARD : PROCESS_GATE_RECORD,
      allowMultiple: true,
    })
    step.assaySchemes.push(scheme)
  }
  return scheme
}

function onOutputAssayToggle(record, checked) {
  if (!record?.stepKey) return
  if (checked) {
    const scheme = ensureOutputAssayScheme(record, PROCESS_GATE_HARD)
    if (scheme) {
      scheme.bizScope = '成品检'
      scheme.assayType = 'finished'
      scheme.name = '产出化验'
      scheme.templateCode = ''
      if (!scheme.gateMode) scheme.gateMode = PROCESS_GATE_HARD
      scheme.hardGate = scheme.gateMode === PROCESS_GATE_HARD
    }
    syncOutputAssayScopes(record)
    return
  }
  const step = findOutputStep(record)
  if (!step || !Array.isArray(step.assaySchemes)) return
  const finishedIds = new Set(outputAssaySchemes(record).map((row) => row.id))
  step.assaySchemes = step.assaySchemes.filter((row) => !finishedIds.has(row.id))
  syncOutputAssayScopes(record)
}

function onOutputAssayGateSelect(record, gateMode) {
  if (!gateMode) {
    message.warning('已启用产出化验，请选择门禁')
    return
  }
  const scheme = ensureOutputAssayScheme(record, gateMode)
  if (!scheme) return
  scheme.bizScope = '成品检'
  scheme.assayType = 'finished'
  scheme.name = '产出化验'
  scheme.templateCode = ''
  scheme.gateMode = gateMode === PROCESS_GATE_HARD ? PROCESS_GATE_HARD : PROCESS_GATE_RECORD
  scheme.hardGate = scheme.gateMode === PROCESS_GATE_HARD
  syncOutputAssayScopes(record)
}

function removeOutput(key) {
  form.outputs = form.outputs.filter((o) => o.key !== key)
}

function addLine() {
  form.lines.push(blankLine(form.steps[0]?.key))
}

function removeLine(key) {
  form.lines = form.lines.filter((line) => line.key !== key)
}

const draggingLineKey = ref(null)
const dragOverLineKey = ref(null)

function onLineDragStart(event, lineKey) {
  draggingLineKey.value = lineKey
  event.dataTransfer.effectAllowed = 'move'
  event.dataTransfer.setData('text/plain', lineKey)
}

function onLineDragOver(event, lineKey) {
  event.preventDefault()
  event.dataTransfer.dropEffect = 'move'
  if (draggingLineKey.value && draggingLineKey.value !== lineKey) {
    dragOverLineKey.value = lineKey
  }
}

function onLineDragLeave(lineKey) {
  if (dragOverLineKey.value === lineKey) dragOverLineKey.value = null
}

function onLineDrop(event, lineKey) {
  event.preventDefault()
  const fromKey = draggingLineKey.value
  dragOverLineKey.value = null
  draggingLineKey.value = null
  if (!fromKey || fromKey === lineKey) return
  const fromIndex = form.lines.findIndex((l) => l.key === fromKey)
  const toIndex = form.lines.findIndex((l) => l.key === lineKey)
  if (fromIndex < 0 || toIndex < 0) return
  const [moved] = form.lines.splice(fromIndex, 1)
  form.lines.splice(toIndex, 0, moved)
}

function addStep() {
  form.steps.push(blankStep('', [blankParam()]))
}

const draggingStepKey = ref(null)
const dragOverStepKey = ref(null)

function onStepDragStart(event, stepKey) {
  draggingStepKey.value = stepKey
  event.dataTransfer.effectAllowed = 'move'
  event.dataTransfer.setData('text/plain', stepKey)
}

function onStepDragOver(event, stepKey) {
  event.preventDefault()
  event.dataTransfer.dropEffect = 'move'
  if (draggingStepKey.value && draggingStepKey.value !== stepKey) {
    dragOverStepKey.value = stepKey
  }
}

function onStepDragLeave(stepKey) {
  if (dragOverStepKey.value === stepKey) dragOverStepKey.value = null
}

function onStepDrop(event, stepKey) {
  event.preventDefault()
  const fromKey = draggingStepKey.value
  dragOverStepKey.value = null
  draggingStepKey.value = null
  if (!fromKey || fromKey === stepKey) return
  const fromIndex = form.steps.findIndex((s) => s.key === fromKey)
  const toIndex = form.steps.findIndex((s) => s.key === stepKey)
  if (fromIndex < 0 || toIndex < 0) return
  const [moved] = form.steps.splice(fromIndex, 1)
  form.steps.splice(toIndex, 0, moved)
  assignLineSteps()
}

function addParam(step) {
  step.params.push(blankParam())
}

function toParamNumber(value) {
  if (value === '' || value == null) return null
  const n = Number(value)
  return Number.isFinite(n) ? n : null
}

/** 设定值 / 上下限实时校验：下限 ≤ 设定值 ≤ 上限 */
function paramRangeErrors(param) {
  if (!param) return []
  const min = toParamNumber(param.min)
  const max = toParamNumber(param.max)
  const target = toParamNumber(param.target)
  const errs = []
  if (min != null && max != null && min > max) {
    errs.push({ fields: ['min', 'max'], message: '下限不能大于上限' })
  }
  if (target != null && min != null && target < min) {
    errs.push({ fields: ['target', 'min'], message: '设定值不能低于下限' })
  }
  if (target != null && max != null && target > max) {
    errs.push({ fields: ['target', 'max'], message: '设定值不能高于上限' })
  }
  return errs
}

function paramFieldStatus(param, field) {
  return paramRangeErrors(param).some((e) => e.fields.includes(field)) ? 'error' : undefined
}

function paramFieldTip(param, field) {
  return paramRangeErrors(param).find((e) => e.fields.includes(field))?.message || ''
}

function firstParamRangeErrorMessage() {
  for (const step of form.steps || []) {
    for (const param of step.params || []) {
      const err = paramRangeErrors(param)[0]
      if (err) {
        const name = String(param.name || '').trim() || '参数'
        return `${name}：${err.message}`
      }
    }
  }
  return ''
}

function removeStep(key) {
  form.steps = form.steps.filter((step) => step.key !== key)
  form.lines.forEach((line) => {
    if (line.stepKey === key) line.stepKey = undefined
  })
  form.outputs.forEach((row) => {
    if (row.stepKey === key) {
      row.stepKey = form.steps[form.steps.length - 1]?.key
      syncOutputAssayScopes(row)
    }
  })
}

function removeStageRow(record) {
  if (!record.param || record.step.params.length <= 1) {
    removeStep(record.step.key)
    return
  }
  record.step.params = record.step.params.filter((param) => param.key !== record.param.key)
}

function hasPositive(value) {
  return value !== '' && value != null && Number(value) > 0
}

function feedQtyLocked(record) {
  return hasPositive(record.ratio) && !hasPositive(record.feedQty)
}

function ratioLocked(record) {
  return hasPositive(record.feedQty) && !hasPositive(record.ratio)
}

function onFeedQtyChange(record) {
  if (hasPositive(record.feedQty)) record.ratio = null
}

const convertOpen = ref(false)

function onRatioChange(record) {
  if (hasPositive(record.ratio)) record.feedQty = null
}

function percentValue(fraction) {
  if (fraction === '' || fraction == null) return null
  const number = Number(fraction)
  if (Number.isNaN(number)) return null
  return Number((number * 100).toFixed(2))
}

function fractionFromPercent(percent) {
  if (percent === '' || percent == null) return null
  return Number((Number(percent) / 100).toFixed(4))
}

function onYieldPercent(percent) {
  form.theoreticalYield = fractionFromPercent(percent)
  syncMainExpected()
}

function onRatioPercent(record, percent) {
  record.ratio = fractionFromPercent(percent)
  onRatioChange(record)
}

function onLossPercent(record, percent) {
  record.lossRate = fractionFromPercent(percent) || 0
}

function onTolerancePercent(record, percent) {
  record.tolerance = fractionFromPercent(percent)
}

function onContentPercent(record, percent) {
  record.content = fractionFromPercent(percent)
}

function basisInputValue(stored) {
  if (stored === '' || stored == null) return null
  const number = Number(stored)
  if (Number.isNaN(number)) return null
  if (isConcentrationBasis()) return number
  return percentValue(stored)
}

function onBasisInput(record, value) {
  if (isConcentrationBasis()) {
    record.content = value === '' || value == null ? null : Number(value)
    return
  }
  onContentPercent(record, value)
}

function outputUnit(record) {
  const itemId = record?.role === 'main' ? form.itemId || record.itemId : record?.itemId
  return itemUnit(itemId) || mainProductUnit.value || 'kg'
}

function lineTheoreticalQty(record) {
  const calc = calcTheoreticalFeed(record, form.baseBatchQty)
  if (!calc.ok) return '—'
  const unit = itemUnit(record.itemId) || 'kg'
  return `${calc.qty} ${unit}`
}

function lineFeedQtyUnit(record) {
  return itemUnit(record.itemId) || 'kg'
}

const processStepOptions = computed(() => {
  const options = processConfigState.processes
    .filter((item) => item.status === '使用中')
    .map((item) => ({ label: item.name, value: item.id }))
  form.steps.forEach((step) => {
    if (step.processId && !options.some((item) => item.value === step.processId)) {
      options.push({ label: step.name || step.processId, value: step.processId })
    } else if (
      !step.processId &&
      step.name &&
      !options.some((item) => item.value === `legacy:${step.name}`)
    ) {
      options.push({ label: step.name, value: `legacy:${step.name}` })
    }
  })
  return options
})

function stepProcessValue(step) {
  if (step.processId) return step.processId
  return step.name ? `legacy:${step.name}` : undefined
}

/** 路线是否已有可挂接内容：拓扑 nodes / 旧网格 / 产线工段 */
function routeHasSelectableContent(item) {
  if ((item.nodes || []).some((n) => n?.processId || n?.name)) return true
  if (countGridProcesses(item.grid) > 0) return true
  if ((item.units || []).length > 0) return true
  return false
}

const routeOptions = computed(() => {
  void processRouteState.routes
  const options = processRouteState.routes
    .filter((item) => item.status !== '已归档' && routeHasSelectableContent(item))
    .map((item) => ({
      value: item.id,
      label: `${item.code || ''} ${item.name || ''}`.trim(),
    }))
  if (form.routeId && !options.some((item) => item.value === form.routeId)) {
    const current = getProcessRouteById(form.routeId)
    options.unshift({
      value: form.routeId,
      label: current ? `${current.code || ''} ${current.name || ''}`.trim() : form.routeId,
    })
  }
  return options
})

function selectableDevices(step) {
  void equipmentState.devices
  const proc = resolveProcessForStep(step)
  const allowedByProcess = proc?.equipmentIds?.length ? new Set(proc.equipmentIds) : null
  const route = form.routeId ? getProcessRouteById(form.routeId) : null
  const onProcess = collectRouteEquipmentIds(route, step?.processId)
  const routeIds = onProcess.length ? onProcess : collectRouteEquipmentIds(route, '')
  let devices = listDevices().filter((device) => device.status !== EQUIPMENT_STATUS.SCRAPPED)
  if (step?.equipmentCategory) {
    devices = devices.filter((device) => device.category === step.equipmentCategory)
  }
  if (routeIds.length) {
    const allowed = new Set(routeIds)
    devices = devices.filter((device) => allowed.has(device.id))
    devices.sort((a, b) => routeIds.indexOf(a.id) - routeIds.indexOf(b.id))
  }
  if (allowedByProcess) devices = devices.filter((device) => allowedByProcess.has(device.id))
  return devices
}

function equipmentOptions(step) {
  const options = selectableDevices(step).map((device) => ({
    value: device.id,
    label: formatDeviceLabel(device),
  }))
  ;(step.equipmentIds || []).forEach((id) => {
    if (id && !options.some((item) => item.value === id)) {
      options.unshift({
        value: id,
        label: deviceLabelById(id) || id,
      })
    }
  })
  return options
}

function equipmentAllowIds(step) {
  return selectableDevices(step).map((device) => device.id)
}

function reconcileEquipment(step, prefill) {
  if (!Array.isArray(step.equipmentIds)) step.equipmentIds = []
  const devices = selectableDevices(step)
  const ids = new Set(devices.map((device) => device.id))
  step.equipmentIds = step.equipmentIds.filter((id) => ids.has(id))
  if (!step.equipmentIds.length && prefill && devices.length === 1) {
    step.equipmentIds = [devices[0].id]
  }
}

function onEquipmentCategoryChange(step) {
  reconcileEquipment(step, false)
}

function onRouteChange() {
  form.steps.forEach((step) => reconcileEquipment(step, true))
}

function onStepProcessChange(step, value) {
  const prevProc = step.processId ? getProcessById(step.processId) : null
  const prevProcName = String(prevProc?.name || '').trim()
  const currentName = String(step.name || '').trim()
  // 仅在阶段名空、或仍等于上一道工序名时，才用新工序名回填，避免冲掉「进料」等自定义阶段名
  const canSyncName = !currentName || currentName === prevProcName

  if (String(value || '').startsWith('legacy:')) {
    step.processId = ''
    const legacyName = String(value).slice('legacy:'.length)
    if (canSyncName) step.name = legacyName
    step.assaySchemes = []
    step.defaultOutputItemIds = []
    reconcileEquipment(step, true)
    form.outputs.forEach((row) => {
      if (row.stepKey === step.key) syncOutputAssayScopes(row)
    })
    return
  }
  const proc = getProcessById(value)
  step.processId = proc?.id || ''
  if (canSyncName) step.name = proc?.name || step.name
  step.params = paramsFromProcess(proc)
  step.assaySchemes = assaySchemesFromProcess(proc)
  step.defaultOutputItemIds = resolveDefaultOutputItemIds({}, proc)
  reconcileEquipment(step, true)
  form.outputs.forEach((row) => {
    if (row.stepKey === step.key) syncOutputAssayScopes(row)
  })
}

function fillFromMaster(record, itemId) {
  const profile = itemMasterProfile(itemId)
  record.isKeyMaterial = profile.isKeyMaterial
  record.isAuxiliary = profile.isAuxiliary
}

function masterText(itemId, field) {
  if (!itemId) return '—'
  const value = itemMasterCard(itemId)[field]
  if (value == null || value === '') return '—'
  return String(value)
}

function assignLineSteps() {
  const stepNoByKey = new Map(form.steps.map((step, index) => [step.key, index + 1]))
  form.lines.forEach((line) => {
    line.stepNo = stepNoByKey.get(line.stepKey) || null
  })
  form.outputs.forEach((row) => {
    row.stepNo = stepNoByKey.get(row.stepKey) || null
    syncOutputAssayScopes(row)
  })
}

function handleSave() {
  try {
    const rangeMsg = firstParamRangeErrorMessage()
    if (rangeMsg) {
      message.warning(rangeMsg)
      return
    }
    syncMainOutput()
    assignLineSteps()
    saveFormula(form, existing?.id)
    message.success('保存成功')
    goBack()
  } catch (error) {
    message.error(error.message || '保存失败')
  }
}

function handleSaveAndPublish() {
  try {
    const rangeMsg = firstParamRangeErrorMessage()
    if (rangeMsg) {
      message.warning(rangeMsg)
      return
    }
    syncMainOutput()
    assignLineSteps()
    const saved = saveFormula(form, existing?.id)
    publishFormula(saved.id)
    message.success('保存并发布成功，当前版本已生效')
    goBack()
  } catch (error) {
    message.error(error.message || '保存并发布失败')
  }
}

function handleSaveAsNew() {
  try {
    const rangeMsg = firstParamRangeErrorMessage()
    if (rangeMsg) {
      message.warning(rangeMsg)
      return
    }
    syncMainOutput()
    assignLineSteps()
    const payload = { ...form, isDefault: false }
    const typedNo = String(payload.formulaNo || '').trim()
    if (!typedNo || typedNo === existing?.formulaNo) payload.formulaNo = ''
    const sourceName = existing?.name?.trim()
    if (sourceName && String(payload.name || '').trim() === sourceName) {
      payload.name = `${sourceName} 副本`
    }
    const created = saveFormula(payload)
    message.success(`已另存为新配方 ${created.formulaNo}，待发布。原配方未改动`)
    goBack()
  } catch (error) {
    message.error(error.message || '保存失败')
  }
}
</script>

<style scoped>
.modal-basic-card {
  margin-bottom: 0;
  padding: 12px 16px;
  background: #fff;
  border: 1px solid #e5e6eb;
  border-radius: 8px;
}
.section-title,
.block-head {
  margin-bottom: 8px;
  font-size: 14px;
  font-weight: 600;
}
.block {
  margin-bottom: 0;
  padding: 12px 16px;
  background: #fff;
  border: 1px solid #e5e6eb;
  border-radius: 8px;
}
.block-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
}
.block-hint {
  margin: 0 0 10px;
  font-size: 12px;
  line-height: 20px;
  color: #86909c;
}
.tip-icon {
  margin-left: 4px;
  color: #86909c;
  cursor: help;
}
.page-hint {
  margin: 0;
  padding: 8px 12px;
  font-size: 13px;
  line-height: 22px;
  color: #4e5969;
  background: #f7f8fa;
  border-radius: 8px;
}
.readonly-value {
  display: inline-block;
  min-height: 32px;
  line-height: 32px;
  color: #1f2329;
}
.product-info-box {
  width: 100%;
  margin: 4px 0 8px;
  padding: 10px 12px;
  background: #e7f2f0;
  border: 1px solid #a9c6c2;
  border-radius: 6px;
  box-sizing: border-box;
}
.info-grid-row {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 8px 12px;
  margin-bottom: 8px;
}
.info-grid-cell,
.info-row {
  display: flex;
  align-items: baseline;
  gap: 8px;
  min-width: 0;
  line-height: 22px;
  font-size: 13px;
}
.info-label {
  flex: 0 0 auto;
  color: rgba(0, 0, 0, 0.45);
  white-space: nowrap;
}
.info-value {
  flex: 1;
  min-width: 0;
  color: rgba(0, 0, 0, 0.88);
  word-break: break-all;
}
.ratio-bar {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 8px;
  font-size: 13px;
  color: #1f2329;
}
.muted {
  color: #86909c;
}

.ratio-note {
  color: #4e5969;
}
.ratio-warn {
  color: #d4380d;
}
.ratio-theoretical-sum {
  margin-left: auto;
  color: #307068;
  font-weight: 600;
}
.formula-bottom-spacer {
  height: 80px;
}
.col-required-star {
  color: #f5222d;
  margin-right: 2px;
}
.drag-handle {
  cursor: grab;
  color: #86909c;
  font-size: 14px;
}
.drag-handle:active {
  cursor: grabbing;
}
.ant-table-tbody > tr.row-dragging {
  opacity: 0.5;
  background: #f0f7ff;
}
.ant-table-tbody > tr.row-drag-over {
  border-top: 2px solid #307068;
}
.ant-table-tbody > tr.row-drag-over > td {
  border-top-color: transparent;
}
.output-downstream-panel {
  display: flex;
  flex-direction: column;
  align-items: stretch;
  gap: 6px;
  padding: 4px 0;
  max-width: 208px;
}

.output-downstream-panel > .ant-checkbox-wrapper {
  align-self: flex-start;
}

.downstream-formula-select,
.downstream-mode-select {
  width: 100%;
}

.downstream-hint {
  font-size: 12px;
  color: #86909c;
  line-height: 1.4;
}
.output-assay-panel {
  display: flex;
  flex-direction: column;
  align-items: stretch;
  gap: 6px;
  padding: 4px 0;
  max-width: 188px;
}

.output-assay-panel > .ant-checkbox-wrapper {
  align-self: flex-start;
}

.output-assay-gate-select {
  width: 100%;
  max-width: 208px;
}

.output-assay-empty {
  color: #86909c;
  font-size: 12px;
}

.param-num-cell {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.param-num-error {
  font-size: 12px;
  line-height: 16px;
  color: #ff4d4f;
}
</style>
