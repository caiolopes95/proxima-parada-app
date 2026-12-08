import test from 'node:test';
import assert from 'node:assert/strict';
import { createCartStore, CART_KEY } from '../src/cart/cartStore.js';
import { createReactCart } from '../src/cart/reactCart.js';
import { createCartView } from '../src/cart/cartView.js';
import { formatMoney, validateQuantity, otherUnits, variantKey, cartFingerprint, cartMessage, pricesChanged } from '../src/cart/presentation.js';
import { cartMetadata } from '../src/cart/metadata.js';
import { createCatalogService, loadProductPage } from '../src/services/catalog.js';
import { resolveRoute, productHref, productIdFromHash } from '../src/routing/router.js';

const detail = { id: 7, name: 'Produto fictício', sku: 'ML-007', price: '10.00', stock: 8, size: 'Grande',
  colors: ['Azul', 'Preto'], description: 'Descrição da API', category: { id: 3, name: 'Categoria da API' }, capacity: null };
const line = (overrides = {}) => ({ product_id: 7, sku: 'ML-007', color: 'Azul', size: 'Grande', quantity: 1, ...overrides });
const quote = items => ({ items: items.map(item => ({ ...item, name: 'Produto fictício', stock: 8,
  unit_price: '10.00', line_total: `${item.quantity * 10}.00` })), currency: 'BRL', subtotal: '10.00', shipping_total: '0.00',
  total: '10.00', can_proceed: Boolean(items.length), stock_reserved: false });
function setup() {
  const values = new Map(); const events = new EventTarget(); let failure = null, responsePrice = '10.00';
  const storage = { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) };
  const store = createCartStore({ storage, events, locks: { request: async (name, options, action) => action() },
    fetcher: async (url, options) => {
      if (failure) return Response.json({ error: { code: failure, message: 'private' } }, { status: 409 });
      const body = JSON.parse(options.body);
      const combined = new Map();
      for (const item of body.items) {
        const key = variantKey(item), current = combined.get(key);
        if (current) current.quantity += item.quantity;
        else combined.set(key, line(item));
      }
      const bodyQuote = quote([...combined.values()]);
      bodyQuote.items.forEach(item => { item.unit_price = responsePrice; });
      return Response.json(bodyQuote);
    } });
  const adapter = createReactCart(store), view = createCartView(adapter);
  return { store, adapter, view, values, storage, events, fail(code) { failure = code; }, price(value) { responsePrice = value; },
    dispose() { view.dispose(); adapter.dispose(); } };
}

test('product and cart routes support direct URLs without changing catalog/technical routes', () => {
  assert.equal(productHref(7), '#/produto/7'); assert.equal(productIdFromHash('#/produto/7'), '7');
  assert.equal(resolveRoute('#/produto/7'), 'product'); assert.equal(resolveRoute('#/carrinho'), 'cart');
  assert.equal(resolveRoute('#/produto/0'), 'not-found'); assert.equal(resolveRoute('#/produto/7?token=x'), 'not-found');
  assert.equal(productIdFromHash('#/produto/-1'), null);
  assert.equal(resolveRoute('#/integration'), 'integration');
});

test('product details use the existing public endpoint and propagate 404', async () => {
  const calls = [], controller = new AbortController();
  const catalog = createCatalogService(async (path, options) => { calls.push({ path, options }); return detail; });
  assert.deepEqual(await catalog.product('7', controller.signal), detail);
  assert.equal(calls[0].path, 'products/7'); assert.equal(calls[0].options.signal, controller.signal);
  for (const id of [0, -1, 'x', '1/2', '9007199254740992']) await assert.rejects(catalog.product(id), { code: 'INVALID_PRODUCT_ID' });
  await assert.rejects(createCatalogService(async () => { throw { status: 404 }; }).product(7), { status: 404 });
});

test('product details refuse incompatible IDs, missing description and invented color structures', async () => {
  for (const value of [{ ...detail, id: 8 }, { ...detail, description: null }, { ...detail, colors: [] },
    { ...detail, colors: [{ id: 1, name: 'Azul' }] }, { ...detail, colors: [''] }, { ...detail, stock: -1 }]) {
    await assert.rejects(createCatalogService(async () => value).product(7), { code: 'INVALID_CATALOG_RESPONSE' });
  }
});

