import { formatMoney } from '../cart/presentation.js';
import { PAYMENT_METHODS } from '../checkout/model.js';
export function DeliveryAddress({ address }) {
  return <address className="delivery-address">{address.street}, {address.number}{address.complement ? ` — ${address.complement}` : ''}<br />
    {address.neighborhood} · {address.city}/{address.state}<br />CEP {address.postal_code}</address>;
}
export function PurchaseSummary({ purchase, address, payment }) {
  return <section className="purchase-summary"><h2>Resumo da compra</h2>
    <div className="review-lines">{purchase.items.map(item => <article key={`${item.product_id}:${item.color}`}>
      <div><strong>{item.name}</strong><p>Cor: {item.color} · Tamanho: {item.size}</p><p>Quantidade: {item.quantity} · {formatMoney(item.unit_price)} / unidade</p></div>
      <strong>{formatMoney(item.line_total)}</strong></article>)}</div>
    <dl className="review-totals"><dt>Subtotal</dt><dd>{formatMoney(purchase.subtotal)}</dd><dt>Frete gratuito</dt><dd>{formatMoney(purchase.shipping_total)}</dd>
      <dt>Total</dt><dd>{formatMoney(purchase.total)}</dd></dl>
    {address && <><h3>Endereço de entrega</h3><DeliveryAddress address={address} /></>}
    {payment && <p className="payment-note">Pagamento: {PAYMENT_METHODS.find(([key]) => key === payment)?.[1]} — exclusivamente simulado, sem cobrança.</p>}
  </section>;
}
