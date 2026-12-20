'use strict';

const http = require('node:http');
const { getDb } = require('./src/db');
const { handleRequest } = require('./src/routes');

const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || '127.0.0.1';

const db = getDb();
const server = http.createServer((req, res) => {
  handleRequest(db, req, res);
});

server.listen(PORT, HOST, () => {
  console.log(`\n  FoodBridge (SDG 12) running at http://${HOST}:${PORT}\n`);
});

function shutdown() {
  server.close(() => {
    try {
      db.close();
    } catch {}
    process.exit(0);
  });
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