test('EST-003: invalid product IDs never reach HTTP; valid, missing and connectivity states remain distinct', async () => {
  let requests = 0;
  const catalog = createCatalogService(async () => { requests++; return detail; });
  for (const id of ['9223372036854775806', '9007199254740992', 'abc', '0', '-1']) {
    assert.deepEqual(await loadProductPage(catalog, id), { product: null, invalidId: true });
  }
  assert.equal(requests, 0); assert.deepEqual(await loadProductPage(catalog, '7'), { product: detail, notFound: false });
  assert.equal(requests, 1);
  const absent = createCatalogService(async () => { throw Object.assign(Error(), { status: 404 }); });
  assert.deepEqual(await loadProductPage(absent, '7'), { product: null, notFound: true });
  const offline = createCatalogService(async () => { throw Object.assign(Error(), { code: 'NETWORK_UNAVAILABLE' }); });
  await assert.rejects(loadProductPage(offline, '7'), { code: 'NETWORK_UNAVAILABLE' });
  const controller = new AbortController(); controller.abort();
  await assert.rejects(loadProductPage(createCatalogService(async (path, { signal }) => signal.throwIfAborted()), '7', controller.signal));
});

test('money presentation formats official decimal strings exactly, including large totals', () => {
  assert.equal(formatMoney('199.90'), 'R$ 199,90'); assert.equal(formatMoney('0.00'), 'R$ 0,00');
  assert.equal(formatMoney('12345678901234567890.99'), 'R$ 12.345.678.901.234.567.890,99');
  for (const value of [10, null, 'private', '1.1', '-1.00']) assert.equal(formatMoney(value), 'Indisponível');
});

test('quantity validation enforces positive integers, upper bounds and aggregate stock across colors', () => {
  assert.equal(validateQuantity('2', 5, 3), 2);
  assert.throws(() => validateQuantity('3', 5, 3), /estoque/);
  for (const value of [0, '-1', '1.5', '', '01', '2147483648', '9007199254740993']) assert.throws(() => validateQuantity(value, 100));
  assert.equal(validateQuantity('2', undefined), 2);
  const cart = { items: [line({ color: 'Azul', quantity: 2 }), line({ color: 'Preto', quantity: 3 }), line({ product_id: 8 })] };
  assert.equal(otherUnits(cart, line({ color: 'AZUL' })), 3);
  assert.equal(otherUnits(null, line()), 0); assert.equal(variantKey(line({ color: null })), '[7,null]');
});

test('cart view delegates to unchanged store, merges same color and keeps distinct colors without storing money', async () => {
  const f = setup(); let notifications = 0; const off = f.view.subscribe(() => notifications++);
  assert.equal(f.view.getSnapshot().status, 'empty'); assert.equal(f.view.getSnapshot(), f.view.getSnapshot());
  await f.view.add(line()); await f.view.add(line({ color: 'AZUL' })); await f.view.add(line({ color: 'Preto' }));
  const state = f.view.getSnapshot();
  assert.equal(state.status, 'ready'); assert.equal(state.cart.items.length, 2); assert.equal(state.cart.items[0].quantity, 2);
  assert.equal(state.quote.currency, 'BRL'); assert.ok(notifications > 3);
  const persisted = f.values.get(CART_KEY);
  assert.doesNotMatch(persisted, /price|total|token|name|stock/);
  assert.equal(cartFingerprint(state.cart), cartFingerprint(f.store.getCart())); off(); f.dispose();
});

test('cart view mutation failures hide old totals while preserving every item', async () => {
  const f = setup(); await f.view.add(line()); const before = f.values.get(CART_KEY);
  f.fail('INSUFFICIENT_STOCK');
  await assert.rejects(f.view.updateQuantity(line(), 99), { reason: 'INSUFFICIENT_STOCK' });
  assert.equal(f.values.get(CART_KEY), before); assert.equal(f.view.getSnapshot().quote, null);
  assert.equal(f.view.getSnapshot().status, 'error');
  assert.doesNotMatch(JSON.stringify(f.view.getSnapshot()), /private/);
  assert.match(cartMessage(f.view.getSnapshot().operationError), /estoque/); f.dispose();
});

test('removal works when API rejects quote and immediately invalidates totals; empty cart is explicit', async () => {
  const f = setup(); await f.view.add(line()); await f.view.add(line({ color: 'Preto' }));
  f.fail('OUT_OF_STOCK');
  await f.view.remove(line()); assert.equal(f.view.getSnapshot().quote, null); assert.equal(f.view.getSnapshot().status, 'stale');
  await f.view.remove(line({ color: 'Preto' })); assert.equal(f.view.getSnapshot().status, 'empty'); f.dispose();
});

test('cart quote refresh detects price changes only in memory and announces official updated values', async () => {
  const f = setup(); await f.view.add(line()); f.price('11.25'); await f.view.refresh();
  assert.equal(f.view.getSnapshot().quote.items[0].unit_price, '11.25');
  assert.match(f.view.getSnapshot().message, /preços foram atualizados/);
  assert.doesNotMatch(f.values.get(CART_KEY), /11.25/);
  await f.view.updateQuantity(line(), 2); assert.match(f.view.getSnapshot().message, /Quantidade atualizada/);
  assert.equal(pricesChanged(null, quote([])), false); f.dispose();
});

