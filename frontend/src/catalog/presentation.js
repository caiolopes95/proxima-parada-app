import { config } from '../services/config.js';

export const formatPrice = value => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(Number(value));
export function stockLabel(stock) {
  if (stock === 0) return { label: 'Produto esgotado', kind: 'sold-out' };
  if (stock <= 3) return { label: 'Últimas unidades!', kind: 'low-stock' };
  return { label: 'Em estoque', kind: 'available' };
}
export function productImage(path) {
  return typeof path === 'string' && /^\/static\/[a-zA-Z0-9_./-]+$/.test(path) &&
    !path.includes('..') && !path.includes('//') ? new URL(path, config.origin).href : '/product-placeholder.svg';
}
