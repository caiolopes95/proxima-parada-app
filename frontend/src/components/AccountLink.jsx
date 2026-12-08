import { useSession } from '../hooks/useSession.js';
import { Icon } from './Icon.jsx';
export function AccountLink() {
  const state = useSession();
  return <div className={`header-account-actions${state.status === 'authenticated' ? ' is-authenticated' : ''}`}><div className="header-account">
    <a className="header-account-link" href={state.status === 'authenticated' ? '#/conta' : '#/login'}>
      <Icon name="account" /><span>{state.status === 'authenticated' ? <strong>Minha conta</strong> : 'Entrar / Criar conta'}</span></a>
    {state.status === 'authenticated' && state.user.role === 'ADMIN' && <a className="admin-entry" href="#/admin/produtos">Administração</a>}
  </div>{state.status === 'authenticated' && <a className="header-orders" href="#/pedidos"><Icon name="orders" /><span>Meus pedidos</span></a>}</div>;
}
