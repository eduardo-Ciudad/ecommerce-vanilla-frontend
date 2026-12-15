const LOCAL_SALE_PAYMENT_OPTIONS = [
  ['CASH', 'Dinheiro'],
  ['PIX', 'Pix'],
  ['CARD_MACHINE', 'Maquininha'],
  ['PAYMENT_LINK', 'Link de pagamento'],
  ['STORE_CREDIT', 'Fiado'],
];

let localSaleItems = [];
let localSalePaymentMethod = '';
let localSaleSearchController = null;
let localSaleSearchTimer = null;
let localSaleSubmitting = false;
let localSaleSearchResults = [];
let localSaleLooseItemSequence = 0;
let localSaleCustomerSearchController = null;
let localSaleCustomerSearchTimer = null;
let selectedBlingContactId = null;

const LOCAL_SALE_CUSTOMER_FIELDS = {
  customerName: ['sale-customer', '[data-customer-name-error]'],
  customerPhone: ['sale-customer-phone', '[data-customer-phone-error]'],
  customerDocument: ['sale-customer-document', '[data-customer-document-error]'],
};

function setLocalSaleFieldError(field, message = '') {
  const config = LOCAL_SALE_CUSTOMER_FIELDS[field];
  if (!config) return;
  const [inputId, errorSelector] = config;
  const input = document.getElementById(inputId);
  input.setAttribute('aria-invalid', message ? 'true' : 'false');
  input.closest('.form-group')?.classList.toggle('has-error', Boolean(message));
  document.querySelector(errorSelector).textContent = message;
}

function clearLocalSaleCustomerErrors() {
  Object.keys(LOCAL_SALE_CUSTOMER_FIELDS).forEach((field) => setLocalSaleFieldError(field));
}

function validateLocalSaleCustomer() {
  const nameInput = document.getElementById('sale-customer');
  const phoneInput = document.getElementById('sale-customer-phone');
  const documentInput = document.getElementById('sale-customer-document');
  const customerName = nameInput.value.trim();
  const customerPhone = phoneInput.value.replace(/\D/g, '');
  const customerDocument = documentInput.value.replace(/\D/g, '');
  clearLocalSaleCustomerErrors();

  if (!customerName) setLocalSaleFieldError('customerName', 'Informe o nome do cliente.');
  else if (customerName.length > 100) setLocalSaleFieldError('customerName', 'O nome deve ter no máximo 100 caracteres.');
  if (selectedBlingContactId) {
    if (customerPhone && !/^\d{10,11}$/.test(customerPhone)) {
      setLocalSaleFieldError('customerPhone', 'Informe um telefone com DDD e 8 ou 9 dígitos.');
    }
  } else if (!isValidPhone(customerPhone)) setLocalSaleFieldError('customerPhone', 'Informe um celular com DDD.');
  if (customerDocument && !isValidCpf(customerDocument)) setLocalSaleFieldError('customerDocument', 'Informe um CPF válido.');

  const firstInvalid = Object.values(LOCAL_SALE_CUSTOMER_FIELDS)
    .map(([inputId]) => document.getElementById(inputId))
    .find((input) => input.getAttribute('aria-invalid') === 'true');
  if (firstInvalid) {
    firstInvalid.focus();
    return null;
  }
  return {
    customerName,
    customerPhone,
    customerDocument: customerDocument || null,
  };
}

