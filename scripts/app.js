// Estado global de la app
let appData = {
  currentSection: 'dashboard',
  darkMode: localStorage.getItem('darkMode') === 'enabled',
  showInactive: false,
  customerPage: 1,
  customerPageSize: 5,
  pendingPage: 1,
  pendingPageSize: 5,
};

// ---------- Utilidades UI ----------
function applyDarkMode(isDark){
  appData.darkMode = !!isDark;
  document.documentElement.classList.toggle('dark-mode', appData.darkMode);
  localStorage.setItem('darkMode', appData.darkMode ? 'enabled' : 'disabled');
  updateDarkModeIcons(appData.darkMode);
}

// ===================== CLIENTES =====================
// Abrir modal de edición con datos
function openEditCustomerModal(id){
  const modal = document.getElementById('editCustomerModal');
  const form = document.getElementById('editCustomerForm');
  if (!modal || !form){ showToast('Modal de edición de cliente no disponible', 'danger'); return; }
  window.DataStore.getCustomers().then(customers => {
    const c = customers.find(x => (x._id || x.id) == id);
    if (!c){ showToast('Cliente no encontrado', 'danger'); return; }
    document.getElementById('editCustomerId').value = c._id || c.id;
    document.getElementById('editCustomerName').value = c.name || '';
    document.getElementById('editCustomerPhone').value = c.phone || '';
    const emailEl = document.getElementById('editCustomerEmail'); if (emailEl) emailEl.value = c.email || '';
    const addrEl = document.getElementById('editCustomerAddress'); if (addrEl) addrEl.value = c.address || '';
    const stEl = document.getElementById('editCustomerStatus'); if (stEl) stEl.value = c.status || 'active';
    modal.classList.add('active');
  }).catch(err => { console.error('openEditCustomerModal', err); showToast('No se pudo abrir el editor', 'danger'); });
}

// Guardar cambios de cliente desde el modal
async function saveEditedCustomer(e){
  try {
    e.preventDefault();
    const id = document.getElementById('editCustomerId').value;
    const name = document.getElementById('editCustomerName').value.trim();
    const phone = document.getElementById('editCustomerPhone').value.trim();
    const emailEl = document.getElementById('editCustomerEmail');
    const addressEl = document.getElementById('editCustomerAddress');
    const statusEl = document.getElementById('editCustomerStatus');
    if (!name){ showToast('El nombre es obligatorio', 'danger'); return; }
    const updates = { name, phone };
    if (emailEl) updates.email = emailEl.value.trim();
    if (addressEl) updates.address = addressEl.value.trim();
    if (statusEl) updates.status = statusEl.value;
    await window.DataStore.updateCustomer(id, updates);
    document.getElementById('editCustomerModal').classList.remove('active');
    await renderCustomers();
    showToast('Cliente actualizado');
  } catch(err){ console.error('saveEditedCustomer', err); showToast('No se pudo actualizar el cliente', 'danger'); }
}

// Bloquear/Desbloquear cliente
async function toggleCustomerStatus(id){
  try {
    const customers = await window.DataStore.getCustomers();
    const c = customers.find(x => (x._id || x.id) == id);
    if (!c) { showToast('Cliente no encontrado', 'danger'); return; }
    const next = c.status === 'active' ? 'inactive' : 'active';
    await window.DataStore.setCustomerStatus(id, next);
    await renderCustomers();
    showToast(next === 'active' ? 'Cliente desbloqueado' : 'Cliente bloqueado');
  } catch(err){ console.error('toggleCustomerStatus', err); showToast('No se pudo cambiar el estado', 'danger'); }
}

// Flujo de eliminación (conservando o eliminando pagos)
async function deleteCustomerFlow(id){
  try {
    const alsoPayments = await showConfirm({
      title: 'Pagos asociados',
      message: '¿Eliminar también los pagos asociados? Si cancelas, se conservarán con etiqueta "Cliente eliminado".',
      okText: 'Eliminar pagos',
      cancelText: 'Conservar pagos',
      variant: 'warning',
      icon: 'fas fa-money-bill-wave'
    });
    await confirmAction({
      title: 'Eliminar cliente',
      message: '¿Eliminar este cliente? Esta acción no se puede deshacer.',
      okText: 'Eliminar',
      cancelText: 'Cancelar',
      variant: 'danger',
      icon: 'fas fa-trash',
      loadingText: 'Eliminando...',
      async onConfirm(){
        if (alsoPayments && typeof window.DataStore.deletePaymentsByCustomer === 'function') {
          await window.DataStore.deletePaymentsByCustomer(id);
        } else if (typeof window.DataStore.orphanPaymentsByCustomer === 'function') {
          await window.DataStore.orphanPaymentsByCustomer(id);
        }
        await window.DataStore.deleteCustomer(id);
        await renderCustomers();
        if (typeof window.populatePaymentClientsSelect === 'function') await window.populatePaymentClientsSelect();
        await renderPendingPayments();
        await renderPayments();
        await updateStats();
        showToast('Cliente eliminado');
      }
    });
  } catch(err){ console.error('deleteCustomerFlow', err); showToast('No se pudo eliminar el cliente', 'danger'); }
}

