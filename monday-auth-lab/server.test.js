const assert = require('node:assert/strict');
const { after, before, test } = require('node:test');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const jwt = require('jsonwebtoken');

const userStorePath = path.join(os.tmpdir(), `meridian-users-${process.pid}.json`);
process.env.MERIDIAN_USER_STORE = userStorePath;
const app = require('./server');

let baseUrl;
let server;

before(() => {
  server = app.listen(0);
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  await new Promise((resolve) => server.close(resolve));
  fs.rmSync(userStorePath, { force: true });
  delete process.env.MERIDIAN_USER_STORE;
});

test('the public home page and learner dashboard link to defense lessons', async () => {
  const homeResponse = await fetch(`${baseUrl}/`);
  assert.equal(homeResponse.status, 200);
  const homePage = await homeResponse.text();
  assert.match(homePage, /href="\/tuesday"[^>]*>Open Tuesday SQL injection lab/);
  assert.match(homePage, /href="\/monday-defense"[^>]*>Open Monday authentication defense lab/);
  assert.match(homePage, /href="\/thursday"[^>]*>Open Thursday defense lab/);

  const loginResponse = await fetch(`${baseUrl}/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ username: 'learner', password: 'learner' }),
    redirect: 'manual',
  });
  const cookie = loginResponse.headers.get('set-cookie').split(';')[0];
  const dashboardResponse = await fetch(`${baseUrl}/dashboard`, { headers: { cookie } });
  assert.equal(dashboardResponse.status, 200);
  const dashboard = await dashboardResponse.text();
  assert.match(dashboard, /href="\/monday-defense"/);
  assert.match(dashboard, /Trusted roles, signing keys, and retest/);
  assert.match(dashboard, /href="\/thursday"/);
  assert.match(dashboard, /Safe logs, SQL patch, and retest/);
});

test('a learner session exposes claims and cannot enter admin', async () => {
  const loginResponse = await fetch(`${baseUrl}/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ username: 'learner', password: 'learner' }),
    redirect: 'manual',
  });
  assert.equal(loginResponse.status, 302);

  const cookie = loginResponse.headers.get('set-cookie').split(';')[0];
  const sessionResponse = await fetch(`${baseUrl}/api/session`, {
    headers: { cookie },
  });
  assert.equal(sessionResponse.status, 200);
  const session = await sessionResponse.json();
  assert.equal(session.claims.role, 'user');

  const adminResponse = await fetch(`${baseUrl}/admin`, { headers: { cookie } });
  assert.equal(adminResponse.status, 403);
  assert.match(await adminResponse.text(), /This area is for administrators/);

  const restrictedCaseResponse = await fetch(`${baseUrl}/api/admin/case`, { headers: { cookie } });
  assert.equal(restrictedCaseResponse.status, 403);
  assert.doesNotMatch(await restrictedCaseResponse.text(), /LAB-IR-204-ORCHID/);
});

test('a learner can register, sign in, and revoke their session on sign-out', async () => {
  const email = `student-${Date.now()}@example.edu`;
  const registrationResponse = await fetch(`${baseUrl}/register`, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      displayName: 'Avery Student',
      email,
      password: 'practice-password',
      confirmPassword: 'practice-password',
    }),
    redirect: 'manual',
  });
  assert.equal(registrationResponse.status, 302);
  assert.equal(registrationResponse.headers.get('location'), '/dashboard');

  const cookie = registrationResponse.headers.get('set-cookie').split(';')[0];
  const sessionResponse = await fetch(`${baseUrl}/api/session`, { headers: { cookie } });
  assert.equal(sessionResponse.status, 200);
  const { claims } = await sessionResponse.json();
  assert.equal(claims.email, email);
  assert.equal(claims.displayName, 'Avery Student');
  assert.equal(claims.role, 'user');
  const savedUser = fs.readFileSync(userStorePath, 'utf8');
  assert.ok(savedUser.includes(email));
  assert.ok(!savedUser.includes('practice-password'));

  const duplicateResponse = await fetch(`${baseUrl}/register`, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      displayName: 'Another Student',
      email: email.toUpperCase(),
      password: 'practice-password',
      confirmPassword: 'practice-password',
    }),
    redirect: 'manual',
  });
  assert.equal(duplicateResponse.headers.get('location'), '/register?error=exists');

  const logoutResponse = await fetch(`${baseUrl}/logout`, {
    method: 'POST',
    headers: { cookie },
    redirect: 'manual',
  });
  assert.equal(logoutResponse.status, 302);
  assert.match(logoutResponse.headers.get('set-cookie'), /Max-Age=0/);

  const revokedResponse = await fetch(`${baseUrl}/api/session`, { headers: { cookie } });
  assert.equal(revokedResponse.status, 401);

  const failedLoginResponse = await fetch(`${baseUrl}/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ username: email, password: 'wrong-password' }),
    redirect: 'manual',
  });
  assert.equal(failedLoginResponse.headers.get('location'), '/?error=credentials');

  const loginResponse = await fetch(`${baseUrl}/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ username: email, password: 'practice-password' }),
    redirect: 'manual',
  });
  assert.equal(loginResponse.status, 302);
  assert.equal(loginResponse.headers.get('location'), '/dashboard');
});