function showLocalSaleBackendFieldErrors(error) {
  if (error.status !== 400) return false;
  const fields = new Set(Object.keys(LOCAL_SALE_CUSTOMER_FIELDS));
  let displayed = false;
  const visit = (value, key = '') => {
    const normalizedKey = key === 'customerPhoneOrContact' ? 'customerPhone' : key;
    if (typeof value === 'string' && fields.has(normalizedKey)) {
      setLocalSaleFieldError(normalizedKey, value);
      displayed = true;
    } else if (Array.isArray(value)) {
      value.forEach((entry) => {
        const entryField = entry?.field || entry?.propertyPath || entry?.name;
        const normalizedEntryField = entryField === 'customerPhoneOrContact' ? 'customerPhone' : entryField;
        if (entry && typeof entry === 'object' && fields.has(normalizedEntryField)) {
          const message = entry.message || entry.defaultMessage || entry.error;
          if (typeof message === 'string') {
            setLocalSaleFieldError(normalizedEntryField, message);
            displayed = true;
          }
        } else visit(entry, key);
      });
    } else if (value && typeof value === 'object') {
      Object.entries(value).forEach(([childKey, childValue]) => visit(childValue, childKey));
    }
  };
  visit(error.data);
  if (!displayed) {
    const message = error.message || '';
    const fieldPatterns = {
      customerName: /customerName|nome(?: do cliente)?/i,
      customerPhone: /customerPhone|customerPhoneOrContact|celular|telefone/i,
      customerDocument: /customerDocument|cpf|documento/i,
    };
    fields.forEach((field) => {
      if (fieldPatterns[field].test(message)) {
        setLocalSaleFieldError(field, message);
        displayed = true;
      }
    });
  }
  return displayed;
}

function renderLocalSaleCustomerSearchState(content) {
  document.querySelector('[data-customer-bling-results]').innerHTML = content;
}

function localSaleBlingCustomerMessage(error) {
  return typeof error.data?.error === 'string'
    ? error.data.error
    : (typeof error.data?.message === 'string' ? error.data.message : error.message);
}

function renderLocalSaleBlingCustomerResults(customers) {
  if (!customers.length) {
    renderLocalSaleCustomerSearchState('<p class="empty-state">Nenhum cliente encontrado no Bling</p>');
    return;
  }
  renderLocalSaleCustomerSearchState(customers.map((customer) => `
    <div class="local-sale-customer-result-row">
      <div class="local-sale-customer-result-info">
        <strong>${escapeHtml(customer.name || '')}</strong>
        ${customer.phone ? `<span>${escapeHtml(customer.phone)}</span>` : ''}
        ${customer.document ? `<small>${escapeHtml(customer.document)}</small>` : ''}
      </div>
      <button class="btn btn-secondary" type="button" data-use-bling-contact="${escapeAttr(customer.id)}">Usar</button>
    </div>
  `).join(''));
  document.querySelectorAll('[data-use-bling-contact]').forEach((button) => {
    button.addEventListener('click', () => {
      const customer = customers.find((entry) => String(entry.id) === button.dataset.useBlingContact);
      if (customer) selectLocalSaleBlingCustomer(customer);
    });
  });
}

function selectLocalSaleBlingCustomer(customer) {
  selectedBlingContactId = customer.id;
  document.getElementById('sale-customer').value = customer.name || '';
  document.getElementById('sale-customer-phone').value = customer.phone ? formatPhone(customer.phone) : '';
  const documentInput = document.getElementById('sale-customer-document');
  documentInput.value = '';
  documentInput.disabled = true;
  clearLocalSaleCustomerErrors();
  document.querySelector('[data-selected-bling-contact]').innerHTML = `Cliente do Bling: <strong>${escapeHtml(customer.name || '')}</strong><button type="button" class="local-sale-bling-chip-action" data-change-bling-contact>Trocar</button>`;
  document.querySelector('[data-selected-bling-contact]').hidden = false;
  document.querySelector('[data-change-bling-contact]').addEventListener('click', clearLocalSaleBlingCustomer);
  document.getElementById('sale-customer-bling-search').value = '';
  localSaleCustomerSearchController?.abort();
  renderLocalSaleCustomerSearchState('');
}

function clearLocalSaleBlingCustomer() {
  selectedBlingContactId = null;
  localSaleCustomerSearchController?.abort();
  clearTimeout(localSaleCustomerSearchTimer);
  document.getElementById('sale-customer-bling-search').value = '';
  document.getElementById('sale-customer-document').disabled = false;
  document.querySelector('[data-selected-bling-contact]').hidden = true;
  document.querySelector('[data-selected-bling-contact]').innerHTML = '';
  renderLocalSaleCustomerSearchState('');
}

