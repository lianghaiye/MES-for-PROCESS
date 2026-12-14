/**
 * 沉锂车间作业指导书（2026-03，磷酸锂路线）拆成的配方与路线。
 *
 * 成品是磷酸锂，不是工业级碳酸锂。书里的标准槽次是体积，不是 150 吨：
 * - 一次净化、二次净化、脱碳、除磷各进 50 立方米
 * - 沉锂进二次净化液 40 立方米，另加底水 10 立方米
 * - 卤水按 1.2 吨/立方米折公斤；尾水和脱碳后液按约 1 吨/立方米
 *
 * 化验公式没有来料浓度，下面单耗是按假定浓度算的经验值，允差放大，现场改实投：
 * - 除氟剂 M=33×F×50，按进料 F=0.2 g/L 记 330 kg
 * - 纯碱 M=3.4×Ca×50，按 Ca=1.5 g/L 记 255 kg
 * - 磷酸三钠 M=7.7×Li2O×40，按 Li2O=12 g/L 记 3696 kg；沉锂剂另记 500 kg 作搭配
 * - 聚合硫酸铁 M=1.2×P×50，按 P=2 g/L 记 120 kg
 * - 磷酸锂湿品约 2 吨/槽：12 g/L × 40 m³ 折成磷酸锂，收率约 95%，再加晶种 90 kg，水分 8%
 * - 氟渣 1.5 吨、钙镁渣 4 吨、磷渣 0.8 吨，书里没有渣量
 * - MVR 正文缺失，按现有工序说明浓缩约 10 倍
 */

import dayjs from 'dayjs'
import { createEmptyGrid } from '@/utils/processRouteGrid'
import {
  ROUTE_LAYOUT_TOPOLOGY,
  ROUTE_PATH_MAIN,
  createRouteNode,
} from '@/utils/processRouteTopology'

const STAMP = '2026-12-10 18:20'
const EQ_SLURRY = 'eq-d-1'
const EQ_REACT = 'eq-d-2'
const EQ_PRESS = 'eq-d-3'
const EQ_SPIN = 'eq-d-4'
const EQ_MVR = 'eq-d-6'
const EQ_PACK = 'eq-d-7'

function feed(row) {
  return {
    ratio: null,
    lossRate: 0,
    tolerance: 0.05,
    convertByContent: false,
    content: 1,
    isKeyMaterial: false,
    isAuxiliary: false,
    ...row,
  }
}

function step(stepNo, name, processName, equipmentIds, params = [], assaySchemes) {
  const equipmentId = equipmentIds[0]
  let equipmentCategory = '反应设备'
  if (equipmentId === EQ_PACK) equipmentCategory = '计量灌装'
  else if (equipmentId !== EQ_REACT) equipmentCategory = '分离设备'
  const row = {
    stepNo,
    name,
    processName,
    processId: '',
    equipmentCategory,
    equipmentIds,
    params,
  }
  if (assaySchemes) row.assaySchemes = assaySchemes
  return row
}

function releaseAssay(id, remark) {
  return [
    {
      id,
      bizScope: '生产过程检',
      assayType: 'release',
      gateMode: 'hard',
      allowMultiple: true,
      remark,
    },
  ]
}

function downstream(formulaId) {
  return {
    downstreamSpawnEnabled: true,
    downstreamFormulaIds: [formulaId],
    downstreamFormulaId: formulaId,
    downstreamSpawnMode: 'manual',
  }
}

function formulaShell(row) {
  const { log, ...rest } = row
  return {
    version: 'V1.0',
    formulaType: 'standard',
    status: 'active',
    isDefault: true,
    creator: '系统管理员',
    createdAt: STAMP,
    updater: '系统管理员',
    updatedAt: STAMP,
    operationLogs: [
      {
        id: `flog-${row.id}`,
        operatedAt: STAMP,
        action: '审核发布',
        operator: '系统管理员',
        remark: log,
      },
    ],
    ...rest,
  }
}

