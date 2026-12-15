/**
 * 订单执行跟踪演示：外购/外协销售单 + 对应采购单/外协单
 * 用于明细视图「关联单据」列按 businessType(业务类型) 展示。
 */
import dayjs from 'dayjs'
import { createLineItem, createSalesOrder } from '@/mock/salesOrders'
import { createPurchaseOrder, createPoLineItem } from '@/mock/purchaseOrders'
import { createOutsourcingOrder, createOutsourcingLine } from '@/mock/outsourcingOrders'

/** 演示锚点：同一合同下挂外购单 + 外协单，便于跟踪页合并看 */
export const EXEC_TRACK_DEMO = {
  contractNo: 'HT-EXEC-20261203-01',
  customerName: '执行跟踪演示客户',
  salesperson: '赵六',
  // 外购销售
  buySoId: 'so-exec-track-buy-01',
  buySoNo: 'SO-EXEC-BUY-01',
  buyLineA: 'line-exec-buy-a',
  buyLineB: 'line-exec-buy-b',
  buySkuA: { code: 'CG-EXEC-SEAL-01', name: '机械密封成套', spec: 'φ25', unit: '套' },
  buySkuB: { code: 'CG-EXEC-VFD-01', name: '变频器成套柜', spec: '7.5kW', unit: '台' },
  poAId: 'po-exec-track-001',
  poANo: 'CG-EXEC-20261203-001',
  poBId: 'po-exec-track-002',
  poBNo: 'CG-EXEC-20261203-002',
  // 外协销售
  wxSoId: 'so-exec-track-wx-01',
  wxSoNo: 'SO-EXEC-WX-01',
  wxLineA: 'line-exec-wx-a',
  wxLineB: 'line-exec-wx-b',
  wxSkuA: { code: 'WX-EXEC-IMPELLER-01', name: '叶轮精加工件', spec: 'ISG50', unit: '件' },
  wxSkuB: { code: 'WX-EXEC-SHAFT-01', name: '泵轴精加工件', spec: 'φ25×180', unit: '件' },
  wxAId: 'wx-exec-track-001',
  wxANo: 'WX-EXEC-20261203-001',
  wxBId: 'wx-exec-track-002',
  wxBNo: 'WX-EXEC-20261203-002',
}

const SO_IDS = new Set([EXEC_TRACK_DEMO.buySoId, EXEC_TRACK_DEMO.wxSoId])
const PO_IDS = new Set([EXEC_TRACK_DEMO.poAId, EXEC_TRACK_DEMO.poBId])
const WX_IDS = new Set([EXEC_TRACK_DEMO.wxAId, EXEC_TRACK_DEMO.wxBId])

function stripByIds(list, idSet) {
  return (list || []).filter((row) => !idSet.has(row?.id))
}

function upsertById(list, rows) {
  const map = new Map((list || []).map((r) => [r.id, r]))
  for (const row of rows) {
    map.set(row.id, row)
  }
  // 演示单置顶，其余保持原序
  const demoIds = rows.map((r) => r.id)
  const rest = [...map.values()].filter((r) => !demoIds.includes(r.id))
  return [...rows, ...rest]
}

