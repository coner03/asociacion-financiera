API.ensureView('ADMIN');

document.getElementById('admin-name').textContent = API.usuario.nombre_completo;
document.getElementById('logout').addEventListener('click', () => API.logout());

const titles = {
  dashboard: 'Dashboard', miembros: 'Miembros', cargos: 'Cargos',
  abonos: 'Registrar abono', egresos: 'Egresos', corte: 'Corte de caja'
};

document.querySelectorAll('.nav-item').forEach(button => {
  button.addEventListener('click', () => {
    document.querySelectorAll('.nav-item').forEach(item => item.classList.remove('active'));
    document.querySelectorAll('.view').forEach(view => view.classList.remove('active'));
    button.classList.add('active');
    document.getElementById(button.dataset.view).classList.add('active');
    document.getElementById('view-title').textContent = titles[button.dataset.view];
  });
});

async function loadDashboard() {
  try {
    const data = await API.request('/api/admin/resumen');
    document.getElementById('kpis').innerHTML = `
      <article class="kpi-card"><span>Total histórico recaudado</span><strong>${money(data.total_recaudado)}</strong></article>
      <article class="kpi-card"><span>Total gastado</span><strong>${money(data.total_gastado)}</strong></article>
      <article class="kpi-card"><span>Saldo disponible</span><strong>${money(data.saldo_disponible)}</strong></article>
      <article class="kpi-card"><span>Cartera por cobrar</span><strong>${money(data.cartera_por_cobrar)}</strong></article>
      <article class="kpi-card"><span>Socios activos</span><strong>${data.socios_activos}</strong></article>`;
  } catch (error) { toast(error.message, 'error'); }
}

let membersCache = [];
async function loadMembers() {
  try {
    membersCache = await API.request('/api/admin/miembros');
    document.getElementById('members-table').innerHTML = table(
      ['Socio', 'Nombre', 'Correo', 'Cuota base', 'Adeudo', 'Estado', 'Acción'],
      membersCache.map(member => `<tr>
        <td>${escapeHtml(member.numero_socio)}</td><td>${escapeHtml(member.nombre_completo)}</td>
        <td>${escapeHtml(member.correo)}</td><td class="numeric">${money(member.cuota_mensual_base)}</td>
        <td class="numeric">${money(member.adeudo_pendiente)}</td>
        <td>${member.activo ? statusBadge('ACTIVO') : statusBadge('INACTIVO')}</td>
        <td><button class="btn member-status" data-id="${member.id_usuario}" data-active="${!member.activo}">
          ${member.activo ? 'Desactivar' : 'Activar'}
        </button></td>
      </tr>`)
    );
    fillMemberSelects();
  } catch (error) { toast(error.message, 'error'); }
}

function fillMemberSelects() {
  const options = membersCache
    .filter(member => member.activo)
    .map(member => `<option value="${member.id_usuario}">${escapeHtml(member.numero_socio)} - ${escapeHtml(member.nombre_completo)}</option>`)
    .join('');
  document.querySelector('[name="id_usuario"]').innerHTML = '<option value="">Todo el padrón activo</option>' + options;
  document.getElementById('cargo-member-filter').innerHTML = '<option value="">Todos los socios</option>' + options;
  document.getElementById('payment-member').innerHTML = '<option value="">Seleccione un socio</option>' + options;
}

document.getElementById('member-form').addEventListener('submit', async event => {
  event.preventDefault();
  const form = event.currentTarget;
  const data = Object.fromEntries(new FormData(form));
  data.cuota_mensual_base = Number(data.cuota_mensual_base);
  try {
    await API.request('/api/admin/miembros', { method: 'POST', body: JSON.stringify(data) });
    toast('Miembro registrado.');
    form.reset();
    await loadMembers();
  } catch (error) { toast(error.message, 'error'); }
});

document.getElementById('members-table').addEventListener('click', async event => {
  const button = event.target.closest('.member-status');
  if (!button) return;
  try {
    await API.request(`/api/admin/miembros/${button.dataset.id}/estatus`, {
      method: 'PATCH', body: JSON.stringify({ activo: button.dataset.active === 'true' })
    });
    toast('Estatus actualizado.');
    await loadMembers();
  } catch (error) { toast(error.message, 'error'); }
});

