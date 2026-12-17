const CARD_PAYMENT_ENABLED = typeof CARD_PAYMENT_ENABLED_CONFIG === 'boolean' ? CARD_PAYMENT_ENABLED_CONFIG : false;
const CARD_PROVIDER = (typeof CARD_PROVIDER_CONFIG === 'string' && ['infinitepay', 'mercadopago'].includes(CARD_PROVIDER_CONFIG)) ? CARD_PROVIDER_CONFIG : 'infinitepay';

const STATUS_DETAIL_MESSAGES = {
  accredited: 'Pagamento aprovado!',
  pending_contingency: 'Pagamento em processamento.',
  pending_review_manual: 'Pagamento em análise.',
  cc_rejected_bad_filled_card_number: 'Número do cartão incorreto.',
  cc_rejected_bad_filled_date: 'Data de validade incorreta.',
  cc_rejected_bad_filled_other: 'Dados do cartão incorretos.',
  cc_rejected_bad_filled_security_code: 'CVV incorreto.',
  cc_rejected_blacklist: 'Cartão não autorizado.',
  cc_rejected_call_for_authorize: 'Cartão requer autorização do banco.',
  cc_rejected_card_disabled: 'Cartão desabilitado.',
  cc_rejected_duplicated_payment: 'Pagamento duplicado.',
  cc_rejected_high_risk: 'Pagamento recusado por segurança.',
  cc_rejected_insufficient_amount: 'Saldo insuficiente.',
  cc_rejected_max_attempts: 'Limite de tentativas excedido.',
  cc_rejected_other_reason: 'Pagamento recusado.',
  cc_rejected_3ds_challenge: 'A confirmação com o seu banco não foi concluída. Tente novamente ou use o Pix.',
};

const PAYMENT_RESULT_CONTENT = {
  approved: {
    icon: ICONS.check,
    modifierClass: 'checkout-result-icon--success',
    title: 'Pagamento aprovado!',
    message: 'Seu pedido foi confirmado.',
  },
  rejected: {
    icon: ICONS.x,
    modifierClass: 'checkout-result-icon--error',
    title: 'Pagamento recusado',
    message: 'Não foi possível processar o pagamento.',
  },
  pending: {
    icon: ICONS.clock,
    modifierClass: 'checkout-result-icon--pending',
    title: 'Pagamento em processamento',
    message: 'Você receberá a confirmação em breve.',
  },
  in_process: {
    icon: ICONS.clock,
    modifierClass: 'checkout-result-icon--pending',
    title: 'Pagamento em processamento',
    message: 'Você receberá a confirmação em breve.',
  },
};

const PIX_POLL_DELAY_MS = 5000;
const PIX_POLL_MAX_DURATION_MS = 5 * 60 * 1000;
const PIX_POLL_MAX_CONSECUTIVE_FAILURES = 5;

let pixPollTimeout = null;
let pixPollAbortController = null;
let pixPollSession = 0;
let cardPollTimeout = null;
let cardPollAbortController = null;
let cardPollSession = 0;
let selectedAddressId = null;
let selectedShippingMethod = null;
let selectedShippingPrice = 0;
let selectedShippingIsFree = false;
let appliedCoupon = null;
let cartPseudoOrder = null;
let selectedShippingCep = null;

function lockButtonWidth(button) {
  button.style.minWidth = `${button.offsetWidth}px`;
}

function unlockButtonWidth(button) {
  button.style.minWidth = '';
}

function setPayerPhoneError(message = '') {
  document.querySelectorAll('[data-payer-phone]').forEach((input) => {
    const errorEl = input.parentElement.querySelector('[data-payer-phone-error]');
    if (errorEl) errorEl.textContent = message;
    input.setAttribute('aria-invalid', message ? 'true' : 'false');
  });
}

function wirePayerPhoneInputs() {
  const inputs = [...document.querySelectorAll('[data-payer-phone]')];
  inputs.forEach((input) => {
    input.addEventListener('input', () => {
      const value = formatPhone(input.value);
      inputs.forEach((otherInput) => { otherInput.value = value; });
      setPayerPhoneError();
    });
  });
}

function getValidPayerPhone(input) {
  const digits = input.value.replace(/\D/g, '');
  setPayerPhoneError();
  if (!isValidPhone(digits)) {
    setPayerPhoneError('Informe um celular com DDD');
    input.focus();
    return null;
  }
  return digits;
}

function isPayerPhoneValidationError(error) {
  return /payerPhone|payer phone|celular|telefone/i.test(error?.message || '');
}

function setPayerNameError(message = '') {
  document.querySelectorAll('[data-payer-name]').forEach((input) => {
    const errorEl = input.parentElement.querySelector('[data-payer-name-error]');
    if (errorEl) errorEl.textContent = message;
    input.setAttribute('aria-invalid', message ? 'true' : 'false');
  });
}

function wirePayerNameInputs() {
  const inputs = [...document.querySelectorAll('[data-payer-name]')];
  inputs.forEach((input) => {
    input.addEventListener('input', () => {
      inputs.forEach((otherInput) => { otherInput.value = input.value; });
      setPayerNameError();
    });
  });
}

function getPayerName(input, required = false) {
  const payerName = input.value.trim();
  setPayerNameError();
  if (required && payerName.split(/\s+/).filter(Boolean).length < 2) {
    setPayerNameError('Informe nome e sobrenome do titular do pagamento.');
    input.focus();
    return null;
  }
  return payerName;
}

function isPayerNameValidationError(error) {
  return /payerName|payer name|nome e sobrenome|nome.*titular/i.test(error?.message || '');
}

function setPixCpfError(message = '') {
  const input = document.querySelector('[data-pix-cpf]');
  const errorEl = document.querySelector('[data-pix-cpf-error]');
  if (!input || !errorEl) return;

  errorEl.textContent = message;
  input.setAttribute('aria-invalid', message ? 'true' : 'false');
}

function wirePixCpfInput() {
  const input = document.querySelector('[data-pix-cpf]');
  if (!input) return;

  input.addEventListener('input', () => {
    input.value = formatCpf(input.value);
    setPixCpfError();
  });
}

function setCardCpfError(message = '') {
  const input = document.getElementById('card-payer-cpf');
  const errorEl = document.querySelector('[data-card-cpf-error]');
  if (!input || !errorEl) return;

  errorEl.textContent = message;
  input.setAttribute('aria-invalid', message ? 'true' : 'false');
}

function wireCardCpfInput() {
  const input = document.getElementById('card-payer-cpf');
  if (!input) return;

  input.addEventListener('input', () => {
    input.value = formatCpf(input.value);
    setCardCpfError();
  });
}

function calculateCouponDiscount(subtotal, percent) {
  const normalizedSubtotal = Math.max(0, Number(subtotal) || 0);
  const discount = Math.round((normalizedSubtotal * Number(percent) + Number.EPSILON)) / 100;
  return Math.min(normalizedSubtotal, discount);
}

function formatCouponPercent(percent) {
  return Number(percent).toLocaleString('pt-BR', { maximumFractionDigits: 2 });
}

function getOrderId() {
  return new URLSearchParams(window.location.search).get('orderId');
}

function renderCheckoutError(message) {
  document.querySelector('[data-checkout-root]').innerHTML = `
    <div class="empty-state">
      <div class="empty-state-icon">${ICONS.frown}</div>
      <p>${escapeHtml(message)}</p>
      <a class="btn btn-primary" href="cart.html">Voltar ao carrinho</a>
      <a class="btn btn-secondary" href="orders.html">Ver meus pedidos</a>
    </div>
  `;
}

function checkoutItemRow(item) {
  return `
    <li class="checkout-summary-item">
      <span>${escapeHtml(item.productName)} (${escapeHtml(variantShortLabel(item))}) x${item.quantity}</span>
      <span>${formatPrice(item.unitPrice * item.quantity)}</span>
    </li>
  `;
}

