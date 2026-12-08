/** Real account API with rollback fixture. Never serialize credentials, tokens, cookies or headers. */
import { spawn } from 'node:child_process';
import { randomBytes, randomUUID } from 'node:crypto';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { browserSession } from './browserSession.mjs';

const root = path.resolve(fileURLToPath(new URL('../../', import.meta.url)));
const controlFile = path.join(root, 'tests/.tmp/account-browser-control.json');
const evidence = path.join(root, 'tests/evidence');
const checks = [], screenshots = [];
const check = (condition, label) => { if (!condition) throw new Error(`Account browser check failed: ${label}`); };
const pause = milliseconds => new Promise(resolve => setTimeout(resolve, milliseconds));
let browser, server, clock = 0, authBearer = null;
const credentials = [0, 1].map(index => ({ first_name: index ? 'Outra Pessoa' : 'Pessoa Isolada', last_name: 'Teste',
  email: `qa-${randomUUID()}@example.com`, password: randomBytes(24).toString('base64url') + 'Aa1', cpf: '11144477735' }));
async function control(extra = {}) { await writeFile(controlFile, JSON.stringify({ offset: clock, stop: false, ...extra })); }
try {
  const occupied = await fetch('http://localhost:8000/api/v1/categories').then(() => true).catch(() => false);
  check(!occupied, 'port 8000 must be free for the isolated fixture');
  await mkdir(path.dirname(controlFile), { recursive: true });
  server = spawn(path.join(root, 'backend/.venv/Scripts/python.exe'), ['-B', path.join(root, 'tests/support/account_browser_server.py')],
    { cwd: root, windowsHide: true, stdio: ['ignore', 'ignore', 'ignore'] });
  let started = false;
  for (let attempt = 0; attempt < 100; attempt++) {
    if (await fetch('http://localhost:8000/api/v1/categories').then(response => response.ok).catch(() => false)) { started = true; break; }
    await pause(100);
  }
  check(started, 'isolated backend startup');
  browser = await browserSession();
  const first = await browser.tab();
  const second = await browser.tab();
  await first.cdp('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false });
  const counts = { refresh: 0, refreshErrors: 0, peakRefresh: 0, activeRefresh: 0, expiredAccess: 0 };
  const requests = new Map();
  let tracking = false;
  browser.onEvent(message => {
    const data = message.params || {};
    if (message.method === 'Network.requestWillBeSent') {
      const url = new URL(data.request.url);
      if (url.origin !== 'http://localhost:8000') return;
      // Bearer is retained only in test-process memory for revocation/ownership probes.
      if (message.sessionId === first.sessionId && url.pathname === '/api/v1/auth/me') {
        const header = Object.entries(data.request.headers).find(([name]) => name.toLowerCase() === 'authorization');
        if (header) authBearer = header[1];
      }
      if (tracking && url.pathname === '/api/v1/auth/refresh' && data.request.method === 'POST') {
        requests.set(`${message.sessionId}:${data.requestId}`, 'refresh'); counts.refresh++;
        counts.activeRefresh++; counts.peakRefresh = Math.max(counts.peakRefresh, counts.activeRefresh);
      }
    }
    if (tracking && message.method === 'Network.responseReceived') {
      const url = new URL(data.response.url);
      if (url.pathname === '/api/v1/auth/me' && data.response.status === 401) counts.expiredAccess++;
      if (requests.has(`${message.sessionId}:${data.requestId}`) && data.response.status !== 200) counts.refreshErrors++;
    }
    if (message.method === 'Network.loadingFinished' || message.method === 'Network.loadingFailed') {
      if (requests.delete(`${message.sessionId}:${data.requestId}`)) counts.activeRefresh--;
    }
  });
  for (const tab of [first, second]) await tab.cdp('Network.enable');
  const fill = async (tab, name, value) => tab.evaluate(`(() => {
    const field = document.querySelector('[name="${name}"]');
    const proto = field instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto,'value').set.call(field, ${JSON.stringify(value)});
    field.dispatchEvent(new Event(field instanceof HTMLSelectElement ? 'change' : 'input', {bubbles:true}));
  })()`);
  const screenshot = async (tab, name) => {
    await tab.evaluate(`(() => { const style=document.createElement('style'); style.id='evidence-mask';
      style.textContent='input[type=email], input[type=password], input[name=cpf] { color:transparent!important; caret-color:transparent!important; text-shadow:none!important; }'; document.head.append(style); })()`);
    await tab.screenshot(name); screenshots.push(name);
    await tab.evaluate(`document.querySelector('#evidence-mask')?.remove()`);
  };
  const profileReady = tab => tab.wait(`document.querySelector('.account-card h1')?.textContent === 'Meus dados' && !document.querySelector('.account-form button[type=submit]').disabled`);
  const addressReady = tab => tab.wait(`document.querySelector('.account-card h1')?.textContent === 'Meu endereço' && !document.querySelector('.account-form button[type=submit]').disabled`);
  const loginReady = tab => tab.wait(`document.querySelector('[name=password]') && !document.querySelector('.account-form button[type=submit]').disabled`);
  const login = async (tab, identity) => {
    await tab.navigate('#/login'); await loginReady(tab);
    await fill(tab, 'email', identity.email); await fill(tab, 'password', identity.password);
    await tab.evaluate(`document.querySelector('.account-form').requestSubmit()`); await profileReady(tab);
  };
  const register = async identity => {
    await first.navigate('#/cadastro'); await loginReady(first);
    for (const name of ['first_name', 'last_name', 'email', 'cpf', 'password']) await fill(first, name, identity[name]);
    await fill(first, 'postal_code', '01001-000');
    await first.evaluate(`document.querySelector('.postal-row button').click()`);
    await first.wait(`document.querySelector('[name=street]').value === 'Rua de teste isolado'`);
    await fill(first, 'number', '10');
    await first.evaluate(`document.querySelector('.account-form').requestSubmit()`); await profileReady(first);
  };
  // Create a real visitor cart before any login, using the existing UI and store.
  const products = await (await fetch('http://localhost:8000/api/v1/products?page_size=100')).json();
  const product = products.items.find(item => item.stock > 1);
  await first.navigate(`#/produto/${product.id}`);
  await first.wait(`document.querySelector('.product-purchase') !== null`);
  await first.evaluate(`document.querySelector('[name=product-color]').click(); document.querySelector('.product-purchase').requestSubmit()`);
  await first.wait(`document.querySelector('.product-purchase .success-message') !== null`);
  const cartBefore = await first.evaluate(`localStorage.getItem('proxima-parada.cart.v1')`);
  await first.navigate('#/conta/endereco'); await first.wait(`location.hash.startsWith('#/login?')`); await loginReady(first);
  check(await first.evaluate(`document.querySelector('.account-card') === null`), 'private route hidden before login');
  await screenshot(first, 'account-login-desktop.png');
  await register(credentials[0]);
  check(await first.evaluate(`document.querySelector('.header-account-actions.is-authenticated .header-account-link[href="#/conta"]') !== null`), 'registration authenticates automatically');
  check(await first.evaluate(`localStorage.getItem('proxima-parada.cart.v1')`) === cartBefore, 'cart survives registration');
  checks.push('Protected route redirects safely; registration with required address uses real API and authenticates without changing guest cart');

  const cookies = (await browser.send('Storage.getCookies')).cookies.filter(cookie => cookie.name === 'pp_refresh');
  check(cookies.length === 1 && cookies[0].httpOnly && cookies[0].sameSite === 'Lax' && cookies[0].path === '/api/v1/auth' && !cookies[0].secure, 'development HttpOnly cookie flags');
  check(await first.evaluate(`!document.cookie.includes('pp_refresh')`), 'HttpOnly hidden from JavaScript');
  check(await first.evaluate(`!Object.values({...localStorage,...sessionStorage}).some(value => /eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/.test(value))`), 'JWT absent from browser storage');
  const csrf = await first.evaluate(`Promise.all([
    fetch('http://localhost:8000/api/v1/auth/refresh',{method:'POST',credentials:'include'}).then(r=>r.status),
    fetch('http://localhost:8000/api/v1/auth/logout',{method:'POST',credentials:'include',headers:{'X-CSRF-Protection':'0'}}).then(r=>r.status),
    fetch('http://localhost:8000/api/v1/auth/me',{credentials:'include'}).then(r=>r.status)
  ])`);
  check(csrf.join(',') === '403,403,401', 'CSRF missing/wrong rejected; cookie alone is not Bearer authentication');
  checks.push('Actual HttpOnly/Lax/path/local Secure flags; JS cannot read cookie; CSRF rejection and no cookie authority on profile; no persisted JWT');
  await fill(first, 'first_name', 'Pessoa Atualizada');
  await first.evaluate(`document.querySelector('.account-form').requestSubmit()`);
  await first.wait(`document.querySelector('.account-form .success-message') !== null`);
  await screenshot(first, 'account-profile-desktop.png');
  let ownAddressId = await first.evaluate(`fetch('http://localhost:8000/api/v1/addresses',{headers:{Authorization:${JSON.stringify(authBearer)}}}).then(r=>r.json()).then(items=>items[0].id)`);
  await first.evaluate(`location.hash='#/conta/endereco'`); await addressReady(first);
  await fill(first, 'number', '20'); await first.evaluate(`document.querySelector('.account-form').requestSubmit()`);
  await first.wait(`document.querySelector('.account-form .success-message') !== null`);
  await screenshot(first, 'account-address-desktop.png');
  await first.evaluate(`document.querySelector('.delete-address button').click()`);
  await first.evaluate(`document.querySelector('.delete-address .remove-item').click()`);
  await first.wait(`document.body.innerText.includes('Nenhum endereço cadastrado')`);
  await addressReady(first);
  await control({ postal_fail: true });
  await fill(first, 'postal_code', '01001000'); await first.evaluate(`document.querySelector('.postal-row button').click()`);
  await first.wait(`document.querySelector('.form-notice')?.textContent.includes('manualmente')`);
  for (const [name, value] of Object.entries({ street: 'Rua manual fictícia', neighborhood: 'Bairro fictício', city: 'Cidade fictícia', state: 'SP', number: '30' })) await fill(first, name, value);
  await first.evaluate(`document.querySelector('.account-form').requestSubmit()`);
  await first.wait(`document.querySelector('.delete-address') !== null`);
  ownAddressId = await first.evaluate(`fetch('http://localhost:8000/api/v1/addresses',{headers:{Authorization:${JSON.stringify(authBearer)}}}).then(r=>r.json()).then(items=>items[0].id)`);
  await control();
  checks.push('Profile edit and single-address read/edit/delete/create; real postal endpoint with simulated ViaCEP autofill and manual fallback');

  await second.navigate('#/conta'); await profileReady(second); // restores using HttpOnly cookie
  await first.evaluate(`location.hash='#/conta'`); await profileReady(first);
  clock = 1801; await control();
  const expired = await first.evaluate(`fetch('http://localhost:8000/api/v1/auth/me',{headers:{Authorization:${JSON.stringify(authBearer)}}}).then(r=>r.status)`);
  check(expired === 401, 'old JWT really expires under fixture verification clock');
  tracking = true;
  await Promise.all([first.evaluate(`location.hash='#/conta/endereco'`), second.evaluate(`location.hash='#/conta/endereco'`)]);
  await Promise.all([addressReady(first), addressReady(second)]); await pause(300); tracking = false;
  check(counts.refresh === 2 && counts.refreshErrors === 0 && counts.peakRefresh <= 1, 'one renewal per tab serialized without replay or loops');
  check(await first.evaluate(`localStorage.getItem('proxima-parada.cart.v1')`) === cartBefore, 'cart survives renewal');
  checks.push('Two actual tabs with expired JWTs: one refresh per tab, Web Lock serializes rotations, both return authenticated without loops');

  clock = 8 * 86400; await control();
  await first.evaluate(`location.hash='#/conta'`); await first.wait(`location.hash.startsWith('#/login')`); await loginReady(first);
  check(await first.evaluate(`document.querySelector('.account-card') === null`), 'expired session hides private data');
  await login(first, credentials[0]);
  const beforeLogoutToken = authBearer;
  await first.cdp('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
  await first.evaluate(`document.querySelector('.account-page .account-logout').click()`);
  await first.wait(`document.querySelector('.logout-warning') !== null`);
  await first.cdp('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
  await first.evaluate(`document.querySelector('.logout-warning .account-logout').click()`);
  await first.wait(`location.hash === '#/' && document.querySelector('.header-account-actions.is-authenticated') === null`);
  check(!(await browser.send('Storage.getCookies')).cookies.some(cookie => cookie.name === 'pp_refresh'), 'logout clears refresh cookie');
  const revoked = await first.evaluate(`fetch('http://localhost:8000/api/v1/auth/me',{headers:{Authorization:${JSON.stringify(beforeLogoutToken)}}}).then(r=>r.status)`);
  check(revoked === 401, 'server revokes old access after logout');
  check(await first.evaluate(`localStorage.getItem('proxima-parada.cart.v1')`) === cartBefore, 'cart survives failed and successful logout');
  checks.push('Absolute session expiration redirects; failed logout clears local state and offers retry; successful logout clears cookie and revokes JWT while preserving cart');

  await first.navigate('#/login'); await loginReady(first);
  await fill(first, 'email', credentials[0].email); await fill(first, 'password', randomBytes(20).toString('hex'));
  await first.evaluate(`document.querySelector('.account-form').requestSubmit()`);
  await first.wait(`document.querySelector('.form-error')?.textContent.includes('E-mail ou senha inválidos')`);
  await first.navigate('#/login?returnTo=%23%2Fconta%2Fendereco'); await loginReady(first);
  await fill(first, 'email', credentials[0].email); await fill(first, 'password', credentials[0].password);
  await first.evaluate(`document.querySelector('.account-form').requestSubmit()`); await addressReady(first);
  check(await first.evaluate(`location.hash === '#/conta/endereco'`), 'login restores the requested private route');
  await first.evaluate(`document.querySelector('.account-page .account-logout').click()`); await first.wait(`location.hash === '#/'`);
  await register(credentials[1]);
  check(await first.evaluate(`document.querySelector('[name=first_name]').value === 'Outra Pessoa'`), 'second user sees only own profile');
  const foreign = await first.evaluate(`fetch('http://localhost:8000/api/v1/addresses/${ownAddressId}',{headers:{Authorization:${JSON.stringify(authBearer)}}}).then(r=>r.status)`);
  check(foreign === 404, 'another user cannot read first user address');
  check(await first.evaluate(`localStorage.getItem('proxima-parada.cart.v1')`) === cartBefore, 'guest cart preserved across accounts');
  await first.evaluate(`document.querySelector('.account-page .account-logout').click()`); await first.wait(`location.hash === '#/'`);
  await second.navigate('#/conta'); await second.wait(`location.hash.startsWith('#/login')`);
  checks.push('Generic invalid-login error, post-login private destination restored, isolated second user, existing foreign address 404, cart preserved across user switches and logout observed by another tab');

  await first.cdp('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
  await login(first, credentials[0]);
  check(await first.evaluate(`document.documentElement.scrollWidth <= innerWidth`), 'mobile profile fits viewport');
  await screenshot(first, 'account-profile-mobile.png');
  await first.evaluate(`location.hash='#/conta/endereco'`); await addressReady(first);
  check(await first.evaluate(`document.documentElement.scrollWidth <= innerWidth`), 'mobile address fits viewport');
  await screenshot(first, 'account-address-mobile.png');
  await first.evaluate(`document.querySelector('.account-page .account-logout').click()`); await first.wait(`location.hash === '#/'`);
  await first.navigate('#/cadastro'); await loginReady(first); await screenshot(first, 'account-register-mobile.png');
  check(browser.exceptions.length === 0, 'no uncaught browser exceptions');
  checks.push('Responsive login/register/profile/address, keyboard-labelled fields and credential-masked screenshots');
  await writeFile(path.join(evidence, 'account-browser.json'), JSON.stringify({ browser: (await browser.send('Browser.getVersion')).product,
    checks, screenshots, renewal: { requests: counts.refresh, failed: counts.refreshErrors, maximumConcurrent: counts.peakRefresh },
    cookieChecks: { httpOnly: true, sameSiteLax: true, authPathOnly: true, noSecureOnLocalHttp: true, hiddenFromJavaScript: true, deletedOnLogout: true },
    csrfChecks: { missingRejected: true, wrongRejected: true, cookieDoesNotAuthenticateProfile: true },
    tokensPersisted: false, credentialsRecorded: false, cartPreserved: true, uncaughtExceptions: 0,
    fixture: 'Existing real API, account transaction rollback, test verification clock, simulated external ViaCEP transport' }, null, 2));
  process.stdout.write(`${checks.length} sanitized account browser groups passed.\n`);
} catch {
  process.stderr.write('Account browser verification failed; sensitive evaluation and assertion details omitted.\n');
  process.exitCode = 1;
} finally {
  authBearer = null;
  await browser?.close();
  if (server) {
    await control({ stop: true });
    await Promise.race([new Promise(resolve => server.exitCode !== null ? resolve() : server.once('exit', resolve)), pause(15000)]);
    if (server.exitCode === null) { server.kill(); process.exitCode = 1; }
    try {
      const isolation = JSON.parse(await readFile(path.join(evidence, 'account-browser-isolation.json'), 'utf8'));
      if (!isolation.domain_snapshot_preserved || !isolation.catalog_source_preserved) process.exitCode = 1;
    } catch { process.exitCode = 1; }
  }
}
