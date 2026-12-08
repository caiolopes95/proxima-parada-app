import { Icon } from './Icon.jsx';
import { useFavorites } from '../hooks/useFavorites.js';
import { useSession } from '../hooks/useSession.js';
import { authHref } from '../account/navigation.js';

export function FavoriteButton({ product }) {
  const state = useFavorites(), session = useSession();
  const selected = state.products.some(p => p.id === product.id);
  const label = `${selected ? 'Remover dos favoritos' : 'Adicionar aos favoritos'}: ${product.name}`;
  const icon = <Icon name="heart" fill={selected ? 'currentColor' : 'none'} />;
  if (session.status === 'anonymous') return <span className="favorite-control"><a className="favorite-button"
    href={authHref('login', typeof window === 'undefined' ? '#/' : window.location.hash)} title={label} aria-label={label}>{icon}</a></span>;
  return <span className="favorite-control">
    <button type="button" className={`favorite-button${selected ? ' is-favorite' : ''}`} title={label} aria-label={label} aria-pressed={selected}
      disabled={session.status !== 'authenticated' || state.status === 'loading' || state.pending !== null || !state.actions}
      aria-busy={state.pending === product.id} onClick={() => {
        void (state.status === 'error' ? state.actions.refresh() : state.actions.toggle(product.id)).catch(() => {});
      }}>{icon}</button>
    {state.error?.id === product.id && <span className="favorite-error" role="alert">{state.error.message}</span>}
  </span>;
}

export function FavoritesNotice() {
  const state = useFavorites();
  return state.error && !state.error.id ? <div className="container form-error favorites-notice" role="alert">
    <p>{state.error.message}</p><button className="text-button" type="button" onClick={() => {
      void state.actions.refresh().catch(() => {});
    }}>Tentar novamente</button>
  </div> : null;
}
