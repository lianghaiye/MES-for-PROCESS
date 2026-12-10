/**
 * 设备模块 CSV 导入：模板下载、解析校验、写入 store
 * 列定义对齐原型 mes-device-prototype（分类 / 台账 / 点检项 / 保养项）
 */
import {
  addCategory,
  addDevice,
  addInspectionItem,
  addMaintainItem,
  equipmentState,
} from '@/store/equipmentStore'

/** 各导入类型的模板与说明 */
export const EQUIPMENT_IMPORT_KINDS = {
  categories: {
    label: '设备分类',
    file: '设备分类导入模板.csv',
    cols: ['分类名称', '上级分类', '分类编码'],
    sample: ['冲压设备', '生产设备', 'C0104'],
    notes: '上级分类留空则为一级；上级须已是一级分类名称；编码留空自动生成。',
  },
  devices: {
    label: '设备台账',
    file: '设备台账导入模板.csv',
    cols: [
      '设备名称',
      '设备分类',
      '设备型号',
      '安装位置',
      '责任人',
      '车间',
      '设备序列号',
      '设备编码',
    ],
    sample: [
      '注塑机',
      '机加工设备',
      '海天 HT-200',
      'B-03',
      '李强',
      '注塑车间',
      'HT200-2024-0088',
      '',
    ],
    notes: '设备编码留空自动生成；分类须与「设备分类」名称一致；设备序列号为厂家出厂号（可选）。',
  },
  inspItems: {
    label: '点检项',
    file: '点检项导入模板.csv',
    cols: ['点检项名称', '点检部位', '点检方法', '判定标准', '录入方式', '单位', '下限', '上限'],
    sample: ['油温检查', '液压油箱', '目视+测温', '35~55℃', '数值', '℃', '35', '55'],
    notes: '录入方式填「勾选」或「数值」（「布尔」等同勾选）；数值型可填下限/上限。',
  },
  mainItems: {
    label: '保养项',
    file: '保养项导入模板.csv',
    cols: ['保养项名称', '保养类型', '保养内容', '标准工时', '备件'],
    sample: ['液压油更换', '一级保养', '排空旧油并加注', '2.0', '46# 液压油'],
    notes: '保养类型填日常/一级/二级保养或外委校准；工时为小时小数；备件无则填「无」。',
  },
}

