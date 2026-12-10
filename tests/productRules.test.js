const test = require('node:test');
const assert = require('node:assert/strict');
const {
  getProductBrand,
  getProductMinPrice,
  parseMaxPrice,
  applyClientPriceFilterAndSort,
  excludeShownProducts,
  getRootCategoryId,
  getBestSellerTabQuery,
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

test('abas de mais vendidos resolvem meninas, meninos e bebê', () => {
  const categories = [
    { id: 'girls id', name: 'Meninas', parentId: null },
    { id: 'boys id', name: 'Meninos', parentId: null },
  ];
  assert.equal(getBestSellerTabQuery('meninas', categories), 'categoryId=girls%20id');
  assert.equal(getBestSellerTabQuery('meninos', categories), 'categoryId=boys%20id');
  assert.equal(getBestSellerTabQuery('bebe', categories), 'sizeRange=rn-12-meses');
});

test('abas de mais vendidos retornam nulo quando a raiz ou a aba não existe', () => {
  assert.equal(getBestSellerTabQuery('meninas', [{ id: '1', name: 'Outro', parentId: null }]), null);
  assert.equal(getBestSellerTabQuery('meninos', null), null);
  assert.equal(getBestSellerTabQuery('outra', null), null);
  assert.equal(getBestSellerTabQuery('bebe', null), 'sizeRange=rn-12-meses');
});

const pricedProduct = (prices, stocks = []) => ({
  variants: prices.map((price, index) => ({ price, stock: stocks[index] ?? 1 })),
});

test('menor preço usa variantes em estoque e ignora variantes inválidas', () => {
  assert.equal(getProductMinPrice(pricedProduct([79, 49, 0, '39'], [0, 2, 2, 2])), 49);
  assert.equal(getProductMinPrice(pricedProduct([79, 49], [0, 0])), 49);
  assert.equal(getProductMinPrice({ variants: [{ price: null, stock: 1 }, { price: NaN, stock: 1 }] }), null);
  assert.equal(getProductMinPrice({}), null);
});

test('parseMaxPrice aceita valores válidos e rejeita limites inválidos', () => {
  assert.equal(parseMaxPrice('49'), 49);
  assert.equal(parseMaxPrice(79), 79);
  assert.equal(parseMaxPrice('79.9'), 79.9);
  assert.equal(parseMaxPrice(0), null);
  assert.equal(parseMaxPrice(-1), null);
  assert.equal(parseMaxPrice(NaN), null);
  assert.equal(parseMaxPrice('texto'), null);
  assert.equal(parseMaxPrice(10000.01), null);
});

test('filtro aceita limite exato e não altera o array original', () => {
  const products = [
    { id: '49', variants: [{ price: 49, stock: 1 }] },
    { id: '79', variants: [{ price: 79, stock: 1 }] },
    { id: 'none', variants: [] },
  ];
  const result = applyClientPriceFilterAndSort(products, { maxPrice: '49' });
  assert.deepEqual(result.map(({ id }) => id), ['49']);
  assert.deepEqual(products.map(({ id }) => id), ['49', '79', 'none']);
});

test('ordena por menor, maior e mantém novidades', () => {
  const products = [
    { id: 'a', variants: [{ price: 79, stock: 1 }] },
    { id: 'b', variants: [{ price: 49, stock: 1 }] },
    { id: 'c', variants: [{ price: 49, stock: 1 }] },
    { id: 'none', variants: [] },
  ];
  assert.deepEqual(
    applyClientPriceFilterAndSort(products, { sort: 'menor-preco' }).map(({ id }) => id),
    ['b', 'c', 'a', 'none'],
  );
  assert.deepEqual(
    applyClientPriceFilterAndSort(products, { sort: 'maior-preco' }).map(({ id }) => id),
    ['a', 'b', 'c', 'none'],
  );
  assert.deepEqual(
    applyClientPriceFilterAndSort(products, { sort: 'novidades' }).map(({ id }) => id),
    ['a', 'b', 'c', 'none'],
  );
  assert.deepEqual(applyClientPriceFilterAndSort(null), []);
});

test('exclui produtos ja mostrados, completa ate o limite e mantem a ordem', () => {
  const products = [1, 2, 3, 4, 5, 6, 7, 8, 9].map((id) => ({ id }));
  assert.deepEqual(
    excludeShownProducts(products, new Set([2, 4]), { limit: 8, minVisible: 4 })
      .map(({ id }) => id),
    [1, 3, 5, 6, 7, 8, 9],
  );
});

test('compara ids number e string e nao altera os arrays recebidos', () => {
  const products = [{ id: 1 }, { id: 2 }, { id: 3 }, { id: 4 }, { id: 5 }];
  const shownIds = ['1', '2'];
  const originalProducts = [...products];
  const originalShownIds = [...shownIds];

  assert.deepEqual(excludeShownProducts(products, shownIds, { limit: 3, minVisible: 2 }), [
    { id: 3 }, { id: 4 }, { id: 5 },
  ]);
  assert.deepEqual(products, originalProducts);
  assert.deepEqual(shownIds, originalShownIds);
});

test('mantem a lista original limitada quando a exclusao deixa poucos itens', () => {
  const products = [{ id: 'a' }, { id: 'b' }, { id: 'c' }, { id: 'd' }];
  assert.deepEqual(
    excludeShownProducts(products, ['a'], { limit: 3, minVisible: 4 }),
    products.slice(0, 3),
  );
});

test('ids mostrados vazios ou invalidos aplicam somente o limite e produtos nulos retornam vazio', () => {
  const products = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
  assert.deepEqual(excludeShownProducts(products, [], { limit: 2 }), products.slice(0, 2));
  assert.deepEqual(excludeShownProducts(products, null, { limit: 2 }), products.slice(0, 2));
  assert.deepEqual(excludeShownProducts(products, {}, { limit: 2 }), products.slice(0, 2));
  assert.deepEqual(excludeShownProducts(null, ['a']), []);
});
