import { useCallback, useEffect, useRef, useState } from 'react';
import { useRuntime } from '../contexts/RuntimeContext.jsx';
import { useResource } from '../hooks/useResource.js';
import { useCartView } from '../hooks/useCartView.js';
import { formatMoney, validateQuantity, cartMessage } from '../cart/presentation.js';
import { stockLabel } from '../catalog/presentation.js';
import { catalogHref } from '../catalog/query.js';
import { ProductColorImage } from '../components/ProductColorImage.jsx';
import { FavoriteButton } from '../components/FavoriteButton.jsx';
import { QuantityControl } from '../components/QuantityControl.jsx';
import { AsyncState } from '../components/AsyncState.jsx';
import { Icon } from '../components/Icon.jsx';
import { loadProductPage } from '../services/catalog.js';

export function ProductDetails({ product }) {
  const state = useCartView();
  const [color, setColor] = useState(product.colors.length === 1 ? product.colors[0] : '');
  const [quantity, setQuantity] = useState('1');
  const [feedback, setFeedback] = useState(null);
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const inCart = state.cart?.items.filter(item => item.product_id === product.id).reduce((sum, item) => sum + item.quantity, 0) || 0;
  const remaining = Math.max(0, product.stock - inCart);
  const stock = stockLabel(product.stock);
  const unavailable = product.stock === 0 || !state.view || Boolean(state.error);
  const pending = state.status === 'loading';
  return <div className="container product-page">
    <nav className="breadcrumbs" aria-label="Caminho de navegação"><a href="#/">Início</a><span>›</span>
      <a href={catalogHref({ category_id: product.category.id })}>{product.category.name}</a><span>›</span><span>{product.name}</span></nav>
    <div className="product-detail-layout">
      <div className={`detail-gallery ${stock.kind}`}><ProductColorImage sku={product.sku} color={color} path={product.image_url}
        name={product.name} width="520" height="520" decoding="async" caption />
        <FavoriteButton product={product} /></div>
      <section className="product-detail-info"><div className="detail-meta">
        <p><span>Categoria:</span> {product.category.name}</p><p><span>Marca:</span> {product.brand}</p>
      </div><h1>{product.name}</h1>
        <p className="detail-sku">SKU: {product.sku}</p><p className="detail-price">{formatMoney(product.price)}</p>
        <p className="detail-description">{product.description}</p>
        <dl className="product-specs">{product.size && <><dt>Tamanho</dt><dd>{product.size}</dd></>}
          {product.capacity && <><dt>Capacidade</dt><dd>{product.capacity}</dd></>}
          {product.characteristics && <><dt>Características</dt><dd>{product.characteristics}</dd></>}</dl>
        <form className="product-purchase" onSubmit={async event => {
          event.preventDefault(); setFeedback(null);
          try {
            if (unavailable) throw new Error('Este produto não pode ser adicionado ao carrinho no momento.');
            if (!product.colors.includes(color)) throw new Error('Selecione uma das cores disponíveis.');
            const amount = validateQuantity(quantity, product.stock, inCart);
            const result = await state.view.add({ product_id: product.id, sku: product.sku, size: product.size, color, quantity: amount });
            const changed = result.quote.items.some(item => item.product_id === product.id && item.unit_price !== product.price);
            if (mounted.current) setFeedback({ success: true, message: changed ? 'Produto adicionado. O preço foi atualizado na cotação; confira o carrinho.' : 'Produto adicionado ao carrinho.' });
          } catch (error) {
            if (mounted.current) setFeedback({ success: false, message: error instanceof Error ? error.message : cartMessage(error) });
          }
        }}>
          <fieldset className="color-options" disabled={unavailable || pending}><legend>{product.colors.length > 1 ? 'Selecione a cor' : 'Cor disponível'}</legend>
            {product.colors.map(option => <label key={option} className={color === option ? 'selected' : ''}>
              <input type="radio" name="product-color" value={option} checked={color === option} onChange={() => { setColor(option); setFeedback(null); }} />{option}</label>)}
          </fieldset>
          <QuantityControl value={quantity} onChange={value => { setQuantity(value); setFeedback(null); }} max={remaining || 1}
            disabled={unavailable || pending || remaining === 0} />
          <p className={`stock-badge ${stock.kind}`}><span aria-hidden="true">●</span> {stock.label}</p>
          {inCart > 0 && <p className="field-note">Você já tem {inCart} unidade(s) deste produto no carrinho, somando todas as cores.</p>}
          {state.error && <p className="field-error" role="alert">{cartMessage(state.error)}</p>}
          {feedback && <div className={feedback.success ? 'success-message' : 'field-error'} role={feedback.success ? 'status' : 'alert'}>
            {feedback.message}{feedback.success && <a href="#/carrinho">Ver carrinho →</a>}</div>}
          <button className="button add-to-cart" type="submit" disabled={unavailable || pending || remaining === 0}>
            <Icon name="cart" />{pending ? 'Validando carrinho…' : product.stock === 0 ? 'Produto esgotado' : remaining === 0 ? 'Limite disponível no carrinho' : 'Adicionar ao carrinho'}</button>
          <p className="purchase-note">Frete gratuito. Adicionar ao carrinho não reserva estoque.</p>
        </form>
      </section>
    </div>
    <a className="text-link back-to-catalog" href={catalogHref({ category_id: product.category.id })}>← Continuar explorando {product.category.name}</a>
  </div>;
}

export function ProductUnavailable({ invalidId = false }) {
  return <section className="container empty-state"><h1>{invalidId ? 'URL de produto inválida' : 'Produto não encontrado'}</h1>
    <p>{invalidId ? 'Confira o endereço e escolha um produto no catálogo.' : 'Ele pode não estar mais disponível na loja.'}</p><a className="button" href={catalogHref()}>Explorar catálogo</a></section>;
}
export function ProductPage({ id }) {
  const { catalog } = useRuntime();
  const load = useCallback(signal => loadProductPage(catalog, id, signal), [catalog, id]);
  const resource = useResource(`product:${id}`, load);
  if (resource.status !== 'success') return <div className="container product-page"><AsyncState resource={resource} label="o produto" /></div>;
  if (resource.data.invalidId || resource.data.notFound) return <ProductUnavailable invalidId={resource.data.invalidId} />;
  return <ProductDetails key={id} product={resource.data.product} />;
}
