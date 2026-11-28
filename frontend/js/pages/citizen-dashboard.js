document.addEventListener('DOMContentLoaded', async () => {
  const user = await window.CivicAuth.requireAuth(['citizen', 'admin']);
  if (!user) return;

  window.CivicUI.initDashboardShell(user, 'citizen-dashboard', 'Citizen Dashboard');
  document.getElementById('welcomeHeading').textContent = `Welcome back, ${user.name}!`;

  let currentFilter = 'All';
  let currentSearch = '';
  let currentPage = 1;

  const loadComplaints = async () => {
    const listEl = document.getElementById('complaintsList');
    const params = new URLSearchParams({
      status: currentFilter,
      page: currentPage,
      limit: 6
    });
    if (currentSearch.trim()) params.set('search', currentSearch.trim());

    try {
      const res = await window.CivicAPI.get(`/complaints?${params.toString()}`);
      const s = res.summary || {};
      document.getElementById('statTotal').textContent = s.total ?? 0;
      document.getElementById('statPending').textContent = s.pending ?? 0;
      document.getElementById('statInProgress').textContent = s.inProgress ?? 0;
      document.getElementById('statResolved').textContent = s.resolved ?? 0;

      const items = res.complaints || [];
      if (!items.length) {
        listEl.innerHTML = `
          <div class="cl-empty-state">
            <i class="fa-regular fa-folder-open"></i>
            <h6 class="fw-bold text-dark">No complaints match your filter</h6>
            <p class="small mb-3">Ready to report a civic issue in your neighborhood?</p>
            <a href="/submit-complaint.html" class="btn btn-cl-primary btn-sm">Report an Issue</a>
          </div>
        `;
      } else {
        listEl.innerHTML = items
          .map(
            (c) => `
            <div class="border rounded-3 p-3 bg-white hover-shadow">
              <div class="d-flex flex-wrap justify-content-between align-items-start gap-2 mb-2">
                <div>
                  <span class="small fw-bold text-primary">${window.CivicUI.escapeHtml(c.complaintId)}</span>
                  <h6 class="fw-bold mb-1">
                    <a href="/complaint-details.html?id=${encodeURIComponent(c.complaintId)}" class="text-dark">
                      ${window.CivicUI.escapeHtml(c.title)}
                    </a>
                  </h6>
                </div>
                <div class="d-flex flex-wrap gap-1">
                  ${window.CivicUI.statusBadge(c.status)}
                  ${window.CivicUI.priorityBadge(c.priority)}
                  ${c.isOverdue ? '<span class="cl-badge badge-overdue">Overdue</span>' : ''}
                </div>
              </div>
              <div class="small text-muted mb-2">
                <i class="fa-solid fa-tag me-1"></i>${window.CivicUI.escapeHtml(c.category)}
                <span class="mx-2">&bull;</span>
                <i class="fa-solid fa-location-dot me-1"></i>${window.CivicUI.escapeHtml(c.location?.address || '')}
              </div>
              <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 pt-2 border-top small">
                <span class="text-muted">Submitted ${window.CivicUI.formatDate(c.createdAt)}</span>
                <a href="/complaint-details.html?id=${encodeURIComponent(c.complaintId)}" class="fw-semibold">
                  View Timeline & Details <i class="fa-solid fa-arrow-right ms-1"></i>
                </a>
              </div>
            </div>
          `
          )
          .join('');
      }

      const pag = res.pagination || { page: 1, pages: 1 };
      const pagBar = document.getElementById('paginationBar');
      pagBar.innerHTML = `
        <span class="small text-muted">Page ${pag.page} of ${pag.pages}</span>
        <div class="btn-group btn-group-sm">
          <button class="btn btn-outline-secondary" id="prevPageBtn" ${pag.page <= 1 ? 'disabled' : ''}>Prev</button>
          <button class="btn btn-outline-secondary" id="nextPageBtn" ${pag.page >= pag.pages ? 'disabled' : ''}>Next</button>
        </div>
      `;
      document.getElementById('prevPageBtn').addEventListener('click', () => {
        if (currentPage > 1) {
          currentPage -= 1;
          loadComplaints();
        }
      });
      document.getElementById('nextPageBtn').addEventListener('click', () => {
        if (currentPage < pag.pages) {
          currentPage += 1;
          loadComplaints();
        }
      });
    } catch (err) {
      listEl.innerHTML = `<div class="alert alert-danger small">${window.CivicUI.escapeHtml(err.message)}</div>`;
    }
  };

  const loadDashboardNotifications = async () => {
    const container = document.getElementById('dashNotifList');
    try {
      const res = await window.CivicAPI.get('/notifications?limit=8');
      const items = res.notifications || [];
      if (!items.length) {
        container.innerHTML = `<div class="text-muted small text-center py-3">No recent notifications.</div>`;
        return;
      }
      container.innerHTML = items
        .map(
          (n) => `
          <a href="${n.complaintCode ? `/complaint-details.html?id=${encodeURIComponent(n.complaintCode)}` : '#'}"
             class="p-2 rounded-3 border text-decoration-none ${n.isRead ? 'bg-white' : 'bg-primary bg-opacity-10 border-primary-subtle'}">
            <div class="d-flex justify-content-between gap-2">
              <strong class="small text-dark">${window.CivicUI.escapeHtml(n.title)}</strong>
              <span class="text-muted" style="font-size:0.72rem;">${window.CivicUI.formatRelativeTime(n.createdAt)}</span>
            </div>
            <div class="small text-secondary">${window.CivicUI.escapeHtml(n.message)}</div>
          </a>
        `
        )
        .join('');
    } catch {
      container.innerHTML = `<div class="text-muted small text-center py-3">Unable to load notifications.</div>`;
    }
  };

  document.querySelectorAll('#statusFilterGroup button').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('#statusFilterGroup button').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      currentFilter = btn.dataset.filter;
      currentPage = 1;
      loadComplaints();
    });
  });

  let searchTimer;
  document.getElementById('searchInput').addEventListener('input', (e) => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
      currentSearch = e.target.value;
      currentPage = 1;
      loadComplaints();
    }, 300);
  });

  document.getElementById('dashMarkAllRead').addEventListener('click', async () => {
    await window.CivicAPI.patch('/notifications/read-all', {});
    loadDashboardNotifications();
    window.CivicNotifications.refresh();
  });

  window.addEventListener('civiclens:update', () => {
    loadComplaints();
    loadDashboardNotifications();
  });

  await Promise.all([loadComplaints(), loadDashboardNotifications()]);
});
