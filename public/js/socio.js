API.ensureView('MIEMBRO');

document.getElementById('logout').addEventListener('click', () => API.logout());
document.getElementById('member-name').textContent = API.usuario.nombre_completo;

async function loadMemberAccount() {
  try {
    const data = await API.request('/api/socio/mi-estado-cuenta');
    const profile = data.perfil;
    document.getElementById('member-profile').innerHTML = `
      <strong>${escapeHtml(profile.nombre_completo)}</strong>
      <div class="muted">Socio ${escapeHtml(profile.numero_socio)} · Cuota base ${money(profile.cuota_mensual_base)}</div>`;
    document.getElementById('member-kpis').innerHTML = `
      <article class="kpi-card"><span>Total en cargos</span><strong>${money(data.resumen.total_cargos)}</strong></article>
      <article class="kpi-card"><span>Total pagado</span><strong>${money(data.resumen.total_pagado)}</strong></article>
      <article class="kpi-card"><span>Saldo pendiente</span><strong>${money(data.resumen.saldo_pendiente)}</strong></article>`;
    document.getElementById('member-charges-table').innerHTML = table(
      ['Concepto', 'Tipo', 'Periodo', 'Monto original', 'Abonado', 'Saldo', 'Estado', 'Vencimiento'],
      data.cargos.map(charge => `<tr>
        <td>${escapeHtml(charge.concepto)}</td><td>${escapeHtml(charge.tipo_cargo)}</td>
        <td>${charge.periodo_mes ? `${charge.periodo_mes}/${charge.periodo_anio}` : '—'}</td>
        <td class="numeric">${money(charge.monto_total)}</td>
        <td class="numeric">${money(charge.monto_pagado)}</td>
        <td class="numeric">${money(charge.saldo_pendiente)}</td>
        <td>${statusBadge(charge.estatus)}</td>
        <td>${escapeHtml(charge.fecha_vencimiento)}</td>
      </tr>`)
    );
    document.getElementById('member-payments-table').innerHTML = table(
      ['Folio', 'Fecha y hora', 'Concepto aplicado', 'Método', 'Referencia', 'Monto abonado'],
      data.abonos.map(abono => `<tr>
        <td>${abono.folio}</td><td>${escapeHtml(abono.fecha_pago)}</td>
        <td>${escapeHtml(abono.concepto)}</td><td>${escapeHtml(abono.metodo_pago)}</td>
        <td>${escapeHtml(abono.referencia)}</td><td class="numeric">${money(abono.monto_abonado)}</td>
      </tr>`)
    );
  } catch (error) {
    toast(error.message, 'error');
  }
}

loadMemberAccount();
