/** Single-flight writes; uncertain results must be consulted before another intentional attempt. */
export function createAdminMutation() {
  let running = false, state = { busy: false, error: null, uncertain: false };
  const listeners = new Set();
  const publish = value => { state = value; listeners.forEach(listener => listener()); };
  return {
    getSnapshot: () => state,
    subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener); },
    async run(operation) {
      if (running || state.uncertain) return null;
      running = true; publish({ busy: true, error: null, uncertain: false });
      try { const result = await operation(); publish({ busy: false, error: null, uncertain: false }); return result; }
      catch (error) { publish({ busy: false, error, uncertain: !error.status || error.status >= 500 }); return null; }
      finally { running = false; }
    },
  };
}
