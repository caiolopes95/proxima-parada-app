import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createCheckout } from '../src/checkout/controller.js';
import { checkoutBody, validOrder, validPreview, checkoutMessage } from '../src/checkout/model.js';
import { createJournal } from '../src/checkout/journal.js';
import { createCartStore, CART_KEY } from '../src/cart/cartStore.js';
import { createOrdersService } from '../src/services/orders.js';
import { createHttpClient } from '../src/services/http.js';
import { maskDemoNumber, maskDemoExpiry, demoDigits, validateDemoCard, installmentPlan } from '../src/checkout/paymentDemo.js';

test('simulated card validates only frontend fields and masks limits', () => {
  const valid = { number: '0000 0000 0000 0000', holder: "Ana D’Ávila-Souza", expiry: '01/00', cvv: '000' };
  assert.equal(Object.keys(validateDemoCard(valid)).length, 0);
  assert.equal(Object.keys(validateDemoCard({ ...valid, number: '0000 0000 0000 0001' })).length, 0);
  assert.ok(maskDemoNumber('0000000000000000999abc') === valid.number);
  assert.ok(maskDemoExpiry('123456abc') === '12/34');
  assert.ok(demoDigits('000123abc', 3) === valid.cvv);
  for (const [field, value] of [['number', ''], ['number', '123'], ['holder', '   '], ['holder', 'Ab'],
    ['holder', 'A'.repeat(81)], ['holder', 'Pessoa 123'], ['expiry', '13/00'], ['expiry', '00/99'], ['expiry', '01/0'], ['cvv', '00']]) {
    assert.ok(Boolean(validateDemoCard({ ...valid, [field]: value })[field]));
  }
});

test('simulated card installments preserve exact cents without floats', () => {
  for (const total of ['0.00', '0.01', '19.90', '339.80', '9999999999.99']) {
    for (let n = 1; n <= 12; n++) {
      const plan = installmentPlan(total, n);
      const cents = value => BigInt(value.replace('.', ''));
      assert.ok(cents(plan.low) * BigInt(plan.lowCount) + cents(plan.high) * BigInt(plan.highCount) === cents(total));
      assert.equal(plan.lowCount + plan.highCount, n);
    }
  }
  assert.throws(() => installmentPlan('10.00', 0));
  assert.throws(() => installmentPlan('10.00', 13));
});

const line = { product_id: 1, sku: 'XT-001', color: 'Preto', size: 'Único', quantity: 1 };
const baseline = () => ({ version: 1, items: [{ ...line }] });
const preview = () => ({ cart: { items: [{ ...line, unit_price: '19.90', line_total: '19.90' }],
  currency: 'BRL', subtotal: '19.90', total: '19.90', shipping_total: '0.00', can_proceed: true, stock_reserved: false },
  address: { postal_code: '01001000' }, payment_method: 'PIX', payment_simulated: true, order_created: false });
const order = () => ({ id: 7, status: 'Concluído', payment_simulated: true, currency: 'BRL',
  items: preview().cart.items, subtotal: '19.90', total: '19.90', shipping_total: '0.00',
  address: {}, buyer: {}, payment_method: 'PIX' });