function csvCell(v) {
  const s = String(v == null ? '' : v)
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

/** 下载带 BOM 的 CSV 模板 */
export function downloadEquipmentImportTemplate(kind) {
  const conf = EQUIPMENT_IMPORT_KINDS[kind]
  if (!conf) return
  const rows = [conf.cols, conf.sample]
  const csv = `\uFEFF${rows.map((r) => r.map(csvCell).join(',')).join('\r\n')}`
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = conf.file
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  setTimeout(() => URL.revokeObjectURL(a.href), 3000)
}

/** 解析 CSV / 制表符文本为二维数组 */
export function parseEquipmentCsv(text) {
  const clean = String(text || '')
    .replace(/^\uFEFF/, '')
    .replace(/\r\n?/g, '\n')
  const lines = clean.split('\n').filter((l) => l.trim() !== '')
  if (!lines.length) return []
  const delim = /\t/.test(lines[0]) ? '\t' : /;/.test(lines[0]) ? ';' : ','
  return lines.map((line) => {
    const out = []
    let cur = ''
    let q = false
    for (let i = 0; i < line.length; i += 1) {
      const ch = line[i]
      if (ch === '"') {
        if (q && line[i + 1] === '"') {
          cur += '"'
          i += 1
        } else q = !q
      } else if (ch === delim && !q) {
        out.push(cur)
        cur = ''
      } else cur += ch
    }
    out.push(cur)
    return out.map((s) => s.trim())
  })
}

function colIndex(head, name) {
  return head.indexOf(name)
}

/**
 * 校验导入行，返回 { fatal, errs, rows }；rows 为可写入对象列表
 */
export function validateEquipmentImport(kind, table) {
  const conf = EQUIPMENT_IMPORT_KINDS[kind]
  if (!conf) return { fatal: true, errs: [{ line: 1, msg: '未知导入类型' }], rows: [] }
  const head = (table[0] || []).map((h) => String(h).replace(/\s/g, ''))
  const body = table.slice(1).filter((r) => r.some((c) => String(c).trim() !== ''))
  const col = (name) => colIndex(head, name)
  const errs = []
  const rows = []

  if (kind === 'categories') {
    if (col('分类名称') < 0) {
      return { fatal: true, errs: [{ line: 1, msg: '缺少列：分类名称' }], rows: [] }
    }
    body.forEach((r, i) => {
      const line = i + 2
      const name = (r[col('分类名称')] || '').trim()
      const parentName = col('上级分类') >= 0 ? (r[col('上级分类')] || '').trim() : ''
      const code = col('分类编码') >= 0 ? (r[col('分类编码')] || '').trim() : ''
      if (!name) {
        errs.push({ line, msg: '分类名称不能为空' })
        return
      }
      if (equipmentState.categories.some((c) => c.name === name)) {
        errs.push({ line, msg: `分类「${name}」已存在` })
        return
      }
      let parentId = null
      if (parentName) {
        const p = equipmentState.categories.find((c) => c.name === parentName && c.level === 1)
        if (!p) {
          errs.push({ line, msg: `上级分类「${parentName}」不存在或不是一级` })
          return
        }
        parentId = p.id
      }
      rows.push({ name, parentId, code })
    })
  } else if (kind === 'devices') {
    if (col('设备名称') < 0 || col('设备分类') < 0) {
      return { fatal: true, errs: [{ line: 1, msg: '缺少列：设备名称 / 设备分类' }], rows: [] }
    }
    const codes = new Set(equipmentState.devices.map((d) => d.code))
    body.forEach((r, i) => {
      const line = i + 2
      const name = (r[col('设备名称')] || '').trim()
      const category = (r[col('设备分类')] || '').trim()
      const code = col('设备编码') >= 0 ? (r[col('设备编码')] || '').trim() : ''
      if (!name) {
        errs.push({ line, msg: '设备名称不能为空' })
        return
      }
      if (!equipmentState.categories.some((c) => c.name === category)) {
        errs.push({ line, msg: `分类「${category}」不存在` })
        return
      }
      if (code && codes.has(code)) {
        errs.push({ line, msg: `设备编码 ${code} 已存在` })
        return
      }
      if (code) codes.add(code)
      rows.push({
        code,
        name,
        category,
        model: col('设备型号') >= 0 ? (r[col('设备型号')] || '').trim() : '',
        location: col('安装位置') >= 0 ? (r[col('安装位置')] || '').trim() : '',
        responsible: col('责任人') >= 0 ? (r[col('责任人')] || '').trim() : '',
        workshop: col('车间') >= 0 ? (r[col('车间')] || '').trim() : '',
        // 厂家序列号；点检/保养改按分类匹配，导入不再写方案绑定
        serialNo: col('设备序列号') >= 0 ? (r[col('设备序列号')] || '').trim() : '',
        inspPlanId: '',
        mainPlanId: '',
      })
    })
  } else if (kind === 'inspItems') {
    if (col('点检项名称') < 0) {
      return { fatal: true, errs: [{ line: 1, msg: '缺少列：点检项名称' }], rows: [] }
    }
    body.forEach((r, i) => {
      const line = i + 2
      const name = (r[col('点检项名称')] || '').trim()
      if (!name) {
        errs.push({ line, msg: '点检项名称不能为空' })
        return
      }
      let checkType = col('录入方式') >= 0 ? (r[col('录入方式')] || '').trim() : '勾选'
      if (checkType === '布尔' || checkType === '勾选') checkType = '勾选'
      else if (checkType === '数值') checkType = '数值'
      else checkType = '勾选'
      rows.push({
        name,
        part: col('点检部位') >= 0 ? (r[col('点检部位')] || '').trim() : '',
        method: col('点检方法') >= 0 ? (r[col('点检方法')] || '').trim() : '',
        standard: col('判定标准') >= 0 ? (r[col('判定标准')] || '').trim() : '',
        checkType,
        unit: col('单位') >= 0 ? (r[col('单位')] || '').trim() : '',
        min: col('下限') >= 0 ? (r[col('下限')] || '').trim() : '',
        max: col('上限') >= 0 ? (r[col('上限')] || '').trim() : '',
      })
    })
  } else if (kind === 'mainItems') {
    if (col('保养项名称') < 0) {
      return { fatal: true, errs: [{ line: 1, msg: '缺少列：保养项名称' }], rows: [] }
    }
    body.forEach((r, i) => {
      const line = i + 2
      const name = (r[col('保养项名称')] || '').trim()
      if (!name) {
        errs.push({ line, msg: '保养项名称不能为空' })
        return
      }
      rows.push({
        name,
        maintainType:
          col('保养类型') >= 0 ? (r[col('保养类型')] || '').trim() || '日常保养' : '日常保养',
        content: col('保养内容') >= 0 ? (r[col('保养内容')] || '').trim() : '',
        hours: col('标准工时') >= 0 ? Number(r[col('标准工时')]) || 0 : 0,
        spare: col('备件') >= 0 ? (r[col('备件')] || '').trim() || '无' : '无',
      })
    })
  }

  return { fatal: false, errs, rows, total: body.length }
}

/** 将校验通过的行写入 store；跳过 errs 对应行已在 validate 剔除 */
export function applyEquipmentImport(kind, rows) {
  let ok = 0
  const fail = []
  rows.forEach((row, i) => {
    let res
    if (kind === 'categories') res = addCategory(row)
    else if (kind === 'devices') res = addDevice(row)
    else if (kind === 'inspItems') res = addInspectionItem(row)
    else if (kind === 'mainItems') res = addMaintainItem(row)
    else res = { ok: false, message: '未知类型' }
    if (res.ok) ok += 1
    else fail.push({ line: i + 2, msg: res.message || '写入失败' })
  })
  return { ok, fail }
}
