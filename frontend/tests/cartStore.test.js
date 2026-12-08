import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFile } from 'node:fs/promises';
import { CART_KEY, CartStoreError, createCartStore } from '../src/cart/cartStore.js';

class Storage {
  data = new Map();
  writes = 0;
  getItem(key) { return this.data.get(key) ?? null; }
  setItem(key, value) { this.data.set(key, value); this.writes += 1; }
}
class Locks {
  tail = Promise.resolve();
  request(name, options, callback) {
    assert.equal(options.mode, 'exclusive');
    const next = this.tail.then(callback);
    this.tail = next.catch(() => {});
    return next;
  }
}
class Events {
  listeners = new Set();
  addEventListener(type, listener) { assert.equal(type, 'storage'); this.listeners.add(listener); }
  removeEventListener(type, listener) { this.listeners.delete(listener); }
  dispatch(event) { for (const listener of this.listeners) listener(event); }
}
const product = (quantity = 1, extra = {}) => ({ product_id: 1, sku: 'ML-001', color: 'Preto', size: 'Mini', quantity, ...extra });
const money = (cents) => `${cents / 100n}.${String(cents % 100n).padStart(2, '0')}`;
function official(body) {
  const lines = new Map();
  for (const input of body.items) {
    const color = input.color?.toLowerCase() === 'azul' ? 'Azul' : input.color?.toLowerCase() === 'preto' ? 'Preto' : 'Transparente';
    const key = JSON.stringify([input.product_id, color]);
    const old = lines.get(key);
    if (old) old.quantity += input.quantity;
    else lines.set(key, { product_id: input.product_id, sku: input.product_id === 1 ? 'ML-001' : 'NC-002',
      color, size: input.product_id === 1 ? 'Mini' : 'Média', quantity: input.quantity, stock: 25,
      unit_price: input.product_id === 1 ? '199.90' : '39.90' });
  }
  let total = 0n;
  for (const line of lines.values()) {
    const amount = BigInt(line.quantity) * BigInt(line.product_id === 1 ? 19990 : 3990);
    line.line_total = money(amount);
    total += amount;
  }
  return { items: [...lines.values()], currency: 'BRL', subtotal: money(total), shipping_total: '0.00',
    total: money(total), can_proceed: body.items.length > 0, stock_reserved: false };
}
function setup(overrides = {}) {
  const storage = new Storage();
  const locks = new Locks();
  const events = new Events();
  const calls = [];
  const fetcher = async (url, options) => {
    calls.push({ url, options });
    return { ok: true, status: 200, json: async () => official(JSON.parse(options.body)) };
  };
  const options = { storage, locks, events, fetcher, ...overrides };
  return { storage, locks, events, calls, options, store: createCartStore(options) };
}
const code = (expected) => (error) => error instanceof CartStoreError && error.code === expected;

test('cotação usa a origem HTTPS explícita e preserva persistência e transporte anônimo', async () => {
  const { store, calls, storage } = setup({ apiBaseUrl: 'https://api.example.invalid:8443/' });
  await store.add(product(2));
  await store.refresh();
  assert.equal(calls.length, 2);
  for (const { url, options } of calls) {
    assert.equal(url, 'https://api.example.invalid:8443/api/v1/cart/quote');
    assert.equal(options.method, 'POST');
    assert.equal(options.credentials, 'omit');
    assert.deepEqual(options.headers, { 'Content-Type': 'application/json' });
    assert.deepEqual(JSON.parse(options.body), { items: [{ product_id: 1, color: 'Preto', quantity: 2 }] });
  }
  assert.deepEqual(JSON.parse(storage.getItem(CART_KEY)).items, [product(2)]);
});

test('origens HTTP loopback explícitas continuam utilizáveis em DEV', async () => {
  for (const origin of ['http://localhost:8000', 'http://127.0.0.1:8000', 'http://[::1]:8000']) {
    const { store, calls } = setup({ apiBaseUrl: origin });
    await store.add(product());
    assert.equal(calls[0].url, `${origin}/api/v1/cart/quote`);
  }
});