/** 外购/外协销售订单（已审核进行中，进执行跟踪列表） */
export function createExecTrackingDemoSalesOrders() {
  const now = dayjs()
  const deliveryBuy = now.add(18, 'day').format('YYYY-MM-DD')
  const deliveryWx = now.add(22, 'day').format('YYYY-MM-DD')

  const buyOrder = createSalesOrder({
    id: EXEC_TRACK_DEMO.buySoId,
    orderNo: EXEC_TRACK_DEMO.buySoNo,
    contractNo: EXEC_TRACK_DEMO.contractNo,
    customerName: EXEC_TRACK_DEMO.customerName,
    salesperson: EXEC_TRACK_DEMO.salesperson,
    progressStatus: '进行中',
    businessType: '外购销售',
    documentDate: now.subtract(3, 'day').format('YYYY-MM-DD'),
    createdAt: now.subtract(3, 'day').format('YYYY-MM-DD HH:mm'),
    creator: EXEC_TRACK_DEMO.salesperson,
    approver: 'admin1',
    approvedAt: now.subtract(2, 'day').format('YYYY-MM-DD HH:mm'),
    remark: '执行跟踪演示：外购销售 → 关联采购订单',
    approvalRecords: [
      {
        name: 'admin1',
        role: '销售审核',
        result: '已通过',
        time: now.subtract(2, 'day').format('YYYY-MM-DD HH:mm'),
        opinion: '同意外购',
      },
    ],
    lineItems: [
      createLineItem({
        id: EXEC_TRACK_DEMO.buyLineA,
        productName: EXEC_TRACK_DEMO.buySkuA.name,
        productCode: EXEC_TRACK_DEMO.buySkuA.code,
        specModel: EXEC_TRACK_DEMO.buySkuA.spec,
        material: '碳化硅',
        salesQty: 6,
        unit: EXEC_TRACK_DEMO.buySkuA.unit,
        deliveryDate: deliveryBuy,
        businessType: '外购销售',
        deliveryMode: '整件',
        unitPriceExTax: 860,
        unitPriceInTax: 971.8,
        totalPriceExTax: 5160,
        totalPriceInTax: 5830.8,
      }),
      createLineItem({
        id: EXEC_TRACK_DEMO.buyLineB,
        productName: EXEC_TRACK_DEMO.buySkuB.name,
        productCode: EXEC_TRACK_DEMO.buySkuB.code,
        specModel: EXEC_TRACK_DEMO.buySkuB.spec,
        material: '—',
        salesQty: 2,
        unit: EXEC_TRACK_DEMO.buySkuB.unit,
        deliveryDate: deliveryBuy,
        businessType: '外购销售',
        deliveryMode: '整件',
        unitPriceExTax: 12800,
        unitPriceInTax: 14464,
        totalPriceExTax: 25600,
        totalPriceInTax: 28928,
      }),
    ],
  })

  const wxOrder = createSalesOrder({
    id: EXEC_TRACK_DEMO.wxSoId,
    orderNo: EXEC_TRACK_DEMO.wxSoNo,
    contractNo: EXEC_TRACK_DEMO.contractNo,
    customerName: EXEC_TRACK_DEMO.customerName,
    salesperson: EXEC_TRACK_DEMO.salesperson,
    progressStatus: '进行中',
    businessType: '外协销售',
    documentDate: now.subtract(4, 'day').format('YYYY-MM-DD'),
    createdAt: now.subtract(4, 'day').format('YYYY-MM-DD HH:mm'),
    creator: EXEC_TRACK_DEMO.salesperson,
    approver: 'admin1',
    approvedAt: now.subtract(3, 'day').format('YYYY-MM-DD HH:mm'),
    remark: '执行跟踪演示：外协销售 → 关联外协订单',
    approvalRecords: [
      {
        name: 'admin1',
        role: '销售审核',
        result: '已通过',
        time: now.subtract(3, 'day').format('YYYY-MM-DD HH:mm'),
        opinion: '同意外协',
      },
    ],
    lineItems: [
      createLineItem({
        id: EXEC_TRACK_DEMO.wxLineA,
        productName: EXEC_TRACK_DEMO.wxSkuA.name,
        productCode: EXEC_TRACK_DEMO.wxSkuA.code,
        specModel: EXEC_TRACK_DEMO.wxSkuA.spec,
        material: '不锈钢',
        salesQty: 4,
        unit: EXEC_TRACK_DEMO.wxSkuA.unit,
        deliveryDate: deliveryWx,
        businessType: '外协销售',
        isManualLine: true,
        isOutsourcingLine: true,
        deliveryMode: '整件',
        unitPriceExTax: 420,
        unitPriceInTax: 474.6,
        totalPriceExTax: 1680,
        totalPriceInTax: 1898.4,
      }),
      createLineItem({
        id: EXEC_TRACK_DEMO.wxLineB,
        productName: EXEC_TRACK_DEMO.wxSkuB.name,
        productCode: EXEC_TRACK_DEMO.wxSkuB.code,
        specModel: EXEC_TRACK_DEMO.wxSkuB.spec,
        material: '40Cr',
        salesQty: 4,
        unit: EXEC_TRACK_DEMO.wxSkuB.unit,
        deliveryDate: deliveryWx,
        businessType: '外协销售',
        isManualLine: true,
        isOutsourcingLine: true,
        deliveryMode: '整件',
        unitPriceExTax: 680,
        unitPriceInTax: 768.4,
        totalPriceExTax: 2720,
        totalPriceInTax: 3073.6,
      }),
    ],
  })

  return [buyOrder, wxOrder]
}

