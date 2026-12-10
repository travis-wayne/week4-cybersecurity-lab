const { randomBytes } = require('node:crypto');

const MAX_EVENTS = 200;
const events = [];
const DAYS = new Set(['monday', 'tuesday', 'thursday']);
const ROUTES = new Set([
  'tuesday-search',
  'tuesday-flag-check',
  'thursday-search',
  'thursday-rate-limit-reset',
  'thursday-redis-status',
  'thursday-redis-increment',
  'thursday-redis-reset',
]);
const OUTCOMES = new Set([
  'normal-search',
  'boolean-filter-bypass-observed',
  'synthetic-customer-disclosure-observed',
  'case-record-disclosure-observed',
  'controlled-query-error',
  'flag-accepted',
  'flag-rejected',
  'rate-limited',
  'rate-counter-reset',
  'redis-simulation-status',
  'redis-simulation-increment',
  'redis-simulation-reset',
]);

function recordEvent({ day, route, status, resultCount = 0, outcome, description, mode }) {
  if (!DAYS.has(day) || !ROUTES.has(route) || !OUTCOMES.has(outcome)) {
    throw new TypeError('Event metadata must use a supported day, route, and outcome.');
  }
  if (!Number.isInteger(status) || !Number.isInteger(resultCount) || resultCount < 0) {
    throw new TypeError('Event status and result count must be integers.');
  }

  const event = Object.freeze({
    timestamp: new Date().toISOString(),
    eventId: randomBytes(6).toString('hex'),
    day,
    route,
    status,
    resultCount,
    outcome,
    description,
    ...(mode ? { mode } : {}),
  });
  events.push(event);
  if (events.length > MAX_EVENTS) events.splice(0, events.length - MAX_EVENTS);
  return event;
}

function listEvents(filters = {}) {
  const { day, route, outcome } = filters;
  for (const [value, allowed] of [[day, DAYS], [route, ROUTES], [outcome, OUTCOMES]]) {
    if (value !== undefined && value !== '' && !allowed.has(value)) {
      throw new TypeError('Unsupported event filter.');
    }
  }

  return events
    .filter((event) =>
      (!day || event.day === day) &&
      (!route || event.route === route) &&
      (!outcome || event.outcome === outcome)
    )
    .slice()
    .reverse();
}

module.exports = { MAX_EVENTS, listEvents, recordEvent };
