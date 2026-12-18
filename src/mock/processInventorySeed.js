/**
 * 按产品 / 配方主数据生成库存批次。
 * 同一份批次同时进入库存台账（库存明细）和流程批次（批次指令投料）。
 * 关键物料至少 3 个已放行批次，含量、效期不同，便于投料时挑选。
 */
import dayjs from 'dayjs'
import { PROCESS_MASTER_ITEMS } from '@/mock/processMasterSeed'

/** 演示用库存位置；managerName 与仓库管理员同语义，入罐/投料选位时可带出仓管员 */
export const PROCESS_TANKS = [
  {
    id: 'tank-resin',
    name: '树脂罐',
    kind: 'tank',
    capacity: 800,
    capacityUnit: 'L',
    managerName: '储运班长',
  },
  {
    id: 'tank-solvent',
    name: '溶剂罐',
    kind: 'tank',
    capacity: 600,
    capacityUnit: 'L',
    managerName: '储运班长',
  },
  {
    id: 'tank-alkyd',
    name: '树脂液罐',
    kind: 'tank',
    capacity: 400,
    capacityUnit: 'L',
    managerName: '储运班长',
  },
  {
    id: 'tank-paint',
    name: '成品漆罐',
    kind: 'tank',
    capacity: 400,
    capacityUnit: 'L',
    managerName: '储运班长',
  },
  { id: 'silo-pigment', name: '颜料仓', kind: 'silo', capacity: 200, managerName: 'admin1' },
  { id: 'shelf-aux', name: '助剂架', kind: 'silo', capacity: 40, managerName: 'admin1' },
  {
    id: 'tank-recycle',
    name: '回收稀料罐',
    kind: 'tank',
    capacity: 80,
    capacityUnit: 'L',
    managerName: '储运班长',
  },
  { id: 'yard-black', name: '黑粉堆场', kind: 'silo', capacity: 500000, managerName: 'admin1' },
  {
    id: 'tank-acid',
    name: '硫酸罐',
    kind: 'tank',
    capacity: 100000,
    capacityUnit: 'L',
    managerName: '储运班长',
  },
  { id: 'silo-wet', name: '湿法辅料仓', kind: 'silo', capacity: 40000, managerName: 'admin1' },
  {
    id: 'tank-brine',
    name: '卤水罐',
    kind: 'tank',
    capacity: 120000,
    capacityUnit: 'L',
    managerName: '储运班长',
  },
  {
    id: 'tank-wash',
    name: '洗渣回水罐',
    kind: 'tank',
    capacity: 80000,
    capacityUnit: 'L',
    managerName: '储运班长',
  },
  {
    id: 'tank-mother',
    name: '沉锂母液罐',
    kind: 'tank',
    capacity: 60000,
    capacityUnit: 'L',
    managerName: '储运班长',
  },
  { id: 'wh-licarbon', name: '工碳库', kind: 'silo', capacity: 40000, managerName: 'admin1' },
  { id: 'yard-waste', name: '渣场', kind: 'silo', capacity: 60000, managerName: 'admin1' },
  /** 酸浸 / 沉锂投料演示库位（数量口径吨） */
  {
    id: 'loc-desulfur-6',
    name: '脱硫6#储液罐',
    kind: 'tank',
    capacity: 2000,
    capacityUnit: 't',
    managerName: '酸浸班长',
  },
  {
    id: 'tank-al-high',
    name: '高酸水罐',
    kind: 'tank',
    capacity: 800,
    capacityUnit: 't',
    managerName: '酸浸班长',
  },
  {
    id: 'tank-al-slurry',
    name: '酸浸浆化罐',
    kind: 'tank',
    capacity: 1200,
    capacityUnit: 't',
    managerName: '酸浸班长',
  },
  {
    id: 'loc-eq-handoff-refined',
    name: '精卤水槽',
    kind: 'tank',
    capacity: 2000,
    capacityUnit: 't',
    equipmentId: 'eq-handoff-refined',
    managerName: '酸浸班长',
  },
  {
    id: 'tank-lp-pur',
    name: '净化液罐',
    kind: 'tank',
    capacity: 500,
    capacityUnit: 't',
    managerName: '沉锂班长',
  },
  {
    id: 'tank-lp-tail',
    name: '沉锂尾液罐',
    kind: 'tank',
    capacity: 400,
    capacityUnit: 't',
    managerName: '沉锂班长',
  },
  { id: 'silo-lp-chem', name: '沉锂药剂仓', kind: 'silo', capacity: 200, managerName: 'admin1' },
  { id: 'wh-lp-phosphate', name: '磷酸锂库', kind: 'silo', capacity: 200, managerName: 'admin1' },
]

/** 已放行演示批：默认 3 批，含量/效期略有差异，便于投料挑选 */
function releasedLots(rows) {
  return (rows || []).map((row) => ({
    content: 1,
    status: 'released',
    age: 3,
    expiry: 90,
    ...row,
  }))
}