class Storage {
  data = new Map();
  getItem(key) { return this.data.get(key) ?? null; }
  setItem(key, value) { this.data.set(key, value); }
  removeItem(key) { this.data.delete(key); }
}
function setup(overrides = {}) {
  const storage = new Storage(), sent = []; let owner = 3, cleaned = 0, current = baseline();
  const options = { userId: 3, storage, uuid: () => '00000000-0000-4000-8000-000000000001',
    session: { getSnapshot: () => ({ status: 'authenticated', user: { id: owner } }) },
    locks: { request: async (name, options, callback) => callback({ name }) },
    cart: { store: { refresh: async () => ({ cart: current }), getCart: () => current,
      removeConfirmed: async snapshot => { assert.deepEqual(snapshot, baseline()); cleaned++; return { preserved: false }; } } },
    orders: { preview: async () => preview(), confirm: async (body, key) => { sent.push({ body: structuredClone(body), key }); return order(); }, detail: async () => order() }, ...overrides };
  return { options, storage, sent, controller: createCheckout(options), cleaned: () => cleaned,
    owner: value => { owner = value; }, change: value => { current = value; } };
}
test('checkout uses references only; all payment methods and validation', () => {
  for (const payment of ['PIX', 'BOLETO', 'CREDIT_CARD']) {
    assert.deepEqual(checkoutBody(baseline(), 5, payment), { items: [{ product_id: 1, color: 'Preto', quantity: 1 }], address_id: 5, payment_method: payment });
  }
  for (const args of [[{ items: [] }, 1, 'PIX'], [baseline(), 0, 'PIX'], [baseline(), 1, 'CARD'],
    [{ items: [{ ...line, quantity: 0 }] }, 1, 'PIX']]) assert.throws(() => checkoutBody(...args));
  assert.equal(validOrder(order()).id, 7); assert.equal(validPreview(preview()).order_created, false);
  assert.throws(() => validOrder({ ...order(), total: 19.9 }));
  assert.throws(() => validPreview({ ...preview(), order_created: true }));
  assert.match(checkoutMessage({ reason: 'INSUFFICIENT_STOCK' }), /estoque/);
  assert.match(checkoutMessage({ status: 401 }), /sessão/);
});
test('confirmation is single flight and durable before send; receipt never repeats cleanup', async () => {
  const s = setup(); await s.controller.review(5, 'PIX');
  const first = s.controller.confirm(), second = s.controller.confirm(); assert.equal(first, second);
  await first; assert.equal(s.sent.length, 1); assert.equal(s.cleaned(), 1);
  const receipt = createJournal(3, s.storage).read(); assert.equal(receipt.status, 'confirmed');
  assert.equal(receipt.cleanup, 'done'); assert.equal(receipt.orderId, 7);
  assert.doesNotMatch(JSON.stringify(receipt), /19\.90|buyer|postal_code|token/);
  const restored = createCheckout(s.options); restored.restore(); await restored.recover(); assert.equal(s.sent.length, 1); assert.equal(s.cleaned(), 1);
});
test('new purchase from cart retires only completed receipt and creates a different key', async () => {
  let sequence = 0;
  const s = setup({ uuid: () => `00000000-0000-4000-8000-${String(++sequence).padStart(12, '0')}` });
  await s.controller.review(5, 'PIX'); await s.controller.confirm();
  assert.equal(await s.controller.startFromCart(), true);
  assert.equal(s.controller.getSnapshot().status, 'idle');
  assert.equal(createJournal(3, s.storage).read(), null);
  await s.controller.review(5, 'PIX'); await s.controller.confirm();
  assert.equal(s.sent.length, 2); assert.notEqual(s.sent[0].key, s.sent[1].key);
  assert.deepEqual(s.sent[0].body, s.sent[1].body); assert.equal(s.cleaned(), 2);
});

test('new purchase from cart preserves receipts whose cleanup needs review', async () => {
  for (const cleanup of ['claimed', 'manual', 'preserved']) {
    const s = setup(); await s.controller.review(5, 'PIX'); await s.controller.confirm();
    const journal = createJournal(3, s.storage); journal.write({ ...journal.read(), cleanup });
    const before = journal.read();
    assert.equal(await s.controller.startFromCart(), false);
    assert.deepEqual(journal.read(), before); assert.equal(s.sent.length, 1);
  }
});

