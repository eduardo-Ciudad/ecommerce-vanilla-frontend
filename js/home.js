const HOME_PRODUCT_PREVIEW_COUNT = 8;
const HOME_BESTSELLERS_FETCH_COUNT = 16;
const HERO_SLIDE_INTERVAL = 6000;
const HERO_INTRO_DURATION = 900;
const CHRISTMAS_COUPON_ENDS_AT = new Date('2026-12-26T00:00:00-03:00');
const HOME_API_FEATURES = { bestSellers: false };
const HOME_EDITORIAL_BLING_PRODUCT_IDS = [
  16686012341,
  16686012742,
  16685988331,
];
const BEST_SELLER_TABS = [
  { key: 'meninas', label: 'Meninas' },
  { key: 'meninos', label: 'Meninos' },
  { key: 'bebe', label: 'Bebê' },
];
let newArrivalsIdsPromise = Promise.resolve(new Set());

function removeCouponSlide() {
  document.querySelector('[data-hero-coupon-slide]')?.remove();
  document.querySelector('[data-hero-coupon-dot]')?.remove();
  document.querySelectorAll('[data-hero-dot]').forEach((dot, index) => {
    dot.setAttribute('aria-label', `Ir para o slide ${index + 1}`);
  });
}

function removeShippingSlide() {
  document.querySelector('[data-hero-shipping-slide]')?.remove();
  document.querySelector('[data-hero-shipping-dot]')?.remove();
  document.querySelectorAll('[data-hero-dot]').forEach((dot, index) => {
    dot.setAttribute('aria-label', `Ir para o slide ${index + 1}`);
  });
}

async function prepareCouponSlide(state) {
  const slide = document.querySelector('[data-hero-coupon-slide]');
  if (!slide) return;

  try {
    const coupon = await getCouponHighlight();
    if (state.cancelled) return;
    if (!coupon) {
      removeCouponSlide();
      return;
    }

    if (isAuthenticated()) {
      const availableCoupons = await getAvailableCoupons();
      if (state.cancelled) return;
      const canUseCoupon = availableCoupons.some((availableCoupon) => (
        String(availableCoupon.code).toUpperCase() === String(coupon.code).toUpperCase()
      ));
      if (!canUseCoupon) {
        removeCouponSlide();
        return;
      }
    }

    if (state.cancelled) return;

    const couponPercent = slide.querySelector('[data-coupon-percent]');
    const couponCode = slide.querySelector('[data-coupon-code]');
    const couponAction = slide.querySelector('[data-coupon-action]');
    couponPercent.textContent = Number(coupon.discountPercent).toLocaleString('pt-BR', {
      maximumFractionDigits: 2,
    });
    couponCode.textContent = String(coupon.code ?? '');
    if (isAuthenticated()) {
      couponAction.textContent = 'Ver produtos';
      couponAction.href = 'shop.html';
    } else {
      couponAction.textContent = 'Criar minha conta';
      couponAction.href = 'auth.html?tab=register';
    }
  } catch (error) {
    if (state.cancelled) return;
    removeCouponSlide();
  }
}

async function prepareShippingSlide(state) {
  const slide = document.querySelector('[data-hero-shipping-slide]');
  if (!slide) return;

  try {
    const rule = await getFreeShippingRule();
    if (state.cancelled) return;
    if (!rule || !Number.isFinite(rule.threshold)) {
      removeShippingSlide();
      return;
    }

    slide.querySelector('[data-shipping-threshold]').textContent = Number(rule.threshold).toLocaleString('pt-BR', {
      minimumFractionDigits: Number.isInteger(rule.threshold) ? 0 : 2,
      maximumFractionDigits: 2,
    });
  } catch (error) {
    if (state.cancelled) return;
    removeShippingSlide();
  }
}

