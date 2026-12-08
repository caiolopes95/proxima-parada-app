/** Independent detail reads allow recovery when quote rejects the whole cart. */
export async function cartMetadata(catalog, items, signal) {
  const ids = [...new Set(items.map(item => item.product_id))];
  return Object.fromEntries(await Promise.all(ids.map(async id => {
    try { return [id, { product: await catalog.product(id, signal), unavailable: false }]; }
    catch (error) {
      signal?.throwIfAborted();
      return [id, { product: null, unavailable: error?.status === 404 }];
    }
  })));
}
