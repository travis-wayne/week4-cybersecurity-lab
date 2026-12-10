const express = require('express');
const path = require('node:path');
const { getSharedDatabase } = require('./database-instance');
const { searchCatalogVulnerable } = require('./search-handler');
const { recordEvent } = require('../thursday-defense-lab/logs');

const MAX_SEARCH_LENGTH = 80;
const MAX_FLAG_LENGTH = 40;
const publicDirectory = path.join(__dirname, 'public');
const router = express.Router();

router.get('/tuesday', (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.sendFile(path.join(publicDirectory, 'tuesday.html'));
});

router.get('/tuesday/styles.css', (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.sendFile(path.join(publicDirectory, 'tuesday.css'));
});

router.get('/tuesday/tuesday.js', (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.sendFile(path.join(publicDirectory, 'tuesday.js'));
});

router.all('/api/tuesday/search', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: 'Use GET to search the local training catalog.' });
  }

  const searchTerm = req.query.q;
  if (typeof searchTerm !== 'string') {
    return res.status(400).json({ error: 'Provide one search term in the q field.' });
  }
  if (searchTerm.length > MAX_SEARCH_LENGTH) {
    return res.status(413).json({
      error: `Search must be ${MAX_SEARCH_LENGTH} characters or fewer.`,
    });
  }

  let db;
  try {
    db = await getSharedDatabase();
  } catch {
    console.warn('[Tuesday SQLi] Local catalog database unavailable');
    return res.status(503).json({ error: 'The local training catalog is unavailable.' });
  }

  try {
    const rows = searchCatalogVulnerable(db, searchTerm);
    const customerRecordsReturned = rows.filter((row) => row.recordType === 'customer').length;
    const caseRecordsReturned = rows.filter((row) => row.recordType === 'case').length;
    const outcome = caseRecordsReturned > 0
      ? 'case-record-disclosure-observed'
      : customerRecordsReturned > 0
        ? 'synthetic-customer-disclosure-observed'
        : rows.length > 10
          ? 'boolean-filter-bypass-observed'
          : 'normal-search';
    recordEvent({
      day: 'tuesday',
      route: 'tuesday-search',
      status: 200,
      resultCount: rows.length,
      outcome,
      description: 'Local catalog search completed; event records metadata only.',
      mode: 'vulnerable',
    });
    return res.json({
      resultCount: rows.length,
      customerRecordsReturned,
      caseRecordsReturned,
      rows,
    });
  } catch {
    console.warn('[Tuesday SQLi] Catalog query failed');
    recordEvent({
      day: 'tuesday',
      route: 'tuesday-search',
      status: 400,
      outcome: 'controlled-query-error',
      description: 'Local catalog query was rejected.',
      mode: 'vulnerable',
    });
    return res.status(400).json({
      error: 'The search could not be completed. Try a simple product word.',
    });
  }
});

router.all('/api/tuesday/verify-flag', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Use POST to verify a local challenge flag.' });
  }

  const { flag } = req.body || {};
  if (typeof flag !== 'string' || flag.length > MAX_FLAG_LENGTH) {
    return res.status(400).json({ error: 'Submit one valid local challenge flag.' });
  }

  let db;
  try {
    db = await getSharedDatabase();
  } catch {
    console.warn('[Tuesday SQLi] Local challenge database unavailable');
    return res.status(503).json({ error: 'The local challenge is unavailable.' });
  }

  let statement;
  try {
    statement = db.prepare('SELECT 1 FROM case_files WHERE flag = ? LIMIT 1');
    statement.bind([flag]);
    const correct = statement.step();
    recordEvent({
      day: 'tuesday',
      route: 'tuesday-flag-check',
      status: 200,
      outcome: correct ? 'flag-accepted' : 'flag-rejected',
      description: 'Local challenge flag verification completed; submitted value is not recorded.',
    });
    return res.json({ correct });
  } catch {
    console.warn('[Tuesday SQLi] Challenge verification failed');
    return res.status(500).json({ error: 'The local challenge could not be verified.' });
  } finally {
    if (statement) statement.free();
  }
});

router.use('/api/tuesday', (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.status(404).json({ error: 'Tuesday training route not found.' });
});

module.exports = router;
