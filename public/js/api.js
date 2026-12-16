const API = {
  token: localStorage.getItem('af_token'),
  usuario: JSON.parse(localStorage.getItem('af_usuario') || 'null'),
  async request(path, options = {}) {
    const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
    if (this.token) headers.Authorization = `Bearer ${this.token}`;
    const response = await fetch(path, { ...options, headers });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || 'Error en la operación.');
    return data;
  },
  logout() {
    localStorage.removeItem('af_token');
    localStorage.removeItem('af_usuario');
    window.location.href = '/index.html';
  },
  ensureView(role) {
    if (!this.token || this.usuario?.rol !== role) this.logout();
  }
};

const money = value => Number(value || 0).toLocaleString('es-MX', {
  style: 'currency', currency: 'MXN', minimumFractionDigits: 2
});

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, char =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
}

function toast(message, type = 'success') {
  const container = document.getElementById('toast-container');
  if (!container) return;
  const element = document.createElement('div');
  element.className = `toast ${type}`;
  element.textContent = message;
  container.appendChild(element);
  setTimeout(() => element.remove(), 4000);
}

function statusBadge(status) {
  return `<span class="badge ${String(status).toLowerCase()}">${escapeHtml(status)}</span>`;
}

function table(headers, rows) {
  return `<thead><tr>${headers.map(h => `<th>${h}</th>`).join('')}</tr></thead>
          <tbody>${rows.join('')}</tbody>`;
}
