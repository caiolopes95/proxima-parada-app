import { useEffect, useMemo, useSyncExternalStore } from 'react';
import { useRuntime } from '../contexts/RuntimeContext.jsx';
import { useSession } from './useSession.js';
const unavailable = Object.freeze({ status: 'blocked', error: { code: 'CHECKOUT_STORAGE' } });
const getUnavailable = () => unavailable;
const noop = () => () => {};
export function useCheckout() {
  const runtime = useRuntime(), { user } = useSession();
  const manager = useMemo(() => runtime.checkoutFor(user.id), [runtime, user.id]);
  const state = useSyncExternalStore(manager?.subscribe ?? noop, manager?.getSnapshot ?? getUnavailable, manager?.getSnapshot ?? getUnavailable);
  useEffect(() => { manager?.restore(); }, [manager]);
  return { ...state, manager };
}
