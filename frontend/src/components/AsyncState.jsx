export function AsyncState({ resource, label = 'produtos' }) {
  if (resource.status === 'error') return <div className="async-state error-state" role="alert">
    <strong>Não foi possível carregar {label}.</strong>
    <p>O serviço está indisponível no momento. Tente novamente.</p>
    <button className="button button-outline" onClick={resource.retry}>Tentar novamente</button>
  </div>;
  return <div className="async-state" role="status"><span className="loading-dot" /> Carregando {label}…</div>;
}
