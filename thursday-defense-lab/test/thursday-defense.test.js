const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { after, before, test } = require('node:test');

const userStorePath = path.join(os.tmpdir(), `meridian-thursday-users-${process.pid}.json`);
process.env.MERIDIAN_USER_STORE = userStorePath;
const app = require('../../monday-auth-lab/server');
const { getSharedDatabase } = require('../../tuesday-SQL-injection-lab/database-instance');
const { booleanInput, approvedInput, caseChallengeInput } = require('./test-inputs');
const { listEvents, MAX_EVENTS, recordEvent } = require('../logs');
const { LIMIT, WINDOW_MS, consume, reset } = require('../rate-limit');
const { createRedisSimulation, KEY_TTL_SECONDS } = require('../redis-demo');
const patchTarget = require('../patch-target/search-handler');

let baseUrl;
let server;

function sessionCookie(suffix) {
  return `week4_thursday_session=${suffix.padStart(48, '0')}`;
}

async function search(input, cookie) {
  const params = new URLSearchParams({ q: input });
  return fetch(`${baseUrl}/api/thursday/search?${params}`, {
    headers: { Cookie: cookie },
  });
}

before(async () => {
  server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  await new Promise((resolve) => server.close(resolve));
  fs.rmSync(userStorePath, { force: true });
  delete process.env.MERIDIAN_USER_STORE;
});

test('Thursday target state matches actual behavior for baseline or completed patch', async () => {
  assert.ok(['vulnerable', 'patched'].includes(patchTarget.PATCH_STATUS));
  const db = await getSharedDatabase();
  const normal = patchTarget.searchCatalog(db, 'notebook');
  assert.equal(normal.length, 1);
  assert.equal(normal[0].name, 'Meridian Notebook');

  const boolean = patchTarget.searchCatalog(db, booleanInput);
  const customers = patchTarget.searchCatalog(db, approvedInput);
  const cases = patchTarget.searchCatalog(db, caseChallengeInput);
  if (patchTarget.PATCH_STATUS === 'vulnerable') {
    assert.equal(boolean.length, 13);
    assert.equal(customers.filter((row) => row.recordType === 'customer').length, 8);
    assert.equal(cases.filter((row) => row.recordType === 'case').length, 1);
  } else {
    assert.equal(patchTarget.PATCH_STATUS, 'patched');
    assert.ok(boolean.every((row) => ![1011, 1012, 1013].includes(row.id)));
    assert.equal(customers.filter((row) => row.recordType === 'customer').length, 0);
    assert.equal(cases.filter((row) => row.recordType === 'case').length, 0);
    assert.equal(cases.some((row) => Object.hasOwn(row, 'flag')), false);
  }
});

test('the editable patch status cannot make vulnerable behavior pass patched assertions', async () => {
  const db = await getSharedDatabase();
  const rows = patchTarget.searchCatalog(db, approvedInput);
  const behaviorIsPatched = rows.every((row) => row.recordType === 'product' && !Object.hasOwn(row, 'flag'));
  if (patchTarget.PATCH_STATUS === 'patched') {
    assert.ok(behaviorIsPatched, 'A patched marker must be accompanied by blocked customer disclosure.');
  } else {
    assert.equal(patchTarget.PATCH_STATUS, 'vulnerable');
    assert.equal(behaviorIsPatched, false, 'The unmodified baseline should expose the teaching rows.');
  }
});

test('Thursday page and static files load locally and document the correct edit target', async () => {
  const response = await fetch(`${baseUrl}/thursday`);
  assert.equal(response.status, 200);
  const html = await response.text();
  assert.match(html, /INTENTIONALLY VULNERABLE — LOCAL TRAINING ONLY/);
  assert.match(html, /thursday-defense-lab\/patch-target\/search-handler\.js/);
  assert.match(html, /mousepad thursday-defense-lab\/patch-target\/search-handler\.js/);
  assert.match(html, /Parameterized queries are the primary fix/);
  assert.match(html, /Simulation — in-memory preview; no Redis server is connected/);
  assert.match(html, /Learning outcomes/);
  assert.match(html, /What to do/);
  assert.match(html, /What the fix changes/);
  assert.match(html, /Ctrl\+F/);
  assert.match(html, /const PATCH_STATUS = 'vulnerable';/);
  assert.match(html, /const PATCH_STATUS = 'patched';/);
  assert.match(html, /Expected proof/);
  assert.match(html, /Record evidence/);
  assert.doesNotMatch(html, /https?:\/\/(?!127\.0\.0\.1)/);

  const [css, js] = await Promise.all([
    fetch(`${baseUrl}/thursday/styles.css`),
    fetch(`${baseUrl}/thursday/thursday.js`),
  ]);
  assert.equal(css.status, 200);
  assert.equal(js.status, 200);
  const script = await js.text();
  assert.match(script, /\/api\/thursday\/search/);
  assert.match(script, /textContent/);
  assert.doesNotMatch(script, /\.innerHTML\b/);
  assert.doesNotMatch(script, /https?:\/\/(?!127\.0\.0\.1)/);
});