test('lost response survives reload and preserves exact key/body without a new preview', async () => {
  const s = setup(); const actual = s.options.orders.confirm;
  s.options.orders.confirm = async (...args) => { await actual(...args); throw new Error('network'); };
  await s.controller.review(5, 'PIX'); await assert.rejects(s.controller.confirm());
  assert.equal(s.controller.getSnapshot().status, 'pending'); assert.equal(s.cleaned(), 0);
  const pending = createJournal(3, s.storage).read();
  assert.equal(await s.controller.startFromCart(), false);
  assert.deepEqual(createJournal(3, s.storage).read(), pending);
  await assert.rejects(s.controller.reset(), { code: 'UNKNOWN_RESULT' });
  s.options.orders.preview = async () => { throw new Error('must not preview recovery'); };
  s.options.orders.confirm = actual;
  const reloaded = createCheckout(s.options); reloaded.restore(); assert.equal(reloaded.getSnapshot().status, 'pending');
  await reloaded.recover(); assert.deepEqual(s.sent[0], s.sent[1]); assert.equal(s.cleaned(), 1);
});
test('quota errors prevent submission; malformed journals block recovery', async () => {
  const s = setup(); await s.controller.review(5, 'PIX'); s.storage.setItem = () => { throw Error(); };
  await assert.rejects(s.controller.confirm(), { code: 'CHECKOUT_STORAGE' }); assert.equal(s.sent.length, 0);
  const broken = setup(); broken.storage.setItem('proxima-parada.checkout.v1.3', '{}');
  broken.controller.restore(); assert.equal(broken.controller.getSnapshot().status, 'blocked');
});
test('cart, prices, identity and Web Lock checked before a new submission', async () => {
  const s = setup(); await s.controller.review(5, 'PIX'); s.change({ version: 1, items: [{ ...line, quantity: 2 }] });
  await assert.rejects(s.controller.confirm(), { code: 'CART_CHANGED' }); assert.equal(s.sent.length, 0);
  const p = setup(); await p.controller.review(5, 'PIX');
  p.options.orders.preview = async () => ({ ...preview(), address: { postal_code: '02002000' } });
  await assert.rejects(p.controller.confirm(), { code: 'PREVIEW_CHANGED' }); assert.equal(p.sent.length, 0);
  const u = setup(); await u.controller.review(5, 'PIX'); u.owner(4);
  await assert.rejects(u.controller.confirm(), { code: 'SESSION_CHANGED' });
  const locked = setup({ locks: { request: (name, options, callback) => callback(null) } });
  await assert.rejects(locked.controller.confirm(), { code: 'CHECKOUT_BUSY' });
});
test('definite rejection requires explicit review; uncertain conflict cannot create another key', async () => {
  for (const reason of ['INSUFFICIENT_STOCK', 'IDEMPOTENCY_KEY_REUSED']) {
    const s = setup(); await s.controller.review(5, 'PIX');
    s.options.orders.confirm = async () => { throw Object.assign(Error(), { status: 409, reason }); };
    await assert.rejects(s.controller.confirm());
    assert.equal(s.controller.getSnapshot().status, reason === 'INSUFFICIENT_STOCK' ? 'rejected' : 'pending');
    if (reason === 'INSUFFICIENT_STOCK') { await s.controller.reset(); assert.equal(s.controller.getSnapshot().status, 'idle'); }
    else await assert.rejects(s.controller.reset(), { code: 'UNKNOWN_RESULT' });
  }
});
test('claimed cleanup after interruption never removes a future addition', async () => {
  const s = setup(); await s.controller.review(5, 'PIX'); await s.controller.confirm();
  const journal = createJournal(3, s.storage); journal.write({ ...journal.read(), cleanup: 'claimed' });
  const restored = createCheckout(s.options); restored.restore(); await restored.recover(); assert.equal(s.cleaned(), 1);
});
test('approved conditional cart cleanup preserves edits, added variants and other products', async () => {
  const storage = new Storage(); const locks = { request: async (name, options, action) => action() };
  const store = createCartStore({ storage, locks });
  storage.setItem(CART_KEY, JSON.stringify({ version: 1, items: [{ ...line, quantity: 2 }, { ...line, color: 'Azul' }, { ...line, product_id: 2 }] }));
  const result = await store.removeConfirmed(baseline()); assert.equal(result.preserved, true); assert.equal(result.cart.items.length, 3);
  storage.setItem(CART_KEY, JSON.stringify({ version: 1, items: [line, { ...line, color: 'Azul' }] }));
  assert.deepEqual((await store.removeConfirmed(baseline())).cart.items, [{ ...line, color: 'Azul' }]);
  storage.setItem(CART_KEY, JSON.stringify(baseline()));
  assert.equal((await store.removeConfirmed(baseline())).cart.items.length, 0); store.dispose();
});
test('orders service uses protected real contract and rejects malformed responses/ids', async () => {
  const calls = []; const session = { request: async (path, options) => { calls.push({ path, options });
    return path === 'checkout/preview' ? preview() : path === 'orders' && !options.method ? { items: [order()], total: 1, page: 1, page_size: 12 } : order(); } };
  const service = createOrdersService(session), body = checkoutBody(baseline(), 1, 'PIX');
  await service.preview(body); await service.confirm(body, 'key'); await service.list(); await service.detail(7);
  assert.ok(calls.every(call => call.options.auth)); assert.equal(calls[1].options.headers['Idempotency-Key'], 'key');
  await assert.rejects(service.detail('../1')); session.request = async () => ({});
  await assert.rejects(service.list());
});

