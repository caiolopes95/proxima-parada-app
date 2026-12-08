/** Carrinho local sem preços ou credenciais persistidos. Nenhuma integração visual. */
export const CART_KEY = 'proxima-parada.cart.v1';
const LOCK_KEY = `${CART_KEY}.write`;
const MAX_QUANTITY = 2147483647;
const LINE_KEYS = ['product_id', 'sku', 'color', 'size', 'quantity'];
const copy = (value) => structuredClone(value);
const empty = () => ({ version: 1, items: [] });
const folded = (value) => value === null ? null : value.normalize('NFC').toLocaleLowerCase('pt-BR');
const lineKey = (line) => JSON.stringify([line.product_id, folded(line.color)]);

export class CartStoreError extends Error {
  constructor(code, message, { status, reason } = {}) {
    super(message);
    this.name = 'CartStoreError';
    this.code = code;
    this.status = status;
    this.reason = reason;
  }
}

function refuse(code, message) { throw new CartStoreError(code, message); }
function object(value) { return value !== null && typeof value === 'object' && !Array.isArray(value); }
function quantity(value) {
  if (!Number.isInteger(value) || value < 1 || value > MAX_QUANTITY) {
    refuse('INVALID_QUANTITY', 'Quantidade deve ser um inteiro positivo dentro do limite permitido.');
  }
  return value;
}
function text(value, max, pattern) {
  if (value === undefined || value === null) return null;
  if (typeof value !== 'string' || !value.trim() || value.trim().length > max || (pattern && !pattern.test(value.trim()))) {
    refuse('INVALID_ITEM', 'Referência de produto ou variação inválida.');
  }
  return value.trim();
}
function item(value, { selector = false } = {}) {
  if (!object(value) || Object.keys(value).some((key) => !LINE_KEYS.includes(key)) ||
      !Number.isSafeInteger(value.product_id) || value.product_id < 1) {
    refuse('INVALID_ITEM', 'Informe somente referências de produto e variações válidas.');
  }
  return {
    product_id: value.product_id,
    sku: text(value.sku, 6, /^[A-Z]{2}-[0-9]{3}$/),
    color: text(value.color, 50), size: text(value.size, 100),
    quantity: selector ? 1 : quantity(value.quantity),
  };
}

function normalize(value) {
  if (!object(value) || value.version !== 1 || !Array.isArray(value.items) || value.items.length > 100 ||
      Object.keys(value).some((key) => !['version', 'items'].includes(key))) {
    refuse('INVALID_STORAGE', 'Formato ou versão do carrinho local não suportado.');
  }
  const lines = new Map();
  for (const raw of value.items) {
    const current = item(raw);
    const previous = lines.get(lineKey(current));
    if (previous) {
      for (const key of ['sku', 'size']) {
        if (previous[key] && current[key] && folded(previous[key]) !== folded(current[key])) {
          refuse('INVALID_STORAGE', 'Referências conflitantes no carrinho local.');
        }
        previous[key] ??= current[key];
      }
      previous.quantity = quantity(previous.quantity + current.quantity);
    } else lines.set(lineKey(current), current);
  }
  return { version: 1, items: [...lines.values()] };
}

function quoteState(quote, requested) {
  const money = (value) => typeof value === 'string' && /^(0|[1-9][0-9]*)\.[0-9]{2}$/.test(value);
  if (!object(quote) || !Array.isArray(quote.items) || quote.items.length > 100 ||
      quote.currency !== 'BRL' || quote.stock_reserved !== false ||
      !money(quote.subtotal) || !money(quote.total) || quote.shipping_total !== '0.00' ||
      quote.can_proceed !== (requested.items.length > 0)) {
    refuse('INVALID_QUOTE', 'Resposta de cotação inválida.');
  }
  const consumed = new Set();
  const keys = new Set();
  const items = quote.items.map((line) => {
    if (!object(line)) refuse('INVALID_QUOTE', 'Linha de cotação inválida.');
    const clean = item(Object.fromEntries(LINE_KEYS.map((key) => [key, line[key]])));
    if (!clean.sku || !clean.size || !clean.color || !Number.isInteger(line.stock) || line.stock < clean.quantity ||
        !money(line.unit_price) || !money(line.line_total) || keys.has(lineKey(clean))) {
      refuse('INVALID_QUOTE', 'Linha de cotação inválida.');
    }
    keys.add(lineKey(clean));
    let expected = 0;
    requested.items.forEach((candidate, index) => {
      if (!consumed.has(index) && candidate.product_id === clean.product_id &&
          (candidate.color === null || folded(candidate.color) === folded(clean.color))) {
        expected += candidate.quantity;
        consumed.add(index);
      }
    });
    if (expected !== clean.quantity) refuse('INVALID_QUOTE', 'Cotação não corresponde aos itens solicitados.');
    return clean;
  });
  if (consumed.size !== requested.items.length) refuse('INVALID_QUOTE', 'Cotação incompleta.');
  return { version: 1, items };
}

