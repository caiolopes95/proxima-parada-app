import { useCallback, useMemo, useSyncExternalStore } from 'react';
import { createHashRouter } from './routing/router.js';
import { TechnicalNavigation } from './components/TechnicalNavigation.jsx';
import { FoundationPage } from './pages/FoundationPage.jsx';
import { IntegrationPage } from './pages/IntegrationPage.jsx';
import { HomePage } from './pages/HomePage.jsx';
import { CatalogPage } from './pages/CatalogPage.jsx';
import { StoreLayout } from './components/StoreLayout.jsx';
import { resolveRoute } from './routing/router.js';
import { readCatalogQuery } from './catalog/query.js';
import { useRuntime } from './contexts/RuntimeContext.jsx';
import { useResource } from './hooks/useResource.js';
import { ProductPage } from './pages/ProductPage.jsx';
import { CartPage } from './pages/CartPage.jsx';
import { productIdFromHash } from './routing/router.js';
import { AuthPage } from './pages/AuthPage.jsx';
import { AccountPage } from './pages/AccountPage.jsx';
import { AccountGate } from './components/AccountGate.jsx';
import { useSession } from './hooks/useSession.js';
import { CheckoutPage } from './pages/CheckoutPage.jsx';
import { OrdersPage, OrderPage } from './pages/OrdersPage.jsx';
import { AdminGate } from './components/AdminGate.jsx';
import { AdminPage } from './pages/AdminPage.jsx';
import { FavoritesPage } from './pages/FavoritesPage.jsx';

const router = createHashRouter();

export default function App() {
  const hash = useSyncExternalStore(router.subscribe, router.getHash, () => '#/');
  const route = resolveRoute(hash);
  const { catalog } = useRuntime();
  const session = useSession();
  const loadCategories = useCallback(signal => catalog.categories(signal), [catalog]);
  const categories = useResource('categories', loadCategories);
  const parsed = useMemo(() => readCatalogQuery(hash), [hash]);
  if (route === 'foundation' || route === 'integration') return <main className="container technical-page"><TechnicalNavigation />
    {route === 'foundation' ? <FoundationPage /> : <IntegrationPage />}</main>;
  return <StoreLayout categories={categories} query={route === 'catalog' ? parsed.query : null} navigate={router.navigate}>
    {route === 'favorites' ? <AccountGate destination={hash} navigate={router.navigate}><FavoritesPage /></AccountGate> :
      route === 'admin' ? <AdminGate destination={hash} navigate={router.navigate}><AdminPage key={session.user?.id} hash={hash} navigate={router.navigate} /></AdminGate> :
      ['checkout', 'orders', 'order', 'confirmation'].includes(route) ? <AccountGate destination={hash} navigate={router.navigate}>
      <div key={`${session.user?.id}:${route}`}>
        {route === 'checkout' ? <CheckoutPage navigate={router.navigate} /> : route === 'orders' ? <OrdersPage hash={hash} /> :
          <OrderPage id={hash.split('/').at(-1)} confirmation={route === 'confirmation'} />}
      </div></AccountGate> : route === 'login' || route === 'register' ? <AuthPage key={route} mode={route} hash={hash} navigate={router.navigate} /> :
      route === 'account' || route === 'address' ? <AccountGate destination={hash} navigate={router.navigate}>
        <AccountPage key={`${session.user?.id}:${route}`} address={route === 'address'} /></AccountGate> :
      route === 'home' ? <HomePage categories={categories} /> : route === 'product' ? <ProductPage id={productIdFromHash(hash)} /> :
      route === 'cart' ? <CartPage navigate={router.navigate} /> : route === 'catalog' ?
      parsed.error ? <section className="container empty-state" role="alert"><h1>Não foi possível abrir este catálogo.</h1>
        <p>{parsed.error}</p><a className="button" href="#/catalogo">Abrir catálogo</a></section> :
        <CatalogPage query={parsed.query} categories={categories} navigate={router.navigate} /> :
      <section className="container empty-state"><h1>Página não encontrada</h1><a className="button" href="#/">Voltar ao início</a></section>}
  </StoreLayout>;
}
