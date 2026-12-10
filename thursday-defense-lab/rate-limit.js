const LIMIT = 5;
const WINDOW_MS = 30_000;
const counters = new Map();

function consume(sessionId, now = Date.now()) {
  for (const [id, counter] of counters) {
    if (now >= counter.resetAt) counters.delete(id);
  }

  let counter = counters.get(sessionId);
  if (!counter || now >= counter.resetAt) {
    counter = { count: 0, resetAt: now + WINDOW_MS };
  }

  if (counter.count >= LIMIT) {
    counters.set(sessionId, counter);
    return {
      allowed: false,
      remaining: 0,
      retryAfterSeconds: Math.max(1, Math.ceil((counter.resetAt - now) / 1000)),
    };
  }

  counter.count += 1;
  counters.set(sessionId, counter);
  return {
    allowed: true,
    remaining: LIMIT - counter.count,
    retryAfterSeconds: Math.max(1, Math.ceil((counter.resetAt - now) / 1000)),
  };
}

function reset(sessionId) {
  counters.delete(sessionId);
}

module.exports = { LIMIT, WINDOW_MS, consume, reset };
