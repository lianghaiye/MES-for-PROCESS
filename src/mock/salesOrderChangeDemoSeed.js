/**
 * 流程 MES · 订单变更演示数据
 * 挂接现有流程销售订单（SO-PROC-*），自包含不读 salesOrderState，避免 store 循环依赖。
 */
import dayjs from 'dayjs'
import {
  PRICE_CHANGE_STATUS,
  normalizePriceChangeRecord,
  snapshotOrderChangeHeader,
} from '@/utils/salesPriceChange'

export const SALES_ORDER_CHANGE_DEMO = {
  pendingId: 'spc-proc-pending-full',
  pendingNo: 'JGBG20261203099',
  pendingOrderId: 'so-proc-pool-1',
  pendingOrderNo: 'SO-PROC-POOL-001',
  approvedId: 'spc-proc-approved-lic',
  approvedNo: 'JGBG20261201001',
  approvedOrderId: 'so-proc-pool-3',
  approvedOrderNo: 'SO-PROC-POOL-003',
  rejectedId: 'spc-proc-rejected-content',
  rejectedNo: 'JGBG20261128002',
  rejectedOrderId: 'so-proc-content-1',
  rejectedOrderNo: 'SO-PROC-CONTENT-001',
}

const IDS = new Set([
  SALES_ORDER_CHANGE_DEMO.pendingId,
  SALES_ORDER_CHANGE_DEMO.approvedId,
  SALES_ORDER_CHANGE_DEMO.rejectedId,
])

function moneyLineChange(partial = {}) {
  const oldQty = Number(partial.oldQty ?? 5000) || 0
  const newQty = Number(partial.newQty ?? oldQty) || 0
  const oldEx = Number(partial.oldUnitPriceExTax ?? 28) || 0
  const newEx = Number(partial.newUnitPriceExTax ?? oldEx) || 0
  const oldTax = Number(partial.oldTaxRate ?? 13) || 0
  const newTax = Number(partial.newTaxRate ?? oldTax) || 0
  const oldIn = Number(partial.oldUnitPriceInTax ?? oldEx * (1 + oldTax / 100)) || 0
  const newIn = Number(partial.newUnitPriceInTax ?? newEx * (1 + newTax / 100)) || 0
  return {
    salesLineId: partial.salesLineId,
    productId: partial.productId || '',
    productCode: partial.productCode || '',
    productName: partial.productName || '',
    specModel: partial.specModel || '',
    unit: partial.unit || 'kg',
    oldUnit: partial.unit || 'kg',
    qty: oldQty,
    oldQty,
    newQty,
    appliedShipQty: Number(partial.appliedShipQty) || 0,
    oldDeliveryDate: partial.oldDeliveryDate || '',
    newDeliveryDate: partial.newDeliveryDate || partial.oldDeliveryDate || '',
    oldTaxRate: oldTax,
    newTaxRate: newTax,
    taxRate: newTax,
    oldCancelled: false,
    cancelled: Boolean(partial.cancelled),
    listUnitPriceExTax: oldEx,
    oldUnitPriceExTax: oldEx,
    oldUnitPriceInTax: oldIn,
    newUnitPriceExTax: newEx,
    newUnitPriceInTax: newIn,
    oldLineDiscountRate: 1,
    newLineDiscountRate: 1,
    pricingMode: partial.pricingMode || 'flat',
    oldPricingMode: partial.pricingMode || 'flat',
    newPricingMode: partial.pricingMode || 'flat',
    ...partial,
  }
}

function headerPaintOld() {
  return snapshotOrderChangeHeader({
    urgency: '正常',
    contractType: '标准合同',
    contractNo: 'HT-PROC-POOL-001',
    orderType: '国内订单',
    customerName: '华北涂料经销',
    contactPerson: '刘经理',
    contactPhone: '13710001001',
    deliveryAddress: '天津市滨海新区化工大道 88 号',
    deliveryMethod: '送货',
    reminderDate: dayjs().add(7, 'day').format('YYYY-MM-DD'),
    salesperson: '王芳',
    remark: '流程需求池演示：同产品两行不同交期，待合并排产',
  })
}

