document.addEventListener('DOMContentLoaded', async () => {
  const user = await window.CivicAuth.requireAuth(['worker']);
  if (!user) return;

  window.CivicUI.initDashboardShell(user, 'worker-dashboard', 'Field Worker Dashboard');

  let currentStatus = 'All';
  let currentSearch = '';
  const modalEl = document.getElementById('workerActionModal');
  const actionModal = new bootstrap.Modal(modalEl);

  const openTaskModal = (taskId, actionType, title, defaultStage = 'progress') => {
    document.getElementById('workerModalTaskId').value = taskId;
    document.getElementById('workerModalActionType').value = actionType;
    document.getElementById('workerModalTitle').textContent = title;
    document.getElementById('workerModalRemarks').value = '';
    document.getElementById('workerModalFiles').value = '';
    document.getElementById('workerModalStage').value = defaultStage;

    const showFiles = ['start', 'progress', 'resolve'].includes(actionType);
    document.getElementById('workerFileWrap').classList.toggle('d-none', !showFiles);
    document.getElementById('workerStageWrap').classList.toggle('d-none', actionType !== 'progress');
    document.getElementById('workerRemarksLabel').textContent =
      actionType === 'reject' ? 'Reason for Declining *' : 'Field Remarks';
    document.getElementById('workerModalRemarks').required = actionType === 'reject';

    actionModal.show();
  };

  const loadTasks = async () => {
    const listEl = document.getElementById('workerTasksList');
    const params = new URLSearchParams({ status: currentStatus });
    if (currentSearch.trim()) params.set('search', currentSearch.trim());

    try {
      const res = await window.CivicAPI.get(`/worker/tasks?${params.toString()}`);
      const s = res.summary || {};
      document.getElementById('wTotal').textContent = s.totalAssigned ?? 0;
      document.getElementById('wPending').textContent = s.pendingTasks ?? 0;
      document.getElementById('wInProgress').textContent = s.inProgressTasks ?? 0;
      document.getElementById('wCompleted').textContent = s.completedTasks ?? 0;

      const tasks = res.tasks || [];
      if (!tasks.length) {
        listEl.innerHTML = `
          <div class="cl-empty-state">
            <i class="fa-solid fa-clipboard-check"></i>
            <h6 class="fw-bold text-dark">No tasks in this view</h6>
            <p class="small mb-0">New assignments from administrators will appear here in real time.</p>
          </div>
        `;
        return;
      }

      listEl.innerHTML = tasks
        .map((t) => {
          const isPendingAck = ['Assigned', 'Reopened'].includes(t.status) && t.workerAcceptanceStatus !== 'Accepted';
          const canStart = ['Assigned', 'Reopened'].includes(t.status);
          const isInProgress = t.status === 'In Progress';
          const isFinished = ['Resolved', 'Closed', 'Rejected'].includes(t.status);

          return `
            <div class="border rounded-3 p-3 bg-white">
              <div class="d-flex flex-wrap justify-content-between align-items-start gap-2 mb-2">
                <div>
                  <span class="small fw-bold text-primary">${window.CivicUI.escapeHtml(t.complaintId)}</span>
                  <h6 class="fw-bold mb-1">
                    <a href="/complaint-details.html?id=${encodeURIComponent(t.complaintId)}" class="text-dark">
                      ${window.CivicUI.escapeHtml(t.title)}
                    </a>
                  </h6>
                  <div class="small text-muted">
                    <i class="fa-solid fa-location-dot text-primary me-1"></i>${window.CivicUI.escapeHtml(t.location?.address || '')}
                  </div>
                </div>
                <div class="d-flex flex-wrap gap-1">
                  ${window.CivicUI.statusBadge(t.status)}
                  ${window.CivicUI.priorityBadge(t.priority)}
                  ${t.isOverdue ? '<span class="cl-badge badge-overdue">Overdue</span>' : ''}
                </div>
              </div>

              <div class="small text-secondary mb-3">${window.CivicUI.escapeHtml(t.description.slice(0, 160))}${t.description.length > 160 ? '...' : ''}</div>

              <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 pt-2 border-top">
                <div class="small text-muted">
                  <i class="fa-regular fa-clock me-1"></i>Deadline: <strong>${window.CivicUI.formatDate(t.deadline, true)}</strong>
                </div>
                <div class="d-flex flex-wrap gap-2">
                  ${
                    isPendingAck
                      ? `<button class="btn btn-sm btn-primary act-accept" data-id="${t._id}">Accept</button>
                         <button class="btn btn-sm btn-outline-danger act-reject" data-id="${t._id}" data-code="${window.CivicUI.escapeHtml(t.complaintId)}">Decline</button>`
                      : ''
                  }
                  ${
                    canStart
                      ? `<button class="btn btn-sm btn-info text-white act-start" data-id="${t._id}" data-code="${window.CivicUI.escapeHtml(t.complaintId)}">Start Work</button>`
                      : ''
                  }
                  ${
                    isInProgress
                      ? `<button class="btn btn-sm btn-outline-primary act-progress" data-id="${t._id}" data-code="${window.CivicUI.escapeHtml(t.complaintId)}">Add Progress</button>`
                      : ''
                  }
                  ${
                    !isFinished
                      ? `<button class="btn btn-sm btn-success act-resolve" data-id="${t._id}" data-code="${window.CivicUI.escapeHtml(t.complaintId)}">Mark Resolved</button>`
                      : ''
                  }
                  <a href="/complaint-details.html?id=${encodeURIComponent(t.complaintId)}" class="btn btn-sm btn-light border">Details</a>
                </div>
              </div>
            </div>
          `;
        })
        .join('');

      listEl.querySelectorAll('.act-accept').forEach((btn) => {
        btn.addEventListener('click', async () => {
          try {
            await window.CivicAPI.patch(`/worker/tasks/${btn.dataset.id}/accept`, {});
            window.CivicUI.showToast('Task accepted!', 'success');
            loadTasks();
          } catch (err) {
            window.CivicUI.showToast(err.message, 'error');
          }
        });
      });

      listEl.querySelectorAll('.act-reject').forEach((btn) => {
        btn.addEventListener('click', () =>
          openTaskModal(btn.dataset.id, 'reject', `Decline ${btn.dataset.code}`)
        );
      });

      listEl.querySelectorAll('.act-start').forEach((btn) => {
        btn.addEventListener('click', () =>
          openTaskModal(btn.dataset.id, 'start', `Start Work: ${btn.dataset.code}`, 'before')
        );
      });

      listEl.querySelectorAll('.act-progress').forEach((btn) => {
        btn.addEventListener('click', () =>
          openTaskModal(btn.dataset.id, 'progress', `Progress Update: ${btn.dataset.code}`, 'progress')
        );
      });

      listEl.querySelectorAll('.act-resolve').forEach((btn) => {
        btn.addEventListener('click', () =>
          openTaskModal(btn.dataset.id, 'resolve', `Resolve Task: ${btn.dataset.code}`, 'after')
        );
      });
    } catch (err) {
      listEl.innerHTML = `<div class="alert alert-danger small">${window.CivicUI.escapeHtml(err.message)}</div>`;
    }
  };

  document.getElementById('workerModalForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const taskId = document.getElementById('workerModalTaskId').value;
    const action = document.getElementById('workerModalActionType').value;
    const remarks = document.getElementById('workerModalRemarks').value.trim();
    const files = document.getElementById('workerModalFiles').files;
    const submitBtn = document.getElementById('workerModalSubmitBtn');

    window.CivicUI.setButtonLoading(submitBtn, true, 'Saving...');
    try {
      if (action === 'reject') {
        await window.CivicAPI.patch(`/worker/tasks/${taskId}/reject`, { remarks });
      } else {
        const fd = new FormData();
        if (remarks) fd.append('remarks', remarks);
        if (action === 'progress') {
          fd.append('stage', document.getElementById('workerModalStage').value);
        }
        Array.from(files || []).forEach((f) => fd.append('images', f));
        await window.CivicAPI.patch(`/worker/tasks/${taskId}/${action}`, fd);
      }

      actionModal.hide();
      window.CivicUI.showToast('Task updated successfully!', 'success');
      loadTasks();
    } catch (err) {
      window.CivicUI.showToast(err.message, 'error');
    } finally {
      window.CivicUI.setButtonLoading(submitBtn, false);
    }
  });

  document.querySelectorAll('#workerFilterGroup button').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('#workerFilterGroup button').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      currentStatus = btn.dataset.status;
      loadTasks();
    });
  });

  let timer;
  document.getElementById('workerSearchInput').addEventListener('input', (e) => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      currentSearch = e.target.value;
      loadTasks();
    }, 300);
  });

  window.addEventListener('civiclens:update', loadTasks);
  await loadTasks();
});