function formatAddressSummary(address) {
  const complement = address.complement ? `, ${escapeHtml(address.complement)}` : '';
  return `${escapeHtml(address.street)}, ${escapeHtml(address.number)}${complement} — ${escapeHtml(address.neighborhood)}, ${escapeHtml(address.city)}/${escapeHtml(address.state)}`;
}

function addressRadioRow(address, isSelected) {
  return `
    <li class="checkout-summary-item">
      <label style="display:flex;align-items:center;gap:var(--space-sm);cursor:pointer;">
        <input type="radio" name="selectedAddress" value="${address.id}" ${isSelected ? 'checked' : ''} />
        <span>${escapeHtml(address.label)} — ${formatAddressSummary(address)}</span>
      </label>
    </li>
  `;
}

function shippingOptionRow(option, isSelected) {
  return `
    <li class="checkout-summary-item">
      <label style="display:flex;align-items:center;gap:var(--space-sm);cursor:pointer;">
        <input type="radio" name="selectedShipping" value="${escapeHtml(option.method)}" ${isSelected ? 'checked' : ''} />
        <span>${escapeHtml(option.methodLabel)} — até ${applyHandlingDays(option.deadlineDays)} dias úteis</span>
      </label>
      <span>${option.freeShipping ? 'Grátis' : formatPrice(option.price)}</span>
    </li>
  `;
}

function addressInlineFormMarkup() {
  return `
    <form class="checkout-address-form" data-form="checkout-address">
      <div class="form-group">
        <label for="checkout-address-label">Nome do endereço</label>
        <input class="form-control" id="checkout-address-label" name="label" placeholder="Casa, Trabalho..." required aria-describedby="checkout-address-label-error" />
        <p class="form-error" id="checkout-address-label-error" aria-live="polite"></p>
      </div>
      <div class="form-group checkout-cep-group">
        <label for="checkout-address-cep">CEP</label>
        <div class="checkout-field-shell">
          <input class="form-control" id="checkout-address-cep" name="cep" placeholder="00000-000" maxlength="9" required aria-describedby="checkout-address-cep-error" />
          <span class="checkout-field-spinner spinner" aria-hidden="true"></span>
        </div>
        <p class="form-error" id="checkout-address-cep-error" aria-live="polite"></p>
      </div>
      <div class="form-group">
        <label for="checkout-address-street">Rua</label>
        <input class="form-control" id="checkout-address-street" name="street" required aria-describedby="checkout-address-street-error" />
        <p class="form-error" id="checkout-address-street-error" aria-live="polite"></p>
      </div>
      <div class="checkout-field-row checkout-field-row--address">
      <div class="form-group">
        <label for="checkout-address-number">Número</label>
        <input class="form-control" id="checkout-address-number" name="number" required aria-describedby="checkout-address-number-error" />
        <p class="form-error" id="checkout-address-number-error" aria-live="polite"></p>
      </div>
      <div class="form-group">
        <label for="checkout-address-complement">Complemento</label>
        <input class="form-control" id="checkout-address-complement" name="complement" aria-describedby="checkout-address-complement-error" />
        <p class="form-error" id="checkout-address-complement-error" aria-live="polite"></p>
      </div>
      </div>
      <div class="form-group">
        <label for="checkout-address-neighborhood">Bairro</label>
        <input class="form-control" id="checkout-address-neighborhood" name="neighborhood" required aria-describedby="checkout-address-neighborhood-error" />
        <p class="form-error" id="checkout-address-neighborhood-error" aria-live="polite"></p>
      </div>
      <div class="checkout-field-row checkout-field-row--city">
      <div class="form-group">
        <label for="checkout-address-city">Cidade</label>
        <input class="form-control" id="checkout-address-city" name="city" required aria-describedby="checkout-address-city-error" />
        <p class="form-error" id="checkout-address-city-error" aria-live="polite"></p>
      </div>
      <div class="form-group">
        <label for="checkout-address-state">Estado</label>
        <input class="form-control" id="checkout-address-state" name="state" placeholder="UF" maxlength="2" required aria-describedby="checkout-address-state-error" />
        <p class="form-error" id="checkout-address-state-error" aria-live="polite"></p>
      </div>
      </div>
      <button class="btn btn-primary" type="submit">
        <span class="btn-label">Salvar endereço</span>
      </button>
    </form>
  `;
}

function clearCheckoutAddressFormErrors(form) {
  form.querySelectorAll('.form-group').forEach((group) => {
    group.classList.remove('has-error');
    const errorEl = group.querySelector('.form-error');
    if (errorEl) errorEl.textContent = '';
  });
}

async function handleCheckoutCepLookup(form) {
  const digits = form.cep.value.replace(/\D/g, '');
  if (digits.length !== 8) return;

  const group = form.cep.closest('.form-group');
  group.classList.add('is-loading');
  form.cep.setAttribute('aria-busy', 'true');

  try {
    const response = await fetch(`https://viacep.com.br/ws/${digits}/json/`);
    const data = await response.json();
    if (data.erro) return;
    form.street.value = data.logradouro || '';
    form.neighborhood.value = data.bairro || '';
    form.city.value = data.localidade || '';
    form.state.value = data.uf || '';
  } catch (error) {
    logAppError('checkout.cep_lookup', error, {
      code: 'VIACEP_LOOKUP_FAILED',
      provider: 'ViaCEP',
    });
  } finally {
    group.classList.remove('is-loading');
    form.cep.removeAttribute('aria-busy');
  }
}

function addressesWithSavedAddress(addresses, savedAddress) {
  return [
    ...addresses.filter(
      (address) => String(address.id) !== String(savedAddress.id),
    ),
    savedAddress,
  ];
}

async function refreshAddressesAfterSave(orderRef, addresses, savedAddress) {
  try {
    const updated = await apiGet('/addresses');
    renderAddressContent(orderRef, updated);
  } catch (error) {
    // O endereço foi salvo; mantém a UI utilizável com a resposta do POST.
    renderAddressContent(
      orderRef,
      addressesWithSavedAddress(addresses, savedAddress),
    );
    throw error;
  }
}

function wireAddressInlineForm(form, hasExistingAddresses, onSaved) {
  form.cep.addEventListener('input', () => handleCheckoutCepLookup(form));

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    clearCheckoutAddressFormErrors(form);

    const body = {
      label: form.label.value.trim(),
      cep: form.cep.value.replace(/\D/g, ''),
      street: form.street.value.trim(),
      number: form.number.value.trim(),
      complement: form.complement.value.trim(),
      neighborhood: form.neighborhood.value.trim(),
      city: form.city.value.trim(),
      state: form.state.value.trim(),
      isDefault: !hasExistingAddresses,
    };

    let hasError = false;
    if (!body.label) {
      setFieldError(form.label, 'Informe um nome para o endereço');
      hasError = true;
    }
    if (body.cep.length !== 8) {
      setFieldError(form.cep, 'Informe um CEP válido');
      hasError = true;
    }
    if (!body.street) {
      setFieldError(form.street, 'Informe a rua');
      hasError = true;
    }
    if (!body.number) {
      setFieldError(form.number, 'Informe o número');
      hasError = true;
    }
    if (!body.neighborhood) {
      setFieldError(form.neighborhood, 'Informe o bairro');
      hasError = true;
    }
    if (!body.city) {
      setFieldError(form.city, 'Informe a cidade');
      hasError = true;
    }
    if (!body.state) {
      setFieldError(form.state, 'Informe o estado');
      hasError = true;
    }
    if (hasError) return;

    const button = form.querySelector('button[type="submit"]');
    lockButtonWidth(button);
    button.disabled = true;
    button.querySelector('.btn-label').innerHTML = '<span class="spinner"></span>';

    try {
      let address;

      try {
        address = await apiPost('/addresses', body);
      } catch (error) {
        showToast(error.message || 'Não foi possível salvar o endereço', 'error');
        return;
      }

      showToast('Endereço adicionado com sucesso!', 'success');

      try {
        await onSaved(address);
      } catch (error) {
        logAppError('checkout.addresses.refresh', error);
        showToast(
          'O endereço foi salvo, mas a lista não pôde ser atualizada. Exibimos os dados salvos para você continuar.',
          'warning',
        );
      }
    } finally {
      button.disabled = false;
      button.querySelector('.btn-label').textContent = 'Salvar endereço';
      unlockButtonWidth(button);
    }
  });
}

