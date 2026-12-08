import { useEffect, useState } from 'react';
import { useRuntime } from '../contexts/RuntimeContext.jsx';
import { useSession } from '../hooks/useSession.js';
import { useCart } from '../hooks/useCart.js';

export function IntegrationPage() {
  const { session } = useRuntime();
  const { status } = useSession();
  const cart = useCart();
  const [api, setApi] = useState('Verificando API…');
  useEffect(() => {
    const controller = new AbortController();
    session.request('categories', { signal: controller.signal })
      .then(() => { if (!controller.signal.aborted) setApi('API acessível.'); })
      .catch(() => { if (!controller.signal.aborted) setApi('API indisponível.'); });
    return () => controller.abort();
  }, [session]);
  return <section><h1>Verificação técnica</h1>
    <p role="status">{api}</p><p>Sessão: {status}.</p>
    <p>Persistência do carrinho: {cart.error ? 'indisponível' : 'disponível'}.</p>
  </section>;
}
