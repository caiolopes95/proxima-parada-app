import { changeQuery, pagination } from '../catalog/query.js';
export function Pagination({ total, query }) {
  const { pages, numbers } = pagination(total, query.page);
  if (!total) return null;
  return <nav className="pagination" aria-label="Paginação de produtos">
    {query.page > 1 ? <a href={changeQuery(query, { page: Math.min(query.page - 1, pages) })} aria-label="Página anterior">← Anterior</a>
      : <span aria-disabled="true">← Anterior</span>}
    {numbers.map(number => <a key={number} href={changeQuery(query, { page: number })} aria-current={query.page === number ? 'page' : undefined}
      aria-label={`Página ${number}`}>{number}</a>)}
    {query.page < pages ? <a href={changeQuery(query, { page: query.page + 1 })} aria-label="Próxima página">Próxima →</a>
      : <span aria-disabled="true">Próxima →</span>}
    <span className="page-count">Página {query.page} de {pages}</span>
  </nav>;
}