function addressListMarkup(addresses) {
  return `<ul class="checkout-summary-items" data-address-list>${addresses.map((a, i) => addressRadioRow(a, a.isDefault || (!addresses.some((x) => x.isDefault) && i === 0))).join('')}</ul>`;
}

function renderAddressContent(orderRef, addresses) {
  const content = document.querySelector('[data-address-content]');

  if (!addresses.length) {
    content.innerHTML = `
      <p class="pix-intro">Cadastre um endereço de entrega para continuar.</p>
      ${addressInlineFormMarkup()}
    `;
    const form = content.querySelector('[data-form="checkout-address"]');
    wireAddressInlineForm(
      form,
      false,
      (address) => refreshAddressesAfterSave(orderRef, [], address),
    );
    return;
  }

  content.innerHTML = `
    ${addressListMarkup(addresses)}
    <button class="btn btn-ghost btn-sm" type="button" data-toggle-new-address>+ Adicionar novo endereço</button>
    <div data-new-address-form hidden></div>
    <h3 class="checkout-subsection-title">Frete</h3>
    <div data-shipping-options></div>
  `;

  content.querySelector('[data-toggle-new-address]').addEventListener('click', () => {
    const container = content.querySelector('[data-new-address-form]');
    if (!container.hidden) {
      container.hidden = true;
      container.innerHTML = '';
      return;
    }
    container.hidden = false;
    container.innerHTML = addressInlineFormMarkup();
    const form = container.querySelector('[data-form="checkout-address"]');
    wireAddressInlineForm(
      form,
      true,
      (address) => refreshAddressesAfterSave(
        orderRef,
        addresses,
        address,
      ),
    );
  });

  wireAddressSelection(orderRef, addresses);
}

function togglePaymentSection(show) {
  const payment = document.querySelector('[data-checkout-payment]');
  if (payment) payment.hidden = !show;
  const continueBtn = document.querySelector('[data-continue-btn]');
  if (continueBtn) continueBtn.disabled = !show;
}

function updateCheckoutTotal(order) {
  const totalEl = document.querySelector('[data-checkout-total]');
  const shippingRow = document.querySelector('[data-shipping-row]');
  const shippingPriceEl = document.querySelector('[data-shipping-price]');
  const discountValueEl = document.querySelector('[data-discount-value]');
  if (!totalEl) return;

  const subtotal = Number(order.total);
  const discount = appliedCoupon
    ? calculateCouponDiscount(subtotal, appliedCoupon.discountPercent)
    : 0;
  if (discountValueEl) discountValueEl.textContent = `− ${formatPrice(discount)}`;

  if (selectedShippingMethod) {
    shippingRow.hidden = false;
    shippingPriceEl.textContent = selectedShippingIsFree ? 'Grátis' : formatPrice(selectedShippingPrice);
    totalEl.textContent = formatPrice(subtotal - discount + selectedShippingPrice);
  } else {
    shippingRow.hidden = true;
    totalEl.textContent = formatPrice(subtotal - discount);
  }
}

function removeAppliedCoupon({ errorMessage = '' } = {}) {
  appliedCoupon = null;
  const couponBlock = document.querySelector('[data-coupon-block]');
  const discountRow = document.querySelector('[data-discount-row]');
  const input = document.querySelector('[data-coupon-input]');
  const errorEl = document.querySelector('[data-coupon-error]');
  if (couponBlock) couponBlock.hidden = false;
  if (discountRow) discountRow.hidden = true;
  if (input) input.value = '';
  if (errorEl) errorEl.textContent = errorMessage;
  if (cartPseudoOrder) {
    updateCheckoutTotal(cartPseudoOrder);
    if (selectedShippingCep) loadShippingOptions(cartPseudoOrder, selectedShippingCep);
  }
}

function formatCouponAvailableDate(expiresAt) {
  return new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    day: '2-digit',
    month: '2-digit',
  }).format(new Date(expiresAt));
}

function couponAvailableCardMarkup(coupon) {
  const percent = escapeHtml(formatCouponPercent(coupon.discountPercent));
  const code = escapeHtml(coupon.code);
  const codeAttribute = escapeAttr(coupon.code);
  const expiry = coupon.expiresAt
    ? `<span>até ${escapeHtml(formatCouponAvailableDate(coupon.expiresAt))}</span>`
    : '';
  const personal = coupon.personal
    ? '<span>Exclusivo pra você</span>'
    : '';
  const firstPurchase = coupon.firstPurchaseOnly
    ? '<span>Primeira compra</span>'
    : '';
  const borderClass = coupon.personal ? ' checkout-available-coupon--personal' : '';

  return `
    <article class="checkout-available-coupon${borderClass}">
      <strong class="checkout-available-coupon-percent">${percent}%</strong>
      <div class="checkout-available-coupon-details">
        <strong>${code}</strong>
        <div class="checkout-available-coupon-meta">
          ${firstPurchase}
          ${personal}
          ${expiry}
        </div>
      </div>
      <button
        class="checkout-available-coupon-apply"
        type="button"
        data-available-coupon-code="${codeAttribute}"
      >
        Aplicar
      </button>
    </article>
  `;
}

function couponHighlightMarkup(coupon) {
  return `
    <div class="checkout-coupon-highlight">
      <div class="checkout-coupon-highlight-icon" aria-hidden="true">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7">
          <path d="M20 12v8a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-8" />
          <path d="M2 7h20v5H2zM12 7v15" />
          <path d="M12 7H8.5a2.5 2.5 0 1 1 2.5-2.5C11 6 12 7 12 7Zm0 0h3.5A2.5 2.5 0 1 0 13 4.5C13 6 12 7 12 7Z" />
        </svg>
      </div>
      <div class="checkout-coupon-highlight-copy">
        <strong>
          Você ganhou ${escapeHtml(formatCouponPercent(coupon.discountPercent))}% na primeira compra
        </strong>
        <span>Cupom ${escapeHtml(coupon.code)}</span>
      </div>
      <button
        class="checkout-coupon-highlight-apply"
        type="button"
        data-available-coupon-code="${escapeAttr(coupon.code)}"
      >
        Aplicar
      </button>
    </div>
  `;
}

async function renderAvailableCoupons() {
  try {
    const availableCoupons = await apiGet('/coupons/available');
    if (!Array.isArray(availableCoupons)) return;

    const couponBlock = document.querySelector('[data-coupon-block]');
    const highlight = document.querySelector('[data-coupon-highlight]');
    const toggle = document.querySelector('[data-coupon-available-toggle]');
    const list = document.querySelector('[data-coupon-available-list]');
    if (!couponBlock || !highlight || !toggle || !list) return;

    const highlightedCoupon = availableCoupons.find((coupon) => coupon.firstPurchaseOnly);
    if (highlightedCoupon) {
      highlight.innerHTML = couponHighlightMarkup(highlightedCoupon);
      highlight.hidden = false;
    }

    if (!availableCoupons.length) return;

    toggle.textContent = `Ver cupons disponíveis (${availableCoupons.length})`;
    toggle.hidden = false;
    list.innerHTML = availableCoupons.map(couponAvailableCardMarkup).join('');

    toggle.addEventListener('click', () => {
      list.hidden = !list.hidden;
      toggle.setAttribute('aria-expanded', String(!list.hidden));
    });
    couponBlock.querySelectorAll('[data-available-coupon-code]').forEach((button) => {
      button.addEventListener('click', () => {
        const code = button.dataset.availableCouponCode;
        const input = document.querySelector('[data-coupon-input]');
        if (input) input.value = code;
        applyCouponCode(code);
      });
    });
  } catch (error) {
    // A lista indisponível não impede a aplicação manual do cupom.
  }
}