async function searchLocalSaleBlingCustomers(term) {
  localSaleCustomerSearchController?.abort();
  localSaleCustomerSearchController = new AbortController();
  renderLocalSaleCustomerSearchState('<div class="local-sale-search-skeleton"><div class="skeleton skeleton-row"></div><div class="skeleton skeleton-row"></div></div>');
  try {
    const customers = await apiGet(`/orders/admin/local-sales/customers?q=${encodeURIComponent(term)}`, { signal: localSaleCustomerSearchController.signal });
    renderLocalSaleBlingCustomerResults(Array.isArray(customers) ? customers : []);
  } catch (error) {
    if (error.code === 'API_ABORTED') return;
    const message = error.status === 502 ? localSaleBlingCustomerMessage(error) : '';
    renderLocalSaleCustomerSearchState(`<p class="empty-state">${escapeHtml(message || 'N\u00e3o foi poss\u00edvel buscar clientes no Bling. Tente novamente.')}</p>`);
  }
}

function parseLocalSaleDiscount() {
  const input = document.getElementById('sale-discount').value.trim();
  if (!input) return 0;
  if (!/^\d+(?:[.,]\d{0,2})?$/.test(input)) return NaN;
  const value = Number(input.replace(',', '.'));
  return Number.isFinite(value) && value >= 0 ? Math.round(value * 100) / 100 : NaN;
}

function parseLocalSaleUnitPrice(value) {
  const input = String(value ?? '').trim();
  if (!/^\d+(?:[.,]\d{1,2})?$/.test(input)) return NaN;
  const price = Number(input.replace(',', '.'));
  return Number.isFinite(price) && price > 0 ? Math.round(price * 100) / 100 : NaN;
}

function localSaleItemUnitPrice(item) {
  return parseLocalSaleUnitPrice(item.unitPriceInput);
}

function localSalePriceChanged(item) {
  if (item.loose) return false;
  const unitPrice = localSaleItemUnitPrice(item);
  return Number.isFinite(unitPrice)
    && Math.round(unitPrice * 100) !== Math.round(Number(item.price) * 100);
}

function localSaleSubtotal() {
  return localSaleItems.reduce((sum, item) => {
    const unitPrice = localSaleItemUnitPrice(item);
    return sum + (Number.isFinite(unitPrice) ? unitPrice * item.quantity : 0);
  }, 0);
}

function localSaleVariantLabel(variant) {
  return variantShortLabel({ color: variant.color, size: variant.size });
}

function renderLocalSalePayments() {
  const container = document.querySelector('[data-sale-payments]');
  container.innerHTML = LOCAL_SALE_PAYMENT_OPTIONS.map(([value, label]) => `
    <button type="button" class="local-sale-payment-btn" data-payment-method="${escapeAttr(value)}" aria-pressed="false">${escapeHtml(label)}</button>
  `).join('');
  container.querySelectorAll('[data-payment-method]').forEach((button) => {
    button.addEventListener('click', () => {
      localSalePaymentMethod = button.dataset.paymentMethod;
      container.querySelectorAll('[data-payment-method]').forEach((item) => item.setAttribute('aria-pressed', String(item === button)));
      document.querySelector('[data-store-credit-warning]').hidden = localSalePaymentMethod !== 'STORE_CREDIT';
      updateLocalSaleSummary();
    });
  });
}

function renderLocalSaleSearchState(content) {
  document.querySelector('[data-sale-results]').innerHTML = content;
}

function normalizeLocalSaleCode(value) {
  return String(value || '').trim().toLocaleUpperCase('pt-BR');
}

function localSaleVariantDisplayName(variant) {
  const label = localSaleVariantLabel(variant);
  return [variant.productName, label].filter(Boolean).join(' ');
}

