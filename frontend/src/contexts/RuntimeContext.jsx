import { createContext, useContext, useEffect } from 'react';

const RuntimeContext = createContext(null);

export function RuntimeProvider({ runtime, children }) {
  useEffect(() => { void runtime.session.start(); }, [runtime]);
  return <RuntimeContext.Provider value={runtime}>{children}</RuntimeContext.Provider>;
}

export function useRuntime() {
  const runtime = useContext(RuntimeContext);
  if (!runtime) throw new Error('RuntimeProvider ausente.');
  return runtime;
}