/**
 * Dependências opcionais permitem testes sem navegador. No uso normal, storage,
 * locks e eventos são os da origem atual. Sem Web Locks, leitura continua disponível,
 * mas gravações falham explicitamente em vez de simular atomicidade entre abas.
 */
export function createCartStore(options = {}) {
  let storage;
  try { storage = options.storage ?? globalThis.localStorage; }
  catch { refuse('STORAGE_UNAVAILABLE', 'Armazenamento local indisponível.'); }
  if (!storage || typeof storage.getItem !== 'function' || typeof storage.setItem !== 'function') {
    refuse('STORAGE_UNAVAILABLE', 'Armazenamento local indisponível.');
  }
  const locks = options.locks ?? globalThis.navigator?.locks;
  const events = options.events ?? globalThis.window;
  const fetcher = options.fetcher ?? globalThis.fetch;
  const timeoutMs = options.timeoutMs ?? 10000;
  if (!Number.isInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 30000) {
    refuse('INVALID_CONFIG', 'Timeout inválido.');
  }
  let base;
  const production = import.meta.env?.PROD === true;
  const localDefault = production ? undefined : 'http://localhost:8000';
  try { base = new URL(options.apiBaseUrl ?? import.meta.env?.VITE_API_ORIGIN ?? localDefault); }
  catch { refuse('INVALID_CONFIG', 'URL da API inválida.'); }
  if (!['http:', 'https:'].includes(base.protocol) ||
      (base.protocol === 'http:' && (production || !['localhost', '127.0.0.1', '[::1]'].includes(base.hostname))) ||
      base.username || base.password || base.search || base.hash || base.pathname !== '/') {
    refuse('INVALID_CONFIG', 'Configure uma origem HTTPS ou a API local de desenvolvimento.');
  }
  const endpoint = new URL('/api/v1/cart/quote', base).href;
  const listeners = new Set();

  function raw() {
    try { return storage.getItem(CART_KEY); }
    catch { refuse('STORAGE_UNAVAILABLE', 'Não foi possível ler o carrinho local.'); }
  }
  function read(value = raw()) {
    if (value === null) return empty();
    if (typeof value !== 'string' || value.length > 65536) refuse('INVALID_STORAGE', 'Carrinho local excede o limite permitido.');
    let parsed;
    try { parsed = JSON.parse(value); }
    catch { refuse('CORRUPT_STORAGE', 'Carrinho local corrompido; recuperação exige descarte explícito.'); }
    return normalize(parsed);
  }
  function notify() {
    let event;
    try { event = { cart: read(), error: null }; }
    catch (error) { event = { cart: null, error: { code: error.code } }; }
    for (const listener of listeners) {
      try { listener(copy(event)); } catch { /* Um observador não invalida a gravação. */ }
    }
  }
  function storageEvent(event) {
    if (event.storageArea === storage && (event.key === CART_KEY || event.key === null)) notify();
  }
  function write(cart, before) {
    if (raw() !== before) refuse('CART_CHANGED', 'Carrinho alterado por outra aba. Recarregue antes de repetir.');
    const encoded = JSON.stringify(normalize(cart));
    if (encoded !== before) {
      try { storage.setItem(CART_KEY, encoded); }
      catch (error) {
        refuse(error?.name === 'QuotaExceededError' ? 'STORAGE_FULL' : 'STORAGE_UNAVAILABLE', 'Não foi possível salvar o carrinho. O estado anterior foi preservado.');
      }
      notify();
    }
    return copy(cart);
  }
  async function locked(operation) {
    if (!locks || typeof locks.request !== 'function') refuse('LOCKS_UNAVAILABLE', 'O navegador precisa de Web Locks para gravações seguras entre abas.');
    try { return await locks.request(LOCK_KEY, { mode: 'exclusive', signal: AbortSignal.timeout(timeoutMs) }, operation); }
    catch (error) {
      if (error instanceof CartStoreError) throw error;
      refuse('LOCK_FAILED', 'Não foi possível obter acesso exclusivo ao carrinho.');
    }
  }
  async function fetchQuote(cart) {
    let response;
    try {
      response = await fetcher(endpoint, {
        method: 'POST', credentials: 'omit', cache: 'no-store',
        headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(timeoutMs),
        body: JSON.stringify({ items: cart.items.map(({ product_id, color, quantity }) => ({ product_id, color, quantity })) }),
      });
    } catch { refuse('QUOTE_UNAVAILABLE', 'Cotação indisponível; nenhum item foi alterado.'); }
    if (!response.ok) {
      let reason;
      try {
        const body = await response.json();
        if (/^[A-Z_]+$/.test(body?.error?.code)) reason = body.error.code;
      } catch { /* Não reproduzir respostas ou diagnósticos arbitrários. */ }
      throw new CartStoreError('QUOTE_REJECTED', 'A API recusou a cotação. Revise disponibilidade e quantidades.', { status: response.status, reason });
    }
    let quote;
    try { quote = await response.json(); }
    catch { refuse('INVALID_QUOTE', 'Resposta da API não contém JSON válido.'); }
    const canonical = quoteState(quote, cart);
    return { cart: canonical, quote };
  }
  function find(cart, selector) {
    const clean = item(selector, { selector: true });
    const index = cart.items.findIndex((candidate) => lineKey(candidate) === lineKey(clean));
    if (index === -1) refuse('ITEM_NOT_FOUND', 'Item não encontrado no carrinho.');
    const stored = cart.items[index];
    if ((clean.sku && stored.sku && clean.sku !== stored.sku) ||
        (clean.size && stored.size && folded(clean.size) !== folded(stored.size))) {
      refuse('REFERENCE_MISMATCH', 'A seleção não corresponde ao item armazenado.');
    }
    return index;
  }
  async function quotedMutation(change, expected) {
    return locked(async () => {
      const before = raw();
      const candidate = change(read(before));
      const result = await fetchQuote(normalize(candidate));
      if (expected) {
        const official = result.cart.items.find((line) => line.product_id === expected.product_id &&
          (expected.color === null || folded(line.color) === folded(expected.color)));
        if (!official || (expected.sku && official.sku !== expected.sku) ||
            (expected.size && folded(official.size) !== folded(expected.size))) {
          refuse('REFERENCE_MISMATCH', 'SKU ou tamanho informado não corresponde ao produto oficial.');
        }
      }
      write(result.cart, before);
      return copy(result);
    });
  }

  return {
    getCart: () => copy(read()),
    add(value) {
      const clean = item(value);
      return quotedMutation((cart) => ({ ...cart, items: [...cart.items, clean] }), clean);
    },
    updateQuantity(selector, value) {
      const amount = quantity(value);
      return quotedMutation((cart) => {
        cart.items[find(cart, selector)].quantity = amount;
        return cart;
      });
    },
    remove(selector) {
      return locked(() => {
        const before = raw();
        const cart = read(before);
        cart.items.splice(find(cart, selector), 1);
        // Remoção funciona mesmo offline ou se outro item ficou esgotado.
        return { cart: write(cart, before), quote: null };
      });
    },
    clear() { return locked(() => ({ cart: write(empty(), raw()), quote: null })); },
    /** Approved 8.5 extension: conditional cleanup, never erase later edits. */
    removeConfirmed(snapshot) {
      const confirmed = new Map(normalize(snapshot).items.map(line => [lineKey(line), JSON.stringify(line)]));
      return locked(() => {
        const before = raw();
        const current = read(before);
        const remaining = current.items.filter(line => confirmed.get(lineKey(line)) !== JSON.stringify(line));
        return { cart: write({ version: 1, items: remaining }, before), quote: null, preserved: remaining.length > 0 };
      });
    },
    refresh() { return quotedMutation((cart) => cart); },
    subscribe(listener) {
      if (typeof listener !== 'function') refuse('INVALID_LISTENER', 'Observador inválido.');
      if (listeners.size === 0) events?.addEventListener('storage', storageEvent);
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
        if (listeners.size === 0) events?.removeEventListener('storage', storageEvent);
      };
    },
    dispose() {
      listeners.clear();
      events?.removeEventListener('storage', storageEvent);
    },
  };
}
