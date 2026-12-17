function isTrustedInfinitePayUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:'
      && (url.hostname === 'infinitepay.io' || url.hostname.endsWith('.infinitepay.io'));
  } catch {
    return false;
  }
}

const INFINITEPAY_STORAGE_PREFIX = 'gabikids:infinitepay:';

function infinitePayStorageKey(orderId) {
  return `${INFINITEPAY_STORAGE_PREFIX}${orderId}`;
}

function clearInfinitePayCheckout(orderId) {
  if (!orderId) return;

  try {
    localStorage.removeItem(infinitePayStorageKey(orderId));
  } catch {
    // O storage pode estar indisponível; isso não deve interromper o checkout.
  }
}

function saveInfinitePayCheckout(order, url) {
  if (!order?.id || !isTrustedInfinitePayUrl(url)) return;

  const expiresAt = new Date(order.paymentDeadline);
  if (Number.isNaN(expiresAt.getTime()) || expiresAt.getTime() <= Date.now()) return;

  try {
    localStorage.setItem(infinitePayStorageKey(order.id), JSON.stringify({
      url,
      orderId: order.id,
      expiresAt: expiresAt.toISOString(),
    }));
  } catch {
    // O redirecionamento continua funcionando mesmo sem persistência local.
  }
}

function getSavedInfinitePayCheckout(order) {
  if (!order?.id || order.status !== 'PENDING' || ['approved', 'cancelled'].includes(order.paymentStatus)) return null;

  let saved;
  try {
    saved = JSON.parse(localStorage.getItem(infinitePayStorageKey(order.id)) || 'null');
  } catch {
    clearInfinitePayCheckout(order.id);
    return null;
  }

  const expiresAt = new Date(saved?.expiresAt);
  const isValid = saved
    && saved.orderId === order.id
    && typeof saved.url === 'string'
    && isTrustedInfinitePayUrl(saved.url)
    && typeof saved.expiresAt === 'string'
    && !Number.isNaN(expiresAt.getTime())
    && expiresAt.getTime() > Date.now();

  if (!isValid) {
    clearInfinitePayCheckout(order.id);
    return null;
  }

  return { ...saved, expiresAt: expiresAt.toISOString() };
}

function infinitePayResumeMarkup(order) {
  if (!getSavedInfinitePayCheckout(order)) return '';

  return `
    <div class="infinitepay-resume" data-infinitepay-resume>
      <p class="infinitepay-resume-copy">Já gerou o link? Continue de onde parou.</p>
      <button class="btn btn-secondary btn-block" type="button" data-infinitepay-resume-btn>
        <span class="ms" aria-hidden="true">open_in_new</span>
        Continuar pagamento na InfinitePay
      </button>
    </div>
  `;
}
