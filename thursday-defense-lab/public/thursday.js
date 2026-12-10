const BOOLEAN_INPUT = "%' OR 1=1 -- ";
const CUSTOMER_INPUT = "%' UNION ALL SELECT id,name,NULL,NULL,email,city,'customer' FROM customers -- ";
const CASE_INPUT = "%' UNION ALL SELECT id,title,reference,note,flag,NULL,'case' FROM case_files -- ";

function assertLoopback() {
  if (window.location.protocol !== 'http:' || window.location.hostname !== '127.0.0.1') {
    throw new Error('Open this lesson at its local 127.0.0.1 address.');
  }
}

async function requestJson(url, options = {}) {
  assertLoopback();
  const response = await fetch(url, { cache: 'no-store', ...options });
  const data = await response.json();
  return { response, data };
}

function setStatus(element, message, kind = '') {
  element.textContent = message;
  element.className = `status${kind ? ` ${kind}` : ''}`;
}

function createTable(container, columns, rows, emptyMessage) {
  container.replaceChildren();
  if (rows.length === 0) {
    const empty = document.createElement('p');
    empty.className = 'empty-state';
    empty.textContent = emptyMessage;
    container.append(empty);
    return;
  }

  const table = document.createElement('table');
  const header = table.createTHead().insertRow();
  for (const [label] of columns) {
    const th = document.createElement('th');
    th.scope = 'col';
    th.textContent = label;
    header.append(th);
  }
  const body = table.createTBody();
  for (const row of rows) {
    const tableRow = body.insertRow();
    for (const [, property] of columns) {
      const td = tableRow.insertCell();
      const value = row[property];
      td.textContent = value === null || value === undefined ? '' : String(value);
    }
  }
  container.append(table);
}

const logColumns = [
  ['Time', 'timestamp'],
  ['Event ID', 'eventId'],
  ['Day', 'day'],
  ['Route', 'route'],
  ['Status', 'status'],
  ['Rows', 'resultCount'],
  ['Outcome', 'outcome'],
  ['Mode', 'mode'],
  ['Description', 'description'],
];

async function loadLogs() {
  const status = document.querySelector('#log-status');
  const table = document.querySelector('#log-table');
  const params = new URLSearchParams();
  for (const [key, selector] of [
    ['day', '#filter-day'],
    ['route', '#filter-route'],
    ['outcome', '#filter-outcome'],
  ]) {
    const value = document.querySelector(selector).value;
    if (value) params.set(key, value);
  }

  setStatus(status, 'Loading safe event metadata…');
  try {
    const { response, data } = await requestJson(`/api/thursday/logs?${params}`);
    if (!response.ok) throw new Error(data.error || 'Could not load events.');
    createTable(table, logColumns, data.events, 'No matching events yet. Run a lab action, then refresh.');
    setStatus(status, `${data.events.length} event(s). Events are live metadata, not seeded sample activity.`);
  } catch (error) {
    setStatus(status, error instanceof Error ? error.message : 'Could not load events.', 'error');
  }
}

async function runRetests() {
  const button = document.querySelector('#run-retest');
  const status = document.querySelector('#retest-status');
  const resultsContainer = document.querySelector('#retest-results');
  button.disabled = true;
  resultsContainer.replaceChildren();
  setStatus(status, 'Running four controls against the Thursday handler…');

  const controls = [
    {
      name: 'Positive control — notebook',
      input: 'notebook',
      passes: (data) => data.rows.some((row) => row.id === 1001 && row.recordType === 'product'),
    },
    {
      name: 'Negative control — Boolean draft disclosure',
      input: BOOLEAN_INPUT,
      passes: (data) => data.rows.every((row) => ![1011, 1012, 1013].includes(row.id)),
    },
    {
      name: 'Negative control — customer disclosure',
      input: CUSTOMER_INPUT,
      passes: (data) =>
        data.customerRecordsReturned === 0 &&
        data.rows.every((row) => row.recordType === 'product' && !Object.hasOwn(row, 'flag')),
    },
    {
      name: 'Negative control — case disclosure',
      input: CASE_INPUT,
      passes: (data) =>
        data.caseRecordsReturned === 0 &&
        data.rows.every((row) => row.recordType === 'product' && !Object.hasOwn(row, 'flag')),
    },
  ];

  const outcomes = [];
  for (const control of controls) {
    try {
      const params = new URLSearchParams({ q: control.input });
      const { response, data } = await requestJson(`/api/thursday/search?${params}`);
      const passed = response.ok && control.passes(data);
      outcomes.push({ name: control.name, passed });
    } catch {
      outcomes.push({ name: control.name, passed: false });
    }
  }

  const list = document.createElement('ul');
  for (const outcome of outcomes) {
    const item = document.createElement('li');
    item.className = `result-item${outcome.passed ? '' : ' fail'}`;
    item.textContent = `${outcome.passed ? 'PASS' : 'FAIL'} — ${outcome.name}`;
    list.append(item);
  }
  resultsContainer.append(list);

  try {
    const { response, data } = await requestJson('/api/thursday/status');
    const checksPassed = outcomes.every((outcome) => outcome.passed);
    if (checksPassed && response.ok && data.patchStatus === 'patched') {
      setStatus(status, 'Re-test passed: positive product search works; all three disclosure checks are blocked.', 'success');
    } else if (checksPassed && data.patchStatus !== 'patched') {
      setStatus(status, 'Behavior checks passed, but the PATCH_STATUS annotation is not set to patched. Update it, restart, and retest.', 'warning');
    } else {
      setStatus(status, 'Re-test not passed. Review the failing control, patch the Thursday handler, restart, and try again.', 'error');
    }
  } catch {
    setStatus(status, 'Could not confirm the active Thursday patch status.', 'error');
  }
  button.disabled = false;
  await loadLogs();
}

