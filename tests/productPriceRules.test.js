const test = require('node:test');
const assert = require('node:assert/strict');
const { getVariantPriceSummary } = require('../js/productPriceRules.js');

test('preço único', () => {
  assert.deepEqual(getVariantPriceSummary([
    { price: 39.9, stock: 2 },
    { price: 39.9, stock: 1 },
  ]), { type: 'single', price: 39.9 });
});

test('faixa de preços', () => {
  assert.deepEqual(getVariantPriceSummary([
    { price: 29.9, stock: 1 },
    { price: 39.9, stock: 2 },
  ]), { type: 'range', min: 29.9, max: 39.9 });
});

test('ignora variantes esgotadas quando há outras em estoque', () => {
  assert.deepEqual(getVariantPriceSummary([
    { price: 19.9, stock: 0 },
    { price: 29.9, stock: 1 },
  ]), { type: 'single', price: 29.9 });
});

test('usa todas as variantes quando todas estão esgotadas', () => {
  assert.deepEqual(getVariantPriceSummary([
    { price: 19.9, stock: 0 },
    { price: 29.9, stock: 0 },
  ]), { type: 'range', min: 19.9, max: 29.9 });
});

test('ignora preço nulo, zero, NaN e string inválida', () => {
  assert.deepEqual(getVariantPriceSummary([
    { price: null, stock: 1 },
    { price: 0, stock: 1 },
    { price: Number.NaN, stock: 1 },
    { price: '39.9', stock: 1 },
    { price: 49.9, stock: 1 },
  ]), { type: 'single', price: 49.9 });
});

test('entrada vazia ou nula', () => {
  assert.deepEqual(getVariantPriceSummary([]), { type: 'none' });
  assert.deepEqual(getVariantPriceSummary(null), { type: 'none' });
  assert.deepEqual(getVariantPriceSummary(undefined), { type: 'none' });
});

test('39.9 e 39.90 são tratados como o mesmo preço', () => {
  assert.deepEqual(getVariantPriceSummary([
    { price: 39.9, stock: 1 },
    { price: 39.90, stock: 1 },
  ]), { type: 'single', price: 39.9 });
});
