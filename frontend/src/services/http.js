import { config } from './config.js';

export class ApiError extends Error {
  constructor(code, status = 0) {
    super(status === 401 ? 'Sessão inválida ou expirada.' : 'Não foi possível concluir a solicitação.');
    this.name = 'ApiError';
    this.code = code;
    this.status = status;
  }
}

/** No raw response, URL, input, exception cause or server message enters errors. */
export function createHttpClient({ baseURL = config.baseURL, fetcher = globalThis.fetch,
  getToken = () => null, getVersion = () => 0, refresh, invalidate = () => {}, timeoutMs = 10000 } = {}) {
  const base = new URL(baseURL);
  return async function request(path, { method = 'GET', body, signal, auth = false,
    csrf = false, headers: extraHeaders = {}, query = {} } = {}) {
    const version = getVersion();
    // Only relative paths within the configured API; never forward credentials elsewhere.
    if (typeof path !== 'string' || !/^[a-z][a-z0-9/-]*$/i.test(path) ||
        path.includes('//') || !['GET', 'POST', 'PUT', 'PATCH', 'DELETE'].includes(method)) {
      throw new ApiError('INVALID_REQUEST');
    }
    const url = new URL(path, base);
    if (path === 'auth/me' && !['GET', 'PATCH'].includes(method)) throw new ApiError('INVALID_REQUEST');
    const allowedQuery = ['q', 'category_id', 'price_min', 'price_max', 'size', 'brand', 'sort', 'page', 'page_size'];
    const permitted = path === 'products' ? allowedQuery : ['orders', 'admin/products', 'admin/orders'].includes(path) ? ['page', 'page_size'] : [];
    if (!query || typeof query !== 'object' || Array.isArray(query) ||
        (Object.keys(query).length && (permitted.length === 0 || method !== 'GET')) ||
        Object.entries(query).some(([key, value]) => !permitted.includes(key) ||
          !(key === 'brand' && Array.isArray(value) ? value.length <= 50 && value.every(v => typeof v === 'string' && v.trim() && v.length <= 100) :
            ['string', 'number'].includes(typeof value) && String(value).length <= 200))) {
      throw new ApiError('INVALID_QUERY');
    }
    for (const [key, value] of Object.entries(query)) {
      for (const item of Array.isArray(value) ? value : [value]) url.searchParams.append(key, String(item));
    }
    let headers;
    try { headers = new Headers(extraHeaders); }
    catch { throw new ApiError('INVALID_HEADERS'); }
    if ([...headers.keys()].some(key => !['idempotency-key'].includes(key))) {
      throw new ApiError('INVALID_HEADERS');
    }
    if (body !== undefined) headers.set('Content-Type', 'application/json');
    if (csrf) headers.set('X-CSRF-Protection', '1');
    const combined = AbortSignal.any([AbortSignal.timeout(timeoutMs), ...(signal ? [signal] : [])]);
    const send = async (retry) => {
      if (auth && version !== getVersion()) throw new ApiError('SESSION_CHANGED');
      combined.throwIfAborted();
      const token = auth ? getToken() : null;
      if (token) headers.set('Authorization', `Bearer ${token}`);
      else headers.delete('Authorization');
      let response;
      try {
        response = await fetcher(url.href, {
          method, headers, body: body === undefined ? undefined : JSON.stringify(body),
          credentials: csrf ? 'include' : 'omit', cache: 'no-store', redirect: 'error', signal: combined,
        });
      } catch {
        if (combined.aborted) throw new ApiError('REQUEST_CANCELLED');
        throw new ApiError('NETWORK_UNAVAILABLE');
      }
      if (auth && version !== getVersion()) throw new ApiError('SESSION_CHANGED');
      if (response.status === 401 && auth && refresh && !retry) {
        await waitFor(refresh(token), combined);
        return send(true);
      }
      if (!response.ok) {
        if (response.status === 401 && auth) invalidate();
        const error = new ApiError(`HTTP_${response.status}`, response.status);
        // Only fixed machine codes may escape; never server messages/fields/inputs.
        try {
          const code = (await response.json())?.error?.code;
          if (['INSUFFICIENT_STOCK', 'OUT_OF_STOCK', 'PRODUCT_UNAVAILABLE', 'ADDRESS_NOT_FOUND',
            'ORDER_TOTAL_LIMIT', 'IDEMPOTENCY_KEY_REUSED', 'ORDER_RETRYABLE', 'SKU_ALREADY_EXISTS',
            'INVALID_CATEGORY', 'ADMIN_RETRYABLE', 'ADMIN_UNAVAILABLE'].includes(code)) error.reason = code;
        } catch { /* A malformed error body remains a generic safe error. */ }
        throw error;
      }
      if (response.status === 204) return null;
      try {
        const result = await response.json();
        if (auth && version !== getVersion()) throw new ApiError('SESSION_CHANGED');
        return result;
      }
      catch (error) {
        if (error instanceof ApiError) throw error;
        throw new ApiError(combined.aborted ? 'REQUEST_CANCELLED' : 'INVALID_RESPONSE');
      }
    };
    try { return await send(false); }
    catch (error) {
      if (error instanceof ApiError) throw error;
      throw new ApiError(combined.aborted ? 'REQUEST_CANCELLED' : 'REQUEST_FAILED');
    }
  };
}

export function waitFor(promise, signal) {
  if (signal.aborted) return Promise.reject(new ApiError('REQUEST_CANCELLED'));
  return new Promise((resolve, reject) => {
    const abort = () => reject(new ApiError('REQUEST_CANCELLED'));
    signal.addEventListener('abort', abort, { once: true });
    Promise.resolve(promise).then(resolve, reject).finally(() => signal.removeEventListener('abort', abort));
  });
}
