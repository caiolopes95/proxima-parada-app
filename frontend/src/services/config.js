/** VITE_* is public build configuration, never a place for secrets. */
const developmentOrigin = import.meta.env?.PROD === true ? undefined : 'http://localhost:8000';
export function apiConfig(value, { production = false } = {}) {
  if (value === undefined && !production) value = developmentOrigin;
  let url;
  try { url = new URL(value); }
  catch { throw new Error('Configuração pública da API inválida.'); }
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password ||
      url.search || url.hash || url.pathname !== '/' ||
      (url.protocol === 'http:' && (production || url.hostname !== 'localhost'))) {
    throw new Error('Configuração pública da API inválida.');
  }
  return Object.freeze({ origin: url.origin, baseURL: `${url.origin}/api/v1/` });
}

export const config = apiConfig(import.meta.env?.VITE_API_ORIGIN, { production: import.meta.env?.PROD === true });
