import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';

test('account screens render approved fields, protected states and single-address management without credentials in snapshots', async () => {
  const server = await createServer({ server: { middlewareMode: true, watch: null, ws: false, hmr: false }, appType: 'custom' });
  try {
    const load = async (file, name) => (await server.ssrLoadModule(`/src/${file}.jsx`))[name];
    const Provider = await load('contexts/RuntimeContext', 'RuntimeProvider');
    const LogoutProvider = await load('components/LogoutControl', 'LogoutProvider');
    const Auth = await load('pages/AuthPage', 'AuthPage');
    const Gate = await load('components/AccountGate', 'AccountGate');
    const Profile = await load('pages/AccountPage', 'ProfileForm');
    const Address = await load('pages/AccountPage', 'AddressForm');
    const AccountPage = await load('pages/AccountPage', 'AccountPage');
    const AccountNav = await load('pages/AccountPage', 'AccountNav');
    const AccountLink = await load('components/AccountLink', 'AccountLink');
    const state = Object.freeze({ status: 'anonymous', user: null });
    const runtime = { session: { getSnapshot: () => state, subscribe: () => () => {} }, account: {} };
    const render = (Component, props = {}, context = runtime, children) => renderToStaticMarkup(createElement(Provider,
      { runtime: context }, createElement(LogoutProvider, { navigate() {} }, createElement(Component, props, children))));
    const login = render(Auth, { mode: 'login', hash: '#/login', navigate() {} });
    assert.match(login, /name="email"/); assert.match(login, /type="password"/); assert.match(login, /current-password/);
    assert.doesNotMatch(login, /Esqueci|Recuperar|name="cpf"|name="role"/);
    const register = render(Auth, { mode: 'register', hash: '#/cadastro', navigate() {} });
    for (const field of ['first_name', 'last_name', 'cpf', 'postal_code', 'street', 'neighborhood', 'city', 'state', 'number', 'complement']) {
      assert.ok(register.includes(`name="${field}"`));
    }
    assert.match(register, /Buscar CEP/); assert.match(register, /new-password/);
    assert.doesNotMatch(register, /password_confirmation|name="role"|user_id/);
    const blocked = render(Gate, { destination: '#/conta', navigate() {} }, runtime, 'PRIVATE-DATA');
    assert.doesNotMatch(blocked, /PRIVATE-DATA/);
    const user = { id: 1, first_name: 'Pessoa', last_name: 'Fictícia', email: 'person@example.com' };
    const auth = { ...runtime, session: { getSnapshot: () => ({ status: 'authenticated', user }), subscribe: () => () => {} } };
    assert.match(render(Gate, { destination: '#/conta', navigate() {} }, auth, 'PRIVATE-DATA'), /PRIVATE-DATA/);
    assert.match(render(AccountLink, { navigate() {} }, auth), /Minha conta/);
    assert.doesNotMatch(render(AccountLink, { navigate() {} }, auth), /Olá, Pessoa|account-logout/);
    assert.match(render(AccountLink, { navigate() {} }), /Entrar \/ Criar conta/);
    const profile = render(Profile, { profile: user, onSave() {} });
    assert.match(profile, /CPF cadastrado não é exibido/); assert.doesNotMatch(profile, /password|name="role"/);
    assert.match(render(Address, { address: null, onSave() {} }), /Nenhum endereço cadastrado/);
    const address = { id: 1, postal_code: '01001000', street: 'Rua fictícia', state: 'SP', city: 'Cidade', neighborhood: 'Bairro', number: '1' };
    assert.match(render(Address, { address, onSave() {}, onDelete() {} }), /Excluir endereço/);
    assert.match(render(AccountNav, { address: true }), /aria-current="page"/);
    assert.match(render(AccountPage, { address: false }, auth), /Carregando sua conta/);
  } finally { await server.close(); }
});
