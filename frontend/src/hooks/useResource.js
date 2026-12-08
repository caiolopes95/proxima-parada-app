import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { createResource, LOADING } from '../services/resource.js';

export function useResource(key, loader) {
  const resource = useMemo(() => createResource(), []);
  const [attempt, setAttempt] = useState(0);
  const snapshot = useSyncExternalStore(resource.subscribe, resource.getSnapshot, () => LOADING);
  useEffect(() => {
    const operation = resource.load(key, loader);
    return operation.cancel;
  }, [resource, key, loader, attempt]);
  return { ...(snapshot.key === key ? snapshot : LOADING), retry: () => setAttempt(value => value + 1) };
}
