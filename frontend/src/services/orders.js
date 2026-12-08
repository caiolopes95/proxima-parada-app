import { validOrder, validPreview, CheckoutError } from '../checkout/model.js';
export function createOrdersService(session) {
  return {
    preview: async (body, signal) => validPreview(await session.request('checkout/preview', { method: 'POST', auth: true, body, signal })),
    confirm: async (body, key) => validOrder(await session.request('orders', { method: 'POST', auth: true, body, headers: { 'Idempotency-Key': key } })),
    async list(page = 1, signal) {
      const value = await session.request('orders', { auth: true, query: { page, page_size: 12 }, signal });
      if (!Array.isArray(value?.items) || !Number.isSafeInteger(value.total) || value.total < 0 || value.page !== page || value.page_size !== 12) throw new CheckoutError('INVALID_ORDER');
      value.items.forEach(validOrder); return value;
    },
    async detail(id, signal) {
      if (!/^[1-9]\d*$/.test(String(id)) || !Number.isSafeInteger(Number(id))) throw new CheckoutError('INVALID_ORDER');
      return validOrder(await session.request(`orders/${id}`, { auth: true, signal }));
    },
  };
}