async function applyCouponCode(code) {
  const input = document.querySelector('[data-coupon-input]');
  const button = document.querySelector('[data-coupon-apply]');
  const errorEl = document.querySelector('[data-coupon-error]');
  code = String(code || '').trim();

  errorEl.textContent = '';
  if (!code) {
    errorEl.textContent = 'Informe o código do cupom';
    return;
  }

  button.disabled = true;
  lockButtonWidth(button);
  button.innerHTML = '<span class="spinner"></span>';
  try {
    appliedCoupon = await apiGet(`/coupons/validate?code=${encodeURIComponent(code)}`);
    document.querySelector('[data-coupon-block]').hidden = true;
    document.querySelector('[data-discount-row]').hidden = false;
    document.querySelector('[data-discount-label]').innerHTML = `${escapeHtml(appliedCoupon.code)} −${formatCouponPercent(appliedCoupon.discountPercent)}%`;
    updateCheckoutTotal(cartPseudoOrder);
    if (selectedShippingCep) await loadShippingOptions(cartPseudoOrder, selectedShippingCep);
    showToast('Cupom aplicado', 'success');
  } catch (error) {
    appliedCoupon = null;
    errorEl.textContent = error.message || 'Cupom inválido ou expirado';
    updateCheckoutTotal(cartPseudoOrder);
  } finally {
    button.disabled = false;
    button.textContent = 'Aplicar';
    unlockButtonWidth(button);
  }
}

async function loadShippingOptions(order, cep) {
  const container = document.querySelector('[data-shipping-options]');

  selectedShippingMethod = null;
  selectedShippingPrice = 0;
  selectedShippingIsFree = false;
  selectedShippingCep = cep;
  togglePaymentSection(false);
  updateCheckoutTotal(order);
  container.innerHTML = '<p class="pix-status"><span class="spinner"></span> Calculando frete...</p>';

  try {
    const subtotal = Number(order.total) - (appliedCoupon
      ? calculateCouponDiscount(order.total, appliedCoupon.discountPercent)
      : 0);
    const options = await apiGet(`/shipping/calculate?cep=${encodeURIComponent(cep)}&subtotal=${encodeURIComponent(subtotal.toFixed(2))}`);
    if (!options.length) {
      container.innerHTML = '<p class="empty-state empty-state--inline">Não foi possível calcular o frete para este CEP.</p>';
      return;
    }

    container.innerHTML = `<ul class="checkout-summary-items" data-shipping-list>${options.map((o, i) => shippingOptionRow(o, i === 0)).join('')}</ul>`;
    selectedShippingMethod = options[0].method;
    selectedShippingPrice = Number(options[0].price);
    selectedShippingIsFree = options[0].freeShipping === true;
    updateCheckoutTotal(order);
    togglePaymentSection(true);

    container.querySelectorAll('[name="selectedShipping"]').forEach((radio) => {
      radio.addEventListener('change', () => {
        const option = options.find((o) => o.method === radio.value);
        selectedShippingMethod = option.method;
        selectedShippingPrice = Number(option.price);
        selectedShippingIsFree = option.freeShipping === true;
        updateCheckoutTotal(order);
      });
    });
  } catch (error) {
    container.innerHTML = '<p class="empty-state empty-state--inline">Não foi possível calcular o frete para este CEP.</p>';
    showToast(error.message || 'Erro ao calcular frete', 'error');
  }
}

function wireAddressSelection(order, addresses) {
  const initiallySelected = addresses.find((a) => a.isDefault) || addresses[0];
  selectedAddressId = initiallySelected.id;

  document.querySelectorAll('[name="selectedAddress"]').forEach((radio) => {
    radio.addEventListener('change', () => {
      selectedAddressId = radio.value;
      const address = addresses.find((a) => a.id === radio.value);
      loadShippingOptions(order, address.cep);
    });
  });

  loadShippingOptions(order, initiallySelected.cep);
}

function formatOrderDeliveryAddress(order) {
  const complement = order.recipientComplement
    ? `, ${escapeHtml(order.recipientComplement)}`
    : '';

  return `${escapeHtml(order.recipientStreet)}, ${escapeHtml(order.recipientNumber)}${complement} — ${escapeHtml(order.recipientNeighborhood)}, ${escapeHtml(order.recipientCity)}/${escapeHtml(order.recipientState)} — CEP ${escapeHtml(order.recipientCep)}`;
}

function cardPaymentFields(payerName, order) {
  if (CARD_PROVIDER === 'infinitepay') {
    return `
      <p class="pix-intro">Você será direcionado para o ambiente seguro da InfinitePay para pagar com cartão de crédito em até 3x sem juros. A partir de 4x, com juros.</p>
      <div class="checkout-field-row checkout-field-row--payer">
        <div class="form-group pix-payer-document">
          <label for="card-payer-cpf">CPF do pagador</label>
          <input class="form-control" id="card-payer-cpf" type="text" inputmode="numeric" autocomplete="off" maxlength="14" placeholder="000.000.000-00" aria-describedby="card-payer-cpf-error" />
          <p class="form-error" id="card-payer-cpf-error" aria-live="polite" data-card-cpf-error></p>
        </div>
        <div class="form-group pix-payer-document">
          <label for="card-payer-phone">Celular (WhatsApp)</label>
          <input class="form-control" id="card-payer-phone" type="tel" inputmode="numeric" autocomplete="tel-national" maxlength="15" placeholder="(17) 99999-9999" required aria-describedby="card-payer-phone-error" data-payer-phone />
          <p class="form-error" id="card-payer-phone-error" aria-live="polite" data-payer-phone-error></p>
        </div>
      </div>
      <button class="btn btn-primary btn-block" type="button" data-infinitepay-btn>Pagar com cartão</button>
      ${savedInfinitePayMarkup(order)}
    `;
  }

  return `
    <div id="mp-card-form"></div>
    <div class="form-group pix-payer-document">
      <label for="card-payer-name">Nome completo do pagador</label>
      <input class="form-control" id="card-payer-name" type="text" autocomplete="name" maxlength="120" value="${escapeHtml(payerName)}" required aria-describedby="card-payer-name-error" data-payer-name />
      <p class="form-error" id="card-payer-name-error" aria-live="polite" data-payer-name-error></p>
    </div>
    <div class="form-group pix-payer-document">
      <label for="card-payer-phone">Celular (WhatsApp)</label>
      <input class="form-control" id="card-payer-phone" type="tel" inputmode="numeric" autocomplete="tel-national" maxlength="15" placeholder="(17) 99999-9999" required aria-describedby="card-payer-phone-error" data-payer-phone />
      <p class="form-error" id="card-payer-phone-error" aria-live="polite" data-payer-phone-error></p>
    </div>
  `;
}

