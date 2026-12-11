const SHOP_API_FEATURES = { priceFilter: false, priceSort: false };
const SHOP_PRODUCTS_PAGE_SIZE = 20;
const SHOP_PARENT_CATEGORY_ORDER = [
  'bebe menina',
  'bebe menino',
  'bebe unissex',
  'meninas',
  'meninos',
];
const SHOP_SIZE_RANGES = [
  { value: 'rn-12-meses', label: 'RN a 12 meses' },
  { value: '01-03-anos', label: '1 a 3 anos' },
  { value: '04-10-anos', label: '4 a 10 anos' },
  { value: '10-18-anos', label: '10 a 18 anos' },
];
const SHOP_BRANDS = [
  { value: 'elian', label: 'Elian' },
  { value: 'brandili', label: 'Brandili' },
  { value: 'coloritta', label: 'Colorittá' },
  { value: 'fakini', label: 'Fakini' },
  { value: 'mundi', label: 'Mundi' },
  { value: 'malwee-kids', label: 'Malwee kids' },
];
const SHOP_PRICE_LIMITS = [
  { value: '49', label: 'Até R$ 49' },
  { value: '79', label: 'Até R$ 79' },
  { value: '99', label: 'Até R$ 99' },
];

let allProducts = []; // apenas os produtos já carregados via "Carregar mais", não o catálogo inteiro
let allCategories = [];
let shopColors = [];
let shopSizes = [];
let shopSectionsExpanded = {
  size: false,
  brand: false,
  price: false,
  color: false,
};
let currentProductsPage = 0;
let totalProductsPages = 1;
let totalProductsElements = 0;
let isLoadingMoreProducts = false;
let productsRequestSequence = 0;
let categoryGroupsInitialized = false;
const openCategoryGroupIds = new Set();

function getShopParams() {
  const params = new URLSearchParams(window.location.search);
  const sizes = [...new Set(params.getAll('sizes')
    .flatMap((value) => value.split(','))
    .map((size) => size.trim())
    .filter(Boolean))];
  const sort = ['novidades', 'menor-preco', 'maior-preco'].includes(params.get('sort'))
    ? params.get('sort')
    : 'novidades';
  return {
    categoryId: params.get('category') || '',
    brand: params.get('brand') || '',
    sizeRange: params.get('sizeRange') || '',
    sizes,
    color: params.get('color') || '',
    query: (params.get('q') || '').trim().toLowerCase(),
    maxPrice: parseMaxPrice(params.get('maxPrice')),
    sort,
  };
}

