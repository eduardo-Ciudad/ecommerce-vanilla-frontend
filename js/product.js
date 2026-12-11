const RELATED_PRODUCTS_COUNT = 4;

const SHIPPING_ICON = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M3 7h11v10H3zM14 10h4l3 3v4h-7z"/><circle cx="7.5" cy="18.5" r="1.5"/><circle cx="17.5" cy="18.5" r="1.5"/></svg>';
const EXCHANGE_ICON = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M17 2l4 4-4 4M3 11V9a4 4 0 014-4h14M7 22l-4-4 4-4M21 13v2a4 4 0 01-4 4H3"/></svg>';
const SHIELD_ICON = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11z"/></svg>';
const PREVIOUS_IMAGE_ICON = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M15 18l-6-6 6-6"/></svg>';
const NEXT_IMAGE_ICON = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M9 18l6-6-6-6"/></svg>';

function sumCartQuantity(cart) {
  return cart.items.reduce((total, item) => total + item.quantity, 0);
}

function getProductId() {
  return new URLSearchParams(window.location.search).get('id');
}

function renderProductError(message) {
  document.querySelector('[data-product-root]').innerHTML = `
    <div class="empty-state">
      <div class="empty-state-icon">${ICONS.frown}</div>
      <p>${escapeHtml(message)}</p>
      <a class="btn btn-primary" href="shop.html">Voltar para a loja</a>
    </div>
  `;
}

function renderProductNotFound() {
  document.querySelector('[data-product-root]').innerHTML = `
    <section class="not-found-section not-found-section--product" aria-labelledby="product-not-found-title">
      <div class="not-found-glow" aria-hidden="true"></div>
      <div class="not-found-number" aria-hidden="true">404</div>
      <div class="not-found-content">
        <p class="not-found-label">Erro 404</p>
        <h1 class="not-found-title" id="product-not-found-title">Produto não encontrado</h1>
        <p class="not-found-description">Esse produto não está mais disponível ou o link está incorreto.</p>
        <div class="not-found-actions">
          <a class="btn btn-primary not-found-button" href="shop.html">Ver a loja</a>
        </div>
      </div>
    </section>
  `;
}

function renderBreadcrumb(product) {
  document.querySelector('[data-breadcrumb-current]').textContent = product.name;
  const categoryCrumb = document.querySelector('[data-breadcrumb-category]');
  if (product.categoryName) {
    categoryCrumb.innerHTML = `<a href="shop.html?category=${product.categoryId}">${escapeHtml(product.categoryName)}</a> <span>/</span>`;
  }
}

function buildGalleryMarkup(product, images) {
  const thumbnailsContent = images.length
    ? `
      <div class="product-thumbnails" aria-label="Imagens do produto">
        ${images.map((image, index) => `
          <button
            type="button"
            class="product-thumbnail${index === 0 ? ' is-active' : ''}"
            data-product-thumbnail
            data-full-image="${escapeHtml(image.url)}"
            aria-label="Exibir imagem ${index + 1} de ${escapeHtml(product.name)}"
            aria-pressed="${index === 0 ? 'true' : 'false'}"
          >
            <img
              src="${escapeHtml(image.thumbnailUrl || image.url)}"
              alt=""
            />
          </button>
        `).join('')}
      </div>
    `
    : '';
  const galleryNavigationContent = images.length > 1
    ? `
      <button
        type="button"
        class="product-gallery-arrow product-gallery-arrow--previous"
        data-gallery-direction="previous"
        aria-label="Exibir imagem anterior"
      >
        ${PREVIOUS_IMAGE_ICON}
      </button>
      <button
        type="button"
        class="product-gallery-arrow product-gallery-arrow--next"
        data-gallery-direction="next"
        aria-label="Exibir próxima imagem"
      >
        ${NEXT_IMAGE_ICON}
      </button>
    `
    : '';

  return `
        <div class="product-main-image">
          ${productCardBadge(product)}
          <span class="product-image-wishlist" aria-hidden="true">${ICONS.heart}</span>
          <div class="product-image" data-product-image-slot></div>
          ${galleryNavigationContent}
        </div>
        ${thumbnailsContent}
  `;
}

function productImageUrlsMatch(currentUrl, nextUrl) {
  if (!currentUrl || !nextUrl) return false;
  try {
    return new URL(currentUrl, window.location.href).href === new URL(nextUrl, window.location.href).href;
  } catch {
    return currentUrl === nextUrl;
  }
}