async function loadCharges() {
  const idUsuario = document.getElementById('cargo-member-filter').value;
  const estatus = document.getElementById('cargo-status-filter').value;
  const params = new URLSearchParams();
  if (idUsuario) params.set('id_usuario', idUsuario);
  if (estatus) params.set('estatus', estatus);
  try {
    const charges = await API.request(`/api/admin/cargos?${params}`);
    document.getElementById('charges-table').innerHTML = table(
      ['Socio', 'Concepto', 'Tipo', 'Original', 'Abonado', 'Pendiente', 'Estado', 'Emisión'],
      charges.map(charge => `<tr>
        <td>${escapeHtml(charge.nombre_completo)}</td><td>${escapeHtml(charge.concepto)}</td>
        <td>${escapeHtml(charge.tipo_cargo)}</td><td class="numeric">${money(charge.monto_total)}</td>
        <td class="numeric">${money(charge.monto_pagado)}</td><td class="numeric">${money(charge.saldo_pendiente)}</td>
        <td>${statusBadge(charge.estatus)}</td><td>${escapeHtml(charge.fecha_emision)}</td>
      </tr>`)
    );
  } catch (error) { toast(error.message, 'error'); }
}
document.getElementById('cargo-member-filter').addEventListener('change', loadCharges);
document.getElementById('cargo-status-filter').addEventListener('change', loadCharges);

document.getElementById('monthly-form').addEventListener('submit', async event => {
  event.preventDefault();
  const data = Object.fromEntries(new FormData(event.currentTarget));
  data.mes = Number(data.mes); data.anio = Number(data.anio);
  try {
    const result = await API.request('/api/admin/cargos/mensuales', { method: 'POST', body: JSON.stringify(data) });
    toast(`Cuotas generadas: ${result.generados}; omitidas: ${result.omitidos}`);
    await Promise.all([loadMembers(), loadCharges(), loadDashboard()]);
  } catch (error) { toast(error.message, 'error'); }
});

document.getElementById('extra-form').addEventListener('submit', async event => {
  event.preventDefault();
  const data = Object.fromEntries(new FormData(event.currentTarget));
  if (data.id_usuario) data.id_usuario = Number(data.id_usuario); else delete data.id_usuario;
  data.monto = Number(data.monto);
  try {
    const result = await API.request('/api/admin/cargos/extraordinarios', { method: 'POST', body: JSON.stringify(data) });
    toast(`Cargos emitidos: ${result.generados}`);
    await Promise.all([loadMembers(), loadCharges()]);
  } catch (error) { toast(error.message, 'error'); }
});

async function loadPaymentCharges() {
  const idUsuario = document.getElementById('payment-member').value;
  const container = document.getElementById('payment-charges');
  container.innerHTML = '';
  if (!idUsuario) { updatePaymentTotal(); return; }
  try {
    const charges = await API.request(`/api/admin/cargos?id_usuario=${idUsuario}`);
    const pendientes = charges.filter(charge => charge.estatus === 'PENDIENTE' || charge.estatus === 'PARCIAL');
    container.innerHTML = pendientes.length ? pendientes.map(charge => `
      <div class="charge-row">
        <label>${escapeHtml(charge.concepto)} <small>Saldo: ${money(charge.saldo_pendiente)}</small>
          <input type="hidden" name="cargo" value="${charge.id_cargo}">
        </label>
        <label>Monto a abonar
          <input class="payment-amount" type="number" min="0" step="0.01"
                 max="${charge.saldo_pendiente}" data-cargo="${charge.id_cargo}">
        </label>
      </div>`).join('') : '<p class="muted">Este miembro no tiene cargos pendientes.</p>';
    container.querySelectorAll('input.payment-amount').forEach(input =>
      input.addEventListener('input', updatePaymentTotal));
  } catch (error) { toast(error.message, 'error'); }
}

function updatePaymentTotal() {
  const total = [...document.querySelectorAll('.payment-amount')]
    .reduce((sum, input) => sum + (Number(input.value) || 0), 0);
  document.getElementById('payment-total').textContent = money(total);
  return total;
}
document.getElementById('payment-member').addEventListener('change', loadPaymentCharges);

