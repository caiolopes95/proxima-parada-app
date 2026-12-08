import { test } from 'node:test';
import assert from 'node:assert/strict';
import { productBody, stockBody, adminPage, adminMessage, validAdminProduct } from '../src/admin/model.js';
import { createAdminService, loadAdminResource } from '../src/services/admin.js';
import { createHttpClient } from '../src/services/http.js';
import { resolveRoute } from '../src/routing/router.js';
import { safeReturn, authHref, returnFromHash } from '../src/account/navigation.js';

const input = () => ({ sku: 'XT-001', name: 'Produto de teste', brand: 'Marca Fixture', category_id: '3', product_type: 'Teste',
  description: 'Descrição', price: '19,90', size: 'Único', capacity: '', colors: 'Preto\nAzul',
  stock: '5', image_filename: 'xt-001.webp', characteristics: 'Teste', is_active: 'on' });
const product = (id = 1) => ({ ...productBody(input(), { create: true }), id, category: { id: 3, name: 'Categoria' }, price: '19.90' });
const order = () => ({ id: 1, currency: 'BRL', status: 'Concluído', payment_simulated: true, payment_method: 'PIX',
  subtotal: '19.90', total: '19.90', shipping_total: '0.00', address: {}, buyer: {},
  items: [{ product_id: 1, color: 'Preto', quantity: 1, unit_price: '19.90', line_total: '19.90' }] });
