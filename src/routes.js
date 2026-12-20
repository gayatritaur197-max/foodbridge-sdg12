'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { URL } = require('node:url');
const {
  hashPassword,
  verifyPassword,
  createSession,
  deleteSession,
  getSessionUser,
  extractToken,
  sanitizeUser,
  makeSessionCookie,
  makeClearCookie,
  generatePickupCode
} = require('./auth');
const {
  cleanText,
  validateRegister,
  validateLogin,
  validateListing,
  estimateImpact
} = require('./validation');

const PUBLIC_DIR = path.join(__dirname, '..', 'public');
const MAX_BODY_BYTES = 256 * 1024;

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2'
};

function sendJson(res, status, payload, extraHeaders = {}) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...extraHeaders
  });
  res.end(body);
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > MAX_BODY_BYTES) {
        reject(new Error('PAYLOAD_TOO_LARGE'));
        req.destroy();
      }
    });
    req.on('end', () => {
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(new Error('INVALID_JSON'));
      }
    });
    req.on('error', reject);
  });
}

function csvSafe(val) {
  let s = String(val ?? '');
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  if (/[",\n\r]/.test(s)) s = `"${s.replace(/"/g, '""')}"`;
  return s;
}

function logActivity(db, userId, action, entityType, entityId, details) {
  db.prepare(
    'INSERT INTO activity_logs (user_id, action, entity_type, entity_id, details) VALUES (?, ?, ?, ?, ?)'
  ).run(userId || null, action, entityType, entityId || null, details || '');
}

function formatListingRow(row) {
  return {
    id: row.id,
    donor_id: row.donor_id,
    donor_name: row.donor_name,
    donor_org: row.donor_org,
    donor_verified: Boolean(row.donor_verified),
    title: row.title,
    category: row.category,
    description: row.description,
    quantity_kg: row.quantity_kg,
    servings: row.servings,
    co2e_kg: row.co2e_kg,
    water_liters: row.water_liters,
    dietary_tags: row.dietary_tags ? row.dietary_tags.split(',').filter(Boolean) : [],
    allergens: row.allergens ? row.allergens.split(',').filter(Boolean) : [],
    pickup_address: row.pickup_address,
    neighborhood: row.neighborhood,
    pickup_instructions: row.pickup_instructions || '',
    expires_at: row.expires_at,
    status: row.status,
    created_at: row.created_at,
    claim_id: row.claim_id || null,
    claim_status: row.claim_status || null,
    recipient_org: row.recipient_org || null,
    volunteer_name: row.volunteer_name || null
  };
}

function buildImpactData(db) {
  const rescued = db
    .prepare(
      `SELECT
         COUNT(*) AS rescues,
         COALESCE(SUM(quantity_kg), 0) AS kg,
         COALESCE(SUM(servings), 0) AS meals,
         COALESCE(SUM(co2e_kg), 0) AS co2e,
         COALESCE(SUM(water_liters), 0) AS water
       FROM food_listings
       WHERE status = 'completed'`
    )
    .get();

  const active = db
    .prepare(
      `SELECT
         COUNT(*) AS available_count,
         COALESCE(SUM(servings), 0) AS available_meals,
         COALESCE(SUM(quantity_kg), 0) AS available_kg
       FROM food_listings
       WHERE status = 'available'`
    )
    .get();

  const inProgress = db
    .prepare(`SELECT COUNT(*) AS c FROM food_listings WHERE status IN ('claimed','picked_up')`)
    .get().c;

  const partnerCounts = db
    .prepare(
      `SELECT
         SUM(CASE WHEN role = 'donor' THEN 1 ELSE 0 END) AS donors,
         SUM(CASE WHEN role = 'recipient' THEN 1 ELSE 0 END) AS recipients,
         SUM(CASE WHEN role = 'volunteer' THEN 1 ELSE 0 END) AS volunteers
       FROM users`
    )
    .get();

  const byCategory = db
    .prepare(
      `SELECT
         category,
         COUNT(*) AS rescues,
         ROUND(SUM(quantity_kg), 1) AS kg,
         SUM(servings) AS meals,
         ROUND(SUM(co2e_kg), 1) AS co2e
       FROM food_listings
       WHERE status = 'completed'
       GROUP BY category
       ORDER BY kg DESC`
    )
    .all();

  const byNeighborhood = db
    .prepare(
      `SELECT
         neighborhood,
         COUNT(*) AS rescues,
         ROUND(SUM(quantity_kg), 1) AS kg,
         SUM(servings) AS meals
       FROM food_listings
       WHERE status = 'completed'
       GROUP BY neighborhood
       ORDER BY kg DESC`
    )
    .all();

  // Build 4-week rolling trend from completed_at
  const completedRows = db
    .prepare(
      `SELECT l.quantity_kg, l.servings, l.co2e_kg, COALESCE(c.completed_at, l.created_at) AS done_at
       FROM food_listings l
       LEFT JOIN claims c ON c.listing_id = l.id
       WHERE l.status = 'completed'`
    )
    .all();

  const now = Date.now();
  const weeks = [
    { label: 'Week 1 (22–28d ago)', min: 21, max: 35, kg: 0, meals: 0, co2e: 0, rescues: 0 },
    { label: 'Week 2 (15–21d ago)', min: 14, max: 21, kg: 0, meals: 0, co2e: 0, rescues: 0 },
    { label: 'Week 3 (8–14d ago)', min: 7, max: 14, kg: 0, meals: 0, co2e: 0, rescues: 0 },
    { label: 'This Week (0–7d)', min: -1, max: 7, kg: 0, meals: 0, co2e: 0, rescues: 0 }
  ];

  for (const r of completedRows) {
    const days = (now - new Date(r.done_at).getTime()) / 86400000;
    const bucket = weeks.find((w) => days >= w.min && days < w.max) || weeks[0];
    bucket.kg = Math.round((bucket.kg + r.quantity_kg) * 10) / 10;
    bucket.meals += r.servings;
    bucket.co2e = Math.round((bucket.co2e + r.co2e_kg) * 10) / 10;
    bucket.rescues += 1;
  }

  const topDonors = db
    .prepare(
      `SELECT u.org_name, u.neighborhood, COUNT(l.id) AS donations,
              ROUND(SUM(l.quantity_kg), 1) AS kg, SUM(l.servings) AS meals
       FROM food_listings l
       JOIN users u ON u.id = l.donor_id
       WHERE l.status = 'completed'
       GROUP BY u.id
       ORDER BY kg DESC
       LIMIT 5`
    )
    .all();

  const topRecipients = db
    .prepare(
      `SELECT u.org_name, u.neighborhood, COUNT(c.id) AS rescues,
              ROUND(SUM(l.quantity_kg), 1) AS kg, SUM(l.servings) AS meals
       FROM claims c
       JOIN food_listings l ON l.id = c.listing_id
       JOIN users u ON u.id = c.recipient_id
       WHERE c.status = 'completed'
       GROUP BY u.id
       ORDER BY meals DESC
       LIMIT 5`
    )
    .all();

  const recentActivity = db
    .prepare(
      `SELECT a.id, a.action, a.details, a.created_at, u.org_name
       FROM activity_logs a
       LEFT JOIN users u ON u.id = a.user_id
       ORDER BY datetime(a.created_at) DESC, a.id DESC
       LIMIT 8`
    )
    .all();

  const co2Kg = Math.round(rescued.co2e * 10) / 10;
  const waterL = Math.round(rescued.water);

  return {
    summary: {
      total_rescues: rescued.rescues,
      total_kg: Math.round(rescued.kg * 10) / 10,
      total_meals: rescued.meals,
      total_co2e_kg: co2Kg,
      total_water_liters: waterL,
      available_listings: active.available_count,
      available_meals: active.available_meals,
      available_kg: Math.round(active.available_kg * 10) / 10,
      in_progress: inProgress,
      donors_count: partnerCounts.donors || 0,
      recipients_count: partnerCounts.recipients || 0,
      volunteers_count: partnerCounts.volunteers || 0
    },
    equivalents: {
      car_km_avoided: Math.round(co2Kg / 0.192),
      trees_monthly_offset: Math.round((co2Kg / 1.8) * 10) / 10,
      showers_saved: Math.round(waterL / 65),
      landfill_methane_diverted_kg: Math.round(rescued.kg * 0.12 * 10) / 10
    },
    byCategory,
    byNeighborhood,
    weeklyTrend: weeks.map(({ label, kg, meals, co2e, rescues }) => ({ label, kg, meals, co2e, rescues })),
    topDonors,
    topRecipients,
    recentActivity
  };
}

function serveStatic(res, pathname) {
  let reqPath = pathname === '/' ? '/index.html' : pathname;
  reqPath = decodeURIComponent(reqPath);
  const safePath = path.normalize(reqPath).replace(/^(\.\.(\/|\\|$))+/, '');
  let filePath = path.join(PUBLIC_DIR, safePath);

  if (!filePath.startsWith(PUBLIC_DIR)) {
    res.writeHead(403, { 'Content-Type': 'text/plain' });
    return res.end('Forbidden');
  }

  if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    // Fallback to SPA index.html for extension-less client routes
    if (!path.extname(safePath)) {
      filePath = path.join(PUBLIC_DIR, 'index.html');
    } else {
      res.writeHead(404, { 'Content-Type': 'text/plain' });
      return res.end('Not found');
    }
  }

  const ext = path.extname(filePath).toLowerCase();
  const mime = MIME_TYPES[ext] || 'application/octet-stream';
  res.writeHead(200, {
    'Content-Type': mime,
    'Cache-Control': ext === '.html' ? 'no-cache' : 'public, max-age=3600'
  });
  fs.createReadStream(filePath).pipe(res);
}

async function handleRequest(db, req, res) {
  const host = req.headers.host || 'localhost';
  const url = new URL(req.url, `http://${host}`);
  const pathname = url.pathname;
  const method = req.method.toUpperCase();

  // Security headers
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');

  if (!pathname.startsWith('/api/')) {
    if (method !== 'GET' && method !== 'HEAD') {
      return sendJson(res, 405, { error: 'Method not allowed' });
    }
    return serveStatic(res, pathname);
  }

  try {
    // Health
    if (pathname === '/api/health' && method === 'GET') {
      return sendJson(res, 200, { status: 'ok', service: 'FoodBridge SDG 12 API', timestamp: new Date().toISOString() });
    }

    // Demo account metadata (no secrets exposed in API except well-known demo note)
    if (pathname === '/api/auth/demo-accounts' && method === 'GET') {
      return sendJson(res, 200, {
        accounts: [
          { role: 'donor', label: 'Donor · GreenBite Bakery', email: 'donor@foodbridge.org', org: 'GreenBite Artisan Bakery' },
          { role: 'recipient', label: 'NGO · Hope Kitchen', email: 'ngo@foodbridge.org', org: 'Hope Community Kitchen' },
          { role: 'volunteer', label: 'Volunteer · Aarav Mehta', email: 'volunteer@foodbridge.org', org: 'FoodBridge Rescue Rider' },
          { role: 'admin', label: 'Operations Admin', email: 'admin@foodbridge.org', org: 'FoodBridge Operations' }
        ]
      });
    }

    // Auth: Me
    if (pathname === '/api/auth/me' && method === 'GET') {
      const session = getSessionUser(db, req);
      if (!session) return sendJson(res, 200, { user: null });
      return sendJson(res, 200, { user: sanitizeUser(session.user) });
    }

    // Auth: Register
    if (pathname === '/api/auth/register' && method === 'POST') {
      const body = await readJsonBody(req);
      const result = validateRegister(body);
      if (!result.valid) {
        return sendJson(res, 400, { error: result.errors[0], errors: result.errors });
      }
      const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(result.data.email);
      if (existing) {
        return sendJson(res, 409, { error: 'An account with this email already exists.' });
      }
      const passwordHash = hashPassword(result.data.password);
      const info = db
        .prepare(
          `INSERT INTO users (name, email, password_hash, role, org_name, neighborhood, phone, verified)
           VALUES (?, ?, ?, ?, ?, ?, ?, 1)`
        )
        .run(
          result.data.name,
          result.data.email,
          passwordHash,
          result.data.role,
          result.data.org_name,
          result.data.neighborhood,
          result.data.phone
        );
      const userId = Number(info.lastInsertRowid);
      const user = db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
      const session = createSession(db, userId);
      logActivity(db, userId, 'user_registered', 'user', userId, `${result.data.org_name} joined as ${result.data.role}`);
      return sendJson(
        res,
        201,
        { user: sanitizeUser(user), token: session.token },
        { 'Set-Cookie': makeSessionCookie(session.token) }
      );
    }

    // Auth: Login
    if (pathname === '/api/auth/login' && method === 'POST') {
      const body = await readJsonBody(req);
      const result = validateLogin(body);
      if (!result.valid) {
        return sendJson(res, 400, { error: result.errors[0], errors: result.errors });
      }
      const user = db.prepare('SELECT * FROM users WHERE email = ?').get(result.data.email);
      if (!user || !verifyPassword(result.data.password, user.password_hash)) {
        return sendJson(res, 401, { error: 'Invalid email or password.' });
      }
      const session = createSession(db, user.id);
      return sendJson(
        res,
        200,
        { user: sanitizeUser(user), token: session.token },
        { 'Set-Cookie': makeSessionCookie(session.token) }
      );
    }

    // Auth: Logout
    if (pathname === '/api/auth/logout' && method === 'POST') {
      const token = extractToken(req);
      deleteSession(db, token);
      return sendJson(res, 200, { ok: true }, { 'Set-Cookie': makeClearCookie() });
    }

    // Impact Analytics
    if (pathname === '/api/impact' && method === 'GET') {
      return sendJson(res, 200, buildImpactData(db));
    }

    // CSV Export
    if (pathname === '/api/export/rescues.csv' && method === 'GET') {
      const rows = db
        .prepare(
          `SELECT l.id, l.title, l.category, l.quantity_kg, l.servings, l.co2e_kg, l.water_liters,
                  l.neighborhood, d.org_name AS donor_org, r.org_name AS recipient_org,
                  COALESCE(v.name, 'Direct Pickup') AS volunteer_name,
                  c.pickup_code, COALESCE(c.completed_at, l.created_at) AS completed_at
           FROM food_listings l
           JOIN users d ON d.id = l.donor_id
           LEFT JOIN claims c ON c.listing_id = l.id
           LEFT JOIN users r ON r.id = c.recipient_id
           LEFT JOIN users v ON v.id = c.volunteer_id
           WHERE l.status = 'completed'
           ORDER BY completed_at DESC`
        )
        .all();

      const headers = [
        'Listing ID', 'Title', 'Category', 'Weight (kg)', 'Servings',
        'CO2e Avoided (kg)', 'Water Saved (L)', 'Neighborhood',
        'Donor', 'Recipient NGO', 'Volunteer', 'Pickup Code', 'Completed At'
      ];
      const lines = [headers.join(',')];
      for (const r of rows) {
        lines.push([
          r.id, r.title, r.category, r.quantity_kg, r.servings, r.co2e_kg, r.water_liters,
          r.neighborhood, r.donor_org, r.recipient_org || '', r.volunteer_name,
          r.pickup_code || '', r.completed_at
        ].map(csvSafe).join(','));
      }
      res.writeHead(200, {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': 'attachment; filename="foodbridge-completed-rescues.csv"',
        'Cache-Control': 'no-store'
      });
      return res.end(lines.join('\r\n'));
    }

    // List listings
    if (pathname === '/api/listings' && method === 'GET') {
      const q = cleanText(url.searchParams.get('q') || '', 80);
      const category = cleanText(url.searchParams.get('category') || '', 40);
      const dietary = cleanText(url.searchParams.get('dietary') || '', 40);
      const neighborhood = cleanText(url.searchParams.get('neighborhood') || '', 60);
      const status = cleanText(url.searchParams.get('status') || 'available', 20);
      const urgent = url.searchParams.get('urgent') === '1';
      const sort = url.searchParams.get('sort') || 'expiry';

      const conditions = [];
      const params = [];

      if (status && status !== 'all') {
        conditions.push('l.status = ?');
        params.push(status);
      }
      if (category && category !== 'All') {
        conditions.push('l.category = ?');
        params.push(category);
      }
      if (neighborhood && neighborhood !== 'All') {
        conditions.push('l.neighborhood = ?');
        params.push(neighborhood);
      }
      if (dietary && dietary !== 'All') {
        conditions.push('l.dietary_tags LIKE ?');
        params.push(`%${dietary}%`);
      }
      if (q) {
        conditions.push('(l.title LIKE ? OR l.description LIKE ? OR u.org_name LIKE ? OR l.neighborhood LIKE ?)');
        const like = `%${q}%`;
        params.push(like, like, like, like);
      }
      if (urgent) {
        const fourHours = new Date(Date.now() + 4 * 3600000).toISOString();
        conditions.push('l.expires_at <= ?');
        params.push(fourHours);
      }

      let orderBy = 'l.expires_at ASC';
      if (sort === 'newest') orderBy = 'l.created_at DESC';
      else if (sort === 'servings') orderBy = 'l.servings DESC';
      else if (sort === 'weight') orderBy = 'l.quantity_kg DESC';

      const whereSql = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
      const rows = db
        .prepare(
          `SELECT l.*, u.name AS donor_name, u.org_name AS donor_org, u.verified AS donor_verified,
                  c.id AS claim_id, c.status AS claim_status, r.org_name AS recipient_org, v.name AS volunteer_name
           FROM food_listings l
           JOIN users u ON u.id = l.donor_id
           LEFT JOIN claims c ON c.listing_id = l.id
           LEFT JOIN users r ON r.id = c.recipient_id
           LEFT JOIN users v ON v.id = c.volunteer_id
           ${whereSql}
           ORDER BY ${orderBy}`
        )
        .all(...params);

      const neighborhoods = db
        .prepare('SELECT DISTINCT neighborhood FROM food_listings ORDER BY neighborhood ASC')
        .all()
        .map((r) => r.neighborhood);

      return sendJson(res, 200, {
        listings: rows.map(formatListingRow),
        neighborhoods,
        total: rows.length
      });
    }

    // Single listing detail
    const listingDetailMatch = pathname.match(/^\/api\/listings\/(\d+)$/);
    if (listingDetailMatch && method === 'GET') {
      const id = Number(listingDetailMatch[1]);
      const session = getSessionUser(db, req);
      const row = db
        .prepare(
          `SELECT l.*, u.name AS donor_name, u.org_name AS donor_org, u.verified AS donor_verified,
                  u.phone AS donor_phone,
                  c.id AS claim_id, c.status AS claim_status, c.pickup_code, c.pickup_note,
                  c.recipient_id, c.volunteer_id, c.claimed_at, c.picked_up_at, c.completed_at,
                  r.org_name AS recipient_org, v.name AS volunteer_name
           FROM food_listings l
           JOIN users u ON u.id = l.donor_id
           LEFT JOIN claims c ON c.listing_id = l.id
           LEFT JOIN users r ON r.id = c.recipient_id
           LEFT JOIN users v ON v.id = c.volunteer_id
           WHERE l.id = ?`
        )
        .get(id);

      if (!row) return sendJson(res, 404, { error: 'Listing not found.' });

      const userId = session ? session.user.id : null;
      const role = session ? session.user.role : null;
      const canSeePrivate =
        role === 'admin' ||
        userId === row.donor_id ||
        userId === row.recipient_id ||
        userId === row.volunteer_id;

      const data = formatListingRow(row);
      if (canSeePrivate && row.claim_id) {
        data.claim = {
          id: row.claim_id,
          status: row.claim_status,
          pickup_code: row.pickup_code,
          pickup_note: row.pickup_note,
          recipient_id: row.recipient_id,
          recipient_org: row.recipient_org,
          volunteer_id: row.volunteer_id,
          volunteer_name: row.volunteer_name,
          claimed_at: row.claimed_at,
          picked_up_at: row.picked_up_at,
          completed_at: row.completed_at
        };
      }
      if (canSeePrivate) {
        data.donor_phone = row.donor_phone;
      }
      return sendJson(res, 200, { listing: data });
    }

    // Create listing (donor or admin)
    if (pathname === '/api/listings' && method === 'POST') {
      const session = getSessionUser(db, req);
      if (!session) return sendJson(res, 401, { error: 'Please sign in to post surplus food.' });
      if (!['donor', 'admin'].includes(session.user.role)) {
        return sendJson(res, 403, { error: 'Only Donor accounts can post surplus food listings.' });
      }
      const body = await readJsonBody(req);
      const result = validateListing(body);
      if (!result.valid) {
        return sendJson(res, 400, { error: result.errors[0], errors: result.errors });
      }
      const d = result.data;
      const impact = estimateImpact(d.category, d.quantity_kg);
      const info = db
        .prepare(
          `INSERT INTO food_listings
           (donor_id, title, category, description, quantity_kg, servings, co2e_kg, water_liters, dietary_tags, allergens, pickup_address, neighborhood, pickup_instructions, expires_at, status)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'available')`
        )
        .run(
          session.user.id, d.title, d.category, d.description, d.quantity_kg, d.servings,
          impact.co2e_kg, impact.water_liters, d.dietary_tags, d.allergens,
          d.pickup_address, d.neighborhood, d.pickup_instructions, d.expires_at
        );
      const lid = Number(info.lastInsertRowid);
      logActivity(
        db,
        session.user.id,
        'listing_created',
        'listing',
        lid,
        `Posted ${d.quantity_kg} kg (${d.servings} meals) — ${d.title}`
      );
      const created = db
        .prepare(
          `SELECT l.*, u.name AS donor_name, u.org_name AS donor_org, u.verified AS donor_verified
           FROM food_listings l JOIN users u ON u.id = l.donor_id WHERE l.id = ?`
        )
        .get(lid);
      return sendJson(res, 201, { listing: formatListingRow(created) });
    }

    // Delete listing
    if (listingDetailMatch && method === 'DELETE') {
      const session = getSessionUser(db, req);
      if (!session) return sendJson(res, 401, { error: 'Authentication required.' });
      const id = Number(listingDetailMatch[1]);
      const listing = db.prepare('SELECT * FROM food_listings WHERE id = ?').get(id);
      if (!listing) return sendJson(res, 404, { error: 'Listing not found.' });
      if (listing.donor_id !== session.user.id && session.user.role !== 'admin') {
        return sendJson(res, 403, { error: 'You can only remove your own listings.' });
      }
      if (listing.status !== 'available' && session.user.role !== 'admin') {
        return sendJson(res, 409, { error: 'Only unclaimed listings can be deleted.' });
      }
      db.prepare('DELETE FROM food_listings WHERE id = ?').run(id);
      logActivity(db, session.user.id, 'listing_deleted', 'listing', id, `Removed listing: ${listing.title}`);
      return sendJson(res, 200, { ok: true });
    }

    // Claim listing
    const claimMatch = pathname.match(/^\/api\/listings\/(\d+)\/claim$/);
    if (claimMatch && method === 'POST') {
      const session = getSessionUser(db, req);
      if (!session) return sendJson(res, 401, { error: 'Please sign in to claim surplus food.' });
      if (!['recipient', 'admin'].includes(session.user.role)) {
        return sendJson(res, 403, { error: 'Please sign in with an NGO / Recipient account to claim listings.' });
      }
      const listingId = Number(claimMatch[1]);
      const listing = db.prepare('SELECT * FROM food_listings WHERE id = ?').get(listingId);
      if (!listing) return sendJson(res, 404, { error: 'Listing not found.' });
      if (listing.status !== 'available') {
        return sendJson(res, 409, { error: 'This listing has already been claimed or completed.' });
      }
      const body = await readJsonBody(req);
      const note = cleanText(body.pickup_note || '', 260);
      const code = generatePickupCode();

      const updateRes = db
        .prepare("UPDATE food_listings SET status = 'claimed' WHERE id = ? AND status = 'available'")
        .run(listingId);
      if (updateRes.changes === 0) {
        return sendJson(res, 409, { error: 'This listing was just claimed by another partner.' });
      }

      const info = db
        .prepare(
          `INSERT INTO claims (listing_id, recipient_id, status, pickup_code, pickup_note)
           VALUES (?, ?, 'reserved', ?, ?)`
        )
        .run(listingId, session.user.id, code, note);
      const claimId = Number(info.lastInsertRowid);
      logActivity(
        db,
        session.user.id,
        'listing_claimed',
        'listing',
        listingId,
        `${session.user.org_name} claimed ${listing.servings} meals (${listing.title})`
      );
      return sendJson(res, 201, {
        claim: {
          id: claimId,
          listing_id: listingId,
          status: 'reserved',
          pickup_code: code,
          pickup_note: note
        }
      });
    }

    // Claim status transitions
    const claimActionMatch = pathname.match(/^\/api\/claims\/(\d+)\/(assign|pickup|complete|cancel)$/);
    if (claimActionMatch && method === 'POST') {
      const session = getSessionUser(db, req);
      if (!session) return sendJson(res, 401, { error: 'Authentication required.' });
      const claimId = Number(claimActionMatch[1]);
      const action = claimActionMatch[2];

      const claim = db
        .prepare(
          `SELECT c.*, l.donor_id, l.title, l.quantity_kg, l.servings
           FROM claims c JOIN food_listings l ON l.id = c.listing_id
           WHERE c.id = ?`
        )
        .get(claimId);
      if (!claim) return sendJson(res, 404, { error: 'Claim record not found.' });

      const userId = session.user.id;
      const role = session.user.role;

      if (action === 'assign') {
        if (!['volunteer', 'admin'].includes(role)) {
          return sendJson(res, 403, { error: 'Only Volunteer riders can accept delivery tasks.' });
        }
        if (claim.status !== 'reserved') {
          return sendJson(res, 409, { error: 'This task is no longer awaiting a volunteer.' });
        }
        db.prepare('UPDATE claims SET volunteer_id = ? WHERE id = ?').run(userId, claimId);
        logActivity(db, userId, 'volunteer_assigned', 'listing', claim.listing_id, `${session.user.name} accepted pickup for ${claim.title}`);
        return sendJson(res, 200, { ok: true, volunteer_id: userId });
      }

      if (action === 'pickup') {
        const allowed =
          role === 'admin' || userId === claim.donor_id || userId === claim.volunteer_id || userId === claim.recipient_id;
        if (!allowed) return sendJson(res, 403, { error: 'Not authorized to update this pickup.' });
        if (claim.status !== 'reserved') return sendJson(res, 409, { error: 'Listing is not in reserved state.' });
        const nowIso = new Date().toISOString();
        db.prepare("UPDATE claims SET status = 'in_transit', picked_up_at = ? WHERE id = ?").run(nowIso, claimId);
        db.prepare("UPDATE food_listings SET status = 'picked_up' WHERE id = ?").run(claim.listing_id);
        logActivity(db, userId, 'pickup_confirmed', 'listing', claim.listing_id, `Pickup verified for ${claim.title}`);
        return sendJson(res, 200, { ok: true, status: 'in_transit' });
      }

      if (action === 'complete') {
        const allowed =
          role === 'admin' || userId === claim.donor_id || userId === claim.recipient_id || userId === claim.volunteer_id;
        if (!allowed) return sendJson(res, 403, { error: 'Not authorized to complete this rescue.' });
        if (!['reserved', 'in_transit'].includes(claim.status)) {
          return sendJson(res, 409, { error: 'This rescue is already finalized.' });
        }
        const nowIso = new Date().toISOString();
        db.prepare(
          "UPDATE claims SET status = 'completed', picked_up_at = COALESCE(picked_up_at, ?), completed_at = ? WHERE id = ?"
        ).run(nowIso, nowIso, claimId);
        db.prepare("UPDATE food_listings SET status = 'completed' WHERE id = ?").run(claim.listing_id);
        logActivity(
          db,
          userId,
          'rescue_completed',
          'listing',
          claim.listing_id,
          `Rescued ${claim.quantity_kg} kg (${claim.servings} meals) — ${claim.title}`
        );
        return sendJson(res, 200, { ok: true, status: 'completed' });
      }

      if (action === 'cancel') {
        const allowed = role === 'admin' || userId === claim.recipient_id || userId === claim.donor_id;
        if (!allowed) return sendJson(res, 403, { error: 'Not authorized to cancel this claim.' });
        if (!['reserved'].includes(claim.status)) {
          return sendJson(res, 409, { error: 'Only un-picked-up reservations can be cancelled.' });
        }
        db.prepare('DELETE FROM claims WHERE id = ?').run(claimId);
        db.prepare("UPDATE food_listings SET status = 'available' WHERE id = ?").run(claim.listing_id);
        logActivity(db, userId, 'claim_cancelled', 'listing', claim.listing_id, `Claim released for ${claim.title}`);
        return sendJson(res, 200, { ok: true, listing_status: 'available' });
      }
    }

    // Dashboard (role-aware)
    if (pathname === '/api/dashboard' && method === 'GET') {
      const session = getSessionUser(db, req);
      if (!session) return sendJson(res, 401, { error: 'Please sign in to view your dashboard.' });
      const { user } = session;

      let myListings = [];
      let myClaims = [];
      let openVolunteerTasks = [];
      let stats = {};

      if (user.role === 'donor' || user.role === 'admin') {
        const whereClause = user.role === 'admin' ? '' : 'WHERE l.donor_id = ?';
        const args = user.role === 'admin' ? [] : [user.id];
        myListings = db
          .prepare(
            `SELECT l.*, c.id AS claim_id, c.status AS claim_status, c.pickup_code, c.pickup_note,
                    r.org_name AS recipient_org, v.name AS volunteer_name
             FROM food_listings l
             LEFT JOIN claims c ON c.listing_id = l.id
             LEFT JOIN users r ON r.id = c.recipient_id
             LEFT JOIN users v ON v.id = c.volunteer_id
             ${whereClause}
             ORDER BY
               CASE l.status WHEN 'claimed' THEN 1 WHEN 'picked_up' THEN 2 WHEN 'available' THEN 3 ELSE 4 END,
               l.created_at DESC
             LIMIT 30`
          )
          .all(...args);

        const s = db
          .prepare(
            `SELECT
               COUNT(*) AS total_posts,
               SUM(CASE WHEN status = 'available' THEN 1 ELSE 0 END) AS active_posts,
               SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) AS completed_posts,
               COALESCE(SUM(CASE WHEN status = 'completed' THEN quantity_kg ELSE 0 END), 0) AS kg_rescued,
               COALESCE(SUM(CASE WHEN status = 'completed' THEN servings ELSE 0 END), 0) AS meals_rescued,
               COALESCE(SUM(CASE WHEN status = 'completed' THEN co2e_kg ELSE 0 END), 0) AS co2e_saved
             FROM food_listings
             ${user.role === 'admin' ? '' : 'WHERE donor_id = ?'}`
          )
          .get(...args);
        stats = {
          total_posts: s.total_posts || 0,
          active_posts: s.active_posts || 0,
          completed_posts: s.completed_posts || 0,
          kg_rescued: Math.round((s.kg_rescued || 0) * 10) / 10,
          meals_rescued: s.meals_rescued || 0,
          co2e_saved: Math.round((s.co2e_saved || 0) * 10) / 10
        };
      }

      if (user.role === 'recipient' || user.role === 'admin') {
        const whereClause = user.role === 'admin' ? '' : 'WHERE c.recipient_id = ?';
        const args = user.role === 'admin' ? [] : [user.id];
        myClaims = db
          .prepare(
            `SELECT c.id AS claim_id, c.status AS claim_status, c.pickup_code, c.pickup_note,
                    c.claimed_at, c.picked_up_at, c.completed_at,
                    l.id AS listing_id, l.title, l.category, l.quantity_kg, l.servings, l.co2e_kg,
                    l.pickup_address, l.neighborhood, l.expires_at, l.status AS listing_status,
                    d.org_name AS donor_org, v.name AS volunteer_name
             FROM claims c
             JOIN food_listings l ON l.id = c.listing_id
             JOIN users d ON d.id = l.donor_id
             LEFT JOIN users v ON v.id = c.volunteer_id
             ${whereClause}
             ORDER BY CASE c.status WHEN 'in_transit' THEN 1 WHEN 'reserved' THEN 2 ELSE 3 END, c.claimed_at DESC
             LIMIT 30`
          )
          .all(...args);

        if (user.role === 'recipient') {
          const s = db
            .prepare(
              `SELECT
                 COUNT(*) AS total_claims,
                 SUM(CASE WHEN c.status IN ('reserved','in_transit') THEN 1 ELSE 0 END) AS active_pickups,
                 SUM(CASE WHEN c.status = 'completed' THEN 1 ELSE 0 END) AS completed_pickups,
                 COALESCE(SUM(CASE WHEN c.status = 'completed' THEN l.quantity_kg ELSE 0 END), 0) AS kg_rescued,
                 COALESCE(SUM(CASE WHEN c.status = 'completed' THEN l.servings ELSE 0 END), 0) AS meals_rescued,
                 COALESCE(SUM(CASE WHEN c.status = 'completed' THEN l.co2e_kg ELSE 0 END), 0) AS co2e_saved
               FROM claims c JOIN food_listings l ON l.id = c.listing_id
               WHERE c.recipient_id = ?`
            )
            .get(user.id);
          stats = {
            total_claims: s.total_claims || 0,
            active_pickups: s.active_pickups || 0,
            completed_pickups: s.completed_pickups || 0,
            kg_rescued: Math.round((s.kg_rescued || 0) * 10) / 10,
            meals_rescued: s.meals_rescued || 0,
            co2e_saved: Math.round((s.co2e_saved || 0) * 10) / 10
          };
        }
      }

      if (user.role === 'volunteer' || user.role === 'admin') {
        openVolunteerTasks = db
          .prepare(
            `SELECT c.id AS claim_id, c.status AS claim_status, c.pickup_code, c.pickup_note,
                    l.id AS listing_id, l.title, l.category, l.quantity_kg, l.servings,
                    l.pickup_address, l.neighborhood, l.expires_at,
                    d.org_name AS donor_org, r.org_name AS recipient_org
             FROM claims c
             JOIN food_listings l ON l.id = c.listing_id
             JOIN users d ON d.id = l.donor_id
             JOIN users r ON r.id = c.recipient_id
             WHERE c.volunteer_id IS NULL AND c.status = 'reserved'
             ORDER BY l.expires_at ASC`
          )
          .all();

        if (user.role === 'volunteer') {
          myClaims = db
            .prepare(
              `SELECT c.id AS claim_id, c.status AS claim_status, c.pickup_code, c.pickup_note,
                      c.claimed_at, c.picked_up_at, c.completed_at,
                      l.id AS listing_id, l.title, l.category, l.quantity_kg, l.servings, l.co2e_kg,
                      l.pickup_address, l.neighborhood, l.expires_at, l.status AS listing_status,
                      d.org_name AS donor_org, r.org_name AS recipient_org
               FROM claims c
               JOIN food_listings l ON l.id = c.listing_id
               JOIN users d ON d.id = l.donor_id
               JOIN users r ON r.id = c.recipient_id
               WHERE c.volunteer_id = ?
               ORDER BY CASE c.status WHEN 'in_transit' THEN 1 WHEN 'reserved' THEN 2 ELSE 3 END, c.claimed_at DESC
               LIMIT 30`
            )
            .all(user.id);

          const s = db
            .prepare(
              `SELECT
                 COUNT(*) AS total_runs,
                 SUM(CASE WHEN c.status IN ('reserved','in_transit') THEN 1 ELSE 0 END) AS active_runs,
                 SUM(CASE WHEN c.status = 'completed' THEN 1 ELSE 0 END) AS completed_runs,
                 COALESCE(SUM(CASE WHEN c.status = 'completed' THEN l.quantity_kg ELSE 0 END), 0) AS kg_rescued,
                 COALESCE(SUM(CASE WHEN c.status = 'completed' THEN l.servings ELSE 0 END), 0) AS meals_rescued,
                 COALESCE(SUM(CASE WHEN c.status = 'completed' THEN l.co2e_kg ELSE 0 END), 0) AS co2e_saved
               FROM claims c JOIN food_listings l ON l.id = c.listing_id
               WHERE c.volunteer_id = ?`
            )
            .get(user.id);
          stats = {
            total_runs: s.total_runs || 0,
            active_runs: s.active_runs || 0,
            completed_runs: s.completed_runs || 0,
            kg_rescued: Math.round((s.kg_rescued || 0) * 10) / 10,
            meals_rescued: s.meals_rescued || 0,
            co2e_saved: Math.round((s.co2e_saved || 0) * 10) / 10
          };
        }
      }

      return sendJson(res, 200, {
        user: sanitizeUser(user),
        stats,
        myListings,
        myClaims,
        openVolunteerTasks
      });
    }

    return sendJson(res, 404, { error: 'API endpoint not found.' });
  } catch (err) {
    if (err.message === 'INVALID_JSON') {
      return sendJson(res, 400, { error: 'Invalid JSON request body.' });
    }
    if (err.message === 'PAYLOAD_TOO_LARGE') {
      return sendJson(res, 413, { error: 'Request payload too large.' });
    }
    console.error('Server error:', err);
    return sendJson(res, 500, { error: 'Internal server error.' });
  }
}

module.exports = { handleRequest };