/** 配方投料与产出都会用到的批次目录 */
const GROUPS = [
  {
    itemId: 'pi-resin',
    warehouse: '原料仓',
    locationId: 'tank-resin',
    sourceType: 'purchase',
    lots: [
      {
        qty: 180,
        content: 1,
        status: 'released',
        age: 20,
        expiry: 500,
        supplier: '采购供应商A/R-18',
      },
      {
        qty: 120,
        content: 0.98,
        status: 'released',
        age: 12,
        expiry: 480,
        supplier: '采购供应商A/R-22',
      },
      { qty: 80, content: 1, status: 'released', age: 5, expiry: 28, supplier: '采购供应商A/R-30' },
      { qty: 60, content: 1, status: 'pending', age: 1, expiry: 500, supplier: '采购供应商A/R-31' },
    ],
  },
  {
    itemId: 'pi-solvent',
    warehouse: '原料仓',
    locationId: 'tank-solvent',
    sourceType: 'purchase',
    lots: [
      {
        qty: 160,
        content: 0.8,
        status: 'released',
        age: 16,
        expiry: 400,
        supplier: '采购供应商B/S-09',
      },
      {
        qty: 90,
        content: 0.82,
        status: 'released',
        age: 9,
        expiry: 360,
        supplier: '采购供应商B/S-12',
      },
      {
        qty: 40,
        content: 0.75,
        status: 'released',
        age: 8,
        expiry: 18,
        supplier: '采购供应商B/S-03',
      },
      {
        qty: 30,
        content: 0.7,
        status: 'released',
        age: 200,
        expiry: -12,
        supplier: '采购供应商B/S-01',
      },
      {
        qty: 50,
        content: 0.8,
        status: 'pending',
        age: 1,
        expiry: 400,
        supplier: '采购供应商B/S-15',
      },
    ],
  },
  {
    itemId: 'pi-alkyd-base',
    warehouse: '树脂液罐',
    locationId: 'tank-alkyd',
    sourceType: 'output',
    // 含量 MOCK：45% / 48% / 50% / 52% / 55% / 58%（对齐按含量计价演示）
    lots: [
      {
        qty: 80,
        content: 0.45,
        status: 'released',
        age: 12,
        expiry: 65,
        supplier: 'PF-ALKYD-001/槽1',
      },
      {
        qty: 90,
        content: 0.48,
        status: 'released',
        age: 6,
        expiry: 60,
        supplier: 'PF-ALKYD-001/槽2',
      },
      {
        qty: 120,
        content: 0.5,
        status: 'released',
        age: 10,
        expiry: 70,
        supplier: 'PF-ALKYD-001/V1.0',
      },
      {
        qty: 45,
        content: 0.52,
        status: 'released',
        age: 1,
        expiry: 40,
        supplier: 'PF-ALKYD-001/槽4',
      },
      {
        qty: 70,
        content: 0.55,
        status: 'released',
        age: 3,
        expiry: 22,
        supplier: 'PF-ALKYD-001/槽3',
      },
      {
        qty: 55,
        content: 0.58,
        status: 'released',
        age: 0,
        expiry: 50,
        supplier: 'PF-ALKYD-001/槽5',
      },
    ],
  },
  {
    itemId: 'pi-pigment',
    warehouse: '原料仓',
    locationId: 'silo-pigment',
    sourceType: 'customer',
    lots: [
      { qty: 40, content: 1, status: 'released', age: 14, expiry: 700, supplier: '客户来料/T-07' },
      { qty: 25, content: 1, status: 'released', age: 7, expiry: 680, supplier: '客户来料/T-11' },
      { qty: 15, content: 1, status: 'released', age: 2, expiry: 40, supplier: '客户来料/T-14' },
    ],
  },
  {
    itemId: 'pi-drier',
    warehouse: '库线边仓',
    locationId: 'shelf-aux',
    sourceType: 'purchase',
    lots: [
      {
        qty: 8000,
        content: 0.06,
        status: 'released',
        age: 30,
        expiry: 300,
        supplier: '标准件供应商/D-02',
      },
      {
        qty: 5000,
        content: 0.055,
        status: 'released',
        age: 12,
        expiry: 280,
        supplier: '标准件供应商/D-06',
      },
      {
        qty: 2,
        content: 0.065,
        status: 'released',
        age: 4,
        expiry: 16,
        supplier: '标准件供应商/D-08',
      },
    ],
  },
  {
    itemId: 'pi-paint',
    warehouse: '成品漆罐',
    locationId: 'tank-paint',
    sourceType: 'output',
    lots: [
      {
        qty: 120,
        content: 0.55,
        status: 'released',
        age: 8,
        expiry: 300,
        supplier: 'PF-PAINT-001/槽1',
      },
      {
        qty: 80,
        content: 0.48,
        status: 'released',
        age: 4,
        expiry: 280,
        supplier: 'PF-PAINT-001/槽2',
      },
      {
        qty: 60,
        content: 0.62,
        status: 'released',
        age: 2,
        expiry: 24,
        supplier: 'PF-PAINT-001/槽3',
      },
      {
        qty: 40,
        content: 0.55,
        status: 'released',
        age: 1,
        expiry: 90,
        supplier: 'PF-PAINT-001/槽4',
      },
    ],
  },
  {
    itemId: 'pi-custom-paint',
    warehouse: '成品漆罐',
    locationId: 'tank-paint',
    sourceType: 'output',
    lots: [
      {
        qty: 50,
        content: 0.5,
        status: 'released',
        age: 5,
        expiry: 150,
        supplier: 'PF-CUS-001/色卡A',
      },
      {
        qty: 35,
        content: 0.45,
        status: 'released',
        age: 3,
        expiry: 120,
        supplier: 'PF-CUS-001/色卡B',
      },
      {
        qty: 25,
        content: 0.58,
        status: 'released',
        age: 1,
        expiry: 20,
        supplier: 'PF-CUS-001/色卡C',
      },
    ],
  },
  {
    itemId: 'pi-thinner',
    warehouse: '回收稀料罐',
    locationId: 'tank-recycle',
    sourceType: 'output',
    // 含量 MOCK：62% / 66% / 70% / 75% / 78%（对齐按含量计价演示）
    lots: [
      {
        qty: 22,
        content: 0.62,
        status: 'released',
        age: 11,
        expiry: 100,
        supplier: '面漆副产/回收0',
      },
      {
        qty: 28,
        content: 0.66,
        status: 'released',
        age: 3,
        expiry: 18,
        supplier: '面漆副产/回收2',
      },
      {
        qty: 40,
        content: 0.7,
        status: 'released',
        age: 9,
        expiry: 120,
        supplier: '面漆副产/回收1',
      },
      {
        qty: 18,
        content: 0.75,
        status: 'released',
        age: 1,
        expiry: 60,
        supplier: '面漆副产/回收3',
      },
      {
        qty: 15,
        content: 0.78,
        status: 'released',
        age: 0,
        expiry: 80,
        supplier: '面漆副产/回收4',
      },
    ],
  },
  {
    itemId: 'pi-residue',
    warehouse: '渣场',
    locationId: 'yard-waste',
    sourceType: 'output',
    lots: [
      {
        qty: 30,
        content: 0.92,
        status: 'released',
        age: 6,
        expiry: 40,
        supplier: '醇酸合成/釜残1',
      },
      {
        qty: 20,
        content: 0.88,
        status: 'released',
        age: 3,
        expiry: 25,
        supplier: '醇酸合成/釜残2',
      },
      {
        qty: 12,
        content: 0.95,
        status: 'released',
        age: 1,
        expiry: 20,
        supplier: '醇酸合成/釜残3',
      },
    ],
  },
  {
    itemId: 'pi-black-powder',
    warehouse: '原料仓',
    locationId: 'yard-black',
    sourceType: 'purchase',
    lots: [
      {
        qty: 220,
        content: 0.015,
        status: 'released',
        age: 6,
        expiry: 200,
        supplier: '湖南回收料/车-18',
      },
      {
        qty: 180,
        content: 0.012,
        status: 'released',
        age: 4,
        expiry: 180,
        supplier: '湖南回收料/车-21',
      },
      {
        qty: 150,
        content: 0.018,
        status: 'released',
        age: 2,
        expiry: 30,
        supplier: '外地黑粉/车-07',
      },
      {
        qty: 80,
        content: 0.016,
        status: 'pending',
        age: 0,
        expiry: 200,
        supplier: '外地黑粉/车-09',
      },
    ],
  },
  {
    itemId: 'pi-sulfuric',
    warehouse: '库线边仓',
    locationId: 'tank-acid',
    sourceType: 'purchase',
    lots: [
      {
        qty: 80,
        content: 0.98,
        status: 'released',
        age: 10,
        expiry: 360,
        supplier: '园区酸厂/罐-03',
      },
      {
        qty: 60,
        content: 0.96,
        status: 'released',
        age: 5,
        expiry: 340,
        supplier: '园区酸厂/罐-05',
      },
      {
        qty: 40,
        content: 0.985,
        status: 'released',
        age: 1,
        expiry: 20,
        supplier: '园区酸厂/罐-06',
      },
    ],
  },
  {
    itemId: 'pi-defluor',
    warehouse: '库线边仓',
    locationId: 'silo-wet',
    sourceType: 'purchase',
    lots: [
      {
        qty: 2,
        content: 1,
        status: 'released',
        age: 15,
        expiry: 240,
        supplier: '湖南辅料/F-02',
      },
      { qty: 1.2, content: 1, status: 'released', age: 8, expiry: 220, supplier: '湖南辅料/F-04' },
      { qty: 0.8, content: 1, status: 'released', age: 3, expiry: 25, supplier: '湖南辅料/F-06' },
    ],
  },
  {
    itemId: 'pi-caustic',
    warehouse: '库线边仓',
    locationId: 'silo-wet',
    sourceType: 'purchase',
    lots: [
      {
        qty: 1.8,
        content: 0.99,
        status: 'released',
        age: 18,
        expiry: 240,
        supplier: '片碱供应商/N-01',
      },
      {
        qty: 0.9,
        content: 0.97,
        status: 'released',
        age: 7,
        expiry: 200,
        supplier: '片碱供应商/N-04',
      },
      {
        qty: 0.5,
        content: 0.99,
        status: 'released',
        age: 2,
        expiry: 18,
        supplier: '片碱供应商/N-06',
      },
    ],
  },
  {
    itemId: 'pi-pfs',
    warehouse: '库线边仓',
    locationId: 'silo-wet',
    sourceType: 'purchase',
    lots: [
      {
        qty: 1.2,
        content: 1,
        status: 'released',
        age: 11,
        expiry: 120,
        supplier: '净水药剂/P-02',
      },
      { qty: 0.6, content: 1, status: 'released', age: 5, expiry: 100, supplier: '净水药剂/P-05' },
      { qty: 0.4, content: 1, status: 'pending', age: 0, expiry: 120, supplier: '净水药剂/P-07' },
    ],
  },
  {
    itemId: 'pi-soda',
    warehouse: '库线边仓',
    locationId: 'silo-wet',
    sourceType: 'purchase',
    lots: [
      {
        qty: 8,
        content: 0.99,
        status: 'released',
        age: 12,
        expiry: 400,
        supplier: '纯碱供应商/C-03',
      },
      {
        qty: 5,
        content: 0.985,
        status: 'released',
        age: 6,
        expiry: 380,
        supplier: '纯碱供应商/C-06',
      },
      {
        qty: 2.5,
        content: 0.992,
        status: 'released',
        age: 2,
        expiry: 22,
        supplier: '纯碱供应商/C-08',
      },
    ],
  },
  {
    itemId: 'pi-licarbon',
    warehouse: '工碳库',
    locationId: 'wh-licarbon',
    sourceType: 'output',
    lots: [
      {
        qty: 12.8,
        content: 0.99,
        status: 'released',
        age: 9,
        expiry: 500,
        supplier: 'PF-LIC-001/袋批1',
      },
      {
        qty: 6.4,
        content: 0.97,
        status: 'released',
        age: 4,
        expiry: 480,
        supplier: 'PF-LIC-001/袋批2',
      },
      {
        qty: 4.8,
        content: 0.985,
        status: 'released',
        age: 2,
        expiry: 200,
        supplier: 'PF-LIC-001/袋批3',
      },
      {
        qty: 3.2,
        content: 0.96,
        status: 'released',
        age: 1,
        expiry: 40,
        supplier: 'PF-LIC-001/袋批4',
      },
    ],
  },
  {
    itemId: 'pi-acid-brine',
    warehouse: '卤水罐',
    locationId: 'tank-brine',
    sourceType: 'output',
    lots: [
      {
        qty: 48,
        content: 0.02,
        status: 'released',
        age: 3,
        expiry: 20,
        supplier: '酸浸/浓滤液1',
      },
      {
        qty: 22,
        content: 0.015,
        status: 'released',
        age: 2,
        expiry: 16,
        supplier: '酸浸/浓滤液2',
      },
      {
        qty: 18,
        content: 0.025,
        status: 'released',
        age: 1,
        expiry: 12,
        supplier: '酸浸/浓滤液3',
      },
    ],
  },
  {
    itemId: 'pi-acid-slag',
    warehouse: '渣场',
    locationId: 'yard-waste',
    sourceType: 'output',
    lots: [
      {
        qty: 16,
        content: 0.003,
        status: 'released',
        age: 5,
        expiry: 60,
        supplier: '酸浸压滤/白班',
      },
      {
        qty: 9,
        content: 0.002,
        status: 'released',
        age: 2,
        expiry: 45,
        supplier: '酸浸压滤/中班',
      },
      {
        qty: 8,
        content: 0.0045,
        status: 'released',
        age: 1,
        expiry: 40,
        supplier: '酸浸压滤/夜班',
      },
    ],
  },
  {
    itemId: 'pi-f-slag',
    warehouse: '渣场',
    locationId: 'yard-waste',
    sourceType: 'output',
    lots: [
      {
        qty: 3,
        content: 0.005,
        status: 'released',
        age: 4,
        expiry: 40,
        supplier: '除杂/氟钙镁1',
      },
      {
        qty: 1.8,
        content: 0.0035,
        status: 'released',
        age: 2,
        expiry: 25,
        supplier: '除杂/氟钙镁2',
      },
      {
        qty: 1.2,
        content: 0.006,
        status: 'released',
        age: 1,
        expiry: 14,
        supplier: '除杂/氟钙镁3',
      },
    ],
  },
  {
    itemId: 'pi-wash-water',
    warehouse: '洗渣回水罐',
    locationId: 'tank-wash',
    sourceType: 'output',
    lots: [
      {
        qty: 200,
        content: 0.004,
        status: 'released',
        age: 3,
        expiry: 10,
        supplier: '压滤洗涤/回水1',
      },
      {
        qty: 150,
        content: 0.0025,
        status: 'released',
        age: 2,
        expiry: 8,
        supplier: '压滤洗涤/回水2',
      },
      {
        qty: 120,
        content: 0.0055,
        status: 'released',
        age: 1,
        expiry: 6,
        supplier: '压滤洗涤/回水3',
      },
    ],
  },
  {
    itemId: 'pi-mother-liquor',
    warehouse: '沉锂母液罐',
    locationId: 'tank-mother',
    sourceType: 'output',
    lots: [
      {
        qty: 80,
        content: 0.012,
        status: 'released',
        age: 4,
        expiry: 12,
        supplier: 'MVR浓缩/母液1',
      },
      {
        qty: 50,
        content: 0.008,
        status: 'released',
        age: 2,
        expiry: 10,
        supplier: 'MVR浓缩/母液2',
      },
      {
        qty: 40,
        content: 0.015,
        status: 'released',
        age: 1,
        expiry: 8,
        supplier: 'MVR浓缩/母液3',
      },
    ],
  },
  // —— 酸浸车间投料（吨）——
  {
    itemId: 'pi-al-low-acid',
    warehouse: '中间罐区',
    locationId: 'loc-desulfur-6',
    sourceType: 'output',
    lots: releasedLots([
      { qty: 400, content: 0.02, age: 4, expiry: 20, supplier: '脱硫6#/低酸1' },
      { qty: 350, content: 0.018, age: 2, expiry: 16, supplier: '脱硫6#/低酸2' },
      { qty: 250, content: 0.022, age: 1, expiry: 12, supplier: '脱硫6#/低酸3' },
    ]),
  },
  {
    itemId: 'pi-al-high-acid',
    warehouse: '中间罐区',
    locationId: 'tank-al-high',
    sourceType: 'output',
    lots: releasedLots([
      { qty: 200, content: 0.08, age: 3, expiry: 14, supplier: '二次酸浸/高酸1' },
      { qty: 150, content: 0.075, age: 2, expiry: 12, supplier: '二次酸浸/高酸2' },
      { qty: 120, content: 0.085, age: 1, expiry: 10, supplier: '二次酸浸/高酸3' },
    ]),
  },
  {
    itemId: 'pi-al-lime',
    warehouse: '湿法辅料仓',
    locationId: 'silo-wet',
    sourceType: 'purchase',
    lots: releasedLots([
      { qty: 40, content: 0.2, age: 8, expiry: 120, supplier: '石灰浆/罐-01' },
      { qty: 30, content: 0.18, age: 4, expiry: 100, supplier: '石灰浆/罐-02' },
      { qty: 20, content: 0.22, age: 1, expiry: 40, supplier: '石灰浆/罐-03' },
    ]),
  },
  {
    itemId: 'pi-al-h2o2',
    warehouse: '湿法辅料仓',
    locationId: 'silo-wet',
    sourceType: 'purchase',
    lots: releasedLots([
      { qty: 5, content: 0.3, age: 10, expiry: 60, supplier: '双氧水/桶-01' },
      { qty: 3, content: 0.28, age: 5, expiry: 45, supplier: '双氧水/桶-02' },
      { qty: 2, content: 0.32, age: 2, expiry: 20, supplier: '双氧水/桶-03' },
    ]),
  },
  {
    itemId: 'pi-al-slurry',
    warehouse: '中间罐区',
    locationId: 'tank-al-slurry',
    sourceType: 'output',
    lots: releasedLots([
      { qty: 500, content: 0.015, age: 2, expiry: 10, supplier: '浆化交出/槽1' },
      { qty: 420, content: 0.014, age: 1, expiry: 8, supplier: '浆化交出/槽2' },
      { qty: 300, content: 0.016, age: 0, expiry: 6, supplier: '浆化交出/槽3' },
    ]),
  },
  {
    itemId: 'pi-al-crude-brine',
    warehouse: '卤水罐区',
    locationId: 'tank-brine',
    sourceType: 'output',
    lots: releasedLots([
      { qty: 250, content: 0.02, age: 3, expiry: 14, supplier: '一次酸浸/粗卤1' },
      { qty: 200, content: 0.018, age: 2, expiry: 12, supplier: '一次酸浸/粗卤2' },
      { qty: 150, content: 0.022, age: 1, expiry: 10, supplier: '一次酸浸/粗卤3' },
    ]),
  },
  {
    itemId: 'pi-al-leach1-slag',
    warehouse: '渣场',
    locationId: 'yard-waste',
    sourceType: 'output',
    lots: releasedLots([
      { qty: 150, content: 0.008, age: 3, expiry: 30, supplier: '一次酸浸渣/白班' },
      { qty: 120, content: 0.006, age: 2, expiry: 25, supplier: '一次酸浸渣/中班' },
      { qty: 90, content: 0.01, age: 1, expiry: 20, supplier: '一次酸浸渣/夜班' },
    ]),
  },
  {
    itemId: 'pi-al-leach2-slag',
    warehouse: '渣场',
    locationId: 'yard-waste',
    sourceType: 'output',
    lots: releasedLots([
      { qty: 140, content: 0.007, age: 3, expiry: 30, supplier: '二次酸浸渣/白班' },
      { qty: 100, content: 0.005, age: 2, expiry: 25, supplier: '二次酸浸渣/中班' },
      { qty: 85, content: 0.009, age: 1, expiry: 20, supplier: '二次酸浸渣/夜班' },
    ]),
  },
  {
    itemId: 'pi-al-wash1-slag',
    warehouse: '渣场',
    locationId: 'yard-waste',
    sourceType: 'output',
    lots: releasedLots([
      { qty: 120, content: 0.004, age: 3, expiry: 30, supplier: '一次洗涤渣/1' },
      { qty: 90, content: 0.003, age: 2, expiry: 25, supplier: '一次洗涤渣/2' },
      { qty: 70, content: 0.005, age: 1, expiry: 20, supplier: '一次洗涤渣/3' },
    ]),
  },
  {
    itemId: 'pi-al-black-slag',
    warehouse: '渣场',
    locationId: 'yard-waste',
    sourceType: 'output',
    lots: releasedLots([
      { qty: 100, content: 0.003, age: 4, expiry: 40, supplier: '二次洗涤黑渣/1' },
      { qty: 80, content: 0.0025, age: 2, expiry: 30, supplier: '二次洗涤黑渣/2' },
      { qty: 60, content: 0.0035, age: 1, expiry: 20, supplier: '二次洗涤黑渣/3' },
    ]),
  },
  {
    itemId: 'pi-al-refined-brine',
    warehouse: '中间罐区',
    locationId: 'loc-eq-handoff-refined',
    sourceType: 'output',
    lots: releasedLots([
      { qty: 250, content: 0.02, age: 3, expiry: 14, supplier: '精卤水槽/1' },
      { qty: 200, content: 0.018, age: 2, expiry: 12, supplier: '精卤水槽/2' },
      { qty: 150, content: 0.022, age: 1, expiry: 10, supplier: '精卤水槽/3' },
    ]),
  },
  {
    itemId: 'pi-al-yellow-slag',
    warehouse: '渣场',
    locationId: 'yard-waste',
    sourceType: 'output',
    lots: releasedLots([
      { qty: 40, content: 0.012, age: 3, expiry: 30, supplier: '中和黄渣/1' },
      { qty: 30, content: 0.01, age: 2, expiry: 25, supplier: '中和黄渣/2' },
      { qty: 20, content: 0.014, age: 1, expiry: 20, supplier: '中和黄渣/3' },
    ]),
  },
  // —— 沉锂车间投料（吨）——
  {
    itemId: 'pi-lp-tsp',
    warehouse: '沉锂药剂仓',
    locationId: 'silo-lp-chem',
    sourceType: 'purchase',
    lots: releasedLots([
      { qty: 20, content: 0.98, age: 12, expiry: 180, supplier: '磷酸盐/TSP-01' },
      { qty: 15, content: 0.97, age: 6, expiry: 160, supplier: '磷酸盐/TSP-02' },
      { qty: 10, content: 0.985, age: 2, expiry: 40, supplier: '磷酸盐/TSP-03' },
    ]),
  },
  {
    itemId: 'pi-lp-agent',
    warehouse: '沉锂药剂仓',
    locationId: 'silo-lp-chem',
    sourceType: 'purchase',
    lots: releasedLots([
      { qty: 10, content: 1, age: 10, expiry: 180, supplier: '沉锂剂/A-01' },
      { qty: 8, content: 1, age: 5, expiry: 160, supplier: '沉锂剂/A-02' },
      { qty: 5, content: 1, age: 2, expiry: 40, supplier: '沉锂剂/A-03' },
    ]),
  },
  {
    itemId: 'pi-lp-pur1',
    warehouse: '净化罐区',
    locationId: 'tank-lp-pur',
    sourceType: 'output',
    lots: releasedLots([
      { qty: 120, content: 0.02, age: 2, expiry: 10, supplier: '一次净化液/1' },
      { qty: 100, content: 0.018, age: 1, expiry: 8, supplier: '一次净化液/2' },
      { qty: 80, content: 0.022, age: 0, expiry: 6, supplier: '一次净化液/3' },
    ]),
  },
  {
    itemId: 'pi-lp-pur2',
    warehouse: '净化罐区',
    locationId: 'tank-lp-pur',
    sourceType: 'output',
    lots: releasedLots([
      { qty: 100, content: 0.018, age: 2, expiry: 10, supplier: '二次净化液/1' },
      { qty: 80, content: 0.016, age: 1, expiry: 8, supplier: '二次净化液/2' },
      { qty: 60, content: 0.02, age: 0, expiry: 6, supplier: '二次净化液/3' },
    ]),
  },
  {
    itemId: 'pi-lp-f-slag',
    warehouse: '渣场',
    locationId: 'yard-waste',
    sourceType: 'output',
    lots: releasedLots([
      { qty: 10, content: 0.01, age: 4, expiry: 40, supplier: '沉锂氟渣/1' },
      { qty: 8, content: 0.008, age: 2, expiry: 30, supplier: '沉锂氟渣/2' },
      { qty: 5, content: 0.012, age: 1, expiry: 20, supplier: '沉锂氟渣/3' },
    ]),
  },
  {
    itemId: 'pi-lp-camg-slag',
    warehouse: '渣场',
    locationId: 'yard-waste',
    sourceType: 'output',
    lots: releasedLots([
      { qty: 20, content: 0.006, age: 4, expiry: 40, supplier: '钙镁渣/1' },
      { qty: 15, content: 0.005, age: 2, expiry: 30, supplier: '钙镁渣/2' },
      { qty: 10, content: 0.007, age: 1, expiry: 20, supplier: '钙镁渣/3' },
    ]),
  },
  {
    itemId: 'pi-lp-tail',
    warehouse: '沉锂尾液罐区',
    locationId: 'tank-lp-tail',
    sourceType: 'output',
    lots: releasedLots([
      { qty: 100, content: 0.005, age: 3, expiry: 12, supplier: '沉锂尾液/1' },
      { qty: 80, content: 0.004, age: 2, expiry: 10, supplier: '沉锂尾液/2' },
      { qty: 60, content: 0.006, age: 1, expiry: 8, supplier: '沉锂尾液/3' },
    ]),
  },
  {
    itemId: 'pi-lp-decarb',
    warehouse: '沉锂尾液罐区',
    locationId: 'tank-lp-tail',
    sourceType: 'output',
    lots: releasedLots([
      { qty: 100, content: 0.004, age: 3, expiry: 12, supplier: '脱碳液/1' },
      { qty: 80, content: 0.0035, age: 2, expiry: 10, supplier: '脱碳液/2' },
      { qty: 60, content: 0.0045, age: 1, expiry: 8, supplier: '脱碳液/3' },
    ]),
  },
  {
    itemId: 'pi-lp-dephos',
    warehouse: '沉锂尾液罐区',
    locationId: 'tank-lp-tail',
    sourceType: 'output',
    lots: releasedLots([
      { qty: 100, content: 0.003, age: 3, expiry: 12, supplier: '脱磷液/1' },
      { qty: 80, content: 0.0025, age: 2, expiry: 10, supplier: '脱磷液/2' },
      { qty: 60, content: 0.0035, age: 1, expiry: 8, supplier: '脱磷液/3' },
    ]),
  },
  {
    itemId: 'pi-lp-p-slag',
    warehouse: '渣场',
    locationId: 'yard-waste',
    sourceType: 'output',
    lots: releasedLots([
      { qty: 20, content: 0.008, age: 4, expiry: 40, supplier: '磷渣/1' },
      { qty: 15, content: 0.006, age: 2, expiry: 30, supplier: '磷渣/2' },
      { qty: 10, content: 0.01, age: 1, expiry: 20, supplier: '磷渣/3' },
    ]),
  },
  {
    itemId: 'pi-lp-li3po4',
    warehouse: '磷酸锂库',
    locationId: 'wh-lp-phosphate',
    sourceType: 'output',
    lots: releasedLots([
      { qty: 8, content: 0.92, age: 5, expiry: 180, supplier: '磷酸锂湿品/袋1' },
      { qty: 5, content: 0.9, age: 3, expiry: 160, supplier: '磷酸锂湿品/袋2' },
      { qty: 3, content: 0.93, age: 1, expiry: 40, supplier: '磷酸锂湿品/袋3' },
    ]),
  },
]