export function precipitationFormulas() {
  return [
    formulaShell({
      id: 'formula-lp-pur1',
      formulaNo: 'PF-LP-001',
      name: '一次净化',
      itemId: 'pi-lp-pur1',
      lineageId: 'lineage-lp-pur1',
      baseBatchQty: 60000,
      theoreticalYield: 0.96,
      routeId: 'route-lp-01',
      log: '一槽精卤水 50 立方米，按 1.2 吨/立方米记 60 吨，基准批量是一次净化液 60 吨。除氟剂按 F=0.2 g/L 估 330 kg。',
      outputs: [
        {
          role: 'main',
          itemId: 'pi-lp-pur1',
          expectedQty: 57600,
          stepNo: 3,
          assayScopes: ['成品检'],
          assayHardGate: false,
          ...downstream('formula-lp-pur2'),
        },
        {
          role: 'by',
          itemId: 'pi-lp-f-slag',
          expectedQty: 1500,
          stepNo: 3,
          ...downstream('formula-lp-fwash'),
        },
      ],
      lines: [
        feed({
          itemId: 'pi-al-refined-brine',
          feedQty: 60000,
          feedSequence: 1,
          stepNo: 1,
          content: 0.02,
          isKeyMaterial: true,
        }),
        feed({
          itemId: 'pi-defluor',
          feedQty: 330,
          feedSequence: 2,
          stepNo: 2,
          isAuxiliary: true,
          tolerance: 0.8,
          content: 0.9,
        }),
        feed({
          itemId: 'pi-caustic',
          feedQty: 200,
          feedSequence: 3,
          stepNo: 2,
          isAuxiliary: true,
          tolerance: 0.8,
          content: 0.99,
        }),
      ],
      steps: [
        step(
          1,
          '进料',
          '一次净化',
          [EQ_REACT],
          [{ name: '进料体积', unit: 'm³', target: 50, min: 50, max: 50 }],
        ),
        step(
          2,
          '除氟调碱',
          '一次净化',
          [EQ_REACT],
          [
            { name: 'pH', unit: '', target: 6.5, min: 6, max: 7 },
            { name: '反应时间', unit: 'min', target: 60, min: 60, max: 90 },
          ],
          releaseAssay('pqc-lp-pur1-f', '反应后 F 仍高则按公式补除氟剂，再反应 1 小时'),
        ),
        step(
          3,
          '压滤',
          '压滤',
          [EQ_PRESS],
          [],
          releaseAssay('pqc-lp-pur1-release', 'F≤0.03 g/L 后滤液进二次净化，渣进氟渣洗涤'),
        ),
      ],
    }),
    formulaShell({
      id: 'formula-lp-fwash',
      formulaNo: 'PF-LP-002',
      name: '氟渣洗涤',
      itemId: 'pi-lp-f-slag',
      lineageId: 'lineage-lp-fwash',
      baseBatchQty: 1500,
      theoreticalYield: 0.9,
      routeId: 'route-lp-02',
      log: '底水 5 立方米。洗液去脱碳，不进 MVR 前液。渣量 1.5 吨是经验值。',
      outputs: [
        {
          role: 'main',
          itemId: 'pi-lp-f-slag',
          expectedQty: 1350,
          stepNo: 2,
          assayScopes: ['成品检'],
          assayHardGate: false,
        },
        {
          role: 'recycle',
          itemId: 'pi-wash-water',
          expectedQty: 4500,
          stepNo: 2,
        },
      ],
      lines: [
        feed({
          itemId: 'pi-lp-f-slag',
          feedQty: 1500,
          feedSequence: 1,
          stepNo: 1,
          isKeyMaterial: true,
        }),
        feed({
          itemId: 'pi-wash-water',
          feedQty: 5000,
          feedSequence: 2,
          stepNo: 1,
          isAuxiliary: true,
        }),
      ],
      steps: [
        step(
          1,
          '加底水搅洗',
          '氟渣洗涤',
          [EQ_PRESS],
          [
            { name: '底水', unit: 'm³', target: 5, min: 5, max: 5 },
            { name: '搅洗时间', unit: 'min', target: 30, min: 30, max: 40 },
          ],
        ),
        step(2, '压滤', '压滤', [EQ_PRESS]),
      ],
    }),
    formulaShell({
      id: 'formula-lp-pur2',
      formulaNo: 'PF-LP-003',
      name: '二次净化',
      itemId: 'pi-lp-pur2',
      lineageId: 'lineage-lp-pur2',
      baseBatchQty: 60000,
      theoreticalYield: 0.94,
      routeId: 'route-lp-03',
      log: '一槽 50 立方米。纯碱按 Ca=1.5 g/L 估 255 kg。片碱调到 pH 12，2500 kg 是经验值。',
      outputs: [
        {
          role: 'main',
          itemId: 'pi-lp-pur2',
          expectedQty: 56400,
          stepNo: 4,
          assayScopes: ['成品检'],
          assayHardGate: true,
          ...downstream('formula-lp-precip'),
        },
        {
          role: 'by',
          itemId: 'pi-lp-camg-slag',
          expectedQty: 4000,
          stepNo: 4,
          ...downstream('formula-lp-camg'),
        },
      ],
      lines: [
        feed({
          itemId: 'pi-lp-pur1',
          feedQty: 60000,
          feedSequence: 1,
          stepNo: 1,
          content: 0.02,
          isKeyMaterial: true,
        }),
        feed({
          itemId: 'pi-soda',
          feedQty: 255,
          feedSequence: 2,
          stepNo: 2,
          isAuxiliary: true,
          tolerance: 0.8,
          content: 0.99,
        }),
        feed({
          itemId: 'pi-caustic',
          feedQty: 2500,
          feedSequence: 3,
          stepNo: 3,
          isAuxiliary: true,
          tolerance: 0.4,
          content: 0.99,
        }),
      ],
      steps: [
        step(
          1,
          '进料升温',
          '二次净化',
          [EQ_REACT],
          [
            { name: '进料体积', unit: 'm³', target: 50, min: 50, max: 50 },
            { name: '温度', unit: '℃', target: 60, min: 55, max: 65 },
          ],
        ),
        step(
          2,
          '加纯碱',
          '二次净化',
          [EQ_REACT],
          [{ name: '反应时间', unit: 'min', target: 30, min: 30, max: 40 }],
        ),
        step(
          3,
          '加片碱',
          '二次净化',
          [EQ_REACT],
          [
            { name: 'pH', unit: '', target: 12, min: 11.5, max: 12.5 },
            { name: '反应时间', unit: 'min', target: 60, min: 60, max: 90 },
          ],
        ),
        step(
          4,
          '压滤',
          '压滤',
          [EQ_PRESS],
          [],
          releaseAssay('pqc-lp-pur2-release', 'Ca≤0.05 g/L，Mg≤0.03 g/L，F 复测合格后去沉锂'),
        ),
      ],
    }),
    formulaShell({
      id: 'formula-lp-camg',
      formulaNo: 'PF-LP-004',
      name: '钙镁渣洗涤',
      itemId: 'pi-lp-camg-slag',
      lineageId: 'lineage-lp-camg',
      baseBatchQty: 4000,
      theoreticalYield: 0.85,
      routeId: 'route-lp-04',
      log: '底水 5 立方米。洗液去脱碳。渣量 4 吨是经验值。',
      outputs: [
        {
          role: 'main',
          itemId: 'pi-lp-camg-slag',
          expectedQty: 3400,
          stepNo: 2,
          assayScopes: ['成品检'],
          assayHardGate: false,
        },
        {
          role: 'recycle',
          itemId: 'pi-wash-water',
          expectedQty: 4500,
          stepNo: 2,
        },
      ],
      lines: [
        feed({
          itemId: 'pi-lp-camg-slag',
          feedQty: 4000,
          feedSequence: 1,
          stepNo: 1,
          isKeyMaterial: true,
        }),
        feed({
          itemId: 'pi-wash-water',
          feedQty: 5000,
          feedSequence: 2,
          stepNo: 1,
          isAuxiliary: true,
        }),
      ],
      steps: [
        step(
          1,
          '加底水搅洗',
          '钙镁渣洗涤',
          [EQ_PRESS],
          [
            { name: '底水', unit: 'm³', target: 5, min: 5, max: 5 },
            { name: '搅洗时间', unit: 'min', target: 30, min: 30, max: 40 },
          ],
        ),
        step(2, '压滤', '压滤', [EQ_PRESS]),
      ],
    }),
    formulaShell({
      id: 'formula-lp-precip',
      formulaNo: 'PF-LP-005',
      name: '磷酸锂沉锂',
      itemId: 'pi-lp-li3po4',
      lineageId: 'lineage-lp-precip',
      baseBatchQty: 48000,
      theoreticalYield: 0.042,
      routeId: 'route-lp-05',
      log: '基准批量是二次净化液 40 立方米（48 吨），不是磷酸锂重量。磷酸三钠按 Li2O=12 g/L 估 3696 kg，沉锂剂 500 kg 为搭配量，晶种取 80～100 kg 的中值 90 kg。湿品 2016 kg。',
      outputs: [
        {
          role: 'main',
          itemId: 'pi-lp-li3po4',
          expectedQty: 2016,
          stepNo: 6,
          assayScopes: ['成品检'],
          assayHardGate: true,
        },
        {
          role: 'recycle',
          itemId: 'pi-lp-tail',
          expectedQty: 50000,
          stepNo: 3,
        },
      ],
      lines: [
        feed({
          itemId: 'pi-lp-pur2',
          feedQty: 48000,
          feedSequence: 1,
          stepNo: 2,
          content: 0.018,
          isKeyMaterial: true,
        }),
        feed({
          itemId: 'pi-wash-water',
          feedQty: 10000,
          feedSequence: 2,
          stepNo: 1,
          isAuxiliary: true,
        }),
        feed({
          itemId: 'pi-lp-tsp',
          feedQty: 3696,
          feedSequence: 3,
          stepNo: 1,
          isAuxiliary: true,
          tolerance: 0.5,
          content: 0.98,
        }),
        feed({
          itemId: 'pi-lp-agent',
          feedQty: 500,
          feedSequence: 4,
          stepNo: 1,
          isAuxiliary: true,
          tolerance: 0.5,
        }),
        feed({
          itemId: 'pi-lp-li3po4',
          feedQty: 90,
          feedSequence: 5,
          stepNo: 1,
          tolerance: 0.12,
          content: 0.92,
        }),
        feed({
          itemId: 'pi-wash-water',
          feedQty: 5000,
          feedSequence: 6,
          stepNo: 4,
          isAuxiliary: true,
          tolerance: 0.2,
        }),
      ],
      steps: [
        step(
          1,
          '配底水与药剂',
          '磷酸锂沉锂',
          [EQ_REACT],
          [
            { name: '底水', unit: 'm³', target: 10, min: 10, max: 10 },
            { name: 'pH', unit: '', target: 11, min: 10.5, max: 11.5 },
            { name: '晶种', unit: 'kg', target: 90, min: 80, max: 100 },
          ],
        ),
        step(
          2,
          '进料升温反应',
          '磷酸锂沉锂',
          [EQ_REACT],
          [
            { name: '进料体积', unit: 'm³', target: 40, min: 40, max: 40 },
            { name: '温度', unit: '℃', target: 90, min: 85, max: 95 },
            { name: '反应时间', unit: 'min', target: 60, min: 60, max: 90 },
          ],
        ),
        step(
          3,
          '压滤',
          '压滤',
          [EQ_PRESS],
          [],
          releaseAssay(
            'pqc-lp-precip-release',
            '尾水 Li2O≤0.5 g/L，P≤0.5 g/L。锂高补药剂，磷高补卤水',
          ),
        ),
        step(
          4,
          '浆洗',
          '磷酸锂浆洗',
          [EQ_SLURRY],
          [
            { name: '底水', unit: 'm³', target: 5, min: 5, max: 5 },
            { name: '搅洗时间', unit: 'min', target: 30, min: 30, max: 40 },
          ],
        ),
        step(
          5,
          '离心',
          '离心',
          [EQ_SPIN],
          [
            { name: '浆料温度', unit: '℃', target: 85, min: 80, max: 90 },
            { name: 'pH', unit: '', target: 10, min: 9, max: 11 },
            { name: '洗涤时间', unit: 'min', target: 8, min: 5, max: 10 },
            { name: '脱水时间', unit: 'min', target: 12, min: 10, max: 15 },
            { name: '水分', unit: '%', target: 8, min: 0, max: 8 },
          ],
          releaseAssay('pqc-lp-spin-release', '湿品水分≤8%，Na+、Cl-≤0.05%'),
        ),
        step(
          6,
          '打包入库',
          '包装',
          [EQ_PACK],
          [{ name: '单包净重', unit: 'kg', target: 800, min: 800, max: 800 }],
        ),
      ],
    }),
    formulaShell({
      id: 'formula-lp-decarb',
      formulaNo: 'PF-LP-006',
      name: '脱碳',
      itemId: 'pi-lp-decarb',
      lineageId: 'lineage-lp-decarb',
      baseBatchQty: 50000,
      theoreticalYield: 0.98,
      routeId: 'route-lp-06',
      log: '一槽 50 立方米，把沉锂尾水和两路洗液合批，不按沉锂一槽一对一。硫酸 800 kg 是把 pH 调到 3～4 的经验值。',
      outputs: [
        {
          role: 'main',
          itemId: 'pi-lp-decarb',
          expectedQty: 49000,
          stepNo: 2,
          assayScopes: ['成品检'],
          assayHardGate: true,
          ...downstream('formula-lp-dephos'),
        },
      ],
      lines: [
        feed({
          itemId: 'pi-lp-tail',
          feedQty: 50000,
          feedSequence: 1,
          stepNo: 1,
          isKeyMaterial: true,
          content: 0.0004,
        }),
        feed({
          itemId: 'pi-sulfuric',
          feedQty: 800,
          feedSequence: 2,
          stepNo: 1,
          isAuxiliary: true,
          tolerance: 0.5,
          content: 0.98,
        }),
      ],
      steps: [
        step(
          1,
          '进料加酸',
          '脱碳',
          [EQ_REACT],
          [
            { name: '进料体积', unit: 'm³', target: 50, min: 50, max: 50 },
            { name: 'pH', unit: '', target: 3.5, min: 3, max: 4 },
          ],
        ),
        step(
          2,
          '反应转料',
          '脱碳',
          [EQ_REACT],
          [{ name: '反应时间', unit: 'min', target: 60, min: 60, max: 90 }],
          releaseAssay('pqc-lp-decarb-release', 'CO3≤0.05 g/L 后转去除磷'),
        ),
      ],
    }),
    formulaShell({
      id: 'formula-lp-dephos',
      formulaNo: 'PF-LP-007',
      name: '除磷',
      itemId: 'pi-lp-dephos',
      lineageId: 'lineage-lp-dephos',
      baseBatchQty: 49000,
      theoreticalYield: 0.96,
      routeId: 'route-lp-07',
      log: '聚合硫酸铁按 P=2 g/L 估 120 kg。先调到 pH 4.5～5.5 反应，合格后再调回 6～7 压滤。磷渣在本配方内洗涤，不另开配方。',
      outputs: [
        {
          role: 'main',
          itemId: 'pi-lp-dephos',
          expectedQty: 47040,
          stepNo: 3,
          assayScopes: ['成品检'],
          assayHardGate: true,
          ...downstream('formula-lp-mvr'),
        },
        {
          role: 'waste',
          itemId: 'pi-lp-p-slag',
          expectedQty: 800,
          stepNo: 3,
        },
      ],
      lines: [
        feed({
          itemId: 'pi-lp-decarb',
          feedQty: 49000,
          feedSequence: 1,
          stepNo: 1,
          isKeyMaterial: true,
        }),
        feed({
          itemId: 'pi-pfs',
          feedQty: 120,
          feedSequence: 2,
          stepNo: 1,
          isAuxiliary: true,
          tolerance: 0.8,
          content: 0.12,
        }),
        feed({
          itemId: 'pi-caustic',
          feedQty: 400,
          feedSequence: 3,
          stepNo: 1,
          isAuxiliary: true,
          tolerance: 0.5,
          content: 0.99,
        }),
      ],
      steps: [
        step(
          1,
          '加铁调酸',
          '除磷',
          [EQ_REACT],
          [
            { name: '进料体积', unit: 'm³', target: 50, min: 48, max: 52 },
            { name: 'pH', unit: '', target: 5, min: 4.5, max: 5.5 },
            { name: '反应时间', unit: 'min', target: 60, min: 60, max: 90 },
          ],
        ),
        step(
          2,
          '回调中性',
          '除磷',
          [EQ_REACT],
          [{ name: 'pH', unit: '', target: 6.5, min: 6, max: 7 }],
        ),
        step(
          3,
          '压滤卸渣',
          '压滤',
          [EQ_PRESS],
          [],
          releaseAssay('pqc-lp-dephos-release', 'P≤0.05 g/L。滤液进 MVR，渣洗涤压榨后入库'),
        ),
      ],
    }),
    formulaShell({
      id: 'formula-lp-mvr',
      formulaNo: 'PF-LP-008',
      name: 'MVR浓缩',
      itemId: 'pi-mother-liquor',
      lineageId: 'lineage-lp-mvr',
      baseBatchQty: 47040,
      theoreticalYield: 0.1,
      routeId: 'route-lp-08',
      log: '工艺书有 MVR 岗位但没有操作步骤。按浓缩约 10 倍，主产品记沉锂母液。母液回到一次净化时当回流领用，不自动再开一次净化。',
      outputs: [
        {
          role: 'main',
          itemId: 'pi-mother-liquor',
          expectedQty: 4704,
          stepNo: 1,
          assayScopes: ['成品检'],
          assayHardGate: false,
        },
      ],
      lines: [
        feed({
          itemId: 'pi-lp-dephos',
          feedQty: 47040,
          feedSequence: 1,
          stepNo: 1,
          isKeyMaterial: true,
        }),
      ],
      steps: [
        step(
          1,
          '浓缩',
          'MVR浓缩',
          [EQ_MVR],
          [{ name: '浓缩倍数', unit: '倍', target: 10, min: 8, max: 12 }],
        ),
      ],
    }),
  ]
}

