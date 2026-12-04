const usePostgres = Boolean(process.env.DATABASE_URL);

if (process.env.NODE_ENV === 'production' && !usePostgres) {
  throw new Error('DATABASE_URL is required in production. Refusing to start with development JSON storage.');
}

if (usePostgres) {
  module.exports = require('../storage/postgres');
} else {
  console.warn('Using local JSON development storage. Set DATABASE_URL to use PostgreSQL.');
  module.exports = require('../storage/json');
}
