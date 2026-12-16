/**
 * 采购退货单 mock / 筛选
 */
import dayjs from 'dayjs'
import { formatLineBarcodeBatchNo } from '@/utils/outboundIssueLines'

/** 单据状态 */
export const purchaseReturnStatusOptions = ['新建', '进行中', '已完成', '作废']

/** 出库状态 */
export const purchaseReturnOutboundStatusOptions = [
  '待出库',
  '出库中',
  '部分出库',
  '已出库',
  '无需出库',
]

export function createPurchaseReturn(partial = {}) {
  const now = dayjs().format('YYYY-MM-DD HH:mm:ss')
  return {
    id: `prtn-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    returnNo: '',
    purchaseOrderNo: '',
    purchaseOrderId: '',
    supplier: '',
    purchaser: '',
    returnAddress: '',
    remark: '',
    /** 单据状态：新建 | 进行中 | 已完成 | 作废 */
    status: '新建',
    /** 出库状态 */
    outboundStatus: '待出库',
    /** 已入库退货时申请生成退货出库单 */
    applyOutbound: false,
    shipWarehouse: '',
    outboundOrderNo: '',
    outboundOrderId: '',
    /** 按出货仓库拆分的退货出库单 */
    outboundOrders: [],
    lineItems: [],
    creator: 'admin1',
    createdAt: now,
    updater: 'admin1',
    updatedAt: now,
    ...partial,
  }
}

export function createPurchaseReturnOutboundLine(partial = {}) {
  return {
    id: `prtn-out-line-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    returnLineId: '',
    productName: '',
    productCode: '',
    specModel: '',
    material: '',
    applyQty: 0,
    actualQty: 0,
    unit: '',
    ...partial,
  }
}

export function createPurchaseReturnOutboundOrder(partial = {}) {
  const now = dayjs().format('YYYY-MM-DD HH:mm:ss')
  return {
    id: `prtn-out-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    outboundOrderNo: '',
    shipWarehouse: '',
    outboundStatus: '待出库',
    creator: 'admin1',
    createdAt: now,
    confirmer: '',
    confirmedAt: '',
    lineItems: [],
    ...partial,
  }
}

/** 出库信息 Tab：一物料一行 */
export function flattenReturnOutboundLines(row) {
  const orders = row?.outboundOrders || []
  const rows = []
  orders.forEach((order) => {
    const lines = order.lineItems || []
    if (!lines.length) {
      rows.push({
        id: `${order.id}-empty`,
        outboundStatus: order.outboundStatus || '',
        outboundOrderNo: order.outboundOrderNo || '',
        productName: '',
        productCode: '',
        specModel: '',
        material: '',
        applyQty: null,
        actualQty: null,
        barcodeBatchNo: '',
        unit: '',
        confirmedAt: order.confirmedAt || '',
        confirmer: order.confirmer || '',
        createdAt: order.createdAt || '',
        creator: order.creator || '',
        shipWarehouse: order.shipWarehouse || '',
      })
      return
    }
    lines.forEach((line, idx) => {
      rows.push({
        id: line.id || `${order.id}-${idx}`,
        outboundStatus: order.outboundStatus || '',
        outboundOrderNo: order.outboundOrderNo || '',
        productName: line.productName || '',
        productCode: line.productCode || '',
        specModel: line.specModel || '',
        material: line.material || '',
        applyQty: line.applyQty,
        actualQty: line.actualQty,
        barcodeBatchNo: formatLineBarcodeBatchNo(line),
        unit: line.unit || '',
        confirmedAt: order.confirmedAt || '',
        confirmer: order.confirmer || '',
        createdAt: order.createdAt || '',
        creator: order.creator || '',
        shipWarehouse: order.shipWarehouse || '',
      })
    })
  })
  return rows
}

export function deriveHeaderOutboundStatus(outboundOrders = []) {
  if (!outboundOrders.length) return '待出库'
  const statuses = outboundOrders.map((o) => o.outboundStatus || '出库中')
  if (statuses.every((s) => s === '已出库')) return '已出库'
  if (statuses.some((s) => s === '已出库' || s === '部分出库')) return '部分出库'
  // 已生成出库单且尚未实际出库 → 出库中
  return '出库中'
}

export function createPurchaseReturnLine(partial = {}) {
  return {
    id: `prtn-line-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    poLineId: '',
    productName: '',
    productCode: '',
    specModel: '',
    variantSummary: '',
    material: '',
    drawingNo: '',
    purchaseQty: 0,
    purchaseUnit: '',
    receivedQty: 0,
    returnQty: 0,
    unit: '',
    unitOptions: [],
    shipWarehouse: '',
    /** 退货类型：未入库退货 | 已入库退货 */
    returnType: '未入库退货',
    remark: '',
    ...partial,
  }
}

