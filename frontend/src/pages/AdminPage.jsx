import { useCallback, useState } from 'react';
import { useRuntime } from '../contexts/RuntimeContext.jsx';
import { useSession } from '../hooks/useSession.js';
import { useAdminResource } from '../hooks/useAdminResource.js';
import { useAdminMutation } from '../hooks/useAdminMutation.js';
import { AsyncState } from '../components/AsyncState.jsx';
import { AccessDenied } from '../components/AdminGate.jsx';
import { AdminConfirmation } from '../components/AdminConfirmation.jsx';
import { PurchaseSummary } from '../components/PurchaseSummary.jsx';
import { formatMoney } from '../cart/presentation.js';
import { productBody, stockBody, adminPage, adminMessage } from '../admin/model.js';

export function AdminFeedback({ mutation }) {
  return mutation.error && <div className="form-error" role="alert"><p>{adminMessage(mutation.error)}</p>
    {mutation.uncertain && <p>A alteração pode ter sido aplicada. Nenhum reenvio automático será feito. Volte à listagem e consulte o estado antes de repetir.</p>}</div>;
}
export function AdminPagination({ kind, page, total }) {
  return <nav className="pagination" aria-label="Paginação administrativa">{page > 1 && <a href={`#/admin/${kind}?page=${page - 1}`}>← Anterior</a>}
    <span>Página {page}</span>{page * 12 < total && <a href={`#/admin/${kind}?page=${page + 1}`}>Próxima →</a>}</nav>;
}
function AdminState({ resource, label }) {
  return resource.status === 'forbidden' ? <AccessDenied /> : <AsyncState resource={resource} label={label} />;
}
export function AdminProducts({ hash, navigate }) {
  const { admin } = useRuntime(); const page = adminPage(hash);
  const [revision, setRevision] = useState(0), [selected, setSelected] = useState(null), [message, setMessage] = useState('');
  const mutation = useAdminMutation();
  const load = useCallback(signal => admin.products(page, signal), [admin, page]);
  const resource = useAdminResource(`admin-products:${page}:${revision}`, load);
  if (mutation.error?.status === 403 || resource.status === 'forbidden') return <AccessDenied />;
  return <section className="admin-content"><div className="section-heading"><div><h1>Produtos</h1><p>Produtos ativos e inativos. Estoque único por produto.</p></div>
    <a className="button" href="#/admin/produtos/novo">Cadastrar produto</a></div>
    <AdminFeedback mutation={mutation} />{message && <p className="success-message" role="status">{message}</p>}
    {selected && <AdminConfirmation title={selected.is_active ? 'Desativar produto?' : 'Reativar produto?'} busy={mutation.busy} blocked={mutation.uncertain}
      onCancel={() => setSelected(null)} onConfirm={async () => {
        const result = await mutation.run(() => admin.update(selected.id, { is_active: !selected.is_active }));
        if (result) { setMessage(result.is_active ? 'Produto reativado.' : 'Produto desativado. O histórico foi preservado.'); setSelected(null); setRevision(value => value + 1); }
      }}><p>{selected.name} · {selected.sku}</p><p>A desativação é lógica: preserva o cadastro e os pedidos anteriores.</p></AdminConfirmation>}
    {resource.status !== 'success' ? <AdminState resource={resource} label="os produtos administrativos" /> : resource.data.items.length ? <>
      <div className="admin-table" tabIndex="0" role="region" aria-label="Tabela de produtos, rolável horizontalmente"><table><caption className="sr-only">Produtos cadastrados</caption><thead><tr><th>Produto / SKU</th><th>Categoria</th><th>Preço</th><th>Estoque</th><th>Situação</th><th>Ações</th></tr></thead>
        <tbody>{resource.data.items.map(product => <tr key={product.id}><td><strong>{product.name}</strong><small>{product.sku}</small><small>Marca: {product.brand}</small></td><td>{product.category.name}</td>
          <td>{formatMoney(product.price)}</td><td>{product.stock}</td><td><span className={`stock-badge ${product.is_active ? 'available' : 'sold-out'}`}>{product.is_active ? 'Ativo' : 'Inativo'}</span></td>
          <td><div className="admin-row-actions"><a href={`#/admin/produtos/${product.id}/editar`}>Editar<span className="sr-only"> {product.name}</span></a>
            <a href={`#/admin/produtos/${product.id}/estoque`}>Estoque<span className="sr-only"> {product.name}</span></a>
            <button type="button" disabled={mutation.busy || mutation.uncertain || Boolean(selected)} onClick={() => { setSelected(product); setMessage(''); }}>{product.is_active ? 'Desativar' : 'Reativar'}<span className="sr-only"> {product.name}</span></button></div></td></tr>)}</tbody></table></div>
      <AdminPagination kind="produtos" page={page} total={resource.data.total} />
    </> : <div className="empty-state"><p>Nenhum produto nesta página.</p><a href="#/admin/produtos">Primeira página</a></div>}
  </section>;
}

