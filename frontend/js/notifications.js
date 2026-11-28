(() => {
  let socket = null;
  let initialized = false;

  const renderNotifications = (notifications = [], unreadCount = 0) => {
    const badge = document.getElementById('notifBadgeCount');
    const list = document.getElementById('notifListContainer');

    if (badge) {
      if (unreadCount > 0) {
        badge.textContent = unreadCount > 99 ? '99+' : String(unreadCount);
        badge.classList.remove('d-none');
      } else {
        badge.classList.add('d-none');
      }
    }

    if (!list) return;
    if (!notifications.length) {
      list.innerHTML = `<div class="p-4 text-center text-muted small">No notifications yet.</div>`;
      return;
    }

    list.innerHTML = notifications
      .map(
        (n) => `
        <div class="cl-notif-item ${n.isRead ? '' : 'unread'}" data-id="${n._id}" data-code="${window.CivicUI.escapeHtml(n.complaintCode || '')}">
          <div class="d-flex justify-content-between align-items-start gap-2">
            <strong class="small">${window.CivicUI.escapeHtml(n.title)}</strong>
            <span class="text-muted" style="font-size:0.72rem; white-space:nowrap;">${window.CivicUI.formatRelativeTime(n.createdAt)}</span>
          </div>
          <div class="small text-secondary mt-1">${window.CivicUI.escapeHtml(n.message)}</div>
        </div>
      `
      )
      .join('');

    list.querySelectorAll('.cl-notif-item').forEach((item) => {
      item.addEventListener('click', async () => {
        const id = item.dataset.id;
        const code = item.dataset.code;
        try {
          if (item.classList.contains('unread')) {
            await window.CivicAPI.patch(`/notifications/${id}/read`, {});
          }
        } catch {
          // ignore
        }
        if (code) {
          window.location.href = `/complaint-details.html?id=${encodeURIComponent(code)}`;
        } else {
          fetchNotifications();
        }
      });
    });
  };

  const fetchNotifications = async () => {
    if (!window.CivicAuth.getToken()) return;
    try {
      const res = await window.CivicAPI.get('/notifications?limit=20');
      renderNotifications(res.notifications || [], res.unreadCount || 0);
    } catch {
      // ignore transient errors
    }
  };

  const connectSocket = () => {
    if (typeof io !== 'function' || socket) return;
    const token = window.CivicAuth.getToken();
    if (!token) return;

    socket = io({ auth: { token } });

    socket.on('notification:new', (notif) => {
      window.CivicUI.showToast(notif.message, 'info', notif.title);
      fetchNotifications();
      window.dispatchEvent(new CustomEvent('civiclens:update', { detail: notif }));
    });

    ['complaint:created', 'complaint:assigned', 'complaint:statusChanged', 'complaint:workerUpdate', 'complaint:escalated', 'complaint:resolved', 'complaint:reopened', 'complaint:updated'].forEach(
      (evt) => {
        socket.on(evt, (payload) => {
          window.dispatchEvent(new CustomEvent('civiclens:update', { detail: { event: evt, payload } }));
        });
      }
    );
  };

  const init = () => {
    if (initialized) return;
    initialized = true;

    fetchNotifications();
    connectSocket();

    const markAllBtn = document.getElementById('markAllReadBtn');
    if (markAllBtn) {
      markAllBtn.addEventListener('click', async (e) => {
        e.stopPropagation();
        try {
          await window.CivicAPI.patch('/notifications/read-all', {});
          fetchNotifications();
        } catch (err) {
          window.CivicUI.showToast(err.message, 'error');
        }
      });
    }
  };

  window.CivicNotifications = {
    init,
    refresh: fetchNotifications,
    getSocket: () => socket
  };
})();