function renderCheckout(order) {
  const root = document.querySelector('[data-checkout-root]');
  const paymentDeadline = formatPaymentDeadline(order.paymentDeadline);
  const payerName = getCurrentUser()?.name?.trim() || '';
  root.innerHTML = `
    <div class="checkout-layout fade-in">
      <section class="checkout-summary checkout-order-summary">
        <h2>Resumo do Pedido</h2>
        <ul class="checkout-summary-items">
          ${order.items.map(checkoutItemRow).join('')}
        </ul>
        ${Number(order.discountAmount) > 0 ? `
          <div class="checkout-summary-item">
            <span>Desconto (${escapeHtml(order.couponCode)})</span>
            <span>− ${formatPrice(order.discountAmount)}</span>
          </div>
        ` : ''}
        <div class="checkout-summary-item">
          <span>Frete — ${escapeHtml(order.shippingMethod)} (até ${applyHandlingDays(order.shippingDeadlineDays)} dias úteis)</span>
          <span>${Number(order.shippingPrice) === 0 ? 'Grátis' : formatPrice(order.shippingPrice)}</span>
        </div>
        <div class="checkout-summary-total">
          <span>Total</span>
          <span>${formatPrice(order.total)}</span>
        </div>
      </section>

      <section class="checkout-summary checkout-delivery">
        <h2>Endereço de entrega</h2>
        <p class="pix-intro">${escapeHtml(order.recipientName)} — ${formatOrderDeliveryAddress(order)}</p>
      </section>

      <section class="checkout-payment" data-checkout-payment>
        <h2>Pagamento</h2>
        ${paymentDeadline ? `<p class="pix-intro">Pague até ${paymentDeadline} para garantir os itens reservados.</p>` : ''}
        <div class="payment-tabs">
          <button class="payment-tab${CARD_PAYMENT_ENABLED ? ' is-active' : ' is-unavailable'}" type="button" data-payment-tab="card"><span class="payment-tab-icon">${ICONS.creditCard}</span> Cartão de Crédito${CARD_PAYMENT_ENABLED ? '' : ' <span class="payment-tab-status">Indisponível</span>'}</button>
          <button class="payment-tab${CARD_PAYMENT_ENABLED ? '' : ' is-active'}" type="button" data-payment-tab="pix"><span class="payment-tab-icon">${ICONS.smartphone}</span> Pix</button>
        </div>

        <div class="payment-panel${CARD_PAYMENT_ENABLED ? ' is-active' : ''}" data-payment-panel="card">
          ${CARD_PAYMENT_ENABLED ? `
            ${cardPaymentFields(payerName, order)}
          ` : `
            <div class="card-unavailable-notice">
              <p>Pagamento via cartão de crédito indisponível no momento. Para mais dúvidas, fale com a gente pelo WhatsApp: <a class="card-unavailable-link" href="${escapeHtml(SUPPORT_WHATSAPP_LINK)}" target="_blank" rel="noopener noreferrer">${escapeHtml(SUPPORT_WHATSAPP_DISPLAY)}</a>. Você pode concluir sua compra normalmente pelo Pix.</p>
              <button class="btn btn-secondary" type="button" data-switch-to-pix>Pagar com Pix</button>
            </div>
          `}
        </div>

        <div class="payment-panel${CARD_PAYMENT_ENABLED ? '' : ' is-active'}" data-payment-panel="pix">
          <div data-pix-content>
            <p class="pix-intro">Pague instantaneamente escaneando o QR Code ou copiando o código Pix.</p>
            <div class="form-group pix-payer-document">
              <label for="pix-payer-name">Nome completo do pagador</label>
              <input class="form-control" id="pix-payer-name" type="text" autocomplete="name" maxlength="120" value="${escapeHtml(payerName)}" aria-describedby="pix-payer-name-error" data-payer-name />
              <p class="form-error" id="pix-payer-name-error" aria-live="polite" data-payer-name-error></p>
            </div>
            <div class="checkout-field-row checkout-field-row--payer">
            <div class="form-group pix-payer-document">
              <label for="pix-payer-cpf">CPF do pagador</label>
              <input class="form-control" id="pix-payer-cpf" type="text" inputmode="numeric" autocomplete="off" maxlength="14" placeholder="000.000.000-00" aria-describedby="pix-payer-cpf-error" data-pix-cpf />
              <p class="form-error" id="pix-payer-cpf-error" aria-live="polite" data-pix-cpf-error></p>
            </div>
            <div class="form-group pix-payer-document">
              <label for="pix-payer-phone">Celular (WhatsApp)</label>
              <input class="form-control" id="pix-payer-phone" type="tel" inputmode="numeric" autocomplete="tel-national" maxlength="15" placeholder="(17) 99999-9999" required aria-describedby="pix-payer-phone-error" data-payer-phone />
              <p class="form-error" id="pix-payer-phone-error" aria-live="polite" data-payer-phone-error></p>
            </div>
            </div>
            <button class="btn btn-primary btn-block" type="button" data-pix-btn>Gerar Pix de ${formatPrice(order.total)}</button>
          </div>
        </div>
      </section>

      <section class="checkout-result" data-checkout-result hidden></section>
    </div>
  `;

  wirePaymentTabs();
  document.querySelector('[data-switch-to-pix]')?.addEventListener('click', () => {
    document.querySelector('[data-payment-tab="pix"]').click();
  });
  wirePixCpfInput();
  wireCardCpfInput();
  wirePayerPhoneInputs();
  wirePayerNameInputs();
  document.querySelector('[data-pix-btn]').addEventListener('click', () => handlePixPayment(order));
  document.querySelector('[data-infinitepay-btn]')?.addEventListener('click', () => handleInfinitePayCheckout(order));
  document.querySelector('[data-infinitepay-resume-btn]')?.addEventListener('click', () => {
    const savedCheckout = getSavedInfinitePayCheckout(order);
    if (savedCheckout) window.location.assign(savedCheckout.url);
  });
  if (CARD_PAYMENT_ENABLED && CARD_PROVIDER === 'mercadopago') initCardForm(order);
}

function cartItemsTotal(cart) {
  return cart.items.reduce((total, item) => total + Number(item.price) * item.quantity, 0);
}

function cartItemRow(item) {
  return `
    <li class="checkout-summary-item">
      <span>${escapeHtml(item.productName)} (${escapeHtml(variantShortLabel(item))}) x${item.quantity}</span>
      <span>${formatPrice(item.price * item.quantity)}</span>
    </li>
  `;
}

function renderCheckoutFromCart(cart, addresses) {
  const root = document.querySelector('[data-checkout-root]');
  const pseudoOrder = { total: cartItemsTotal(cart) };
  cartPseudoOrder = pseudoOrder;
  appliedCoupon = null;

  root.innerHTML = `
    <div class="checkout-layout fade-in">
      <section class="checkout-summary checkout-order-summary">
        <h2>Resumo do Pedido</h2>
        <ul class="checkout-summary-items">
          ${cart.items.map(cartItemRow).join('')}
        </ul>
        <div class="checkout-coupon" data-coupon-block>
          <div data-coupon-highlight hidden></div>
          <label class="checkout-field-label" for="checkout-coupon-code">Cupom</label>
          <div class="checkout-coupon-controls">
            <input class="form-control" id="checkout-coupon-code" type="text" placeholder="Digite o código" maxlength="50" autocomplete="off" aria-describedby="checkout-coupon-error" data-coupon-input />
            <button class="btn btn-secondary" type="button" data-coupon-apply>Aplicar</button>
          </div>
          <button
            class="checkout-coupon-available-toggle"
            type="button"
            data-coupon-available-toggle
            aria-expanded="false"
            hidden
          ></button>
          <div class="checkout-coupon-available-list" data-coupon-available-list hidden></div>
        </div>
        <div class="checkout-summary-item" data-discount-row hidden>
          <span>Desconto (<span data-discount-label></span>) <button class="checkout-coupon-remove" type="button" data-coupon-remove>Remover</button></span>
          <span data-discount-value></span>
        </div>
        <p class="form-error checkout-coupon-error" id="checkout-coupon-error" aria-live="polite" data-coupon-error></p>
        <div class="checkout-summary-item" data-shipping-row hidden>
          <span>Frete</span>
          <span data-shipping-price></span>
        </div>
        <div class="checkout-summary-total">
          <span>Total</span>
          <span data-checkout-total>${formatPrice(pseudoOrder.total)}</span>
        </div>
      </section>

      <section class="checkout-summary checkout-delivery" data-checkout-address>
        <h2>Endereço de entrega</h2>
        <div data-address-content></div>
      </section>

      <button class="btn btn-primary btn-block checkout-continue" type="button" data-continue-btn disabled>Continuar para pagamento</button>
    </div>
  `;

  renderAddressContent(pseudoOrder, addresses);
  const couponInput = document.querySelector('[data-coupon-input]');
  document.querySelector('[data-coupon-apply]').addEventListener('click', () => {
    applyCouponCode(couponInput.value);
  });
  couponInput.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      applyCouponCode(couponInput.value);
    }
  });
  document.querySelector('[data-coupon-remove]').addEventListener('click', () => removeAppliedCoupon());
  document.querySelector('[data-continue-btn]').addEventListener('click', () => createOrderAndProceed());
  renderAvailableCoupons();
}

