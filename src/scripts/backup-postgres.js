const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');

function postgresEnvironment(connectionString) {
  const url = new URL(connectionString);
  if (!['postgres:', 'postgresql:'].includes(url.protocol)) {
    throw new Error('DATABASE_URL must use the postgres:// or postgresql:// scheme.');
  }
  const env = { ...process.env };
  if (url.hostname) env.PGHOST = url.hostname.replace(/^\[|\]$/g, '');
  if (url.port) env.PGPORT = url.port;
  if (url.username) env.PGUSER = decodeURIComponent(url.username);
  if (url.password) env.PGPASSWORD = decodeURIComponent(url.password);
  if (url.pathname.length > 1) env.PGDATABASE = decodeURIComponent(url.pathname.slice(1));

  const parameterNames = {
    application_name: 'PGAPPNAME',
    connect_timeout: 'PGCONNECT_TIMEOUT',
    options: 'PGOPTIONS',
    sslcert: 'PGSSLCERT',
    sslcrl: 'PGSSLCRL',
    sslcrldir: 'PGSSLCRLDIR',
    sslkey: 'PGSSLKEY',
    sslmode: 'PGSSLMODE',
    sslrootcert: 'PGSSLROOTCERT',
    target_session_attrs: 'PGTARGETSESSIONATTRS'
  };
  for (const [name, value] of url.searchParams) {
    if (parameterNames[name]) env[parameterNames[name]] = value;
  }
  if (!env.PGDATABASE) throw new Error('DATABASE_URL must include a database name.');
  return env;
}

async function backup() {
  if (!process.env.DATABASE_URL) {
    throw new Error('Set DATABASE_URL before backing up PostgreSQL.');
  }

  const projectRoot = path.join(__dirname, '..', '..');
  const backupDirectory = path.join(projectRoot, 'backups');
  fs.mkdirSync(backupDirectory, { recursive: true });
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  const outputPath = path.join(backupDirectory, `postgres-${timestamp}.dump`);

  await new Promise((resolve, reject) => {
    const child = spawn('pg_dump', [
      '--format=custom',
      '--no-owner',
      '--no-acl',
      `--file=${outputPath}`
    ], { stdio: 'inherit', windowsHide: true, env: postgresEnvironment(process.env.DATABASE_URL) });

    child.once('error', reject);
    child.once('close', (code) => {
      if (code === 0) resolve();
      else reject(new Error(`pg_dump exited with status ${code}.`));
    });
  }).catch((error) => {
    if (fs.existsSync(outputPath)) fs.unlinkSync(outputPath);
    throw error;
  });

  console.log(`PostgreSQL backup created at ${outputPath}`);
}

backup().catch((error) => {
  console.error('PostgreSQL backup failed:', error);
  process.exitCode = 1;
});
