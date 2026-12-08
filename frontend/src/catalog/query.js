export const PAGE_SIZE = 12;
export const SORT_OPTIONS = Object.freeze([
  ['name_asc', 'Nome A–Z'], ['name_desc', 'Nome Z–A'],
  ['price_asc', 'Menor preço'], ['price_desc', 'Maior preço'],
]);
const keys = ['q', 'category_id', 'price_min', 'price_max', 'size', 'brand', 'sort', 'page'];
export class CatalogQueryError extends Error {}
const invalid = message => { throw new CatalogQueryError(message); };

export function validateQuery(input = {}) {
  if (Object.keys(input).some(key => !keys.includes(key))) invalid('Este link contém filtros não reconhecidos.');
  const result = {};
  for (const key of keys) {
    const value = input[key];
    if (key === 'brand' && value !== undefined && value !== null) {
      const options = Array.isArray(value) ? value : [value];
      if (options.length > 50 || options.some(v => typeof v !== 'string')) invalid('Marcas inválidas.');
      const normalized = options.map(v => v.normalize('NFC').trim().replace(/\s+/g, ' '));
      if (normalized.some(v => !v || v.length > 100)) invalid('Informe marcas de 1 a 100 caracteres.');
      const seen = new Set();
      const unique = normalized.filter(v => { const k = v.toLowerCase(); if (seen.has(k)) return false; seen.add(k); return true; });
      if (unique.length) result.brand = unique;
      continue;
    }
    if (value === undefined || value === null || String(value).trim() === '') continue;
    result[key] = String(value).trim();
  }
  if (result.q?.length > 200) invalid('A busca deve ter até 200 caracteres.');
  if (result.size?.length > 100) invalid('O tamanho informado é inválido.');
  if (result.category_id && (!/^[1-9]\d{0,18}$/.test(result.category_id) ||
      BigInt(result.category_id) > 9223372036854775807n)) invalid('A categoria informada é inválida.');
  for (const key of ['price_min', 'price_max']) {
    if (!result[key]) continue;
    if (!/^\d{1,10}(\.\d{1,2})?$/.test(result[key])) invalid('Informe preços positivos com até duas casas decimais.');
  }
  const cents = value => BigInt(value.split('.')[0]) * 100n + BigInt((value.split('.')[1] || '').padEnd(2, '0'));
  if (result.price_min && result.price_max && cents(result.price_min) > cents(result.price_max)) {
    invalid('O preço mínimo não pode superar o máximo.');
  }
  if (result.sort && !SORT_OPTIONS.some(([value]) => value === result.sort)) invalid('A ordenação informada é inválida.');
  result.sort ||= 'name_asc';
  if (result.page && (!/^[1-9]\d{0,9}$/.test(result.page) || Number(result.page) > 2147483647)) {
    invalid('A página informada é inválida.');
  }
  result.page = Number(result.page || 1);
  return result;
}

export function readCatalogQuery(hash) {
  try {
    const params = new URLSearchParams(hash.split('?')[1] || '');
    if ([...params.keys()].some(key => key !== 'brand' && params.getAll(key).length !== 1)) invalid('Este link contém filtros repetidos.');
    const input = Object.fromEntries(params);
    if (params.has('brand')) input.brand = params.getAll('brand');
    return { query: validateQuery(input), error: null };
  } catch (error) {
    return { query: null, error: error instanceof CatalogQueryError ? error.message : 'Não foi possível ler os filtros.' };
  }
}

export function catalogHref(input = {}) {
  const query = validateQuery(input);
  return `#/catalogo?${new URLSearchParams(Object.entries(query).flatMap(([key, value]) =>
    (Array.isArray(value) ? value : [value]).map(item => [key, String(item)])))}`;
}

export function changeQuery(current, patch) {
  return catalogHref({ ...current, ...patch, page: patch.page ?? 1 });
}

export function pagination(total, page) {
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const start = Math.max(1, Math.min(page - 2, pages - 4));
  return { pages, numbers: Array.from({ length: Math.min(pages, 5) }, (_, index) => start + index) };
}