document.getElementById('payment-form').addEventListener('submit', async event => {
  event.preventDefault();
  const form = new FormData(event.currentTarget);
  const detalles = [...document.querySelectorAll('.payment-amount')]
    .map(input => ({ id_cargo: Number(input.dataset.cargo), monto_abonado: Number(input.value) || 0 }))
    .filter(item => item.monto_abonado > 0);
  const monto_total = detalles.reduce((sum, item) => sum + item.monto_abonado, 0);
  const id_usuario = Number(document.getElementById('payment-member').value);
  if (!id_usuario || !detalles.length) return toast('Seleccione socio y al menos un abono.', 'error');
  try {
    const result = await API.request('/api/admin/abonos', {
      method: 'POST',
      body: JSON.stringify({
        id_usuario, monto_total, metodo_pago: form.get('metodo_pago'),
        referencia: form.get('referencia'), detalles
      })
    });
    toast(result.mensaje);
    await Promise.all([loadPaymentCharges(), loadMembers(), loadCharges(), loadDashboard()]);
  } catch (error) { toast(error.message, 'error'); }
});

async function loadExpenses() {
  try {
    const expenses = await API.request('/api/admin/egresos');
    document.getElementById('expenses-table').innerHTML = table(
      ['Folio', 'Fecha', 'Concepto', 'Categoría', 'Comprobante', 'Monto'],
      expenses.map(expense => `<tr>
        <td>${expense.id_egreso}</td><td>${escapeHtml(expense.fecha_egreso)}</td>
        <td>${escapeHtml(expense.concepto)}</td><td>${escapeHtml(expense.categoria)}</td>
        <td>${escapeHtml(expense.comprobante_ref)}</td><td class="numeric">${money(expense.monto)}</td>
      </tr>`)
    );
  } catch (error) { toast(error.message, 'error'); }
}

document.getElementById('expense-form').addEventListener('submit', async event => {
  event.preventDefault();
  const form = event.currentTarget;
  const data = Object.fromEntries(new FormData(form));
  data.monto = Number(data.monto);
  try {
    const result = await API.request('/api/admin/egresos', { method: 'POST', body: JSON.stringify(data) });
    toast(result.mensaje);
    form.reset();
    await Promise.all([loadExpenses(), loadDashboard()]);
  } catch (error) { toast(error.message, 'error'); }
});

let currentCut = null;
document.getElementById('cut-form').addEventListener('submit', async event => {
  event.preventDefault();
  const data = Object.fromEntries(new FormData(event.currentTarget));
  const params = new URLSearchParams({
    fecha_inicio: data.fecha_inicio, fecha_fin: data.fecha_fin,
    guardar_auditoria: data.guardar_auditoria ? 'true' : 'false'
  });
  try {
    currentCut = await API.request(`/api/admin/corte-caja?${params}`);
    renderCut(currentCut);
  } catch (error) { toast(error.message, 'error'); }
});

function renderCut(cut) {
  const summary = cut.resumen;
  document.getElementById('cut-summary').innerHTML = `
    <article class="kpi-card"><span>Saldo inicial</span><strong>${money(summary.saldo_inicial)}</strong></article>
    <article class="kpi-card"><span>Total ingresos</span><strong>${money(summary.total_ingresos)}</strong></article>
    <article class="kpi-card"><span>Total egresos</span><strong>${money(summary.total_egresos)}</strong></article>
    <article class="kpi-card"><span>Flujo neto</span><strong>${money(summary.flujo_neto_periodo)}</strong></article>
    <article class="kpi-card"><span>Saldo final</span><strong>${money(summary.saldo_final)}</strong></article>`;
  document.getElementById('cut-income-table').innerHTML = table(
    ['Folio', 'Fecha', 'Socio', 'Concepto', 'Método', 'Referencia', 'Monto'],
    cut.ingresos.map(item => `<tr><td>${item.folio}</td><td>${escapeHtml(item.fecha)}</td>
      <td>${escapeHtml(item.socio)}</td><td>${escapeHtml(item.concepto)}</td>
      <td>${escapeHtml(item.metodo_pago)}</td><td>${escapeHtml(item.referencia)}</td>
      <td class="numeric">${money(item.monto)}</td></tr>`)
  );
  document.getElementById('cut-expense-table').innerHTML = table(
    ['Folio', 'Fecha', 'Concepto', 'Categoría', 'Comprobante', 'Monto'],
    cut.egresos.map(item => `<tr><td>${item.folio}</td><td>${escapeHtml(item.fecha)}</td>
      <td>${escapeHtml(item.concepto)}</td><td>${escapeHtml(item.categoria)}</td>
      <td>${escapeHtml(item.comprobante)}</td><td class="numeric">${money(item.monto)}</td></tr>`)
  );
  document.getElementById('export-csv').disabled = false;
  document.getElementById('export-pdf').disabled = false;
}

