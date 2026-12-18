/**
 * 全局功能开关（前端常量配置）。
 *
 * 关闭某项功能时，对应入口在 UI 上隐藏、相关校验在 store 中跳过，
 * 配方/指令里不再保留该功能的配置口子与操作入口。
 *
 * 需要长期开关的功能在此声明；运行时不可切，改代码后重新构建。
 */

export const FEATURE_FLAGS = Object.freeze({
  /**
   * 产出拉子批（生成下游指令）。
   * - 配方产出表「生成下游指令」列、勾选、下游配方选择
   * - 指令详情「下游指令总览」Tab、工艺阶段「下游指令」列、产出登记「开下游指令」按钮
   * - 产出删除时「已开下游指令不可删」校验
   * 关闭后以上入口全部隐藏，配方里不留配置口子，指令里也没有相关功能。
   */
  /** 暂关：单配方「生成下游指令」相关入口一律隐藏（多配方走路线段，不依赖本开关） */
  outputDownstreamSpawn: false,
})

/**
 * 读取功能开关状态。
 * @param {keyof typeof FEATURE_FLAGS} key
 * @returns {boolean}
 */
export function isFeatureEnabled(key) {
  return Boolean(FEATURE_FLAGS[key])
}
