const HEADER_SCRIPT = document.currentScript;
const CHRISTMAS_ENDS_AT = new Date('2026-12-26T00:00:00-03:00');

function isChristmasSeason() {
  return new Date() < CHRISTMAS_ENDS_AT;
}

const IS_ADMIN_PAGE = /\/admin(?:\/|$)/i.test(window.location.pathname);
const IS_CHRISTMAS_ACTIVE = isChristmasSeason() && !IS_ADMIN_PAGE;

if (IS_CHRISTMAS_ACTIVE) {
  document.documentElement.classList.add('is-christmas');
  const christmasStylesheet = document.createElement('link');
  christmasStylesheet.rel = 'stylesheet';
  christmasStylesheet.href = new URL('../css/christmas.css', HEADER_SCRIPT?.src || document.baseURI).href;
  document.head.append(christmasStylesheet);
}

const HEADER_CATEGORY_PREVIEW_COUNT = 6;
const HEADER_SIZE_LINKS = [
  ['RN a 12 meses', 'rn-12-meses'],
  ['1 a 3 anos', '01-03-anos'],
  ['4 a 10 anos', '04-10-anos'],
  ['12 a 18 anos', '10-18-anos'],
];
function buildHeaderDepartmentMarkup(department, className) {
  return `
    <a class="${className}" data-header-department-key="${escapeAttr(department.key)}" href="${escapeAttr(headerLink(department.href))}">
      <span class="header-department-label">${escapeHtml(department.label)}</span>
      <span class="header-department-sublabel">${escapeHtml(department.sublabel)}</span>
    </a>
  `;
}

function buildHeaderSizeLinks(className = 'header-menu-link') {
  return HEADER_SIZE_LINKS.map(([label, sizeRange]) => (
    `<a class="${className}" href="${escapeAttr(headerLink(`shop.html?sizeRange=${encodeURIComponent(sizeRange)}`))}">${escapeHtml(label)}</a>`
  )).join('');
}

function materialSymbol(name, { filled = false } = {}) {
  return `<span class="ms${filled ? ' is-filled' : ''}" aria-hidden="true">${name}</span>`;
}

function isHeaderSectionActive(section) {
  const page = window.location.pathname.split('/').pop() || 'index.html';
  if (section === 'cart') return page === 'cart.html';
  if (section === 'wishlist') return page === 'favoritos.html';
  if (section === 'account') {
    return ['auth.html', 'orders.html', 'enderecos.html'].includes(page);
  }
  return false;
}

const ICONS = {
  chevronDown: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 9l6 6 6-6"/></svg>',
  menu: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M4 7h16"/><path d="M4 12h16"/><path d="M4 17h16"/></svg>',
  search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="7"/><path d="M21 21l-4.35-4.35"/></svg>',
  user: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="8" r="4"/><path d="M4 20c0-4 3.6-6 8-6s8 2 8 6"/></svg>',
  cart: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M6 2L3 6v14a2 2 0 002 2h14a2 2 0 002-2V6l-3-4z"/><path d="M3 6h18M16 10a4 4 0 01-8 0"/></svg>',
  gear: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 00.3 1.9l.1.1a2 2 0 11-2.8 2.8l-.1-.1a1.7 1.7 0 00-1.9-.3 1.7 1.7 0 00-1 1.5V21a2 2 0 11-4 0v-.1a1.7 1.7 0 00-1-1.6 1.7 1.7 0 00-1.9.3l-.1.1a2 2 0 11-2.8-2.8l.1-.1a1.7 1.7 0 00.3-1.9 1.7 1.7 0 00-1.5-1H3a2 2 0 110-4h.1a1.7 1.7 0 001.5-1 1.7 1.7 0 00-.3-1.9l-.1-.1a2 2 0 112.8-2.8l.1.1a1.7 1.7 0 001.9.3H9a1.7 1.7 0 001-1.5V3a2 2 0 114 0v.1a1.7 1.7 0 001 1.5 1.7 1.7 0 001.9-.3l.1-.1a2 2 0 112.8 2.8l-.1.1a1.7 1.7 0 00-.3 1.9V9a1.7 1.7 0 001.5 1h.1a2 2 0 110 4h-.1a1.7 1.7 0 00-1.5 1z"/></svg>',
  shoppingCart: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><circle cx="8" cy="21" r="1"/><circle cx="19" cy="21" r="1"/><path d="M2.05 2.05h2l2.66 12.42a2 2 0 002 1.58h9.78a2 2 0 001.95-1.57l1.65-7.43H5.12"/></svg>',
  package: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M11 21.73a2 2 0 002 0l7-4A2 2 0 0021 16V8a2 2 0 00-1-1.73l-7-4a2 2 0 00-2 0l-7 4A2 2 0 003 8v8a2 2 0 001 1.73z"/><path d="M12 22V12"/><polyline points="3.29 7 12 12 20.71 7"/><path d="M7.5 4.27l9 5.15"/></svg>',
  frown: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><circle cx="12" cy="12" r="10"/><path d="M16 16s-1.5-2-4-2-4 2-4 2"/><line x1="9" y1="9" x2="9.01" y2="9"/><line x1="15" y1="9" x2="15.01" y2="9"/></svg>',
  creditCard: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="5" width="20" height="14" rx="2"/><line x1="2" y1="10" x2="22" y2="10"/></svg>',
  smartphone: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="5" y="2" width="14" height="20" rx="2" ry="2"/><path d="M12 18h.01"/></svg>',
  check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20 6L9 17l-5-5"/></svg>',
  x: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 6L6 18"/><path d="M6 6l12 12"/></svg>',
  clock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/></svg>',
  heart: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M20.84 4.61a5.5 5.5 0 00-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 00-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 000-7.78z"/></svg>',
};

