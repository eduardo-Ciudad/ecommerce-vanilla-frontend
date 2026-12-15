let adminOrders = [];
const orderPageSize = 20;
const orderFilters = {
  status: 'ALL',
  channel: 'ALL',
  query: '',
  blingFailed: false,
  page: 1,
};
let orderSearchTimer;
let activeOrderId = null;

function orderShortId(id) {
  return String(id || '').slice(0, 8);
}

function orderDate(value, withTime = true) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  if (withTime) return date.toLocaleString('pt-BR');
  const day = date.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
  const time = date.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  return `${day} · ${time}`;
}

function normalizeOrderText(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase('pt-BR');
}

function formatPhone(digits) {
  const value = String(digits || '');
  if (value.length === 11) return `(${value.slice(0, 2)}) ${value.slice(2, 7)}-${value.slice(7)}`;
  if (value.length === 10) return `(${value.slice(0, 2)}) ${value.slice(2, 6)}-${value.slice(6)}`;
  return value;
}

function formatDocument(digits) {
  const value = String(digits || '');
  if (value.length === 11) return `${value.slice(0, 3)}.${value.slice(3, 6)}.${value.slice(6, 9)}-${value.slice(9)}`;
  if (value.length === 14) return `${value.slice(0, 2)}.${value.slice(2, 5)}.${value.slice(5, 8)}/${value.slice(8, 12)}-${value.slice(12)}`;
  return value;
}

function providerLabel(provider) {
  return {
    INFINITEPAY: 'InfinitePay',
    MERCADO_PAGO: 'Mercado Pago',
  }[provider] || '';
}

function whatsappUrl(phone) {
  const digits = String(phone || '').replace(/\D/g, '');
  return [10, 11].includes(digits.length) ? `https://wa.me/55${digits}` : null;
}

function renderPaymentMethod(order, includeProvider = false) {
  const method = order.paymentMethod ? paymentMethodLabel(order.paymentMethod) : '—';
  const provider = includeProvider ? providerLabel(order.payment?.provider) : '';
  const installments = Number(order.payment?.installments) > 1
    ? `${order.payment.installments}x`
    : '';
  return [method, provider, installments].filter(Boolean).map(escapeHtml).join(' · ');
}

function renderAdminCustomer(order) {
  if (order.channel === 'LOCAL') {
    return order.customerName
      ? escapeHtml(order.customerName)
      : '<span class="admin-customer-anonymous">Venda anônima</span>';
  }
  return order.recipientName ? escapeHtml(order.recipientName) : '—';
}

function paymentStatusText(order) {
  if (order.channel === 'LOCAL') {
    return '<span class="admin-payment-status admin-payment-status--approved">Pago</span>';
  }
  if (order.status === 'CANCELLED' && order.paymentStatus !== 'approved') {
    return '<span class="admin-payment-status admin-payment-status--muted">Não pago</span>';
  }
  if (!order.paymentStatus) {
    return '<span class="admin-payment-status admin-payment-status--muted">Não iniciado</span>';
  }

  const status = order.paymentStatus;
  const tone = status === 'approved'
    ? 'approved'
    : ['rejected', 'cancelled'].includes(status)
      ? 'rejected'
      : 'waiting';
  const label = PAYMENT_STATUS_LABELS[status] || status;
  return `<span class="admin-payment-status admin-payment-status--${tone}">${escapeHtml(label)}</span>`;
}

function renderAdminPayment(order) {
  const method = renderPaymentMethod(order);
  return `<div class="admin-payment-cell"><span class="admin-payment-method">${method}</span>${paymentStatusText(order)}</div>`;
}

function canResendOrderToBling(order) {
  return order.bling?.status === 'FAILED'
    || (order.bling?.status == null && ['PAID', 'SHIPPED', 'DELIVERED'].includes(order.status));
}

function renderBlingResendButton(order) {
  if (!canResendOrderToBling(order)) return '';
  return `<button class="btn btn-ghost btn-sm bling-resend-btn" type="button" data-bling-resend="${escapeAttr(order.id)}">Reenviar</button>`;
}

