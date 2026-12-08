/** Real Chrome + FastAPI/PostgreSQL, no response mocks, transient credentials and full rollback. */
import { spawn } from 'node:child_process';
import { randomBytes, randomUUID } from 'node:crypto';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { browserSession } from './browserSession.mjs';
const root = path.resolve(fileURLToPath(new URL('../../', import.meta.url)));
const controlFile = path.join(root, 'tests/.tmp/admin-browser-control.json');
const evidence = path.join(root, 'tests/evidence');
const base = 'http://localhost:8002/api/v1/';
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
const check = (value, label) => { if (!value) throw Error(`Admin check: ${label}`); };
const checks = [], screenshots = [], apiStatuses = [];
let browser, api, vite, tab, stage = 'startup', success = false, writes = 0, administrativeReads = 0;
const identity = Object.fromEntries(['ADMIN', 'CLIENTE'].map(role => [role, {
  email: `admin-ui-${randomUUID()}@example.com`, password: randomBytes(24).toString('base64url') + 'Aa1' }]));
const control = extra => writeFile(controlFile, JSON.stringify({ stop: false, revoke: false, ...extra }));
async function direct(route, { token, method = 'GET', body, key } = {}) {
  const response = await fetch(base + route, { method, headers: { ...(body ? { 'Content-Type': 'application/json' } : {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(key ? { 'Idempotency-Key': key } : {}),
    ...(route.startsWith('auth/') ? { Origin: 'http://localhost:5175', 'X-CSRF-Protection': '1' } : {}) },
    body: body ? JSON.stringify(body) : undefined });
  return { status: response.status, body: await response.json() };
}
try {
  await mkdir(path.dirname(controlFile), { recursive: true });
  for (const port of [8002, 5175]) check(!await fetch(`http://localhost:${port}`).then(() => true).catch(() => false), 'isolated ports available');
  const fixtureEnv = { ...process.env };
  for (const role of ['ADMIN', 'CLIENTE']) {
    fixtureEnv[`FIXTURE_${role}_EMAIL`] = identity[role].email; fixtureEnv[`FIXTURE_${role}_PASSWORD`] = identity[role].password;
  }
  api = spawn(path.join(root, 'backend/.venv/Scripts/python.exe'), ['-B', path.join(root, 'tests/support/admin_browser_server.py')],
    { cwd: root, env: fixtureEnv, windowsHide: true, stdio: 'ignore' });
  vite = spawn(process.execPath, [path.join(root, 'frontend/node_modules/vite/bin/vite.js'), '--host', 'localhost', '--port', '5175', '--strictPort'],
    { cwd: path.join(root, 'frontend'), env: { ...process.env, VITE_API_ORIGIN: 'http://localhost:8002' }, windowsHide: true, stdio: 'ignore' });
  for (const url of [base + 'categories', 'http://localhost:5175']) {
    let ready = false;
    for (let i = 0; i < 150; i++) { if (await fetch(url).then(r => r.ok).catch(() => false)) { ready = true; break; } await pause(100); }
    check(ready, 'real services started');
  }
  const categories = (await direct('categories')).body;
  const existing = (await direct('products?page_size=100')).body.items;
  const sku = Array.from({ length: 1000 }, (_, i) => `XT-${String(i).padStart(3, '0')}`).find(value => !existing.some(item => item.sku === value));
  check(sku, 'fixture SKU available');
  browser = await browserSession(); tab = await browser.tab();
  const wait = expression => tab.wait(`Boolean(${expression})`);
  const go = async hash => { await tab.cdp('Page.navigate', { url: `http://localhost:5175/${hash}` }); await pause(400); };
  await tab.cdp('Network.enable');
  await tab.cdp('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false });
  browser.onEvent(message => {
    const p = message.params || {};
    if (message.method === 'Network.requestWillBeSent' && p.request.url.startsWith(base + 'admin/')) {
      if (p.request.method === 'GET') administrativeReads++;
      else if (['POST', 'PATCH', 'DELETE'].includes(p.request.method)) writes++;
    }
    if (message.method === 'Network.responseReceived' && p.response.url.startsWith(base + 'admin/')) apiStatuses.push(p.response.status);
  });
  const fill = async (name, value) => tab.evaluate(`(() => { const f=document.querySelector('[name="${name}"]');
    const p=f instanceof HTMLSelectElement?HTMLSelectElement.prototype:f instanceof HTMLTextAreaElement?HTMLTextAreaElement.prototype:HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(p,'value').set.call(f,${JSON.stringify(value)}); f.dispatchEvent(new Event(f instanceof HTMLSelectElement?'change':'input',{bubbles:true})); })()`);
  const click = text => tab.evaluate(`(() => { const e=[...document.querySelectorAll('button,a')].find(e=>e.textContent.trim().includes(${JSON.stringify(text)})); if(!e)throw Error(); e.click(); })()`);
  const shot = async name => {
    await tab.evaluate(`(() => { const s=document.createElement('style');s.id='evidence-mask';s.textContent='input[type=email],input[type=password]{color:transparent!important;caret-color:transparent!important}';document.head.append(s);
      document.querySelectorAll('.admin-content>p').forEach(e=>{if(e.textContent.includes('@'))e.style.visibility='hidden'}); })()`);
    if (await tab.evaluate('innerWidth < 720')) {
      const screenshot = await tab.cdp('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
      await writeFile(path.join(evidence, name), Buffer.from(screenshot.data, 'base64'));
    } else await tab.screenshot(name);
    screenshots.push(name); await tab.evaluate(`document.querySelector('#evidence-mask')?.remove()`);
  };
  const login = async role => {
    await go('#/login'); await wait(`document.querySelector('[name=password]') && !document.querySelector('.account-form button').disabled`);
    await fill('email', identity[role].email); await fill('password', identity[role].password);
    await tab.evaluate(`document.querySelector('.account-form').requestSubmit()`);
    await wait(`location.hash === '#/conta' && document.querySelector('.account-card h1')?.textContent === 'Meus dados'`);
  };
  stage = 'visitor route protection';
  await go('#/admin/produtos'); await wait(`location.hash.startsWith('#/login?')`);
  check(await tab.evaluate(`new URLSearchParams(location.hash.split('?')[1]).get('returnTo')`) === '#/admin/produtos', 'safe admin return');
  check(administrativeReads === 0 && writes === 0, 'visitor renders no admin controls or API requests');
  await shot('admin-ui-visitor-login.png'); checks.push('visitor redirected to login with safe return; no admin requests');
  stage = 'common user denied'; await login('CLIENTE');
  for (const hash of ['#/admin/produtos', '#/admin/produtos/novo', '#/admin/produtos/1/editar', '#/admin/produtos/1/estoque', '#/admin/pedidos', '#/admin/pedidos/1']) {
    await go(hash); await wait(`document.querySelector('h1')?.textContent === 'Acesso negado'`);
    check(await tab.evaluate(`document.querySelectorAll('.admin-product-form,.admin-table').length`) === 0, 'common user private UI absent');
  }
  check(administrativeReads === 0 && writes === 0, 'common user blocked before service calls');
  await shot('admin-ui-common-user-denied.png');
  stage = 'common user favorites';
  const publicProduct = (await (await fetch('http://localhost:8002/api/v1/products?page_size=1')).json()).items[0];
  await go(`#/produto/${publicProduct.id}`); await wait(`document.querySelector('button.favorite-button') && !document.querySelector('button.favorite-button').disabled`);
  await tab.evaluate(`document.querySelector('button.favorite-button').click()`);
  await wait(`document.querySelector('button.favorite-button').getAttribute('aria-pressed')==='true'`);
  await go('#/favoritos'); await wait(`document.querySelector('.product-card')`);
  check(await tab.evaluate(`document.querySelector('.product-card h3').textContent===${JSON.stringify(publicProduct.name)}`), 'favorite product shown for current user');
  checks.push('real favorites add and authenticated listing under rollback');
  await go('#/conta'); await wait(`document.querySelector('.account-logout')`);
  await click('Sair'); await wait(`location.hash === '#/'`); await login('ADMIN');
  stage = 'admin listing and pagination'; await go('#/admin/produtos');
  await wait(`document.querySelector('.admin-table tbody tr')`);
  check(await tab.evaluate(`document.querySelector('.admin-entry') !== null`), 'admin entry visible');
  await tab.evaluate(`document.querySelector('.pagination a:last-child').click()`); await wait(`location.hash.endsWith('page=2') && document.querySelector('.admin-table tbody tr')`);
  await tab.evaluate('history.back()'); await wait(`location.hash === '#/admin/produtos' && document.querySelector('.admin-table tbody tr')`);
  stage = 'create product'; await click('Cadastrar produto'); await wait(`document.querySelector('[name=sku]')`);
  const fields = { sku, name: 'Fixture Administrativa Isolada', category_id: String(categories[0].id), product_type: 'Fixture',
    description: 'Produto temporário de integração administrativa', price: '1.001', size: 'Único', capacity: '', colors: 'Preto\nAzul',
    brand: 'Marca Fixture', stock: '2', image_filename: sku.toLowerCase() + '.webp', characteristics: 'Fixture temporária, sem alteração do catálogo oficial' };
  for (const [name, value] of Object.entries(fields)) await fill(name, value);
  stage = 'invalid decimal price validation';
  await tab.evaluate(`document.querySelector('.admin-product-form').requestSubmit()`);
  await wait(`document.querySelector('.form-error')?.textContent.includes('duas casas')`); check(writes === 0, 'invalid price never sent');
  await fill('price', '19,90'); await tab.evaluate(`document.querySelector('.admin-product-form').requestSubmit()`);
  stage = 'create confirmation';
  await wait(`document.querySelector('[role=alertdialog]')`); check(writes === 0, 'create requires confirmation');
  check(await tab.evaluate(`document.activeElement === document.querySelector('[role=alertdialog] button')`), 'confirmation receives keyboard focus');
  await tab.cdp('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape' });
  await wait(`document.querySelector('[role=alertdialog]') === null`); check(writes === 0, 'Escape cancels without write');
  await tab.evaluate(`document.querySelector('.admin-product-form').requestSubmit()`); await wait(`document.querySelector('[role=alertdialog]')`);
  await click('Confirmar alteração'); stage = 'create API response'; await wait(`document.querySelector('h1')?.textContent === 'Produto salvo'`);
  check(writes === 1, 'one create request'); await go('#/admin/produtos'); await wait(`document.querySelector('.admin-table')?.textContent.includes('${sku}')`);
  await shot('admin-ui-products-desktop.png');
  const customer = await direct('auth/login', { method: 'POST', body: identity.CLIENTE }); check(customer.status === 200, 'real customer login');
  const listed = (await direct('products?q=Fixture%20Administrativa%20Isolada')).body.items;
  const fixture = listed.find(item => item.sku === sku); check(fixture?.stock === 2, 'real created product');
  const historical = await direct('orders', { token: customer.body.access_token, method: 'POST', key: randomUUID(), body: {
    items: [{ product_id: fixture.id, color: 'Preto', quantity: 1 }], address: { postal_code: '01001000', street: 'Rua Fictícia', number: '10',
      neighborhood: 'Bairro Fictício', city: 'Cidade Fictícia', state: 'SP', complement: null }, payment_method: 'PIX' } });
  check(historical.status === 201, 'real fixture order created before edit');
  stage = 'edit direct URL'; await go(`#/admin/produtos/${fixture.id}/editar`); await wait(`document.querySelector('[name=name]')`);
  check(await tab.evaluate(`document.querySelector('[name=sku]') === null && document.querySelector('[name=stock]') === null`), 'immutable fields absent');
  await fill('name', 'Fixture Administrativa Editada'); await fill('price', '24,50'); await fill('colors', 'Verde\nBranco');
  await tab.evaluate(`document.querySelector('.admin-product-form').requestSubmit()`); await wait(`document.querySelector('[role=alertdialog]')`);
  await shot('admin-ui-edit-confirmation.png'); await click('Confirmar alteração'); await wait(`document.querySelector('h1')?.textContent === 'Produto salvo'`);
  stage = 'absolute stock'; await go(`#/admin/produtos/${fixture.id}/estoque`); await wait(`document.querySelector('[name=stock]')`);
  await fill('stock', '4'); await click('Revisar estoque'); await wait(`document.querySelector('[role=alertdialog]')`);
  await shot('admin-ui-stock-confirmation.png'); await click('Confirmar alteração');
  await wait(`document.querySelector('.success-message')?.textContent.includes('4')`);
  stage = 'soft deactivation'; await go('#/admin/produtos'); await wait(`document.querySelector('.admin-table')?.textContent.includes('${sku}')`);
  await tab.evaluate(`(() => {const row=[...document.querySelectorAll('tbody tr')].find(r=>r.textContent.includes('${sku}')); row.querySelector('button').click();})()`);
  await wait(`document.querySelector('[role=alertdialog]')`); await click('Confirmar alteração');
  await wait(`document.querySelector('.success-message')?.textContent.includes('desativado') && document.querySelector('.admin-table tbody tr')`);
  check((await direct(`products/${fixture.id}`)).status === 404, 'inactive unavailable publicly');
  check(await tab.evaluate(`Array.from(document.querySelectorAll('tbody tr')).find(r=>r.textContent.includes('${sku}')).textContent.includes('Inativo')`), 'inactive remains in admin listing');
  await shot('admin-ui-inactive-preserved.png');
  checks.push('real create, decimal validation, confirmation, direct edit URL, absolute stock and logical deactivation; inactive listed and public API 404');
  stage = 'historical order'; await go('#/admin/pedidos'); await wait(`document.querySelector('.admin-table tbody tr')`);
  await shot('admin-ui-orders-desktop.png'); await go(`#/admin/pedidos/${historical.body.id}`);
  await wait(`document.querySelector('.purchase-summary')`);
  check(await tab.evaluate(`document.querySelector('.purchase-summary').textContent.includes('Fixture Administrativa Isolada') && document.querySelector('.purchase-summary').textContent.includes('19,90') && document.querySelector('.purchase-summary').textContent.includes('Preto')`), 'order snapshot unchanged after edit/deactivation');
  await shot('admin-ui-order-history-preserved.png');
  checks.push('real customer order remains historically unchanged after product edits, colors, stock and deactivation');
  stage = 'API authorization matrix';
  const validCreate = { ...fields, colors: ['Preto'], category_id: categories[0].id, stock: 0, price: '19.90', capacity: null, is_active: true };
  const routes = [ ['GET', 'admin/products'], ['POST', 'admin/products', validCreate], ['PATCH', `admin/products/${fixture.id}`, { name: 'Denied fixture edit' }],
    ['PATCH', `admin/products/${fixture.id}/stock`, { stock: 0 }], ['GET', 'admin/orders'], ['GET', `admin/orders/${historical.body.id}`] ];
  const access = { visitor: [], commonUser: [] };
  for (const [method, route, body] of routes) {
    access.visitor.push((await direct(route, { method, body })).status);
    access.commonUser.push((await direct(route, { method, body, token: customer.body.access_token })).status);
  }
  check(access.visitor.every(value => value === 401) && access.commonUser.every(value => value === 403), 'backend blocks all six endpoints');
  await writeFile(path.join(evidence, 'admin-ui-access-result.json'), JSON.stringify({ visitorStatuses: access.visitor, commonUserStatuses: access.commonUser,
    frontendVisitorRedirect: true, frontendCommonUserDenied: true, noUnauthorizedFrontendAdminRequests: true }, null, 2));
  checks.push('six real API endpoints: visitor 401 and common user 403; UI blocks all administrative routes without private rendering');
  stage = 'mobile and role revocation';
  await tab.cdp('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
  await go('#/admin/produtos'); await wait(`document.querySelector('.admin-table')`); await shot('admin-ui-products-mobile.png');
  check(await tab.evaluate(`document.documentElement.scrollWidth <= innerWidth + 1`), 'mobile no page overflow');
  await control({ revoke: true });
  // Keep the old in-memory ADMIN profile: server must still deny based on current database role.
  await tab.evaluate(`location.hash='#/admin/pedidos'`); await wait(`document.querySelector('h1')?.textContent === 'Acesso negado'`);
  await shot('admin-ui-revoked-role-denied.png'); check(apiStatuses.includes(403), 'server rejects revoked role despite old UI profile');
  checks.push('mobile table scrolling; live database role revocation returns 403 and hides private content without a new login');
  check(browser.exceptions.length === 0, 'no uncaught Chrome exceptions'); success = true;
} catch (error) {
  if (tab) {
    await tab.evaluate(`document.querySelectorAll('input').forEach(e=>{e.style.color='transparent';e.style.caretColor='transparent'})`).catch(() => {});
    await tab.screenshot('admin-ui-debug.png').catch(() => {});
  }
  const failure = error.message.startsWith('Admin check:') ? error.message : 'Browser condition/evaluation failed; details omitted.';
  await writeFile(path.join(evidence, 'admin-ui-browser-result.json'), JSON.stringify({ passed: false, stage, failure, checks, apiStatuses }, null, 2));
  console.error(`Admin Chrome integration failed at: ${stage}. Sensitive details omitted.`); process.exitCode = 1;
} finally {
  if (browser) await browser.close();
  if (api) { await control({ stop: true }); if (api.exitCode === null) await Promise.race([new Promise(resolve => api.once('exit', resolve)), pause(15000)]); if (api.exitCode === null) api.kill(); }
  vite?.kill();
  if (success) {
    const isolation = JSON.parse(await readFile(path.join(evidence, 'admin-ui-browser-isolation.json'), 'utf8'));
    check(isolation.domain_snapshot_preserved && isolation.catalog_source_preserved, 'all domain data and source preserved');
    await writeFile(path.join(evidence, 'admin-ui-browser-result.json'), JSON.stringify({ passed: true, realChrome: true,
      realFastAPIAndPostgreSQL: true, responseMocks: false, isolatedFixtures: true, checks, screenshots,
      administrativeWriteRequests: writes, apiStatuses, isolation }, null, 2));
    console.log(`Admin Chrome integration passed (${checks.length} groups); isolated data rolled back.`);
  }
}
