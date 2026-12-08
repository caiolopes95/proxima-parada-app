import { colorImagesBySku } from './productColorImages.js';

// Local illustrative photographs indexed by SKU. Commercial data stays in the API.
const imagesBySku = {
  'ES-001': { src: '/images/products/es-001.webp', color: 'Azul' },
  'ES-002': { src: '/images/products/es-002.webp', color: 'Lilás' },
  'ES-003': { src: '/images/products/es-003.webp', color: 'Azul' },
  'ES-004': { src: '/images/products/es-004.webp', color: 'Rosa' },
  'ES-005': { src: '/images/products/es-005.webp', color: 'Azul-marinho' },
  'ES-006': { src: '/images/products/es-006.webp', color: 'Verde' },
  'ES-007': { src: '/images/products/es-007.webp', color: 'Lilás' },
  'ES-008': { src: '/images/products/es-008.webp', color: 'Azul' },
  'ES-009': { src: '/images/products/es-009.webp', color: 'Rosa' },
  'ML-001': { src: '/images/products/ml-001.webp', color: 'Preto' },
  'ML-002': { src: '/images/products/ml-002.webp', color: 'Azul' },
  'ML-003': { src: '/images/products/ml-003.webp', color: 'Prata' },
  'ML-004': { src: '/images/products/ml-004.webp', color: 'Vinho' },
  'ML-005': { src: '/images/products/ml-005.webp', color: 'Grafite' },
  'MC-001': { src: '/images/products/mc-001.webp', color: 'Preto' },
  'MC-002': { src: '/images/products/mc-002.webp', color: 'Azul' },
  'MC-003': { src: '/images/products/mc-003.webp', color: 'Verde' },
  'MC-004': { src: '/images/products/mc-004.webp', color: 'Preto' },
  'MC-005': { src: '/images/products/mc-005.webp', color: 'Azul' },
  'AL-001': { src: '/images/products/al-001.webp', color: 'Azul' },
  'AL-002': { src: '/images/products/al-002.webp', color: 'Preto' },
  'MD-001': { src: '/images/products/md-001.webp', color: 'Preto' },
  'MD-002': { src: '/images/products/md-002.webp', color: 'Preto' },
  'CT-001': { src: '/images/products/ct-001.webp', color: 'Preto' },
  'CT-002': { src: '/images/products/ct-002.webp', color: 'Azul' },
  'CT-003': { src: '/images/products/ct-003.webp', color: 'Caramelo' },
  'CT-004': { src: '/images/products/ct-004.webp', color: 'Cinza' },
  'DL-001': { src: '/images/products/dl-001.webp', color: 'Bege' },
  'TG-001': { src: '/images/products/tg-001.webp', color: 'Azul' },
  'TG-002': { src: '/images/products/tg-002.webp', color: 'Amarelo' },
  'NC-001': { src: '/images/products/nc-001.webp', color: 'Preto' },
  'NC-002': { src: '/images/products/nc-002.webp', color: 'Transparente' },
  'NC-003': { src: '/images/products/nc-003.webp', color: 'Azul' },
  'KV-001': { src: '/images/products/kv-001.webp', color: 'Transparente' },
  'GT-001': { src: '/images/products/gt-001.webp', color: 'Preto' },
  'GT-002': { src: '/images/products/gt-002.webp', color: 'Verde' },
  'GT-003': { src: '/images/products/gt-003.webp', color: 'Branco' },
  'GT-004': { src: '/images/products/gt-004.webp', color: 'Grafite' },
  'GT-005': { src: '/images/products/gt-005.webp', color: 'Lilás' },
  'OR-001': { src: '/images/products/or-001.webp', color: 'Verde' },
  'OR-002': { src: '/images/products/or-002.webp', color: 'Azul' },
  'OR-003': { src: '/images/products/or-003.webp', color: 'Cinza' },
  'PB-001': { src: '/images/products/pb-001.webp', color: 'Preto' },
  'PB-002': { src: '/images/products/pb-002.webp', color: 'Preto' },
  'PB-003': { src: '/images/products/pb-003.webp', color: 'Azul' },
};

export function catalogProductImage(sku) {
  return Object.hasOwn(imagesBySku, sku) ? imagesBySku[sku] : null;
}

export function catalogProductColorImage(sku, color) {
  const main = catalogProductImage(sku);
  if (!main) return null;
  const variants = Object.hasOwn(colorImagesBySku, sku) ? colorImagesBySku[sku] : null;
  const variant = variants && Object.hasOwn(variants, color) ? variants[color] : null;
  return { src: variant || main.src, color: variant ? color : main.color,
    mainSrc: main.src, mainColor: main.color, exact: !color || Boolean(variant) || color === main.color };
}