/** 待审：头字段 + 明细数量/交期/税率/取消行（对齐 SO-PROC-POOL-001） */
export function buildProcessPendingFullDiffChange() {
  const headerOld = headerPaintOld()
  const headerNew = {
    ...headerOld,
    urgency: '紧急',
    contractType: '框架合同',
    contractNo: 'HT-PROC-POOL-001-REV',
    orderType: '海外订单',
    customerName: '人纷纷',
    contactPerson: '张三',
    contactPhone: '13800138000',
    deliveryAddress: '济南市历下区变更后路 66 号',
    deliveryMethod: '物流',
    reminderDate: dayjs().add(20, 'day').format('YYYY-MM-DD'),
    salesperson: '李四',
    remark: '流程演示：客户、交期、收货信息与未发货明细一并调整',
  }
  const weekA = dayjs().startOf('isoWeek').add(7, 'day').format('YYYY-MM-DD')
  const weekB = dayjs().startOf('isoWeek').add(14, 'day').format('YYYY-MM-DD')

  return normalizePriceChangeRecord({
    id: SALES_ORDER_CHANGE_DEMO.pendingId,
    changeNo: SALES_ORDER_CHANGE_DEMO.pendingNo,
    salesOrderId: SALES_ORDER_CHANGE_DEMO.pendingOrderId,
    salesOrderNo: SALES_ORDER_CHANGE_DEMO.pendingOrderNo,
    status: PRICE_CHANGE_STATUS.PENDING,
    reasonType: ['交期调整', '客户减量/取消', '原料涨价'],
    reason: '流程演示：设计交期顺延，第二行未发货取消，税率按新政调整。',
    oldCustomerName: headerOld.customerName,
    newCustomerName: headerNew.customerName,
    headerOld,
    headerNew,
    taxModeExcluding: true,
    lines: [
      moneyLineChange({
        salesLineId: 'line-proc-pool-1a',
        productCode: 'FG-PAINT',
        productName: '醇酸面漆',
        unit: 'kg',
        oldQty: 5000,
        newQty: 5800,
        appliedShipQty: 1000,
        oldDeliveryDate: weekA,
        newDeliveryDate: dayjs().add(12, 'day').format('YYYY-MM-DD'),
        oldTaxRate: 13,
        newTaxRate: 9,
        oldUnitPriceExTax: 28,
        newUnitPriceExTax: 28,
      }),
      moneyLineChange({
        salesLineId: 'line-proc-pool-1b',
        productCode: 'FG-PAINT',
        productName: '醇酸面漆',
        unit: 'kg',
        oldQty: 3200,
        newQty: 0,
        appliedShipQty: 0,
        oldDeliveryDate: weekB,
        newDeliveryDate: weekB,
        oldTaxRate: 13,
        newTaxRate: 13,
        oldUnitPriceExTax: 28,
        newUnitPriceExTax: 28,
        cancelled: true,
      }),
    ],
    creator: '王芳',
    createdAt: dayjs().subtract(1, 'day').format('YYYY-MM-DD 10:20'),
    submitter: '王芳',
    submittedAt: dayjs().subtract(1, 'day').format('YYYY-MM-DD 10:20'),
    operationLogs: [
      {
        id: 'doc-log-spc-proc-pending-1',
        operatedAt: dayjs().subtract(1, 'day').format('YYYY-MM-DD 10:20:00'),
        operator: '王芳',
        action: '提交',
        remark: `提交销售订单变更 ${SALES_ORDER_CHANGE_DEMO.pendingNo}`,
      },
    ],
  })
}

/** 已通过：工碳半车量涨价（SO-PROC-POOL-003） */
export function buildProcessApprovedLicChange() {
  const header = snapshotOrderChangeHeader({
    urgency: '正常',
    contractType: '标准合同',
    contractNo: 'HT-PROC-POOL-003',
    orderType: '国内订单',
    customerName: '锂电材料贸易',
    contactPerson: '陈工',
    contactPhone: '13730003003',
    deliveryAddress: '',
    deliveryMethod: '自提',
    reminderDate: dayjs().add(14, 'day').format('YYYY-MM-DD'),
    salesperson: '王芳',
    remark: '流程需求池演示：工碳成品，跨月交期',
  })
  return normalizePriceChangeRecord({
    id: SALES_ORDER_CHANGE_DEMO.approvedId,
    changeNo: SALES_ORDER_CHANGE_DEMO.approvedNo,
    salesOrderId: SALES_ORDER_CHANGE_DEMO.approvedOrderId,
    salesOrderNo: SALES_ORDER_CHANGE_DEMO.approvedOrderNo,
    status: PRICE_CHANGE_STATUS.APPROVED,
    reasonType: '原料涨价',
    reason: '碳酸锂原料上涨，未发货半车量按新基准单价执行。',
    oldCustomerName: header.customerName,
    newCustomerName: header.customerName,
    headerOld: header,
    headerNew: header,
    taxModeExcluding: true,
    lines: [
      moneyLineChange({
        salesLineId: 'line-proc-pool-3b',
        productCode: 'FG-LIC-IND',
        productName: '工业级碳酸锂',
        specModel: '工碳 Li2CO3≥98.5%',
        unit: 'kg',
        oldQty: 16000,
        newQty: 16000,
        appliedShipQty: 8000,
        oldDeliveryDate: dayjs().startOf('isoWeek').add(14, 'day').format('YYYY-MM-DD'),
        newDeliveryDate: dayjs().startOf('isoWeek').add(14, 'day').format('YYYY-MM-DD'),
        oldTaxRate: 13,
        newTaxRate: 13,
        oldUnitPriceExTax: 90000,
        newUnitPriceExTax: 92000,
        pricingMode: 'content',
        baseContent: 98.5,
        contentStep: 0.1,
        priceStepUp: 200,
        priceStepDown: 200,
      }),
    ],
    creator: '王芳',
    createdAt: dayjs().subtract(8, 'day').format('YYYY-MM-DD 11:20'),
    submitter: '王芳',
    submittedAt: dayjs().subtract(8, 'day').format('YYYY-MM-DD 11:20'),
    approver: 'admin1',
    approvedAt: dayjs().subtract(8, 'day').format('YYYY-MM-DD 14:05'),
    opinion: '同意按原料涨价调基准价',
    operationLogs: [
      {
        id: 'doc-log-spc-proc-approved-2',
        operatedAt: dayjs().subtract(8, 'day').format('YYYY-MM-DD 14:05:00'),
        operator: 'admin1',
        action: '审核通过',
        remark: '同意按原料涨价调基准价',
      },
      {
        id: 'doc-log-spc-proc-approved-1',
        operatedAt: dayjs().subtract(8, 'day').format('YYYY-MM-DD 11:20:00'),
        operator: '王芳',
        action: '提交',
        remark: `提交销售订单变更 ${SALES_ORDER_CHANGE_DEMO.approvedNo}`,
      },
    ],
  })
}