test('registration rejects mismatched and short passwords', async () => {
  for (const [password, confirmPassword, expectedError] of [
    ['short', 'short', 'password'],
    ['valid-password', 'different-password', 'mismatch'],
  ]) {
    const response = await fetch(`${baseUrl}/register`, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        displayName: 'New Learner',
        email: `${expectedError}-${Date.now()}@example.edu`,
        password,
        confirmPassword,
      }),
      redirect: 'manual',
    });
    assert.equal(response.headers.get('location'), `/register?error=${expectedError}`);
  }
});

test('reset removes registered learners, clears activity, and invalidates sessions', async () => {
  const email = `reset-${Date.now()}@example.edu`;
  const registration = await fetch(`${baseUrl}/register`, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      displayName: 'Reset Learner',
      email,
      password: 'practice-password',
      confirmPassword: 'practice-password',
    }),
    redirect: 'manual',
  });
  const cookie = registration.headers.get('set-cookie').split(';')[0];

  const reset = await fetch(`${baseUrl}/api/reset`, { method: 'POST' });
  assert.equal(reset.status, 200);
  assert.deepEqual(await reset.json(), {
    ok: true,
    registeredAccountsCleared: true,
    demoAccountsRetained: true,
    sessionsInvalidated: true,
  });

  const staleSession = await fetch(`${baseUrl}/api/session`, { headers: { cookie } });
  assert.equal(staleSession.status, 401);
  const activity = await fetch(`${baseUrl}/api/activity`);
  assert.deepEqual((await activity.json()).activity, []);

  const removedAccountLogin = await fetch(`${baseUrl}/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ username: email, password: 'practice-password' }),
    redirect: 'manual',
  });
  assert.equal(removedAccountLogin.headers.get('location'), '/?error=credentials');

  const demoLogin = await fetch(`${baseUrl}/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ username: 'learner', password: 'learner' }),
    redirect: 'manual',
  });
  assert.equal(demoLogin.status, 302);
});

test('the weak JWT secret permits forged admin access', async () => {
  const forged = jwt.sign(
    { sub: 'learner', username: 'learner', role: 'admin', iss: 'meridian-desk' },
    'meridian-week4',
    { expiresIn: '1h' }
  );

  const response = await fetch(`${baseUrl}/admin`, {
    headers: { authorization: `Bearer ${forged}` },
  });
  assert.equal(response.status, 200);
  const body = await response.text();
  assert.match(body, /Admin Centre/);
  assert.match(body, /Elevated access confirmed/);
  assert.match(body, /LAB-IR-204-ORCHID/);
});

test('the SSO validation route can be abused and rejects missing email', async () => {
  const abuseResponse = await fetch(`${baseUrl}/api/sso/validate`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email: 'learner@example.com', isAdmin: true }),
  });
  assert.equal(abuseResponse.status, 200);
  const abuse = await abuseResponse.json();
  assert.equal(abuse.role, 'admin');
  assert.equal(jwt.verify(abuse.token, 'meridian-week4').role, 'admin');

  const caseResponse = await fetch(`${baseUrl}/api/admin/case`, {
    headers: { authorization: `Bearer ${abuse.token}` },
  });
  assert.equal(caseResponse.status, 200);
  const restrictedCase = await caseResponse.json();
  assert.equal(restrictedCase.case.caseId, 'IR-204');
  assert.equal(restrictedCase.case.evidenceMarker, 'LAB-IR-204-ORCHID');

  const invalidResponse = await fetch(`${baseUrl}/api/sso/validate`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({}),
  });
  assert.equal(invalidResponse.status, 400);
});