function initHeroCarousel() {
  const hero = document.querySelector('.hero');
  if (!hero) return;

  const slides = Array.from(hero.querySelectorAll('[data-hero-slide]'));
  const dots = Array.from(hero.querySelectorAll('[data-hero-dot]'));
  const arrows = Array.from(hero.querySelectorAll('[data-hero-direction]'));
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let activeIndex = 0;
  let timerId = null;
  let isPointerOverHero = false;
  let isFocusWithinHero = false;
  let isManuallyPaused = false;
  let isIntroComplete = false;
  const pauseButton = hero.querySelector('[data-hero-pause]');

  function isAutoplayPaused() {
    return isPointerOverHero || isFocusWithinHero || isManuallyPaused;
  }

  function syncPauseState() {
    hero.classList.toggle('is-autoplay-paused', isAutoplayPaused());
    if (isAutoplayPaused()) {
      stopTimer();
    } else {
      startTimer();
    }
  }

  function updatePauseButton() {
    if (!pauseButton) return;
    const isPaused = isManuallyPaused;
    pauseButton.setAttribute('aria-pressed', String(isPaused));
    pauseButton.setAttribute('aria-label', isPaused ? 'Retomar destaques' : 'Pausar destaques');
    const icon = pauseButton.querySelector('[data-hero-pause-icon]');
    if (!icon) return;
    icon.innerHTML = isPaused
      ? '<path d="m8 5 10 7-10 7V5Z"></path>'
      : '<path d="M8 5v14M16 5v14"></path>';
  }

  function restartDotProgress() {
    dots.forEach((dot) => dot.classList.remove('is-progressing'));
    if (reducedMotion.matches) return;
    const activeDot = dots[activeIndex];
    void activeDot?.offsetWidth;
    activeDot?.classList.add('is-progressing');
  }

  function stopTimer() {
    if (timerId === null) return;
    window.clearInterval(timerId);
    timerId = null;
  }

  function startTimer(restartProgress = true) {
    stopTimer();
    if (reducedMotion.matches || isAutoplayPaused() || !isIntroComplete) return;
    if (restartProgress) restartDotProgress();

    timerId = window.setInterval(() => {
      goToSlide(activeIndex + 1);
    }, HERO_SLIDE_INTERVAL);
  }

  function goToSlide(index, restartTimer = false) {
    activeIndex = (index + slides.length) % slides.length;
    slides.forEach((slide, slideIndex) => {
      const isActive = slideIndex === activeIndex;
      slide.classList.toggle('is-active', isActive);
      slide.setAttribute('aria-hidden', String(!isActive));
    });

    dots.forEach((dot, dotIndex) => {
      const isActive = dotIndex === activeIndex;
      dot.classList.toggle('is-active', isActive);
      dot.setAttribute('aria-current', String(isActive));
    });

    if (isIntroComplete) restartDotProgress();

    if (restartTimer) startTimer(false);
  }

  dots.forEach((dot, index) => {
    dot.addEventListener('click', () => {
      goToSlide(index, true);
    });
  });

  arrows.forEach((arrow) => {
    arrow.addEventListener('click', () => {
      const offset = arrow.dataset.heroDirection === 'next' ? 1 : -1;
      const targetIndex = (activeIndex + offset + dots.length) % dots.length;

      dots[targetIndex].click();
    });
  });

  hero.addEventListener('mouseenter', () => {
    isPointerOverHero = true;
    syncPauseState();
  });

  hero.addEventListener('mouseleave', () => {
    isPointerOverHero = false;
    syncPauseState();
  });

  hero.addEventListener('focusin', () => {
    isFocusWithinHero = true;
    syncPauseState();
  });

  hero.addEventListener('focusout', (event) => {
    if (hero.contains(event.relatedTarget)) return;
    isFocusWithinHero = false;
    syncPauseState();
  });

  pauseButton?.addEventListener('click', () => {
    isManuallyPaused = !isManuallyPaused;
    updatePauseButton();
    syncPauseState();
  });

  reducedMotion.addEventListener('change', () => {
    if (reducedMotion.matches) {
      stopTimer();
      dots.forEach((dot) => dot.classList.remove('is-progressing'));
      return;
    }
    syncPauseState();
  });
  updatePauseButton();
  goToSlide(0);
  if (reducedMotion.matches) {
    document.documentElement.classList.remove('js-hero-intro');
    isIntroComplete = true;
  } else {
    window.setTimeout(() => {
      document.documentElement.classList.remove('js-hero-intro');
      isIntroComplete = true;
      startTimer();
    }, HERO_INTRO_DURATION);
  }
}

let categoriesPromise = null;

function loadCategories() {
  if (!categoriesPromise) {
    categoriesPromise = apiGet('/categories').catch((error) => {
      categoriesPromise = null;
      throw error;
    });
  }
  return categoriesPromise;
}

async function renderVaralLinks() {
  const links = document.querySelectorAll('[data-varal-link]');
  if (!links.length) return;
  try {
    const categories = await loadCategories();
    links.forEach((link) => {
      const categoryId = getRootCategoryId(categories, link.dataset.varalLink);
      if (categoryId) {
        link.href = `shop.html?category=${encodeURIComponent(categoryId)}`;
      }
    });
  } catch (error) {
    // Mantém o href padrão (shop.html) definido no HTML
  }
}

