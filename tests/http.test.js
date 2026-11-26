import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createApiServer } from '../server/index.js';
import { withStore } from '../server/store.js';

test('register -> me -> order -> list flow', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'sg-http-'));
  const dataFile = join(dir, 'data.json');
  const env = {
    SESSION_SECRET: 'test-secret',
    DATA_FILE: dataFile,
    DV_MERCHANT_API: 'http://127.0.0.1:1',
    DV_API_KEY: 'key',
    DV_CLIENT_KEY: 'client'
  };
  const server = createApiServer(env);
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  t.after(async () => {
    await new Promise(resolve => server.close(resolve));
    await rm(dir, { recursive: true, force: true });
  });

  const register = await fetch(`${base}/api/auth/register`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'Test@Example.com', password: 'Test12345' })
  });
  assert.equal(register.status, 201);
  const cookie = register.headers.get('set-cookie').split(';')[0];
  const reg = await register.json();
  assert.equal(reg.user.email, 'test@example.com');
  assert.ok(!('passwordHash' in reg.user));

  const me = await fetch(`${base}/api/me`, { headers: { Cookie: cookie } });
  assert.equal(me.status, 200);
  assert.equal((await me.json()).user.id, reg.user.id);

  const orderRes = await fetch(`${base}/api/orders`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', Cookie: cookie },
    body: JSON.stringify({ name: 'Night Drive', specs: [{ prompt: 'neon drive', genre: 'Synthwave', duration: 24 }] })
  });
  assert.equal(orderRes.status, 201);
  const order = (await orderRes.json()).order;
  assert.equal(order.priceCents, 10);

  const list = await fetch(`${base}/api/orders`, { headers: { Cookie: cookie } });
  assert.equal((await list.json()).orders[0].id, order.id);

  const denied = await fetch(`${base}/api/orders`);
  assert.equal(denied.status, 401);
  await withStore(dataFile, data => assert.equal(data.users.length, 1));
});