function masterOf(itemId) {
  const row = PROCESS_MASTER_ITEMS.find((item) => item.id === itemId)
  if (!row) throw new Error(`缺少主数据 ${itemId}`)
  return row
}

function money(master) {
  const price = Number(master.purchaseUnitPrice || master.unitPrice || 0)
  return price > 0 ? price : null
}

/** 稳定批次清单。同一天内多次调用结果一致。 */
export function buildProcessInventoryLots() {
  const today = dayjs().startOf('day')
  const seqByDay = new Map()
  const rows = []
  GROUPS.forEach((group) => {
    const master = masterOf(group.itemId)
    group.lots.forEach((lot, index) => {
      const produced = today.subtract(lot.age, 'day')
      const expiry = today.add(lot.expiry, 'day')
      const dayKey = produced.format('YYMMDD')
      const seq = (seqByDay.get(dayKey) || 0) + 1
      seqByDay.set(dayKey, seq)
      const released = lot.status === 'released'
      rows.push({
        id: `mb-${master.code}-${index + 1}`,
        batchNo: `B-${dayKey}-${String(seq).padStart(3, '0')}`,
        itemId: master.id,
        itemCode: master.code,
        itemName: master.name,
        specModel: master.specModel || '',
        unit: master.inventoryUnit || 'kg',
        qty: lot.qty,
        content: lot.content,
        status: lot.status,
        warehouse: group.warehouse,
        locationId: group.locationId,
        supplierBatchNo: lot.supplier,
        productionDate: produced.format('YYYY-MM-DD'),
        expiryDate: expiry.format('YYYY-MM-DD'),
        receivedAt: `${produced.format('YYYY-MM-DD')} ${index % 2 === 0 ? '09:20' : '14:10'}`,
        sourceType: group.sourceType,
        unitCost: money(master),
        qcNo: released
          ? `LLZJ-${produced.format('YYYYMMDD')}-${String(index + 1).padStart(2, '0')}`
          : '',
        /** 已放行演示批自带检验结论；完整检单见 buildProcessLotIncomingQcTasks */
        qcResult: released ? '合格' : '',
      })
    })
  })
  return rows
}

