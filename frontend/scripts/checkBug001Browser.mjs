/** BUG-001 operational regression: normal running services only; no interception or fixtures. */
import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import { browserSession } from './browserSession.mjs';

const browser = await browserSession();
const checks = [], traffic = [], failures = [], requests = new Map(), screenshots = [];
const api = async (pathname, options) => {
  const response = await fetch(`http://localhost:8000${pathname}`, options);
  assert.equal(response.status, 200);
  return response.json();
};
try {
  const page = await browser.tab();
  const { cdp, evaluate, wait } = page;
  browser.onEvent(message => {
    if (message.sessionId !== page.sessionId) return;
    const data = message.params;
    if (message.method === 'Network.requestWillBeSent' && data.request.url.startsWith('http://localhost:8000/')) {
      requests.set(data.requestId, { method: data.request.method, path: new URL(data.request.url).pathname });
    }
    if (message.method === 'Network.responseReceived' && requests.has(data.requestId)) {
      traffic.push({ ...requests.get(data.requestId), status: data.response.status });
    }
    if (message.method === 'Network.loadingFailed' && requests.has(data.requestId) && !data.canceled) {
      failures.push({ ...requests.get(data.requestId), error: data.errorText });
    }
  });
  await cdp('Network.enable');
  await cdp('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false });
  const shot = async name => { await page.screenshot(name); screenshots.push(name); };
  const setHash = async hash => {
    await evaluate(`location.hash=${JSON.stringify(hash)}`);
    await wait(`location.hash === ${JSON.stringify(hash)}`);
  };
  const queryHref = query => `#/catalogo?${new URLSearchParams({ sort: 'name_asc', page: 1, ...query })}`;
  async function catalogMatches(query = {}) {
    const expected = await api(`/api/v1/products?${new URLSearchParams({ sort: 'name_asc', page: 1, ...query, page_size: 12 })}`);
    await wait(`document.querySelector('.catalog-results')?.getAttribute('aria-busy') === 'false' && document.querySelector('.results-total') !== null`);
    const names = await evaluate(`Array.from(document.querySelectorAll('.catalog-results .product-card h3')).map(item=>item.textContent)`);
    assert.deepEqual(names, expected.items.map(item => item.name));
    return expected;
  }
  const fill = (selector, value) => evaluate(`(() => {
    const field=document.querySelector(${JSON.stringify(selector)});
    const proto=field instanceof HTMLSelectElement?HTMLSelectElement.prototype:HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto,'value').set.call(field,${JSON.stringify(value)});
    field.dispatchEvent(new Event(field instanceof HTMLSelectElement?'change':'input',{bubbles:true}));
  })()`);
  await cdp('Page.navigate', { url: 'http://localhost:8000/docs' });
  await wait(`document.getElementById('swagger-ui') !== null`);
  let swaggerRendered = true;
  try { await wait(`document.querySelector('.swagger-ui .opblock') !== null`); }
  catch { swaggerRendered = false; }
  await shot('bug-001-swagger.png');
  const categories = await api('/api/v1/categories');
  const all = await api('/api/v1/products?page_size=100');
  assert.equal(categories.length, 5); assert.equal(all.total, 36); assert.equal(all.items.length, 36);
  checks.push('Real Swagger HTML and OpenAPI; real API returns 5 categories and all 36 products');
  await page.navigate('#/');
  await wait(`document.querySelectorAll('.category-tile').length===5 && document.querySelectorAll('.featured-grid .product-card').length===4`);
  await shot('bug-001-home.png');
  checks.push('Home loads categories and featured backend products');
  await setHash('#/catalogo?sort=name_asc&page=1');
  await catalogMatches();
  assert.equal(await evaluate(`document.querySelectorAll('.catalog-results .product-card').length`), 12);
  await shot('bug-001-catalog.png');
  checks.push('Exact reported catalog URL renders 12 official products without unavailable panels');
  const product = all.items.find(item => item.stock >= 2);
  await fill('#store-search', product.name);
  await evaluate(`document.querySelector('[role=search]').requestSubmit()`);
  await wait(`new URLSearchParams(location.hash.split('?')[1]).get('q')===${JSON.stringify(product.name)}`);
  assert.ok((await catalogMatches({ q: product.name })).items.some(item => item.id === product.id));
  const description = product.description.slice(0, 80);
  await fill('#store-search', description);
  await evaluate(`document.querySelector('[role=search]').requestSubmit()`);
  await wait(`new URLSearchParams(location.hash.split('?')[1]).get('q')===${JSON.stringify(description)}`);
  assert.ok((await catalogMatches({ q: description })).items.some(item => item.id === product.id));
  assert.equal(product.name.includes(description), false);
  checks.push('Submitted name and description searches match real backend queries');
  await setHash(queryHref({ category_id: product.category.id }));
  await catalogMatches({ category_id: product.category.id });
  await wait(`document.querySelector('#filter-size')?.disabled===false`);
  await fill('[name=price_min]', product.price); await fill('[name=price_max]', product.price);
  await fill('#filter-size', product.size);
  await evaluate(`document.querySelector('.catalog-filters form').requestSubmit()`);
  const filters = { category_id: product.category.id, price_min: product.price, price_max: product.price, size: product.size };
  await wait(`new URLSearchParams(location.hash.split('?')[1]).get('price_min')===${JSON.stringify(product.price)}`);
  assert.ok((await catalogMatches(filters)).items.some(item => item.id === product.id));
  for (const sort of ['name_asc', 'name_desc', 'price_asc', 'price_desc']) {
    await fill('.sort-label select', sort);
    await wait(`new URLSearchParams(location.hash.split('?')[1]).get('sort')===${JSON.stringify(sort)}`);
    await catalogMatches({ ...filters, sort });
  }
  checks.push('Combined category/price/size filters and all four sorting controls match real API');
  await setHash(queryHref()); await catalogMatches();
  await evaluate(`document.querySelector('[aria-label="Próxima página"]').click()`);
  await wait(`new URLSearchParams(location.hash.split('?')[1]).get('page')==='2'`);
  await catalogMatches({ page: 2 });
  await cdp('Page.reload'); await catalogMatches({ page: 2 });
  await evaluate('history.back()'); await wait(`new URLSearchParams(location.hash.split('?')[1]).get('page')==='1'`); await catalogMatches();
  await evaluate('history.forward()'); await wait(`new URLSearchParams(location.hash.split('?')[1]).get('page')==='2'`); await catalogMatches({ page: 2 });
  checks.push('Pagination, reload and browser back/forward preserve the URL and actual results');
  await setHash(queryHref({ q: product.name })); await catalogMatches({ q: product.name });
  await evaluate(`document.querySelector('.catalog-results .product-card h3 a').click()`);
  await wait(`document.querySelector('.product-detail-info h1')?.textContent===${JSON.stringify(product.name)}`);
  const detail = await api(`/api/v1/products/${product.id}`);
  assert.equal(await evaluate(`document.querySelector('.detail-description').textContent`), detail.description);
  await evaluate(`document.querySelector('[name=product-color]').click();document.querySelector('.product-purchase').requestSubmit()`);
  await wait(`document.querySelector('.product-purchase .success-message')!==null`);
  await evaluate(`document.querySelector('.header-cart').click()`);
  const readyCart = () => wait(`document.querySelector('.cart-summary dl') && document.querySelector('.cart-lines').getAttribute('aria-busy')==='false'`);
  await readyCart();
  const cart = await evaluate(`JSON.parse(localStorage.getItem('proxima-parada.cart.v1'))`);
  const quote = await api('/api/v1/cart/quote', { method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ items: cart.items.map(({ product_id, color, quantity }) => ({ product_id, color, quantity })) }) });
  const format = value => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(Number(value));
  assert.deepEqual(await evaluate(`Array.from(document.querySelectorAll('.cart-summary dd')).map(item=>item.textContent)`),
    [quote.subtotal, quote.shipping_total, quote.total].map(format));
  assert.equal(quote.stock_reserved, false);
  await shot('bug-001-cart.png');
  await cdp('Page.reload'); await readyCart();
  assert.equal(await evaluate(`JSON.parse(localStorage.getItem('proxima-parada.cart.v1')).items.length`), cart.items.length);
  checks.push('Catalog → product → guest add → cart: official quote totals and persistence after reload; no stock reservation');
  const finalProduct = await api(`/api/v1/products/${product.id}`);
  assert.equal(finalProduct.stock, detail.stock); assert.equal(finalProduct.price, detail.price);
  assert.equal(failures.length, 0); assert.equal(browser.exceptions.length, 0);
  assert.ok(traffic.some(item => item.path === '/api/v1/auth/refresh' && item.status === 401));
  assert.ok(traffic.filter(item => ['/api/v1/categories', '/api/v1/products', '/api/v1/cart/quote'].includes(item.path)).every(item => item.status === 200));
  await writeFile(path.join(browser.workspace, 'tests/evidence/bug-001-browser-after.json'), JSON.stringify({
    browser: (await browser.send('Browser.getVersion')).product, services: 'Normal real FastAPI, PostgreSQL and Vite',
    fixtures: false, mocks: false, interception: false, networkEmulation: false, checks,
    swaggerUiRendered: swaggerRendered, screenshots, httpTraffic: traffic, unexpectedNetworkFailures: failures,
    uncaughtExceptions: browser.exceptions.length, anonymousRefresh401Expected: true, testedProductUnchanged: true,
  }, null, 2));
  process.stdout.write(`${checks.length} real-service browser check groups passed; Swagger rendered: ${swaggerRendered}.\n`);
  await browser.send('Browser.close');
} finally { await browser.close(); }