// Render de clientes con menú de acciones
async function renderCustomers(){
  const tbody = document.getElementById('customersTableBody');
  if (!tbody) return;
  try {
    const customers = await window.DataStore.getCustomers();
    const filtered = appData.showInactive ? customers : customers.filter(c => (c.status || 'active') === 'active');
    const total = filtered.length;
    const size = appData.customerPageSize || 5;
    const totalPages = Math.max(1, Math.ceil(total / size));
    if (appData.customerPage > totalPages) appData.customerPage = totalPages;
    const start = (appData.customerPage - 1) * size;
    const pageItems = filtered.slice(start, start + size);
    const rows = pageItems.map(c => `
      <tr>
        <td><span class="cell-name" data-id="${c._id || c.id}">${c.name}</span></td>
        <td><span class="cell-phone" data-id="${c._id || c.id}">${c.phone || ''}</span></td>
        <td><span class="table-status ${c.status === 'active' ? 'status-active' : 'status-inactive'}">${c.status === 'active' ? 'Activo' : 'Inactivo'}</span></td>
        <td>
          <div class="action-menu">
            <button class="action-btn action-menu-toggle" data-id="${c._id || c.id}" title="Más acciones" aria-haspopup="true" aria-expanded="false">
              <i class="fas fa-ellipsis-h"></i>
            </button>
            <div class="action-menu-list" role="menu">
              <button class="action-menu-item menu-edit" data-id="${c._id || c.id}" role="menuitem"><i class="fas fa-edit"></i> Editar</button>
              <div class="action-menu-sep" role="separator"></div>
              <button class="action-menu-item menu-delete" data-id="${c._id || c.id}" role="menuitem"><i class="fas fa-trash"></i> Eliminar</button>
              <div class="action-menu-sep" role="separator"></div>
              <button class="action-menu-item menu-toggle" data-id="${c._id || c.id}" role="menuitem">
                <i class="fas ${c.status === 'active' ? 'fa-user-slash' : 'fa-user-check'}"></i> ${c.status === 'active' ? 'Bloquear' : 'Desbloquear'}
              </button>
            </div>
          </div>
        </td>
      </tr>
    `).join('');
    tbody.innerHTML = rows || '<tr><td colspan="4" style="text-align:center;color:var(--gray)">Sin clientes</td></tr>';

    // Toggle de menús
    tbody.querySelectorAll('.action-menu-toggle').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const wrap = btn.parentElement;
        const menu = wrap.querySelector('.action-menu-list');
        const isOpen = menu.classList.contains('open');
        tbody.querySelectorAll('.action-menu-list.open').forEach(m => m.classList.remove('open'));
        tbody.querySelectorAll('.action-menu-toggle[aria-expanded="true"]').forEach(b => b.setAttribute('aria-expanded','false'));
        if (!isOpen){ menu.classList.add('open'); btn.setAttribute('aria-expanded','true'); }
      });
    });
    document.addEventListener('click', function onDocClick(){
      tbody.querySelectorAll('.action-menu-list.open').forEach(m => m.classList.remove('open'));
      tbody.querySelectorAll('.action-menu-toggle[aria-expanded="true"]').forEach(b => b.setAttribute('aria-expanded','false'));
    }, { once: true });

    // Acciones
    tbody.querySelectorAll('.menu-edit').forEach(btn => { btn.addEventListener('click', (e) => { e.stopPropagation(); openEditCustomerModal(btn.getAttribute('data-id')); }); });
    tbody.querySelectorAll('.menu-delete').forEach(btn => { btn.addEventListener('click', async (e) => { e.stopPropagation(); await deleteCustomerFlow(btn.getAttribute('data-id')); }); });
    tbody.querySelectorAll('.menu-toggle').forEach(btn => { btn.addEventListener('click', async (e) => { e.stopPropagation(); await toggleCustomerStatus(btn.getAttribute('data-id')); }); });

    // Paginación UI (si existen controles externos)
    const info = document.getElementById('customerPageInfo'); if (info) info.textContent = `Pág. ${appData.customerPage} de ${totalPages}`;
    const prevBtn = document.getElementById('customerPrevPage');
    const nextBtn = document.getElementById('customerNextPage');
    if (prevBtn) prevBtn.disabled = appData.customerPage <= 1;
    if (nextBtn) nextBtn.disabled = appData.customerPage >= totalPages;
  } catch(err){ console.error('renderCustomers', err); const tbody = document.getElementById('customersTableBody'); if (tbody) tbody.innerHTML = '<tr><td colspan="4"><div class="component-error"><i class="fas fa-exclamation-triangle"></i> No se pudieron cargar los clientes</div></td></tr>'; }
}

// showToast ya definido arriba

// ---------- Bootstrap ----------
document.addEventListener('DOMContentLoaded', async function(){
  if (window.DataStore && typeof window.DataStore.init === 'function'){
    try { await window.DataStore.init(); } catch(e){ console.error('Error iniciando DataStore', e); }
  }
  loadComponents();
  initDarkMode();
});

