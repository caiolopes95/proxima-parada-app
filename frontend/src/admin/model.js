export class AdminError extends Error {
  constructor(code, field) { super('Não foi possível concluir a operação administrativa.'); this.code = code; this.field = field; }
}
const invalid = field => { throw new AdminError('ADMIN_VALIDATION', field); };
const text = (value, field, max) => {
  if (typeof value !== 'string' || !value.trim() || (max && value.trim().length > max)) invalid(field);
  return value.trim();
};
export function stockBody(value) {
  if (!/^\d+$/.test(String(value))) invalid('stock');
  const stock = Number(value);
  if (!Number.isSafeInteger(stock) || stock > 2147483647) invalid('stock');
  return { stock };
}
export function productBody(data, { create = false } = {}) {
  const price = text(data.price, 'price').replace(',', '.');
  if (!/^\d{1,10}(\.\d{1,2})?$/.test(price) || /^0+(\.0+)?$/.test(price)) invalid('price');
  const category_id = Number(data.category_id);
  if (!Number.isSafeInteger(category_id) || category_id < 1) invalid('category_id');
  const colors = text(data.colors, 'colors').split('\n').map(value => text(value, 'colors', 50).normalize('NFC'));
  if (new Set(colors.map(value => value.toLocaleLowerCase('pt-BR'))).size !== colors.length) invalid('colors');
  const image_filename = text(data.image_filename, 'image_filename', 200);
  if (!/^[A-Za-z0-9][A-Za-z0-9_-]*\.webp$/.test(image_filename)) invalid('image_filename');
  const body = { name: text(data.name, 'name', 200), brand: text(data.brand, 'brand', 100).normalize('NFC').replace(/\s+/g, ' '), category_id,
    product_type: text(data.product_type, 'product_type', 100), description: text(data.description, 'description'),
    price, size: text(data.size, 'size', 100), capacity: data.capacity?.trim() ? text(data.capacity, 'capacity', 100) : null,
    colors, image_filename, characteristics: text(data.characteristics, 'characteristics') };
  if (create) {
    const sku = text(data.sku, 'sku'); if (!/^[A-Z]{2}-\d{3}$/.test(sku)) invalid('sku');
    Object.assign(body, { sku, ...stockBody(data.stock), is_active: data.is_active === 'on' });
  }
  return body;
}
export function validAdminProduct(value) {
  if (!Number.isSafeInteger(value?.id) || value.id < 1 || typeof value.is_active !== 'boolean' ||
    !Number.isInteger(value.stock) || value.stock < 0 || typeof value.name !== 'string' ||
    typeof value.brand !== 'string' || !value.brand.trim() || value.brand.length > 100 ||
    !/^\d+\.\d{2}$/.test(value.price) || !Number.isSafeInteger(value.category?.id) ||
    !Array.isArray(value.colors) || typeof value.image_filename !== 'string') throw new AdminError('ADMIN_RESPONSE');
  return value;
}
export const adminPage = hash => {
  const value = new URLSearchParams(hash.split('?')[1] || '').get('page') || '1';
  return /^[1-9]\d*$/.test(value) && Number(value) <= 2147483647 ? Number(value) : 1;
};
export function adminMessage(error) {
  if (error?.status === 403) return 'Acesso negado. Esta operação exige perfil ADMIN atual no servidor.';
  if (error?.status === 401 || error?.code === 'SESSION_CHANGED') return 'Sua sessão mudou ou expirou. Entre novamente antes de continuar.';
  if (error?.code === 'ADMIN_VALIDATION') {
    const fields = { price: 'Informe preço positivo, até 9999999999,99 e no máximo duas casas decimais.',
      stock: 'Informe estoque inteiro entre 0 e 2147483647.', colors: 'Informe uma cor por linha, sem repetições, com até 50 caracteres.',
      sku: 'Informe SKU com duas letras maiúsculas, hífen e três dígitos.',
      image_filename: 'Informe somente um nome local .webp, sem diretório ou URL.',
      category_id: 'Selecione uma categoria existente.' };
    return fields[error.field] || 'Preencha os campos obrigatórios dentro dos limites indicados.';
  }
  if (error?.reason === 'SKU_ALREADY_EXISTS') return 'Este SKU já está cadastrado, inclusive se o produto estiver inativo.';
  if (error?.reason === 'INVALID_CATEGORY') return 'A categoria não está disponível. Atualize a listagem.';
  if (error?.status === 404) return 'Registro não encontrado. Atualize a listagem.';
  if (error?.status === 422) return 'A API recusou os dados. Confira os campos e os limites informados.';
  if (error?.code === 'ADMIN_CHANGED') return 'O produto mudou desde a consulta. Confira os dados atualizados antes de confirmar novamente.';
  return 'Serviço indisponível. Consulte o estado atual antes de repetir uma alteração.';
}