test('confirmation rechecks cart after preview and synchronizes an attempt created in another tab', async () => {
  const s = setup(); await s.controller.review(5, 'PIX');
  s.options.orders.preview = async () => { s.change({ version: 1, items: [{ ...line, quantity: 3 }] }); return preview(); };
  await assert.rejects(s.controller.confirm(), { code: 'CART_CHANGED' }); assert.equal(s.sent.length, 0);
  const shared = setup(); await shared.controller.review(5, 'PIX');
  shared.options.orders.confirm = async () => { throw Error('offline'); };
  await assert.rejects(shared.controller.confirm());
  const otherTab = createCheckout(shared.options);
  await assert.rejects(otherTab.review(5, 'PIX'), { code: 'UNKNOWN_RESULT' });
  assert.equal(otherTab.getSnapshot().status, 'pending');
});

test('cleanup failure never repeats removal; subscription and disposal stay safe', async () => {
  const s = setup(); let changed = 0, removals = 0;
  const off = s.controller.subscribe(() => changed++);
  s.options.cart.store.removeConfirmed = async () => { removals++; throw Error('storage'); };
  await s.controller.review(5, 'PIX'); await s.controller.confirm();
  assert.equal(s.controller.getSnapshot().cleanup, 'manual'); assert.ok(changed > 0);
  const restored = createCheckout(s.options); restored.restore(); await restored.recover(); assert.equal(removals, 1);
  off(); s.controller.dispose();
});

test('two controllers share an exclusive confirmation lock; the losing tab cannot submit', async () => {
  let held = false, release, started;
  const startedPromise = new Promise(resolve => { started = resolve; });
  const response = new Promise(resolve => { release = resolve; });
  const locks = { async request(name, options, callback) {
    if (held) return callback(null);
    held = true; try { return await callback({ name }); } finally { held = false; }
  } };
  const s = setup({ locks }); await s.controller.review(5, 'PIX');
  s.options.orders.confirm = async () => { started(); return response; };
  const first = s.controller.confirm(); await startedPromise;
  const other = createCheckout(s.options);
  await assert.rejects(other.confirm(), { code: 'CHECKOUT_BUSY' });
  assert.equal(s.cleaned(), 0); release(order()); await first;
  assert.equal(s.cleaned(), 1);
});

test('HTTP order errors expose only approved machine codes, never server diagnostics', async () => {
  for (const reason of ['INSUFFICIENT_STOCK', 'UNAPPROVED_DIAGNOSTIC']) {
    const request = createHttpClient({ fetcher: async () => new Response(JSON.stringify({ error: {
      code: reason, message: 'PRIVATE-SERVER-DATA', fields: { secret: 'PRIVATE-SERVER-DATA' } } }), { status: 409 }) });
    await assert.rejects(request('orders', { method: 'POST', body: {} }), error => {
      assert.equal(error.reason, reason === 'INSUFFICIENT_STOCK' ? reason : undefined);
      assert.doesNotMatch(JSON.stringify(error), /PRIVATE-SERVER-DATA/); return true;
    });
  }
});

