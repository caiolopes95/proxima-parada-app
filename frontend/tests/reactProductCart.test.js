import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';

test('product and cart React components render official fields, accessible controls and blocked/empty states', async () => {
  const server = await createServer({ server: { middlewareMode: true, watch: null, ws: false, hmr: false }, appType: 'custom' });
  try {
    const load = async (file, name) => (await server.ssrLoadModule(`/src/${file}.jsx`))[name];
    const Provider = await load('contexts/RuntimeContext', 'RuntimeProvider');
    const ProductDetails = await load('pages/ProductPage', 'ProductDetails');
    const ProductPage = await load('pages/ProductPage', 'ProductPage');
    const ProductUnavailable = await load('pages/ProductPage', 'ProductUnavailable');
    const CartPage = await load('pages/CartPage', 'CartPage');
    const CartSummary = await load('components/CartSummary', 'CartSummary');
    const CartItem = await load('components/CartItem', 'CartItem');
    const QuantityControl = await load('components/QuantityControl', 'QuantityControl');
    const detail = { id: 7, name: '<Nome oficial>', sku: 'ML-007', description: 'Descrição oficial', price: '123.45',
      category: { id: 3, name: 'Categoria oficial' }, colors: ['Azul', 'Preto'], size: 'Grande', capacity: '35 L',
      characteristics: 'Características oficiais', stock: 5 };
    const item = { product_id: 7, color: 'Azul', quantity: 1, sku: 'ML-007', size: 'Grande' };
    const cart = { version: 1, items: [item] };
    const quoteLine = { ...item, name: detail.name, stock: 5, unit_price: '123.45', line_total: '123.45' };
    const quote = { items: [quoteLine], subtotal: '123.45', shipping_total: '0.00', total: '123.45', can_proceed: true };
    const ready = { cart, quote, status: 'ready', error: null, operationError: null, message: '' };
    const anonymous = { status: 'anonymous', user: null };
    const runtime = { session: { getSnapshot: () => anonymous, subscribe: () => () => {} }, catalog: {}, cartView: { getSnapshot: () => ready, subscribe: () => () => {} } };
    const render = (Component, props, context = runtime) => renderToStaticMarkup(createElement(Provider, { runtime: context }, createElement(Component, props)));
    const product = render(ProductDetails, { product: detail });
    const invalid = render(ProductUnavailable, { invalidId: true });
    assert.match(invalid, /URL de produto inválida/); assert.doesNotMatch(invalid, /serviço está indisponível/);
    assert.match(render(ProductUnavailable, {}), /Produto não encontrado/);
    assert.match(product, /&lt;Nome oficial&gt;/); assert.match(product, /123,45/); assert.match(product, /Descrição oficial/);
    assert.match(product, /35 L/); assert.match(product, /Características oficiais/);
    assert.match(product, /type="radio" name="product-color" value="Azul"/);
    assert.match(product, /Adicionar ao carrinho/); assert.doesNotMatch(product, /select.*size|avaliações|Favoritos/);
    const sold = render(ProductDetails, { product: { ...detail, stock: 0 } });
    assert.match(sold, /Produto esgotado/); assert.match(sold, /disabled=""/);
    const oneColor = render(ProductDetails, { product: { ...detail, colors: ['Azul'] } });
    assert.match(oneColor, /Cor disponível/); assert.match(oneColor, /checked=""/);
    assert.match(render(ProductPage, { id: '7' }), /Carregando o produto/);
    const summary = render(CartSummary, { quote, busy: false });
    assert.match(summary, /123,45/); assert.match(summary, /0,00/); assert.match(summary, /Prosseguir para Pagamento/);
    const noQuote = render(CartSummary, { quote: null, busy: true });
    assert.doesNotMatch(noQuote, /123,45/); assert.match(noQuote, /disabled=""/);
    const row = render(CartItem, { item, product: detail, quoteLine, cart, busy: false });
    assert.match(row, /Tamanho: Grande/); assert.match(row, /Remover item/); assert.match(row, /Atualizar quantidade/);
    assert.match(row, /123,45/); assert.match(row, /#\/produto\/7/);
    assert.match(render(CartItem, { item, product: { ...detail, stock: 0 }, cart, busy: false }), /Produto esgotado/);
    assert.match(render(CartItem, { item: { ...item, color: null, sku: null }, cart, busy: false, missing: true }), /Produto indisponível/);
    const page = render(CartPage, { navigate() {} }); assert.match(page, /Seu carrinho/); assert.match(page, /Resumo do pedido/);
    const empty = { ...runtime, cartView: { getSnapshot: () => ({ ...ready, cart: { items: [] }, quote: null, status: 'empty' }), subscribe: () => () => {} } };
    assert.match(render(CartPage, { navigate() {} }, empty), /Seu carrinho está vazio/);
    assert.match(render(CartPage, { navigate() {} }, { session: runtime.session, catalog: {} }), /Carrinho local indisponível/);
    assert.match(render(QuantityControl, { value: '1', onChange() {}, max: 1 }), /aria-label="Diminuir quantidade"/);
  } finally { await server.close(); }
});
