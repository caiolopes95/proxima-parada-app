/** EST regressions on real Chrome/HTTP/PostgreSQL. No response interception; all writes roll back. */
import { spawn } from 'node:child_process';
import { randomBytes, randomUUID } from 'node:crypto';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { browserSession } from './browserSession.mjs';
const root = path.resolve(fileURLToPath(new URL('../../', import.meta.url)));
const evidence = path.join(root, 'tests/evidence'), controlFile = path.join(root, 'tests/.tmp/stabilization-fixes-control.json');
const origin = 'http://localhost:8003', storefront = 'http://localhost:5176';
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
const check = (value, label) => { if (!value) throw Error(`Check: ${label}`); };
const results = {}, screenshots = [], posts = [], orderStatuses = [], productReads = [], access = new Map();
const refresh = { requests: 0, active: 0, peak: 0, errors: 0 }; const activeRefresh = new Set();
let browser, server, vite, a, b, stage = 'startup', offset = 0, tracking = false, success = false;
const control = extra => writeFile(controlFile, JSON.stringify({ stop: false, offset, ...extra }));
const identities = [0, 1].map(i => ({ first_name: i ? 'Outra Pessoa' : 'Pessoa Isolada', last_name: 'Teste',
  email: `est-${randomUUID()}@example.com`, password: randomBytes(24).toString('base64url') + 'Aa1', cpf: '11144477735',
  postal_code: '01001000', street: 'Rua Fictícia', number: '10', neighborhood: 'Bairro Fictício', city: 'Cidade Fictícia', state: 'SP' }));
