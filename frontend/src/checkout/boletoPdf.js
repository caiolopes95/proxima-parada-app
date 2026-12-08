import { formatMoney } from '../cart/presentation.js';
import { boletoDates, boletoDemoLine } from './paymentExperience.js';

// Small one-page vector PDF. Built-in PDF fonts, no external assets or libraries.
// Inputs are deliberately restricted to the order ID, official total and date.
function hexText(value) {
  const punctuation = { '—': 0x97, '–': 0x96 };
  return [...String(value).normalize('NFC').replace(/\u00a0/g, ' ')]
    .map(char => (punctuation[char] ?? (char.charCodeAt(0) <= 255 ? char.charCodeAt(0) : 63)).toString(16).padStart(2, '0')).join('');
}
const text = (value, x, y, size = 12, bold = false, color = '0.04 0.16 0.27') =>
  `BT /${bold ? 'F2' : 'F1'} ${size} Tf ${color} rg 1 0 0 1 ${x} ${y} Tm <${hexText(value)}> Tj ET`;

export function boletoPdf({ id, total, created_at }) {
  if (!Number.isSafeInteger(id) || id < 1 || typeof total !== 'string' || !/^\d+\.\d{2}$/.test(total)) throw Error('Documento indisponível.');
  const dates = boletoDates(created_at), commands = [];
  commands.push('0.04 0.16 0.27 rg 40 712 515 90 re f');
  // Same compass geometry and colors as Brand.jsx; inverted PDF Y axis.
  commands.push('q 1 0 0 -1 53 789 cm 0.482 0.776 1 RG 2.4 w',
    '61 32 m 61 48.016 48.016 61 32 61 c 15.984 61 3 48.016 3 32 c 3 15.984 15.984 3 32 3 c 48.016 3 61 15.984 61 32 c S',
    '1 1 1 rg 47 12 m 38 38 l 25 26 l h f',
    '0.482 0.776 1 rg 17 52 m 25 26 l 38 38 l h f',
    '0.043 0.161 0.271 rg 35.3 32 m 35.3 33.823 33.823 35.3 32 35.3 c 30.177 35.3 28.7 33.823 28.7 32 c 28.7 30.177 30.177 28.7 32 28.7 c 33.823 28.7 35.3 30.177 35.3 32 c f Q');
  commands.push(text('Próxima', 130, 761, 23, true, '1 1 1'), text('Parada', 130, 736, 23, true, '1 1 1'), text('.', 207, 736, 23, true, '0.482 0.776 1'));
  commands.push(text('BOLETO DEMONSTRATIVO', 310, 756, 13, true, '1 1 1'), text('Sem cobrança ou emissão bancária', 310, 736, 10, false, '0.75 0.86 1'));
  commands.push('q 0.9 0.92 0.95 rg BT /F2 23 Tf 0.866 0.5 -0.5 0.866 70 260 Tm', `<${hexText('SIMULAÇÃO — SEM VALIDADE BANCÁRIA')}> Tj ET Q`);
  commands.push(text('Documento exclusivamente demonstrativo', 54, 677, 19, true), text('Não utilize este documento para realizar pagamentos.', 54, 653, 11));
  commands.push(text(`Pedido #${id}`, 54, 603, 14, true), text('Valor total oficial', 355, 607, 11), text(formatMoney(total), 355, 580, 22, true));
  commands.push(text(`Data de emissão: ${dates.issued}`, 54, 559), text(`Vencimento demonstrativo: ${dates.due}`, 54, 533));
  commands.push(text('Três dias úteis: segunda a sexta, sem considerar feriados.', 54, 510, 10));
  commands.push(text('Beneficiário fictício: Próxima Parada', 54, 467, 13, true));
  commands.push(text('Código de barras ilustrativo — não escaneável', 54, 423, 11));
  // Sparse decorative bars with a diagonal strike: not a banking barcode.
  commands.push('0.12 0.3 0.5 RG 3 w 60 359 m 60 398 l 80 359 m 80 398 l 115 359 m 115 398 l 130 359 m 130 398 l 180 359 m 180 398 l 205 359 m 205 398 l 244 359 m 244 398 l S',
    '0.1 0.4 0.9 RG 4 w 55 350 m 255 407 l S');
  commands.push(text('ILUSTRATIVO', 310, 373, 16, true));
  commands.push(text('Linha fictícia e inválida para pagamentos', 54, 314, 12, true), text(boletoDemoLine(id), 54, 289, 10));
  commands.push(text('SIMULAÇÃO — SEM VALIDADE BANCÁRIA', 54, 171, 18, true), text('O pedido já foi concluído pelo fluxo da loja. Este PDF não altera seu status.', 54, 144, 10),
    text('Não contém dados bancários, CPF ou informações pessoais do comprador.', 54, 123, 10), text('Próxima Parada · Ambiente de estudos · Nenhum pagamento real', 54, 65, 10));
  const stream = commands.join('\n');
  const objects = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>',
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`];
  let pdf = '%PDF-1.4\n', offsets = [0];
  objects.forEach((object, index) => { offsets.push(pdf.length); pdf += `${index + 1} 0 obj\n${object}\nendobj\n`; });
  const xref = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.slice(1).map(offset => `${String(offset).padStart(10, '0')} 00000 n \n`).join('')}`;
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return new Blob([new TextEncoder().encode(pdf)], { type: 'application/pdf' });
}

export function downloadBoleto(order) {
  const url = URL.createObjectURL(boletoPdf(order)), link = document.createElement('a');
  link.href = url; link.download = `boleto-demonstrativo-pedido-${order.id}.pdf`;
  document.body.append(link); link.click(); link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
