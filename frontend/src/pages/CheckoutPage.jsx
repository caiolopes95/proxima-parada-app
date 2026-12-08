import { useCallback, useState } from 'react';
import { useRuntime } from '../contexts/RuntimeContext.jsx';
import { useResource } from '../hooks/useResource.js';
import { useCheckout } from '../hooks/useCheckout.js';
import { useCart } from '../hooks/useCart.js';
import { AddressForm } from './AccountPage.jsx';
import { DeliveryAddress, PurchaseSummary } from '../components/PurchaseSummary.jsx';
import { AsyncState } from '../components/AsyncState.jsx';
import { checkoutMessage } from '../checkout/model.js';
import { PaymentStep, InstallmentDetails } from '../components/PaymentStep.jsx';

export function CheckoutPage({ navigate }) {
  const { account } = useRuntime(), checkout = useCheckout(), { cart, error: cartError } = useCart();
  const [step, setStep] = useState(1), [editing, setEditing] = useState(false), [payment, setPayment] = useState(''), [busy, setBusy] = useState(false);
  const [installments, setInstallments] = useState(null);
  const loadAddress = useCallback(async signal => {
    const addresses = await account.addresses(signal);
    if (!Array.isArray(addresses) || addresses.length > 1) throw new Error('Invalid address response');
    return addresses[0] || null;
  }, [account]);
  const address = useResource('checkout-address', loadAddress);
  const recovery = ['pending', 'sending', 'confirmed', 'rejected', 'blocked'].includes(checkout.status);
  const confirm = async () => {
    setBusy(true);
    try { const order = await (recovery ? checkout.manager.recover() : checkout.manager.confirm()); navigate(`#/confirmacao/${order.id}`); }
    catch { /* Sanitized state is published by the controller. */ }
    finally { setBusy(false); }
  };
  return <div className="container checkout-page"><nav className="breadcrumbs" aria-label="Caminho"><a href="#/carrinho">Carrinho</a><span>›</span><span>Checkout</span></nav>
    <h1>Finalize sua compra simulada</h1><p className="form-description">Frete gratuito. Nenhum pagamento real ou dado de cartão será processado.</p>
    {checkout.error && <p className="form-error" role="alert">{checkoutMessage(checkout.error)}</p>}
    {recovery ? <section className="account-card recovery-panel"><h2>{checkout.status === 'confirmed' ? 'Pedido já confirmado' : checkout.status === 'rejected' ? 'Compra não confirmada' : 'Verifique a confirmação desta compra'}</h2>
      <p>{checkout.status === 'rejected' ? 'Revise os dados antes de iniciar outra tentativa.' : checkout.status === 'confirmed' ?
        'Consulte o pedido existente. Nenhuma nova compra será criada.' : 'O pedido pode ter sido criado. A recuperação repete a mesma identificação e o mesmo conteúdo, sem duplicar a compra.'}</p>
      <button className="button" disabled={busy || checkout.status === 'sending' || checkout.status === 'blocked' || checkout.status === 'rejected'} onClick={confirm}>
        {busy ? 'Consultando…' : checkout.status === 'confirmed' ? 'Ver confirmação existente' : 'Recuperar confirmação'}</button>
      {['confirmed', 'rejected'].includes(checkout.status) && <button className="text-button" disabled={busy} onClick={async () => { try { await checkout.manager.reset(); setStep(1); } catch {} }}>Iniciar nova compra após revisão</button>}
      <a className="text-link" href="#/pedidos">Consultar meus pedidos →</a>
    </section> : cartError || !cart?.items.length ? <section className="empty-state"><h2>{cartError ? 'Carrinho indisponível' : 'Seu carrinho está vazio'}</h2><a className="button" href="#/carrinho">Voltar ao carrinho</a></section> : <>
      <ol className="checkout-steps" aria-label="Etapas do checkout">{['Endereço', 'Pagamento', 'Revisão'].map((label, index) => <li key={label} aria-current={step === index + 1 ? 'step' : undefined}><b>{index + 1}</b>{label}</li>)}</ol>
      {step === 1 && <section className="checkout-stage"><h2>Endereço de entrega</h2>
        {address.status !== 'success' ? <AsyncState resource={address} label="seu endereço" /> : editing || !address.data ?
          <AddressForm key={address.data?.id || 'new'} address={address.data} onSave={async (data, id) => { await account.saveAddress(data, id); setEditing(false); address.retry(); }} /> :
          <><DeliveryAddress address={address.data} /><div className="checkout-actions"><button className="button" onClick={() => setStep(2)}>Continuar para pagamento →</button>
            <button className="text-button" onClick={() => setEditing(true)}>Atualizar endereço</button></div></>}
      </section>}
      {step === 2 && <PaymentStep payment={payment} onSelect={value => { setPayment(value); setInstallments(null); }} cart={cart}
        addressId={address.data?.id} busy={busy} onBack={() => setStep(1)} onReview={async count => {
          setBusy(true);
          try { await checkout.manager.review(address.data.id, payment); setInstallments(count); setStep(3); return true; }
          catch { return false; } finally { setBusy(false); }
        }} />}
      {step === 3 && checkout.preview && <><PurchaseSummary purchase={checkout.preview.cart} address={checkout.preview.address} payment={checkout.preview.payment_method} />
        {checkout.preview.payment_method === 'CREDIT_CARD' && installments && <section className="review-installments"><h2>Parcelamento simulado: {installments}x sem juros</h2>
          <InstallmentDetails total={checkout.preview.cart.total} count={installments} />
          <p className="field-note">Somente para esta revisão. O parcelamento não é persistido no pedido ou no histórico.</p></section>}
        <p className="purchase-note">Esta prévia não reserva estoque. Valores e disponibilidade são conferidos novamente na confirmação.</p>
        <div className="checkout-actions"><button className="button confirm-order" disabled={busy} onClick={confirm}>{busy ? 'Confirmando…' : 'Confirmar pedido simulado'}</button>
          <button className="text-button" disabled={busy} onClick={() => setStep(2)}>Voltar ao pagamento</button></div></>}
    </>}
  </div>;
}