function headerLink(path) {
  return `${resolveRootPath()}${path}`;
}

function initFooterPaymentInfo() {
  const footer = document.querySelector('.site-footer');
  if (!footer || footer.querySelector('.footer-payment-info')) return;
  const footerBrand = footer.querySelector('.footer-col-brand');
  if (!footerBrand) return;

  const paymentInfo = document.createElement('p');
  paymentInfo.className = 'footer-payment-info';
  paymentInfo.textContent = 'Cartão de crédito em até 3x sem juros. A partir de 4x, com juros.';
  paymentInfo.append(document.createElement('br'));
  paymentInfo.append(document.createTextNode('Pix sem taxa.'));
  footerBrand.append(paymentInfo);
}

function initFooterTrustStrip() {
  const footer = document.querySelector('.site-footer');
  if (!footer || footer.querySelector('.footer-trust-strip')) return;

  const trustStrip = document.createElement('section');
  trustStrip.className = 'footer-trust-strip';
  trustStrip.setAttribute('aria-label', 'Segurança da loja');
  trustStrip.innerHTML = `
    <div class="footer-trust-strip-inner">
      <div class="footer-trust-badge">
        <span class="footer-trust-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
            <rect x="5" y="10" width="14" height="11" rx="2" />
            <path d="M8 10V7a4 4 0 018 0v3" />
            <path d="M12 14v3" />
          </svg>
        </span>
        <span class="footer-trust-copy">
          <strong>Site seguro</strong>
          <small>Protegido por certificado SSL</small>
        </span>
      </div>
      <div class="footer-trust-badge">
        <span class="footer-trust-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
            <path d="M12 21.5s7.5-3.7 7.5-10.2V5.2L12 2.5 4.5 5.2v6.1C4.5 17.8 12 21.5 12 21.5z" />
            <path d="M9 11.7l2.2 2.2 4-4.2" />
          </svg>
        </span>
        <span class="footer-trust-copy">
          <strong>Pagamento seguro</strong>
          <small>Processado via Mercado Pago</small>
        </span>
      </div>
    </div>
  `;

  footer.prepend(trustStrip);
}

