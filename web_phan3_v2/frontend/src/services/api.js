import { pagesDemo, readDemo } from './pages-demo.js';

const API_BASE = (import.meta.env.VITE_API_BASE_URL ?? '').trim().replace(/\/+$/, '');

export async function apiRequest(path, { method = 'GET', body, signal } = {}) {
  if (pagesDemo) return readDemo(path, method, signal);

  const options = {
    method,
    signal,
    headers: {},
  };
  if (body !== undefined) {
    options.headers['Content-Type'] = 'application/json';
    options.body = JSON.stringify(body);
  }

  let response;
  try {
    response = await fetch(`${API_BASE}/api${path}`, options);
  } catch (error) {
    if (error.name === 'AbortError') throw error;
    const err = new Error('Không thể kết nối tới máy chủ Backend.');
    err.code = 'NETWORK_ERROR';
    throw err;
  }

  if (response.status === 204) return null;

  let payload = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  if (!response.ok) {
    const err = new Error(payload?.error?.message || `Yêu cầu thất bại (HTTP ${response.status}).`);
    err.status = response.status;
    err.code = payload?.error?.code ?? response.status;
    throw err;
  }

  return payload;
}

