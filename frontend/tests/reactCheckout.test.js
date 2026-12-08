import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';

test('checkout and orders render accessible protected/recovery states and official decimal summary', async () => {
  const server = await createServer({ server: { middlewareMode: true, watch: null, ws: false, hmr: false }, appType: 'custom' });
  try {
    const load = async (file, name) => (await server.ssrLoadModule(`/src/${file}.jsx`))[name];
    const Provider = await load('contexts/RuntimeContext', 'RuntimeProvider');
    const LogoutProvider = await load('components/LogoutControl', 'LogoutProvider');
    const Checkout = await load('pages/CheckoutPage', 'CheckoutPage');
    const Orders = await load('pages/OrdersPage', 'OrdersPage');
    const Order = await load('pages/OrdersPage', 'OrderPage');
    const Summary = await load('components/PurchaseSummary', 'PurchaseSummary');
    const state = Object.freeze({ status: 'idle' });
    const manager = { getSnapshot: () => state, subscribe: () => () => {} };
    const runtime = { session: { getSnapshot: () => ({ status: 'authenticated', user: { id: 1 } }), subscribe: () => () => {} },
      cart: { getSnapshot: () => ({ cart: { version: 1, items: [] }, error: null }), subscribe: () => () => {} },
      checkoutFor: () => manager, account: {}, orders: {} };
    const render = (Component, props = {}, context = runtime) => renderToStaticMarkup(createElement(Provider,
      { runtime: context }, createElement(LogoutProvider, { navigate() {} }, createElement(Component, props))));
    assert.match(render(Checkout, { navigate() {} }), /Seu carrinho está vazio/);
    for (const status of ['pending', 'sending', 'confirmed', 'rejected', 'blocked']) {
      const context = { ...runtime, checkoutFor: () => ({ ...manager, getSnapshot: () => ({ status }) }) };
      const html = render(Checkout, { navigate() {} }, context);
      assert.match(html, /recovery-panel/); assert.match(html, /Consultar meus pedidos/);
      assert.doesNotMatch(html, /Seu carrinho está vazio/);
      if (status === 'pending') { assert.match(html, /Recuperar confirmação/); assert.doesNotMatch(html, /Iniciar nova compra/); }
    }
    const html = render(Summary, { purchase: { items: [{ product_id: 1, name: '<API>', color: 'Azul', size: 'M', quantity: 2,
      unit_price: '19.90', line_total: '39.80' }], subtotal: '39.80', total: '39.80', shipping_total: '0.00' },
      address: { postal_code: '01001000', street: 'Rua teste', number: '1' }, payment: 'CREDIT_CARD' });
    assert.match(html, /&lt;API&gt;/); assert.match(html, /39,80/); assert.match(html, /Frete gratuito/);
    assert.match(html, /exclusivamente simulado/); assert.doesNotMatch(html, /<input/);
    assert.match(render(Orders, { hash: '#/pedidos?page=2' }), /Carregando seus pedidos/);
    assert.match(render(Order, { id: '1' }), /Carregando o pedido/);
  } finally { await server.close(); }
});
