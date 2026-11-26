import { createHash, timingSafeEqual } from 'node:crypto';

export function loadDvConfig(env = process.env) {
  const api = env.DV_MERCHANT_API;
  const key = env.DV_API_KEY;
  const client = env.DV_CLIENT_KEY;
  if (!api || !key || !client) {
    throw new Error('DV_MERCHANT_API, DV_API_KEY and DV_CLIENT_KEY are required');
  }
  return { api: String(api).replace(/\/$/, ''), key, client };
}

export function amountString(cents) {
  return (Number(cents) / 100).toFixed(2);
}

export async function createWallet(config, { amountUsd, storeExternalId }) {
  const response = await fetch(`${config.api}/wallet`, {
    method: 'POST',
    headers: { 'X-Api-Key': config.key, 'Content-Type': 'application/json' },
    body: JSON.stringify({ amount: amountUsd, currency_code: 'USD', store_external_id: storeExternalId })
  });
  const json = await response.json().catch(() => null);
  if (!response.ok || json?.code !== 200 || !json?.data?.pay_url) {
    throw new Error(`DV wallet failed (${response.status}): ${JSON.stringify(json).slice(0, 300)}`);
  }
  return { payUrl: json.data.pay_url, walletId: json.data.id, addresses: json.data.address || [] };
}

function sorted(value) {
  if (Array.isArray(value)) return value.map(sorted);
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.keys(value).sort().map(key => [key, sorted(value[key])]));
  }
  return value;
}

export function signRequest(body, clientKey) {
  const canonical = JSON.stringify(sorted(body));
  return createHash('sha256').update(canonical + clientKey).digest('hex');
}

function equalHex(a, b) {
  const left = Buffer.from(String(a || ''));
  const right = Buffer.from(String(b || ''));
  return left.length === right.length && left.length > 0 && timingSafeEqual(left, right);
}

export function verifyDvSignature(raw, headers, clientKey) {
  const supplied = [
    headers['x-signature'],
    headers['x-signature-sha256'],
    headers['x-sign']
  ].filter(Boolean);
  if (!supplied.length) return false;

  const bodies = new Set([String(raw)]);
  try {
    const parsed = JSON.parse(String(raw));
    if (parsed && typeof parsed === 'object') bodies.add(JSON.stringify(sorted(parsed)));
  } catch {}

  const candidates = [];
  for (const body of bodies) {
    candidates.push(createHash('sha256').update(body + clientKey).digest('hex'));
  }
  return supplied.some(sig => candidates.some(candidate => equalHex(sig, candidate)));
}

export function applyWebhook(data, payload) {
  const type = String(payload?.type || payload?.event || '');
  if (!/PaymentReceived|Confirmed|paid/i.test(type)) {
    return { changed: false, reason: 'not-confirmation' };
  }
  const externalId = payload?.store_external_id
    || payload?.data?.store_external_id
    || payload?.wallet?.store_external_id
    || null;
  const walletId = payload?.wallet_id
    || payload?.data?.wallet_id
    || payload?.wallet?.id
    || null;
  const eventId = String(payload?.id || payload?.txid || payload?.data?.txid
    || `${type}:${externalId || walletId || ''}:${payload?.data?.amount || ''}`);

  if (data.webhooks.some(item => item.id === eventId)) {
    return { changed: false, reason: 'duplicate' };
  }
  data.webhooks.unshift({ id: eventId, at: Date.now(), type });
  if (data.webhooks.length > 500) data.webhooks.length = 500;

  const order = data.orders.find(item =>
    (externalId && item.id === externalId) || (walletId && item.walletId === walletId));
  if (!order) return { changed: false, reason: 'unknown-order' };
  if (order.status === 'paid') return { changed: false, reason: 'already-paid' };

  order.status = 'paid';
  order.paidAt = Date.now();
  return { changed: true, order };
}
