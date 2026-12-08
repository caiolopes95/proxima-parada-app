import { CheckoutError, checkoutBody } from './model.js';
export function createJournal(userId, storage) {
  const key = `proxima-parada.checkout.v1.${userId}`;
  const fail = () => { throw new CheckoutError('CHECKOUT_STORAGE'); };
  try { storage ??= globalThis.localStorage; } catch { storage = null; }
  return {
    read() {
      try {
        const raw = storage.getItem(key); if (!raw) return null;
        const entry = JSON.parse(raw);
        if (Object.keys(entry).some(key => !['version', 'userId', 'key', 'body', 'baseline', 'status', 'orderId', 'cleanup'].includes(key)) ||
          entry.version !== 1 || entry.userId !== userId || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(entry.key) ||
          !['pending', 'confirmed', 'rejected'].includes(entry.status) || !entry.baseline?.items ||
          Object.keys(entry.baseline).some(key => !['version', 'items'].includes(key)) || entry.baseline.version !== 1 ||
          entry.baseline.items.some(item => Object.keys(item).some(key => !['product_id', 'sku', 'color', 'size', 'quantity'].includes(key))) ||
          (entry.cleanup !== undefined && !['claimed', 'manual', 'preserved', 'done'].includes(entry.cleanup))) fail();
        const body = checkoutBody(entry.baseline, entry.body.address_id, entry.body.payment_method);
        if (JSON.stringify(body) !== JSON.stringify(entry.body)) fail();
        if (entry.status === 'confirmed' && (!Number.isSafeInteger(entry.orderId) || entry.orderId < 1)) fail();
        return entry;
      } catch { return fail(); }
    },
    write(entry) { try { storage.setItem(key, JSON.stringify(entry)); } catch { fail(); } },
    remove() { try { storage.removeItem(key); } catch { fail(); } },
  };
}
