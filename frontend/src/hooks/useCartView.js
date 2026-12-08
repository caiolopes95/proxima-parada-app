import { useEffect, useSyncExternalStore } from 'react';
import { useRuntime } from '../contexts/RuntimeContext.jsx';

const unavailable = Object.freeze({ cart: null, quote: null, status: 'unavailable', error: { code: 'STORAGE_UNAVAILABLE' },
  operationError: null, message: '' });
const getUnavailable = () => unavailable;
const noop = () => () => {};
export function useCartView({ refresh = false } = {}) {
  const { cartView } = useRuntime();
  const state = useSyncExternalStore(cartView?.subscribe ?? noop, cartView?.getSnapshot ?? getUnavailable,
    cartView?.getSnapshot ?? getUnavailable);
  useEffect(() => {
    if (refresh && state.status === 'stale') void cartView.refresh().catch(() => {});
  }, [cartView, refresh, state.status]);
  return { ...state, view: cartView };
}