// ---------- Confirmaciones ----------
function showConfirm({ title, message, okText = 'Aceptar', cancelText = 'Cancelar', variant = 'warning', icon = 'fas fa-exclamation-circle' }){
  return new Promise(resolve => {
    const modal = document.getElementById('confirmModal');
    if (!modal){ resolve(window.confirm(message)); return; }
    const titleEl = document.getElementById('confirmTitle');
    const msgEl = document.getElementById('confirmMessage');
    const okBtn = document.getElementById('confirmOkBtn');
    const cancelBtn = document.getElementById('confirmCancelBtn');
    const closeBtn = modal.querySelector('.close-modal');
    const modalContent = modal.querySelector('.confirm-modal');
    const iconEl = document.getElementById('confirmIcon');
    titleEl.textContent = title || 'Confirmar';
    msgEl.textContent = message || '';
    okBtn.disabled = false; cancelBtn.disabled = false;
    okBtn.innerHTML = okText; cancelBtn.textContent = cancelText;
    if (modalContent){ modalContent.classList.remove('warning','danger','info','success'); modalContent.classList.add(variant); }
    if (iconEl){ iconEl.className = icon; }
    function cleanup(result){
      okBtn.removeEventListener('click', onOk);
      cancelBtn.removeEventListener('click', onCancel);
      if (closeBtn) closeBtn.removeEventListener('click', onCancel);
      modal.removeEventListener('click', onBackdrop);
      modal.classList.remove('active');
      resolve(result);
    }
    function onOk(){ cleanup(true); }
    function onCancel(){ cleanup(false); }
    function onBackdrop(e){ if (e.target === modal) cleanup(false); }
    function stopEv(e){ e.stopPropagation(); }
    okBtn.addEventListener('click', onOk);
    cancelBtn.addEventListener('click', onCancel);
    okBtn.addEventListener('click', stopEv);
    cancelBtn.addEventListener('click', stopEv);
    if (closeBtn) closeBtn.addEventListener('click', onCancel);
    modal.addEventListener('click', onBackdrop);
    modal.classList.add('active');
  });
}
function confirmAction({ title, message, okText = 'Aceptar', cancelText = 'Cancelar', variant = 'warning', icon = 'fas fa-exclamation-circle', loadingText = 'Procesando...', onConfirm }){
  return new Promise(resolve => {
    const modal = document.getElementById('confirmModal');
    if (!modal){ resolve(false); return; }
    const titleEl = document.getElementById('confirmTitle');
    const msgEl = document.getElementById('confirmMessage');
    const okBtn = document.getElementById('confirmOkBtn');
    const cancelBtn = document.getElementById('confirmCancelBtn');
    const closeBtn = modal.querySelector('.close-modal');
    const modalContent = modal.querySelector('.confirm-modal');
    const iconEl = document.getElementById('confirmIcon');
    titleEl.textContent = title || 'Confirmar';
    msgEl.textContent = message || '';
    okBtn.disabled = false; cancelBtn.disabled = false;
    okBtn.innerHTML = okText; cancelBtn.textContent = cancelText;
    if (modalContent){ modalContent.classList.remove('warning','danger','info','success'); modalContent.classList.add(variant); }
    if (iconEl){ iconEl.className = icon; }
    let loading = false;
    function setLoading(state){
      loading = state;
      okBtn.disabled = state; cancelBtn.disabled = state;
      okBtn.innerHTML = state ? `<span class="btn-spinner"></span>${loadingText}` : okText;
    }
    function cleanup(result){
      okBtn.removeEventListener('click', onOk);
      cancelBtn.removeEventListener('click', onCancel);
      if (closeBtn) closeBtn.removeEventListener('click', onCancel);
      modal.removeEventListener('click', onBackdrop);
      modal.classList.remove('active');
      resolve(result);
    }
    async function onOk(){
      if (typeof onConfirm === 'function'){
        try { setLoading(true); await onConfirm(); cleanup(true); }
        catch(err){ console.error('confirmAction error', err); setLoading(false); }
      } else { cleanup(true); }
    }
    function onCancel(){ if (!loading) cleanup(false); }
    function onBackdrop(e){ if (e.target === modal && !loading) cleanup(false); }
    function stopEv(e){ e.stopPropagation(); }
    okBtn.addEventListener('click', onOk);
    cancelBtn.addEventListener('click', onCancel);
    okBtn.addEventListener('click', stopEv);
    cancelBtn.addEventListener('click', stopEv);
    if (closeBtn) closeBtn.addEventListener('click', onCancel);
    modal.addEventListener('click', onBackdrop);
    modal.classList.add('active');
  });
}

