const BRANDILI_SIZE_CHART = [
  {
    id: 'baby',
    title: 'Baby',
    sizes: ['RN', 'P', 'M', 'G', 'GG'],
    measurements: {
      altura: [52, 66, 67, 72, 77],
      torax: [40, 44, 46, 48, 49],
      cintura: [39, 41, 43, 44, 48],
      quadril: [43, 44, 46, 48, 50],
    },
  },
  {
    id: 'primeiros-passos',
    title: 'Primeiros Passos',
    sizes: ['1', '2', '3'],
    measurements: {
      altura: [82, 88, 98],
      torax: [50, 52, 54],
      cintura: [50, 52, 54],
      quadril: [52, 54, 56],
    },
  },
  {
    id: 'infantil',
    title: 'Infantil',
    sizes: ['4', '6', '8', '10'],
    measurements: {
      altura: [105, 117, 128, 137],
      torax: [56, 61, 66, 70],
      cintura: [56, 58, 60, 62],
      quadril: [61, 65, 70, 76],
    },
  },
  {
    id: 'extensao-menina',
    title: 'Extensão de Grade Menina',
    sizes: ['12', '14', '16', '18'],
    measurements: {
      altura: [150, 156, 160, 168],
      torax: [75, 78, 82, 83],
      cintura: [64, 66, 68, 70],
      quadril: [82, 87, 90, 92],
    },
  },
  {
    id: 'extensao-menino',
    title: 'Extensão de Grade Menino',
    sizes: ['12', '14', '16', '18'],
    measurements: {
      altura: [150, 158, 164, 168],
      torax: [73, 76, 79, 83],
      cintura: [64, 66, 68, 70],
      quadril: [80, 85, 88, 92],
    },
  },
  {
    id: 'adulto-feminino',
    title: 'Adulto Feminino',
    sizes: ['P', 'M', 'G', 'GG'],
    measurements: {
      altura: [165, 170, 175, 180],
      torax: [86, 94, 100, 106],
      cintura: [70, 74, 78, 82],
      quadril: [98, 102, 106, 110],
    },
  },
  {
    id: 'underwear',
    title: 'Underwear',
    sizes: ['P', 'M', 'G', 'GG'],
    measurements: {
      altura: ['82–98', '105–117', '128–137', '150–158'],
      torax: ['50–54', '56–61', '66–70', '73–78'],
      cintura: ['50–54', '56–58', '60–62', '64–66'],
      quadril: ['52–56', '61–65', '70–76', '80–87'],
    },
  },
];

function normalizeSizeChartValue(value) {
  return String(value ?? '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function isBrandili(product) {
  const specifications = Array.isArray(product?.specifications) ? product.specifications : [];
  return specifications.some((item) => (
    normalizeSizeChartValue(item?.name) === 'marca'
    && normalizeSizeChartValue(item?.value) === 'brandili'
  ));
}

function groupForSize(size, categoryName) {
  const normalizedSize = normalizeSizeChartValue(size);
  const normalizedCategory = normalizeSizeChartValue(categoryName);
  const isBabySize = /^(rn|p|m|g|gg)\s+bebe$/.test(normalizedSize);

  if (normalizedSize === 'rn' || isBabySize) return 'baby';
  if (/^(p|m|g|gg)\s*\(.*anos\)$/.test(normalizedSize)) return 'underwear';

  const numericSize = normalizedSize.replace(/^0+(?=\d)/, '');
  if (['1', '2', '3'].includes(numericSize)) return 'primeiros-passos';
  if (['4', '6', '8', '10'].includes(numericSize)) return 'infantil';

  if (['12', '14', '16', '18'].includes(numericSize)) {
    if (normalizedCategory.includes('menina')) return 'extensao-menina';
    if (normalizedCategory.includes('menino')) return 'extensao-menino';
  }

  return null;
}

function groupsForProduct(product) {
  const variants = Array.isArray(product?.variants) ? product.variants : [];
  const groupIds = variants
    .filter((variant) => String(variant?.size ?? '').trim())
    .map((variant) => groupForSize(variant.size, product?.categoryName));
  if (!groupIds.length || groupIds.some((groupId) => groupId === null)) {
    return [...BRANDILI_SIZE_CHART];
  }

  const foundIds = new Set(groupIds);
  return BRANDILI_SIZE_CHART.filter((group) => foundIds.has(group.id));
}

function columnForSize(size) {
  const normalizedSize = normalizeSizeChartValue(size);
  const underwearMatch = normalizedSize.match(/^(p|m|g|gg)\s*\(.*anos\)$/);
  if (underwearMatch) return underwearMatch[1].toUpperCase();

  const withoutBaby = normalizedSize.replace(/\s+bebe$/, '');
  if (/^0*\d+$/.test(withoutBaby)) return String(Number(withoutBaby));
  if (['rn', 'p', 'm', 'g', 'gg'].includes(withoutBaby)) return withoutBaby.toUpperCase();
  return null;
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    BRANDILI_SIZE_CHART,
    isBrandili,
    groupForSize,
    groupsForProduct,
    columnForSize,
  };
}
