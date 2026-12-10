/** 备件申领演示种子与状态常量 */

export const SPARE_REQ_AUDIT = {
  PENDING: '待审核',
  APPROVED: '审核通过',
  REJECTED: '审核驳回',
}

export const SPARE_REQ_AUDIT_OPTIONS = [
  { label: '待审核', value: SPARE_REQ_AUDIT.PENDING },
  { label: '审核通过', value: SPARE_REQ_AUDIT.APPROVED },
  { label: '审核驳回', value: SPARE_REQ_AUDIT.REJECTED },
]

/** 默认备件仓名称（与 warehouseSeed / ensure 一致） */
export const SPARE_DEFAULT_WAREHOUSE = '备件仓'

function line(partial) {
  return {
    id: partial.id,
    sparePartId: partial.sparePartId || '',
    itemCode: partial.itemCode,
    itemName: partial.itemName,
    itemType: '物料',
    specModel: partial.specModel || '',
    shipQty: partial.shipQty,
    unit: partial.unit || '个',
    shipWarehouse: partial.shipWarehouse || SPARE_DEFAULT_WAREHOUSE,
    warehouseStockQty: partial.warehouseStockQty ?? null,
  }
}

export function createSpareRequisitionSeed() {
  return [
    {
      id: 'sr-seed-001',
      reqNo: 'BJSL202612100001',
      auditStatus: SPARE_REQ_AUDIT.PENDING,
      rejectReason: '',
      applicant: '设备员甲',
      dept: '设备部',
      warehouse: SPARE_DEFAULT_WAREHOUSE,
      equipmentCode: 'EQ-001',
      equipmentName: '数控车床-01',
      repairOrderNo: '',
      maintainOrderNo: '',
      remark: '主轴润滑补充',
      lineCount: 2,
      totalQty: 8,
      lines: [
        line({
          id: 'sr-seed-001-l1',
          sparePartId: 'eq-sp-3',
          itemCode: 'BJ003',
          itemName: '锂基脂 EP2',
          specModel: 'EP2',
          shipQty: 2,
          unit: 'kg',
          warehouseStockQty: 20,
        }),
        line({
          id: 'sr-seed-001-l2',
          sparePartId: 'eq-sp-6',
          itemCode: 'BJ006',
          itemName: '密封圈',
          specModel: '通用',
          shipQty: 6,
          unit: '个',
          warehouseStockQty: 200,
        }),
      ],
      outboundId: '',
      outboundDocNo: '',
      outboundStatus: '—',
      outboundOrders: [],
      auditor: '',
      auditedAt: '',
      createdAt: '2026-12-10 09:20:00',
    },
    {
      id: 'sr-seed-002',
      reqNo: 'BJSL202612090001',
      auditStatus: SPARE_REQ_AUDIT.APPROVED,
      rejectReason: '',
      applicant: '维修班长',
      dept: '设备部',
      warehouse: SPARE_DEFAULT_WAREHOUSE,
      equipmentCode: 'EQ-008',
      equipmentName: '焊接机器人-02',
      repairOrderNo: 'WX20261209001',
      maintainOrderNo: '',
      remark: '导电嘴更换',
      lineCount: 1,
      totalQty: 20,
      lines: [
        line({
          id: 'sr-seed-002-l1',
          sparePartId: 'eq-sp-2',
          itemCode: 'BJ002',
          itemName: '导电嘴',
          specModel: '1.0mm',
          shipQty: 20,
          unit: '个',
          warehouseStockQty: 150,
        }),
      ],
      outboundId: '',
      outboundDocNo: '',
      outboundStatus: '待出库',
      outboundOrders: [],
      auditor: '管理员',
      auditedAt: '2026-12-09 16:10:00',
      createdAt: '2026-12-09 15:40:00',
      _needOutboundOnLoad: true,
    },
  ]
}

/** 备件仓期初库存（汇总库存，供确认出库扣减） */
export function createSparePartsStockSeed() {
  return [
    {
      warehouse: SPARE_DEFAULT_WAREHOUSE,
      itemCode: 'BJ001',
      itemName: '切削液',
      itemType: '物料',
      unit: 'L',
      qty: 80,
    },
    {
      warehouse: SPARE_DEFAULT_WAREHOUSE,
      itemCode: 'BJ002',
      itemName: '导电嘴',
      itemType: '物料',
      unit: '个',
      qty: 150,
    },
    {
      warehouse: SPARE_DEFAULT_WAREHOUSE,
      itemCode: 'BJ003',
      itemName: '锂基脂 EP2',
      itemType: '物料',
      unit: 'kg',
      qty: 20,
    },
    {
      warehouse: SPARE_DEFAULT_WAREHOUSE,
      itemCode: 'BJ004',
      itemName: '轴承',
      itemType: '物料',
      unit: '套',
      qty: 40,
    },
    {
      warehouse: SPARE_DEFAULT_WAREHOUSE,
      itemCode: 'BJ005',
      itemName: '液压油',
      itemType: '物料',
      unit: 'L',
      qty: 100,
    },
    {
      warehouse: SPARE_DEFAULT_WAREHOUSE,
      itemCode: 'BJ006',
      itemName: '密封圈',
      itemType: '物料',
      unit: '个',
      qty: 200,
    },
  ]
}
