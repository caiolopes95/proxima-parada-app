export const routes = Object.freeze({ '/': 'home', '/catalogo': 'catalog',
  '/carrinho': 'cart', '/favoritos': 'favorites', '/conta': 'account', '/conta/endereco': 'address',
  '/login': 'login', '/cadastro': 'register', '/checkout': 'checkout', '/pedidos': 'orders',
  '/foundation': 'foundation', '/integration': 'integration' });

export function resolveRoute(hash) {
  const path = hash.replace(/^#/, '') || '/';
  if (/^\/admin(?:\/(?:produtos(?:\/(?:novo|[1-9]\d*\/(?:editar|estoque)))?|pedidos(?:\/[1-9]\d*)?))?$/.test(path.split('?')[0])) return 'admin';
  if (path.split('?')[0] === '/catalogo') return 'catalog';
  if (['/login', '/cadastro'].includes(path.split('?')[0])) return routes[path.split('?')[0]];
  if (/^\/produto\/[1-9]\d*$/.test(path)) return 'product';
  if (/^\/(pedido|confirmacao)\/[1-9]\d*$/.test(path)) return path.startsWith('/pedido/') ? 'order' : 'confirmation';
  if (path.split('?')[0] === '/pedidos') return 'orders';
  return routes[path] ?? 'not-found';
}

export const productHref = id => `#/produto/${id}`;
export const productIdFromHash = hash => hash.match(/^#?\/produto\/([1-9]\d*)$/)?.[1] ?? null;

export function createHashRouter(browser = window) {
  return {
    getSnapshot: () => resolveRoute(browser.location.hash),
    getHash: () => browser.location.hash || '#/',
    navigate(hash) { browser.location.hash = hash; },
    subscribe(listener) {
      browser.addEventListener('hashchange', listener);
      return () => browser.removeEventListener('hashchange', listener);
    },
  };
}