test('EST-001: exact A/B recovery, reset and identical new cart never create a second purchase from stale A', async () => {
  let keys = 0, created = 0, lost = true; const receipts = new Map();
  const s = setup({ uuid: () => `00000000-0000-4000-8000-${String(++keys).padStart(12, '0')}` });
  s.options.orders.confirm = async (body, key) => {
    s.sent.push({ key, body: structuredClone(body) });
    if (!receipts.has(key)) receipts.set(key, { ...order(), id: ++created });
    if (lost) { lost = false; throw Error('lost response'); }
    return receipts.get(key);
  };
  s.options.cart.store.removeConfirmed = async () => { s.change({ version: 1, items: [] }); return { preserved: false }; };
  await s.controller.review(5, 'PIX'); await assert.rejects(s.controller.confirm());
  const b = createCheckout(s.options); b.restore(); await b.recover();
  assert.deepEqual(s.sent[0], s.sent[1]); assert.equal(created, 1);
  await b.reset(); s.change(baseline());
  await assert.rejects(s.controller.recover(), { code: 'ATTEMPT_CHANGED' });
  assert.equal(s.controller.getSnapshot().status, 'blocked');
  assert.equal(keys, 1); assert.equal(s.sent.length, 2); assert.equal(created, 1);
  await assert.rejects(s.controller.confirm(), { code: 'ATTEMPT_CHANGED' });
  await assert.rejects(s.controller.review(5, 'PIX'), { code: 'ATTEMPT_CHANGED' });
  assert.equal(keys, 1); assert.deepEqual(s.options.cart.store.getCart(), baseline());
  // A genuinely new, explicitly reviewed intent in B remains possible.
  await b.review(5, 'PIX'); await b.confirm(); assert.equal(keys, 2); assert.equal(created, 2);
});

test('EST-001: replacing the shared attempt cannot be recovered, reset or adopted by a stale controller', async () => {
  const s = setup(); await s.controller.review(5, 'PIX');
  s.options.orders.confirm = async () => { throw Error('offline'); };
  await assert.rejects(s.controller.confirm());
  const journal = createJournal(3, s.storage), replacement = { ...journal.read(), key: '00000000-0000-4000-8000-000000000002' };
  journal.write(replacement);
  await assert.rejects(s.controller.recover(), { code: 'ATTEMPT_CHANGED' });
  await assert.rejects(s.controller.reset(), { code: 'ATTEMPT_CHANGED' });
  s.controller.restore(); assert.equal(s.controller.getSnapshot().status, 'blocked');
  assert.deepEqual(journal.read(), replacement); assert.equal(s.sent.length, 0);
});

test('EST-001: a reload must restore an existing attempt; recovery without one never generates a key', async () => {
  let keys = 0; const s = setup({ uuid: () => { keys++; throw Error('must not generate'); } });
  await assert.rejects(s.controller.recover(), { code: 'ATTEMPT_CHANGED' }); assert.equal(keys, 0);
  const other = setup(); await other.controller.review(5, 'PIX'); await other.controller.confirm();
  const restored = createCheckout(other.options); restored.restore();
  await assert.rejects(restored.confirm(), { code: 'ATTEMPT_CHANGED' });
  await restored.recover(); assert.equal(other.sent.length, 1);
});

test('EST-002: storage failure before send leaves review recoverable and sends nothing', async () => {
  const s = setup(); await s.controller.review(5, 'PIX');
  const write = s.storage.setItem.bind(s.storage); s.storage.setItem = () => { throw Error('denied'); };
  await assert.rejects(s.controller.confirm(), { code: 'CHECKOUT_STORAGE' });
  assert.equal(s.controller.getSnapshot().status, 'review'); assert.equal(s.sent.length, 0); assert.equal(s.cleaned(), 0);
  assert.match(checkoutMessage(s.controller.getSnapshot().error), /Nenhum novo envio/);
  s.storage.setItem = write; await s.controller.confirm(); assert.equal(s.sent.length, 1);
});

