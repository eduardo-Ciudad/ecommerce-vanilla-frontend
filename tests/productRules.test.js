const test = require('node:test');
const assert = require('node:assert/strict');
const {
  getProductBrand,
  getRootCategoryId,
  getHeaderDepartments,
} = require('../js/productRules.js');

test('encontra a marca', () => {
  assert.equal(getProductBrand({ specifications: [{ name: 'Marca', value: 'Lumi' }] }), 'Lumi');
});

test('compara o nome sem diferenciar maiúsculas, espaços e acentos', () => {
  assert.equal(getProductBrand({ specifications: [{ name: ' MARCA ', value: 'Lumi' }] }), 'Lumi');
  assert.equal(getProductBrand({ specifications: [{ name: 'Márçá', value: 'Lumi' }] }), 'Lumi');
});

test('remove espaços nas pontas do valor', () => {
  assert.equal(getProductBrand({ specifications: [{ name: 'Marca', value: '  Lumi  ' }] }), 'Lumi');
});

test('valor vazio retorna nulo', () => {
  assert.equal(getProductBrand({ specifications: [{ name: 'Marca', value: '   ' }] }), null);
});

test('sem specifications ou com specifications não-array retorna nulo', () => {
  assert.equal(getProductBrand({}), null);
  assert.equal(getProductBrand({ specifications: null }), null);
  assert.equal(getProductBrand({ specifications: {} }), null);
});

test('produto nulo ou indefinido retorna nulo', () => {
  assert.equal(getProductBrand(null), null);
  assert.equal(getProductBrand(undefined), null);
});

test('encontra a marca entre vários itens', () => {
  assert.equal(getProductBrand({
    specifications: [
      { name: 'Material', value: 'Algodão' },
      { name: 'Marca', value: 'Lumi' },
      { name: 'Tamanho', value: 'M' },
    ],
  }), 'Lumi');
});

test('encontra raiz ignorando maiúsculas, acentos e ignora filha com mesmo nome', () => {
  const categories = [
    { id: 'child', name: 'MENINAS', parentId: 'root' },
    { id: 'root', name: 'Méninas', parentId: null },
  ];
  assert.equal(getRootCategoryId(categories, ' meninas '), 'root');
});

test('usa fallback de raiz quando não encontra ou entrada é inválida', () => {
  assert.equal(getRootCategoryId([{ id: '1', name: 'Meninas', parentId: 'root' }], 'Meninas'), null);
  assert.equal(getRootCategoryId(null, 'Meninas'), null);
  assert.equal(getRootCategoryId({}, 'Meninas'), null);
});

test('departamentos têm ordem fixa, ids resolvidos e fallbacks', () => {
  const departments = getHeaderDepartments([
    { id: 'meninas id', name: 'Meninas', parentId: null },
    { id: 'meninos id', name: 'Meninos', parentId: null },
  ]);
  assert.deepEqual(departments.map(({ key }) => key), [
    'bebe', 'meninas', 'meninos', 'pijamas', 'marcas', 'novidades', 'natal',
  ]);
  assert.equal(departments[1].href, 'shop.html?category=meninas%20id');
  assert.equal(departments[2].href, 'shop.html?category=meninos%20id');
  assert.equal(getHeaderDepartments(null)[1].href, 'shop.html?q=menina');
  assert.equal(getHeaderDepartments(null)[2].href, 'shop.html?q=menino');
  assert.equal(getHeaderDepartments({})[1].href, 'shop.html?q=menina');
  assert.equal(getHeaderDepartments({})[2].href, 'shop.html?q=menino');
});

test('departamentos podem omitir o item sazonal', () => {
  assert.equal(getHeaderDepartments([], { seasonal: null }).length, 6);
});
