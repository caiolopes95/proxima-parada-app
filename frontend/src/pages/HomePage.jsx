import { useCallback } from 'react';
import { useRuntime } from '../contexts/RuntimeContext.jsx';
import { useResource } from '../hooks/useResource.js';
import { catalogHref } from '../catalog/query.js';
import { CategoryTiles } from '../components/CategoryTiles.jsx';
import { ProductGrid } from '../components/ProductGrid.jsx';
import { AsyncState } from '../components/AsyncState.jsx';
import { Icon } from '../components/Icon.jsx';

export function HomePage({ categories }) {
  const { catalog } = useRuntime();
  const load = useCallback(signal => catalog.featured(signal), [catalog]);
  const featured = useResource('home-featured', load);
  const malas = (categories.data || []).find(category => category.name === 'Malas');
  return <div className="home-refresh">
    <section className="hero container"><img className="hero-photo" src="/images/home/travel-hero.webp" alt="" fetchPriority="high" width="1920" height="685" />
      <div className="hero-content">
      <div className="hero-copy"><span className="eyebrow">SEU PRÓXIMO DESTINO COMEÇA AQUI</span>
        <h1>Tudo para a sua<br /><em>próxima viagem.</em></h1>
        <p>Novos caminhos, grandes histórias.<br />Encontre o que vai acompanhar você.</p>
        <a className="button" href={malas ? catalogHref({ category_id: malas.id }) : catalogHref()}>Explorar produtos <Icon name="arrow" /></a>
        <span className="hero-footnote">Próxima Parada · Artigos de viagem</span>
      </div>
    </div></section>
    <div className="benefits container"><div className="benefits-grid">
      <div><Icon name="truck" /><span><strong>Frete gratuito</strong><small>Sem valor mínimo</small></span></div>
      <div><Icon name="bag" /><span><strong>Artigos de viagem</strong><small>Para acompanhar seus planos</small></span></div>
      <div><Icon name="compass" /><span><strong>Escolha no seu ritmo</strong><small>Busque e compare os produtos</small></span></div>
      <div><Icon name="payment" /><span><strong>Pagamentos simulados</strong><small>Sem cobrança real</small></span></div>
    </div></div>
    <div className="container home-sections">
      <section className="home-section"><div className="section-heading"><div><span className="eyebrow">ENCONTRE SEU COMPANHEIRO DE VIAGEM</span>
        <h2>Explore por categoria</h2></div><a className="text-link" href={catalogHref()}>Ver todos os produtos <Icon name="arrow" /></a></div>
        {categories.status === 'success' ? (categories.data.length ? <CategoryTiles categories={categories.data} /> :
          <p className="empty-state">Nenhuma categoria disponível no momento.</p>) : <AsyncState resource={categories} label="categorias" />}
      </section>
      <section className="secondary-banner"><span className="secondary-icon"><Icon name="compass" /></span>
        <div><span className="eyebrow">CADA VIAGEM TEM O SEU JEITO</span><h2>Leve o que faz sentido para você.</h2>
          <p>Descubra os artigos da loja e prepare sua próxima partida.</p></div><a href={catalogHref()} className="button button-outline">Conhecer a coleção <Icon name="arrow" /></a></section>
      <section className="home-section"><div className="section-heading"><div><span className="eyebrow">IDEIAS PARA A SUA BAGAGEM</span>
        <h2>Para a próxima partida</h2></div><a className="text-link" href={catalogHref()}>Explorar catálogo <Icon name="arrow" /></a></div>
        {featured.status === 'success' ? (featured.data.length ? <ProductGrid products={featured.data} featured /> :
          <p className="empty-state">Nenhum produto disponível no momento.</p>) : <AsyncState resource={featured} />}
      </section>
    </div>
  </div>;
}
