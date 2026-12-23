import test from 'node:test';
import assert from 'node:assert/strict';
import {
  hashPassword,
  sanitizeProfile,
  signSessionToken,
  verifyPassword,
  verifySessionToken,
} from './serverAuth';

test('hashPassword and verifyPassword validate matching passwords and reject wrong ones', () => {
  const hash = hashPassword('Ballari@2026');
  assert.ok(hash.includes(':'));
  assert.equal(verifyPassword('Ballari@2026', hash), true);
  assert.equal(verifyPassword('wrong-pass', hash), false);
  assert.equal(verifyPassword('Ballari@2026', 'malformed'), false);
});

test('signSessionToken and verifySessionToken accept valid tokens and reject tampered or expired ones', () => {
  const secret = 'test-signing-secret-32-bytes-minimum';
  const token = signSessionToken(
    { sub: 'user-1', role: 'applicant', exp: Date.now() + 60_000 },
    secret,
  );
  const verified = verifySessionToken(token, secret);
  assert.ok(verified);
  assert.equal(verified?.sub, 'user-1');
  assert.equal(verified?.role, 'applicant');

  // Tampered token
  const [payload, sig] = token.split('.');
  assert.equal(verifySessionToken(`${payload}x.${sig}`, secret), null);
  assert.equal(verifySessionToken(token, 'different-secret'), null);

  // Expired token
  const expired = signSessionToken(
    { sub: 'user-1', role: 'applicant', exp: Date.now() - 1000 },
    secret,
  );
  assert.equal(verifySessionToken(expired, secret), null);
});

test('sanitizeProfile strips password_hash before returning user records', () => {
  const clean = sanitizeProfile({
    id: '123',
    email: 'contractor@example.in',
    password_hash: 'secret:hash',
    role: 'applicant',
  });
  assert.equal('password_hash' in clean, false);
  assert.equal(clean.email, 'contractor@example.in');
});
