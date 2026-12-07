/**
 * 产品 SKU 编码：全接系统「编码规则」业务 product_sku。
 * 无启用规则时回退历史 skuCodePattern（族编码-规格…）。
 */

import { PRODUCT_SKU_CODE_PATTERN } from '@/constants/spu'
import {
  generateCodeByBusiness,
  getEnabledRuleByBusiness,
  peekCodesByBusinessContexts,
  previewCodeByRule,
} from '@/store/codingRuleStore'

export const PRODUCT_SKU_BUSINESS = 'product_sku'

/** 从产品族 + 变体取值组装编码规则业务字段 */
export function buildProductSkuFields(spu, variantValues = {}, axisMeta = {}) {
  const axes = spu?.variantAxes || []
  const fields = {
    spuCode: String(spu?.code || '').trim(),
  }
  const customParts = []

  axes.forEach((axis) => {
    const token = String(
      axisMeta[axis.key]?.code ||
        axis.enumValues?.find((e) => (e.name || e) === variantValues[axis.key])?.code ||
        variantValues[axis.key] ||
        '',
    ).trim()
    const axisCode = String(axis.code || axis.key || '')
      .trim()
      .toUpperCase()
    fields[axis.key] = token
    if (axisCode) fields[axisCode] = token
    if (axis.key === 'specModel' || axisCode === 'SPEC') {
      fields.spec = token
    } else if (token) {
      customParts.push(token)
    }
  })

  if (!fields.spec) fields.spec = String(variantValues.specModel || '').trim()
  fields.variantTail = customParts.join('-')
  return fields
}

function legacySkuCodeFromPattern(spu, variantValues = {}, axisMeta = {}) {
  const pattern = spu?.skuCodePattern || PRODUCT_SKU_CODE_PATTERN
  const axes = spu?.variantAxes || []
  let code = String(pattern).replace(/\{SPU_CODE\}/g, spu?.code || 'SPU')
  axes.forEach((axis) => {
    const token =
      axisMeta[axis.key]?.code ||
      axis.enumValues?.find((e) => (e.name || e) === variantValues[axis.key])?.code ||
      variantValues[axis.key] ||
      ''
    const re = new RegExp(`\\{${axis.code || axis.key.toUpperCase()}\\}`, 'g')
    code = code.replace(re, token)
  })
  return code.replace(/--+/g, '-').replace(/^-|-$/g, '')
}

/**
 * 解析单条 SKU 编码。
 * @param {{ consume?: boolean }} options consume=true 时占用流水（正式生成）
 */
export function resolveProductSkuCode(spu, variantValues = {}, axisMeta = {}, options = {}) {
  const fields = buildProductSkuFields(spu, variantValues, axisMeta)
  const rule = getEnabledRuleByBusiness(PRODUCT_SKU_BUSINESS)
  if (rule) {
    if (options.consume) {
      const coded = generateCodeByBusiness(PRODUCT_SKU_BUSINESS, { fields })
      if (coded) return coded
    } else {
      const coded = previewCodeByRule(rule, { fields })
      if (coded) return coded
    }
  }
  return legacySkuCodeFromPattern(spu, variantValues, axisMeta)
}

/** 矩阵多行预览：流水在内存递增，不落库 */
export function peekProductSkuCodes(spu, rows = []) {
  const contexts = rows.map((row) => ({
    fields: buildProductSkuFields(spu, row.variantValues || {}, row.axisMeta || {}),
  }))
  const peeked = peekCodesByBusinessContexts(PRODUCT_SKU_BUSINESS, contexts)
  return peeked.map((code, i) => {
    if (code) return code
    const row = rows[i] || {}
    return legacySkuCodeFromPattern(spu, row.variantValues || {}, row.axisMeta || {})
  })
}

export function getProductSkuCodingRule() {
  return getEnabledRuleByBusiness(PRODUCT_SKU_BUSINESS)
}
