const base = (import.meta.env.VITE_API_BASE_URL ?? '').trim().replace(/\/+$/, '');

export async function apiClient(path, { method = 'GET', body, signal } = {}) {
  let response;
  try {
    response = await fetch(base + '/api' + path, {
      method, signal, cache: 'no-store',
      ...(body === undefined ? {} : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
    });
  } catch (error) {
    if (error.name === 'AbortError') throw error;
    throw new Error('Không kết nối được máy chủ.', { cause: error });
  }
  if (response.status === 204) return;
  const payload = await response.json().catch(() => null);
  if (!response.ok || !payload || !Object.hasOwn(payload, 'data')) {
    const error = new Error(payload?.error?.message ?? payload?.message ?? 'Máy chủ không xử lý được yêu cầu.');
    error.code = payload?.error?.code ?? payload?.code;
    throw error;
  }
  return payload.data;
}
