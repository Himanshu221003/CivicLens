document.addEventListener('DOMContentLoaded', async () => {
  const user = await window.CivicAuth.requireAuth();
  if (!user) return;

  window.CivicUI.initDashboardShell(user, '', 'Complaint Details');
  document.getElementById('backToPortalLink').href = window.CivicAuth.getDashboardUrl(user.role);

  const idParam = new URLSearchParams(window.location.search).get('id');
  const alertBox = document.getElementById('detailsAlert');
  const contentBox = document.getElementById('detailsContent');

  if (!idParam) {
    alertBox.textContent = 'No complaint ID specified in URL.';
    alertBox.classList.remove('d-none');
    return;
  }

  let complaint = null;
  let isOwner = false;
  let hasSupported = false;
  let selectedRating = 5;
  let map = null;
  let marker = null;

  const renderPhotoGrid = (elId, photos, emptyMsg) => {
    const el = document.getElementById(elId);
    if (!photos || !photos.length) {
      el.innerHTML = `<div class="small text-muted">${emptyMsg}</div>`;
      return;
    }
    el.innerHTML = photos
      .map(
        (img) => `
        <div class="cl-thumb" data-src="${window.CivicUI.escapeHtml(img.url)}" data-cap="${window.CivicUI.escapeHtml(img.caption || img.stage || 'Photo')}">
          <img src="${window.CivicUI.escapeHtml(img.url)}" alt="Photo">
          <span class="badge bg-dark bg-opacity-75 position-absolute bottom-0 start-0 m-1 text-capitalize" style="font-size:0.68rem;">${window.CivicUI.escapeHtml(img.stage || 'issue')}</span>
        </div>
      `
      )
      .join('');
    el.querySelectorAll('.cl-thumb').forEach((card) => {
      card.addEventListener('click', () => window.CivicUI.openImageModal(card.dataset.src, card.dataset.cap));
    });
  };

  const loadWorkersForAdmin = async () => {
    if (user.role !== 'admin') return;
    try {
      const res = await window.CivicAPI.get('/admin/users?role=worker&status=active');
      const select = document.getElementById('assignWorkerSelect');
      select.innerHTML = '<option value="">Select worker...</option>';
      (res.users || []).forEach((w) => {
        const opt = document.createElement('option');
        opt.value = w._id;
        opt.textContent = `${w.name} (${w.department || 'General'})`;
        select.appendChild(opt);
      });
      if (complaint?.assignedWorker?._id) {
        select.value = complaint.assignedWorker._id;
      }
    } catch {
      // ignore
    }
  };

  const renderComplaint = () => {
    const c = complaint;
    document.getElementById('detCode').textContent = c.complaintId;
    document.getElementById('detTitle').textContent = c.title;
    document.getElementById('detSubMeta').textContent = `Submitted ${window.CivicUI.formatDate(c.createdAt, true)} • ${c.supportCount || 0} supporter(s)`;
    document.getElementById('detDescription').textContent = c.description;
    document.getElementById('detCategory').textContent = c.category;
    document.getElementById('detDepartment').textContent = c.department;
    document.getElementById('detCitizen').textContent = c.citizen?.name || 'Citizen';
    document.getElementById('detWorker').textContent = c.assignedWorker
      ? `${c.assignedWorker.name} (${c.assignedWorker.department || 'Field Crew'})`
      : 'Unassigned';
    document.getElementById('detDeadline').textContent = window.CivicUI.formatDate(c.deadline, true);
    document.getElementById('detEscalation').textContent = `Level ${c.escalationLevel || 0}`;
    document.getElementById('detAddress').textContent = [c.location?.address, c.location?.landmark, c.location?.ward]
      .filter(Boolean)
      .join(' • ');

    document.getElementById('detBadges').innerHTML = `
      ${window.CivicUI.statusBadge(c.status)}
      ${window.CivicUI.priorityBadge(c.priority)}
      ${c.isOverdue ? '<span class="cl-badge badge-overdue">Overdue</span>' : ''}
    `;

    renderPhotoGrid('issuePhotosGrid', c.images, 'No citizen photos uploaded.');
    renderPhotoGrid('resolutionPhotosGrid', c.resolutionImages, 'No field work photos uploaded yet.');

    document.getElementById('detTimeline').innerHTML = (c.timeline || [])
      .slice()
      .reverse()
      .map(
        (t) => `
        <div class="cl-timeline-item">
          <span class="cl-timeline-dot"></span>
          <div class="d-flex justify-content-between flex-wrap gap-1">
            <strong>${window.CivicUI.escapeHtml(t.newStatus)}</strong>
            <span class="small text-muted">${window.CivicUI.formatDate(t.timestamp, true)}</span>
          </div>
          <div class="small text-secondary">${window.CivicUI.escapeHtml(t.remarks || '')}</div>
          <div class="text-muted" style="font-size:0.76rem;">
            ${t.previousStatus ? `From ${window.CivicUI.escapeHtml(t.previousStatus)} • ` : ''}
            By ${window.CivicUI.escapeHtml(t.changedByName || 'System')} (${window.CivicUI.escapeHtml(t.changedByRole || '')})
          </div>
        </div>
      `
      )
      .join('');

    // Citizen / General Quick Actions
    const quickEl = document.getElementById('citizenQuickActions');
    quickEl.innerHTML = '';

    if (!isOwner && user.role === 'citizen') {
      const supBtn = document.createElement('button');
      supBtn.className = `btn btn-sm ${hasSupported ? 'btn-success' : 'btn-outline-primary'}`;
      supBtn.disabled = hasSupported;
      supBtn.innerHTML = `<i class="fa-solid fa-thumbs-up me-1"></i>${hasSupported ? 'Supported' : 'Support This Complaint'}`;
      supBtn.addEventListener('click', async () => {
        try {
          const res = await window.CivicAPI.post(`/complaints/${c._id}/support`, {});
          window.CivicUI.showToast(res.message, 'success');
          loadComplaint();
        } catch (err) {
          window.CivicUI.showToast(err.message, 'error');
        }
      });
      quickEl.appendChild(supBtn);
    }

    if (isOwner && c.status === 'Resolved') {
      const closeBtn = document.createElement('button');
      closeBtn.className = 'btn btn-sm btn-success';
      closeBtn.innerHTML = '<i class="fa-solid fa-check-double me-1"></i>Confirm & Close';
      closeBtn.addEventListener('click', async () => {
        try {
          await window.CivicAPI.patch(`/complaints/${c._id}/status`, {
            status: 'Closed',
            remarks: 'Citizen confirmed resolution and closed the complaint.'
          });
          window.CivicUI.showToast('Complaint closed!', 'success');
          loadComplaint();
        } catch (err) {
          window.CivicUI.showToast(err.message, 'error');
        }
      });
      quickEl.appendChild(closeBtn);
    }

    if ((isOwner || user.role === 'admin') && ['Resolved', 'Closed'].includes(c.status)) {
      const reopenBtn = document.createElement('button');
      reopenBtn.className = 'btn btn-sm btn-outline-warning';
      reopenBtn.innerHTML = '<i class="fa-solid fa-rotate-left me-1"></i>Reopen Complaint';
      reopenBtn.addEventListener('click', async () => {
        const reason = window.prompt('Please explain why this complaint should be reopened:');
        if (reason === null) return;
        try {
          await window.CivicAPI.post(`/complaints/${c._id}/reopen`, { remarks: reason });
          window.CivicUI.showToast('Complaint reopened.', 'warning');
          loadComplaint();
        } catch (err) {
          window.CivicUI.showToast(err.message, 'error');
        }
      });
      quickEl.appendChild(reopenBtn);
    }

    // Feedback Section
    const fbCard = document.getElementById('feedbackSectionCard');
    const fbDisplay = document.getElementById('feedbackDisplay');
    const fbForm = document.getElementById('feedbackForm');

    if (c.feedback && c.feedback.rating) {
      fbCard.classList.remove('d-none');
      fbDisplay.classList.remove('d-none');
      fbForm.classList.add('d-none');
      const stars = '★'.repeat(c.feedback.rating) + '☆'.repeat(5 - c.feedback.rating);
      fbDisplay.innerHTML = `
        <div class="p-3 rounded-3 bg-light border">
          <div class="text-warning fs-5 mb-1">${stars} <span class="text-dark small fw-bold ms-1">${c.feedback.rating}/5</span></div>
          <p class="mb-2 small">${window.CivicUI.escapeHtml(c.feedback.comment || 'No written comment.')}</p>
          <div class="cl-thumb-grid" id="fbPhotos"></div>
        </div>
      `;
      if (c.feedback.images?.length) {
        renderPhotoGrid('fbPhotos', c.feedback.images, '');
      }
    } else if (isOwner && ['Resolved', 'Closed'].includes(c.status)) {
      fbCard.classList.remove('d-none');
      fbForm.classList.remove('d-none');
      fbDisplay.classList.add('d-none');
    } else {
      fbCard.classList.add('d-none');
    }

    // Admin Panel
    const adminPanel = document.getElementById('adminActionPanel');
    if (user.role === 'admin') {
      adminPanel.classList.remove('d-none');
      document.getElementById('adminStatusSelect').value = c.status;
      document.getElementById('adminPrioritySelect').value = c.priority;
      document.getElementById('internalRemarksList').innerHTML = (c.internalRemarks || [])
        .slice()
        .reverse()
        .map(
          (r) => `
          <div class="p-2 rounded bg-light border small">
            <div>${window.CivicUI.escapeHtml(r.remark)}</div>
            <div class="text-muted" style="font-size:0.72rem;">${window.CivicUI.escapeHtml(r.addedByName || 'Staff')} • ${window.CivicUI.formatRelativeTime(r.createdAt)}</div>
          </div>
        `
        )
        .join('');
    }

    // Worker Panel
    const workerPanel = document.getElementById('workerActionPanel');
    if (user.role === 'worker' && c.assignedWorker?._id === user._id) {
      workerPanel.classList.remove('d-none');
      const quickBtns = document.getElementById('workerQuickBtns');
      quickBtns.innerHTML = '';

      if (['Assigned', 'Reopened'].includes(c.status)) {
        if (c.workerAcceptanceStatus !== 'Accepted') {
          const accBtn = document.createElement('button');
          accBtn.className = 'btn btn-sm btn-primary';
          accBtn.textContent = 'Accept Assigned Task';
          accBtn.addEventListener('click', async () => {
            await window.CivicAPI.patch(`/worker/tasks/${c._id}/accept`, {});
            window.CivicUI.showToast('Task accepted!', 'success');
            loadComplaint();
          });
          quickBtns.appendChild(accBtn);

          const rejBtn = document.createElement('button');
          rejBtn.className = 'btn btn-sm btn-outline-danger';
          rejBtn.textContent = 'Decline Task';
          rejBtn.addEventListener('click', async () => {
            const reason = window.prompt('Reason for declining this task:');
            if (!reason) return;
            await window.CivicAPI.patch(`/worker/tasks/${c._id}/reject`, { remarks: reason });
            window.CivicUI.showToast('Task declined.', 'warning');
            window.location.href = '/worker-dashboard.html';
          });
          quickBtns.appendChild(rejBtn);
        }

        const startBtn = document.createElement('button');
        startBtn.className = 'btn btn-sm btn-info text-white';
        startBtn.textContent = 'Start On-Site Work';
        startBtn.addEventListener('click', async () => {
          await window.CivicAPI.patch(`/worker/tasks/${c._id}/start`, {});
          window.CivicUI.showToast('Status updated to In Progress.', 'success');
          loadComplaint();
        });
        quickBtns.appendChild(startBtn);
      }

      document.getElementById('workerProgressForm').classList.toggle(
        'd-none',
        ['Resolved', 'Closed', 'Rejected'].includes(c.status)
      );
    }

    // Map
    if (typeof c.location?.lat === 'number' && typeof c.location?.lng === 'number') {
      setTimeout(() => {
        if (!map) {
          map = L.map('detMap').setView([c.location.lat, c.location.lng], 15);
          window.CivicUI.addMapTileLayer(map);
        } else {
          map.setView([c.location.lat, c.location.lng], 15);
        }
        if (marker) map.removeLayer(marker);
        marker = L.marker([c.location.lat, c.location.lng]).addTo(map);
        map.invalidateSize();
      }, 100);
    }
  };

  const loadComplaint = async () => {
    try {
      const res = await window.CivicAPI.get(`/complaints/${encodeURIComponent(idParam)}`);
      complaint = res.complaint;
      isOwner = res.isOwner;
      hasSupported = res.hasSupported;
      contentBox.classList.remove('d-none');
      renderComplaint();
      await loadWorkersForAdmin();

      const sock = window.CivicNotifications.getSocket();
      if (sock && complaint?._id) {
        sock.emit('complaint:subscribe', complaint._id);
      }
    } catch (err) {
      alertBox.textContent = err.message || 'Unable to load complaint.';
      alertBox.classList.remove('d-none');
    }
  };

  // Star Rating Picker
  const stars = document.querySelectorAll('#starRatingPicker i');
  const updateStars = (val) => {
    selectedRating = val;
    stars.forEach((s) => {
      s.classList.toggle('active', Number(s.dataset.val) <= val);
    });
  };
  updateStars(5);
  stars.forEach((s) => s.addEventListener('click', () => updateStars(Number(s.dataset.val))));

  document.getElementById('feedbackForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData();
    fd.append('rating', selectedRating);
    fd.append('comment', document.getElementById('feedbackComment').value.trim());
    Array.from(document.getElementById('feedbackImages').files || []).forEach((f) =>
      fd.append('images', f)
    );
    try {
      await window.CivicAPI.post(`/complaints/${complaint._id}/feedback`, fd);
      window.CivicUI.showToast('Thank you for your feedback!', 'success');
      loadComplaint();
    } catch (err) {
      window.CivicUI.showToast(err.message, 'error');
    }
  });

  // Admin Form Handlers
  document.getElementById('adminAssignForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const workerId = document.getElementById('assignWorkerSelect').value;
    if (!workerId) return;
    try {
      await window.CivicAPI.patch(`/complaints/${complaint._id}/assign`, {
        workerId,
        remarks: document.getElementById('assignRemarks').value.trim()
      });
      window.CivicUI.showToast('Worker assigned!', 'success');
      loadComplaint();
    } catch (err) {
      window.CivicUI.showToast(err.message, 'error');
    }
  });

  document.getElementById('adminStatusForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await window.CivicAPI.patch(`/complaints/${complaint._id}/status`, {
        status: document.getElementById('adminStatusSelect').value,
        priority: document.getElementById('adminPrioritySelect').value,
        remarks: document.getElementById('adminStatusRemarks').value.trim()
      });
      window.CivicUI.showToast('Status and priority updated!', 'success');
      document.getElementById('adminStatusRemarks').value = '';
      loadComplaint();
    } catch (err) {
      window.CivicUI.showToast(err.message, 'error');
    }
  });

  document.getElementById('internalRemarkForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const input = document.getElementById('internalRemarkInput');
    if (!input.value.trim()) return;
    try {
      await window.CivicAPI.post(`/complaints/${complaint._id}/remarks`, { remark: input.value.trim() });
      input.value = '';
      window.CivicUI.showToast('Internal remark added.', 'success');
      loadComplaint();
    } catch (err) {
      window.CivicUI.showToast(err.message, 'error');
    }
  });

  // Worker Form Handlers
  document.getElementById('workerProgressForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData();
    fd.append('stage', document.getElementById('workerPhotoStage').value);
    fd.append('remarks', document.getElementById('workerProgressRemarks').value.trim());
    Array.from(document.getElementById('workerProgressFiles').files || []).forEach((f) =>
      fd.append('images', f)
    );
    try {
      await window.CivicAPI.patch(`/worker/tasks/${complaint._id}/progress`, fd);
      document.getElementById('workerProgressRemarks').value = '';
      document.getElementById('workerProgressFiles').value = '';
      window.CivicUI.showToast('Progress update saved!', 'success');
      loadComplaint();
    } catch (err) {
      window.CivicUI.showToast(err.message, 'error');
    }
  });

  document.getElementById('workerMarkResolvedBtn').addEventListener('click', async () => {
    const fd = new FormData();
    fd.append('remarks', document.getElementById('workerProgressRemarks').value.trim());
    Array.from(document.getElementById('workerProgressFiles').files || []).forEach((f) =>
      fd.append('images', f)
    );
    try {
      await window.CivicAPI.patch(`/worker/tasks/${complaint._id}/resolve`, fd);
      window.CivicUI.showToast('Complaint marked as Resolved!', 'success');
      loadComplaint();
    } catch (err) {
      window.CivicUI.showToast(err.message, 'error');
    }
  });

  window.addEventListener('civiclens:update', loadComplaint);
  await loadComplaint();
});
