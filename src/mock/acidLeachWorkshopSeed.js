/**
 * 酸浸车间作业指导书（2026-03）拆成的配方与路线。
 *
 * 数量是按「精卤水一槽 150 吨」对齐后的经验值，工艺书没给的单耗在这里补上：
 * - 含锂黑粉一槽按 150 吨（与精卤水同一槽次规模，书里没有这个吨数）
 * - 低酸水按固液比 1:2，清水 1 m³ = 1000 kg
 * - 一次洗涤底水 110 m³、黄渣洗涤底水 40 m³，按清水折公斤，不随黑粉比例再缩放
 * - 浓硫酸、石灰浆、高酸水、双氧水是一槽经验量，现场按 pH / 铁含量改实投
 * - 双氧水工艺书公式 M=1.8×体积×铁含量，按铁 2 g/L、体积约 125 m³ 估成 450 kg
 */

import dayjs from 'dayjs'
import { createEmptyGrid } from '@/utils/processRouteGrid'
import {
  ROUTE_LAYOUT_TOPOLOGY,
  ROUTE_PATH_MAIN,
  createRouteNode,
} from '@/utils/processRouteTopology'

const STAMP = '2026-12-10 16:00'
const EQ_REACT = 'eq-d-2'
const EQ_SLURRY = 'eq-d-1'
const EQ_PRESS = 'eq-d-3'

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
  const row = {
    stepNo,
    name,
    processName,
    processId: '',
    equipmentCategory: equipmentIds[0] === EQ_PRESS ? '分离设备' : '反应设备',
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

export function acidLeachFormulas() {
  return [
    formulaShell({
      id: 'formula-al-slurry',
      formulaNo: 'PF-AL-001',
      name: '酸浸投料浆化',
      itemId: 'pi-al-slurry',
      lineageId: 'lineage-al-slurry',
      baseBatchQty: 450000,
      theoreticalYield: 0.98,
      routeId: 'route-al-01',
      log: '一槽含锂黑粉 150 吨，低酸水按固液比 1:2 记 300 吨。基准批量是浆料总重 450 吨。',
      outputs: [
        {
          role: 'main',
          itemId: 'pi-al-slurry',
          expectedQty: 441000,
          stepNo: 1,
          ...downstream('formula-al-leach1'),
        },
      ],
      lines: [
        feed({
          itemId: 'pi-black-powder',
          feedQty: 150000,
          feedSequence: 1,
          stepNo: 1,
          content: 0.015,
          isKeyMaterial: true,
          tolerance: 0.03,
        }),
        feed({
          itemId: 'pi-al-low-acid',
          feedQty: 300000,
          feedSequence: 2,
          stepNo: 1,
          isAuxiliary: true,
          content: 0.02,
        }),
      ],
      steps: [
        step(
          1,
          '投料浆化',
          '投料浆化',
          [EQ_SLURRY],
          [{ name: '浆化时间', unit: 'min', target: 5, min: 5, max: 10 }],
        ),
      ],
    }),
    formulaShell({
      id: 'formula-al-leach1',
      formulaNo: 'PF-AL-002',
      name: '一次酸浸',
      itemId: 'pi-al-crude-brine',
      lineageId: 'lineage-al-leach1',
      baseBatchQty: 180000,
      theoreticalYield: 0.96,
      routeId: 'route-al-02',
      log: '主产品粗卤水一槽 180 吨是经验值。含锂浆料一槽吃 420 吨，少于浆化一槽产出的 441 吨，同样的浆料可以多开一槽。浓硫酸 30 吨、石灰浆 6 吨、高酸水 90 吨都按 pH 和液位调整，允差放大。',
      outputs: [
        {
          role: 'main',
          itemId: 'pi-al-crude-brine',
          expectedQty: 172800,
          stepNo: 5,
          assayScopes: ['成品检'],
          assayHardGate: false,
          ...downstream('formula-al-neut'),
        },
        {
          role: 'by',
          itemId: 'pi-al-leach1-slag',
          expectedQty: 90000,
          stepNo: 5,
          ...downstream('formula-al-leach2'),
        },
      ],
      lines: [
        feed({
          itemId: 'pi-al-slurry',
          feedQty: 420000,
          feedSequence: 1,
          stepNo: 1,
          isKeyMaterial: true,
          tolerance: 0.05,
        }),
        feed({
          itemId: 'pi-al-high-acid',
          feedQty: 90000,
          feedSequence: 2,
          stepNo: 2,
          isAuxiliary: true,
          tolerance: 0.3,
          content: 0.08,
        }),
        feed({
          itemId: 'pi-sulfuric',
          feedQty: 30000,
          feedSequence: 3,
          stepNo: 3,
          isAuxiliary: true,
          tolerance: 0.3,
          content: 0.98,
        }),
        feed({
          itemId: 'pi-al-lime',
          feedQty: 6000,
          feedSequence: 4,
          stepNo: 4,
          isAuxiliary: true,
          tolerance: 0.3,
          content: 0.2,
        }),
      ],
      steps: [
        step(1, '进料', '一次酸浸', [EQ_REACT]),
        step(2, '补高酸', '一次酸浸', [EQ_REACT]),
        step(
          3,
          '加浓硫酸',
          '一次酸浸',
          [EQ_REACT],
          [
            { name: 'pH', unit: '', target: 3.2, min: 3.0, max: 3.5 },
            { name: '反应时间', unit: 'min', target: 120, min: 120, max: 180 },
          ],
        ),
        step(
          4,
          '石灰回调',
          '一次酸浸',
          [EQ_REACT],
          [
            { name: 'pH', unit: '', target: 4.8, min: 4.5, max: 5.0 },
            { name: '反应时间', unit: 'min', target: 30, min: 30, max: 60 },
          ],
        ),
        step(
          5,
          '压滤',
          '压滤',
          [EQ_PRESS],
          [],
          releaseAssay('pqc-al-leach1-release', '渣锂 Li2O≤0.5% 才能压滤'),
        ),
      ],
    }),
    formulaShell({
      id: 'formula-al-leach2',
      formulaNo: 'PF-AL-003',
      name: '二次酸浸',
      itemId: 'pi-al-leach2-slag',
      lineageId: 'lineage-al-leach2',
      baseBatchQty: 90000,
      theoreticalYield: 0.9,
      routeId: 'route-al-03',
      log: '主产品是二次酸浸渣。滤液记高酸水 100 吨，回到一次酸浸，不另开指令。硫酸 18 吨是 pH 2.5～3.0 的经验量。',
      outputs: [
        {
          role: 'main',
          itemId: 'pi-al-leach2-slag',
          expectedQty: 81000,
          stepNo: 3,
          ...downstream('formula-al-wash1'),
        },
        {
          role: 'recycle',
          itemId: 'pi-al-high-acid',
          expectedQty: 100000,
          stepNo: 3,
        },
      ],
      lines: [
        feed({
          itemId: 'pi-al-leach1-slag',
          feedQty: 90000,
          feedSequence: 1,
          stepNo: 1,
          isKeyMaterial: true,
        }),
        feed({
          itemId: 'pi-sulfuric',
          feedQty: 18000,
          feedSequence: 2,
          stepNo: 2,
          isAuxiliary: true,
          tolerance: 0.3,
          content: 0.98,
        }),
      ],
      steps: [
        step(1, '进料', '二次酸浸', [EQ_REACT]),
        step(
          2,
          '加硫酸',
          '二次酸浸',
          [EQ_REACT],
          [
            { name: 'pH', unit: '', target: 2.8, min: 2.5, max: 3.0 },
            { name: '反应时间', unit: 'min', target: 120, min: 120, max: 180 },
          ],
        ),
        step(
          3,
          '压滤',
          '压滤',
          [EQ_PRESS],
          [],
          releaseAssay('pqc-al-leach2-release', '渣锂 Li2O≤0.2% 才能压滤'),
        ),
      ],
    }),
    formulaShell({
      id: 'formula-al-wash1',
      formulaNo: 'PF-AL-004',
      name: '一次洗涤',
      itemId: 'pi-al-wash1-slag',
      lineageId: 'lineage-al-wash1',
      baseBatchQty: 81000,
      theoreticalYield: 0.9,
      routeId: 'route-al-04',
      log: '底水固定 110 m³（110 吨清水），是满槽操作点，不按黑粉比例缩放。二次酸浸渣一槽吃 85 吨，多于上一槽交出的 81 吨，所以槽数比二次酸浸少。硫酸按 pH 3.5～4.0 估 3 吨。',
      outputs: [
        {
          role: 'main',
          itemId: 'pi-al-wash1-slag',
          expectedQty: 72900,
          stepNo: 3,
          ...downstream('formula-al-wash2'),
        },
        {
          role: 'recycle',
          itemId: 'pi-wash-water',
          expectedQty: 105000,
          stepNo: 3,
        },
      ],
      lines: [
        feed({
          itemId: 'pi-al-leach2-slag',
          feedQty: 85000,
          feedSequence: 1,
          stepNo: 1,
          isKeyMaterial: true,
        }),
        feed({
          itemId: 'pi-wash-water',
          feedQty: 110000,
          feedSequence: 2,
          stepNo: 1,
          isAuxiliary: true,
          content: 0.004,
        }),
        feed({
          itemId: 'pi-sulfuric',
          feedQty: 3000,
          feedSequence: 3,
          stepNo: 2,
          isAuxiliary: true,
          tolerance: 0.3,
          content: 0.98,
        }),
      ],
      steps: [
        step(
          1,
          '加底水卸渣',
          '一次洗涤',
          [EQ_SLURRY],
          [{ name: '底水', unit: 'm³', target: 110, min: 110, max: 110 }],
        ),
        step(
          2,
          '加酸反应',
          '一次洗涤',
          [EQ_SLURRY],
          [
            { name: 'pH', unit: '', target: 3.8, min: 3.5, max: 4.0 },
            { name: '反应时间', unit: 'min', target: 60, min: 60, max: 120 },
          ],
        ),
        step(
          3,
          '压滤',
          '压滤',
          [EQ_PRESS],
          [],
          releaseAssay('pqc-al-wash1-release', '渣锂 Li2O≤0.2% 才能压滤'),
        ),
      ],
    }),
    formulaShell({
      id: 'formula-al-wash2',
      formulaNo: 'PF-AL-005',
      name: '二次洗涤',
      itemId: 'pi-al-black-slag',
      lineageId: 'lineage-al-wash2',
      baseBatchQty: 72900,
      theoreticalYield: 0.95,
      routeId: 'route-al-05',
      log: '主产品黑渣入库。一次洗渣一槽吃 70 吨，少于上一槽交出的 72.9 吨，所以槽数比一次洗涤多。洗涤水按冷凝水 20 吨估，洗不净把时间加到 30 分钟，不另加一行投料。',
      outputs: [
        {
          role: 'main',
          itemId: 'pi-al-black-slag',
          expectedQty: 69255,
          stepNo: 2,
          assayScopes: ['成品检'],
          assayHardGate: true,
        },
        {
          role: 'recycle',
          itemId: 'pi-wash-water',
          expectedQty: 18000,
          stepNo: 2,
        },
      ],
      lines: [
        feed({
          itemId: 'pi-al-wash1-slag',
          feedQty: 70000,
          feedSequence: 1,
          stepNo: 1,
          isKeyMaterial: true,
        }),
        feed({
          itemId: 'pi-wash-water',
          feedQty: 20000,
          feedSequence: 2,
          stepNo: 1,
          isAuxiliary: true,
          tolerance: 0.5,
          content: 0.004,
        }),
      ],
      steps: [
        step(
          1,
          '进料洗涤',
          '二次洗涤',
          [EQ_PRESS],
          [{ name: '洗涤时间', unit: 'min', target: 25, min: 25, max: 30 }],
        ),
        step(
          2,
          '压榨卸渣',
          '二次洗涤',
          [EQ_PRESS],
          [{ name: '压榨压力', unit: 'MPa', target: 1.1, min: 1.1, max: 1.2 }],
          releaseAssay('pqc-al-wash2-release', '渣锂总 Li2O≤0.4%'),
        ),
      ],
    }),
    formulaShell({
      id: 'formula-al-neut',
      formulaNo: 'PF-AL-006',
      name: '中和除杂',
      itemId: 'pi-al-refined-brine',
      lineageId: 'lineage-al-neut',
      baseBatchQty: 150000,
      theoreticalYield: 0.97,
      routeId: 'route-al-06',
      log: '精卤水一槽基准批量 150 吨。粗卤水一槽吃 180 吨，多于一次酸浸一槽交出的 172.8 吨，所以槽数比一次酸浸少。双氧水 450 kg 是按 M=1.8×125 m³×2 g/L 估的，过账按本槽铁含量改。',
      outputs: [
        {
          role: 'main',
          itemId: 'pi-al-refined-brine',
          expectedQty: 145500,
          stepNo: 3,
          assayScopes: ['成品检'],
          assayHardGate: true,
        },
        {
          role: 'waste',
          itemId: 'pi-al-yellow-slag',
          expectedQty: 12000,
          stepNo: 3,
          ...downstream('formula-al-yellow'),
        },
      ],
      lines: [
        feed({
          itemId: 'pi-al-crude-brine',
          feedQty: 180000,
          feedSequence: 1,
          stepNo: 1,
          isKeyMaterial: true,
          tolerance: 0.05,
          content: 0.018,
        }),
        feed({
          itemId: 'pi-al-h2o2',
          feedQty: 450,
          feedSequence: 2,
          stepNo: 2,
          isAuxiliary: true,
          tolerance: 0.5,
          content: 0.27,
        }),
        feed({
          itemId: 'pi-al-lime',
          feedQty: 8000,
          feedSequence: 3,
          stepNo: 2,
          isAuxiliary: true,
          tolerance: 0.3,
          content: 0.2,
        }),
      ],
      steps: [
        step(
          1,
          '进料通风',
          '中和除杂',
          [EQ_REACT],
          [{ name: '通风时间', unit: 'min', target: 120, min: 120, max: 150 }],
        ),
        step(
          2,
          '氧化调碱',
          '中和除杂',
          [EQ_REACT],
          [
            { name: 'pH', unit: '', target: 6.5, min: 6, max: 7 },
            { name: '反应时间', unit: 'min', target: 60, min: 30, max: 90 },
          ],
        ),
        step(
          3,
          '压滤',
          '压滤',
          [EQ_PRESS],
          [],
          releaseAssay('pqc-al-neut-release', 'Fe、Al≤0.005 g/L 才能压滤'),
        ),
      ],
    }),
    formulaShell({
      id: 'formula-al-yellow',
      formulaNo: 'PF-AL-007',
      name: '黄渣洗涤',
      itemId: 'pi-al-yellow-slag',
      lineageId: 'lineage-al-yellow',
      baseBatchQty: 12000,
      theoreticalYield: 0.9,
      routeId: 'route-al-07',
      log: '底水固定 40 m³。黄渣一槽吃 11.5 吨，少于中和一槽交出的 12 吨，所以槽数比中和多。硫酸只用于把 pH 调到 4～4.5，经验量 0.4 吨，过量会把黄渣溶掉。',
      outputs: [
        {
          role: 'main',
          itemId: 'pi-al-yellow-slag',
          expectedQty: 10800,
          stepNo: 2,
          assayScopes: ['成品检'],
          assayHardGate: false,
        },
        {
          role: 'recycle',
          itemId: 'pi-wash-water',
          expectedQty: 35000,
          stepNo: 2,
        },
      ],
      lines: [
        feed({
          itemId: 'pi-al-yellow-slag',
          feedQty: 11500,
          feedSequence: 1,
          stepNo: 1,
          isKeyMaterial: true,
        }),
        feed({
          itemId: 'pi-wash-water',
          feedQty: 40000,
          feedSequence: 2,
          stepNo: 1,
          isAuxiliary: true,
          content: 0.004,
        }),
        feed({
          itemId: 'pi-sulfuric',
          feedQty: 400,
          feedSequence: 3,
          stepNo: 1,
          isAuxiliary: true,
          tolerance: 0.4,
          content: 0.98,
        }),
      ],
      steps: [
        step(
          1,
          '浆化调酸',
          '黄渣洗涤',
          [EQ_PRESS],
          [
            { name: 'pH', unit: '', target: 4.2, min: 4, max: 4.5 },
            { name: '搅洗时间', unit: 'min', target: 60, min: 60, max: 90 },
            { name: '底水', unit: 'm³', target: 40, min: 40, max: 40 },
          ],
        ),
        step(
          2,
          '压滤洗涤',
          '黄渣洗涤',
          [EQ_PRESS],
          [
            { name: '洗涤时间', unit: 'min', target: 15, min: 15, max: 20 },
            { name: '压榨压力', unit: 'MPa', target: 1.1, min: 1.1, max: 1.2 },
          ],
        ),
      ],
    }),
  ]
}

const ACID_LEACH_ROUTES = [
  {
    id: 'route-al-01',
    code: 'GYLX0013',
    name: '酸浸投料浆化',
    itemId: 'pi-al-slurry',
    itemName: '含锂浆料',
    itemCode: 'IM-AL-SLURRY',
    steps: [['投料浆化', EQ_SLURRY]],
  },
  {
    id: 'route-al-02',
    code: 'GYLX0014',
    name: '一次酸浸',
    itemId: 'pi-al-crude-brine',
    itemName: '粗卤水',
    itemCode: 'IM-AL-CRUDE',
    steps: [
      ['一次酸浸', EQ_REACT],
      ['压滤', EQ_PRESS],
    ],
  },
  {
    id: 'route-al-03',
    code: 'GYLX0015',
    name: '二次酸浸',
    itemId: 'pi-al-leach2-slag',
    itemName: '二次酸浸渣',
    itemCode: 'BP-AL-LEACH2',
    steps: [
      ['二次酸浸', EQ_REACT],
      ['压滤', EQ_PRESS],
    ],
  },
  {
    id: 'route-al-04',
    code: 'GYLX0016',
    name: '一次洗涤',
    itemId: 'pi-al-wash1-slag',
    itemName: '一次洗渣',
    itemCode: 'IM-AL-WASH1',
    steps: [
      ['一次洗涤', EQ_SLURRY],
      ['压滤', EQ_PRESS],
    ],
  },
  {
    id: 'route-al-05',
    code: 'GYLX0017',
    name: '二次洗涤',
    itemId: 'pi-al-black-slag',
    itemName: '黑渣',
    itemCode: 'WS-AL-BLACK',
    steps: [['二次洗涤', EQ_PRESS]],
  },
  {
    id: 'route-al-06',
    code: 'GYLX0018',
    name: '中和除杂',
    itemId: 'pi-al-refined-brine',
    itemName: '精卤水',
    itemCode: 'IM-AL-REFINED',
    steps: [
      ['中和除杂', EQ_REACT],
      ['压滤', EQ_PRESS],
    ],
  },
  {
    id: 'route-al-07',
    code: 'GYLX0019',
    name: '黄渣洗涤',
    itemId: 'pi-al-yellow-slag',
    itemName: '黄渣',
    itemCode: 'WS-AL-YELLOW',
    steps: [['黄渣洗涤', EQ_PRESS]],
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

/** 已有同编号路线时不覆盖。工序按名称绑定，避免种子序号变化对不上。 */
export function ensureAcidLeachRoutes() {
  const list = getProcessRouteState().routes
  const now = dayjs().format('YYYY-MM-DD HH:mm:ss')
  ACID_LEACH_ROUTES.forEach((item) => {
    if (list.some((row) => row.id === item.id || row.code === item.code)) return
    const nodes = item.steps.map(([name, equipmentId], index) =>
      createRouteNode({
        id: `prn-${item.id}-${index + 1}`,
        seq: index + 1,
        pathKind: ROUTE_PATH_MAIN,
        processId: getProcessByName(name)?.id || '',
        name,
        equipmentIds: [equipmentId],
        equipmentCategory: equipmentId === EQ_PRESS ? '分离设备' : '反应设备',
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
      remark: '酸浸车间作业指导书。一槽精卤水基准 150 吨，前后段分开，不串成一条路线。',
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
