import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { withStore } from '../server/store.js';

test('withStore creates file, keeps arrays and serializes writers', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'sg-store-'));
  const file = join(dir, 'data.json');
  await Promise.all([
    withStore(file, data => { data.users.push({ id: 'u1' }); }),
    withStore(file, data => { data.orders.push({ id: 'o1' }); })
  ]);
  const data = JSON.parse(await readFile(file, 'utf8'));
  assert.deepEqual(data.users, [{ id: 'u1' }]);
  assert.deepEqual(data.orders, [{ id: 'o1' }]);
  assert.deepEqual(data.webhooks, []);
});
