import { useEffect, useRef } from 'react';
export function AdminConfirmation({ title, children, busy, blocked = false, onConfirm, onCancel }) {
  const button = useRef(null);
  useEffect(() => {
    const before = document.activeElement, region = button.current?.closest('.admin-content');
    button.current?.focus();
    return () => {
      if (before?.isConnected) before.focus();
      else region?.querySelector('form button:not(:disabled)')?.focus();
    };
  }, []);
  return <section className="admin-confirmation" role="alertdialog" aria-labelledby="admin-confirm-title" aria-describedby="admin-confirm-description"
    onKeyDown={event => { if (event.key === 'Escape' && !busy && !blocked) onCancel(); }}>
    <h2 id="admin-confirm-title">{title}</h2><div id="admin-confirm-description">{children}</div>
    <div className="checkout-actions"><button ref={button} className="button" type="button" disabled={busy || blocked} onClick={onConfirm}>{busy ? 'Salvando…' : blocked ? 'Consulte a listagem' : 'Confirmar alteração'}</button>
      <button className="text-button" type="button" disabled={busy || blocked} onClick={onCancel}>Cancelar</button></div>
  </section>;
}
