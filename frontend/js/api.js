// Thin client for the local backend. The volunteer token lives in sessionStorage only.
let token = sessionStorage.getItem('mi.token') || '';
export const hasToken = () => !!token;
export const setToken = (t) => { token = t || ''; t ? sessionStorage.setItem('mi.token', t) : sessionStorage.removeItem('mi.token'); };

export async function api(method, url, body) {
  let res;
  try {
    res = await fetch(url, { method, headers: { 'content-type': 'application/json', ...(token ? { 'x-token': token } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
  } catch (e) { const err = new Error('offline'); err.offline = true; throw err; }
  const ct = res.headers.get('content-type') || '';
  const data = ct.includes('json') ? await res.json() : null;
  if (res.status === 401) { setToken(''); window.dispatchEvent(new CustomEvent('mi:locked')); }
  if (!res.ok) { const err = new Error((data && data.error) || res.statusText); err.status = res.status; throw err; }
  return data;
}
export const get = (u) => api('GET', u);
export const post = (u, b = {}) => api('POST', u, b);
export const patch = (u, b = {}) => api('PATCH', u, b);
export const put = (u, b = {}) => api('PUT', u, b);
export const withToken = (u) => u + (u.includes('?') ? '&' : '?') + 't=' + encodeURIComponent(token);
