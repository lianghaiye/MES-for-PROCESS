import dayjs from 'dayjs'
import { createLineItem, createSalesOrder } from '@/mock/salesOrders'

/** 与 store 中 DEMAND_STATUS 对齐（避免与 salesDemandPoolStore 循环依赖） */
const DEMAND_STATUS = {
  OPEN: 'open',
  PARTIAL: 'partial',
  CLOSED: 'closed',
  CANCELLED: 'cancelled',
}

/** 与销售订单、需求池双向关联的流程型演示数据 id 前缀（勿含 seed/demo，避免被销售 store 过滤） */
export const PROC_POOL_ORDER_IDS = [
  'so-proc-pool-1',
  'so-proc-pool-2',
  'so-proc-pool-3',
  'so-proc-content-1',
]

function moneyLine(product, qty, partial = {}) {
  const unitPrice = Number(product.unitPrice) || 100
  const taxRate = 13
  const totalEx = unitPrice * qty
  const totalIn = totalEx * (1 + taxRate / 100)
  return createLineItem({
    productId: product.id,
    productAttr: product.productAttribute || '标准产品',
    productName: product.name,
    productCode: product.code,
    specModel: product.specModel || '',
    category: product.categoryName || '',
    unit: product.inventoryUnit || 'kg',
    businessType: '自产销售',
    stockFulfillmentMode: 'prefer_stock',
    stockTakeQty: 0,
    planProduceQty: qty,
    salesQty: qty,
    taxRate,
    unitPriceExTax: unitPrice,
    unitPriceInTax: Number((unitPrice * (1 + taxRate / 100)).toFixed(2)),
    totalPriceExTax: Number(totalEx.toFixed(2)),
    totalPriceInTax: Number(totalIn.toFixed(2)),
    bomId: '',
    bomName: '',
    bomVersion: '',
    needIndustrialLabel: false,
    ...(product.pricingMode
      ? {
          pricingMode: product.pricingMode,
          priceTierId: product.priceTierId || '',
          priceTierName: product.priceTierName || '',
          salesFlatPriceTiers: Array.isArray(product.salesFlatPriceTiers)
            ? product.salesFlatPriceTiers
            : [],
        }
      : {}),
    ...partial,
  })
}

/**
 * 3 张已审流程型销售单：醇酸面漆 + 工碳，供需求池合并排产演示。
 */
