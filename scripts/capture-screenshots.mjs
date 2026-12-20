import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import http from 'node:http';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { DatabaseSync } = require('node:sqlite');
const { initSchema, seedDatabase } = require('../src/db');
const { handleRequest } = require('../src/routes');

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SHOT_DIR = path.join(ROOT, 'docs', 'screenshots');
fs.mkdirSync(SHOT_DIR, { recursive: true });

const CHROME_CANDIDATES = [
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'
];

const CHROME = CHROME_CANDIDATES.find((p) => fs.existsSync(p));
if (!CHROME) throw new Error('No Chromium-based browser found.');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

class CDP {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl);
    this.id = 0;
    this.pending = new Map();
    this.ready = new Promise((resolve, reject) => {
      this.ws.addEventListener('open', resolve);
      this.ws.addEventListener('error', reject);
    });
    this.ws.addEventListener('message', (evt) => {
      const msg = JSON.parse(evt.data);
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message));
        else resolve(msg.result);
      }
    });
  }
  async send(method, params = {}) {
    await this.ready;
    const id = ++this.id;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  async eval(expression) {
    const res = await this.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (res.exceptionDetails) {
      throw new Error(`Eval error: ${res.exceptionDetails.text}`);
    }
    return res.result?.value;
  }
  async screenshot(filename, { fullPage = false } = {}) {
    const params = { format: 'png' };
    if (fullPage) {
      const metrics = await this.send('Page.getLayoutMetrics');
      const { width, height } = metrics.contentSize;
      params.clip = { x: 0, y: 0, width: Math.min(1440, Math.ceil(width)), height: Math.min(2200, Math.ceil(height)), scale: 1 };
      params.captureBeyondViewport = true;
    }
    const { data } = await this.send('Page.captureScreenshot', params);
    const outPath = path.join(SHOT_DIR, filename);
    fs.writeFileSync(outPath, Buffer.from(data, 'base64'));
    console.log(`Captured ${filename} (${Math.round(Buffer.from(data, 'base64').length / 1024)} KB)`);
  }
  close() {
    try { this.ws.close(); } catch {}
  }
}

async function launchChrome(port) {
  const userDir = fs.mkdtempSync(path.join(os.tmpdir(), 'fb-chrome-'));
  const proc = spawn(CHROME, [
    '--headless=new',
    `--remote-debugging-port=${port}`,
    `--user-data-dir=${userDir}`,
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-gpu',
    '--disable-background-networking',
    '--window-size=1440,900',
    'about:blank'
  ], { stdio: ['ignore', 'ignore', 'pipe'] });

  const wsUrl = await new Promise((resolve, reject) => {
    let stderr = '';
    const timer = setTimeout(() => reject(new Error('Chrome DevTools timeout: ' + stderr)), 15000);
    proc.stderr.on('data', (chunk) => {
      stderr += chunk.toString();
      const m = stderr.match(/DevTools listening on (ws:\/\/[^\s]+)/);
      if (m) {
        clearTimeout(timer);
        resolve(m[1]);
      }
    });
    proc.on('exit', (code) => {
      clearTimeout(timer);
      reject(new Error(`Chrome exited early (${code}): ${stderr}`));
    });
  });

  return { proc, userDir, wsUrl };
}

async function main() {
  const db = new DatabaseSync(':memory:');
  initSchema(db);
  seedDatabase(db, { force: true });

  const server = http.createServer((req, res) => handleRequest(db, req, res));
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const port = server.address().port;
  const baseUrl = `http://127.0.0.1:${port}`;
  console.log(`Server started at ${baseUrl}`);

  const { proc, userDir } = await launchChrome(9333);
  try {
    const targetsRes = await fetch('http://127.0.0.1:9333/json/list');
    const targets = await targetsRes.json();
    const pageTarget = targets.find((t) => t.type === 'page') || targets[0];
    const cdp = new CDP(pageTarget.webSocketDebuggerUrl);

    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: 1440,
      height: 900,
      deviceScaleFactor: 1,
      mobile: false
    });

    const waitNav = async (hash, delay = 650) => {
      await cdp.send('Page.navigate', { url: `${baseUrl}/${hash}` });
      await sleep(delay);
    };

    // 1. Home Hero
    await waitNav('#home', 900);
    await cdp.screenshot('01-home.png');

    // 2. Marketplace
    await waitNav('#marketplace', 750);
    await cdp.screenshot('02-marketplace.png');

    // 3. Auth Modal
    await waitNav('#home', 500);
    await cdp.eval(`document.getElementById('openAuthBtn').click()`);
    await sleep(500);
    await cdp.screenshot('03-auth-modal.png');

    // 4. Sign in as NGO via real UI demo button -> Listing Detail & Claim Modal
    await cdp.eval(`document.querySelector('[data-demo-email="ngo@foodbridge.org"]').click()`);
    await sleep(900);
    await cdp.screenshot('05-dashboard-ngo.png');

    // Listing detail & claim modal as authenticated NGO
    await waitNav('#marketplace', 800);
    await cdp.eval(`document.querySelector('[data-open-listing]').click()`);
    await sleep(600);
    await cdp.screenshot('04-listing-detail.png');

    // 5. Log out & Sign in as Donor via real UI demo button
    await cdp.eval(`document.querySelector('[data-close-modal]')?.click()`);
    await sleep(250);
    await cdp.eval(`document.getElementById('logoutBtn').click()`);
    await sleep(650);
    await cdp.eval(`document.getElementById('openAuthBtn').click()`);
    await sleep(450);
    await cdp.eval(`document.querySelector('[data-demo-email="donor@foodbridge.org"]').click()`);
    await sleep(900);
    await cdp.screenshot('07-dashboard-donor.png');

    // 6. Post Surplus Form with live CO2e calculator
    await waitNav('#post', 800);
    await cdp.eval(`
      document.getElementById('plTitle').value = 'Evening Artisan Bread & Vegetable Wraps';
      document.getElementById('plWeight').value = '18';
      document.getElementById('plWeight').dispatchEvent(new Event('input'));
      document.getElementById('plServings').value = '52';
      document.getElementById('plServings').dispatchEvent(new Event('input'));
      document.getElementById('plDescription').value = 'Freshly packed end-of-day loaves and sealed veggie wraps held in clean food-grade crates.';
      document.getElementById('plAddress').value = '42 12th Main Rd, Indiranagar';
      document.getElementById('plInstructions').value = 'Ask for Priya at side pickup window.';
    `);
    await sleep(300);
    await cdp.screenshot('06-post-surplus.png');

    // 7. Impact Analytics (full height capture up to 1600px)
    await waitNav('#impact', 950);
    await cdp.screenshot('08-impact-analytics.png', { fullPage: true });

    // 8. Guidelines & SDG 12
    await waitNav('#guidelines', 700);
    await cdp.screenshot('09-guidelines.png');

    cdp.close();
    console.log('All screenshots captured successfully!');
  } finally {
    proc.kill();
    server.close();
    db.close();
    await sleep(400);
    try { fs.rmSync(userDir, { recursive: true, force: true }); } catch {}
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