// ---------- Carga de componentes / navegación ----------
async function loadComponents(){
  try {
    const contentContainer = document.getElementById('content-container');
    if (contentContainer) contentContainer.innerHTML = '<div class="loading">Cargando aplicación...</div>';
    await Promise.all([
      loadComponent('header', 'header-container', setupDarkModeToggle),
      loadComponent('navigation', 'navigation-container', setupNavigation),
      loadComponent('modals', 'modals-container', setupModals)
    ]);
    await showSection('dashboard');
  } catch (err){
    console.error('Error al cargar componentes', err);
  }
}
function loadComponent(componentName, containerId, callback){
  return new Promise((resolve, reject) => {
    const container = document.getElementById(containerId);
    if (!container){ return reject(new Error(`Contenedor ${containerId} no encontrado`)); }
    fetch(`components/${componentName}.html`).then(r => { if (!r.ok) throw new Error(`${r.status}`); return r.text(); })
      .then(html => { container.innerHTML = html; if (callback) try{ callback(); }catch(e){ console.error(e); } resolve(); })
      .catch(e => { console.error(`Error cargando componente ${componentName}`, e); reject(e); });
  });
}
function setupNavigation(){
  document.querySelectorAll('.nav-item').forEach(item => {
    item.addEventListener('click', e => { e.preventDefault(); const target = item.getAttribute('data-target'); if (target) showSection(target); });
  });
}
async function showSection(sectionName){
  document.querySelectorAll('.nav-item').forEach(i => i.classList.remove('active'));
  const activeItem = document.querySelector(`.nav-item[data-target="${sectionName}"]`); if (activeItem) activeItem.classList.add('active');
  const contentContainer = document.getElementById('content-container'); if (contentContainer) contentContainer.innerHTML = '<div class="loading">Cargando...</div>';
  await loadSection(sectionName);
  appData.currentSection = sectionName;
  window.scrollTo(0,0);
}
async function loadSection(sectionName){
  const contentContainer = document.getElementById('content-container');
  if (!contentContainer) throw new Error('Contenedor no encontrado');
  const res = await fetch(`components/${sectionName}.html`);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const html = await res.text();
  contentContainer.innerHTML = html;
  const section = contentContainer.querySelector('.content-section'); if (section) section.classList.add('active');
  setupSectionEvents(sectionName);
  if (sectionName === 'dashboard') updateStats();
}
function setupSectionEvents(sectionName){
  switch(sectionName){
    case 'payments':
      renderPendingPayments();
      renderPayments();
      setupPaymentEvents();
      break;
    case 'customers':
      renderCustomers && renderCustomers();
      setupCustomerEvents();
      break;
    case 'alerts':
      setupAlerts();
      updateDashboardNotifications();
      break;
    case 'notifications':
      setupNotificationEvents();
      break;
    case 'settings':
      setupSettingsEvents();
      break;
  }
}

// ---------- Eventos por sección ----------
function setupPaymentEvents(){
  const openPaymentBtn = document.getElementById('openPaymentModal');
  if (openPaymentBtn){
    openPaymentBtn.addEventListener('click', async function(){
      if (typeof window.populatePaymentClientsSelect === 'function') await window.populatePaymentClientsSelect();
      document.getElementById('paymentModal').classList.add('active');
    });
  }
  document.querySelectorAll('.btn-approve').forEach(btn => {
    btn.addEventListener('click', function(){ approvePayment(this.getAttribute('data-payment-id')); });
  });
  const pendingSizeSel = document.getElementById('pendingPageSize');
  if (pendingSizeSel){ pendingSizeSel.value = String(appData.pendingPageSize); pendingSizeSel.addEventListener('change', () => { appData.pendingPageSize = parseInt(pendingSizeSel.value,10)||5; appData.pendingPage = 1; renderPendingPayments(); }); }
  const pPrev = document.getElementById('pendingPrevPage'); const pNext = document.getElementById('pendingNextPage');
  if (pPrev) pPrev.addEventListener('click', () => { if (appData.pendingPage>1){ appData.pendingPage--; renderPendingPayments(); } });
  if (pNext) pNext.addEventListener('click', () => { appData.pendingPage++; renderPendingPayments(); });
}
function setupCustomerEvents(){
  const openCustomerBtn = document.getElementById('openCustomerModal');
  if (openCustomerBtn){ openCustomerBtn.addEventListener('click', () => document.getElementById('customerModal').classList.add('active')); }
}
function setupNotificationEvents(){ /* placeholder */ }
function setupSettingsEvents(){
  const darkModeSwitch = document.getElementById('darkModeSwitch');
  if (darkModeSwitch){ darkModeSwitch.checked = appData.darkMode; darkModeSwitch.onchange = null; darkModeSwitch.addEventListener('change', toggleDarkMode); }
}
function setupModals(){
  document.querySelectorAll('.close-modal').forEach(btn => { btn.addEventListener('click', function(){ const id = this.getAttribute('data-modal'); document.getElementById(id).classList.remove('active'); }); });
  document.querySelectorAll('.modal').forEach(modal => { modal.addEventListener('click', function(e){ if (e.target === this) this.classList.remove('active'); }); });
  const paymentForm = document.getElementById('paymentForm');
  if (paymentForm){
    try { if (typeof window.populatePaymentClientsSelect === 'function') window.populatePaymentClientsSelect(); } catch(err){ console.error('populatePaymentClientsSelect', err); }
    paymentForm.addEventListener('submit', e => { e.preventDefault(); addNewPayment(); });
  }
  const customerForm = document.getElementById('customerForm');
  if (customerForm){ customerForm.addEventListener('submit', e => { e.preventDefault(); addNewCustomer(); }); }
  const editCustomerForm = document.getElementById('editCustomerForm');
  if (editCustomerForm){ editCustomerForm.addEventListener('submit', saveEditedCustomer); }
}

