import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';

test('store components render backend data, accessible controls, navigation and service states', async () => {
  const server = await createServer({ server: { middlewareMode: true, watch: null, ws: false, hmr: false }, appType: 'custom' });
  try {
    const load = async (path, name) => (await server.ssrLoadModule(`/src/${path}.jsx`))[name];
    const ProductCard = await load('components/ProductCard', 'ProductCard');
    const ProductGrid = await load('components/ProductGrid', 'ProductGrid');
    const Pagination = await load('components/Pagination', 'Pagination');
    const CatalogFilters = await load('components/CatalogFilters', 'CatalogFilters');
    const StoreLayout = await load('components/StoreLayout', 'StoreLayout');
    const AsyncState = await load('components/AsyncState', 'AsyncState');
    const CategoryTiles = await load('components/CategoryTiles', 'CategoryTiles');
    const Icon = await load('components/Icon', 'Icon');
    const RuntimeProvider = await load('contexts/RuntimeContext', 'RuntimeProvider');
    const anonymous = Object.freeze({ status: 'anonymous', user: null });
    const product = { id: 77, name: '<Produto do backend>', category: { id: 72, name: 'Categoria da API' },
      price: '123.45', stock: 2, size: 'Tamanho da API', image_url: 'https://untrusted.test/image' };
    const render = (component, props = {}, children) => renderToStaticMarkup(createElement(RuntimeProvider,
      { runtime: { session: { getSnapshot: () => anonymous, subscribe: () => () => {} } } }, createElement(component, props, children)));
    const card = render(ProductCard, { product, linkToCatalog: true });
    assert.match(card, /&lt;Produto do backend&gt;/); assert.match(card, /123,45/);
    assert.match(card, /Tamanho da API/); assert.match(card, /Últimas unidades!/);
    assert.match(card, /#\/produto\/77/); assert.match(card, /src="\/product-placeholder.svg"/);
    assert.doesNotMatch(card, /untrusted\.test|Favoritos|avaliações|Adicionar ao carrinho/);
    const unavailable = render(ProductCard, { product: { ...product, stock: 0 } });
    assert.match(unavailable, /sold-out/); assert.match(unavailable, /Produto esgotado/);
    assert.match(render(ProductGrid, { products: [product] }), /product-grid/);
    assert.match(render(ProductGrid, { products: [product], featured: true }), /featured-grid/);
    const query = { category_id: '72', q: 'literal &', sort: 'price_desc', page: 2 };
    const pages = render(Pagination, { total: 36, query });
    assert.match(pages, /aria-current="page"/); assert.match(pages, /q=literal\+/); assert.match(pages, /page=3/);
    assert.equal(render(Pagination, { total: 0, query }), '');
    assert.match(render(Pagination, { total: 1, query: { ...query, page: 1 } }), /aria-disabled="true"/);
    const categories = { status: 'success', data: [{ id: 72, name: 'Categoria da API' }] };
    const filters = render(CatalogFilters, { query, categories, sizes: { status: 'success', data: ['Grande', 'Único'] }, navigate() {} });
    assert.match(filters, /value="72"/); assert.match(filters, /value="Grande"/); assert.match(filters, /name="price_min"/);
    assert.match(filters, /Aplicar filtros/); assert.doesNotMatch(filters, /type="checkbox"/);
    assert.match(render(CatalogFilters, { query: { ...query, size: 'Antigo' }, categories,
      sizes: { status: 'error', data: null }, navigate() {} }), /Antigo/);
    assert.match(render(CatalogFilters, { query, categories, sizes: { status: 'loading' }, navigate() {} }), /Carregando todos/);
    assert.match(render(CategoryTiles, { categories: categories.data }), /category_id=72/);
    const layout = render(StoreLayout, { categories, query, navigate() {} }, 'Content');
    assert.match(layout, /role="search"/); assert.match(layout, /name="q"/); assert.match(layout, /aria-current="page"/);
    assert.match(layout, /Frete gratuito, sem valor mínimo/); assert.match(layout, /Content/);
    assert.doesNotMatch(layout, /12x|marcas|Favoritos/);
    assert.match(render(StoreLayout, { categories: { status: 'error' }, navigate() {} }), /Categorias indisponíveis/);
    assert.match(render(AsyncState, { resource: { status: 'error' } }), /role="alert"/);
    assert.match(render(AsyncState, { resource: { status: 'loading' } }), /role="status"/);
    assert.match(render(Icon, { name: 'unknown' }), /aria-hidden="true"/);
  } finally { await server.close(); }
});
