import { useCallback } from 'react';
import { useRuntime } from '../contexts/RuntimeContext.jsx';
import { useResource } from '../hooks/useResource.js';
import { SORT_OPTIONS, changeQuery, PAGE_SIZE } from '../catalog/query.js';
import { CatalogFilters } from '../components/CatalogFilters.jsx';
import { ProductGrid } from '../components/ProductGrid.jsx';
import { Pagination } from '../components/Pagination.jsx';
import { AsyncState } from '../components/AsyncState.jsx';

export function CatalogPage({ query, categories, navigate }) {
  const { catalog } = useRuntime();
  const loadProducts = useCallback(signal => catalog.products(query, signal), [catalog, query]);
  const loadSizes = useCallback(signal => catalog.sizes(query.category_id, signal), [catalog, query.category_id]);
  const loadBrands = useCallback(signal => catalog.brands(signal, query.category_id), [catalog, query.category_id]);
  const brands = useResource(`catalog-brands:${query.category_id || 'all'}`, loadBrands);
  const products = useResource(JSON.stringify(query), loadProducts);
  const sizes = useResource(`sizes:${query.category_id || 'all'}`, loadSizes);
  const category = (categories.data || []).find(item => String(item.id) === query.category_id);
  const title = query.q ? `Resultados para “${query.q}”` : category?.name || 'Todos os produtos';
  return <div className="container catalog-page">
    <nav className="breadcrumbs" aria-label="Caminho de navegação"><a href="#/">Início</a><span aria-hidden="true">›</span><span>{category?.name || 'Catálogo'}</span></nav>
    {categories.status === 'error' && <AsyncState resource={categories} label="categorias" />}
    <div className="catalog-layout">
      <CatalogFilters key={`${query.category_id || ''}:${query.price_min || ''}:${query.price_max || ''}:${query.size || ''}`}
        query={query} categories={categories} sizes={sizes} brands={brands} navigate={navigate} />
      <section className="catalog-results" aria-labelledby="catalog-title" aria-busy={products.status === 'loading'}>
        <div className="catalog-heading"><div><span className="eyebrow">PRONTOS PARA NOVOS CAMINHOS</span>
          <h1 id="catalog-title">{title}</h1>{products.status === 'success' && <p className="results-total" role="status">
            {products.data.total} {products.data.total === 1 ? 'produto encontrado' : 'produtos encontrados'}</p>}</div>
          <label className="sort-label">Ordenar por<select value={query.sort} onChange={event => navigate(changeQuery(query, { sort: event.target.value }))}>
            {SORT_OPTIONS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
        </div>
        {products.status !== 'success' ? <AsyncState resource={products} /> : <>
          {products.data.items.length ? <><p className="showing-count">Exibindo {(query.page - 1) * PAGE_SIZE + 1}–{(query.page - 1) * PAGE_SIZE + products.data.items.length} de {products.data.total}</p>
            <ProductGrid products={products.data.items} /></> : <div className="empty-state"><span className="empty-symbol" aria-hidden="true">⌕</span>
            <h2>{products.data.total ? 'Não há produtos nesta página.' : 'Nenhum produto encontrado.'}</h2>
            <p>{products.data.total ? 'Volte à primeira página para continuar explorando.' : 'Experimente outro termo ou ajuste os filtros.'}</p>
            <a className="button button-outline" href={changeQuery(query, products.data.total ? { page: 1 } :
              { price_min: undefined, price_max: undefined, size: undefined, brand: undefined, q: undefined, category_id: undefined })}>
              {products.data.total ? 'Voltar à primeira página' : 'Limpar busca e filtros'}</a>
          </div>}
          <Pagination total={products.data.total} query={query} />
        </>}
      </section>
    </div>
  </div>;
}
