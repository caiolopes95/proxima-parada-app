import { useCallback, useState } from 'react';
import { useRuntime } from '../contexts/RuntimeContext.jsx';
import { useResource } from '../hooks/useResource.js';
import { checkoutBody, PAYMENT_METHODS } from '../checkout/model.js';
import { cartFingerprint, formatMoney } from '../cart/presentation.js';
import { emptyDemoCard, demoDigits, maskDemoNumber, maskDemoExpiry, validateDemoCard, installmentPlan } from '../checkout/paymentDemo.js';
import { Icon } from './Icon.jsx';

export function InstallmentDetails({ total, count }) {
  const plan = installmentPlan(total, count);
  return <p className="installment-details">{plan.highCount > 0 && <>{plan.highCount} parcela(s) de {formatMoney(plan.high)} e </>}
    {plan.lowCount} parcela(s) de {formatMoney(plan.low)}. Total de {formatMoney(total)}, sem juros.
    {plan.highCount > 0 && ' Os centavos são distribuídos entre as parcelas para preservar o total.'}</p>;
}

const icons = { PIX: 'pix', BOLETO: 'barcode', CREDIT_CARD: 'payment' };
export function PaymentStep({ payment, onSelect, cart, addressId, busy, onReview, onBack }) {
  const { orders } = useRuntime();
  const [card, setCard] = useState(emptyDemoCard), [errors, setErrors] = useState({}), [count, setCount] = useState('1');
  const fingerprint = cartFingerprint(cart);
  const loadTotal = useCallback(signal => payment ? orders.preview(checkoutBody(cart, addressId, payment), signal) : Promise.resolve(null),
    [orders, cart, addressId, payment]);
  const amount = useResource(`card-total:${payment}:${addressId}:${fingerprint}`, loadTotal);
  const total = amount.status === 'success' ? amount.data?.cart.total : null;
  function change(field, value) {
    const next = { ...card, [field]: value }; setCard(next);
    if (errors[field]) setErrors(previous => ({ ...previous, [field]: validateDemoCard(next)[field] }));
  }
  function select(value) { setCard(emptyDemoCard()); setErrors({}); setCount('1'); onSelect(value); }
  const field = (key, label, props) => <label className={`demo-card-field${errors[key] ? ' has-error' : ''}`} htmlFor={`demo-${key}`}>
    {label}<input id={`demo-${key}`} name={`demo_${key}`} value={card[key]} disabled={busy} autoComplete="off" required
      aria-invalid={Boolean(errors[key])} aria-describedby={errors[key] ? `demo-${key}-error` : undefined} {...props} />
    {errors[key] && <span id={`demo-${key}-error`} className="field-error" role="alert">{errors[key]}</span>}
  </label>;
  return <section className="checkout-stage payment-stage"><h2>Pagamento simulado</h2>
    <form noValidate autoComplete="off" onSubmit={async event => {
      event.preventDefault(); if (busy) return;
      if (payment === 'CREDIT_CARD') {
        const failures = validateDemoCard(card); setErrors(failures);
        if (Object.keys(failures).length) {
          const form = event.currentTarget;
          requestAnimationFrame(() => form.querySelector('[aria-invalid="true"]')?.focus()); return;
        }
      }
      const success = await onReview(payment === 'CREDIT_CARD' ? Number(count) : null);
      if (success) { setCard(emptyDemoCard()); setErrors({}); }
    }}>
      <fieldset className="payment-options" disabled={busy}><legend>Selecione uma opção</legend>
        {PAYMENT_METHODS.map(([value, label]) => <label key={value}><input type="radio" name="payment_method" value={value} checked={payment === value} onChange={() => select(value)} />
          <Icon name={icons[value]} /><strong>{label}</strong><span>Simulado, sem cobrança</span></label>)}
      </fieldset>
      {payment === 'PIX' && <div className="payment-info"><Icon name="qr" /><div><h3>PIX demonstrativo</h3>
        <p>O pagamento será exclusivamente simulado. Este símbolo é ilustrativo: nenhum QR Code válido ou chave PIX será gerado.</p></div></div>}
      {payment === 'BOLETO' && <div className="payment-info"><Icon name="barcode" /><div><h3>Boleto demonstrativo</h3>
        <p>Nenhum boleto real será emitido. O símbolo é ilustrativo e não representa uma linha digitável válida.</p></div></div>}
      {['PIX', 'BOLETO'].includes(payment) && <div className="demo-selection-total">
        <span>Valor total atualizado da compra</span>
        {total ? <strong>{formatMoney(total)}</strong> : amount.status === 'error' ? <div role="alert">Não foi possível consultar o total.
          <button type="button" className="text-button" onClick={amount.retry}>Tentar novamente</button></div> : <p role="status">Consultando o total oficial…</p>}
        <p>{payment === 'PIX' ? 'PIX exclusivamente simulado, sem transferência de dinheiro.' : 'Boleto exclusivamente demonstrativo, sem emissão bancária.'}</p>
      </div>}
      {payment === 'CREDIT_CARD' && <div className="demo-card-section">
        <p className="demo-card-warning"><Icon name="shield" /><span><strong>Use somente dados fictícios.</strong> Esta simulação valida apenas os campos. Não há cobrança ou envio dos dados do cartão.</span></p>
        <div className="demo-card-layout"><div className="demo-card-preview" aria-label="Prévia visual do cartão fictício">
          <div className="demo-card-top"><span>PRÓXIMA PARADA</span><Icon name="payment" /></div><span className="demo-card-tag">CARTÃO FICTÍCIO · SIMULAÇÃO</span>
          <p className="demo-preview-number">{card.number || '•••• •••• •••• ••••'}</p>
          <div className="demo-preview-bottom"><div><small>TITULAR FICTÍCIO</small><strong>{card.holder || 'NOME FICTÍCIO'}</strong></div>
            <div><small>VALIDADE</small><strong>{card.expiry || 'MM/AA'}</strong></div></div>
        </div><div className="demo-card-fields">
          <button className="button button-outline demo-fill" type="button" disabled={busy} onClick={() => {
            setCard({ number: '0000 0000 0000 0000', holder: 'PESSOA FICTÍCIA', expiry: '12/00', cvv: '000' }); setErrors({}); setCount('1');
          }}>Preencher dados fictícios</button>
          {field('number', 'Número do cartão fictício', { type: 'text', inputMode: 'numeric', maxLength: 19, placeholder: '0000 0000 0000 0000', onChange: e => change('number', maskDemoNumber(e.target.value)) })}
          {field('holder', 'Nome do titular fictício', { type: 'text', minLength: 3, maxLength: 80, placeholder: 'Nome demonstrativo', onChange: e => change('holder', e.target.value) })}
          <div className="demo-card-short-fields">
            {field('expiry', 'Validade (MM/AA)', { type: 'text', inputMode: 'numeric', maxLength: 5, placeholder: 'MM/AA', onChange: e => change('expiry', maskDemoExpiry(e.target.value)) })}
            {field('cvv', 'CVV fictício', { type: 'password', inputMode: 'numeric', maxLength: 3, placeholder: '•••', onChange: e => change('cvv', demoDigits(e.target.value, 3)) })}
          </div>
          <p className="field-note">A validade verifica apenas o mês, sem conferir vencimento. O CVV não aparece na prévia do cartão.</p>
          {amount.status === 'loading' && <p className="field-note" role="status">Consultando o total oficial para o parcelamento…</p>}
          {amount.status === 'error' && <div className="form-error" role="alert">Não foi possível consultar o total.
            <button type="button" className="text-button" onClick={amount.retry}>Tentar novamente</button></div>}
          <label className="demo-card-field" htmlFor="demo-installments">Parcelamento simulado<select id="demo-installments" name="demo_installments"
            value={count} disabled={busy || !total} onChange={e => setCount(e.target.value)}>
            {Array.from({ length: 12 }, (_, i) => i + 1).map(n => <option key={n} value={n}>{n}x{total ? ` de aproximadamente ${formatMoney(installmentPlan(total, n).approximate)}` : ''} sem juros</option>)}
          </select></label>
          {total && <InstallmentDetails total={total} count={Number(count)} />}
        </div></div>
      </div>}
      <p className="purchase-note">{payment === 'CREDIT_CARD' ? 'Os dados fictícios serão descartados ao avançar ou sair desta etapa. As parcelas são demonstrativas e não serão gravadas no pedido.' : 'Não informe chave PIX, linha digitável ou dados bancários reais.'}</p>
      <div className="checkout-actions"><button className="button" type="submit" disabled={!payment || busy || (payment === 'CREDIT_CARD' && !total)}>
        {busy ? 'Consultando prévia…' : 'Revisar pedido →'}</button><button className="text-button" type="button" disabled={busy} onClick={onBack}>Voltar ao endereço</button></div>
    </form>
  </section>;
}
