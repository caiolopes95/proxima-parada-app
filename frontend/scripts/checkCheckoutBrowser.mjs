/** Real Chrome + real API/PostgreSQL. Temporary data rolls back; no response interception. */
import { spawn } from 'node:child_process';
import { randomBytes, randomUUID } from 'node:crypto';
import { readFile, writeFile, mkdir, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { browserSession } from './browserSession.mjs';
const root = path.resolve(fileURLToPath(new URL('../../', import.meta.url)));
const controlFile = path.join(root, 'tests/.tmp/checkout-browser-control.json');
const evidence = path.join(root, 'tests/evidence');
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
const check = (value, label) => { if (!value) throw Error(`Checkout browser check failed: ${label}`); };
const checks = [], posts = [], statuses = [], screenshots = [];
let browser, api, vite, activeTab, stage = 'startup', success = false;
const control = settings => writeFile(controlFile, JSON.stringify({ stop: false, delay: false, ...settings }));
try {
  await mkdir(path.dirname(controlFile), { recursive: true });
  for (const port of [8001, 5174]) check(!await fetch(`http://localhost:${port}`).then(() => true).catch(() => false), `isolated port ${port} available`);
  api = spawn(path.join(root, 'backend/.venv/Scripts/python.exe'), ['-B', path.join(root, 'tests/support/checkout_browser_server.py')],
    { cwd: root, windowsHide: true, stdio: 'ignore' });
  vite = spawn(process.execPath, [path.join(root, 'frontend/node_modules/vite/bin/vite.js'), '--host', 'localhost', '--port', '5174', '--strictPort'],
    { cwd: path.join(root, 'frontend'), env: { ...process.env, VITE_API_ORIGIN: 'http://localhost:8001' }, windowsHide: true, stdio: 'ignore' });
  for (const url of ['http://localhost:8001/api/v1/categories', 'http://localhost:5174']) {
    let ready = false;
    for (let i = 0; i < 150; i++) { if (await fetch(url).then(r => r.ok).catch(() => false)) { ready = true; break; } await pause(100); }
    check(ready, 'isolated services started');
  }
  const catalog = await (await fetch('http://localhost:8001/api/v1/products?q=Fixture%20Checkout%20Isolado')).json();
  const product = catalog.items.find(p => p.sku.startsWith('XT-')); check(product?.stock === 30, 'temporary product only');
  browser = await browserSession(); const tab = await browser.tab(), other = await browser.tab(); activeTab = tab;
  await browser.send('Browser.grantPermissions', { origin: 'http://localhost:5174', permissions: ['clipboardReadWrite', 'clipboardSanitizedWrite'] });
  await browser.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: evidence });
  for (const t of [tab, other]) { const wait = t.wait; t.wait = expression => wait(`Boolean(${expression})`); }
  for (const t of [tab, other]) await t.cdp('Network.enable');
  await tab.cdp('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false });
  browser.onEvent(message => {
    const p = message.params || {};
    if (message.method === 'Network.requestWillBeSent' && p.request.method === 'POST' && p.request.url === 'http://localhost:8001/api/v1/orders') {
      const key = Object.entries(p.request.headers).find(([k]) => k.toLowerCase() === 'idempotency-key')?.[1];
      // Retained in process memory for equality checks only. Never serialized.
      posts.push({ body: p.request.postData, key });
    }
    if (message.method === 'Network.responseReceived' && p.response.url === 'http://localhost:8001/api/v1/orders') statuses.push(p.response.status);
  });
  const go = async (t, hash) => { await t.cdp('Page.navigate', { url: `http://localhost:5174/${hash}` }); await pause(400); };
  const click = async (t, text) => t.evaluate(`(() => { const b=[...document.querySelectorAll('button,a')].find(e=>e.textContent.trim().includes(${JSON.stringify(text)})); if(!b) throw Error(); b.click(); })()`);
  const fill = async (name, value) => tab.evaluate(`(() => {const f=document.querySelector('[name="${name}"]'); const p=f instanceof HTMLSelectElement?HTMLSelectElement.prototype:HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(p,'value').set.call(f,${JSON.stringify(value)}); f.dispatchEvent(new Event(f instanceof HTMLSelectElement?'change':'input',{bubbles:true}));})()`);
  const shot = async name => { await tab.screenshot(name); screenshots.push(name); };
  const add = async t => { stage = 'load real product'; await go(t, `#/produto/${product.id}`); await t.wait(`Boolean(document.querySelector('.product-purchase'))`);
    stage = 'add real fixture product'; await t.evaluate(`document.querySelector('[name=product-color]').click()`);
    await t.evaluate(`document.querySelector('.product-purchase').requestSubmit()`);
    await t.wait(`document.querySelector('.product-purchase .success-message')`); };
  stage = 'visitor checkout and registration';
  await add(tab); const visitorCart = await tab.evaluate(`localStorage.getItem('proxima-parada.cart.v1')`);
  stage = 'visitor cart quote';
  await go(tab, '#/carrinho'); await tab.wait(`document.querySelector('.cart-summary .button:not(:disabled)')`);
  await click(tab, 'Prosseguir'); await tab.wait(`location.hash.startsWith('#/login?')`);
  stage = 'registration form';
  await tab.evaluate(`document.querySelector('.auth-tabs a:last-child').click()`); await tab.wait(`document.querySelector('[name=first_name]')`);
  const identity = { first_name: 'Pessoa Isolada', last_name: 'Teste', email: `checkout-${randomUUID()}@example.com`,
    cpf: '11144477735', password: randomBytes(24).toString('base64url') + 'Aa1', postal_code: '01001000',
    street: 'Rua Fictícia', number: '10', neighborhood: 'Bairro Fictício', city: 'Cidade Fictícia', state: 'SP' };
  for (const [name, value] of Object.entries(identity)) await fill(name, value);
  stage = 'registration response and checkout address';
  await tab.evaluate(`document.querySelector('.account-form').requestSubmit()`);
  await tab.wait(`location.hash === '#/checkout' && document.querySelector('.delivery-address')`);
  check(await tab.evaluate(`localStorage.getItem('proxima-parada.cart.v1')`) === visitorCart, 'visitor cart preserved after registration');
  checks.push('visitor cart, authentication redirect and return to checkout; address from real API');
  const review = async payment => {
    await click(tab, 'Continuar para pagamento'); await tab.wait(`document.querySelector('[name=payment_method]')`);
    await tab.evaluate(`document.querySelector('[value="${payment}"]').click()`);
    check(await tab.evaluate(`document.querySelectorAll('input[type=password],input[name=card_number],input[name=cvv]').length`) === 0, 'no sensitive card fields');
    await click(tab, 'Revisar pedido'); await tab.wait(`document.querySelector('.confirm-order')`);
    check(await tab.evaluate(`document.querySelector('.review-totals').textContent.includes('19,90')`), 'official decimal price');
  };
  stage = 'PIX confirmation'; await review('PIX'); await shot('checkout-review-desktop.png');
  const stockBefore = (await (await fetch(`http://localhost:8001/api/v1/products/${product.id}`)).json()).stock;
  check(stockBefore === 30, 'preview does not reserve stock');
  await tab.evaluate(`const b=document.querySelector('.confirm-order'); b.click(); b.click();`);
  await tab.wait(`location.hash.startsWith('#/confirmacao/') && document.querySelector('.order-heading')`);
  check(posts.length === 1, 'one simultaneous submission');
  const firstOrderId = await tab.evaluate(`location.hash.split('/').at(-1)`);
  check(await tab.evaluate(`JSON.parse(localStorage.getItem('proxima-parada.cart.v1')).items.length`) === 0, 'confirmed items removed');
  await shot('checkout-confirmation-desktop.png');
  await tab.wait(`document.querySelector('.confirmed-payment-demo')`);
  check(await tab.evaluate(`document.querySelector('.demo-payment-heading h2').textContent === 'Pagamento via PIX' && Boolean(document.querySelector('[role=timer]'))`), 'PIX demonstrative confirmation and timer');
  const beforeDemo = posts.length;
  await tab.cdp('Page.bringToFront');
  await click(tab, 'Copiar código PIX'); await tab.wait(`document.querySelector('.demo-copy-feedback').textContent.includes('copiado')`);
  check(await tab.evaluate(`navigator.clipboard.readText().then(v=>v.startsWith('PIX-DEMONSTRACAO-'))`), 'PIX clipboard contains only demonstration code');
  const timerBefore = await tab.evaluate(`document.querySelector('[role=timer]').textContent`);
  await pause(1200); check(await tab.evaluate(`document.querySelector('[role=timer]').textContent !== ${JSON.stringify(timerBefore)}`), 'PIX timer decreases');
  await click(tab, 'Simular pagamento aprovado');
  await tab.wait(`document.querySelector('.demo-payment-success')`);
  check(posts.length === beforeDemo, 'PIX simulation does not create another order');
  await go(tab, `#/confirmacao/${firstOrderId}`); await tab.wait(`document.querySelector('.order-heading')`);
  await go(tab, '#/pedidos'); await tab.wait(`document.querySelector('.orders-table tbody tr')`);
  await shot('checkout-orders-desktop.png');
  await click(tab, 'Ver detalhes'); await tab.wait(`document.querySelector('.order-heading h1')?.textContent === 'Detalhes do pedido'`);
  await tab.evaluate('history.back()'); await tab.wait(`document.querySelector('.orders-table')`);
  checks.push('PIX, free shipping, one POST on double click, confirmation reload, own history, details and browser back');
  stage = 'uncertain boleto and concurrent cart edit';
  await add(tab); await go(tab, '#/checkout'); await tab.wait(`document.querySelector('.recovery-panel')`);
  await click(tab, 'Iniciar nova compra'); await tab.wait(`document.querySelector('.delivery-address') && !document.querySelector('.recovery-panel')`);
  await review('BOLETO'); await control({ delay: true });
  await click(tab, 'Confirmar pedido simulado');
  await tab.wait(`document.querySelector('.recovery-panel')`);
  // A real second tab adds the same variant while the first response is delayed.
  await tab.wait(`document.querySelector('.recovery-panel button')?.textContent === 'Recuperar confirmação' && !document.querySelector('.recovery-panel button').disabled`);
  await add(other);
  check(posts.length === 2, 'uncertain request sent once');
  check(await tab.evaluate(`JSON.parse(localStorage.getItem('proxima-parada.cart.v1')).items[0].quantity`) === 2, 'other tab changed cart');
  await shot('checkout-uncertain-desktop.png');
  await go(tab, '#/checkout'); await tab.wait(`document.querySelector('.recovery-panel button')?.textContent === 'Recuperar confirmação'`);
  await click(tab, 'Recuperar confirmação');
  await tab.wait(`location.hash.startsWith('#/confirmacao/') && document.querySelector('.order-heading')`);
  check(posts.length === 3 && posts[1].key === posts[2].key && posts[1].body === posts[2].body, 'exact key and body reused after reload');
  check(statuses.includes(200), 'real idempotent replay HTTP 200');
  check(await tab.evaluate(`JSON.parse(localStorage.getItem('proxima-parada.cart.v1')).items[0].quantity`) === 2, 'later quantity preserved');
  const stockAfter = (await (await fetch(`http://localhost:8001/api/v1/products/${product.id}`)).json()).stock;
  check(stockAfter === 28, 'two orders consume only two fixture units despite replay');
  await shot('checkout-recovered-preserved-cart.png');
  await tab.wait(`document.querySelector('.confirmed-payment-demo')`);
  check(await tab.evaluate(`document.querySelector('.demo-payment-heading h2').textContent === 'Pagamento via boleto'`), 'boleto demonstration from recovered official order');
  await click(tab, 'Copiar linha digitável'); await tab.wait(`document.querySelector('.demo-copy-feedback').textContent.includes('copiada')`);
  check(await tab.evaluate(`navigator.clipboard.readText().then(v=>v.startsWith('BOLETO-DEMONSTRACAO-'))`), 'boleto clipboard contains invalid demonstration line');
  const boletoId = await tab.evaluate(`location.hash.split('/').at(-1)`);
  const pdfPath = path.join(evidence, `boleto-demonstrativo-pedido-${boletoId}.pdf`);
  await click(tab, 'Baixar boleto em PDF');
  let downloaded = false; for (let i=0;i<100;i++) { if(await stat(pdfPath).then(s=>s.size>1000).catch(()=>false)) { downloaded=true; break; } await pause(100); }
  check(downloaded && (await readFile(pdfPath)).subarray(0,8).toString()==='%PDF-1.4', 'real frontend PDF download');
  const beforeCompensation = posts.length; await click(tab, 'Simular compensação bancária'); await tab.wait(`document.querySelector('.demo-payment-success')`);
  check(posts.length===beforeCompensation && (await (await fetch(`http://localhost:8001/api/v1/products/${product.id}`)).json()).stock===stockAfter, 'boleto simulation cannot create order or change stock');
  checks.push('PIX clipboard/timer/visual approval; boleto clipboard/local PDF/visual compensation; no extra orders or stock movement');
  checks.push('real response delayed beyond timeout after SQL execution; reload and exact idempotent replay HTTP 200; stock once; second-tab cart edit preserved');
  stage = 'mobile history and card';
  await go(tab, '#/pedidos'); await tab.wait(`document.querySelectorAll('.orders-table tbody tr').length === 2`);
  await tab.cdp('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
  await shot('checkout-orders-mobile.png');
  check(await tab.evaluate(`document.documentElement.scrollWidth <= innerWidth + 1`), 'mobile no page overflow');
  await go(tab, '#/checkout'); await tab.wait(`document.querySelector('.recovery-panel')`); await click(tab, 'Iniciar nova compra');
  await tab.wait(`document.querySelector('.delivery-address') && !document.querySelector('.recovery-panel')`);
  await click(tab, 'Continuar para pagamento'); await tab.evaluate(`document.querySelector('[value=CREDIT_CARD]').click()`);
  await shot('checkout-payment-mobile.png');
  check(await tab.evaluate(`document.querySelectorAll('input[name^=demo_]').length`) === 4, 'card selection shows frontend-only fictitious fields');
  await tab.wait(`!document.querySelector('[name=demo_installments]').disabled`);
  await click(tab, 'Preencher dados fictícios');
  await click(tab, 'Revisar pedido'); await tab.wait(`document.querySelector('.confirm-order')`);
  await click(tab, 'Confirmar pedido simulado');
  await tab.wait(`location.hash.startsWith('#/confirmacao/') && document.querySelector('.order-heading')`);
  check(await tab.evaluate(`document.querySelector('.payment-note').textContent.includes('Cartão')`), 'real simulated card order');
  check(await tab.evaluate(`JSON.parse(localStorage.getItem('proxima-parada.cart.v1')).items.length`) === 0, 'confirmed changed quantity removed in new purchase');
  checks.push('mobile history and simulated card confirmation without card data; all three real payment methods');
  stage = 'account isolation';
  await go(tab, '#/conta'); await tab.wait(`document.querySelector('.account-logout')`);
  await click(tab, 'Sair'); await tab.wait(`location.hash === '#/' && document.querySelector('.header-account a').textContent.includes('Entrar')`);
  stage = 'second account registration';
  await go(tab, '#/cadastro'); await tab.wait(`document.querySelector('[name=first_name]')`);
  const secondIdentity = { ...identity, first_name: 'Outra Pessoa', email: `checkout-${randomUUID()}@example.com` };
  for (const [name, value] of Object.entries(secondIdentity)) await fill(name, value);
  await tab.evaluate(`document.querySelector('.account-form').requestSubmit()`);
  await tab.wait(`location.hash === '#/conta' && document.querySelector('.account-card h1')?.textContent === 'Meus dados'`);
  stage = 'second account empty history';
  await go(tab, '#/pedidos'); await tab.wait(`document.querySelector('.empty-state p')?.textContent.includes('Nenhum pedido')`);
  stage = 'foreign order denied';
  await go(tab, `#/pedido/${firstOrderId}`); await tab.wait(`document.querySelector('h1')?.textContent === 'Pedido não encontrado'`);
  checks.push('logout and second real account: empty own history and foreign order unavailable');
  check(browser.exceptions.length === 0, 'no uncaught browser exceptions'); success = true;
} catch (error) {
  if (activeTab) {
    await activeTab.evaluate(`document.querySelectorAll('input').forEach(e=>e.style.color='transparent')`).catch(() => {});
    await activeTab.screenshot('checkout-debug.png').catch(() => {});
  }
  // No raw CDP/HTTP errors, credentials or request payloads are persisted.
  await writeFile(path.join(evidence, 'checkout-browser-result.json'), JSON.stringify({ passed: false, stage, checks }, null, 2));
  console.error(`Checkout browser failed at: ${stage}. ${['Browser evaluation failed','Browser condition was not met; evaluation details omitted.'].includes(error.message) ? error.message : 'Sensitive details omitted.'}`); process.exitCode = 1;
} finally {
  if (browser) await browser.close();
  if (api) { await control({ stop: true }); await Promise.race([new Promise(resolve => api.once('exit', resolve)), pause(15000)]); if (api.exitCode === null) api.kill(); }
  vite?.kill();
  if (success) {
    const isolation = JSON.parse(await readFile(path.join(evidence, 'checkout-browser-isolation.json'), 'utf8'));
    check(isolation.domain_snapshot_preserved && isolation.official_products_and_stock_preserved, 'rollback preservation');
    await writeFile(path.join(evidence, 'checkout-browser-result.json'), JSON.stringify({ passed: true, realChrome: true,
      realFastAPIAndPostgreSQL: true, responseMocks: false, fixtureData: true, checks, screenshots,
      identicalRetryKeyAndBody: posts[1].key === posts[2].key && posts[1].body === posts[2].body,
      realIdempotentReplayStatus: 200, isolation }, null, 2));
    console.log(`Checkout Chrome integration passed (${checks.length} groups). Isolated data rolled back.`);
  }
}