test('Thursday route uses its patch target, shares the catalog, and reports remaining limit', async () => {
  const cookie = sessionCookie('a1');
  const response = await search('notebook', cookie);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.equal(response.headers.get('x-ratelimit-limit'), String(LIMIT));
  assert.equal(response.headers.get('x-ratelimit-remaining'), String(LIMIT - 1));
  const result = await response.json();
  assert.equal(result.patchStatus, patchTarget.PATCH_STATUS);
  assert.equal(result.rows.length, 1);
  assert.equal(result.rows[0].id, 1001);
  assert.equal(result.rows[0].recordType, 'product');
  assert.equal(result.rateLimit.remaining, LIMIT - 1);
});

test('Thursday HTTP route behavior matches the active target for all positive and negative controls', async () => {
  const cookie = sessionCookie('c1');
  const normalResponse = await search('notebook', cookie);
  assert.equal(normalResponse.status, 200);
  const normal = await normalResponse.json();
  assert.equal(normal.rows.length, 1);
  assert.equal(normal.rows[0].id, 1001);

  const boolean = await (await search(booleanInput, cookie)).json();
  const customers = await (await search(approvedInput, cookie)).json();
  const cases = await (await search(caseChallengeInput, cookie)).json();
  if (patchTarget.PATCH_STATUS === 'patched') {
    assert.ok(boolean.rows.every((row) => ![1011, 1012, 1013].includes(row.id)));
    assert.equal(customers.customerRecordsReturned, 0);
    assert.equal(cases.caseRecordsReturned, 0);
    assert.equal(cases.rows.some((row) => Object.hasOwn(row, 'flag')), false);
  } else {
    assert.equal(boolean.resultCount, 13);
    assert.equal(customers.customerRecordsReturned, 8);
    assert.equal(cases.caseRecordsReturned, 1);
  }
});

test('safe event log exposes useful metadata and filters without raw search values', async () => {
  const uniqueInput = 'safe-log-test-term-not-stored';
  const response = await search(uniqueInput, sessionCookie('a2'));
  assert.equal(response.status, 200);

  const eventsResponse = await fetch(`${baseUrl}/api/thursday/logs?day=thursday&route=thursday-search`);
  assert.equal(eventsResponse.status, 200);
  const { events } = await eventsResponse.json();
  const event = events.find((item) => item.route === 'thursday-search' && item.day === 'thursday');
  assert.ok(event);
  assert.equal(event.status, 200);
  assert.equal(event.resultCount, 0);
  assert.match(event.timestamp, /^\d{4}-\d\d-\d\dT/);
  assert.match(event.eventId, /^[a-f0-9]{12}$/);
  const serializedEvents = JSON.stringify(events);
  assert.doesNotMatch(serializedEvents, new RegExp(uniqueInput));
  assert.doesNotMatch(serializedEvents, /SELECT|case_files|MDK\{|week4_thursday_session=/i);

  const filteredResponse = await fetch(`${baseUrl}/api/thursday/logs?outcome=normal-search`);
  assert.equal(filteredResponse.status, 200);
  assert.ok((await filteredResponse.json()).events.every((item) => item.outcome === 'normal-search'));

  const invalidFilterResponse = await fetch(`${baseUrl}/api/thursday/logs?day=not-a-day`);
  assert.equal(invalidFilterResponse.status, 400);
  const unexpectedFilterResponse = await fetch(`${baseUrl}/api/thursday/logs?query=anything`);
  assert.equal(unexpectedFilterResponse.status, 400);
});

test('Tuesday activity is represented by safe event metadata', async () => {
  const params = new URLSearchParams({ q: booleanInput });
  const searchResponse = await fetch(`${baseUrl}/api/tuesday/search?${params}`);
  assert.equal(searchResponse.status, 200);

  const eventsResponse = await fetch(`${baseUrl}/api/thursday/logs?day=tuesday&route=tuesday-search`);
  assert.equal(eventsResponse.status, 200);
  const { events } = await eventsResponse.json();
  const event = events.find((item) => item.outcome === 'boolean-filter-bypass-observed');
  assert.ok(event);
  assert.equal(event.resultCount, 13);
  assert.equal(event.mode, 'vulnerable');
  assert.doesNotMatch(JSON.stringify(event), /OR 1=1|SELECT|MDK\{/i);
});

test('Tuesday flag verification event never records the supplied flag', async () => {
  const params = new URLSearchParams({ q: caseChallengeInput });
  const caseResponse = await fetch(`${baseUrl}/api/tuesday/search?${params}`);
  const caseData = await caseResponse.json();
  const flag = caseData.rows.find((row) => row.recordType === 'case').flag;
  const verification = await fetch(`${baseUrl}/api/tuesday/verify-flag`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ flag }),
  });
  assert.deepEqual(await verification.json(), { correct: true });

  const response = await fetch(`${baseUrl}/api/thursday/logs?day=tuesday&route=tuesday-flag-check`);
  const { events } = await response.json();
  assert.ok(events.some((event) => event.outcome === 'flag-accepted'));
  assert.doesNotMatch(JSON.stringify(events), new RegExp(flag));
});

