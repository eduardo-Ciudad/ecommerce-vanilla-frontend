function getVariantPriceSummary(variants) {
  const validVariants = (Array.isArray(variants) ? variants : []).filter((variant) => (
    typeof variant?.price === 'number'
    && Number.isFinite(variant.price)
    && variant.price > 0
  ));
  if (!validVariants.length) return { type: 'none' };

  const availableVariants = validVariants.filter((variant) => Number(variant.stock) > 0);
  const variantsToPrice = availableVariants.length ? availableVariants : validVariants;
  const pricesInCents = variantsToPrice.map((variant) => Math.round(variant.price * 100));
  const uniquePrices = [...new Set(pricesInCents)];
  if (uniquePrices.length === 1) {
    return { type: 'single', price: uniquePrices[0] / 100 };
  }

  return {
    type: 'range',
    min: Math.min(...uniquePrices) / 100,
    max: Math.max(...uniquePrices) / 100,
  };
}

if (typeof module !== 'undefined') {
  module.exports = { getVariantPriceSummary };
}
