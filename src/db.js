'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const { hashPassword } = require('./auth');
const { estimateImpact } = require('./validation');

const DATA_DIR = path.join(__dirname, '..', 'data');
const DB_PATH = path.join(DATA_DIR, 'foodbridge.db');

let dbInstance = null;

function initSchema(db) {
  db.exec(`
    PRAGMA foreign_keys = ON;
    PRAGMA journal_mode = WAL;

    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('donor','recipient','volunteer','admin')),
      org_name TEXT NOT NULL,
      neighborhood TEXT NOT NULL,
      phone TEXT DEFAULT '',
      verified INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS sessions (
      token TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS food_listings (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      donor_id INTEGER NOT NULL,
      title TEXT NOT NULL,
      category TEXT NOT NULL,
      description TEXT NOT NULL,
      quantity_kg REAL NOT NULL,
      servings INTEGER NOT NULL,
      co2e_kg REAL NOT NULL,
      water_liters INTEGER NOT NULL,
      dietary_tags TEXT DEFAULT '',
      allergens TEXT DEFAULT 'None',
      pickup_address TEXT NOT NULL,
      neighborhood TEXT NOT NULL,
      pickup_instructions TEXT DEFAULT '',
      expires_at TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'available' CHECK(status IN ('available','claimed','picked_up','completed','cancelled')),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (donor_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS claims (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      listing_id INTEGER NOT NULL UNIQUE,
      recipient_id INTEGER NOT NULL,
      volunteer_id INTEGER,
      status TEXT NOT NULL DEFAULT 'reserved' CHECK(status IN ('reserved','in_transit','completed','cancelled')),
      pickup_code TEXT NOT NULL,
      pickup_note TEXT DEFAULT '',
      claimed_at TEXT NOT NULL DEFAULT (datetime('now')),
      picked_up_at TEXT,
      completed_at TEXT,
      FOREIGN KEY (listing_id) REFERENCES food_listings(id) ON DELETE CASCADE,
      FOREIGN KEY (recipient_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (volunteer_id) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS activity_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER,
      action TEXT NOT NULL,
      entity_type TEXT NOT NULL,
      entity_id INTEGER,
      details TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE INDEX IF NOT EXISTS idx_listings_status ON food_listings(status);
    CREATE INDEX IF NOT EXISTS idx_listings_category ON food_listings(category);
    CREATE INDEX IF NOT EXISTS idx_listings_expires ON food_listings(expires_at);
    CREATE INDEX IF NOT EXISTS idx_claims_recipient ON claims(recipient_id);
    CREATE INDEX IF NOT EXISTS idx_claims_volunteer ON claims(volunteer_id);
  `);
}

