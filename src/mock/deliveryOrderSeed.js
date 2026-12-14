import dayjs from 'dayjs'
import { mapApplicationToDeliveryOrder } from '@/utils/deliveryOrder'

/** 演示数据：按不含税金额推 13% 含税 */
function withInTaxAmount(line) {
  const ex = Number(line.deliveryAmountExTax) || 0
  if (!ex || line.deliveryAmountInTax != null) return line
  return {
    ...line,
    deliveryAmountInTax: Math.round(ex * 1.13 * 100) / 100,
  }
}

/** 与 processMasterSeed 价档 MOCK 对齐（按库存批次有效含量） */
const PAINT_FLAT_TIERS = [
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
]

const CUSTOM_PAINT_FLAT_TIERS = [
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
]

const PRODUCTS = {
  paint: {
    productId: 'pi-paint',
    productCode: 'FG-PAINT',
    productName: '醇酸面漆',
    specModel: '白漆 固体分 55%',
    unit: 'kg',
    unitPriceExTax: 28.5,
    packagingForm: '200kg铁桶',
    shipWarehouse: '成品漆罐',
    pricingMode: 'flat',
    priceTierId: 'tier-paint-std',
    priceTierName: '固体分标准（~55%）',
    salesFlatPriceTiers: PAINT_FLAT_TIERS,
  },
  customPaint: {
    productId: 'pi-custom-paint',
    productCode: 'FG-PAINT-CUS',
    productName: '客户指定色漆',
    specModel: '定制色 · 固体分 52%',
    unit: 'kg',
    unitPriceExTax: 36,
    packagingForm: '20kg铁桶',
    shipWarehouse: '成品漆罐',
    pricingMode: 'flat',
    priceTierId: 'tier-cus-std',
    priceTierName: '固体分标准（~50%）',
    salesFlatPriceTiers: CUSTOM_PAINT_FLAT_TIERS,
  },
  licarbon: {
    productId: 'pi-licarbon',
    productCode: 'FG-LIC-IND',
    productName: '工业级碳酸锂',
    specModel: '工碳 Li2CO3≥98.5%',
    unit: 'kg',
    unitPriceExTax: 90000,
    packagingForm: '吨袋',
    shipWarehouse: '锂盐成品仓',
    pricingMode: 'content',
    baseContent: 98.5,
    contentStep: 0.1,
    priceStepUp: 200,
    priceStepDown: 200,
  },
  alkyd: {
    productId: 'pi-alkyd-base',
    productCode: 'SF-ALKYD',
    productName: '醇酸树脂液',
    specModel: '固体分 50%',
    unit: 'kg',
    unitPriceExTax: 12.6,
    packagingForm: '散装',
    shipWarehouse: '树脂液罐',
    pricingMode: 'content',
    baseContent: 50,
    contentStep: 1,
    priceStepUp: 0.5,
    priceStepDown: 0.5,
  },
  thinner: {
    productId: 'pi-thinner',
    productCode: 'BP-THINNER',
    productName: '回收稀料',
    specModel: '回收溶剂',
    unit: 'kg',
    unitPriceExTax: 3.5,
    packagingForm: '散装',
    shipWarehouse: '回收稀料罐',
    pricingMode: 'content',
    baseContent: 70,
    contentStep: 1,
    priceStepUp: 0.2,
    priceStepDown: 0.2,
  },
}

