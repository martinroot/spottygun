import { createServer } from 'node:http';
import { randomUUID } from 'node:crypto';
import { withStore } from './store.js';
import {
  hashPassword, verifyPassword, normalizeEmail, validEmail, validPassword,
  signSession, readSession, parseCookies
} from './auth.js';
import { createOrder, publicOrder } from './orders.js';
import { loadDvConfig, amountString, createWallet, verifyDvSignature, applyWebhook } from './payments.js';

const SESSION_MAX_AGE = 30 * 24 * 3600;

async function rawBody(req, max = 256000) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > max) {
      const error = new Error('Payload too large');
      error.status = 413;
      throw error;
    }
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString('utf8');
}

async function jsonBody(req) {
  const raw = await rawBody(req);
  if (!raw) return {};
  try {
    return JSON.parse(raw);
  } catch {
    const error = new Error('Invalid JSON');
    error.status = 400;
    throw error;
  }
}

function sendJson(res, status, value, headers = {}) {
  const payload = JSON.stringify(value);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(payload),
    'Cache-Control': 'no-store',
    ...headers
  });
  res.end(payload);
}

function sendError(res, error) {
  const status = Number(error?.status) || 500;
  sendJson(res, status, { error: status === 500 ? 'Internal error' : String(error.message) });
  if (status === 500) console.error(error);
}

function publicUser(user) {
  return { id: user.id, email: user.email, created: user.created };
}

function cookieFor(token, maxAge = SESSION_MAX_AGE) {
  return `sg_session=${token}; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=${maxAge}`;
}

export function createApiServer(env = process.env) {
  const port = Number(env.PORT || 8787);
  const dataFile = env.DATA_FILE || '/var/lib/spottygun/data.json';
  const secret = env.SESSION_SECRET;
  if (!secret) throw new Error('SESSION_SECRET is required');

  function userIdFrom(req) {
    const token = parseCookies(req.headers.cookie).sg_session;
    return readSession(token, secret);
  }

  async function currentUser(req, data) {
    const id = userIdFrom(req);
    return id ? data.users.find(user => user.id === id) || null : null;
  }

  return createServer(async (req, res) => {
    try {
      const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
      const path = url.pathname;

      if (req.method === 'GET' && path === '/api/health') {
        return sendJson(res, 200, { ok: true, ts: Date.now() });
      }

      if (req.method === 'POST' && path === '/api/auth/register') {
        const body = await jsonBody(req);
        const email = normalizeEmail(body.email);
        if (!validEmail(email) || !validPassword(body.password)) {
          return sendJson(res, 400, { error: 'Valid email and password (8+ chars) required' });
        }
        const result = await withStore(dataFile, data => {
          if (data.users.some(user => user.email === email)) {
            const error = new Error('Email already registered');
            error.status = 409;
            throw error;
          }
          const user = { id: randomUUID(), email, passwordHash: hashPassword(body.password), created: Date.now() };
          data.users.push(user);
          return { user: publicUser(user), token: signSession(user.id, secret, SESSION_MAX_AGE) };
        });
        return sendJson(res, 201, result, { 'Set-Cookie': cookieFor(result.token) });
      }

      if (req.method === 'POST' && path === '/api/auth/login') {
        const body = await jsonBody(req);
        const email = normalizeEmail(body.email);
        const result = await withStore(dataFile, data => {
          const user = data.users.find(item => item.email === email);
          if (!user || !verifyPassword(body.password, user.passwordHash)) {
            const error = new Error('Invalid email or password');
            error.status = 401;
            throw error;
          }
          return { user: publicUser(user), token: signSession(user.id, secret, SESSION_MAX_AGE) };
        });
        return sendJson(res, 200, result, { 'Set-Cookie': cookieFor(result.token) });
      }

      if (req.method === 'POST' && path === '/api/auth/logout') {
        return sendJson(res, 200, { ok: true }, { 'Set-Cookie': cookieFor('', 0) });
      }

      if (req.method === 'GET' && path === '/api/me') {
        const user = await withStore(dataFile, data => currentUser(req, data));
        if (!user) return sendJson(res, 401, { error: 'Not signed in' });
        return sendJson(res, 200, { user: publicUser(user) });
      }

      if (req.method === 'POST' && path === '/api/orders') {
        const body = await jsonBody(req);
        const order = await withStore(dataFile, data => {
          const user = currentUserSync(req, data);
          if (!user) {
            const error = new Error('Not signed in');
            error.status = 401;
            throw error;
          }
          return createOrder(data, user.id, body.specs, body.name);
        });
        return sendJson(res, 201, { order: publicOrder(order) });
      }

      if (req.method === 'GET' && path === '/api/orders') {
        const orders = await withStore(dataFile, data => {
          const user = currentUserSync(req, data);
          if (!user) {
            const error = new Error('Not signed in');
            error.status = 401;
            throw error;
          }
          return data.orders.filter(order => order.userId === user.id).map(publicOrder);
        });
        return sendJson(res, 200, { orders });
      }

      const payMatch = path.match(/^\/api\/orders\/([^/]+)\/pay$/);
      if (req.method === 'POST' && payMatch) {
        const payUrl = await withStore(dataFile, data => {
          const user = currentUserSync(req, data);
          if (!user) {
            const error = new Error('Not signed in');
            error.status = 401;
            throw error;
          }
          const order = data.orders.find(item => item.id === payMatch[1] && item.userId === user.id);
          if (!order) {
            const error = new Error('Order not found');
            error.status = 404;
            throw error;
          }
          if (order.status === 'paid') return null;
          const config = loadDvConfig(env);
          return createWallet(config, {
            amountUsd: amountString(order.priceCents),
            storeExternalId: order.id
          }).then(wallet => {
            order.walletId = wallet.walletId;
            return wallet.payUrl;
          });
        });
        return sendJson(res, 200, payUrl ? { payUrl } : { status: 'paid' });
      }

      if (req.method === 'POST' && path === '/api/dv_webhook') {
        const raw = await rawBody(req);
        let payload;
        try {
          payload = JSON.parse(raw);
        } catch {
          return sendJson(res, 400, { error: 'Invalid JSON' });
        }
        const config = loadDvConfig(env);
        if (!verifyDvSignature(raw, req.headers, config.client)) {
          return sendJson(res, 403, { error: 'Invalid signature' });
        }
        const result = await withStore(dataFile, data => applyWebhook(data, payload));
        return sendJson(res, 200, {
          ok: true,
          changed: result.changed,
          reason: result.reason || null,
          orderId: result.order?.id || null
        });
      }

      return sendJson(res, 404, { error: 'Not found' });
    } catch (error) {
      return sendError(res, error);
    }
  });

  function currentUserSync(req, data) {
    const id = userIdFrom(req);
    return id ? data.users.find(user => user.id === id) || null : null;
  }
}

if (process.argv[1] && import.meta.url === `file://${process.argv[1]}`) {
  const server = createApiServer(process.env);
  const port = Number(process.env.PORT || 8787);
  server.listen(port, '127.0.0.1', () => console.log(`spottygun-api listening on ${port}`));
}
