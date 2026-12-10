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
    getRootCategoryId,
    getHeaderDepartments,
    HEADER_SEASONAL_DEPARTMENT,
  };
}