const fields = [['name', 'Nome', 200], ['brand', 'Marca', 100], ['product_type', 'Tipo', 100], ['size', 'Tamanho informativo', 100],
  ['capacity', 'Capacidade (opcional)', 100], ['image_filename', 'Nome do arquivo de imagem .webp', 200]];
export function AdminProductForm({ product, categories, onSave, mutation }) {
  const [error, setError] = useState(null), [pending, setPending] = useState(null);
  const create = !product;
  return <><form className="account-form admin-product-form" onSubmit={event => {
    event.preventDefault(); setError(null);
    try { setPending(productBody(Object.fromEntries(new FormData(event.currentTarget)), { create })); }
    catch (failure) { setError(failure); event.currentTarget.querySelector(`[name="${failure.field}"]`)?.focus(); }
  }}><fieldset disabled={mutation.busy || mutation.uncertain || Boolean(pending)}><legend className="sr-only">Dados do produto</legend>
    {create ? <label>SKU<input name="sku" required pattern="[A-Z]{2}-[0-9]{3}" placeholder="XX-001" maxLength="6" /></label> :
      <p className="field-note">SKU {product.sku} · imutável. Estoque e situação possuem ações próprias.</p>}
    <div className="form-columns">{fields.map(([name, label, max]) => <label key={name}>{label}<input name={name} maxLength={max} required={name !== 'capacity'} defaultValue={product?.[name] || ''} /></label>)}
      <label>Categoria<select name="category_id" required defaultValue={product?.category.id || ''}><option value="">Selecione</option>
        {categories.map(category => <option key={category.id} value={category.id}>{category.name}</option>)}</select></label>
      <label>Preço (R$)<input name="price" required inputMode="decimal" defaultValue={product?.price || ''} aria-describedby="price-rule" /></label>
      {create && <label>Estoque inicial<input name="stock" required inputMode="numeric" defaultValue="0" /></label>}</div>
    <p id="price-rule" className="field-note">Preço positivo, até 9999999999,99, com até duas casas decimais. Não há arredondamento automático.</p>
    <label>Descrição<textarea name="description" required rows="4" defaultValue={product?.description || ''} /></label>
    <label>Características<textarea name="characteristics" required rows="3" defaultValue={product?.characteristics || ''} /></label>
    <label>Cores (uma por linha)<textarea name="colors" required rows="3" defaultValue={product?.colors.join('\n') || ''} /></label>
    <p className="field-note">Cores distintas, até 50 caracteres cada. Estoque compartilhado; tamanho não é variante. Imagens usam nome local .webp, sem upload ou URL.</p>
    {create && <label className="admin-checkbox"><input name="is_active" type="checkbox" defaultChecked /> Produto ativo</label>}
    </fieldset>{error && <p className="form-error" role="alert">{adminMessage(error)}</p>}
    {!pending && <button className="button" disabled={mutation.busy || mutation.uncertain} type="submit">Revisar alterações</button>}
  </form><AdminFeedback mutation={mutation} />
    {pending && <AdminConfirmation title={create ? 'Confirmar cadastro do produto?' : 'Confirmar edição do produto?'} busy={mutation.busy} blocked={mutation.uncertain}
      onCancel={() => setPending(null)} onConfirm={() => onSave(pending)}>
      <p><strong>{pending.name}</strong> · {create ? pending.sku : product.sku}</p><p>Preço informado: R$ {pending.price}. Categoria: {categories.find(item => item.id === pending.category_id)?.name}.</p>
      <p>Confira todos os campos acima. Alterações não modificam os snapshots dos pedidos já concluídos.</p>
    </AdminConfirmation>}</>;
}