function processLine(productKey, partial = {}) {
  const base = PRODUCTS[productKey] || PRODUCTS.paint
  const shipQty = Number(partial.shipQty ?? partial.orderQty) || 0
  const orderQty = Number(partial.orderQty ?? shipQty) || 0
  const unitPrice = Number(partial.unitPriceExTax ?? base.unitPriceExTax) || 0
  const amountEx =
    partial.deliveryAmountExTax != null
      ? Number(partial.deliveryAmountExTax)
      : Math.round(unitPrice * shipQty * 100) / 100
  const priceIn =
    partial.unitPriceInTax != null
      ? Number(partial.unitPriceInTax)
      : Math.round(unitPrice * 1.13 * 10000) / 10000

  return withInTaxAmount({
    ...base,
    id: partial.id,
    salesLineId: partial.salesLineId || partial.id,
    shipQty,
    orderQty,
    unitPriceExTax: unitPrice,
    unitPriceInTax: priceIn,
    deliveryUnitPriceExTax: unitPrice,
    deliveryUnitPriceInTax: priceIn,
    deliveryAmountExTax: amountEx,
    itemWeightKg: 1,
    shipWarehouse: partial.shipWarehouse || base.shipWarehouse,
    packagingForm: partial.packagingForm || base.packagingForm,
    pricingMode: partial.pricingMode || base.pricingMode || 'flat',
    priceTierId: partial.priceTierId ?? base.priceTierId ?? '',
    priceTierName: partial.priceTierName ?? base.priceTierName ?? '',
    salesFlatPriceTiers:
      partial.salesFlatPriceTiers ??
      (Array.isArray(base.salesFlatPriceTiers) ? base.salesFlatPriceTiers : []),
    baseContent: partial.baseContent ?? base.baseContent,
    contentStep: partial.contentStep ?? base.contentStep,
    priceStepUp: partial.priceStepUp ?? base.priceStepUp,
    priceStepDown: partial.priceStepDown ?? base.priceStepDown,
    lineRemark: partial.lineRemark || '',
    lineShipStatus: partial.lineShipStatus || '',
  })
}

function app(partial, salesOrder) {
  const lineItems = (partial.lineItems || []).map((line) => withInTaxAmount(line))
  const shipWeight =
    partial.shipWeight != null
      ? Number(partial.shipWeight)
      : Math.round(lineItems.reduce((s, l) => s + (Number(l.shipQty) || 0), 0) * 100) / 100

  return mapApplicationToDeliveryOrder(
    {
      id: partial.id,
      deliveryCode: partial.deliveryCode,
      createdAt: partial.createdAt || dayjs().format('YYYY-MM-DD HH:mm'),
      creator: partial.creator || salesOrder?.salesperson || 'admin1',
      operator: partial.operator || partial.creator || salesOrder?.salesperson || 'admin1',
      operatedAt: partial.operatedAt || partial.createdAt || dayjs().format('YYYY-MM-DD HH:mm'),
      deliveryDate: partial.deliveryDate,
      status: partial.deliveryStatus || partial.status || '待发货',
      shipmentMethod: partial.shipmentMethod || '送货',
      logisticsNo: partial.logisticsNo || '',
      freightAmount: Number(partial.freightAmount) || 0,
      returnReceipts: Array.isArray(partial.returnReceipts) ? partial.returnReceipts : [],
      operationLogs: Array.isArray(partial.operationLogs) ? partial.operationLogs : [],
      contactPerson: partial.contactPerson || salesOrder?.contactPerson || '',
      contactPhone: partial.contactPhone || salesOrder?.contactPhone || '',
      deliveryAddress: partial.deliveryAddress || '',
      driverName: partial.driverName || '',
      driverPhone: partial.driverPhone || '',
      plateNo: partial.plateNo || '',
      applyOutbound: partial.applyOutbound !== false,
      outboundWarehouse: partial.outboundWarehouse || '成品漆罐',
      remark: partial.remark || '',
      lineItems,
      scatterShipments: [],
      shipWeight,
      shipAttachments: [],
    },
    salesOrder,
  )
}

/** 与需求池流程销售单对齐 */
const soPaintA = {
  id: 'so-proc-pool-1',
  orderNo: 'SO-PROC-POOL-001',
  customerName: '华北涂料经销',
  salesperson: '王芳',
  contactPerson: '刘经理',
  contactPhone: '13710001001',
}
const soPaintB = {
  id: 'so-proc-pool-2',
  orderNo: 'SO-PROC-POOL-002',
  customerName: '华东家具涂装',
  salesperson: '李强',
  contactPerson: '周主管',
  contactPhone: '13720002002',
}
const soLicarbon = {
  id: 'so-proc-pool-3',
  orderNo: 'SO-PROC-POOL-003',
  customerName: '锂电材料贸易',
  salesperson: '王芳',
  contactPerson: '陈工',
  contactPhone: '13730003003',
}
const soContent = {
  id: 'so-proc-content-1',
  orderNo: 'SO-PROC-CONTENT-001',
  customerName: '华南溶剂贸易',
  salesperson: '王芳',
  contactPerson: '黄经理',
  contactPhone: '13740004004',
}

