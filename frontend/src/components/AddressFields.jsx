import { useEffect, useRef, useState } from 'react';
import { useRuntime } from '../contexts/RuntimeContext.jsx';
import { accountMessage, STATES, postalCode } from '../account/forms.js';

const fields = [['street', 'Rua', 200, 'address-line1'], ['number', 'Número', 30, 'off'],
  ['complement', 'Complemento (opcional)', 200, 'address-line2'], ['neighborhood', 'Bairro', 100, 'off'],
  ['city', 'Cidade', 100, 'address-level2']];
export function AddressFields({ initial = {}, disabled = false }) {
  const { account } = useRuntime();
  const [address, setAddress] = useState(initial);
  const [lookup, setLookup] = useState({ busy: false, message: '' });
  const pending = useRef(null);
  const version = useRef(0);
  useEffect(() => () => { version.current++; pending.current?.abort(); }, []);
  function change(name, value) {
    version.current++; pending.current?.abort();
    setLookup({ busy: false, message: '' });
    setAddress(current => ({ ...current, [name]: value }));
  }
  async function findPostal() {
    pending.current?.abort(); const controller = new AbortController(); pending.current = controller;
    const current = ++version.current;
    setLookup({ busy: true, message: '' });
    try {
      const code = postalCode(address.postal_code);
      const result = await account.postal(code, controller.signal);
      if (controller.signal.aborted || current !== version.current) return;
      setAddress(previous => ({ ...previous, postal_code: code, ...Object.fromEntries(
        ['street', 'neighborhood', 'city', 'state'].filter(name => result[name]).map(name => [name, result[name]])) }));
      setLookup({ busy: false, message: 'Endereço consultado. Confira os dados e informe o número.' });
    } catch (error) {
      if (!controller.signal.aborted && current === version.current) setLookup({ busy: false, message: accountMessage(error, 'postal') });
    }
  }
  return <fieldset className="address-fields" disabled={disabled}><legend>Endereço</legend>
    <div className="postal-row"><label>CEP<input name="postal_code" value={address.postal_code || ''} onChange={event => change('postal_code', event.target.value)}
      required inputMode="numeric" maxLength="9" autoComplete="postal-code" placeholder="00000-000" /></label>
      <button type="button" className="button button-outline" disabled={lookup.busy} onClick={findPostal}>{lookup.busy ? 'Consultando…' : 'Buscar CEP'}</button></div>
    {lookup.message && <p className="form-notice" role="status">{lookup.message}</p>}
    <div className="address-grid">{fields.map(([name, label, max, autocomplete]) => <label key={name}>{label}
      <input name={name} maxLength={max} required={name !== 'complement'} value={address[name] || ''} autoComplete={autocomplete}
        onChange={event => change(name, event.target.value)} /></label>)}
      <label>Estado<select name="state" required value={address.state || ''} autoComplete="address-level1" onChange={event => change('state', event.target.value)}>
        <option value="">Selecione a UF</option>{STATES.map(state => <option key={state} value={state}>{state}</option>)}</select></label>
    </div><p className="field-note">Se a consulta de CEP estiver indisponível, preencha o endereço manualmente.</p>
  </fieldset>;
}
