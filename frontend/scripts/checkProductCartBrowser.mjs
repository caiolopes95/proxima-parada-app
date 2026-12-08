import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import { browserSession } from './browserSession.mjs';

const browser = await browserSession();
const checks = [], screenshots = [], simulated = [];
const key = 'proxima-parada.cart.v1';
const products = await (await fetch('http://localhost:8000/api/v1/products?page_size=100')).json();
const product = products.items.find(item => item.stock >= 8 && item.colors.length > 1);
const soldOut = products.items.find(item => item.stock === 0);
assert.ok(product && soldOut, 'Official dataset must have available multi-color and sold-out products');
const money = value => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(Number(value));
try {
  const page = await browser.tab();
  const { cdp, evaluate, wait } = page;
  await cdp('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false });
  const snapshot = () => evaluate(`JSON.parse(localStorage.getItem(${JSON.stringify(key)}))`);
  const ready = () => wait(`document.querySelector('.cart-summary dl') && document.querySelector('.cart-lines')?.getAttribute('aria-busy') === 'false'`);
  const screenshot = async name => { await page.screenshot(name); screenshots.push(name); };
  const add = async color => {
    await evaluate(`Array.from(document.querySelectorAll('[name="product-color"]')).find(input => input.value === ${JSON.stringify(color)}).click()`);
    await evaluate(`document.querySelector('.product-purchase').requestSubmit()`);
    await wait(`document.querySelector('.product-purchase .success-message') !== null && !document.querySelector('.add-to-cart').disabled`);
  };
  await page.navigate(`#/catalogo?category_id=${product.category.id}`);
  await wait(`document.querySelector('a[href="#/produto/${product.id}"]') !== null`);
  await evaluate(`document.querySelector('a[href="#/produto/${product.id}"]').click()`);
  await wait(`document.querySelector('.product-detail-info h1')?.textContent === ${JSON.stringify(product.name)}`);
  assert.equal(await evaluate(`document.querySelector('.detail-price').textContent`), money(product.price));
  await evaluate(`document.querySelector('.product-purchase').requestSubmit()`);
  await wait(`document.querySelector('.product-purchase [role="alert"]')?.textContent.includes('Selecione')`);
  await evaluate(`document.querySelector('[aria-label="Aumentar quantidade"]').click()`);
  await wait(`document.querySelector('.quantity-control input').value === '2'`);
  await add(product.colors[0]);
  await add(product.colors[0]);
  assert.equal((await snapshot()).items[0].quantity, 4);
  await evaluate(`document.querySelector('[aria-label="Diminuir quantidade"]').click()`);
  await wait(`document.querySelector('.quantity-control input').value === '1'`);
  await add(product.colors[1]);
  let stored = await snapshot();
  assert.equal(stored.items.length, 2); assert.deepEqual(stored.items.map(item => item.quantity), [4, 1]);
  assert.doesNotMatch(JSON.stringify(stored), /price|total|stock|name|token/);
  checks.push('Catalog → product: official fields, required API color, quantity, repeated-color consolidation, distinct colors');
  await screenshot('product-cart-product-desktop.png');
  await evaluate(`document.querySelector('.header-cart').click()`); await ready();
  const officialQuote = await (await fetch('http://localhost:8000/api/v1/cart/quote', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ items: stored.items.map(({ product_id, color, quantity }) => ({ product_id, color, quantity })) }),
  })).json();
  const summary = await evaluate(`Array.from(document.querySelectorAll('.cart-summary dd')).map(item => item.textContent)`);
  assert.deepEqual(summary, [officialQuote.subtotal, officialQuote.shipping_total, officialQuote.total].map(money));
  assert.equal(officialQuote.stock_reserved, false);
  await screenshot('product-cart-cart-desktop.png');
  checks.push('Cart: two colors, exact unit/line/subtotal/total from quote and free shipping; no reservation');
  await cdp('Page.reload'); await ready(); assert.deepEqual(await snapshot(), stored);
  await evaluate('history.back()'); await wait(`location.hash === '#/produto/${product.id}' && document.querySelector('.product-purchase') !== null`);
  await evaluate('history.forward()'); await ready();
  checks.push('Direct cart reload, browser back/forward and guest persistence');
  await evaluate(`document.querySelector('.cart-item .quantity-control button').click();`);
  await wait(`document.querySelector('.cart-item .quantity-control input').value === '3'`);
  await evaluate(`document.querySelector('.cart-item form').requestSubmit()`); await ready();
  assert.equal((await snapshot()).items[0].quantity, 3);
  await evaluate(`document.querySelectorAll('.remove-item')[1].click()`);
  await wait(`document.querySelectorAll('.cart-item').length === 1`); await ready();
  checks.push('Quantity update and variant-specific removal recalculate through quote');

  const second = await browser.tab(); await second.navigate(`#/produto/${product.id}`);
  await second.wait(`document.querySelector('.product-purchase') !== null`);
  await second.evaluate(`Array.from(document.querySelectorAll('[name="product-color"]')).find(input => input.value === ${JSON.stringify(product.colors[0])}).click(); document.querySelector('.product-purchase').requestSubmit()`);
  await second.wait(`document.querySelector('.success-message') !== null`);
  await wait(`document.querySelector('.cart-item .quantity-control input')?.value === '4'`); await ready();
  assert.equal((await snapshot()).items[0].quantity, 4);
  checks.push('Two real Chrome tabs: visitor cart synchronization with Web Locks and storage events');
  await evaluate(`document.querySelector('.cart-summary .button').click()`);
  await wait(`location.hash.startsWith('#/login?') && new URLSearchParams(location.hash.split('?')[1]).get('returnTo') === '#/checkout'`);
  assert.equal((await snapshot()).items[0].quantity, 4);
  await evaluate(`location.hash = '#/carrinho'`); await ready();
  checks.push('Proceed revalidates quote and requires login with checkout return, preserving visitor cart');

  let mode = null;
  const unlisten = browser.onEvent(message => {
    if (message.method !== 'Fetch.requestPaused' || message.sessionId !== page.sessionId) return;
    const requestId = message.params.requestId;
    const responseHeaders = [{ name: 'Content-Type', value: 'application/json' },
      { name: 'Access-Control-Allow-Origin', value: 'http://localhost:5173' }];
    const promise = mode === 'network' ? cdp('Fetch.failRequest', { requestId, errorReason: 'Failed' }) : mode ?
      cdp('Fetch.fulfillRequest', { requestId, responseCode: 409, responseHeaders,
        body: Buffer.from(JSON.stringify({ error: { code: mode, message: 'Synthetic failure for isolated development verification' } })).toString('base64') }) :
      cdp('Fetch.continueRequest', { requestId });
    promise.catch(() => {});
  });
  await cdp('Fetch.enable', { patterns: [{ urlPattern: 'http://localhost:8000/api/v1/cart/quote', requestStage: 'Request' }] });
  for (const code of ['OUT_OF_STOCK', 'INSUFFICIENT_STOCK', 'PRODUCT_UNAVAILABLE', 'network']) {
    mode = code; const before = await snapshot();
    await evaluate(`document.querySelector('.cart-summary .text-button').click()`);
    await wait(`document.querySelector('.cart-alert') !== null`);
    assert.deepEqual(await snapshot(), before);
    assert.equal(await evaluate(`document.querySelector('.cart-summary dl') === null && document.querySelector('.cart-summary .button').disabled`), true);
    assert.equal(await evaluate(`document.querySelectorAll('.cart-line-prices strong').length`), 0);
    if (code === 'OUT_OF_STOCK') await screenshot('product-cart-cart-unavailable.png');
    simulated.push(code);
    mode = null; await evaluate(`document.querySelector('.cart-summary .text-button').click()`); await ready();
  }
  checks.push('Synthetic quote stock/unavailable/network failures: data preserved, obsolete values hidden, proceed blocked and retry recovers');
  mode = 'network'; await evaluate(`document.querySelector('.remove-item').click()`);
  await wait(`document.body.innerText.includes('Seu carrinho está vazio')`);
  assert.equal((await snapshot()).items.length, 0);
  mode = null; await cdp('Fetch.disable'); unlisten();
  checks.push('Removing final item works without quote API and renders empty cart');
  await page.navigate(`#/produto/${soldOut.id}`);
  await wait(`document.querySelector('.product-detail-info h1')?.textContent === ${JSON.stringify(soldOut.name)}`);
  assert.equal(await evaluate(`document.querySelector('.add-to-cart').disabled`), true);
  await screenshot('product-cart-product-sold-out.png');
  await page.navigate(`#/produto/${Math.max(...products.items.map(item => item.id)) + 100000}`);
  await wait(`document.body.innerText.includes('Produto não encontrado')`);
  checks.push('Sold-out product remains visible but cannot be added; nonexistent direct URL shows 404 state');
  await cdp('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
  await page.navigate(`#/produto/${product.id}`); await wait(`document.querySelector('.product-purchase') !== null`);
  assert.equal(await evaluate(`document.documentElement.scrollWidth <= innerWidth`), true);
  await screenshot('product-cart-product-mobile.png');
  await add(product.colors[0]); await evaluate(`document.querySelector('.header-cart').click()`); await ready();
  assert.equal(await evaluate(`document.documentElement.scrollWidth <= innerWidth`), true);
  await screenshot('product-cart-cart-mobile.png');
  await evaluate(`document.querySelector('.remove-item').click()`);
  await wait(`document.body.innerText.includes('Seu carrinho está vazio')`);
  await screenshot('product-cart-cart-empty.png');
  checks.push('Product/cart at mobile viewport 390px without document horizontal overflow');
  const after = await (await fetch(`http://localhost:8000/api/v1/products/${product.id}`)).json();
  assert.equal(after.stock, product.stock); assert.equal(after.price, product.price);
  assert.deepEqual(browser.exceptions, []);
  await writeFile(path.join(browser.workspace, 'tests/evidence/product-cart-browser.json'), JSON.stringify({
    browser: (await browser.send('Browser.getVersion')).product, checks, screenshots, simulatedFailures: simulated,
    unchangedBackend: { product_id: product.id, stockUnchanged: true, priceUnchanged: true },
    uncaughtExceptions: browser.exceptions, authenticatedSessionValidation: 'Still mandatory and pending; no login/account/order was created',
  }, null, 2));
  process.stdout.write(`${checks.length} product/cart browser groups passed.\n`);
  await browser.send('Browser.close');
} finally { await browser.close(); }
