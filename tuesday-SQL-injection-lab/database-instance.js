const { createDatabase } = require('./database');

let databasePromise;

function getSharedDatabase() {
  if (!databasePromise) databasePromise = createDatabase();
  return databasePromise;
}

module.exports = { getSharedDatabase };
