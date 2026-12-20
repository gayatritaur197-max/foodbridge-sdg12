'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const { initSchema, seedDatabase, DB_PATH } = require('./db');

const force = process.argv.includes('--reset');
const dataDir = path.dirname(DB_PATH);
if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });

const db = new DatabaseSync(DB_PATH);
initSchema(db);
const seeded = seedDatabase(db, { force });
db.close();

if (seeded) {
  console.log(force ? 'Database reset and re-seeded successfully.' : 'Database seeded successfully.');
} else {
  console.log('Database already populated. Use `npm run reset-db` to force reset.');
}
