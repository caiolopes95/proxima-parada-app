import test from 'node:test';
import assert from 'node:assert/strict';
import { apiConfig } from '../src/services/config.js';
import { ApiError, createHttpClient, waitFor } from '../src/services/http.js';
import { createSession } from '../src/services/session.js';
import { createCartStore, CART_KEY } from '../src/cart/cartStore.js';
import { createReactCart } from '../src/cart/reactCart.js';
import { createHashRouter, resolveRoute } from '../src/routing/router.js';

const json = (value, status = 200) => new Response(JSON.stringify(value), { status });
const sessionBody = token => ({ access_token: token, user: { id: 1, role: 'CLIENTE' } });
const deferred = () => {
  let resolve;
  const promise = new Promise(r => { resolve = r; });
  return { promise, resolve };
};
const serialLocks = () => {
  let tail = Promise.resolve();
  return { request(name, options, operation) {
    assert.equal(name, 'proxima-parada.session.v1');
    const result = tail.then(operation);
    tail = result.catch(() => {});
    return result;
  } };
};

test('API config centralizes localhost and rejects unsafe URLs', () => {
  assert.throws(() => apiConfig(undefined, { production: true }));
  assert.throws(() => apiConfig('http://localhost:8000', { production: true }));
  assert.equal(apiConfig('https://api.example.invalid', { production: true }).origin, 'https://api.example.invalid');
  assert.equal(apiConfig().baseURL, 'http://localhost:8000/api/v1/');
  assert.equal(apiConfig('https://api.example.com').origin, 'https://api.example.com');
  for (const value of ['http://127.0.0.1:8000', 'http://remote.test', 'https://u:p@example.com',
    'https://example.com/path', 'https://example.com?token=x', 'https://example.com#x', 'file:///tmp']) {
    assert.throws(() => apiConfig(value));
  }
  assert.throws(() => apiConfig('private-invalid-value'), error => !error.message.includes('private-invalid-value'));
});

test('HTTP uses controlled headers, CSRF cookie policy, JSON, no cache and no redirects', async () => {
  const calls = [];
  const request = createHttpClient({ getToken: () => 'memory-only', fetcher: async (url, options) => {
    calls.push({ url, ...options }); return json({ ok: true });
  } });
  await request('auth/login', { method: 'POST', csrf: true, body: { email: 'private' } });
  assert.equal(calls[0].url, 'http://localhost:8000/api/v1/auth/login');
  assert.equal(calls[0].credentials, 'include');
  assert.equal(calls[0].headers.get('X-CSRF-Protection'), '1');
  assert.equal(calls[0].headers.get('Content-Type'), 'application/json');
  assert.equal(calls[0].headers.has('Authorization'), false);
  await request('orders', { auth: true, headers: { 'Idempotency-Key': 'example' } });
  assert.equal(calls[1].headers.get('Authorization'), 'Bearer memory-only');
  assert.equal(calls[1].credentials, 'omit');
  assert.equal(calls[1].cache, 'no-store');
  assert.equal(calls[1].redirect, 'error');
});

test('HTTP refuses off-origin paths, traversals, query secrets and caller authorization', async () => {
  const request = createHttpClient({ fetcher: () => assert.fail('must not fetch') });
  for (const path of ['https://evil.test', '//evil.test', '/auth/me', '../auth/me', 'auth/me?token=x', 'a//b']) {
    await assert.rejects(request(path), { code: 'INVALID_REQUEST' });
  }
  await assert.rejects(request('auth/me', { headers: { Authorization: 'secret' } }), { code: 'INVALID_HEADERS' });
  await assert.rejects(request('orders', { headers: { 'Idempotency-Key': 'private\nvalue' } }), { code: 'INVALID_HEADERS' });
  await assert.rejects(request('auth/me', { method: 'PUT' }), { code: 'INVALID_REQUEST' });
});

test('HTTP never exposes arbitrary error payloads or network diagnostics', async () => {
  for (const status of [401, 403, 422, 503]) {
    const request = createHttpClient({ fetcher: async () => json({ error: { message: 'private-secret' } }, status) });
    await assert.rejects(request('auth/me'), error => {
      assert.equal(error.status, status);
      assert.equal(JSON.stringify(error).includes('private-secret'), false);
      assert.equal(error.message.includes('private-secret'), false);
      return true;
    });
  }
  await assert.rejects(createHttpClient({ fetcher: async () => { throw new Error('private-secret'); } })('categories'),
    { code: 'NETWORK_UNAVAILABLE' });
});