export function buildProcessDemandDemoSalesOrders() {
  const paint = {
    id: 'pi-paint',
    code: 'FG-PAINT',
    name: '醇酸面漆',
    productAttribute: '标准产品',
    specModel: '白漆 固体分 55%',
    categoryName: '面漆',
    inventoryUnit: 'kg',
    unitPrice: 28.5,
    pricingMode: 'flat',
    priceTierId: 'tier-paint-std',
    priceTierName: '固体分标准（~55%）',
    salesFlatPriceTiers: [
      {
        id: 'tier-paint-low',
        name: '固体分偏低（~48%）',
        contentMin: 45,
        contentMax: 50,
        unitPrice: 24,
        isDefault: false,
      },
      {
        id: 'tier-paint-std',
        name: '固体分标准（~55%）',
        contentMin: 50,
        contentMax: 58,
        unitPrice: 28.5,
        isDefault: true,
      },
      {
        id: 'tier-paint-high',
        name: '固体分偏高（~62%）',
        contentMin: 58,
        contentMax: 65,
        unitPrice: 32,
        isDefault: false,
      },
    ],
  }
  const customPaint = {
    id: 'pi-custom-paint',
    code: 'FG-PAINT-CUS',
    name: '客户指定色漆',
    productAttribute: '定制产品',
    specModel: '按色卡定制',
    categoryName: '定制涂料',
    inventoryUnit: 'kg',
    unitPrice: 36,
    pricingMode: 'flat',
    priceTierId: 'tier-cus-std',
    priceTierName: '固体分标准（~50%）',
    salesFlatPriceTiers: [
      {
        id: 'tier-cus-low',
        name: '固体分偏低（~45%）',
        contentMin: 40,
        contentMax: 48,
        unitPrice: 32,
        isDefault: false,
      },
      {
        id: 'tier-cus-std',
        name: '固体分标准（~50%）',
        contentMin: 48,
        contentMax: 55,
        unitPrice: 36,
        isDefault: true,
      },
      {
        id: 'tier-cus-high',
        name: '固体分偏高（~58%）',
        contentMin: 55,
        contentMax: 62,
        unitPrice: 42,
        isDefault: false,
      },
    ],
  }
  const licarbon = {
    id: 'pi-licarbon',
    code: 'FG-LIC-IND',
    name: '工业级碳酸锂',
    productAttribute: '标准产品',
    specModel: '工碳 Li2CO3≥98.5%',
    categoryName: '锂盐成品',
    inventoryUnit: 'kg',
    unitPrice: 90000,
  }

  const weekA = dayjs().startOf('isoWeek').add(7, 'day').format('YYYY-MM-DD')
  const weekB = dayjs().startOf('isoWeek').add(14, 'day').format('YYYY-MM-DD')
  const monthNext = dayjs().add(1, 'month').startOf('month').add(4, 'day').format('YYYY-MM-DD')

  return [
    createSalesOrder({
      id: 'so-proc-pool-1',
      orderNo: 'SO-PROC-POOL-001',
      customerName: '华北涂料经销',
      region: '华北',
      salesperson: '王芳',
      progressStatus: '进行中',
      businessType: '自产销售',
      documentDate: dayjs().subtract(3, 'day').format('YYYY-MM-DD'),
      createdAt: dayjs().subtract(3, 'day').format('YYYY-MM-DD HH:mm'),
      creator: '王芳',
      approver: 'admin1',
      approvedAt: dayjs().subtract(2, 'day').format('YYYY-MM-DD HH:mm'),
      urgency: '正常',
      remark: '流程需求池演示：同产品两行不同交期，待合并排产',
      contactPerson: '刘经理',
      contactPhone: '13710001001',
      approvalRecords: [
        {
          name: 'admin1',
          role: '销售审核',
          result: '已通过',
          time: dayjs().subtract(2, 'day').format('YYYY-MM-DD HH:mm'),
          opinion: '已进入需求池，由计划合并排产',
        },
      ],
      deliveryApplications: [
        {
          id: 'do-proc-ob-pending-1',
          deliveryCode: 'SH-PROC-OB-001',
          createdAt: dayjs().subtract(2, 'day').format('YYYY-MM-DD 09:30'),
          deliveryDate: dayjs().add(1, 'day').format('YYYY-MM-DD'),
          shipmentMethod: '送货',
          outboundWarehouse: '成品漆罐',
          deliveryAddress: '天津市滨海新区化工大道 88 号',
          status: '已提交',
          remark: '首批 1 吨 · 待出库',
          totalShipQty: 1000,
          lineItems: [
            {
              id: 'dl-proc-ob-1',
              salesLineId: 'line-proc-pool-1a',
              productName: '醇酸面漆',
              productCode: 'FG-PAINT',
              unit: 'kg',
              shipQty: 1000,
              orderQty: 5000,
            },
          ],
          scatterShipments: [],
        },
        {
          id: 'do-proc-pending-1',
          deliveryCode: 'SH-PROC-PEND-001',
          createdAt: dayjs().subtract(1, 'day').format('YYYY-MM-DD 10:15'),
          deliveryDate: dayjs().add(3, 'day').format('YYYY-MM-DD'),
          shipmentMethod: '送货',
          outboundWarehouse: '成品漆罐',
          status: '已提交',
          remark: '第二批发运申请 · 待发货',
          totalShipQty: 1200,
          lineItems: [
            {
              id: 'dl-proc-pend-1a',
              salesLineId: 'line-proc-pool-1a',
              productName: '醇酸面漆',
              productCode: 'FG-PAINT',
              unit: 'kg',
              shipQty: 1200,
              orderQty: 5000,
            },
          ],
          scatterShipments: [],
        },
      ],
      lineItems: [
        moneyLine(paint, 5000, {
          id: 'line-proc-pool-1a',
          deliveryDate: weekA,
          planProduceQty: 5000,
          stockTakeQty: 0,
          lineRemark: '本周交期 · 整批进池',
        }),
        moneyLine(paint, 3200, {
          id: 'line-proc-pool-1b',
          deliveryDate: weekB,
          planProduceQty: 3200,
          stockTakeQty: 0,
          lineRemark: '下周交期 · 整批进池',
        }),
      ],
    }),
    createSalesOrder({
      id: 'so-proc-pool-2',
      orderNo: 'SO-PROC-POOL-002',
      customerName: '华东家具涂装',
      region: '华东',
      salesperson: '李强',
      progressStatus: '进行中',
      businessType: '自产销售',
      documentDate: dayjs().subtract(5, 'day').format('YYYY-MM-DD'),
      createdAt: dayjs().subtract(5, 'day').format('YYYY-MM-DD HH:mm'),
      creator: '李强',
      approver: 'admin1',
      approvedAt: dayjs().subtract(4, 'day').format('YYYY-MM-DD HH:mm'),
      urgency: '加急',
      remark: '流程需求池演示：部分已纳入生产计划，剩余可再合并',
      contactPerson: '周主管',
      contactPhone: '13720002002',
      approvalRecords: [
        {
          name: 'admin1',
          role: '销售审核',
          result: '已通过',
          time: dayjs().subtract(4, 'day').format('YYYY-MM-DD HH:mm'),
          opinion: '已进入需求池，由计划合并排产',
        },
      ],
      deliveryApplications: [
        {
          id: 'do-proc-shipped-1',
          deliveryCode: 'SH-PROC-SHIP-001',
          createdAt: dayjs().subtract(5, 'day').format('YYYY-MM-DD 11:20'),
          deliveryDate: dayjs().subtract(3, 'day').format('YYYY-MM-DD'),
          shipmentMethod: '物流',
          logisticsNo: 'SF2026PROC88001',
          outboundWarehouse: '成品漆罐',
          status: '已发货',
          remark: '已出库 800kg',
          totalShipQty: 800,
          actualShipQty: 800,
          lineItems: [
            {
              id: 'dl-proc-ship-1',
              salesLineId: 'line-proc-pool-2a',
              productName: '醇酸面漆',
              productCode: 'FG-PAINT',
              unit: 'kg',
              shipQty: 800,
              orderQty: 2800,
              actualShipQty: 800,
            },
          ],
          scatterShipments: [],
        },
      ],
      lineItems: [
        moneyLine(paint, 2800, {
          id: 'line-proc-pool-2a',
          deliveryDate: weekA,
          planProduceQty: 2800,
          stockTakeQty: 0,
          lineRemark: '已部分纳入 PP-SEED-PAINT-11',
        }),
        moneyLine(customPaint, 160, {
          id: 'line-proc-custom-1',
          deliveryDate: weekA,
          planProduceQty: 160,
          stockTakeQty: 0,
          lineRemark: '客户指定色 · 整批',
        }),
      ],
    }),
    createSalesOrder({
      id: 'so-proc-pool-3',
      orderNo: 'SO-PROC-POOL-003',
      customerName: '锂电材料贸易',
      region: '华南',
      salesperson: '王芳',
      progressStatus: '进行中',
      businessType: '自产销售',
      documentDate: dayjs().subtract(1, 'day').format('YYYY-MM-DD'),
      createdAt: dayjs().subtract(1, 'day').format('YYYY-MM-DD HH:mm'),
      creator: '王芳',
      approver: 'admin1',
      approvedAt: dayjs().subtract(1, 'day').format('YYYY-MM-DD 16:20'),
      urgency: '正常',
      remark: '流程需求池演示：工碳成品，跨月交期',
      contactPerson: '陈工',
      contactPhone: '13730003003',
      approvalRecords: [
        {
          name: 'admin1',
          role: '销售审核',
          result: '已通过',
          time: dayjs().subtract(1, 'day').format('YYYY-MM-DD 16:20'),
          opinion: '已进入需求池，由计划合并排产',
        },
      ],
      deliveryApplications: [
        {
          id: 'do-proc-pending-lic',
          deliveryCode: 'SH-PROC-LIC-001',
          createdAt: dayjs().format('YYYY-MM-DD 11:05'),
          deliveryDate: dayjs().add(7, 'day').format('YYYY-MM-DD'),
          shipmentMethod: '自提',
          outboundWarehouse: '锂盐成品仓',
          status: '已提交',
          remark: '半车量 8 吨 · 待发货',
          totalShipQty: 8000,
          lineItems: [
            {
              id: 'dl-proc-lic-1',
              salesLineId: 'line-proc-pool-3b',
              productName: '工业级碳酸锂',
              productCode: 'FG-LIC-IND',
              unit: 'kg',
              shipQty: 8000,
              orderQty: 16000,
              pricingMode: 'content',
            },
          ],
          scatterShipments: [],
        },
      ],
      lineItems: [
        moneyLine(licarbon, 32000, {
          id: 'line-proc-pool-3a',
          deliveryDate: monthNext,
          planProduceQty: 32000,
          stockTakeQty: 0,
          pricingMode: 'content',
          baseContent: 98.5,
          contentStep: 0.1,
          priceStepUp: 200,
          priceStepDown: 200,
          lineRemark: '约一车 32 吨工碳 · 按含量计价',
        }),
        moneyLine(licarbon, 16000, {
          id: 'line-proc-pool-3b',
          deliveryDate: weekB,
          planProduceQty: 16000,
          stockTakeQty: 0,
          pricingMode: 'content',
          baseContent: 98.5,
          contentStep: 0.1,
          priceStepUp: 200,
          priceStepDown: 200,
          lineRemark: '半车量 · 未纳入 · 按含量计价',
        }),
      ],
    }),
    // —— 按含量计价演示：醇酸树脂液 + 回收稀料 ——
    createSalesOrder({
      id: 'so-proc-content-1',
      orderNo: 'SO-PROC-CONTENT-001',
      customerName: '华南溶剂贸易',
      region: '华南',
      salesperson: '王芳',
      progressStatus: '进行中',
      businessType: '自产销售',
      documentDate: dayjs().subtract(2, 'day').format('YYYY-MM-DD'),
      createdAt: dayjs().subtract(2, 'day').format('YYYY-MM-DD HH:mm'),
      creator: '王芳',
      approver: 'admin1',
      approvedAt: dayjs().subtract(1, 'day').format('YYYY-MM-DD HH:mm'),
      urgency: '正常',
      remark: '流程演示：中间体/回收料按含量计价 · 待发货',
      contactPerson: '黄经理',
      contactPhone: '13740004004',
      approvalRecords: [
        {
          name: 'admin1',
          role: '销售审核',
          result: '已通过',
          time: dayjs().subtract(1, 'day').format('YYYY-MM-DD HH:mm'),
          opinion: '按含量计价，发货按批次实测含量结算',
        },
      ],
      deliveryApplications: [
        {
          id: 'do-proc-pending-content-1',
          deliveryCode: 'SH-PROC-CONTENT-001',
          createdAt: dayjs().format('YYYY-MM-DD 14:20'),
          deliveryDate: dayjs().add(4, 'day').format('YYYY-MM-DD'),
          shipmentMethod: '物流',
          logisticsNo: 'YTPROC20261214001',
          outboundWarehouse: '半成品仓',
          status: '已提交',
          remark: '树脂液 + 回收稀料 · 待发货',
          totalShipQty: 280,
          freightAmount: 460,
          lineItems: [
            {
              id: 'dl-proc-content-1a',
              salesLineId: 'line-proc-content-alkyd',
              productName: '醇酸树脂液',
              productCode: 'SF-ALKYD',
              unit: 'kg',
              shipQty: 200,
              orderQty: 200,
              pricingMode: 'content',
            },
            {
              id: 'dl-proc-content-1b',
              salesLineId: 'line-proc-content-thinner',
              productName: '回收稀料',
              productCode: 'BP-THINNER',
              unit: 'kg',
              shipQty: 80,
              orderQty: 80,
              pricingMode: 'content',
            },
          ],
          scatterShipments: [],
        },
        {
          id: 'do-proc-shipped-content-1',
          deliveryCode: 'SH-PROC-CONTENT-DONE-001',
          createdAt: dayjs().subtract(1, 'day').format('YYYY-MM-DD 10:30'),
          deliveryDate: dayjs().format('YYYY-MM-DD'),
          shipmentMethod: '物流',
          logisticsNo: 'YTPROC20261214088',
          outboundWarehouse: '半成品仓',
          status: '已发货',
          remark: '树脂液 + 回收稀料 · 按含量拆批已出库（各 10kg）',
          totalShipQty: 20,
          freightAmount: 180,
          lineItems: [
            {
              id: 'dl-proc-content-done-1a',
              salesLineId: 'line-proc-content-alkyd',
              productName: '醇酸树脂液',
              productCode: 'SF-ALKYD',
              unit: 'kg',
              shipQty: 10,
              orderQty: 200,
              pricingMode: 'content',
              lineShipStatus: '全部发货',
            },
            {
              id: 'dl-proc-content-done-1b',
              salesLineId: 'line-proc-content-thinner',
              productName: '回收稀料',
              productCode: 'BP-THINNER',
              unit: 'kg',
              shipQty: 10,
              orderQty: 80,
              pricingMode: 'content',
              lineShipStatus: '全部发货',
            },
          ],
          scatterShipments: [],
        },
      ],
      lineItems: [
        moneyLine(
          {
            id: 'pi-alkyd-base',
            code: 'SF-ALKYD',
            name: '醇酸树脂液',
            productAttribute: '标准产品',
            specModel: '固体分 50%',
            categoryName: '树脂中间体',
            inventoryUnit: 'kg',
            unitPrice: 12.6,
            pricingMode: 'content',
          },
          200,
          {
            id: 'line-proc-content-alkyd',
            deliveryDate: weekA,
            planProduceQty: 0,
            stockTakeQty: 200,
            stockFulfillmentMode: 'prefer_stock',
            pricingMode: 'content',
            baseContent: 50,
            contentStep: 1,
            priceStepUp: 0.5,
            priceStepDown: 0.5,
            packagingForm: '散装',
            packSpecName: '散装',
            lineRemark: '按固体分含量计价 · 现货出库',
          },
        ),
        moneyLine(
          {
            id: 'pi-thinner',
            code: 'BP-THINNER',
            name: '回收稀料',
            productAttribute: '标准产品',
            specModel: '回收溶剂',
            categoryName: '回收溶剂',
            inventoryUnit: 'kg',
            unitPrice: 3.5,
            pricingMode: 'content',
          },
          80,
          {
            id: 'line-proc-content-thinner',
            deliveryDate: weekA,
            planProduceQty: 0,
            stockTakeQty: 80,
            stockFulfillmentMode: 'prefer_stock',
            pricingMode: 'content',
            baseContent: 70,
            contentStep: 1,
            priceStepUp: 0.2,
            priceStepDown: 0.2,
            packagingForm: '散装',
            packSpecName: '散装',
            lineRemark: '按溶剂有效含量计价 · 现货出库',
          },
        ),
      ],
    }),
  ]
}

