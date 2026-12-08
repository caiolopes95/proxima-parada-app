import { createContext, useContext, useEffect, useState } from 'react';
import { useRuntime } from '../contexts/RuntimeContext.jsx';
import { useSession } from '../hooks/useSession.js';

const LogoutContext = createContext(null);

export function LogoutProvider({ navigate, children }) {
  const { session } = useRuntime();
  const state = useSession();
  const [busy, setBusy] = useState(false), [failed, setFailed] = useState(false);
  useEffect(() => { if (state.status === 'authenticated') setFailed(false); }, [state.status]);
  async function logout() {
    if (busy) return;
    setBusy(true); setFailed(false);
    try { await session.logout(); navigate('#/'); }
    catch { setFailed(true); }
    finally { setBusy(false); }
  }
  return <LogoutContext.Provider value={{ busy, failed, logout }}>{children}</LogoutContext.Provider>;
}

export function LogoutButton() {
  const { busy, failed, logout } = useContext(LogoutContext);
  return <button className="account-logout" type="button" onClick={logout} disabled={busy}>
    {busy ? 'Saindo…' : failed ? 'Tentar sair novamente' : 'Sair'}
  </button>;
}

export function LogoutWarning() {
  const { failed } = useContext(LogoutContext);
  return failed ? <div className="container logout-warning" role="alert">
    <p>Sessão local encerrada. Não foi possível confirmar a saída no servidor. Tente novamente.</p>
    <LogoutButton />
  </div> : null;
}