// Emulate Vite's compile-time import.meta.env substitution; all I/O stays in the injected transport.
async function compiledStore(env) {
  const source = await readFile(new URL('../src/cart/cartStore.js', import.meta.url), 'utf8');
  const compiled = source.replaceAll('import.meta.env', `(${JSON.stringify(env)})`);
  return import(`data:text/javascript;base64,${Buffer.from(compiled).toString('base64')}`);
}

test('produção sem origem falha fechada e recusa HTTP inclusive loopback', async () => {
  const { createCartStore: create } = await compiledStore({ PROD: true });
  const options = { storage: new Storage(), locks: new Locks(), events: new Events() };
  for (const apiBaseUrl of [undefined, '', 'http://localhost:8000', 'http://127.0.0.1:8000', 'http://api.example.invalid']) {
    assert.throws(() => create({ ...options, apiBaseUrl }), error => error.code === 'INVALID_CONFIG');
  }
});

test('produção usa VITE_API_ORIGIN e configuração central explícita nas requisições', async () => {
  const { createCartStore: create } = await compiledStore({ PROD: true, VITE_API_ORIGIN: 'https://qa.example.invalid' });
  for (const apiBaseUrl of [undefined, 'https://api.example.invalid']) {
    const calls = [];
    const store = create({ storage: new Storage(), locks: new Locks(), events: new Events(), apiBaseUrl,
      fetcher: async (url, options) => {
        calls.push({ url, options });
        return { ok: true, json: async () => official(JSON.parse(options.body)) };
      } });
    await store.add(product());
    assert.equal(calls[0].url, `${apiBaseUrl ?? 'https://qa.example.invalid'}/api/v1/cart/quote`);
    assert.equal(calls[0].options.credentials, 'omit');
    assert.equal(store.getCart().items[0].quantity, 1);
  }
});

