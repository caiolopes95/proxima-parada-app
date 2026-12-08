import { useCart } from '../hooks/useCart.js';
import { Icon } from './Icon.jsx';
export function CartLink() {
  const { cart } = useCart();
  const count = cart?.items.reduce((sum, item) => sum + item.quantity, 0);
  return <a className="header-cart" href="#/carrinho" aria-label={`Ver carrinho${count === undefined ? '' : `, ${count} itens`}`}>
    <Icon name="cart" /><span>Carrinho</span>{count > 0 && <b>{count}</b>}
  </a>;
}
