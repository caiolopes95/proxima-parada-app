import { addressPayload, profilePayload, postalCode } from '../account/forms.js';
export function createAccountService(session) {
  return {
    profile: signal => session.profile(signal),
    async updateProfile(data) {
      await session.request('auth/me', { method: 'PATCH', body: profilePayload(data), auth: true });
      return session.profile();
    },
    addresses: signal => session.request('addresses', { auth: true, signal }),
    saveAddress(data, id) {
      if (id !== undefined && (!Number.isSafeInteger(id) || id < 1)) throw new Error('Invalid address reference');
      return session.request(id ? `addresses/${id}` : 'addresses', {
        method: id ? 'PATCH' : 'POST', auth: true, body: addressPayload(data),
      });
    },
    deleteAddress: id => {
      if (!Number.isSafeInteger(id) || id < 1) throw new Error('Invalid address reference');
      return session.request(`addresses/${id}`, { method: 'DELETE', auth: true });
    },
    postal: (code, signal) => session.request(`postal-codes/${postalCode(code)}`, { signal }),
  };
}
