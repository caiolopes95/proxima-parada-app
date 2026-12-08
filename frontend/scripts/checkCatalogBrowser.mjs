/** Local development verification in installed Chrome, via native CDP. No extra packages. */
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdir, mkdtemp, writeFile, rm } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const workspace = path.resolve(fileURLToPath(new URL('../../', import.meta.url)));
const evidence = path.join(workspace, 'tests/evidence');
const tempRoot = path.join(workspace, 'tests/.tmp');
await mkdir(tempRoot, { recursive: true });
const profile = await mkdtemp(path.join(tempRoot, 'catalog-browser-'));
const chrome = spawn('C:/Program Files/Google/Chrome/Application/chrome.exe', [
  '--headless=new', '--remote-debugging-port=0', '--remote-debugging-address=127.0.0.1',
  `--user-data-dir=${profile}`, '--no-first-run', '--no-default-browser-check', '--disable-extensions',
  '--disable-sync', '--disable-background-networking', 'about:blank',
], { windowsHide: true, stdio: ['ignore', 'ignore', 'pipe'] });
let socket;
const checks = [];
const exceptions = [];
const screenshotFiles = [];
try {
  const endpoint = await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Chrome startup timeout')), 15000);
    chrome.on('error', reject);
    chrome.stderr.on('data', chunk => {
      const match = String(chunk).match(/DevTools listening on (ws:\/\/[^\s]+)/);
      if (match) { clearTimeout(timer); resolve(match[1]); }
    });
  });
  socket = new WebSocket(endpoint);
  await new Promise((resolve, reject) => { socket.addEventListener('open', resolve); socket.addEventListener('error', reject); });
  let id = 0;
  const waiting = new Map();
  socket.addEventListener('message', event => {
    const message = JSON.parse(String(event.data));
    if (message.id) {
      const pending = waiting.get(message.id); if (!pending) return;
      waiting.delete(message.id); clearTimeout(pending.timer);
      if (message.error) pending.reject(new Error(message.error.message)); else pending.resolve(message.result);
    }
    if (message.method === 'Runtime.exceptionThrown') exceptions.push(message.params.exceptionDetails.text);
  });
  const send = (method, params = {}, sessionId) => new Promise((resolve, reject) => {
    const current = ++id;
    const timer = setTimeout(() => { waiting.delete(current); reject(new Error(`CDP timeout: ${method}`)); }, 15000);
    waiting.set(current, { resolve, reject, timer });
    socket.send(JSON.stringify({ id: current, method, params, ...(sessionId ? { sessionId } : {}) }));
  });
  const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
  const cdp = (method, params) => send(method, params, sessionId);
  await cdp('Runtime.enable'); await cdp('Page.enable');
  const evaluate = async expression => {
    const result = await cdp('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (result.exceptionDetails) throw new Error('Browser evaluation failed');
    return result.result.value;
  };
  const waitUntil = async expression => {
    const deadline = Date.now() + 12000;
    while (Date.now() < deadline) {
      if (await evaluate(expression)) return;
      await new Promise(resolve => setTimeout(resolve, 100));
    }
    throw new Error(`Browser condition not met: ${expression}`);
  };
  const navigate = async hash => {
    await evaluate(`location.hash = ${JSON.stringify(hash)}`);
    await waitUntil(`location.hash === ${JSON.stringify(hash)}`);
  };
  const screenshot = async name => {
    const value = await cdp('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true });
    await writeFile(path.join(evidence, name), Buffer.from(value.data, 'base64'));
    screenshotFiles.push(name);
  };
  const snapshotCards = () => evaluate(`Array.from(document.querySelectorAll('.product-card')).map(card => card.innerText)`);
  await cdp('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false });
  await cdp('Page.navigate', { url: 'http://localhost:5173/#/' });
  await waitUntil(`document.querySelectorAll('.featured-grid .product-card').length === 4 && document.querySelectorAll('.category-tile').length === 5`);
  const homeSelection = await snapshotCards();
  await evaluate(`document.querySelector('#store-search').value = 'not submitted'`);
  await new Promise(resolve => setTimeout(resolve, 250));
  assert.deepEqual(await snapshotCards(), homeSelection);
  assert.equal(await evaluate(`location.hash`), '#/');
  await evaluate(`document.querySelector('#store-search').value = ''`);
  checks.push('Home desktop: five API categories, four stable featured products, no autocomplete');
  await screenshot('store-home-desktop.png');
  const categories = await (await fetch('http://localhost:8000/api/v1/categories')).json();
  const all = await (await fetch('http://localhost:8000/api/v1/products?page_size=100')).json();
  const accessories = categories.find(item => item.name === 'Acessórios');
  const malas = categories.find(item => item.name === 'Malas');
  for (const category of categories) {
    await navigate(`#/catalogo?category_id=${category.id}&sort=name_asc&page=1`);
    const expected = Math.min(12, all.items.filter(item => item.category.id === category.id).length);
    await waitUntil(`document.querySelector('#catalog-title')?.textContent === ${JSON.stringify(category.name)} && document.querySelectorAll('.catalog-results .product-card').length === ${expected} && document.querySelector('#filter-size')?.disabled === false`);
    const expectedPage = await (await fetch(`http://localhost:8000/api/v1/products?category_id=${category.id}&page_size=12&sort=name_asc`)).json();
    assert.deepEqual(await evaluate(`Array.from(document.querySelectorAll('.catalog-results .product-card h3')).map(item => item.textContent)`),
      expectedPage.items.map(item => item.name));
  }
  checks.push('All five category catalogs: IDs resolved from API, sizes loaded');
  for (const sort of ['name_asc', 'name_desc', 'price_asc', 'price_desc']) {
    await evaluate(`document.querySelector('.sort-label select').value=${JSON.stringify(sort)}; document.querySelector('.sort-label select').dispatchEvent(new Event('change',{bubbles:true}))`);
    await waitUntil(`location.hash.includes('sort=${sort}') && document.querySelector('.catalog-results').getAttribute('aria-busy') === 'false'`);
    const expected = await (await fetch(`http://localhost:8000/api/v1/products?category_id=${accessories.id}&page_size=12&sort=${sort}`)).json();
    assert.deepEqual(await evaluate(`Array.from(document.querySelectorAll('.catalog-results .product-card h3')).map(item => item.textContent)`), expected.items.map(item => item.name));
  }
  checks.push('All four sort controls match backend ordering and reset pagination');
  await navigate(`#/catalogo?category_id=${accessories.id}&sort=price_desc&page=1`);
  await waitUntil(`document.querySelectorAll('.catalog-results .product-card').length === 12 && document.querySelector('select').value !== undefined && document.querySelector('.sort-label select')?.value === 'price_desc'`);
  // Wait for the latest response, not only for a matching card count from the prior route.
  await waitUntil(`document.querySelector('.catalog-results')?.getAttribute('aria-busy') === 'false'`);
  await screenshot('store-catalog-desktop.png');
  await evaluate(`document.querySelector('[aria-label="Próxima página"]').click()`);
  await waitUntil(`location.hash.includes('page=2') && document.querySelectorAll('.catalog-results .product-card').length === 5 && document.querySelector('.catalog-results').getAttribute('aria-busy') === 'false'`);
  assert.match(await evaluate('location.hash'), /category_id=.*sort=price_desc.*page=2/);
  await cdp('Page.reload');
  await waitUntil(`document.querySelectorAll('.catalog-results .product-card').length === 5 && document.querySelector('#filter-size')?.disabled === false`);
  await evaluate('history.back()');
  await waitUntil(`location.hash.includes('page=1') && document.querySelectorAll('.catalog-results .product-card').length === 12`);
  await evaluate('history.forward()');
  await waitUntil(`location.hash.includes('page=2') && document.querySelectorAll('.catalog-results .product-card').length === 5`);
  checks.push('Pagination 12/page: query preserved across next, reload, browser back and forward');
  await evaluate(`document.querySelector('#store-search').value = 'produto-sem-correspondencia'; document.querySelector('[role="search"]').requestSubmit()`);
  await waitUntil(`document.body.innerText.includes('Nenhum produto encontrado.')`);
  assert.match(await evaluate('location.hash'), /page=1/);
  await screenshot('store-catalog-empty.png');
  checks.push('Submitted search: URL updated, page reset, empty result state rendered');
  await navigate(`#/catalogo?category_id=${malas.id}&sort=name_asc&page=1`);
  await waitUntil(`document.querySelectorAll('.catalog-results .product-card').length === 5 && document.querySelector('#filter-size')?.disabled === false`);
  await evaluate(`document.querySelector('[name="price_min"]').value='800'; document.querySelector('[name="price_max"]').value='100'; document.querySelector('.catalog-filters form').requestSubmit()`);
  await waitUntil(`document.querySelector('.field-error')?.textContent.includes('mínimo')`);
  assert.equal(await evaluate(`location.hash.includes('price_min')`), false);
  await evaluate(`document.querySelector('[name="price_min"]').value='200'; document.querySelector('[name="price_max"]').value='500'; document.querySelector('#filter-size').value='Bordo'; document.querySelector('.catalog-filters form').requestSubmit()`);
  await waitUntil(`document.querySelectorAll('.catalog-results .product-card').length === 1 && document.querySelector('.catalog-results').getAttribute('aria-busy') === 'false'`);
  const query = new URLSearchParams((await evaluate('location.hash')).split('?')[1]);
  assert.equal(query.get('price_min'), '200'); assert.equal(query.get('size'), 'Bordo');
  checks.push('Combined category/price/size filters: validation before request and matching backend result');
  await navigate('#/catalogo?sort=name_asc&page=1');
  await waitUntil(`document.querySelectorAll('.catalog-results .product-card').length === 12 && document.querySelector('#filter-size')?.disabled === false`);
  const allSizes = [...new Set(all.items.map(item => item.size))].sort();
  assert.deepEqual((await evaluate(`Array.from(document.querySelector('#filter-size').options).slice(1).map(option => option.value)`)).sort(), allSizes);
  // Verify stock badges and prices against the backend across every public page.
  for (let page = 1; page <= Math.ceil(all.total / 12); page++) {
    const expected = await (await fetch(`http://localhost:8000/api/v1/products?page_size=12&page=${page}&sort=name_asc`)).json();
    await navigate(`#/catalogo?sort=name_asc&page=${page}`);
    await waitUntil(`document.querySelector('.catalog-results')?.getAttribute('aria-busy') === 'false' && document.querySelector('.page-count')?.textContent.includes('Página ${page} ')`);
    const actual = await evaluate(`Array.from(document.querySelectorAll('.catalog-results .product-card')).map(card => ({name:card.querySelector('h3').textContent,price:card.querySelector('.product-price').textContent,badge:card.querySelector('.stock-badge').textContent}))`);
    assert.deepEqual(actual.map(item => item.name), expected.items.map(item => item.name));
    for (let i = 0; i < expected.items.length; i++) {
      const item = expected.items[i];
      assert.equal(actual[i].price, new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(Number(item.price)));
      assert.ok(actual[i].badge.includes(item.stock === 0 ? 'Produto esgotado' : item.stock <= 3 ? 'Últimas unidades!' : 'Em estoque'));
    }
  }
  checks.push('All catalog pages: exact backend order/prices, sold-out visibility, stock 1–3 badges, all size options');
  await navigate('#/catalogo?sort=name_asc&page=999');
  await waitUntil(`document.body.innerText.includes('Não há produtos nesta página.')`);
  await navigate('#/catalogo?price_min=-1');
  await waitUntil(`document.body.innerText.includes('Não foi possível abrir este catálogo.')`);
  checks.push('Out-of-range page and invalid shared URL render actionable states');
  await cdp('Network.enable');
  await cdp('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
  await navigate('#/catalogo?sort=price_asc&page=1');
  await waitUntil(`document.querySelector('.catalog-results .error-state') !== null`);
  await screenshot('store-catalog-unavailable.png');
  await cdp('Network.emulateNetworkConditions', { offline: false, latency: 600, downloadThroughput: -1, uploadThroughput: -1 });
  await evaluate(`document.querySelector('.catalog-results .error-state button').click()`);
  await waitUntil(`document.querySelector('.catalog-results')?.getAttribute('aria-busy') === 'true'`);
  await waitUntil(`document.querySelectorAll('.catalog-results .product-card').length === 12 && document.querySelector('.catalog-results').getAttribute('aria-busy') === 'false'`);
  await cdp('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
  checks.push('Unavailable service, loading and retry recovery verified using browser network emulation');
  await cdp('Network.setBlockedURLs', { urls: ['http://localhost:8000/static/*'] });
  await cdp('Page.reload');
  await waitUntil(`document.querySelectorAll('.catalog-results .product-image img').length === 12 && Array.from(document.querySelectorAll('.catalog-results .product-image img')).every(img => img.dataset.fallback === 'true' && img.complete && img.naturalWidth > 0)`);
  await cdp('Network.setBlockedURLs', { urls: [] });
  checks.push('Broken backend images fall back to a working local placeholder without loops');
  await cdp('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
  await navigate('#/');
  await waitUntil(`document.querySelectorAll('.featured-grid .product-card').length === 4`);
  assert.equal(await evaluate(`document.documentElement.scrollWidth <= innerWidth`), true);
  await screenshot('store-home-mobile.png');
  await navigate(`#/catalogo?category_id=${accessories.id}&sort=name_asc&page=1`);
  await waitUntil(`document.querySelectorAll('.catalog-results .product-card').length === 12 && document.querySelector('#filter-size')?.disabled === false`);
  assert.equal(await evaluate(`document.documentElement.scrollWidth <= innerWidth`), true);
  await screenshot('store-catalog-mobile.png');
  checks.push('Home and catalog mobile at 390px: no document horizontal overflow');
  assert.deepEqual(exceptions, []);
  await writeFile(path.join(evidence, 'store-catalog-browser.json'), JSON.stringify({
    browser: 'Installed Google Chrome, headless CDP', baseURL: 'http://localhost:5173',
    checks, screenshots: screenshotFiles, uncaughtExceptions: exceptions,
    excluded: ['Authenticated login/refresh/logout cookies/CSRF across real tabs remain mandatory stabilization work',
      'Product detail, cart UI, login, checkout and admin were not implemented or tested'],
  }, null, 2));
  process.stdout.write(`${checks.length} browser check groups passed; screenshots and report saved.\n`);
  await send('Browser.close');
} finally {
  socket?.close(); chrome.kill();
  await new Promise(resolve => { if (chrome.exitCode !== null) resolve(); else { chrome.once('exit', resolve); setTimeout(resolve, 3000); } });
  // Only the isolated profile created above may be recursively removed.
  assert.ok(path.resolve(profile).startsWith(path.resolve(tempRoot) + path.sep));
  await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }).catch(() => {});
}
