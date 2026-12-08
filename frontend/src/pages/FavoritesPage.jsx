import { useEffect } from 'react';
import { useFavorites } from '../hooks/useFavorites.js';
import { ProductGrid } from '../components/ProductGrid.jsx';
import { Icon } from '../components/Icon.jsx';
import { catalogHref } from '../catalog/query.js';

export function FavoritesPage() {
  const state = useFavorites();
  useEffect(() => { void state.actions?.refresh().catch(() => {}); }, [state.actions]);
  return <div className="container favorites-page">
    <nav className="breadcrumbs" aria-label="Caminho de navegação"><a href="#/">Início</a><span>›</span><span>Produtos favoritos</span></nav>
    <div className="section-heading"><div><h1>Produtos favoritos</h1><p>Seus produtos preferidos, reunidos em um só lugar.</p>
      {state.status === 'ready' && <p className="results-total" role="status">{state.products.length} {state.products.length === 1 ? 'produto favorito' : 'produtos favoritos'}</p>}</div></div>
    {state.status === 'loading' && <p className="async-state" role="status">Carregando favoritos…</p>}
    {state.error?.id && <div className="form-error" role="alert"><p>{state.error.message}</p><button className="text-button" type="button"
      onClick={() => { void state.actions.refresh().catch(() => {}); }}>Tentar novamente</button></div>}
    {state.products.length > 0 ? <ProductGrid products={state.products} /> : state.status === 'ready' &&
      <section className="empty-state favorites-empty"><Icon name="heart" /><h2>Você ainda não tem produtos favoritos.</h2>
        <p>Explore nosso catálogo e salve os produtos que você mais gosta.</p><a className="button" href={catalogHref()}>Explorar produtos</a></section>}
  </div>;
}
