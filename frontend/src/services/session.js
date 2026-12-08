import { ApiError, createHttpClient } from './http.js';

const SESSION_LOCK = 'proxima-parada.session.v1';

/** Token stays in this closure. No storage, logs, React state or cross-tab token messages. */
export function createSession({ fetcher, baseURL, locks = globalThis.navigator?.locks,
  events = globalThis.window, channel = null, timeoutMs = 10000 } = {}) {
  let token = null;
  let state = Object.freeze({ status: 'idle', user: null });
  let generation = 0;
  let pendingRefresh = null;
  let startup = null;
  const listeners = new Set();
  const publish = (status, user = null) => {
    state = Object.freeze({ status, user });
    listeners.forEach(listener => listener());
  };
  const clear = () => { generation++; token = null; publish('anonymous'); };
  const raw = createHttpClient({ fetcher, baseURL, timeoutMs });
  const exclusive = (operation) => {
    if (!locks?.request) return Promise.reject(new ApiError('SESSION_LOCKS_UNAVAILABLE'));
    return locks.request(SESSION_LOCK, { mode: 'exclusive', signal: AbortSignal.timeout(timeoutMs) }, operation)
      .catch(error => { throw error instanceof ApiError ? error : new ApiError('SESSION_LOCK_FAILED'); });
  };
  const accept = (result, version) => {
    if (version !== generation) throw new ApiError('SESSION_CHANGED');
    if (typeof result?.access_token !== 'string' || !result.access_token || !result.user ||
        !Number.isSafeInteger(result.user.id)) throw new ApiError('INVALID_SESSION');
    token = result.access_token;
    publish('authenticated', Object.freeze(structuredClone(result.user)));
  };
  function refresh(rejectedToken) {
    // A late 401 for an already replaced token must not rotate again.
    if (rejectedToken && token && rejectedToken !== token) return Promise.resolve();
    if (pendingRefresh) return pendingRefresh;
    const version = generation;
    pendingRefresh = exclusive(async () => {
      if (version !== generation) throw new ApiError('SESSION_CHANGED');
      const result = await raw('auth/refresh', { method: 'POST', csrf: true });
      accept(result, version);
    }).catch(error => { if (version === generation) clear(); throw error; })
      .finally(() => { pendingRefresh = null; });
    return pendingRefresh;
  }
  async function authenticate(path, body) {
    clear();
    const version = generation;
    return exclusive(async () => {
      if (version !== generation) throw new ApiError('SESSION_CHANGED');
      try {
        const result = await raw(path, { method: 'POST', body, csrf: true });
        accept(result, version);
        channel?.postMessage('session-changed');
      } catch (error) { if (version === generation) clear(); throw error; }
    });
  }
  async function logout() {
    clear();
    // Inform other tabs immediately, even when the server cannot be reached.
    channel?.postMessage('session-changed');
    await exclusive(() => raw('auth/logout', { method: 'POST', csrf: true }));
  }
  const onMessage = () => { startup = null; clear(); };
  const onPageShow = event => { if (event.persisted) onMessage(); };
  channel?.addEventListener('message', onMessage);
  events?.addEventListener('pageshow', onPageShow);
  const request = createHttpClient({ fetcher, baseURL, timeoutMs, getToken: () => token,
    getVersion: () => generation, refresh: rejectedToken => {
      if (state.status === 'anonymous') return Promise.reject(new ApiError('AUTH_REQUIRED', 401));
      return refresh(rejectedToken);
    }, invalidate: clear });
  return {
    getSnapshot: () => state,
    subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener); },
    start() {
      if (!startup) startup = refresh().catch(() => {});
      return startup;
    },
    refresh,
    login: body => authenticate('auth/login', body),
    register: body => authenticate('auth/register', body),
    logout,
    request,
    async profile(signal) {
      const version = generation;
      const user = await request('auth/me', { auth: true, signal });
      if (version !== generation || state.status !== 'authenticated' || state.user.id !== user?.id) {
        throw new ApiError('SESSION_CHANGED');
      }
      publish('authenticated', Object.freeze(structuredClone(user)));
      return user;
    },
    dispose() {
      clear(); listeners.clear(); channel?.removeEventListener('message', onMessage);
      channel?.close(); events?.removeEventListener('pageshow', onPageShow);
    },
  };
}