/** 为流程库存已放行批次生成已完成的来料化验单，便于投料点开详情。 */
export function buildProcessLotIncomingQcTasks() {
  const lots = buildProcessInventoryLots().filter((lot) => lot.status === 'released' && lot.qcNo)
  return lots.map((lot, index) => ({
    id: `qctask-proc-lot-${lot.id}`,
    qcNo: lot.qcNo,
    bizScope: '来料质检',
    qcStatus: '已完成',
    qcResult: '质检通过',
    sourceType: 'process_inventory',
    sourceDocNo: lot.batchNo,
    supplier: lot.supplierBatchNo || '',
    itemCode: lot.itemCode || '',
    itemName: lot.itemName || '',
    unit: lot.unit || 'kg',
    remark: `流程库存演示 · 批次 ${lot.batchNo}`,
    inspector: '质检员',
    inspectedAt: lot.receivedAt || '',
    lineItems: [
      {
        id: `qtl-proc-lot-${index + 1}`,
        itemCode: lot.itemCode || '',
        itemName: lot.itemName || '',
        unit: lot.unit || 'kg',
        batchNo: lot.batchNo,
        stockBatchNo: lot.batchNo,
        supplierBatchNo: lot.supplierBatchNo || '',
        receiptQty: lot.qty,
        inspectQty: Math.max(0.1, Number((Number(lot.qty) * 0.01).toFixed(3))),
        lineConclusion: '合格',
      },
    ],
    createdAt: lot.receivedAt || '',
    updatedAt: lot.receivedAt || '',
  }))
}