async function updateProductMainImage(mainImage, imageUrl, productName) {
  mainImage.alt = productName || '';
  if (!imageUrl) {
    mainImage.hidden = true;
    mainImage.style.viewTransitionName = 'none';
    return;
  }

  mainImage.hidden = false;
  if (productImageUrlsMatch(mainImage.currentSrc || mainImage.src, imageUrl)) return;

  const requestedUrl = String(imageUrl);
  mainImage.dataset.pendingSrc = requestedUrl;
  const preload = new Image();
  preload.src = requestedUrl;
  try { await preload.decode(); } catch { /* O src ainda é aplicado para manter o fallback do navegador. */ }
  await (window.productPageViewTransitionFinished || Promise.resolve());
  if (!mainImage.isConnected || mainImage.dataset.pendingSrc !== requestedUrl) return;
  mainImage.src = requestedUrl;
}

function mountProductMainImage(gallery, mainImage, product, images) {
  const slot = gallery.querySelector('[data-product-image-slot]');
  if (!slot || !mainImage) return;
  slot.append(mainImage);
  const imageUrl = images[0]?.url || product.imageUrl;
  if (!imageUrl) slot.insertAdjacentHTML('beforeend', productImagePlaceholder());
  updateProductMainImage(mainImage, imageUrl, product.name);
}

function renderGalleryForColor(product, color) {
  const gallery = document.querySelector('.product-gallery');
  if (!gallery) return;
  const mainImage = gallery.querySelector('[data-product-main-image]');

  const images = productImagesForColor(product, color);
  const currentUrls = Array.from(gallery.querySelectorAll('[data-product-thumbnail]'))
    .map((thumbnail) => thumbnail.dataset.fullImage);
  const nextUrls = images.map((image) => image.url);
  const hasSameImages = currentUrls.length === nextUrls.length
    && currentUrls.every((url, index) => url === nextUrls[index]);
  if (hasSameImages) return;

  gallery.innerHTML = buildGalleryMarkup(product, images);
  mountProductMainImage(gallery, mainImage, product, images);
  wireProductGallery();
}

