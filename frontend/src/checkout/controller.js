import { checkoutBody, CheckoutError, previewSignature, orderMatchesBody } from './model.js';
import { createJournal } from './journal.js';
import { cartFingerprint } from '../cart/presentation.js';

export function createCheckout({ userId, session, orders, cart, storage, locks = globalThis.navigator?.locks,
  uuid = () => crypto.randomUUID() }) {
  const journal = createJournal(userId, storage);
  const listeners = new Set(); let busy = null, disposed = false, attempt = null;
  let state = { status: 'idle', preview: null, body: null, baseline: null, error: null, order: null, cleanup: null };
  const publish = patch => { state = { ...state, ...patch }; if (!disposed) listeners.forEach(listener => listener()); };
  const ensureOwner = () => { if (session.getSnapshot().user?.id !== userId || session.getSnapshot().status !== 'authenticated') throw new CheckoutError('SESSION_CHANGED'); };
  const sameAttempt = entry => entry && attempt && entry.key === attempt.key &&
    JSON.stringify(entry.body) === JSON.stringify(attempt.body) && JSON.stringify(entry.baseline) === JSON.stringify(attempt.baseline);
  const changedAttempt = () => {
    const error = new CheckoutError('ATTEMPT_CHANGED'); publish({ status: 'blocked', error }); throw error;
  };
  const sharedAttempt = () => { const entry = journal.read(); if (!sameAttempt(entry)) changedAttempt(); return entry; };
  const exclusive = async operation => {
    if (!locks?.request) throw new CheckoutError('CHECKOUT_LOCKS');
    return locks.request(`proxima-parada.checkout.v1.${userId}`, { mode: 'exclusive', ifAvailable: true }, lock => {
      if (!lock) throw new CheckoutError('CHECKOUT_BUSY'); return operation();
    });
  };
  const execute = operation => {
    if (busy) return busy;
    busy = Promise.resolve().then(operation).catch(error => {
      const failure = error.code === 'CHECKOUT_STORAGE' && attempt ? new CheckoutError('CHECKOUT_STORAGE_AFTER_SEND') : error;
      publish({ ...(state.status === 'sending' ? { status: 'pending' } : {}), error: failure }); throw failure;
    }).finally(() => { busy = null; });
    return busy;
  };
  async function showConfirmed(entry, order) {
    ensureOwner();
    if (!orderMatchesBody(order, entry.body)) throw new CheckoutError('INVALID_ORDER');
    let cleanup = entry.cleanup;
    if (!cleanup) {
      // Claim before touching cart. A crash may leave items, but can never delete a later addition on replay.
      entry = { ...entry, status: 'confirmed', orderId: order.id, cleanup: 'claimed' }; journal.write(entry);
      try {
        if (typeof cart.store.removeConfirmed !== 'function') cleanup = 'manual';
        else { const result = await cart.store.removeConfirmed(entry.baseline); cleanup = result.preserved ? 'preserved' : 'done'; }
      } catch { cleanup = 'manual'; }
      try { journal.write({ ...entry, cleanup }); }
      catch {
        // The receipt/claim is already durable. Never repeat cleanup after a later write fails.
        publish({ status: 'confirmed', order, orderId: order.id, cleanup: 'claimed', error: new CheckoutError('CHECKOUT_STORAGE_AFTER_SEND') });
        return order;
      }
    }
    publish({ status: 'confirmed', order, orderId: order.id, cleanup, error: null });
    return order;
  }
  function submit(recovery) { return execute(() => exclusive(async () => {
      ensureOwner(); let entry = journal.read();
      if (recovery) {
        if (attempt?.status === 'rejected') throw new CheckoutError('REVIEW_REQUIRED');
        entry = sharedAttempt();
        if (entry.status === 'rejected') throw new CheckoutError('REVIEW_REQUIRED');
        if (entry.status === 'confirmed') return showConfirmed(entry, await orders.detail(entry.orderId));
      } else {
        if (attempt || entry) changedAttempt();
        if (state.status !== 'review' || !state.preview || !state.body) throw new CheckoutError('REVIEW_REQUIRED');
        if (cartFingerprint(cart.store.getCart()) !== cartFingerprint(state.baseline)) throw new CheckoutError('CART_CHANGED');
        const fresh = await orders.preview(state.body); ensureOwner();
        if (cartFingerprint(cart.store.getCart()) !== cartFingerprint(state.baseline)) throw new CheckoutError('CART_CHANGED');
        if (previewSignature(fresh) !== previewSignature(state.preview)) {
          publish({ preview: fresh }); throw new CheckoutError('PREVIEW_CHANGED');
        }
        entry = { version: 1, userId, key: uuid(), body: structuredClone(state.body), baseline: structuredClone(state.baseline), status: 'pending' };
        journal.write(entry); // Never send unless the key and exact payload are durable first.
        attempt = structuredClone(entry);
      }
      publish({ status: 'sending', error: null });
      try {
        const order = await orders.confirm(entry.body, entry.key); ensureOwner();
        return await showConfirmed(entry, order);
      } catch (error) {
        const definitive = [404, 409, 422].includes(error.status) && error.reason !== 'IDEMPOTENCY_KEY_REUSED';
        // Publish before persistence: a denied/quota-full Storage cannot strand the UI in sending.
        publish({ status: definitive ? 'rejected' : 'pending', error });
        if (definitive) { attempt = { ...attempt, status: 'rejected' }; journal.write({ ...entry, status: 'rejected' }); }
        throw error;
      }
    })); }
  return {
    getSnapshot: () => state,
    subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener); },
    restore() {
      try {
        const entry = journal.read();
        if (attempt && !sameAttempt(entry)) changedAttempt();
        if (entry) {
          attempt ??= structuredClone(entry);
          publish({ status: attempt.status === 'rejected' ? 'rejected' : entry.status, orderId: entry.orderId, cleanup: entry.cleanup || null });
        }
      } catch (error) { publish({ status: 'blocked', error: error.code === 'CHECKOUT_STORAGE' && attempt ? new CheckoutError('CHECKOUT_STORAGE_AFTER_SEND') : error }); }
    },
    review(addressId, payment) { return execute(async () => {
      ensureOwner(); const existing = journal.read();
      if (attempt && !sameAttempt(existing)) changedAttempt();
      if (existing) {
        attempt ??= structuredClone(existing);
        publish({ status: existing.status, orderId: existing.orderId, cleanup: existing.cleanup || null });
        throw new CheckoutError('UNKNOWN_RESULT');
      }
      const result = await cart.store.refresh(); ensureOwner();
      const baseline = structuredClone(result.cart), body = checkoutBody(baseline, addressId, payment);
      const preview = await orders.preview(body); ensureOwner();
      if (cartFingerprint(cart.store.getCart()) !== cartFingerprint(baseline)) throw new CheckoutError('CART_CHANGED');
      publish({ status: 'review', baseline, body, preview, error: null }); return preview;
    }); },
    confirm: () => submit(false),
    recover: () => submit(true),
    startFromCart() { return execute(() => exclusive(async () => {
      ensureOwner();
      const entry = journal.read();
      if (attempt && !sameAttempt(entry)) changedAttempt();
      // A new, explicit cart action may retire only a fully completed receipt.
      // Unknown submissions and unconfirmed cleanup must keep their recovery data.
      if (entry?.status !== 'confirmed' || entry.cleanup !== 'done' || !cart.store.getCart().items.length) return false;
      journal.remove(); attempt = null;
      publish({ status: 'idle', preview: null, body: null, baseline: null, error: null, order: null, orderId: null, cleanup: null });
      return true;
    })); },
    reset() { return execute(() => exclusive(async () => {
      ensureOwner(); let entry = journal.read();
      if (attempt || entry) { if (!sameAttempt(entry)) changedAttempt(); }
      if (attempt?.status === 'rejected' && entry.status === 'pending') {
        entry = { ...entry, status: 'rejected' }; journal.write(entry);
      }
      if (entry && !['rejected', 'confirmed'].includes(entry.status)) throw new CheckoutError('UNKNOWN_RESULT');
      journal.remove(); attempt = null;
      publish({ status: 'idle', preview: null, body: null, baseline: null, error: null, order: null, orderId: null, cleanup: null });
    })); },
    dispose() { disposed = true; listeners.clear(); },
  };
}
