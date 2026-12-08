import { cartFingerprint, pricesChanged } from './presentation.js';

/** UI state over the existing store. Quotes never enter Storage. */
export function createCartView(adapter) {
  const listeners = new Set();
  let active = null;
  let previousQuote = null;
  let disposed = false;
  const initial = adapter.getSnapshot();
  let snapshot = { ...initial, quote: null, status: initial.error ? 'unavailable' : initial.cart.items.length ? 'stale' : 'empty',
    operationError: null, message: '' };
  const publish = value => { snapshot = value; listeners.forEach(listener => listener()); };
  const unsubscribe = adapter.subscribe(() => {
    const current = adapter.getSnapshot();
    if (cartFingerprint(current.cart) === cartFingerprint(snapshot.cart) && current.error?.code === snapshot.error?.code) return;
    publish({ ...current, quote: null, operationError: null, message: '',
      status: current.error ? 'unavailable' : active ? 'loading' : current.cart.items.length ? 'stale' : 'empty' });
  });
  function execute(method, ...args) {
    if (disposed) return Promise.reject({ code: 'CART_UNAVAILABLE' });
    if (active) return method === 'refresh' ? active : Promise.reject({ code: 'CART_BUSY' });
    publish({ ...snapshot, quote: null, status: 'loading', operationError: null, message: '' });
    active = Promise.resolve().then(() => adapter.store[method](...args)).then(result => {
      if (disposed) { active = null; return result; }
      const current = adapter.getSnapshot();
      if (current.error || cartFingerprint(result.cart) !== cartFingerprint(current.cart)) throw { code: 'CART_CHANGED' };
      const changed = pricesChanged(previousQuote, result.quote);
      if (result.quote) previousQuote = result.quote;
      // Subscribers may request a quote as soon as removal publishes "stale".
      // Release this operation before notifying them; otherwise refresh joins removal.
      active = null;
      publish({ ...current, quote: result.quote,
        status: !current.cart.items.length ? 'empty' : result.quote ? 'ready' : 'stale', operationError: null,
        message: changed ? 'Os preços foram atualizados. Confira a cotação atual antes de continuar.' :
          method === 'add' ? 'Produto adicionado ao carrinho.' : method === 'remove' ? 'Item removido do carrinho.' :
            method === 'updateQuantity' ? 'Quantidade atualizada.' : '' });
      return result;
    }).catch(error => {
      active = null;
      if (!disposed) publish({ ...adapter.getSnapshot(), quote: null, status: 'error', message: '',
        operationError: { code: error?.code, reason: error?.reason } });
      // Never propagate arbitrary transport messages to UI/logs.
      throw { code: error?.code, reason: error?.reason };
    });
    return active;
  }
  return {
    getSnapshot: () => snapshot,
    subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener); },
    refresh: () => execute('refresh'), add: item => execute('add', item),
    updateQuantity: (selector, quantity) => execute('updateQuantity', selector, quantity),
    remove: selector => execute('remove', selector),
    dispose() { disposed = true; unsubscribe(); listeners.clear(); previousQuote = null; },
  };
}
