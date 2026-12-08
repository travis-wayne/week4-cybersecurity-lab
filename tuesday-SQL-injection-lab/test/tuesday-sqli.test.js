const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { after, before, test } = require('node:test');

const userStorePath = path.join(os.tmpdir(), `meridian-tuesday-users-${process.pid}.json`);
process.env.MERIDIAN_USER_STORE = userStorePath;
const app = require('../../monday-auth-lab/server');
const { createDatabase } = require('../database');
const { searchCatalogVulnerable } = require('../search-handler');

const booleanInput = "%' OR 1=1 -- ";
const approvedInput = "%' UNION ALL SELECT id,name,NULL,NULL,email,city,'customer' FROM customers -- ";
const caseChallengeInput = "%' UNION ALL SELECT id,title,reference,note,flag,NULL,'case' FROM case_files -- ";
let baseUrl;
let server;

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

test('the in-memory store has e-commerce tables and only synthetic customer records', async () => {
  const db = await createDatabase();
  try {
    const [counts] = db.exec(`
      SELECT
        (SELECT COUNT(*) FROM products) AS products,
        (SELECT COUNT(*) FROM products WHERE published = 1) AS published_products,
        (SELECT COUNT(*) FROM customers) AS customers,
        (SELECT COUNT(*) FROM orders) AS orders,
        (SELECT COUNT(*) FROM case_files) AS case_files,
        (SELECT COUNT(*) FROM customers WHERE email NOT LIKE '%.test') AS non_test_emails
    `);
    assert.deepEqual(counts.values[0], [13, 10, 8, 8, 1, 0]);
    const [caseRows] = db.exec('SELECT flag FROM case_files');
    assert.match(caseRows.values[0][0], /^MDK\{[a-f0-9]{24}\}$/);
  } finally {
    db.close();
  }
});

test('each in-memory lab database receives a different flag', async () => {
  const firstDb = await createDatabase();
  const secondDb = await createDatabase();
  try {
    const [firstRows] = firstDb.exec('SELECT flag FROM case_files');
    const [secondRows] = secondDb.exec('SELECT flag FROM case_files');
    assert.notEqual(firstRows.values[0][0], secondRows.values[0][0]);
  } finally {
    firstDb.close();
    secondDb.close();
  }
});

test('normal searches cover product fields and return published products only', async () => {
  const db = await createDatabase();
  try {
    const byName = searchCatalogVulnerable(db, 'notebook');
    assert.equal(byName.length, 1);
    assert.equal(byName[0].name, 'Meridian Notebook');
    assert.equal(byName[0].recordType, 'product');
    assert.equal(byName[0].email, null);
    assert.equal(Object.hasOwn(byName[0], 'flag'), false);

    const byDescription = searchCatalogVulnerable(db, 'recycled');
    assert.equal(byDescription.length, 1);
    assert.equal(byDescription[0].id, 1001);

    const draftSearch = searchCatalogVulnerable(db, 'unreleased');
    assert.equal(draftSearch.length, 0);
  } finally {
    db.close();
  }
});

test('the boolean exercise bypasses the published filter and returns all products only', async () => {
  assert.ok(booleanInput.length <= 80);
  const db = await createDatabase();
  try {
    const rows = searchCatalogVulnerable(db, booleanInput);
    assert.equal(rows.length, 13);
    assert.ok(rows.every((row) => row.recordType === 'product'));
    assert.deepEqual(
      rows.filter((row) => [1011, 1012, 1013].includes(row.id)).map((row) => row.id),
      [1011, 1012, 1013]
    );
  } finally {
    db.close();
  }
});

test('the approved UNION demonstration returns synthetic customer rows from SQLite', async () => {
  assert.ok(approvedInput.length <= 80);
  const db = await createDatabase();
  try {
    const rows = searchCatalogVulnerable(db, approvedInput);
    const products = rows.filter((row) => row.recordType === 'product');
    const customers = rows.filter((row) => row.recordType === 'customer');
    assert.equal(rows.length, 18);
    assert.equal(products.length, 10);
    assert.equal(customers.length, 8);
    assert.ok(customers.every((row) => row.email.endsWith('.test') && row.city.length > 0));
    assert.ok(rows.length <= 20);
  } finally {
    db.close();
  }
});