test('admin create respects full contract; edit excludes SKU, stock and activity', () => {
  const create = productBody(input(), { create: true });
  assert.equal(create.price, '19.90'); assert.equal(create.capacity, null); assert.equal(create.stock, 5);
  assert.equal(create.is_active, true); assert.deepEqual(create.colors, ['Preto', 'Azul']);
  const patch = productBody({ ...input(), sku: 'XX-999', stock: '999' });
  for (const field of ['sku', 'stock', 'is_active', 'role', 'id']) assert.ok(!(field in patch));
  assert.equal(productBody({ ...input(), capacity: ' 35 L ', is_active: '' }, { create: true }).capacity, '35 L');
  assert.equal(productBody({ ...input(), is_active: '' }, { create: true }).is_active, false);
});
for (const [field, value] of [['price', '0'], ['price', '-1'], ['price', '1.001'], ['price', '10000000000'],
  ['price', 'NaN'], ['category_id', '-1'], ['name', ' '], ['name', 'x'.repeat(201)], ['colors', 'Azul\n azul '],
  ['colors', 'x'.repeat(51)], ['image_filename', '../file.webp'], ['sku', 'bad'], ['stock', '-1'], ['stock', '1.1']]) {
  test(`admin validation rejects invalid ${field}: ${value.slice(0, 15)}`, () => {
    assert.throws(() => productBody({ ...input(), [field]: value }, { create: true }), error => error.code === 'ADMIN_VALIDATION' && error.field === field);
  });
}
test('admin stock validates exact integer boundaries without commercial float calculations', () => {
  assert.deepEqual(stockBody('0'), { stock: 0 }); assert.deepEqual(stockBody('2147483647'), { stock: 2147483647 });
  for (const value of ['2147483648', '1e2', true, '', null]) assert.throws(() => stockBody(value));
  assert.equal(productBody({ ...input(), price: '9999999999.99' }).price, '9999999999.99');
});
test('admin routes, URL page and safe login return exclude unrelated admin features', () => {
  for (const hash of ['#/admin', '#/admin/produtos?page=2', '#/admin/produtos/novo', '#/admin/produtos/7/editar',
    '#/admin/produtos/7/estoque', '#/admin/pedidos?page=2', '#/admin/pedidos/1']) {
    assert.equal(resolveRoute(hash), 'admin'); assert.equal(returnFromHash(authHref('login', hash)), hash);
  }
  for (const hash of ['#/admin/usuarios', '#/admin/categorias', '#/admin/produtos/0/editar', '#/admin/pedidos/../1']) {
    assert.equal(resolveRoute(hash), 'not-found'); assert.equal(safeReturn(hash), '#/conta');
  }
  assert.equal(adminPage('#/admin/produtos?page=2'), 2);
  for (const value of ['-1', '0', 'NaN', '2147483648']) assert.equal(adminPage(`#/admin/produtos?page=${value}`), 1);
});
test('admin service blocks common users and visitors before sending; server still owns authorization', async () => {
  let calls = 0;
  for (const state of [{ status: 'anonymous', user: null }, { status: 'authenticated', user: { role: 'CLIENTE' } }]) {
    const service = createAdminService({ getSnapshot: () => state, request: () => { calls++; } });
    for (const action of [() => service.products(), () => service.orders(), () => service.create({}), () => service.update(1, {}),
      () => service.stock(1, {}), () => service.order(1)]) await assert.rejects(action(), { status: 403 });
  }
  assert.equal(calls, 0);
});
test('admin service sends six existing endpoints with auth and abort signals; safe responses', async () => {
  const calls = [], signal = new AbortController().signal;
  const session = { getSnapshot: () => ({ status: 'authenticated', user: { role: 'ADMIN' } }),
    request: async (path, options) => { calls.push({ path, options });
      if (path === 'admin/orders/1') return order();
      if (options.query) return { items: path.includes('orders') ? [order()] : [product()], total: 1, ...options.query };
      return product(); } };
  const service = createAdminService(session);
  await service.products(1, signal); await service.orders(1, signal); await service.create(productBody(input(), { create: true }));
  await service.update(1, { is_active: false }); await service.stock(1, { stock: 0 }); await service.order(1, signal);
  assert.equal(calls.length, 6); assert.ok(calls.every(call => call.options.auth));
  assert.equal(calls[0].options.signal, signal); assert.equal(calls[3].options.method, 'PATCH');
  assert.equal(calls[4].path, 'admin/products/1/stock'); assert.deepEqual(calls[3].options.body, { is_active: false });
  await assert.rejects(service.order('../1')); await assert.rejects(service.products(0));
  session.request = async () => ({}); await assert.rejects(service.products());
  assert.throws(() => validAdminProduct({ ...product(), price: 1 }));
});
test('direct product URLs scan real supported list pages, handle missing, cancellation and catalog changes', async () => {
  let mode = 'found', calls = 0;
  const session = { getSnapshot: () => ({ status: 'authenticated', user: { role: 'ADMIN' } }), request: async (path, { query }) => {
    calls++; return { items: query.page === 1 ? Array.from({ length: 100 }, (_, i) => product(i + 1)) : mode === 'empty' ? [] : [product(101)],
      total: mode === 'changed' && query.page === 2 ? 102 : 101, ...query };
  } };
  const service = createAdminService(session);
  assert.equal((await service.findProduct(101)).id, 101); assert.equal(calls, 2);
  assert.equal(await service.findProduct(102), null);
  mode = 'changed'; await assert.rejects(service.findProduct(101), { code: 'ADMIN_CHANGED' });
  mode = 'empty'; await assert.rejects(service.findProduct(101), { code: 'ADMIN_CHANGED' });
  const controller = new AbortController(); controller.abort(); await assert.rejects(service.findProduct(1, controller.signal));
});
test('admin errors use safe messages and query allowlist does not permit unsupported filters', async () => {
  const request = createHttpClient({ fetcher: async () => new Response(JSON.stringify({ error: { code: 'SKU_ALREADY_EXISTS', message: 'PRIVATE' } }), { status: 409 }) });
  await assert.rejects(request('admin/products', { query: { page: 1, page_size: 12 } }), error => {
    assert.equal(error.reason, 'SKU_ALREADY_EXISTS'); assert.match(adminMessage(error), /SKU/); assert.doesNotMatch(JSON.stringify(error), /PRIVATE/); return true;
  });
  await assert.rejects(request('admin/products', { query: { q: 'unsupported' } }), { code: 'INVALID_QUERY' });
  for (const error of [{ status: 401 }, { status: 403 }, { status: 404 }, { status: 422 }, { status: 503 },
    { reason: 'INVALID_CATEGORY' }, { code: 'ADMIN_CHANGED' }, { code: 'ADMIN_VALIDATION', field: 'name' }]) {
    assert.ok(adminMessage(error)); assert.doesNotMatch(adminMessage(error), /PRIVATE/);
  }
});

test('live permission revocation remains distinguishable from network errors before generic resource sanitization', async () => {
  const signal = new AbortController().signal;
  assert.deepEqual(await loadAdminResource(actual => { assert.equal(actual, signal); return ['official']; }, signal), { allowed: true, value: ['official'] });
  assert.deepEqual(await loadAdminResource(() => { throw Object.assign(Error('PRIVATE'), { status: 403 }); }), { allowed: false });
  await assert.rejects(loadAdminResource(() => { throw Object.assign(Error(), { status: 503 }); }), { status: 503 });
});