test('removal releases its operation before a subscriber automatically requests a fresh quote', async () => {
  const f = setup(); await f.view.add(line()); await f.view.add(line({ color: 'Preto' }));
  let refreshed;
  const off = f.view.subscribe(() => {
    if (f.view.getSnapshot().status === 'stale') refreshed = f.view.refresh();
  });
  await f.view.remove(line()); await refreshed;
  assert.equal(f.view.getSnapshot().status, 'ready');
  assert.equal(f.view.getSnapshot().quote.items.length, 1); off(); f.dispose();
});

test('external storage changes discard old quote and preserve visitor contents on a fresh adapter', async () => {
  const f = setup(); await f.view.add(line());
  f.storage.setItem(CART_KEY, JSON.stringify({ version: 1, items: [line({ quantity: 3 })] }));
  f.events.dispatchEvent(Object.assign(new Event('storage'), { storageArea: f.storage, key: CART_KEY }));
  assert.equal(f.view.getSnapshot().quote, null); assert.equal(f.view.getSnapshot().status, 'stale');
  assert.equal(f.view.getSnapshot().cart.items[0].quantity, 3);
  await f.view.refresh(); const next = createReactCart(f.store), nextView = createCartView(next);
  assert.equal(nextView.getSnapshot().cart.items[0].quantity, 3); assert.equal(nextView.getSnapshot().quote, null);
  nextView.dispose(); next.dispose(); f.dispose();
});

test('corrupt storage is surfaced without automatic deletion', () => {
  const f = setup(); f.storage.setItem(CART_KEY, 'broken');
  f.events.dispatchEvent(Object.assign(new Event('storage'), { storageArea: f.storage, key: CART_KEY }));
  assert.equal(f.view.getSnapshot().status, 'unavailable'); assert.equal(f.values.get(CART_KEY), 'broken'); f.dispose();
});

test('concurrent refresh shares work, other actions are blocked, and disposal ignores late results', async () => {
  let resolve; const promise = new Promise(done => { resolve = done; });
  const fake = { getSnapshot: () => ({ cart: { items: [line()] }, error: null }), subscribe: () => () => {},
    store: { refresh: () => promise } };
  const view = createCartView(fake); const first = view.refresh(); assert.equal(view.refresh(), first);
  await assert.rejects(view.add(line()), { code: 'CART_BUSY' });
  view.dispose(); resolve({ cart: { items: [line()] }, quote: quote([line()]) }); await first;
  await assert.rejects(view.refresh(), { code: 'CART_UNAVAILABLE' });
});

test('a quote cannot be shown for contents that changed during its request', async () => {
  let resolve; const pending = new Promise(done => { resolve = done; });
  const old = { items: [line()] }, current = { items: [line({ quantity: 2 })] };
  const view = createCartView({ getSnapshot: () => ({ cart: current, error: null }), subscribe: () => () => {}, store: { refresh: () => pending } });
  const request = view.refresh(); resolve({ cart: old, quote: quote(old.items) });
  await assert.rejects(request, { code: 'CART_CHANGED' }); assert.equal(view.getSnapshot().quote, null); view.dispose();
});

test('metadata recovery uses unique backend IDs and distinguishes unavailable products from service failures', async () => {
  const calls = [];
  const data = await cartMetadata({ product: async id => { calls.push(id); if (id === 8) throw { status: 404 };
    if (id === 9) throw { status: 503 }; return detail; } }, [line(), line(), line({ product_id: 8 }), line({ product_id: 9 })]);
  assert.deepEqual(calls, [7, 8, 9]); assert.equal(data[7].product.name, detail.name);
  assert.equal(data[8].unavailable, true); assert.equal(data[9].product, null); assert.equal(data[9].unavailable, false);
  const controller = new AbortController(); controller.abort();
  await assert.rejects(cartMetadata({ product: async () => { throw new Error(); } }, [line()], controller.signal), { name: 'AbortError' });
});

test('user messages never echo raw API diagnostics and cover storage/variant/lock errors', () => {
  for (const code of ['INSUFFICIENT_STOCK', 'OUT_OF_STOCK', 'PRODUCT_UNAVAILABLE', 'COLOR_REQUIRED', 'INVALID_COLOR',
    'CART_CHANGED', 'CORRUPT_STORAGE', 'INVALID_STORAGE', 'STORAGE_FULL', 'STORAGE_UNAVAILABLE', 'LOCKS_UNAVAILABLE', 'LOCK_FAILED',
    'CART_BUSY', 'REFERENCE_MISMATCH', 'UNKNOWN']) {
    assert.doesNotMatch(cartMessage({ code, message: 'private' }), /private/);
  }
  assert.match(cartMessage(null), /preservados/);
});