function renderEditorial(products) {
  const root = document.querySelector('[data-editorial]');
  if (!root) return;

  const list = products.map((product) => buildProductCard(product)).join('');

  root.innerHTML = `
    <div class="editorial-feature">
      <a class="editorial-feature-media" href="shop.html?q=natal" aria-label="Ver todos os looks de Natal">
        <img src="img/hero/card-natal.jpeg" alt="Presentes de Natal embrulhados com papel de poinsétia" loading="lazy" />
      </a>
      <div class="editorial-copy">
        <div class="editorial-eyebrow">Especial de Natal</div>
        <h2 class="editorial-title">Looks de Natal</h2>
        <p class="editorial-text">Três peças escolhidas a dedo para a ceia, as fotos em família e a troca de presentes.</p>
        <div class="editorial-list">${list}</div>
        <a class="editorial-feature-cta" href="shop.html?q=natal">
          Ver todos os looks de Natal
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
            <path d="M5 12h13M13 6l6 6-6 6"></path>
          </svg>
        </a>
      </div>
    </div>
  `;
}

async function renderChristmasEditorial() {
  const requests = HOME_EDITORIAL_BLING_PRODUCT_IDS.map((blingId) => apiGet(`/products/by-bling-id/${blingId}`));
  const results = await Promise.allSettled(requests);
  const products = results
    .filter((result) => result.status === 'fulfilled')
    .map((result) => result.value);

  renderEditorial(products);
}

function renderProductGridState(grid, products) {
  if (!products.length) {
    grid.innerHTML = '<p class="empty-state">Nenhum produto disponível no momento.</p>';
    return;
  }
  grid.innerHTML = products.map((product) => buildProductCard(product)).join('');
}

function renderProductGridError(grid) {
  grid.innerHTML = '<p class="empty-state">Não foi possível carregar os produtos.</p>';
}

function renderProductGridSkeletons(grid) {
  grid.innerHTML = Array.from({ length: 4 }, () => (
    '<div class="skeleton product-card-skeleton"></div>'
  )).join('');
}

function buildBestSellersUrl(tabKey, categories) {
  const query = getBestSellerTabQuery(tabKey, categories);
  if (!query) return null;
  const bestSellingQuery = HOME_API_FEATURES.bestSellers ? '&sort=bestSelling' : '';
  return `/products?page=0&size=${HOME_BESTSELLERS_FETCH_COUNT}&${query}${bestSellingQuery}`;
}

function buildBestSellersShopUrl(tabKey, categories) {
  const apiQuery = getBestSellerTabQuery(tabKey, categories);
  if (!apiQuery) return 'shop.html';

  const params = new URLSearchParams(apiQuery);
  if (params.has('categoryId')) {
    const categoryId = params.get('categoryId');
    params.delete('categoryId');
    params.set('category', categoryId);
  }

  const query = params.toString();
  return query ? `shop.html?${query}` : 'shop.html';
}

async function renderNewArrivals() {
  const grid = document.querySelector('[data-new-products-grid]');
  newArrivalsIdsPromise = (async () => {
    if (!grid) return new Set();
    try {
      const response = await apiGet(`/products?page=0&size=${HOME_PRODUCT_PREVIEW_COUNT}`);
      const products = Array.isArray(response.content) ? response.content : [];
      renderProductGridState(grid, response.content || []);
      return new Set(products.map((product) => product?.id));
    } catch (error) {
      renderProductGridError(grid);
      return new Set();
    }
  })();
  return newArrivalsIdsPromise;
}

function removeChristmasSlide() {
  document.querySelector('[data-hero-christmas-slide]')?.remove();
  document.querySelector('[data-hero-christmas-dot]')?.remove();
  document.querySelectorAll('[data-hero-dot]').forEach((dot, index) => {
    dot.setAttribute('aria-label', `Ir para o slide ${index + 1}`);
  });

  const nextSlide = document.querySelector('[data-hero-slide]');
  const nextDot = document.querySelector('[data-hero-dot]');
  if (nextSlide && nextDot) {
    nextSlide.classList.add('is-active');
    nextSlide.setAttribute('aria-hidden', 'false');
    nextDot.classList.add('is-active');
    nextDot.setAttribute('aria-current', 'true');
  }
}