test('EST-002: rejection persistence failure exits sending, keeps identity and never retries a definitive rejection', async () => {
  const s = setup(); let writes = 0, requests = 0, denied = true;
  const write = s.storage.setItem.bind(s.storage);
  s.storage.setItem = (key, value) => { if (++writes > 1 && denied) throw Error('quota'); write(key, value); };
  s.options.orders.confirm = async () => { requests++; throw Object.assign(Error(), { status: 409, reason: 'INSUFFICIENT_STOCK' }); };
  await s.controller.review(5, 'PIX'); await assert.rejects(s.controller.confirm(), { code: 'CHECKOUT_STORAGE_AFTER_SEND' });
  const entry = createJournal(3, s.storage).read(); assert.equal(entry.status, 'pending');
  assert.equal(s.controller.getSnapshot().status, 'rejected');
  assert.match(checkoutMessage(s.controller.getSnapshot().error), /já foi enviada/);
  assert.doesNotMatch(checkoutMessage(s.controller.getSnapshot().error), /Nenhum novo envio/);
  s.controller.restore(); assert.equal(s.controller.getSnapshot().status, 'rejected');
  await assert.rejects(s.controller.recover(), { code: 'REVIEW_REQUIRED' });
  await assert.rejects(s.controller.reset(), { code: 'CHECKOUT_STORAGE_AFTER_SEND' });
  assert.equal(requests, 1); assert.equal(s.cleaned(), 0); assert.deepEqual(createJournal(3, s.storage).read(), entry);
  denied = false; await s.controller.reset(); assert.equal(s.controller.getSnapshot().status, 'idle');
  assert.equal(createJournal(3, s.storage).read(), null); assert.equal(requests, 1);
});

test('EST-002: confirmation receipt write failure keeps cart and retries exact original key/body after storage recovers', async () => {
  const s = setup(); let writes = 0, denied = true; const write = s.storage.setItem.bind(s.storage);
  s.storage.setItem = (key, value) => { if (++writes > 1 && denied) throw Error('quota'); write(key, value); };
  await s.controller.review(5, 'PIX'); await assert.rejects(s.controller.confirm(), { code: 'CHECKOUT_STORAGE_AFTER_SEND' });
  assert.equal(s.controller.getSnapshot().status, 'pending'); assert.equal(s.sent.length, 1); assert.equal(s.cleaned(), 0);
  const entry = createJournal(3, s.storage).read();
  denied = false; await s.controller.recover(); assert.deepEqual(s.sent[0], s.sent[1]);
  assert.equal(createJournal(3, s.storage).read().key, entry.key); assert.equal(s.cleaned(), 1);
});

test('EST-002: failed cleanup-result write retains a durable claim and never repeats deletion', async () => {
  const s = setup(); let writes = 0; const write = s.storage.setItem.bind(s.storage);
  s.storage.setItem = (key, value) => { if (++writes === 3) throw Error('quota'); write(key, value); };
  await s.controller.review(5, 'PIX'); assert.equal((await s.controller.confirm()).id, 7);
  assert.equal(s.controller.getSnapshot().status, 'confirmed');
  assert.equal(s.controller.getSnapshot().cleanup, 'claimed'); assert.equal(s.controller.getSnapshot().error.code, 'CHECKOUT_STORAGE_AFTER_SEND');
  assert.equal(createJournal(3, s.storage).read().cleanup, 'claimed'); assert.equal(s.cleaned(), 1);
  const restored = createCheckout(s.options); restored.restore(); await restored.recover();
  assert.equal(s.sent.length, 1); assert.equal(s.cleaned(), 1);
});

test('EST-002: unreadable storage during recovery sends nothing and never leaves sending', async () => {
  const s = setup(); const confirm = s.options.orders.confirm;
  s.options.orders.confirm = async (...args) => { await confirm(...args); throw Error('timeout'); };
  await s.controller.review(5, 'PIX'); await assert.rejects(s.controller.confirm());
  const read = s.storage.getItem.bind(s.storage); s.storage.getItem = () => { throw Error('unavailable'); };
  await assert.rejects(s.controller.recover(), { code: 'CHECKOUT_STORAGE_AFTER_SEND' });
  assert.equal(s.controller.getSnapshot().status, 'pending'); assert.equal(s.sent.length, 1);
  s.storage.getItem = read; s.options.orders.confirm = confirm; await s.controller.recover();
  assert.deepEqual(s.sent[0], s.sent[1]);
});
