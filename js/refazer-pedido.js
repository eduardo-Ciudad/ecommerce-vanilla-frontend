const REORDER_WHATSAPP = 'https://wa.me/5517996247172';
const REORDER_UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function reorderItemPrice(item) {
  return Number(item.unitPrice ?? item.price ?? 0);
}

function reorderCartCount(cart) {
  return (cart?.items || []).reduce((total, item) => total + Number(item.quantity || 0), 0);
}

function reorderVariantLabel(item) {
  const parts = [];
  if (item.size) parts.push(`Tam. ${item.size}`);
  if (item.color) parts.push(item.color);
  parts.push(`${Number(item.quantity || 0)} un.`);
  return parts.join(' · ');
}

function reorderProductSearchLink(name) {
  return `shop.html?q=${encodeURIComponent(String(name || ''))}`;
}

function renderReorderItem(item) {
  const image = item.imageUrl
    ? `<img src="${escapeAttr(item.imageUrl)}" alt="${escapeAttr(item.productName)}" />`
    : '<span class="reorder-item-placeholder" aria-hidden="true"></span>';
  const quantity = Number(item.quantity || 0);
  const subtotal = reorderItemPrice(item) * quantity;

  return `
    <li class="reorder-item">
      <span class="reorder-item-image">${image}</span>
      <span class="reorder-item-info">
        <strong>${escapeHtml(item.productName)}</strong>
        <span>${escapeHtml(reorderVariantLabel(item))}</span>
      </span>
      <strong class="reorder-item-price">${escapeHtml(formatPrice(subtotal))}</strong>
    </li>
  `;
}

function renderUnavailableItem(item) {
  const availability = Number(item.available || 0);
  const stockMessage = availability > 0
    ? `Só restou ${escapeHtml(availability)}`
    : `Esgotou no tamanho ${escapeHtml(item.size || 'informado')}`;

  return `
    <li class="reorder-unavailable-item">
      <div>
        <strong>${escapeHtml(item.productName)}</strong>
        <span>${stockMessage}</span>
      </div>
      <a href="${escapeAttr(reorderProductSearchLink(item.productName))}">Ver outros tamanhos</a>
    </li>
  `;
}

function renderReorderUnavailable(items) {
  if (!Array.isArray(items) || !items.length) return '';

  return `
    <section class="reorder-unavailable" aria-labelledby="reorder-unavailable-title">
      <div class="reorder-unavailable-warning">
        <strong id="reorder-unavailable-title">Algumas peças mudaram de disponibilidade</strong>
        <p>Você pode encontrar outras opções parecidas na loja.</p>
      </div>
      <ul>${items.map(renderUnavailableItem).join('')}</ul>
    </section>
  `;
}

function renderReorderSuccess(data) {
  const cart = data?.cart || { items: [] };
  const items = Array.isArray(cart.items) ? cart.items : [];
  const hasItems = items.length > 0;
  const action = hasItems
    ? '<a class="btn reorder-primary-action" href="checkout.html">Ir para o pagamento</a>'
    : '<a class="btn reorder-primary-action" href="shop.html">Ver novidades</a>';
  const unavailable = renderReorderUnavailable(data?.unavailable);

  document.querySelector('[data-reorder-root]').innerHTML = `
    <div class="reorder-card reorder-card--success">
      <div class="reorder-icon reorder-icon--success" aria-hidden="true">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M5 12.5l4.5 4.5L19 7"/></svg>
      </div>
      <h1>Separamos suas peças</h1>
      <p class="reorder-intro">Os itens do seu pedido voltaram para a sacola. É só conferir e pagar.</p>
      ${hasItems ? `<ul class="reorder-items">${items.map(renderReorderItem).join('')}</ul>` : ''}
      ${unavailable}
      ${action}
    ${hasItems ? `<p class="reorder-payment-note">Pix ou cartão · cartão em até 3x sem juros · Dúvidas? <a href="${REORDER_WHATSAPP}" target="_blank" rel="noopener">Fale com a gente no WhatsApp</a></p>` : ''}
    </div>
  `;
}

function renderReorderInvalid() {
  document.querySelector('[data-reorder-root]').innerHTML = `
    <div class="reorder-card reorder-card--message">
      <div class="reorder-icon reorder-icon--neutral" aria-hidden="true">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 8v4M12 16h.01"/><circle cx="12" cy="12" r="9"/></svg>
      </div>
      <h1>Link inválido</h1>
      <a class="btn reorder-primary-action" href="shop.html">Ir para a loja</a>
    </div>
  `;
}

function renderReorderNotFound() {
  document.querySelector('[data-reorder-root]').innerHTML = `
    <div class="reorder-card reorder-card--message">
      <div class="reorder-icon reorder-icon--neutral" aria-hidden="true">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 8v4M12 16h.01"/><circle cx="12" cy="12" r="9"/></svg>
      </div>
      <h1>Não encontramos esse pedido na sua conta</h1>
      <div class="reorder-message-actions">
        <a class="btn reorder-primary-action" href="shop.html">Ir para a loja</a>
        <a class="btn reorder-secondary-action" href="${REORDER_WHATSAPP}" target="_blank" rel="noopener">Falar no WhatsApp</a>
      </div>
    </div>
  `;
}

function renderReorderError() {
  document.querySelector('[data-reorder-root]').innerHTML = `
    <div class="reorder-card reorder-card--message">
      <div class="reorder-icon reorder-icon--neutral" aria-hidden="true">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 8v4M12 16h.01"/><circle cx="12" cy="12" r="9"/></svg>
      </div>
      <h1>Não foi possível refazer o pedido</h1>
      <p class="reorder-intro">Tente novamente em alguns instantes.</p>
      <button class="btn reorder-primary-action" type="button" data-reorder-retry>Tentar de novo</button>
    </div>
  `;
}

async function loadReorder(orderId) {
  const root = document.querySelector('[data-reorder-root]');
  root.innerHTML = `
    <div class="reorder-state reorder-state--loading">
      <div class="reorder-spinner" aria-hidden="true"></div>
      <h1>Separando suas peças…</h1>
    </div>
  `;

  try {
    const data = await apiPost(`/cart/reorder/${encodeURIComponent(orderId)}`, {});
    renderReorderSuccess(data);
    document.dispatchEvent(new CustomEvent('cart-count-changed', {
      detail: reorderCartCount(data?.cart),
    }));
  } catch (error) {
    if (error.status === 404) {
      renderReorderNotFound();
      return;
    }
    renderReorderError();
    document.querySelector('[data-reorder-retry]').addEventListener('click', () => loadReorder(orderId));
  }
}

async function initReorderPage() {
  const orderId = new URLSearchParams(window.location.search).get('order');
  if (!orderId || !REORDER_UUID_PATTERN.test(orderId)) {
    renderReorderInvalid();
    return;
  }
  if (!requireAuth()) return;
  await loadReorder(orderId);
}

document.addEventListener('DOMContentLoaded', initReorderPage);
