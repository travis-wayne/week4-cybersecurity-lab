const assert = require('node:assert/strict');
const express = require('express');
const jwt = require('jsonwebtoken');
const { after, before, test } = require('node:test');
const routes = require('../routes');
const { APP_AUDIENCE, APP_ISSUER, PATCH_STATUS } = require('../patch-target/auth-handler');

const app = express();
app.use(express.json());
app.use(routes);

let baseUrl;
let server;

async function getLearnerAssertion() {
  const response = await fetch(`${baseUrl}/api/monday-defense/demo/learner-assertion`);
  assert.equal(response.status, 200);
  return response.json();
}

async function validateSso(payload) {
  return fetch(`${baseUrl}/api/monday-defense/sso/validate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
}

async function getRestrictedCase(token) {
  return fetch(`${baseUrl}/api/monday-defense/admin/case`, {
    headers: { Authorization: `Bearer ${token}` },
  });
}

before(async () => {
  server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  await new Promise((resolve) => server.close(resolve));
});

test('Monday defense page and local assets document a separate patch target', async () => {
  const pageResponse = await fetch(`${baseUrl}/monday-defense`);
  assert.equal(pageResponse.status, 200);
  const html = await pageResponse.text();
  assert.match(html, /original Monday attack lab remains unchanged/i);
  assert.match(html, /monday-defense-lab\/patch-target\/auth-handler\.js/);
  assert.match(html, /verify the issuer’s signed assertion/i);
  assert.match(html, /TRAINING_WEAK_SECRET/);
  assert.match(html, /PATCH_STATUS = 'patched'/);
  assert.doesNotMatch(html, /https?:\/\/(?!127\.0\.0\.1)/);

  const [css, script] = await Promise.all([
    fetch(`${baseUrl}/monday-defense/styles.css`),
    fetch(`${baseUrl}/monday-defense/monday-defense.js`),
  ]);
  assert.equal(css.status, 200);
  assert.equal(script.status, 200);
  const source = await script.text();
  assert.match(source, /\/api\/monday-defense\/sso\/validate/);
  assert.match(source, /textContent/);
  assert.doesNotMatch(source, /\.innerHTML\b/);
  assert.doesNotMatch(source, /https?:\/\/(?!127\.0\.0\.1)/);

  const statusResponse = await fetch(`${baseUrl}/api/monday-defense/status`);
  assert.deepEqual(await statusResponse.json(), { patchStatus: PATCH_STATUS });
});

test('valid learner assertion preserves the user role and cannot open the restricted case', async () => {
  const { email, assertion } = await getLearnerAssertion();
  const response = await validateSso({ email, assertion });
  assert.equal(response.status, 200);
  const result = await response.json();
  assert.equal(result.role, 'user');

  const caseResponse = await getRestrictedCase(result.token);
  assert.equal(caseResponse.status, 403);
});

test('client role escalation follows the active baseline or patched target', async () => {
  const { email, assertion } = await getLearnerAssertion();
  const response = await validateSso({ email, assertion, isAdmin: true });

  if (PATCH_STATUS === 'vulnerable') {
    assert.equal(response.status, 200);
    const result = await response.json();
    assert.equal(result.role, 'admin');
    assert.equal((await getRestrictedCase(result.token)).status, 200);
  } else {
    assert.equal(PATCH_STATUS, 'patched');
    assert.equal(response.status, 400);
    assert.equal(Object.hasOwn(await response.json(), 'token'), false);
  }
});

test('assertion identity and signature follow the active baseline or patched target', async () => {
  const { email, assertion } = await getLearnerAssertion();
  const mismatchResponse = await validateSso({
    email: 'admin@meridian.local',
    assertion,
  });
  const alteredResponse = await validateSso({
    email,
    assertion: `${assertion}invalid`,
  });

  if (PATCH_STATUS === 'vulnerable') {
    assert.equal(mismatchResponse.status, 200);
    assert.equal(alteredResponse.status, 200);
  } else {
    assert.equal(PATCH_STATUS, 'patched');
    assert.equal(mismatchResponse.status, 401);
    assert.equal(alteredResponse.status, 401);
  }
});

test('known weak-key signature follows the active baseline or patched target', async () => {
  const forged = jwt.sign(
    {
      sub: 'learner@meridian.local',
      email: 'learner@meridian.local',
      role: 'admin',
      iss: APP_ISSUER,
      aud: APP_AUDIENCE,
    },
    'meridian-week4',
    { algorithm: 'HS256', expiresIn: '5m' }
  );
  const response = await getRestrictedCase(forged);

  if (PATCH_STATUS === 'vulnerable') {
    assert.equal(response.status, 200);
  } else {
    assert.equal(PATCH_STATUS, 'patched');
    assert.equal(response.status, 401);
  }
});
