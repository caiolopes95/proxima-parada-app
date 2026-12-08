import { formatMoney } from '../cart/presentation.js';
export function CartSummary({ quote, busy, onProceed, onRefresh }) {
  return <aside className="cart-summary" aria-label="Resumo do carrinho"><h2>Resumo do pedido</h2>
    {quote ? <dl><dt>Subtotal</dt><dd>{formatMoney(quote.subtotal)}</dd><dt>Frete</dt><dd className="free-shipping">{formatMoney(quote.shipping_total)}</dd>
      <dt className="summary-total">Total</dt><dd className="summary-total">{formatMoney(quote.total)}</dd></dl> :
      <p className="quote-pending" role="status">{busy ? 'Consultando os valores oficiais…' : 'Os valores serão exibidos após uma cotação válida.'}</p>}
    <button className="button" type="button" disabled={!quote?.can_proceed || busy} onClick={onProceed}>Prosseguir para Pagamento →</button>
    <button className="text-button" type="button" disabled={busy} onClick={onRefresh}>Atualizar cotação</button>
    <p className="purchase-note">Frete gratuito, sem valor mínimo. O carrinho não reserva estoque; preços e disponibilidade serão revalidados antes da compra.</p>
  </aside>;
}
