import { AccountGate } from './AccountGate.jsx';
import { useSession } from '../hooks/useSession.js';
export function AccessDenied() {
  return <section className="container empty-state" role="alert"><h1>Acesso negado</h1><p>Esta área exige uma conta com perfil ADMIN.</p><a href="#/">Voltar à loja</a></section>;
}
export function AdminGate({ destination, navigate, children }) {
  const { status, user } = useSession();
  return <AccountGate destination={destination} navigate={navigate}>
    {status === 'authenticated' && user?.role === 'ADMIN' ? children : <AccessDenied />}
  </AccountGate>;
}
