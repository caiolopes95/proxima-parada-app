import test from 'node:test';
import assert from 'node:assert/strict';
import { validateQuery, readCatalogQuery, catalogHref, changeQuery, pagination, PAGE_SIZE } from '../src/catalog/query.js';
import { createCatalogService, sampleProducts } from '../src/services/catalog.js';
import { createHttpClient } from '../src/services/http.js';
import { createResource } from '../src/services/resource.js';
import { formatPrice, stockLabel, productImage } from '../src/catalog/presentation.js';
import { createHashRouter, resolveRoute } from '../src/routing/router.js';

const product = (id, overrides = {}) => ({ id, name: `Produto fictício ${id}`, price: '69.90',
  stock: 5, size: 'Único', category: { id: 9, name: 'Categoria fictícia' }, ...overrides });
const resultPage = (items, total = items.length, page = 1, page_size = 12) => ({ items, total, page, page_size });
const gate = () => { let resolve; const promise = new Promise(done => { resolve = done; }); return { promise, resolve }; };

test('catalog query round-trips Unicode, literal search, filters, sorting and page through the hash', () => {
  const input = { q: '  Almofada & 100%_  ', category_id: '9223372036854775807', price_min: '0',
    price_max: '9999999999.99', size: 'Único', sort: 'price_desc', page: 3 };
  const href = catalogHref(input);
  assert.match(href, /^#\/catalogo\?/);
  assert.deepEqual(readCatalogQuery(href), { query: { ...input, q: 'Almofada & 100%_' }, error: null });
  assert.deepEqual(validateQuery(), { sort: 'name_asc', page: 1 });
  assert.equal(PAGE_SIZE, 12);
  assert.equal(resolveRoute(href), 'catalog');
});

for (const [input, description] of [
  [{ q: 'a'.repeat(201) }, 'oversized search'], [{ size: 'a'.repeat(101) }, 'oversized size'],
  [{ category_id: '-1' }, 'negative category'], [{ category_id: '1.5' }, 'fractional category'],
  [{ category_id: '9223372036854775808' }, 'category beyond BIGINT'],
  [{ price_min: '-1' }, 'negative price'], [{ price_max: '3.001' }, 'fractional cents'],
  [{ price_max: '10000000000' }, 'oversized price'], [{ price_min: '20', price_max: '19.99' }, 'inverted price range'],
  [{ sort: 'relevance' }, 'unsupported sorting'], [{ page: 0 }, 'zero page'],
  [{ page: 1.5 }, 'fractional page'], [{ page: 2147483648 }, 'oversized page'],
  [{ token: 'private' }, 'unrecognized parameter'],
]) {
  test(`catalog query rejects ${description}`, () => {
    assert.throws(() => validateQuery(input));
    assert.equal(readCatalogQuery(`#/catalogo?${new URLSearchParams(input)}`).query, null);
  });
}

test('query treats blank inputs as absent, rejects duplicate parameters, and keeps price comparisons exact', () => {
  assert.deepEqual(validateQuery({ q: ' ', category_id: '', price_min: null, size: undefined }), { sort: 'name_asc', page: 1 });
  assert.match(readCatalogQuery('#/catalogo?q=a&q=b').error, /repetidos/);
  assert.equal(validateQuery({ price_min: '0.10', price_max: '0.1' }).price_min, '0.10');
  assert.equal(readCatalogQuery('#/catalogo').error, null);
});

test('filter/sort changes reset page and pagination preserves every filter', () => {
  const current = validateQuery({ q: 'mala', category_id: 8, price_min: '20', price_max: '700', size: 'Grande', page: 4 });
  assert.equal(readCatalogQuery(changeQuery(current, { sort: 'price_asc' })).query.page, 1);
  assert.deepEqual(readCatalogQuery(changeQuery(current, { page: 2 })).query, { ...current, page: 2 });
  assert.equal(readCatalogQuery(changeQuery(current, { category_id: 12, size: undefined })).query.size, undefined);
  assert.deepEqual(pagination(36, 2), { pages: 3, numbers: [1, 2, 3] });
  assert.deepEqual(pagination(0, 1), { pages: 1, numbers: [1] });
  assert.deepEqual(pagination(1200, 99), { pages: 100, numbers: [96, 97, 98, 99, 100] });
});

test('existing hash router exposes a stable primitive hash snapshot and uses native history navigation', () => {
  const browser = new EventTarget(); browser.location = { hash: '' };
  const router = createHashRouter(browser);
  assert.equal(router.getHash(), '#/');
  router.navigate('#/catalogo?q=teste&page=2');
  assert.equal(router.getHash(), '#/catalogo?q=teste&page=2');
  assert.equal(router.getSnapshot(), 'catalog');
  assert.equal(resolveRoute('#/foundation'), 'foundation');
});

test('HTTP encodes public product queries without changing credential policies', async () => {
  let captured;
  const request = createHttpClient({ fetcher: async (url, options) => {
    captured = { url: new URL(url), options }; return Response.json({});
  } });
  await request('products', { query: { q: 'mala & %_', page: 2, page_size: 12 } });
  assert.equal(captured.url.searchParams.get('q'), 'mala & %_');
  assert.equal(captured.url.searchParams.get('page_size'), '12');
  assert.equal(captured.options.credentials, 'omit');
  assert.equal(captured.options.headers.has('Authorization'), false);
  for (const query of [null, [], { token: 'private' }, { q: {} }, { q: 'a'.repeat(201) }]) {
    await assert.rejects(request('products', { query }), { code: 'INVALID_QUERY' });
  }
  await assert.rejects(request('auth/me', { query: { q: 'private' } }), { code: 'INVALID_QUERY' });
  await assert.rejects(request('products', { method: 'POST', query: { q: 'a' } }), { code: 'INVALID_QUERY' });
});

test('catalog service gets category IDs from API and sends 12-product queries with AbortSignal', async () => {
  const calls = [], controller = new AbortController();
  const catalog = createCatalogService(async (path, options) => {
    calls.push({ path, options });
    return path === 'categories' ? [{ id: 73, name: 'Malas' }] : resultPage([product(1)]);
  });
  assert.deepEqual(await catalog.categories(controller.signal), [{ id: 73, name: 'Malas' }]);
  await catalog.products({ category_id: 73, q: 'teste', sort: 'price_asc' }, controller.signal);
  assert.equal(calls[1].options.query.category_id, '73');
  assert.equal(calls[1].options.query.page_size, 12);
  assert.equal(calls[1].options.signal, controller.signal);
});

test('sizes use ALL category pages, ignore visible search/price filters and include sizes on later pages', async () => {
  const calls = [];
  const products = Array.from({ length: 205 }, (_, index) => product(index + 1, { size: index < 100 ? 'Mini' : index < 200 ? 'Grande' : 'Único' }));
  const catalog = createCatalogService(async (path, { query }) => {
    calls.push(query);
    return resultPage(products.slice((query.page - 1) * 100, query.page * 100), products.length, query.page, 100);
  });
  assert.deepEqual(await catalog.sizes('73'), ['Grande', 'Mini', 'Único']);
  assert.equal(calls.length, 3);
  for (const query of calls) {
    assert.equal(query.category_id, '73'); assert.equal(query.page_size, 100);
    assert.equal(query.q, undefined); assert.equal(query.price_min, undefined);
  }
});

test('size options can load all categories and handle empty or cancelled catalogs', async () => {
  const calls = [];
  const catalog = createCatalogService(async (path, { query }) => { calls.push(query); return resultPage([], 0, query.page, 100); });
  assert.deepEqual(await catalog.sizes(undefined), []);
  assert.equal(calls[0].category_id, undefined);
  const controller = new AbortController(); controller.abort();
  await assert.rejects(catalog.sizes('1', controller.signal), { name: 'AbortError' });
  assert.equal(calls.length, 1);
});

test('size options fail explicitly on changing totals, duplicates or incomplete page sequences', async () => {
  for (const mode of ['total', 'duplicate', 'empty']) {
    const catalog = createCatalogService(async (path, { query }) => {
      if (query.page === 1) return resultPage(Array.from({ length: 100 }, (_, i) => product(i + 1)), 101, 1, 100);
      return resultPage(mode === 'empty' ? [] : [product(mode === 'duplicate' ? 1 : 101)], mode === 'total' ? 102 : 101, 2, 100);
    });
    await assert.rejects(catalog.sizes('1'), { code: 'CATALOG_CHANGED' });
  }
});

test('catalog rejects malformed category/product responses and propagates sanitized service failures', async () => {
  for (const value of [null, [{ id: 1, name: 'A' }, { id: 1, name: 'B' }], [{ id: '1', name: 'A' }]]) {
    await assert.rejects(createCatalogService(async () => value).categories(), { code: 'INVALID_CATALOG_RESPONSE' });
  }
  for (const value of [null, resultPage([product(1, { stock: -1 })]), resultPage([product(1, { price: 'private' })]),
    resultPage([product(1)], 1, 2), resultPage([], -1), resultPage([product(1, { size: null })])]) {
    await assert.rejects(createCatalogService(async () => value).products({}), { code: 'INVALID_CATALOG_RESPONSE' });
  }
  await assert.rejects(createCatalogService(async () => { throw new Error('service unavailable'); }).categories());
});

test('featured sample is selected once per completed load and never mutates official products', async () => {
  const items = Array.from({ length: 10 }, (_, i) => product(i + 1));
  const original = structuredClone(items);
  const sample = sampleProducts(items, 4, () => 0);
  assert.equal(sample.length, 4); assert.equal(new Set(sample.map(item => item.id)).size, 4);
  assert.deepEqual(items, original); assert.deepEqual(sampleProducts([], 4), []);
  const catalog = createCatalogService(async () => resultPage(items, 10, 1, 100));
  assert.equal((await catalog.featured()).length, 4);
});

test('category brands include every category page, deduplicate and retain global endpoint without category', async () => {
  const calls = [];
  const catalog = createCatalogService(async (resource, options) => {
    calls.push({ resource, query: options.query });
    if (resource === 'brands') return ['Global Brand'];
    assert.equal(options.query.category_id, '73');
    assert.equal(options.query.page_size, 100);
    return options.query.page === 1 ? resultPage(Array.from({ length: 100 }, (_, i) => product(i + 1, { brand: 'Marca A' })), 101, 1, 100) :
      resultPage([product(101, { brand: 'Marca Z' })], 101, 2, 100);
  });
  assert.deepEqual(await catalog.brands(undefined, '73'), ['Marca A', 'Marca Z']);
  assert.equal(calls.length, 2);
  assert.deepEqual(await catalog.brands(), ['Global Brand']);
  assert.equal(calls.at(-1).resource, 'brands');
  const empty = createCatalogService(async () => resultPage([], 0, 1, 100));
  assert.deepEqual(await empty.brands(undefined, '73'), []);
});

test('home featured excludes sold-out products before sampling and handles limited stock selection', async () => {
  const items = Array.from({ length: 9 }, (_, i) => product(i + 1, { stock: i < 5 ? 0 : i - 4 }));
  const original = structuredClone(items);
  const catalog = createCatalogService(async () => resultPage(items, items.length, 1, 100));
  const featured = await catalog.featured();
  assert.equal(featured.length, 4);
  assert.ok(featured.every(item => item.stock > 0));
  assert.deepEqual(items, original);
  const few = items.slice(4, 7);
  assert.equal((await createCatalogService(async () => resultPage(few, few.length, 1, 100)).featured()).length, 2);
  const soldOut = items.slice(0, 5);
  assert.deepEqual(await createCatalogService(async () => resultPage(soldOut, soldOut.length, 1, 100)).featured(), []);
});

test('resource guards out-of-order responses even if transport ignores cancellation', async () => {
  const old = gate(), recent = gate(); const resource = createResource(); let notifications = 0;
  const off = resource.subscribe(() => notifications++);
  const first = resource.load('first', () => old.promise); await Promise.resolve();
  const second = resource.load('second', () => recent.promise); await Promise.resolve();
  recent.resolve('current'); await second.done; old.resolve('stale'); await first.done;
  assert.deepEqual(resource.getSnapshot(), { key: 'second', status: 'success', data: 'current' });
  assert.equal(resource.getSnapshot(), resource.getSnapshot());
  assert.equal(notifications, 3); off();
});

test('resource handles unmount/StrictMode cancellation, retries and sanitizes failures', async () => {
  const resource = createResource(); let calls = 0;
  const cancelled = resource.load('old', () => { calls++; }); cancelled.cancel(); cancelled.cancel();
  await cancelled.done; assert.equal(calls, 0);
  const failed = resource.load('retry', async () => { throw new Error('private response'); });
  await failed.done; assert.deepEqual(resource.getSnapshot(), { key: 'retry', status: 'error', data: null });
  const succeeded = resource.load('retry', async () => ['ok']); await succeeded.done;
  assert.deepEqual(resource.getSnapshot().data, ['ok']);
  cancelled.cancel(); assert.equal(resource.getSnapshot().status, 'success');
});

test('resource discards rejected requests after unmount', async () => {
  const resource = createResource(), wait = gate();
  const operation = resource.load('gone', async () => { await wait.promise; throw new Error('private'); });
  await Promise.resolve(); operation.cancel(); wait.resolve(); await operation.done;
  assert.equal(resource.getSnapshot().status, 'loading');
});

test('presentation uses server values, correct low stock thresholds and only trusted static images', () => {
  assert.equal(formatPrice('69.90'), 'R$ 69,90');
  assert.equal(stockLabel(0).label, 'Produto esgotado');
  assert.equal(stockLabel(1).label, 'Últimas unidades!'); assert.equal(stockLabel(3).kind, 'low-stock');
  assert.equal(stockLabel(4).kind, 'available');
  assert.equal(productImage('/static/product-placeholder.svg'), 'http://localhost:8000/static/product-placeholder.svg');
  for (const image of [undefined, '//evil.test/image', 'https://evil.test', '/static/../private', '/static//private']) {
    assert.equal(productImage(image), '/product-placeholder.svg');
  }
});