function initTopbarRotation(topbar) {
  if (!topbar) return;

  const messages = [...topbar.querySelectorAll('[data-topbar-message]')];
  if (messages.length < 2) return;

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const rotationDelay = 4000;
  let activeIndex = 0;
  let rotationTimer = null;
  let isPaused = false;
  let isHovered = false;

  const scheduleRotation = () => {
    if (isPaused || document.visibilityState !== 'visible') return;
    window.clearTimeout(rotationTimer);
    rotationTimer = window.setTimeout(() => {
      const currentMessage = messages[activeIndex];
      activeIndex = (activeIndex + 1) % messages.length;
      const nextMessage = messages[activeIndex];

      currentMessage.classList.remove('is-active');
      currentMessage.classList.add('is-leaving');
      nextMessage.classList.add('is-active');
      nextMessage.classList.remove('is-leaving');
      currentMessage.setAttribute('aria-hidden', 'true');
      nextMessage.setAttribute('aria-hidden', 'false');

      window.setTimeout(() => {
        currentMessage.classList.remove('is-leaving');
      }, reducedMotion.matches ? 150 : 460);
      scheduleRotation();
    }, rotationDelay);
  };

  const pauseRotation = () => {
    isPaused = true;
    window.clearTimeout(rotationTimer);
  };
  const resumeRotation = () => {
    if (isHovered || document.visibilityState !== 'visible') return;
    isPaused = false;
    scheduleRotation();
  };

  topbar.dataset.topbarRotating = 'true';
  topbar.addEventListener('mouseenter', () => {
    isHovered = true;
    pauseRotation();
  });
  topbar.addEventListener('mouseleave', () => {
    isHovered = false;
    resumeRotation();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') resumeRotation();
    else pauseRotation();
  });
  scheduleRotation();
}

async function initFreeShippingMessages() {
  const rule = await getFreeShippingRule();
  if (!rule) return;

  const message = `Frete grátis em compras a partir de ${formatPrice(rule.threshold)}`;
  const shippingMessage = document.querySelector('[data-topbar-message="shipping"]');
  if (shippingMessage) {
    shippingMessage.textContent = `Frete grátis a partir de ${formatPrice(rule.threshold)}`;
  }

  const footerBrand = document.querySelector('.footer-col-brand');
  if (footerBrand && !footerBrand.querySelector('.footer-free-shipping')) {
    const footerMessage = document.createElement('p');
    footerMessage.className = 'footer-free-shipping';
    footerMessage.textContent = message;
    footerBrand.append(footerMessage);
  }

}