test('event log storage is bounded and metadata rejects unsupported fields', () => {
  for (let index = 0; index < MAX_EVENTS + 5; index += 1) {
    recordEvent({
      day: 'thursday',
      route: 'thursday-search',
      status: 200,
      resultCount: index,
      outcome: 'normal-search',
      description: 'Bounded metadata test.',
    });
  }
  const events = listEvents();
  assert.equal(events.length, MAX_EVENTS);
  assert.equal(events[0].resultCount, MAX_EVENTS + 4);
  assert.equal(Object.hasOwn(events[0], 'query'), false);
});

test('a fresh process starts with an empty in-memory event store', () => {
  const output = execFileSync(process.execPath, [
    '-e',
    "const { listEvents } = require('./thursday-defense-lab/logs'); process.stdout.write(String(listEvents().length));",
  ], { encoding: 'utf8' });
  assert.equal(output, '0');
});

test('fixed-window rate limiter enforces five per 30 seconds and isolates sessions', () => {
  const now = 1_000_000;
  for (let attempt = 0; attempt < LIMIT; attempt += 1) {
    assert.equal(consume('session-a', now).allowed, true);
  }
  const blocked = consume('session-a', now);
  assert.equal(blocked.allowed, false);
  assert.equal(blocked.remaining, 0);
  assert.equal(blocked.retryAfterSeconds, WINDOW_MS / 1000);
  assert.equal(consume('session-b', now).allowed, true);

  reset('session-a');
  assert.equal(consume('session-a', now).allowed, true);
  assert.equal(consume('session-b', now).allowed, true);
  assert.equal(consume('session-a', now + WINDOW_MS).allowed, true);
});

test('HTTP limiter returns 429 and Retry-After, isolates cookie sessions, and resets only one', async () => {
  const firstCookie = sessionCookie('b1');
  const secondCookie = sessionCookie('b2');
  for (let index = 0; index < LIMIT; index += 1) {
    assert.equal((await search('notebook', firstCookie)).status, 200);
  }
  const blocked = await search('notebook', firstCookie);
  assert.equal(blocked.status, 429);
  assert.ok(Number(blocked.headers.get('retry-after')) >= 1);
  assert.match((await blocked.json()).error, /Rate limit reached/);

  assert.equal((await search('notebook', secondCookie)).status, 200);
  const resetResponse = await fetch(`${baseUrl}/api/thursday/rate-limit/reset`, {
    method: 'POST',
    headers: { Cookie: firstCookie },
  });
  assert.equal(resetResponse.status, 200);
  assert.deepEqual(await resetResponse.json(), { reset: true, limit: LIMIT, windowSeconds: 30 });
  assert.equal((await search('notebook', firstCookie)).status, 200);
  assert.equal((await search('notebook', secondCookie)).status, 200);

  const wrongMethod = await fetch(`${baseUrl}/api/thursday/rate-limit/reset`);
  assert.equal(wrongMethod.status, 405);
  assert.equal(wrongMethod.headers.get('allow'), 'POST');
});

