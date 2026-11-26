import test from 'node:test';
import assert from 'node:assert/strict';
import {
  hashPassword, verifyPassword, normalizeEmail, validEmail, validPassword,
  signSession, readSession, parseCookies
} from '../server/auth.js';

test('password hash verifies and rejects wrong password', () => {
  const hash = hashPassword('Test12345');
  assert.equal(verifyPassword('Test12345', hash), true);
  assert.equal(verifyPassword('wrong', hash), false);
});

test('email and password validation', () => {
  assert.equal(validEmail(normalizeEmail('  User@Example.COM ')), true);
  assert.equal(validEmail('not-an-email'), false);
  assert.equal(validPassword('short'), false);
  assert.equal(validPassword('Test12345'), true);
});

test('session token round-trip and tamper rejection', () => {
  const secret = 'test-secret';
  const token = signSession('user-1', secret);
  assert.equal(readSession(token, secret), 'user-1');
  assert.equal(readSession(token + 'x', secret), null);
  assert.equal(readSession('garbage', secret), null);
  assert.deepEqual(parseCookies('a=1; sg_session=abc; b=2'), { a: '1', sg_session: 'abc', b: '2' });
});