const PRECIP_ROUTES = [
  {
    id: 'route-lp-01',
    code: 'GYLX0020',
    name: '一次净化',
    itemId: 'pi-lp-pur1',
    itemName: '一次净化液',
    itemCode: 'IM-LP-PUR1',
    steps: [
      ['一次净化', EQ_REACT, '反应设备'],
      ['压滤', EQ_PRESS, '分离设备'],
    ],
  },
  {
    id: 'route-lp-02',
    code: 'GYLX0021',
    name: '氟渣洗涤',
    itemId: 'pi-lp-f-slag',
    itemName: '氟渣',
    itemCode: 'WS-LP-F',
    steps: [
      ['氟渣洗涤', EQ_PRESS, '分离设备'],
      ['压滤', EQ_PRESS, '分离设备'],
    ],
  },
  {
    id: 'route-lp-03',
    code: 'GYLX0022',
    name: '二次净化',
    itemId: 'pi-lp-pur2',
    itemName: '二次净化液',
    itemCode: 'IM-LP-PUR2',
    steps: [
      ['二次净化', EQ_REACT, '反应设备'],
      ['压滤', EQ_PRESS, '分离设备'],
    ],
  },
  {
    id: 'route-lp-04',
    code: 'GYLX0023',
    name: '钙镁渣洗涤',
    itemId: 'pi-lp-camg-slag',
    itemName: '钙镁渣',
    itemCode: 'WS-LP-CAMG',
    steps: [
      ['钙镁渣洗涤', EQ_PRESS, '分离设备'],
      ['压滤', EQ_PRESS, '分离设备'],
    ],
  },
  {
    id: 'route-lp-05',
    code: 'GYLX0024',
    name: '磷酸锂沉锂',
    itemId: 'pi-lp-li3po4',
    itemName: '磷酸锂',
    itemCode: 'FG-LP-LI3PO4',
    steps: [
      ['磷酸锂沉锂', EQ_REACT, '反应设备'],
      ['压滤', EQ_PRESS, '分离设备'],
      ['磷酸锂浆洗', EQ_SLURRY, '分离设备'],
      ['离心', EQ_SPIN, '分离设备'],
      ['包装', EQ_PACK, '计量灌装'],
    ],
  },
  {
    id: 'route-lp-06',
    code: 'GYLX0025',
    name: '脱碳',
    itemId: 'pi-lp-decarb',
    itemName: '脱碳液',
    itemCode: 'IM-LP-DECARB',
    steps: [['脱碳', EQ_REACT, '反应设备']],
  },
  {
    id: 'route-lp-07',
    code: 'GYLX0026',
    name: '除磷',
    itemId: 'pi-lp-dephos',
    itemName: '除磷液',
    itemCode: 'IM-LP-DEPHOS',
    steps: [
      ['除磷', EQ_REACT, '反应设备'],
      ['压滤', EQ_PRESS, '分离设备'],
    ],
  },
  {
    id: 'route-lp-08',
    code: 'GYLX0027',
    name: 'MVR浓缩',
    itemId: 'pi-mother-liquor',
    itemName: '沉锂母液',
    itemCode: 'RC-MOTHER-LIQ',
    steps: [['MVR浓缩', EQ_MVR, '分离设备']],
  },
]

