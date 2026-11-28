(() => {
  const API_BASE = '/api';

  const getAuthToken = () => localStorage.getItem('civiclens_token');

  const request = async (endpoint, options = {}) => {
    const token = getAuthToken();
    const isFormData = options.body instanceof FormData;

    const headers = {
      ...(options.headers || {})
    };

    if (!isFormData && !headers['Content-Type']) {
      headers['Content-Type'] = 'application/json';
    }
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }

    const response = await fetch(`${API_BASE}${endpoint}`, {
      ...options,
      headers
    });

    const contentType = response.headers.get('content-type') || '';
    const data = contentType.includes('application/json')
      ? await response.json()
      : await response.text();

    if (!response.ok) {
      if (response.status === 401 && !endpoint.startsWith('/auth/login')) {
        localStorage.removeItem('civiclens_token');
        localStorage.removeItem('civiclens_user');
      }
      const message =
        (typeof data === 'object' && data?.message) ||
        `Request failed with status ${response.status}`;
      const error = new Error(message);
      error.status = response.status;
      error.details = data?.details;
      throw error;
    }

    return data;
  };

  window.CivicAPI = {
    get: (endpoint) => request(endpoint, { method: 'GET' }),
    post: (endpoint, body) =>
      request(endpoint, {
        method: 'POST',
        body: body instanceof FormData ? body : JSON.stringify(body || {})
      }),
    patch: (endpoint, body) =>
      request(endpoint, {
        method: 'PATCH',
        body: body instanceof FormData ? body : JSON.stringify(body || {})
      }),
    delete: (endpoint) => request(endpoint, { method: 'DELETE' }),
    downloadCsv: async (endpoint, filename) => {
      const token = getAuthToken();
      const res = await fetch(`${API_BASE}${endpoint}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {}
      });
      if (!res.ok) throw new Error('Failed to export report');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename || 'civiclens-report.csv';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    }
  };
})();