/**
 * 与上面销售单行一一对应的需求池行（含未纳入 / 部分纳入）。
 */
export function buildProcessDemandPoolRows() {
  const now = dayjs().format('YYYY-MM-DD HH:mm')
  const weekA = dayjs().startOf('isoWeek').add(7, 'day').format('YYYY-MM-DD')
  const weekB = dayjs().startOf('isoWeek').add(14, 'day').format('YYYY-MM-DD')
  const monthNext = dayjs().add(1, 'month').startOf('month').add(4, 'day').format('YYYY-MM-DD')

  return [
    {
      id: 'sd-proc-pool-1a',
      salesOrderId: 'so-proc-pool-1',
      salesOrderNo: 'SO-PROC-POOL-001',
      salesLineId: 'line-proc-pool-1a',
      productId: 'pi-paint',
      productCode: 'FG-PAINT',
      productName: '醇酸面漆',
      itemId: 'pi-paint',
      qty: 5000,
      allocatedQty: 0,
      remainingQty: 5000,
      deliveryDate: weekA,
      unit: 'kg',
      status: DEMAND_STATUS.OPEN,
      planLinks: [],
      createdAt: dayjs().subtract(2, 'day').format('YYYY-MM-DD HH:mm'),
      updatedAt: now,
      createdBy: 'admin1',
    },
    {
      id: 'sd-proc-pool-1b',
      salesOrderId: 'so-proc-pool-1',
      salesOrderNo: 'SO-PROC-POOL-001',
      salesLineId: 'line-proc-pool-1b',
      productId: 'pi-paint',
      productCode: 'FG-PAINT',
      productName: '醇酸面漆',
      itemId: 'pi-paint',
      qty: 3200,
      allocatedQty: 0,
      remainingQty: 3200,
      deliveryDate: weekB,
      unit: 'kg',
      status: DEMAND_STATUS.OPEN,
      planLinks: [],
      createdAt: dayjs().subtract(2, 'day').format('YYYY-MM-DD HH:mm'),
      updatedAt: now,
      createdBy: 'admin1',
    },
    {
      id: 'sd-proc-pool-2a',
      salesOrderId: 'so-proc-pool-2',
      salesOrderNo: 'SO-PROC-POOL-002',
      salesLineId: 'line-proc-pool-2a',
      productId: 'pi-paint',
      productCode: 'FG-PAINT',
      productName: '醇酸面漆',
      itemId: 'pi-paint',
      qty: 2800,
      allocatedQty: 1200,
      remainingQty: 1600,
      deliveryDate: weekA,
      unit: 'kg',
      status: DEMAND_STATUS.PARTIAL,
      planLinks: [
        {
          feedPlanId: 'fp-seed-paint-month',
          planNo: 'PP-SEED-PAINT-11',
          qty: 1200,
          at: dayjs().subtract(1, 'day').format('YYYY-MM-DD HH:mm'),
        },
      ],
      createdAt: dayjs().subtract(4, 'day').format('YYYY-MM-DD HH:mm'),
      updatedAt: now,
      createdBy: 'admin1',
    },
    {
      id: 'sd-proc-pool-3a',
      salesOrderId: 'so-proc-pool-3',
      salesOrderNo: 'SO-PROC-POOL-003',
      salesLineId: 'line-proc-pool-3a',
      productId: 'pi-licarbon',
      productCode: 'FG-LIC-IND',
      productName: '工业级碳酸锂',
      itemId: 'pi-licarbon',
      qty: 32000,
      allocatedQty: 0,
      remainingQty: 32000,
      deliveryDate: monthNext,
      unit: 'kg',
      status: DEMAND_STATUS.OPEN,
      planLinks: [],
      createdAt: dayjs().subtract(1, 'day').format('YYYY-MM-DD 16:30'),
      updatedAt: now,
      createdBy: 'admin1',
    },
    {
      id: 'sd-proc-pool-3b',
      salesOrderId: 'so-proc-pool-3',
      salesOrderNo: 'SO-PROC-POOL-003',
      salesLineId: 'line-proc-pool-3b',
      productId: 'pi-licarbon',
      productCode: 'FG-LIC-IND',
      productName: '工业级碳酸锂',
      itemId: 'pi-licarbon',
      qty: 16000,
      allocatedQty: 0,
      remainingQty: 16000,
      deliveryDate: weekB,
      unit: 'kg',
      status: DEMAND_STATUS.OPEN,
      planLinks: [],
      createdAt: dayjs().subtract(1, 'day').format('YYYY-MM-DD 16:30'),
      updatedAt: now,
      createdBy: 'admin1',
    },
  ]
}

export function ensureProcessDemandDemoSalesOrders(orders = []) {
  const list = Array.isArray(orders) ? [...orders] : []
  buildProcessDemandDemoSalesOrders().forEach((demo) => {
    const idx = list.findIndex((row) => row.id === demo.id || row.orderNo === demo.orderNo)
    if (idx === -1) list.unshift(demo)
    else list[idx] = { ...list[idx], ...demo, lineItems: demo.lineItems }
  })
  return list
}

export function mergeProcessDemandPoolSeed(existing = []) {
  const next = Array.isArray(existing) ? [...existing] : []
  buildProcessDemandPoolRows().forEach((demo) => {
    const idx = next.findIndex(
      (row) =>
        row.id === demo.id ||
        (row.salesOrderId === demo.salesOrderId && row.salesLineId === demo.salesLineId),
    )
    if (idx === -1) next.unshift(demo)
    else next[idx] = { ...next[idx], ...demo }
  })
  return next
}
