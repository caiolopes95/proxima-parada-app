import { ApiError } from './http.js';
import { PAGE_SIZE, validateQuery } from '../catalog/query.js';

export async function loadProductPage(catalog, id, signal) {
  try { return { product: await catalog.product(id, signal), notFound: false }; }
  catch (error) {
    if (error.code === 'INVALID_PRODUCT_ID') return { product: null, invalidId: true };
    if (error.status === 404) return { product: null, notFound: true };
    throw error;
  }
}

function productPage(value, page, pageSize) {
  if (!Array.isArray(value?.items) || !Number.isSafeInteger(value.total) || value.total < 0 ||
      value.page !== page || value.page_size !== pageSize || value.items.length > pageSize ||
      value.items.some(item => !Number.isSafeInteger(item.id) || !item.category ||
        typeof item.name !== 'string' || typeof item.price !== 'string' ||
        !/^\d+(\.\d{1,2})?$/.test(item.price) || !Number.isSafeInteger(item.stock) || item.stock < 0 ||
        typeof item.size !== 'string')) throw new ApiError('INVALID_CATALOG_RESPONSE');
  return value;
}

export function sampleProducts(products, count = 4, random = Math.random) {
  const copy = [...products];
  for (let index = copy.length - 1; index > 0; index--) {
    const other = Math.floor(random() * (index + 1));
    [copy[index], copy[other]] = [copy[other], copy[index]];
  }
  return copy.slice(0, count);
}

export function createCatalogService(request) {
  async function page(query, pageSize, signal) {
    const clean = validateQuery(query);
    const value = await request('products', { query: { ...clean, page_size: pageSize }, signal });
    return productPage(value, clean.page, pageSize);
  }
  async function allProducts(categoryId, signal) {
    const products = [];
    let index = 1;
    let total;
    do {
      signal?.throwIfAborted();
      const result = await page({ category_id: categoryId, page: index }, 100, signal);
      if (total !== undefined && result.total !== total) throw new ApiError('CATALOG_CHANGED');
      total = result.total;
      products.push(...result.items);
      if (!result.items.length && products.length < total) throw new ApiError('CATALOG_CHANGED');
      index++;
    } while (products.length < total);
    if (products.length !== total || new Set(products.map(item => item.id)).size !== total) {
      throw new ApiError('CATALOG_CHANGED');
    }
    return products;
  }
  return {
    async brands(signal, categoryId) {
      // The existing brands endpoint is global. Category options must consider
      // every product page, independently of search, price and selected brands.
      const values = categoryId ? (await allProducts(categoryId, signal)).map(product => product.brand) :
        await request('brands', { signal });
      if (!Array.isArray(values) || values.some(v => typeof v !== 'string' || !v.trim() || v.length > 100) ||
        (!categoryId && new Set(values.map(v => v.toLowerCase())).size !== values.length)) throw new ApiError('INVALID_CATALOG_RESPONSE');
      return categoryId ? [...new Map(values.map(value => [value.toLowerCase(), value])).values()]
        .sort((a, b) => a.localeCompare(b, 'pt-BR')) : values;
    },
    async product(id, signal) {
      if (!/^[1-9]\d*$/.test(String(id)) || !Number.isSafeInteger(Number(id))) throw new ApiError('INVALID_PRODUCT_ID');
      const value = await request(`products/${id}`, { signal });
      productPage({ items: [value], total: 1, page: 1, page_size: 1 }, 1, 1);
      if (value.id !== Number(id) || typeof value.description !== 'string' || !Array.isArray(value.colors) ||
          !value.colors.length || value.colors.some(color => typeof color !== 'string' || !color.trim())) {
        throw new ApiError('INVALID_CATALOG_RESPONSE');
      }
      return value;
    },
    async categories(signal) {
      const value = await request('categories', { signal });
      if (!Array.isArray(value) || value.some(item => !Number.isSafeInteger(item.id) ||
          typeof item.name !== 'string') || new Set(value.map(item => item.id)).size !== value.length) {
        throw new ApiError('INVALID_CATALOG_RESPONSE');
      }
      return value;
    },
    products: (query, signal) => page(query, PAGE_SIZE, signal),
    async sizes(categoryId, signal) {
      const products = await allProducts(categoryId, signal);
      return [...new Set(products.map(item => item.size))].sort((a, b) => a.localeCompare(b, 'pt-BR'));
    },
    async featured(signal) {
      const products = await allProducts(undefined, signal);
      return sampleProducts(products.filter(product => product.stock > 0));
    },
  };
}