/** 与外购销售明细一一对应的采购订单 */
export function createExecTrackingDemoPurchaseOrders() {
  const now = dayjs()
  const delivery = now.add(12, 'day').format('YYYY-MM-DD')
  return [
    createPurchaseOrder({
      id: EXEC_TRACK_DEMO.poAId,
      orderNo: EXEC_TRACK_DEMO.poANo,
      salesOrderNo: EXEC_TRACK_DEMO.buySoNo,
      contractNo: EXEC_TRACK_DEMO.contractNo,
      supplier: '密封件专营供应商',
      status: '进行中',
      orderSource: '外购销售',
      applyType: '销售转采',
      inboundStatus: '待入库',
      deliveryDate: delivery,
      documentDate: now.subtract(2, 'day').format('YYYY-MM-DD'),
      remark: '执行跟踪演示：机械密封成套采购',
      lineItems: [
        createPoLineItem({
          id: 'po-exec-line-a',
          productName: EXEC_TRACK_DEMO.buySkuA.name,
          productCode: EXEC_TRACK_DEMO.buySkuA.code,
          itemName: EXEC_TRACK_DEMO.buySkuA.name,
          itemCode: EXEC_TRACK_DEMO.buySkuA.code,
          specModel: EXEC_TRACK_DEMO.buySkuA.spec,
          material: '碳化硅',
          purchaseQty: 6,
          unit: EXEC_TRACK_DEMO.buySkuA.unit,
          unitPriceExTax: 780,
          salesOrderNo: EXEC_TRACK_DEMO.buySoNo,
          salesLineId: EXEC_TRACK_DEMO.buyLineA,
          deliveryDate: delivery,
          receivingWarehouse: '原材料仓',
        }),
      ],
    }),
    createPurchaseOrder({
      id: EXEC_TRACK_DEMO.poBId,
      orderNo: EXEC_TRACK_DEMO.poBNo,
      salesOrderNo: EXEC_TRACK_DEMO.buySoNo,
      contractNo: EXEC_TRACK_DEMO.contractNo,
      supplier: '电气成套供应商',
      status: '待审核',
      orderSource: '外购销售',
      applyType: '销售转采',
      inboundStatus: '待入库',
      deliveryDate: now.add(15, 'day').format('YYYY-MM-DD'),
      documentDate: now.subtract(1, 'day').format('YYYY-MM-DD'),
      remark: '执行跟踪演示：变频器成套柜采购',
      lineItems: [
        createPoLineItem({
          id: 'po-exec-line-b',
          productName: EXEC_TRACK_DEMO.buySkuB.name,
          productCode: EXEC_TRACK_DEMO.buySkuB.code,
          itemName: EXEC_TRACK_DEMO.buySkuB.name,
          itemCode: EXEC_TRACK_DEMO.buySkuB.code,
          specModel: EXEC_TRACK_DEMO.buySkuB.spec,
          purchaseQty: 2,
          unit: EXEC_TRACK_DEMO.buySkuB.unit,
          unitPriceExTax: 11200,
          salesOrderNo: EXEC_TRACK_DEMO.buySoNo,
          salesLineId: EXEC_TRACK_DEMO.buyLineB,
          deliveryDate: now.add(15, 'day').format('YYYY-MM-DD'),
          receivingWarehouse: '原材料仓',
        }),
      ],
    }),
  ]
}

