document.addEventListener('DOMContentLoaded', () => {
  window.CivicUI.renderPublicNavbar();
  window.CivicUI.renderFooter();

  const existingUser = window.CivicAuth.getUser();
  if (existingUser && window.CivicAuth.getToken()) {
    window.location.href = window.CivicAuth.getDashboardUrl(existingUser.role);
    return;
  }

  const form = document.getElementById('loginForm');
  const alertBox = document.getElementById('loginAlert');
  const submitBtn = document.getElementById('loginSubmitBtn');
  const pwdInput = document.getElementById('password');
  const toggleBtn = document.getElementById('togglePwdBtn');

  toggleBtn.addEventListener('click', () => {
    const isPwd = pwdInput.type === 'password';
    pwdInput.type = isPwd ? 'text' : 'password';
    toggleBtn.innerHTML = isPwd
      ? '<i class="fa-regular fa-eye-slash"></i>'
      : '<i class="fa-regular fa-eye"></i>';
  });

  document.querySelectorAll('.demo-fill').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.getElementById('email').value = btn.dataset.email;
      document.getElementById('password').value = btn.dataset.pass;
    });
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    alertBox.classList.add('d-none');

    const email = document.getElementById('email').value.trim();
    const password = pwdInput.value;

    if (!email || !password) {
      alertBox.textContent = 'Please enter both email and password.';
      alertBox.classList.remove('d-none');
      return;
    }

    window.CivicUI.setButtonLoading(submitBtn, true, 'Signing in...');
    try {
      const res = await window.CivicAPI.post('/auth/login', { email, password });
      window.CivicAuth.setSession(res.token, res.user);
      window.CivicUI.showToast('Signed in successfully!', 'success');

      const params = new URLSearchParams(window.location.search);
      const redirect = params.get('redirect');
      window.location.href = redirect || window.CivicAuth.getDashboardUrl(res.user.role);
    } catch (err) {
      alertBox.textContent = err.message || 'Login failed.';
      alertBox.classList.remove('d-none');
      window.CivicUI.setButtonLoading(submitBtn, false);
    }
  });
});