test('HTTP handles empty responses, invalid JSON and cancellation before sending', async () => {
  assert.equal(await createHttpClient({ fetcher: async () => new Response(null, { status: 204 }) })('auth/logout'), null);
  await assert.rejects(createHttpClient({ fetcher: async () => new Response('bad') })('categories'), { code: 'INVALID_RESPONSE' });
  const controller = new AbortController(); controller.abort();
  await assert.rejects(createHttpClient({ fetcher: () => assert.fail() })('categories', { signal: controller.signal }),
    { code: 'REQUEST_CANCELLED' });
});

test('HTTP cancels an in-flight request and times out without exposing diagnostics', async () => {
  const fetcher = (url, { signal }) => new Promise((resolve, reject) => {
    signal.addEventListener('abort', () => reject(new Error('private')), { once: true });
  });
  const controller = new AbortController();
  const request = createHttpClient({ fetcher });
  const pending = request('categories', { signal: controller.signal }); controller.abort();
  await assert.rejects(pending, { code: 'REQUEST_CANCELLED' });
  const keepAlive = setTimeout(() => {}, 100);
  try { await assert.rejects(createHttpClient({ fetcher, timeoutMs: 5 })('categories'), { code: 'REQUEST_CANCELLED' }); }
  finally { clearTimeout(keepAlive); }
});

test('HTTP refreshes once, never loops on repeated 401, never retries public failures', async () => {
  let refreshes = 0, calls = 0, cleared = 0;
  const request = createHttpClient({ refresh: async () => { refreshes++; }, invalidate: () => { cleared++; },
    fetcher: async () => { calls++; return json({}, 401); } });
  await assert.rejects(request('auth/me', { auth: true }), { status: 401 });
  assert.equal(refreshes, 1); assert.equal(calls, 2); assert.equal(cleared, 1);
  await assert.rejects(request('auth/login', { method: 'POST', csrf: true }), { status: 401 });
  assert.equal(refreshes, 1); assert.equal(calls, 3);
});

test('cancelling a refresh waiter does not cancel shared session renewal', async () => {
  const gate = deferred(); const controller = new AbortController();
  const pending = waitFor(gate.promise, controller.signal); controller.abort();
  await assert.rejects(pending, { code: 'REQUEST_CANCELLED' });
  gate.resolve('ok'); assert.equal(await gate.promise, 'ok');
  await assert.rejects(waitFor(Promise.resolve(), controller.signal), { code: 'REQUEST_CANCELLED' });
  assert.equal(await waitFor(Promise.resolve(2), new AbortController().signal), 2);
});

test('session boot is single-flight; token only goes to authenticated HTTP requests', async () => {
  const calls = []; let notifications = 0;
  const session = createSession({ locks: serialLocks(), fetcher: async (url, options) => {
    calls.push({ url, ...options });
    return url.endsWith('/refresh') ? json(sessionBody('access')) : json({ id: 1 });
  } });
  const off = session.subscribe(() => notifications++);
  await Promise.all([session.start(), session.start(), session.start()]);
  assert.equal(calls.length, 1);
  assert.deepEqual(session.getSnapshot(), { status: 'authenticated', user: { id: 1, role: 'CLIENTE' } });
  assert.equal(JSON.stringify(session.getSnapshot()).includes('access'), false);
  await session.request('auth/me', { auth: true });
  assert.equal(calls[1].headers.get('Authorization'), 'Bearer access');
  assert.equal(notifications, 1);
  off(); session.dispose();
});

test('concurrent and late 401s share one refresh and replay with new token', async () => {
  let rotations = 0;
  const session = createSession({ locks: serialLocks(), fetcher: async (url, options) => {
    if (url.endsWith('/refresh')) return json(sessionBody(`t${++rotations}`));
    return options.headers.get('Authorization') === 'Bearer t2' ? json({ ok: true }) : json({}, 401);
  } });
  await session.start();
  const results = await Promise.all(Array.from({ length: 12 }, () => session.request('auth/me', { auth: true })));
  assert.equal(results.length, 12); assert.equal(rotations, 2);
  await session.refresh('t1'); assert.equal(rotations, 2);
  session.dispose();
});

