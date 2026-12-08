import { config } from './config.js';
import { createSession } from './session.js';
import { createCartStore } from '../cart/cartStore.js';
import { createReactCart } from '../cart/reactCart.js';
import { createCatalogService } from './catalog.js';
import { createCartView } from '../cart/cartView.js';
import { createAccountService } from './account.js';
import { createOrdersService } from './orders.js';
import { createCheckout } from '../checkout/controller.js';
import { createAdminService } from './admin.js';
import { createFavorites } from './favorites.js';

export function createRuntime() {
  const session = createSession({ channel: typeof BroadcastChannel === 'function'
    ? new BroadcastChannel('proxima-parada.session.events.v1') : null });
  let cart;
  let cartError = null;
  try { cart = createReactCart(createCartStore({ apiBaseUrl: config.origin })); }
  catch { cartError = 'Carrinho local indisponível neste navegador.'; }
  const cartView = cart ? createCartView(cart) : null;
  const orders = createOrdersService(session);
  const favorites = createFavorites(session);
  let checkout = null, owner = null;
  const stopWatching = session.subscribe(() => {
    const id = session.getSnapshot().user?.id;
    if (id !== owner) { checkout?.dispose(); checkout = null; owner = null; }
  });
  return { session, orders, favorites, admin: createAdminService(session), account: createAccountService(session), catalog: createCatalogService(session.request), cart, cartView, cartError,
    checkoutFor(userId) {
      if (!cart) return null;
      if (!checkout || owner !== userId) { checkout?.dispose(); owner = userId; checkout = createCheckout({ userId, session, orders, cart }); }
      return checkout;
    },
    dispose() { stopWatching(); checkout?.dispose(); favorites.dispose(); session.dispose(); cartView?.dispose(); cart?.dispose(); } };
}
