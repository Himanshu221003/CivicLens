document.addEventListener('DOMContentLoaded', async () => {
  const user = await window.CivicAuth.requireAuth(['admin']);
  if (!user) return;

  window.CivicUI.initDashboardShell(user, 'manage-users', 'Users & Categories');

  const userModal = new bootstrap.Modal(document.getElementById('userModal'));
  const catModal = new bootstrap.Modal(document.getElementById('catModal'));
  let usersCache = [];
  let catsCache = [];

  const loadUsers = async () => {
    const role = document.getElementById('muRoleFilter').value;
    const search = document.getElementById('muSearch').value.trim();
    const params = new URLSearchParams();
    if (role !== 'All') params.set('role', role);
    if (search) params.set('search', search);

    const tbody = document.getElementById('usersTableBody');
    try {
      const res = await window.CivicAPI.get(`/admin/users?${params.toString()}`);
      usersCache = res.users || [];
      tbody.innerHTML = usersCache
        .map(
          (u) => `
          <tr>
            <td>
              <div class="d-flex align-items-center gap-2">
                ${window.CivicUI.renderAvatar(u)}
                <div>
                  <div class="fw-bold small">${window.CivicUI.escapeHtml(u.name)}</div>
                  <div class="text-muted" style="font-size:0.76rem;">${window.CivicUI.escapeHtml(u.email)}</div>
                </div>
              </div>
            </td>
            <td><span class="badge bg-primary-subtle text-primary text-uppercase">${window.CivicUI.escapeHtml(u.role)}</span></td>
            <td class="small">${window.CivicUI.escapeHtml(u.department || '—')}</td>
            <td class="small">${window.CivicUI.escapeHtml(u.phone || '')}</td>
            <td class="small">${u.role === 'worker' ? `${u.stats?.active || 0} active / ${u.stats?.total || 0} tasks` : `${u.stats?.total || 0} reports`}</td>
            <td>
              <span class="badge ${u.isActive ? 'bg-success-subtle text-success' : 'bg-danger-subtle text-danger'}">
                ${u.isActive ? 'Active' : 'Inactive'}
              </span>
            </td>
            <td>
              <div class="d-flex gap-1">
                <button class="btn btn-sm btn-outline-primary u-edit-btn" data-id="${u._id}">Edit</button>
                <button class="btn btn-sm ${u.isActive ? 'btn-outline-danger' : 'btn-outline-success'} u-toggle-btn" data-id="${u._id}" data-active="${u.isActive}">
                  ${u.isActive ? 'Deactivate' : 'Activate'}
                </button>
              </div>
            </td>
          </tr>
        `
        )
        .join('');

      tbody.querySelectorAll('.u-edit-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          const u = usersCache.find((x) => x._id === btn.dataset.id);
          if (!u) return;
          document.getElementById('editUserId').value = u._id;
          document.getElementById('userModalTitle').textContent = `Edit ${u.name}`;
          document.getElementById('uName').value = u.name;
          document.getElementById('uEmail').value = u.email;
          document.getElementById('uEmail').disabled = true;
          document.getElementById('uPhone').value = u.phone;
          document.getElementById('uRole').value = u.role;
          document.getElementById('uDept').value = u.department || '';
          document.getElementById('uPasswordWrap').classList.add('d-none');
          document.getElementById('uPassword').required = false;
          userModal.show();
        });
      });

      tbody.querySelectorAll('.u-toggle-btn').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const nextState = btn.dataset.active !== 'true';
          try {
            await window.CivicAPI.patch(`/admin/users/${btn.dataset.id}`, { isActive: nextState });
            window.CivicUI.showToast(`User ${nextState ? 'activated' : 'deactivated'}.`, 'success');
            loadUsers();
          } catch (err) {
            window.CivicUI.showToast(err.message, 'error');
          }
        });
      });
    } catch (err) {
      tbody.innerHTML = `<tr><td colspan="7" class="text-danger">${window.CivicUI.escapeHtml(err.message)}</td></tr>`;
    }
  };

  const loadCategories = async () => {
    const tbody = document.getElementById('categoriesTableBody');
    try {
      const res = await window.CivicAPI.get('/categories?includeInactive=true');
      catsCache = res.categories || [];
      tbody.innerHTML = catsCache
        .map(
          (c) => `
          <tr>
            <td>
              <i class="fa-solid ${window.CivicUI.escapeHtml(c.icon)} text-primary me-2"></i>
              <strong>${window.CivicUI.escapeHtml(c.name)}</strong>
            </td>
            <td class="small">${window.CivicUI.escapeHtml(c.department)}</td>
            <td class="small">${c.defaultSlaDays} days</td>
            <td>
              <span class="badge ${c.isActive ? 'bg-success-subtle text-success' : 'bg-secondary-subtle text-secondary'}">
                ${c.isActive ? 'Active' : 'Disabled'}
              </span>
            </td>
            <td>
              <div class="d-flex gap-1">
                <button class="btn btn-sm btn-outline-primary c-edit-btn" data-id="${c._id}">Edit</button>
                <button class="btn btn-sm btn-outline-danger c-del-btn" data-id="${c._id}">Delete</button>
              </div>
            </td>
          </tr>
        `
        )
        .join('');

      tbody.querySelectorAll('.c-edit-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          const c = catsCache.find((x) => x._id === btn.dataset.id);
          if (!c) return;
          document.getElementById('editCatId').value = c._id;
          document.getElementById('catModalTitle').textContent = 'Edit Category';
          document.getElementById('cName').value = c.name;
          document.getElementById('cDept').value = c.department;
          document.getElementById('cIcon').value = c.icon || 'fa-circle-exclamation';
          document.getElementById('cSla').value = c.defaultSlaDays || 5;
          document.getElementById('cDesc').value = c.description || '';
          catModal.show();
        });
      });

      tbody.querySelectorAll('.c-del-btn').forEach((btn) => {
        btn.addEventListener('click', async () => {
          if (!window.confirm('Delete this category?')) return;
          try {
            await window.CivicAPI.delete(`/categories/${btn.dataset.id}`);
            window.CivicUI.showToast('Category deleted.', 'success');
            loadCategories();
          } catch (err) {
            window.CivicUI.showToast(err.message, 'error');
          }
        });
      });
    } catch (err) {
      tbody.innerHTML = `<tr><td colspan="5" class="text-danger">${window.CivicUI.escapeHtml(err.message)}</td></tr>`;
    }
  };

  document.getElementById('openNewUserModalBtn').addEventListener('click', () => {
    document.getElementById('userForm').reset();
    document.getElementById('editUserId').value = '';
    document.getElementById('userModalTitle').textContent = 'Add Field Worker / User';
    document.getElementById('uEmail').disabled = false;
    document.getElementById('uPasswordWrap').classList.remove('d-none');
    document.getElementById('uPassword').required = true;
    userModal.show();
  });

  document.getElementById('userForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const id = document.getElementById('editUserId').value;
    const payload = {
      name: document.getElementById('uName').value.trim(),
      phone: document.getElementById('uPhone').value.trim(),
      role: document.getElementById('uRole').value,
      department: document.getElementById('uDept').value.trim()
    };

    try {
      if (id) {
        await window.CivicAPI.patch(`/admin/users/${id}`, payload);
      } else {
        payload.email = document.getElementById('uEmail').value.trim();
        payload.password = document.getElementById('uPassword').value;
        await window.CivicAPI.post('/admin/users', payload);
      }
      userModal.hide();
      window.CivicUI.showToast('User saved successfully!', 'success');
      loadUsers();
    } catch (err) {
      window.CivicUI.showToast(err.message, 'error');
    }
  });

  document.getElementById('openNewCatModalBtn').addEventListener('click', () => {
    document.getElementById('catForm').reset();
    document.getElementById('editCatId').value = '';
    document.getElementById('catModalTitle').textContent = 'Add Category';
    catModal.show();
  });

  document.getElementById('catForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const id = document.getElementById('editCatId').value;
    const payload = {
      name: document.getElementById('cName').value.trim(),
      department: document.getElementById('cDept').value.trim(),
      icon: document.getElementById('cIcon').value.trim(),
      defaultSlaDays: Number(document.getElementById('cSla').value) || 5,
      description: document.getElementById('cDesc').value.trim()
    };

    try {
      if (id) {
        await window.CivicAPI.patch(`/categories/${id}`, payload);
      } else {
        await window.CivicAPI.post('/categories', payload);
      }
      catModal.hide();
      window.CivicUI.showToast('Category saved!', 'success');
      loadCategories();
    } catch (err) {
      window.CivicUI.showToast(err.message, 'error');
    }
  });

  document.getElementById('muRoleFilter').addEventListener('change', loadUsers);
  let t;
  document.getElementById('muSearch').addEventListener('input', () => {
    clearTimeout(t);
    t = setTimeout(loadUsers, 300);
  });

  await Promise.all([loadUsers(), loadCategories()]);
});
