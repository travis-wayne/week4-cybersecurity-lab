const KEY_TTL_SECONDS = 60;

function createRedisSimulation({ now = Date.now } = {}) {
  let count = null;
  let expiresAt = 0;

  function currentState() {
    const currentTime = now();
    if (count !== null && currentTime >= expiresAt) {
      count = null;
      expiresAt = 0;
    }

    return {
      mode: 'simulation',
      connected: false,
      label: 'Simulation — in-memory preview; no Redis server is connected.',
      count: count === null ? 0 : count,
      ttlSeconds: count === null ? -2 : Math.max(0, Math.ceil((expiresAt - currentTime) / 1000)),
    };
  }

  return {
    status: currentState,
    increment() {
      const state = currentState();
      if (count === null) {
        count = 0;
        expiresAt = now() + KEY_TTL_SECONDS * 1000;
      }
      count += 1;
      return currentState();
    },
    reset() {
      count = null;
      expiresAt = 0;
      return currentState();
    },
  };
}

const redisSimulation = createRedisSimulation();

module.exports = { KEY_TTL_SECONDS, createRedisSimulation, redisSimulation };
