import { useSyncExternalStore } from 'react';
import { useRuntime } from '../contexts/RuntimeContext.jsx';
const empty = Object.freeze({ status: 'anonymous', products: [], pending: null, error: null });
const snapshot = () => empty, subscribe = () => () => {};
export function useFavorites() {
  const { favorites } = useRuntime();
  const state = useSyncExternalStore(favorites?.subscribe || subscribe, favorites?.getSnapshot || snapshot, favorites?.getSnapshot || snapshot);
  return { ...state, actions: favorites };
}