function renderLocalSaleSearchResults(products, term, addExactMatch = false) {
  const allVariants = products.flatMap((product) => (product.variants || []).map((variant) => ({
    ...variant,
    productName: product.name,
  })));
  const normalizedTerm = normalizeLocalSaleCode(term);
  const exactMatches = allVariants.filter((variant) => (
    normalizeLocalSaleCode(variant.sku) === normalizedTerm
    || normalizeLocalSaleCode(variant.gtin) === normalizedTerm
  ));
  localSaleSearchResults = exactMatches.length ? exactMatches : allVariants;

  if (addExactMatch && exactMatches.length === 1) {
    const [variant] = exactMatches;
    const existingQuantity = localSaleItems.find((item) => item.id === variant.id)?.quantity || 0;
    const displayName = localSaleVariantDisplayName(variant);
    if (Number(variant.stock || 0) <= existingQuantity) {
      showToast(`Sem estoque: ${displayName}`, 'warning');
    } else {
      addLocalSaleVariant(variant.id);
      showToast(`Adicionado: ${displayName}`, 'success');
    }
    const searchInput = document.getElementById('local-sale-search');
    searchInput.value = '';
    searchInput.focus();
    renderLocalSaleSearchState('<p class="empty-state empty-state--spacious">Digite pelo menos 2 caracteres para buscar.</p>');
    return;
  }

  if (!localSaleSearchResults.length) {
    renderLocalSaleSearchState('<p class="empty-state empty-state--spacious">Nenhuma variante encontrada.</p>');
    return;
  }
  renderLocalSaleSearchState(localSaleSearchResults.map((variant) => {
    const stock = Number(variant.stock || 0);
    const label = localSaleVariantLabel(variant);
    return `
      <div class="local-sale-result-row">
        <div class="local-sale-result-info"><strong>${escapeHtml(variant.productName)}</strong>${label ? `<span>${escapeHtml(label)}</span>` : ''}${variant.sku || variant.gtin ? `<small>${variant.sku ? `SKU: ${escapeHtml(variant.sku)}` : ''}${variant.sku && variant.gtin ? ' · ' : ''}${variant.gtin ? `Cód.: ${escapeHtml(variant.gtin)}` : ''}</small>` : ''}</div>
        <span class="local-sale-stock">${escapeHtml(stock)} em estoque</span>
        <strong class="local-sale-price">${formatPrice(variant.price)}</strong>
        <button class="btn btn-secondary" type="button" data-add-variant="${escapeAttr(variant.id)}" ${stock <= 0 ? 'disabled' : ''}>${stock <= 0 ? 'Sem estoque' : 'Adicionar'}</button>
      </div>`;
  }).join(''));
  document.querySelectorAll('[data-add-variant]').forEach((button) => {
    button.addEventListener('click', () => addLocalSaleVariant(button.dataset.addVariant));
  });
}

async function searchLocalSaleProducts(term, addExactMatch = false) {
  localSaleSearchController?.abort();
  localSaleSearchController = new AbortController();
  renderLocalSaleSearchState('<div class="local-sale-search-skeleton"><div class="skeleton skeleton-row"></div><div class="skeleton skeleton-row"></div></div>');
  try {
    const response = await apiGet(`/products?page=0&size=20&includeWithoutImage=true&includeOutOfStock=true&q=${encodeURIComponent(term)}`, { signal: localSaleSearchController.signal });
    renderLocalSaleSearchResults(response.content || [], term, addExactMatch);
  } catch (error) {
    if (error.code === 'API_ABORTED') return;
    renderLocalSaleSearchState('<p class="empty-state empty-state--spacious">Não foi possível buscar os produtos. Tente novamente.</p>');
  }
}

function addLocalSaleVariant(variantId) {
  const variant = localSaleSearchResults.find((item) => item.id === variantId);
  if (!variant) return false;
  const existing = localSaleItems.find((item) => item.id === variantId);
  if (existing) {
    if (existing.quantity >= Number(existing.stock)) {
      showToast('A quantidade já atingiu o estoque disponível', 'warning');
      return false;
    }
    existing.quantity += 1;
  } else {
    localSaleItems.push({
      ...variant,
      quantity: 1,
      unitPriceInput: Number(variant.price).toFixed(2).replace('.', ','),
    });
  }
  renderLocalSaleItems();
  return true;
}

function addLocalSaleLooseItem(description, quantity, unitPrice) {
  localSaleLooseItemSequence += 1;
  localSaleItems.push({
    id: 'avulso-' + localSaleLooseItemSequence,
    loose: true,
    description,
    quantity,
    unitPriceInput: unitPrice.toFixed(2).replace('.', ','),
  });
  renderLocalSaleItems();
}