export function calcReturnQtySummary(row) {
  const lines = row?.lineItems || []
  const lineCount = lines.length
  const totalQty = lines.reduce((s, l) => s + (Number(l.returnQty) || 0), 0)
  return { lineCount, totalQty }
}

export function formatReturnQtySummary(row) {
  const { lineCount, totalQty } = calcReturnQtySummary(row)
  const qtyText = Number.isFinite(totalQty) ? String(Number(totalQty.toFixed(4)).toString()) : '0'
  return `${qtyText}/${lineCount}`
}

/** 从流程行业采购订单生成的多明细演示退货单。已有单号不重复插入。 */
export function cloneProcessPurchaseReturns() {
  return [
    createPurchaseReturn({
      id: 'prtn-proc-aux-new',
      returnNo: 'CGTH-261216001',
      purchaseOrderNo: 'CG20261214006',
      purchaseOrderId: 'po-proc-aux-mix',
      supplier: '湖南辅料',
      purchaser: '张三',
      status: '新建',
      outboundStatus: '待出库',
      shipWarehouse: '辅料仓',
      returnAddress: '湖南辅料仓库退回',
      remark: '采购单 CG20261214006 生成，三行已入库退货待出库',
      creator: '张三',
      updater: '张三',
      createdAt: '2026-12-16 10:20:00',
      updatedAt: '2026-12-16 10:20:00',
      lineItems: [
        createPurchaseReturnLine({
          id: 'prtn-proc-aux-new-l1',
          poLineId: 'po-proc-aux-carbon-line',
          productName: '活性炭',
          productCode: 'RM-CARBON',
          specModel: '颗粒炭 8×30',
          purchaseQty: 30,
          purchaseUnit: '袋',
          receivedQty: 30,
          returnQty: 2,
          unit: '袋',
          unitOptions: ['袋'],
          settleUnit: 'kg',
          settleQty: 50,
          shipWarehouse: '辅料仓',
          returnType: '已入库退货',
        }),
        createPurchaseReturnLine({
          id: 'prtn-proc-aux-new-l2',
          poLineId: 'po-proc-aux-defoam-line',
          productName: '消泡剂',
          productCode: 'RM-DEFOAM',
          specModel: '有机硅',
          purchaseQty: 20,
          purchaseUnit: '桶',
          receivedQty: 15,
          returnQty: 1,
          unit: '桶',
          unitOptions: ['桶'],
          settleUnit: 'kg',
          settleQty: 20,
          shipWarehouse: '辅料仓',
          returnType: '已入库退货',
        }),
        createPurchaseReturnLine({
          id: 'prtn-proc-aux-new-l3',
          poLineId: 'po-proc-aux-filter-line',
          productName: '精密滤芯',
          productCode: 'SP-FILTER-20',
          specModel: '20″ 5μm',
          purchaseQty: 10,
          purchaseUnit: '支',
          receivedQty: 10,
          returnQty: 1,
          unit: '支',
          unitOptions: ['支'],
          shipWarehouse: '备件仓',
          returnType: '已入库退货',
        }),
      ],
    }),
    createPurchaseReturn({
      id: 'prtn-proc-aux-progress',
      returnNo: 'CGTH-261215001',
      purchaseOrderNo: 'CG20261214006',
      purchaseOrderId: 'po-proc-aux-mix',
      supplier: '湖南辅料',
      purchaser: '张三',
      status: '进行中',
      outboundStatus: '部分出库',
      shipWarehouse: '辅料仓',
      outboundOrderNo: 'CKTH-261215001',
      outboundOrderId: 'ob-prtn-proc-aux-progress',
      returnAddress: '湖南辅料仓库退回',
      remark: '采购单 CG20261214006 生成，两行已入库退货部分出库',
      creator: '张三',
      updater: '张三',
      createdAt: '2026-12-15 14:10:00',
      updatedAt: '2026-12-15 17:40:00',
      outboundOrders: [
        createPurchaseReturnOutboundOrder({
          id: 'ob-prtn-proc-aux-progress',
          outboundOrderNo: 'CKTH-261215001',
          shipWarehouse: '辅料仓',
          outboundStatus: '部分出库',
          creator: '张三',
          createdAt: '2026-12-15 15:00:00',
          confirmer: '仓管A',
          confirmedAt: '2026-12-15 17:40:00',
          lineItems: [
            createPurchaseReturnOutboundLine({
              id: 'ob-prtn-proc-aux-progress-l1',
              returnLineId: 'prtn-proc-aux-progress-l1',
              productName: '活性炭',
              productCode: 'RM-CARBON',
              specModel: '颗粒炭 8×30',
              applyQty: 3,
              actualQty: 2,
              unit: '袋',
            }),
            createPurchaseReturnOutboundLine({
              id: 'ob-prtn-proc-aux-progress-l2',
              returnLineId: 'prtn-proc-aux-progress-l2',
              productName: '精密滤芯',
              productCode: 'SP-FILTER-20',
              specModel: '20″ 5μm',
              applyQty: 2,
              actualQty: 1,
              unit: '支',
            }),
          ],
        }),
      ],
      lineItems: [
        createPurchaseReturnLine({
          id: 'prtn-proc-aux-progress-l1',
          poLineId: 'po-proc-aux-carbon-line',
          productName: '活性炭',
          productCode: 'RM-CARBON',
          specModel: '颗粒炭 8×30',
          purchaseQty: 30,
          purchaseUnit: '袋',
          receivedQty: 30,
          returnQty: 3,
          unit: '袋',
          unitOptions: ['袋'],
          settleUnit: 'kg',
          settleQty: 75,
          shipWarehouse: '辅料仓',
          returnType: '已入库退货',
        }),
        createPurchaseReturnLine({
          id: 'prtn-proc-aux-progress-l2',
          poLineId: 'po-proc-aux-filter-line',
          productName: '精密滤芯',
          productCode: 'SP-FILTER-20',
          specModel: '20″ 5μm',
          purchaseQty: 10,
          purchaseUnit: '支',
          receivedQty: 10,
          returnQty: 2,
          unit: '支',
          unitOptions: ['支'],
          shipWarehouse: '备件仓',
          returnType: '已入库退货',
        }),
      ],
    }),
    createPurchaseReturn({
      id: 'prtn-proc-aux-done',
      returnNo: 'CGTH-261214001',
      purchaseOrderNo: 'CG20261214006',
      purchaseOrderId: 'po-proc-aux-mix',
      supplier: '湖南辅料',
      purchaser: '张三',
      status: '已完成',
      outboundStatus: '已出库',
      shipWarehouse: '辅料仓',
      outboundOrderNo: 'CKTH-261214001',
      outboundOrderId: 'ob-prtn-proc-aux-done',
      returnAddress: '湖南辅料仓库退回',
      remark: '采购单 CG20261214006 生成，三行已入库退货并完成出库',
      creator: '张三',
      updater: '张三',
      createdAt: '2026-12-14 16:00:00',
      updatedAt: '2026-12-15 11:20:00',
      outboundOrders: [
        createPurchaseReturnOutboundOrder({
          id: 'ob-prtn-proc-aux-done',
          outboundOrderNo: 'CKTH-261214001',
          shipWarehouse: '辅料仓',
          outboundStatus: '已出库',
          outboundDate: '2026-12-15',
          creator: '张三',
          createdAt: '2026-12-14 16:30:00',
          confirmer: '仓管B',
          confirmedAt: '2026-12-15 11:20:00',
          completedAt: '2026-12-15 11:20:00',
          lineItems: [
            createPurchaseReturnOutboundLine({
              id: 'ob-prtn-proc-aux-done-l1',
              returnLineId: 'prtn-proc-aux-done-l1',
              productName: '活性炭',
              productCode: 'RM-CARBON',
              specModel: '颗粒炭 8×30',
              applyQty: 5,
              actualQty: 5,
              unit: '袋',
            }),
            createPurchaseReturnOutboundLine({
              id: 'ob-prtn-proc-aux-done-l2',
              returnLineId: 'prtn-proc-aux-done-l2',
              productName: '消泡剂',
              productCode: 'RM-DEFOAM',
              specModel: '有机硅',
              applyQty: 2,
              actualQty: 2,
              unit: '桶',
            }),
            createPurchaseReturnOutboundLine({
              id: 'ob-prtn-proc-aux-done-l3',
              returnLineId: 'prtn-proc-aux-done-l3',
              productName: '精密滤芯',
              productCode: 'SP-FILTER-20',
              specModel: '20″ 5μm',
              applyQty: 2,
              actualQty: 2,
              unit: '支',
            }),
          ],
        }),
      ],
      lineItems: [
        createPurchaseReturnLine({
          id: 'prtn-proc-aux-done-l1',
          poLineId: 'po-proc-aux-carbon-line',
          productName: '活性炭',
          productCode: 'RM-CARBON',
          specModel: '颗粒炭 8×30',
          purchaseQty: 30,
          purchaseUnit: '袋',
          receivedQty: 30,
          returnQty: 5,
          unit: '袋',
          unitOptions: ['袋'],
          settleUnit: 'kg',
          settleQty: 125,
          shipWarehouse: '辅料仓',
          returnType: '已入库退货',
        }),
        createPurchaseReturnLine({
          id: 'prtn-proc-aux-done-l2',
          poLineId: 'po-proc-aux-defoam-line',
          productName: '消泡剂',
          productCode: 'RM-DEFOAM',
          specModel: '有机硅',
          purchaseQty: 20,
          purchaseUnit: '桶',
          receivedQty: 15,
          returnQty: 2,
          unit: '桶',
          unitOptions: ['桶'],
          settleUnit: 'kg',
          settleQty: 40,
          shipWarehouse: '辅料仓',
          returnType: '已入库退货',
        }),
        createPurchaseReturnLine({
          id: 'prtn-proc-aux-done-l3',
          poLineId: 'po-proc-aux-filter-line',
          productName: '精密滤芯',
          productCode: 'SP-FILTER-20',
          specModel: '20″ 5μm',
          purchaseQty: 10,
          purchaseUnit: '支',
          receivedQty: 10,
          returnQty: 2,
          unit: '支',
          unitOptions: ['支'],
          shipWarehouse: '备件仓',
          returnType: '已入库退货',
        }),
      ],
    }),
    createPurchaseReturn({
      id: 'prtn-proc-aux-uninbound',
      returnNo: 'CGTH-261216002',
      purchaseOrderNo: 'CG20261214006',
      purchaseOrderId: 'po-proc-aux-mix',
      supplier: '湖南辅料',
      purchaser: '李四',
      status: '新建',
      outboundStatus: '无需出库',
      shipWarehouse: '',
      remark: '采购单 CG20261214006 生成，两行未入库退货，确认后无需出库',
      creator: '李四',
      updater: '李四',
      createdAt: '2026-12-16 11:30:00',
      updatedAt: '2026-12-16 11:30:00',
      lineItems: [
        createPurchaseReturnLine({
          id: 'prtn-proc-aux-uninbound-l1',
          poLineId: 'po-proc-aux-defoam-line',
          productName: '消泡剂',
          productCode: 'RM-DEFOAM',
          specModel: '有机硅',
          purchaseQty: 20,
          purchaseUnit: '桶',
          receivedQty: 15,
          returnQty: 2,
          unit: '桶',
          unitOptions: ['桶'],
          settleUnit: 'kg',
          settleQty: 40,
          shipWarehouse: '',
          returnType: '未入库退货',
        }),
        createPurchaseReturnLine({
          id: 'prtn-proc-aux-uninbound-l2',
          poLineId: 'po-proc-aux-desic-line',
          productName: '干燥剂',
          productCode: 'RM-DESIC',
          specModel: '分子筛',
          purchaseQty: 8,
          purchaseUnit: '袋',
          receivedQty: 0,
          returnQty: 3,
          unit: '袋',
          unitOptions: ['袋'],
          shipWarehouse: '',
          returnType: '未入库退货',
        }),
      ],
    }),
  ]
}

