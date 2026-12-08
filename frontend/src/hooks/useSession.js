import { useSyncExternalStore } from 'react';
import { useRuntime } from '../contexts/RuntimeContext.jsx';

export function useSession() {
  const { session } = useRuntime();
  const state = useSyncExternalStore(session.subscribe, session.getSnapshot, session.getSnapshot);
  return { ...state, login: session.login, register: session.register, logout: session.logout };
}
