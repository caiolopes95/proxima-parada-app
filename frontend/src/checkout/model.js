export const PAYMENT_METHODS = Object.freeze([['PIX', 'PIX'], ['BOLETO', 'Boleto'], ['CREDIT_CARD', 'Cartão de crédito']]);
export class CheckoutError extends Error {
  constructor(code) { super('Não foi possível concluir esta operação.'); this.code = code; }
}
export function checkoutBody(cart, addressId, payment) {
  if (!cart?.items?.length || cart.items.length > 100) throw new CheckoutError('EMPTY_CART');
  if (!Number.isSafeInteger(addressId) || addressId < 1) throw new CheckoutError('ADDRESS_REQUIRED');
  if (!PAYMENT_METHODS.some(([value]) => value === payment)) throw new CheckoutError('PAYMENT_REQUIRED');
  return { items: cart.items.map(item => {
    if (!Number.isSafeInteger(item.product_id) || item.product_id < 1 || !Number.isInteger(item.quantity) || item.quantity < 1 ||
      item.quantity > 2147483647 || typeof item.color !== 'string' || !item.color) throw new CheckoutError('INVALID_CART');
    return { product_id: item.product_id, color: item.color, quantity: item.quantity };
  }), address_id: addressId, payment_method: payment };
}
const money = value => typeof value === 'string' && /^(0|[1-9]\d*)\.\d{2}$/.test(value);
export function validOrder(order) {
  if (!Number.isSafeInteger(order?.id) || order.id < 1 || order.status !== 'Concluído' || order.payment_simulated !== true ||
    order.currency !== 'BRL' || !money(order.total) || !money(order.subtotal) || order.shipping_total !== '0.00' ||
    !Array.isArray(order.items) || !order.items.length || order.items.some(item => !money(item.unit_price) || !money(item.line_total) || !Number.isSafeInteger(item.quantity)) ||
    !order.address || !order.buyer || !PAYMENT_METHODS.some(([value]) => value === order.payment_method)) throw new CheckoutError('INVALID_ORDER');
  return order;
}
export function validPreview(value) {
  const cart = value?.cart;
  if (value?.order_created !== false || value.payment_simulated !== true || cart?.stock_reserved !== false ||
    cart.can_proceed !== true || cart.currency !== 'BRL' || !money(cart.total) || !money(cart.subtotal) || cart.shipping_total !== '0.00' ||
    !Array.isArray(cart.items) || !cart.items.length || !value.address) throw new CheckoutError('INVALID_PREVIEW');
  return value;
}
export function previewSignature(value) {
  return JSON.stringify({ items: value.cart.items.map(({ product_id, color, quantity, unit_price, line_total }) =>
    ({ product_id, color, quantity, unit_price, line_total })), subtotal: value.cart.subtotal,
    total: value.cart.total, address: value.address, payment_method: value.payment_method });
}
export function orderMatchesBody(order, body) {
  const key = item => JSON.stringify([item.product_id, item.color.normalize('NFC').toLocaleLowerCase('pt-BR')]);
  const lines = new Map(order.items.map(item => [key(item), item.quantity]));
  return order.payment_method === body.payment_method && lines.size === body.items.length &&
    body.items.every(item => lines.get(key(item)) === item.quantity);
}
export function checkoutMessage(error) {
  const code = error?.reason || error?.code;
  const messages = {
    EMPTY_CART: 'Seu carrinho está vazio.', ADDRESS_REQUIRED: 'Cadastre ou atualize seu endereço antes de continuar.',
    PAYMENT_REQUIRED: 'Selecione uma forma de pagamento simulado.', INVALID_CART: 'Revise as quantidades e cores do carrinho.',
    CART_CHANGED: 'O carrinho mudou. Revise novamente antes de confirmar.',
    REVIEW_REQUIRED: 'Revise novamente os dados da compra antes de confirmar.',
    PREVIEW_CHANGED: 'Valores ou endereço foram atualizados. Confira a nova revisão e confirme novamente.',
    CHECKOUT_BUSY: 'Outra confirmação está em andamento. Aguarde antes de tentar recuperar.',
    CHECKOUT_STORAGE: 'Não foi possível guardar a identificação desta compra com segurança. Nenhum novo envio foi iniciado.',
    CHECKOUT_STORAGE_AFTER_SEND: 'A tentativa já foi enviada, mas não foi possível atualizar seu registro local. Consulte seus pedidos. Preserve esta página para recuperar a mesma tentativa quando o armazenamento estiver disponível; não confirme como compra nova.',
    CHECKOUT_LOCKS: 'Este navegador não permite confirmação segura entre abas.',
    UNKNOWN_RESULT: 'A resposta não foi confirmada. O pedido pode ter sido criado. Recupere a confirmação com a mesma identificação; não inicie outra compra.',
    ATTEMPT_CHANGED: 'Esta tentativa não corresponde mais ao registro compartilhado entre abas. Nenhuma nova compra foi enviada por esta recuperação. Consulte seus pedidos e recarregue a página antes de continuar.',
    INSUFFICIENT_STOCK: 'O estoque mudou. Revise o carrinho antes de tentar novamente.',
    OUT_OF_STOCK: 'Um produto esgotou. Revise o carrinho.', PRODUCT_UNAVAILABLE: 'Um produto não está mais disponível.',
    ADDRESS_NOT_FOUND: 'O endereço não está mais disponível. Atualize seus dados.',
    IDEMPOTENCY_KEY_REUSED: 'A identificação desta compra já foi usada com outro conteúdo. Consulte seus pedidos; não repita como uma compra nova.',
    ORDER_TOTAL_LIMIT: 'O valor do pedido supera o limite permitido.',
    SESSION_CHANGED: 'A sessão mudou. Entre novamente na mesma conta para recuperar sua compra.',
  };
  if (messages[code]) return messages[code];
  if (error?.status === 401) return 'Sua sessão expirou. Entre novamente para recuperar ou continuar a compra.';
  if (error?.status === 422) return 'Confira endereço, itens e pagamento. A API recusou os dados.';
  return 'O serviço está indisponível. Tente novamente sem alterar a identificação da compra.';
}