/**
 * 发货管理 · 流程型演示数据（覆盖）：
 * - 待发货（未生成出库单，可点「生成出库单」）
 * - 待出库（已关联销售出库单）
 * - 已发货 / 已收货
 * - 送货 / 自提 / 物流
 * - 涂料整批 / 多行 / 工碳含量计价
 */
export function buildDeliveryOrderSeed() {
  const d = (offset, time = '10:00') => dayjs().subtract(offset, 'day').format(`YYYY-MM-DD ${time}`)
  const dateOnly = (offset) => dayjs().subtract(offset, 'day').format('YYYY-MM-DD')
  const future = (offset) => dayjs().add(offset, 'day').format('YYYY-MM-DD')

  return [
    // —— 待出库 · 送货（关联 ob-demo-sales-pending）——
    app(
      {
        id: 'do-proc-ob-pending-1',
        deliveryCode: 'SH-PROC-OB-001',
        createdAt: d(2, '09:30'),
        deliveryDate: future(1),
        shipmentMethod: '送货',
        outboundWarehouse: '成品漆罐',
        deliveryAddress: '天津市滨海新区化工大道 88 号',
        driverName: '赵师傅',
        driverPhone: '13611110001',
        plateNo: '津A66888',
        freightAmount: 480,
        remark: '流程演示：已生成销售出库单（待出库）',
        operationLogs: [
          {
            id: 'dol-proc-ob-1',
            action: '创建发货单',
            operator: '王芳',
            operatedAt: d(2, '09:30:00'),
            remark: '醇酸面漆首批发运',
          },
        ],
        lineItems: [
          processLine('paint', {
            id: 'dl-proc-ob-1',
            salesLineId: 'line-proc-pool-1a',
            shipQty: 1000,
            orderQty: 5000,
            lineRemark: '首批 1 吨 · 待出库',
          }),
        ],
      },
      soPaintA,
    ),

    // —— 已发货 · 物流（关联已出库销售出库单）——
    app(
      {
        id: 'do-proc-shipped-1',
        deliveryCode: 'SH-PROC-SHIP-001',
        createdAt: d(5, '11:20'),
        deliveryDate: dateOnly(3),
        shipmentMethod: '物流',
        logisticsNo: 'SF2026PROC88001',
        outboundWarehouse: '成品漆罐',
        deliveryAddress: '苏州市吴中区涂装产业园 12 栋',
        freightAmount: 620,
        deliveryStatus: '已发货',
        remark: '流程演示：关联出库单已出库 → 发货状态=已发货',
        operationLogs: [
          {
            id: 'dol-proc-ship-1',
            action: '创建发货单',
            operator: '李强',
            operatedAt: d(5, '11:20:00'),
            remark: '加急发运',
          },
          {
            id: 'dol-proc-ship-2',
            action: '确认出库',
            operator: '储运班长',
            operatedAt: d(3, '15:10:00'),
            remark: '出库完成',
          },
        ],
        lineItems: [
          processLine('paint', {
            id: 'dl-proc-ship-1',
            salesLineId: 'line-proc-pool-2a',
            shipQty: 800,
            orderQty: 2800,
            packagingForm: '200kg铁桶',
            lineRemark: '已出库 800kg',
            lineShipStatus: '部分发货',
          }),
        ],
      },
      soPaintB,
    ),

    // —— 已收货 · 自提（回货单）——
    app(
      {
        id: 'do-proc-received-1',
        deliveryCode: 'SH-PROC-RCV-001',
        createdAt: d(8, '14:00'),
        deliveryDate: dateOnly(6),
        shipmentMethod: '自提',
        outboundWarehouse: '成品漆罐',
        contactPerson: '客户自提·张仓管',
        contactPhone: '13888880001',
        deliveryStatus: '已收货',
        receivedAt: d(5, '16:40'),
        remark: '流程演示：已发货并上传回货单 → 已收货',
        returnReceipts: [
          {
            uid: 'rr-proc-1',
            name: '回货单-华北涂料-面漆.pdf',
            size: '860KB',
            uploadedAt: d(5, '16:40'),
          },
        ],
        operationLogs: [
          {
            id: 'dol-proc-rcv-1',
            action: '上传回货单',
            operator: '王芳',
            operatedAt: d(5, '16:40:00'),
            remark: '回货单-华北涂料-面漆.pdf',
          },
        ],
        lineItems: [
          processLine('paint', {
            id: 'dl-proc-rcv-1',
            salesLineId: 'line-proc-pool-1b',
            shipQty: 600,
            orderQty: 3200,
            packagingForm: '20kg铁桶',
            lineShipStatus: '部分发货',
          }),
        ],
      },
      soPaintA,
    ),

    // —— 待发货 · 送货（可生成出库单）——
    app(
      {
        id: 'do-proc-pending-1',
        deliveryCode: 'SH-PROC-PEND-001',
        createdAt: d(1, '10:15'),
        deliveryDate: future(3),
        shipmentMethod: '送货',
        outboundWarehouse: '成品漆罐',
        deliveryAddress: '石家庄市循环化工园区纬五路 6 号',
        driverName: '钱师傅',
        driverPhone: '13622220002',
        plateNo: '冀A99881',
        remark: '流程演示：尚未生成出库单（待发货，可生成出库单）',
        lineItems: [
          processLine('paint', {
            id: 'dl-proc-pend-1a',
            salesLineId: 'line-proc-pool-1a',
            shipQty: 1200,
            orderQty: 5000,
            lineRemark: '第二批发运申请',
          }),
        ],
      },
      soPaintA,
    ),

    // —— 待发货 · 物流 · 多行（面漆 + 定制色漆）——
    app(
      {
        id: 'do-proc-pending-multi',
        deliveryCode: 'SH-PROC-PEND-002',
        createdAt: d(0, '15:40'),
        deliveryDate: future(5),
        shipmentMethod: '物流',
        logisticsNo: 'YTPROC20261203001',
        outboundWarehouse: '成品漆罐',
        deliveryAddress: '杭州市余杭区涂装智造园 3 号库',
        freightAmount: 880,
        remark: '流程演示：多产品行 · 待发货',
        lineItems: [
          processLine('paint', {
            id: 'dl-proc-multi-1',
            salesLineId: 'line-proc-pool-2a',
            shipQty: 400,
            orderQty: 2800,
            packagingForm: '200kg铁桶',
          }),
          processLine('customPaint', {
            id: 'dl-proc-multi-2',
            salesLineId: 'line-proc-custom-1',
            shipQty: 160,
            orderQty: 160,
            packagingForm: '20kg铁桶',
            lineRemark: '客户指定色 · 整批发完',
          }),
        ],
      },
      soPaintB,
    ),

    // —— 待发货 · 自提 · 工碳含量计价 ——
    app(
      {
        id: 'do-proc-pending-lic',
        deliveryCode: 'SH-PROC-LIC-001',
        createdAt: d(0, '11:05'),
        deliveryDate: future(7),
        shipmentMethod: '自提',
        outboundWarehouse: '锂盐成品仓',
        contactPerson: '陈工',
        contactPhone: '13730003003',
        remark: '流程演示：工碳按含量计价 · 待发货',
        lineItems: [
          processLine('licarbon', {
            id: 'dl-proc-lic-1',
            salesLineId: 'line-proc-pool-3b',
            shipQty: 8000,
            orderQty: 16000,
            packagingForm: '吨袋',
            lineRemark: '半车量 8 吨 · 按含量计价',
          }),
        ],
      },
      soLicarbon,
    ),

    // —— 待发货 · 送货 · 工碳整车尾批 ——
    app(
      {
        id: 'do-proc-pending-lic-2',
        deliveryCode: 'SH-PROC-LIC-002',
        createdAt: d(1, '16:20'),
        deliveryDate: future(10),
        shipmentMethod: '送货',
        outboundWarehouse: '锂盐成品仓',
        deliveryAddress: '深圳市坪山区锂电材料产业园 B 区',
        driverName: '孙师傅',
        driverPhone: '13633330003',
        plateNo: '粤B66L88',
        freightAmount: 3200,
        remark: '流程演示：工碳尾批发运 · 待发货',
        lineItems: [
          processLine('licarbon', {
            id: 'dl-proc-lic-2',
            salesLineId: 'line-proc-pool-3a',
            shipQty: 16000,
            orderQty: 32000,
            packagingForm: '吨袋',
            lineRemark: '约半车 16 吨',
          }),
        ],
      },
      soLicarbon,
    ),

    // —— 待发货 · 物流 · 树脂液 + 回收稀料（按含量计价）——
    app(
      {
        id: 'do-proc-pending-content-1',
        deliveryCode: 'SH-PROC-CONTENT-001',
        createdAt: d(0, '14:20'),
        deliveryDate: future(4),
        shipmentMethod: '物流',
        logisticsNo: 'YTPROC20261214001',
        outboundWarehouse: '半成品仓',
        deliveryAddress: '广州市黄埔区精细化工园 12 栋库房',
        freightAmount: 460,
        remark: '流程演示：醇酸树脂液 + 回收稀料按含量计价 · 待发货',
        lineItems: [
          processLine('alkyd', {
            id: 'dl-proc-content-1a',
            salesLineId: 'line-proc-content-alkyd',
            shipQty: 200,
            orderQty: 200,
            packagingForm: '散装',
            shipWarehouse: '树脂液罐',
            lineRemark: '按固体分含量计价 · 现货',
          }),
          processLine('thinner', {
            id: 'dl-proc-content-1b',
            salesLineId: 'line-proc-content-thinner',
            shipQty: 80,
            orderQty: 80,
            packagingForm: '散装',
            shipWarehouse: '回收稀料罐',
            lineRemark: '按溶剂有效含量计价 · 现货',
          }),
        ],
      },
      soContent,
    ),

    // —— 已发货 · 物流 · 树脂液 + 回收稀料（按含量拆批出库，关联已出库销售出库单）——
    app(
      {
        id: 'do-proc-shipped-content-1',
        deliveryCode: 'SH-PROC-CONTENT-DONE-001',
        createdAt: d(1, '10:30'),
        deliveryDate: dateOnly(0),
        shipmentMethod: '物流',
        logisticsNo: 'YTPROC20261214088',
        outboundWarehouse: '半成品仓',
        deliveryAddress: '广州市黄埔区精细化工园 12 栋库房',
        freightAmount: 180,
        deliveryStatus: '已发货',
        remark: '流程演示：醇酸树脂液 + 回收稀料按含量拆批出库 · 已出库',
        operationLogs: [
          {
            id: 'dol-proc-content-done-1',
            action: '创建发货单',
            operator: '王芳',
            operatedAt: d(1, '10:30:00'),
            remark: '小批量含量结算样例',
          },
          {
            id: 'dol-proc-content-done-2',
            action: '确认出库',
            operator: 'admin1',
            operatedAt: d(0, '11:20:00'),
            remark: '按含量拆批出库完成',
          },
        ],
        lineItems: [
          processLine('alkyd', {
            id: 'dl-proc-content-done-1a',
            salesLineId: 'line-proc-content-alkyd',
            shipQty: 10,
            orderQty: 200,
            packagingForm: '散装',
            shipWarehouse: '树脂液罐',
            lineRemark: '按固体分含量拆批 · 已出库 10kg',
            lineShipStatus: '全部发货',
          }),
          processLine('thinner', {
            id: 'dl-proc-content-done-1b',
            salesLineId: 'line-proc-content-thinner',
            shipQty: 10,
            orderQty: 80,
            packagingForm: '散装',
            shipWarehouse: '回收稀料罐',
            lineRemark: '按溶剂含量拆批 · 已出库 10kg',
            lineShipStatus: '全部发货',
          }),
        ],
      },
      soContent,
    ),
  ]
}
