document.addEventListener('DOMContentLoaded', () => {
  window.CivicUI.renderPublicNavbar();
  window.CivicUI.renderFooter();

  const existingUser = window.CivicAuth.getUser();
  if (existingUser && window.CivicAuth.getToken()) {
    window.location.href = window.CivicAuth.getDashboardUrl(existingUser.role);
    return;
  }

  const form = document.getElementById('registerForm');
  const alertBox = document.getElementById('registerAlert');
  const submitBtn = document.getElementById('registerSubmitBtn');

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    alertBox.classList.add('d-none');

    const name = document.getElementById('name').value.trim();
    const phone = document.getElementById('phone').value.trim();
    const email = document.getElementById('email').value.trim();
    const address = document.getElementById('address').value.trim();
    const password = document.getElementById('password').value;
    const confirmPassword = document.getElementById('confirmPassword').value;

    if (name.length < 2) {
      alertBox.textContent = 'Please enter your full name (at least 2 characters).';
      alertBox.classList.remove('d-none');
      return;
    }
    if (password.length < 6) {
      alertBox.textContent = 'Password must be at least 6 characters long.';
      alertBox.classList.remove('d-none');
      return;
    }
    if (password !== confirmPassword) {
      alertBox.textContent = 'Passwords do not match.';
      alertBox.classList.remove('d-none');
      return;
    }

    window.CivicUI.setButtonLoading(submitBtn, true, 'Creating account...');
    try {
      const res = await window.CivicAPI.post('/auth/register', {
        name,
        email,
        phone,
        address,
        password
      });
      window.CivicAuth.setSession(res.token, res.user);
      window.CivicUI.showToast('Account created! Redirecting to your dashboard...', 'success');
      window.location.href = '/citizen-dashboard.html';
    } catch (err) {
      alertBox.textContent = err.message || 'Registration failed.';
      alertBox.classList.remove('d-none');
      window.CivicUI.setButtonLoading(submitBtn, false);
    }
  });
});