function initChristmasCouponCopy() {
  const copyButton = document.querySelector('[data-hero-christmas-copy]');
  if (!copyButton) return;

  copyButton.addEventListener('click', async () => {
    try {
      if (!navigator.clipboard?.writeText) throw new Error('Clipboard API unavailable');
      await navigator.clipboard.writeText('NATAL15');
      copyButton.textContent = 'Copiado!';
      window.setTimeout(() => { copyButton.textContent = 'Copiar'; }, 2000);
    } catch (error) {
      showToast('Copie o código NATAL15', 'info');
    }
  });
}

async function renderBestSellers() {
  const grid = document.querySelector('[data-best-sellers-grid]');
  const tabs = Array.from(document.querySelectorAll('[data-best-seller-tab]'));
  const sectionLink = document.querySelector('[data-best-sellers-link]');
  if (!grid || !tabs.length) return;

  const cachedProducts = new Map();
  let categories = null;
  let activeTabKey = 'meninas';
  let requestToken = 0;

  try {
    categories = await loadCategories();
  } catch (error) {
    categories = null;
  }

  function updateTabState() {
    tabs.forEach((tab) => {
      const isActive = tab.dataset.tabKey === activeTabKey;
      tab.setAttribute('aria-selected', String(isActive));
      tab.tabIndex = isActive ? 0 : -1;
    });
    const activeTab = tabs.find((tab) => tab.dataset.tabKey === activeTabKey) || tabs[0];
    grid.setAttribute('aria-labelledby', activeTab.id);
    if (sectionLink) {
      sectionLink.href = buildBestSellersShopUrl(activeTabKey, categories);
    }
  }

  async function loadTab(tabKey) {
    activeTabKey = tabKey;
    updateTabState();
    renderProductGridSkeletons(grid);
    const token = ++requestToken;
    const cached = cachedProducts.get(tabKey);
    if (cached) {
      renderProductGridState(grid, cached);
      return;
    }

    const url = buildBestSellersUrl(tabKey, categories);
    if (!url) {
      renderProductGridState(grid, []);
      return;
    }

    try {
      const response = await apiGet(url);
      const products = excludeShownProducts(
        response.content || [],
        await newArrivalsIdsPromise,
        { limit: HOME_PRODUCT_PREVIEW_COUNT, minVisible: 4 },
      );
      cachedProducts.set(tabKey, products);
      if (token !== requestToken || tabKey !== activeTabKey) return;
      renderProductGridState(grid, products);
    } catch (error) {
      if (token !== requestToken || tabKey !== activeTabKey) return;
      renderProductGridError(grid);
    }
  }

  tabs.forEach((tab, index) => {
    tab.addEventListener('click', () => loadTab(tab.dataset.tabKey));
    tab.addEventListener('keydown', (event) => {
      let nextIndex = index;
      if (event.key === 'ArrowRight') nextIndex = (index + 1) % tabs.length;
      if (event.key === 'ArrowLeft') nextIndex = (index - 1 + tabs.length) % tabs.length;
      if (event.key === 'Home') nextIndex = 0;
      if (event.key === 'End') nextIndex = tabs.length - 1;
      if (nextIndex === index) return;
      event.preventDefault();
      tabs[nextIndex].focus();
      loadTab(tabs[nextIndex].dataset.tabKey);
    });
  });

  updateTabState();
  await loadTab(activeTabKey);
}

document.addEventListener('DOMContentLoaded', async () => {
  if (new Date() >= CHRISTMAS_COUPON_ENDS_AT) removeChristmasSlide();

  const prepareState = { cancelled: false, couponDone: false, shippingDone: false };
  let timeoutId;
  const preparePromise = Promise.all([
    prepareCouponSlide(prepareState).finally(() => { prepareState.couponDone = true; }),
    prepareShippingSlide(prepareState).finally(() => { prepareState.shippingDone = true; }),
  ]);
  const timeoutPromise = new Promise((resolve) => {
    timeoutId = window.setTimeout(() => {
      prepareState.cancelled = true;
      if (!prepareState.couponDone) removeCouponSlide();
      if (!prepareState.shippingDone) removeShippingSlide();
      resolve();
    }, 2000);
  });
  await Promise.race([
    preparePromise,
    timeoutPromise,
  ]);
  window.clearTimeout(timeoutId);
  initHeroCarousel();
  initChristmasCouponCopy();
  renderVaralLinks();
  renderNewArrivals();
  renderBestSellers();
  renderChristmasEditorial();
});