test('inicialização é vazia e leitura não escreve nem consulta a API', () => {
  const { store, storage, calls } = setup();
  assert.deepEqual(store.getCart(), { version: 1, items: [] });
  assert.equal(storage.writes, 0);
  assert.equal(calls.length, 0);
});
test('adicionar persiste SKU, cor, tamanho e quantidade, sem preços', async () => {
  const { store, storage, calls } = setup();
  const result = await store.add(product(2));
  assert.deepEqual(result.cart.items, [product(2)]);
  assert.equal(result.quote.total, '399.80');
  const saved = JSON.parse(storage.getItem(CART_KEY));
  assert.deepEqual(saved, result.cart);
  assert.deepEqual(Object.keys(saved.items[0]).sort(), ['color', 'product_id', 'quantity', 'size', 'sku']);
  assert.deepEqual(JSON.parse(calls[0].options.body), { items: [{ product_id: 1, color: 'Preto', quantity: 2 }] });
  assert.equal(calls[0].options.credentials, 'omit');
  assert.deepEqual(calls[0].options.headers, { 'Content-Type': 'application/json' });
  assert.equal(calls[0].url, 'http://localhost:8000/api/v1/cart/quote');
});
test('nova instância recupera a persistência sem duplicar no login', async () => {
  const { store, options, storage } = setup();
  await store.add(product());
  const before = storage.getItem(CART_KEY);
  const restored = createCartStore(options);
  assert.deepEqual(restored.getCart(), store.getCart());
  await restored.refresh();
  assert.equal(storage.getItem(CART_KEY), before);
  assert.equal(restored.getCart().items[0].quantity, 1);
});
test('mesmo produto/cor é consolidado; cores distintas permanecem separadas', async () => {
  const { store } = setup();
  await store.add(product(2));
  await store.add(product(3, { color: 'preto' }));
  await store.add(product(1, { color: 'Azul' }));
  assert.deepEqual(store.getCart().items.map(({ color, quantity }) => ({ color, quantity })),
    [{ color: 'Preto', quantity: 5 }, { color: 'Azul', quantity: 1 }]);
});
test('atualizar quantidade recota; remover funciona offline sem totais antigos', async () => {
  const { store, options, calls } = setup();
  await store.add(product());
  assert.equal((await store.updateQuantity(product(), 3)).quote.total, '599.70');
  const offline = createCartStore({ ...options, fetcher: async () => { throw Error(); } });
  const before = calls.length;
  assert.deepEqual(await offline.remove(product()), { cart: { version: 1, items: [] }, quote: null });
  assert.equal(calls.length, before);
});
test('clear limpa exclusivamente a chave do carrinho', async () => {
  const { store, storage } = setup();
  storage.setItem('outro-projeto', 'preservar');
  await store.add(product());
  await store.clear();
  assert.equal(storage.getItem('outro-projeto'), 'preservar');
  assert.deepEqual(store.getCart().items, []);
});
test('leituras e resultados retornam cópias independentes', async () => {
  const { store } = setup();
  const result = await store.add(product());
  result.cart.items[0].quantity = 999;
  const read = store.getCart(); read.items[0].color = 'Outro';
  assert.deepEqual(store.getCart().items, [product()]);
});
test('formato anterior sem SKU/tamanho é aceito e enriquecido pela API', async () => {
  const { store, storage } = setup();
  storage.setItem(CART_KEY, JSON.stringify({ version: 1, items: [{ product_id: 2, quantity: 2 }] }));
  assert.equal(store.getCart().items[0].sku, null);
  const result = await store.refresh();
  assert.deepEqual(result.cart.items, [{ product_id: 2, sku: 'NC-002', size: 'Média', color: 'Transparente', quantity: 2 }]);
});
for (const [label, raw, expected] of [
  ['JSON quebrado', '{', 'CORRUPT_STORAGE'], ['versão futura', '{"version":2,"items":[]}', 'INVALID_STORAGE'],
  ['array no lugar de objeto', '[]', 'INVALID_STORAGE'], ['objeto null', 'null', 'INVALID_STORAGE'],
  ['campo sensível', '{"version":1,"items":[],"access_token":"não-aceitar"}', 'INVALID_STORAGE'],
  ['item inválido', '{"version":1,"items":[{"product_id":0,"quantity":1}]}', 'INVALID_ITEM'],
  ['documento enorme', 'x'.repeat(65537), 'INVALID_STORAGE'],
]) {
  test(`recuperação protege ${label} sem apagar conteúdo`, async () => {
    const { store, storage } = setup(); storage.setItem(CART_KEY, raw);
    assert.throws(() => store.getCart(), code(expected));
    await assert.rejects(store.refresh(), code(expected));
    assert.equal(storage.getItem(CART_KEY), raw);
    await store.clear();
    assert.deepEqual(store.getCart().items, []);
  });
}
test('duplicatas antigas são normalizadas e referências conflitantes recusadas', () => {
  const { store, storage } = setup();
  storage.setItem(CART_KEY, JSON.stringify({ version: 1, items: [product(), product(2, { color: 'preto' })] }));
  assert.equal(store.getCart().items[0].quantity, 3);
  storage.setItem(CART_KEY, JSON.stringify({ version: 1, items: [product(), product(1, { size: 'Grande' })] }));
  assert.throws(() => store.getCart(), code('INVALID_STORAGE'));
});
for (const quantity of [0, -1, 1.5, '2', true, 2147483648]) {
  test(`quantidade inválida ${JSON.stringify(quantity)} não altera armazenamento`, () => {
    const { store, storage } = setup();
    assert.throws(() => store.add(product(quantity)), code('INVALID_QUANTITY'));
    assert.throws(() => store.updateQuantity(product(), quantity), code('INVALID_QUANTITY'));
    assert.equal(storage.getItem(CART_KEY), null);
  });
}
for (const extra of [{ price: '0.01' }, { stock: 100 }, { access_token: 'não-aceitar' }, { color: '' }, { size: 'x'.repeat(101) }, { sku: 'inválido' }, { product_id: Number.MAX_SAFE_INTEGER + 1 }]) {
  test(`entrada não permitida ${Object.keys(extra).join(',')} é recusada`, () => {
    const { store } = setup();
    assert.throws(() => store.add(product(1, extra)), code('INVALID_ITEM'));
  });
}
for (const extra of [{ sku: 'ML-999' }, { size: 'Grande' }]) {
  test(`referência ${Object.keys(extra)[0]} é conferida com o servidor`, async () => {
    const { store, storage } = setup();
    await assert.rejects(store.add(product(1, extra)), code('REFERENCE_MISMATCH'));
    assert.equal(storage.getItem(CART_KEY), null);
  });
}
test('erro de estoque da API preserva carrinho e não expõe resposta arbitrária', async () => {
  const { store, options, storage } = setup(); await store.add(product());
  const before = storage.getItem(CART_KEY);
  const rejected = createCartStore({ ...options, fetcher: async () => ({ ok: false, status: 409,
    json: async () => ({ error: { code: 'INSUFFICIENT_STOCK', message: 'diagnóstico privado' } }) }) });
  await assert.rejects(rejected.updateQuantity(product(), 20), (error) => {
    assert.equal(error.reason, 'INSUFFICIENT_STOCK'); assert.equal(error.status, 409);
    assert.ok(!error.message.includes('privado')); return error.code === 'QUOTE_REJECTED';
  });
  assert.equal(storage.getItem(CART_KEY), before);
});
test('falha de rede, timeout ou fetch ausente não grava', async () => {
  for (const fetcher of [async () => { throw new TypeError('privado'); }, async () => { throw new DOMException('privado', 'AbortError'); }, null]) {
    const { store, storage } = setup({ fetcher: fetcher ?? (() => { throw Error(); }) });
    await assert.rejects(store.add(product()), code('QUOTE_UNAVAILABLE'));
    assert.equal(storage.getItem(CART_KEY), null);
  }
});
for (const mutate of [
  (q) => { q.currency = 'USD'; }, (q) => { q.items[0].quantity += 1; },
  (q) => { q.items = []; }, (q) => { q.items.push({ ...q.items[0] }); },
  (q) => { q.items[0].unit_price = 199.9; }, (q) => { q.items[0].stock = 0; },
  (q) => { q.items[0] = null; },
]) {
  test('resposta inconsistente não é persistida', async () => {
    const { store, storage } = setup({ fetcher: async (url, options) => {
      const q = official(JSON.parse(options.body)); mutate(q);
      return { ok: true, json: async () => q };
    } });
    await assert.rejects(store.add(product()), code('INVALID_QUOTE'));
    assert.equal(storage.getItem(CART_KEY), null);
  });
}
test('JSON inválido na API e resposta de erro sem JSON são tratados', async () => {
  for (const ok of [true, false]) {
    const { store } = setup({ fetcher: async () => ({ ok, status: 503, json: async () => { throw Error(); } }) });
    await assert.rejects(store.add(product()), code(ok ? 'INVALID_QUOTE' : 'QUOTE_REJECTED'));
  }
});
test('quota e bloqueio de acesso são erros explícitos, sem fallback volátil', async () => {
  const { store, storage } = setup(); await store.add(product());
  const before = storage.getItem(CART_KEY);
  storage.setItem = () => { throw new DOMException('privado', 'QuotaExceededError'); };
  await assert.rejects(store.updateQuantity(product(), 2), code('STORAGE_FULL'));
  assert.equal(storage.getItem(CART_KEY), before);
  storage.getItem = () => { throw Error(); };
  assert.throws(() => store.getCart(), code('STORAGE_UNAVAILABLE'));
});
test('falha de gravação não relacionada à quota é tratada', async () => {
  const { store, storage } = setup();
  storage.setItem = () => { throw Error(); };
  await assert.rejects(store.add(product()), code('STORAGE_UNAVAILABLE'));
});
test('duas abas serializam alterações e não perdem quantidades', async () => {
  const { options, store } = setup(); const other = createCartStore(options);
  await Promise.all([store.add(product()), other.add(product(2))]);
  assert.equal(store.getCart().items[0].quantity, 3);
});
test('origens distintas usam armazenamentos isolados', async () => {
  const first = setup(); const second = setup();
  await first.store.add(product());
  assert.equal(first.store.getCart().items.length, 1);
  assert.equal(second.store.getCart().items.length, 0);
});
test('gravação externa durante cotação não é sobrescrita', async () => {
  const { options, storage } = setup();
  const external = JSON.stringify({ version: 1, items: [product(4)] });
  const store = createCartStore({ ...options, fetcher: async (url, config) => {
    storage.setItem(CART_KEY, external);
    return { ok: true, json: async () => official(JSON.parse(config.body)) };
  } });
  await assert.rejects(store.add(product()), code('CART_CHANGED'));
  assert.equal(storage.getItem(CART_KEY), external);
});
test('sem Web Locks as mutações falham; leitura não depende de lock', async () => {
  const { store } = setup({ locks: {} });
  assert.equal(store.getCart().items.length, 0);
  await assert.rejects(store.add(product()), code('LOCKS_UNAVAILABLE'));
});
test('lock abortado não causa escrita', async () => {
  const { store, storage } = setup({ locks: { request: async () => { throw new DOMException('privado', 'AbortError'); } } });
  await assert.rejects(store.add(product()), code('LOCK_FAILED'));
  assert.equal(storage.getItem(CART_KEY), null);
});
test('remover/editar item inexistente não altera estado', async () => {
  const { store, storage } = setup();
  await assert.rejects(store.remove(product()), code('ITEM_NOT_FOUND'));
  await assert.rejects(store.updateQuantity(product(), 2), code('ITEM_NOT_FOUND'));
  assert.equal(storage.getItem(CART_KEY), null);
});
test('remover/editar com SKU ou tamanho divergente não altera outra seleção', async () => {
  const { store, storage } = setup(); await store.add(product());
  const before = storage.getItem(CART_KEY);
  for (const selector of [product(1, { sku: 'ML-999' }), product(1, { size: 'Grande' })]) {
    await assert.rejects(store.remove(selector), code('REFERENCE_MISMATCH'));
    await assert.rejects(store.updateQuantity(selector, 2), code('REFERENCE_MISMATCH'));
  }
  assert.equal(storage.getItem(CART_KEY), before);
});
test('eventos storage notificam só a chave/área correta e permitem unsubscribe', async () => {
  const { store, storage, events } = setup(); const received = [];
  const unsubscribe = store.subscribe((event) => received.push(event));
  const bad = store.subscribe(() => { throw Error(); });
  await store.add(product());
  assert.equal(received.length, 1);
  events.dispatch({ storageArea: {}, key: CART_KEY });
  events.dispatch({ storageArea: storage, key: 'outro-projeto' });
  assert.equal(received.length, 1);
  events.dispatch({ storageArea: storage, key: CART_KEY });
  events.dispatch({ storageArea: storage, key: null });
  assert.equal(received.length, 3);
  storage.setItem(CART_KEY, '{'); events.dispatch({ storageArea: storage, key: CART_KEY });
  assert.equal(received.at(-1).error.code, 'CORRUPT_STORAGE');
  unsubscribe(); bad(); assert.equal(events.listeners.size, 0);
  store.subscribe(() => {}); store.dispose(); assert.equal(events.listeners.size, 0);
  assert.throws(() => store.subscribe(null), code('INVALID_LISTENER'));
});
test('configurações inválidas ou storage indisponível são recusados', () => {
  assert.throws(() => createCartStore({ storage: {} }), code('STORAGE_UNAVAILABLE'));
  const denied = {}; Object.defineProperty(denied, 'storage', { get() { throw Error(); } });
  assert.throws(() => createCartStore(denied), code('STORAGE_UNAVAILABLE'));
  for (const value of [0, 30001, '10']) assert.throws(() => setup({ timeoutMs: value }), code('INVALID_CONFIG'));
  for (const value of ['invalid', 'http://corporativo.example', 'http://user:secret@localhost:8000', 'http://localhost:8000/path', 'http://localhost:8000/?token=secret', 'https://api.example.invalid/#fragment', 'https://user:secret@api.example.invalid', 'ftp://api.example.invalid', '']) {
    assert.throws(() => setup({ apiBaseUrl: value }), code('INVALID_CONFIG'));
  }
});