/**
 * 单号：CGTH- + 6位年月日(YYMMDD) + 3位流水；流水按月重置
 */
export function generatePurchaseReturnNo(existingList = [], at = dayjs()) {
  const d = dayjs(at)
  const ymd = d.format('YYMMDD')
  const ym = d.format('YYMM')
  let maxSeq = 0
  ;(existingList || []).forEach((row) => {
    const no = String(row?.returnNo || '')
    const m = no.match(/^CGTH-(\d{6})(\d{3})$/)
    if (!m) return
    if (!String(m[1]).startsWith(ym)) return
    maxSeq = Math.max(maxSeq, Number(m[2]) || 0)
  })
  return `CGTH-${ymd}${String(maxSeq + 1).padStart(3, '0')}`
}

export function clonePurchaseReturns() {
  return mockPurchaseReturns.map((row) => ({
    ...row,
    lineItems: (row.lineItems || []).map((l) => ({ ...l })),
    outboundOrders: (row.outboundOrders || []).map((o) => ({
      ...o,
      lineItems: (o.lineItems || []).map((l) => ({ ...l })),
    })),
  }))
}

export function filterPurchaseReturns(list, filters = {}) {
  const status = filters.status
  const returnNo = String(filters.returnNo || '').trim()
  const purchaseOrderNo = String(filters.purchaseOrderNo || '').trim()
  const supplier = filters.supplier
  const shipWarehouse = filters.shipWarehouse
  const outboundStatus = filters.outboundStatus
  const operator = filters.operator
  const range = filters.createdAtRange

  return (list || []).filter((row) => {
    if (status && row.status !== status) return false
    if (returnNo && !String(row.returnNo || '').includes(returnNo)) return false
    if (purchaseOrderNo && !String(row.purchaseOrderNo || '').includes(purchaseOrderNo))
      return false
    if (supplier && row.supplier !== supplier) return false
    if (shipWarehouse) {
      const whs = new Set(
        [
          row.shipWarehouse,
          ...(row.lineItems || []).map((l) => l.shipWarehouse),
          ...(row.outboundOrders || []).map((o) => o.shipWarehouse),
        ].filter(Boolean),
      )
      if (!whs.has(shipWarehouse)) return false
    }
    if (outboundStatus && row.outboundStatus !== outboundStatus) return false
    if (operator) {
      const ops = [row.creator, row.updater, row.purchaser].filter(Boolean)
      if (!ops.includes(operator)) return false
    }
    if (Array.isArray(range) && range.length === 2 && range[0] && range[1]) {
      const start = dayjs(range[0]).startOf('day')
      const end = dayjs(range[1]).endOf('day')
      const created = dayjs(row.createdAt)
      if (!created.isValid() || created.isBefore(start) || created.isAfter(end)) return false
    }
    return true
  })
}

