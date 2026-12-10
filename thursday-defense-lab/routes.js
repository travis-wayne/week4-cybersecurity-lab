const { randomBytes } = require('node:crypto');
const express = require('express');
const path = require('node:path');
const { getSharedDatabase } = require('../tuesday-SQL-injection-lab/database-instance');
const { recordEvent, listEvents } = require('./logs');
const { consume, LIMIT, WINDOW_MS, reset } = require('./rate-limit');
const { redisSimulation } = require('./redis-demo');
const { PATCH_STATUS, searchCatalog } = require('./patch-target/search-handler');

const MAX_SEARCH_LENGTH = 80;
const SESSION_COOKIE = 'week4_thursday_session';
const publicDirectory = path.join(__dirname, 'public');
const router = express.Router();

function getLabSession(req, res) {
  const cookieHeader = req.headers.cookie || '';
  const existing = cookieHeader.split(';').map((part) => part.trim())
    .find((part) => part.startsWith(`${SESSION_COOKIE}=`));
  const candidate = existing ? existing.slice(SESSION_COOKIE.length + 1) : '';
  if (/^[a-f0-9]{48}$/.test(candidate)) return candidate;

  const sessionId = randomBytes(24).toString('hex');
  res.append(
    'Set-Cookie',
    `${SESSION_COOKIE}=${sessionId}; Path=/api/thursday; HttpOnly; SameSite=Strict; Max-Age=3600`
  );
  return sessionId;
}

function sendMethodNotAllowed(res, method) {
  res.setHeader('Allow', method);
  return res.status(405).json({ error: `Use ${method} for this local lab action.` });
}

function hasNoUnexpectedBody(req) {
  return req.body === undefined ||
    (req.body !== null && typeof req.body === 'object' && !Array.isArray(req.body) &&
      Object.keys(req.body).length === 0);
}

function hasOnlyQueryFields(req, allowedFields) {
  return Object.keys(req.query).every((field) => allowedFields.has(field));
}

function getSearchOutcome(rows) {
  if (rows.some((row) => row.recordType === 'case')) return 'case-record-disclosure-observed';
  if (rows.some((row) => row.recordType === 'customer')) return 'synthetic-customer-disclosure-observed';
  if (rows.length > 10) return 'boolean-filter-bypass-observed';
  return 'normal-search';
}

router.get('/thursday', (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.sendFile(path.join(publicDirectory, 'thursday.html'));
});

router.get('/thursday/styles.css', (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.sendFile(path.join(publicDirectory, 'thursday.css'));
});

router.get('/thursday/thursday.js', (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.sendFile(path.join(publicDirectory, 'thursday.js'));
});

router.get('/api/thursday/status', (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (!hasOnlyQueryFields(req, new Set())) {
    return res.status(400).json({ error: 'This status route does not accept query fields.' });
  }
  return res.json({
    patchStatus: PATCH_STATUS,
    rateLimit: { requests: LIMIT, windowSeconds: WINDOW_MS / 1000 },
    redisMode: 'simulation',
  });
});

router.get('/api/thursday/logs', (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  try {
    if (!hasOnlyQueryFields(req, new Set(['day', 'route', 'outcome']))) {
      return res.status(400).json({ error: 'Use only the supported day, route, and outcome filters.' });
    }
    const filters = {
      day: req.query.day,
      route: req.query.route,
      outcome: req.query.outcome,
    };
    if (Object.values(filters).some((value) => value !== undefined && typeof value !== 'string')) {
      return res.status(400).json({ error: 'Use one supported value per log filter.' });
    }
    return res.json({ events: listEvents(filters) });
  } catch {
    return res.status(400).json({ error: 'One or more log filters are not supported.' });
  }
});

