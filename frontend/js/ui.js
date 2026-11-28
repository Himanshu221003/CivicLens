(() => {
  const escapeHtml = (value) => {
    if (value === null || value === undefined) return '';
    return String(value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  };

  const formatDate = (dateStr, withTime = false) => {
    if (!dateStr) return '—';
    const d = new Date(dateStr);
    if (Number.isNaN(d.getTime())) return '—';
    return d.toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      ...(withTime ? { hour: '2-digit', minute: '2-digit' } : {})
    });
  };

  const formatRelativeTime = (dateStr) => {
    if (!dateStr) return '';
    const diffMs = Date.now() - new Date(dateStr).getTime();
    const mins = Math.floor(diffMs / 60000);
    if (mins < 1) return 'Just now';
    if (mins < 60) return `${mins}m ago`;
    const hrs = Math.floor(mins / 60);
    if (hrs < 24) return `${hrs}h ago`;
    const days = Math.floor(hrs / 24);
    if (days < 30) return `${days}d ago`;
    return formatDate(dateStr);
  };

  const statusBadge = (status) => {
    const slug = (status || 'submitted').toLowerCase().replace(/\s+/g, '-');
    return `<span class="cl-badge badge-status-${escapeHtml(slug)}">${escapeHtml(status)}</span>`;
  };

  const priorityBadge = (priority) => {
    const slug = (priority || 'medium').toLowerCase();
    return `<span class="cl-badge badge-priority-${escapeHtml(slug)}">${escapeHtml(priority)}</span>`;
  };

  const ensureToastContainer = () => {
    let container = document.getElementById('clToastContainer');
    if (!container) {
      container = document.createElement('div');
      container.id = 'clToastContainer';
      container.className = 'cl-toast-container';
      document.body.appendChild(container);
    }
    return container;
  };

  const showToast = (message, type = 'info', title = '') => {
    const container = ensureToastContainer();
    const icons = {
      success: 'fa-circle-check text-success',
      error: 'fa-circle-xmark text-danger',
      warning: 'fa-triangle-exclamation text-warning',
      info: 'fa-bell text-info'
    };

    const toast = document.createElement('div');
    toast.className = `cl-toast toast-${type}`;
    toast.innerHTML = `
      <i class="fa-solid ${icons[type] || icons.info} mt-1"></i>
      <div class="flex-grow-1">
        ${title ? `<div class="fw-bold small">${escapeHtml(title)}</div>` : ''}
        <div class="small">${escapeHtml(message)}</div>
      </div>
      <button type="button" class="btn-close btn-close-white btn-sm" aria-label="Close"></button>
    `;
    toast.querySelector('.btn-close').addEventListener('click', () => toast.remove());
    container.appendChild(toast);

    setTimeout(() => {
      if (toast.isConnected) toast.remove();
    }, 5000);
  };

  const setButtonLoading = (btn, loading, loadingText = 'Processing...') => {
    if (!btn) return;
    if (loading) {
      btn.dataset.originalHtml = btn.innerHTML;
      btn.disabled = true;
      btn.innerHTML = `<span class="spinner-border spinner-border-sm me-2"></span>${escapeHtml(loadingText)}`;
    } else {
      btn.disabled = false;
      if (btn.dataset.originalHtml) {
        btn.innerHTML = btn.dataset.originalHtml;
      }
    }
  };

  const getInitials = (name = '') =>
    name
      .split(' ')
      .filter(Boolean)
      .slice(0, 2)
      .map((n) => n[0].toUpperCase())
      .join('') || 'U';

  const renderAvatar = (user, sizeClass = '') => {
    if (user?.profileImage) {
      return `<img src="${escapeHtml(user.profileImage)}" alt="${escapeHtml(user.name)}" class="cl-avatar ${sizeClass}">`;
    }
    return `<span class="cl-avatar ${sizeClass}">${escapeHtml(getInitials(user?.name))}</span>`;
  };

  const renderPublicNavbar = (activePage = '') => {
    const target = document.getElementById('navbarContainer');
    if (!target) return;
    const user = window.CivicAuth.getUser();
    const dashUrl = user ? window.CivicAuth.getDashboardUrl(user.role) : '/login.html';

    target.innerHTML = `
      <nav class="navbar navbar-expand-lg cl-navbar">
        <div class="container">
          <a class="cl-brand" href="/index.html">
            <img src="/assets/logo.svg" alt="CivicLens Logo">
            <span>Civic<span class="cl-brand-accent">Lens</span></span>
          </a>
          <button class="navbar-toggler border-0" type="button" data-bs-toggle="collapse" data-bs-target="#clPublicNav">
            <span class="navbar-toggler-icon"></span>
          </button>
          <div class="collapse navbar-collapse" id="clPublicNav">
            <ul class="navbar-nav mx-auto mb-2 mb-lg-0 gap-lg-1">
              <li class="nav-item"><a class="nav-link cl-nav-link ${activePage === 'home' ? 'active' : ''}" href="/index.html">Home</a></li>
              <li class="nav-item"><a class="nav-link cl-nav-link ${activePage === 'track' ? 'active' : ''}" href="/track-complaint.html">Track Complaint</a></li>
              <li class="nav-item"><a class="nav-link cl-nav-link ${activePage === 'submit' ? 'active' : ''}" href="/submit-complaint.html">Report Issue</a></li>
              <li class="nav-item"><a class="nav-link cl-nav-link" href="/index.html#categories">Categories</a></li>
              <li class="nav-item"><a class="nav-link cl-nav-link" href="/index.html#heatmapSection">City Heatmap</a></li>
            </ul>
            <div class="d-flex align-items-center gap-2">
              ${
                user
                  ? `
                    <a href="${dashUrl}" class="btn btn-cl-outline btn-sm">
                      <i class="fa-solid fa-gauge-high me-1"></i> Dashboard
                    </a>
                    <button id="navLogoutBtn" class="btn btn-light btn-sm border">Logout</button>
                  `
                  : `
                    <a href="/login.html" class="btn btn-cl-outline btn-sm">Log In</a>
                    <a href="/register.html" class="btn btn-cl-primary btn-sm">Get Started</a>
                  `
              }
            </div>
          </div>
        </div>
      </nav>
    `;

    const logoutBtn = document.getElementById('navLogoutBtn');
    if (logoutBtn) logoutBtn.addEventListener('click', window.CivicAuth.logout);
  };

  const renderFooter = () => {
    const target = document.getElementById('footerContainer');
    if (!target) return;
    target.innerHTML = `
      <footer class="cl-footer mt-auto">
        <div class="container">
          <div class="row g-4">
            <div class="col-lg-4">
              <div class="cl-brand text-white mb-3">
                <img src="/assets/logo.svg" alt="CivicLens">
                <span>Civic<span class="text-info">Lens</span></span>
              </div>
              <p class="small mb-3">
                Empowering citizens and municipal departments with transparent, real-time civic issue tracking, smart SLA escalation, and data-driven city maintenance.
              </p>
              <div class="d-flex gap-3 fs-5">
                <a href="#!"><i class="fa-brands fa-x-twitter"></i></a>
                <a href="#!"><i class="fa-brands fa-linkedin"></i></a>
                <a href="#!"><i class="fa-brands fa-github"></i></a>
              </div>
            </div>
            <div class="col-6 col-lg-2">
              <h6>Platform</h6>
              <ul class="list-unstyled small d-grid gap-2">
                <li><a href="/index.html">Home</a></li>
                <li><a href="/submit-complaint.html">Report Issue</a></li>
                <li><a href="/track-complaint.html">Track Complaint</a></li>
                <li><a href="/index.html#heatmapSection">City Heatmap</a></li>
              </ul>
            </div>
            <div class="col-6 col-lg-3">
              <h6>Portals</h6>
              <ul class="list-unstyled small d-grid gap-2">
                <li><a href="/citizen-dashboard.html">Citizen Portal</a></li>
                <li><a href="/worker-dashboard.html">Field Worker Portal</a></li>
                <li><a href="/admin-dashboard.html">Administrator Console</a></li>
                <li><a href="/analytics.html">Analytics & Reports</a></li>
              </ul>
            </div>
            <div class="col-lg-3">
              <h6>Civic Support Desk</h6>
              <ul class="list-unstyled small d-grid gap-2">
                <li><i class="fa-solid fa-location-dot me-2 text-info"></i>City Municipal Hall, Suite 204</li>
                <li><i class="fa-solid fa-envelope me-2 text-info"></i>support@civiclens.gov</li>
                <li><i class="fa-solid fa-phone me-2 text-info"></i>+1 (800) 555-CIVIC</li>
                <li><i class="fa-solid fa-clock me-2 text-info"></i>24/7 Emergency Escalation</li>
              </ul>
            </div>
          </div>
          <hr class="border-secondary my-4">
          <div class="d-flex flex-column flex-sm-row justify-content-between align-items-center small gap-2">
            <span>&copy; ${new Date().getFullYear()} CivicLens Smart City Platform. All rights reserved.</span>
            <span>Built with OpenStreetMap, Leaflet & Real-Time Socket.IO</span>
          </div>
        </div>
      </footer>
    `;
  };

  const getSidebarMenu = (role) => {
    if (role === 'admin') {
      return [
        { href: '/admin-dashboard.html', icon: 'fa-gauge-high', label: 'Admin Dashboard', key: 'admin-dashboard' },
        { href: '/manage-complaints.html', icon: 'fa-list-check', label: 'Manage Complaints', key: 'manage-complaints' },
        { href: '/manage-users.html', icon: 'fa-users-gear', label: 'Users & Categories', key: 'manage-users' },
        { href: '/analytics.html', icon: 'fa-chart-line', label: 'Analytics & Heatmap', key: 'analytics' },
        { href: '/track-complaint.html', icon: 'fa-magnifying-glass-location', label: 'Track by ID', key: 'track' },
        { href: '/profile.html', icon: 'fa-user-gear', label: 'My Profile', key: 'profile' }
      ];
    }
    if (role === 'worker') {
      return [
        { href: '/worker-dashboard.html', icon: 'fa-helmet-safety', label: 'My Assigned Tasks', key: 'worker-dashboard' },
        { href: '/track-complaint.html', icon: 'fa-magnifying-glass-location', label: 'Lookup Complaint', key: 'track' },
        { href: '/profile.html', icon: 'fa-user-gear', label: 'My Profile', key: 'profile' }
      ];
    }
    return [
      { href: '/citizen-dashboard.html', icon: 'fa-house-chimney', label: 'My Dashboard', key: 'citizen-dashboard' },
      { href: '/submit-complaint.html', icon: 'fa-plus-circle', label: 'Report New Issue', key: 'submit-complaint' },
      { href: '/track-complaint.html', icon: 'fa-magnifying-glass-location', label: 'Track Complaint', key: 'track' },
      { href: '/profile.html', icon: 'fa-user-gear', label: 'My Profile', key: 'profile' }
    ];
  };

  /**
   * Hydrate a dashboard shell with sidebar, topbar, notifications bell, and mobile toggle.
   */
  const initDashboardShell = (user, activeKey, pageTitle) => {
    const sidebarTarget = document.getElementById('sidebarContainer');
    const topbarTarget = document.getElementById('topbarContainer');

    if (sidebarTarget) {
      const links = getSidebarMenu(user.role)
        .map(
          (item) => `
          <a href="${item.href}" class="cl-sidebar-link ${activeKey === item.key ? 'active' : ''}">
            <i class="fa-solid ${item.icon}"></i>
            <span>${escapeHtml(item.label)}</span>
          </a>
        `
        )
        .join('');

      sidebarTarget.innerHTML = `
        <div class="cl-sidebar-backdrop" id="clSidebarBackdrop"></div>
        <aside class="cl-sidebar" id="clSidebar">
          <div class="cl-sidebar-header">
            <a class="cl-brand" href="/index.html">
              <img src="/assets/logo.svg" alt="CivicLens">
              <span>Civic<span class="text-info">Lens</span></span>
            </a>
            <button class="btn btn-sm text-white d-lg-none" id="clCloseSidebarBtn">
              <i class="fa-solid fa-xmark"></i>
            </button>
          </div>
          <div class="px-3 pt-3 pb-1">
            <div class="small text-uppercase text-secondary fw-bold" style="font-size:0.7rem; letter-spacing:0.06em;">
              ${escapeHtml(user.role)} Portal
            </div>
          </div>
          <nav class="cl-sidebar-nav">
            ${links}
          </nav>
          <div class="p-3 border-top border-secondary border-opacity-25">
            <a href="/index.html" class="cl-sidebar-link mb-1">
              <i class="fa-solid fa-globe"></i>
              <span>Public Portal</span>
            </a>
            <button id="sidebarLogoutBtn" class="cl-sidebar-link w-100 border-0 bg-transparent text-start text-danger">
              <i class="fa-solid fa-right-from-bracket"></i>
              <span>Sign Out</span>
            </button>
          </div>
        </aside>
      `;

      const sidebar = document.getElementById('clSidebar');
      const backdrop = document.getElementById('clSidebarBackdrop');
      const closeBtn = document.getElementById('clCloseSidebarBtn');
      const closeFn = () => {
        sidebar.classList.remove('open');
        backdrop.classList.remove('show');
      };
      backdrop.addEventListener('click', closeFn);
      closeBtn.addEventListener('click', closeFn);
      document.getElementById('sidebarLogoutBtn').addEventListener('click', window.CivicAuth.logout);
    }

    if (topbarTarget) {
      topbarTarget.innerHTML = `
        <header class="cl-topbar">
          <div class="d-flex align-items-center gap-3">
            <button class="btn btn-light border d-lg-none" id="clOpenSidebarBtn" aria-label="Open menu">
              <i class="fa-solid fa-bars"></i>
            </button>
            <div>
              <h5 class="mb-0 fw-bold">${escapeHtml(pageTitle)}</h5>
              <div class="small text-muted d-none d-sm-block">${escapeHtml(user.department || 'CivicLens Smart City Portal')}</div>
            </div>
          </div>
          <div class="d-flex align-items-center gap-3">
            <div class="dropdown">
              <button class="cl-notif-btn" id="notifBellBtn" data-bs-toggle="dropdown" aria-expanded="false" aria-label="Notifications">
                <i class="fa-regular fa-bell"></i>
                <span class="cl-notif-count d-none" id="notifBadgeCount">0</span>
              </button>
              <div class="dropdown-menu dropdown-menu-end cl-notif-dropdown" aria-labelledby="notifBellBtn">
                <div class="d-flex justify-content-between align-items-center px-3 py-2 border-bottom bg-light">
                  <span class="fw-bold small">Notifications</span>
                  <button class="btn btn-link btn-sm p-0 text-decoration-none" id="markAllReadBtn">Mark all read</button>
                </div>
                <div id="notifListContainer">
                  <div class="p-3 text-center text-muted small">Loading notifications...</div>
                </div>
              </div>
            </div>
            <div class="dropdown">
              <button class="btn btn-light border rounded-pill d-flex align-items-center gap-2 py-1 px-2" data-bs-toggle="dropdown">
                ${renderAvatar(user)}
                <span class="fw-semibold small d-none d-md-inline">${escapeHtml(user.name)}</span>
                <i class="fa-solid fa-chevron-down small text-muted"></i>
              </button>
              <ul class="dropdown-menu dropdown-menu-end shadow-sm">
                <li class="px-3 py-2 border-bottom">
                  <div class="fw-bold small">${escapeHtml(user.name)}</div>
                  <div class="text-muted" style="font-size:0.76rem;">${escapeHtml(user.email)}</div>
                </li>
                <li><a class="dropdown-item py-2" href="/profile.html"><i class="fa-solid fa-user-gear me-2"></i>Profile Settings</a></li>
                <li><a class="dropdown-item py-2" href="${window.CivicAuth.getDashboardUrl(user.role)}"><i class="fa-solid fa-gauge-high me-2"></i>My Dashboard</a></li>
                <li><hr class="dropdown-divider"></li>
                <li><button class="dropdown-item text-danger py-2" id="topbarLogoutBtn"><i class="fa-solid fa-right-from-bracket me-2"></i>Sign Out</button></li>
              </ul>
            </div>
          </div>
        </header>
      `;

      const openBtn = document.getElementById('clOpenSidebarBtn');
      if (openBtn) {
        openBtn.addEventListener('click', () => {
          document.getElementById('clSidebar')?.classList.add('open');
          document.getElementById('clSidebarBackdrop')?.classList.add('show');
        });
      }
      document.getElementById('topbarLogoutBtn').addEventListener('click', window.CivicAuth.logout);
    }

    if (window.CivicNotifications) {
      window.CivicNotifications.init();
    }
  };

  const openImageModal = (src, caption = 'Image Preview') => {
    let modalEl = document.getElementById('clImageLightboxModal');
    if (!modalEl) {
      modalEl = document.createElement('div');
      modalEl.id = 'clImageLightboxModal';
      modalEl.className = 'modal fade';
      modalEl.tabIndex = -1;
      modalEl.innerHTML = `
        <div class="modal-dialog modal-lg modal-dialog-centered">
          <div class="modal-content">
            <div class="modal-header">
              <h6 class="modal-title fw-bold" id="clLightboxTitle">Preview</h6>
              <button type="button" class="btn-close" data-bs-dismiss="modal"></button>
            </div>
            <div class="modal-body text-center bg-dark p-2">
              <img id="clLightboxImg" src="" alt="Preview" class="img-fluid rounded" style="max-height:75vh;">
            </div>
          </div>
        </div>
      `;
      document.body.appendChild(modalEl);
    }
    document.getElementById('clLightboxTitle').textContent = caption;
    document.getElementById('clLightboxImg').src = src;
    bootstrap.Modal.getOrCreateInstance(modalEl).show();
  };

  /**
   * Attach a free, keyless OpenStreetMap tile layer with automatic fallback.
   */
  const addMapTileLayer = (map) => {
    const primary = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap contributors'
    });
    let switched = false;
    primary.on('tileerror', () => {
      if (switched) return;
      switched = true;
      map.removeLayer(primary);
      L.tileLayer('https://{s}.tile.openstreetmap.fr/hot/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution: '&copy; OpenStreetMap contributors, HOT'
      }).addTo(map);
    });
    primary.addTo(map);
    return primary;
  };

  window.CivicUI = {
    escapeHtml,
    formatDate,
    formatRelativeTime,
    statusBadge,
    priorityBadge,
    showToast,
    setButtonLoading,
    renderAvatar,
    renderPublicNavbar,
    renderFooter,
    initDashboardShell,
    openImageModal,
    addMapTileLayer
  };
})();