async function createOrderAndProceed() {
  if (!selectedAddressId || !selectedShippingMethod) {
    showToast('Selecione um endereço e um frete para continuar', 'error');
    return;
  }

  const button = document.querySelector('[data-continue-btn]');
  lockButtonWidth(button);
  button.disabled = true;
  button.innerHTML = '<span class="spinner"></span>';

  try {
    const order = await apiPost('/orders', {
      addressId: selectedAddressId,
      shippingMethod: selectedShippingMethod,
      ...(appliedCoupon ? { couponCode: appliedCoupon.code } : {}),
    });
    history.replaceState(null, '', `checkout.html?orderId=${encodeURIComponent(order.id)}`);
    setCartCount(0);
    renderCheckout(order);
  } catch (error) {
    if (appliedCoupon && error.status === 422 && /cupom/i.test(error.message || '')) {
      removeAppliedCoupon({ errorMessage: error.message || 'Cupom inválido ou expirado' });
      showToast('O cupom não é mais válido. Revise o total e tente novamente.', 'error');
      button.disabled = false;
      button.textContent = 'Continuar para pagamento';
      unlockButtonWidth(button);
      return;
    }
    showToast(error.message || 'Não foi possível finalizar o pedido', 'error');
    button.disabled = false;
    button.textContent = 'Continuar para pagamento';
    unlockButtonWidth(button);
  }
}

function wirePaymentTabs() {
  document.querySelectorAll('[data-payment-tab]').forEach((tab) => {
    tab.addEventListener('click', () => {
      const target = tab.dataset.paymentTab;
      document.querySelectorAll('[data-payment-tab]').forEach((t) => t.classList.toggle('is-active', t === tab));
      document.querySelectorAll('[data-payment-panel]').forEach((panel) => {
        panel.classList.toggle('is-active', panel.dataset.paymentPanel === target);
      });
    });
  });
}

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

function savedInfinitePayMarkup(order) {
  const savedCheckout = getSavedInfinitePayCheckout(order);
  if (!savedCheckout) return '';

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

async function handleInfinitePayCheckout(order) {
  const button = document.querySelector('[data-infinitepay-btn]');
  const cpfInput = document.getElementById('card-payer-cpf');
  const phoneInput = document.getElementById('card-payer-phone');
  const cpfDigits = cpfInput.value.replace(/\D/g, '');

  setCardCpfError();
  if (!isValidCpf(cpfDigits)) {
    setCardCpfError('Informe um CPF válido');
    cpfInput.focus();
    return;
  }

  const payerPhone = getValidPayerPhone(phoneInput);
  if (!payerPhone) return;

  lockButtonWidth(button);
  button.disabled = true;
  button.innerHTML = '<span class="spinner"></span> Preparando pagamento...';

  try {
    const result = await apiPost('/payments/infinitepay/checkout', {
      orderId: order.id,
      payerDocType: 'CPF',
      payerDocNumber: cpfDigits,
      payerPhone,
    });

    if (!isTrustedInfinitePayUrl(result?.checkoutUrl)) {
      throw new Error('INVALID_INFINITEPAY_CHECKOUT_URL');
    }

    saveInfinitePayCheckout(order, result.checkoutUrl);
    window.location.assign(result.checkoutUrl);
  } catch (error) {
    if (error.status === 400) {
      if (error.data?.payerDocNumber) setCardCpfError(error.data.payerDocNumber);
      if (error.data?.payerPhone) setPayerPhoneError(error.data.payerPhone);
      if (!error.data?.payerDocNumber && !error.data?.payerPhone) {
        showToast(error.message || 'Revise os dados informados', 'error');
      }
    } else if (error.status === 422) {
      showToast(error.data?.error || error.message || 'Não foi possível iniciar o pagamento', 'error');
    } else {
      showToast('Não foi possível iniciar o pagamento. Tente novamente.', 'error');
    }

    button.disabled = false;
    button.textContent = 'Pagar com cartão';
    unlockButtonWidth(button);
  }
}

class MercadoPagoInitializationError extends Error {
  constructor(code, message, cause = null) {
    super(message);
    this.name = 'MercadoPagoInitializationError';
    this.code = code;
    this.cause = cause;
  }
}

function getMercadoPagoPublicKey() {
  if (typeof MP_PUBLIC_KEY === 'undefined') {
    throw new MercadoPagoInitializationError(
      'MP_CONFIG_MISSING',
      'config.js não definiu MP_PUBLIC_KEY',
    );
  }

  if (
    typeof MP_PUBLIC_KEY !== 'string'
    || !MP_PUBLIC_KEY.trim()
    || ['TEST-sua-chave-publica-aqui', 'YOUR_PUBLIC_KEY', 'REPLACE_ME'].includes(MP_PUBLIC_KEY)
  ) {
    throw new MercadoPagoInitializationError(
      'MP_CONFIG_INVALID',
      'MP_PUBLIC_KEY está vazia ou contém um valor de exemplo',
    );
  }

  return MP_PUBLIC_KEY;
}

function mercadoPagoBrickError(brickError) {
  const cause = typeof brickError?.cause === 'string'
    ? brickError.cause
    : 'unknown';
  const normalizedCause = cause
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '_');

  return new MercadoPagoInitializationError(
    `MP_BRICK_${normalizedCause}`,
    brickError?.message || 'O CardPayment Brick reportou um erro',
    brickError,
  );
}

function logMercadoPagoError(error) {
  logAppError('checkout.mercado_pago', error, {
    code: 'MP_INITIALIZATION_FAILED',
    cause: error.cause || error,
  });
}

function showFatalCardFormError(error) {
  logMercadoPagoError(error);

  const container = document.getElementById('mp-card-form');
  if (!container) return;

  container.innerHTML = `
    <div class="empty-state empty-state--inline">
      Não foi possível disponibilizar o pagamento por cartão.
      Tente novamente ou escolha Pix.
    </div>
  `;
}

function handleCardBrickError(brickError) {
  const error = mercadoPagoBrickError(brickError);

  if (brickError?.type === 'critical') {
    showFatalCardFormError(error);
    return;
  }

  logMercadoPagoError(error);
  showToast(
    'O formulário de cartão encontrou uma instabilidade. Revise os dados e tente novamente.',
    'error',
  );
}

// O CardPayment Brick já renderiza seu próprio botão "Pagar" com o valor
// formatado, então não adicionamos um botão de submit manual abaixo dele.
async function initCardForm(order) {
  try {
    const publicKey = getMercadoPagoPublicKey();

    if (typeof MercadoPago === 'undefined') {
      throw new MercadoPagoInitializationError(
        'MP_SDK_UNAVAILABLE',
        'O SDK do Mercado Pago não foi carregado',
      );
    }

    let mp;
    try {
      mp = new MercadoPago(publicKey, { locale: 'pt-BR' });
    } catch (error) {
      throw new MercadoPagoInitializationError(
        'MP_SDK_CONSTRUCTION_FAILED',
        'Falha ao construir o SDK do Mercado Pago',
        error,
      );
    }

    let bricksBuilder;
    try {
      bricksBuilder = mp.bricks();
    } catch (error) {
      throw new MercadoPagoInitializationError(
        'MP_BRICKS_BUILDER_FAILED',
        'Falha ao inicializar o Bricks Builder',
        error,
      );
    }

    try {
      await bricksBuilder.create('cardPayment', 'mp-card-form', {
        initialization: {
          amount: Number(order.total),
        },
        customization: {
          visual: {
            style: {
              theme: 'default',
            },
          },
          paymentMethods: {
            maxInstallments: 6,
          },
        },
        callbacks: {
          onReady: () => {},
          onSubmit: async (cardFormData) => {
            const phoneInput = document.getElementById('card-payer-phone');
            const nameInput = document.getElementById('card-payer-name');
            const payerName = getPayerName(nameInput, true);
            if (payerName === null) return;
            const payerPhone = getValidPayerPhone(phoneInput);
            if (!payerPhone) return;

            try {
              const result = await apiPost('/payments/process', {
                orderId: order.id,
                paymentMethod: 'credit_card',
                token: cardFormData.token,
                installments: cardFormData.installments,
                cardIssuerId: cardFormData.payment_method_id,
                issuerId: cardFormData.issuer_id ?? null,
                payerDocType: cardFormData.payer?.identification?.type ?? null,
                payerDocNumber: cardFormData.payer?.identification?.number ?? null,
                payerName,
                payerPhone,
                deviceId: getDeviceId(),
              });

              if (
                result.status === 'pending'
                && result.statusDetail === 'pending_challenge'
                && result.threeDsUrl
              ) {
                openThreeDsChallenge(result, order);
                return;
              }

              showPaymentResult(result, order);
            } catch (error) {
              if (isPayerPhoneValidationError(error)) {
                setPayerPhoneError(error.message || 'Informe um celular com DDD');
              } else if (isPayerNameValidationError(error)) {
                setPayerNameError(error.message || 'Informe nome e sobrenome do titular do pagamento.');
              }
              showToast(error.message || 'Erro ao processar pagamento', 'error');
            }
          },
          onError: handleCardBrickError,
        },
      });
    } catch (error) {
      throw new MercadoPagoInitializationError(
        'MP_BRICK_CREATION_FAILED',
        'Falha ao criar o CardPayment Brick',
        error,
      );
    }
  } catch (error) {
    showFatalCardFormError(error);
  }
}

