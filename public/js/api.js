'use strict';

window.FoodBridgeAPI = (() => {
  async function request(path, options = {}) {
    const config = {
      credentials: 'same-origin',
      headers: {
        ...(options.body ? { 'Content-Type': 'application/json' } : {}),
        ...(options.headers || {})
      },
      ...options
    };
    if (options.body && typeof options.body !== 'string') {
      config.body = JSON.stringify(options.body);
    }

    const res = await fetch(path, config);
    const contentType = res.headers.get('content-type') || '';
    const data = contentType.includes('application/json') ? await res.json() : await res.text();

    if (!res.ok) {
      const err = new Error((data && data.error) || `Request failed (${res.status})`);
      err.status = res.status;
      err.payload = data;
      throw err;
    }
    return data;
  }

  return {
    health: () => request('/api/health'),
    getMe: () => request('/api/auth/me'),
    getDemoAccounts: () => request('/api/auth/demo-accounts'),
    register: (body) => request('/api/auth/register', { method: 'POST', body }),
    login: (body) => request('/api/auth/login', { method: 'POST', body }),
    logout: () => request('/api/auth/logout', { method: 'POST' }),

    getListings: (params = {}) => {
      const qs = new URLSearchParams();
      Object.entries(params).forEach(([k, v]) => {
        if (v !== undefined && v !== null && v !== '' && v !== 'All') qs.set(k, v);
      });
      const suffix = qs.toString() ? `?${qs.toString()}` : '';
      return request(`/api/listings${suffix}`);
    },
    getListing: (id) => request(`/api/listings/${id}`),
    createListing: (body) => request('/api/listings', { method: 'POST', body }),
    deleteListing: (id) => request(`/api/listings/${id}`, { method: 'DELETE' }),
    claimListing: (id, body) => request(`/api/listings/${id}/claim`, { method: 'POST', body }),

    claimAction: (claimId, action) => request(`/api/claims/${claimId}/${action}`, { method: 'POST' }),
    getDashboard: () => request('/api/dashboard'),
    getImpact: () => request('/api/impact')
  };
})();
