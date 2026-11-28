document.addEventListener('DOMContentLoaded', async () => {
  const user = await window.CivicAuth.requireAuth(['admin']);
  if (!user) return;

  window.CivicUI.initDashboardShell(user, 'manage-complaints', 'Manage Complaints');

  let currentPage = 1;
  let workersList = [];
  let complaintsCache = [];
  const manageModal = new bootstrap.Modal(document.getElementById('mcManageModal'));

  const urlParams = new URLSearchParams(window.location.search);
  if (urlParams.get('overdue') === 'true') {
    document.getElementById('mcOverdueOnly').checked = true;
  }

  const initLookups = async () => {
    const [catRes, workerRes] = await Promise.all([
      window.CivicAPI.get('/categories'),
      window.CivicAPI.get('/admin/users?role=worker&status=active')
    ]);

    const catSel = document.getElementById('mcCategory');
    (catRes.categories || []).forEach((c) => {
      const opt = document.createElement('option');
      opt.value = c.name;
      opt.textContent = c.name;
      catSel.appendChild(opt);
    });

    workersList = workerRes.users || [];
    const wSel = document.getElementById('mcModalWorker');
    wSel.innerHTML = '<option value="">— Unassigned —</option>';
    workersList.forEach((w) => {
      const opt = document.createElement('option');
      opt.value = w._id;
      opt.textContent = `${w.name} (${w.department || 'General'})`;
      wSel.appendChild(opt);
    });
  };

  const buildQueryParams = () => {
    const params = new URLSearchParams({
      page: currentPage,
      limit: 12
    });
    const search = document.getElementById('mcSearch').value.trim();
    const status = document.getElementById('mcStatus').value;
    const category = document.getElementById('mcCategory').value;
    const priority = document.getElementById('mcPriority').value;
    const overdue = document.getElementById('mcOverdueOnly').checked;

    if (search) params.set('search', search);
    if (status !== 'All') params.set('status', status);
    if (category !== 'All') params.set('category', category);
    if (priority !== 'All') params.set('priority', priority);
    if (overdue) params.set('overdue', 'true');
    return params;
  };

  const loadTable = async () => {
    const tbody = document.getElementById('mcTableBody');
    try {
      const res = await window.CivicAPI.get(`/complaints?${buildQueryParams().toString()}`);
      complaintsCache = res.complaints || [];

      if (!complaintsCache.length) {
        tbody.innerHTML = `<tr><td colspan="8" class="text-center py-4 text-muted">No complaints match your filters.</td></tr>`;
      } else {
        tbody.innerHTML = complaintsCache
          .map(
            (c) => `
            <tr>
              <td>
                <a href="/complaint-details.html?id=${encodeURIComponent(c.complaintId)}" class="fw-bold text-primary">
                  ${window.CivicUI.escapeHtml(c.complaintId)}
                </a>
                ${c.isOverdue ? '<div><span class="cl-badge badge-overdue mt-1">Overdue L' + (c.escalationLevel || 1) + '</span></div>' : ''}
              </td>
              <td>
                <div class="fw-semibold">${window.CivicUI.escapeHtml(c.title)}</div>
                <div class="small text-muted">${window.CivicUI.escapeHtml(c.location?.address || '')}</div>
              </td>
              <td class="small">${window.CivicUI.escapeHtml(c.category)}</td>
              <td>${window.CivicUI.priorityBadge(c.priority)}</td>
              <td>${window.CivicUI.statusBadge(c.status)}</td>
              <td class="small">${window.CivicUI.escapeHtml(c.assignedWorker?.name || 'Unassigned')}</td>
              <td class="small">${window.CivicUI.formatDate(c.deadline)}</td>
              <td>
                <div class="d-flex gap-1">
                  <button class="btn btn-sm btn-outline-primary mc-edit-btn" data-id="${c._id}">Manage</button>
                  <a href="/complaint-details.html?id=${encodeURIComponent(c.complaintId)}" class="btn btn-sm btn-light border">View</a>
                </div>
              </td>
            </tr>
          `
          )
          .join('');

        tbody.querySelectorAll('.mc-edit-btn').forEach((btn) => {
          btn.addEventListener('click', () => {
            const c = complaintsCache.find((x) => x._id === btn.dataset.id);
            if (!c) return;
            document.getElementById('mcEditId').value = c._id;
            document.getElementById('mcModalTitle').textContent = `Manage ${c.complaintId}`;
            document.getElementById('mcModalWorker').value = c.assignedWorker?._id || '';
            document.getElementById('mcModalStatus').value = c.status;
            document.getElementById('mcModalPriority').value = c.priority;
            document.getElementById('mcModalRemarks').value = '';
            manageModal.show();
          });
        });
      }

      const pag = res.pagination || { page: 1, pages: 1, total: 0 };
      document.getElementById('mcPagination').innerHTML = `
        <span class="small text-muted">Showing page ${pag.page} of ${pag.pages} (${pag.total} total)</span>
        <div class="btn-group btn-group-sm">
          <button class="btn btn-outline-secondary" id="mcPrev" ${pag.page <= 1 ? 'disabled' : ''}>Prev</button>
          <button class="btn btn-outline-secondary" id="mcNext" ${pag.page >= pag.pages ? 'disabled' : ''}>Next</button>
        </div>
      `;
      document.getElementById('mcPrev').addEventListener('click', () => {
        if (currentPage > 1) {
          currentPage -= 1;
          loadTable();
        }
      });
      document.getElementById('mcNext').addEventListener('click', () => {
        if (currentPage < pag.pages) {
          currentPage += 1;
          loadTable();
        }
      });
    } catch (err) {
      tbody.innerHTML = `<tr><td colspan="8" class="text-danger text-center py-4">${window.CivicUI.escapeHtml(err.message)}</td></tr>`;
    }
  };

  document.getElementById('mcManageForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const id = document.getElementById('mcEditId').value;
    const workerId = document.getElementById('mcModalWorker').value;
    const status = document.getElementById('mcModalStatus').value;
    const priority = document.getElementById('mcModalPriority').value;
    const remarks = document.getElementById('mcModalRemarks').value.trim();
    const existing = complaintsCache.find((c) => c._id === id);

    try {
      if (workerId && workerId !== (existing?.assignedWorker?._id || '')) {
        await window.CivicAPI.patch(`/complaints/${id}/assign`, { workerId, priority, remarks });
      }
      if (status !== existing?.status || priority !== existing?.priority) {
        await window.CivicAPI.patch(`/complaints/${id}/status`, { status, priority, remarks });
      }
      manageModal.hide();
      window.CivicUI.showToast('Complaint updated successfully!', 'success');
      loadTable();
    } catch (err) {
      window.CivicUI.showToast(err.message, 'error');
    }
  });

  ['mcStatus', 'mcCategory', 'mcPriority', 'mcOverdueOnly'].forEach((id) => {
    document.getElementById(id).addEventListener('change', () => {
      currentPage = 1;
      loadTable();
    });
  });

  let searchTimer;
  document.getElementById('mcSearch').addEventListener('input', () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
      currentPage = 1;
      loadTable();
    }, 300);
  });

  document.getElementById('mcExportCsvBtn').addEventListener('click', () => {
    const p = buildQueryParams();
    p.set('format', 'csv');
    window.CivicAPI.downloadCsv(`/admin/reports?${p.toString()}`, 'civiclens-filtered-complaints.csv').catch(
      (err) => window.CivicUI.showToast(err.message, 'error')
    );
  });

  await initLookups();
  await loadTable();
});
