/**
 * 列表搜索条件显隐 / 排序：默认配置、合并、可见 key、清空隐藏字段值。
 * 对齐 tableColumnSettings 的合并心智，供原型 localStorage 与正式双写共用数据结构。
 */

/** 根据字段元数据生成默认用户配置（全显示顺序 = 声明顺序） */
export function createDefaultFilterSettings(fieldDefs = []) {
  return (fieldDefs || []).map((f, i) => ({
    key: f.key,
    title: f.label || f.key,
    // defaultVisible === false 时默认隐藏；未声明则默认显示
    hidden: f.defaultVisible === false,
    order: i,
  }))
}

/**
 * 合并已存配置与当前元数据默认：保留旧显隐/序；新字段按 defaultVisible 追加末尾；删除字段丢弃。
 */
export function mergeFilterSettings(defaultSettings, saved) {
  if (!Array.isArray(saved) || !saved.length) {
    return JSON.parse(JSON.stringify(defaultSettings))
  }
  const defaultMap = Object.fromEntries(defaultSettings.map((c) => [c.key, c]))
  const merged = saved
    .filter((s) => defaultMap[s.key])
    .map((s, i) => ({
      ...defaultMap[s.key],
      // 用户保存的 hidden 优先
      hidden: !!s.hidden,
      order: typeof s.order === 'number' ? s.order : i,
    }))
  // 代码新增字段：按元数据 defaultVisible，接到末尾
  defaultSettings.forEach((d) => {
    if (!merged.some((m) => m.key === d.key)) {
      merged.push({ ...d, order: merged.length })
    }
  })
  return merged.sort((a, b) => a.order - b.order).map((c, i) => ({ ...c, order: i }))
}

/** 当前应展示的字段 key，按 order 排序且未隐藏 */
export function getVisibleFilterKeys(settings = []) {
  return [...(settings || [])]
    .filter((s) => s && s.key && !s.hidden)
    .sort((a, b) => a.order - b.order)
    .map((s) => s.key)
}

/**
 * 确定隐藏后清空 filters 上对应值，避免「看不见仍在筛」。
 * fieldDefs 可带 clearTo；未声明时用 undefined。
 */
export function clearHiddenFilterValues(filters, settings, fieldDefs = []) {
  if (!filters || !Array.isArray(settings)) return
  const defMap = Object.fromEntries((fieldDefs || []).map((f) => [f.key, f]))
  settings.forEach((s) => {
    if (!s.hidden || !s.key) return
    const def = defMap[s.key]
    // 虚拟组合条件（如出库时间）不落 filters[key]，由页面自行清真实字段
    if (def?.skipClear) return
    // 有 clearTo 用 clearTo（含 '' / null / []）；否则 undefined
    filters[s.key] = def && 'clearTo' in def ? def.clearTo : undefined
  })
}
