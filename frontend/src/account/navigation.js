import { readCatalogQuery } from '../catalog/query.js';
const destinations = new Set(['#/', '#/catalogo', '#/favoritos', '#/conta', '#/conta/endereco', '#/carrinho', '#/checkout', '#/pedidos']);
export const safeReturn = value => destinations.has(value) || /^#\/produto\/[1-9]\d*$/.test(value || '') ||
  (typeof value === 'string' && value.startsWith('#/catalogo?') && !readCatalogQuery(value).error) || /^#\/(pedido|confirmacao)\/[1-9]\d*$/.test(value || '') ||
  /^#\/admin(?:\/(?:produtos(?:\/(?:novo|[1-9]\d*\/(?:editar|estoque)))?|pedidos(?:\/[1-9]\d*)?))?(?:\?page=[1-9]\d{0,9})?$/.test(value || '') ||
  /^#\/pedidos\?page=[1-9]\d{0,9}$/.test(value || '') ? value : '#/conta';
export function authHref(mode = 'login', destination = '#/conta') {
  return `#/${mode === 'register' ? 'cadastro' : 'login'}?${new URLSearchParams({ returnTo: safeReturn(destination) })}`;
}
export const returnFromHash = hash => safeReturn(new URLSearchParams(hash.slice(hash.indexOf('?') + 1)).get('returnTo'));
