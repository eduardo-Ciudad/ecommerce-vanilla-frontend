let couponsCache = [];

function formatCouponPercent(percent) {
  return `${Number(percent).toLocaleString('pt-BR', { maximumFractionDigits: 2 })}%`;
}

function formatCouponDate(date) {
  return new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(new Date(date));
}

function dateInSaoPaulo(date) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
  }).format(new Date(date));
}

function todayInSaoPaulo() {
  return dateInSaoPaulo(new Date());
}

function couponPayload(coupon = {}, overrides = {}) {
  return {
    code: coupon.code || '',
    discountPercent: Number(coupon.discountPercent),
    active: Boolean(coupon.active),
    firstPurchaseOnly: Boolean(coupon.firstPurchaseOnly),
    listed: Boolean(coupon.listed),
    userId: coupon.userId || null,
    maxUses: coupon.maxUses == null ? null : Number(coupon.maxUses),
    maxUsesPerUser: coupon.maxUsesPerUser == null ? null : Number(coupon.maxUsesPerUser),
    expiresOn: coupon.expiresAt ? dateInSaoPaulo(coupon.expiresAt) : null,
    ...overrides,
  };
}

function setCouponFieldError(input, message) {
  const group = input.closest('.form-group');
  group.classList.toggle('has-error', Boolean(message));
  group.querySelector('.form-error').textContent = message || '';
}

function validateCouponForm(form) {
  const code = form.code.value.trim().toUpperCase();
  const rawDiscount = form.discountPercent.value.trim();
  const discountPercent = Number(rawDiscount.replace(',', '.'));
  const rawMaxUses = form.maxUses.value.trim();
  const rawMaxUsesPerUser = form.maxUsesPerUser.value.trim();
  const expiresOn = form.expiresOn.value || null;
  let valid = true;

  form.querySelectorAll('.form-group').forEach((group) => {
    group.classList.remove('has-error');
    const error = group.querySelector('.form-error');
    if (error) error.textContent = '';
  });

  if (!/^[A-Za-z0-9_-]{3,50}$/.test(code)) {
    setCouponFieldError(form.code, 'Use de 3 a 50 caracteres: letras, números, _ ou -');
    valid = false;
  }
  if (!rawDiscount || !Number.isFinite(discountPercent) || discountPercent < 1 || discountPercent > 90) {
    setCouponFieldError(form.discountPercent, 'Informe um desconto entre 1 e 90');
    valid = false;
  } else if (!/^\d+(?:[.,]\d{1,2})?$/.test(rawDiscount)) {
    setCouponFieldError(form.discountPercent, 'Use no máximo 2 casas decimais');
    valid = false;
  }

  const validatePositiveInteger = (input, raw, label) => {
    if (raw && (!/^\d+$/.test(raw) || Number(raw) < 1)) {
      setCouponFieldError(input, `${label} deve ser um inteiro maior ou igual a 1`);
      valid = false;
    }
  };
  validatePositiveInteger(form.maxUses, rawMaxUses, 'O limite total de usos');
  validatePositiveInteger(form.maxUsesPerUser, rawMaxUsesPerUser, 'Os usos por cliente');
  if (expiresOn && expiresOn < todayInSaoPaulo()) {
    setCouponFieldError(form.expiresOn, 'Escolha hoje ou uma data futura');
    valid = false;
  }

  if (!valid) return null;
  return {
    code,
    discountPercent,
    firstPurchaseOnly: form.firstPurchaseOnly.checked,
    listed: form.listed ? form.listed.checked : false,
    maxUses: rawMaxUses ? Number(rawMaxUses) : null,
    maxUsesPerUser: rawMaxUsesPerUser ? Number(rawMaxUsesPerUser) : null,
    expiresOn,
  };
}

function visibleCoupons() {
  const showPersonal = document.querySelector('[data-show-personal-coupons]').checked;
  return couponsCache.filter((coupon) => showPersonal || !coupon.userId);
}

function renderCouponRules(coupon) {
  const rules = [];
  if (coupon.listed) rules.push('No site');
  if (coupon.firstPurchaseOnly) rules.push('1ª compra');
  if (coupon.userId) rules.push('Pessoal');
  if (coupon.maxUsesPerUser != null) {
    rules.push(`${escapeHtml(coupon.maxUsesPerUser)} por cliente`);
  }
  return rules.length
    ? rules.map((rule) => `<span class="badge">${rule}</span>`).join(' ')
    : '—';
}

function renderCouponValidity(coupon) {
  if (!coupon.expiresAt) return 'Sem validade';
  if (new Date(coupon.expiresAt).getTime() < Date.now()) {
    return '<span class="badge badge-cancelled">Expirado</span>';
  }
  return `até ${escapeHtml(formatCouponDate(coupon.expiresAt))}`;
}

