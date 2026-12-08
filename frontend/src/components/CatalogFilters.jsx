import { useState } from 'react';
import { catalogHref, changeQuery } from '../catalog/query.js';

export function CatalogFilters({ query, categories, sizes, brands, navigate }) {
  const [error, setError] = useState('');
  const selectedBrands = query.brand || [];
  const brandOptions = brands?.status === 'success' ? brands.data : [];
  const unavailableBrands = brands?.status === 'success' && selectedBrands.some(value =>
    !brandOptions.some(option => option.toLowerCase() === value.toLowerCase()));
  return <aside className="catalog-filters" aria-label="Filtros do catálogo">
    <div className="filter-heading"><h2>Filtros</h2><a href={catalogHref({ q: query.q, sort: query.sort })}>Limpar filtros</a></div>
    <label className="field-label" htmlFor="filter-category">Categoria</label>
    <select id="filter-category" value={query.category_id || ''} disabled={categories.status !== 'success'}
      onChange={event => navigate(changeQuery(query, { category_id: event.target.value, size: undefined, brand: undefined }))}>
      <option value="">Todas as categorias</option>
      {(categories.data || []).map(category => <option key={category.id} value={category.id}>{category.name}</option>)}
    </select>
    <fieldset className="brand-filters"><legend>Marca</legend>
      {brands?.status === 'loading' && <p className="field-note" role="status">Carregando marcas…</p>}
      {brands?.status === 'error' && <div className="field-note" role="alert">Marcas indisponíveis.
        <button type="button" className="text-button" onClick={brands.retry}>Tentar novamente</button></div>}
      {brandOptions.map(brand => <label key={brand}>
        <input type="checkbox" checked={selectedBrands.some(value => value.toLowerCase() === brand.toLowerCase())} onChange={event => navigate(changeQuery(query,
          { brand: event.target.checked ? [...selectedBrands, brand] : selectedBrands.filter(value => value.toLowerCase() !== brand.toLowerCase()) }))} />{brand}
      </label>)}
      {brands?.status === 'success' && !brands.data.length && <p className="field-note">Nenhuma marca disponível.</p>}
      {unavailableBrands && <div className="field-note" role="status">Há marcas selecionadas no link que não estão disponíveis nesta seleção.
        <button className="text-button" type="button" onClick={() => navigate(changeQuery(query,
          { brand: selectedBrands.filter(value => brandOptions.some(option => option.toLowerCase() === value.toLowerCase())) }))}>Remover marcas indisponíveis</button></div>}
    </fieldset>
    <form onSubmit={event => {
      event.preventDefault();
      const form = new FormData(event.currentTarget);
      try {
        navigate(changeQuery(query, { price_min: String(form.get('price_min')).replace(',', '.'),
          price_max: String(form.get('price_max')).replace(',', '.'),
          size: sizes.status === 'success' ? form.get('size') : query.size }));
        setError('');
      } catch (failure) { setError(failure.message); }
    }}>
      <fieldset><legend>Preço</legend><div className="price-fields">
        <label>Mínimo (R$)<input name="price_min" inputMode="decimal" maxLength="13" defaultValue={query.price_min || ''} placeholder="0,00" /></label>
        <label>Máximo (R$)<input name="price_max" inputMode="decimal" maxLength="13" defaultValue={query.price_max || ''} placeholder="Sem limite" /></label>
      </div></fieldset>
      <fieldset><legend>Tamanho</legend>
        <label className="field-label" htmlFor="filter-size">Selecione um tamanho</label>
        <select id="filter-size" name="size" defaultValue={query.size || ''} disabled={sizes.status !== 'success'}>
          <option value="">Todos os tamanhos</option>
          {query.size && !(sizes.data || []).includes(query.size) && <option value={query.size}>{query.size}</option>}
          {(sizes.data || []).map(size => <option key={size} value={size}>{size}</option>)}
        </select>
        {sizes.status === 'loading' && <p className="field-note" role="status">Carregando todos os tamanhos…</p>}
        {sizes.status === 'error' && <div className="field-note" role="alert">Tamanhos indisponíveis.
          <button type="button" className="text-button" onClick={sizes.retry}>Tentar novamente</button></div>}
      </fieldset>
      {error && <p role="alert" className="field-error">{error}</p>}
      <button type="submit" className="button filter-apply">Aplicar filtros</button>
    </form>
  </aside>;
}
