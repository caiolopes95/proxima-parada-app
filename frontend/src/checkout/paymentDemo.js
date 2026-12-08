// Frontend-only demonstration. Never attach these fields to API payloads or storage.
export const emptyDemoCard = () => ({ number: '', holder: '', expiry: '', cvv: '' });
export const demoDigits = (value, limit) => String(value).replace(/\D/g, '').slice(0, limit);
export const maskDemoNumber = value => demoDigits(value, 16).replace(/(.{4})(?=.)/g, '$1 ');
export const maskDemoExpiry = value => demoDigits(value, 4).replace(/^(\d{2})(\d)/, '$1/$2');

export function validateDemoCard(card) {
  const errors = {}, number = card.number.replace(/ /g, ''), holder = card.holder.normalize('NFC').trim();
  if (!/^\d{16}$/.test(number)) errors.number = 'Informe exatamente 16 dígitos para o cartão fictício.';
  if (holder.length < 3 || holder.length > 80) errors.holder = 'Informe um nome fictício de 3 a 80 caracteres.';
  else if (!/^[\p{L}\p{M} '\u2019-]+$/u.test(holder) || !/\p{L}/u.test(holder)) errors.holder = 'Use somente letras, espaços, hífens e apóstrofos.';
  const expiry = card.expiry.replace('/', '');
  if (!/^\d{4}$/.test(expiry)) errors.expiry = 'Informe quatro dígitos no formato MM/AA.';
  else if (Number(expiry.slice(0, 2)) < 1 || Number(expiry.slice(0, 2)) > 12) errors.expiry = 'Informe um mês entre 01 e 12.';
  if (!/^\d{3}$/.test(card.cvv)) errors.cvv = 'Informe exatamente três dígitos para o CVV fictício.';
  return errors;
}

function decimal(cents) { return `${cents / 100n}.${String(cents % 100n).padStart(2, '0')}`; }
export function installmentPlan(total, count) {
  if (typeof total !== 'string' || !/^\d+\.\d{2}$/.test(total) || !Number.isInteger(count) || count < 1 || count > 12) throw Error('Parcelamento indisponível.');
  const [integer, fraction] = total.split('.'), cents = BigInt(integer) * 100n + BigInt(fraction), n = BigInt(count);
  const low = cents / n, remainder = cents % n;
  return { count, total, approximate: decimal((cents * 2n + n) / (n * 2n)),
    low: decimal(low), lowCount: count - Number(remainder), high: decimal(low + 1n), highCount: Number(remainder) };
}