function renderProduct(product) {
  renderBreadcrumb(product);
  applyProductSeo(product);

  const root = document.querySelector('[data-product-root]');
  const mainImage = root.querySelector('[data-product-main-image]');
  const productImages = Array.isArray(product.images)
    ? product.images.filter((image) => image?.url)
    : [];
  const specifications = Array.isArray(product.specifications)
    ? product.specifications
    : [];
  const specificationsContent = specifications.length
    ? `
      <dl class="product-specifications">
        ${specifications.map((specification) => `
          <div class="product-specification">
            <dt>${escapeHtml(specification.name || '')}</dt>
            <dd>${escapeHtml(specification.value || '')}</dd>
          </div>
        `).join('')}
      </dl>
    `
    : `
      <div class="empty-state empty-state--inline">
        <p>Nenhuma especificação cadastrada para este produto.</p>
      </div>
    `;
  const hasBrandiliSizeChart = isBrandili(product);
  const sizeChartContent = hasBrandiliSizeChart
    ? buildSizeChartMarkup(groupsForProduct(product))
    : '';

  root.innerHTML = `
    <div class="product-detail fade-in">
      <div class="product-gallery">
        ${buildGalleryMarkup(product, productImages)}
      </div>

      <div class="product-info">
        <div class="product-meta-row">
          <span class="badge product-category-badge">${escapeHtml(product.categoryName || '')}</span>
          <span class="product-sku" data-product-sku hidden></span>
        </div>

        <h1>${escapeHtml(product.name)}</h1>

        <div class="product-variants product-colors" data-product-colors hidden>
          <div class="product-variants-header">
            <h3>Cor: <span data-selected-color></span></h3>
          </div>
          <div class="variant-chips" data-color-chips></div>
        </div>

        <div class="product-variants">
          <div class="product-variants-header">
            <h3>Tamanho</h3>
            <button type="button" class="product-size-guide" data-size-guide${hasBrandiliSizeChart ? '' : ' hidden'}>Tabela de medidas</button>
          </div>
          <div class="variant-chips" data-variant-chips></div>
        </div>

        <div class="product-price-block">
          <span class="product-price is-placeholder" data-product-price>Selecione um tamanho</span>
          <span class="product-installment" data-product-installment hidden></span>
        </div>

        <div class="product-quantity">
          <h3>Quantidade</h3>
          <div class="quantity-input">
            <button type="button" data-qty-decrease aria-label="Diminuir quantidade">−</button>
            <input type="number" min="1" value="1" data-qty-input readonly />
            <button type="button" data-qty-increase aria-label="Aumentar quantidade">+</button>
          </div>
        </div>

        <div class="product-actions">
          <button class="btn btn-primary product-add-btn" type="button" data-add-to-cart disabled>
            ${ICONS.cart}
            <span>Adicionar ao carrinho</span>
          </button>
          <span class="product-wishlist-btn" aria-hidden="true">${ICONS.heart}</span>
        </div>

        <form class="product-shipping" data-shipping-form>
          <span class="product-shipping-title">Calcular Frete</span>
          <div class="product-shipping-row">
            <input type="text" inputmode="numeric" maxlength="9" placeholder="00000-000" data-shipping-cep />
            <button type="submit">Calcular</button>
          </div>
          <div class="product-shipping-result" data-shipping-result></div>
        </form>

        <div class="product-benefits">
          <span>${SHIPPING_ICON} Envio para todo o Brasil</span>
          <span>${EXCHANGE_ICON} Troca em 30 dias</span>
          <span>${SHIELD_ICON} Compra segura</span>
        </div>
      </div>
    </div>

    <div class="product-tabs">
      <div class="product-tabs-nav" role="tablist">
        <button type="button" class="is-active" data-tab-trigger="desc" role="tab">Descrição</button>
        <button type="button" data-tab-trigger="specs" role="tab">Especificações</button>
        <button type="button" data-tab-trigger="size" role="tab"${hasBrandiliSizeChart ? '' : ' hidden'}>Tabela de Medidas</button>
        <button type="button" data-tab-trigger="reviews" role="tab">Avaliações</button>
      </div>
      <div class="product-tab-panel" data-tab-panel="desc">
        <p>${escapeHtml(product.description || 'Sem descrição disponível.')}</p>
      </div>
      <div class="product-tab-panel" data-tab-panel="specs" hidden>
        ${specificationsContent}
      </div>
      <div class="product-tab-panel product-size-chart" data-tab-panel="size" hidden>
        ${sizeChartContent}
      </div>
      <div class="product-tab-panel" data-tab-panel="reviews" hidden>
        <div class="empty-state empty-state--inline">
          <p>Ainda não há avaliações para este produto.</p>
        </div>
      </div>
    </div>

    <div class="related-products" data-related-root hidden>
      <div class="section-header-row">
        <div>
          <div class="section-eyebrow">Você também pode gostar</div>
          <h2 class="section-heading">Produtos Relacionados</h2>
        </div>
        <a class="section-link" href="shop.html${product.categoryId ? `?category=${product.categoryId}` : ''}">Ver todos →</a>
      </div>
      <div class="product-grid" data-related-grid></div>
    </div>
  `;

  mountProductMainImage(root.querySelector('.product-gallery'), mainImage, product, productImages);

  wireProductGallery();
  wireProductInteractions(product);
  wireProductTabs();
  wireShippingForm();
  loadRelatedProducts(product);
}

const SIZE_CHART_MEASUREMENT_LABELS = {
  altura: 'Altura',
  torax: 'Tórax',
  cintura: 'Cintura',
  quadril: 'Quadril',
};

