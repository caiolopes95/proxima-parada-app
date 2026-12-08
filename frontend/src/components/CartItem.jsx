import { useState } from 'react';
import { productHref } from '../routing/router.js';
import { ProductColorImage } from './ProductColorImage.jsx';
import { QuantityControl } from './QuantityControl.jsx';
import { formatMoney, validateQuantity, otherUnits } from '../cart/presentation.js';

export function CartItem({ item, product, missing, quoteLine, cart, busy, onUpdate, onRemove }) {
  const [quantity, setQuantity] = useState(String(item.quantity));
  const [error, setError] = useState('');
  const stock = quoteLine?.stock ?? product?.stock;
  const max = Number.isInteger(stock) ? Math.max(0, stock - otherUnits(cart, item)) : undefined;
  const name = quoteLine?.name || product?.name || (missing ? 'Produto indisponível' : 'Produto aguardando consulta');
  return <article className="cart-item">
    <a className="cart-item-image" href={productHref(item.product_id)} aria-label={`Abrir ${name}`}>
      <ProductColorImage sku={product?.sku || quoteLine?.sku || item.sku} color={item.color}
        path={quoteLine?.image_url || product?.image_url} name={name} width="130" height="130" loading="lazy" decoding="async" /></a>
    <div className="cart-item-info"><h2><a href={productHref(item.product_id)}>{name}</a></h2>
      <p>Cor selecionada: {item.color || 'Não selecionada'}</p>
      {(quoteLine?.size || product?.size) && <p>Tamanho: {quoteLine?.size || product.size}</p>}
      <p className="detail-sku">Referência: {item.sku || `ID ${item.product_id}`}</p>
      {(missing || stock === 0) && <p className="field-error">{missing ? 'Produto não disponível para compra.' : 'Produto esgotado.'} Remova o item para continuar.</p>}
      <form onSubmit={async event => {
        event.preventDefault(); setError('');
        try { await onUpdate(item, validateQuantity(quantity, stock, otherUnits(cart, item))); }
        catch (failure) { if (failure instanceof Error) setError(failure.message); }
      }}>
        <QuantityControl label={`Quantidade de ${name}`} value={quantity} onChange={setQuantity} max={max || undefined} disabled={busy || missing || stock === 0} />
        <button className="text-button" type="submit" disabled={busy || missing || stock === 0}>Atualizar quantidade</button>
      </form>
      {error && <p role="alert" className="field-error">{error}</p>}
      <button className="remove-item" type="button" disabled={busy} onClick={() => { void onRemove(item).catch(() => {}); }}
        aria-label={`Remover ${name}, cor ${item.color || 'não selecionada'}`}>Remover item</button>
    </div>
    <div className="cart-line-prices">{quoteLine ? <><span>{formatMoney(quoteLine.unit_price)} / unidade</span>
      <strong>{formatMoney(quoteLine.line_total)}</strong><small>Subtotal do item</small></> : <span>Valor aguardando cotação</span>}</div>
  </article>;
}