router.all('/api/thursday/search', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'GET') return sendMethodNotAllowed(res, 'GET');

  const sessionId = getLabSession(req, res);
  const limit = consume(sessionId);
  res.setHeader('X-RateLimit-Limit', String(LIMIT));
  res.setHeader('X-RateLimit-Remaining', String(limit.remaining));
  res.setHeader('Retry-After', String(limit.retryAfterSeconds));
  if (!limit.allowed) {
    recordEvent({
      day: 'thursday',
      route: 'thursday-search',
      status: 429,
      outcome: 'rate-limited',
      description: 'Search request exceeded this local browser session allowance.',
      mode: PATCH_STATUS === 'patched' ? 'patched' : 'patch-target',
    });
    return res.status(429).json({
      error: `Rate limit reached. Try again in about ${limit.retryAfterSeconds} seconds.`,
      remaining: limit.remaining,
      retryAfterSeconds: limit.retryAfterSeconds,
    });
  }

  if (!hasOnlyQueryFields(req, new Set(['q']))) {
    return res.status(400).json({ error: 'Use only the q field for local search.' });
  }
  const searchTerm = req.query.q;
  if (typeof searchTerm !== 'string') {
    return res.status(400).json({ error: 'Provide one search term in the q field.' });
  }
  if (searchTerm.length > MAX_SEARCH_LENGTH) {
    return res.status(413).json({ error: `Search must be ${MAX_SEARCH_LENGTH} characters or fewer.` });
  }

  let db;
  try {
    db = await getSharedDatabase();
  } catch {
    recordEvent({
      day: 'thursday',
      route: 'thursday-search',
      status: 503,
      outcome: 'controlled-query-error',
      description: 'Shared local catalog database is unavailable.',
      mode: PATCH_STATUS === 'patched' ? 'patched' : 'patch-target',
    });
    return res.status(503).json({ error: 'The local training catalog is unavailable.' });
  }

  try {
    const rows = searchCatalog(db, searchTerm);
    const customerRecordsReturned = rows.filter((row) => row.recordType === 'customer').length;
    const caseRecordsReturned = rows.filter((row) => row.recordType === 'case').length;
    recordEvent({
      day: 'thursday',
      route: 'thursday-search',
      status: 200,
      resultCount: rows.length,
      outcome: getSearchOutcome(rows),
      description: 'Thursday patch-target search completed; event records metadata only.',
      mode: PATCH_STATUS === 'patched' ? 'patched' : 'patch-target',
    });
    return res.json({
      resultCount: rows.length,
      customerRecordsReturned,
      caseRecordsReturned,
      rows,
      patchStatus: PATCH_STATUS,
      rateLimit: { remaining: limit.remaining, resetInSeconds: limit.retryAfterSeconds },
    });
  } catch {
    recordEvent({
      day: 'thursday',
      route: 'thursday-search',
      status: 400,
      outcome: 'controlled-query-error',
      description: 'Thursday patch-target query was rejected.',
      mode: PATCH_STATUS === 'patched' ? 'patched' : 'patch-target',
    });
    return res.status(400).json({ error: 'The local search could not be completed.' });
  }
});

router.all('/api/thursday/rate-limit/reset', (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return sendMethodNotAllowed(res, 'POST');
  if (!hasNoUnexpectedBody(req)) {
    return res.status(400).json({ error: 'This reset action does not accept a request body.' });
  }
  const sessionId = getLabSession(req, res);
  reset(sessionId);
  recordEvent({
    day: 'thursday',
    route: 'thursday-rate-limit-reset',
    status: 200,
    outcome: 'rate-counter-reset',
    description: 'Current browser session counter was reset.',
  });
  return res.json({ reset: true, limit: LIMIT, windowSeconds: WINDOW_MS / 1000 });
});

router.all('/api/thursday/redis-demo/status', (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'GET') return sendMethodNotAllowed(res, 'GET');
  if (!hasOnlyQueryFields(req, new Set())) {
    return res.status(400).json({ error: 'This simulation status route does not accept query fields.' });
  }
  const state = redisSimulation.status();
  recordEvent({
    day: 'thursday',
    route: 'thursday-redis-status',
    status: 200,
    outcome: 'redis-simulation-status',
    description: 'In-memory Redis-style simulation status was requested.',
  });
  return res.json(state);
});

router.all('/api/thursday/redis-demo/increment', (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return sendMethodNotAllowed(res, 'POST');
  if (!hasNoUnexpectedBody(req)) {
    return res.status(400).json({ error: 'This simulation action does not accept a request body.' });
  }
  const state = redisSimulation.increment();
  recordEvent({
    day: 'thursday',
    route: 'thursday-redis-increment',
    status: 200,
    resultCount: state.count,
    outcome: 'redis-simulation-increment',
    description: 'In-memory Redis-style counter was incremented.',
  });
  return res.json(state);
});

router.all('/api/thursday/redis-demo/reset', (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return sendMethodNotAllowed(res, 'POST');
  if (!hasNoUnexpectedBody(req)) {
    return res.status(400).json({ error: 'This simulation action does not accept a request body.' });
  }
  const state = redisSimulation.reset();
  recordEvent({
    day: 'thursday',
    route: 'thursday-redis-reset',
    status: 200,
    outcome: 'redis-simulation-reset',
    description: 'In-memory Redis-style demo counter was reset.',
  });
  return res.json(state);
});

router.use('/api/thursday', (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  return res.status(404).json({ error: 'Thursday training route not found.' });
});

module.exports = router;
