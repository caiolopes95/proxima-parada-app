import test from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { addressPayload, profilePayload, loginPayload, registerPayload, cpfValue, postalCode, accountMessage, FormError } from '../src/account/forms.js';
import { authHref, returnFromHash, safeReturn } from '../src/account/navigation.js';
import { createAccountService } from '../src/services/account.js';
import { createSession } from '../src/services/session.js';
import { resolveRoute } from '../src/routing/router.js';

const address = { postal_code: '01001-000', street: 'Rua fictícia', neighborhood: 'Bairro fictício', city: 'Cidade fictícia', state: 'sp', number: '10', complement: '' };
const identity = { first_name: 'Pessoa', last_name: 'Teste', email: 'pessoa@example.com', cpf: '111.444.777-35' };
const password = () => randomBytes(18).toString('base64url') + 'Aa1';
const locks = { request: async (name, options, operation) => operation() };

test('account form payloads use existing fields, normalization and a single required address', () => {
  assert.equal(cpfValue(identity.cpf), '11144477735'); assert.equal(postalCode(address.postal_code), '01001000');
  assert.deepEqual(addressPayload(address), { ...address, postal_code: '01001000', state: 'SP', complement: null });
  const body = registerPayload({ ...identity, ...address, password: password(), role: 'ADMIN', ignored: true });
  assert.deepEqual(Object.keys(body).sort(), ['address', 'cpf', 'email', 'first_name', 'last_name', 'password']);
  assert.equal(body.address.state, 'SP'); assert.equal(body.role, undefined);
  assert.equal(profilePayload({ ...identity, cpf: '' }).cpf, undefined);
  assert.equal(loginPayload({ email: ' PESSOA@example.com ', password: password() }).email, identity.email);
});

for (const [name, check] of [
  ['invalid CPF format', () => cpfValue('123')], ['repeated CPF', () => cpfValue('11111111111')],
  ['invalid CPF digits', () => cpfValue('11144477736')], ['invalid CEP', () => postalCode('123')],
  ['invalid UF', () => addressPayload({ ...address, state: 'ZZ' })],
  ['empty street', () => addressPayload({ ...address, street: ' ' })],
  ['long complement', () => addressPayload({ ...address, complement: 'x'.repeat(201) })],
  ['invalid email', () => profilePayload({ ...identity, email: 'bad' })],
  ['missing name', () => profilePayload({ ...identity, first_name: '' })],
  ['empty login password', () => loginPayload({ email: identity.email, password: '' })],
  ['weak registration password', () => registerPayload({ ...identity, ...address, password: 'lowercaseonly' })],
]) test(`account forms reject ${name}`, () => assert.throws(check, FormError));

test('auth redirects accept only approved same-app destinations without loops or external URLs', () => {
  for (const destination of ['#/conta', '#/conta/endereco', '#/carrinho']) {
    assert.equal(returnFromHash(authHref('login', destination)), destination);
  }
  for (const value of ['https://external.test', '//external.test', '#/login', '#/admin/usuarios', null]) assert.equal(safeReturn(value), '#/conta');
  assert.equal(resolveRoute(authHref('register')), 'register'); assert.equal(resolveRoute('#/conta/endereco'), 'address');
});

test('account service uses existing Bearer endpoints and never adds profile/role identity selectors', async () => {
  const calls = [];
  const service = createAccountService({ profile: async () => ({ id: 1 }), request: async (path, options) => { calls.push({ path, options }); return {}; } });
  await service.profile(); await service.updateProfile(identity); await service.addresses();
  await service.saveAddress(address); await service.saveAddress(address, 3); await service.deleteAddress(3); await service.postal('01001-000');
  assert.deepEqual(calls.map(call => call.path), ['auth/me', 'addresses', 'addresses', 'addresses/3', 'addresses/3', 'postal-codes/01001000']);
  assert.deepEqual(calls.slice(0, 5).map(call => call.options.auth), [true, true, true, true, true]);
  assert.equal(calls[2].options.body.complement, null); assert.equal(calls[2].options.method, 'POST');
  assert.equal(calls[3].options.method, 'PATCH'); assert.equal(calls[4].options.method, 'DELETE');
  assert.throws(() => service.saveAddress(address, -1)); assert.throws(() => service.deleteAddress(0));
});

test('profile refresh reuses the session token closure and updates visible user state', async () => {
  const user = { id: 1, first_name: 'Pessoa', role: 'CLIENTE' };
  const session = createSession({ locks, fetcher: async url => Response.json(url.endsWith('/refresh') ? { access_token: password(), user } : { ...user, first_name: 'Atualizado' }) });
  await session.start(); await session.profile();
  assert.equal(session.getSnapshot().user.first_name, 'Atualizado');
  assert.equal(Object.hasOwn(session.getSnapshot(), 'access_token'), false); session.dispose();
});

test('late profile response cannot restore data after logout or switch to another user', async () => {
  let release; const gate = new Promise(resolve => { release = resolve; });
  const user = { id: 1 };
  const session = createSession({ locks, fetcher: async url => {
    if (url.endsWith('/refresh')) return Response.json({ access_token: password(), user });
    if (url.endsWith('/logout')) return new Response(null, { status: 204 });
    await gate; return Response.json(user);
  } });
  await session.start(); const pending = session.profile(); await session.logout(); release();
  await assert.rejects(pending, { code: 'SESSION_CHANGED' }); assert.equal(session.getSnapshot().user, null); session.dispose();
});

test('profile endpoint cannot replace the authenticated identity with another account', async () => {
  const session = createSession({ locks, fetcher: async url => Response.json(url.endsWith('/refresh') ?
    { access_token: password(), user: { id: 1 } } : { id: 2 }) });
  await session.start(); await assert.rejects(session.profile(), { code: 'SESSION_CHANGED' });
  assert.equal(session.getSnapshot().user.id, 1); session.dispose();
});

test('account errors provide safe validation, expiration, CSRF, conflict and unavailable messages', () => {
  for (const status of [401, 403, 404, 409, 422, 503]) {
    for (const context of ['login', 'address', 'postal', 'profile']) assert.equal(accountMessage({ status, message: 'private' }, context).includes('private'), false);
  }
  assert.equal(accountMessage(new FormError('Informe um CPF válido.')), 'Informe um CPF válido.');
  assert.match(accountMessage({ code: 'SESSION_LOCKS_UNAVAILABLE' }), /navegador/);
  assert.match(accountMessage({ code: 'SESSION_CHANGED' }), /sessão mudou/);
});