function getProcessRouteState() {
  // eslint-disable-next-line global-require
  return require('@/store/processRouteStore').processRouteState
}

function getProcessByName(name) {
  // eslint-disable-next-line global-require
  return require('@/store/processConfigStore').getProcessByName(name)
}

/** 已有同编号路线时不覆盖。工序按名称绑定。 */
export function ensurePrecipitationRoutes() {
  const list = getProcessRouteState().routes
  const now = dayjs().format('YYYY-MM-DD HH:mm:ss')
  PRECIP_ROUTES.forEach((item) => {
    if (list.some((row) => row.id === item.id || row.code === item.code)) return
    const nodes = item.steps.map(([name, equipmentId, equipmentCategory], index) =>
      createRouteNode({
        id: `prn-${item.id}-${index + 1}`,
        seq: index + 1,
        pathKind: ROUTE_PATH_MAIN,
        processId: getProcessByName(name)?.id || '',
        name,
        equipmentIds: [equipmentId],
        equipmentCategory,
      }),
    )
    list.unshift({
      id: item.id,
      code: item.code,
      name: item.name,
      status: '使用中',
      applyScope: '单个物品',
      itemType: '产品',
      itemId: item.itemId,
      itemName: item.itemName,
      itemCode: item.itemCode,
      productDisplay: item.itemName,
      remark:
        '沉锂车间作业指导书，成品是磷酸锂。一次、二次净化各 50 立方米，沉锂取 40 立方米，尾水与洗液到脱碳再按 50 立方米合批。',
      layout: ROUTE_LAYOUT_TOPOLOGY,
      nodes,
      grid: createEmptyGrid(),
      stepPolicies: [],
      creator: '系统管理员',
      updater: '系统管理员',
      createdAt: now,
      updatedAt: now,
    })
  })
}