export function AdminProductEditor({ id, navigate }) {
  const { admin, catalog } = useRuntime(); const mutation = useAdminMutation();
  const [saved, setSaved] = useState(null);
  const load = useCallback(async signal => {
    const [categories, product] = await Promise.all([catalog.categories(signal), id ? admin.findProduct(id, signal) : null]);
    return { categories, product };
  }, [admin, catalog, id]);
  const resource = useAdminResource(`admin-editor:${id || 'new'}`, load);
  if (mutation.error?.status === 403) return <AccessDenied />;
  if (resource.status !== 'success') return <AdminState resource={resource} label="os dados do produto" />;
  if (id && !resource.data.product) return <section className="empty-state"><h1>Produto não encontrado</h1><a href="#/admin/produtos">Voltar à listagem</a></section>;
  if (saved) return <section className="admin-content"><h1>Produto salvo</h1><p className="success-message" role="status">{saved.name} · SKU {saved.sku}. Dados confirmados pela API.</p><a className="button" href="#/admin/produtos">Consultar produtos</a></section>;
  return <section className="admin-content"><h1>{id ? 'Editar produto' : 'Cadastrar produto'}</h1><a className="text-link" href="#/admin/produtos">← Voltar aos produtos</a>
    <AdminProductForm product={resource.data.product} categories={resource.data.categories} mutation={mutation} onSave={async body => {
      const result = await mutation.run(() => id ? admin.update(id, body) : admin.create(body));
      if (result) setSaved(result);
    }} /></section>;
}

export function AdminStock({ id }) {
  const { admin } = useRuntime(); const mutation = useAdminMutation();
  const [pending, setPending] = useState(null), [error, setError] = useState(null), [saved, setSaved] = useState(null);
  const load = useCallback(signal => admin.findProduct(id, signal), [admin, id]);
  const resource = useAdminResource(`admin-stock:${id}`, load);
  if (mutation.error?.status === 403) return <AccessDenied />;
  if (resource.status !== 'success') return <AdminState resource={resource} label="o estoque" />;
  const product = saved || resource.data;
  if (!product) return <section className="empty-state"><h1>Produto não encontrado</h1><a href="#/admin/produtos">Consultar produtos</a></section>;
  return <section className="admin-content"><h1>Ajustar estoque</h1><h2>{product.name} · {product.sku}</h2><p>Último saldo consultado: <strong>{product.stock}</strong>. {product.is_active ? 'Ativo' : 'Inativo'}.</p>
    <p className="form-description">Defina a quantidade absoluta, não um incremento. O estoque é único para todas as cores. Uma venda concorrente pode alterar o saldo; revise antes de confirmar.</p>
    {saved && <p className="success-message" role="status">Estoque confirmado pela API: {saved.stock}.</p>}
    <form className="account-form" onSubmit={event => { event.preventDefault(); setError(null);
      try { setPending(stockBody(new FormData(event.currentTarget).get('stock'))); } catch (failure) { setError(failure); }
    }}><label>Novo estoque absoluto<input name="stock" inputMode="numeric" required defaultValue={product.stock} key={product.stock} disabled={mutation.busy || mutation.uncertain || Boolean(pending)} /></label>
      <p className="field-note">Inteiro de 0 a 2147483647. Zero não desativa o produto.</p>
      {error && <p className="form-error" role="alert">{adminMessage(error)}</p>}
      {!pending && <button className="button" disabled={mutation.busy || mutation.uncertain}>Revisar estoque</button>}</form>
    <AdminFeedback mutation={mutation} />
    {pending && <AdminConfirmation title="Confirmar estoque absoluto?" busy={mutation.busy} blocked={mutation.uncertain} onCancel={() => setPending(null)} onConfirm={async () => {
      const result = await mutation.run(() => admin.stock(id, pending)); if (result) { setSaved(result); setPending(null); }
    }}><p>{product.name}: substituir o saldo pelo valor <strong>{pending.stock}</strong>.</p></AdminConfirmation>}
    <a className="text-link" href="#/admin/produtos">← Consultar produtos atualizados</a>
  </section>;
}