// ---------- Dark mode ----------
function setupDarkModeToggle(){
  const darkModeSwitch = document.getElementById('darkModeSwitch');
  const themeToggle = document.getElementById('themeToggle');
  if (darkModeSwitch){ darkModeSwitch.checked = appData.darkMode; darkModeSwitch.onchange = null; darkModeSwitch.addEventListener('change', toggleDarkMode); }
  if (themeToggle){
    themeToggle.onclick = null;
    themeToggle.addEventListener('click', function(){ const next = !appData.darkMode; const sw = document.getElementById('darkModeSwitch'); if (sw) sw.checked = next; applyDarkMode(next); });
    updateDarkModeIcons(appData.darkMode);
  }
}
function initDarkMode(){ applyDarkMode(appData.darkMode); }
function toggleDarkMode(){ const sw = document.getElementById('darkModeSwitch'); const isDark = sw ? sw.checked : !appData.darkMode; applyDarkMode(isDark); }
function updateDarkModeIcons(isDark){ const themeToggle = document.getElementById('themeToggle'); if (themeToggle){ themeToggle.innerHTML = isDark ? '<i class="fas fa-sun"></i>' : '<i class="fas fa-moon"></i>'; themeToggle.setAttribute('aria-label', isDark ? 'Activar modo claro' : 'Activar modo oscuro'); themeToggle.title = isDark ? 'Modo claro' : 'Modo oscuro'; } }

// ---------- Pagos ----------
async function approvePayment(paymentId){
  try {
    const updated = await window.DataStore.updatePaymentStatus(paymentId, 'paid');
    if (updated){ await renderPayments(); await renderPendingPayments(); updateStats(); }
    else { console.warn('No se encontró el pago a aprobar'); }
  } catch(e){ console.error('Error aprobando pago', e); }
}

// Configuración de Alertas (persistida) y utilidades de fechas
function endOfMonth(d){ return new Date(d.getFullYear(), d.getMonth() + 1, 0); }
function formatDateHuman(d){ const opts = { day:'numeric', month:'long', year:'numeric' }; return d.toLocaleDateString('es-ES', opts); }
const ALERTS_SETTINGS_KEY = 'collection-system:alerts-settings:v1';
function getAlertSettings(){ const raw = localStorage.getItem(ALERTS_SETTINGS_KEY); const def = { primaryDay: 15, useEom: true, graceDays: 3 }; try { return { ...def, ...(raw ? JSON.parse(raw) : {}) }; } catch { return def; } }
function saveAlertSettings(s){ localStorage.setItem(ALERTS_SETTINGS_KEY, JSON.stringify(s)); }
function getControllingDueDate(today){ const { primaryDay, useEom } = getAlertSettings(); const y=today.getFullYear(), m=today.getMonth(), d=today.getDate(); if (d <= primaryDay) return new Date(y,m,primaryDay); return useEom ? endOfMonth(today) : new Date(y,m+1,primaryDay); }
function getNextDueDatesConfig(today){ const { primaryDay, useEom } = getAlertSettings(); const y=today.getFullYear(), m=today.getMonth(), d=today.getDate(); const nextPrimary = new Date(y, d<=primaryDay? m : m+1, primaryDay); const nextEom = useEom ? endOfMonth(today) : null; return { nextPrimary, nextEom }; }

async function normalizePaymentStatuses(){
  try {
    const payments = await window.DataStore.getPayments();
    const today = new Date();
    const { graceDays } = getAlertSettings();
    const controlling = getControllingDueDate(today);
    const toOverdue = [];
    payments.forEach(p => {
      if (p.status === 'pending'){
        const diffDays = Math.max(0, Math.ceil((today - controlling) / (1000*60*60*24)));
        if (diffDays > graceDays) toOverdue.push(p._id || p.id);
      }
    });
    if (toOverdue.length){ await Promise.all(toOverdue.map(id => window.DataStore.updatePaymentStatus(id, 'overdue'))); }
  } catch(e){ console.warn('normalizePaymentStatuses error', e); }
}

function updateDashboardNotifications(){
  try {
    const today = new Date();
    const s = getAlertSettings();
    const { nextPrimary, nextEom } = getNextDueDatesConfig(today);
    const items = document.querySelectorAll('#dashboard .notification-item');
    if (items && items.length >= 2){
      const firstDateEl = items[0].querySelector('.notification-date');
      if (firstDateEl) firstDateEl.textContent = `Próxima ejecución: ${formatDateHuman(nextPrimary)} (día ${s.primaryDay})`;
      const secondDateEl = items[1].querySelector('.notification-date');
      if (secondDateEl) secondDateEl.textContent = s.useEom && nextEom ? `Próxima ejecución: ${formatDateHuman(nextEom)}` : 'Fin de mes desactivado';
    }
  } catch(e){ console.debug('No se pudieron actualizar las notificaciones del dashboard', e); }
}