test('two tabs serialize refresh with shared Web Lock, without sharing tokens', async () => {
  let active = 0, maxActive = 0, rotations = 0;
  const locks = serialLocks();
  const fetcher = async () => {
    active++; maxActive = Math.max(maxActive, active);
    await new Promise(resolve => setTimeout(resolve, 3));
    active--; return json(sessionBody(`t${++rotations}`));
  };
  const a = createSession({ locks, fetcher }), b = createSession({ locks, fetcher });
  await Promise.all([a.start(), b.start()]);
  assert.equal(maxActive, 1); assert.equal(rotations, 2);
  a.dispose(); b.dispose();
});

test('a late response cannot retry a mutation with the credentials of a different login', async () => {
  const gate = deferred(), started = deferred(); let protectedCalls = 0;
  const session = createSession({ locks: serialLocks(), fetcher: async url => {
    if (url.endsWith('/login')) return json(sessionBody('new-account'));
    if (url.endsWith('/refresh')) return json(sessionBody('old-account'));
    protectedCalls++; started.resolve(); await gate.promise; return json({}, 401);
  } });
  await session.start();
  const pending = session.request('auth/me', { method: 'PATCH', auth: true, body: { first_name: 'old-name' } });
  await started.promise; await session.login({}); gate.resolve();
  await assert.rejects(pending, { code: 'SESSION_CHANGED' });
  assert.equal(protectedCalls, 1); assert.equal(session.getSnapshot().status, 'authenticated');
  session.dispose();
});

test('logout also discards a successful response from the previous account', async () => {
  const gate = deferred(), started = deferred();
  const session = createSession({ locks: serialLocks(), fetcher: async url => {
    if (url.endsWith('/refresh')) return json(sessionBody('account'));
    if (url.endsWith('/logout')) return new Response(null, { status: 204 });
    started.resolve(); await gate.promise; return json({ email: 'private' });
  } });
  await session.start(); const pending = session.request('auth/me', { auth: true });
  await started.promise; await session.logout(); gate.resolve();
  await assert.rejects(pending, { code: 'SESSION_CHANGED' }); session.dispose();
});

test('refresh failures clear memory, never retry refresh, and boot handles anonymous state', async () => {
  let calls = 0;
  const session = createSession({ locks: serialLocks(), fetcher: async () => { calls++; return json({}, 401); } });
  await session.start(); await session.start();
  assert.equal(calls, 1); assert.equal(session.getSnapshot().status, 'anonymous');
  await assert.rejects(session.refresh(), { status: 401 });
  assert.equal(calls, 2); session.dispose();
});

test('an expired session cannot trigger repeated automatic renewals on subsequent requests', async () => {
  let rotations = 0;
  const session = createSession({ locks: serialLocks(), fetcher: async url => {
    if (url.endsWith('/refresh')) {
      rotations++;
      return rotations === 1 ? json(sessionBody('expired')) : json({}, 401);
    }
    return json({}, 401);
  } });
  await session.start();
  await assert.rejects(session.request('auth/me', { auth: true }), { status: 401 });
  await assert.rejects(session.request('auth/me', { auth: true }), { code: 'AUTH_REQUIRED' });
  assert.equal(rotations, 2); assert.equal(session.getSnapshot().status, 'anonymous');
  session.dispose();
});

test('session fails closed without Web Locks or on lock failure', async () => {
  for (const locks of [null, { request: async () => { throw new Error('private'); } }]) {
    const session = createSession({ locks, fetcher: () => assert.fail() });
    await session.start(); assert.equal(session.getSnapshot().status, 'anonymous');
    await assert.rejects(session.login({}), ApiError); session.dispose();
  }
});

test('logout prevents pending refresh from restoring session and sends no bearer', async () => {
  const gate = deferred(), started = deferred(); const calls = [];
  const session = createSession({ locks: serialLocks(), fetcher: async (url, options) => {
    calls.push({ url, ...options });
    if (url.endsWith('/refresh')) { started.resolve(); await gate.promise; return json(sessionBody('stale')); }
    return new Response(null, { status: 204 });
  } });
  const pending = session.refresh(); await started.promise;
  const logout = session.logout(); gate.resolve();
  await assert.rejects(pending, { code: 'SESSION_CHANGED' }); await logout;
  assert.equal(session.getSnapshot().status, 'anonymous');
  assert.equal(calls[1].headers.has('Authorization'), false);
  session.dispose();
});

