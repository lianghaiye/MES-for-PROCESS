/**
 * 采购收货单 mock / 筛选
 */
import dayjs from 'dayjs'

/** 质检状态 */
export const receiptQcStatusOptions = [
  '未质检',
  '质检中',
  '质检通过',
  '部分通过',
  '质检不通过',
  '已终止',
]

/** 入库状态 */
export const receiptInboundStatusOptions = ['待入库', '入库中', '部分入库', '已入库']

/** 单据状态 */
export const receiptDocStatusOptions = ['新建', '进行中', '已完成', '已终结', '作废']

export function createPurchaseReceipt(partial = {}) {
  const now = dayjs().format('YYYY-MM-DD HH:mm:ss')
  return {
    id: `prct-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    receiptNo: '',
    contractNo: '',
    purchaseOrderNo: '',
    purchaseOrderId: '',
    supplier: '',
    purchaser: '',
    qcNo: '',
    qcStatus: '未质检',
    qcResult: '',
    inspector: '',
    inspectedAt: '',
    /** 单据状态：新建 | 进行中 | 已完成 | 已终结 | 作废 */
    receiptStatus: '新建',
    /** 入库状态 */
    inboundStatus: '待入库',
    remark: '',
    lineItems: [],
    creator: 'admin1',
    createdAt: now,
    updater: 'admin1',
    updatedAt: now,
    ...partial,
  }
}

export function calcReceiptQtySummary(receipt) {
  const lines = receipt?.lineItems || []
  const lineCount = lines.length
  const totalQty = lines.reduce((s, l) => s + (Number(l.receiptQty) || 0), 0)
  return { lineCount, totalQty }
}

export function formatReceiptQtySummary(receipt) {
  const { lineCount, totalQty } = calcReceiptQtySummary(receipt)
  const qtyText = Number.isFinite(totalQty) ? String(Number(totalQty.toFixed(4)).toString()) : '0'
  return `${lineCount}行/${qtyText}`
}

export const mockPurchaseReceipts = [
  createPurchaseReceipt({
    id: 'prct-1',
    receiptNo: 'CGSH-260807-017',
    qcNo: 'LLZJ202608070017',
    purchaseOrderNo: 'CG20260803001',
    purchaseOrderId: 'po-3',
    supplier: '多功能供应商02',
    purchaser: 'admin1',
    qcStatus: '质检通过',
    qcResult: '合格',
    receiptStatus: '进行中',
    inboundStatus: '入库中',
    createdAt: '2026-08-07 10:20:00',
    updatedAt: '2026-08-07 14:30:00',
    lineItems: [
      { id: 'prct-1-l1', receiptQty: 50 },
      { id: 'prct-1-l2', receiptQty: 30 },
    ],
  }),
  createPurchaseReceipt({
    id: 'prct-2',
    receiptNo: 'CGSH-260807-016',
    qcNo: 'LLZJ202608260003',
    purchaseOrderNo: 'CG20260802001',
    purchaseOrderId: 'po-4',
    supplier: '多功能供应商01',
    purchaser: 'admin1',
    qcStatus: '质检通过',
    qcResult: '合格',
    inspector: '质检员B',
    inspectedAt: '2026-08-26 11:30',
    receiptStatus: '进行中',
    inboundStatus: '待入库',
    createdAt: '2026-08-07 09:10:00',
    updatedAt: '2026-08-26 11:30:00',
    lineItems: [{ id: 'prct-2-l1', receiptQty: 100 }],
  }),
  createPurchaseReceipt({
    id: 'prct-3',
    receiptNo: 'CGSH-260807-015',
    qcNo: '',
    // 挂进行中采购单：未质检时可直接「入库」（演示操作列：质检 / 入库 / 编辑 / 作废）
    purchaseOrderNo: 'CG20260803001',
    purchaseOrderId: 'po-3',
    supplier: '多功能供应商02',
    purchaser: 'admin1',
    qcStatus: '未质检',
    receiptStatus: '新建',
    inboundStatus: '待入库',
    createdAt: '2026-08-06 16:00:00',
    updatedAt: '2026-08-06 16:00:00',
    lineItems: [
      {
        id: 'prct-3-l1',
        poLineId: '',
        productName: '机械密封件',
        productCode: 'MJ-MF-001',
        itemName: '机械密封件',
        itemCode: 'MJ-MF-001',
        specModel: 'Φ45',
        material: '碳化硅',
        variantSummary: '规格:Φ45',
        unit: '套',
        purchaseQty: 30,
        receiptQty: 20,
        receivingWarehouse: '原材料仓',
        inboundQcRequirement: '全检',
      },
      {
        id: 'prct-3-l2',
        productName: '轴承 6312',
        productCode: 'ZC-6312',
        itemName: '轴承 6312',
        itemCode: 'ZC-6312',
        specModel: '6312-2RS',
        material: 'GCr15',
        variantSummary: '',
        unit: '件',
        purchaseQty: 50,
        receiptQty: 40,
        receivingWarehouse: '原材料仓',
        inboundQcRequirement: '抽检',
      },
      {
        id: 'prct-3-l3',
        productName: '90°弯头',
        productCode: 'MAT-ELB-50',
        itemName: '90°弯头',
        itemCode: 'MAT-ELB-50',
        specModel: 'DN50',
        material: '20#',
        variantSummary: '',
        unit: '只',
        purchaseQty: 60,
        receiptQty: 10,
        receivingWarehouse: '原材料仓',
        inboundQcRequirement: '免检',
      },
    ],
  }),
  createPurchaseReceipt({
    id: 'prct-4',
    receiptNo: 'CGSH-260806-008',
    qcNo: '',
    purchaseOrderNo: 'CG20260804001',
    purchaseOrderId: 'po-1',
    supplier: '采购供应商A',
    purchaser: 'admin1',
    qcStatus: '未质检',
    receiptStatus: '作废',
    inboundStatus: '待入库',
    createdAt: '2026-08-06 11:00:00',
    updatedAt: '2026-08-06 12:00:00',
    updater: 'admin1',
    lineItems: [{ id: 'prct-4-l1', receiptQty: 15 }],
  }),
  createPurchaseReceipt({
    id: 'prct-5',
    receiptNo: 'CGSH-260805-003',
    qcNo: 'RKZJ-260805-003',
    purchaseOrderNo: 'CG20260802001',
    purchaseOrderId: 'po-4',
    supplier: '多功能供应商01',
    purchaser: 'admin1',
    qcStatus: '质检通过',
    qcResult: '合格',
    receiptStatus: '已完成',
    inboundStatus: '已入库',
    createdAt: '2026-08-05 09:00:00',
    updatedAt: '2026-08-05 18:00:00',
    lineItems: [{ id: 'prct-5-l1', receiptQty: 80 }],
  }),
  // —— 与来料质检 mock 任务 sourceDocId 对齐（可入库：挂进行中采购单 po-3）——
  createPurchaseReceipt({
    id: 'prct-mock-sh-1',
    receiptNo: 'CGSH-260820-003',
    qcNo: 'LLZJ202608280001',
    purchaseOrderNo: 'CG20260803001',
    purchaseOrderId: 'po-3',
    supplier: '多功能供应商01',
    purchaser: 'admin1',
    qcStatus: '质检中',
    receiptStatus: '进行中',
    inboundStatus: '待入库',
    createdAt: '2026-08-20 09:00:00',
    updatedAt: '2026-08-28 09:20:00',
    lineItems: [
      {
        id: 'prct-mock-sh-1-l1',
        itemCode: 'MJ-MF-001',
        itemName: '机械密封件',
        productCode: 'MJ-MF-001',
        productName: '机械密封件',
        specModel: 'Φ45',
        material: '碳化硅',
        unit: '套',
        purchaseQty: 30,
        receiptQty: 20,
        receivingWarehouse: '原材料仓',
      },
      {
        id: 'prct-mock-sh-1-l2',
        itemCode: 'ZC-6312',
        itemName: '轴承 6312',
        productCode: 'ZC-6312',
        productName: '轴承 6312',
        specModel: '6312-2RS',
        material: 'GCr15',
        unit: '件',
        purchaseQty: 50,
        receiptQty: 40,
        receivingWarehouse: '原材料仓',
      },
    ],
  }),
  createPurchaseReceipt({
    id: 'prct-mock-sh-2',
    receiptNo: 'CGSH-260819-011',
    qcNo: 'LLZJ202608270002',
    purchaseOrderNo: 'CG20260803001',
    purchaseOrderId: 'po-3',
    supplier: '采购供应商A',
    purchaser: 'admin1',
    qcStatus: '质检中',
    receiptStatus: '进行中',
    inboundStatus: '待入库',
    createdAt: '2026-08-19 10:00:00',
    updatedAt: '2026-08-27 14:10:00',
    lineItems: [
      {
        id: 'prct-mock-sh-2-l1',
        itemCode: 'OJ-50',
        itemName: 'O型圈',
        unit: '件',
        purchaseQty: 200,
        receiptQty: 200,
        receivingWarehouse: '辅料仓',
      },
    ],
  }),
  createPurchaseReceipt({
    id: 'prct-mock-sh-4',
    receiptNo: 'CGSH-260817-002',
    qcNo: 'LLZJ202608250004',
    purchaseOrderNo: 'CG20260803001',
    purchaseOrderId: 'po-3',
    supplier: '铸造件供应商B',
    purchaser: 'admin1',
    qcStatus: '质检不通过',
    qcResult: '质检不通过',
    receiptStatus: '进行中',
    inboundStatus: '待入库',
    createdAt: '2026-08-17 09:00:00',
    updatedAt: '2026-08-25 17:05:00',
    lineItems: [
      { id: 'prct-mock-sh-4-l1', itemCode: 'ZG-HT200', itemName: '铸铁泵体毛坯', receiptQty: 12 },
    ],
  }),
  createPurchaseReceipt({
    id: 'prct-mock-sh-5',
    receiptNo: 'CGSH-260816-009',
    qcNo: 'LLZJ202608240005',
    purchaseOrderNo: 'CG20260803001',
    purchaseOrderId: 'po-3',
    supplier: '标准件供应商C',
    purchaser: 'admin1',
    qcStatus: '部分通过',
    qcResult: '部分通过',
    receiptStatus: '进行中',
    inboundStatus: '入库中',
    inboundOrderNo: 'CGRK-260824-008',
    createdAt: '2026-08-16 09:00:00',
    updatedAt: '2026-08-24 15:20:00',
    lineItems: [
      { id: 'prct-mock-sh-5-l1', itemCode: 'DX-18', itemName: '螺栓 M18', receiptQty: 500 },
    ],
  }),
  createPurchaseReceipt({
    id: 'prct-mock-sh-6',
    receiptNo: 'CGSH-260815-001',
    purchaseOrderNo: 'CG20260803001',
    purchaseOrderId: 'po-3',
    supplier: '多功能供应商01',
    purchaser: 'admin1',
    qcStatus: '未质检',
    receiptStatus: '新建',
    inboundStatus: '待入库',
    createdAt: '2026-08-15 09:00:00',
    updatedAt: '2026-08-15 09:00:00',
    lineItems: [{ id: 'prct-mock-sh-6-l1', receiptQty: 30 }],
  }),
  createPurchaseReceipt({
    id: 'prct-mock-sh-7',
    receiptNo: 'CGSH-260908-021',
    qcNo: 'LLZJ202609080007',
    purchaseOrderNo: 'CG20260803001',
    purchaseOrderId: 'po-3',
    supplier: '密封件标准件厂',
    purchaser: 'admin1',
    qcStatus: '未质检',
    receiptStatus: '进行中',
    inboundStatus: '待入库',
    createdAt: '2026-09-08 08:30:00',
    updatedAt: '2026-09-08 08:30:00',
    lineItems: [
      { id: 'prct-mock-sh-7-l1', itemCode: 'DP-PTFE-3', itemName: 'PTFE 垫片', receiptQty: 100 },
    ],
  }),
  createPurchaseReceipt({
    id: 'prct-mock-sh-8',
    receiptNo: 'CGSH-260908-022',
    purchaseOrderNo: 'CG20260803001',
    purchaseOrderId: 'po-3',
    supplier: '多功能供应商01',
    purchaser: 'admin1',
    qcStatus: '质检中',
    receiptStatus: '进行中',
    inboundStatus: '待入库',
    createdAt: '2026-09-08 09:00:00',
    updatedAt: '2026-09-08 09:00:00',
    lineItems: [{ id: 'prct-mock-sh-8-l1', receiptQty: 40 }],
  }),
]

export function clonePurchaseReceipts() {
  return JSON.parse(JSON.stringify(mockPurchaseReceipts))
}

export function filterPurchaseReceipts(list, filters = {}) {
  return (list || []).filter((item) => {
    if (
      filters.receiptNo &&
      !String(item.receiptNo || '').includes(String(filters.receiptNo).trim())
    ) {
      return false
    }
    if (
      filters.purchaseOrderNo &&
      !String(item.purchaseOrderNo || '').includes(String(filters.purchaseOrderNo).trim())
    ) {
      return false
    }
    if (filters.supplier && item.supplier !== filters.supplier) return false
    if (filters.qcStatus && item.qcStatus !== filters.qcStatus) return false
    if (filters.inboundStatus && item.inboundStatus !== filters.inboundStatus) return false
    if (filters.receiptStatus && item.receiptStatus !== filters.receiptStatus) return false
    return true
  })
}

function processReceiptLine(partial) {
  return {
    productName: partial.itemName,
    productCode: partial.itemCode,
    receivingMode: '正常收货',
    ...partial,
    itemName: partial.itemName,
    itemCode: partial.itemCode,
    poLineId: partial.poLineId,
  }
}

/** 从流程行业采购订单生成的演示收货单。已有单号不重复插入。 */
export function cloneProcessPurchaseReceipts() {
  return [
    createPurchaseReceipt({
      id: 'prct-proc-black-qc',
      receiptNo: 'CGSH20261216001',
      purchaseOrderNo: 'CG20261215001',
      purchaseOrderId: 'po-proc-black',
      supplier: '湖南回收料',
      purchaser: '张三',
      qcNo: 'LLZJ20261216001',
      qcStatus: '质检中',
      receiptStatus: '进行中',
      inboundStatus: '待入库',
      creator: '张三',
      updater: '张三',
      createdAt: '2026-12-16 09:40:00',
      updatedAt: '2026-12-16 10:05:00',
      remark: '采购单 CG20261215001 生成，含锂黑粉先到 80 吨包，待质检',
      lineItems: [
        processReceiptLine({
          id: 'prct-proc-black-qc-l1',
          poLineId: 'po-proc-black-line',
          itemName: '含锂黑粉',
          itemCode: 'RM-LI-BLACK',
          specModel: 'Li 约 1%~2%',
          purchaseQty: 150,
          receiptQty: 80,
          unit: '吨包',
          receivingLocationType: 'warehouse',
          receivingWarehouse: '原料仓',
        }),
      ],
    }),
    createPurchaseReceipt({
      id: 'prct-proc-black-new',
      receiptNo: 'CGSH20261216002',
      purchaseOrderNo: 'CG20261215001',
      purchaseOrderId: 'po-proc-black',
      supplier: '湖南回收料',
      purchaser: '张三',
      qcNo: 'LLZJ20261216002',
      qcStatus: '质检中',
      receiptStatus: '进行中',
      inboundStatus: '待入库',
      creator: '张三',
      updater: '张三',
      createdAt: '2026-12-16 11:10:00',
      updatedAt: '2026-12-16 11:20:00',
      remark: '采购单 CG20261215001 生成，第二车含锂黑粉，已开来料质检',
      lineItems: [
        processReceiptLine({
          id: 'prct-proc-black-new-l1',
          poLineId: 'po-proc-black-line',
          itemName: '含锂黑粉',
          itemCode: 'RM-LI-BLACK',
          specModel: 'Li 约 1%~2%',
          purchaseQty: 150,
          receiptQty: 20,
          unit: '吨包',
          receivingLocationType: 'warehouse',
          receivingWarehouse: '原料仓',
        }),
      ],
    }),
    createPurchaseReceipt({
      id: 'prct-proc-caustic',
      receiptNo: 'CGSH20261215001',
      purchaseOrderNo: 'CG20261213003',
      purchaseOrderId: 'po-proc-caustic',
      supplier: '片碱供应商',
      purchaser: '张三',
      qcNo: 'LLZJ20261215003',
      qcStatus: '质检通过',
      qcResult: '合格',
      inspector: '质检员A',
      inspectedAt: '2026-12-15 15:20:00',
      receiptStatus: '已完成',
      inboundStatus: '已入库',
      creator: '张三',
      updater: '张三',
      createdAt: '2026-12-15 14:10:00',
      updatedAt: '2026-12-15 16:00:00',
      remark: '采购单 CG20261213003 生成，片碱先到 20 袋并已入库',
      lineItems: [
        processReceiptLine({
          id: 'prct-proc-caustic-l1',
          poLineId: 'po-proc-caustic-line',
          itemName: '片碱',
          itemCode: 'RM-NAOH',
          specModel: '工业氢氧化钠',
          purchaseQty: 40,
          receiptQty: 20,
          unit: '袋',
          receivingLocationType: 'warehouse',
          receivingWarehouse: '辅料仓',
        }),
      ],
    }),
    createPurchaseReceipt({
      id: 'prct-proc-acid',
      receiptNo: 'CGSH20261216003',
      purchaseOrderNo: 'CG20261213002',
      purchaseOrderId: 'po-proc-acid',
      supplier: '园区酸厂',
      purchaser: '张三',
      qcNo: 'LLZJ20261216003',
      qcStatus: '质检通过',
      qcResult: '合格',
      inspector: '质检员A',
      inspectedAt: '2026-12-16 08:10:00',
      receiptStatus: '已完成',
      inboundStatus: '已入库',
      creator: '张三',
      updater: '张三',
      createdAt: '2026-12-16 07:40:00',
      updatedAt: '2026-12-16 08:40:00',
      remark: '采购单 CG20261213002 生成，硫酸槽车直卸辅料罐区',
      lineItems: [
        processReceiptLine({
          id: 'prct-proc-acid-l1',
          poLineId: 'po-proc-acid-line',
          itemName: '硫酸',
          itemCode: 'RM-H2SO4',
          specModel: '工业硫酸',
          purchaseQty: 10000,
          receiptQty: 10000,
          unit: '升',
          receivingLocationType: 'tank',
          receivingWarehouse: '辅料罐区',
        }),
      ],
    }),
    createPurchaseReceipt({
      id: 'prct-proc-defluor',
      receiptNo: 'CGSH20261209001',
      purchaseOrderNo: 'CG20261205005',
      purchaseOrderId: 'po-proc-defluor',
      supplier: '湖南辅料',
      purchaser: '张三',
      qcNo: 'LLZJ20261209001',
      qcStatus: '质检通过',
      qcResult: '合格',
      inspector: '质检员B',
      inspectedAt: '2026-12-09 16:30:00',
      receiptStatus: '已终结',
      inboundStatus: '已入库',
      creator: '张三',
      updater: '张三',
      createdAt: '2026-12-09 15:00:00',
      updatedAt: '2026-12-10 11:00:00',
      remark: '采购单 CG20261205005 生成，除氟剂实收 12 袋后订单终结',
      lineItems: [
        processReceiptLine({
          id: 'prct-proc-defluor-l1',
          poLineId: 'po-proc-defluor-line',
          itemName: '除氟剂',
          itemCode: 'RM-DEFLUOR',
          specModel: '湿法除氟',
          purchaseQty: 20,
          receiptQty: 12,
          unit: '袋',
          receivingLocationType: 'warehouse',
          receivingWarehouse: '辅料仓',
        }),
      ],
    }),
    createPurchaseReceipt({
      id: 'prct-proc-floc',
      receiptNo: 'CGSH20261209002',
      purchaseOrderNo: 'CG20261208004',
      purchaseOrderId: 'po-proc-floc',
      supplier: '湖南辅料',
      purchaser: '李四',
      qcStatus: '已终止',
      receiptStatus: '作废',
      inboundStatus: '待入库',
      creator: '李四',
      updater: '李四',
      createdAt: '2026-12-09 09:20:00',
      updatedAt: '2026-12-09 10:20:00',
      remark: '采购单 CG20261208004 生成后随采购单作废',
      lineItems: [
        processReceiptLine({
          id: 'prct-proc-floc-l1',
          poLineId: 'po-proc-floc-line',
          itemName: '絮凝剂',
          itemCode: 'RM-FLOC',
          specModel: '阴离子',
          purchaseQty: 10,
          receiptQty: 10,
          unit: '袋',
          receivingLocationType: 'warehouse',
          receivingWarehouse: '辅料仓',
        }),
      ],
    }),
  ]
}

export function generatePurchaseReceiptNo(receipts = []) {
  const datePart = dayjs().format('YYMMDD')
  const prefix = `CGSH-${datePart}-`
  const seqs = (receipts || [])
    .map((r) => String(r.receiptNo || ''))
    .filter((no) => no.startsWith(prefix))
    .map((no) => Number(no.slice(prefix.length)))
    .filter((n) => Number.isFinite(n) && n > 0)
  const next = (seqs.length ? Math.max(...seqs) : 0) + 1
  return `${prefix}${String(next).padStart(3, '0')}`
}
