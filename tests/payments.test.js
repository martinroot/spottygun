import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { signRequest, verifyDvSignature, applyWebhook, amountString } from '../server/payments.js';

const CLIENT = 'client-key-123';
const raw = JSON.stringify({ type: 'PaymentReceived', store_external_id: 'ord_1', data: { amount: 1 } });
const signature = createHash('sha256').update(raw + CLIENT).digest('hex');

test('signature accepted for raw body and canonical JSON, rejected when tampered', () => {
  assert.equal(verifyDvSignature(raw, { 'x-signature': signature }, CLIENT), true);
  assert.equal(verifyDvSignature(raw, { 'x-sign': signature }, CLIENT), true);
  assert.equal(verifyDvSignature(raw.replace('ord_1', 'ord_2'), { 'x-signature': signature }, CLIENT), false);
  assert.equal(verifyDvSignature(raw, {}, CLIENT), false);
});

test('signRequest matches SDK body+key rule for parsed objects', () => {
  const body = { b: 2, a: 1 };
  const canonical = '{"a":1,"b":2}';
  assert.equal(signRequest(body, CLIENT), createHash('sha256').update(canonical + CLIENT).digest('hex'));
});

test('webhook marks order paid once and ignores duplicates', () => {
  const data = { orders: [{ id: 'ord_1', status: 'pending_payment', priceCents: 10, walletId: null, paidAt: null }], webhooks: [] };
  const payload = JSON.parse(raw);
  const first = applyWebhook(data, payload);
  assert.equal(first.changed, true);
  assert.equal(data.orders[0].status, 'paid');
  const second = applyWebhook(data, payload);
  assert.equal(second.changed, false);
  assert.equal(second.reason, 'duplicate');
  assert.equal(data.webhooks.length, 1);
});

test('amount string is USD with two decimals', () => {
  assert.equal(amountString(10), '0.10');
  assert.equal(amountString(235), '2.35');
});