function csvCell(value) {
  const text = String(value ?? '');
  return `"${text.replace(/"/g, '""')}"`;
}

document.getElementById('export-csv').addEventListener('click', () => {
  if (!currentCut) return;
  const s = currentCut.resumen;
  const rows = [
    ['CORTE DE CAJA'],
    ['Fecha inicio', s.fecha_inicio],
    ['Fecha fin', s.fecha_fin],
    ['Saldo inicial', s.saldo_inicial],
    ['Total ingresos', s.total_ingresos],
    ['Total egresos', s.total_egresos],
    ['Flujo neto', s.flujo_neto_periodo],
    ['Saldo final', s.saldo_final],
    [],
    ['INGRESOS'],
    ['Folio', 'Fecha', 'Socio', 'Concepto', 'Metodo', 'Referencia', 'Monto'],
    ...currentCut.ingresos.map(i => [i.folio, i.fecha, i.socio, i.concepto, i.metodo_pago, i.referencia, i.monto]),
    [],
    ['EGRESOS'],
    ['Folio', 'Fecha', 'Concepto', 'Categoria', 'Comprobante', 'Monto'],
    ...currentCut.egresos.map(e => [e.folio, e.fecha, e.concepto, e.categoria, e.comprobante, e.monto])
  ];
  const csv = '\uFEFF' + rows.map(row => row.map(csvCell).join(',')).join('\r\n');
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  link.download = `corte-caja-${s.fecha_inicio}-${s.fecha_fin}.csv`;
  link.click();
  URL.revokeObjectURL(link.href);
});

document.getElementById('export-pdf').addEventListener('click', () => {
  if (!currentCut || !window.jspdf) return toast('jsPDF no está disponible.', 'error');
  const s = currentCut.resumen;
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF();
  doc.setFontSize(16);
  doc.text('Reporte de Corte de Caja', 14, 16);
  doc.setFontSize(10);
  doc.text(`Periodo: ${s.fecha_inicio} a ${s.fecha_fin}`, 14, 23);
  doc.autoTable({
    startY: 28,
    head: [['Concepto', 'Monto']],
    body: [
      ['Saldo inicial', money(s.saldo_inicial)],
      ['Total ingresos', money(s.total_ingresos)],
      ['Total egresos', money(s.total_egresos)],
      ['Flujo neto', money(s.flujo_neto_periodo)],
      ['Saldo final', money(s.saldo_final)]
    ]
  });
  doc.text('Ingresos del periodo', 14, doc.lastAutoTable.finalY + 10);
  doc.autoTable({
    startY: doc.lastAutoTable.finalY + 13,
    head: [['Folio', 'Fecha', 'Socio', 'Concepto', 'Metodo', 'Monto']],
    body: currentCut.ingresos.map(i => [i.folio, i.fecha, i.socio, i.concepto, i.metodo_pago, money(i.monto)])
  });
  doc.text('Egresos del periodo', 14, doc.lastAutoTable.finalY + 10);
  doc.autoTable({
    startY: doc.lastAutoTable.finalY + 13,
    head: [['Folio', 'Fecha', 'Concepto', 'Categoria', 'Comprobante', 'Monto']],
    body: currentCut.egresos.map(e => [e.folio, e.fecha, e.concepto, e.categoria, e.comprobante, money(e.monto)])
  });
  doc.save(`corte-caja-${s.fecha_inicio}-${s.fecha_fin}.pdf`);
});

async function initializeAdmin() {
  await loadMembers();
  await Promise.all([loadDashboard(), loadCharges(), loadExpenses()]);
  const now = new Date();
  document.querySelector('#monthly-form [name="mes"]').value = now.getMonth() + 1;
  document.querySelector('#monthly-form [name="anio"]').value = now.getFullYear();
  const today = now.toISOString().slice(0, 10);
  document.querySelector('#cut-form [name="fecha_inicio"]').value = `${today.slice(0, 7)}-01`;
  document.querySelector('#cut-form [name="fecha_fin"]').value = today;
}

initializeAdmin();
