'use strict';

const ALLOWED_ROLES = new Set(['donor', 'recipient', 'volunteer']);
const ALLOWED_CATEGORIES = new Set([
  'Cooked Meals',
  'Bakery & Bread',
  'Fresh Produce',
  'Dairy & Refrigerated',
  'Packaged Goods',
  'Pantry & Groceries'
]);
const ALLOWED_DIETARY = new Set([
  'Vegetarian',
  'Vegan',
  'Halal',
  'Gluten-Free',
  'Nut-Free',
  'Dairy-Free'
]);
const ALLOWED_ALLERGENS = new Set([
  'Gluten',
  'Dairy',
  'Nuts',
  'Soy',
  'Eggs',
  'Shellfish',
  'None'
]);

const CO2E_PER_KG = {
  'Cooked Meals': 2.8,
  'Bakery & Bread': 1.4,
  'Fresh Produce': 0.9,
  'Dairy & Refrigerated': 3.5,
  'Packaged Goods': 1.6,
  'Pantry & Groceries': 1.2
};

const WATER_LITERS_PER_KG = {
  'Cooked Meals': 1850,
  'Bakery & Bread': 1100,
  'Fresh Produce': 650,
  'Dairy & Refrigerated': 2600,
  'Packaged Goods': 950,
  'Pantry & Groceries': 1200
};

function cleanText(value, maxLen = 200) {
  if (typeof value !== 'string') return '';
  return value.trim().replace(/\s+/g, ' ').slice(0, maxLen);
}

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email);
}

function parseTagList(input, allowedSet) {
  if (!input) return [];
  const arr = Array.isArray(input)
    ? input
    : String(input)
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
  return [...new Set(arr.filter((item) => allowedSet.has(item)))];
}

function validateRegister(body) {
  const errors = [];
  const name = cleanText(body.name, 80);
  const email = cleanText(body.email, 120).toLowerCase();
  const password = typeof body.password === 'string' ? body.password : '';
  const role = cleanText(body.role, 20).toLowerCase();
  const org_name = cleanText(body.org_name, 100);
  const neighborhood = cleanText(body.neighborhood, 80) || 'Central District';
  const phone = cleanText(body.phone, 30);

  if (name.length < 2) errors.push('Full name must be at least 2 characters.');
  if (!isValidEmail(email)) errors.push('Please provide a valid email address.');
  if (password.length < 6) errors.push('Password must be at least 6 characters.');
  if (!ALLOWED_ROLES.has(role)) errors.push('Please choose a valid role (donor, recipient, or volunteer).');
  if ((role === 'donor' || role === 'recipient') && org_name.length < 2) {
    errors.push('Organization or household name is required for donors and recipients.');
  }

  return {
    valid: errors.length === 0,
    errors,
    data: { name, email, password, role, org_name: org_name || name, neighborhood, phone }
  };
}

function validateLogin(body) {
  const email = cleanText(body.email, 120).toLowerCase();
  const password = typeof body.password === 'string' ? body.password : '';
  const errors = [];
  if (!isValidEmail(email)) errors.push('Enter a valid email address.');
  if (!password) errors.push('Password is required.');
  return { valid: errors.length === 0, errors, data: { email, password } };
}

function validateListing(body) {
  const errors = [];
  const title = cleanText(body.title, 110);
  const category = cleanText(body.category, 40);
  const description = cleanText(body.description, 600);
  const quantity_kg = Number(body.quantity_kg);
  const servings = Math.round(Number(body.servings));
  const pickup_address = cleanText(body.pickup_address, 180);
  const neighborhood = cleanText(body.neighborhood, 80);
  const pickup_instructions = cleanText(body.pickup_instructions, 300);
  const expires_at = body.expires_at ? new Date(body.expires_at) : null;
  const dietary_tags = parseTagList(body.dietary_tags, ALLOWED_DIETARY);
  const allergens = parseTagList(body.allergens, ALLOWED_ALLERGENS);

  if (title.length < 4) errors.push('Listing title must be at least 4 characters.');
  if (!ALLOWED_CATEGORIES.has(category)) errors.push('Please select a valid food category.');
  if (description.length < 10) errors.push('Description must be at least 10 characters.');
  if (!Number.isFinite(quantity_kg) || quantity_kg < 0.5 || quantity_kg > 500) {
    errors.push('Estimated weight must be between 0.5 kg and 500 kg.');
  }
  if (!Number.isFinite(servings) || servings < 1 || servings > 2000) {
    errors.push('Estimated servings must be between 1 and 2,000.');
  }
  if (pickup_address.length < 6) errors.push('Please provide a clear pickup address.');
  if (neighborhood.length < 2) errors.push('Please specify the neighborhood.');
  if (!expires_at || Number.isNaN(expires_at.getTime())) {
    errors.push('Please specify a valid pickup deadline.');
  } else {
    const diffMs = expires_at.getTime() - Date.now();
    if (diffMs < 20 * 60 * 1000) {
      errors.push('Pickup deadline must be at least 20 minutes from now.');
    }
    if (diffMs > 14 * 24 * 60 * 60 * 1000) {
      errors.push('Pickup deadline cannot be more than 14 days in the future.');
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    data: {
      title,
      category,
      description,
      quantity_kg: Math.round(quantity_kg * 10) / 10,
      servings,
      pickup_address,
      neighborhood,
      pickup_instructions,
      dietary_tags: dietary_tags.join(','),
      allergens: allergens.length ? allergens.join(',') : 'None',
      expires_at: expires_at ? expires_at.toISOString() : null
    }
  };
}

function estimateImpact(category, quantityKg) {
  const co2Factor = CO2E_PER_KG[category] || 1.8;
  const waterFactor = WATER_LITERS_PER_KG[category] || 1200;
  return {
    co2e_kg: Math.round(quantityKg * co2Factor * 10) / 10,
    water_liters: Math.round(quantityKg * waterFactor)
  };
}

module.exports = {
  ALLOWED_ROLES,
  ALLOWED_CATEGORIES,
  ALLOWED_DIETARY,
  ALLOWED_ALLERGENS,
  CO2E_PER_KG,
  WATER_LITERS_PER_KG,
  cleanText,
  validateRegister,
  validateLogin,
  validateListing,
  estimateImpact
};
