import test from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { priceCents, validateSpecs, createOrder, publicOrder } from '../server/orders.js';

const specs = n => Array.from({ length: n }, (_, i) => ({
  prompt: `prompt ${i}`, genre: 'Synthwave', mood: 'Dreamy', duration: 24, bpm: 108
}));

test('price is $0.10 per track and rejects empty/oversized batches', () => {
  assert.equal(priceCents(specs(3)), 30);
  assert.throws(() => priceCents([]), /1\.\.96/);
  assert.throws(() => priceCents(specs(97)), /1\.\.96/);
});

test('validateSpecs rejects bad genre, duration and prompt', () => {
  assert.throws(() => validateSpecs([{ prompt: '', genre: 'Synthwave', duration: 24 }]), /prompt/i);
  assert.throws(() => validateSpecs([{ prompt: 'x', genre: 'Jazz', duration: 24 }]), /genre/i);
  assert.throws(() => validateSpecs([{ prompt: 'x', genre: 'Ambient', duration: 999 }]), /duration/i);
});

test('createOrder is deterministic in shape and publicOrder hides internals', () => {
  const data = { orders: [] };
  const order = createOrder(data, 'u1', specs(2), 'Night Drive');
  assert.equal(data.orders[0].id, order.id);
  assert.equal(order.status, 'pending_payment');
  assert.equal(order.priceCents, 20);
  assert.equal(order.walletId, null);
  assert.ok(!('passwordHash' in publicOrder(order)));
  assert.equal(publicOrder(order).trackCount, 2);
});