function submitLocalSaleLooseItem(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const descriptionInput = form.querySelector('[data-loose-description]');
  const quantityInput = form.querySelector('[data-loose-quantity]');
  const priceInput = form.querySelector('[data-loose-price]');
  const error = form.querySelector('[data-loose-item-error]');
  const description = descriptionInput.value.trim();
  const quantityValue = quantityInput.value.trim();
  const quantity = Number(quantityValue);
  const unitPrice = parseLocalSaleUnitPrice(priceInput.value);
  const priceError = 'Informe um preço maior que zero, com no máximo 2 casas decimais.';
  let validation;

  if (!description) validation = { message: 'Informe uma descrição.', input: descriptionInput };
  else if (description.length > 100) validation = { message: 'A descrição deve ter no máximo 100 caracteres.', input: descriptionInput };
  else if (!/^\d+$/.test(quantityValue) || quantity < 1) validation = { message: 'Informe uma quantidade inteira maior ou igual a 1.', input: quantityInput };
  else if (!Number.isFinite(unitPrice) || unitPrice <= 0) validation = { message: priceError, input: priceInput };
  else validation = { message: '', input: null };

  error.textContent = validation.message;
  [descriptionInput, quantityInput, priceInput].forEach((input) => input.setAttribute('aria-invalid', 'false'));
  if (validation.message) {
    validation.input.setAttribute('aria-invalid', 'true');
    validation.input.focus();
    return;
  }

  addLocalSaleLooseItem(description, quantity, unitPrice);
  form.reset();
  quantityInput.value = '1';
  form.hidden = true;
  error.textContent = '';
}

function changeLocalSaleQuantity(variantId, delta) {
  const item = localSaleItems.find((entry) => entry.id === variantId);
  if (!item) return;
  item.quantity = item.loose
    ? Math.max(1, item.quantity + delta)
    : Math.max(1, Math.min(Number(item.stock), item.quantity + delta));
  renderLocalSaleItems();
}

function removeLocalSaleItem(variantId) {
  localSaleItems = localSaleItems.filter((item) => item.id !== variantId);
  renderLocalSaleItems();
}

function updateLocalSaleUnitPrice(variantId, value) {
  const item = localSaleItems.find((entry) => entry.id === variantId);
  if (!item) return;
  item.unitPriceInput = value;

  const selectorId = CSS.escape(variantId);
  const input = document.querySelector(`[data-unit-price="${selectorId}"]`);
  const error = document.querySelector(`[data-unit-price-error="${selectorId}"]`);
  const indicator = document.querySelector(`[data-price-changed="${selectorId}"]`);
  const total = document.querySelector(`[data-item-total="${selectorId}"]`);
  const unitPrice = localSaleItemUnitPrice(item);
  const invalid = !Number.isFinite(unitPrice);

  input?.setAttribute('aria-invalid', String(invalid));
  if (error) error.textContent = invalid ? 'Informe um preço maior que zero, com no máximo 2 casas decimais.' : '';
  if (indicator) indicator.hidden = !localSalePriceChanged(item);
  if (total) total.textContent = invalid ? '—' : formatPrice(unitPrice * item.quantity);
  updateLocalSaleSummary();
}

function restoreLocalSaleUnitPrice(variantId) {
  const item = localSaleItems.find((entry) => entry.id === variantId);
  if (!item || item.loose) return;
  item.unitPriceInput = Number(item.price).toFixed(2).replace('.', ',');
  renderLocalSaleItems();
}

