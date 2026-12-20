import EmbeddedPostgres from 'embedded-postgres';
import path from 'path';
import fs from 'fs';

async function main() {
  const dbDir = path.resolve('./.pgdata');
  const pidFile = path.join(dbDir, 'postmaster.pid');

  // Clean up stale pid file from ungraceful shutdown
  if (fs.existsSync(pidFile)) {
    try {
      fs.unlinkSync(pidFile);
      console.log('Cleaned up stale postmaster.pid');
    } catch (e) {
      console.warn('Could not remove postmaster.pid:', e);
    }
  }

  const isInitialized = fs.existsSync(path.join(dbDir, 'PG_VERSION'));

  console.log('Initializing Embedded PostgreSQL on port 5432...');
  const pg = new EmbeddedPostgres({
    databaseDir: dbDir,
    port: 5432,
    user: 'postgres',
    password: 'postgres',
    persistent: true,
  });

  if (!isInitialized) {
    console.log('Initializing new database cluster...');
    await pg.initialise();
  } else {
    console.log('Existing database cluster detected at .pgdata, skipping initdb.');
  }

  await pg.start();
  console.log('Embedded PostgreSQL started successfully on port 5432!');

  await pg.createDatabase('health_platform').catch(() => {
    console.log('Database health_platform already exists or ready.');
  });
  console.log('Database health_platform ready.');
  console.log('Embedded PostgreSQL is actively running. Press Ctrl+C to terminate.');

  // Keep the process alive so embedded postgres remains open
  await new Promise<void>((resolve) => {
    process.on('SIGINT', () => resolve());
    process.on('SIGTERM', () => resolve());
  });
}

main().catch((e) => {
  console.error('Failed to start embedded PostgreSQL:', e);
  process.exit(1);
});