async function renderPayments(){
  const paymentHistory = document.querySelector('.payment-history');
  if (!paymentHistory) return;
  let html = '';
  try {
    await normalizePaymentStatuses();
    const payments = await window.DataStore.getPayments();
    payments.forEach(p => {
      const statusClass = p.status === 'paid' ? 'paid' : p.status === 'overdue' ? 'overdue' : '';
      const statusText = p.status === 'paid' ? 'Pagado' : p.status === 'overdue' ? 'Vencido' : 'Pendiente';
      const statusDotClass = p.status === 'paid' ? 'paid' : p.status === 'overdue' ? 'overdue' : 'pending';
      const pid = p._id || p.id;
      html += `
        <div class="payment-item ${statusClass}" data-payment-id="${pid}">
          <div class="payment-info">
            <div class="payment-client">${p.clientName || p.client}</div>
            <div class="payment-details">
              <span class="status-dot ${statusDotClass}"></span>
              <span class="payment-status status-${p.status}">${statusText}</span>
              ${formatDate(p.date)} - Cantidad: ${p.quantity}
            </div>
            <div class="payment-amount">$${p.amount}</div>
          </div>
          <div class="payment-actions">
            ${p.status !== 'paid' ? `<button class="btn-approve" data-payment-id="${pid}">Aprobar Pago</button>` : ''}
            <div class="action-menu">
              <button class="action-btn action-menu-toggle" title="Más acciones" aria-haspopup="true" aria-expanded="false"><i class="fas fa-receipt"></i></button>
              <div class="action-menu-list" role="menu">
                ${(p.status === 'paid' || p.status === 'overdue') ? `<button class="action-menu-item menu-revoke" data-payment-id="${pid}" role="menuitem"><i class="fas fa-undo"></i> Revocar pago</button><div class="action-menu-sep" role="separator"></div>` : ''}
                <button class="action-menu-item menu-delete" data-payment-id="${pid}" role="menuitem"><i class="fas fa-trash"></i> Eliminar</button>
              </div>
            </div>
          </div>
        </div>`;
    });
    paymentHistory.innerHTML = html;
    document.querySelectorAll('.btn-approve').forEach(btn => { btn.addEventListener('click', function(){ approvePayment(this.getAttribute('data-payment-id')); }); });
    paymentHistory.querySelectorAll('.action-menu-toggle').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const menu = btn.parentElement.querySelector('.action-menu-list');
        const isOpen = menu.classList.contains('open');
        paymentHistory.querySelectorAll('.action-menu-list.open').forEach(m => m.classList.remove('open'));
        paymentHistory.querySelectorAll('.action-menu-toggle[aria-expanded="true"]').forEach(b => b.setAttribute('aria-expanded','false'));
        if (!isOpen) { menu.classList.add('open'); btn.setAttribute('aria-expanded','true'); }
      });
    });
    document.addEventListener('click', function onDocClick(){
      paymentHistory.querySelectorAll('.action-menu-list.open').forEach(m => m.classList.remove('open'));
      paymentHistory.querySelectorAll('.action-menu-toggle[aria-expanded="true"]').forEach(b => b.setAttribute('aria-expanded','false'));
    }, { once: true });

    paymentHistory.querySelectorAll('.menu-revoke').forEach(btn => {
      btn.addEventListener('click', async (e) => {
        e.stopPropagation();
        const id = btn.getAttribute('data-payment-id');
        await confirmAction({
          title: 'Revocar pago', message: 'El pago volverá a estado pendiente.', okText: 'Revocar', cancelText: 'Cancelar', variant: 'warning', icon: 'fas fa-undo', loadingText: 'Revocando...',
          async onConfirm(){ await window.DataStore.updatePaymentStatus(id, 'pending'); await renderPayments(); await renderPendingPayments(); await updateStats(); showToast('Pago revocado'); }
        });
      });
    });
    paymentHistory.querySelectorAll('.menu-delete').forEach(btn => {
      btn.addEventListener('click', async (e) => {
        e.stopPropagation();
        const id = btn.getAttribute('data-payment-id');
        await confirmAction({
          title: 'Eliminar pago', message: '¿Eliminar definitivamente este pago? Esta acción no se puede deshacer.', okText: 'Eliminar', cancelText: 'Cancelar', variant: 'danger', icon: 'fas fa-trash', loadingText: 'Eliminando...',
          async onConfirm(){ await window.DataStore.deletePayment(id); await renderPayments(); await renderPendingPayments(); await updateStats(); showToast('Pago eliminado'); }
        });
      });
    });
  } catch(e){
    console.error('Error renderizando pagos', e);
    paymentHistory.innerHTML = '<div class="component-error"><i class="fas fa-exclamation-triangle"></i> No se pudieron cargar los pagos</div>';
  }
}