function renderLocalSaleItems() {
  const container = document.querySelector('[data-sale-items]');
  if (!localSaleItems.length) {
    container.innerHTML = '<p class="empty-state empty-state--spacious">Busque um produto acima e clique em Adicionar.</p>';
    updateLocalSaleSummary();
    return;
  }
  container.innerHTML = `<div class="local-sale-items-head"><span>Produto</span><span>Quantidade</span><span>Preço</span><span>Total</span><span></span></div>${localSaleItems.map((item) => {
    const label = item.loose ? 'Avulso' : localSaleVariantLabel(item);
    const unitPrice = localSaleItemUnitPrice(item);
    const invalidPrice = !Number.isFinite(unitPrice);
    const changed = localSalePriceChanged(item);
    const priceErrorId = `sale-unit-price-error-${item.id}`;
    return `<div class="local-sale-item-row">
      <div class="local-sale-item-name"><strong>${escapeHtml(item.loose ? item.description : item.productName)}</strong>${label ? `<span class="${item.loose ? 'local-sale-loose-badge' : ''}">${escapeHtml(label)}</span>` : ''}</div>
      <div class="local-sale-quantity"><button type="button" data-quantity-minus="${escapeAttr(item.id)}" aria-label="Diminuir quantidade" ${item.quantity <= 1 ? 'disabled' : ''}>−</button><span>${escapeHtml(item.quantity)}</span><button type="button" data-quantity-plus="${escapeAttr(item.id)}" aria-label="Aumentar quantidade" ${!item.loose && item.quantity >= Number(item.stock) ? 'disabled' : ''}>+</button></div>
      <div class="local-sale-unit-price" data-label="Preço">
        ${item.loose ? '' : `<span class="local-sale-list-price">Tabela: <span>${formatPrice(item.price)}</span></span>`}
        <label for="sale-unit-price-${escapeAttr(item.id)}">Preço (R$)</label>
        <input class="form-control" id="sale-unit-price-${escapeAttr(item.id)}" type="text" inputmode="decimal" value="${escapeAttr(item.unitPriceInput)}" data-unit-price="${escapeAttr(item.id)}" aria-describedby="${escapeAttr(priceErrorId)}" aria-invalid="${invalidPrice}" />
        <span class="local-sale-price-changed" data-price-changed="${escapeAttr(item.id)}" ${changed ? '' : 'hidden'}><span>preço alterado</span><button type="button" data-restore-price="${escapeAttr(item.id)}">Restaurar</button></span>
        <span class="form-error local-sale-price-error" id="${escapeAttr(priceErrorId)}" data-unit-price-error="${escapeAttr(item.id)}">${invalidPrice ? 'Informe um preço maior que zero, com no máximo 2 casas decimais.' : ''}</span>
      </div>
      <strong data-label="Total" data-item-total="${escapeAttr(item.id)}">${invalidPrice ? '—' : formatPrice(unitPrice * item.quantity)}</strong>
      <button class="icon-btn icon-btn-danger" type="button" data-remove-item="${escapeAttr(item.id)}" aria-label="Remover ${escapeAttr(item.loose ? item.description : item.productName)}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 6h18M8 6V4h8v2m2 0l-1 14H7L6 6"/></svg></button>
    </div>`;
  }).join('')}`;
  container.querySelectorAll('[data-quantity-minus]').forEach((button) => button.addEventListener('click', () => changeLocalSaleQuantity(button.dataset.quantityMinus, -1)));
  container.querySelectorAll('[data-quantity-plus]').forEach((button) => button.addEventListener('click', () => changeLocalSaleQuantity(button.dataset.quantityPlus, 1)));
  container.querySelectorAll('[data-remove-item]').forEach((button) => button.addEventListener('click', () => removeLocalSaleItem(button.dataset.removeItem)));
  container.querySelectorAll('[data-unit-price]').forEach((input) => input.addEventListener('input', () => updateLocalSaleUnitPrice(input.dataset.unitPrice, input.value)));
  container.querySelectorAll('[data-restore-price]').forEach((button) => button.addEventListener('click', () => restoreLocalSaleUnitPrice(button.dataset.restorePrice)));
  updateLocalSaleSummary();
}

