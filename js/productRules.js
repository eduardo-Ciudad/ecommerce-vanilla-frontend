function normalizeProductField(value) {
  return String(value ?? '')
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase('pt-BR');
}

function getProductBrand(product) {
  if (!Array.isArray(product?.specifications)) return null;

  const brandSpecification = product.specifications.find((specification) => (
    normalizeProductField(specification?.name) === 'marca'
  ));
  const brand = String(brandSpecification?.value ?? '').trim();
  return brand || null;
}

function getProductMinPrice(product) {
  const variants = Array.isArray(product?.variants) ? product.variants : [];
  const validVariants = variants.filter((variant) => (
    Number.isFinite(variant?.price) && variant.price > 0
  ));
  const inStockVariants = validVariants.filter((variant) => Number(variant.stock) > 0);
  const candidates = inStockVariants.length ? inStockVariants : validVariants;
  if (!candidates.length) return null;
  return Math.min(...candidates.map((variant) => variant.price));
}

function parseMaxPrice(value) {
  const parsed = typeof value === 'number' ? value : Number(String(value ?? '').trim());
  return Number.isFinite(parsed) && parsed > 0 && parsed <= 10000 ? parsed : null;
}

function applyClientPriceFilterAndSort(products, options = {}) {
  if (!Array.isArray(products)) return [];
  const maxPrice = parseMaxPrice(options.maxPrice);
  const sort = options.sort;
  const withPrices = products.map((product, index) => ({
    product,
    index,
    price: getProductMinPrice(product),
  }));
  const filtered = maxPrice == null
    ? withPrices
    : withPrices.filter(({ price }) => price != null && price <= maxPrice);

  if (sort !== 'menor-preco' && sort !== 'maior-preco') {
    return filtered.map(({ product }) => product);
  }

  return filtered
    .sort((left, right) => {
      if (left.price == null && right.price == null) return left.index - right.index;
      if (left.price == null) return 1;
      if (right.price == null) return -1;
      const difference = sort === 'menor-preco'
        ? left.price - right.price
        : right.price - left.price;
      return difference || left.index - right.index;
    })
    .map(({ product }) => product);
}

function excludeShownProducts(products, shownIds, { limit = 8, minVisible = 4 } = {}) {
  if (!Array.isArray(products)) return [];

  const normalizedLimit = Number.isFinite(limit) ? Math.max(0, Math.floor(limit)) : 0;
  const limitedProducts = () => products.slice(0, normalizedLimit);
  const isValidShownIds = Array.isArray(shownIds) || shownIds instanceof Set;
  if (!isValidShownIds || shownIds.size === 0 || shownIds.length === 0) {
    return limitedProducts();
  }

  const normalizedShownIds = new Set(Array.from(shownIds, (id) => String(id)));
  const filteredProducts = products.filter((product) => (
    !normalizedShownIds.has(String(product?.id))
  ));
  if (filteredProducts.length < minVisible) return limitedProducts();
  return filteredProducts.slice(0, normalizedLimit);
}

function getRootCategoryId(categories, name) {
  if (!Array.isArray(categories)) return null;
  const normalizedName = normalizeProductField(name);
  if (!normalizedName) return null;

  const root = categories.find((category) => (
    category?.parentId == null
    && normalizeProductField(category?.name) === normalizedName
  ));
  return root?.id == null ? null : String(root.id);
}

function getBestSellerTabQuery(tabKey, categories) {
  if (tabKey === 'bebe') return 'sizeRange=rn-12-meses';
  if (tabKey === 'meninas') {
    const categoryId = getRootCategoryId(categories, 'Meninas');
    return categoryId ? `categoryId=${encodeURIComponent(categoryId)}` : null;
  }
  if (tabKey === 'meninos') {
    const categoryId = getRootCategoryId(categories, 'Meninos');
    return categoryId ? `categoryId=${encodeURIComponent(categoryId)}` : null;
  }
  return null;
}

function sortCategoriesByName(a, b) {
  return String(a?.name || '').localeCompare(
    String(b?.name || ''),
    'pt-BR',
    { sensitivity: 'base' },
  );
}

const HEADER_SEASONAL_DEPARTMENT = {
  key: 'natal',
  label: 'Natal',
  sublabel: 'Looks da ceia',
  href: 'shop.html?q=natal',
};

function getHeaderDepartments(categories, options = {}) {
  const seasonal = options && Object.prototype.hasOwnProperty.call(options, 'seasonal')
    ? options.seasonal
    : HEADER_SEASONAL_DEPARTMENT;
  const girlsId = getRootCategoryId(categories, 'Meninas');
  const boysId = getRootCategoryId(categories, 'Meninos');
  const departments = [
    { key: 'bebe', label: 'Bebê', sublabel: 'RN a 12 meses', href: 'shop.html?sizeRange=rn-12-meses' },
    {
      key: 'meninas',
      label: 'Meninas',
      sublabel: '1 a 18 anos',
      href: girlsId ? `shop.html?category=${encodeURIComponent(girlsId)}` : 'shop.html?q=menina',
    },
    {
      key: 'meninos',
      label: 'Meninos',
      sublabel: '1 a 18 anos',
      href: boysId ? `shop.html?category=${encodeURIComponent(boysId)}` : 'shop.html?q=menino',
    },
    { key: 'pijamas', label: 'Pijamas', sublabel: 'Todas as idades', href: 'shop.html?q=pijama' },
    { key: 'marcas', label: 'Marcas', sublabel: 'Brandili, Fakini e mais', href: 'index.html#marcas' },
    { key: 'novidades', label: 'Novidades', sublabel: 'Chegou agora', href: 'shop.html' },
  ];
  if (seasonal) departments.push(seasonal);
  return departments;
}

if (typeof module !== 'undefined') {
  module.exports = {
    getProductBrand,
    getProductMinPrice,
    parseMaxPrice,
    applyClientPriceFilterAndSort,
    excludeShownProducts,
    getRootCategoryId,
    getBestSellerTabQuery,
    getHeaderDepartments,
    HEADER_SEASONAL_DEPARTMENT,
  };
}