async function renderPendingPayments(){
  const tbody = document.getElementById('pendingPaymentsTableBody');
  if (!tbody) return;
  try {
    await normalizePaymentStatuses();
    const payments = await window.DataStore.getPayments();
    const today = new Date();
    const list = payments.filter(p => p.status === 'pending' || p.status === 'overdue');
    const total = list.length;
    if (total === 0){
      tbody.innerHTML = `<tr><td colspan="4" style="text-align:center;color:var(--gray)">Sin pagos pendientes</td></tr>`;
      const info = document.getElementById('pendingPageInfo'); if (info) info.textContent = 'Página 0 de 0';
      const prev = document.getElementById('pendingPrevPage'); const next = document.getElementById('pendingNextPage'); if (prev) prev.disabled = true; if (next) next.disabled = true; return;
    }
    const size = appData.pendingPageSize || 5;
    const totalPages = Math.max(1, Math.ceil(total / size));
    if (appData.pendingPage > totalPages) appData.pendingPage = totalPages;
    const start = (appData.pendingPage - 1) * size;
    const pageItems = list.slice(start, start + size);
    const rows = pageItems.map(p => {
      const d = new Date(p.date);
      const diffDays = Math.max(0, Math.ceil((today - d) / (1000*60*60*24)));
      const cls = p.status === 'overdue' ? 'status-overdue' : 'status-pending';
      return `
        <tr>
          <td>${p.clientName || p.client}</td>
          <td>$${p.amount}</td>
          <td><span class="table-status ${cls}">${diffDays}</span></td>
          <td>
            <button class="action-btn" title="Enviar recordatorio"><i class="fas fa-envelope"></i></button>
            <button class="action-btn pending-edit" data-payment-id="${p._id || p.id}" title="Editar pago"><i class="fas fa-edit"></i></button>
            <button class="action-btn pending-del" data-payment-id="${p._id || p.id}" title="Eliminar pago"><i class="fas fa-trash"></i></button>
          </td>
        </tr>`;
    }).join('');
    tbody.innerHTML = rows;
    const info = document.getElementById('pendingPageInfo'); if (info) info.textContent = `Pág. ${appData.pendingPage} de ${totalPages}`;
    const prev = document.getElementById('pendingPrevPage'); const next = document.getElementById('pendingNextPage'); if (prev) prev.disabled = appData.pendingPage <= 1; if (next) next.disabled = appData.pendingPage >= totalPages;

    tbody.querySelectorAll('.pending-del').forEach(btn => {
      btn.addEventListener('click', async () => {
        const id = btn.getAttribute('data-payment-id');
        await confirmAction({ title: 'Eliminar pago', message: '¿Eliminar definitivamente este pago?', okText: 'Eliminar', cancelText: 'Cancelar', variant: 'danger', icon: 'fas fa-trash', loadingText: 'Eliminando...', async onConfirm(){ await window.DataStore.deletePayment(id); await renderPayments(); await renderPendingPayments(); await updateStats(); showToast('Pago eliminado'); } });
      });
    });
    tbody.querySelectorAll('.pending-edit').forEach(btn => {
      btn.addEventListener('click', async () => {
        const id = btn.getAttribute('data-payment-id');
        try {
          const all = await window.DataStore.getPayments();
          const payment = all.find(p => (p._id || p.id) == id);
          if (!payment){ showToast('Pago no encontrado', 'danger'); return; }
          const modal = document.getElementById('editPaymentModal');
          const form = document.getElementById('editPaymentForm');
          if (!modal || !form){ showToast('Modal de edición no disponible', 'danger'); return; }
          document.getElementById('editPaymentId').value = id;
          document.getElementById('editPaymentAmount').value = payment.amount;
          document.getElementById('editPaymentDate').value = payment.date;
          document.getElementById('editPaymentQuantity').value = payment.quantity || 1;
          document.getElementById('editPaymentDescription').value = payment.description || '';
          modal.classList.add('active');
          const submitHandler = async (e) => {
            e.preventDefault();
            try {
              const amount = parseFloat(document.getElementById('editPaymentAmount').value);
              const dateStr = document.getElementById('editPaymentDate').value;
              const quantity = parseInt(document.getElementById('editPaymentQuantity').value);
              const description = document.getElementById('editPaymentDescription').value;
              if (Number.isNaN(amount) || amount < 0){ showToast('Monto inválido', 'danger'); return; }
              if (!dateStr || isNaN(new Date(dateStr).getTime())){ showToast('Fecha inválida', 'danger'); return; }
              if (!Number.isInteger(quantity) || quantity < 1){ showToast('Cantidad inválida', 'danger'); return; }
              await window.DataStore.updatePayment(id, { amount, date: dateStr, quantity, description });
              modal.classList.remove('active');
              form.removeEventListener('submit', submitHandler);
              await normalizePaymentStatuses();
              await renderPayments();
              await renderPendingPayments();
              await updateStats();
              showToast('Pago actualizado');
            } catch(err){ console.error('Error editando pago', err); showToast('No se pudo editar el pago', 'danger'); }
          };
          form.addEventListener('submit', submitHandler);
          const closeBtn = modal.querySelector('.close-modal');
          const closeHandler = () => { form.removeEventListener('submit', submitHandler); modal.classList.remove('active'); };
          if (closeBtn){ const existing = closeBtn.getAttribute('data-handler-bound'); if (!existing){ closeBtn.addEventListener('click', closeHandler); closeBtn.setAttribute('data-handler-bound','1'); } }
        } catch(err){ console.error('Error preparando edición de pago', err); showToast('No se pudo abrir el editor de pago', 'danger'); }
      });
    });
  } catch(e){
    console.error('Error renderizando tabla de pendientes', e);
    tbody.innerHTML = `<tr><td colspan="4"><div class="component-error"><i class="fas fa-exclamation-triangle"></i> No se pudieron cargar los pagos pendientes</div></td></tr>`;
  }
}

function formatDate(dateString){ const options = { day:'numeric', month:'short', year:'numeric' }; return new Date(dateString).toLocaleDateString('es-ES', options); }

