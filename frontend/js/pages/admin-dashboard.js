document.addEventListener('DOMContentLoaded', async () => {
  const user = await window.CivicAuth.requireAuth(['admin']);
  if (!user) return;

  window.CivicUI.initDashboardShell(user, 'admin-dashboard', 'Admin Dashboard');

  let catChart = null;
  let statusChart = null;
  let trendChart = null;

  const loadDashboard = async () => {
    try {
      const [dashRes, analyticsRes] = await Promise.all([
        window.CivicAPI.get('/admin/dashboard'),
        window.CivicAPI.get('/admin/analytics')
      ]);

      const s = dashRes.summary || {};
      document.getElementById('admTotal').textContent = s.totalComplaints ?? 0;
      document.getElementById('admPending').textContent = s.pendingComplaints ?? 0;
      document.getElementById('admAssigned').textContent = s.assignedComplaints ?? 0;
      document.getElementById('admInProgress').textContent = s.inProgressComplaints ?? 0;
      document.getElementById('admResolved').textContent = s.resolvedComplaints ?? 0;
      document.getElementById('admOverdue').textContent = s.overdueComplaints ?? 0;

      // Overdue panel
      const overdueList = dashRes.overdueList || [];
      const overduePanel = document.getElementById('overduePanel');
      if (overdueList.length) {
        overduePanel.classList.remove('d-none');
        document.getElementById('overdueTableBody').innerHTML = overdueList
          .map(
            (c) => `
            <tr>
              <td class="fw-bold text-primary small">${window.CivicUI.escapeHtml(c.complaintId)}</td>
              <td class="small">${window.CivicUI.escapeHtml(c.title)}</td>
              <td>${window.CivicUI.priorityBadge(c.priority)}</td>
              <td><span class="badge bg-danger">Level ${c.escalationLevel || 1}</span></td>
              <td class="small">${window.CivicUI.escapeHtml(c.assignedWorker?.name || 'Unassigned')}</td>
              <td class="small text-danger">${window.CivicUI.formatDate(c.deadline, true)}</td>
              <td><a href="/complaint-details.html?id=${encodeURIComponent(c.complaintId)}" class="btn btn-sm btn-outline-danger py-0">Inspect</a></td>
            </tr>
          `
          )
          .join('');
      } else {
        overduePanel.classList.add('d-none');
      }

      // Recent complaints table
      const recent = dashRes.recentComplaints || [];
      document.getElementById('recentComplaintsBody').innerHTML = recent
        .map(
          (c) => `
          <tr>
            <td class="fw-bold text-primary small">${window.CivicUI.escapeHtml(c.complaintId)}</td>
            <td>
              <div class="fw-semibold small">${window.CivicUI.escapeHtml(c.title)}</div>
              <div class="text-muted" style="font-size:0.75rem;">${window.CivicUI.escapeHtml(c.category)}</div>
            </td>
            <td>${window.CivicUI.statusBadge(c.status)}</td>
            <td>${window.CivicUI.priorityBadge(c.priority)}</td>
            <td><a href="/complaint-details.html?id=${encodeURIComponent(c.complaintId)}" class="btn btn-sm btn-light border">Open</a></td>
          </tr>
        `
        )
        .join('');

      const a = analyticsRes.analytics || {};

      // Worker performance
      const workers = a.workerPerformance || [];
      document.getElementById('workerPerfList').innerHTML = workers.length
        ? workers
            .slice(0, 5)
            .map(
              (w) => `
              <div class="d-flex justify-content-between align-items-center p-2 rounded bg-light border small">
                <div>
                  <div class="fw-bold">${window.CivicUI.escapeHtml(w.name)}</div>
                  <div class="text-muted" style="font-size:0.75rem;">${window.CivicUI.escapeHtml(w.department || 'Field Crew')}</div>
                </div>
                <div class="text-end">
                  <span class="badge bg-success-subtle text-success">${w.completed}/${w.totalAssigned} resolved</span>
                  <div class="text-muted" style="font-size:0.72rem;">Rating: ${w.avgRating || 'N/A'} ★</div>
                </div>
              </div>
            `
            )
            .join('')
        : '<div class="small text-muted">No worker performance records yet.</div>';

      // Department performance
      const depts = a.departmentPerformance || [];
      document.getElementById('deptPerfList').innerHTML = depts.length
        ? depts
            .slice(0, 5)
            .map(
              (d) => `
              <div class="d-flex justify-content-between align-items-center p-2 rounded bg-light border small">
                <div class="fw-semibold">${window.CivicUI.escapeHtml(d._id)}</div>
                <div>
                  <span class="badge bg-primary-subtle text-primary">${d.resolved}/${d.total} resolved</span>
                  ${d.overdue ? `<span class="badge bg-danger-subtle text-danger ms-1">${d.overdue} overdue</span>` : ''}
                </div>
              </div>
            `
            )
            .join('')
        : '<div class="small text-muted">No department data yet.</div>';

      // Charts
      const palette = ['#1d4ed8', '#0284c7', '#059669', '#d97706', '#dc2626', '#7c3aed', '#0d9488', '#475569'];

      if (catChart) catChart.destroy();
      catChart = new Chart(document.getElementById('dashCategoryChart'), {
        type: 'bar',
        data: {
          labels: (a.byCategory || []).map((x) => x._id),
          datasets: [{ label: 'Complaints', data: (a.byCategory || []).map((x) => x.count), backgroundColor: '#1d4ed8', borderRadius: 6 }]
        },
        options: { plugins: { legend: { display: false } }, scales: { x: { ticks: { font: { size: 10 } } } } }
      });

      if (statusChart) statusChart.destroy();
      statusChart = new Chart(document.getElementById('dashStatusChart'), {
        type: 'doughnut',
        data: {
          labels: (a.byStatus || []).map((x) => x._id),
          datasets: [{ data: (a.byStatus || []).map((x) => x.count), backgroundColor: palette }]
        },
        options: { plugins: { legend: { position: 'bottom', labels: { boxWidth: 12, font: { size: 11 } } } } }
      });

      if (trendChart) trendChart.destroy();
      const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
      trendChart = new Chart(document.getElementById('dashTrendChart'), {
        type: 'line',
        data: {
          labels: (a.monthlyTrends || []).map((m) => `${monthNames[(m._id.month || 1) - 1]} ${m._id.year}`),
          datasets: [
            { label: 'Reported', data: (a.monthlyTrends || []).map((m) => m.total), borderColor: '#1d4ed8', tension: 0.3 },
            { label: 'Resolved', data: (a.monthlyTrends || []).map((m) => m.resolved), borderColor: '#059669', tension: 0.3 }
          ]
        },
        options: { plugins: { legend: { position: 'bottom' } } }
      });
    } catch (err) {
      window.CivicUI.showToast(err.message, 'error');
    }
  };

  document.getElementById('exportAdminCsvBtn').addEventListener('click', () => {
    window.CivicAPI.downloadCsv('/admin/reports?format=csv', 'civiclens-complaints-report.csv').catch((err) =>
      window.CivicUI.showToast(err.message, 'error')
    );
  });

  window.addEventListener('civiclens:update', loadDashboard);
  await loadDashboard();
});
