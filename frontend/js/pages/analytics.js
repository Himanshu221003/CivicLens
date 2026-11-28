document.addEventListener('DOMContentLoaded', async () => {
  const user = await window.CivicAuth.requireAuth(['admin']);
  if (!user) return;

  window.CivicUI.initDashboardShell(user, 'analytics', 'Analytics & Reports');

  const map = L.map('analyticsHeatmap').setView([40.755, -73.984], 13);
  window.CivicUI.addMapTileLayer(map);
  const markersLayer = L.layerGroup().addTo(map);
  let heatLayer = null;

  const loadCategories = async () => {
    const res = await window.CivicAPI.get('/categories');
    const sel = document.getElementById('hmCategory');
    (res.categories || []).forEach((c) => {
      const opt = document.createElement('option');
      opt.value = c.name;
      opt.textContent = c.name;
      sel.appendChild(opt);
    });
  };

  const refreshHeatmap = async () => {
    const params = new URLSearchParams();
    const category = document.getElementById('hmCategory').value;
    const status = document.getElementById('hmStatus').value;
    const startDate = document.getElementById('hmStartDate').value;
    const endDate = document.getElementById('hmEndDate').value;

    if (category !== 'All') params.set('category', category);
    if (status !== 'All') params.set('status', status);
    if (startDate) params.set('startDate', startDate);
    if (endDate) params.set('endDate', endDate);

    const res = await window.CivicAPI.get(`/complaints/heatmap?${params.toString()}`);
    const points = res.points || [];

    markersLayer.clearLayers();
    if (heatLayer) {
      map.removeLayer(heatLayer);
      heatLayer = null;
    }

    const latLngs = [];
    const heatPts = [];

    points.forEach((p) => {
      if (typeof p.lat !== 'number' || typeof p.lng !== 'number') return;
      latLngs.push([p.lat, p.lng]);
      heatPts.push([p.lat, p.lng, p.weight || 0.6]);

      const marker = L.circleMarker([p.lat, p.lng], {
        radius: 7,
        color: '#ffffff',
        weight: 2,
        fillColor: p.isOverdue ? '#dc2626' : '#1d4ed8',
        fillOpacity: 0.85
      });
      marker.bindPopup(`
        <strong>${window.CivicUI.escapeHtml(p.complaintId)}</strong><br>
        ${window.CivicUI.escapeHtml(p.title)}<br>
        <small>${window.CivicUI.escapeHtml(p.category)} • ${window.CivicUI.escapeHtml(p.status)}</small><br>
        <a href="/complaint-details.html?id=${encodeURIComponent(p.complaintId)}">Inspect</a>
      `);
      marker.addTo(markersLayer);
    });

    if (typeof L.heatLayer === 'function' && heatPts.length) {
      heatLayer = L.heatLayer(heatPts, { radius: 28, blur: 20, maxZoom: 16 }).addTo(map);
    }
    if (latLngs.length) {
      map.fitBounds(latLngs, { padding: [40, 40], maxZoom: 14 });
    }
  };

  const loadAnalytics = async () => {
    const res = await window.CivicAPI.get('/admin/analytics');
    const a = res.analytics || {};

    document.getElementById('anAvgHours').textContent = `${a.avgResolutionHours || 0} hrs`;
    document.getElementById('anAvgRating').textContent = `${a.avgCitizenRating || 0} / 5`;
    document.getElementById('anTotalReviews').textContent = a.totalReviews || 0;

    new Chart(document.getElementById('anCatChart'), {
      type: 'bar',
      data: {
        labels: (a.byCategory || []).map((x) => x._id),
        datasets: [{ label: 'Complaints', data: (a.byCategory || []).map((x) => x.count), backgroundColor: '#1d4ed8', borderRadius: 6 }]
      },
      options: { plugins: { legend: { display: false } } }
    });

    new Chart(document.getElementById('anPriorityChart'), {
      type: 'pie',
      data: {
        labels: (a.byPriority || []).map((x) => x._id),
        datasets: [{ data: (a.byPriority || []).map((x) => x.count), backgroundColor: ['#64748b', '#0284c7', '#d97706', '#dc2626'] }]
      },
      options: { plugins: { legend: { position: 'bottom' } } }
    });

    document.getElementById('anDeptBody').innerHTML = (a.departmentPerformance || [])
      .map(
        (d) => `
        <tr>
          <td class="small fw-semibold">${window.CivicUI.escapeHtml(d._id)}</td>
          <td class="small">${d.total}</td>
          <td class="small text-success fw-bold">${d.resolved}</td>
          <td class="small text-danger">${d.overdue}</td>
          <td class="small">${d.avgRating ? d.avgRating.toFixed(1) + ' ★' : '—'}</td>
        </tr>
      `
      )
      .join('');

    document.getElementById('anWorkerBody').innerHTML = (a.workerPerformance || [])
      .map(
        (w) => `
        <tr>
          <td class="small fw-semibold">${window.CivicUI.escapeHtml(w.name)}</td>
          <td class="small">${window.CivicUI.escapeHtml(w.department || '—')}</td>
          <td class="small">${w.totalAssigned}</td>
          <td class="small text-success fw-bold">${w.completed}</td>
          <td class="small">${w.avgRating ? w.avgRating + ' ★' : '—'}</td>
        </tr>
      `
      )
      .join('');
  };

  document.getElementById('hmApplyBtn').addEventListener('click', refreshHeatmap);
  document.getElementById('anExportCsvBtn').addEventListener('click', () => {
    window.CivicAPI.downloadCsv('/admin/reports?format=csv', 'civiclens-analytics-report.csv').catch((err) =>
      window.CivicUI.showToast(err.message, 'error')
    );
  });

  await loadCategories();
  await Promise.all([loadAnalytics(), refreshHeatmap()]);
});