function updateLocalSaleSummary() {
  const subtotal = localSaleSubtotal();
  const discount = parseLocalSaleDiscount();
  const invalidNumber = Number.isNaN(discount);
  const invalidTotal = !invalidNumber && subtotal > 0 && discount >= subtotal;
  const invalidPrices = localSaleItems.some((item) => !Number.isFinite(localSaleItemUnitPrice(item)));
  const error = document.querySelector('[data-discount-error]');
  error.textContent = invalidTotal ? 'O desconto precisa ser menor que o total dos itens.' : (invalidNumber ? 'Informe um desconto válido.' : '');
  document.getElementById('sale-discount').setAttribute('aria-invalid', String(invalidNumber || invalidTotal));
  document.querySelector('[data-sale-subtotal]').textContent = formatPrice(subtotal);
  document.querySelector('[data-sale-discount-total]').textContent = `− ${formatPrice(Number.isFinite(discount) ? discount : 0)}`;
  document.querySelector('[data-sale-total]').textContent = formatPrice(Math.max(0, subtotal - (Number.isFinite(discount) ? discount : 0)));
  document.querySelector('[data-sale-total-mobile]').textContent = formatPrice(Math.max(0, subtotal - (Number.isFinite(discount) ? discount : 0)));
  document.querySelectorAll('[data-sale-submit], [data-sale-submit-mobile]').forEach((button) => {
    button.disabled = localSaleSubmitting || !localSaleItems.length || !localSalePaymentMethod || invalidNumber || invalidTotal || invalidPrices;
  });
}

function resetLocalSaleForm() {
  localSaleItems = [];
  localSalePaymentMethod = '';
  document.getElementById('sale-customer').value = '';
  document.getElementById('sale-customer-phone').value = '';
  document.getElementById('sale-customer-document').value = '';
  clearLocalSaleBlingCustomer();
  clearLocalSaleCustomerErrors();
  document.getElementById('sale-discount').value = '';
  document.querySelector('[data-store-credit-warning]').hidden = true;
  const looseForm = document.querySelector('[data-loose-item-form]');
  looseForm.reset();
  looseForm.querySelector('[data-loose-quantity]').value = '1';
  looseForm.hidden = true;
  document.querySelectorAll('[data-payment-method]').forEach((button) => button.setAttribute('aria-pressed', 'false'));
  renderLocalSaleItems();
}

async function submitLocalSale() {
  if (localSaleSubmitting) return;
  const invalidPriceInput = document.querySelector('[data-unit-price][aria-invalid="true"]');
  if (invalidPriceInput) {
    showToast('Corrija os preços inválidos antes de registrar a venda.', 'error');
    invalidPriceInput.focus();
    return;
  }
  const discount = parseLocalSaleDiscount();
  const customer = validateLocalSaleCustomer();
  if (!customer) return;
  const paymentLabel = LOCAL_SALE_PAYMENT_OPTIONS.find(([value]) => value === localSalePaymentMethod)?.[1] || '';
  const payload = {
    items: localSaleItems.map((item) => {
      if (item.loose) {
        return { description: item.description, quantity: item.quantity, unitPrice: localSaleItemUnitPrice(item) };
      }
      const payloadItem = { variantId: item.id, quantity: item.quantity };
      if (localSalePriceChanged(item)) payloadItem.unitPrice = localSaleItemUnitPrice(item);
      return payloadItem;
    }),
    paymentMethod: localSalePaymentMethod,
    customerName: customer.customerName,
    customerPhone: customer.customerPhone,
    customerDocument: customer.customerDocument,
  };
  if (selectedBlingContactId) {
    payload.blingContactId = selectedBlingContactId;
    payload.customerPhone = customer.customerPhone || null;
    delete payload.customerDocument;
  }
  if (discount > 0) payload.discountAmount = discount;

  const buttons = document.querySelectorAll('[data-sale-submit], [data-sale-submit-mobile]');
  localSaleSubmitting = true;
  buttons.forEach((button) => { button.disabled = true; button.textContent = 'Registrando...'; });
  try {
    const order = await apiPost('/orders/admin/local-sales', payload);
    const total = Number(order.total);
    resetLocalSaleForm();
    const banner = document.querySelector('[data-sale-success]');
    banner.innerHTML = `<div><strong>Venda registrada: ${formatPrice(total)} em ${escapeHtml(paymentLabel)}</strong><span>Pedido #${escapeHtml(String(order.id).slice(0, 8))} · estoque atualizado · enviando ao Bling</span></div><button class="btn btn-secondary" type="button" data-new-local-sale>Nova venda</button>`;
    banner.hidden = false;
    banner.querySelector('[data-new-local-sale]').addEventListener('click', () => {
      banner.hidden = true;
      document.getElementById('local-sale-search').focus();
    });
    banner.scrollIntoView({ behavior: 'smooth', block: 'start' });
    showToast('Venda registrada com sucesso', 'success');
  } catch (error) {
    showLocalSaleBackendFieldErrors(error);
    const backendMessage = error.status === 400 && typeof error.data?.error === 'string'
      ? error.data.error
      : error.message;
    showToast(backendMessage || 'Não foi possível registrar a venda', 'error');
  } finally {
    localSaleSubmitting = false;
    buttons.forEach((button) => { button.textContent = 'Registrar venda'; });
    updateLocalSaleSummary();
  }
}