async function addNewPayment(){
  const clientSelect = document.getElementById('paymentClient');
  const amountInput = document.getElementById('paymentAmount');
  const dateInput = document.getElementById('paymentDate');
  const quantityInput = document.getElementById('paymentQuantity');
  const descriptionInput = document.getElementById('paymentDescription');
  try {
    const selectedOption = clientSelect.options[clientSelect.selectedIndex];
    const clientId = selectedOption ? selectedOption.value : '';
    const clientName = selectedOption ? selectedOption.textContent : clientSelect.value;
    await window.DataStore.addPayment({ customerId: clientId, clientName, amount: parseFloat(amountInput.value), date: dateInput.value, quantity: parseInt(quantityInput.value), status: 'pending', description: descriptionInput.value });
    document.getElementById('paymentModal').classList.remove('active');
    document.getElementById('paymentForm').reset();
    if (appData.currentSection === 'payments'){ await renderPayments(); await renderPendingPayments(); updateStats(); }
    showToast('Pago registrado correctamente');
  } catch(e){ console.error('Error registrando pago', e); showToast('No se pudo registrar el pago', 'danger'); }
}

// ---------- Clientes (mínimo necesario) ----------
async function addNewCustomer(){
  const nameInput = document.getElementById('customerName');
  const phoneInput = document.getElementById('customerPhone');
  const emailInput = document.getElementById('customerEmail');
  const addressInput = document.getElementById('customerAddress');
  try {
    await window.DataStore.addCustomer({ name: nameInput.value, phone: phoneInput.value, email: emailInput.value, address: addressInput.value });
    document.getElementById('customerModal').classList.remove('active');
    document.getElementById('customerForm').reset();
    if (appData.currentSection === 'customers' && typeof renderCustomers === 'function'){ await renderCustomers(); }
    if (typeof window.populatePaymentClientsSelect === 'function') await window.populatePaymentClientsSelect();
    showToast('Cliente añadido correctamente');
  } catch(e){ console.error('Error añadiendo cliente', e); showToast('No se pudo añadir el cliente', 'danger'); }
}

// ---------- Alertas (UI) ----------
async function setupAlerts(){
  const lbl = document.getElementById('alertsPrimaryDayLabel');
  const inputDate = document.getElementById('alertsPrimaryDate');
  const pickBtn = document.getElementById('alertsPickPrimary');
  const chkEom = document.getElementById('alertsUseEom');
  const graceInput = document.getElementById('alertsGraceDays');
  const saveBtn = document.getElementById('alertsSaveSettings');
  const upcomingList = document.getElementById('alertsUpcomingList');
  if (!lbl || !inputDate || !pickBtn || !chkEom || !graceInput || !saveBtn) return;
  const s = getAlertSettings();
  lbl.textContent = `Día ${s.primaryDay}`; chkEom.checked = !!s.useEom; graceInput.value = String(s.graceDays);
  pickBtn.addEventListener('click', () => { inputDate.value=''; if (typeof inputDate.showPicker==='function') inputDate.showPicker(); else inputDate.click(); });
  inputDate.addEventListener('change', () => { const d = new Date(inputDate.value); if (!isNaN(d.getTime())){ const day=d.getDate(); lbl.textContent=`Día ${day}`; saveAlertSettings({ ...getAlertSettings(), primaryDay: day }); updateDashboardNotifications(); renderAlertsUpcoming(); } });
  saveBtn.addEventListener('click', async () => { const next = { ...getAlertSettings(), useEom: chkEom.checked, graceDays: Math.max(0, parseInt(graceInput.value,10) || 0) }; saveAlertSettings(next); showToast('Configuración de alertas guardada'); await normalizePaymentStatuses(); await renderPayments(); await renderPendingPayments(); updateStats(); renderAlertsUpcoming(); });
  function renderAlertsUpcoming(){ if (!upcomingList) return; const today = new Date(); const { nextPrimary, nextEom } = getNextDueDatesConfig(today); const cfg = getAlertSettings(); const items=[]; items.push(`<li>Próximo día ${cfg.primaryDay}: <strong>${formatDateHuman(nextPrimary)}</strong> (gracia ${cfg.graceDays} días)</li>`); if (cfg.useEom && nextEom){ items.push(`<li>Fin de mes: <strong>${formatDateHuman(nextEom)}</strong> (gracia ${cfg.graceDays} días)</li>`); } upcomingList.innerHTML = items.join(''); }
  renderAlertsUpcoming();
}

// ---------- Stats ----------
async function updateStats(){
  try {
    const customers = await window.DataStore.getCustomers();
    const payments = await window.DataStore.getPayments();
    const pendingList = payments.filter(p => p.status === 'pending');
    const overdueList = payments.filter(p => p.status === 'overdue');
    const paidList = payments.filter(p => p.status === 'paid');
    const pendingAmount = pendingList.reduce((s,p)=>s+Number(p.amount||0),0);
    const paidAmount = paidList.reduce((s,p)=>s+Number(p.amount||0),0);
    const fmt = n => `$${(n||0).toLocaleString('es-ES', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`;
    const elClients = document.getElementById('statTotalClients');
    const elPending = document.getElementById('statPendingAmount');
    const elPaid = document.getElementById('statPaidAmount');
    const elPendingCount = document.getElementById('statPendingCount');
    const elOverdueCount = document.getElementById('statOverdueCount');
    if (elClients) elClients.textContent = String(customers.length);
    if (elPending) elPending.textContent = fmt(pendingAmount);
    if (elPaid) elPaid.textContent = fmt(paidAmount);
    if (elPendingCount) elPendingCount.textContent = `${pendingList.length} clientes`;
    if (elOverdueCount) elOverdueCount.textContent = String(overdueList.length);
    updateDashboardNotifications();
  } catch(e){ console.error('Error actualizando estadísticas', e); }
}

