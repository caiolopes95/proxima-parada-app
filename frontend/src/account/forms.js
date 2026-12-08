export const STATES = 'AC AL AP AM BA CE DF ES GO MA MT MS MG PA PB PR PE PI RJ RN RS RO RR SC SP SE TO'.split(' ');
export class FormError extends Error {}
const invalid = message => { throw new FormError(message); };
const text = (value, label, max) => {
  const result = String(value ?? '').trim();
  if (!result || result.length > max) invalid(`${label}: preencha até ${max} caracteres.`);
  return result;
};
export function cpfValue(value) {
  const raw = String(value ?? '').trim();
  if (!/^([0-9]{11}|[0-9]{3}\.[0-9]{3}\.[0-9]{3}-[0-9]{2})$/.test(raw)) invalid('Informe um CPF válido.');
  const digits = raw.replace(/[.-]/g, '');
  if (new Set(digits).size === 1) invalid('Informe um CPF válido.');
  for (const length of [9, 10]) {
    let sum = 0;
    for (let index = 0; index < length; index++) sum += Number(digits[index]) * (length + 1 - index);
    const digit = (sum * 10) % 11;
    if (Number(digits[length]) !== (digit === 10 ? 0 : digit)) invalid('Informe um CPF válido.');
  }
  return digits;
}
export function postalCode(value) {
  const raw = String(value ?? '').trim();
  if (!/^[0-9]{5}-?[0-9]{3}$/.test(raw)) invalid('Informe um CEP com oito dígitos.');
  return raw.replace('-', '');
}
export function addressPayload(data) {
  const state = text(data.state, 'Estado', 2).toUpperCase();
  if (!STATES.includes(state)) invalid('Selecione uma UF válida.');
  const complement = String(data.complement ?? '').trim();
  if (complement.length > 200) invalid('Complemento deve ter até 200 caracteres.');
  return { postal_code: postalCode(data.postal_code), street: text(data.street, 'Rua', 200),
    neighborhood: text(data.neighborhood, 'Bairro', 100), city: text(data.city, 'Cidade', 100), state,
    number: text(data.number, 'Número', 30), complement: complement || null };
}
const emailValue = value => {
  const email = text(value, 'E-mail', 254).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) invalid('Informe um e-mail válido.');
  return email;
};
export function profilePayload(data) {
  const result = { first_name: text(data.first_name, 'Nome', 100), last_name: text(data.last_name, 'Sobrenome', 100), email: emailValue(data.email) };
  if (String(data.cpf ?? '').trim()) result.cpf = cpfValue(data.cpf);
  return result;
}
export function loginPayload(data) {
  const password = String(data.password ?? '');
  if (!password || password.length > 128) invalid('Informe sua senha (até 128 caracteres).');
  return { email: emailValue(data.email), password };
}
export function registerPayload(data) {
  const profile = profilePayload(data), credentials = loginPayload(data);
  const password = credentials.password;
  if (password.length < 8 || !/\p{Lu}/u.test(password) || !/\p{Ll}/u.test(password) || !/\p{N}/u.test(password)) {
    invalid('A senha deve ter de 8 a 128 caracteres, com maiúscula, minúscula e número.');
  }
  return { ...profile, cpf: cpfValue(data.cpf), password, address: addressPayload(data) };
}
export function accountMessage(error, context = '') {
  if (error instanceof FormError) return error.message;
  if (error?.status === 401) return context === 'login' ? 'E-mail ou senha inválidos.' : 'Sua sessão expirou. Entre novamente.';
  if (error?.status === 403) return 'Não foi possível verificar a segurança da solicitação. Atualize a página e tente novamente.';
  if (error?.status === 409) return context === 'address' ? 'A conta já possui um endereço. Atualize a página para editá-lo.' : 'Este e-mail já está cadastrado.';
  if (error?.status === 422) return 'Confira os campos informados. Os dados não atendem às regras de validação.';
  if (error?.status === 404 && context === 'postal') return 'CEP não encontrado. Confira o CEP ou preencha o endereço manualmente.';
  if (context === 'postal') return 'Consulta de CEP indisponível. Preencha o endereço manualmente.';
  if (error?.code === 'SESSION_LOCKS_UNAVAILABLE') return 'Este navegador não oferece suporte à sessão segura. Use um navegador atualizado.';
  if (error?.code === 'SESSION_CHANGED') return 'A sessão mudou. Entre novamente antes de continuar.';
  return 'O serviço está indisponível no momento. Tente novamente.';
}