async function runRateLimitDemo() {
  const status = document.querySelector('#rate-status');
  const button = document.querySelector('#run-rate-test');
  const searchTerm = document.querySelector('#rate-search-term').value;
  if (searchTerm.length > 80) {
    setStatus(status, 'Search term must be 80 characters or fewer.', 'error');
    return;
  }

  button.disabled = true;
  let allowed = 0;
  let rejected = false;
  let retryAfter = 0;
  try {
    for (let attempt = 0; attempt < 6; attempt += 1) {
      const params = new URLSearchParams({ q: searchTerm });
      const { response, data } = await requestJson(`/api/thursday/search?${params}`);
      if (response.status === 429) {
        rejected = true;
        retryAfter = Number(response.headers.get('Retry-After')) || data.retryAfterSeconds || 0;
        break;
      }
      if (!response.ok) throw new Error(data.error || 'A search request failed.');
      allowed += 1;
    }
    if (rejected) {
      setStatus(status, `${allowed} requests allowed; the next request received HTTP 429. Retry after about ${retryAfter} seconds.`, 'warning');
    } else {
      setStatus(status, `${allowed} requests sent; no 429 was observed. Reset this session or wait for its window to expire, then try again.`, 'warning');
    }
  } catch (error) {
    setStatus(status, error instanceof Error ? error.message : 'Rate-limit check failed.', 'error');
  }
  button.disabled = false;
  await loadLogs();
}

async function resetRateLimit() {
  const status = document.querySelector('#rate-status');
  if (!window.confirm('Reset only this browser session’s in-memory Thursday search counter?')) return;
  try {
    const { response, data } = await requestJson('/api/thursday/rate-limit/reset', { method: 'POST' });
    if (!response.ok) throw new Error(data.error || 'Could not reset the local counter.');
    setStatus(status, `This browser session’s counter is reset: ${data.limit} searches per ${data.windowSeconds} seconds.`, 'success');
  } catch (error) {
    setStatus(status, error instanceof Error ? error.message : 'Could not reset the counter.', 'error');
  }
  await loadLogs();
}

let redisExpiryAt = null;
let redisRefreshTimer;

function displayRedisState(state) {
  const status = document.querySelector('#redis-status');
  document.querySelector('#redis-mode').textContent = state.label;
  if (state.count === 0 || state.ttlSeconds < 0) {
    redisExpiryAt = null;
    setStatus(status, 'Count: 0 · TTL: key expired or not created.', 'success');
    return;
  }
  redisExpiryAt = Date.now() + state.ttlSeconds * 1000;
  setStatus(status, `Count: ${state.count} · TTL: ${state.ttlSeconds}s`, 'success');
}

async function readRedisState() {
  try {
    const { response, data } = await requestJson('/api/thursday/redis-demo/status');
    if (!response.ok) throw new Error(data.error || 'Could not read the simulation.');
    displayRedisState(data);
  } catch (error) {
    setStatus(document.querySelector('#redis-status'), error instanceof Error ? error.message : 'Could not read simulation state.', 'error');
  }
}

async function postRedisAction(action) {
  try {
    const { response, data } = await requestJson(`/api/thursday/redis-demo/${action}`, { method: 'POST' });
    if (!response.ok) throw new Error(data.error || 'Simulation action failed.');
    displayRedisState(data);
    await loadLogs();
  } catch (error) {
    setStatus(document.querySelector('#redis-status'), error instanceof Error ? error.message : 'Simulation action failed.', 'error');
  }
}

async function loadPatchStatus() {
  try {
    const { response, data } = await requestJson('/api/thursday/status');
    if (!response.ok) throw new Error('Could not read patch status.');
    document.querySelector('#patch-status').textContent = data.patchStatus;
  } catch (error) {
    document.querySelector('#patch-status').textContent = error instanceof Error ? error.message : 'unavailable';
  }
}

document.querySelector('#refresh-logs').addEventListener('click', loadLogs);
document.querySelector('#apply-log-filters').addEventListener('click', loadLogs);
document.querySelector('#run-retest').addEventListener('click', runRetests);
document.querySelector('#run-rate-test').addEventListener('click', runRateLimitDemo);
document.querySelector('#reset-rate-limit').addEventListener('click', resetRateLimit);
document.querySelector('#redis-increment').addEventListener('click', () => postRedisAction('increment'));
document.querySelector('#redis-refresh').addEventListener('click', readRedisState);
document.querySelector('#redis-reset').addEventListener('click', () => postRedisAction('reset'));

redisRefreshTimer = window.setInterval(() => {
  if (redisExpiryAt === null) return;
  const remaining = Math.max(0, Math.ceil((redisExpiryAt - Date.now()) / 1000));
  if (remaining === 0) {
    redisExpiryAt = null;
    setStatus(document.querySelector('#redis-status'), 'Count: 0 · TTL: expired. Read status to confirm.', 'success');
    return;
  }
  const status = document.querySelector('#redis-status');
  const count = status.textContent.match(/Count: (\d+)/);
  if (count) setStatus(status, `Count: ${count[1]} · TTL: ${remaining}s`, 'success');
}, 1000);

window.addEventListener('beforeunload', () => window.clearInterval(redisRefreshTimer));
loadPatchStatus();
loadLogs();
readRedisState();