/** 已驳回：含量计价单涨价（SO-PROC-CONTENT-001） */
export function buildProcessRejectedContentChange() {
  const header = snapshotOrderChangeHeader({
    urgency: '正常',
    contractType: '标准合同',
    contractNo: 'HT-PROC-CONTENT-001',
    orderType: '国内订单',
    customerName: '华南溶剂贸易',
    contactPerson: '',
    contactPhone: '',
    deliveryAddress: '',
    deliveryMethod: '送货',
    reminderDate: dayjs().add(10, 'day').format('YYYY-MM-DD'),
    salesperson: '王芳',
    remark: '按含量计价演示',
  })
  return normalizePriceChangeRecord({
    id: SALES_ORDER_CHANGE_DEMO.rejectedId,
    changeNo: SALES_ORDER_CHANGE_DEMO.rejectedNo,
    salesOrderId: SALES_ORDER_CHANGE_DEMO.rejectedOrderId,
    salesOrderNo: SALES_ORDER_CHANGE_DEMO.rejectedOrderNo,
    status: PRICE_CHANGE_STATUS.REJECTED,
    reasonType: '价格调整',
    reason: '申请将醇酸树脂液不含税单价上调 15%。',
    oldCustomerName: header.customerName,
    newCustomerName: header.customerName,
    headerOld: header,
    headerNew: header,
    taxModeExcluding: true,
    lines: [
      moneyLineChange({
        salesLineId: 'line-proc-content-1a',
        productCode: 'FG-ALKYD',
        productName: '醇酸树脂液',
        unit: 'kg',
        oldQty: 10000,
        newQty: 10000,
        oldDeliveryDate: dayjs().add(10, 'day').format('YYYY-MM-DD'),
        newDeliveryDate: dayjs().add(10, 'day').format('YYYY-MM-DD'),
        oldTaxRate: 13,
        newTaxRate: 13,
        oldUnitPriceExTax: 12,
        newUnitPriceExTax: 13.8,
        pricingMode: 'content',
      }),
    ],
    creator: '王芳',
    createdAt: dayjs().subtract(5, 'day').format('YYYY-MM-DD 09:40'),
    submitter: '王芳',
    submittedAt: dayjs().subtract(5, 'day').format('YYYY-MM-DD 09:40'),
    approver: 'admin1',
    approvedAt: dayjs().subtract(5, 'day').format('YYYY-MM-DD 10:15'),
    opinion: '加价幅度超出授权，驳回',
    operationLogs: [
      {
        id: 'doc-log-spc-proc-rejected-2',
        operatedAt: dayjs().subtract(5, 'day').format('YYYY-MM-DD 10:15:00'),
        operator: 'admin1',
        action: '审核驳回',
        remark: '加价幅度超出授权，驳回',
      },
      {
        id: 'doc-log-spc-proc-rejected-1',
        operatedAt: dayjs().subtract(5, 'day').format('YYYY-MM-DD 09:40:00'),
        operator: '王芳',
        action: '提交',
        remark: `提交销售订单变更 ${SALES_ORDER_CHANGE_DEMO.rejectedNo}`,
      },
    ],
  })
}

export function buildProcessSalesOrderChangeDemos() {
  return [
    buildProcessPendingFullDiffChange(),
    buildProcessApprovedLicChange(),
    buildProcessRejectedContentChange(),
  ].filter(Boolean)
}

/** 注入/刷新流程变更演示；并剥离旧离散变更种子 */
export function ensureProcessSalesOrderChangeDemos(list = []) {
  const demos = buildProcessSalesOrderChangeDemos()
  const demoIds = new Set(demos.map((r) => r.id))
  const next = (Array.isArray(list) ? list : []).filter((row) => {
    if (demoIds.has(row?.id) || IDS.has(row?.id)) return false
    const id = String(row?.id || '')
    const no = String(row?.salesOrderNo || '')
    if (/^spc-appr-|^spc-seed-1/.test(id)) return false
    if (
      /XSDD202610|1-202605|随货配件|清水离心泵|潜水电泵/.test(`${id} ${no} ${row?.reason || ''}`)
    ) {
      return false
    }
    return true
  })
  return [...demos, ...next]
}