function renderBlingIndicator(order) {
  if (order.bling?.status === 'FAILED') {
    return `<div class="admin-bling-cell"><span class="admin-bling-indicator admin-bling-indicator--failed">● Falhou</span>${renderBlingResendButton(order)}</div>`;
  }
  if (order.bling?.status === 'SENT') {
    return '<div class="admin-bling-cell"><span class="admin-bling-indicator admin-bling-indicator--sent">● Enviado</span></div>';
  }
  if (['PENDING', 'CANCELLED'].includes(order.status)) {
    return '<span class="admin-bling-indicator admin-bling-indicator--none">—</span>';
  }
  return `<div class="admin-bling-cell"><span class="admin-bling-indicator admin-bling-indicator--none">—</span>${renderBlingResendButton(order)}</div>`;
}

function formatAdminOrderAddress(order, multiline = false) {
  if (order.channel === 'LOCAL' || !order.recipientStreet) return '—';
  const complement = order.recipientComplement
    ? `, ${escapeHtml(order.recipientComplement)}`
    : '';
  const street = `${escapeHtml(order.recipientStreet)}, ${escapeHtml(order.recipientNumber)}${complement} — ${escapeHtml(order.recipientNeighborhood)}`;
  const city = `${escapeHtml(order.recipientCity)}/${escapeHtml(order.recipientState)} — CEP ${escapeHtml(order.recipientCep)}`;
  return multiline ? `${street}<br>${city}` : `${street}, ${city}`;
}

function addressPlainText(order) {
  const street = order.recipientStreet
    && `${order.recipientStreet}, ${order.recipientNumber}${order.recipientComplement ? `, ${order.recipientComplement}` : ''} — ${order.recipientNeighborhood}`;
  const city = `${order.recipientCity}/${order.recipientState} — CEP ${order.recipientCep}`;
  return [street, city].filter(Boolean).join('\n');
}

function formatAdminOrderShipping(order, includePrice = true) {
  if (order.channel === 'LOCAL' || !order.shippingMethod) return '—';
  const description = `${escapeHtml(order.shippingMethod)} (até ${escapeHtml(applyHandlingDays(order.shippingDeadlineDays))} dias)`;
  return includePrice ? `${description} — ${formatPrice(order.shippingPrice)}` : description;
}

