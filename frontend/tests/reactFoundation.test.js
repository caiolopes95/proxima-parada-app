import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';
import { createRuntime } from '../src/services/runtime.js';

test('runtime composes session and unchanged cart store; storage failure is explicit', () => {
  const previousStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const previousChannel = globalThis.BroadcastChannel;
  globalThis.BroadcastChannel = undefined;
  const data = new Map();
  Object.defineProperty(globalThis, 'localStorage', { configurable: true,
    value: { getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value) } });
  try {
    const runtime = createRuntime();
    assert.deepEqual(runtime.cart.getSnapshot().cart, { version: 1, items: [] });
    assert.equal(runtime.cartError, null); runtime.dispose();
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, get() { throw new Error('private'); } });
    const failed = createRuntime();
    assert.equal(failed.cart, undefined); assert.match(failed.cartError, /indisponível/); failed.dispose();
  } finally {
    if (previousStorage) Object.defineProperty(globalThis, 'localStorage', previousStorage);
    else delete globalThis.localStorage;
    globalThis.BroadcastChannel = previousChannel;
  }
});

test('React renders technical shell, provider hooks and unavailable cart without personal data', async () => {
  // Vite's own SSR loader validates JSX without adding a test rendering dependency.
  const browser = new EventTarget(); browser.location = { hash: '#/' };
  const previousWindow = globalThis.window; globalThis.window = browser;
  const server = await createServer({ server: { middlewareMode: true, watch: null, ws: false, hmr: false },
    appType: 'custom' });
  try {
    const { RuntimeProvider } = await server.ssrLoadModule('/src/contexts/RuntimeContext.jsx');
    const { FoundationPage } = await server.ssrLoadModule('/src/pages/FoundationPage.jsx');
    const { IntegrationPage } = await server.ssrLoadModule('/src/pages/IntegrationPage.jsx');
    const { default: App } = await server.ssrLoadModule('/src/App.jsx');
    const { useSession } = await server.ssrLoadModule('/src/hooks/useSession.js');
    const { useCart } = await server.ssrLoadModule('/src/hooks/useCart.js');
    const state = Object.freeze({ status: 'anonymous', user: null });
    const cartState = Object.freeze({ cart: { version: 1, items: [] }, error: null });
    const session = { getSnapshot: () => state, subscribe: () => () => {}, request: () => assert.fail('SSR must not fetch') };
    const render = (Component, runtime = { session }) => renderToStaticMarkup(
      createElement(RuntimeProvider, { runtime }, createElement(Component)));
    assert.match(renderToStaticMarkup(createElement(FoundationPage)), /8.1/);
    const shell = render(App);
    assert.match(shell, /Próxima Parada/); assert.match(shell, /Explore por categoria/);
    const { TechnicalNavigation } = await server.ssrLoadModule('/src/components/TechnicalNavigation.jsx');
    assert.match(renderToStaticMarkup(createElement(TechnicalNavigation)), /#\/integration/);
    assert.match(renderToStaticMarkup(createElement(TechnicalNavigation)), /#\/foundation/);
    const integration = render(IntegrationPage);
    assert.match(integration, /anonymous/); assert.match(integration, /indisponível/);
    assert.match(render(IntegrationPage, { session, cart: { getSnapshot: () => cartState, subscribe: () => () => {} } }),
      /Persistência do carrinho: disponível/);
    function Consumers() {
      const auth = useSession(); const cart = useCart();
      return createElement('p', null, `${auth.status}:${cart.cart?.items.length ?? 'unavailable'}`);
    }
    assert.match(render(Consumers), /anonymous:unavailable/);
    assert.throws(() => renderToStaticMarkup(createElement(Consumers)), /RuntimeProvider ausente/);
  } finally {
    await server.close();
    if (previousWindow === undefined) delete globalThis.window;
    else globalThis.window = previousWindow;
  }
});
