import { useEffect, useRef, useState } from 'react';
import { useRuntime } from '../contexts/RuntimeContext.jsx';
import { useSession } from '../hooks/useSession.js';
import { loginPayload, registerPayload, accountMessage } from '../account/forms.js';
import { authHref, returnFromHash } from '../account/navigation.js';
import { AddressFields } from '../components/AddressFields.jsx';

export function AuthPage({ mode, hash, navigate }) {
  const { session } = useRuntime(), state = useSession();
  const register = mode === 'register', destination = returnFromHash(hash);
  const [busy, setBusy] = useState(false), [error, setError] = useState('');
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  useEffect(() => { if (state.status === 'authenticated' && !busy) navigate(destination); }, [state.status, busy, destination, navigate]);
  return <div className={`container auth-page ${register ? 'register-page' : ''}`}><div className="auth-panel">
    <aside className="auth-intro"><span className="eyebrow">PRÓXIMA PARADA</span><h1>{register ? 'Sua próxima viagem começa aqui.' : 'Bem-vindo à Próxima Parada.'}</h1>
      <p>Acesse sua conta e mantenha seus dados prontos para os próximos caminhos.</p><span className="auth-plane" aria-hidden="true">↗</span>
      <a href="#/catalogo">Continuar explorando a loja →</a></aside>
    <section className="auth-content"><nav className="auth-tabs" aria-label="Acesso à conta">
      <a href={authHref('login', destination)} aria-current={!register ? 'page' : undefined}>Entrar</a>
      <a href={authHref('register', destination)} aria-current={register ? 'page' : undefined}>Criar conta</a></nav>
      <h2>{register ? 'Crie sua conta' : 'Entre na sua conta'}</h2>
      {register && <p className="form-notice">Projeto demonstrativo e educacional. Utilize somente dados fictícios, inclusive no CPF e no endereço.</p>}
      <p className="form-description">{register ? 'Informe seus dados e um endereço. Campos obrigatórios, exceto complemento.' : 'Use seu e-mail e senha para continuar.'}</p>
      <form className="account-form" onSubmit={async event => {
        event.preventDefault(); if (busy) return; const form = event.currentTarget;
        setError(''); setBusy(true);
        try {
          const data = Object.fromEntries(new FormData(form));
          await (register ? session.register(registerPayload(data)) : session.login(loginPayload(data)));
          if (mounted.current) navigate(destination);
        } catch (failure) { if (mounted.current) setError(accountMessage(failure, register ? 'register' : 'login')); }
        finally { if (form.elements.password) form.elements.password.value = ''; if (mounted.current) setBusy(false); }
      }}>
        <fieldset disabled={busy}><legend className="sr-only">{register ? 'Dados de cadastro' : 'Credenciais'}</legend>
          {register && <div className="form-columns"><label>Nome<input name="first_name" required maxLength="100" autoComplete="given-name" /></label>
            <label>Sobrenome<input name="last_name" required maxLength="100" autoComplete="family-name" /></label></div>}
          <label>E-mail<input type="email" name="email" required maxLength="254" autoComplete="email" /></label>
          {register && <label>CPF<input name="cpf" required maxLength="14" inputMode="numeric" autoComplete="off" placeholder="Somente dados fictícios neste ambiente" /></label>}
          <label>Senha<input name="password" type="password" required minLength={register ? 8 : 1} maxLength="128" autoComplete={register ? 'new-password' : 'current-password'} /></label>
          {register && <p className="field-note">De 8 a 128 caracteres, com maiúscula, minúscula e número.</p>}
        </fieldset>
        {register && <AddressFields disabled={busy} />}
        {error && <div className="form-error" role="alert">{error}</div>}
        <button type="submit" className="button" disabled={busy || state.status === 'idle'}>{busy ? 'Aguarde…' : register ? 'Criar conta' : 'Entrar'}</button>
      </form>
    </section>
  </div></div>;
}