function renderCouponsTable() {
  const tbody = document.querySelector('[data-coupons-tbody]');
  const coupons = visibleCoupons();
  const subtitle = document.querySelector('[data-coupons-subtitle]');
  subtitle.textContent = `${coupons.length} cupom${coupons.length === 1 ? '' : 'ns'} `
    + `visível${coupons.length === 1 ? '' : 'is'}`;

  if (!coupons.length) {
    const message = couponsCache.length
      ? 'Só há cupons pessoais. Marque \'Mostrar cupons pessoais\' para ver.'
      : 'Nenhum cupom cadastrado ainda.';
    tbody.innerHTML = `<tr><td colspan="8"><div class="empty-state">${message}</div></td></tr>`;
    return;
  }

  tbody.innerHTML = coupons.map((coupon) => {
    const id = escapeAttr(coupon.id);
    const maxUses = coupon.maxUses == null ? '' : ` / ${escapeHtml(coupon.maxUses)}`;
    return `
      <tr>
        <td><strong>${escapeHtml(coupon.code)}</strong></td>
        <td>${escapeHtml(formatCouponPercent(coupon.discountPercent))}</td>
        <td>${renderCouponRules(coupon)}</td>
        <td>${renderCouponValidity(coupon)}</td>
        <td>${escapeHtml(coupon.usesCount ?? 0)}${maxUses}</td>
        <td>
          <span class="badge ${coupon.active ? 'badge-paid' : 'badge-cancelled'}">
            ${coupon.active ? 'Ativo' : 'Inativo'}
          </span>
        </td>
        <td>${escapeHtml(formatCouponDate(coupon.createdAt))}</td>
        <td>
          <div class="admin-table-actions">
            <button class="btn btn-ghost btn-sm" type="button" data-edit-coupon="${id}">Editar</button>
            <button class="btn btn-ghost btn-sm" type="button" data-toggle-coupon="${id}">
              ${coupon.active ? 'Desativar' : 'Reativar'}
            </button>
          </div>
        </td>
      </tr>
    `;
  }).join('');

  tbody.querySelectorAll('[data-edit-coupon]').forEach((button) => {
    button.addEventListener('click', () => openCouponModal(button.dataset.editCoupon));
  });
  tbody.querySelectorAll('[data-toggle-coupon]').forEach((button) => {
    button.addEventListener('click', () => toggleCoupon(button.dataset.toggleCoupon, button));
  });
}

function couponFormContent(coupon) {
  const content = document.createElement('form');
  content.addEventListener('submit', (event) => event.preventDefault());
  const expiresOn = coupon?.expiresAt ? dateInSaoPaulo(coupon.expiresAt) : '';
  content.innerHTML = `
    <div class="form-group">
      <label for="coupon-code">Código</label>
      <input class="form-control" id="coupon-code" name="code" type="text" maxlength="50"
        value="${escapeAttr(coupon?.code || '')}" required />
      <p class="form-error"></p>
    </div>
    <div class="form-group">
      <label for="coupon-discount">Desconto %</label>
      <input class="form-control" id="coupon-discount" name="discountPercent" type="number" min="1" max="90" step="0.01"
        value="${coupon ? escapeAttr(coupon.discountPercent) : ''}" required />
      <p class="form-error"></p>
    </div>
    <div class="form-group">
      <label>
        <input name="firstPurchaseOnly" type="checkbox" ${coupon?.firstPurchaseOnly ? 'checked' : ''} />
        Só na primeira compra
      </label>
      <p class="form-error"></p>
    </div>
    ${!coupon?.userId ? `
      <div class="form-group">
        <label>
          <input name="listed" type="checkbox" ${coupon?.listed ? 'checked' : ''} />
          Mostrar no site
        </label>
        <small>Aparece em Cupons disponíveis no checkout e nos banners do site, quando for de primeira compra</small>
        <p class="form-error"></p>
      </div>
    ` : ''}
    <div class="form-group">
      <label for="coupon-max-uses">Limite total de usos</label>
      <input class="form-control" id="coupon-max-uses" name="maxUses" type="number" min="1" step="1"
        value="${coupon?.maxUses != null ? escapeAttr(coupon.maxUses) : ''}" />
      <small>Deixe vazio para ilimitado</small>
      <p class="form-error"></p>
    </div>
    <div class="form-group">
      <label for="coupon-max-uses-per-user">Usos por cliente</label>
      <input class="form-control" id="coupon-max-uses-per-user" name="maxUsesPerUser" type="number" min="1" step="1"
        value="${coupon?.maxUsesPerUser != null ? escapeAttr(coupon.maxUsesPerUser) : ''}" />
      <small>1 = cada cliente usa uma vez</small>
      <p class="form-error"></p>
    </div>
    <div class="form-group">
      <label for="coupon-expires-on">Válido até</label>
      <input class="form-control" id="coupon-expires-on" name="expiresOn" type="date" min="${todayInSaoPaulo()}"
        value="${escapeAttr(expiresOn)}" />
      <small>Vale até 23:59 do dia escolhido</small>
      <p class="form-error"></p>
    </div>
    ${coupon?.userId ? '<p class="admin-note">Cupom pessoal de um cliente</p>' : ''}
    ${coupon ? `
      <div class="form-group coupon-active-field">
        <label><input name="active" type="checkbox" ${coupon.active ? 'checked' : ''} /> Ativo</label>
        <p class="form-error"></p>
      </div>
    ` : ''}
  `;
  content.code.addEventListener('input', () => {
    content.code.value = content.code.value.toUpperCase();
  });
  return content;
}