function buildHeaderMarkup() {
  const user = getCurrentUser();
  const cartCount = getCartCount();
  const wishlistCount = getWishlistProductIds().length;
  const showVerificationWarning = user && !user.emailVerified;
  const adminMenuItem = user && user.role === 'ADMIN'
    ? `<a class="header-admin-menu-item" href="${headerLink('admin/index.html')}">Painel admin</a>`
    : '';

  const userMenu = user
    ? `
      <div class="user-menu" data-user-menu>
        <button class="user-menu-trigger" data-user-trigger aria-label="Minha conta">
          ${materialSymbol('person', { filled: isHeaderSectionActive('account') })}
          <span class="user-menu-name">${escapeHtml(user.name || user.email)}</span>
        </button>
        <div class="user-menu-dropdown">
          ${adminMenuItem}
          <a href="${headerLink('orders.html')}">Meus Pedidos</a>
          <a href="${headerLink('enderecos.html')}">Meus Endereços</a>
          <button data-action="logout">Sair</button>
        </div>
      </div>
    `
    : `
      <a class="header-link-entrar" href="${headerLink('auth.html')}">Entrar</a>
      <a class="header-btn-cadastrar" href="${headerLink('auth.html')}?tab=register">Cadastrar</a>
      <a
        class="header-icon-btn header-mobile-only header-account-trigger"
        href="${headerLink('auth.html')}"
        aria-label="Entrar na sua conta"
      >
        ${materialSymbol('person', { filled: isHeaderSectionActive('account') })}
      </a>
    `;

  const adminLink = user && user.role === 'ADMIN'
    ? `<a class="header-icon-btn header-admin-link" href="${headerLink('admin/index.html')}" aria-label="Painel admin">${ICONS.gear}</a>`
    : '';

  return `
    <div class="topbar">
      <div class="topbar-rotator" data-topbar-rotator aria-live="off">
        <span class="topbar-message is-active" data-topbar-message="shipping" aria-hidden="false">Envio para todo o Brasil</span>
        <span class="topbar-message" data-topbar-message="card" aria-hidden="true">Até 3x sem juros no cartão de crédito</span>
        <span class="topbar-message" data-topbar-message="returns" aria-hidden="true">Troca fácil em 30 dias</span>
        ${IS_CHRISTMAS_ACTIVE ? '<span class="topbar-message" data-topbar-message="christmas" aria-hidden="true">Use NATAL15 e ganhe 15% OFF em todo o site</span>' : ''}
      </div>
    </div>
    ${showVerificationWarning ? '<div class="topbar topbar--warning">Seu email ainda não foi verificado. <button type="button" data-resend-verification>Reenviar verificação</button></div>' : ''}
    <header class="site-header" data-site-header>
      <div class="header-main">
        <a class="header-logo" href="${headerLink('index.html')}">
          <img class="header-logo-icon" src="${headerLink('assets/logo-tree.png')}" alt="" />
          <span class="header-logo-text">Gabi<span class="header-logo-accent">Kids</span></span>
        </a>
        <button
          class="header-menu-trigger"
          type="button"
          data-mobile-menu-trigger
          aria-label="Abrir menu de navegação"
          aria-controls="header-mobile-menu"
          aria-expanded="false"
        >
          ${ICONS.menu}
        </button>
        <button
          class="header-mobile-search-trigger"
          type="button"
          aria-label="Buscar produtos"
          aria-controls="header-mobile-search-panel"
          aria-expanded="false"
          data-mobile-search-trigger
        >
          ${ICONS.search}
        </button>
        <nav class="navbar-links">
          <a href="${headerLink('shop.html')}">Loja</a>
          <div class="categories-dropdown" data-categories-dropdown>
            <button
              class="categories-dropdown-trigger"
              type="button"
              data-categories-trigger
              aria-expanded="false"
              aria-controls="header-category-menu"
            >
              Categorias
              ${ICONS.chevronDown}
            </button>
            <div class="categories-dropdown-menu" id="header-category-menu" data-category-list></div>
          </div>
        </nav>
        <form class="header-search" data-search-form>
          ${ICONS.search}
          <input class="form-control" type="search" name="q" placeholder="Buscar produtos..." aria-label="Buscar produtos" />
        </form>
        <div class="header-actions">
          ${adminLink}
          <a class="header-icon-btn header-wishlist-trigger" href="${headerLink('favoritos.html')}" aria-label="Favoritos">
            ${materialSymbol('favorite', { filled: isHeaderSectionActive('wishlist') })}
            <span class="cart-badge wishlist-badge" data-wishlist-badge${wishlistCount ? '' : ' hidden'}>${wishlistCount}</span>
          </a>
          ${userMenu}
          <a class="header-icon-btn" data-cart-trigger href="${headerLink('cart.html')}" aria-label="Sacola">
            ${materialSymbol('shopping_bag', { filled: isHeaderSectionActive('cart') })}
            <span class="cart-badge" data-cart-badge${cartCount ? '' : ' hidden'}>${cartCount}</span>
          </a>
        </div>
      </div>
      <div
        class="header-mobile-search-panel"
        id="header-mobile-search-panel"
        data-mobile-search-panel
      >
        <form class="header-mobile-search-form" data-mobile-search-form>
          ${ICONS.search}
          <input type="search" name="q" placeholder="Buscar produtos..." aria-label="Buscar produtos" class="form-control" />
        </form>
        <button class="header-mobile-search-close" type="button" aria-label="Fechar busca" data-mobile-search-close>
          ${ICONS.x}
        </button>
      </div>
      <nav
        class="header-mobile-menu"
        id="header-mobile-menu"
        data-mobile-menu
        aria-label="Navegação principal"
      >
        <div class="header-mobile-departments">
          ${getHeaderDepartments([]).map((department) => buildHeaderDepartmentMarkup(department, 'header-mobile-department')).join('')}
        </div>
        <a class="header-mobile-menu-link header-mobile-favorites-link" href="${headerLink('favoritos.html')}" aria-label="Favoritos">
          ${materialSymbol('favorite')}
          <span>Favoritos</span>
        </a>
        <div class="header-mobile-sizes">
          <span class="header-mobile-menu-title">Tamanhos</span>
          <div class="header-mobile-size-list">${buildHeaderSizeLinks('header-mobile-menu-link')}</div>
        </div>
        <div class="header-mobile-categories">
          <span class="header-mobile-menu-title">Categorias</span>
          <div class="header-mobile-category-list" data-mobile-category-list></div>
        </div>
      </nav>
    </header>
  `;
}

