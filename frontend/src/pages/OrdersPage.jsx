import { useCallback } from 'react';
import { useRuntime } from '../contexts/RuntimeContext.jsx';
import { useResource } from '../hooks/useResource.js';
import { useCheckout } from '../hooks/useCheckout.js';
import { AccountNav } from './AccountPage.jsx';
import { AsyncState } from '../components/AsyncState.jsx';
import { PurchaseSummary } from '../components/PurchaseSummary.jsx';
import { formatMoney } from '../cart/presentation.js';
import { ConfirmedPaymentDemo } from '../components/ConfirmedPaymentDemo.jsx';

export function OrdersPage({ hash }) {
  const { orders } = useRuntime();
  const input = new URLSearchParams(hash.split('?')[1] || '').get('page') || '1';
  const page = /^[1-9]\d*$/.test(input) && Number(input) <= 2147483647 ? Number(input) : 1;
  const load = useCallback(signal => orders.list(page, signal), [orders, page]);
  const resource = useResource(`orders:${page}`, load);
  return <div className="container account-page orders-page"><nav className="breadcrumbs"><a href="#/conta">Minha conta</a><span>›</span><span>Meus pedidos</span></nav>
    <div className="account-layout"><AccountNav orders /><section className="account-card"><h1>Meus pedidos</h1>
      {resource.status !== 'success' ? <AsyncState resource={resource} label="seus pedidos" /> : resource.data.items.length ? <>
        <div className="orders-table"><table><thead><tr><th>Pedido</th><th>Data</th><th>Valor total</th><th>Status</th><th>Detalhes</th></tr></thead>
          <tbody>{resource.data.items.map(order => <tr key={order.id}><td>#{order.id}</td><td>{new Date(order.created_at).toLocaleDateString('pt-BR')}</td>
            <td>{formatMoney(order.total)}</td><td><span className="stock-badge available">{order.status}</span></td><td><a className="text-link" href={`#/pedido/${order.id}`}>Ver detalhes</a></td></tr>)}</tbody></table></div>
        <nav className="pagination" aria-label="Paginação de pedidos">{page > 1 && <a href={`#/pedidos?page=${page - 1}`}>← Anterior</a>}
          <span>Página {page}</span>{page * 12 < resource.data.total && <a href={`#/pedidos?page=${page + 1}`}>Próxima →</a>}</nav>
      </> : <div className="empty-state"><p>Nenhum pedido encontrado nesta página.</p><a href={page > 1 ? '#/pedidos' : '#/catalogo'} className="button button-outline">{page > 1 ? 'Primeira página' : 'Explorar produtos'}</a></div>}
    </section></div></div>;
}
export function OrderPage({ id, confirmation = false }) {
  const { orders } = useRuntime(), checkout = useCheckout();
  const load = useCallback(async signal => {
    try { return { order: await orders.detail(id, signal) }; }
    catch (error) { if (error.status === 404) return { missing: true }; throw error; }
  }, [orders, id]);
  const resource = useResource(`order:${id}`, load);
  if (resource.status !== 'success') return <div className="container checkout-page"><AsyncState resource={resource} label="o pedido" /></div>;
  if (resource.data.missing) return <section className="container empty-state"><h1>Pedido não encontrado</h1><a href="#/pedidos">Consultar meus pedidos</a></section>;
  const order = resource.data.order;
  const paymentDemo = confirmation && ['PIX', 'BOLETO'].includes(order.payment_method);
  return <div className="container checkout-page"><nav className="breadcrumbs"><a href="#/pedidos">Meus pedidos</a><span>›</span><span>#{order.id}</span></nav>
    <header className="order-heading"><span className="stock-badge available">{order.status}</span><h1>{confirmation ? 'Pedido confirmado!' : 'Detalhes do pedido'}</h1>
      <p>Pedido #{order.id} · {new Date(order.created_at).toLocaleString('pt-BR')}</p><p>Pagamento exclusivamente simulado. Nenhuma cobrança foi realizada.</p></header>
    {confirmation && checkout.orderId === order.id && checkout.cleanup && checkout.cleanup !== 'done' && <p className="form-notice" role="status">
      {checkout.cleanup === 'preserved' ? 'Alterações posteriores no carrinho foram preservadas. Confira os itens antes de uma nova compra.' : 'O pedido está confirmado. Confira o carrinho: a limpeza automática não foi confirmada e não será repetida para proteger alterações posteriores.'}</p>}
    {paymentDemo && <ConfirmedPaymentDemo key={`${order.id}:${order.payment_method}`} order={order} />}
    <PurchaseSummary purchase={order} address={order.address} payment={order.payment_method} />
    {!paymentDemo && <div className="checkout-actions"><a className="button" href="#/pedidos">Meus pedidos</a><a className="button button-outline" href="#/catalogo">Continuar comprando</a></div>}
  </div>;
}
