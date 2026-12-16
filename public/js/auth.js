API.ensureView = function () {
  if (!this.token) return;
  const destination = this.usuario?.rol === 'ADMIN' ? '/admin.html' : '/socio.html';
  if (window.location.pathname === '/index.html' || window.location.pathname === '/') {
    window.location.href = destination;
  }
};
API.ensureView();

document.getElementById('login-form').addEventListener('submit', async event => {
  event.preventDefault();
  const errorBox = document.getElementById('login-error');
  errorBox.hidden = true;
  const form = new FormData(event.currentTarget);
  try {
    const data = await API.request('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ correo: form.get('correo'), password: form.get('password') })
    });
    localStorage.setItem('af_token', data.token);
    localStorage.setItem('af_usuario', JSON.stringify(data.usuario));
    window.location.href = data.usuario.rol === 'ADMIN' ? '/admin.html' : '/socio.html';
  } catch (error) {
    errorBox.textContent = error.message;
    errorBox.hidden = false;
  }
});