function buildSizeChartMarkup(groups) {
  const groupMarkup = groups.map((group) => `
    <section class="size-chart-group" data-size-chart-group="${escapeHtml(group.id)}">
      <h3 class="size-chart-title">${escapeHtml(group.title)}</h3>
      <div class="size-chart-scroll" tabindex="0" role="region" aria-label="Tabela de medidas ${escapeHtml(group.title)}">
        <table>
          <thead>
            <tr>
              <th scope="col">Medida</th>
              ${group.sizes.map((size) => `<th scope="col" data-size-chart-column="${escapeHtml(size)}">${escapeHtml(size)}</th>`).join('')}
            </tr>
          </thead>
          <tbody>
            ${Object.entries(SIZE_CHART_MEASUREMENT_LABELS).map(([key, label]) => `
              <tr>
                <th scope="row">${escapeHtml(label)}</th>
                ${group.measurements[key].map((value, index) => `<td data-size-chart-column="${escapeHtml(group.sizes[index])}">${escapeHtml(value)}</td>`).join('')}
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    </section>
  `).join('');

  return `
    <div class="size-chart-groups">${groupMarkup}</div>
    <p class="size-chart-note">Medidas em cm, conforme tabela oficial da Brandili. Podem variar levemente conforme o modelo.</p>
  `;
}

function updateSizeChartHighlight(size, categoryName) {
  const selectedColumn = columnForSize(size);
  document.querySelectorAll('[data-size-chart-column]').forEach((cell) => {
    cell.classList.remove('is-selected');
  });

  const groupId = groupForSize(size, categoryName);
  if (!groupId || !selectedColumn) return;

  const group = document.querySelector(`[data-size-chart-group="${groupId}"]`);
  group?.querySelectorAll('[data-size-chart-column]').forEach((cell) => {
    cell.classList.toggle('is-selected', cell.dataset.sizeChartColumn === selectedColumn);
  });
}

function wireProductGallery() {
  const mainImage = document.querySelector('[data-product-main-image]');
  const thumbnails = document.querySelectorAll('[data-product-thumbnail]');
  const navigationButtons = document.querySelectorAll('[data-gallery-direction]');

  if (!mainImage || !thumbnails.length) return;

  thumbnails.forEach((thumbnail) => {
    const thumbnailImage = thumbnail.querySelector('img');

    if (thumbnailImage) {
      thumbnailImage.addEventListener('error', () => {
        thumbnailImage.src = thumbnail.dataset.fullImage;
      }, { once: true });
    }

    thumbnail.addEventListener('click', () => {
      mainImage.src = thumbnail.dataset.fullImage;

      thumbnails.forEach((item) => {
        const isActive = item === thumbnail;
        item.classList.toggle('is-active', isActive);
        item.setAttribute('aria-pressed', String(isActive));
      });
    });
  });

  navigationButtons.forEach((button) => {
    button.addEventListener('click', () => {
      const activeIndex = Array.from(thumbnails)
        .findIndex((thumbnail) => thumbnail.classList.contains('is-active'));
      const currentIndex = activeIndex >= 0 ? activeIndex : 0;
      const offset = button.dataset.galleryDirection === 'next' ? 1 : -1;
      const targetIndex = (currentIndex + offset + thumbnails.length) % thumbnails.length;

      thumbnails[targetIndex].click();
    });
  });
}

function wireProductTabs() {
  const triggers = document.querySelectorAll('[data-tab-trigger]');
  triggers.forEach((trigger) => {
    trigger.addEventListener('click', () => {
      const tab = trigger.dataset.tabTrigger;
      triggers.forEach((t) => t.classList.toggle('is-active', t === trigger));
      document.querySelectorAll('[data-tab-panel]').forEach((panel) => {
        panel.hidden = panel.dataset.tabPanel !== tab;
      });
    });
  });

  const sizeGuideButton = document.querySelector('[data-size-guide]:not([hidden])');
  const sizeTabTrigger = document.querySelector('[data-tab-trigger="size"]:not([hidden])');
  sizeGuideButton?.addEventListener('click', () => {
    sizeTabTrigger?.click();
    sizeTabTrigger?.scrollIntoView({
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
      block: 'start',
    });
  });
}

function shippingOptionRow(option) {
  return `
    <div class="product-shipping-option">
      <span>${escapeHtml(option.methodLabel)} — até ${applyHandlingDays(option.deadlineDays)} dias úteis</span>
      <strong>${option.freeShipping ? 'Grátis' : formatPrice(option.price)}</strong>
    </div>
  `;
}

function wireShippingForm() {
  const form = document.querySelector('[data-shipping-form]');
  const cepInput = document.querySelector('[data-shipping-cep]');
  const result = document.querySelector('[data-shipping-result]');

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const digits = cepInput.value.replace(/\D/g, '');

    if (digits.length !== 8) {
      result.innerHTML = '<p class="empty-state empty-state--inline">Informe um CEP válido.</p>';
      return;
    }

    result.innerHTML = '<p class="empty-state empty-state--inline"><span class="spinner"></span> Calculando frete...</p>';

    try {
      const unitPrice = Number(form.dataset.unitPrice) || 0;
      const quantity = Number(document.querySelector('[data-qty-input]')?.value) || 1;
      const subtotal = unitPrice * quantity;
      const subtotalParam = Number.isFinite(subtotal) && subtotal > 0
        ? `&subtotal=${encodeURIComponent(subtotal.toFixed(2))}`
        : '';
      const options = await apiGet(`/shipping/calculate?cep=${encodeURIComponent(digits)}${subtotalParam}`);
      result.innerHTML = options.length
        ? options.map(shippingOptionRow).join('')
        : '<p class="empty-state empty-state--inline">Não foi possível calcular o frete para este CEP.</p>';
    } catch (error) {
      result.innerHTML = '<p class="empty-state empty-state--inline">Não foi possível calcular o frete para este CEP.</p>';
      showToast(error.message || 'Erro ao calcular frete', 'error');
    }
  });
}

async function loadRelatedProducts(product) {
  if (!product.categoryId) return;

  const grid = document.querySelector('[data-related-grid]');
  const section = document.querySelector('[data-related-root]');

  try {
    const response = await apiGet(`/products?page=0&size=20`);
    const related = response.content
      .filter((p) => p.categoryId === product.categoryId && p.id !== product.id)
      .slice(0, RELATED_PRODUCTS_COUNT);

    if (!related.length) return;

    grid.innerHTML = related.map((p) => buildProductCard(p)).join('');
    section.hidden = false;
  } catch (error) {
    logAppError('product.related.load', error, {
      code: 'RELATED_PRODUCTS_LOAD_FAILED',
      productId: product.id,
    });
  }
}

function wireProductInteractions(product) {
  const chipsContainer = document.querySelector('[data-variant-chips]');
  const colorsBlock = document.querySelector('[data-product-colors]');
  const colorChipsContainer = document.querySelector('[data-color-chips]');
  const selectedColorEl = document.querySelector('[data-selected-color]');
  const priceEl = document.querySelector('[data-product-price]');
  const installmentEl = document.querySelector('[data-product-installment]');
  const skuEl = document.querySelector('[data-product-sku]');
  const qtyInput = document.querySelector('[data-qty-input]');
  const addButton = document.querySelector('[data-add-to-cart]');

  let selectedVariant = null;
  let selectedColor = null;
  let addSuccessTimeout = null;
  let addButtonOriginalContent = null;

  function syncAddButtonState() {
    addButton.disabled = !selectedVariant || Number(selectedVariant.stock) <= 0;
  }

  function restoreAddButtonSuccess() {
    if (addSuccessTimeout) clearTimeout(addSuccessTimeout);
    addSuccessTimeout = null;
    addButton.classList.remove('is-success');
    if (addButtonOriginalContent !== null) addButton.innerHTML = addButtonOriginalContent;
    addButtonOriginalContent = null;
    syncAddButtonState();
  }

  const variants = [...(product.variants || [])].sort(compareVariantSizes);
  const colors = [...new Map(
    variants
      .filter((variant) => String(variant.color || '').trim())
      .map((variant) => [normalizeVariantValue(variant.color), String(variant.color).trim()])
  ).values()].sort((a, b) => a.localeCompare(b, 'pt-BR', { sensitivity: 'base' }));

  function resetVariantSelection() {
    if (addSuccessTimeout) restoreAddButtonSuccess();
    selectedVariant = null;
    skuEl.hidden = true;
    skuEl.innerHTML = '';
    renderPriceSummary();
    chipsContainer.querySelectorAll('.variant-chip').forEach((chip) => {
      chip.classList.remove('is-selected');
    });
    const indicator = chipsContainer.querySelector('.variant-selection-indicator');
    if (indicator) indicator.hidden = true;
    chipsContainer.classList.remove('has-sliding-indicator');
    qtyInput.value = 1;
    qtyInput.removeAttribute('max');
    addButton.disabled = true;
    document.querySelector('[data-shipping-form]').dataset.unitPrice = '';
    updateSizeChartHighlight(null, product.categoryName);
  }

  function visibleVariants() {
    if (!selectedColor) return variants;
    const normalizedColor = normalizeVariantValue(selectedColor);
    return variants.filter((variant) => (
      !String(variant.color || '').trim()
      || normalizeVariantValue(variant.color) === normalizedColor
    ));
  }

  function renderPriceSummary() {
    const summary = getVariantPriceSummary(visibleVariants());
    if (summary.type === 'none') {
      priceEl.textContent = 'Selecione um tamanho';
      priceEl.classList.add('is-placeholder');
      installmentEl.hidden = true;
      installmentEl.textContent = '';
      return;
    }

    priceEl.textContent = summary.type === 'single'
      ? formatPrice(summary.price)
      : `${formatPrice(summary.min)} – ${formatPrice(summary.max)}`;
    priceEl.classList.remove('is-placeholder');
    installmentEl.hidden = false;
    installmentEl.textContent = 'ou em até 3x sem juros no cartão';
  }

  function renderSizeChips() {
    const filteredVariants = visibleVariants();
    chipsContainer.innerHTML = filteredVariants.length
      ? filteredVariants.map((variant) => `
          <button type="button" class="variant-chip" data-variant-id="${escapeAttr(variant.id)}"
            ${Number(variant.stock) <= 0
    ? `disabled aria-label="Tamanho ${escapeAttr(variant.size)} esgotado" title="Esgotado"`
    : ''}>
            <span>${escapeHtml(variant.size)}</span>
          </button>
        `).join('')
      : '<p class="empty-state empty-state--inline">Sem variações cadastradas.</p>';

    if (filteredVariants.length) {
      chipsContainer.insertAdjacentHTML('afterbegin', '<span class="variant-selection-indicator" aria-hidden="true"></span>');
    }

    chipsContainer.querySelectorAll('.variant-chip:not(:disabled)').forEach((chip) => {
      chip.addEventListener('click', () => {
        const variant = filteredVariants.find((item) => String(item.id) === chip.dataset.variantId);
        selectVariant(variant);
      });
    });
  }

  renderPriceSummary();

  function selectVariant(variant) {
    if (!variant || Number(variant.stock) <= 0) {
      resetVariantSelection();
      return;
    }
    if (addSuccessTimeout) restoreAddButtonSuccess();
    selectedVariant = variant;
    const sku = String(variant.sku || '').trim();
    skuEl.hidden = !sku;
    skuEl.innerHTML = sku ? `SKU: ${escapeHtml(sku)}` : '';
    chipsContainer.querySelectorAll('.variant-chip').forEach((chip) => {
      chip.classList.toggle('is-selected', chip.dataset.variantId === String(variant.id));
    });
    priceEl.textContent = formatPrice(variant.price);
    priceEl.classList.remove('is-placeholder');
    installmentEl.hidden = false;
    installmentEl.textContent = 'ou em até 3x sem juros no cartão';
    qtyInput.value = 1;
    qtyInput.max = variant.stock;
    syncAddButtonState();
    document.querySelector('[data-shipping-form]').dataset.unitPrice = variant.price;
    updateSizeChartHighlight(variant.size, product.categoryName);
    requestAnimationFrame(updateSizeSelectionIndicator);

    const url = new URL(window.location.href);
    url.searchParams.set('id', product.id);
    url.searchParams.set('variant', variant.id);
    history.replaceState(null, '', `${url.pathname}${url.search}${url.hash}`);
  }

  function updateSizeSelectionIndicator() {
    const indicator = chipsContainer.querySelector('.variant-selection-indicator');
    const selected = chipsContainer.querySelector('.variant-chip.is-selected');
    const chips = [...chipsContainer.querySelectorAll('.variant-chip')];
    if (!indicator || !selected || selected.disabled || !chips.length) {
      if (indicator) indicator.hidden = true;
      chipsContainer.classList.remove('has-sliding-indicator');
      return;
    }
    const isSingleLine = chips.every((chip) => chip.offsetTop === chips[0].offsetTop);
    indicator.hidden = !isSingleLine;
    chipsContainer.classList.toggle('has-sliding-indicator', isSingleLine);
    if (!isSingleLine) return;
    indicator.style.width = `${selected.offsetWidth}px`;
    indicator.style.height = `${selected.offsetHeight}px`;
    indicator.style.transform = `translate(${selected.offsetLeft}px, ${selected.offsetTop}px)`;
  }

  function selectColor(color) {
    const previousSize = selectedVariant?.size;
    selectedColor = color;
    renderGalleryForColor(product, color);
    selectedColorEl.textContent = color;
    colorChipsContainer.querySelectorAll('[data-color-index]').forEach((chip) => {
      chip.setAttribute('aria-pressed', String(colors[Number(chip.dataset.colorIndex)] === color));
    });
    renderSizeChips();

    const matchingVariant = previousSize
      ? visibleVariants().find((variant) => (
        Number(variant.stock) > 0
        && normalizeVariantValue(variant.size) === normalizeVariantValue(previousSize)
      ))
      : null;
    if (matchingVariant) {
      selectVariant(matchingVariant);
    } else {
      resetVariantSelection();
    }
  }

  if (colors.length) {
    colorsBlock.hidden = false;
    colorChipsContainer.innerHTML = colors.map((color, index) => {
      const hasStock = variants.some((variant) => (
        normalizeVariantValue(variant.color) === normalizeVariantValue(color)
        && Number(variant.stock) > 0
      ));
      return `
        <button type="button" class="variant-chip color-chip" data-color-index="${index}"
          aria-pressed="false" ${hasStock ? '' : 'disabled'}>
          ${variantColorSwatchMarkup(color, product, { decorative: true })}
          <span>${escapeHtml(color)}</span>
        </button>
      `;
    }).join('');

    colorChipsContainer.querySelectorAll('[data-color-index]:not(:disabled)').forEach((chip) => {
      chip.addEventListener('click', () => selectColor(colors[Number(chip.dataset.colorIndex)]));
    });

    const firstAvailableColor = colors.find((color) => variants.some((variant) => (
      normalizeVariantValue(variant.color) === normalizeVariantValue(color)
      && Number(variant.stock) > 0
    )));
    if (firstAvailableColor) selectColor(firstAvailableColor);
    else renderSizeChips();
  } else {
    renderSizeChips();
  }

  const requestedVariantId = new URLSearchParams(window.location.search).get('variant');
  const requestedVariant = requestedVariantId
    ? variants.find((variant) => String(variant.id) === requestedVariantId)
    : null;
  if (requestedVariant) {
    const requestedColor = String(requestedVariant.color || '').trim();
    if (requestedColor) selectColor(requestedColor);
    selectVariant(requestedVariant);
  }

  const analyticsVariant = selectedVariant || variants.find((variant) => Number(variant.stock) > 0);
  if (analyticsVariant && typeof window.trackViewItem === 'function') {
    try {
      window.trackViewItem(product, analyticsVariant);
    } catch (error) {
      console.debug('Falha ao registrar view_item.', error);
    }
  }

  document.querySelector('[data-qty-decrease]').addEventListener('click', () => {
    const value = Math.max(1, Number(qtyInput.value) - 1);
    qtyInput.value = value;
  });

  document.querySelector('[data-qty-increase]').addEventListener('click', () => {
    if (!selectedVariant) return;
    const value = Math.min(selectedVariant.stock, Number(qtyInput.value) + 1);
    qtyInput.value = value;
  });

  addButton.addEventListener('click', async () => {
    if (!selectedVariant) return;
    addButton.disabled = true;
    const originalContent = addButton.innerHTML;
    addButtonOriginalContent = originalContent;
    addButton.innerHTML = '<span class="spinner"></span>';

    try {
      const items = await cartService.addItem(product, selectedVariant, Number(qtyInput.value));
      cartService.syncCartBadge(items);
      addButton.classList.add('is-success');
      addButton.innerHTML = '<span class="ms is-filled" aria-hidden="true">check_circle</span><span>Adicionado à sacola</span>';
      const displayedImage = document.querySelector('[data-product-main-image]');
      runAddToCartFeedback(addButton, displayedImage?.currentSrc || displayedImage?.src || product.imageUrl);
      addSuccessTimeout = setTimeout(restoreAddButtonSuccess, 1600);
    } catch (error) {
      showToast(error.message || 'Não foi possível adicionar ao carrinho', 'error');
      restoreAddButtonSuccess();
    }
  });

  window.addEventListener('resize', updateSizeSelectionIndicator);
}

async function initProductPage() {
  const id = getProductId();
  if (!id) {
    renderProductNotFound();
    return;
  }

  try {
    const product = await apiGet(`/products/${id}`);
    renderProduct(product);
  } catch (error) {
    if (error.status === 404) {
      renderProductNotFound();
      return;
    }
    renderProductError(error.message || 'Não foi possível carregar este produto.');
  }
}

document.addEventListener('DOMContentLoaded', initProductPage);