export function AdminOrders({ hash }) {
  const { admin } = useRuntime(), page = adminPage(hash);
  const load = useCallback(signal => admin.orders(page, signal), [admin, page]);
  const resource = useAdminResource(`admin-orders:${page}`, load);
  if (resource.status === 'forbidden') return <AccessDenied />;
  return <section className="admin-content"><h1>Pedidos</h1><p>Consulta dos pedidos de todos os compradores. Pagamentos exclusivamente simulados.</p>
    {resource.status !== 'success' ? <AdminState resource={resource} label="os pedidos administrativos" /> : resource.data.items.length ? <>
      <div className="admin-table" tabIndex="0" role="region" aria-label="Tabela de pedidos, rolável horizontalmente"><table><caption className="sr-only">Pedidos da loja</caption><thead><tr><th>Pedido</th><th>Data</th><th>Comprador</th><th>Total</th><th>Status</th><th>Ação</th></tr></thead>
        <tbody>{resource.data.items.map(order => <tr key={order.id}><td>#{order.id}</td><td>{new Date(order.created_at).toLocaleDateString('pt-BR')}</td>
          <td>{order.buyer.first_name} {order.buyer.last_name}</td><td>{formatMoney(order.total)}</td><td>{order.status}</td><td><a href={`#/admin/pedidos/${order.id}`}>Ver pedido #{order.id}</a></td></tr>)}</tbody></table></div>
      <AdminPagination kind="pedidos" page={page} total={resource.data.total} /></> : <div className="empty-state"><p>Nenhum pedido nesta página.</p><a href="#/admin/pedidos">Primeira página</a></div>}
  </section>;
}
export function AdminOrder({ id }) {
  const { admin } = useRuntime();
  const load = useCallback(async signal => {
    try { return await admin.order(id, signal); } catch (error) { if (error.status === 404) return null; throw error; }
  }, [admin, id]);
  const resource = useAdminResource(`admin-order:${id}`, load);
  if (resource.status !== 'success') return <AdminState resource={resource} label="o pedido" />;
  if (!resource.data) return <section className="empty-state"><h1>Pedido não encontrado</h1><a href="#/admin/pedidos">Voltar aos pedidos</a></section>;
  const order = resource.data;
  return <section className="admin-content"><h1>Pedido #{order.id}</h1><p>{order.status} · {new Date(order.created_at).toLocaleString('pt-BR')}</p>
    <p>Comprador: {order.buyer.first_name} {order.buyer.last_name}</p><p>{order.buyer.email}</p>
    <PurchaseSummary purchase={order} address={order.address} payment={order.payment_method} /><a className="text-link" href="#/admin/pedidos">← Voltar aos pedidos</a>
  </section>;
}
export function AdminPage({ hash, navigate }) {
  const path = hash.split('?')[0], parts = path.split('/'), id = parts[3];
  const orders = parts[2] === 'pedidos'; const { user } = useSession();
  return <div className="container admin-page"><aside className="admin-sidebar"><a className="admin-brand" href="#/admin/produtos">Próxima Parada<span>Administração</span></a>
    <nav aria-label="Administração"><a href="#/admin/produtos" aria-current={!orders ? 'page' : undefined}>Produtos e estoque</a><a href="#/admin/pedidos" aria-current={orders ? 'page' : undefined}>Pedidos</a><a href="#/">← Voltar à loja</a></nav></aside>
    <div key={`${user.id}:${hash}`} className="admin-main">{orders ? id ? <AdminOrder id={id} /> : <AdminOrders hash={hash} /> :
      parts[3] === 'novo' ? <AdminProductEditor navigate={navigate} /> : parts[4] === 'editar' ? <AdminProductEditor id={id} navigate={navigate} /> :
        parts[4] === 'estoque' ? <AdminStock id={id} /> : <AdminProducts hash={hash} navigate={navigate} />}</div>
  </div>;
}
