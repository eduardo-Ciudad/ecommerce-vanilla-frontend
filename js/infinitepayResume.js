function isTrustedInfinitePayUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:'
      && (url.hostname === 'infinitepay.io' || url.hostname.endsWith('.infinitepay.io'));
  } catch {
    return false;
  }
}

function removeLegacyInfinitePayStorage() {
  try {
    Object.keys(localStorage)
      .filter((key) => key.startsWith('gabikids:infinitepay:'))
      .forEach((key) => localStorage.removeItem(key));
  } catch {
    // O storage pode estar indisponível; isso não deve interromper o checkout.
  }
}

function getInfinitePayResume(order) {
  if (order?.status !== 'PENDING'
    || order.paymentStatus !== 'pending'
    || !isTrustedInfinitePayUrl(order.checkoutUrl)) return null;

  const paymentDeadline = new Date(order.paymentDeadline);
  if (Number.isNaN(paymentDeadline.getTime()) || paymentDeadline.getTime() <= Date.now()) return null;

  return { url: order.checkoutUrl };
}

function infinitePayResumeMarkup(order, { showCopy = true } = {}) {
  if (!getInfinitePayResume(order)) return '';

  return `
    <div class="infinitepay-resume" data-infinitepay-resume>
      ${showCopy ? '<p class="infinitepay-resume-copy">Já gerou o link? Continue de onde parou.</p>' : ''}
      <button class="btn btn-secondary btn-block" type="button" data-infinitepay-resume-btn data-infinitepay-checkout-url="${escapeHtml(order.checkoutUrl)}">
        <span class="ms" aria-hidden="true">open_in_new</span>
        Continuar pagamento na InfinitePay
      </button>
    </div>
  `;
}