/** 库存台账批次。数量记在 currentLength，与现有批次账本一致。 */
export function cloneProcessStockBatches() {
  return buildProcessInventoryLots().map((lot) => {
    const sourceType =
      lot.sourceType === 'output'
        ? '产出入库'
        : lot.sourceType === 'customer'
          ? '客供入库'
          : '采购入库'
    const isPurchase = lot.sourceType === 'purchase' || lot.sourceType === 'customer'
    return {
      id: `bat-${lot.id}`,
      batchNo: lot.batchNo,
      parentBatchId: '',
      warehouse: lot.warehouse,
      itemCode: lot.itemCode,
      itemName: lot.itemName,
      currentLength: lot.qty,
      inboundQty: lot.qty,
      // 产出入库只记库存建账量；采购点收量仅采购/客供写入
      inboundPurchaseQty: isPurchase ? lot.qty : null,
      purchaseUnit: isPurchase ? lot.unit : undefined,
      unit: lot.unit,
      status: '在库',
      sourceType,
      sourceDocNo: lot.supplierBatchNo,
      unitCost: lot.unitCost,
      createdAt: `${lot.productionDate}T01:00:00.000Z`,
      updatedAt: `${lot.receivedAt.replace(' ', 'T')}:00.000Z`,
      attrs: {
        specModel: lot.specModel,
        content: lot.content,
        expiryDate: lot.expiryDate,
        supplierBatchNo: lot.supplierBatchNo,
        processStatus: lot.status,
      },
    }
  })
}
