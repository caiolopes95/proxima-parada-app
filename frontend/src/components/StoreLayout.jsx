import { catalogHref } from '../catalog/query.js';
import { SearchForm } from './SearchForm.jsx';
import { CategoryIcon } from './CategoryIcon.jsx';
import { CartLink } from './CartLink.jsx';
import { AccountLink } from './AccountLink.jsx';
import { LogoutProvider, LogoutWarning } from './LogoutControl.jsx';
import { Icon } from './Icon.jsx';
import { Brand } from './Brand.jsx';
import { FavoritesNotice } from './FavoriteButton.jsx';

export function StoreLayout({ children, categories, query, navigate }) {
  return <LogoutProvider navigate={navigate}>
    <a className="skip-link" href="#main-content" onClick={event => {
      event.preventDefault(); document.getElementById('main-content')?.focus();
    }}>Pular para o conteúdo</a>
    <header className="store-header refreshed-header">
      <div className="store-highlights"><div className="container">
        <span><Icon name="truck" />Frete grátis em todos os pedidos. Sem valor mínimo.</span>
        <span><Icon name="compass" />Escolha e compare no seu ritmo</span>
        <span><Icon name="payment" />Pagamentos simulados</span>
      </div></div>
      <div className="container header-top">
        <Brand />
        <SearchForm key={JSON.stringify(query || {})} query={query || {}} navigate={navigate} />
        <AccountLink />
        <CartLink />
        <a className="header-favorites" href="#/favoritos" title="Produtos favoritos" aria-label="Produtos favoritos"><Icon name="heart" /></a>
      </div>
      <nav className="category-nav" aria-label="Categorias de produtos"><div className="container">
        <a href={catalogHref()} aria-current={!query?.category_id ? 'page' : undefined}><Icon name="grid" />Todos os produtos</a>
        {(categories.data || []).map(category => <a key={category.id} href={catalogHref({ category_id: category.id })}
          aria-current={String(category.id) === query?.category_id ? 'page' : undefined}><CategoryIcon category={category} />{category.name}</a>)}
        {categories.status !== 'success' && <span className="nav-status">{categories.status === 'error'
          ? 'Categorias indisponíveis' : 'Carregando categorias…'}</span>}
      </div></nav>
    </header>
    <main id="main-content" tabIndex="-1"><LogoutWarning /><FavoritesNotice />{children}</main>
    <footer className="store-footer"><div className="container footer-top">
      <div><Brand footer />
        <p>Leve com você novas possibilidades.</p></div>
      <div><strong>Explore a loja</strong><a href={catalogHref()}>Todos os produtos</a><a href="#/">Página inicial</a></div>
      <div><strong>Uma viagem sem complicação</strong><p>Frete gratuito, sem valor mínimo.</p>
        <p>Loja fictícia. Pagamentos apenas simulados.</p></div>
    </div><div className="container footer-bottom">Próxima Parada · Artigos de viagem <span>Feita para acompanhar seus caminhos.</span></div></footer>
  </LogoutProvider>;
}