async function loadHeaderCategories() {
  const lists = document.querySelectorAll('[data-category-list], [data-mobile-category-list]');
  if (!lists.length) return;
  try {
    const categories = await apiGet('/categories');
    const items = (Array.isArray(categories) ? categories : [])
      .slice(0, HEADER_CATEGORY_PREVIEW_COUNT)
      .map((category) => `<a href="${escapeAttr(headerLink(`shop.html?category=${encodeURIComponent(category.id)}`))}">${escapeHtml(category.name)}</a>`)
      .join('');
    const seeAllItem = categories.length > HEADER_CATEGORY_PREVIEW_COUNT
      ? `<a class="categories-dropdown-see-all" href="${escapeAttr(headerLink('shop.html'))}">Ver todas as categorias</a>`
      : '';
    lists.forEach((list) => {
      list.innerHTML = items + seeAllItem;
    });
    updateHeaderDepartmentLinks(categories);
  } catch (error) {
    logAppError('header.categories.load', error);
    lists.forEach((list) => {
      list.innerHTML = '';
    });
    updateHeaderDepartmentLinks([]);
  }
}

function updateHeaderDepartmentLinks(categories) {
  getHeaderDepartments(categories).forEach((department) => {
    document.querySelectorAll(`[data-header-department-key="${department.key}"]`).forEach((link) => {
      link.href = headerLink(department.href);
    });
  });
}

function wireCategoriesDropdown() {
  const dropdown = document.querySelector('[data-categories-dropdown]');
  if (!dropdown) return;
  const trigger = dropdown.querySelector('[data-categories-trigger]');
  const menu = dropdown.querySelector('[data-category-list]');
  const closeDropdown = ({ returnFocus = false } = {}) => {
    dropdown.classList.remove('is-open');
    trigger.setAttribute('aria-expanded', 'false');
    if (returnFocus) trigger.focus();
  };
  trigger.addEventListener('click', (event) => {
    event.stopPropagation();
    const isOpen = !dropdown.classList.contains('is-open');
    dropdown.classList.toggle('is-open', isOpen);
    trigger.setAttribute('aria-expanded', String(isOpen));
  });
  menu?.addEventListener('click', (event) => {
    event.stopPropagation();
    if (event.target.closest('a')) closeDropdown();
  });
  document.addEventListener('click', () => closeDropdown());
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && dropdown.classList.contains('is-open')) {
      closeDropdown({ returnFocus: true });
    }
  });
}

function wireMobileMenu() {
  const menu = document.querySelector('[data-mobile-menu]');
  const trigger = document.querySelector('[data-mobile-menu-trigger]');
  const searchPanel = document.querySelector('[data-mobile-search-panel]');
  const searchTrigger = document.querySelector('[data-mobile-search-trigger]');
  const searchClose = document.querySelector('[data-mobile-search-close]');
  const searchInput = searchPanel?.querySelector('input[type="search"]');
  if (!menu || !trigger || !searchPanel || !searchTrigger || !searchClose || !searchInput) return;

  const closeMenu = ({ returnFocus = false } = {}) => {
    menu.classList.remove('is-open');
    trigger.setAttribute('aria-expanded', 'false');
    trigger.setAttribute('aria-label', 'Abrir menu de navegação');
    if (returnFocus) trigger.focus();
  };

  const closeSearch = ({ returnFocus = false } = {}) => {
    searchPanel.classList.remove('is-open');
    searchTrigger.setAttribute('aria-expanded', 'false');
    if (returnFocus) searchTrigger.focus();
  };

  trigger.addEventListener('click', (event) => {
    event.stopPropagation();
    closeSearch();
    const isOpen = menu.classList.toggle('is-open');
    trigger.setAttribute('aria-expanded', String(isOpen));
    trigger.setAttribute(
      'aria-label',
      isOpen ? 'Fechar menu de navegação' : 'Abrir menu de navegação'
    );
  });

  searchTrigger.addEventListener('click', (event) => {
    event.stopPropagation();
    const willOpen = !searchPanel.classList.contains('is-open');
    closeMenu();
    searchPanel.classList.toggle('is-open', willOpen);
    searchTrigger.setAttribute('aria-expanded', String(willOpen));
    if (willOpen) searchInput.focus();
  });

  searchClose.addEventListener('click', () => closeSearch({ returnFocus: true }));

  searchPanel.addEventListener('click', (event) => event.stopPropagation());

  menu.addEventListener('click', (event) => {
    event.stopPropagation();
    if (event.target.closest('a')) closeMenu();
  });

  document.addEventListener('click', () => {
    closeMenu();
    closeSearch();
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && menu.classList.contains('is-open')) {
      closeMenu({ returnFocus: true });
    } else if (event.key === 'Escape' && searchPanel.classList.contains('is-open')) {
      closeSearch({ returnFocus: true });
    }
  });
}