test('the individual case challenge returns its note and per-instance flag via SQLite', async () => {
  assert.ok(caseChallengeInput.length <= 80);
  const db = await createDatabase();
  try {
    const rows = searchCatalogVulnerable(db, caseChallengeInput);
    const cases = rows.filter((row) => row.recordType === 'case');
    assert.equal(rows.length, 11);
    assert.equal(cases.length, 1);
    assert.equal(cases[0].reference, 'ORD-9005');
    assert.match(cases[0].note, /parcel weight differs/i);
    assert.match(cases[0].flag, /^MDK\{[a-f0-9]{24}\}$/);
    assert.equal(rows.filter((row) => row.recordType === 'product').length, 10);
  } finally {
    db.close();
  }
});

test('the page teaches DevTools, offers a bounded input form, and loads only local assets', async () => {
  const pageResponse = await fetch(`${baseUrl}/tuesday`);
  assert.equal(pageResponse.status, 200);
  const page = await pageResponse.text();
  assert.match(page, /DevTools Console/);
  assert.match(page, /runLocalSearch\('notebook'\)/);
  assert.match(page, /Boolean-based SQL injection/);
  assert.match(page, /runLocalSearch\("%' OR 1=1 -- "\)/);
  assert.match(page, /UNION ALL SELECT/);
  assert.match(page, /Investigate the fulfillment hold/);
  assert.match(page, /submitLocalFlag/);
  assert.match(page, /id="page-search-form"/);
  assert.match(page, /maxlength="80"/);
  assert.doesNotMatch(page, /MDK\{[a-f0-9]{24}\}/);
  assert.match(page, /INTENTIONALLY VULNERABLE — LOCAL TRAINING ONLY/);
  assert.doesNotMatch(page, /https?:\/\/(?!127\.0\.0\.1)/);

  const [styleResponse, scriptResponse] = await Promise.all([
    fetch(`${baseUrl}/tuesday/styles.css`),
    fetch(`${baseUrl}/tuesday/tuesday.js`),
  ]);
  assert.equal(styleResponse.status, 200);
  assert.equal(scriptResponse.status, 200);
  const script = await scriptResponse.text();
  assert.match(script, /window\.runLocalSearch/);
  assert.match(script, /\/api\/tuesday\/search/);
  assert.match(script, /window\.submitLocalFlag/);
  assert.match(script, /\/api\/tuesday\/verify-flag/);
  assert.match(script, /searchLocalCatalog\(searchInput\.value\)/);
  assert.match(script, /cell\.textContent/);
  assert.doesNotMatch(script, /\.innerHTML\b/);
  assert.doesNotMatch(script, /MDK\{[a-f0-9]{24}\}/);
  assert.doesNotMatch(script, /https?:\/\/(?!127\.0\.0\.1)/);
});

test('the fixed HTTP route distinguishes product searches from customer disclosure', async () => {
  const ordinaryParams = new URLSearchParams({ q: 'notebook' });
  const ordinaryResponse = await fetch(`${baseUrl}/api/tuesday/search?${ordinaryParams}`);
  assert.equal(ordinaryResponse.status, 200);
  assert.equal(ordinaryResponse.headers.get('cache-control'), 'no-store');
  const ordinary = await ordinaryResponse.json();
  assert.equal(ordinary.resultCount, 1);
  assert.equal(ordinary.customerRecordsReturned, 0);
  assert.equal(ordinary.caseRecordsReturned, 0);
  assert.equal(ordinary.rows[0].recordType, 'product');
  assert.doesNotMatch(JSON.stringify(ordinary), /MDK\{[a-f0-9]{24}\}/);

  const booleanParams = new URLSearchParams({ q: booleanInput });
  const booleanResponse = await fetch(`${baseUrl}/api/tuesday/search?${booleanParams}`);
  assert.equal(booleanResponse.status, 200);
  const booleanResult = await booleanResponse.json();
  assert.equal(booleanResult.resultCount, 13);
  assert.equal(booleanResult.customerRecordsReturned, 0);
  assert.equal(booleanResult.caseRecordsReturned, 0);

  const approvedParams = new URLSearchParams({ q: approvedInput });
  const demoResponse = await fetch(`${baseUrl}/api/tuesday/search?${approvedParams}`);
  assert.equal(demoResponse.status, 200);
  const demo = await demoResponse.json();
  assert.equal(demo.resultCount, 18);
  assert.equal(demo.customerRecordsReturned, 8);
  assert.deepEqual(
    demo.rows.filter((row) => row.recordType === 'customer').map((row) => row.email),
    [
      'avery@example.test',
      'jordan@sample.test',
      'casey@demo.test',
      'riley@fiction.test',
      'morgan@placeholder.test',
      'taylor@training.test',
      'quinn@classroom.test',
      'skyler@practice.test',
    ]
  );
  assert.ok(demo.rows.length <= 20);
});

