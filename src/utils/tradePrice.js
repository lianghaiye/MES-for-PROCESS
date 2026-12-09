/**
 * 主数据取价口径。
 *
 * 口径：
 * - 销售页标准/基准单价：元/库存单位（一口价与按含量计价共用；含量规则另在销售页维护）
 * - 一口价多档：按所选价档单价；未选手选默认档
 * - 采购页供应商单价、采购单价：元/采购单位。采购单用这个数乘采购数量
 *
 * 包装规格只负责装法与换算，不参与报价。
 *
 * 采购：
 * 1. 采购页中与当前供应商匹配的不含税单价
 * 2. 采购页的采购单价
 *
 * 销售：
 * 1. 一口价多档 → 指定档 / 默认档
 * 2. 销售页标准/基准单价
 */

import { hydratePurchaseSuppliers } from '@/utils/purchaseSuppliers'
import { findFlatPriceTier, normalizeFlatPriceTiers } from '@/utils/salesContentPricing'

function positive(value) {
  const n = Number(value)
  return Number.isFinite(n) && n > 0 ? n : null
}

function supplierPrice(master, supplierName) {
  const rows = hydratePurchaseSuppliers(master || {})
  const name = String(supplierName || '').trim()
  const matched = name
    ? rows.find(
        (row) =>
          String(row.supplierName || '').trim() === name && positive(row.unitPriceExTax) != null,
      )
    : null
  if (matched) return positive(matched.unitPriceExTax)
  if (!name) {
    const any = rows.find((row) => positive(row.unitPriceExTax) != null)
    if (any) return positive(any.unitPriceExTax)
  }
  return null
}

export function resolvePurchaseListPrice(master, { supplierName } = {}) {
  const fromSupplier = supplierPrice(master, supplierName)
  if (fromSupplier != null) {
    return { price: fromSupplier, source: 'supplier', priceUnit: 'purchase' }
  }
  const fromPage = positive(master?.purchaseUnitPrice)
  if (fromPage != null) {
    return { price: fromPage, source: 'purchase', priceUnit: 'purchase' }
  }
  return { price: 0, source: 'none', priceUnit: 'purchase' }
}

/**
 * @param {{ packSpecId?: string, priceTierId?: string }} [opts]
 * packSpecId 保留兼容旧调用（包装价已废弃）；priceTierId 用于一口价手选档。
 */
export function resolveSalesListPrice(master, opts = {}) {
  const tiers = normalizeFlatPriceTiers(master?.salesFlatPriceTiers)
  if (tiers.length) {
    const tier = findFlatPriceTier(master, opts.priceTierId)
    const price = positive(tier?.unitPrice)
    if (price != null) {
      return { price, source: 'flat_tier', priceUnit: 'inventory', tier }
    }
  }
  const fromPage = positive(master?.unitPrice)
  if (fromPage != null) {
    return { price: fromPage, source: 'standard', priceUnit: 'inventory', tier: null }
  }
  return { price: 0, source: 'none', priceUnit: 'inventory', tier: null }
}