/** 与外协销售明细一一对应的外协订单 */
export function createExecTrackingDemoOutsourcingOrders() {
  const now = dayjs()
  return [
    createOutsourcingOrder({
      id: EXEC_TRACK_DEMO.wxAId,
      orderNo: EXEC_TRACK_DEMO.wxANo,
      salesOrderNo: EXEC_TRACK_DEMO.wxSoNo,
      salesOrderId: EXEC_TRACK_DEMO.wxSoId,
      contractNo: EXEC_TRACK_DEMO.contractNo,
      supplier: '精工外协厂',
      status: '进行中',
      source: '销售订单',
      sourceOrderNo: EXEC_TRACK_DEMO.wxSoNo,
      planStartDate: now.subtract(1, 'day').format('YYYY-MM-DD'),
      planEndDate: now.add(10, 'day').format('YYYY-MM-DD'),
      planDate: now.add(10, 'day').format('YYYY-MM-DD'),
      remark: '执行跟踪演示：叶轮精加工外协',
      lineItems: [
        createOutsourcingLine({
          id: 'wx-exec-line-a',
          productName: EXEC_TRACK_DEMO.wxSkuA.name,
          productCode: EXEC_TRACK_DEMO.wxSkuA.code,
          itemName: EXEC_TRACK_DEMO.wxSkuA.name,
          itemCode: EXEC_TRACK_DEMO.wxSkuA.code,
          specModel: EXEC_TRACK_DEMO.wxSkuA.spec,
          material: '不锈钢',
          planQty: 4,
          unit: EXEC_TRACK_DEMO.wxSkuA.unit,
          salesLineId: EXEC_TRACK_DEMO.wxLineA,
          unitPriceExTax: 280,
          shipWarehouse: '半成品仓',
        }),
      ],
    }),
    createOutsourcingOrder({
      id: EXEC_TRACK_DEMO.wxBId,
      orderNo: EXEC_TRACK_DEMO.wxBNo,
      salesOrderNo: EXEC_TRACK_DEMO.wxSoNo,
      salesOrderId: EXEC_TRACK_DEMO.wxSoId,
      contractNo: EXEC_TRACK_DEMO.contractNo,
      supplier: '轴类外协厂',
      status: '待审核',
      source: '销售订单',
      sourceOrderNo: EXEC_TRACK_DEMO.wxSoNo,
      planStartDate: now.format('YYYY-MM-DD'),
      planEndDate: now.add(14, 'day').format('YYYY-MM-DD'),
      planDate: now.add(14, 'day').format('YYYY-MM-DD'),
      remark: '执行跟踪演示：泵轴精加工外协',
      lineItems: [
        createOutsourcingLine({
          id: 'wx-exec-line-b',
          productName: EXEC_TRACK_DEMO.wxSkuB.name,
          productCode: EXEC_TRACK_DEMO.wxSkuB.code,
          itemName: EXEC_TRACK_DEMO.wxSkuB.name,
          itemCode: EXEC_TRACK_DEMO.wxSkuB.code,
          specModel: EXEC_TRACK_DEMO.wxSkuB.spec,
          material: '40Cr',
          planQty: 4,
          unit: EXEC_TRACK_DEMO.wxSkuB.unit,
          salesLineId: EXEC_TRACK_DEMO.wxLineB,
          unitPriceExTax: 450,
          shipWarehouse: '半成品仓',
        }),
      ],
    }),
  ]
}

/** 注入/刷新执行跟踪外购外协销售演示单 */
export function ensureExecTrackingDemoSalesOrders(orders = []) {
  const rest = stripByIds(orders, SO_IDS)
  return [...createExecTrackingDemoSalesOrders(), ...rest]
}

/** 注入/刷新对应采购单 */
export function ensureExecTrackingDemoPurchaseOrders(orders = []) {
  return upsertById(stripByIds(orders, PO_IDS), createExecTrackingDemoPurchaseOrders())
}

/** 注入/刷新对应外协单 */
export function ensureExecTrackingDemoOutsourcingOrders(orders = []) {
  return upsertById(stripByIds(orders, WX_IDS), createExecTrackingDemoOutsourcingOrders())
}
