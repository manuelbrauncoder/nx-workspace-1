// Creates the database of DATABASE_URL if it is missing, like the test setup of the API projects
// (packages/server/core/src/testing/global-setup.ts). The e2e projects run it before they migrate
// and start an API: Playwright starts its web servers before its global setup.
//
//   DATABASE_URL=postgresql://app:app@localhost:5432/vyte_api_e2e node tools/scripts/create-database.mjs
import pg from 'pg';

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  process.stderr.write('DATABASE_URL is not set\n');
  process.exit(1);
}

const url = new URL(databaseUrl);
const database = url.pathname.slice(1);
url.pathname = '/postgres';

const client = new pg.Client({ connectionString: url.toString() });
try {
  await client.connect();
} catch (error) {
  process.stderr.write(
    `Cannot reach Postgres at ${url.host}: ${error.message}. Start it with: docker compose up -d\n`,
  );
  process.exit(1);
}
try {
  const existing = await client.query('SELECT 1 FROM pg_database WHERE datname = $1', [database]);
  if (existing.rowCount === 0) await client.query(`CREATE DATABASE "${database}"`);
} finally {
  await client.end();
}
