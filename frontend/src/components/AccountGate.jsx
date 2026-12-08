import { useEffect } from 'react';
import { useSession } from '../hooks/useSession.js';
import { authHref } from '../account/navigation.js';
export function AccountGate({ destination, navigate, children }) {
  const { status, user } = useSession();
  useEffect(() => { if (status === 'anonymous') navigate(authHref('login', destination)); }, [status, destination, navigate]);
  if (status !== 'authenticated') return <div className="container async-state" role="status">{status === 'idle'
    ? 'Verificando sua sessão…' : 'Entre para acessar sua conta. Se a sessão expirou, autentique-se novamente.'}</div>;
  return <div key={user.id}>{children}</div>;
}
