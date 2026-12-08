import { useSyncExternalStore } from 'react';
import { useRuntime } from '../contexts/RuntimeContext.jsx';

const unavailable = Object.freeze({ cart: null, error: { code: 'CART_UNAVAILABLE' } });
const noopSubscribe = () => () => {};
const getUnavailable = () => unavailable;

export function useCart() {
  const { cart } = useRuntime();
  const state = useSyncExternalStore(cart?.subscribe ?? noopSubscribe,
    cart?.getSnapshot ?? getUnavailable, cart?.getSnapshot ?? getUnavailable);
  return { ...state, actions: cart?.store ?? null };
}