export const mockPurchaseReturns = [
  createPurchaseReturn({
    id: 'prtn-1',
    returnNo: 'CGTH-260807001',
    purchaseOrderNo: 'CG20260802001',
    purchaseOrderId: 'po-4',
    supplier: '采购供应商A',
    purchaser: 'admin1',
    status: '进行中',
    outboundStatus: '待出库',
    shipWarehouse: '原材料仓',
    outboundOrderNo: 'CKTH-260807001',
    outboundOrderId: 'ob-prtn-1',
    returnAddress: '供应商仓库退回',
    createdAt: '2026-08-07 11:00:00',
    updatedAt: '2026-08-07 11:30:00',
    updater: 'admin1',
    outboundOrders: [
      createPurchaseReturnOutboundOrder({
        id: 'ob-prtn-1',
        outboundOrderNo: 'CKTH-260807001',
        shipWarehouse: '原材料仓',
        outboundStatus: '待出库',
        createdAt: '2026-08-07 11:30:00',
        lineItems: [
          createPurchaseReturnOutboundLine({
            returnLineId: 'prtn-1-l1',
            productName: '钢板',
            productCode: 'MAT-PLATE-10',
            specModel: '10mm',
            material: 'Q235B',
            applyQty: 5,
            actualQty: 0,
            unit: '张',
          }),
          createPurchaseReturnOutboundLine({
            returnLineId: 'prtn-1-l2',
            productName: '钢板',
            productCode: 'MAT-PLATE-16',
            specModel: '16mm',
            material: 'Q235B',
            applyQty: 2,
            actualQty: 0,
            unit: '张',
          }),
        ],
      }),
    ],
    lineItems: [
      createPurchaseReturnLine({
        id: 'prtn-1-l1',
        poLineId: 'seed',
        productName: '钢板',
        productCode: 'MAT-PLATE-10',
        specModel: '10mm',
        material: 'Q235B',
        purchaseQty: 50,
        purchaseUnit: '张',
        receivedQty: 20,
        returnQty: 5,
        unit: '张',
        unitOptions: ['张'],
        shipWarehouse: '原材料仓',
        returnType: '已入库退货',
      }),
      createPurchaseReturnLine({
        id: 'prtn-1-l2',
        poLineId: 'seed2',
        productName: '钢板',
        productCode: 'MAT-PLATE-16',
        specModel: '16mm',
        material: 'Q235B',
        purchaseQty: 30,
        purchaseUnit: '张',
        receivedQty: 10,
        returnQty: 2,
        unit: '张',
        unitOptions: ['张'],
        shipWarehouse: '原材料仓',
        returnType: '已入库退货',
      }),
    ],
  }),
  createPurchaseReturn({
    id: 'prtn-2',
    returnNo: 'CGTH-260806001',
    purchaseOrderNo: 'CG20260803001',
    purchaseOrderId: 'po-3',
    supplier: '多功能供应商02',
    purchaser: 'admin1',
    status: '进行中',
    outboundStatus: '部分出库',
    shipWarehouse: '原材料仓',
    outboundOrderNo: 'CKTH-260806-011',
    createdAt: '2026-08-06 09:30:00',
    updatedAt: '2026-08-06 16:20:00',
    lineItems: [
      createPurchaseReturnLine({
        id: 'prtn-2-l1',
        productName: '轴承',
        productCode: 'MAT-BRG-01',
        purchaseQty: 100,
        purchaseUnit: '套',
        receivedQty: 80,
        returnQty: 10,
        unit: '套',
        unitOptions: ['套'],
        shipWarehouse: '原材料仓',
        returnType: '已入库退货',
      }),
    ],
    outboundOrders: [
      createPurchaseReturnOutboundOrder({
        id: 'prtn-2-out-1',
        outboundOrderNo: 'CKTH-260806-011',
        shipWarehouse: '原材料仓',
        outboundStatus: '部分出库',
        creator: 'admin1',
        createdAt: '2026-08-06 10:00:00',
        confirmer: '张三',
        confirmedAt: '2026-08-06 16:20:00',
        lineItems: [
          createPurchaseReturnOutboundLine({
            id: 'prtn-2-out-1-l1',
            returnLineId: 'prtn-2-l1',
            productName: '轴承',
            productCode: 'MAT-BRG-01',
            specModel: '6205',
            material: '轴承钢',
            applyQty: 10,
            actualQty: 6,
            unit: '套',
          }),
        ],
      }),
    ],
  }),
  createPurchaseReturn({
    id: 'prtn-3',
    returnNo: 'CGTH-260805001',
    purchaseOrderNo: 'CG20260728002',
    purchaseOrderId: 'po-6',
    supplier: '标准件供应商',
    purchaser: 'admin1',
    status: '已完成',
    outboundStatus: '已出库',
    shipWarehouse: '原材料仓',
    outboundOrderNo: 'CKTH-260805-008',
    createdAt: '2026-08-05 14:10:00',
    updatedAt: '2026-08-05 18:00:00',
    lineItems: [
      createPurchaseReturnLine({
        id: 'prtn-3-l1',
        productName: '垫片',
        productCode: 'MAT-GASKET-01',
        purchaseQty: 200,
        purchaseUnit: '片',
        receivedQty: 200,
        returnQty: 20,
        unit: '片',
        unitOptions: ['片'],
        shipWarehouse: '原材料仓',
        returnType: '已入库退货',
      }),
    ],
    outboundOrders: [
      createPurchaseReturnOutboundOrder({
        id: 'prtn-3-out-1',
        outboundOrderNo: 'CKTH-260805-008',
        shipWarehouse: '原材料仓',
        outboundStatus: '已出库',
        creator: 'admin1',
        createdAt: '2026-08-05 14:30:00',
        confirmer: '李四',
        confirmedAt: '2026-08-05 18:00:00',
        lineItems: [
          createPurchaseReturnOutboundLine({
            id: 'prtn-3-out-1-l1',
            returnLineId: 'prtn-3-l1',
            productName: '垫片',
            productCode: 'MAT-GASKET-01',
            specModel: 'DN80',
            material: '丁腈橡胶',
            applyQty: 20,
            actualQty: 20,
            unit: '片',
            issuedBatchNo: 'B-260805-008',
            barcodeBatchNo: 'B-260805-008',
          }),
        ],
      }),
    ],
  }),
  /** 多仓库拆单：关联多张退货出库单 */
  createPurchaseReturn({
    id: 'prtn-4',
    returnNo: 'CGTH-260804001',
    purchaseOrderNo: 'CG20260802001',
    purchaseOrderId: 'po-4',
    supplier: '采购供应商A',
    purchaser: 'admin1',
    status: '进行中',
    outboundStatus: '部分出库',
    shipWarehouse: '原材料仓',
    outboundOrderNo: 'CKTH-260804-101,CKTH-260804-102',
    returnAddress: '供应商退货收货点',
    remark: '明细分属原材料仓/半成品仓，已按仓拆成两张出库单',
    createdAt: '2026-08-04 09:20:00',
    updatedAt: '2026-08-04 16:40:00',
    lineItems: [
      createPurchaseReturnLine({
        id: 'prtn-4-l1',
        productName: '钢板',
        productCode: 'MAT-PLATE-10',
        specModel: '10mm',
        material: 'Q235B',
        purchaseQty: 50,
        purchaseUnit: '张',
        receivedQty: 20,
        returnQty: 5,
        unit: '张',
        unitOptions: ['张'],
        shipWarehouse: '原材料仓',
        returnType: '已入库退货',
      }),
      createPurchaseReturnLine({
        id: 'prtn-4-l2',
        productName: '角钢',
        productCode: 'MAT-ANGLE-50',
        specModel: 'L50×5',
        material: 'Q235B',
        purchaseQty: 100,
        purchaseUnit: '根',
        receivedQty: 100,
        returnQty: 8,
        unit: '根',
        unitOptions: ['根'],
        shipWarehouse: '原材料仓',
        returnType: '已入库退货',
      }),
      createPurchaseReturnLine({
        id: 'prtn-4-l3',
        productName: '法兰半成品',
        productCode: 'SEMI-FLG-80',
        specModel: 'DN80',
        material: 'Q235B',
        purchaseQty: 20,
        purchaseUnit: '片',
        receivedQty: 15,
        returnQty: 3,
        unit: '片',
        unitOptions: ['片'],
        shipWarehouse: '半成品仓',
        returnType: '已入库退货',
      }),
      createPurchaseReturnLine({
        id: 'prtn-4-l4',
        productName: '密封组件',
        productCode: 'SEMI-SEAL-80',
        specModel: 'DN80',
        material: '丁腈橡胶',
        purchaseQty: 40,
        purchaseUnit: '套',
        receivedQty: 30,
        returnQty: 4,
        unit: '套',
        unitOptions: ['套'],
        shipWarehouse: '半成品仓',
        returnType: '已入库退货',
      }),
    ],
    outboundOrders: [
      createPurchaseReturnOutboundOrder({
        id: 'prtn-4-out-1',
        outboundOrderNo: 'CKTH-260804-101',
        shipWarehouse: '原材料仓',
        outboundStatus: '已出库',
        creator: 'admin1',
        createdAt: '2026-08-04 10:05:00',
        confirmer: '张三',
        confirmedAt: '2026-08-04 15:20:00',
        lineItems: [
          createPurchaseReturnOutboundLine({
            id: 'prtn-4-out-1-l1',
            returnLineId: 'prtn-4-l1',
            productName: '钢板',
            productCode: 'MAT-PLATE-10',
            specModel: '10mm',
            material: 'Q235B',
            applyQty: 5,
            actualQty: 5,
            unit: '张',
          }),
          createPurchaseReturnOutboundLine({
            id: 'prtn-4-out-1-l2',
            returnLineId: 'prtn-4-l2',
            productName: '角钢',
            productCode: 'MAT-ANGLE-50',
            specModel: 'L50×5',
            material: 'Q235B',
            applyQty: 8,
            actualQty: 8,
            unit: '根',
          }),
        ],
      }),
      createPurchaseReturnOutboundOrder({
        id: 'prtn-4-out-2',
        outboundOrderNo: 'CKTH-260804-102',
        shipWarehouse: '半成品仓',
        outboundStatus: '出库中',
        creator: 'admin1',
        createdAt: '2026-08-04 10:05:00',
        confirmer: '',
        confirmedAt: '',
        lineItems: [
          createPurchaseReturnOutboundLine({
            id: 'prtn-4-out-2-l1',
            returnLineId: 'prtn-4-l3',
            productName: '法兰半成品',
            productCode: 'SEMI-FLG-80',
            specModel: 'DN80',
            material: 'Q235B',
            applyQty: 3,
            actualQty: 0,
            unit: '片',
          }),
          createPurchaseReturnOutboundLine({
            id: 'prtn-4-out-2-l2',
            returnLineId: 'prtn-4-l4',
            productName: '密封组件',
            productCode: 'SEMI-SEAL-80',
            specModel: 'DN80',
            material: '丁腈橡胶',
            applyQty: 4,
            actualQty: 0,
            unit: '套',
          }),
        ],
      }),
    ],
  }),
  createPurchaseReturn({
    id: 'prtn-5',
    returnNo: 'CGTH-261026001',
    purchaseOrderNo: 'CG20260728001',
    purchaseOrderId: 'po-5',
    supplier: '标准件供应商',
    purchaser: 'admin1',
    status: '已完成',
    outboundStatus: '无需出库',
    shipWarehouse: '',
    remark: '货未到仓，确认后扣减采购数量，无需出库',
    createdAt: '2026-10-26 09:10:00',
    updatedAt: '2026-10-26 09:20:00',
    lineItems: [
      createPurchaseReturnLine({
        id: 'prtn-5-l1',
        poLineId: '',
        productName: '标准螺栓组',
        productCode: 'MAT-STD-100',
        specModel: 'M12×40',
        material: '钢',
        purchaseQty: 500,
        purchaseUnit: '件',
        receivedQty: 0,
        returnQty: 20,
        unit: '件',
        unitOptions: ['件'],
        shipWarehouse: '',
        returnType: '未入库退货',
      }),
    ],
  }),
  createPurchaseReturn({
    id: 'prtn-6',
    returnNo: 'CGTH-261026002',
    purchaseOrderNo: 'CG20260728001',
    purchaseOrderId: 'po-5',
    supplier: '标准件供应商',
    purchaser: 'admin1',
    status: '新建',
    outboundStatus: '无需出库',
    shipWarehouse: '',
    remark: '未入库退货，确认后退货完成',
    createdAt: '2026-10-26 10:00:00',
    updatedAt: '2026-10-26 10:00:00',
    lineItems: [
      createPurchaseReturnLine({
        id: 'prtn-6-l1',
        productName: '平垫圈',
        productCode: 'MAT-STD-101',
        specModel: 'M12',
        material: '钢',
        purchaseQty: 500,
        purchaseUnit: '件',
        receivedQty: 0,
        returnQty: 30,
        unit: '件',
        unitOptions: ['件'],
        shipWarehouse: '',
        returnType: '未入库退货',
      }),
    ],
  }),
  // 对账演示：已完成出库退货（已入对账单 PS20261001002，settledSettleQty 占满，追加扫不到）
  createPurchaseReturn({
    id: 'prtn-settle-done',
    returnNo: 'CGTH-260918001',
    purchaseOrderNo: 'CG20260802001',
    purchaseOrderId: 'po-4',
    supplier: '采购供应商A',
    purchaser: 'admin1',
    status: '已完成',
    outboundStatus: '已出库',
    shipWarehouse: '原材料仓',
    outboundOrderNo: 'CKTH-260918001',
    outboundOrderId: 'ob-prtn-settle-done',
    createdAt: '2026-09-18 10:00:00',
    updatedAt: '2026-09-18 16:00:00',
    outboundOrders: [
      createPurchaseReturnOutboundOrder({
        id: 'ob-prtn-settle-done',
        outboundOrderNo: 'CKTH-260918001',
        shipWarehouse: '原材料仓',
        outboundStatus: '已出库',
        outboundDate: '2026-09-18',
        createdAt: '2026-09-18 11:00:00',
        completedAt: '2026-09-18 16:00:00',
        lineItems: [
          createPurchaseReturnOutboundLine({
            returnLineId: 'prtn-settle-done-l1',
            productName: '钢板',
            productCode: 'MAT-PLATE-10',
            specModel: '10mm',
            material: 'Q235B',
            applyQty: 5,
            actualQty: 5,
            unit: '张',
          }),
        ],
      }),
    ],
    lineItems: [
      createPurchaseReturnLine({
        id: 'prtn-settle-done-l1',
        poLineId: 'seed',
        productName: '钢板',
        productCode: 'MAT-PLATE-10',
        specModel: '10mm',
        material: 'Q235B',
        purchaseQty: 50,
        purchaseUnit: '张',
        receivedQty: 20,
        returnQty: 5,
        unit: '张',
        unitOptions: ['张'],
        shipWarehouse: '原材料仓',
        returnType: '已入库退货',
        settledSettleQty: 5,
      }),
    ],
  }),
  // 对账演示：已完成出库退货、尚未入对账（按入库账期 9 月可扫到红冲 −2）
  createPurchaseReturn({
    id: 'prtn-settle-open',
    returnNo: 'CGTH-260925001',
    purchaseOrderNo: 'CG20260804001',
    purchaseOrderId: 'po-1',
    supplier: '多功能供应商01',
    purchaser: 'admin1',
    status: '已完成',
    outboundStatus: '已出库',
    shipWarehouse: '原材料仓',
    outboundOrderNo: 'CKTH-260925001',
    outboundOrderId: 'ob-prtn-settle-open',
    createdAt: '2026-09-25 09:00:00',
    updatedAt: '2026-09-25 15:00:00',
    outboundOrders: [
      createPurchaseReturnOutboundOrder({
        id: 'ob-prtn-settle-open',
        outboundOrderNo: 'CKTH-260925001',
        shipWarehouse: '原材料仓',
        outboundStatus: '已出库',
        outboundDate: '2026-09-25',
        createdAt: '2026-09-25 10:00:00',
        completedAt: '2026-09-25 15:00:00',
        lineItems: [
          createPurchaseReturnOutboundLine({
            returnLineId: 'prtn-settle-open-l1',
            productName: '泵轴套',
            productCode: '010040045',
            applyQty: 2,
            actualQty: 2,
            unit: '件',
          }),
        ],
      }),
    ],
    lineItems: [
      createPurchaseReturnLine({
        id: 'prtn-settle-open-l1',
        productName: '泵轴套',
        productCode: '010040045',
        purchaseQty: 120,
        purchaseUnit: '件',
        receivedQty: 120,
        returnQty: 2,
        unit: '件',
        unitOptions: ['件'],
        shipWarehouse: '原材料仓',
        returnType: '已入库退货',
        settledSettleQty: 0,
      }),
    ],
  }),
]
