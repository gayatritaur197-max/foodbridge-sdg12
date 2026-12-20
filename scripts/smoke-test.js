'use strict';

const assert = require('node:assert/strict');
const { Readable } = require('node:stream');
const { DatabaseSync } = require('node:sqlite');
const { initSchema, seedDatabase } = require('../src/db');
const { handleRequest } = require('../src/routes');

function createMockRes() {
  const headers = {};
  const chunks = [];
  let statusCode = 200;
  let resolveDone;
  const done = new Promise((r) => (resolveDone = r));

  const res = {
    setHeader(k, v) {
      headers[k.toLowerCase()] = v;
    },
    getHeader(k) {
      return headers[k.toLowerCase()];
    },
    writeHead(code, hdrs = {}) {
      statusCode = code;
      for (const [k, v] of Object.entries(hdrs)) headers[k.toLowerCase()] = v;
    },
    write(chunk) {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk)));
    },
    end(chunk) {
      if (chunk !== undefined && chunk !== null) {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk)));
      }
      resolveDone();
    },
    on() {},
    once() {},
    emit() {},
    removeListener() {}
  };

  return {
    res,
    async result() {
      await done;
      const text = Buffer.concat(chunks).toString('utf8');
      let json = null;
      try {
        json = JSON.parse(text);
      } catch {}
      return { status: statusCode, headers, text, json };
    }
  };
}

async function req(db, path, { method = 'GET', body, token } = {}) {
  const rawBody = body ? JSON.stringify(body) : '';
  const stream = Readable.from(rawBody ? [Buffer.from(rawBody)] : []);
  stream.url = path;
  stream.method = method;
  stream.headers = { host: '127.0.0.1:3000' };
  if (body) stream.headers['content-type'] = 'application/json';
  if (token) stream.headers['authorization'] = `Bearer ${token}`;

  const mock = createMockRes();
  await handleRequest(db, stream, mock.res);
  return mock.result();
}

(async () => {
  const db = new DatabaseSync(':memory:');
  initSchema(db);
  seedDatabase(db, { force: true });

  try {
    // 1. Health & Static
    const health = await req(db, '/api/health');
    assert.equal(health.status, 200);
    assert.equal(health.json.status, 'ok');

    const homeHtml = await req(db, '/');
    assert.equal(homeHtml.status, 200);
    assert.match(homeHtml.text, /FoodBridge/);

    // 2. Public Impact & Listings
    const impact = await req(db, '/api/impact');
    assert.equal(impact.status, 200);
    assert.ok(impact.json.summary.total_meals > 1000, 'Expected seeded meals > 1000');

    const listings = await req(db, '/api/listings');
    assert.equal(listings.status, 200);
    assert.ok(listings.json.total >= 6, 'Expected at least 6 active listings');

    // 3. Filter listings
    const bakeryOnly = await req(db, '/api/listings?category=Bakery%20%26%20Bread');
    assert.equal(bakeryOnly.status, 200);
    assert.ok(bakeryOnly.json.listings.every((l) => l.category === 'Bakery & Bread'));

    // 4. Donor Login + Create Listing
    const donorLogin = await req(db, '/api/auth/login', {
      method: 'POST',
      body: { email: 'donor@foodbridge.org', password: 'Demo@123' }
    });
    assert.equal(donorLogin.status, 200);
    const donorToken = donorLogin.json.token;

    const expiry = new Date(Date.now() + 6 * 3600000).toISOString();
    const created = await req(db, '/api/listings', {
      method: 'POST',
      token: donorToken,
      body: {
        title: 'Smoke Test Vegetable Pulao Trays',
        category: 'Cooked Meals',
        description: 'Freshly prepared surplus catering trays verified safe for immediate distribution.',
        quantity_kg: 15,
        servings: 45,
        pickup_address: '100 MG Road, Test Hub',
        neighborhood: 'Indiranagar',
        pickup_instructions: 'Side entrance',
        expires_at: expiry,
        dietary_tags: ['Vegetarian', 'Vegan'],
        allergens: ['None']
      }
    });
    assert.equal(created.status, 201);
    const newId = created.json.listing.id;

    // 5. Auth Guard: Donor cannot claim
    const badClaim = await req(db, `/api/listings/${newId}/claim`, {
      method: 'POST',
      token: donorToken,
      body: { pickup_note: 'Should fail' }
    });
    assert.equal(badClaim.status, 403);

    // 6. NGO Login + Claim Listing
    const ngoLogin = await req(db, '/api/auth/login', {
      method: 'POST',
      body: { email: 'ngo@foodbridge.org', password: 'Demo@123' }
    });
    assert.equal(ngoLogin.status, 200);
    const ngoToken = ngoLogin.json.token;

    const claim = await req(db, `/api/listings/${newId}/claim`, {
      method: 'POST',
      token: ngoToken,
      body: { pickup_note: 'Picking up at 7 PM' }
    });
    assert.equal(claim.status, 201);
    assert.match(claim.json.claim.pickup_code, /^FB-/);
    const claimId = claim.json.claim.id;

    // 7. Volunteer assigns -> pickup -> complete
    const volLogin = await req(db, '/api/auth/login', {
      method: 'POST',
      body: { email: 'volunteer@foodbridge.org', password: 'Demo@123' }
    });
    const volToken = volLogin.json.token;

    assert.equal((await req(db, `/api/claims/${claimId}/assign`, { method: 'POST', token: volToken })).status, 200);
    assert.equal((await req(db, `/api/claims/${claimId}/pickup`, { method: 'POST', token: volToken })).status, 200);
    assert.equal((await req(db, `/api/claims/${claimId}/complete`, { method: 'POST', token: ngoToken })).status, 200);

    // 8. Verify impact updated
    const impactAfter = await req(db, '/api/impact');
    assert.equal(impactAfter.json.summary.total_meals, impact.json.summary.total_meals + 45);

    // 9. Verify CSV export
    const csv = await req(db, '/api/export/rescues.csv');
    assert.equal(csv.status, 200);
    assert.match(csv.text, /Smoke Test Vegetable Pulao Trays/);

    // 10. Verify registration + dashboard + listing detail
    const reg = await req(db, '/api/auth/register', {
      method: 'POST',
      body: {
        name: 'Test User',
        email: 'newuser@example.org',
        password: 'Password123',
        role: 'donor',
        org_name: 'Test Kitchen',
        neighborhood: 'HSR Layout'
      }
    });
    assert.equal(reg.status, 201);

    const dash = await req(db, '/api/dashboard', { token: donorToken });
    assert.equal(dash.status, 200);
    assert.ok(dash.json.myListings.length >= 1);

    const volDash = await req(db, '/api/dashboard', { token: volToken });
    assert.equal(volDash.status, 200);
    assert.ok(volDash.json.openVolunteerTasks.length >= 1);

    const detail = await req(db, `/api/listings/${newId}`, { token: ngoToken });
    assert.equal(detail.status, 200);
    assert.ok(detail.json.listing.claim && detail.json.listing.claim.pickup_code);

    console.log('PASS: All 10 end-to-end API, RBAC, workflow, dashboard, impact & CSV tests succeeded!');
  } finally {
    db.close();
  }
})();
