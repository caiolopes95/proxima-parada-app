export const cartFingerprint = cart => JSON.stringify(cart?.items ?? null);
const folded = value => value?.normalize('NFC').toLocaleLowerCase('pt-BR') ?? null;
export const variantKey = item => JSON.stringify([item.product_id, folded(item.color)]);

/** Decimal strings are formatted directly, never multiplied or converted to floats. */
export function formatMoney(value) {
  if (typeof value !== 'string' || !/^\d+\.\d{2}$/.test(value)) return 'Indisponível';
  const [integer, cents] = value.split('.');
  return `R$\u00a0${BigInt(integer).toLocaleString('pt-BR')},${cents}`;
}

export function validateQuantity(value, stock, otherQuantity = 0) {
  if (!/^[1-9]\d*$/.test(String(value))) throw new Error('Informe uma quantidade inteira e positiva.');
  const quantity = Number(value);
  if (!Number.isSafeInteger(quantity) || quantity > 2147483647) throw new Error('Quantidade acima do limite permitido.');
  if (Number.isInteger(stock) && quantity + otherQuantity > stock) {
    throw new Error('A quantidade total deste produto supera o estoque disponível.');
  }
  return quantity;
}

export function otherUnits(cart, line) {
  return (cart?.items || []).filter(item => item.product_id === line.product_id && variantKey(item) !== variantKey(line))
    .reduce((sum, item) => sum + item.quantity, 0);
}

export function cartMessage(error) {
  const code = error?.reason || error?.code;
  const messages = {
    INSUFFICIENT_STOCK: 'Quantidade acima do estoque atual. Reduza a quantidade ou remova o item.',
    OUT_OF_STOCK: 'Um produto esgotou. Remova o item ou tente atualizar a cotação.',
    PRODUCT_UNAVAILABLE: 'Um produto não está mais disponível. Remova o item para continuar.',
    COLOR_REQUIRED: 'Selecione uma cor na página do produto antes de adicioná-lo novamente.',
    INVALID_COLOR: 'Uma cor não está mais disponível. Remova o item e escolha uma cor atual na página do produto.',
    CART_CHANGED: 'O carrinho mudou em outra aba. Confira os itens e atualize a cotação.',
    CORRUPT_STORAGE: 'Não foi possível ler o carrinho local. Os dados foram preservados.',
    INVALID_STORAGE: 'O formato do carrinho local não é suportado. Os dados foram preservados.',
    STORAGE_FULL: 'Não há espaço para salvar o carrinho. O conteúdo anterior foi preservado.',
    STORAGE_UNAVAILABLE: 'O armazenamento local está indisponível neste navegador.',
    LOCKS_UNAVAILABLE: 'Este navegador não permite alterações seguras no carrinho.',
    LOCK_FAILED: 'Não foi possível obter acesso ao carrinho. Tente novamente.',
    CART_BUSY: 'Aguarde a operação atual do carrinho.',
    REFERENCE_MISMATCH: 'Os dados do produto mudaram. Atualize a página e tente novamente.',
  };
  return messages[code] || 'Não foi possível atualizar o carrinho. Os itens foram preservados; tente novamente.';
}

export function pricesChanged(previous, current) {
  return Boolean(previous && current && current.items.some(item => previous.items.some(old =>
    variantKey(old) === variantKey(item) && old.unit_price !== item.unit_price)));
}
