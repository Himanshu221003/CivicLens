document.addEventListener('DOMContentLoaded', () => {
  window.CivicUI.renderPublicNavbar('track');
  window.CivicUI.renderFooter();

  const form = document.getElementById('trackForm');
  const input = document.getElementById('trackCodeInput');
  const trackBtn = document.getElementById('trackBtn');
  const alertBox = document.getElementById('trackAlert');
  const resultBox = document.getElementById('trackResult');
  let map = null;
  let marker = null;

  const lookupComplaint = async (code) => {
    const cleanCode = code.trim().toUpperCase();
    if (!cleanCode) return;

    alertBox.classList.add('d-none');
    window.CivicUI.setButtonLoading(trackBtn, true, 'Searching...');

    try {
      const res = await window.CivicAPI.get(`/complaints/track/${encodeURIComponent(cleanCode)}`);
      const c = res.complaint;

      document.getElementById('resCode').textContent = c.complaintId;
      document.getElementById('resTitle').textContent = c.title;
      document.getElementById('resMeta').textContent = `${c.category} • Submitted ${window.CivicUI.formatDate(c.createdAt, true)}`;
      document.getElementById('resDescription').textContent = c.description;
      document.getElementById('resDept').textContent = c.department;
      document.getElementById('resWorker').textContent = c.assignedWorker?.name || 'Pending Assignment';
      document.getElementById('resDeadline').textContent = window.CivicUI.formatDate(c.deadline, true);
      document.getElementById('resSupporters').textContent = `${c.supportCount || 0} additional citizen(s)`;
      document.getElementById('resAddress').textContent = c.location?.address || '';
      document.getElementById('openFullDetailsLink').href = `/complaint-details.html?id=${encodeURIComponent(c.complaintId)}`;

      document.getElementById('resBadges').innerHTML = `
        ${window.CivicUI.statusBadge(c.status)}
        ${window.CivicUI.priorityBadge(c.priority)}
        ${c.isOverdue ? '<span class="cl-badge badge-overdue">Overdue</span>' : ''}
      `;

      const timelineEl = document.getElementById('resTimeline');
      timelineEl.innerHTML = (c.timeline || [])
        .slice()
        .reverse()
        .map(
          (item) => `
          <div class="cl-timeline-item">
            <span class="cl-timeline-dot"></span>
            <div class="d-flex justify-content-between align-items-center flex-wrap gap-1">
              <strong>${window.CivicUI.escapeHtml(item.newStatus)}</strong>
              <span class="small text-muted">${window.CivicUI.formatDate(item.timestamp, true)}</span>
            </div>
            <div class="small text-secondary">${window.CivicUI.escapeHtml(item.remarks || '')}</div>
            <div class="text-muted" style="font-size:0.76rem;">By ${window.CivicUI.escapeHtml(item.changedByName || 'System')} (${window.CivicUI.escapeHtml(item.changedByRole || 'system')})</div>
          </div>
        `
        )
        .join('');

      const allImgs = [...(c.images || []), ...(c.resolutionImages || [])];
      const imgGrid = document.getElementById('resImagesGrid');
      if (!allImgs.length) {
        imgGrid.innerHTML = `<div class="text-muted small">No photos attached to this complaint.</div>`;
      } else {
        imgGrid.innerHTML = allImgs
          .map(
            (img) => `
            <div class="cl-thumb" data-src="${window.CivicUI.escapeHtml(img.url)}" data-cap="${window.CivicUI.escapeHtml(img.stage || 'photo')}">
              <img src="${window.CivicUI.escapeHtml(img.url)}" alt="Complaint photo">
            </div>
          `
          )
          .join('');
        imgGrid.querySelectorAll('.cl-thumb').forEach((el) => {
          el.addEventListener('click', () => window.CivicUI.openImageModal(el.dataset.src, el.dataset.cap));
        });
      }

      resultBox.classList.remove('d-none');

      if (typeof c.location?.lat === 'number' && typeof c.location?.lng === 'number') {
        setTimeout(() => {
          if (!map) {
            map = L.map('trackMap').setView([c.location.lat, c.location.lng], 15);
            window.CivicUI.addMapTileLayer(map);
          } else {
            map.setView([c.location.lat, c.location.lng], 15);
          }
          if (marker) map.removeLayer(marker);
          marker = L.marker([c.location.lat, c.location.lng]).addTo(map);
          map.invalidateSize();
        }, 100);
      }
    } catch (err) {
      resultBox.classList.add('d-none');
      alertBox.textContent = err.message || 'Complaint not found.';
      alertBox.classList.remove('d-none');
    } finally {
      window.CivicUI.setButtonLoading(trackBtn, false);
    }
  };

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    lookupComplaint(input.value);
  });

  const params = new URLSearchParams(window.location.search);
  const initialId = params.get('id');
  if (initialId) {
    input.value = initialId;
    lookupComplaint(initialId);
  }
});