function getDeviceId() {
  return typeof window.MP_DEVICE_SESSION_ID === 'string' &&
    window.MP_DEVICE_SESSION_ID
    ? window.MP_DEVICE_SESSION_ID
    : null;
}

function stopCardPaymentPolling() {
  cardPollSession += 1;

  if (cardPollTimeout) {
    clearTimeout(cardPollTimeout);
    cardPollTimeout = null;
  }

  if (cardPollAbortController) {
    cardPollAbortController.abort();
    cardPollAbortController = null;
  }
}

function startCardPaymentPolling(order) {
  stopCardPaymentPolling();

  const session = cardPollSession;
  const deadline = Date.now() + PIX_POLL_MAX_DURATION_MS;
  let consecutiveFailures = 0;

  const finishAsPending = () => {
    if (session !== cardPollSession) return;
    stopCardPaymentPolling();
    showPaymentResult({ status: 'pending' }, order);
  };

  const poll = async () => {
    if (session !== cardPollSession) return;

    if (Date.now() >= deadline) {
      finishAsPending();
      return;
    }

    cardPollAbortController = new AbortController();

    try {
      const updated = await apiGet(`/orders/${encodeURIComponent(order.id)}`, {
        signal: cardPollAbortController.signal,
      });

      if (session !== cardPollSession) return;

      consecutiveFailures = 0;

      if (updated?.paymentStatus === 'approved') {
        stopCardPaymentPolling();
        showPaymentResult({ status: 'approved' }, updated);
        return;
      }

      if (['rejected', 'cancelled'].includes(updated?.paymentStatus)) {
        stopCardPaymentPolling();
        showPaymentResult({ status: 'rejected' }, updated);
        return;
      }
    } catch (error) {
      if (session !== cardPollSession || error.code === 'API_ABORTED') return;

      consecutiveFailures += 1;
      logAppError('checkout.card.polling', error, {
        code: 'CARD_POLL_NETWORK_ERROR',
        consecutiveFailures,
      });

      if (consecutiveFailures >= PIX_POLL_MAX_CONSECUTIVE_FAILURES) {
        finishAsPending();
        return;
      }
    } finally {
      if (session === cardPollSession) {
        cardPollAbortController = null;
      }
    }

    if (Date.now() >= deadline) {
      finishAsPending();
      return;
    }

    cardPollTimeout = setTimeout(poll, PIX_POLL_DELAY_MS);
  };

  cardPollTimeout = setTimeout(poll, PIX_POLL_DELAY_MS);
}

function openThreeDsChallenge(result, order) {
  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay three-ds-overlay';

  const modal = document.createElement('div');
  modal.className = 'modal modal--three-ds';
  modal.setAttribute('role', 'dialog');
  modal.setAttribute('aria-modal', 'true');
  modal.setAttribute('aria-labelledby', 'three-ds-title');

  const header = document.createElement('div');
  header.className = 'modal-header';

  const title = document.createElement('h3');
  title.id = 'three-ds-title';
  title.textContent = 'Confirmação do seu banco';

  const closeButton = document.createElement('button');
  closeButton.className = 'modal-close';
  closeButton.type = 'button';
  closeButton.setAttribute('aria-label', 'Fechar');
  closeButton.textContent = '×';

  const body = document.createElement('div');
  body.className = 'modal-body three-ds-modal-body';

  const iframe = document.createElement('iframe');
  iframe.className = 'three-ds-iframe';
  iframe.name = `three-ds-challenge-${Date.now()}-${Math.random().toString(36).slice(2)}`;
  iframe.title = 'Confirmação de pagamento do banco';

  header.append(title, closeButton);
  body.appendChild(iframe);
  modal.append(header, body);
  overlay.appendChild(modal);
  document.body.appendChild(overlay);

  let completed = false;

  const cleanup = () => {
    window.removeEventListener('message', handleMessage);
    document.removeEventListener('keydown', handleKeydown);
    overlay.remove();
  };

  const closePendingChallenge = () => {
    if (completed) return;
    cleanup();
    showPaymentResult({ status: 'pending' }, order);
  };

  function handleMessage(event) {
    if (event.source !== iframe.contentWindow || event.data?.status !== 'COMPLETE') return;

    completed = true;
    cleanup();
    startCardPaymentPolling(order);
  }

  function handleKeydown(event) {
    if (event.key === 'Escape') closePendingChallenge();
  }

  closeButton.addEventListener('click', closePendingChallenge);
  window.addEventListener('message', handleMessage);
  document.addEventListener('keydown', handleKeydown);
  closeButton.focus();

  const form = document.createElement('form');
  form.method = 'POST';
  form.action = result.threeDsUrl;
  form.target = iframe.name;

  const creqInput = document.createElement('input');
  creqInput.type = 'hidden';
  creqInput.name = 'creq';
  creqInput.value = result.threeDsCreq || '';
  form.appendChild(creqInput);

  document.body.appendChild(form);
  form.submit();
  form.remove();
}

async function handlePixPayment(order) {
  const pixBtn = document.querySelector('[data-pix-btn]');
  const cpfInput = document.querySelector('[data-pix-cpf]');
  const phoneInput = document.getElementById('pix-payer-phone');
  const nameInput = document.getElementById('pix-payer-name');
  const cpfDigits = cpfInput.value.replace(/\D/g, '');
  const payerName = getPayerName(nameInput);

  setPixCpfError();
  if (!isValidCpf(cpfDigits)) {
    setPixCpfError('Informe um CPF válido');
    cpfInput.focus();
    return;
  }

  const payerPhone = getValidPayerPhone(phoneInput);
  if (!payerPhone) return;

  lockButtonWidth(pixBtn);
  pixBtn.disabled = true;
  pixBtn.innerHTML = '<span class="spinner"></span> Gerando Pix...';

  try {
    const result = await apiPost('/payments/process', {
      orderId: order.id,
      paymentMethod: 'pix',
      payerDocType: 'CPF',
      payerDocNumber: cpfDigits,
      payerName,
      payerPhone,
      deviceId: getDeviceId(),
    });

    if (result.status === 'approved') {
      showPaymentResult(result, order);
    } else if (result.pixQrCodeBase64) {
      renderPixResult(result, order);
    } else {
      showToast('Não foi possível gerar o Pix', 'error');
      pixBtn.disabled = false;
      pixBtn.textContent = `Gerar Pix de ${formatPrice(order.total)}`;
      unlockButtonWidth(pixBtn);
    }
  } catch (error) {
    if (isPayerPhoneValidationError(error)) {
      setPayerPhoneError(error.message || 'Informe um celular com DDD');
    } else if (isPayerNameValidationError(error)) {
      setPayerNameError(error.message || 'Informe nome e sobrenome do titular do pagamento.');
    } else if (error.status === 400) {
      setPixCpfError(error.message || 'Informe um CPF válido');
    }
    showToast(error.message || 'Erro ao gerar Pix', 'error');
    pixBtn.disabled = false;
    pixBtn.textContent = `Gerar Pix de ${formatPrice(order.total)}`;
    unlockButtonWidth(pixBtn);
  }
}

