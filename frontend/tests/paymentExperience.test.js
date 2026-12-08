import test from 'node:test';
import assert from 'node:assert/strict';
import { boletoDates, demoCountdown, pixDemoCode, boletoDemoLine } from '../src/checkout/paymentExperience.js';
import { boletoPdf } from '../src/checkout/boletoPdf.js';
import { catalogProductColorImage } from '../src/catalog/productImages.js';

test('demonstrative dates use Sao Paulo, skip weekends and cross years', () => {
  assert.deepEqual(boletoDates('2026-12-05T01:30:00Z'), { issued: '04/12/2026', due: '09/12/2026' });
  assert.equal(boletoDates('2026-12-31T15:00:00Z').due, '05/01/2027');
  assert.equal(demoCountdown(1800000, 0).label, '30:00');
  assert.equal(demoCountdown(1800000, 1000).label, '29:59');
  assert.equal(demoCountdown(1800000, 1900000).label, '00:00');
  assert.match(pixDemoCode(42), /^PIX-DEMONSTRACAO-/);
  assert.match(boletoDemoLine(42), /^BOLETO-DEMONSTRACAO-/);
});
test('demonstrative PDF has valid object offsets and excludes personal fields', async () => {
  const blob = boletoPdf({ id: 42, total: '19.90', created_at: '2026-12-05T01:30:00Z', buyer: { email: 'OMIT-PERSONAL' }, address: { street: 'OMIT-PERSONAL' } });
  const source = Buffer.from(await blob.arrayBuffer()).toString('ascii');
  assert.equal(blob.type, 'application/pdf'); assert.ok(source.startsWith('%PDF-1.4'));
  const text = [...source.matchAll(/<([0-9a-f]+)> Tj/g)].map(m => Buffer.from(m[1], 'hex').toString('latin1')).join('\n');
  assert.match(text, /SEM VALIDADE BANCÁRIA/); assert.match(text, /19,90/); assert.match(text, /09\/12\/2026/);
  assert.doesNotMatch(text, /OMIT-PERSONAL/);
  const xref = Number(source.match(/startxref\n(\d+)/)[1]); assert.equal(source.slice(xref, xref + 4), 'xref');
  [...source.matchAll(/(\d{10}) 00000 n/g)].forEach((m, i) => assert.ok(source.slice(Number(m[1])).startsWith(`${i + 1} 0 obj`)));
  for (const order of [{ id: 0, total: '19.90' }, { id: 1, total: 19.9 }, { id: 1, total: 'private' }]) assert.throws(() => boletoPdf(order));
});
test('color photographs resolve exact variants, primary image and unknown combinations safely', () => {
  assert.equal(catalogProductColorImage('ML-002', 'Preto').src, '/images/products/ml-002-preto.webp');
  assert.equal(catalogProductColorImage('ML-002', 'Azul').src, '/images/products/ml-002.webp');
  assert.equal(catalogProductColorImage('ML-002', '').exact, true);
  assert.equal(catalogProductColorImage('ML-002', 'Não cadastrada').exact, false);
  assert.equal(catalogProductColorImage('XX-999', 'Preto'), null);
});
