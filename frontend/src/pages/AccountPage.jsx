import { useCallback, useEffect, useRef, useState } from 'react';
import { useRuntime } from '../contexts/RuntimeContext.jsx';
import { useSession } from '../hooks/useSession.js';
import { useResource } from '../hooks/useResource.js';
import { accountMessage } from '../account/forms.js';
import { AsyncState } from '../components/AsyncState.jsx';
import { AddressFields } from '../components/AddressFields.jsx';
import { LogoutButton } from '../components/LogoutControl.jsx';

export function AccountNav({ address, orders = false }) {
  return <nav className="account-nav" aria-label="Minha conta"><strong>Minha conta</strong>
    <a href="#/conta" aria-current={!address && !orders ? 'page' : undefined}>Meus dados</a>
    <a href="#/conta/endereco" aria-current={address ? 'page' : undefined}>Meu endereço</a>
    <a href="#/pedidos" aria-current={orders ? 'page' : undefined}>Meus pedidos</a><a href="#/carrinho">Meu carrinho</a>
    <LogoutButton /></nav>;
}
export function ProfileForm({ profile, onSave }) {
  const [busy, setBusy] = useState(false), [message, setMessage] = useState(''), [error, setError] = useState('');
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  return <section className="account-card"><h1>Meus dados</h1><p className="form-description">Confira e atualize os dados da sua conta.</p>
    <form className="account-form" onSubmit={async event => {
      event.preventDefault(); if (busy) return; const form = event.currentTarget; setBusy(true); setError(''); setMessage('');
      try { await onSave(Object.fromEntries(new FormData(form))); if (mounted.current) setMessage('Dados atualizados com sucesso.'); }
      catch (failure) { if (mounted.current) setError(accountMessage(failure, 'profile')); }
      finally { if (mounted.current) setBusy(false); }
    }}><fieldset disabled={busy}><legend className="sr-only">Dados pessoais</legend><div className="form-columns">
        <label>Nome<input name="first_name" required maxLength="100" defaultValue={profile.first_name} autoComplete="given-name" /></label>
        <label>Sobrenome<input name="last_name" required maxLength="100" defaultValue={profile.last_name} autoComplete="family-name" /></label></div>
        <label>E-mail<input name="email" type="email" required maxLength="254" defaultValue={profile.email} autoComplete="email" /></label>
        <label>Atualizar CPF (opcional)<input name="cpf" maxLength="14" inputMode="numeric" autoComplete="off" /></label>
        <p className="field-note">O CPF cadastrado não é exibido. Deixe em branco para mantê-lo.</p>
      </fieldset>{error && <p className="form-error" role="alert">{error}</p>}{message && <p className="success-message" role="status">{message}</p>}
      <button className="button" type="submit" disabled={busy}>{busy ? 'Salvando…' : 'Salvar dados'}</button>
    </form></section>;
}
export function AddressForm({ address, onSave, onDelete }) {
  const [busy, setBusy] = useState(false), [message, setMessage] = useState(''), [error, setError] = useState(''), [confirm, setConfirm] = useState(false);
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  return <section className="account-card"><h1>Meu endereço</h1><p className="form-description">Sua conta pode ter um único endereço. {address ? 'Edite os dados abaixo.' : 'Nenhum endereço cadastrado. Preencha para adicionar.'}</p>
    <form className="account-form" onSubmit={async event => {
      event.preventDefault(); if (busy) return; setBusy(true); setError(''); setMessage('');
      try { await onSave(Object.fromEntries(new FormData(event.currentTarget)), address?.id); if (mounted.current) setMessage('Endereço salvo com sucesso.'); }
      catch (failure) { if (mounted.current) setError(accountMessage(failure, 'address')); }
      finally { if (mounted.current) setBusy(false); }
    }}><AddressFields initial={address || {}} disabled={busy} />
      {error && <p className="form-error" role="alert">{error}</p>}{message && <p className="success-message" role="status">{message}</p>}
      <button className="button" type="submit" disabled={busy}>{busy ? 'Salvando…' : address ? 'Salvar endereço' : 'Cadastrar endereço'}</button>
    </form>
    {address && onDelete && <div className="delete-address">{confirm ? <><p>Deseja excluir seu endereço? Os demais dados da conta serão mantidos.</p>
      <button className="remove-item" type="button" disabled={busy} onClick={async () => {
        setBusy(true); setError('');
        try { await onDelete(address.id); }
        catch (failure) { if (mounted.current) setError(accountMessage(failure, 'address')); }
        finally { if (mounted.current) { setBusy(false); setConfirm(false); } }
      }}>Confirmar exclusão</button><button className="text-button" type="button" disabled={busy} onClick={() => setConfirm(false)}>Cancelar</button></> :
      <button className="remove-item" type="button" disabled={busy} onClick={() => setConfirm(true)}>Excluir endereço</button>}</div>}
  </section>;
}
export function AccountPage({ address = false }) {
  const { account } = useRuntime(), { user } = useSession();
  const [revision, setRevision] = useState(0);
  const load = useCallback(async signal => {
    const profile = await account.profile(signal);
    const addresses = address ? await account.addresses(signal) : null;
    if (addresses && (!Array.isArray(addresses) || addresses.length > 1)) throw new Error('Invalid address contract');
    return { profile, address: addresses ? addresses[0] || null : profile.address };
  }, [account, address]);
  const resource = useResource(`account:${user.id}:${address}:${revision}`, load);
  return <div className="container account-page"><nav className="breadcrumbs" aria-label="Caminho de navegação"><a href="#/">Início</a><span>›</span><span>Minha conta</span></nav>
    <div className="account-layout"><AccountNav address={address} />{resource.status !== 'success' ? <AsyncState resource={resource} label="sua conta" /> :
      address ? <AddressForm key={`${user.id}:${resource.data.address?.id || 'new'}`} address={resource.data.address}
        onSave={async (data, id) => { const result = await account.saveAddress(data, id); if (!id) setRevision(value => value + 1); return result; }}
        onDelete={async id => { await account.deleteAddress(id); setRevision(value => value + 1); }} /> :
        <ProfileForm profile={resource.data.profile} onSave={data => account.updateProfile(data)} />}</div>
  </div>;
}