function normalizeShopQuery(query) {
  return String(query || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase('pt-BR');
}

function getShopQueryWords(query) {
  return normalizeShopQuery(query).split(/[^a-z0-9]+/).filter(Boolean);
}

function isNatalQuery(query) {
  return getShopQueryWords(query).some((word) => (
    word === 'natal' || word === 'natalino' || word === 'natalina'
  ));
}

function natalRemainingWords(query) {
  const excludedWords = new Set([
    'natal', 'natalino', 'natalina', 'roupa', 'roupas', 'look', 'looks',
    'de', 'da', 'do', 'para', 'com',
  ]);
  return getShopQueryWords(query).filter((word) => !excludedWords.has(word));
}

function setShopParams({ categoryId, brand, sizeRange, sizes, color, query, maxPrice, sort }) {
  const params = new URLSearchParams();
  if (categoryId) params.set('category', categoryId);
  if (brand) params.set('brand', brand);
  if (sizeRange) params.set('sizeRange', sizeRange);
  if (sizes?.length) params.set('sizes', sizes.join(','));
  if (color) params.set('color', color);
  if (query) params.set('q', query);
  if (maxPrice != null) params.set('maxPrice', maxPrice);
  if (sort && sort !== 'novidades') params.set('sort', sort);
  const search = params.toString();
  history.replaceState(null, '', `shop.html${search ? `?${search}` : ''}`);
}

function buildProductsUrl(params, page) {
  const queryParams = new URLSearchParams();
  if (params.categoryId) queryParams.set('categoryId', params.categoryId);
  if (params.brand) queryParams.set('brand', params.brand);
  if (params.sizeRange) queryParams.set('sizeRange', params.sizeRange);
  (params.sizes || []).forEach((size) => queryParams.append('sizes', size));
  if (params.color) queryParams.set('color', params.color);
  if (params.query) queryParams.set('q', params.query);
  if (SHOP_API_FEATURES.priceFilter && params.maxPrice != null) {
    queryParams.set('maxPrice', params.maxPrice);
  }
  if (SHOP_API_FEATURES.priceSort && params.sort === 'menor-preco') {
    queryParams.set('sort', 'price,asc');
  }
  if (SHOP_API_FEATURES.priceSort && params.sort === 'maior-preco') {
    queryParams.set('sort', 'price,desc');
  }
  queryParams.set('page', page);
  queryParams.set('size', SHOP_PRODUCTS_PAGE_SIZE);
  return `/products?${queryParams.toString()}`;
}

async function loadShopColors() {
  try {
    const colors = await apiGet('/products/colors');
    if (!Array.isArray(colors)) return [];
    return colors
      .filter((color) => String(color || '').trim())
      .map((color) => ({ value: String(color).trim(), label: String(color).trim() }))
      .sort((a, b) => a.label.localeCompare(b.label, 'pt-BR', { sensitivity: 'base' }));
  } catch {
    return [];
  }
}

async function loadShopSizes() {
  try {
    const sizes = await apiGet('/products/sizes');
    if (!Array.isArray(sizes)) return [];
    return sizes
      .filter((size) => String(size || '').trim())
      .map((size) => String(size).trim());
  } catch {
    return [];
  }
}

function renderProductsLoading() {
  const grid = document.querySelector('[data-product-grid]');
  const loadMoreWrapper = document.querySelector('[data-load-more-wrapper]');
  if (loadMoreWrapper) loadMoreWrapper.hidden = true;
  grid.innerHTML = Array.from(
    { length: 4 },
    () => '<div class="skeleton product-card-skeleton"></div>'
  ).join('');
}

function normalizeCategoryName(value) {
  return (value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLocaleLowerCase('pt-BR');
}

function normalizeCategoryWord(value) {
  const normalized = normalizeCategoryName(value).replace(/[^a-z0-9]/g, '');
  return normalized.length > 3 && normalized.endsWith('s')
    ? normalized.slice(0, -1)
    : normalized;
}

function childCategoryDisplayName(childName, parentName) {
  const words = (childName || '').trim().split(/\s+/).filter(Boolean);
  const parentWords = new Set(
    (parentName || '').trim().split(/\s+/).map(normalizeCategoryWord).filter(Boolean)
  );

  while (words.length > 1 && parentWords.has(normalizeCategoryWord(words[words.length - 1]))) {
    words.pop();
  }

  return words.join(' ') || childName;
}

function compareCategoryNames(left, right) {
  return left.name.localeCompare(right.name, 'pt-BR', { sensitivity: 'base' });
}

function buildCategoryTree() {
  const categoriesById = new Map(allCategories.map((category) => [category.id, category]));
  const childrenByParentId = new Map();

  allCategories.forEach((category) => {
    if (!category.parentId || !categoriesById.has(category.parentId)) return;
    const children = childrenByParentId.get(category.parentId) || [];
    children.push(category);
    childrenByParentId.set(category.parentId, children);
  });

  const roots = allCategories
    .filter((category) => !category.parentId || !categoriesById.has(category.parentId))
    .sort((left, right) => {
      const leftOrder = SHOP_PARENT_CATEGORY_ORDER.indexOf(normalizeCategoryName(left.name));
      const rightOrder = SHOP_PARENT_CATEGORY_ORDER.indexOf(normalizeCategoryName(right.name));
      const leftRank = leftOrder === -1 ? SHOP_PARENT_CATEGORY_ORDER.length : leftOrder;
      const rightRank = rightOrder === -1 ? SHOP_PARENT_CATEGORY_ORDER.length : rightOrder;
      return leftRank - rightRank || compareCategoryNames(left, right);
    });

  return roots.map((root) => ({
    root,
    children: (childrenByParentId.get(root.id) || []).sort(compareCategoryNames),
  }));
}

function getActiveCategoryContext(categoryId) {
  if (!categoryId) return null;
  const category = allCategories.find((item) => item.id === categoryId);
  if (!category) return null;
  const parent = category.parentId
    ? allCategories.find((item) => item.id === category.parentId)
    : null;
  return { category, parent };
}

function initializeOpenCategoryGroup() {
  if (categoryGroupsInitialized) return;
  const { categoryId } = getShopParams();
  const context = getActiveCategoryContext(categoryId);
  if (context) openCategoryGroupIds.add(context.parent?.id || context.category.id);
  categoryGroupsInitialized = true;
}

function categoryRadioMarkup(category, label, categoryId) {
  return `
    <label class="category-filter-item">
      <input type="radio" name="category-filter" value="${escapeAttr(category.id)}"
        ${categoryId === category.id ? 'checked' : ''} />
      <span>${escapeHtml(label)}</span>
    </label>
  `;
}

function renderCategoryFilterList() {
  const list = document.querySelector('[data-category-filter-list]');
  const { categoryId } = getShopParams();
  initializeOpenCategoryGroup();

  const allItem = `
    <li class="category-filter-all">
      <label class="category-filter-item">
        <input type="radio" name="category-filter" value="" ${!categoryId ? 'checked' : ''} />
        <span>Todas as categorias</span>
      </label>
    </li>
  `;

  const groups = buildCategoryTree().map(({ root, children }, index) => {
    const isOpen = openCategoryGroupIds.has(root.id);
    const panelId = `shop-category-group-${index}`;
    const childItems = children.map((child) => `
      <li>${categoryRadioMarkup(
        child,
        childCategoryDisplayName(child.name, root.name),
        categoryId
      )}</li>
    `).join('');

    return `
      <li class="shop-category-group">
        <button class="shop-category-group-toggle" type="button"
          aria-expanded="${isOpen}" aria-controls="${panelId}"
          data-category-group-toggle="${escapeHtml(root.id)}">
          <span>${escapeHtml(root.name)}</span>
          <svg class="shop-category-group-arrow" viewBox="0 0 24 24" width="18" height="18"
            fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
            <path d="M6 9l6 6 6-6" />
          </svg>
        </button>
        <ul class="shop-category-children" id="${panelId}" ${isOpen ? '' : 'hidden'}>
          <li>${categoryRadioMarkup(root, `Ver tudo de ${root.name}`, categoryId)}</li>
          ${childItems}
        </ul>
      </li>
    `;
  }).join('');

  list.innerHTML = allItem + groups;

  list.querySelectorAll('[data-category-group-toggle]').forEach((button) => {
    button.addEventListener('click', () => {
      const groupId = button.dataset.categoryGroupToggle;
      const panel = document.getElementById(button.getAttribute('aria-controls'));
      if (openCategoryGroupIds.has(groupId)) {
        openCategoryGroupIds.delete(groupId);
      } else {
        openCategoryGroupIds.add(groupId);
      }
      const isOpen = openCategoryGroupIds.has(groupId);
      button.setAttribute('aria-expanded', String(isOpen));
      panel.hidden = !isOpen;
    });
  });

  list.querySelectorAll('input[name="category-filter"]').forEach((input) => {
    input.addEventListener('change', () => {
      applyShopFilters({ ...getShopParams(), categoryId: input.value });
    });
  });
}

function renderFilterOptions(selector, options, activeValue, paramKey, renderPrefix = () => '') {
  const container = document.querySelector(selector);
  container.innerHTML = options.map((option) => `
    <button class="shop-chip" type="button" aria-pressed="${activeValue === option.value}"
      data-filter-option="${paramKey}" data-filter-value="${escapeAttr(option.value)}">
      ${renderPrefix(option)}${escapeHtml(option.label)}
    </button>
  `).join('');

  container.querySelectorAll('[data-filter-option]').forEach((button) => {
    button.addEventListener('click', () => {
      const params = getShopParams();
      const key = button.dataset.filterOption;
      const value = button.dataset.filterValue;
      applyShopFilters({
        ...params,
        [key]: params[key] === value ? '' : value,
        ...(key === 'sizeRange' ? { sizes: [] } : {}),
      });
    });
  });
}

function normalizedBabySize(size) {
  const suffix = ' bebê';
  return size.toLocaleLowerCase('pt-BR').endsWith(suffix)
    ? size.slice(0, -suffix.length)
    : size;
}

function renderShopSizeOptions(activeSizes) {
  const container = document.querySelector('[data-size-section-content]');
  const letterSizes = new Set(['PP', 'P', 'M', 'G', 'GG', 'XG']);
  const groups = [
    { key: 'baby', label: 'Bebê', sizes: [] },
    { key: 'years', label: 'Anos', sizes: [] },
    { key: 'letters', label: 'Letras', sizes: [] },
    { key: 'other', label: 'Outros', sizes: [] },
  ];
  if (!shopSizes.length) return;
  shopSizes.forEach((size) => {
    const normalizedSize = size.toLocaleLowerCase('pt-BR');
    const group = normalizedSize === 'rn' || normalizedSize.endsWith(' bebê')
      ? groups[0]
      : /^\d+$/.test(size)
        ? groups[1]
        : letterSizes.has(size.toUpperCase())
          ? groups[2]
          : groups[3];
    group.sizes.push(size);
  });

  container.innerHTML = groups.filter((group) => group.sizes.length).map((group) => `
    <div class="shop-size-group shop-size-group--${group.key}">
      <h4 class="shop-size-group-label">${group.label}</h4>
      <div class="shop-size-options">
        ${group.sizes.map((size) => {
          const label = group.key === 'baby' && normalizedBabySize(size)
            ? normalizedBabySize(size)
            : size;
          return `
            <button class="shop-size-option" type="button"
              aria-pressed="${activeSizes.includes(size)}"
              aria-label="Tamanho ${escapeAttr(size)}"
              data-filter-option="sizes" data-filter-value="${escapeAttr(size)}">
              ${escapeHtml(label)}
            </button>
          `;
        }).join('')}
      </div>
    </div>
  `).join('');

  container.querySelectorAll('[data-filter-option="sizes"]').forEach((button) => {
    button.addEventListener('click', () => {
      const params = getShopParams();
      const value = button.dataset.filterValue;
      const sizes = params.sizes.includes(value)
        ? params.sizes.filter((size) => size !== value)
        : [...params.sizes, value];
      applyShopFilters({ ...params, sizeRange: '', sizes });
    });
  });
}

function renderColorFilterOptions(activeColor) {
  if (!shopColors.length) return;
  renderFilterOptions(
    '[data-color-filter-options]',
    shopColors,
    activeColor,
    'color',
    (option) => variantColorSwatchMarkup(option.value)
  );
}

function updateCollapsibleFilterSection(sectionKey, isAvailable) {
  const section = document.querySelector(`[data-filter-section="${sectionKey}"]`);
  const toggle = section.querySelector('[data-filter-section-toggle]');
  const content = section.querySelector('[data-filter-section-content]');
  section.hidden = !isAvailable;
  if (!isAvailable) return;
  toggle.setAttribute('aria-expanded', String(shopSectionsExpanded[sectionKey]));
  content.hidden = !shopSectionsExpanded[sectionKey];
  toggle.onclick = () => {
    shopSectionsExpanded[sectionKey] = !shopSectionsExpanded[sectionKey];
    toggle.setAttribute('aria-expanded', String(shopSectionsExpanded[sectionKey]));
    content.hidden = !shopSectionsExpanded[sectionKey];
  };
}

function getFilterLabel(options, value) {
  return options.find((option) => option.value === value)?.label || value;
}

function getActiveFilterItems() {
  const { categoryId, brand, sizeRange, sizes, color, query, maxPrice } = getShopParams();
  const filters = [];
  const categoryContext = getActiveCategoryContext(categoryId);

  if (categoryContext) {
    const label = categoryContext.parent
      ? `${categoryContext.parent.name} · ${childCategoryDisplayName(
        categoryContext.category.name,
        categoryContext.parent.name
      )}`
      : categoryContext.category.name;
    filters.push({ key: 'categoryId', label });
  } else if (categoryId) {
    filters.push({ key: 'categoryId', label: 'Categoria' });
  }
  if (sizeRange) {
    filters.push({ key: 'sizeRange', label: getFilterLabel(SHOP_SIZE_RANGES, sizeRange) });
  }
  sizes.forEach((size) => {
    filters.push({ key: 'sizes', value: size, label: `Tam. ${size}` });
  });
  if (color) filters.push({ key: 'color', label: `Cor: ${getFilterLabel(shopColors, color)}` });
  if (brand) filters.push({ key: 'brand', label: getFilterLabel(SHOP_BRANDS, brand) });
  if (maxPrice != null) {
    filters.push({ key: 'maxPrice', label: getFilterLabel(SHOP_PRICE_LIMITS, String(maxPrice)) });
  }
  if (query) {
    const natalWords = natalRemainingWords(query);
    filters.push({
      key: 'query',
      label: isNatalQuery(query)
        ? `Coleção de Natal${natalWords.length ? ` · ${natalWords.join(' ')}` : ''}`
        : `Busca: ${query}`,
    });
  }

  return filters;
}

function renderActiveFilters() {
  const container = document.querySelector('[data-active-filters]');
  const filters = getActiveFilterItems();
  container.hidden = filters.length === 0;
  container.innerHTML = filters.length ? `
    <div class="shop-active-filter-list" aria-label="Filtros ativos">
      ${filters.map((filter) => `
        <button class="shop-active-filter-chip" type="button"
          data-remove-filter="${filter.key}"
          ${filter.value ? `data-remove-filter-value="${escapeAttr(filter.value)}"` : ''}
          aria-label="Remover filtro ${escapeAttr(filter.label)}">
          <span>${escapeHtml(filter.label)}</span><span aria-hidden="true">×</span>
        </button>
      `).join('')}
    </div>
    <button class="shop-clear-filters shop-clear-filters--inline" type="button"
      data-clear-filters>Limpar filtros</button>
  ` : '';

  container.querySelectorAll('[data-remove-filter]').forEach((button) => {
    button.addEventListener('click', () => {
      if (button.dataset.removeFilter === 'sizes') {
        const params = getShopParams();
        applyShopFilters({
          ...params,
          sizes: params.sizes.filter((size) => size !== button.dataset.removeFilterValue),
        });
        return;
      }
      applyShopFilters({ ...getShopParams(), [button.dataset.removeFilter]: '' });
    });
  });
  container.querySelector('[data-clear-filters]')?.addEventListener('click', clearShopFilters);
}

function shopFocusIdentity(element) {
  if (!element?.closest('[data-filter-panel], [data-active-filters]')) return null;
  if (element.matches('input[name="category-filter"]')) {
    return { type: 'category', value: element.value };
  }
  if (element.matches('[data-filter-option]')) {
    return {
      type: 'option',
      option: element.dataset.filterOption,
      value: element.dataset.filterValue,
    };
  }
  if (element.matches('[data-category-group-toggle]')) {
    return { type: 'group', value: element.dataset.categoryGroupToggle };
  }
  if (element.matches('[data-remove-filter]')) {
    return {
      type: 'active',
      key: element.dataset.removeFilter,
      value: element.dataset.removeFilterValue || '',
    };
  }
  if (element.matches('[data-clear-filters]')) {
    return {
      type: 'clear',
      scope: element.closest('[data-active-filters]') ? 'active' : 'panel',
    };
  }
  return null;
}

function findShopFocusTarget(identity) {
  if (identity.type === 'category') {
    return [...document.querySelectorAll('input[name="category-filter"]')]
      .find((element) => element.value === identity.value);
  }
  if (identity.type === 'option') {
    return [...document.querySelectorAll('[data-filter-option]')].find((element) => (
      element.dataset.filterOption === identity.option
      && element.dataset.filterValue === identity.value
    ));
  }
  if (identity.type === 'group') {
    return [...document.querySelectorAll('[data-category-group-toggle]')]
      .find((element) => element.dataset.categoryGroupToggle === identity.value);
  }
  if (identity.type === 'active') {
    return [...document.querySelectorAll('[data-remove-filter]')]
      .find((element) => element.dataset.removeFilter === identity.key
        && (element.dataset.removeFilterValue || '') === identity.value);
  }
  const scope = identity.scope === 'active'
    ? document.querySelector('[data-active-filters]')
    : document.querySelector('[data-filter-panel]');
  return scope?.querySelector('[data-clear-filters]');
}

function focusShopFallback() {
  if (window.matchMedia('(max-width: 767px)').matches) {
    document.querySelector('[data-filter-toggle]').focus();
    return;
  }

  const panel = document.querySelector('[data-filter-panel]');
  let title = panel.querySelector('[data-filter-panel-title]');
  if (!title) {
    title = document.createElement('h2');
    title.className = 'visually-hidden';
    title.dataset.filterPanelTitle = '';
    title.textContent = 'Filtros';
    panel.prepend(title);
  }
  title.tabIndex = -1;
  title.focus();
}

function preserveFocus(renderFn) {
  const identity = shopFocusIdentity(document.activeElement);
  renderFn();
  if (!identity) return;

  const target = findShopFocusTarget(identity);
  if (target && !target.hidden && !target.closest('[hidden]')) {
    target.focus();
    return;
  }
  focusShopFallback();
}

function updateFilterControls() {
  const { brand, sizes, color, maxPrice, sort } = getShopParams();
  preserveFocus(() => {
    renderCategoryFilterList();
    updateCollapsibleFilterSection('size', shopSizes.length > 0);
    renderShopSizeOptions(sizes);
    updateCollapsibleFilterSection('color', shopColors.length > 0);
    renderColorFilterOptions(color);
    updateCollapsibleFilterSection('brand', true);
    renderFilterOptions('[data-brand-filter-options]', SHOP_BRANDS, brand, 'brand');
    updateCollapsibleFilterSection('price', true);
    renderFilterOptions('[data-price-filter-options]', SHOP_PRICE_LIMITS, maxPrice == null ? '' : String(maxPrice), 'maxPrice');

    const activeCount = getActiveFilterItems().length;
    document.querySelector('.shop-filter-panel [data-clear-filters]').hidden = activeCount === 0;
    document.querySelector('[data-filter-toggle]').textContent = activeCount
      ? `Filtros (${activeCount})`
      : 'Filtros';
    renderActiveFilters();
  });
  const sortSelect = document.querySelector('[data-shop-sort]');
  if (sortSelect) sortSelect.value = sort;
}

function getNatalRootCategories() {
  return ['meninas', 'meninos'].map((name) => allCategories.find((category) => (
    !category.parentId && normalizeCategoryName(category.name) === name
  ))).filter(Boolean);
}

function updateNatalCategoryPills() {
  const container = document.querySelector('[data-natal-category-pills]');
  if (!container) return;
  const { categoryId } = getShopParams();
  const natalMode = isNatalQuery(getShopParams().query);
  if (!natalMode) {
    container.hidden = true;
    container.innerHTML = '';
    return;
  }

  const roots = getNatalRootCategories();
  container.hidden = false;
  container.innerHTML = `
    <button class="shop-natal-category-pill" type="button" aria-pressed="${!categoryId}"
      data-natal-category-id="">Todos</button>
    ${roots.map((category) => `
      <button class="shop-natal-category-pill" type="button"
        aria-pressed="${categoryId === category.id}"
        data-natal-category-id="${escapeAttr(category.id)}">${escapeHtml(
          normalizeCategoryName(category.name) === 'meninas' ? 'Meninas' : 'Meninos'
        )}</button>
    `).join('')}
  `;

  container.querySelectorAll('[data-natal-category-id]').forEach((button) => {
    button.addEventListener('click', () => {
      applyShopFilters({ ...getShopParams(), categoryId: button.dataset.natalCategoryId });
    });
  });
}

function updateShopHeading() {
  const title = document.querySelector('.shop-title');
  const subtitle = document.querySelector('[data-shop-subtitle]');
  if (!title || !subtitle) return;
  const natalMode = isNatalQuery(getShopParams().query);
  title.textContent = natalMode ? 'Looks de Natal' : 'Loja';
  subtitle.textContent = natalMode
    ? 'Peças vermelhas e temáticas para meninas e meninos.'
    : '';
  subtitle.hidden = !natalMode;
  updateNatalCategoryPills();
}

function clearShopFilters() {
  applyShopFilters({ ...getShopParams(), categoryId: '', brand: '', sizeRange: '', sizes: [], color: '', query: '', maxPrice: '' });
}

async function applyShopFilters(nextParams, { reloadProducts = true } = {}) {
  const requestId = ++productsRequestSequence;
  setShopParams(nextParams);
  if (!reloadProducts) {
    updateFilterControls();
    updateBreadcrumb();
    updateShopHeading();
    updateShopSeo();
    renderFilteredProducts();
    updateLoadMoreButton();
    announceProductResults();
    return;
  }
  currentProductsPage = 0;
  renderProductsLoading();
  updateFilterControls();
  updateBreadcrumb();
  updateShopHeading();
  updateShopSeo();

  try {
    const response = await apiGet(buildProductsUrl(getShopParams(), 0));
    if (requestId !== productsRequestSequence) return;

    allProducts = response.content || [];
    currentProductsPage = response.page;
    totalProductsPages = response.totalPages;
    totalProductsElements = response.totalElements;
    updateFilterControls();
    renderFilteredProducts();
    updateLoadMoreButton();
    announceProductResults();
    await loadMoreProductsUntilVisible(requestId);
    updateLoadMoreButton();
    announceProductResults();
  } catch (error) {
    if (requestId !== productsRequestSequence) return;
    document.querySelector('[data-product-grid]').innerHTML =
      '<p class="empty-state empty-state--full-row">Não foi possível carregar os produtos.</p>';
    totalProductsPages = 1;
    currentProductsPage = 0;
    updateLoadMoreButton();
    showToast(error.message || 'Erro ao filtrar os produtos', 'error');
  }
}

function getClientPriceOptions() {
  const { maxPrice, sort } = getShopParams();
  return {
    maxPrice: SHOP_API_FEATURES.priceFilter ? null : maxPrice,
    sort: SHOP_API_FEATURES.priceSort ? 'novidades' : sort,
  };
}

function getVisibleProducts() {
  return applyClientPriceFilterAndSort(allProducts, getClientPriceOptions());
}

async function loadMoreProductsUntilVisible(requestId) {
  if (SHOP_API_FEATURES.priceFilter || getShopParams().maxPrice == null) return;
  let extraPages = 0;
  while (extraPages < 5 && getVisibleProducts().length < 12
    && currentProductsPage + 1 < totalProductsPages) {
    const loaded = await loadMoreProducts({ requestId });
    if (!loaded) break;
    extraPages += 1;
  }
}

function updateBreadcrumb() {
  const { categoryId } = getShopParams();
  const breadcrumb = document.querySelector('[data-breadcrumb-current]');
  if (!categoryId) {
    breadcrumb.textContent = isNatalQuery(getShopParams().query) ? 'Looks de Natal' : 'Loja';
    return;
  }
  const category = allCategories.find((item) => item.id === categoryId);
  breadcrumb.textContent = category ? category.name : 'Loja';
}

function updateShopSeo() {
  const params = getShopParams();
  if (isNatalQuery(params.query) && !params.categoryId) {
    applySeoMetadata({
      title: 'Looks de Natal | GabiKids',
      description: 'Roupas infantis de Natal para meninas e meninos na GabiKids: peças vermelhas, pijamas e looks para as festas.',
      url: `${SEO_SITE_URL}/shop.html?q=natal`,
    });
    return;
  }
  if (!params.categoryId) {
    applySeoMetadata({
      title: 'Loja | GabiKids',
      description: 'Confira todo o catálogo de moda infantil da GabiKids e filtre por categoria, tamanho, cor e marca.',
      url: `${SEO_SITE_URL}/shop.html`,
    });
    return;
  }
  applyShopSeo(allCategories);
}

function renderFilteredProducts() {
  const grid = document.querySelector('[data-product-grid]');
  const visibleProducts = getVisibleProducts();

  if (!visibleProducts.length) {
    grid.innerHTML = `
      <div class="empty-state empty-state--full-row">
        <div class="empty-state-icon">${ICONS.search}</div>
        <p>Nenhum produto encontrado com esses filtros.</p>
        <button class="btn btn-primary" type="button" data-empty-clear-filters>
          Limpar filtros
        </button>
      </div>
    `;
    grid.querySelector('[data-empty-clear-filters]').addEventListener('click', clearShopFilters);
    return;
  }

  grid.innerHTML = visibleProducts.map((product) => buildProductCard(product)).join('');
}

function announceProductResults() {
  const announcement = document.querySelector('[data-results-announcement]');
  const count = getVisibleProducts().length;
  const suffix = count === 1 ? '' : 's';
  announcement.textContent = `${count} produto${suffix} encontrado${suffix}`;
}

function initFilterToggle() {
  const toggle = document.querySelector('[data-filter-toggle]');
  const panel = document.querySelector('[data-filter-panel]');
  toggle.addEventListener('click', () => {
    const isOpen = panel.classList.toggle('is-open');
    toggle.setAttribute('aria-expanded', String(isOpen));
  });
}

function initShopSort() {
  const select = document.querySelector('[data-shop-sort]');
  if (!select) return;
  select.addEventListener('change', () => {
    applyShopFilters(
      { ...getShopParams(), sort: select.value },
      { reloadProducts: SHOP_API_FEATURES.priceSort },
    );
  });
}

function updateLoadMoreButton() {
  const wrapper = document.querySelector('[data-load-more-wrapper]');
  if (!wrapper) return;
  wrapper.hidden = currentProductsPage + 1 >= totalProductsPages;
}

async function loadMoreProducts({ requestId: existingRequestId = null } = {}) {
  if (isLoadingMoreProducts || currentProductsPage + 1 >= totalProductsPages) return;

  isLoadingMoreProducts = true;
  const requestId = existingRequestId ?? ++productsRequestSequence;
  const loadMoreBtn = document.querySelector('[data-load-more-btn]');
  if (loadMoreBtn) {
    loadMoreBtn.disabled = true;
    loadMoreBtn.textContent = 'Carregando...';
  }

  try {
    const response = await apiGet(
      buildProductsUrl(getShopParams(), currentProductsPage + 1)
    );
    if (requestId !== productsRequestSequence) return;

    allProducts = allProducts.concat(response.content || []);
    currentProductsPage = response.page;
    totalProductsPages = response.totalPages;
    totalProductsElements = response.totalElements;
    renderFilteredProducts();
    updateLoadMoreButton();
    announceProductResults();
    return true;
  } catch (error) {
    if (requestId !== productsRequestSequence) return;
    showToast(error.message || 'Não foi possível carregar mais produtos', 'error');
    return false;
  } finally {
    isLoadingMoreProducts = false;
    if (loadMoreBtn) {
      loadMoreBtn.disabled = false;
      loadMoreBtn.textContent = 'Carregar mais produtos';
    }
  }
}

async function handleLoadMoreProducts() {
  const requestId = ++productsRequestSequence;
  const loaded = await loadMoreProducts({ requestId });
  if (!loaded) return;
  await loadMoreProductsUntilVisible(requestId);
  updateLoadMoreButton();
  announceProductResults();
}

async function resolveBlingCategoryParam() {
  const params = new URLSearchParams(window.location.search);
  const blingCategoryId = params.get('blingCategory');
  if (!blingCategoryId) return;

  try {
    const category = await apiGet(`/categories/by-bling-id/${encodeURIComponent(blingCategoryId)}`);
    params.delete('blingCategory');
    params.set('category', category.id);
  } catch (error) {
    // Categoria ainda não sincronizada nesse ambiente: remove o parâmetro
    // inválido e segue sem filtro de categoria, em vez de quebrar a página.
    params.delete('blingCategory');
  }

  const newSearch = params.toString();
  const newUrl = `${window.location.pathname}${newSearch ? `?${newSearch}` : ''}`;
  window.history.replaceState(null, '', newUrl);
}

async function initShopPage() {
  await resolveBlingCategoryParam();
  const grid = document.querySelector('[data-product-grid]');
  const { categoryId } = getShopParams();
  const initialParams = getShopParams();
  shopSectionsExpanded = {
    size: initialParams.sizes.length > 0,
    brand: Boolean(initialParams.brand),
    price: initialParams.maxPrice != null,
    color: Boolean(initialParams.color),
  };
  initFilterToggle();
  initShopSort();

  const loadMoreBtn = document.querySelector('[data-load-more-btn]');
  if (loadMoreBtn) loadMoreBtn.addEventListener('click', handleLoadMoreProducts);
  document.querySelector('.shop-filter-panel [data-clear-filters]')
    .addEventListener('click', clearShopFilters);

  const requestId = ++productsRequestSequence;
  try {
    const [categories, productsResponse, colors, sizes] = await Promise.all([
      apiGet('/categories'),
      apiGet(buildProductsUrl(getShopParams(), 0)),
      loadShopColors(),
      loadShopSizes(),
    ]);
    if (requestId !== productsRequestSequence) return;
    allCategories = categories;
    shopColors = colors;
    shopSizes = sizes;
    updateShopSeo();
    allProducts = productsResponse.content;
    currentProductsPage = productsResponse.page;
    totalProductsPages = productsResponse.totalPages;
    totalProductsElements = productsResponse.totalElements;

    updateFilterControls();
    updateBreadcrumb();
    updateShopHeading();
    renderFilteredProducts();
    updateLoadMoreButton();
    announceProductResults();
    await loadMoreProductsUntilVisible(requestId);
    updateLoadMoreButton();
    announceProductResults();
  } catch (error) {
    grid.innerHTML = '<p class="empty-state">Não foi possível carregar os produtos.</p>';
    showToast(error.message || 'Erro ao carregar a loja', 'error');
  }
}

document.addEventListener('DOMContentLoaded', initShopPage);
