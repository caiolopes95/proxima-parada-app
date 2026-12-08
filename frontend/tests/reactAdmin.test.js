import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';
import { createAdminMutation } from '../src/admin/mutation.js';

test('admin mutation blocks concurrent writes and never automatically retries unknown results', async () => {
  const mutation = createAdminMutation(); let release, changes = 0, sends = 0;
  const off = mutation.subscribe(() => changes++);
  const first = mutation.run(() => { sends++; return new Promise(resolve => { release = resolve; }); });
  assert.equal(mutation.getSnapshot().busy, true);
  assert.equal(await mutation.run(() => { sends++; }), null); assert.equal(sends, 1);
  release('done'); assert.equal(await first, 'done'); assert.equal(changes, 2); off();
  await mutation.run(() => { throw Object.assign(Error(), { status: 422 }); });
  assert.equal(mutation.getSnapshot().uncertain, false);
  await mutation.run(() => { throw Error('network'); });
  assert.equal(mutation.getSnapshot().uncertain, true);
  assert.equal(await mutation.run(() => { sends++; }), null); assert.equal(sends, 1);
});

test('admin components deny unauthorized rendering, use contract fields and expose confirmation semantics', async () => {
  const server = await createServer({ server: { middlewareMode: true, watch: null, ws: false, hmr: false }, appType: 'custom' });
  try {
    const load = async (file, name) => (await server.ssrLoadModule(`/src/${file}.jsx`))[name];
    const Provider = await load('contexts/RuntimeContext', 'RuntimeProvider');
    const Gate = await load('components/AdminGate', 'AdminGate');
    const Confirmation = await load('components/AdminConfirmation', 'AdminConfirmation');
    const ProductForm = await load('pages/AdminPage', 'AdminProductForm');
    const Feedback = await load('pages/AdminPage', 'AdminFeedback');
    const Pagination = await load('pages/AdminPage', 'AdminPagination');
    const Page = await load('pages/AdminPage', 'AdminPage');
    const Link = await load('components/AccountLink', 'AccountLink');
    const runtime = role => ({ session: { getSnapshot: () => ({ status: role ? 'authenticated' : 'anonymous', user: role ? { id: 1, role, first_name: 'Teste' } : null }),
      subscribe: () => () => {} }, admin: {} });
    const render = (Component, props = {}, role = 'ADMIN', children) => renderToStaticMarkup(createElement(Provider, { runtime: runtime(role) }, createElement(Component, props, children)));
    assert.doesNotMatch(render(Gate, { destination: '#/admin', navigate() {} }, null, 'PRIVATE-DATA'), /PRIVATE-DATA/);
    const forbidden = render(Gate, { destination: '#/admin', navigate() {} }, 'CLIENTE', 'PRIVATE-DATA');
    assert.match(forbidden, /Acesso negado/); assert.doesNotMatch(forbidden, /PRIVATE-DATA/);
    assert.match(render(Gate, { destination: '#/admin', navigate() {} }, 'ADMIN', 'PRIVATE-DATA'), /PRIVATE-DATA/);
    assert.doesNotMatch(render(Link, { navigate() {} }, 'CLIENTE'), /Administração/);
    assert.match(render(Link, { navigate() {} }), /Administração/);
    const mutation = { busy: false, uncertain: false, error: null };
    const form = render(ProductForm, { product: null, categories: [{ id: 9, name: 'Categoria real' }], onSave() {}, mutation });
    for (const name of ['sku', 'name', 'category_id', 'price', 'colors', 'stock', 'size', 'capacity', 'description', 'characteristics', 'image_filename', 'is_active']) assert.match(form, new RegExp(`name="${name}"`));
    assert.match(form, /Categoria real/); assert.match(form, /uma por linha/);
    assert.match(form, /name="brand"/);
    assert.doesNotMatch(form, /type="file"|name="role"|name="discount"/);
    const edit = render(ProductForm, { product: { sku: 'XT-001', category: { id: 9 }, colors: ['Azul'] }, categories: [], onSave() {}, mutation });
    assert.doesNotMatch(edit, /name="sku"|name="stock"|name="is_active"/);
    assert.match(render(Confirmation, { title: 'Confirmar?', busy: true, onConfirm() {}, onCancel() {} }), /role="alertdialog"/);
    const uncertain = render(Confirmation, { title: 'Confirmar?', busy: false, blocked: true, onConfirm() {}, onCancel() {} });
    assert.match(uncertain, /Consulte a listagem/); assert.match(uncertain, /disabled=""/); assert.doesNotMatch(uncertain, /Salvando/);
    assert.match(render(Feedback, { mutation: { error: { status: 503 }, uncertain: true } }), /Nenhum reenvio automático/);
    const pagination = render(Pagination, { kind: 'produtos', page: 2, total: 30 });
    assert.match(pagination, /page=1/); assert.match(pagination, /page=3/);
    for (const hash of ['#/admin/produtos', '#/admin/produtos/novo', '#/admin/produtos/1/editar', '#/admin/produtos/1/estoque', '#/admin/pedidos', '#/admin/pedidos/1']) {
      const html = render(Page, { hash, navigate() {} });
      assert.match(html, /Administração/); assert.doesNotMatch(html, /Dashboard|Usuários|Relatórios/);
      assert.match(html, /Carregando/);
    }
  } finally { await server.close(); }
});
