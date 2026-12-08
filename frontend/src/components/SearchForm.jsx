import { useState } from 'react';
import { changeQuery } from '../catalog/query.js';
import { Icon } from './Icon.jsx';

export function SearchForm({ query = {}, navigate }) {
  const [error, setError] = useState('');
  return <form role="search" className="search-form" onSubmit={event => {
    event.preventDefault();
    const value = new FormData(event.currentTarget).get('q');
    try { navigate(changeQuery(query, { q: value })); setError(''); }
    catch (failure) { setError(failure.message); }
  }}>
    <label className="sr-only" htmlFor="store-search">Buscar por nome, categoria ou descrição</label>
    <input id="store-search" type="search" name="q" maxLength="200" defaultValue={query.q || ''}
      placeholder="O que vai na sua próxima viagem?" aria-describedby={error ? 'search-error' : undefined} />
    <button type="submit" aria-label="Buscar produtos"><Icon name="search" /></button>
    {error && <span id="search-error" role="alert" className="search-error">{error}</span>}
  </form>;
}