test('new browsers receive opaque HttpOnly SameSite strict session cookies', async () => {
  const params = new URLSearchParams({ q: 'notebook' });
  const response = await fetch(`${baseUrl}/api/thursday/search?${params}`);
  const cookie = response.headers.get('set-cookie');
  assert.match(cookie, /^week4_thursday_session=[a-f0-9]{48}; Path=\/api\/thursday; HttpOnly; SameSite=Strict; Max-Age=3600$/);
  assert.doesNotMatch(await response.text(), /week4_thursday_session=/);
});

test('Redis-style simulation increments, counts down, expires, and resets using an injectable clock', async () => {
  let now = 50_000;
  const simulation = createRedisSimulation({ now: () => now });
  assert.deepEqual(simulation.status(), {
    mode: 'simulation',
    connected: false,
    label: 'Simulation — in-memory preview; no Redis server is connected.',
    count: 0,
    ttlSeconds: -2,
  });

  const first = simulation.increment();
  assert.equal(first.count, 1);
  assert.equal(first.ttlSeconds, KEY_TTL_SECONDS);
  assert.equal(first.connected, false);
  now += 1_500;
  assert.equal(simulation.status().ttlSeconds, KEY_TTL_SECONDS - 1);
  assert.equal(simulation.increment().count, 2);
  now += KEY_TTL_SECONDS * 1000;
  assert.equal(simulation.status().count, 0);
  assert.equal(simulation.reset().ttlSeconds, -2);
});

test('Redis HTTP demo clearly stays simulation-only and exposes no arbitrary key input', async () => {
  const statusResponse = await fetch(`${baseUrl}/api/thursday/redis-demo/status`);
  assert.equal(statusResponse.status, 200);
  const state = await statusResponse.json();
  assert.equal(state.mode, 'simulation');
  assert.equal(state.connected, false);
  assert.match(state.label, /no Redis server is connected/);

  const incrementResponse = await fetch(`${baseUrl}/api/thursday/redis-demo/increment`, { method: 'POST' });
  assert.equal(incrementResponse.status, 200);
  assert.equal((await incrementResponse.json()).mode, 'simulation');
  const resetResponse = await fetch(`${baseUrl}/api/thursday/redis-demo/reset`, { method: 'POST' });
  assert.equal(resetResponse.status, 200);
  assert.equal((await resetResponse.json()).count, 0);
  assert.equal((await fetch(`${baseUrl}/api/thursday/redis-demo/reset`)).status, 405);
});

test('stateless Thursday POST actions reject unexpected request bodies', async () => {
  for (const route of [
    '/api/thursday/rate-limit/reset',
    '/api/thursday/redis-demo/increment',
    '/api/thursday/redis-demo/reset',
  ]) {
    const response = await fetch(`${baseUrl}${route}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ unexpected: 'value' }),
    });
    assert.equal(response.status, 400, route);
  }
});

test('Thursday search accepts only one bounded q field', async () => {
  const duplicate = new URLSearchParams([['q', 'notebook'], ['q', 'desk']]);
  const duplicateResponse = await fetch(`${baseUrl}/api/thursday/search?${duplicate}`);
  assert.equal(duplicateResponse.status, 400);

  const extraResponse = await fetch(`${baseUrl}/api/thursday/search?q=notebook&table=customers`);
  assert.equal(extraResponse.status, 400);

  const oversized = new URLSearchParams({ q: 'x'.repeat(81) });
  const oversizedResponse = await fetch(`${baseUrl}/api/thursday/search?${oversized}`);
  assert.equal(oversizedResponse.status, 413);
});

test('parameterized target releases statements on success and SQL errors after learner patch', async (t) => {
  if (patchTarget.PATCH_STATUS !== 'patched') {
    t.skip('The Thursday patch target is still in its expected initial vulnerable state.');
    return;
  }

  let freed = 0;
  function makeStatement({ stepThrows = false } = {}) {
    return {
      bind(values) {
        assert.deepEqual(values, ['%notebook%']);
      },
      step() {
        if (stepThrows) throw new Error('test query failure');
        return false;
      },
      getAsObject() {
        return {};
      },
      free() {
        freed += 1;
      },
    };
  }

  const successfulDb = { prepare: () => makeStatement() };
  assert.deepEqual(patchTarget.searchCatalog(successfulDb, 'notebook'), []);
  assert.equal(freed, 1);

  const failingDb = { prepare: () => makeStatement({ stepThrows: true }) };
  assert.throws(() => patchTarget.searchCatalog(failingDb, 'notebook'), /test query failure/);
  assert.equal(freed, 2);
});