function wireHeaderSearch(form) {
  if (!form) return;
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const term = new FormData(form).get('q')?.toString().trim();
    const url = new URL(headerLink('shop.html'), window.location.href);
    if (term) url.searchParams.set('q', term);
    window.location.href = url.pathname + url.search;
  });
}

function getVerificationResendEmail() {
  const sessionEmail = getCurrentUser()?.email?.trim();
  if (sessionEmail) return sessionEmail;

  return document.querySelector('[data-form="register"] input[name="email"], [data-form="login"] input[name="email"]')
    ?.value.trim() || '';
}

function wireHeaderVerificationResend() {
  const button = document.querySelector('[data-resend-verification]');
  if (!button) return;

  button.addEventListener('click', async () => {
    if (button.disabled) return;

    const email = getVerificationResendEmail();
    if (!email) {
      showToast('Informe seu email para reenviar a verificação.', 'error');
      return;
    }

    startButtonCooldown(button, { readyLabel: 'Reenviar verificação' });
    try {
      const data = await apiPost('/auth/resend-verification', { email });
      showToast(data.message, 'success');
    } catch (error) {
      logAppError('header.verification_resend', error);
      showToast('Não foi possível reenviar o email de verificação. Tente novamente.', 'error');
    }
  });
}

function initHeader() {
  const root = document.getElementById('header-root');
  if (!root) return;

  root.innerHTML = buildHeaderMarkup();
  initTopbarRotation(root.querySelector('[data-topbar-rotator]'));

  const syncHeaderOffset = () => {
    document.body.style.setProperty('--site-header-height', `${root.offsetHeight}px`);
  };

  syncHeaderOffset();
  if ('ResizeObserver' in window) {
    const headerResizeObserver = new ResizeObserver(syncHeaderOffset);
    headerResizeObserver.observe(root);
  } else {
    window.addEventListener('resize', syncHeaderOffset);
  }

  loadHeaderCategories();
  wireCategoriesDropdown();
  wireMobileMenu();

  wireHeaderSearch(document.querySelector('[data-search-form]'));
  wireHeaderSearch(document.querySelector('[data-mobile-search-form]'));
  wireHeaderVerificationResend();

  const userMenu = document.querySelector('[data-user-menu]');
  if (userMenu) {
    const trigger = userMenu.querySelector('[data-user-trigger]');
    trigger.addEventListener('click', (event) => {
      event.stopPropagation();
      userMenu.classList.toggle('is-open');
    });
    document.addEventListener('click', () => userMenu.classList.remove('is-open'));
    userMenu.querySelector('[data-action="logout"]').addEventListener('click', logout);
  }

  const siteHeader = document.querySelector('[data-site-header]');
  let headerScrollFrame = null;
  const syncHeaderScrollState = () => {
    headerScrollFrame = null;
    const isStuck = typeof shouldHeaderStick === 'function'
      ? shouldHeaderStick(window.scrollY)
      : window.scrollY > 4;
    siteHeader.classList.toggle('is-stuck', isStuck);
  };
  const scheduleHeaderScrollState = () => {
    if (headerScrollFrame !== null) return;
    headerScrollFrame = window.requestAnimationFrame(syncHeaderScrollState);
  };
  syncHeaderScrollState();
  window.addEventListener('scroll', scheduleHeaderScrollState, { passive: true });

  document.addEventListener('cart-count-changed', (event) => {
    const badge = document.querySelector('[data-cart-badge]');
    if (!badge) return;
    badge.textContent = event.detail;
    badge.hidden = !event.detail;
  });

  document.addEventListener('wishlist-changed', () => {
    const badge = document.querySelector('[data-wishlist-badge]');
    if (!badge) return;
    const count = getWishlistProductIds().length;
    badge.textContent = count;
    badge.hidden = count === 0;
  });
}

document.addEventListener('DOMContentLoaded', () => {
  initHeader();
  initFooterPaymentInfo();
  initFooterTrustStrip();
  initFreeShippingMessages();
});
