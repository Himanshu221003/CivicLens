document.addEventListener('DOMContentLoaded', async () => {
  window.CivicUI.renderPublicNavbar('home');
  window.CivicUI.renderFooter();

  let map = null;
  let markersLayer = null;
  let heatLayer = null;
  let viewMode = 'both'; // 'markers' | 'heat' | 'both'

  const loadStats = async () => {
    try {
      const res = await window.CivicAPI.get('/complaints/public/stats');
      const s = res.stats || {};
      document.getElementById('statTotal').textContent = s.totalComplaints ?? 0;
      document.getElementById('statResolved').textContent = s.resolvedComplaints ?? 0;
      document.getElementById('statRate').textContent = `${s.resolutionRate ?? 0}%`;
      document.getElementById('statWorkers').textContent = s.activeWorkers ?? 0;
      document.getElementById('statRating').textContent = s.averageRating ? s.averageRating.toFixed(1) : 'N/A';
      return s.categoryCounts || [];
    } catch {
      return [];
    }
  };

  const loadCategories = async (categoryCounts = []) => {
    const grid = document.getElementById('categoriesGrid');
    const select = document.getElementById('mapCategoryFilter');
    const countMap = new Map(categoryCounts.map((c) => [c._id, c.count]));

    try {
      const res = await window.CivicAPI.get('/categories');
      const categories = res.categories || [];

      categories.forEach((cat) => {
        const opt = document.createElement('option');
        opt.value = cat.name;
        opt.textContent = cat.name;
        select.appendChild(opt);
      });

      grid.innerHTML = categories
        .map(
          (cat) => `
          <div class="col-sm-6 col-lg-3">
            <a href="/submit-complaint.html?category=${encodeURIComponent(cat.name)}" class="text-decoration-none">
              <div class="cl-card cl-card-hover p-4 h-100">
                <div class="d-flex justify-content-between align-items-start mb-3">
                  <div class="cl-stat-icon bg-primary-subtle text-primary">
                    <i class="fa-solid ${window.CivicUI.escapeHtml(cat.icon || 'fa-circle-exclamation')}"></i>
                  </div>
                  <span class="badge bg-light text-secondary border">${countMap.get(cat.name) || 0} reports</span>
                </div>
                <h6 class="fw-bold text-dark mb-1">${window.CivicUI.escapeHtml(cat.name)}</h6>
                <div class="small text-primary fw-semibold mb-2">${window.CivicUI.escapeHtml(cat.department)}</div>
                <p class="small text-muted mb-0">${window.CivicUI.escapeHtml(cat.description || '')}</p>
              </div>
            </a>
          </div>
        `
        )
        .join('');
    } catch {
      grid.innerHTML = `<div class="col-12 text-center text-danger">Unable to load categories.</div>`;
    }
  };

  const loadRecentAndTestimonials = async () => {
    const resolvedEl = document.getElementById('recentResolvedList');
    const testimonialsEl = document.getElementById('testimonialsList');

    try {
      const res = await window.CivicAPI.get('/complaints/public/recent');
      const resolved = res.recentResolved || [];
      const testimonials = res.testimonials || [];

      if (!resolved.length) {
        resolvedEl.innerHTML = `<div class="cl-card p-4 text-center text-muted">No resolved complaints yet.</div>`;
      } else {
        resolvedEl.innerHTML = resolved
          .slice(0, 4)
          .map(
            (c) => `
            <div class="cl-card p-3 cl-card-hover">
              <div class="d-flex justify-content-between align-items-start gap-2">
                <div>
                  <span class="small fw-bold text-primary">${window.CivicUI.escapeHtml(c.complaintId)}</span>
                  <h6 class="fw-bold mb-1">
                    <a href="/track-complaint.html?id=${encodeURIComponent(c.complaintId)}" class="text-dark">
                      ${window.CivicUI.escapeHtml(c.title)}
                    </a>
                  </h6>
                  <div class="small text-muted">
                    <i class="fa-solid fa-location-dot text-primary me-1"></i>${window.CivicUI.escapeHtml(c.location?.address || '')}
                  </div>
                </div>
                <div class="text-end">
                  ${window.CivicUI.statusBadge(c.status)}
                  <div class="small text-muted mt-1">${window.CivicUI.formatDate(c.resolvedAt || c.updatedAt)}</div>
                </div>
              </div>
            </div>
          `
          )
          .join('');
      }

      if (!testimonials.length) {
        testimonialsEl.innerHTML = `<div class="cl-card p-4 text-center text-muted">Citizen reviews will appear after resolved complaints are rated.</div>`;
      } else {
        testimonialsEl.innerHTML = testimonials
          .slice(0, 3)
          .map((t) => {
            const stars = '★'.repeat(t.feedback?.rating || 5) + '☆'.repeat(5 - (t.feedback?.rating || 5));
            return `
              <div class="cl-card p-3">
                <div class="d-flex justify-content-between align-items-center mb-2">
                  <div class="d-flex align-items-center gap-2">
                    ${window.CivicUI.renderAvatar(t.citizen || { name: 'Citizen' })}
                    <div>
                      <div class="fw-bold small">${window.CivicUI.escapeHtml(t.citizen?.name || 'Verified Citizen')}</div>
                      <div class="text-muted" style="font-size:0.75rem;">${window.CivicUI.escapeHtml(t.category)}</div>
                    </div>
                  </div>
                  <span class="text-warning fw-bold">${stars}</span>
                </div>
                <p class="small text-secondary mb-1">"${window.CivicUI.escapeHtml(t.feedback?.comment)}"</p>
                <div class="small text-muted">Ticket: <strong>${window.CivicUI.escapeHtml(t.complaintId)}</strong></div>
              </div>
            `;
          })
          .join('');
      }
    } catch {
      resolvedEl.innerHTML = `<div class="cl-card p-4 text-center text-muted">Could not load recent resolutions.</div>`;
    }
  };

  const initMap = () => {
    map = L.map('landingHeatmap').setView([40.755, -73.984], 13);
    window.CivicUI.addMapTileLayer(map);
    markersLayer = L.layerGroup().addTo(map);
  };

  const refreshHeatmap = async () => {
    const category = document.getElementById('mapCategoryFilter').value;
    const status = document.getElementById('mapStatusFilter').value;
    const params = new URLSearchParams();
    if (category !== 'All') params.set('category', category);
    if (status !== 'All') params.set('status', status);

    try {
      const res = await window.CivicAPI.get(`/complaints/heatmap?${params.toString()}`);
      const points = res.points || [];

      markersLayer.clearLayers();
      if (heatLayer) {
        map.removeLayer(heatLayer);
        heatLayer = null;
      }

      const latLngs = [];
      const heatPoints = [];

      points.forEach((p) => {
        if (typeof p.lat !== 'number' || typeof p.lng !== 'number') return;
        latLngs.push([p.lat, p.lng]);
        heatPoints.push([p.lat, p.lng, p.weight || 0.6]);

        if (viewMode === 'markers' || viewMode === 'both') {
          const color =
            p.status === 'Resolved' || p.status === 'Closed'
              ? '#059669'
              : p.isOverdue || p.priority === 'Critical'
                ? '#dc2626'
                : '#1d4ed8';

          const marker = L.circleMarker([p.lat, p.lng], {
            radius: 8,
            color: '#ffffff',
            weight: 2,
            fillColor: color,
            fillOpacity: 0.9
          });
          marker.bindPopup(`
            <div style="min-width:200px;">
              <div class="fw-bold text-primary small">${window.CivicUI.escapeHtml(p.complaintId)}</div>
              <div class="fw-bold mb-1">${window.CivicUI.escapeHtml(p.title)}</div>
              <div class="small text-muted mb-1">${window.CivicUI.escapeHtml(p.category)} • ${window.CivicUI.escapeHtml(p.status)}</div>
              <a href="/track-complaint.html?id=${encodeURIComponent(p.complaintId)}" class="small fw-semibold">View Status &rarr;</a>
            </div>
          `);
          marker.addTo(markersLayer);
        }
      });

      if ((viewMode === 'heat' || viewMode === 'both') && typeof L.heatLayer === 'function' && heatPoints.length) {
        heatLayer = L.heatLayer(heatPoints, { radius: 28, blur: 20, maxZoom: 16 }).addTo(map);
      }

      if (latLngs.length) {
        map.fitBounds(latLngs, { padding: [40, 40], maxZoom: 14 });
      }
    } catch {
      // ignore map load error
    }
  };

  initMap();
  const catCounts = await loadStats();
  await Promise.all([loadCategories(catCounts), loadRecentAndTestimonials(), refreshHeatmap()]);

  document.getElementById('mapCategoryFilter').addEventListener('change', refreshHeatmap);
  document.getElementById('mapStatusFilter').addEventListener('change', refreshHeatmap);

  const markersBtn = document.getElementById('toggleMarkersBtn');
  const heatBtn = document.getElementById('toggleHeatBtn');
  markersBtn.addEventListener('click', () => {
    viewMode = 'markers';
    markersBtn.classList.add('active');
    heatBtn.classList.remove('active');
    refreshHeatmap();
  });
  heatBtn.addEventListener('click', () => {
    viewMode = 'heat';
    heatBtn.classList.add('active');
    markersBtn.classList.remove('active');
    refreshHeatmap();
  });
});