try {
  await mkdir(path.dirname(controlFile), { recursive: true });
  for (const port of [8003, 5176]) check(!await fetch(`http://localhost:${port}`).then(() => true).catch(() => false), 'fixture ports free');
  server = spawn(path.join(root, 'backend/.venv/Scripts/python.exe'), ['-B', path.join(root, 'tests/support/stabilization_browser_server.py')],
    { cwd: root, windowsHide: true, stdio: 'ignore' });
  vite = spawn(process.execPath, [path.join(root, 'frontend/node_modules/vite/bin/vite.js'), '--host', 'localhost', '--port', '5176', '--strictPort'],
    { cwd: path.join(root, 'frontend'), env: { ...process.env, VITE_API_ORIGIN: origin }, windowsHide: true, stdio: 'ignore' });
  for (const url of [origin + '/api/v1/categories', storefront]) {
    let ready = false;
    for (let i = 0; i < 150; i++) { if (await fetch(url).then(r => r.ok).catch(() => false)) { ready = true; break; } await pause(100); }
    check(ready, 'fixture real services ready');
  }
  const list = await (await fetch(origin + '/api/v1/products?q=Fixture%20Estabilizacao%20Isolada')).json();
  const product = list.items.find(p => p.sku.startsWith('XT-')); check(product?.stock === 50, 'own XT product only');
  const stock = async () => (await (await fetch(`${origin}/api/v1/products/${product.id}`)).json()).stock;
  browser = await browserSession(); a = await browser.tab(); b = await browser.tab();
  for (const tab of [a, b]) { await tab.cdp('Network.enable'); const wait = tab.wait; tab.wait = expression => wait(`Boolean(${expression})`); }
  await a.cdp('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false });
  const requestTypes = new Map();
  browser.onEvent(message => {
    const p = message.params || {}, requestKey = `${message.sessionId}:${p.requestId}`;
    if (message.method === 'Network.requestWillBeSent' && p.request.url.startsWith(origin + '/api/')) {
      const url = new URL(p.request.url);
      if (url.pathname === '/api/v1/auth/me') {
        const bearer = Object.entries(p.request.headers).find(([name]) => name.toLowerCase() === 'authorization');
        if (bearer) access.set(message.sessionId, bearer[1]); // RAM only, never serialized.
      }
      if (url.pathname.startsWith('/api/v1/products/')) productReads.push(url.pathname);
      if (p.request.method === 'POST' && url.pathname === '/api/v1/orders') {
        posts.push({ body: p.request.postData, key: Object.entries(p.request.headers).find(([name]) => name.toLowerCase() === 'idempotency-key')?.[1] });
        requestTypes.set(requestKey, 'order');
      }
      if (tracking && p.request.method === 'POST' && url.pathname === '/api/v1/auth/refresh') {
        refresh.requests++; activeRefresh.add(requestKey); refresh.active++; refresh.peak = Math.max(refresh.peak, refresh.active);
      }
    }
    if (message.method === 'Network.responseReceived') {
      if (requestTypes.get(requestKey) === 'order') orderStatuses.push(p.response.status);
      if (activeRefresh.has(requestKey) && p.response.status !== 200) refresh.errors++;
    }
    if (['Network.loadingFinished', 'Network.loadingFailed'].includes(message.method) && activeRefresh.delete(requestKey)) refresh.active--;
  });
  const go = async (tab, hash) => { await tab.cdp('Page.navigate', { url: `${storefront}/${hash}` }); await pause(400); };
  const click = (tab, text) => tab.evaluate(`(() => {const e=[...document.querySelectorAll('button,a')].find(e=>e.textContent.trim().includes(${JSON.stringify(text)}));if(!e)throw Error();e.click()})()`);
  const fill = (tab, name, value) => tab.evaluate(`(() => {const f=document.querySelector('[name="${name}"]'),p=f instanceof HTMLSelectElement?HTMLSelectElement.prototype:HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(p,'value').set.call(f,${JSON.stringify(value)});f.dispatchEvent(new Event(f instanceof HTMLSelectElement?'change':'input',{bubbles:true}))})()`);
  const shot = async (tab, name) => { await tab.cdp('Page.bringToFront'); const image = await tab.cdp('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
    await writeFile(path.join(evidence, name), Buffer.from(image.data, 'base64')); screenshots.push(name); };
  const add = async tab => { await go(tab, `#/produto/${product.id}`); await tab.wait(`document.querySelector('.product-purchase')`);
    await tab.evaluate(`document.querySelector('[name=product-color]').click()`); await tab.evaluate(`document.querySelector('.product-purchase').requestSubmit()`);
    await tab.wait(`document.querySelector('.product-purchase .success-message')`); };
  const register = async (tab, identity, destination) => {
    await go(tab, '#/cadastro?' + new URLSearchParams({ returnTo: destination })); await tab.wait(`document.querySelector('[name=first_name]') && !document.querySelector('.account-form button').disabled`);
    for (const [name, value] of Object.entries(identity)) await fill(tab, name, value);
    await tab.evaluate(`document.querySelector('.account-form').requestSubmit()`);
    await tab.wait(`location.hash === ${JSON.stringify(destination)} && !document.querySelector('[name=password]')`);
  };
  const review = async tab => {
    await tab.wait(`document.querySelector('.delivery-address') && !document.querySelector('.recovery-panel')`);
    await click(tab, 'Continuar para pagamento'); await tab.wait(`document.querySelector('[name=payment_method]')`);
    await tab.evaluate(`document.querySelector('[value=PIX]').click()`); await click(tab, 'Revisar pedido'); await tab.wait(`document.querySelector('.confirm-order')`);
  };
  const confirmation = async tab => { await tab.wait(`location.hash.startsWith('#/confirmacao/') && document.querySelector('.order-heading')`);
    return tab.evaluate(`Number(location.hash.split('/').at(-1))`); };
  const reset = async tab => { await go(tab, '#/checkout'); await tab.wait(`document.querySelector('.recovery-panel')`);
    await click(tab, 'Iniciar nova compra'); await tab.wait(`!document.querySelector('.recovery-panel')`); };
  const historyCount = async tab => { await go(tab, '#/pedidos'); await tab.wait(`document.querySelector('.orders-table') || document.querySelector('.empty-state p')`);
    return tab.evaluate(`document.querySelectorAll('.orders-table tbody tr').length`); };
  const faultStorage = (tab, failureAt) => tab.evaluate(`(() => {const original=Storage.prototype.setItem;let calls=0;
    window.__estStorageRestore=()=>{Storage.prototype.setItem=original;delete window.__estStorageRestore};
    Storage.prototype.setItem=function(key,value){if(key.startsWith('proxima-parada.checkout.v1.') && ++calls===${failureAt})throw new DOMException('Fixture storage failure','QuotaExceededError');return original.call(this,key,value)}})()`);
  const restoreStorage = tab => tab.evaluate(`window.__estStorageRestore?.()`);
  const localQuantity = tab => tab.evaluate(`JSON.parse(localStorage.getItem('proxima-parada.cart.v1')).items[0]?.quantity || 0`);

  stage = 'visitor cart, registration and real session';
  await add(a); await go(a, '#/checkout'); await a.wait(`location.hash.startsWith('#/login?')`);
  await register(a, identities[0], '#/checkout'); await review(a);
  const cookies = (await browser.send('Storage.getCookies')).cookies.filter(c => c.name === 'pp_refresh');
  check(cookies.length === 1 && cookies[0].httpOnly && cookies[0].sameSite === 'Lax', 'real HttpOnly cookie');
  check(await a.evaluate(`!document.cookie.includes('pp_refresh') && !Object.values({...localStorage,...sessionStorage}).some(v=>/eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/.test(v))`), 'no persisted/readable JWT or refresh');
  const csrf = await a.evaluate(`fetch('${origin}/api/v1/auth/refresh',{method:'POST',credentials:'include'}).then(r=>r.status)`);
  check(csrf === 403, 'real CSRF refusal'); results.authentication = { httpOnly: true, noPersistedTokens: true, csrfMissingStatus: csrf };

  stage = 'EST-001 exact A/B sequence'; await control({ delay_order: true });
  await click(a, 'Confirmar pedido simulado'); await a.wait(`document.querySelector('.recovery-panel button')?.textContent === 'Recuperar confirmação' && !document.querySelector('.recovery-panel button').disabled`);
  check(posts.length === 1 && await localQuantity(a) === 1, 'A timeout retains cart and attempt');
  await go(b, '#/checkout'); await b.wait(`document.querySelector('.recovery-panel button')?.textContent === 'Recuperar confirmação'`);
  await click(b, 'Recuperar confirmação'); const firstId = await confirmation(b);
  check(posts.length === 2 && posts[0].key === posts[1].key && posts[0].body === posts[1].body, 'B recovery exact key/body');
  check(await stock() === 49 && await localQuantity(b) === 0, 'one real order and one stock unit');
  await reset(b); await add(b); const sentBeforeStaleRecovery = posts.length;
  await click(a, 'Recuperar confirmação'); await a.wait(`document.querySelector('.form-error')?.textContent.includes('registro compartilhado')`);
  await pause(300); check(posts.length === sentBeforeStaleRecovery, 'stale A sends no new request/key');
  check(await stock() === 49 && await localQuantity(a) === 1, 'stale recovery preserves identical new cart and stock');
  await shot(a, 'stabilization-fixes-est001-blocked.png');
  check(await historyCount(b) === 1, 'only original real order');
  results.EST001 = { exactABSequence: true, originalAndReplaySameKeyAndBody: true, staleRecoveryAdditionalPosts: 0,
    realOrdersAfterRecovery: 1, stockAfterRecovery: 49, identicalNewCartPreserved: true, replayStatus: 200 };

  stage = 'EST-002 before send'; await go(b, '#/checkout'); await review(b);
  const beforeStorage = posts.length; await faultStorage(b, 1); await click(b, 'Confirmar pedido simulado');
  await b.wait(`document.querySelector('.form-error')?.textContent.includes('Nenhum novo envio')`);
  check(posts.length === beforeStorage && await localQuantity(b) === 1, 'storage before send no POST or cleanup');
  await restoreStorage(b); await click(b, 'Confirmar pedido simulado'); await confirmation(b);
  check(await stock() === 48, 'explicit new intent consumes only one further unit');
  results.EST002BeforeSend = { additionalPostsDuringFailure: 0, sendingExited: true, cartPreserved: true };

  stage = 'EST-002 confirmation persistence'; await reset(b); await add(b); await go(b, '#/checkout'); await review(b);
  const receiptStart = posts.length; await faultStorage(b, 2); await click(b, 'Confirmar pedido simulado');
  await b.wait(`document.querySelector('.form-error')?.textContent.includes('já foi enviada') && document.querySelector('.recovery-panel button')?.textContent==='Recuperar confirmação'`);
  check(posts.length === receiptStart + 1 && await localQuantity(b) === 1, 'confirmed response with failed persistence keeps cart');
  await shot(b, 'stabilization-fixes-est002-recoverable.png');
  await restoreStorage(b); await click(b, 'Recuperar confirmação'); await confirmation(b);
  check(posts.length === receiptStart + 2 && posts[receiptStart].key === posts[receiptStart + 1].key && posts[receiptStart].body === posts[receiptStart + 1].body, 'persistence recovery exact key/body');
  check(await stock() === 47 && await historyCount(b) === 3, 'no duplicate order or second stock debit');
  results.EST002AfterResponse = { sendingExited: true, cartRetainedUntilSafeReceipt: true, recoverySameKeyAndBody: true, realOrders: 3, stock: 47 };

  stage = 'EST-002 definitive rejection persistence'; await reset(b); await add(b); await go(b, '#/checkout'); await review(b);
  const rejectionStart = posts.length; await faultStorage(b, 2); await control({ order_stock: 0 });
  await click(b, 'Confirmar pedido simulado');
  await b.wait(`document.querySelector('.recovery-panel h2')?.textContent==='Compra não confirmada' && document.querySelector('.form-error')?.textContent.includes('já foi enviada')`);
  check(posts.length === rejectionStart + 1 && await localQuantity(b) === 1 && await stock() === 0, 'real 409 rejection, cart retained');
  check(await b.evaluate(`document.querySelector('.recovery-panel button').disabled`), 'no recovery POST for definitive rejection');
  await shot(b, 'stabilization-fixes-est002-rejected.png'); await restoreStorage(b);
  await click(b, 'Iniciar nova compra'); await b.wait(`!document.querySelector('.recovery-panel')`);
  await control({ restore_stock: 47 }); check(await stock() === 47, 'only fixture stock restored');
  check(await historyCount(b) === 3, 'rejection creates no order');
  results.EST002Rejection = { realApiStatus: 409, sendingExited: true, noAutomaticResubmit: true, cartPreserved: true, realOrdersUnchanged: 3 };

  stage = 'session renewal between two real tabs';
  const profileReady = tab => tab.wait(`document.querySelector('.account-card h1')?.textContent==='Meus dados' && !document.querySelector('.account-form button').disabled`);
  await go(a, '#/conta'); await profileReady(a); await go(b, '#/conta'); await profileReady(b);
  const oldBearer = access.get(a.sessionId); check(oldBearer, 'old JWT captured only in RAM');
  offset = 1801; await control();
  const expired = await a.evaluate(`fetch('${origin}/api/v1/auth/me',{headers:{Authorization:${JSON.stringify(oldBearer)}}}).then(r=>r.status)`);
  check(expired === 401, 'real JWT expired under fixture clock'); tracking = true;
  await Promise.all([a.evaluate(`location.hash='#/conta/endereco'`), b.evaluate(`location.hash='#/conta/endereco'`)]);
  await Promise.all([a.wait(`document.querySelector('.account-card h1')?.textContent==='Meu endereço' && !document.querySelector('.account-form button').disabled`),
    b.wait(`document.querySelector('.account-card h1')?.textContent==='Meu endereço' && !document.querySelector('.account-form button').disabled`)]);
  await pause(300); tracking = false;
  check(refresh.requests === 2 && refresh.peak <= 1 && refresh.errors === 0, 'two tabs renew serialized without loops');
  check(await localQuantity(a) === 1, 'renewal preserves visitor cart');
  results.renewal = { expiredJwtStatus: expired, refreshRequests: refresh.requests, maximumConcurrent: refresh.peak, errors: refresh.errors, clockFixture: true };

  stage = 'logout and user isolation'; const preservedCart = await b.evaluate(`localStorage.getItem('proxima-parada.cart.v1')`);
  await click(b, 'Sair'); await b.wait(`location.hash==='#/' && !document.querySelector('.header-account button')`);
  await a.wait(`location.hash.startsWith('#/login') && !document.querySelector('.account-card')`);
  check(!(await browser.send('Storage.getCookies')).cookies.some(c => c.name === 'pp_refresh'), 'logout removes cookie');
  await register(b, identities[1], '#/conta'); await profileReady(b);
  check(await historyCount(b) === 0, 'second user own history empty');
  await go(b, `#/pedido/${firstId}`); await b.wait(`document.querySelector('h1')?.textContent==='Pedido não encontrado'`);
  check(await b.evaluate(`localStorage.getItem('proxima-parada.cart.v1')`) === preservedCart, 'cart survives user switch');
  results.userIsolation = { logoutObservedByOtherTab: true, cookieRemoved: true, otherUserOrderHidden: true, ownHistoryEmpty: true, cartPreserved: true };

  stage = 'EST-003 product/catalog/cart'; const readStart = productReads.length;
  await go(b, '#/produto/9223372036854775806'); await b.wait(`document.querySelector('h1')?.textContent==='URL de produto inválida'`);
  check(productReads.length === readStart, 'unsafe identifier no product HTTP request'); await shot(b, 'stabilization-fixes-est003-invalid.png');
  await go(b, `#/produto/${product.id}`); await b.wait(`document.querySelector('.product-purchase')`);
  await go(b, '#/produto/2147483647'); await b.wait(`document.querySelector('h1')?.textContent==='Produto não encontrado'`);
  await b.cdp('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
  await b.evaluate(`location.hash='#/produto/${product.id}'`); await b.wait(`document.querySelector('.error-state')?.textContent.includes('serviço está indisponível')`);
  await b.cdp('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
  await go(b, '#/catalogo?sort=name_asc&page=1'); await b.wait(`document.querySelectorAll('.product-card').length===12`);
  await go(b, '#/carrinho'); await b.wait(`document.querySelector('.cart-summary dl') && document.querySelector('.cart-lines')?.getAttribute('aria-busy')==='false'`);
  results.EST003 = { invalidIdentifierProductRequests: 0, correctInvalidUrlMessage: true, validProductLoaded: true, missingProduct404Preserved: true,
    controlledOfflineMessagePreserved: true, realCatalogAndCartRevalidated: true };
  check(orderStatuses.includes(201) && orderStatuses.includes(200) && orderStatuses.includes(409), 'real order statuses observed');
  check(browser.exceptions.length === 0, 'no uncaught browser errors'); success = true;
} catch (error) {
  const failure = error.message.startsWith('Check:') ? error.message : 'Browser condition/evaluation failed; sensitive details omitted.';
  await writeFile(path.join(evidence, 'stabilization-fixes-browser.json'), JSON.stringify({ passed: false, stage, failure, results }, null, 2));
  console.error(`Stabilization Chrome failed at: ${stage}. Sensitive details omitted.`); process.exitCode = 1;
} finally {
  access.clear(); if (browser) await browser.close();
  if (server) { await control({ stop: true }); if (server.exitCode === null) await Promise.race([new Promise(resolve => server.once('exit', resolve)), pause(15000)]);
    if (server.exitCode === null) { server.kill(); process.exitCode = 1; success = false; } }
  vite?.kill();
  if (success) {
    const isolation = JSON.parse(await readFile(path.join(evidence, 'stabilization-fixes-browser-isolation.json'), 'utf8'));
    check(isolation.domain_snapshot_preserved && isolation.catalog_source_preserved, 'official data and source preserved');
    await writeFile(path.join(evidence, 'stabilization-fixes-browser.json'), JSON.stringify({ passed: true, realChrome: true, realFastAPIAndPostgreSQL: true,
      responseMocks: false, isolatedFixtures: true, results, screenshots, orderStatuses, isolation,
      faultInjection: ['delay actual response after SQL', 'temporary browser Storage write denial', 'own XT stock change before actual handler', 'test verification clock', 'browser offline for connectivity case'] }, null, 2));
    console.log('Stabilization Chrome passed: EST-001/002/003, real orders/replay, session renewal and user isolation; all fixture data rolled back.');
  }
}