function renderPixResult(result, order) {
  const pixContent = document.querySelector('[data-pix-content]');
  pixContent.innerHTML = `
    <p class="pix-status"><span class="spinner"></span> Pix gerado! Escaneie o QR Code ou copie o código. Aguardando confirmação...</p>
    <img class="pix-qr-image" src="data:image/png;base64,${result.pixQrCodeBase64}" alt="QR Code Pix" />
    <div class="pix-copy-row">
      <input class="form-control" type="text" readonly value="${escapeHtml(result.pixQrCode || '')}" data-pix-code />
      <button class="btn btn-secondary" type="button" data-copy-pix>Copiar código</button>
    </div>
  `;

  pixContent.querySelector('[data-copy-pix]').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(result.pixQrCode || '');
      showToast('Código Pix copiado!', 'success');
    } catch {
      showToast('Não foi possível copiar o código', 'error');
    }
  });

  startPixPolling(order.id);
}

function stopPixPolling() {
  pixPollSession += 1;

  if (pixPollTimeout) {
    clearTimeout(pixPollTimeout);
    pixPollTimeout = null;
  }

  if (pixPollAbortController) {
    pixPollAbortController.abort();
    pixPollAbortController = null;
  }
}

function renderPixPollingRecovery(message) {
  stopPixPolling();

  const pixContent = document.querySelector('[data-pix-content]');
  if (!pixContent) return;

  pixContent.innerHTML = `
    <div class="empty-state empty-state--inline">
      <p>${escapeHtml(message)}</p>
      <p>
        O pagamento ainda pode ser confirmado posteriormente.
        Consulte o pedido antes de iniciar uma nova tentativa.
      </p>
      <a class="btn btn-primary" href="orders.html">Ver meus pedidos</a>
    </div>
  `;
}

function logPixPollingError(error, consecutiveFailures) {
  logAppError('checkout.pix.polling', error, {
    code: 'PIX_POLL_NETWORK_ERROR',
    consecutiveFailures,
  });
}

function startPixPolling(orderId) {
  stopPixPolling();

  const session = pixPollSession;
  const deadline = Date.now() + PIX_POLL_MAX_DURATION_MS;
  let consecutiveFailures = 0;

  const poll = async () => {
    if (session !== pixPollSession) return;

    if (Date.now() >= deadline) {
      renderPixPollingRecovery(
        'Ainda não recebemos a confirmação deste Pix.',
      );
      return;
    }

    pixPollAbortController = new AbortController();

    try {
      const response = await apiGet('/orders?page=0&size=1000', {
        signal: pixPollAbortController.signal,
      });

      if (session !== pixPollSession) return;

      consecutiveFailures = 0;
      const orders = response.content;
      const updated = orders.find((o) => o.id === orderId);

      if (updated && updated.paymentStatus === 'approved') {
        showPaymentResult({ status: 'approved' }, updated);
        return;
      }
    } catch (error) {
      // Abort provocado por stopPixPolling() não é falha operacional.
      if (session !== pixPollSession || error.code === 'API_ABORTED') return;

      consecutiveFailures += 1;
      logPixPollingError(error, consecutiveFailures);

      if (consecutiveFailures >= PIX_POLL_MAX_CONSECUTIVE_FAILURES) {
        renderPixPollingRecovery(
          'Não foi possível continuar verificando automaticamente a confirmação deste Pix.',
        );
        return;
      }
    } finally {
      if (session === pixPollSession) {
        pixPollAbortController = null;
      }
    }

    if (Date.now() >= deadline) {
      renderPixPollingRecovery(
        'Ainda não recebemos a confirmação deste Pix.',
      );
      return;
    }

    // Só agenda depois que apiGet termina, impedindo sobreposição.
    pixPollTimeout = setTimeout(poll, PIX_POLL_DELAY_MS);
  };

  pixPollTimeout = setTimeout(poll, PIX_POLL_DELAY_MS);
}

function showPaymentResult(result, order) {
  stopPixPolling();

  if (result.status === 'approved' || order?.paymentStatus === 'cancelled') {
    clearInfinitePayCheckout(order?.id);
  }

  if (result.status === 'approved' && typeof window.trackPurchase === 'function') {
    try {
      window.trackPurchase(order);
    } catch (error) {
      console.debug('Falha ao registrar purchase.', error);
    }
  }

  document.querySelector('[data-checkout-payment]').hidden = true;

  const config = PAYMENT_RESULT_CONTENT[result.status] || PAYMENT_RESULT_CONTENT.pending;
  const message = result.status === 'rejected' && result.statusDetail && STATUS_DETAIL_MESSAGES[result.statusDetail]
    ? STATUS_DETAIL_MESSAGES[result.statusDetail]
    : config.message;

  const actionButton = result.status === 'rejected'
    ? `
      <button class="btn btn-primary" type="button" data-retry-btn>Tentar novamente</button>
      <a class="btn btn-secondary" href="orders.html">Ver meus pedidos</a>
    `
    : '<a class="btn btn-primary" href="orders.html">Ver meus pedidos</a>';
  const rejectedReservationMessage = result.status === 'rejected'
    ? '<p>Seu pedido continua reservado por alguns minutos. Você pode tentar outro cartão ou pagar com Pix.</p>'
    : '';

  const resultSection = document.querySelector('[data-checkout-result]');
  resultSection.innerHTML = `
    <div class="checkout-result-icon ${config.modifierClass}">${config.icon}</div>
    <h2>${config.title}</h2>
    <p>${escapeHtml(message)}</p>
    ${rejectedReservationMessage}
    ${actionButton}
  `;
  resultSection.hidden = false;
  resultSection.scrollIntoView({ behavior: 'smooth', block: 'start' });

  const retryBtn = resultSection.querySelector('[data-retry-btn]');
  if (retryBtn) {
    retryBtn.addEventListener('click', () => {
      if (order?.id) {
        window.location.href = `checkout.html?orderId=${encodeURIComponent(order.id)}`;
        return;
      }

      window.location.reload();
    });
  }
}

async function initCheckoutPage() {
  if (!requireAuth()) return;

  const currentUser = getCurrentUser();
  if (currentUser && !currentUser.emailVerified) {
    renderCheckoutError('Verifique seu email antes de finalizar a compra. Confira sua caixa de entrada.');
    return;
  }

  const orderId = getOrderId();

  try {
    if (orderId) {
      const response = await apiGet('/orders?page=0&size=1000');
      const orders = response.content;
      const order = orders.find((o) => o.id === orderId);

      if (!order) {
        clearInfinitePayCheckout(orderId);
        showToast('Pedido não encontrado', 'error');
        window.location.href = 'orders.html';
        return;
      }

      if (order.canPay !== true) {
        clearInfinitePayCheckout(order.id);
        if (order.status === 'PAID') {
          renderCheckoutError('Este pedido já foi pago.');
        } else {
          renderCheckoutError('O prazo para pagar este pedido expirou ou já existe um pagamento em andamento. Confira em Meus pedidos.');
        }
        return;
      }

      renderCheckout(order);
      return;
    }

    const cart = await apiGet('/cart');
    if (!cart.items.length) {
      showToast('Seu carrinho está vazio', 'error');
      window.location.href = 'cart.html';
      return;
    }

    const addresses = await apiGet('/addresses');
    renderCheckoutFromCart(cart, addresses);
    if (typeof window.trackBeginCheckout === 'function') {
      try {
        window.trackBeginCheckout(cart.items);
      } catch (error) {
        console.debug('Falha ao registrar begin_checkout.', error);
      }
    }
  } catch (error) {
    renderCheckoutError(error.message || 'Erro ao carregar checkout');
  }
}

window.addEventListener('pagehide', stopPixPolling);
window.addEventListener('pagehide', stopCardPaymentPolling);
window.addEventListener('pageshow', (event) => {
  if (event.persisted) initCheckoutPage();
});
document.addEventListener('DOMContentLoaded', initCheckoutPage);