function renderCustomerContact(order, includeEmail = true) {
  const phone = order.customer?.phone;
  const email = order.customer?.email;
  const customerDocument = order.customer?.document;
  const phoneDigits = phone ? String(phone).replace(/\D/g, '') : '';
  const phoneLink = whatsappUrl(phone);
  const emailHref = email ? `mailto:${encodeURIComponent(email)}` : '';

  if (!phoneDigits && (!includeEmail || !email) && !customerDocument) return '';

  return `
    <div class="admin-order-contact">
      ${phoneDigits ? `<div class="admin-order-contact-row"><span>Celular</span><div><strong>${escapeHtml(formatPhone(phoneDigits))}</strong>${phoneLink ? `<a class="btn btn-ghost btn-sm" href="${escapeAttr(phoneLink)}" target="_blank" rel="noopener noreferrer">Abrir WhatsApp</a>` : ''}</div></div>` : ''}
      ${includeEmail && email ? `<div class="admin-order-contact-row"><span>E-mail</span><a class="admin-order-contact-link" href="${escapeAttr(emailHref)}">${escapeHtml(email)}</a></div>` : ''}
      ${customerDocument ? `<div class="admin-order-contact-row"><span>CPF/CNPJ</span><div><strong>${escapeHtml(formatDocument(customerDocument))}</strong><button type="button" class="icon-btn" data-copy-document="${escapeAttr(customerDocument)}" aria-label="Copiar CPF" title="Copiar CPF"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 01-2-2V4a2 2 0 012-2h9a2 2 0 012 2v1"/></svg></button></div></div>` : ''}
    </div>
  `;
}

function renderOrderItemsList(items = []) {
  return items.map((item) => {
    const loose = item.variantId == null;
    const productName = item.productName || item.description || 'Diversos';
    const variant = loose ? '' : variantDescription(item);
    const sku = item.sku || (loose ? 'DIVERSOS' : '');
    const codes = [
      sku ? `SKU: ${escapeHtml(sku)}` : '',
      item.gtin ? `EAN: ${escapeHtml(item.gtin)}` : '',
    ].filter(Boolean);
    const subtotal = Number(item.quantity) * Number(item.unitPrice);
    const hasDifferentListPrice = item.listUnitPrice != null
      && Math.round(Number(item.listUnitPrice) * 100) !== Math.round(Number(item.unitPrice) * 100);
    const unitPrice = hasDifferentListPrice
      ? `${formatPrice(item.unitPrice)} <span class="admin-order-detail-list-price">(tabela ${formatPrice(item.listUnitPrice)})</span>`
      : formatPrice(item.unitPrice);

    return `
      <div class="admin-order-detail-item">
        <div class="admin-order-detail-item-info">
          <span class="admin-order-detail-item-name">${escapeHtml(productName)}</span>
          ${variant ? `<span class="admin-order-detail-item-variant">${escapeHtml(variant)}</span>` : ''}
          ${codes.length ? `<span class="admin-order-detail-item-codes">${codes.join(' · ')}</span>` : ''}
        </div>
        <div class="admin-order-detail-item-price">
          <span>${escapeHtml(item.quantity)}x ${unitPrice}</span>
          <strong>${formatPrice(subtotal)}</strong>
        </div>
      </div>
    `;
  }).join('');
}

function renderBlingDetails(bling, order) {
  if (!bling) return '';
  const synced = bling.syncedAt ? orderDate(bling.syncedAt) : '';
  return `
    <section class="admin-order-detail-section admin-order-detail-bling">
      <div class="admin-order-detail-section-heading">
        <h4 class="admin-order-detail-section-title">Bling</h4>
        ${order ? renderBlingResendButton(order) : ''}
      </div>
      <dl class="admin-order-detail-data">
        <div><dt>Status</dt><dd>${renderBlingStatusBadge(bling)}</dd></div>
        ${bling.blingOrderId != null ? `<div><dt>Pedido no Bling</dt><dd>#${escapeHtml(bling.blingOrderId)}</dd></div>` : ''}
        <div><dt>Tentativas</dt><dd>${escapeHtml(bling.attempts ?? 0)}</dd></div>
        ${synced ? `<div><dt>Data de envio</dt><dd>${escapeHtml(synced)}</dd></div>` : ''}
        ${bling.error ? `<div><dt>Erro</dt><dd>${escapeHtml(bling.error)}</dd></div>` : ''}
      </dl>
    </section>
  `;
}

function renderOrderDetailsContent(order) {
  const itemCount = (order.items || []).reduce((sum, item) => sum + Number(item.quantity), 0);
  const subtotal = (order.items || []).reduce(
    (sum, item) => sum + Number(item.quantity) * Number(item.unitPrice),
    0
  );
  const discount = Number(order.discountAmount);
  const local = order.channel === 'LOCAL';
  const itemLabel = itemCount === 1 ? 'Item' : 'Itens';
  const paymentMethod = order.paymentMethod
    ? escapeHtml(paymentMethodLabel(order.paymentMethod))
    : '—';
  const paymentBadge = renderPaymentMethod(order, true);

  return `
    <div class="admin-order-detail-top">
      <div>
        <div class="admin-order-detail-title-row">
          <strong>Pedido #${escapeHtml(orderShortId(order.id))}</strong>
          <button type="button" class="icon-btn" data-copy-order-detail-id aria-label="Copiar ID completo" title="Copiar ID completo">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 01-2-2V4a2 2 0 012-2h9a2 2 0 012 2v1"/></svg>
          </button>
        </div>
        <span class="admin-order-detail-date">${escapeHtml(orderDate(order.createdAt))} · ${local ? 'Balcão' : 'Site'}</span>
      </div>
      <div class="admin-order-detail-badges">
        <span class="badge ${escapeAttr(ADMIN_ORDER_STATUS_BADGE_CLASS[order.status] || '')}">${escapeHtml(ADMIN_ORDER_STATUS_LABELS[order.status] || order.status)}</span>
        <span class="badge badge-channel-site">${paymentBadge}</span>
        ${order.bling?.blingOrderId != null ? `<span class="badge badge-channel-site">Bling #${escapeHtml(order.bling.blingOrderId)}</span>` : ''}
      </div>
    </div>

    <section class="admin-order-status-box">
      <div><h4 class="admin-order-detail-section-title">Status do pedido</h4><p>Atualize o andamento desta venda</p></div>
      <div class="admin-order-status-actions">
        <select class="form-control" data-drawer-status>${Object.entries(ADMIN_ORDER_STATUS_LABELS).map(([value, label]) => `<option value="${escapeAttr(value)}"${value === order.status ? ' selected' : ''}>${escapeHtml(label)}</option>`).join('')}</select>
        <button class="btn btn-primary" type="button" data-save-order-status>Salvar</button>
      </div>
    </section>

    <section class="admin-order-detail-section admin-order-detail-items">
      <h4 class="admin-order-detail-section-title">${itemLabel} (${itemCount})</h4>
      <div class="admin-order-detail-item-list">${renderOrderItemsList(order.items || [])}</div>
    </section>

    <div class="admin-order-detail-grid">
      <section class="admin-order-detail-section">
        <h4 class="admin-order-detail-section-title">Resumo</h4>
        <dl class="admin-order-detail-receipt">
          <div><dt>Subtotal dos itens</dt><dd>${formatPrice(subtotal)}</dd></div>
          ${discount > 0 ? `<div><dt>Desconto${order.couponCode ? ` (${escapeHtml(order.couponCode)})` : ''}</dt><dd>− ${formatPrice(discount)}</dd></div>` : ''}
          ${local ? '' : `<div><dt>Frete <span>${formatAdminOrderShipping(order, false)}</span></dt><dd>${formatPrice(order.shippingPrice)}</dd></div>`}
          <div class="admin-order-detail-total"><dt>Total</dt><dd>${formatPrice(order.total)}</dd></div>
        </dl>
      </section>
      <section class="admin-order-detail-section">
        <h4 class="admin-order-detail-section-title">${local ? 'Venda no balcão' : 'Cliente e entrega'}</h4>
        <div class="admin-order-detail-delivery">
          <div><span>${local ? 'Cliente' : 'Destinatário'}</span><strong>${renderAdminCustomer(order)}</strong></div>
          ${local
            ? `${renderCustomerContact(order, false)}<div><span>Forma de pagamento</span><strong>${paymentMethod}</strong></div>`
            : `${renderCustomerContact(order)}<div><span>Endereço</span><p>${formatAdminOrderAddress(order, true)}</p><button type="button" class="btn btn-ghost btn-sm" data-copy-address>Copiar endereço</button></div>`}
        </div>
      </section>
    </div>
    ${renderBlingDetails(order.bling, order)}
  `;
}

async function copyOrderId(orderId) {
  try {
    await navigator.clipboard.writeText(orderId);
    showToast('ID copiado!', 'success');
  } catch {
    showToast('Não foi possível copiar o ID', 'error');
  }
}

async function copyOrderAddress(order) {
  try {
    await navigator.clipboard.writeText(addressPlainText(order));
    showToast('Endereço copiado!', 'success');
  } catch {
    showToast('Não foi possível copiar o endereço', 'error');
  }
}

async function copyOrderDocument(documentValue) {
  try {
    await navigator.clipboard.writeText(documentValue);
    showToast('CPF/CNPJ copiado!', 'success');
  } catch {
    showToast('Não foi possível copiar o CPF/CNPJ', 'error');
  }
}

function filteredAdminOrders() {
  const rawQuery = String(orderFilters.query || '').trim();
  const query = normalizeOrderText(rawQuery);
  const digitQuery = rawQuery.replace(/\D/g, '');
  const isNumericQuery = /^[\d\s.\-\/()+]+$/.test(rawQuery) && digitQuery.length >= 3;
  return adminOrders.filter((order) => {
    const haystack = normalizeOrderText(`${order.id} ${orderShortId(order.id)} ${order.customerName || ''} ${order.recipientName || ''}`);
    const contactDigits = [order.customer?.document, order.customer?.phone]
      .map((value) => String(value || '').replace(/\D/g, ''));
    const matchesContact = isNumericQuery
      && contactDigits.some((value) => value.includes(digitQuery));
    const matchesStatus = orderFilters.status === 'ALL' || order.status === orderFilters.status;
    const matchesChannel = orderFilters.channel === 'ALL'
      || (orderFilters.channel === 'SITE' ? order.channel !== 'LOCAL' : order.channel === 'LOCAL');
    return matchesStatus
      && matchesChannel
      && (!query || haystack.includes(query) || matchesContact)
      && (!orderFilters.blingFailed || order.bling?.status === 'FAILED');
  });
}

function renderStatusFilters() {
  const container = document.querySelector('[data-order-status-filters]');
  const selectedStatus = orderFilters.status;
  orderFilters.status = 'ALL';
  const visible = filteredAdminOrders();
  orderFilters.status = selectedStatus;
  const statuses = [['ALL', 'Todos'], ...Object.entries(ADMIN_ORDER_STATUS_LABELS)];

  container.innerHTML = statuses.map(([value, label]) => {
    const count = value === 'ALL' ? visible.length : visible.filter((order) => order.status === value).length;
    return `<button type="button" class="admin-order-status-pill${orderFilters.status === value ? ' is-active' : ''}" data-order-status="${escapeAttr(value)}" aria-pressed="${orderFilters.status === value}">${escapeHtml(label)} <span>${count}</span></button>`;
  }).join('');

  container.querySelectorAll('[data-order-status]').forEach((button) => {
    button.addEventListener('click', () => {
      orderFilters.status = button.dataset.orderStatus;
      orderFilters.page = 1;
      renderOrdersView();
    });
  });
}

function renderAdminOrdersTable(orders) {
  const tbody = document.querySelector('[data-admin-orders-tbody]');
  const empty = document.querySelector('[data-order-empty]');
  if (!orders.length) {
    tbody.innerHTML = '';
    empty.hidden = false;
    empty.innerHTML = '<p>Nenhum pedido encontrado com esses filtros.</p><button class="btn btn-ghost" type="button" data-clear-order-filters>Limpar filtros</button>';
    empty.querySelector('button').addEventListener('click', clearOrderFilters);
    return;
  }

  empty.hidden = true;
  tbody.innerHTML = orders.map((order) => {
    const itemCount = (order.items || []).reduce((sum, item) => sum + Number(item.quantity), 0);
    const itemLabel = itemCount === 1 ? 'item' : 'itens';
    return `
      <tr class="admin-order-row" tabindex="0" data-view-order="${escapeAttr(order.id)}">
        <td><div class="admin-order-id">#${escapeHtml(orderShortId(order.id))}</div><small>${escapeHtml(orderDate(order.createdAt, false))}</small></td>
        <td><strong>${renderAdminCustomer(order)}</strong><small>${order.channel === 'LOCAL' ? 'Balcão' : `Site · ${escapeHtml(order.shippingMethod || 'Entrega')}`}</small></td>
        <td><span class="badge ${escapeAttr(ADMIN_ORDER_STATUS_BADGE_CLASS[order.status] || '')}">${escapeHtml(ADMIN_ORDER_STATUS_LABELS[order.status] || order.status)}</span></td>
        <td>${renderAdminPayment(order)}</td>
        <td>${renderBlingIndicator(order)}</td>
        <td class="admin-order-total"><strong>${formatPrice(order.total)}</strong><small>${escapeHtml(itemCount)} ${itemLabel}</small></td>
        <td><button class="icon-btn admin-order-chevron" type="button" data-view-order-button="${escapeAttr(order.id)}" aria-label="Ver pedido ${escapeAttr(orderShortId(order.id))}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="m9 18 6-6-6-6"/></svg></button></td>
      </tr>
    `;
  }).join('');

  tbody.querySelectorAll('[data-view-order]').forEach((row) => {
    const open = () => openOrderDrawer(row.dataset.viewOrder);
    row.addEventListener('click', (event) => {
      if (!event.target.closest('[data-bling-resend]')) open();
    });
    row.addEventListener('keydown', (event) => {
      if ((event.key === 'Enter' || event.key === ' ') && !event.target.closest('button')) {
        event.preventDefault();
        open();
      }
    });
  });
  tbody.querySelectorAll('[data-bling-resend]').forEach((button) => {
    button.addEventListener('click', (event) => {
      event.stopPropagation();
      resendOrderToBling(button);
    });
  });
  tbody.querySelectorAll('[data-view-order-button]').forEach((button) => {
    button.addEventListener('click', (event) => {
      event.stopPropagation();
      openOrderDrawer(button.dataset.viewOrderButton);
    });
  });
}

function renderOrdersView() {
  renderStatusFilters();
  const filtered = filteredAdminOrders();
  const totalPages = Math.max(1, Math.ceil(filtered.length / orderPageSize));
  orderFilters.page = Math.min(orderFilters.page, totalPages);
  const start = (orderFilters.page - 1) * orderPageSize;
  renderAdminOrdersTable(filtered.slice(start, start + orderPageSize));
  const label = filtered.length
    ? `Mostrando ${start + 1}–${Math.min(start + orderPageSize, filtered.length)} de ${filtered.length} pedidos`
    : 'Mostrando 0–0 de 0 pedidos';
  document.querySelector('[data-order-pagination-label]').textContent = label;
  document.querySelector('[data-order-prev]').disabled = orderFilters.page <= 1;
  document.querySelector('[data-order-next]').disabled = orderFilters.page >= totalPages;
  const failed = adminOrders.filter((order) => order.bling?.status === 'FAILED').length;
  const blingButton = document.querySelector('[data-order-bling-filter]');
  blingButton.hidden = failed === 0;
  blingButton.textContent = `Bling com falha · ${failed}`;
  blingButton.classList.toggle('is-active', orderFilters.blingFailed);
  blingButton.setAttribute('aria-pressed', String(orderFilters.blingFailed));
}

function clearOrderFilters() {
  orderFilters.status = 'ALL';
  orderFilters.channel = 'ALL';
  orderFilters.query = '';
  orderFilters.blingFailed = false;
  orderFilters.page = 1;
  document.querySelector('[data-order-search]').value = '';
  document.querySelector('[data-order-channel]').value = 'ALL';
  renderOrdersView();
}

function openOrderDrawer(orderId) {
  const order = adminOrders.find((item) => item.id === orderId);
  if (!order) return;
  activeOrderId = orderId;
  let drawer = document.querySelector('[data-order-drawer]');
  if (!drawer) {
    drawer = document.createElement('div');
    drawer.className = 'admin-order-drawer-layer';
    drawer.dataset.orderDrawer = '';
    drawer.innerHTML = '<div class="admin-order-drawer-overlay" data-close-order-drawer></div><aside class="admin-order-drawer" role="dialog" aria-modal="true" aria-labelledby="admin-order-drawer-title"><div class="admin-order-drawer-head"><h2 id="admin-order-drawer-title">Detalhes do pedido</h2><button type="button" class="icon-btn" data-close-order-drawer aria-label="Fechar detalhes"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="m6 6 12 12M18 6 6 18"/></svg></button></div><div class="admin-order-drawer-content" data-order-drawer-content></div></aside>';
    document.body.appendChild(drawer);
    drawer.querySelectorAll('[data-close-order-drawer]').forEach((button) => button.addEventListener('click', closeOrderDrawer));
  }
  drawer.querySelector('[data-order-drawer-content]').innerHTML = renderOrderDetailsContent(order);
  drawer.classList.add('is-open');
  document.body.classList.add('admin-order-drawer-open');
  const content = drawer.querySelector('[data-order-drawer-content]');
  content.querySelector('[data-copy-order-detail-id]').addEventListener('click', () => copyOrderId(order.id));
  content.querySelectorAll('[data-copy-document]').forEach((button) => {
    button.addEventListener('click', () => copyOrderDocument(button.dataset.copyDocument));
  });
  const addressButton = content.querySelector('[data-copy-address]');
  if (addressButton) addressButton.addEventListener('click', () => copyOrderAddress(order));
  const resend = content.querySelector('[data-bling-resend]');
  if (resend) resend.addEventListener('click', (event) => { event.stopPropagation(); resendOrderToBling(resend); });
  content.querySelector('[data-save-order-status]').addEventListener('click', () => saveOrderStatus(order, content));
  requestAnimationFrame(() => drawer.querySelector('.admin-order-drawer-head button').focus());
}

function closeOrderDrawer() {
  const drawer = document.querySelector('[data-order-drawer]');
  if (!drawer) return;
  drawer.classList.remove('is-open');
  document.body.classList.remove('admin-order-drawer-open');
  const row = document.querySelector(`[data-view-order="${CSS.escape(activeOrderId || '')}"]`);
  if (row) row.focus();
  activeOrderId = null;
}

async function saveOrderStatus(order, content) {
  const button = content.querySelector('[data-save-order-status]');
  const status = content.querySelector('[data-drawer-status]').value;
  const original = button.textContent;
  button.disabled = true;
  button.innerHTML = '<span class="spinner"></span>';
  try {
    const updated = await apiPut(`/orders/${encodeURIComponent(order.id)}/status`, status);
    const nextOrder = updated && updated.id ? updated : { ...order, status };
    adminOrders = adminOrders.map((item) => item.id === order.id
      ? { ...item, ...nextOrder, status: nextOrder.status || status }
      : item);
    showToast('Status do pedido atualizado com sucesso', 'success');
    renderOrdersView();
    openOrderDrawer(order.id);
  } catch (error) {
    showToast(error.message || 'Não foi possível atualizar o status', 'error');
    button.disabled = false;
    button.textContent = original;
  }
}

async function resendOrderToBling(button) {
  const orderId = button.dataset.blingResend;
  button.disabled = true;
  button.innerHTML = '<span class="spinner"></span>';
  try {
    const updated = await apiPost(`/orders/admin/${encodeURIComponent(orderId)}/bling/resend`);
    adminOrders = adminOrders.map((order) => order.id === updated.id ? updated : order);
    renderOrdersView();
    if (activeOrderId === updated.id) openOrderDrawer(updated.id);
    const success = updated.bling?.status === 'SENT';
    showToast(success ? 'Pedido enviado ao Bling' : `Falha ao enviar ao Bling: ${updated.bling?.error || 'Erro desconhecido'}`, success ? 'success' : 'error');
  } catch (error) {
    showToast(error.message || 'Não foi possível reenviar o pedido ao Bling', 'error');
    button.disabled = false;
    button.textContent = 'Reenviar';
  }
}

function initOrderFilters() {
  document.querySelector('[data-order-search]').addEventListener('input', (event) => {
    clearTimeout(orderSearchTimer);
    orderSearchTimer = setTimeout(() => {
      orderFilters.query = event.target.value.trim();
      orderFilters.page = 1;
      renderOrdersView();
    }, 250);
  });
  document.querySelector('[data-order-channel]').addEventListener('change', (event) => {
    orderFilters.channel = event.target.value;
    orderFilters.page = 1;
    renderOrdersView();
  });
  document.querySelector('[data-order-bling-filter]').addEventListener('click', () => {
    orderFilters.blingFailed = !orderFilters.blingFailed;
    orderFilters.page = 1;
    renderOrdersView();
  });
  document.querySelector('[data-order-prev]').addEventListener('click', () => {
    orderFilters.page -= 1;
    renderOrdersView();
  });
  document.querySelector('[data-order-next]').addEventListener('click', () => {
    orderFilters.page += 1;
    renderOrdersView();
  });
  document.addEventListener('keydown', (event) => {
    const drawer = document.querySelector('[data-order-drawer].is-open');
    if (!drawer) return;
    if (event.key === 'Escape') closeOrderDrawer();
    if (event.key === 'Tab') {
      const focusable = [...drawer.querySelectorAll('button, select, input, [tabindex]:not([tabindex="-1"])')]
        .filter((item) => !item.disabled);
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }
  });
}

async function loadAdminOrders() {
  const tbody = document.querySelector('[data-admin-orders-tbody]');
  try {
    const response = await apiGet('/orders/admin?page=0&size=1000&sort=createdAt,desc');
    adminOrders = response.content || [];
    renderOrdersView();
  } catch (error) {
    tbody.innerHTML = '<tr><td colspan="7"><div class="empty-state">Não foi possível carregar os pedidos.</div></td></tr>';
    showToast(error.message || 'Erro ao carregar pedidos', 'error');
  }
}

async function initAdminOrdersPage() {
  if (!requireAdmin()) return;
  initOrderFilters();
  await loadAdminOrders();
}

document.addEventListener('DOMContentLoaded', initAdminOrdersPage);