function openCouponModal(id = null) {
  const coupon = id ? couponsCache.find((item) => String(item.id) === String(id)) : null;
  if (id && !coupon) return;
  const form = couponFormContent(coupon);
  const modal = openModal({
    title: coupon ? 'Editar Cupom' : 'Novo Cupom',
    content: form,
    confirmLabel: coupon ? 'Salvar' : 'Criar',
    onConfirm: async () => {
      const values = validateCouponForm(form);
      if (!values) return;
      const confirmButton = modal.querySelector('[data-action="confirm"]');
      confirmButton.disabled = true;
      try {
        if (coupon) {
          await apiPut(`/coupons/${encodeURIComponent(coupon.id)}`, couponPayload(coupon, {
            ...values,
            active: form.active.checked,
          }));
          showToast('Cupom atualizado com sucesso', 'success');
        } else {
          await apiPost('/coupons', {
            ...couponPayload({}, { active: true }),
            ...values,
            userId: null,
          });
          showToast('Cupom criado com sucesso', 'success');
        }
        closeModal();
        await loadCoupons();
      } catch (error) {
        showToast(error.message || 'Não foi possível salvar o cupom', 'error');
      } finally {
        if (document.body.contains(confirmButton)) confirmButton.disabled = false;
      }
    },
  });
}

function confirmDeactivateCoupon(coupon, triggerButton) {
  const modal = openModal({
    title: 'Desativar cupom',
    content: `<p>O cupom <strong>${escapeHtml(coupon.code)}</strong> deixará de funcionar no checkout. `
      + 'Pedidos já feitos não são afetados.</p>',
    confirmLabel: 'Desativar',
    onConfirm: async () => {
      const confirmButton = modal.querySelector('[data-action="confirm"]');
      confirmButton.disabled = true;
      triggerButton.disabled = true;
      try {
        await apiDelete(`/coupons/${encodeURIComponent(coupon.id)}`);
        closeModal();
        showToast('Cupom desativado com sucesso', 'success');
        await loadCoupons();
      } catch (error) {
        showToast(error.message || 'Não foi possível desativar o cupom', 'error');
      } finally {
        if (document.body.contains(confirmButton)) confirmButton.disabled = false;
        if (document.body.contains(triggerButton)) triggerButton.disabled = false;
      }
    },
  });
}

async function toggleCoupon(id, button) {
  const coupon = couponsCache.find((item) => String(item.id) === String(id));
  if (!coupon) return;
  if (coupon.active) {
    confirmDeactivateCoupon(coupon, button);
    return;
  }
  button.disabled = true;
  try {
    await apiPut(`/coupons/${encodeURIComponent(coupon.id)}`, couponPayload(coupon, {
      active: true,
      listed: coupon.userId ? false : Boolean(coupon.listed),
    }));
    showToast('Cupom reativado com sucesso', 'success');
    await loadCoupons();
  } catch (error) {
    showToast(error.message || 'Não foi possível reativar o cupom', 'error');
  } finally {
    if (document.body.contains(button)) button.disabled = false;
  }
}

async function loadCoupons() {
  const newButton = document.querySelector('[data-new-coupon-btn]');
  newButton.disabled = true;
  document.querySelectorAll('[data-coupons-tbody] button').forEach((button) => {
    button.disabled = true;
  });
  try {
    const response = await apiGet('/coupons?page=0&size=100');
    couponsCache = response.content;
    renderCouponsTable();
  } catch (error) {
    document.querySelector('[data-coupons-tbody]').innerHTML = '<tr><td colspan="8">'
      + '<div class="empty-state">Não foi possível carregar os cupons.</div></td></tr>';
    showToast(error.message || 'Erro ao carregar cupons', 'error');
  } finally {
    newButton.disabled = false;
  }
}

async function initCouponsPage() {
  if (!requireAdmin()) return;
  document.querySelector('[data-new-coupon-btn]').addEventListener('click', () => openCouponModal());
  document.querySelector('[data-show-personal-coupons]').addEventListener('change', renderCouponsTable);
  await loadCoupons();
}

document.addEventListener('DOMContentLoaded', initCouponsPage);
