/** Cache snapshots for useSyncExternalStore: cartStore.getCart returns fresh copies. */
export function createReactCart(store) {
  const listeners = new Set();
  let unsubscribe;
  let snapshot;
  const read = () => {
    try { return { cart: store.getCart(), error: null }; }
    catch (error) { return { cart: null, error: { code: error.code || 'CART_UNAVAILABLE' } }; }
  };
  const update = value => {
    snapshot = value;
    listeners.forEach(listener => listener());
  };
  snapshot = read();
  return {
    store,
    getSnapshot: () => snapshot,
    subscribe(listener) {
      listeners.add(listener);
      if (!unsubscribe) {
        unsubscribe = store.subscribe(update);
        // Cover writes between render and subscription, including StrictMode remount.
        update(read());
      }
      return () => {
        listeners.delete(listener);
        if (!listeners.size) { unsubscribe?.(); unsubscribe = null; }
      };
    },
    dispose() { unsubscribe?.(); unsubscribe = null; listeners.clear(); store.dispose(); },
  };
}
