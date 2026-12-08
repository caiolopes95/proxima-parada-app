// Presentation only: no order mutations, banking identifiers or persisted state.
export const pixDemoCode = id => `PIX-DEMONSTRACAO-PROXIMA-PARADA-PEDIDO-${id}`;
export const boletoDemoLine = id => `BOLETO-DEMONSTRACAO-SEM-VALIDADE-PEDIDO-${id}`;

export function boletoDates(createdAt) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(new Date(createdAt)).map(part => [part.type, part.value]));
  const issued = `${parts.day}/${parts.month}/${parts.year}`;
  const date = new Date(Date.UTC(Number(parts.year), Number(parts.month) - 1, Number(parts.day)));
  for (let days = 0; days < 3;) {
    date.setUTCDate(date.getUTCDate() + 1);
    if (date.getUTCDay() !== 0 && date.getUTCDay() !== 6) days++;
  }
  return { issued, due: `${String(date.getUTCDate()).padStart(2, '0')}/${String(date.getUTCMonth() + 1).padStart(2, '0')}/${date.getUTCFullYear()}` };
}

export function demoCountdown(deadline, now = Date.now()) {
  const seconds = Math.max(0, Math.ceil((deadline - now) / 1000));
  return { seconds, label: `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}` };
}
