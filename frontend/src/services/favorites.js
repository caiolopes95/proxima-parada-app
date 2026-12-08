import { ApiError } from './http.js';

/** Memória vinculada ao usuário; PostgreSQL é a única fonte persistente. */
export function createFavorites(session) {
  let owner = null, epoch = 0, disposed = false, loader = null, operation = null;
  let state = Object.freeze({ status: 'anonymous', products: [], pending: null, error: null });
  const listeners = new Set(), controllers = new Set();
  const publish = patch => { state = Object.freeze({ ...state, ...patch }); listeners.forEach(fn => fn()); };
  const current = (id, version) => !disposed && owner === id && epoch === version;
  const message = 'Não foi possível atualizar os favoritos. Tente novamente.';

  async function load() {
    if (!owner || disposed) return;
    loader?.abort();
    const controller = new AbortController(); loader = controller; controllers.add(controller);
    const id = owner, version = epoch;
    publish({ status: 'loading', error: null });
    try {
      const products = await session.request('favorites', { auth: true, signal: controller.signal });
      if (!Array.isArray(products) || products.some(p => !Number.isSafeInteger(p.id) || typeof p.name !== 'string' ||
          typeof p.price !== 'string' || typeof p.brand !== 'string') || new Set(products.map(p => p.id)).size !== products.length) {
        throw new ApiError('INVALID_FAVORITES_RESPONSE');
      }
      if (current(id, version) && !controller.signal.aborted) publish({ status: 'ready', products, error: null });
    } catch (error) {
      if (current(id, version) && !controller.signal.aborted) { publish({ status: 'error', error: { message } }); throw error; }
    } finally { controllers.delete(controller); if (loader === controller) loader = null; }
  }

  function sync() {
    const sessionState = session.getSnapshot();
    const id = sessionState.status === 'authenticated' ? sessionState.user.id : null;
    if (id === owner) return;
    epoch++; owner = id; controllers.forEach(c => c.abort()); controllers.clear(); loader = null; operation = null;
    publish({ status: id ? 'loading' : 'anonymous', products: [], pending: null, error: null });
    if (id) void load().catch(() => {});
  }
  const unsubscribe = session.subscribe(sync); sync();

  function toggle(productId) {
    if (operation) return operation;
    if (!owner || disposed || state.status !== 'ready') return Promise.reject(new ApiError('FAVORITES_NOT_READY'));
    const id = owner, version = epoch, selected = state.products.some(p => p.id === productId);
    const controller = new AbortController(); controllers.add(controller);
    publish({ pending: productId, error: null });
    const work = Promise.resolve().then(async () => {
      try {
        await session.request(`favorites/${productId}`, { method: selected ? 'DELETE' : 'PUT', auth: true, csrf: true, signal: controller.signal });
        if (current(id, version)) await load();
      } catch (error) {
        if (current(id, version) && !controller.signal.aborted) publish({ status: 'error', error: { id: productId, message } });
        throw error;
      } finally {
        controllers.delete(controller);
        if (operation === work) operation = null;
        if (current(id, version)) publish({ pending: null });
      }
    });
    operation = work; return work;
  }
  return { getSnapshot: () => state, subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); }, toggle,
    refresh() { return operation || (loader ? Promise.resolve() : load()); },
    dispose() { disposed = true; epoch++; unsubscribe(); controllers.forEach(c => c.abort()); controllers.clear(); listeners.clear(); } };
}