function initLocalSalePage() {
  if (!requireAdmin()) return;
  renderLocalSalePayments();
  renderLocalSaleItems();
  const looseForm = document.querySelector('[data-loose-item-form]');
  document.querySelector('[data-toggle-loose-item]').addEventListener('click', () => {
    looseForm.hidden = !looseForm.hidden;
    if (looseForm.hidden) {
      looseForm.querySelector('[data-loose-item-error]').textContent = '';
      looseForm.querySelectorAll('input').forEach((input) => input.setAttribute('aria-invalid', 'false'));
    }
    if (!looseForm.hidden) looseForm.querySelector('[data-loose-description]').focus();
  });
  looseForm.addEventListener('submit', submitLocalSaleLooseItem);
  const searchInput = document.getElementById('local-sale-search');
  const customerNameInput = document.getElementById('sale-customer');
  const customerPhoneInput = document.getElementById('sale-customer-phone');
  const customerDocumentInput = document.getElementById('sale-customer-document');
  const customerBlingSearchInput = document.getElementById('sale-customer-bling-search');
  customerNameInput.addEventListener('input', () => setLocalSaleFieldError('customerName'));
  customerPhoneInput.addEventListener('input', () => {
    customerPhoneInput.value = formatPhone(customerPhoneInput.value);
    setLocalSaleFieldError('customerPhone');
  });
  customerDocumentInput.addEventListener('input', () => {
    customerDocumentInput.value = formatCpf(customerDocumentInput.value);
    setLocalSaleFieldError('customerDocument');
  });
  customerBlingSearchInput.addEventListener('input', () => {
    clearTimeout(localSaleCustomerSearchTimer);
    const term = customerBlingSearchInput.value.trim();
    if (term.length < 3) {
      localSaleCustomerSearchController?.abort();
      renderLocalSaleCustomerSearchState('');
      return;
    }
    localSaleCustomerSearchTimer = setTimeout(() => searchLocalSaleBlingCustomers(term), 400);
  });
  searchInput.addEventListener('input', () => {
    clearTimeout(localSaleSearchTimer);
    const term = searchInput.value.trim();
    if (term.length < 2) {
      localSaleSearchController?.abort();
      renderLocalSaleSearchState('<p class="empty-state empty-state--spacious">Digite pelo menos 2 caracteres para buscar.</p>');
      return;
    }
    localSaleSearchTimer = setTimeout(() => searchLocalSaleProducts(term), 300);
  });
  searchInput.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter') return;
    event.preventDefault();
    clearTimeout(localSaleSearchTimer);
    const term = searchInput.value.trim();
    if (term.length < 2) {
      localSaleSearchController?.abort();
      renderLocalSaleSearchState('<p class="empty-state empty-state--spacious">Digite pelo menos 2 caracteres para buscar.</p>');
      return;
    }
    searchLocalSaleProducts(term, true);
  });
  document.getElementById('sale-discount').addEventListener('input', updateLocalSaleSummary);
  document.querySelector('[data-sale-submit]').addEventListener('click', submitLocalSale);
  document.querySelector('[data-sale-submit-mobile]').addEventListener('click', submitLocalSale);
}

document.addEventListener('DOMContentLoaded', initLocalSalePage);
