import { AdminError, validAdminProduct } from '../admin/model.js';
import { validOrder } from '../checkout/model.js';

export async function loadAdminResource(loader, signal) {
  try { return { allowed: true, value: await loader(signal) }; }
  catch (error) { if (error.status === 403) return { allowed: false }; throw error; }
}

export function createAdminService(session) {
  const identifier = value => {
    if (!/^[1-9]\d*$/.test(String(value)) || !Number.isSafeInteger(Number(value))) throw new AdminError('ADMIN_RESPONSE');
    return String(value);
  };
  const allowed = () => {
    const state = session.getSnapshot();
    if (state.status !== 'authenticated' || state.user?.role !== 'ADMIN') throw Object.assign(new AdminError('ADMIN_FORBIDDEN'), { status: 403 });
  };
  async function request(path, options = {}) {
    allowed(); return session.request(`admin/${path}`, { ...options, auth: true });
  }
  async function page(kind, number, pageSize, signal) {
    if (!Number.isInteger(number) || number < 1 || number > 2147483647) throw new AdminError('ADMIN_RESPONSE');
    const value = await request(kind, { query: { page: number, page_size: pageSize }, signal });
    if (!Array.isArray(value?.items) || !Number.isSafeInteger(value.total) || value.total < 0 || value.page !== number ||
      value.page_size !== pageSize || value.items.length > pageSize) throw new AdminError('ADMIN_RESPONSE');
    value.items.forEach(kind === 'products' ? validAdminProduct : validOrder); return value;
  }
  return {
    products: (number = 1, signal) => page('products', number, 12, signal),
    orders: (number = 1, signal) => page('orders', number, 12, signal),
    async findProduct(id, signal) {
      identifier(id); let number = 1, seen = 0, total;
      do {
        signal?.throwIfAborted(); const result = await page('products', number++, 100, signal);
        if (total !== undefined && result.total !== total) throw new AdminError('ADMIN_CHANGED');
        total = result.total;
        const product = result.items.find(item => item.id === Number(id)); if (product) return product;
        seen += result.items.length;
        if (!result.items.length && seen < total) throw new AdminError('ADMIN_CHANGED');
      } while (seen < total);
      return null;
    },
    async create(body) { return validAdminProduct(await request('products', { method: 'POST', body })); },
    async update(id, body) { return validAdminProduct(await request(`products/${identifier(id)}`, { method: 'PATCH', body })); },
    async stock(id, body) { return validAdminProduct(await request(`products/${identifier(id)}/stock`, { method: 'PATCH', body })); },
    async order(id, signal) { return validOrder(await request(`orders/${identifier(id)}`, { signal })); },
  };
}
