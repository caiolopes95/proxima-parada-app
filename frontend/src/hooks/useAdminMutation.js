import { useMemo, useSyncExternalStore } from 'react';
import { createAdminMutation } from '../admin/mutation.js';
export function useAdminMutation() {
  const mutation = useMemo(createAdminMutation, []);
  const state = useSyncExternalStore(mutation.subscribe, mutation.getSnapshot, mutation.getSnapshot);
  return { ...state, run: mutation.run };
}
