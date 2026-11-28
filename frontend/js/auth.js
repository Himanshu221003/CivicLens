(() => {
  const TOKEN_KEY = 'civiclens_token';
  const USER_KEY = 'civiclens_user';

  const getToken = () => localStorage.getItem(TOKEN_KEY);

  const getUser = () => {
    try {
      const raw = localStorage.getItem(USER_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  };

  const setSession = (token, user) => {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    if (user) localStorage.setItem(USER_KEY, JSON.stringify(user));
  };

  const clearSession = () => {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
  };

  const getDashboardUrl = (role) => {
    if (role === 'admin') return '/admin-dashboard.html';
    if (role === 'worker') return '/worker-dashboard.html';
    return '/citizen-dashboard.html';
  };

  const syncCurrentUser = async () => {
    const token = getToken();
    if (!token) return null;
    try {
      const res = await window.CivicAPI.get('/auth/me');
      if (res?.user) {
        localStorage.setItem(USER_KEY, JSON.stringify(res.user));
        return res.user;
      }
      return null;
    } catch {
      clearSession();
      return null;
    }
  };

  const requireAuth = async (allowedRoles = []) => {
    const token = getToken();
    if (!token) {
      const next = encodeURIComponent(window.location.pathname + window.location.search);
      window.location.href = `/login.html?redirect=${next}`;
      return null;
    }

    const user = await syncCurrentUser();
    if (!user) {
      window.location.href = '/login.html';
      return null;
    }

    if (allowedRoles.length && !allowedRoles.includes(user.role)) {
      window.location.href = getDashboardUrl(user.role);
      return null;
    }

    return user;
  };

  const logout = async () => {
    try {
      if (getToken()) {
        await window.CivicAPI.post('/auth/logout', {});
      }
    } catch {
      // ignore logout error
    } finally {
      clearSession();
      window.location.href = '/login.html';
    }
  };

  window.CivicAuth = {
    getToken,
    getUser,
    setSession,
    clearSession,
    getDashboardUrl,
    syncCurrentUser,
    requireAuth,
    logout
  };
})();