function seedDatabase(db, { force = false } = {}) {
  const count = db.prepare('SELECT COUNT(*) AS c FROM users').get().c;
  if (count > 0 && !force) return false;

  if (force) {
    db.exec(`
      DELETE FROM activity_logs;
      DELETE FROM claims;
      DELETE FROM food_listings;
      DELETE FROM sessions;
      DELETE FROM users;
      DELETE FROM sqlite_sequence;
    `);
  }

  const demoPass = hashPassword('Demo@123');
  const insertUser = db.prepare(
    `INSERT INTO users (name, email, password_hash, role, org_name, neighborhood, phone, verified, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );

  const now = Date.now();
  const isoAgo = (days) => new Date(now - days * 86400000).toISOString();
  const isoFromNow = (hours) => new Date(now + hours * 3600000).toISOString();

  // Users
  const users = [
    ['Priya Sharma', 'donor@foodbridge.org', demoPass, 'donor', 'GreenBite Artisan Bakery', 'Indiranagar', '+91 98450 11223', 1, isoAgo(48)],
    ['Rohan Kulkarni', 'spice@foodbridge.org', demoPass, 'donor', 'Saffron Leaf Bistro', 'Koramangala', '+91 98450 22334', 1, isoAgo(42)],
    ['Meera Nair', 'catering@foodbridge.org', demoPass, 'donor', 'TechPark Green Cafeteria', 'Whitefield', '+91 98450 33445', 1, isoAgo(39)],
    ['Vikram Desai', 'market@foodbridge.org', demoPass, 'donor', 'FreshRoots Organic Market', 'Jayanagar', '+91 98450 44556', 1, isoAgo(31)],
    ['Ananya Iyer', 'ngo@foodbridge.org', demoPass, 'recipient', 'Hope Community Kitchen', 'Koramangala', '+91 99001 55667', 1, isoAgo(45)],
    ['David Fernandes', 'shelter@foodbridge.org', demoPass, 'recipient', 'Sunrise Night Shelter', 'Indiranagar', '+91 99001 66778', 1, isoAgo(37)],
    ['Kavitha Rao', 'youth@foodbridge.org', demoPass, 'recipient', 'Vidya Youth Hostel Trust', 'Jayanagar', '+91 99001 77889', 1, isoAgo(29)],
    ['Aarav Mehta', 'volunteer@foodbridge.org', demoPass, 'volunteer', 'FoodBridge Rescue Rider', 'Indiranagar', '+91 97400 88990', 1, isoAgo(40)],
    ['Neha Verma', 'rider@foodbridge.org', demoPass, 'volunteer', 'GreenWheels Volunteer Corps', 'Whitefield', '+91 97400 99001', 1, isoAgo(25)],
    ['Admin Team', 'admin@foodbridge.org', demoPass, 'admin', 'FoodBridge Operations', 'Central District', '+91 80000 00000', 1, isoAgo(60)]
  ];

  const userIds = users.map((u) => Number(insertUser.run(...u).lastInsertRowid));
  const [bakeryId, bistroId, cafeId, marketId, hopeId, shelterId, hostelId, aaravId, nehaId, adminId] = userIds;

  const insertListing = db.prepare(
    `INSERT INTO food_listings
     (donor_id, title, category, description, quantity_kg, servings, co2e_kg, water_liters, dietary_tags, allergens, pickup_address, neighborhood, pickup_instructions, expires_at, status, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );

  // Active Available Listings (6 rich listings)
  const activeListings = [
    [
      bakeryId,
      'Fresh Sourdough Loaves & Whole Wheat Buns',
      'Bakery & Bread',
      'End-of-day batch of 28 artisan sourdough loaves, 40 multigrain dinner rolls, and cinnamon focaccia baked this morning. Packed cleanly in food-grade paper bags.',
      18.5, 52, 'Vegetarian,Vegan,Dairy-Free', 'Gluten',
      '42 12th Main Rd, Near Metro Gate 2', 'Indiranagar',
      'Enter through the side bakery counter and ask for Priya. Insulated crates recommended.',
      isoFromNow(3.5), 'available', isoAgo(0.1)
    ],
    [
      bistroId,
      'Vegetable Biryani & Dal Tadka Catering Trays',
      'Cooked Meals',
      'Unserved surplus from a corporate lunch booking. Stored safely in covered stainless steel chafing trays at hot holding temperature (above 65°C).',
      24.0, 68, 'Vegetarian,Halal,Nut-Free', 'Dairy',
      '88 80 Feet Road, 4th Block', 'Koramangala',
      'Loading bay at rear entrance. Bring clean containers or transfer straight from trays.',
      isoFromNow(2.2), 'available', isoAgo(0.08)
    ],
    [
      marketId,
      'Organic Bananas, Tomatoes & Leafy Greens Crate',
      'Fresh Produce',
      'Slightly bruised but perfectly fresh produce pulled from retail display ahead of restock. Ideal for community soups, curries, and daily meal prep.',
      32.0, 95, 'Vegetarian,Vegan,Gluten-Free,Nut-Free,Dairy-Free', 'None',
      '14 11th Main, Near Cool Joint Circle', 'Jayanagar',
      'Available at cold-room pickup desk. Cardboard boxes provided on site.',
      isoFromNow(14), 'available', isoAgo(0.2)
    ],
    [
      cafeId,
      'Paneer Wraps, Millet Bowls & Fruit Cups',
      'Cooked Meals',
      'Prepared grab-and-go cafeteria meals left over from afternoon shift. Individually sealed in biodegradable compostable boxes with timestamp stickers.',
      14.0, 42, 'Vegetarian,Nut-Free', 'Gluten,Dairy',
      'Tower C Courtyard, ITPL Main Road', 'Whitefield',
      'Security desk will direct volunteers to Cafeteria Dock 3. Call Meera on arrival.',
      isoFromNow(4.8), 'available', isoAgo(0.12)
    ],
    [
      marketId,
      'Assorted Yogurt Tubs & Pasteurized Milk Packs',
      'Dairy & Refrigerated',
      'Sealed dairy cartons with 36 hours remaining on best-before date. Continuously refrigerated at 3°C since delivery.',
      16.0, 48, 'Vegetarian,Gluten-Free,Nut-Free', 'Dairy',
      '14 11th Main, Near Cool Joint Circle', 'Jayanagar',
      'Must bring insulated cooler bag or ice packs for safe transport.',
      isoFromNow(26), 'available', isoAgo(0.3)
    ],
    [
      bakeryId,
      'Sealed Granola Packs & Whole Grain Pasta Boxes',
      'Packaged Goods',
      'Retail overstock of unopened shelf-stable breakfast granola and durum wheat pasta. Perfect for family pantry distribution kits.',
      22.5, 75, 'Vegetarian,Vegan,Dairy-Free', 'Gluten,Nuts',
      '42 12th Main Rd, Near Metro Gate 2', 'Indiranagar',
      'Stacked on dry storage trolley near pickup window.',
      isoFromNow(96), 'available', isoAgo(0.5)
    ],
    [
      cafeId,
      'Lentil Khichdi, Steamed Rice & Seasonal Sabzi',
      'Cooked Meals',
      'Freshly cooked balanced evening meal trays prepared in excess for a canceled seminar. Mild spice level, great for shelters and children.',
      21.0, 60, 'Vegetarian,Vegan,Gluten-Free,Dairy-Free,Nut-Free', 'None',
      'Tower C Courtyard, ITPL Main Road', 'Whitefield',
      'Use service elevator B to Cafeteria kitchen.',
      isoFromNow(3.0), 'available', isoAgo(0.05)
    ],
    [
      bistroId,
      'Dry Pantry Staples: Chickpeas, Oats & Lentils',
      'Pantry & Groceries',
      'Surplus bulk dry goods from seasonal menu rotation, sealed in airtight food-safe pouches with clear batch dates.',
      28.0, 110, 'Vegetarian,Vegan,Gluten-Free,Halal,Dairy-Free,Nut-Free', 'None',
      '88 80 Feet Road, 4th Block', 'Koramangala',
      'Front concierge desk has the labeled donation box ready.',
      isoFromNow(140), 'available', isoAgo(0.8)
    ]
  ];

  for (const l of activeListings) {
    const impact = estimateImpact(l[2], l[4]);
    insertListing.run(
      l[0], l[1], l[2], l[3], l[4], l[5], impact.co2e_kg, impact.water_liters,
      l[6], l[7], l[8], l[9], l[10], l[11], l[12], l[13]
    );
  }

  // Active Claimed & In-Transit Listings (for Dashboard & Volunteer demo)
  const claimedSamples = [
    {
      listing: [
        bistroId, 'Chapati Stacks, Rajma Masala & Salad Bowls', 'Cooked Meals',
        'Hot evening catering leftovers packed in hygienic aluminum trays for immediate community distribution.',
        19.0, 55, 'Vegetarian,Vegan,Dairy-Free,Nut-Free', 'Gluten',
        '88 80 Feet Road, 4th Block', 'Koramangala', 'Pick up from kitchen side window.',
        isoFromNow(2.8), 'claimed', isoAgo(0.2)
      ],
      claim: { recipientId: hopeId, volunteerId: null, status: 'reserved', code: 'FB-K4M9', note: 'Evening shelter dinner batch — need bike or hatchback volunteer.', claimedAt: isoAgo(0.08) }
    },
    {
      listing: [
        bakeryId, 'Multigrain Sandwiches & Croissant Assortment', 'Bakery & Bread',
        'Freshly wrapped café sandwiches and plain croissants remaining after afternoon rush.',
        11.5, 34, 'Vegetarian', 'Gluten,Dairy,Eggs',
        '42 12th Main Rd, Near Metro Gate 2', 'Indiranagar', 'Ask counter lead for crate #3.',
        isoFromNow(4.0), 'picked_up', isoAgo(0.3)
      ],
      claim: { recipientId: shelterId, volunteerId: aaravId, status: 'in_transit', code: 'FB-R7P2', note: 'En route on cargo scooter, ETA 18 mins.', claimedAt: isoAgo(0.15), pickedUpAt: isoAgo(0.04) }
    }
  ];

  const insertClaim = db.prepare(
    `INSERT INTO claims (listing_id, recipient_id, volunteer_id, status, pickup_code, pickup_note, claimed_at, picked_up_at, completed_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );

  for (const s of claimedSamples) {
    const impact = estimateImpact(s.listing[2], s.listing[4]);
    const lid = Number(insertListing.run(
      s.listing[0], s.listing[1], s.listing[2], s.listing[3], s.listing[4], s.listing[5],
      impact.co2e_kg, impact.water_liters, s.listing[6], s.listing[7], s.listing[8],
      s.listing[9], s.listing[10], s.listing[11], s.listing[12], s.listing[13]
    ).lastInsertRowid);
    insertClaim.run(
      lid, s.claim.recipientId, s.claim.volunteerId, s.claim.status,
      s.claim.code, s.claim.note, s.claim.claimedAt, s.claim.pickedUpAt || null, null
    );
  }

  // Historical Completed Rescues (14 records across past 28 days for rich Impact Analytics)
  const completedHistory = [
    [cafeId, hopeId, aaravId, 'Tech Campus Lunch Buffet Surplus', 'Cooked Meals', 46, 130, 'Whitefield', 1],
    [bakeryId, shelterId, nehaId, 'Artisan Loaf & Focaccia Rescue', 'Bakery & Bread', 21, 60, 'Indiranagar', 2],
    [marketId, hostelId, aaravId, 'Mixed Seasonal Fruits & Veggies', 'Fresh Produce', 38, 110, 'Jayanagar', 3],
    [bistroId, hopeId, nehaId, 'South Indian Idli-Sambar Trays', 'Cooked Meals', 29, 85, 'Koramangala', 5],
    [marketId, shelterId, aaravId, 'Chilled Curd & Paneer Crates', 'Dairy & Refrigerated', 18, 52, 'Jayanagar', 6],
    [bakeryId, hopeId, aaravId, 'Whole Wheat Baguettes & Rolls', 'Bakery & Bread', 16, 48, 'Indiranagar', 8],
    [cafeId, hostelId, nehaId, 'Steamed Pulao & Veg Kurma Trays', 'Cooked Meals', 42, 120, 'Whitefield', 10],
    [bistroId, shelterId, aaravId, 'Sealed Rice & Lentil Kits', 'Pantry & Groceries', 54, 195, 'Koramangala', 12],
    [marketId, hopeId, nehaId, 'Organic Apples, Carrots & Greens', 'Fresh Produce', 44, 125, 'Jayanagar', 14],
    [bakeryId, hostelId, aaravId, 'Morning Muffins & Multigrain Bread', 'Bakery & Bread', 24, 68, 'Indiranagar', 16],
    [cafeId, hopeId, aaravId, 'Corporate Workshop Catering Surplus', 'Cooked Meals', 58, 165, 'Whitefield', 19],
    [bistroId, hostelId, nehaId, 'Packaged Oats & Dry Cereal Stock', 'Packaged Goods', 31, 108, 'Koramangala', 21],
    [marketId, shelterId, aaravId, 'Fresh Dairy Packs & Buttermilk', 'Dairy & Refrigerated', 22, 64, 'Jayanagar', 24],
    [cafeId, shelterId, nehaId, 'Evening Roti & Dal Meal Boxes', 'Cooked Meals', 37, 105, 'Whitefield', 26]
  ];

  const insertLog = db.prepare(
    `INSERT INTO activity_logs (user_id, action, entity_type, entity_id, details, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`
  );

  for (let i = 0; i < completedHistory.length; i++) {
    const [donorId, recipientId, volunteerId, title, category, kg, servings, hood, daysAgo] = completedHistory[i];
    const impact = estimateImpact(category, kg);
    const createdAt = isoAgo(daysAgo + 0.3);
    const completedAt = isoAgo(daysAgo);
    const lid = Number(insertListing.run(
      donorId, title, category,
      `Verified surplus rescue from ${hood} successfully redistributed to partner community kitchen.`,
      kg, servings, impact.co2e_kg, impact.water_liters,
      'Vegetarian', 'None', `Partner Hub, ${hood}`, hood, 'Verified handoff complete.',
      isoAgo(daysAgo - 0.1), 'completed', createdAt
    ).lastInsertRowid);

    const code = `FB-${10 + i}X${i % 9}`;
    insertClaim.run(
      lid, recipientId, volunteerId, 'completed', code,
      'Delivered fresh and temperature checked.',
      isoAgo(daysAgo + 0.2), isoAgo(daysAgo + 0.08), completedAt
    );

    insertLog.run(
      recipientId, 'rescue_completed', 'listing', lid,
      `Rescued ${kg} kg (${servings} meals) — ${title}`, completedAt
    );
  }

  insertLog.run(adminId, 'platform_initialized', 'system', null, 'FoodBridge SDG 12 platform seeded with demo data.', isoAgo(0.1));
  return true;
}

function getDb() {
  if (dbInstance) return dbInstance;
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  dbInstance = new DatabaseSync(DB_PATH);
  initSchema(dbInstance);
  seedDatabase(dbInstance);
  return dbInstance;
}

module.exports = { getDb, initSchema, seedDatabase, DB_PATH };