test('login and register accept valid sessions and broadcast only invalidation', async () => {
  const messages = [], calls = [];
  const channel = new EventTarget(); channel.postMessage = message => messages.push(message); channel.close = () => {};
  const session = createSession({ channel, locks: serialLocks(), fetcher: async (url, options) => {
    calls.push({ url, ...options }); return json(sessionBody('secret-token'));
  } });
  await session.login({ email: 'a', password: 'private' });
  await session.register({ email: 'b', password: 'private' });
  assert.equal(calls[0].url.endsWith('/auth/login'), true);
  assert.equal(calls[1].url.endsWith('/auth/register'), true);
  assert.deepEqual(messages, ['session-changed', 'session-changed']);
  channel.dispatchEvent(new Event('message'));
  assert.equal(session.getSnapshot().status, 'anonymous');
  session.dispose();
});

test('invalid login responses and denied login never expose data or trigger refresh', async () => {
  for (const response of [json({}, 401), json({ access_token: 'x', user: null }), json({ user: { id: 1 } })]) {
    let calls = 0;
    const session = createSession({ locks: serialLocks(), fetcher: async () => { calls++; return response; } });
    await assert.rejects(session.login({ password: 'private' }), ApiError);
    assert.equal(calls, 1); assert.equal(session.getSnapshot().status, 'anonymous'); session.dispose();
  }
});

test('bfcache restore clears session; dispose removes observers', async () => {
  const events = new EventTarget();
  const session = createSession({ events, locks: serialLocks(), fetcher: async () => json(sessionBody('x')) });
  await session.start();
  events.dispatchEvent(Object.assign(new Event('pageshow'), { persisted: false }));
  assert.equal(session.getSnapshot().status, 'authenticated');
  events.dispatchEvent(Object.assign(new Event('pageshow'), { persisted: true }));
  assert.equal(session.getSnapshot().status, 'anonymous');
  await session.start(); assert.equal(session.getSnapshot().status, 'authenticated'); session.dispose();
});

test('cart adapter keeps stable snapshots, observes writes and cleans subscriptions on remount', async () => {
  const entries = new Map(); const events = new EventTarget(); let notifications = 0;
  const storage = { getItem: key => entries.get(key) ?? null, setItem: (key, value) => entries.set(key, value) };
  const store = createCartStore({ storage, events, locks: { request: async (name, options, action) => action() } });
  const adapter = createReactCart(store);
  assert.equal(adapter.getSnapshot(), adapter.getSnapshot());
  const off = adapter.subscribe(() => notifications++);
  const before = adapter.getSnapshot();
  await store.clear();
  assert.notEqual(adapter.getSnapshot(), before); assert.ok(notifications >= 2);
  off();
  storage.setItem(CART_KEY, 'corrupt');
  const off2 = adapter.subscribe(() => {});
  assert.equal(adapter.getSnapshot().error.code, 'CORRUPT_STORAGE');
  storage.setItem(CART_KEY, JSON.stringify({ version: 1, items: [] }));
  events.dispatchEvent(Object.assign(new Event('storage'), { storageArea: storage, key: CART_KEY }));
  assert.equal(adapter.getSnapshot().error, null);
  off2(); adapter.dispose();
});

test('cart adapter handles initial storage failures without overwriting persisted data', () => {
  let disposed = false;
  const adapter = createReactCart({ getCart() { throw new Error('private'); },
    subscribe: () => () => {}, dispose() { disposed = true; } });
  assert.equal(adapter.getSnapshot().error.code, 'CART_UNAVAILABLE');
  adapter.dispose(); assert.equal(disposed, true);
});

test('hash router preserves technical routes alongside the storefront and cleans subscriptions', () => {
  const browser = new EventTarget(); browser.location = { hash: '' };
  const router = createHashRouter(browser); let changes = 0;
  assert.equal(router.getSnapshot(), 'home');
  assert.equal(resolveRoute('#/foundation'), 'foundation');
  const off = router.subscribe(() => changes++);
  browser.location.hash = '#/integration'; browser.dispatchEvent(new Event('hashchange'));
  assert.equal(router.getSnapshot(), 'integration'); assert.equal(changes, 1);
  assert.equal(resolveRoute('#/checkout'), 'checkout');
  assert.equal(resolveRoute('#/integration?token=x'), 'not-found');
  off(); browser.dispatchEvent(new Event('hashchange')); assert.equal(changes, 1);
});