test('the local flag verifier accepts only the current instance flag without echoing it', async () => {
  const caseParams = new URLSearchParams({ q: caseChallengeInput });
  const caseResponse = await fetch(`${baseUrl}/api/tuesday/search?${caseParams}`);
  assert.equal(caseResponse.status, 200);
  const caseResult = await caseResponse.json();
  assert.equal(caseResult.caseRecordsReturned, 1);
  const flag = caseResult.rows.find((row) => row.recordType === 'case').flag;

  const acceptedResponse = await fetch(`${baseUrl}/api/tuesday/verify-flag`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ flag }),
  });
  assert.equal(acceptedResponse.status, 200);
  assert.equal(acceptedResponse.headers.get('cache-control'), 'no-store');
  const acceptedBody = await acceptedResponse.text();
  assert.deepEqual(JSON.parse(acceptedBody), { correct: true });
  assert.doesNotMatch(acceptedBody, /MDK\{/);

  const rejectedResponse = await fetch(`${baseUrl}/api/tuesday/verify-flag`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ flag: 'MDK{000000000000000000000000}' }),
  });
  assert.equal(rejectedResponse.status, 200);
  assert.deepEqual(await rejectedResponse.json(), { correct: false });

  const otherDb = await createDatabase();
  let otherFlag;
  try {
    const [otherFlagRows] = otherDb.exec('SELECT flag FROM case_files');
    otherFlag = otherFlagRows.values[0][0];
  } finally {
    otherDb.close();
  }
  const otherInstanceResponse = await fetch(`${baseUrl}/api/tuesday/verify-flag`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ flag: otherFlag }),
  });
  assert.equal(otherInstanceResponse.status, 200);
  assert.deepEqual(await otherInstanceResponse.json(), { correct: false });

  const malformedResponse = await fetch(`${baseUrl}/api/tuesday/verify-flag`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ flag: 'x'.repeat(41) }),
  });
  assert.equal(malformedResponse.status, 400);
});

test('invalid, oversized, and malformed searches fail without exposing input or internals', async () => {
  const oversizedParams = new URLSearchParams({ q: 'x'.repeat(81) });
  const oversizedResponse = await fetch(`${baseUrl}/api/tuesday/search?${oversizedParams}`);
  assert.equal(oversizedResponse.status, 413);
  assert.match((await oversizedResponse.json()).error, /80 characters/);

  const duplicateParams = new URLSearchParams([['q', 'notebook'], ['q', 'lamp']]);
  const duplicateResponse = await fetch(`${baseUrl}/api/tuesday/search?${duplicateParams}`);
  assert.equal(duplicateResponse.status, 400);

  const warningMessages = [];
  const originalWarn = console.warn;
  console.warn = (...parts) => warningMessages.push(parts.join(' '));
  let malformedResponse;
  try {
    const malformedParams = new URLSearchParams({ q: "'" });
    malformedResponse = await fetch(`${baseUrl}/api/tuesday/search?${malformedParams}`);
  } finally {
    console.warn = originalWarn;
  }

  assert.equal(malformedResponse.status, 400);
  const errorBody = await malformedResponse.text();
  assert.match(errorBody, /search could not be completed/i);
  assert.doesNotMatch(errorBody, /SQL|stack|database|server\.js|'/i);
  assert.doesNotMatch(warningMessages.join(' '), /'|SELECT|FROM customers/i);
});

test('search allows only GET, flag verification only POST, and unknown routes are controlled', async () => {
  const postResponse = await fetch(`${baseUrl}/api/tuesday/search`, { method: 'POST' });
  assert.equal(postResponse.status, 405);
  assert.equal(postResponse.headers.get('allow'), 'GET');
  assert.equal(postResponse.headers.get('cache-control'), 'no-store');

  const getFlagResponse = await fetch(`${baseUrl}/api/tuesday/verify-flag`);
  assert.equal(getFlagResponse.status, 405);
  assert.equal(getFlagResponse.headers.get('allow'), 'POST');
  assert.equal(getFlagResponse.headers.get('cache-control'), 'no-store');

  const unknownResponse = await fetch(`${baseUrl}/api/tuesday/other`);
  assert.equal(unknownResponse.status, 404);
  assert.deepEqual(await unknownResponse.json(), { error: 'Tuesday training route not found.' });
});

test('the production start helper binds to loopback even with a port override', async () => {
  const localServer = app.startServer(0);
  await new Promise((resolve) => localServer.once('listening', resolve));
  assert.equal(localServer.address().address, '127.0.0.1');
  await new Promise((resolve, reject) => {
    localServer.close((error) => error ? reject(error) : resolve());
  });
});
