import { useCallback } from 'react';
import { useResource } from './useResource.js';
import { loadAdminResource } from '../services/admin.js';

/** Keep the foundation's generic error sanitization; handle 403 before it discards transport metadata. */
export function useAdminResource(key, loader) {
  const guarded = useCallback(signal => loadAdminResource(loader, signal), [loader]);
  const resource = useResource(key, guarded);
  if (resource.status !== 'success') return resource;
  return resource.data.allowed ? { ...resource, data: resource.data.value } : { ...resource, status: 'forbidden', data: null };
}
