export const LOADING = Object.freeze({ status: 'loading', data: null });

/** Latest invocation wins even if a transport ignores cancellation. */
export function createResource() {
  let snapshot = LOADING;
  let version = 0;
  let controller;
  const listeners = new Set();
  const publish = value => { snapshot = value; listeners.forEach(listener => listener()); };
  return {
    getSnapshot: () => snapshot,
    subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener); },
    load(key, loader) {
      controller?.abort();
      controller = new AbortController();
      const active = controller;
      const current = ++version;
      publish({ key, status: 'loading', data: null });
      const done = Promise.resolve().then(() => {
        active.signal.throwIfAborted();
        return loader(active.signal);
      }).then(data => {
        if (current === version && !active.signal.aborted) publish({ key, status: 'success', data });
      }).catch(() => {
        if (current === version && !active.signal.aborted) publish({ key, status: 'error', data: null });
      });
      return { done, cancel() { if (current === version) { version++; active.abort(); } } };
    },
  };
}
