document.addEventListener('DOMContentLoaded', async () => {
  const user = await window.CivicAuth.requireAuth();
  if (!user) return;

  window.CivicUI.initDashboardShell(user, 'profile', 'Profile Settings');

  const fillProfile = (u) => {
    document.getElementById('profileDisplayName').textContent = u.name;
    document.getElementById('profileRoleBadge').textContent = u.role;
    document.getElementById('profileAvatarPreview').innerHTML = window.CivicUI.renderAvatar(u);
    document.getElementById('profName').value = u.name || '';
    document.getElementById('profEmail').value = u.email || '';
    document.getElementById('profPhone').value = u.phone || '';
    document.getElementById('profAddress').value = u.address || '';
  };

  fillProfile(user);

  document.getElementById('profileForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = document.getElementById('saveProfileBtn');
    const fd = new FormData();
    fd.append('name', document.getElementById('profName').value.trim());
    fd.append('phone', document.getElementById('profPhone').value.trim());
    fd.append('address', document.getElementById('profAddress').value.trim());
    const file = document.getElementById('profImage').files[0];
    if (file) fd.append('profileImage', file);

    window.CivicUI.setButtonLoading(btn, true, 'Saving...');
    try {
      const res = await window.CivicAPI.patch('/auth/profile', fd);
      window.CivicAuth.setSession(null, res.user);
      fillProfile(res.user);
      window.CivicUI.showToast('Profile updated!', 'success');
    } catch (err) {
      window.CivicUI.showToast(err.message, 'error');
    } finally {
      window.CivicUI.setButtonLoading(btn, false);
    }
  });

  document.getElementById('passwordForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const currentPassword = document.getElementById('currentPassword').value;
    const newPassword = document.getElementById('newPassword').value;
    const confirm = document.getElementById('confirmNewPassword').value;

    if (newPassword !== confirm) {
      window.CivicUI.showToast('New passwords do not match.', 'error');
      return;
    }

    const btn = document.getElementById('savePasswordBtn');
    window.CivicUI.setButtonLoading(btn, true, 'Updating...');
    try {
      await window.CivicAPI.patch('/auth/password', { currentPassword, newPassword });
      e.target.reset();
      window.CivicUI.showToast('Password updated successfully!', 'success');
    } catch (err) {
      window.CivicUI.showToast(err.message, 'error');
    } finally {
      window.CivicUI.setButtonLoading(btn, false);
    }
  });
});
