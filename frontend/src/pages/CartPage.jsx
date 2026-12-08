import { useCallback, useEffect, useRef, useState } from 'react';
import { useRuntime } from '../contexts/RuntimeContext.jsx';
import { useCartView } from '../hooks/useCartView.js';
import { useResource } from '../hooks/useResource.js';
import { cartMetadata } from '../cart/metadata.js';
import { cartFingerprint, variantKey, cartMessage, pricesChanged } from '../cart/presentation.js';
import { CartItem } from '../components/CartItem.jsx';
import { CartSummary } from '../components/CartSummary.jsx';
import { catalogHref } from '../catalog/query.js';
import { useSession } from '../hooks/useSession.js';
import { checkoutMessage } from '../checkout/model.js';

export function CartPage({ navigate }) {
  const state = useCartView({ refresh: true });
  const { catalog, checkoutFor } = useRuntime();
  const session = useSession();
  const [checkoutError, setCheckoutError] = useState(null);
  const ids = JSON.stringify([...new Set((state.cart?.items || []).map(item => item.product_id))]);
  const load = useCallback(signal => cartMetadata(catalog, JSON.parse(ids).map(product_id => ({ product_id })), signal), [catalog, ids]);
  const metadata = useResource(`cart-products:${ids}`, load);
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const refresh = () => state.view.refresh().catch(() => {});
  const operation = (method, ...args) => state.view[method](...args);
  const fingerprint = cartFingerprint(state.cart);
  return <div className="container cart-page"><nav className="breadcrumbs" aria-label="Caminho de navegação">
    <a href="#/">Início</a><span>›</span><span>Carrinho</span></nav>
    <div className="section-heading"><div><span className="eyebrow">SUA PRÓXIMA VIAGEM</span><h1>Seu carrinho</h1></div>
      <a className="text-link" href={catalogHref()}>← Continuar comprando</a></div>
    {state.error || !state.cart ? <section className="empty-state" role="alert"><h2>Carrinho local indisponível</h2>
      <p>{cartMessage(state.error)}</p><p>Nenhum dado local foi descartado.</p></section> : !state.cart.items.length ?
      <section className="empty-state"><span className="empty-symbol" aria-hidden="true">↗</span><h2>Seu carrinho está vazio</h2>
        <p>Explore os artigos da loja e encontre o que vai acompanhar você.</p><a className="button" href={catalogHref()}>Explorar produtos</a></section> : <>
        {state.message && <p className="success-message" role="status">{state.message}</p>}
        {checkoutError && <p className="form-error" role="alert">{checkoutMessage(checkoutError)}</p>}
        {state.operationError && <div className="cart-alert" role="alert"><p>{cartMessage(state.operationError)}</p>
          <button className="text-button" type="button" onClick={refresh}>Tentar cotação novamente</button></div>}
        <div className="cart-layout"><section className="cart-lines" aria-label="Itens do carrinho" aria-busy={state.status === 'loading'}>
          {state.cart.items.map(item => <CartItem key={`${variantKey(item)}:${item.quantity}`} item={item}
            product={metadata.data?.[item.product_id]?.product} missing={metadata.data?.[item.product_id]?.unavailable}
            quoteLine={state.quote?.items.find(line => variantKey(line) === variantKey(item))} cart={state.cart}
            busy={state.status === 'loading'} onUpdate={(...args) => operation('updateQuantity', ...args)}
            onRemove={(...args) => operation('remove', ...args)} />)}
        </section><CartSummary quote={state.status === 'ready' ? state.quote : null} busy={state.status === 'loading'} onRefresh={refresh}
          onProceed={async () => {
            setCheckoutError(null);
            try {
              const result = await state.view.refresh();
              if (mounted.current && result.quote?.can_proceed && !pricesChanged(state.quote, result.quote) &&
                  cartFingerprint(result.cart) === fingerprint) {
                if (session.status === 'authenticated') await checkoutFor(session.user.id).startFromCart();
                if (mounted.current) navigate('#/checkout');
              }
            } catch (error) { if (mounted.current) setCheckoutError(error); }
          }} /></div>
      </>}
  </div>;
}
