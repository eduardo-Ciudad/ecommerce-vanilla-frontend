let recoveryOrders = [];
let recoverySituation = 'PENDING_CONTACT';

const RECOVERY_SITUATIONS = [
  { key: 'PENDING_CONTACT', title: 'Aguardando contato', note: 'Fale com eles primeiro' },
  { key: 'CONTACTED', title: 'Contatados', note: 'Esperando resposta' },
  { key: 'RECOVERED', title: 'Recuperados', note: 'Pagaram depois do contato' },
  { key: 'ALL', title: 'Todos', note: 'No período' },
];

const recoveryDateFormatter = new Intl.DateTimeFormat('pt-BR', {
  timeZone: 'America/Sao_Paulo',
  day: '2-digit',
  month: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

function recoveryFirstName(name) {
  return String(name || 'cliente').trim().split(/\s+/)[0] || 'cliente';
}

function recoveryDate(value) {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '—' : recoveryDateFormatter.format(date);
}

function recoveryPhone(value) {
  const digits = String(value || '').replace(/\D/g, '');
  if (digits.length === 13 && digits.startsWith('55')) {
    return `(${digits.slice(2, 4)}) ${digits.slice(4, 9)}-${digits.slice(9)}`;
  }
  if (digits.length === 11) {
    return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
  }
  return value ? String(value) : 'Sem celular';
}

function recoverySituationLabel(situation) {
  return RECOVERY_SITUATIONS.find((item) => item.key === situation)?.title || String(situation || '—');
}

function recoveryPaymentLabel(method) {
  return String(method || '').toLowerCase() === 'pix' ? 'Pix' : 'Cartão';
}

function renderRecoveryFilters() {
  const container = document.querySelector('[data-recovery-filters]');
  container.innerHTML = RECOVERY_SITUATIONS.map((item) => {
    const count = item.key === 'ALL'
      ? recoveryOrders.length
      : recoveryOrders.filter((order) => order.situation === item.key).length;
    const activeClass = recoverySituation === item.key ? ' is-active' : '';
    return `
      <button class="recovery-filter${activeClass}" type="button" data-recovery-filter="${item.key}">
        <strong>${escapeHtml(count)}</strong>
        <span>${escapeHtml(item.title)}</span>
        <small>${escapeHtml(item.note)}</small>
      </button>
    `;
  }).join('');

  container.querySelectorAll('[data-recovery-filter]').forEach((button) => {
    button.addEventListener('click', () => {
      recoverySituation = button.dataset.recoveryFilter;
      renderRecoveryFilters();
      renderRecoveryOrders();
    });
  });
}

function renderRecoveryItems(items) {
  return (Array.isArray(items) ? items : []).map((item) => `
    <div class="recovery-item">
      <span class="recovery-item-thumb">
        ${item.imageUrl ? `<img src="${escapeAttr(item.imageUrl)}" alt="" loading="lazy" />` : ''}
      </span>
      <span class="recovery-item-name">${escapeHtml(item.productName)} · ${escapeHtml(item.size || '—')}</span>
      <span class="recovery-item-quantity">×${escapeHtml(item.quantity ?? 0)}</span>
    </div>
  `).join('');
}

function renderRecoveryOrder(order) {
  const hasPhone = Boolean(order.whatsappNumber);
  const contact = order.lastContact
    ? `${order.lastContact.channel === 'WHATSAPP' ? 'WhatsApp' : 'E-mail'} em ${recoveryDate(
      order.lastContact.contactedAt,
    )}`
    : 'Nenhum contato ainda';
  const situationClass = String(order.situation || '').toLowerCase().replace('_', '-');
  const attempts = Number(order.attempts || 0);

  return `
    <article class="recovery-card">
      <div class="recovery-card-top">
        <div class="recovery-customer">
          <span class="recovery-avatar">
            ${escapeHtml(recoveryFirstName(order.customerName).charAt(0).toUpperCase())}
          </span>
          <div>
            <strong>${escapeHtml(order.customerName || 'Cliente')}</strong>
            <span>${escapeHtml(recoveryPhone(order.customerPhone))}</span>
            <span>${escapeHtml(order.customerEmail || 'Sem e-mail')}</span>
          </div>
        </div>
        <span class="recovery-situation recovery-situation--${escapeAttr(situationClass)}">
          ${escapeHtml(recoverySituationLabel(order.situation))}
        </span>
      </div>
      <div class="recovery-meta">
        <span>${escapeHtml(recoveryDate(order.createdAt))}</span>
        <span class="recovery-chip">${escapeHtml(recoveryPaymentLabel(order.paymentMethod))}</span>
        ${attempts > 1
          ? `<span class="recovery-chip recovery-chip--orange">
              ${escapeHtml(attempts)} tentativas
            </span>`
          : ''}
      </div>
      <div class="recovery-items">${renderRecoveryItems(order.items)}</div>
      <div class="recovery-last-contact">${escapeHtml(contact)}</div>
      <div class="recovery-card-footer">
        <strong>${escapeHtml(formatPrice(order.total))}</strong>
        <div class="recovery-actions">
          <button
            class="btn recovery-whatsapp-btn"
            type="button"
            data-recovery-whatsapp="${escapeAttr(order.orderId)}"
            ${hasPhone ? '' : 'disabled title="Cliente sem celular"'}
          >Chamar no WhatsApp</button>
          <button
            class="btn recovery-email-btn"
            type="button"
            data-recovery-email="${escapeAttr(order.orderId)}"
          >Enviar e-mail</button>
        </div>
      </div>
    </article>
  `;
}

function renderRecoveryOrders() {
  const container = document.querySelector('[data-recovery-list]');
  const orders = recoverySituation === 'ALL'
    ? recoveryOrders
    : recoveryOrders.filter((order) => order.situation === recoverySituation);

  if (!orders.length) {
    container.innerHTML = '<div class="empty-state">Nenhum pedido nesta situação no período.</div>';
    return;
  }

  container.innerHTML = orders.map(renderRecoveryOrder).join('');
  container.querySelectorAll('[data-recovery-whatsapp]').forEach((button) => {
    button.addEventListener('click', () => openRecoveryWhatsapp(button.dataset.recoveryWhatsapp));
  });
  container.querySelectorAll('[data-recovery-email]').forEach((button) => {
    button.addEventListener('click', () => openRecoveryEmail(button.dataset.recoveryEmail));
  });
}

async function loadRecoveryOrders() {
  const days = document.querySelector('[data-recovery-days]').value;
  const container = document.querySelector('[data-recovery-list]');
  container.innerHTML = '<div class="skeleton skeleton-block-sm"></div>';

  try {
    const data = await apiGet(`/admin/recovery/orders?days=${encodeURIComponent(days)}`);
    recoveryOrders = Array.isArray(data) ? data : [];
    renderRecoveryFilters();
    renderRecoveryOrders();
  } catch (error) {
    recoveryOrders = [];
    renderRecoveryFilters();
    container.innerHTML = '<div class="empty-state">Não foi possível carregar os pedidos.</div>';
    showToast(error.message || 'Erro ao carregar pedidos não pagos', 'error');
  }
}

async function openRecoveryWhatsapp(orderId) {
  const order = recoveryOrders.find((item) => item.orderId === orderId);
  if (!order?.whatsappNumber) return;

  try {
    const template = await apiGet(`/admin/recovery/orders/${encodeURIComponent(orderId)}/template`);
    const content = document.createElement('div');
    content.innerHTML = `
      <p class="recovery-modal-help">
        Revise a mensagem antes de abrir o WhatsApp. O contato será registrado depois que o WhatsApp abrir.
      </p>
      <label class="form-group recovery-modal-field">
        <span>Mensagem</span>
        <textarea class="form-control" rows="9" data-recovery-whatsapp-text></textarea>
      </label>
    `;
    const modal = openModal({
      title: `Mensagem para ${recoveryFirstName(order.customerName)}`,
      content,
      showFooter: false,
    });
    const footer = document.createElement('div');
    footer.className = 'modal-footer';
    footer.innerHTML = `
      <button class="btn btn-ghost" type="button" data-recovery-cancel>Cancelar</button>
      <button class="btn recovery-whatsapp-btn" type="button" data-recovery-open-whatsapp>
        Abrir WhatsApp
      </button>
    `;
    modal.appendChild(footer);
    content.querySelector('[data-recovery-whatsapp-text]').value = template.whatsappText || '';
    footer.querySelector('[data-recovery-cancel]').addEventListener('click', closeModal);
    footer.querySelector('[data-recovery-open-whatsapp]').addEventListener('click', (event) => {
      const text = content.querySelector('[data-recovery-whatsapp-text]').value;
      window.open(
        `https://wa.me/${encodeURIComponent(template.whatsappNumber)}?text=${encodeURIComponent(text)}`,
        '_blank',
        'noopener',
      );
      event.currentTarget.disabled = true;
      registerRecoveryWhatsapp(orderId, event.currentTarget);
    });
  } catch (error) {
    showToast(error.message || 'Não foi possível preparar a mensagem', 'error');
  }
}

async function registerRecoveryWhatsapp(orderId, button) {
  try {
    await apiPost(
      `/admin/recovery/orders/${encodeURIComponent(orderId)}/contacts`,
      { channel: 'WHATSAPP' },
    );
    closeModal();
    showToast('Contato registrado', 'success');
    await loadRecoveryOrders();
  } catch (error) {
    button.disabled = false;
    showToast(error.message || 'Não foi possível registrar o contato', 'error');
  }
}

async function openRecoveryEmail(orderId) {
  const order = recoveryOrders.find((item) => item.orderId === orderId);
  if (!order) return;

  try {
    const template = await apiGet(`/admin/recovery/orders/${encodeURIComponent(orderId)}/template`);
    const content = document.createElement('div');
    content.innerHTML = `
      <p class="recovery-modal-recipient">
        Para <strong>${escapeHtml(template.emailTo || order.customerEmail || '—')}</strong>
      </p>
      <label class="form-group recovery-modal-field">
        <span>Assunto</span>
        <input class="form-control" type="text" data-recovery-email-subject />
      </label>
      <label class="form-group recovery-modal-field">
        <span>Mensagem</span>
        <textarea class="form-control" rows="11" data-recovery-email-body></textarea>
      </label>
    `;
    const modal = openModal({
      title: `E-mail para ${recoveryFirstName(order.customerName)}`,
      content,
      showFooter: false,
    });
    const footer = document.createElement('div');
    footer.className = 'modal-footer';
    footer.innerHTML = `
      <button class="btn btn-ghost" type="button" data-recovery-cancel>Cancelar</button>
      <button class="btn btn-primary" type="button" data-recovery-send-email>
        Enviar e-mail
      </button>
    `;
    modal.appendChild(footer);
    content.querySelector('[data-recovery-email-subject]').value = template.emailSubject || '';
    content.querySelector('[data-recovery-email-body]').value = template.emailBody || '';
    footer.querySelector('[data-recovery-cancel]').addEventListener('click', closeModal);
    footer.querySelector('[data-recovery-send-email]').addEventListener('click', () => (
      sendRecoveryEmail(orderId, content, footer)
    ));
  } catch (error) {
    showToast(error.message || 'Não foi possível preparar o e-mail', 'error');
  }
}

async function sendRecoveryEmail(orderId, content, footer) {
  const button = footer.querySelector('[data-recovery-send-email]');
  button.disabled = true;
  try {
    await apiPost(`/admin/recovery/orders/${encodeURIComponent(orderId)}/email`, {
      subject: content.querySelector('[data-recovery-email-subject]').value,
      body: content.querySelector('[data-recovery-email-body]').value,
    });
    closeModal();
    showToast('E-mail enviado', 'success');
    await loadRecoveryOrders();
  } catch (error) {
    showToast(error.message || 'Não foi possível enviar o e-mail', 'error');
    button.disabled = false;
  }
}

async function initRecoveryPage() {
  if (!requireAdmin()) return;
  document.querySelector('[data-recovery-days]').addEventListener('change', loadRecoveryOrders);
  await loadRecoveryOrders();
}

document.addEventListener('DOMContentLoaded', initRecoveryPage);
